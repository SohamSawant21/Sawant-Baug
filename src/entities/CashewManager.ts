import * as THREE from 'three';
import { CashewColorType, GameState } from '../game/GameState';
import { CashewTree, OrchardScene } from '../world/OrchardScene';

export type HitPart = 'bonda' | 'rotten' | 'nut';

export interface CashewEntity {
  id: number;
  group: THREE.Group;
  bondaMesh: THREE.Mesh;
  nutMesh: THREE.Mesh;
  colorType: CashewColorType;
  isRotten: boolean;
  isFalling: boolean;
  velocity: THREE.Vector3;
  bouncesLeft: number;
  isTreeHanging: boolean;
  treeId: number;
}

interface FlyingCashew {
  mesh: THREE.Group;
  colorType: CashewColorType;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  targetResolver?: () => THREE.Vector3;
  onLand?: (colorType: CashewColorType) => void;
  countsTowardBucket: boolean;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

export class CashewManager {
  private readonly scene: THREE.Scene;
  private readonly orchard: OrchardScene;

  private readonly entities = new Map<number, CashewEntity>();
  private readonly groundEntities: CashewEntity[] = [];
  private readonly fallingIds = new Set<number>();
  private readonly raycastMeshes: THREE.Object3D[] = [];
  private readonly nearbyRaycastTargets: THREE.Object3D[] = [];
  private readonly flyingCashews: FlyingCashew[] = [];
  private readonly particles: SplashParticle[] = [];
  private nextId = 1;
  private highlightedId: number | null = null;

  private readonly bondaGeo: THREE.LatheGeometry;
  private readonly nutGeo: THREE.TubeGeometry;
  private readonly particleGeo: THREE.SphereGeometry;
  private readonly sparkGeo: THREE.OctahedronGeometry;

  private readonly yellowMat: THREE.MeshStandardMaterial;
  private readonly redMat: THREE.MeshStandardMaterial;
  private readonly yellowHighlightMat: THREE.MeshStandardMaterial;
  private readonly redHighlightMat: THREE.MeshStandardMaterial;
  private readonly rottenMat: THREE.MeshStandardMaterial;
  private readonly nutMat: THREE.MeshStandardMaterial;

  private readonly yellowJuiceMat: THREE.MeshBasicMaterial;
  private readonly redJuiceMat: THREE.MeshBasicMaterial;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly rottenSplatMat: THREE.MeshBasicMaterial;

  constructor(orchard: OrchardScene) {
    this.orchard = orchard;
    this.scene = orchard.scene;

    const points = [
      new THREE.Vector2(0.001, -0.09),
      new THREE.Vector2(0.048, -0.085),
      new THREE.Vector2(0.072, -0.045),
      new THREE.Vector2(0.068, 0.01),
      new THREE.Vector2(0.046, 0.065),
      new THREE.Vector2(0.025, 0.095),
      new THREE.Vector2(0.001, 0.1)
    ];
    this.bondaGeo = new THREE.LatheGeometry(points, 12);

    const nutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.025, 0),
      new THREE.Vector3(0.026, 0.0, 0),
      new THREE.Vector3(0.018, -0.032, 0),
      new THREE.Vector3(-0.01, -0.042, 0)
    ]);
    this.nutGeo = new THREE.TubeGeometry(nutCurve, 10, 0.024, 8, false);
    this.particleGeo = new THREE.SphereGeometry(0.02, 5, 4);
    this.sparkGeo = new THREE.OctahedronGeometry(0.024, 0);

    this.yellowMat = new THREE.MeshStandardMaterial({
      color: 0xf2b705,
      roughness: 0.42,
      metalness: 0.03
    });
    this.redMat = new THREE.MeshStandardMaterial({
      color: 0xd94826,
      roughness: 0.44,
      metalness: 0.03
    });
    this.yellowHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xffd02e,
      emissive: 0x7a5600,
      emissiveIntensity: 0.55,
      roughness: 0.34,
      metalness: 0.05
    });
    this.redHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xf25d36,
      emissive: 0x7a210c,
      emissiveIntensity: 0.55,
      roughness: 0.36,
      metalness: 0.05
    });
    this.rottenMat = new THREE.MeshStandardMaterial({
      color: 0x4e342e,
      roughness: 0.9,
      metalness: 0.0
    });
    this.nutMat = new THREE.MeshStandardMaterial({
      color: 0x5c4e45,
      roughness: 0.72,
      metalness: 0.05
    });

    this.yellowJuiceMat = new THREE.MeshBasicMaterial({ color: 0xffd233 });
    this.redJuiceMat = new THREE.MeshBasicMaterial({ color: 0xf2582c });
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8 });
    this.rottenSplatMat = new THREE.MeshBasicMaterial({ color: 0x4e342e });

    this.spawnInitialOrchard();
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return this.raycastMeshes;
  }

  public getNearbyRaycastTargets(originX: number, originZ: number, maxDist: number): THREE.Object3D[] {
    this.nearbyRaycastTargets.length = 0;
    const r = maxDist + 0.75;
    const rSq = r * r;
    for (let i = 0; i < this.groundEntities.length; i++) {
      const entity = this.groundEntities[i];
      const pos = entity.group.position;
      const dx = pos.x - originX;
      const dz = pos.z - originZ;
      if (dx * dx + dz * dz <= rSq) {
        this.nearbyRaycastTargets.push(entity.bondaMesh, entity.nutMesh);
      }
    }
    return this.nearbyRaycastTargets;
  }

  public getEntityById(id: number): CashewEntity | undefined {
    return this.entities.get(id);
  }

  public setHighlightedCashew(id: number | null): void {
    if (this.highlightedId === id) return;

    if (this.highlightedId !== null) {
      const prev = this.entities.get(this.highlightedId);
      if (prev && !prev.isRotten) {
        prev.bondaMesh.material = prev.colorType === 'yellow' ? this.yellowMat : this.redMat;
      }
    }

    this.highlightedId = id;
    if (id !== null) {
      const next = this.entities.get(id);
      if (next && !next.isRotten) {
        next.bondaMesh.material =
          next.colorType === 'yellow' ? this.yellowHighlightMat : this.redHighlightMat;
      }
    }
  }

  public spawnJuiceBurst(pos: THREE.Vector3, colorType: CashewColorType): void {
    const count = 8 + Math.floor(Math.random() * 5); // 8..12 droplets
    const mat = colorType === 'yellow' ? this.yellowJuiceMat : this.redJuiceMat;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 2.1;
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(ang) * spd, 1.4 + Math.random() * 2.0, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.34 + Math.random() * 0.14,
        gravity: 9.8
      });
    }
  }

  public spawnNutSparks(pos: THREE.Vector3): void {
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 1.8;
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(ang) * spd, 1.8 + Math.random() * 1.5, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.22 + Math.random() * 0.08,
        gravity: 6.5
      });
    }
  }

  public spawnRottenSplat(pos: THREE.Vector3): void {
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.rottenSplatMat);
      mesh.scale.setScalar(1.35);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.6;
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(ang) * spd, 0.9 + Math.random() * 1.2, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.32 + Math.random() * 0.12,
        gravity: 8.5
      });
    }
  }

  public respawnAll(gameState?: GameState): void {
    this.highlightedId = null;
    for (const f of this.flyingCashews) {
      this.scene.remove(f.mesh);
    }
    this.flyingCashews.length = 0;
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles.length = 0;
    if (gameState) {
      gameState.pendingBucketCount = 0;
    }
    for (const entity of this.entities.values()) {
      this.scene.remove(entity.group);
    }
    this.entities.clear();
    this.groundEntities.length = 0;
    this.fallingIds.clear();
    this.raycastMeshes.length = 0;
    this.nearbyRaycastTargets.length = 0;
    this.orchard.resetTreeShakes();
    this.spawnInitialOrchard();
  }

  private spawnInitialOrchard(): void {
    const verandahFront = new THREE.Vector3(0, 0, 14);
    const closestTreeIds = new Set(
      [...this.orchard.trees]
        .sort(
          (a, b) =>
            a.position.distanceToSquared(verandahFront) -
            b.position.distanceToSquared(verandahFront)
        )
        .slice(0, 4)
        .map((t) => t.id)
    );

    for (const tree of this.orchard.trees) {
      if (closestTreeIds.has(tree.id)) {
        // Ensure the 4 trees closest to the verandah always spawn 28–32 ripe fallen cashews
        // so Day 1 bare-handed trips stay brisk (~60–90s)
        const ripeCount = 7 + Math.floor(Math.random() * 2); // 7..8 ripe per front tree
        for (let i = 0; i < ripeCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 0.95 + Math.random() * 2.55;
          const x = tree.position.x + Math.cos(angle) * radius;
          const z = tree.position.z + Math.sin(angle) * radius;
          this.spawnGroundCashew(x, z, false, tree.id);
        }
        const rottenCount = 1 + Math.floor(Math.random() * 2); // 1..2 rotten for visual contrast
        for (let i = 0; i < rottenCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 1.0 + Math.random() * 2.5;
          const x = tree.position.x + Math.cos(angle) * radius;
          const z = tree.position.z + Math.sin(angle) * radius;
          this.spawnGroundCashew(x, z, true, tree.id);
        }
      } else {
        const groundCount = 9 + Math.floor(Math.random() * 3);
        for (let i = 0; i < groundCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 0.85 + Math.random() * 2.75;
          const x = tree.position.x + Math.cos(angle) * radius;
          const z = tree.position.z + Math.sin(angle) * radius;
          const isRotten = Math.random() < 0.15;
          this.spawnGroundCashew(x, z, isRotten, tree.id);
        }
      }

      const hangCount = 10 + Math.floor(Math.random() * 4);
      for (let i = 0; i < hangCount; i++) {
        this.spawnHangingCashew(tree);
      }
    }
  }

  private createCashewEntity(
    colorType: CashewColorType,
    isRotten: boolean,
    treeId: number,
    isTreeHanging: boolean
  ): CashewEntity {
    const id = this.nextId++;
    const group = new THREE.Group();
    group.scale.setScalar(1.32);

    const bondaMat = isRotten ? this.rottenMat : colorType === 'yellow' ? this.yellowMat : this.redMat;
    const bondaMesh = new THREE.Mesh(this.bondaGeo, bondaMat);
    if (isRotten) {
      bondaMesh.scale.set(1.16, 0.72, 1.16);
    }
    bondaMesh.castShadow = false;
    bondaMesh.receiveShadow = false;
    bondaMesh.userData.hitPart = (isRotten ? 'rotten' : 'bonda') satisfies HitPart;
    bondaMesh.userData.cashewId = id;
    group.add(bondaMesh);

    const nutMesh = new THREE.Mesh(this.nutGeo, this.nutMat);
    nutMesh.position.set(0, isRotten ? -0.075 : -0.1, 0);
    nutMesh.castShadow = false;
    nutMesh.receiveShadow = false;
    nutMesh.userData.hitPart = 'nut' satisfies HitPart;
    nutMesh.userData.cashewId = id;
    group.add(nutMesh);

    const entity: CashewEntity = {
      id,
      group,
      bondaMesh,
      nutMesh,
      colorType,
      isRotten,
      isFalling: false,
      velocity: new THREE.Vector3(),
      bouncesLeft: 0,
      isTreeHanging,
      treeId
    };

    this.entities.set(id, entity);
    if (!isTreeHanging) {
      this.groundEntities.push(entity);
      this.raycastMeshes.push(bondaMesh, nutMesh);
    }
    this.scene.add(group);
    return entity;
  }

  private spawnGroundCashew(x: number, z: number, isRotten: boolean, treeId: number): void {
    const colorType: CashewColorType = Math.random() < 0.52 ? 'yellow' : 'red';
    const entity = this.createCashewEntity(colorType, isRotten, treeId, false);
    const clear = this.orchard.resolveClearGroundPosition(x, z, 0.22);

    entity.group.position.set(clear.x, clear.y + 0.085, clear.z);
    entity.group.rotation.set(
      Math.PI * 0.42 + (Math.random() - 0.5) * 0.45,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.6
    );
  }

  private spawnHangingCashew(tree: CashewTree): void {
    const colorType: CashewColorType = Math.random() < 0.5 ? 'yellow' : 'red';
    const entity = this.createCashewEntity(colorType, false, tree.id, true);

    const angle = Math.random() * Math.PI * 2;
    const dist = 1.1 + Math.random() * 1.9;
    const hx = tree.canopyCenter.x + Math.cos(angle) * dist;
    const hz = tree.canopyCenter.z + Math.sin(angle) * dist;
    const hy = tree.position.y + 2.35 + Math.random() * 0.9;

    entity.group.position.set(hx, hy, hz);
    entity.group.rotation.set(
      (Math.random() - 0.5) * 0.25,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.25
    );
  }

  public shakeTreeAndRain(tree: CashewTree): number {
    if (tree.shakesLeft <= 0) return 0;
    tree.shakesLeft -= 1;

    const targetDrop = 8 + Math.floor(Math.random() * 5);
    let dropped = 0;

    for (const entity of this.entities.values()) {
      if (dropped >= targetDrop) break;
      if (entity.isTreeHanging && entity.treeId === tree.id) {
        entity.isTreeHanging = false;
        entity.isFalling = true;
        this.fallingIds.add(entity.id);
        entity.bouncesLeft = 2;
        entity.velocity.set(
          (Math.random() - 0.5) * 2.2,
          -0.6 - Math.random() * 1.2,
          (Math.random() - 0.5) * 2.2
        );
        this.groundEntities.push(entity);
        this.raycastMeshes.push(entity.bondaMesh, entity.nutMesh);
        dropped++;
      }
    }

    while (dropped < targetDrop) {
      const colorType: CashewColorType = Math.random() < 0.52 ? 'yellow' : 'red';
      const entity = this.createCashewEntity(colorType, false, tree.id, false);
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.8 + Math.random() * 2.3;
      const sx = THREE.MathUtils.clamp(tree.canopyCenter.x + Math.cos(angle) * dist, -24.6, 24.6);
      const sz = THREE.MathUtils.clamp(tree.canopyCenter.z + Math.sin(angle) * dist, -25.3, 20.2);
      entity.group.position.set(
        sx,
        tree.position.y + 2.6 + Math.random() * 0.9,
        sz
      );
      entity.isFalling = true;
      this.fallingIds.add(entity.id);
      entity.bouncesLeft = 2;
      entity.velocity.set(
        Math.cos(angle) * (0.6 + Math.random() * 1.3),
        -0.5 - Math.random() * 1.0,
        Math.sin(angle) * (0.6 + Math.random() * 1.3)
      );
      dropped++;
    }

    return dropped;
  }

  public removeCashew(id: number): CashewEntity | null {
    if (this.highlightedId === id) {
      this.highlightedId = null;
    }
    const entity = this.entities.get(id);
    if (!entity) return null;

    this.scene.remove(entity.group);
    this.entities.delete(id);
    this.fallingIds.delete(id);

    const gIdx = this.groundEntities.indexOf(entity);
    if (gIdx !== -1) this.groundEntities.splice(gIdx, 1);

    const bIdx = this.raycastMeshes.indexOf(entity.bondaMesh);
    if (bIdx !== -1) this.raycastMeshes.splice(bIdx, 1);
    const nIdx = this.raycastMeshes.indexOf(entity.nutMesh);
    if (nIdx !== -1) this.raycastMeshes.splice(nIdx, 1);

    return entity;
  }

  public findNearbyRipeBonda(ray: THREE.Ray, maxDist: number): CashewEntity | null {
    let best: CashewEntity | null = null;
    let bestScore = Infinity;

    for (const entity of this.entities.values()) {
      if (entity.isRotten || entity.isTreeHanging) continue;
      const distToOrigin = entity.group.position.distanceTo(ray.origin);
      if (distToOrigin > maxDist) continue;

      const perpDist = ray.distanceSqToPoint(entity.group.position);
      if (perpDist < 0.065) {
        const score = perpDist + distToOrigin * 0.005;
        if (score < bestScore) {
          bestScore = score;
          best = entity;
        }
      }
    }
    return best;
  }

  private createMiniCashewGroup(colorType: CashewColorType, scale = 1.05): THREE.Group {
    const g = new THREE.Group();
    const b = new THREE.Mesh(this.bondaGeo, colorType === 'yellow' ? this.yellowMat : this.redMat);
    const n = new THREE.Mesh(this.nutGeo, this.nutMat);
    n.position.y = -0.1;
    g.add(b, n);
    g.scale.setScalar(scale);
    return g;
  }

  public spawnTossToBucket(
    originWorld: THREE.Vector3,
    targetResolver: () => THREE.Vector3,
    colorType: CashewColorType,
    onLand: (colorType: CashewColorType) => void
  ): void {
    const g = this.createMiniCashewGroup(colorType, 1.05);
    const start = originWorld.clone().add(new THREE.Vector3(0, 0.12, 0));
    g.position.copy(start);
    this.scene.add(g);

    const initialEnd = targetResolver();
    const dist = start.distanceTo(initialEnd);

    this.flyingCashews.push({
      mesh: g,
      colorType,
      start,
      end: initialEnd,
      elapsed: 0,
      duration: 0.26,
      arcHeight: Math.min(1.45, 0.48 + dist * 0.14),
      targetResolver,
      onLand,
      countsTowardBucket: true
    });
  }

  public spawnFlickArc(
    originWorld: THREE.Vector3,
    targetResolver: () => THREE.Vector3,
    colors: CashewColorType[],
    onEachLand?: (colorType: CashewColorType) => void
  ): void {
    const initialEnd = targetResolver();
    const dist = originWorld.distanceTo(initialEnd);
    const duration = THREE.MathUtils.clamp(0.28 + dist * 0.018, 0.28, 0.48);
    const arcHeight = THREE.MathUtils.clamp(0.55 + dist * 0.14, 0.55, 2.35);

    colors.forEach((col, i) => {
      const g = this.createMiniCashewGroup(col, 1.05);
      const start = originWorld.clone().addScaledVector(new THREE.Vector3(0, 0.04, 0), i * 0.35);
      g.position.copy(start);
      this.scene.add(g);

      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * 0.12,
        0,
        (Math.random() - 0.5) * 0.12
      );

      this.flyingCashews.push({
        mesh: g,
        colorType: col,
        start,
        end: initialEnd.clone().add(jitter),
        elapsed: -i * 0.055,
        duration,
        arcHeight,
        targetResolver: () => targetResolver().add(jitter),
        onLand: onEachLand,
        countsTowardBucket: true
      });
    });
  }

  public spawnPourParticles(
    originWorld: THREE.Vector3,
    targetWorld: THREE.Vector3,
    colors: CashewColorType[]
  ): void {
    const visualCount = Math.min(18, Math.max(4, colors.length));
    for (let i = 0; i < visualCount; i++) {
      const col = colors[i % Math.max(1, colors.length)] ?? (i % 2 === 0 ? 'yellow' : 'red');
      const g = this.createMiniCashewGroup(col, 0.92);
      const start = originWorld.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.05, (Math.random() - 0.5) * 0.12)
      );
      g.position.copy(start);
      this.scene.add(g);

      const end = targetWorld.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.08, (Math.random() - 0.5) * 0.42)
      );

      this.flyingCashews.push({
        mesh: g,
        colorType: col,
        start,
        end,
        elapsed: -i * 0.022,
        duration: 0.28 + Math.random() * 0.08,
        arcHeight: 0.25 + Math.random() * 0.14,
        countsTowardBucket: false
      });
    }
  }

  public flushPendingToBucket(): void {
    for (let i = this.flyingCashews.length - 1; i >= 0; i--) {
      const f = this.flyingCashews[i];
      if (!f.countsTowardBucket) continue;
      this.scene.remove(f.mesh);
      this.flyingCashews.splice(i, 1);
      f.onLand?.(f.colorType);
    }
  }

  public update(dt: number): void {
    // Update falling / bouncing cashews only
    for (const id of this.fallingIds) {
      const entity = this.entities.get(id);
      if (!entity || !entity.isFalling) {
        this.fallingIds.delete(id);
        continue;
      }

      entity.velocity.y -= 14.5 * dt;
      entity.group.position.addScaledVector(entity.velocity, dt);
      if (entity.group.position.x < -24.6) {
        entity.group.position.x = -24.6;
        entity.velocity.x = Math.abs(entity.velocity.x) * 0.5;
      } else if (entity.group.position.x > 24.6) {
        entity.group.position.x = 24.6;
        entity.velocity.x = -Math.abs(entity.velocity.x) * 0.5;
      }
      if (entity.group.position.z < -25.3) {
        entity.group.position.z = -25.3;
        entity.velocity.z = Math.abs(entity.velocity.z) * 0.5;
      } else if (entity.group.position.z > 20.2) {
        entity.group.position.z = 20.2;
        entity.velocity.z = -Math.abs(entity.velocity.z) * 0.5;
      }
      entity.group.rotation.x += 4.5 * dt;
      entity.group.rotation.z += 3.2 * dt;

      const floorY =
        this.orchard.getTerrainHeight(entity.group.position.x, entity.group.position.z) + 0.085;
      if (entity.group.position.y <= floorY) {
        const clear = this.orchard.resolveClearGroundPosition(
          entity.group.position.x,
          entity.group.position.z,
          0.22
        );
        entity.group.position.set(clear.x, clear.y + 0.085, clear.z);
        if (entity.bouncesLeft > 0 && Math.abs(entity.velocity.y) > 1.2) {
          entity.velocity.y = Math.abs(entity.velocity.y) * 0.36;
          entity.velocity.x *= 0.55;
          entity.velocity.z *= 0.55;
          entity.bouncesLeft -= 1;
        } else {
          entity.isFalling = false;
          this.fallingIds.delete(id);
          entity.velocity.set(0, 0, 0);
          entity.group.rotation.x = Math.PI * 0.44 + (Math.random() - 0.5) * 0.35;
        }
      }
    }

    // Update flick-to-basket & toss-to-bucket arcs
    for (let i = this.flyingCashews.length - 1; i >= 0; i--) {
      const f = this.flyingCashews[i];
      f.elapsed += dt;
      if (f.elapsed < 0) {
        f.mesh.visible = false;
        continue;
      }
      f.mesh.visible = true;

      if (f.targetResolver) {
        f.end.copy(f.targetResolver());
      }

      const t = Math.min(1, f.elapsed / f.duration);
      f.mesh.position.lerpVectors(f.start, f.end, t);
      f.mesh.position.y += Math.sin(t * Math.PI) * f.arcHeight;
      f.mesh.rotation.x += 12 * dt;
      f.mesh.rotation.y += 8 * dt;

      if (t >= 1) {
        this.scene.remove(f.mesh);
        this.flyingCashews.splice(i, 1);
        f.onLand?.(f.colorType);
      }
    }

    // Update juice / spark / splat particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.velocity.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      const remain = Math.max(0, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(remain);

      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }
}

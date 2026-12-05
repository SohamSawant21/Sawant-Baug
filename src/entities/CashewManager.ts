import * as THREE from 'three';
import { CashewColorType, CashewItem, GameState, ZoneId } from '../game/GameState';
import { CashewTree, OrchardScene } from '../world/OrchardScene';

export type HitPart = 'bonda' | 'rotten' | 'nut';

export interface CashewEntity {
  id: number;
  group: THREE.Group;
  bondaMesh: THREE.Mesh;
  nutMesh: THREE.Mesh;
  colorType: CashewColorType;
  isHeirloom: boolean;
  isRotten: boolean;
  isFalling: boolean;
  isRolling: boolean;
  rollTimer: number;
  velocity: THREE.Vector3;
  bouncesLeft: number;
  isTreeHanging: boolean;
  treeId: number;
}

interface FlyingCashew {
  mesh: THREE.Group;
  colorType: CashewColorType;
  isHeirloom: boolean;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  targetResolver?: () => THREE.Vector3;
  onLand?: (colorType: CashewColorType, isHeirloom: boolean) => void;
  countsTowardBucket: boolean;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

interface ZoneCashewStore {
  zone: ZoneId;
  container: THREE.Group;
  entities: Map<number, CashewEntity>;
  groundEntities: CashewEntity[];
  activePhysicsIds: Set<number>;
  raycastMeshes: THREE.Object3D[];
  initialized: boolean;
}

export class CashewManager {
  private readonly scene: THREE.Scene;
  private readonly orchard: OrchardScene;

  private activeZone: ZoneId = 'courtyard';
  private readonly stores: Record<ZoneId, ZoneCashewStore>;
  private currentStore: ZoneCashewStore;

  private readonly nearbyRaycastTargets: THREE.Object3D[] = [];
  private readonly flyingCashews: FlyingCashew[] = [];
  private readonly particles: SplashParticle[] = [];
  private readonly scratchRollAxis = new THREE.Vector3();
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
  private readonly wildYellowMat: THREE.MeshStandardMaterial;
  private readonly wildRedMat: THREE.MeshStandardMaterial;
  private readonly wildYellowHighlightMat: THREE.MeshStandardMaterial;
  private readonly wildRedHighlightMat: THREE.MeshStandardMaterial;
  private readonly rottenMat: THREE.MeshStandardMaterial;
  private readonly nutMat: THREE.MeshStandardMaterial;

  private readonly yellowJuiceMat: THREE.MeshBasicMaterial;
  private readonly redJuiceMat: THREE.MeshBasicMaterial;
  private readonly wildYellowJuiceMat: THREE.MeshBasicMaterial;
  private readonly wildRedJuiceMat: THREE.MeshBasicMaterial;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly rottenSplatMat: THREE.MeshBasicMaterial;

  constructor(orchard: OrchardScene) {
    this.orchard = orchard;
    this.scene = orchard.scene;

    this.stores = {
      courtyard: this.createZoneStore('courtyard'),
      dongar: this.createZoneStore('dongar')
    };
    this.currentStore = this.stores.courtyard;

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

    // Wild Dongar Kaju richer crimson-gold materials
    this.wildYellowMat = new THREE.MeshStandardMaterial({
      color: 0xe89b1e,
      roughness: 0.38,
      metalness: 0.04
    });
    this.wildRedMat = new THREE.MeshStandardMaterial({
      color: 0xc92a1d,
      roughness: 0.4,
      metalness: 0.04
    });
    this.wildYellowHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xffb83d,
      emissive: 0x854f00,
      emissiveIntensity: 0.58,
      roughness: 0.32,
      metalness: 0.05
    });
    this.wildRedHighlightMat = new THREE.MeshStandardMaterial({
      color: 0xe64030,
      emissive: 0x80150d,
      emissiveIntensity: 0.58,
      roughness: 0.34,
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
    this.wildYellowJuiceMat = new THREE.MeshBasicMaterial({ color: 0xffb338 });
    this.wildRedJuiceMat = new THREE.MeshBasicMaterial({ color: 0xe83b28 });
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8 });
    this.rottenSplatMat = new THREE.MeshBasicMaterial({ color: 0x4e342e });

    this.spawnInitialOrchard(this.stores.courtyard);
  }

  private createZoneStore(zone: ZoneId): ZoneCashewStore {
    return {
      zone,
      container: this.orchard.getZoneCashewRoot(zone),
      entities: new Map(),
      groundEntities: [],
      activePhysicsIds: new Set(),
      raycastMeshes: [],
      initialized: false
    };
  }

  public setActiveZone(zone: ZoneId): void {
    this.setHighlightedCashew(null);
    for (const f of this.flyingCashews) {
      this.scene.remove(f.mesh);
    }
    this.flyingCashews.length = 0;
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
    }
    this.particles.length = 0;
    this.nearbyRaycastTargets.length = 0;

    this.activeZone = zone;
    this.currentStore = this.stores[zone];
    if (!this.currentStore.initialized) {
      this.spawnInitialOrchard(this.currentStore);
    }
  }

  public getRaycastTargets(): THREE.Object3D[] {
    return this.currentStore.raycastMeshes;
  }

  public getNearbyRaycastTargets(
    originX: number,
    originY: number,
    originZ: number,
    maxDist: number
  ): THREE.Object3D[] {
    this.nearbyRaycastTargets.length = 0;
    const r = maxDist + 0.9;
    const rSq = r * r;
    const ground = this.currentStore.groundEntities;
    for (let i = 0; i < ground.length; i++) {
      const entity = ground[i];
      const pos = entity.group.position;
      const dx = pos.x - originX;
      const dy = pos.y - originY;
      const dz = pos.z - originZ;
      if (dx * dx + dy * dy + dz * dz <= rSq) {
        this.nearbyRaycastTargets.push(entity.bondaMesh, entity.nutMesh);
      }
    }
    return this.nearbyRaycastTargets;
  }

  public getEntityById(id: number): CashewEntity | undefined {
    return this.currentStore.entities.get(id);
  }

  private getBondaMaterial(entity: CashewEntity, highlighted: boolean): THREE.MeshStandardMaterial {
    if (entity.isRotten) return this.rottenMat;
    if (entity.isHeirloom) {
      if (highlighted) {
        return entity.colorType === 'yellow' ? this.wildYellowHighlightMat : this.wildRedHighlightMat;
      }
      return entity.colorType === 'yellow' ? this.wildYellowMat : this.wildRedMat;
    }
    if (highlighted) {
      return entity.colorType === 'yellow' ? this.yellowHighlightMat : this.redHighlightMat;
    }
    return entity.colorType === 'yellow' ? this.yellowMat : this.redMat;
  }

  public setHighlightedCashew(id: number | null): void {
    if (this.highlightedId === id) return;

    if (this.highlightedId !== null) {
      const prev = this.currentStore.entities.get(this.highlightedId);
      if (prev && !prev.isRotten) {
        prev.bondaMesh.material = this.getBondaMaterial(prev, false);
      }
    }

    this.highlightedId = id;
    if (id !== null) {
      const next = this.currentStore.entities.get(id);
      if (next && !next.isRotten) {
        next.bondaMesh.material = this.getBondaMaterial(next, true);
      }
    }
  }

  public spawnJuiceBurst(pos: THREE.Vector3, colorType: CashewColorType, isHeirloom = false): void {
    const count = 8 + Math.floor(Math.random() * 5); // 8..12 droplets
    const mat = isHeirloom
      ? colorType === 'yellow'
        ? this.wildYellowJuiceMat
        : this.wildRedJuiceMat
      : colorType === 'yellow'
        ? this.yellowJuiceMat
        : this.redJuiceMat;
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

  private clearStore(store: ZoneCashewStore): void {
    for (const entity of store.entities.values()) {
      store.container.remove(entity.group);
    }
    store.entities.clear();
    store.groundEntities.length = 0;
    store.activePhysicsIds.clear();
    store.raycastMeshes.length = 0;
    store.initialized = false;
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
    this.clearStore(this.stores.courtyard);
    this.clearStore(this.stores.dongar);
    this.nearbyRaycastTargets.length = 0;
    this.orchard.resetTreeShakes();
    this.spawnInitialOrchard(this.currentStore);
  }

  private spawnInitialOrchard(store: ZoneCashewStore): void {
    store.initialized = true;
    const trees = this.orchard.getZoneTrees(store.zone);
    const isDongar = store.zone === 'dongar';

    if (!isDongar) {
      const verandahFront = new THREE.Vector3(0, 0, 14);
      const closestTreeIds = new Set(
        [...trees]
          .sort(
            (a, b) =>
              a.position.distanceToSquared(verandahFront) -
              b.position.distanceToSquared(verandahFront)
          )
          .slice(0, 4)
          .map((t) => t.id)
      );

      for (const tree of trees) {
        if (closestTreeIds.has(tree.id)) {
          const ripeCount = 7 + Math.floor(Math.random() * 2);
          for (let i = 0; i < ripeCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 0.95 + Math.random() * 2.55;
            const x = tree.position.x + Math.cos(angle) * radius;
            const z = tree.position.z + Math.sin(angle) * radius;
            this.spawnGroundCashew(store, x, z, false, tree.id);
          }
          const rottenCount = 1 + Math.floor(Math.random() * 2);
          for (let i = 0; i < rottenCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 1.0 + Math.random() * 2.5;
            const x = tree.position.x + Math.cos(angle) * radius;
            const z = tree.position.z + Math.sin(angle) * radius;
            this.spawnGroundCashew(store, x, z, true, tree.id);
          }
        } else {
          const groundCount = 9 + Math.floor(Math.random() * 3);
          for (let i = 0; i < groundCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 0.85 + Math.random() * 2.75;
            const x = tree.position.x + Math.cos(angle) * radius;
            const z = tree.position.z + Math.sin(angle) * radius;
            const isRotten = Math.random() < 0.15;
            this.spawnGroundCashew(store, x, z, isRotten, tree.id);
          }
        }

        const hangCount = 10 + Math.floor(Math.random() * 4);
        for (let i = 0; i < hangCount; i++) {
          this.spawnHangingCashew(store, tree);
        }
      }
      return;
    }

    // Dongar Slope: Wild Dongar Kaju + natural downhill pre-settle into gullies/pockets
    for (const tree of trees) {
      const groundCount = 8 + Math.floor(Math.random() * 3);
      for (let i = 0; i < groundCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.9 + Math.random() * 2.7;
        const x = tree.position.x + Math.cos(angle) * radius;
        const z = tree.position.z + Math.sin(angle) * radius;
        const isRotten = Math.random() < 0.14;
        const entity = this.spawnGroundCashew(store, x, z, isRotten, tree.id);
        this.preSettleDongarCashew(entity);
      }
      const hangCount = 10 + Math.floor(Math.random() * 4);
      for (let i = 0; i < hangCount; i++) {
        this.spawnHangingCashew(store, tree);
      }
    }
  }

  private preSettleDongarCashew(entity: CashewEntity): void {
    const dt = 0.06;
    for (let step = 0; step < 22; step++) {
      const slope = this.orchard.getDongarSlope(entity.group.position.x, entity.group.position.z);
      const gMag = Math.hypot(slope.dhdx, slope.dhdz);
      if (gMag <= 0.16 && entity.velocity.lengthSq() < 0.01) break;
      this.stepDongarRoll(entity, dt, slope.dhdx, slope.dhdz, gMag);
    }
    entity.velocity.set(0, 0, 0);
    entity.isRolling = false;
  }

  private createCashewEntity(
    store: ZoneCashewStore,
    colorType: CashewColorType,
    isRotten: boolean,
    treeId: number,
    isTreeHanging: boolean
  ): CashewEntity {
    const id = this.nextId++;
    const isHeirloom = store.zone === 'dongar';
    const group = new THREE.Group();
    group.scale.setScalar(isHeirloom ? 1.58 : 1.32);

    const bondaMat = isRotten
      ? this.rottenMat
      : isHeirloom
        ? colorType === 'yellow'
          ? this.wildYellowMat
          : this.wildRedMat
        : colorType === 'yellow'
          ? this.yellowMat
          : this.redMat;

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
      isHeirloom,
      isRotten,
      isFalling: false,
      isRolling: false,
      rollTimer: 0,
      velocity: new THREE.Vector3(),
      bouncesLeft: 0,
      isTreeHanging,
      treeId
    };

    store.entities.set(id, entity);
    if (!isTreeHanging) {
      store.groundEntities.push(entity);
      store.raycastMeshes.push(bondaMesh, nutMesh);
    }
    store.container.add(group);
    return entity;
  }

  private resolveGroundForZone(zone: ZoneId, nx: number, nz: number, radius: number): THREE.Vector3 {
    if (zone === this.activeZone) {
      return this.orchard.resolveClearGroundPosition(nx, nz, radius);
    }
    const bounds = this.orchard.getPlayableBounds(zone);
    const x = THREE.MathUtils.clamp(nx, bounds.minX + radius, bounds.maxX - radius);
    const z = THREE.MathUtils.clamp(nz, bounds.minZ + radius, bounds.maxZ - radius);
    const y =
      zone === 'dongar' ? this.orchard.getDongarHeight(x, z) : this.orchard.getCourtyardHeight(x, z);
    return new THREE.Vector3(x, y, z);
  }

  private spawnGroundCashew(
    store: ZoneCashewStore,
    x: number,
    z: number,
    isRotten: boolean,
    treeId: number
  ): CashewEntity {
    const colorType: CashewColorType = Math.random() < 0.52 ? 'yellow' : 'red';
    const entity = this.createCashewEntity(store, colorType, isRotten, treeId, false);
    const clear = this.resolveGroundForZone(store.zone, x, z, 0.22);
    const restOffset = entity.isHeirloom ? 0.1 : 0.085;

    entity.group.position.set(clear.x, clear.y + restOffset, clear.z);
    entity.group.rotation.set(
      Math.PI * 0.42 + (Math.random() - 0.5) * 0.45,
      Math.random() * Math.PI * 2,
      (Math.random() - 0.5) * 0.6
    );
    return entity;
  }

  private spawnHangingCashew(store: ZoneCashewStore, tree: CashewTree): void {
    const colorType: CashewColorType = Math.random() < 0.5 ? 'yellow' : 'red';
    const entity = this.createCashewEntity(store, colorType, false, tree.id, true);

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

    const store = this.currentStore;
    const bounds = this.orchard.getPlayableBounds(store.zone);
    const targetDrop = 8 + Math.floor(Math.random() * 5);
    let dropped = 0;

    for (const entity of store.entities.values()) {
      if (dropped >= targetDrop) break;
      if (entity.isTreeHanging && entity.treeId === tree.id) {
        entity.isTreeHanging = false;
        entity.isFalling = true;
        entity.isRolling = false;
        entity.rollTimer = 0;
        store.activePhysicsIds.add(entity.id);
        entity.bouncesLeft = 2;
        entity.velocity.set(
          (Math.random() - 0.5) * 2.2,
          -0.6 - Math.random() * 1.2,
          (Math.random() - 0.5) * 2.2
        );
        store.groundEntities.push(entity);
        store.raycastMeshes.push(entity.bondaMesh, entity.nutMesh);
        dropped++;
      }
    }

    while (dropped < targetDrop) {
      const colorType: CashewColorType = Math.random() < 0.52 ? 'yellow' : 'red';
      const entity = this.createCashewEntity(store, colorType, false, tree.id, false);
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.8 + Math.random() * 2.3;
      const sx = THREE.MathUtils.clamp(
        tree.canopyCenter.x + Math.cos(angle) * dist,
        bounds.minX + 0.25,
        bounds.maxX - 0.25
      );
      const sz = THREE.MathUtils.clamp(
        tree.canopyCenter.z + Math.sin(angle) * dist,
        bounds.minZ + 0.25,
        bounds.maxZ - 0.25
      );
      entity.group.position.set(
        sx,
        tree.position.y + 2.6 + Math.random() * 0.9,
        sz
      );
      entity.isFalling = true;
      entity.isRolling = false;
      entity.rollTimer = 0;
      store.activePhysicsIds.add(entity.id);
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
    const store = this.currentStore;
    const entity = store.entities.get(id);
    if (!entity) return null;

    store.container.remove(entity.group);
    store.entities.delete(id);
    store.activePhysicsIds.delete(id);

    const gIdx = store.groundEntities.indexOf(entity);
    if (gIdx !== -1) store.groundEntities.splice(gIdx, 1);

    const bIdx = store.raycastMeshes.indexOf(entity.bondaMesh);
    if (bIdx !== -1) store.raycastMeshes.splice(bIdx, 1);
    const nIdx = store.raycastMeshes.indexOf(entity.nutMesh);
    if (nIdx !== -1) store.raycastMeshes.splice(nIdx, 1);

    return entity;
  }

  public findNearbyRipeBonda(ray: THREE.Ray, maxDist: number): CashewEntity | null {
    let best: CashewEntity | null = null;
    let bestScore = Infinity;

    for (const entity of this.currentStore.groundEntities) {
      if (entity.isRotten) continue;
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

  private createMiniCashewGroup(
    colorType: CashewColorType,
    scale = 1.05,
    isHeirloom = false
  ): THREE.Group {
    const g = new THREE.Group();
    const mat = isHeirloom
      ? colorType === 'yellow'
        ? this.wildYellowMat
        : this.wildRedMat
      : colorType === 'yellow'
        ? this.yellowMat
        : this.redMat;
    const b = new THREE.Mesh(this.bondaGeo, mat);
    const n = new THREE.Mesh(this.nutGeo, this.nutMat);
    n.position.y = -0.1;
    g.add(b, n);
    g.scale.setScalar(isHeirloom ? scale * 1.18 : scale);
    return g;
  }

  public spawnTossToBucket(
    originWorld: THREE.Vector3,
    targetResolver: () => THREE.Vector3,
    colorType: CashewColorType,
    onLand: (colorType: CashewColorType, isHeirloom: boolean) => void,
    isHeirloom = false
  ): void {
    const g = this.createMiniCashewGroup(colorType, 1.05, isHeirloom);
    const start = originWorld.clone().add(new THREE.Vector3(0, 0.12, 0));
    g.position.copy(start);
    this.scene.add(g);

    const initialEnd = targetResolver();
    const dist = start.distanceTo(initialEnd);

    this.flyingCashews.push({
      mesh: g,
      colorType,
      isHeirloom,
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
    items: CashewItem[],
    onEachLand?: (colorType: CashewColorType, isHeirloom: boolean) => void
  ): void {
    const initialEnd = targetResolver();
    const dist = originWorld.distanceTo(initialEnd);
    const duration = THREE.MathUtils.clamp(0.28 + dist * 0.018, 0.28, 0.48);
    const arcHeight = THREE.MathUtils.clamp(0.55 + dist * 0.14, 0.55, 2.35);

    items.forEach((item, i) => {
      const g = this.createMiniCashewGroup(item.colorType, 1.05, item.isHeirloom);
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
        colorType: item.colorType,
        isHeirloom: item.isHeirloom,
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
    items: CashewItem[]
  ): void {
    const visualCount = Math.min(18, Math.max(4, items.length));
    for (let i = 0; i < visualCount; i++) {
      const item = items[i % Math.max(1, items.length)] ?? {
        colorType: i % 2 === 0 ? 'yellow' : 'red',
        isHeirloom: false
      };
      const g = this.createMiniCashewGroup(item.colorType, 0.92, item.isHeirloom);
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
        colorType: item.colorType,
        isHeirloom: item.isHeirloom,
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
      f.onLand?.(f.colorType, f.isHeirloom);
    }
  }

  private stepDongarRoll(
    entity: CashewEntity,
    dt: number,
    dhdx: number,
    dhdz: number,
    gMag: number
  ): void {
    const bounds = this.orchard.getPlayableBounds('dongar');
    if (gMag > 0.14) {
      const accel = 8.4;
      entity.velocity.x += -dhdx * accel * dt;
      entity.velocity.z += -dhdz * accel * dt;
    }

    const damp = Math.exp(-2.3 * dt);
    entity.velocity.x *= damp;
    entity.velocity.z *= damp;

    const speedSq = entity.velocity.x * entity.velocity.x + entity.velocity.z * entity.velocity.z;
    const maxSpeed = 5.5;
    if (speedSq > maxSpeed * maxSpeed) {
      const s = maxSpeed / Math.sqrt(speedSq);
      entity.velocity.x *= s;
      entity.velocity.z *= s;
    }

    let nx = entity.group.position.x + entity.velocity.x * dt;
    let nz = entity.group.position.z + entity.velocity.z * dt;

    // Bounce off playable bounds
    const pad = 0.28;
    if (nx < bounds.minX + pad) {
      nx = bounds.minX + pad;
      entity.velocity.x = Math.abs(entity.velocity.x) * 0.45;
    } else if (nx > bounds.maxX - pad) {
      nx = bounds.maxX - pad;
      entity.velocity.x = -Math.abs(entity.velocity.x) * 0.45;
    }
    if (nz < bounds.minZ + pad) {
      nz = bounds.minZ + pad;
      entity.velocity.z = Math.abs(entity.velocity.z) * 0.45;
    } else if (nz > bounds.maxZ - pad) {
      nz = bounds.maxZ - pad;
      entity.velocity.z = -Math.abs(entity.velocity.z) * 0.45;
    }

    // Lightly bounce off tree trunk & boulder colliders
    const cRadius = 0.18;
    for (const c of this.orchard.circleColliders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minD = c.radius + cRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const ux = dx / d;
        const uz = dz / d;
        nx = c.x + ux * minD;
        nz = c.z + uz * minD;
        const vDotN = entity.velocity.x * ux + entity.velocity.z * uz;
        if (vDotN < 0) {
          entity.velocity.x -= 1.45 * vDotN * ux;
          entity.velocity.z -= 1.45 * vDotN * uz;
          entity.velocity.x *= 0.72;
          entity.velocity.z *= 0.72;
        }
      }
    }

    const restOffset = entity.isHeirloom ? 0.1 : 0.085;
    const ny = this.orchard.getDongarHeight(nx, nz) + restOffset;
    entity.group.position.set(nx, ny, nz);

    const speed = Math.hypot(entity.velocity.x, entity.velocity.z);
    if (speed > 0.04) {
      this.scratchRollAxis.set(entity.velocity.z, 0, -entity.velocity.x).normalize();
      entity.group.rotateOnWorldAxis(this.scratchRollAxis, (speed * dt) / 0.095);
    }
  }

  public update(dt: number): void {
    const store = this.currentStore;
    const bounds = this.orchard.getPlayableBounds(store.zone);
    const pad = 0.25;

    // Update falling / bouncing / rolling cashews only
    for (const id of store.activePhysicsIds) {
      const entity = store.entities.get(id);
      if (!entity || (!entity.isFalling && !entity.isRolling)) {
        store.activePhysicsIds.delete(id);
        continue;
      }

      if (entity.isFalling) {
        entity.velocity.y -= 14.5 * dt;
        entity.group.position.addScaledVector(entity.velocity, dt);
        if (entity.group.position.x < bounds.minX + pad) {
          entity.group.position.x = bounds.minX + pad;
          entity.velocity.x = Math.abs(entity.velocity.x) * 0.5;
        } else if (entity.group.position.x > bounds.maxX - pad) {
          entity.group.position.x = bounds.maxX - pad;
          entity.velocity.x = -Math.abs(entity.velocity.x) * 0.5;
        }
        if (entity.group.position.z < bounds.minZ + pad) {
          entity.group.position.z = bounds.minZ + pad;
          entity.velocity.z = Math.abs(entity.velocity.z) * 0.5;
        } else if (entity.group.position.z > bounds.maxZ - pad) {
          entity.group.position.z = bounds.maxZ - pad;
          entity.velocity.z = -Math.abs(entity.velocity.z) * 0.5;
        }
        entity.group.rotation.x += 4.5 * dt;
        entity.group.rotation.z += 3.2 * dt;

        const restOffset = entity.isHeirloom ? 0.1 : 0.085;
        const floorY =
          this.orchard.getTerrainHeight(entity.group.position.x, entity.group.position.z) +
          restOffset;
        if (entity.group.position.y <= floorY) {
          const clear = this.orchard.resolveClearGroundPosition(
            entity.group.position.x,
            entity.group.position.z,
            0.22
          );
          entity.group.position.set(clear.x, clear.y + restOffset, clear.z);
          if (entity.bouncesLeft > 0 && Math.abs(entity.velocity.y) > 1.2) {
            entity.velocity.y = Math.abs(entity.velocity.y) * 0.36;
            entity.velocity.x *= 0.6;
            entity.velocity.z *= 0.6;
            entity.bouncesLeft -= 1;
          } else {
            entity.isFalling = false;
            entity.velocity.y = 0;
            if (store.zone === 'dongar') {
              entity.isRolling = true;
              entity.rollTimer = 0;
            } else {
              store.activePhysicsIds.delete(id);
              entity.velocity.set(0, 0, 0);
              entity.group.rotation.x = Math.PI * 0.44 + (Math.random() - 0.5) * 0.35;
            }
          }
        }
      } else if (entity.isRolling) {
        entity.rollTimer += dt;
        const slope = this.orchard.getGroundSlope(entity.group.position.x, entity.group.position.z);
        const gMag = Math.hypot(slope.dhdx, slope.dhdz);
        this.stepDongarRoll(entity, dt, slope.dhdx, slope.dhdz, gMag);

        const speed = Math.hypot(entity.velocity.x, entity.velocity.z);
        if ((speed < 0.08 && gMag < 0.22) || entity.rollTimer >= 3.5) {
          entity.isRolling = false;
          entity.velocity.set(0, 0, 0);
          store.activePhysicsIds.delete(id);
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
        f.onLand?.(f.colorType, f.isHeirloom);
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

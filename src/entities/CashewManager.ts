import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CashewColorType, CashewItem, GameState, ZoneId } from '../game/GameState';
import { CashewTree, OrchardScene } from '../world/OrchardScene';

export type HitPart = 'bonda' | 'rotten' | 'nut' | 'leaf_mound' | 'kokum';

export interface LeafMoundEntity {
  id: number;
  spotIndex: number;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  nudgeTimer: number;
  baseScale: THREE.Vector3;
}

export interface KokumEntity {
  id: number;
  group: THREE.Group;
  fruitMesh: THREE.Mesh;
}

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
  isLeaf?: boolean;
  spinRate?: number;
}

interface ZoneCashewStore {
  zone: ZoneId;
  container: THREE.Group;
  entities: Map<number, CashewEntity>;
  groundEntities: CashewEntity[];
  activePhysicsIds: Set<number>;
  raycastMeshes: THREE.Object3D[];
  leafMounds: Map<number, LeafMoundEntity>;
  kokums: Map<number, KokumEntity>;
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
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private nextId = 1;
  private highlightedId: number | null = null;
  private highlightedKokumId: number | null = null;

  private readonly bondaGeo: THREE.LatheGeometry;
  private readonly nutGeo: THREE.TubeGeometry;
  private readonly kokumGeo: THREE.DodecahedronGeometry;
  private readonly calyxGeo: THREE.ConeGeometry;
  private readonly leafMoundGeo: THREE.BufferGeometry;
  private readonly leafScatterGeo: THREE.PlaneGeometry;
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
  private readonly kokumMat: THREE.MeshLambertMaterial;
  private readonly kokumHighlightMat: THREE.MeshLambertMaterial;
  private readonly calyxMat: THREE.MeshLambertMaterial;
  private readonly leafMoundMat: THREE.MeshLambertMaterial;
  private readonly leafScatterMats: THREE.MeshLambertMaterial[];

  private readonly yellowJuiceMat: THREE.MeshBasicMaterial;
  private readonly redJuiceMat: THREE.MeshBasicMaterial;
  private readonly wildYellowJuiceMat: THREE.MeshBasicMaterial;
  private readonly wildRedJuiceMat: THREE.MeshBasicMaterial;
  private readonly kokumJuiceMat: THREE.MeshBasicMaterial;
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
    this.kokumGeo = new THREE.DodecahedronGeometry(0.088, 0);
    this.calyxGeo = new THREE.ConeGeometry(0.032, 0.045, 5);
    this.leafScatterGeo = new THREE.PlaneGeometry(0.24, 0.14);
    this.leafMoundGeo = this.buildLeafMoundGeometry();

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

    this.kokumMat = new THREE.MeshLambertMaterial({ color: 0x5b1933, flatShading: true });
    this.kokumHighlightMat = new THREE.MeshLambertMaterial({
      color: 0x7d2346,
      emissive: 0x420b20,
      emissiveIntensity: 0.55,
      flatShading: true
    });
    this.calyxMat = new THREE.MeshLambertMaterial({ color: 0x3b6327 });
    this.leafMoundMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.leafScatterMats = [
      new THREE.MeshLambertMaterial({ color: 0xb5863a, side: THREE.DoubleSide }),
      new THREE.MeshLambertMaterial({ color: 0x9c5328, side: THREE.DoubleSide }),
      new THREE.MeshLambertMaterial({ color: 0x703c1f, side: THREE.DoubleSide })
    ];

    this.yellowJuiceMat = new THREE.MeshBasicMaterial({ color: 0xffd233 });
    this.redJuiceMat = new THREE.MeshBasicMaterial({ color: 0xf2582c });
    this.wildYellowJuiceMat = new THREE.MeshBasicMaterial({ color: 0xffb338 });
    this.wildRedJuiceMat = new THREE.MeshBasicMaterial({ color: 0xe83b28 });
    this.kokumJuiceMat = new THREE.MeshBasicMaterial({ color: 0x781f42 });
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8 });
    this.rottenSplatMat = new THREE.MeshBasicMaterial({ color: 0x4e342e });

    this.spawnInitialOrchard(this.stores.courtyard);
  }

  private buildLeafMoundGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const specs: [number, number, number, number, number, number][] = [
      [0, 0.12, 0, 0.72, 0.34, 0.68],
      [-0.36, 0.08, 0.22, 0.48, 0.24, 0.46],
      [0.34, 0.08, 0.18, 0.46, 0.23, 0.48],
      [0.06, 0.08, -0.34, 0.5, 0.25, 0.44],
      [-0.08, 0.24, 0.04, 0.38, 0.22, 0.36]
    ];
    const palette = [0xb37f38, 0x995328, 0x723d20, 0xc39448, 0xa86832];
    const tmpCol = new THREE.Color();
    const dummy = new THREE.Object3D();

    specs.forEach(([x, y, z, sx, sy, sz], i) => {
      const g = new THREE.DodecahedronGeometry(1.0, 0).toNonIndexed();
      dummy.position.set(x, y, z);
      dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      g.applyMatrix4(dummy.matrix);
      g.computeVertexNormals();
      if (g.attributes.uv) g.deleteAttribute('uv');
      const count = g.attributes.position.count;
      const colors = new Float32Array(count * 3);
      tmpCol.setHex(palette[i % palette.length]);
      for (let v = 0; v < count; v++) {
        colors[v * 3] = tmpCol.r;
        colors[v * 3 + 1] = tmpCol.g;
        colors[v * 3 + 2] = tmpCol.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(g);
    });

    const merged = mergeGeometries(parts, false)!;
    parts.forEach((p) => p.dispose());
    return merged;
  }

  private createZoneStore(zone: ZoneId): ZoneCashewStore {
    return {
      zone,
      container: this.orchard.getZoneCashewRoot(zone),
      entities: new Map(),
      groundEntities: [],
      activePhysicsIds: new Set(),
      raycastMeshes: [],
      leafMounds: new Map(),
      kokums: new Map(),
      initialized: false
    };
  }

  public setActiveZone(zone: ZoneId, gameState?: GameState): void {
    this.setHighlightedCashew(null);
    this.setHighlightedKokum(null);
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
      this.spawnInitialOrchard(this.currentStore, gameState);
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
    const r = maxDist + 1.1;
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
    for (const mound of this.currentStore.leafMounds.values()) {
      const dx = mound.position.x - originX;
      const dy = mound.position.y - originY;
      const dz = mound.position.z - originZ;
      if (dx * dx + dy * dy + dz * dz <= rSq) {
        this.nearbyRaycastTargets.push(mound.mesh);
      }
    }
    for (const kokum of this.currentStore.kokums.values()) {
      const pos = kokum.group.position;
      const dx = pos.x - originX;
      const dy = pos.y - originY;
      const dz = pos.z - originZ;
      if (dx * dx + dy * dy + dz * dz <= rSq) {
        this.nearbyRaycastTargets.push(kokum.fruitMesh);
      }
    }
    return this.nearbyRaycastTargets;
  }

  public setHighlightedKokum(id: number | null): void {
    if (this.highlightedKokumId === id) return;
    if (this.highlightedKokumId !== null) {
      const prev = this.currentStore.kokums.get(this.highlightedKokumId);
      if (prev) prev.fruitMesh.material = this.kokumMat;
    }
    this.highlightedKokumId = id;
    if (id !== null) {
      const next = this.currentStore.kokums.get(id);
      if (next) next.fruitMesh.material = this.kokumHighlightMat;
    }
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
    for (const mound of store.leafMounds.values()) {
      store.container.remove(mound.mesh);
    }
    for (const kokum of store.kokums.values()) {
      store.container.remove(kokum.group);
    }
    store.entities.clear();
    store.groundEntities.length = 0;
    store.activePhysicsIds.clear();
    store.raycastMeshes.length = 0;
    store.leafMounds.clear();
    store.kokums.clear();
    store.initialized = false;
  }

  public respawnAll(gameState?: GameState): void {
    this.highlightedId = null;
    this.highlightedKokumId = null;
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
    this.spawnInitialOrchard(this.currentStore, gameState);
  }

  private spawnInitialOrchard(store: ZoneCashewStore, gameState?: GameState): void {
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
    const isWindyNight = Boolean(gameState?.upperTerraceUnlocked && gameState.dailyMandiBonus === 'windy_night');
    for (const tree of trees) {
      const baseGroundCount = 8 + Math.floor(Math.random() * 3);
      const groundCount = isWindyNight ? Math.round(baseGroundCount * 1.3) : baseGroundCount;
      for (let i = 0; i < groundCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.9 + Math.random() * 2.7;
        const x = tree.position.x + Math.cos(angle) * radius;
        const z = tree.position.z + Math.sin(angle) * radius;
        const isRotten = Math.random() < (isWindyNight ? 0.1 : 0.14);
        const entity = this.spawnGroundCashew(store, x, z, isRotten, tree.id);
        this.preSettleDongarCashew(entity);
      }
      const hangCount = 10 + Math.floor(Math.random() * 4);
      for (let i = 0; i < hangCount; i++) {
        this.spawnHangingCashew(store, tree);
      }
    }

    // Spawn 9 windblown dry-leaf mounds (plus 2 bonus mounds on Windy Night mornings)
    const moundSpots: [number, number][] = [
      [-6.8, -15.5],
      [-5.8, -7.0],
      [6.2, -16.5],
      [5.8, -7.5],
      [-14.5, -1.5],
      [12.5, -2.0],
      [-0.8, -11.5],
      [-11.8, -23.5],
      [10.8, -24.0]
    ];
    if (isWindyNight) {
      moundSpots.push([-5.6, -24.5], [5.4, -22.5]);
    }
    const sweptSet = new Set(gameState?.sweptLeafMoundIndices ?? []);
    moundSpots.forEach(([mx, mz], idx) => {
      if (sweptSet.has(idx)) return;
      this.spawnLeafMound(store, mx, mz, idx);
    });
  }

  private spawnLeafMound(store: ZoneCashewStore, x: number, z: number, seed: number): void {
    const id = this.nextId++;
    const clear = this.resolveGroundForZone(store.zone, x, z, 0.72);
    const slope = this.orchard.getDongarSlope(clear.x, clear.z);

    const mesh = new THREE.Mesh(this.leafMoundGeo, this.leafMoundMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.position.set(clear.x, clear.y - 0.03, clear.z);
    mesh.quaternion.setFromUnitVectors(this.scratchUp, slope.normal);
    mesh.rotateY(seed * 1.15);

    const sx = 0.92 + (seed % 3) * 0.14;
    const sy = 0.95 + (seed % 2) * 0.15;
    const sz = 0.92 + ((seed + 1) % 3) * 0.14;
    mesh.scale.set(sx, sy, sz);
    mesh.userData.hitPart = 'leaf_mound' satisfies HitPart;
    mesh.userData.cashewId = id;

    store.container.add(mesh);
    store.leafMounds.set(id, {
      id,
      spotIndex: seed,
      mesh,
      position: mesh.position.clone(),
      nudgeTimer: 0,
      baseScale: new THREE.Vector3(sx, sy, sz)
    });
  }

  public nudgeLeafMound(id: number): void {
    const mound = this.currentStore.leafMounds.get(id);
    if (!mound) return;
    mound.nudgeTimer = 0.25;
  }

  public sweepLeafMound(id: number): { cashewsRevealed: number; kokumRevealed: number; spotIndex: number } {
    const store = this.currentStore;
    const mound = store.leafMounds.get(id);
    if (!mound) return { cashewsRevealed: 0, kokumRevealed: 0, spotIndex: -1 };

    const pos = mound.position.clone();
    store.container.remove(mound.mesh);
    store.leafMounds.delete(id);

    // Burst of 14 dry-leaf scatter particles tumbling downhill
    const slope = this.orchard.getDongarSlope(pos.x, pos.z);
    for (let i = 0; i < 14; i++) {
      const mat = this.leafScatterMats[i % this.leafScatterMats.length];
      const leafMesh = new THREE.Mesh(this.leafScatterGeo, mat);
      leafMesh.castShadow = false;
      leafMesh.receiveShadow = false;
      leafMesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.85,
        pos.y + 0.18 + Math.random() * 0.2,
        pos.z + (Math.random() - 0.5) * 0.85
      );
      leafMesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const s = 0.8 + Math.random() * 0.6;
      leafMesh.scale.setScalar(s);
      this.scene.add(leafMesh);

      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 1.8;
      this.particles.push({
        mesh: leafMesh,
        velocity: new THREE.Vector3(
          Math.cos(ang) * spd - slope.dhdx * 2.1,
          1.4 + Math.random() * 1.6,
          Math.sin(ang) * spd - slope.dhdz * 2.1
        ),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
        gravity: 6.2,
        isLeaf: true,
        spinRate: (Math.random() - 0.5) * 14
      });
    }

    // Reveal 4 to 6 fresh Wild Dongar Kaju popping slightly upward & settling downhill
    const revealCount = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < revealCount; i++) {
      const colorType: CashewColorType = Math.random() < 0.5 ? 'yellow' : 'red';
      const entity = this.createCashewEntity(store, colorType, false, 0, false);
      const ang = (i / revealCount) * Math.PI * 2 + Math.random() * 0.5;
      const r = 0.22 + Math.random() * 0.45;
      const rx = pos.x + Math.cos(ang) * r;
      const rz = pos.z + Math.sin(ang) * r;
      const ry = this.orchard.getDongarWorldHeight(rx, rz) + 0.16;
      entity.group.position.set(rx, ry, rz);
      entity.isFalling = true;
      entity.isRolling = false;
      entity.rollTimer = 0;
      entity.bouncesLeft = 1;
      entity.velocity.set(
        Math.cos(ang) * (0.5 + Math.random() * 0.7),
        1.4 + Math.random() * 0.9,
        Math.sin(ang) * (0.5 + Math.random() * 0.7)
      );
      store.activePhysicsIds.add(entity.id);
    }

    // ~45% chance of 1–2 Bonus Wild Kokum fruits right inside the cleared spot
    let kokumRevealed = 0;
    if (Math.random() < 0.45) {
      kokumRevealed = Math.random() < 0.35 ? 2 : 1;
      for (let k = 0; k < kokumRevealed; k++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 0.18 + k * 0.28;
        this.spawnKokum(store, pos.x + Math.cos(ang) * r, pos.z + Math.sin(ang) * r);
      }
    }

    return { cashewsRevealed: revealCount, kokumRevealed, spotIndex: mound.spotIndex };
  }

  private spawnKokum(store: ZoneCashewStore, x: number, z: number): void {
    const id = this.nextId++;
    const clear = this.resolveGroundForZone(store.zone, x, z, 0.22);
    const group = new THREE.Group();
    group.position.set(clear.x, clear.y + 0.1, clear.z);
    group.scale.setScalar(1.35);

    const fruitMesh = new THREE.Mesh(this.kokumGeo, this.kokumMat);
    fruitMesh.scale.set(1.08, 0.92, 1.08);
    fruitMesh.castShadow = false;
    fruitMesh.receiveShadow = false;
    fruitMesh.userData.hitPart = 'kokum' satisfies HitPart;
    fruitMesh.userData.cashewId = id;
    group.add(fruitMesh);

    const calyx = new THREE.Mesh(this.calyxGeo, this.calyxMat);
    calyx.position.y = 0.088;
    calyx.rotation.x = Math.PI;
    calyx.castShadow = false;
    calyx.receiveShadow = false;
    group.add(calyx);

    store.container.add(group);
    store.kokums.set(id, { id, group, fruitMesh });
  }

  public collectKokum(id: number): THREE.Vector3 | null {
    if (this.highlightedKokumId === id) {
      this.highlightedKokumId = null;
    }
    const store = this.currentStore;
    const kokum = store.kokums.get(id);
    if (!kokum) return null;

    const pos = kokum.group.position.clone();
    store.container.remove(kokum.group);
    store.kokums.delete(id);

    // Deep-plum juice burst
    for (let i = 0; i < 9; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, this.kokumJuiceMat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.0 + Math.random() * 1.8;
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(ang) * spd, 1.4 + Math.random() * 1.6, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.34 + Math.random() * 0.12,
        gravity: 9.0
      });
    }
    return pos;
  }

  private preSettleDongarCashew(entity: CashewEntity): void {
    const dt = 0.06;
    for (let step = 0; step < 22; step++) {
      const slope = this.orchard.getDongarSlope(entity.group.position.x, entity.group.position.z);
      const gMag = Math.hypot(slope.dhdx, slope.dhdz);
      if (gMag <= 0.16 && entity.velocity.lengthSq() < 0.01) break;
      this.stepDongarRoll(entity, dt, slope.dhdx, slope.dhdz, gMag, false);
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
    items: CashewItem[],
    totalSpanSeconds?: number
  ): void {
    const visualCount = Math.min(18, Math.max(4, items.length));
    const flightBase = totalSpanSeconds ? 0.34 : 0.28;
    const staggerStep =
      totalSpanSeconds && visualCount > 1
        ? Math.max(0.022, (totalSpanSeconds - flightBase - 0.08) / (visualCount - 1))
        : 0.022;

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
        elapsed: -i * staggerStep,
        duration: flightBase + Math.random() * 0.08,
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
    gMag: number,
    hasCatchBunds: boolean,
    hasRopePulley = false
  ): boolean {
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

    const prevX = entity.group.position.x;
    const prevZ = entity.group.position.z;
    let nx = prevX + entity.velocity.x * dt;
    let nz = prevZ + entity.velocity.z * dt;

    // Woven Bamboo Catch-Bund interception (traps rolling cashews along the uphill face)
    let trappedByBund = false;
    if (hasCatchBunds) {
      const bunds = this.orchard.catchBundSegments;
      for (let i = 0; i < bunds.length; i++) {
        const b = bunds[i];
        const abx = b.bx - b.ax;
        const abz = b.bz - b.az;
        const abLenSq = abx * abx + abz * abz;
        if (abLenSq <= 0.0001) continue;
        const tProj = THREE.MathUtils.clamp(
          ((nx - b.ax) * abx + (nz - b.az) * abz) / abLenSq,
          0,
          1
        );
        const cx = b.ax + abx * tProj;
        const cz = b.az + abz * tProj;
        const distPrev = (prevX - cx) * b.normalX + (prevZ - cz) * b.normalZ;
        const distNow = (nx - cx) * b.normalX + (nz - cz) * b.normalZ;
        const movingDownhill = entity.velocity.x * b.normalX + entity.velocity.z * b.normalZ < 0;

        if (
          movingDownhill &&
          distPrev >= -0.25 &&
          distNow <= 0.18 &&
          Math.hypot(nx - cx, nz - cz) <= 0.48
        ) {
          const abLen = Math.sqrt(abLenSq);
          const tanX = abx / abLen;
          const tanZ = abz / abLen;
          const scatter = (Math.random() - 0.5) * 0.22;
          const uphillOff = 0.17 + Math.random() * 0.08;
          nx = cx + b.normalX * uphillOff + tanX * scatter;
          nz = cz + b.normalZ * uphillOff + tanZ * scatter;
          entity.velocity.multiplyScalar(0.08);
          trappedByBund = true;
          break;
        }
      }
    }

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

    // Lightly bounce off tree trunk, boulder & active pulley post colliders
    const cRadius = 0.18;
    const bounceCircleColliders = (colliders: { x: number; z: number; radius: number }[]) => {
      for (const c of colliders) {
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
    };
    bounceCircleColliders(this.orchard.circleColliders);
    if (hasRopePulley) {
      bounceCircleColliders(this.orchard.dongarPulleyColliders);
    }

    const restOffset = entity.isHeirloom ? 0.1 : 0.085;
    const ny = this.orchard.getDongarHeight(nx, nz) + restOffset;
    entity.group.position.set(nx, ny, nz);

    const speed = Math.hypot(entity.velocity.x, entity.velocity.z);
    if (speed > 0.04) {
      this.scratchRollAxis.set(entity.velocity.z, 0, -entity.velocity.x).normalize();
      entity.group.rotateOnWorldAxis(this.scratchRollAxis, (speed * dt) / 0.095);
    }

    return trappedByBund;
  }

  public update(dt: number, hasCatchBunds = false, hasRopePulley = false): void {
    const store = this.currentStore;
    const bounds = this.orchard.getPlayableBounds(store.zone);
    const pad = 0.25;

    // Gentle nudge animation for poked dry-leaf mounds
    for (const mound of store.leafMounds.values()) {
      if (mound.nudgeTimer > 0) {
        mound.nudgeTimer = Math.max(0, mound.nudgeTimer - dt);
        const w = Math.sin((mound.nudgeTimer / 0.25) * Math.PI * 3) * 0.08;
        mound.mesh.scale.set(
          mound.baseScale.x * (1 + w),
          mound.baseScale.y * (1 - w * 0.6),
          mound.baseScale.z * (1 + w)
        );
      } else if (mound.mesh.scale.x !== mound.baseScale.x) {
        mound.mesh.scale.copy(mound.baseScale);
      }
    }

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
        const trapped = this.stepDongarRoll(
          entity,
          dt,
          slope.dhdx,
          slope.dhdz,
          gMag,
          hasCatchBunds,
          hasRopePulley
        );

        const speed = Math.hypot(entity.velocity.x, entity.velocity.z);
        if (trapped || (speed < 0.08 && gMag < 0.22) || entity.rollTimer >= 3.5) {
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

    // Update juice / spark / splat / dry-leaf scatter particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.velocity.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.velocity, dt);
      if (p.isLeaf && p.spinRate) {
        p.mesh.rotation.x += p.spinRate * dt;
        p.mesh.rotation.z += p.spinRate * 0.7 * dt;
      }
      const remain = Math.max(0, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(remain);

      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }
}

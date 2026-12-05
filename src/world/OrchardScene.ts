import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DEMO_GOAL_RUPEES,
  GameState,
  GraphicsQuality,
  MANDI_BONUSES,
  MandiBonusId,
  ZoneId
} from '../game/GameState';

export type InteractableType =
  | 'crate'
  | 'shop'
  | 'mat'
  | 'scale'
  | 'terrace_gate'
  | 'travel_dongar'
  | 'travel_courtyard'
  | 'rope_pulley'
  | 'niro_press'
  | 'drum_roaster'
  | 'mandi_board';

export interface CatchBundSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  normalX: number;
  normalZ: number;
}

export interface GroundSlope {
  dhdx: number;
  dhdz: number;
  normal: THREE.Vector3;
}

export interface PlayableBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CashewTree {
  id: number;
  group: THREE.Group;
  canopyGroup: THREE.Group;
  position: THREE.Vector3;
  trunkRadius: number;
  canopyCenter: THREE.Vector3;
  canopyRadius: number;
  shakeTimer: number;
  shakesLeft: number;
}

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface PalmSway {
  crown: THREE.Group;
  phase: number;
  speed: number;
}

interface SoaringBird {
  centerX: number;
  centerZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  scale: number;
}

export interface OccluderEntry {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  radius: number;
}

export interface TreeCanopyEntry {
  mesh: THREE.Object3D;
  x: number;
  z: number;
  radius: number;
}

interface ZoneData {
  id: ZoneId;
  root: THREE.Group;
  cashewRoot: THREE.Group;
  trees: CashewTree[];
  interactables: THREE.Object3D[];
  treeCanopyTargets: THREE.Object3D[];
  treeCanopyEntries: TreeCanopyEntry[];
  occluders: THREE.Object3D[];
  occluderEntries: OccluderEntry[];
  circleColliders: ColliderCircle[];
  boxColliders: ColliderBox[];
  bounds: PlayableBounds;
  spawnPose: { x: number; z: number; yaw: number; pitch: number };
  shadowCenter: THREE.Vector3;
  shadowHalfExtent: number;
  workbenchPos: THREE.Vector3;
  cratePos: THREE.Vector3;
  matPos: THREE.Vector3;
  scalePos: THREE.Vector3;
  terraceGatePos: THREE.Vector3;
  travelSignPos: THREE.Vector3;
  pulleyPos: THREE.Vector3;
  niroPressPos: THREE.Vector3;
  drumRoasterPos: THREE.Vector3;
  mandiBoardPos: THREE.Vector3;
  lanternLights: THREE.PointLight[];
  palmSways: PalmSway[];
  leafInst: THREE.InstancedMesh | null;
  grassInst: THREE.InstancedMesh | null;
  extShrubInst: THREE.InstancedMesh | null;
  dustMotes: THREE.Points | null;
  totalLeafCount: number;
  totalGrassCount: number;
  totalExtShrubCount: number;
  birdsInst: THREE.InstancedMesh | null;
  birds: SoaringBird[];
  birdTime: number;
  cratePileGroup: THREE.Group | null;
  crateInstancedMesh: THREE.InstancedMesh | null;
  matRolledMesh: THREE.Mesh | null;
  matUnrolledGroup: THREE.Group | null;
  matCashewsGroup: THREE.Group | null;
  matInstancedMesh: THREE.InstancedMesh | null;
  matInstancedMat: THREE.MeshStandardMaterial | null;
  matProgressSprite: THREE.Sprite | null;
  matProgressCanvas: HTMLCanvasElement | null;
  matProgressTex: THREE.CanvasTexture | null;
  scalePanGroup: THREE.Group | null;
}

export class OrchardScene {
  public readonly scene: THREE.Scene;
  public activeZone: ZoneId = 'courtyard';

  private readonly courtyardData: ZoneData;
  private readonly dongarData: ZoneData;
  private currentZone: ZoneData;

  public readonly terraceBarCollider: ColliderBox = {
    minX: -1.7,
    maxX: 1.7,
    minZ: -26.0,
    maxZ: -25.6
  };

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private skyMat!: THREE.ShaderMaterial;

  private readonly dustTimeUniform = { value: 0 };
  private readonly interiorBoulderSpots: THREE.Vector3[] = [];
  private seaMesh!: THREE.Mesh;
  private seaTex!: THREE.CanvasTexture;
  private shadowUpdater?: () => void;
  private shadowThrottleTimer = 0;
  private readonly lastShadowSunDir = new THREE.Vector3();
  private prevShadowEnabled: boolean | null = null;
  private prevShadowType: THREE.ShadowMapType | null = null;
  private currentQuality: GraphicsQuality = 'balanced';

  private terraceBarPivot!: THREE.Group;
  private courtyardTravelSignGroup!: THREE.Group;
  private tutorialMarkerGroup!: THREE.Group;

  // Sprint 2B Dongar Slope structures
  private dongarCatchBundsGroup!: THREE.Group;
  public readonly catchBundSegments: CatchBundSegment[] = [];
  private dongarPulleyGroup!: THREE.Group;
  private pulleyCartGroup!: THREE.Group;
  private pulleyCartCashewGroup!: THREE.Group;
  private pulleyCurve!: THREE.QuadraticBezierCurve3;
  private readonly pulleyPosScratch = new THREE.Vector3();

  // Sprint 2C Verandah / Kopi Processing, Morning Mandi Chalkboard & Restored Cart
  private dongarNiroPressGroup!: THREE.Group;
  private niroScrewGroup!: THREE.Group;
  private niroTrayBottlesGroup!: THREE.Group;
  private niroTrayBottleMeshes: THREE.Object3D[] = [];
  private niroActiveAnimPhase = 0;

  private dongarRoasterGroup!: THREE.Group;
  private roasterDrumGroup!: THREE.Group;
  private roasterEmberMat!: THREE.MeshStandardMaterial;
  private roasterTrayCashewsGroup!: THREE.Group;
  private roasterActiveAnimPhase = 0;

  private dongarMandiCartGroup!: THREE.Group;
  private courtyardMandiBoardGroup!: THREE.Group;
  private dongarMandiBoardGroup!: THREE.Group;
  private mandiBoardCanvas!: HTMLCanvasElement;
  private mandiBoardTex!: THREE.CanvasTexture;
  private mandiBoardFaceMat!: THREE.MeshLambertMaterial;
  private lastChalkboardKey = '';

  public readonly niroPressCollider: ColliderBox = {
    minX: -6.75,
    maxX: -5.25,
    minZ: 13.55,
    maxZ: 14.85
  };
  public readonly drumRoasterCollider: ColliderBox = {
    minX: -9.2,
    maxX: -7.6,
    minZ: 13.3,
    maxZ: 14.7
  };
  public readonly mandiCartCollider: ColliderBox = {
    minX: 11.7,
    maxX: 15.9,
    minZ: 12.9,
    maxZ: 16.7
  };
  public readonly dongarMandiBoardCollider: ColliderBox = {
    minX: 5.2,
    maxX: 6.2,
    minZ: 13.3,
    maxZ: 14.1
  };
  public readonly courtyardMandiBoardCollider: ColliderBox = {
    minX: 12.4,
    maxX: 13.4,
    minZ: 15.4,
    maxZ: 16.2
  };
  public readonly courtyardTravelSignCollider: ColliderCircle = {
    x: 2.5,
    z: -24.9,
    radius: 0.32
  };
  public readonly dongarPulleyColliders: ColliderCircle[] = [];

  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchSunDir = new THREE.Vector3();
  private readonly scratchColorA = new THREE.Color();
  private readonly scratchColorB = new THREE.Color();
  private readonly scratchTopCol = new THREE.Color();
  private readonly scratchHorizCol = new THREE.Color();
  private readonly scratchFogCol = new THREE.Color();
  private readonly scratchSunCol = new THREE.Color();
  private readonly scratchSlope: GroundSlope = {
    dhdx: 0,
    dhdz: 0,
    normal: new THREE.Vector3(0, 1, 0)
  };
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchQuat = new THREE.Quaternion();

  private readonly dlMorningTop = new THREE.Color(0x58a8eb);
  private readonly dlNoonTop = new THREE.Color(0x6ab7f5);
  private readonly dlSunsetTop = new THREE.Color(0x3a2449);
  private readonly dlMorningHoriz = new THREE.Color(0xf6d5a8);
  private readonly dlNoonHoriz = new THREE.Color(0xede1bc);
  private readonly dlSunsetHoriz = new THREE.Color(0xe86a33);
  private readonly dlMorningFog = new THREE.Color(0xf0d5ae);
  private readonly dlNoonFog = new THREE.Color(0xeadfc0);
  private readonly dlSunsetFog = new THREE.Color(0xc96033);
  private readonly dlMorningSun = new THREE.Color(0xfff3d6);
  private readonly dlNoonSun = new THREE.Color(0xfff7e2);
  private readonly dlSunsetSun = new THREE.Color(0xff8c42);
  private readonly matWetColor = new THREE.Color(0x6d5c50);
  private readonly matDriedColor = new THREE.Color(0xcda66e);
  private readonly matWildWetColor = new THREE.Color(0x7c3e26);
  private readonly matWildDriedColor = new THREE.Color(0xd99e4e);

  private lastCrateVisualSig = '';
  private lastMatVisualKey = '';
  private lastMatSpriteKey = '';

  public get trees(): CashewTree[] {
    return this.currentZone.trees;
  }
  public get interactables(): THREE.Object3D[] {
    return this.currentZone.interactables;
  }
  public get treeCanopyTargets(): THREE.Object3D[] {
    return this.currentZone.treeCanopyTargets;
  }
  public get treeCanopyEntries(): TreeCanopyEntry[] {
    return this.currentZone.treeCanopyEntries;
  }
  public get occluders(): THREE.Object3D[] {
    return this.currentZone.occluders;
  }
  public get occluderEntries(): OccluderEntry[] {
    return this.currentZone.occluderEntries;
  }
  public get circleColliders(): ColliderCircle[] {
    return this.currentZone.circleColliders;
  }
  public get boxColliders(): ColliderBox[] {
    return this.currentZone.boxColliders;
  }
  public get workbenchPos(): THREE.Vector3 {
    return this.currentZone.workbenchPos;
  }
  public get cratePos(): THREE.Vector3 {
    return this.currentZone.cratePos;
  }
  public get matPos(): THREE.Vector3 {
    return this.currentZone.matPos;
  }
  public get scalePos(): THREE.Vector3 {
    return this.currentZone.scalePos;
  }
  public get terraceGatePos(): THREE.Vector3 {
    return this.currentZone.terraceGatePos;
  }
  public get travelSignPos(): THREE.Vector3 {
    return this.currentZone.travelSignPos;
  }
  public get pulleyPos(): THREE.Vector3 {
    return this.currentZone.pulleyPos;
  }
  public get niroPressPos(): THREE.Vector3 {
    return this.currentZone.niroPressPos;
  }
  public get drumRoasterPos(): THREE.Vector3 {
    return this.currentZone.drumRoasterPos;
  }
  public get mandiBoardPos(): THREE.Vector3 {
    return this.currentZone.mandiBoardPos;
  }

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xf0d5ae, 0.0085);

    this.courtyardData = this.createZoneData('courtyard', {
      bounds: { minX: -24.8, maxX: 24.8, minZ: -25.4, maxZ: 20.5 },
      spawnPose: { x: 0, z: 11.2, yaw: 0, pitch: -0.12 },
      shadowCenter: new THREE.Vector3(0, 0, -2),
      shadowHalfExtent: 28,
      workbenchPos: new THREE.Vector3(0.2, 0, 15.6),
      cratePos: new THREE.Vector3(-4.2, 0, 15.2),
      matPos: new THREE.Vector3(5.2, 0, 14.3),
      scalePos: new THREE.Vector3(10.8, 0, 16.5),
      terraceGatePos: new THREE.Vector3(0, 0, -25.8),
      travelSignPos: new THREE.Vector3(2.5, 0, -24.9),
      pulleyPos: new THREE.Vector3(0, 0, 9999),
      niroPressPos: new THREE.Vector3(0, 0, 9999),
      drumRoasterPos: new THREE.Vector3(0, 0, 9999),
      mandiBoardPos: new THREE.Vector3(12.9, 0, 15.8)
    });

    this.dongarData = this.createZoneData('dongar', {
      bounds: { minX: -21.4, maxX: 21.4, minZ: -34.5, maxZ: 17.4 },
      spawnPose: { x: 6.2, z: 15.6, yaw: 0.25, pitch: -0.06 },
      shadowCenter: new THREE.Vector3(0, 4.5, -9),
      shadowHalfExtent: 35,
      workbenchPos: new THREE.Vector3(-1.1, 0, 13.7),
      cratePos: new THREE.Vector3(-4.0, 0, 12.6),
      matPos: new THREE.Vector3(3.0, 0, 13.0),
      scalePos: new THREE.Vector3(7.6, 0, 14.4),
      terraceGatePos: new THREE.Vector3(9.4, 0, 16.2),
      travelSignPos: new THREE.Vector3(9.4, 0, 16.2),
      pulleyPos: new THREE.Vector3(-4.2, this.getDongarWorldHeight(-4.2, -25.0), -25.0),
      niroPressPos: new THREE.Vector3(-6.0, 0, 14.2),
      drumRoasterPos: new THREE.Vector3(-8.4, 0, 14.0),
      mandiBoardPos: new THREE.Vector3(5.7, 0, 13.7)
    });

    this.scene.add(this.courtyardData.root);
    this.scene.add(this.dongarData.root);

    this.setupLightingAndSky();

    // Build Level 1: Homestead Courtyard
    this.currentZone = this.courtyardData;
    this.buildTerrainAndPanorama();
    this.buildBoundaryWalls();
    this.buildVerandahAndCourtyard();
    this.buildUpperTerraceGate();
    this.buildTrees();
    this.buildInstancedDryLeavesAndGrass();
    this.buildDustMotes();

    // Build Level 2: Dongar Hillside Slope (hidden until player travels up)
    this.currentZone = this.dongarData;
    this.buildDongarZone();

    this.setActiveZone('courtyard');
    this.updateDaylight(0);
    this.lastShadowSunDir.copy(this.scratchSunDir);
  }

  private createZoneData(
    id: ZoneId,
    cfg: {
      bounds: PlayableBounds;
      spawnPose: { x: number; z: number; yaw: number; pitch: number };
      shadowCenter: THREE.Vector3;
      shadowHalfExtent: number;
      workbenchPos: THREE.Vector3;
      cratePos: THREE.Vector3;
      matPos: THREE.Vector3;
      scalePos: THREE.Vector3;
      terraceGatePos: THREE.Vector3;
      travelSignPos: THREE.Vector3;
      pulleyPos: THREE.Vector3;
      niroPressPos: THREE.Vector3;
      drumRoasterPos: THREE.Vector3;
      mandiBoardPos: THREE.Vector3;
    }
  ): ZoneData {
    const root = new THREE.Group();
    const cashewRoot = new THREE.Group();
    root.add(cashewRoot);
    return {
      id,
      root,
      cashewRoot,
      trees: [],
      interactables: [],
      treeCanopyTargets: [],
      treeCanopyEntries: [],
      occluders: [],
      occluderEntries: [],
      circleColliders: [],
      boxColliders: [],
      bounds: cfg.bounds,
      spawnPose: cfg.spawnPose,
      shadowCenter: cfg.shadowCenter,
      shadowHalfExtent: cfg.shadowHalfExtent,
      workbenchPos: cfg.workbenchPos,
      cratePos: cfg.cratePos,
      matPos: cfg.matPos,
      scalePos: cfg.scalePos,
      terraceGatePos: cfg.terraceGatePos,
      travelSignPos: cfg.travelSignPos,
      pulleyPos: cfg.pulleyPos,
      niroPressPos: cfg.niroPressPos,
      drumRoasterPos: cfg.drumRoasterPos,
      mandiBoardPos: cfg.mandiBoardPos,
      lanternLights: [],
      palmSways: [],
      leafInst: null,
      grassInst: null,
      extShrubInst: null,
      dustMotes: null,
      totalLeafCount: 0,
      totalGrassCount: 0,
      totalExtShrubCount: 0,
      birdsInst: null,
      birds: [],
      birdTime: 0,
      cratePileGroup: null,
      crateInstancedMesh: null,
      matRolledMesh: null,
      matUnrolledGroup: null,
      matCashewsGroup: null,
      matInstancedMesh: null,
      matInstancedMat: null,
      matProgressSprite: null,
      matProgressCanvas: null,
      matProgressTex: null,
      scalePanGroup: null
    };
  }

  public getZoneCashewRoot(zone: ZoneId): THREE.Group {
    return zone === 'dongar' ? this.dongarData.cashewRoot : this.courtyardData.cashewRoot;
  }

  public getZoneTrees(zone: ZoneId): CashewTree[] {
    return zone === 'dongar' ? this.dongarData.trees : this.courtyardData.trees;
  }

  public getPlayableBounds(zone: ZoneId = this.activeZone): PlayableBounds {
    return zone === 'dongar' ? this.dongarData.bounds : this.courtyardData.bounds;
  }

  public getSpawnPose(zone: ZoneId = this.activeZone): { x: number; z: number; yaw: number; pitch: number } {
    return zone === 'dongar' ? this.dongarData.spawnPose : this.courtyardData.spawnPose;
  }

  public setActiveZone(zone: ZoneId): void {
    this.activeZone = zone;
    this.currentZone = zone === 'dongar' ? this.dongarData : this.courtyardData;
    this.courtyardData.root.visible = zone === 'courtyard';
    this.dongarData.root.visible = zone === 'dongar';

    // Re-center directional shadow frustum for the active zone
    const d = this.currentZone.shadowHalfExtent;
    this.sunLight.target.position.copy(this.currentZone.shadowCenter);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.far = zone === 'dongar' ? 120 : 95;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.sunLight.position
      .copy(this.currentZone.shadowCenter)
      .addScaledVector(this.scratchSunDir, 54);

    // Force immediate crate & mat sync for newly active zone
    this.lastCrateVisualSig = '';
    this.lastMatVisualKey = '';
    this.lastMatSpriteKey = '';

    this.applyZoneQuality(this.courtyardData);
    this.applyZoneQuality(this.dongarData);
    this.requestShadowUpdate();
  }

  private applyZoneQuality(z: ZoneData): void {
    const isLow = this.currentQuality === 'low';
    if (z.dustMotes) z.dustMotes.visible = !isLow;
    if (z.grassInst) {
      z.grassInst.count = isLow ? Math.ceil(z.totalGrassCount * 0.5) : z.totalGrassCount;
    }
    if (z.leafInst) {
      z.leafInst.count = isLow ? Math.ceil(z.totalLeafCount * 0.5) : z.totalLeafCount;
    }
    if (z.extShrubInst) {
      z.extShrubInst.count = isLow ? Math.ceil(z.totalExtShrubCount * 0.5) : z.totalExtShrubCount;
    }
  }

  public setShadowUpdater(fn: () => void): void {
    this.shadowUpdater = fn;
  }

  public requestShadowUpdate(): void {
    this.shadowUpdater?.();
  }

  public applyQuality(quality: GraphicsQuality, renderer: THREE.WebGLRenderer): void {
    this.currentQuality = quality;
    const dprCap = quality === 'high' ? 1.75 : quality === 'balanced' ? 1.35 : 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, dprCap));
    renderer.setSize(window.innerWidth, window.innerHeight);

    const nextShadowEnabled = quality !== 'low';
    const nextShadowType =
      quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const nextMapSize = quality === 'high' ? 2048 : 1024;

    const shaderFlagsChanged =
      this.prevShadowEnabled !== nextShadowEnabled ||
      (nextShadowEnabled && this.prevShadowType !== nextShadowType);

    renderer.shadowMap.enabled = nextShadowEnabled;
    renderer.shadowMap.type = nextShadowType;
    this.sunLight.castShadow = nextShadowEnabled;

    if (this.sunLight.shadow.mapSize.x !== nextMapSize) {
      this.sunLight.shadow.mapSize.set(nextMapSize, nextMapSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    if (shaderFlagsChanged) {
      const seenMats = new Set<THREE.Material>();
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              m.needsUpdate = true;
            }
          }
        }
      });
    }

    this.prevShadowEnabled = nextShadowEnabled;
    this.prevShadowType = nextShadowType;

    this.applyZoneQuality(this.courtyardData);
    this.applyZoneQuality(this.dongarData);

    this.requestShadowUpdate();
  }

  public getCourtyardHeight(x: number, z: number): number {
    const flatCourtyard = THREE.MathUtils.smoothstep(z, 12.0, 6.5);
    const subtleWave =
      (Math.sin(x * 0.12) * Math.cos(z * 0.13) * 0.14 +
        Math.sin(x * 0.06 + 1.0) * 0.08) *
      flatCourtyard;
    return Math.max(0, subtleWave);
  }

  /**
   * Creek centerline X across the southern Dongar valley (z in [26, 195]).
   */
  private getDongarCreekX(z: number): number {
    return -14.0 + Math.sin(z * 0.042 + 0.4) * 18.0 + Math.cos(z * 0.022) * 8.0;
  }

  /**
   * Playable Dongar hillside heightfield (preserved exact inside playable bounds).
   */
  private getPlayableDongarHeight(x: number, z: number): number {
    const inClearingZ = 1 - THREE.MathUtils.smoothstep(-z, -8.5, -4.5);
    const inClearingX = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 9.5, 13.5);
    const hillMask = 1 - inClearingZ * inClearingX;

    const u = THREE.MathUtils.clamp((8.5 - z) / 42.5, 0, 1);
    const riseBase = (Math.pow(u, 1.12) * 0.7 + THREE.MathUtils.smoothstep(u, 0, 1) * 0.3) * 11.8;

    const undul =
      (Math.sin(x * 0.14 + 0.5) * Math.cos(z * 0.11 - 0.3) * 0.52 +
        Math.sin(x * 0.075 - z * 0.085) * 0.42) *
      hillMask;

    const gx1 = -6.5 + Math.sin(z * 0.085) * 1.6;
    const gx2 = 6.2 + Math.cos(z * 0.075) * 1.6;
    const d1 = x - gx1;
    const d2 = x - gx2;
    const gullyMask =
      THREE.MathUtils.smoothstep(-z, -6.5, 1.5) *
      (1 - THREE.MathUtils.smoothstep(-z, 31.0, 36.0));
    const gully =
      (0.62 * Math.exp(-(d1 * d1) / (2 * 2.15 * 2.15)) +
        0.58 * Math.exp(-(d2 * d2) / (2 * 2.15 * 2.15))) *
      gullyMask;

    const flankS =
      THREE.MathUtils.smoothstep(Math.abs(x), 12.5, 25.0) *
      THREE.MathUtils.smoothstep(z, 6.0, 16.0) *
      (1 - THREE.MathUtils.smoothstep(z, 17.5, 25.0) * 0.85);

    return Math.max(-0.5, riseBase + undul - gully + flankS * 2.2);
  }

  /**
   * Unified seamless Dongar world heightfield:
   * - Inside playable bounds (x in [-21.5, 21.5], z in [-34.5, 18.0]): exact playable slope height
   * - Outside playable bounds: smooth 14m transition band into:
   *   - South / Southwest: gentle downward slope into a broad sunlit Konkan valley + winding creek
   *   - East, West & Far North: stepped Sahyadri laterite tablelands (sada plateaus)
   */
  public getDongarWorldHeight(x: number, z: number): number {
    const playableY = this.getPlayableDongarHeight(x, z);

    const dxOut = x < -21.5 ? -21.5 - x : x > 21.5 ? x - 21.5 : 0;
    const dzNorth = z < -34.5 ? -34.5 - z : 0;
    const dzSouth = z > 18.0 ? z - 18.0 : 0;
    const outDist = Math.hypot(dxOut, Math.max(dzNorth, dzSouth));

    if (outDist <= 0.0001) {
      return playableY;
    }

    // Wide 14m smoothstep transition band — zero step walls or pinched V-creases
    const extBlend = THREE.MathUtils.smoothstep(outDist, 0.0, 14.0);

    // Gentle southern & southwestern valley drop behind the kopi clearing & signpost
    const southValleyMask = THREE.MathUtils.smoothstep(z, 14.0, 62.0);
    const farSouthRidges = THREE.MathUtils.smoothstep(z, 118.0, 215.0) * 30.0;

    // Stepped Sahyadri laterite tableland (sada) shaping on East, West, and Far North
    const ridgeDist = Math.hypot(dxOut, dzNorth);
    const ridgeRamp = THREE.MathUtils.smoothstep(ridgeDist, 6.0, 52.0);
    const farMountainRamp = THREE.MathUtils.smoothstep(outDist, 55.0, 185.0) * 24.0;

    const macroWave =
      Math.sin(x * 0.024 + 0.7) * Math.cos(z * 0.022 - 0.4) * 5.8 +
      Math.sin((x * 0.65 - z * 0.72) * 0.036) * 4.2 +
      Math.cos(x * 0.068 + z * 0.058) * 1.6;

    const rawPlateau = 13.0 * ridgeRamp + farMountainRamp + macroWave * (0.35 + ridgeRamp * 0.65);
    // Soft stepped sada plateau terracing (gentle flat-ish crowns + sloped flanks)
    const stepSize = 6.5;
    const stepFloor = Math.floor(rawPlateau / stepSize) * stepSize;
    const stepFrac = (rawPlateau - stepFloor) / stepSize;
    const sadaHeight =
      Math.max(0, stepFloor + THREE.MathUtils.smoothstep(stepFrac, 0.18, 0.82) * stepSize);

    // Valley floor contour (-12m..-19m) with gentle rolling fields + far southern horizon hills
    const valleyUndul =
      Math.sin(x * 0.032 + 0.5) * Math.cos(z * 0.028 - 0.3) * 2.4 +
      Math.sin(x * 0.065 - z * 0.05) * 1.1;
    // Slight eastern/western framing hills even in the mid-south so the valley feels cradled
    const sideValleyWall = THREE.MathUtils.smoothstep(Math.abs(x), 42.0, 125.0) * 18.0;
    const valleyTarget = -14.5 + valleyUndul + sideValleyWall + farSouthRidges;

    // Smoothly blend between flanking sada plateaus and the open southern valley
    const baseExt = THREE.MathUtils.lerp(
      playableY + sadaHeight * 0.92,
      valleyTarget,
      southValleyMask
    );

    // Subtle winding creek bed carved along the lower valley floor
    const creekDist = Math.abs(x - this.getDongarCreekX(z));
    const creekMask =
      THREE.MathUtils.smoothstep(z, 34.0, 54.0) * (1 - THREE.MathUtils.smoothstep(z, 155.0, 195.0));
    const creekCarve = 2.6 * Math.exp(-(creekDist * creekDist) / (2 * 6.5 * 6.5)) * creekMask;

    return THREE.MathUtils.lerp(playableY, baseExt - creekCarve, extBlend);
  }

  public getDongarHeight(x: number, z: number): number {
    return this.getDongarWorldHeight(x, z);
  }

  public getGroundHeight(x: number, z: number): number {
    return this.activeZone === 'dongar'
      ? this.getDongarHeight(x, z)
      : this.getCourtyardHeight(x, z);
  }

  public getTerrainHeight(x: number, z: number): number {
    return this.getGroundHeight(x, z);
  }

  public getGroundSlope(x: number, z: number, out?: GroundSlope): GroundSlope {
    const target = out ?? this.scratchSlope;
    if (this.activeZone === 'courtyard') {
      target.dhdx = 0;
      target.dhdz = 0;
      target.normal.set(0, 1, 0);
      return target;
    }
    return this.getDongarSlope(x, z, target);
  }

  public getDongarSlope(x: number, z: number, out?: GroundSlope): GroundSlope {
    const target = out ?? this.scratchSlope;
    const eps = 0.25;
    const hL = this.getDongarHeight(x - eps, z);
    const hR = this.getDongarHeight(x + eps, z);
    const hD = this.getDongarHeight(x, z - eps);
    const hU = this.getDongarHeight(x, z + eps);
    const dhdx = (hR - hL) / (2 * eps);
    const dhdz = (hU - hD) / (2 * eps);
    target.dhdx = dhdx;
    target.dhdz = dhdz;
    target.normal.set(-dhdx, 1, -dhdz).normalize();
    return target;
  }

  /**
   * Resolves a ground placement position clear of boundaries, tree trunks,
   * structures, and stations in the active zone.
   */
  public resolveClearGroundPosition(nx: number, nz: number, radius: number): THREE.Vector3 {
    const b = this.currentZone.bounds;
    const minX = b.minX + radius;
    const maxX = b.maxX - radius;
    const minZ = b.minZ + radius;
    const maxZ = b.maxZ - radius;
    let x = THREE.MathUtils.clamp(nx, minX, maxX);
    let z = THREE.MathUtils.clamp(nz, minZ, maxZ);

    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.circleColliders) {
        const dx = x - c.x;
        const dz = z - c.z;
        const minD = c.radius + radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = (minD - d) / d;
            x += dx * push;
            z += dz * push;
          } else {
            z -= minD;
          }
        }
      }

      for (const box of this.boxColliders) {
        const closestX = THREE.MathUtils.clamp(x, box.minX, box.maxX);
        const closestZ = THREE.MathUtils.clamp(z, box.minZ, box.maxZ);
        const dx = x - closestX;
        const dz = z - closestZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < radius * radius) {
          if (dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const push = (radius - d) / d;
            x += dx * push;
            z += dz * push;
          } else {
            const distTop = Math.abs(z - box.minZ);
            const distLeft = Math.abs(x - box.minX);
            const distRight = Math.abs(box.maxX - x);
            if (distTop <= distLeft && distTop <= distRight) {
              z = box.minZ - radius;
            } else if (distLeft <= distRight) {
              x = box.minX - radius;
            } else {
              x = box.maxX + radius;
            }
          }
        }
      }

      x = THREE.MathUtils.clamp(x, minX, maxX);
      z = THREE.MathUtils.clamp(z, minZ, maxZ);
    }

    return new THREE.Vector3(x, this.getGroundHeight(x, z), z);
  }

  /**
   * Unified 360-degree exterior terrain height:
   * - 0m inside playable orchard + 3.5m flat buffer outside perimeter wall
   * - Three inland/flank sides roll into layered 8m–34m Konkan & Sahyadri hills
   * - Northern coastal direction slopes gently down to -7.2m into an Arabian Sea bay
   *   framed on left and right by curving coastal headlands.
   */
  public getExteriorHeight(x: number, z: number): number {
    const bufMinX = -29.8;
    const bufMaxX = 29.8;
    const bufMinZ = -30.6;
    const bufMaxZ = 25.3;

    const dx = x < bufMinX ? bufMinX - x : x > bufMaxX ? x - bufMaxX : 0;
    const dz = z < bufMinZ ? bufMinZ - z : z > bufMaxZ ? z - bufMaxZ : 0;
    const distOut = Math.hypot(dx, dz);
    if (distOut <= 0) return 0;

    // Smoothly blend from 0 at buffer edge
    const edgeBlend = THREE.MathUtils.smoothstep(distOut, 0, 28);
    const farRise = THREE.MathUtils.smoothstep(distOut, 12, 165) * 28.0;

    // Multi-layered deterministic Konkan hill undulations (8m..34m)
    const hillNoise =
      Math.sin(x * 0.026 + 0.4) * Math.cos(z * 0.025 - 0.3) * 6.2 +
      Math.sin((x * 0.72 - z * 0.64) * 0.042) * 4.4 +
      Math.cos(x * 0.075 + z * 0.068) * 1.9 +
      Math.sin(x * 0.13 - z * 0.11) * 0.75;

    const hillHeight = Math.max(0.5, (5.5 + farRise + hillNoise) * edgeBlend);

    // Wide Arabian Sea bay opening directly north past the Upper Terrace Gate,
    // framed on left and right by curving green-and-red coastal headlands.
    const northRamp = THREE.MathUtils.smoothstep(-z, 30.6, 52.0);
    const bayHalfWidth = 34.0 + THREE.MathUtils.smoothstep(-z, 32, 130) * 58.0;
    const bayMask = 1.0 - THREE.MathUtils.smoothstep(Math.abs(x), bayHalfWidth * 0.65, bayHalfWidth * 1.25);
    const coastWeight = northRamp * bayMask;

    // Coastal slope drops smoothly from 0m at wall buffer (-30.6) down to -7.4m seabed
    const seaSlope = THREE.MathUtils.smoothstep(-z, 30.6, 98.0);
    const seaFloor = -7.4 * seaSlope + Math.sin(x * 0.055) * 0.45 * seaSlope;

    return THREE.MathUtils.lerp(hillHeight, seaFloor, coastWeight);
  }

  private getExteriorBufferDist(x: number, z: number): number {
    const dx = x < -29.8 ? -29.8 - x : x > 29.8 ? x - 29.8 : 0;
    const dz = z < -30.6 ? -30.6 - z : z > 25.3 ? z - 25.3 : 0;
    return Math.hypot(dx, dz);
  }

  private setupLightingAndSky(): void {
    const skyGeo = new THREE.SphereGeometry(340, 36, 22);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x58a8eb) },
        uHorizonColor: { value: new THREE.Color(0xf6d5a8) },
        uSunDir: { value: new THREE.Vector3(0.6, 0.45, -0.45).normalize() },
        uSunColor: { value: new THREE.Color(0xfff3d6) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.12, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.6));
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += uSunColor * pow(sunAmt, 16.0) * 0.42;
          col += uSunColor * smoothstep(0.9965, 0.9993, sunAmt) * 0.95;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    this.hemiLight = new THREE.HemisphereLight(0x9fd8ff, 0xb86b43, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 2.2);
    this.sunLight.position.set(34, 28, -16);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  private createLateriteTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#A64B32';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 7200; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 4.5;
      const shade = Math.random();
      if (shade < 0.36) {
        ctx.fillStyle = 'rgba(176, 86, 56, 0.4)';
      } else if (shade < 0.72) {
        ctx.fillStyle = 'rgba(140, 59, 36, 0.36)';
      } else if (shade < 0.9) {
        ctx.fillStyle = 'rgba(116, 48, 28, 0.3)';
      } else {
        ctx.fillStyle = 'rgba(205, 132, 82, 0.28)';
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 500; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92, 39, 25, 0.5)' : 'rgba(195, 118, 82, 0.42)';
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Soft feathered irregular ground stain texture (no hard circular edge).
   */
  private createFeatheredLeafStainTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.46);
    grad.addColorStop(0, 'rgba(112, 68, 32, 0.52)');
    grad.addColorStop(0.5, 'rgba(128, 78, 36, 0.28)');
    grad.addColorStop(0.82, 'rgba(140, 84, 38, 0.08)');
    grad.addColorStop(1, 'rgba(140, 84, 38, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Organic blotches to break up radial symmetry
    for (let i = 0; i < 160; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * size * 0.36;
      const bx = cx + Math.cos(ang) * dist;
      const by = cy + Math.sin(ang) * dist;
      const r = 6 + Math.random() * 18;
      const alpha = (1 - dist / (size * 0.42)) * 0.16;
      if (alpha <= 0) continue;
      ctx.fillStyle = i % 2 === 0 ? `rgba(98, 56, 24, ${alpha})` : `rgba(148, 98, 44, ${alpha})`;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Warm sun-baked Konkan limewash cream (#F2E4CC) plaster albedo + subtle roughness map
   * so shaded house walls read warm rather than flat cool grey.
   */
  private createLimewashPlasterTextures(): {
    map: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } {
    const size = 256;
    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = size;
    albedoCanvas.height = size;
    const ctx = albedoCanvas.getContext('2d')!;

    ctx.fillStyle = '#F2E4CC';
    ctx.fillRect(0, 0, size, size);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;
    rCtx.fillStyle = 'rgb(222, 222, 222)';
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 900; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const w = 6 + Math.random() * 22;
      const h = 3 + Math.random() * 12;
      const tone = Math.random();
      if (tone < 0.38) {
        ctx.fillStyle = 'rgba(234, 215, 183, 0.24)';
      } else if (tone < 0.72) {
        ctx.fillStyle = 'rgba(248, 238, 220, 0.22)';
      } else {
        ctx.fillStyle = 'rgba(222, 196, 158, 0.16)';
      }
      ctx.fillRect(x, y, w, h);

      const rv = Math.floor(202 + Math.random() * 44);
      rCtx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.28)`;
      rCtx.fillRect(x, y, w * 0.85, h * 0.85);
    }

    // Fine mineral limewash speckles
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(210, 182, 142, 0.22)' : 'rgba(252, 244, 228, 0.24)';
      ctx.fillRect(x, y, 2, 2);
    }

    const map = new THREE.CanvasTexture(albedoCanvas);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 2);
    map.colorSpace = THREE.SRGBColorSpace;

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(3, 2);

    return { map, roughnessMap };
  }

  /**
   * Soft feathered packed-earth footpath texture in warm dusty ochre (#B66242).
   */
  private createFootpathTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#B66242';
    ctx.fillRect(0, 0, w, h);

    // Warm compacted soil grain & pebble flecks
    for (let i = 0; i < 3200; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 1 + Math.random() * 4;
      const shade = Math.random();
      if (shade < 0.42) {
        ctx.fillStyle = 'rgba(196, 114, 78, 0.34)';
      } else if (shade < 0.78) {
        ctx.fillStyle = 'rgba(164, 84, 54, 0.28)';
      } else {
        ctx.fillStyle = 'rgba(212, 140, 96, 0.22)';
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Softly feather lateral edges (u = 0, 1) and both end tips (v = 0, 1)
    ctx.globalCompositeOperation = 'destination-in';

    const horizMask = ctx.createLinearGradient(0, 0, w, 0);
    horizMask.addColorStop(0, 'rgba(0,0,0,0)');
    horizMask.addColorStop(0.24, 'rgba(0,0,0,0.72)');
    horizMask.addColorStop(0.5, 'rgba(0,0,0,0.92)');
    horizMask.addColorStop(0.76, 'rgba(0,0,0,0.72)');
    horizMask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizMask;
    ctx.fillRect(0, 0, w, h);

    const vertMask = ctx.createLinearGradient(0, 0, 0, h);
    vertMask.addColorStop(0, 'rgba(0,0,0,0)');
    vertMask.addColorStop(0.1, 'rgba(0,0,0,1)');
    vertMask.addColorStop(0.9, 'rgba(0,0,0,1)');
    vertMask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = vertMask;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createWovenMatTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#cca76c';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#dbb982' : '#b78e52';
        ctx.fillRect(x + 1, y + 1, 6, 6);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createTerracottaTileTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#a8422b';
    ctx.fillRect(0, 0, size, size);

    // Mangalore tile courses & vertical ribs
    for (let y = 0; y < size; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? '#9e3b26' : '#b5482e';
      ctx.fillRect(0, y, size, 22);
      ctx.fillStyle = 'rgba(58, 18, 10, 0.32)';
      ctx.fillRect(0, y + 21, size, 3);
      for (let x = 0; x < size; x += 24) {
        ctx.fillStyle = 'rgba(235, 130, 88, 0.18)';
        ctx.fillRect(x + 4, y + 2, 7, 19);
        ctx.fillStyle = 'rgba(65, 20, 12, 0.25)';
        ctx.fillRect(x + 21, y, 3, 24);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createOrchardSignTexture(title: string, subtitle?: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = subtitle ? 176 : 128;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#58341c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle weathered plank grain
    ctx.strokeStyle = 'rgba(32, 16, 8, 0.32)';
    ctx.lineWidth = 2;
    for (let y = 14; y < canvas.height - 10; y += 16) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(canvas.width - 12, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }

    ctx.strokeStyle = '#d9b166';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    ctx.fillStyle = '#fff1d0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (subtitle) {
      ctx.font = 'bold 54px Georgia, serif';
      ctx.fillText(title, canvas.width / 2, 70);
      ctx.fillStyle = '#ebd09a';
      ctx.font = '600 24px Inter, Segoe UI, sans-serif';
      ctx.fillText(subtitle, canvas.width / 2, 128);
    } else {
      ctx.font = 'bold 46px Georgia, serif';
      ctx.fillText(title, canvas.width / 2, canvas.height / 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSignboardTexture(text: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#5a361e';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#3a2110';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 150);

    // Wood grain lines
    ctx.strokeStyle = 'rgba(42, 22, 10, 0.25)';
    ctx.lineWidth = 2;
    for (let y = 20; y < 150; y += 16) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(498, y + (Math.random() - 0.5) * 6);
      ctx.stroke();
    }

    ctx.fillStyle = '#f7e6c4';
    ctx.font = 'bold 34px Inter, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 80);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSeaTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#24789c';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 600; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const w = 14 + Math.random() * 34;
      const h = 2 + Math.random() * 3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 215, 235, 0.22)' : 'rgba(18, 86, 118, 0.28)';
      ctx.fillRect(x, y, w, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 10);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildTerrainAndPanorama(): void {
    // 1. Playable orchard terrain plane (58x54) fitting snugly inside the perimeter wall + buffer
    const orchardGeo = new THREE.PlaneGeometry(58, 54, 44, 44);
    orchardGeo.rotateX(-Math.PI / 2);
    const oPos = orchardGeo.attributes.position;
    for (let i = 0; i < oPos.count; i++) {
      const x = oPos.getX(i);
      const z = oPos.getZ(i) - 2.5;
      oPos.setZ(i, z);
      oPos.setY(i, this.getTerrainHeight(x, z));
    }
    orchardGeo.computeVertexNormals();

    const orchardMat = new THREE.MeshStandardMaterial({
      map: this.createLateriteTexture(),
      roughness: 0.9,
      metalness: 0.02
    });
    const ground = new THREE.Mesh(orchardGeo, orchardMat);
    ground.receiveShadow = true;
    this.currentZone.root.add(ground);

    // Courtyard pad in front of verandah
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.06, 9.2),
      new THREE.MeshStandardMaterial({ color: 0x944830, roughness: 0.88 })
    );
    court.position.set(2.5, 0.01, 16.5);
    court.receiveShadow = true;
    this.currentZone.root.add(court);

    // 2. Single Continuous 360-Degree Exterior Konkan Terrain (480m x 480m, 140x140 segments)
    const extGeo = new THREE.PlaneGeometry(480, 480, 140, 140);
    extGeo.rotateX(-Math.PI / 2);
    const ePos = extGeo.attributes.position;

    for (let i = 0; i < ePos.count; i++) {
      const x = ePos.getX(i);
      const z = ePos.getZ(i) - 2.5;
      ePos.setZ(i, z);

      // Sink pit strictly under playable orchard ground to prevent z-fighting,
      // and sit 2cm below the flat buffer strip where playable plane ends
      const insidePlayable = Math.abs(x) < 27.5 && z > -28.0 && z < 23.0;
      const distOut = this.getExteriorBufferDist(x, z);
      const y = insidePlayable ? -0.22 : distOut <= 0 ? -0.02 : this.getExteriorHeight(x, z);
      ePos.setY(i, y);
    }
    extGeo.computeVertexNormals();

    const normals = extGeo.attributes.normal;
    const colors: number[] = [];
    const colLaterite = new THREE.Color(0x9b472e);
    const colSlopeGreen = new THREE.Color(0x5f7d42);
    const colHillGreen = new THREE.Color(0x4b6e38);
    const colDeepForest = new THREE.Color(0x3a5b2e);
    const colFarRidge = new THREE.Color(0x6c897b);
    const colSand = new THREE.Color(0xc7a57b);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < ePos.count; i++) {
      const x = ePos.getX(i);
      const y = ePos.getY(i);
      const z = ePos.getZ(i);
      const ny = normals.getY(i);
      const slope = 1.0 - THREE.MathUtils.clamp(ny, 0, 1);

      if (y < -2.4) {
        tmpCol.copy(colSand);
        if (y < -4.2) tmpCol.lerp(colLaterite, 0.25);
      } else {
        const slopeGrassMix = THREE.MathUtils.smoothstep(y, 0.5, 4.8);
        const lushMix = THREE.MathUtils.smoothstep(y, 4.0, 12.5);
        const deepMix = THREE.MathUtils.smoothstep(y, 13.0, 24.0);

        tmpCol.lerpColors(colLaterite, colSlopeGreen, slopeGrassMix);
        tmpCol.lerp(colHillGreen, lushMix * 0.9);
        tmpCol.lerp(colDeepForest, deepMix * 0.65);

        if (slope > 0.16 && y < 11) {
          const rockWeight =
            THREE.MathUtils.clamp((slope - 0.16) * 1.4, 0, 0.3) *
            (1 - THREE.MathUtils.smoothstep(y, 5, 11));
          tmpCol.lerp(colLaterite, rockWeight);
        }
        if (z < -34 && y < -1.1) {
          tmpCol.lerp(colSand, THREE.MathUtils.smoothstep(y, -1.1, -2.4));
        }
        const patch = Math.sin(x * 0.05) * Math.cos(z * 0.05) * 0.04;
        tmpCol.offsetHSL(0, 0, patch);

        // Soft atmospheric misty green-blue tint on the farthest Konkan peaks
        const dist = Math.hypot(x, z);
        const farRidgeMix =
          THREE.MathUtils.smoothstep(dist, 95, 205) *
          THREE.MathUtils.smoothstep(y, 7.5, 21.0);
        tmpCol.lerp(colFarRidge, farRidgeMix * 0.72);
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }

    extGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const extMesh = new THREE.Mesh(
      extGeo,
      new THREE.MeshLambertMaterial({
        vertexColors: true
      })
    );
    extMesh.receiveShadow = false;
    this.currentZone.root.add(extMesh);

    // 3. Shimmering Arabian Sea Water Plane (y = -3.8m) + Shoreline Foam Band
    this.seaTex = this.createSeaTexture();
    const seaGeo = new THREE.PlaneGeometry(540, 260, 1, 1);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      map: this.seaTex,
      color: 0x2b85aa,
      roughness: 0.18,
      metalness: 0.38
    });
    this.seaMesh = new THREE.Mesh(seaGeo, seaMat);
    this.seaMesh.position.set(0, -3.8, -145);
    this.currentZone.root.add(this.seaMesh);

    const foamGeo = new THREE.PlaneGeometry(320, 140);
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xdef5fa,
      transparent: true,
      opacity: 0.18,
      depthWrite: false
    });
    const foamPlane = new THREE.Mesh(foamGeo, foamMat);
    foamPlane.position.set(0, -3.76, -98);
    this.currentZone.root.add(foamPlane);

    // 4. Grounded Exterior Trees, Smooth Curved Coconut Palms & Village Touches
    this.buildGroundedExteriorTreesAndPalms();
    this.buildVillageAtmosphere();
  }

  private mergeBakedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
    if (geos.length === 0) return null;
    const normalized = geos.map((g) => {
      const nonIdx = g.index ? g.toNonIndexed() : g;
      if (!nonIdx.attributes.normal) {
        nonIdx.computeVertexNormals();
      }
      return nonIdx;
    });
    const merged = mergeGeometries(normalized, false);
    for (let i = 0; i < normalized.length; i++) {
      if (normalized[i] !== geos[i]) normalized[i].dispose();
      geos[i].dispose();
    }
    return merged;
  }

  private bakeStaticPart(
    geo: THREE.BufferGeometry,
    matrix?: THREE.Matrix4,
    keepUv = false
  ): THREE.BufferGeometry {
    const part = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) part.applyMatrix4(matrix);
    if (!part.attributes.normal) part.computeVertexNormals();
    if (!keepUv && part.attributes.uv) {
      part.deleteAttribute('uv');
    }
    geo.dispose();
    return part;
  }

  private createColoredPart(
    geo: THREE.BufferGeometry,
    colorHex: number,
    matrix?: THREE.Matrix4
  ): THREE.BufferGeometry {
    const part = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) part.applyMatrix4(matrix);
    if (!part.attributes.normal) part.computeVertexNormals();
    part.deleteAttribute('uv');
    const count = part.attributes.position.count;
    const colors = new Float32Array(count * 3);
    this.scratchColorA.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = this.scratchColorA.r;
      colors[i * 3 + 1] = this.scratchColorA.g;
      colors[i * 3 + 2] = this.scratchColorA.b;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return part;
  }

  private buildGroundedExteriorTreesAndPalms(): void {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3e2a });
    const palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x73563d });
    const crownMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      side: THREE.DoubleSide
    });
    const canopyMats = [
      new THREE.MeshLambertMaterial({ color: 0x35622c, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x447533, flatShading: true }),
      new THREE.MeshLambertMaterial({ color: 0x2d5426, flatShading: true })
    ];

    // Pre-build a single reusable frond geometry template (1 rib + 6 blades) in local frond space
    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.35, 0.95),
      new THREE.Vector3(0, 0.12, 2.05),
      new THREE.Vector3(0, -0.58, 3.05)
    ]);
    const ribTemplate = new THREE.TubeGeometry(ribCurve, 8, 0.032, 5, false);
    const bladeTemplate = new THREE.PlaneGeometry(0.95, 0.56);
    bladeTemplate.rotateX(-Math.PI / 2);
    const coconutTemplate = new THREE.SphereGeometry(0.16, 7, 6);

    const frondBaseParts: THREE.BufferGeometry[] = [
      ribTemplate.index ? ribTemplate.toNonIndexed() : ribTemplate.clone()
    ];
    for (let s = 1; s <= 6; s++) {
      const t = s / 6.5;
      const pt = ribCurve.getPoint(t);
      const tangent = ribCurve.getTangent(t);
      const widthScale = Math.sin(t * Math.PI) * 1.15 + 0.32;
      this.scratchDummy.position.copy(pt);
      this.scratchDummy.scale.set(widthScale, 1, 1.15);
      this.scratchDummy.rotation.set(-Math.atan2(tangent.y, tangent.z), 0, 0);
      this.scratchDummy.updateMatrix();
      const bGeo = bladeTemplate.index ? bladeTemplate.toNonIndexed() : bladeTemplate.clone();
      bGeo.applyMatrix4(this.scratchDummy.matrix);
      frondBaseParts.push(bGeo);
    }
    ribTemplate.dispose();
    bladeTemplate.dispose();
    const mergedFrondTemplate = this.mergeBakedGeometries(frondBaseParts)!;

    const palmTrunkGeos: THREE.BufferGeometry[] = [];
    const buildTaperedPalmTrunkGeo = (
      curve: THREE.CatmullRomCurve3,
      rBase: number,
      rTop: number,
      offset: THREE.Vector3
    ): THREE.BufferGeometry => {
      const tubularSegments = 16;
      const radialSegments = 7;
      const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
      const pos = geo.attributes.position;
      const ringSize = radialSegments + 1;

      for (let i = 0; i <= tubularSegments; i++) {
        const t = i / tubularSegments;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(rBase, rTop, Math.pow(t, 0.85));
        const ringPulse = 1.0 + Math.sin(t * Math.PI * 22) * 0.045;
        for (let j = 0; j < ringSize; j++) {
          const idx = i * ringSize + j;
          const vx = pos.getX(idx) - center.x;
          const vy = pos.getY(idx) - center.y;
          const vz = pos.getZ(idx) - center.z;
          pos.setXYZ(
            idx,
            center.x + vx * radius * ringPulse + offset.x,
            center.y + vy * radius * ringPulse + offset.y,
            center.z + vz * radius * ringPulse + offset.z
          );
        }
      }
      geo.computeVertexNormals();
      return geo;
    };

    const spawnCoconutPalm = (x: number, z: number, seed: number) => {
      const distBuf = this.getExteriorBufferDist(x, z);
      const y = this.getExteriorHeight(x, z);
      if (distBuf < 2.4 || y < -2.2) return;

      const basePos = new THREE.Vector3(x, y - 0.8, z);
      const h = 7.8 + (seed % 5) * 0.95;
      const leanAngle = ((seed % 7) / 7) * Math.PI * 2;
      const leanDist = 1.3 + (seed % 4) * 0.45;
      const lx = Math.cos(leanAngle) * leanDist;
      const lz = Math.sin(leanAngle) * leanDist;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lx * 0.18, h * 0.35, lz * 0.18),
        new THREE.Vector3(lx * 0.56, h * 0.72, lz * 0.56),
        new THREE.Vector3(lx, h, lz)
      ]);

      palmTrunkGeos.push(buildTaperedPalmTrunkGeo(curve, 0.28, 0.12, basePos));

      // Merge coconuts + all 9 fronds into 1 swaying crown mesh per palm
      const crown = new THREE.Group();
      const tip = curve.getPoint(1);
      crown.position.set(basePos.x + tip.x, basePos.y + tip.y, basePos.z + tip.z);

      const crownParts: THREE.BufferGeometry[] = [];
      for (let c = 0; c < 4; c++) {
        const ca = (c / 4) * Math.PI * 2 + seed;
        this.scratchDummy.position.set(Math.cos(ca) * 0.18, -0.18, Math.sin(ca) * 0.18);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1.2, 1);
        this.scratchDummy.updateMatrix();
        crownParts.push(this.createColoredPart(coconutTemplate, 0x4b311d, this.scratchDummy.matrix));
      }

      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2 + seed * 0.4;
        this.scratchDummy.position.set(0, 0, 0);
        this.scratchDummy.rotation.set(0.08 + (f % 3) * 0.14, ang, 0, 'YXZ');
        this.scratchDummy.scale.setScalar(0.88 + (f % 3) * 0.1);
        this.scratchDummy.updateMatrix();
        crownParts.push(
          this.createColoredPart(
            mergedFrondTemplate,
            f % 2 === 0 ? 0x3b7a34 : 0x4e913d,
            this.scratchDummy.matrix
          )
        );
      }

      const crownGeo = this.mergeBakedGeometries(crownParts);
      if (crownGeo) {
        crown.add(new THREE.Mesh(crownGeo, crownMat));
      }
      this.currentZone.palmSways.push({ crown, phase: seed * 1.1, speed: 0.85 + (seed % 3) * 0.18 });
      this.currentZone.root.add(crown);
    };

    const palmPlacements: [number, number][] = [
      [-34, -36], [-39, -46], [-28, -42], [-18, -38], [18, -40], [31, -44], [38, -35],
      [-48, -56], [-42, -64], [46, -54], [52, -66], [-36, -18], [-44, -6], [-38, 10],
      [37, -20], [45, -4], [39, 14], [-35, 30], [35, 32], [-58, -28], [58, -26],
      [-64, 12], [66, 8], [-26, 40], [28, 42], [-50, 44], [52, 46]
    ];
    palmPlacements.forEach(([px, pz], idx) => spawnCoconutPalm(px, pz, idx + 1));

    coconutTemplate.dispose();
    mergedFrondTemplate.dispose();

    const mergedTrunks = this.mergeBakedGeometries(palmTrunkGeos);
    if (mergedTrunks) {
      this.currentZone.root.add(new THREE.Mesh(mergedTrunks, palmTrunkMat));
    }

    // Batch up to 64 exterior full trees into 4 InstancedMeshes (1 trunk + 3 canopy colors)
    const extTrunkMatrices: THREE.Matrix4[] = [];
    const extCanopyMatrices: THREE.Matrix4[][] = [[], [], []];

    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = 38 + (i % 5) * 18 + Math.sin(i * 3.1) * 7;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist - 2.5;
      const seed = i + 7;
      const distBuf = this.getExteriorBufferDist(tx, tz);
      const y = this.getExteriorHeight(tx, tz);
      if (distBuf < 2.6 || y < -1.8) continue;

      const scale = 0.9 + (seed % 5) * 0.16;
      const trunkH = 3.2 * scale;
      const baseY = y - 0.8;

      this.scratchDummy.position.set(tx, baseY + trunkH * 0.5, tz);
      this.scratchDummy.rotation.set(0, 0, ((seed % 3) - 1) * 0.06);
      this.scratchDummy.scale.set(scale, scale, scale);
      this.scratchDummy.updateMatrix();
      extTrunkMatrices.push(this.scratchDummy.matrix.clone());

      const matBucket = extCanopyMatrices[seed % canopyMats.length];
      for (let c = 0; c < 4; c++) {
        const ca = (c / 3) * Math.PI * 2 + seed;
        const rad = c === 3 ? 1.95 * scale : 1.55 * scale;
        if (c === 3) {
          this.scratchDummy.position.set(tx, baseY + trunkH * 0.95 + 1.15 * scale, tz);
        } else {
          this.scratchDummy.position.set(
            tx + Math.cos(ca) * 1.15 * scale,
            baseY + trunkH * 0.95 + 0.55 * scale,
            tz + Math.sin(ca) * 1.15 * scale
          );
        }
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1.2 * rad, 0.78 * rad, 1.15 * rad);
        this.scratchDummy.updateMatrix();
        matBucket.push(this.scratchDummy.matrix.clone());
      }
    }

    if (extTrunkMatrices.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.2, 7);
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, extTrunkMatrices.length);
      extTrunkMatrices.forEach((m, idx) => trunkInst.setMatrixAt(idx, m));
      trunkInst.instanceMatrix.needsUpdate = true;
      this.currentZone.root.add(trunkInst);
    }

    const puffUnitGeo = new THREE.DodecahedronGeometry(1.0, 0);
    extCanopyMatrices.forEach((matrices, matIdx) => {
      if (matrices.length === 0) return;
      const inst = new THREE.InstancedMesh(puffUnitGeo, canopyMats[matIdx], matrices.length);
      matrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
      inst.instanceMatrix.needsUpdate = true;
      this.currentZone.root.add(inst);
    });
  }

  private buildVillageAtmosphere(): void {
    const soilPathMat = new THREE.MeshLambertMaterial({ color: 0xb05336 });
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x7b3927, flatShading: true });
    const shrubMatA = new THREE.MeshLambertMaterial({ color: 0x3f7332, flatShading: true });
    const shrubMatB = new THREE.MeshLambertMaterial({ color: 0x568739, flatShading: true });

    // 1. Winding red-laterite village footpath leading outward from south Kanta Gate (10.8, 21.5)
    const pathPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 18; s++) {
      const pz = 21.5 + s * 3.2;
      const px = 10.8 + Math.sin(s * 0.38) * 5.2 + s * 0.45;
      const py = this.getExteriorHeight(px, pz) + 0.07;
      pathPts.push(new THREE.Vector3(px, py, pz));
    }
    const pathGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < pathPts.length - 1; i++) {
      const a = pathPts[i];
      const b = pathPts[i + 1];
      const len = a.distanceTo(b);
      this.scratchDummy.position.copy(a).add(b).multiplyScalar(0.5);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.lookAt(b);
      this.scratchDummy.updateMatrix();
      const segGeo = new THREE.BoxGeometry(2.2, 0.08, len + 0.3);
      segGeo.applyMatrix4(this.scratchDummy.matrix);
      pathGeos.push(segGeo);
    }
    const mergedPath = this.mergeBakedGeometries(pathGeos);
    if (mergedPath) {
      const pathMesh = new THREE.Mesh(mergedPath, soilPathMat);
      pathMesh.receiveShadow = false;
      this.currentZone.root.add(pathMesh);
    }

    // 2. Small distant Konkan village houses (ghars) merged by material (outside shadow frustum)
    const creamMat = new THREE.MeshLambertMaterial({ color: 0xf2e4cc });
    const plinthMat = new THREE.MeshLambertMaterial({ color: 0x7a3423 });
    const roofTileMat = new THREE.MeshLambertMaterial({ color: 0xb5492b });
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x553620 });

    const houseSpots: [number, number, number][] = [
      [-48, 36, 0.55],
      [56, -12, -1.1],
      [40, 48, -0.45]
    ];

    const vPlinthGeos: THREE.BufferGeometry[] = [];
    const vBodyGeos: THREE.BufferGeometry[] = [];
    const vWoodGeos: THREE.BufferGeometry[] = [];
    const vRoofGeos: THREE.BufferGeometry[] = [];
    const houseMat4 = new THREE.Matrix4();
    const localPartMat4 = new THREE.Matrix4();

    houseSpots.forEach(([hx, hz, rotY]) => {
      const y = this.getExteriorHeight(hx, hz);
      if (y < -1.5) return;

      this.scratchDummy.position.set(hx, y, hz);
      this.scratchDummy.rotation.set(0, rotY, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      houseMat4.copy(this.scratchDummy.matrix);

      const addHouseBox = (
        target: THREE.BufferGeometry[],
        geo: THREE.BufferGeometry,
        px: number,
        py: number,
        pz: number,
        ry = 0,
        sx = 1,
        sy = 1,
        sz = 1
      ) => {
        this.scratchDummy.position.set(px, py, pz);
        this.scratchDummy.rotation.set(0, ry, 0);
        this.scratchDummy.scale.set(sx, sy, sz);
        this.scratchDummy.updateMatrix();
        localPartMat4.multiplyMatrices(houseMat4, this.scratchDummy.matrix);
        target.push(this.bakeStaticPart(geo, localPartMat4, false));
      };

      addHouseBox(vPlinthGeos, new THREE.BoxGeometry(6.8, 2.2, 5.4), 0, -0.7, 0);
      addHouseBox(vBodyGeos, new THREE.BoxGeometry(5.6, 2.5, 4.2), 0, 1.65, -0.2);
      addHouseBox(vWoodGeos, new THREE.BoxGeometry(0.95, 1.65, 0.1), 0, 1.25, 1.92);
      for (const px of [-2.4, 2.4]) {
        addHouseBox(vWoodGeos, new THREE.BoxGeometry(0.18, 2.2, 0.18), px, 1.5, 2.45);
      }
      addHouseBox(vRoofGeos, new THREE.ConeGeometry(4.6, 1.7, 4), 0, 3.65, 0.1, Math.PI / 4, 1.22, 1.0, 1.05);
    });

    const addStaticMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material) => {
      const mGeo = this.mergeBakedGeometries(geos);
      if (mGeo) this.currentZone.root.add(new THREE.Mesh(mGeo, mat));
    };
    addStaticMerged(vPlinthGeos, plinthMat);
    addStaticMerged(vBodyGeos, creamMat);
    addStaticMerged(vWoodGeos, woodMat);
    addStaticMerged(vRoofGeos, roofTileMat);

    // 3. Laterite boulders & tropical fern/shrub clusters just outside the waist-high wall (merged)
    const rockGeos: THREE.BufferGeometry[] = [];
    const shrubAGeos: THREE.BufferGeometry[] = [];
    const shrubBGeos: THREE.BufferGeometry[] = [];

    for (let i = 0; i < 42; i++) {
      const side = i % 4;
      let bx = 0;
      let bz = 0;
      const offset = 1.6 + (i % 4) * 1.1;
      if (side === 0) {
        bx = -26.5 - offset;
        bz = -24 + (i / 42) * 44;
      } else if (side === 1) {
        bx = 26.5 + offset;
        bz = -24 + (i / 42) * 44;
      } else if (side === 2) {
        bx = -23 + (i / 42) * 46;
        bz = -27.2 - offset;
      } else {
        bx = -23 + (i / 42) * 30;
        bz = 22.0 + offset;
        // Skip behind the 4-walled house footprint (x in [-9.6, 5.2])
        if (bx > -9.6 && bx < 5.2) continue;
      }

      const by = this.getExteriorHeight(bx, bz);
      if (by < -1.8) continue;

      if (i % 2 === 0) {
        const r = 0.42 + (i % 3) * 0.24;
        this.scratchDummy.position.set(bx, by + r * 0.25 - 0.12, bz);
        this.scratchDummy.scale.set(1.3, 0.72, 1.1);
        this.scratchDummy.rotation.set(i, i * 0.7, 0);
        this.scratchDummy.updateMatrix();
        const rGeo = new THREE.DodecahedronGeometry(r, 0);
        rGeo.applyMatrix4(this.scratchDummy.matrix);
        rockGeos.push(rGeo);
      } else {
        for (let f = 0; f < 3; f++) {
          this.scratchDummy.position.set(
            bx + (f - 1) * 0.28,
            by - 0.1 + 0.25 + (f === 1 ? 0.12 : 0),
            bz + (f % 2) * 0.15
          );
          this.scratchDummy.rotation.set(0, 0, 0);
          this.scratchDummy.scale.set(1.2, 0.65, 1.1);
          this.scratchDummy.updateMatrix();
          const fGeo = new THREE.DodecahedronGeometry(0.45 + f * 0.08, 0);
          fGeo.applyMatrix4(this.scratchDummy.matrix);
          if (f % 2 === 0) shrubAGeos.push(fGeo);
          else shrubBGeos.push(fGeo);
        }
      }
    }

    const mergedRocks = this.mergeBakedGeometries(rockGeos);
    if (mergedRocks) {
      const rocks = new THREE.Mesh(mergedRocks, rockMat);
      this.currentZone.root.add(rocks);
    }
    const mergedShrubA = this.mergeBakedGeometries(shrubAGeos);
    if (mergedShrubA) this.currentZone.root.add(new THREE.Mesh(mergedShrubA, shrubMatA));
    const mergedShrubB = this.mergeBakedGeometries(shrubBGeos);
    if (mergedShrubB) this.currentZone.root.add(new THREE.Mesh(mergedShrubB, shrubMatB));
  }

  private buildBoundaryWalls(): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x823726, roughness: 0.94 });
    const blockMatA = new THREE.MeshStandardMaterial({ color: 0x702d1e, roughness: 0.92 });
    const blockMatB = new THREE.MeshStandardMaterial({ color: 0x91412c, roughness: 0.92 });

    const baseGeos: THREE.BufferGeometry[] = [];
    const blockAGeos: THREE.BufferGeometry[] = [];
    const blockBGeos: THREE.BufferGeometry[] = [];
    const wallTransform = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const wallProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const addRuggedWall = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;

      this.scratchDummy.position.set(cx, 0, cz);
      this.scratchDummy.rotation.set(0, angle, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      wallTransform.copy(this.scratchDummy.matrix);

      // Lightweight per-segment raycast occluder proxy (avoids 1,956-tri merged wall raycasts)
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.12, len), wallProxyMat);
      proxy.position.set(cx, 0.56, cz);
      proxy.rotation.set(0, angle, 0);
      proxy.matrixAutoUpdate = false;
      proxy.updateMatrix();
      proxy.matrixWorld.copy(proxy.matrix);
      this.occluders.push(proxy);
      this.occluderEntries.push({
        mesh: proxy,
        x: cx,
        z: cz,
        radius: Math.hypot(0.34, len * 0.5)
      });

      const baseH = 0.78;
      this.scratchDummy.position.set(0, baseH / 2, 0);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      localMat.multiplyMatrices(wallTransform, this.scratchDummy.matrix);
      const baseGeo = new THREE.BoxGeometry(0.62, baseH, len);
      baseGeo.applyMatrix4(localMat);
      baseGeos.push(baseGeo);

      // Rugged stone-block top course with varied heights (waist-high ~1.05m)
      const count = Math.max(2, Math.floor(len / 1.15));
      for (let i = 0; i < count; i++) {
        const bz = -len / 2 + (i + 0.5) * (len / count);
        const hVar = 0.22 + ((i * 7 + Math.round(cx)) % 3) * 0.07; // tops out around 1.00..1.14m
        this.scratchDummy.position.set(
          ((i % 3) - 1) * 0.015,
          baseH + hVar / 2 - 0.02,
          bz
        );
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        localMat.multiplyMatrices(wallTransform, this.scratchDummy.matrix);
        const bGeo = new THREE.BoxGeometry(0.68, hVar, len / count - 0.05);
        bGeo.applyMatrix4(localMat);
        if (i % 2 === 0) blockAGeos.push(bGeo);
        else blockBGeos.push(bGeo);
      }
    };

    // North wall leaves gap around x = -1.7..1.7 for Upper Terrace Gate
    addRuggedWall(-26, -26.8, -1.9, -26.8);
    addRuggedWall(1.9, -26.8, 26, -26.8);
    // West & East walls
    addRuggedWall(-26, -26.8, -26, 21.5);
    addRuggedWall(26, -26.8, 26, 21.5);
    // South wall terminates cleanly into the West (-8.6) and East (4.2) walls of the Konkan house,
    // and leaves gap around x = 9.0..12.6 for the Kanta Gate
    addRuggedWall(-26, 21.5, -8.6, 21.5);
    addRuggedWall(4.2, 21.5, 9.0, 21.5);
    addRuggedWall(12.6, 21.5, 26, 21.5);

    const mergedBase = this.mergeBakedGeometries(baseGeos);
    if (mergedBase) {
      const m = new THREE.Mesh(mergedBase, wallMat);
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
    const mergedBlockA = this.mergeBakedGeometries(blockAGeos);
    if (mergedBlockA) {
      const m = new THREE.Mesh(mergedBlockA, blockMatA);
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
    const mergedBlockB = this.mergeBakedGeometries(blockBGeos);
    if (mergedBlockB) {
      const m = new THREE.Mesh(mergedBlockB, blockMatB);
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
  }

  private buildUpperTerraceGate(): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7c3423, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.82 });

    const gate = new THREE.Group();
    gate.position.copy(this.terraceGatePos);

    for (const px of [-1.7, 1.7]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.45, 0.62), stoneMat);
      pillar.position.set(px, 1.22, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      pillar.userData.interactable = 'terrace_gate' satisfies InteractableType;
      gate.add(pillar);
      this.interactables.push(pillar);
      this.circleColliders.push({ x: px, z: this.terraceGatePos.z, radius: 0.48 });
    }

    // Seal side gap between gate pillars (±1.7 at z=-25.8) and north boundary wall (±1.9 at z=-26.8)
    this.boxColliders.push(
      { minX: -2.05, maxX: -1.45, minZ: -27.0, maxZ: -25.6 },
      { minX: 1.45, maxX: 2.05, minZ: -27.0, maxZ: -25.6 }
    );

    // Bounded scenic coastal lookout pad just beyond the North Gate (z = -26.8..-30.5)
    const lookoutPad = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.12, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x8f4830, roughness: 0.9 })
    );
    lookoutPad.position.set(0, -0.02, -2.9); // world z = -28.7
    lookoutPad.receiveShadow = true;
    gate.add(lookoutPad);

    const curbGeos: THREE.BufferGeometry[] = [];
    for (const [cx, cz, cw, cd] of [
      [-3.3, -2.9, 0.28, 3.8],
      [3.3, -2.9, 0.28, 3.8],
      [0, -4.72, 6.88, 0.28]
    ] as [number, number, number, number][]) {
      this.scratchDummy.position.set(cx, 0.21, cz);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      curbGeos.push(this.bakeStaticPart(new THREE.BoxGeometry(cw, 0.42, cd), this.scratchDummy.matrix));
    }
    const mergedCurbs = this.mergeBakedGeometries(curbGeos);
    if (mergedCurbs) {
      const curbsMesh = new THREE.Mesh(mergedCurbs, stoneMat);
      curbsMesh.castShadow = true;
      curbsMesh.receiveShadow = true;
      gate.add(curbsMesh);
    }

    const header = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.24, 0.34), woodMat);
    header.position.set(0, 2.42, 0);
    header.castShadow = true;
    header.userData.interactable = 'terrace_gate' satisfies InteractableType;
    gate.add(header);
    this.interactables.push(header);

    // Readable wooden signboard
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 0.68, 0.09),
      new THREE.MeshStandardMaterial({
        map: this.createSignboardTexture(`Clear Upper Terrace — ₹${DEMO_GOAL_RUPEES.toLocaleString()}`),
        roughness: 0.78
      })
    );
    signBoard.position.set(0, 2.86, 0.08);
    signBoard.castShadow = true;
    signBoard.userData.interactable = 'terrace_gate' satisfies InteractableType;
    gate.add(signBoard);
    this.interactables.push(signBoard);

    // Swinging wooden gate barrier
    this.terraceBarPivot = new THREE.Group();
    this.terraceBarPivot.position.set(-1.38, 0, 0);
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 0.1), woodMat);
    rail1.position.set(1.37, 0.95, 0);
    rail1.userData.interactable = 'terrace_gate' satisfies InteractableType;
    const rail2 = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.12, 0.1), woodMat);
    rail2.position.set(1.37, 0.52, 0);
    rail2.userData.interactable = 'terrace_gate' satisfies InteractableType;
    this.terraceBarPivot.add(rail1, rail2);
    gate.add(this.terraceBarPivot);
    this.interactables.push(rail1, rail2);

    this.currentZone.root.add(gate);

    // Village Trail Signpost at North Gate (visible once Dongar Slope is unlocked)
    this.courtyardTravelSignGroup = this.createTrailSignpost(
      'Dongar Slope Trail ↑',
      'travel_dongar',
      -0.38
    );
    this.courtyardTravelSignGroup.position.copy(this.currentZone.travelSignPos);
    this.courtyardTravelSignGroup.visible = false;
    this.currentZone.root.add(this.courtyardTravelSignGroup);

    // Morning Mandi Chalkboard Slate beside Level 1 Gate Kanta (shown once Dongar is unlocked)
    this.initMandiChalkboardTexture();
    this.courtyardMandiBoardGroup = this.createMandiChalkboardMesh(-0.52 + Math.PI);
    this.courtyardMandiBoardGroup.position.copy(this.currentZone.mandiBoardPos);
    this.courtyardMandiBoardGroup.visible = false;
    this.currentZone.root.add(this.courtyardMandiBoardGroup);
  }

  private createTrailSignpost(
    label: string,
    interactType: InteractableType,
    yaw: number
  ): THREE.Group {
    const group = new THREE.Group();
    group.rotation.y = yaw;

    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.85, 8), postMat);
    post.position.y = 0.92;
    post.castShadow = true;
    post.receiveShadow = true;
    post.userData.interactable = interactType;
    group.add(post);

    const signMat = new THREE.MeshStandardMaterial({
      map: this.createSignboardTexture(label),
      roughness: 0.78
    });
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.44, 0.08), signMat);
    // Offset plank onto front face of post (half post depth ~0.085 + half plank 0.04 + 0.01 clearance)
    plank.position.set(0, 1.56, 0.135);
    plank.castShadow = true;
    plank.userData.interactable = interactType;
    group.add(plank);

    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), postMat);
    pointer.rotation.z = -Math.PI / 2;
    pointer.rotation.x = Math.PI / 4;
    pointer.position.set(0.88, 1.56, 0.135);
    pointer.userData.interactable = interactType;
    group.add(pointer);

    this.interactables.push(post, plank, pointer);
    return group;
  }

  private buildVerandahAndCourtyard(): void {
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x7a3222, roughness: 0.9 });
    const plasterTex = this.createLimewashPlasterTextures();
    const wallMat = new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.92,
      metalness: 0.0
    });
    const skirtingMat = new THREE.MeshStandardMaterial({ color: 0x8f3926, roughness: 0.78 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.8 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x452b18, roughness: 0.78 });
    const tileTex = this.createTerracottaTileTexture();
    const tileMat = new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: 0.74
    });
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x8e321f, roughness: 0.72 });

    // Complete 4-Walled Konkan House (Ghar / Wada) + Verandah (Osri)
    const houseGroup = new THREE.Group();
    houseGroup.position.set(-2.2, 0, 18.8);

    const houseWallGeos: THREE.BufferGeometry[] = [];
    const houseSkirtGeos: THREE.BufferGeometry[] = [];
    const houseWoodGeos: THREE.BufferGeometry[] = [];
    const houseShutterGeos: THREE.BufferGeometry[] = [];
    const houseRoofGeos: THREE.BufferGeometry[] = [];
    const houseOcclProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const pushHousePart = (
      target: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0,
      keepUv = false
    ) => {
      this.scratchDummy.position.set(px, py, pz);
      this.scratchDummy.rotation.set(rx, ry, rz);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      target.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, keepUv));
    };

    const addHouseWallOccluder = (w: number, h: number, d: number, lx: number, ly: number, lz: number) => {
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseOcclProxyMat);
      const wx = houseGroup.position.x + lx;
      const wy = houseGroup.position.y + ly;
      const wz = houseGroup.position.z + lz;
      proxy.position.set(wx, wy, wz);
      proxy.matrixAutoUpdate = false;
      proxy.updateMatrix();
      proxy.matrixWorld.copy(proxy.matrix);
      this.occluders.push(proxy);
      this.occluderEntries.push({
        mesh: proxy,
        x: wx,
        z: wz,
        radius: Math.hypot(w * 0.5, d * 0.5)
      });
    };

    // Raised red laterite plinth covering verandah + enclosed 4-walled house
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.36, 9.2), plinthMat);
    plinth.position.set(0, 0.18, 2.1);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    houseGroup.add(plinth);
    addHouseWallOccluder(13.2, 0.36, 9.2, 0, 0.18, 2.1);

    // Four solid thick limewashed plaster walls enclosing x: -6.4..6.4, z: 0.2..6.5 (world z: 19.0..25.3)
    const wallH = 3.15;
    const wallY = 0.36 + wallH / 2;

    pushHousePart(houseWallGeos, new THREE.BoxGeometry(12.8, wallH, 0.36), 0, wallY, 0.38, 0, 0, 0, true);
    addHouseWallOccluder(12.8, wallH, 0.36, 0, wallY, 0.38);

    pushHousePart(houseWallGeos, new THREE.BoxGeometry(12.8, wallH, 0.36), 0, wallY, 6.32, 0, 0, 0, true);
    addHouseWallOccluder(12.8, wallH, 0.36, 0, wallY, 6.32);

    pushHousePart(houseWallGeos, new THREE.BoxGeometry(0.36, wallH, 6.3), -6.22, wallY, 3.35, 0, 0, 0, true);
    addHouseWallOccluder(0.36, wallH, 6.3, -6.22, wallY, 3.35);

    pushHousePart(houseWallGeos, new THREE.BoxGeometry(0.36, wallH, 6.3), 6.22, wallY, 3.35, 0, 0, 0, true);
    addHouseWallOccluder(0.36, wallH, 6.3, 6.22, wallY, 3.35);

    // 0.38m-tall red-oxide / terracotta skirting band (#8F3926) wrapped flush above the plinth
    const skirtH = 0.38;
    const skirtY = 0.36 + skirtH / 2;
    const addSkirting = (w: number, d: number, x: number, z: number) => {
      pushHousePart(houseSkirtGeos, new THREE.BoxGeometry(w, skirtH, d), x, skirtY, z);
    };
    // Front skirting split cleanly around the front doorway (x: -2.175..-0.425)
    addSkirting(4.25, 0.03, -4.295, 0.195);
    addSkirting(6.85, 0.03, 2.995, 0.195);
    // Back, left, and right exterior walls
    addSkirting(12.84, 0.03, 0, 6.505);
    addSkirting(0.03, 6.34, -6.405, 3.35);
    addSkirting(0.03, 6.34, 6.405, 3.35);

    // Recessed wooden double front door with frame
    pushHousePart(houseWoodGeos, new THREE.BoxGeometry(1.75, 2.35, 0.14), -1.3, 1.54, 0.18);

    for (const dx of [-0.41, 0.41]) {
      pushHousePart(houseShutterGeos, new THREE.BoxGeometry(0.76, 2.14, 0.08), -1.3 + dx, 1.48, 0.13);
    }

    // Helper for framed wooden shuttered windows
    const winMat4 = new THREE.Matrix4();
    const winLocalMat4 = new THREE.Matrix4();
    const addShutteredWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
      this.scratchDummy.position.set(wx, wy, wz);
      this.scratchDummy.rotation.set(0, rotY, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      winMat4.copy(this.scratchDummy.matrix);
      houseWoodGeos.push(this.bakeStaticPart(new THREE.BoxGeometry(1.22, 1.06, 0.12), winMat4));
      for (const sx of [-0.27, 0.27]) {
        this.scratchDummy.position.set(sx, 0, -0.05);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        winLocalMat4.multiplyMatrices(winMat4, this.scratchDummy.matrix);
        houseShutterGeos.push(
          this.bakeStaticPart(new THREE.BoxGeometry(0.48, 0.88, 0.07), winLocalMat4)
        );
      }
    };

    // 2 front verandah windows + left, right & back house windows
    addShutteredWindow(-4.2, 1.88, 0.18, 0);
    addShutteredWindow(2.5, 1.88, 0.18, 0);
    addShutteredWindow(-6.41, 1.88, 3.35, Math.PI / 2);
    addShutteredWindow(6.41, 1.88, 3.35, -Math.PI / 2);
    addShutteredWindow(0, 1.88, 6.51, Math.PI);

    // Triangular cream gable walls sealing East & West roof peaks
    const gableShape = new THREE.Shape();
    gableShape.moveTo(0.2, 3.5);
    gableShape.lineTo(6.5, 3.5);
    gableShape.lineTo(2.4, 5.45);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.34, bevelEnabled: false });
    gableGeo.rotateY(-Math.PI / 2);

    pushHousePart(houseWallGeos, gableGeo.clone(), -6.05, 0, 0, 0, 0, 0, true);
    pushHousePart(houseWallGeos, gableGeo, 6.39, 0, 0, 0, 0, 0, true);

    // Teak verandah pillars supporting front overhang
    for (const px of [-5.8, -2.0, 2.0, 5.8]) {
      pushHousePart(houseWoodGeos, new THREE.BoxGeometry(0.24, 2.9, 0.24), px, 1.81, -1.85);
    }

    // Horizontal verandah tie-beam + small "SAWANT BAUG" plaque
    pushHousePart(houseWoodGeos, new THREE.BoxGeometry(12.2, 0.22, 0.22), 0, 3.22, -1.85);

    const verandahPlaque = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.56, 0.08),
      new THREE.MeshStandardMaterial({
        map: this.createOrchardSignTexture('SAWANT BAUG'),
        roughness: 0.72
      })
    );
    verandahPlaque.position.set(0, 2.95, -1.99);
    houseGroup.add(verandahPlaque);

    // Full Pitched Mangalore-Tiled Terracotta Roof extending from ridge (z=2.4, y=5.45)
    // seamlessly over both the rear house (z=6.95) and the front verandah pillars (z=-2.55)
    const buildRoofSlope = (zStart: number, yStart: number, zEnd: number, yEnd: number) => {
      const dz = zEnd - zStart;
      const dy = yEnd - yStart;
      const slopeLen = Math.hypot(dz, dy);
      const pitchAngle = Math.atan2(dy, dz);
      pushHousePart(
        houseRoofGeos,
        new THREE.BoxGeometry(13.9, 0.18, slopeLen),
        0,
        (yStart + yEnd) / 2,
        (zStart + zEnd) / 2,
        -pitchAngle,
        0,
        0,
        true
      );
    };

    buildRoofSlope(2.4, 5.45, -2.65, 3.16); // Front slope over house + verandah
    buildRoofSlope(2.4, 5.45, 7.05, 3.22); // Back slope over rear walls

    // Terracotta ridge cap + dark timber eaves rafters
    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 14.0, 8), ridgeMat);
    ridgeCap.rotation.z = Math.PI / 2;
    ridgeCap.position.set(0, 5.5, 2.4);
    ridgeCap.castShadow = true;
    houseGroup.add(ridgeCap);

    for (let rx = -5.76; rx <= 5.76; rx += 1.28) {
      pushHousePart(houseShutterGeos, new THREE.BoxGeometry(0.1, 0.12, 0.55), rx, 3.12, -2.42, 0.42);
    }

    // Konkan Verandah Details: terracotta clay water pot (matka) on verandah plinth corner
    // and neat split firewood stack against the shaded west side wall
    this.addVerandahProps(houseGroup, houseWoodGeos, houseSkirtGeos);

    const addHouseMerged = (
      geos: THREE.BufferGeometry[],
      mat: THREE.Material,
      castShadow: boolean,
      receiveShadow: boolean
    ) => {
      const mGeo = this.mergeBakedGeometries(geos);
      if (!mGeo) return;
      const mesh = new THREE.Mesh(mGeo, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      houseGroup.add(mesh);
    };

    addHouseMerged(houseWallGeos, wallMat, true, true);
    addHouseMerged(houseSkirtGeos, skirtingMat, true, true);
    addHouseMerged(houseWoodGeos, woodMat, true, false);
    addHouseMerged(houseShutterGeos, shutterMat, false, false);
    addHouseMerged(houseRoofGeos, tileMat, true, true);

    this.currentZone.root.add(houseGroup);
    // Solid AABB collision covering all 4 walls and verandah plinth
    this.boxColliders.push({ minX: -8.9, maxX: 4.5, minZ: 16.3, maxZ: 25.6 });
    // Tight collider for the firewood stack tucked against the west side wall
    this.boxColliders.push({ minX: -9.35, maxX: -8.75, minZ: 19.35, maxZ: 20.75 });

    // Courtyard homestead details: Tulsi Vrindavan, subtle worn footpath & perimeter laterite boulders
    this.buildTulsiVrindavan(wallMat, skirtingMat);
    this.buildCourtyardFootpath();
    this.buildInteriorLateriteBoulders();

    // 1. Harvest Drop-Off Crate with physical growing mound
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x734a2b, roughness: 0.78 });
    const crateGroup = this.createCrateStation(this.currentZone, woodMat, rimMat);
    this.currentZone.root.add(crateGroup);
    this.boxColliders.push({ minX: -4.95, maxX: -3.45, minZ: 14.6, maxZ: 15.8 });

    // 2. Workbench / Shop Table + Lantern PointLight
    const benchGroup = this.createWorkbenchStation(this.currentZone, woodMat, rimMat);
    this.currentZone.root.add(benchGroup);
    this.boxColliders.push({ minX: -0.9, maxX: 1.3, minZ: 15.0, maxZ: 16.2 });

    // 3. Sun-Drying Courtyard Mat (Angan) + World-Space Progress Sprite
    const matGroup = this.createDryingMatStation(this.currentZone);
    this.currentZone.root.add(matGroup);

    // 4. Gate & Hanging Weighing Scale (Kanta) + Sunset Lantern
    const gateGroup = new THREE.Group();
    gateGroup.position.copy(this.scalePos);

    const postGeo = new THREE.BoxGeometry(0.65, 2.6, 0.65);
    const leftPost = new THREE.Mesh(postGeo, plinthMat);
    leftPost.position.set(-1.35, 1.3, 0);
    leftPost.castShadow = true;
    leftPost.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, plinthMat);
    rightPost.position.set(1.35, 1.3, 0);
    rightPost.castShadow = true;
    rightPost.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(rightPost);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 0.32), woodMat);
    lintel.position.set(0, 2.55, 0);
    lintel.castShadow = true;
    lintel.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(lintel);

    // Prominent "SAWANT BAUG — Konkan Cashew Orchard" arch signboard
    const archSignMat = new THREE.MeshStandardMaterial({
      map: this.createOrchardSignTexture('SAWANT BAUG', 'Konkan Cashew Orchard'),
      roughness: 0.75
    });
    const archSign = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.96, 0.12), archSignMat);
    archSign.position.set(0, 3.16, 0);
    archSign.castShadow = true;
    archSign.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(archSign);
    this.interactables.push(archSign);

    const scaleLanternLight = new THREE.PointLight(0xff9f40, 0, 12, 1.7);
    scaleLanternLight.position.set(0, 2.3, -0.35);
    gateGroup.add(scaleLanternLight);
    this.currentZone.lanternLights.push(scaleLanternLight);

    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b3835, metalness: 0.65, roughness: 0.4 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca83b, metalness: 0.7, roughness: 0.32 });

    const hookRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), ironMat);
    hookRod.position.set(0, 2.15, 0);
    hookRod.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(hookRod);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), brassMat);
    beam.position.set(0, 1.82, 0);
    beam.userData.interactable = 'scale' satisfies InteractableType;
    gateGroup.add(beam);

    const scalePanGroup = this.createScalePanAssembly(ironMat, brassMat, 'scale');
    scalePanGroup.position.set(0, 1.82, 0);
    gateGroup.add(scalePanGroup);
    this.currentZone.scalePanGroup = scalePanGroup;

    this.currentZone.root.add(gateGroup);
    this.interactables.push(leftPost, rightPost, lintel, hookRod, beam);
    this.circleColliders.push(
      { x: this.scalePos.x - 1.35, z: this.scalePos.z, radius: 0.5 },
      { x: this.scalePos.x + 1.35, z: this.scalePos.z, radius: 0.5 }
    );

    // World-Space Tutorial Waypoint Beacon (bobbing golden ring + diamond)
    this.tutorialMarkerGroup = new THREE.Group();
    const goldMat = new THREE.MeshBasicMaterial({
      color: 0xffd54f,
      transparent: true,
      opacity: 0.92
    });
    const markerRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.045, 8, 24), goldMat);
    markerRing.rotation.x = Math.PI / 2;
    this.tutorialMarkerGroup.add(markerRing);

    const markerDiamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
    markerDiamond.position.y = 0.48;
    markerDiamond.scale.set(0.85, 1.35, 0.85);
    this.tutorialMarkerGroup.add(markerDiamond);

    this.tutorialMarkerGroup.visible = false;
    this.currentZone.root.add(this.tutorialMarkerGroup);
  }

  private createCrateStation(
    zone: ZoneData,
    woodMat: THREE.Material,
    rimMat: THREE.Material
  ): THREE.Group {
    const crateGroup = new THREE.Group();
    crateGroup.position.copy(zone.cratePos);

    const crateBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 1.05), woodMat);
    crateBox.position.y = 0.36;
    crateBox.castShadow = true;
    crateBox.receiveShadow = true;
    crateBox.userData.interactable = 'crate' satisfies InteractableType;
    crateGroup.add(crateBox);

    const innerDark = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.04, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x2c1b10, roughness: 0.95 })
    );
    innerDark.position.y = 0.71;
    innerDark.userData.interactable = 'crate' satisfies InteractableType;
    crateGroup.add(innerDark);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.11), rimMat);
    rim.position.y = 0.72;
    rim.userData.interactable = 'crate' satisfies InteractableType;
    crateGroup.add(rim);

    const cratePileGroup = new THREE.Group();
    cratePileGroup.position.y = 0.72;
    crateGroup.add(cratePileGroup);

    const crateCashewGeo = new THREE.SphereGeometry(0.088, 6, 5);
    const crateCashewMat = new THREE.MeshStandardMaterial({ roughness: 0.48 });
    const crateInst = new THREE.InstancedMesh(crateCashewGeo, crateCashewMat, 54);
    const crateYellow = new THREE.Color(0xf2b705);
    const crateRed = new THREE.Color(0xd94826);
    for (let i = 0; i < 54; i++) {
      crateInst.setColorAt(i, i % 2 === 0 ? crateYellow : crateRed);
    }
    if (crateInst.instanceColor) crateInst.instanceColor.needsUpdate = true;
    crateInst.count = 0;
    crateInst.frustumCulled = false;
    cratePileGroup.add(crateInst);

    zone.cratePileGroup = cratePileGroup;
    zone.crateInstancedMesh = crateInst;
    zone.interactables.push(crateBox, innerDark, rim);
    return crateGroup;
  }

  private createWorkbenchStation(
    zone: ZoneData,
    woodMat: THREE.Material,
    rimMat: THREE.Material
  ): THREE.Group {
    const benchGroup = new THREE.Group();
    benchGroup.position.copy(zone.workbenchPos);
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 1.05), rimMat);
    benchTop.position.y = 0.92;
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    benchTop.userData.interactable = 'shop' satisfies InteractableType;
    benchGroup.add(benchTop);

    for (const lx of [-0.9, 0.9]) {
      for (const lz of [-0.42, 0.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), woodMat);
        leg.position.set(lx, 0.45, lz);
        leg.castShadow = true;
        leg.userData.interactable = 'shop' satisfies InteractableType;
        benchGroup.add(leg);
        zone.interactables.push(leg);
      }
    }

    const samplePole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.03, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xc2a253, roughness: 0.65 })
    );
    samplePole.rotation.z = Math.PI / 2;
    samplePole.rotation.y = 0.22;
    samplePole.position.set(-0.2, 1.01, 0.05);
    samplePole.userData.interactable = 'shop' satisfies InteractableType;
    benchGroup.add(samplePole);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.28, 8),
      new THREE.MeshStandardMaterial({
        color: 0xe6a62e,
        emissive: 0xff9d2e,
        emissiveIntensity: 0.55,
        roughness: 0.35
      })
    );
    lantern.position.set(0.68, 1.12, -0.15);
    lantern.userData.interactable = 'shop' satisfies InteractableType;
    benchGroup.add(lantern);

    const lanternLight = new THREE.PointLight(0xff9f40, 0, 12, 1.7);
    lanternLight.position.set(0.68, 1.4, -0.15);
    benchGroup.add(lanternLight);
    zone.lanternLights.push(lanternLight);

    zone.interactables.push(benchTop, samplePole, lantern);
    return benchGroup;
  }

  private createDryingMatStation(zone: ZoneData): THREE.Group {
    const matGroup = new THREE.Group();
    matGroup.position.copy(zone.matPos);

    const anganBorder = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x7b3b27, roughness: 0.94 })
    );
    anganBorder.position.y = 0.02;
    anganBorder.receiveShadow = true;
    anganBorder.userData.interactable = 'mat' satisfies InteractableType;
    matGroup.add(anganBorder);

    const matRolledMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xb58b4f, roughness: 0.85 })
    );
    matRolledMesh.rotation.x = Math.PI / 2;
    matRolledMesh.position.set(1.2, 0.18, 0);
    matRolledMesh.castShadow = true;
    matRolledMesh.userData.interactable = 'mat' satisfies InteractableType;
    matGroup.add(matRolledMesh);

    const matUnrolledGroup = new THREE.Group();
    const wovenMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.15, 0.035, 2.25),
      new THREE.MeshStandardMaterial({ map: this.createWovenMatTexture(), roughness: 0.88 })
    );
    wovenMesh.position.y = 0.05;
    wovenMesh.receiveShadow = true;
    wovenMesh.userData.interactable = 'mat' satisfies InteractableType;
    matUnrolledGroup.add(wovenMesh);

    const matCashewsGroup = new THREE.Group();
    matCashewsGroup.position.y = 0.08;
    matUnrolledGroup.add(matCashewsGroup);

    const matCashewGeo = new THREE.SphereGeometry(0.082, 6, 5);
    const matInstancedMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.03 });
    const matInstancedMesh = new THREE.InstancedMesh(matCashewGeo, matInstancedMat, 48);
    matInstancedMesh.count = 0;
    matInstancedMesh.frustumCulled = false;
    matCashewsGroup.add(matInstancedMesh);

    const matProgressCanvas = document.createElement('canvas');
    matProgressCanvas.width = 256;
    matProgressCanvas.height = 72;
    const matProgressTex = new THREE.CanvasTexture(matProgressCanvas);
    matProgressTex.colorSpace = THREE.SRGBColorSpace;
    const matProgressSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: matProgressTex, transparent: true, depthWrite: false })
    );
    matProgressSprite.position.set(0, 1.05, 0);
    matProgressSprite.scale.set(1.6, 0.45, 1);
    matProgressSprite.visible = false;
    matUnrolledGroup.add(matProgressSprite);

    matUnrolledGroup.visible = false;
    matGroup.add(matUnrolledGroup);

    zone.matRolledMesh = matRolledMesh;
    zone.matUnrolledGroup = matUnrolledGroup;
    zone.matCashewsGroup = matCashewsGroup;
    zone.matInstancedMesh = matInstancedMesh;
    zone.matInstancedMat = matInstancedMat;
    zone.matProgressSprite = matProgressSprite;
    zone.matProgressCanvas = matProgressCanvas;
    zone.matProgressTex = matProgressTex;
    zone.interactables.push(anganBorder, matRolledMesh, wovenMesh);

    return matGroup;
  }

  private createScalePanAssembly(
    ironMat: THREE.Material,
    brassMat: THREE.Material,
    interactType: InteractableType
  ): THREE.Group {
    const panGroup = new THREE.Group();
    for (const sx of [-0.46, 0.46]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55, 6), ironMat);
      chain.position.set(sx, -0.28, 0);
      chain.userData.interactable = interactType;
      panGroup.add(chain);
      this.interactables.push(chain);

      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.07, 12), brassMat);
      pan.position.set(sx, -0.56, 0);
      pan.castShadow = true;
      pan.userData.interactable = interactType;
      panGroup.add(pan);
      this.interactables.push(pan);
    }
    return panGroup;
  }

  private addVerandahProps(
    houseGroup: THREE.Group,
    houseWoodGeos: THREE.BufferGeometry[],
    houseSkirtGeos: THREE.BufferGeometry[]
  ): void {
    // 1. Terracotta clay water pot (matka) on the front-east corner of the verandah plinth
    const matkaGroup = new THREE.Group();
    matkaGroup.position.set(6.12, 0.36, -2.14);

    const standMat = new THREE.MeshStandardMaterial({ color: 0x8f6b3e, roughness: 0.92 });
    const stand = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 7, 16), standMat);
    stand.rotation.x = Math.PI / 2;
    stand.position.y = 0.03;
    stand.castShadow = true;
    matkaGroup.add(stand);

    const matkaProfile = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.11, 0.02),
      new THREE.Vector2(0.195, 0.13),
      new THREE.Vector2(0.21, 0.24),
      new THREE.Vector2(0.16, 0.35),
      new THREE.Vector2(0.095, 0.41),
      new THREE.Vector2(0.125, 0.45),
      new THREE.Vector2(0.105, 0.45)
    ];
    const clayMat = new THREE.MeshStandardMaterial({ color: 0xa64b32, roughness: 0.74 });
    const matkaBody = new THREE.Mesh(new THREE.LatheGeometry(matkaProfile, 14), clayMat);
    matkaBody.position.y = 0.02;
    matkaBody.castShadow = true;
    matkaBody.receiveShadow = true;
    matkaGroup.add(matkaBody);

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.085, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.62, roughness: 0.36 })
    );
    lid.position.y = 0.48;
    lid.castShadow = true;
    matkaGroup.add(lid);
    houseGroup.add(matkaGroup);

    // 2. Neat stack of split firewood tucked against the shaded west side wall of the house (merged)
    const splitBarkMat = new THREE.MeshStandardMaterial({ color: 0x56351f, roughness: 0.92, flatShading: true });
    const splitHeartMat = new THREE.MeshStandardMaterial({ color: 0xc2935e, roughness: 0.85 });
    const barkGeos: THREE.BufferGeometry[] = [];
    const heartGeos: THREE.BufferGeometry[] = [];

    const stackOx = -6.82;
    const stackOz = 1.25;

    const rows = [
      { count: 4, y: 0.075, xStart: -0.22 },
      { count: 3, y: 0.195, xStart: -0.15 },
      { count: 2, y: 0.31, xStart: -0.08 }
    ];
    let logIdx = 0;
    for (const row of rows) {
      for (let i = 0; i < row.count; i++) {
        const logGeo = new THREE.CylinderGeometry(0.082, 0.092, 0.82, 6);
        logGeo.rotateX(Math.PI / 2);
        this.scratchDummy.position.set(
          stackOx + row.xStart + i * 0.145 + (logIdx % 2 === 0 ? 0.008 : -0.008),
          row.y,
          stackOz + ((logIdx % 3) - 1) * 0.025
        );
        this.scratchDummy.scale.set(1.08, 0.78, 1);
        this.scratchDummy.rotation.set(0, 0, ((logIdx % 5) - 2) * 0.08);
        this.scratchDummy.updateMatrix();
        const baked = this.bakeStaticPart(logGeo, this.scratchDummy.matrix, false);
        if (logIdx % 3 === 0) heartGeos.push(baked);
        else barkGeos.push(baked);
        logIdx++;
      }
    }

    // Small chopping stump beside the firewood stack
    this.scratchDummy.position.set(stackOx - 0.04, 0.16, stackOz - 0.58);
    this.scratchDummy.rotation.set(0, 0, 0);
    this.scratchDummy.scale.set(1, 1, 1);
    this.scratchDummy.updateMatrix();
    houseWoodGeos.push(
      this.bakeStaticPart(new THREE.CylinderGeometry(0.16, 0.19, 0.32, 7), this.scratchDummy.matrix)
    );

    this.scratchDummy.position.set(stackOx - 0.04, 0.32, stackOz - 0.58);
    this.scratchDummy.updateMatrix();
    heartGeos.push(
      this.bakeStaticPart(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 7), this.scratchDummy.matrix)
    );

    // Subtle terracotta rain-splash curb stone beside the stack
    this.scratchDummy.position.set(stackOx - 0.34, 0.04, stackOz);
    this.scratchDummy.updateMatrix();
    houseSkirtGeos.push(
      this.bakeStaticPart(new THREE.BoxGeometry(0.12, 0.08, 0.85), this.scratchDummy.matrix)
    );

    const mergedBark = this.mergeBakedGeometries(barkGeos);
    if (mergedBark) {
      const m = new THREE.Mesh(mergedBark, splitBarkMat);
      m.castShadow = true;
      m.receiveShadow = true;
      houseGroup.add(m);
    }
    const mergedHeart = this.mergeBakedGeometries(heartGeos);
    if (mergedHeart) {
      const m = new THREE.Mesh(mergedHeart, splitHeartMat);
      m.castShadow = true;
      m.receiveShadow = true;
      houseGroup.add(m);
    }
  }

  private buildTulsiVrindavan(wallMat: THREE.Material, terracottaMat: THREE.Material): void {
    const tulsi = new THREE.Group();
    tulsi.position.set(-6.8, 0, 15.2);

    const wallGeos: THREE.BufferGeometry[] = [];
    const terraGeos: THREE.BufferGeometry[] = [];
    const bushParts: THREE.BufferGeometry[] = [];

    const pushBox = (target: THREE.BufferGeometry[], w: number, h: number, d: number, y: number, keepUv = false) => {
      this.scratchDummy.position.set(0, y, 0);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      target.push(this.bakeStaticPart(new THREE.BoxGeometry(w, h, d), this.scratchDummy.matrix, keepUv));
    };

    pushBox(terraGeos, 0.9, 0.14, 0.9, 0.07);
    pushBox(wallGeos, 0.72, 0.14, 0.72, 0.21, true);
    pushBox(wallGeos, 0.54, 0.56, 0.54, 0.56, true);
    pushBox(terraGeos, 0.64, 0.12, 0.64, 0.9);

    const mergedWall = this.mergeBakedGeometries(wallGeos);
    if (mergedWall) {
      const m = new THREE.Mesh(mergedWall, wallMat);
      m.castShadow = true;
      m.receiveShadow = true;
      tulsi.add(m);
    }
    const mergedTerra = this.mergeBakedGeometries(terraGeos);
    if (mergedTerra) {
      const m = new THREE.Mesh(mergedTerra, terracottaMat);
      m.castShadow = true;
      m.receiveShadow = true;
      tulsi.add(m);
    }

    // Tiny front diya niche + soil + leafy bush merged as 1 vertex-colored mesh
    this.scratchDummy.position.set(0, 0.62, -0.265);
    this.scratchDummy.rotation.set(0, 0, 0);
    this.scratchDummy.scale.set(1, 1, 1);
    this.scratchDummy.updateMatrix();
    const nicheGeo = new THREE.BoxGeometry(0.16, 0.18, 0.04);
    bushParts.push(this.createColoredPart(nicheGeo, 0x3b1f16, this.scratchDummy.matrix));
    nicheGeo.dispose();

    this.scratchDummy.position.set(0, 0.545, -0.28);
    this.scratchDummy.updateMatrix();
    const diyaGeo = new THREE.CylinderGeometry(0.045, 0.025, 0.03, 7);
    bushParts.push(this.createColoredPart(diyaGeo, 0xb85032, this.scratchDummy.matrix));
    diyaGeo.dispose();

    this.scratchDummy.position.set(0, 0.95, 0);
    this.scratchDummy.updateMatrix();
    const soilGeo = new THREE.BoxGeometry(0.44, 0.05, 0.44);
    bushParts.push(this.createColoredPart(soilGeo, 0x4a2b1a, this.scratchDummy.matrix));
    soilGeo.dispose();

    const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.24, 5);
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2 + 0.3;
      this.scratchDummy.position.set(Math.cos(ang) * 0.05, 1.07, Math.sin(ang) * 0.05);
      this.scratchDummy.rotation.set(Math.sin(ang) * 0.25, 0, -Math.cos(ang) * 0.25);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      bushParts.push(this.createColoredPart(stemGeo, 0x5c4228, this.scratchDummy.matrix));
    }
    stemGeo.dispose();

    const leafColors = [0x3d7a32, 0x4e8f3b, 0x62a344];
    const leafClusterOffsets: [number, number, number, number][] = [
      [0, 1.24, 0, 0.13],
      [-0.1, 1.15, 0.06, 0.11],
      [0.11, 1.16, 0.04, 0.11],
      [0.03, 1.14, -0.1, 0.11],
      [-0.07, 1.13, -0.07, 0.1],
      [0.07, 1.22, -0.05, 0.09],
      [-0.05, 1.23, 0.07, 0.09],
      [0, 1.32, 0.01, 0.08]
    ];
    leafClusterOffsets.forEach(([lx, ly, lz, rad], idx) => {
      const g = new THREE.DodecahedronGeometry(rad, 0);
      this.scratchDummy.position.set(lx, ly, lz);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1.1, 0.88, 1.1);
      this.scratchDummy.updateMatrix();
      bushParts.push(
        this.createColoredPart(g, leafColors[idx % leafColors.length], this.scratchDummy.matrix)
      );
      g.dispose();
    });

    const mergedBush = this.mergeBakedGeometries(bushParts);
    if (mergedBush) {
      const bushMesh = new THREE.Mesh(
        mergedBush,
        new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
      );
      bushMesh.castShadow = true;
      tulsi.add(bushMesh);
    }

    this.currentZone.root.add(tulsi);
    this.boxColliders.push({ minX: -7.32, maxX: -6.28, minZ: 14.68, maxZ: 15.72 });
  }

  private buildCourtyardFootpath(): void {
    const pathTex = this.createFootpathTexture();
    const pathMat = new THREE.MeshStandardMaterial({
      map: pathTex,
      transparent: true,
      roughness: 0.95,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const getSurfaceY = (x: number, z: number): number => {
      const inCourt = x >= -7.25 && x <= 12.25 && z >= 11.9 && z <= 21.1;
      return Math.max(this.getTerrainHeight(x, z), inCourt ? 0.04 : 0) + 0.008;
    };

    const addPathRibbon = (points: THREE.Vector3[], halfWidth: number, steps: number) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const crossSamples = 5;
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const center = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        // Perpendicular XZ vector
        const nx = -tangent.z;
        const nz = tangent.x;
        const nLen = Math.hypot(nx, nz) || 1;
        const px = nx / nLen;
        const pz = nz / nLen;

        for (let j = 0; j < crossSamples; j++) {
          const u = j / (crossSamples - 1);
          const lateral = (u - 0.5) * 2 * halfWidth;
          const vx = center.x + px * lateral;
          const vz = center.z + pz * lateral;
          const vy = getSurfaceY(vx, vz);
          positions.push(vx, vy, vz);
          uvs.push(u, t);
        }
      }

      for (let i = 0; i < steps; i++) {
        for (let j = 0; j < crossSamples - 1; j++) {
          const a = i * crossSamples + j;
          const b = a + 1;
          const c = (i + 1) * crossSamples + j;
          const d = c + 1;
          indices.push(a, c, b);
          indices.push(b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, pathMat);
      mesh.receiveShadow = true;
      this.currentZone.root.add(mesh);
    };

    // Main curved footpath from verandah steps to Gate Scale (Kanta) and out toward the lane
    addPathRibbon(
      [
        new THREE.Vector3(-2.2, 0, 16.0),
        new THREE.Vector3(-1.6, 0, 13.5),
        new THREE.Vector3(2.0, 0, 12.4),
        new THREE.Vector3(6.8, 0, 12.9),
        new THREE.Vector3(10.5, 0, 15.5),
        new THREE.Vector3(10.8, 0, 18.2),
        new THREE.Vector3(10.8, 0, 21.3)
      ],
      0.88,
      44
    );

    // Subtle worn footpath branching into the orchard between the front cashew trees
    addPathRibbon(
      [
        new THREE.Vector3(0.2, 0, 12.6),
        new THREE.Vector3(-2.2, 0, 9.6),
        new THREE.Vector3(-5.0, 0, 5.2),
        new THREE.Vector3(-6.0, 0, 1.4)
      ],
      0.66,
      30
    );

    addPathRibbon(
      [
        new THREE.Vector3(2.8, 0, 12.5),
        new THREE.Vector3(2.7, 0, 8.6),
        new THREE.Vector3(2.5, 0, 4.2)
      ],
      0.6,
      24
    );
  }

  private buildInteriorLateriteBoulders(): void {
    const jambhaMatA = new THREE.MeshLambertMaterial({
      color: 0x7d3423,
      flatShading: true
    });
    const jambhaMatB = new THREE.MeshLambertMaterial({
      color: 0x662b1e,
      flatShading: true
    });

    // 10 weathered jambha stone clusters tucked along interior boundary walls & corners,
    // well clear of fallen cashew spawn zones beneath canopies.
    const clusterCoords: [number, number][] = [
      [-24.6, -25.4],
      [-13.0, -25.6],
      [13.5, -25.6],
      [24.5, -25.2],
      [-24.8, -11.0],
      [-24.8, 10.5],
      [-24.4, 20.1],
      [24.8, -9.5],
      [24.8, 12.0],
      [24.3, 20.1]
    ];

    const geosA: THREE.BufferGeometry[] = [];
    const geosB: THREE.BufferGeometry[] = [];
    const boulderProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    clusterCoords.forEach(([cx, cz], idx) => {
      const baseY = this.getTerrainHeight(cx, cz);
      this.interiorBoulderSpots.push(new THREE.Vector3(cx, baseY, cz));

      const stoneCount = 2 + (idx % 3); // 2..4 stones per cluster
      for (let s = 0; s < stoneCount; s++) {
        const rad = s === 0 ? 0.34 + (idx % 2) * 0.08 : 0.18 + ((idx + s) % 3) * 0.06;
        const ang = (s / stoneCount) * Math.PI * 2 + idx * 0.9;
        const dist = s === 0 ? 0 : 0.32 + s * 0.08;
        const sx = cx + Math.cos(ang) * dist;
        const sz = cz + Math.sin(ang) * dist;
        this.scratchDummy.position.set(sx, baseY + rad * 0.35 - 0.06, sz);
        this.scratchDummy.scale.set(1.25, 0.7, 1.05);
        this.scratchDummy.rotation.set(idx * 0.5 + s, ang, s * 0.4);
        this.scratchDummy.updateMatrix();
        const baked = this.bakeStaticPart(
          new THREE.DodecahedronGeometry(rad, 0),
          this.scratchDummy.matrix,
          false
        );
        if ((idx + s) % 2 === 0) geosA.push(baked);
        else geosB.push(baked);
      }

      const proxy = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.05), boulderProxyMat);
      proxy.position.set(cx, baseY + 0.16, cz);
      proxy.castShadow = false;
      proxy.receiveShadow = false;
      proxy.matrixAutoUpdate = false;
      proxy.updateMatrix();
      proxy.matrixWorld.copy(proxy.matrix);
      this.occluders.push(proxy);
      this.occluderEntries.push({ mesh: proxy, x: cx, z: cz, radius: 0.85 });

      this.circleColliders.push({ x: cx, z: cz, radius: 0.62 });
    });

    const mergedA = this.mergeBakedGeometries(geosA);
    if (mergedA) {
      const m = new THREE.Mesh(mergedA, jambhaMatA);
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
    const mergedB = this.mergeBakedGeometries(geosB);
    if (mergedB) {
      const m = new THREE.Mesh(mergedB, jambhaMatB);
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
  }

  private buildTrees(): void {
    const positions: [number, number][] = [
      [-18, 4],
      [-10, 5],
      [-2, 2],
      [7, 4],
      [16, 3],
      [-20, -4],
      [-12, -3],
      [-4, -6],
      [5, -4],
      [14, -5],
      [21, -2],
      [-17, -14],
      [-8, -15],
      [2, -16],
      [11, -14],
      [19, -15]
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4d36, roughness: 0.9 });
    const canopyFoliageMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true
    });
    const leafColorHexes = [0x3d6e33, 0x4e8739, 0x659b3e];
    const stainMat = new THREE.MeshLambertMaterial({
      map: this.createFeatheredLeafStainTexture(),
      transparent: true,
      depthWrite: false
    });
    const sharedStainGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const sharedRootGeo = new THREE.ConeGeometry(0.16, 0.72, 5);
    const trunkOcclProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const allStainGeos: THREE.BufferGeometry[] = [];
    const allRootGeos: THREE.BufferGeometry[] = [];
    const allTrunkGeos: THREE.BufferGeometry[] = [];
    const treeWorldMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const lookTarget = new THREE.Vector3();

    positions.forEach(([x, z], idx) => {
      const y = this.getTerrainHeight(x, z);
      const heightScale = 0.85 + ((idx * 37) % 100) / 100 * 0.4; // 0.85x..1.25x
      const leanAngle = (((idx * 53) % 100) / 100 - 0.5) * 0.42; // ±12° (~0.21 rad)
      const leanDir = idx * 1.9;

      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      treeWorldMat.copy(this.scratchDummy.matrix);

      // Soft feathered irregular ground stain (merged into 1 draw call across all 16 trees)
      this.scratchDummy.position.set(0, 0.02, 0);
      this.scratchDummy.rotation.set(-Math.PI / 2, 0, idx * 0.8, 'XYZ');
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      localMat.multiplyMatrices(treeWorldMat, this.scratchDummy.matrix);
      allStainGeos.push(this.bakeStaticPart(sharedStainGeo.clone(), localMat, true));

      // Exposed knobby roots around trunk base (merged, no castShadow)
      for (let r = 0; r < 4; r++) {
        const ra = (r / 4) * Math.PI * 2 + idx * 0.6;
        this.scratchDummy.position.set(Math.cos(ra) * 0.34, 0.14, Math.sin(ra) * 0.34);
        this.scratchDummy.rotation.set(Math.sin(ra) * 0.95, 0, -Math.cos(ra) * 0.95);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        localMat.multiplyMatrices(treeWorldMat, this.scratchDummy.matrix);
        allRootGeos.push(this.bakeStaticPart(sharedRootGeo.clone(), localMat, false));
      }

      // Crooked leaning trunk (merged visually; lightweight proxy kept in occluders)
      const leanX = Math.cos(leanDir) * Math.sin(leanAngle);
      const leanZ = Math.sin(leanDir) * Math.sin(leanAngle);
      const trunkH = 1.65 * heightScale;

      const trunkGeo = new THREE.CylinderGeometry(0.26, 0.4, trunkH, 7);
      this.scratchDummy.position.set(leanX * 0.5, trunkH * 0.5, leanZ * 0.5);
      this.scratchDummy.rotation.set(leanZ, 0, -leanX);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      localMat.multiplyMatrices(treeWorldMat, this.scratchDummy.matrix);
      allTrunkGeos.push(this.bakeStaticPart(trunkGeo.clone(), localMat, false));

      const trunkProxy = new THREE.Mesh(trunkGeo, trunkOcclProxyMat);
      trunkProxy.position.set(x + leanX * 0.5, y + trunkH * 0.5, z + leanZ * 0.5);
      trunkProxy.rotation.set(leanZ, 0, -leanX);
      trunkProxy.matrixAutoUpdate = false;
      trunkProxy.updateMatrix();
      trunkProxy.matrixWorld.copy(trunkProxy.matrix);
      this.occluders.push(trunkProxy);
      this.occluderEntries.push({
        mesh: trunkProxy,
        x: trunkProxy.position.x,
        z: trunkProxy.position.z,
        radius: Math.max(0.65, trunkH * 0.6)
      });

      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, y, z);

      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(leanX * trunkH, trunkH * 0.92, leanZ * trunkH);
      treeGroup.add(canopyGroup);

      // Forked spreading branches + 5-6 overlapping faceted foliage clusters (merged per tree canopy)
      const branchGeos: THREE.BufferGeometry[] = [];
      const foliageParts: THREE.BufferGeometry[] = [];

      const branchCount = 4 + (idx % 2);
      for (let b = 0; b < branchCount; b++) {
        const ang = (b / branchCount) * Math.PI * 2 + idx * 0.75 + (b % 2) * 0.25;
        const dist = (1.35 + ((idx + b) % 3) * 0.32) * Math.sqrt(heightScale);
        const bx = Math.cos(ang) * dist;
        const bz = Math.sin(ang) * dist;
        const by = (0.9 + (b % 2) * 0.42) * heightScale;

        this.scratchDummy.position.set(bx * 0.5, by * 0.5, bz * 0.5);
        this.scratchDummy.scale.set(1, 1, 1);
        lookTarget.set(bx, by + 0.45, bz);
        this.scratchDummy.lookAt(lookTarget);
        this.scratchDummy.rotateX(Math.PI / 2);
        this.scratchDummy.updateMatrix();
        branchGeos.push(
          this.bakeStaticPart(
            new THREE.CylinderGeometry(0.09, 0.19, dist * 1.35, 6),
            this.scratchDummy.matrix,
            false
          )
        );

        const puffRadius = (1.32 + ((idx + b) % 3) * 0.24) * Math.pow(heightScale, 0.35);
        const puffGeo = new THREE.DodecahedronGeometry(puffRadius, 0);
        this.scratchDummy.position.set(bx * 1.04, by + 0.55, bz * 1.04);
        this.scratchDummy.scale.set(1.22, 0.72, 1.12);
        this.scratchDummy.rotation.set(b * 0.3, ang, 0.2);
        this.scratchDummy.updateMatrix();
        foliageParts.push(
          this.createColoredPart(
            puffGeo,
            leafColorHexes[(idx + b) % leafColorHexes.length],
            this.scratchDummy.matrix
          )
        );
        puffGeo.dispose();
      }

      // Upper asymmetric crown clusters
      for (let c = 0; c < 2; c++) {
        const crownGeo = new THREE.DodecahedronGeometry(
          (1.65 - c * 0.25) * Math.pow(heightScale, 0.35),
          0
        );
        this.scratchDummy.position.set(
          (c - 0.5) * 0.65,
          (1.65 + c * 0.45) * heightScale,
          (0.5 - c) * 0.5
        );
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1.26, 0.74, 1.18);
        this.scratchDummy.updateMatrix();
        foliageParts.push(
          this.createColoredPart(
            crownGeo,
            leafColorHexes[(idx + c + 1) % leafColorHexes.length],
            this.scratchDummy.matrix
          )
        );
        crownGeo.dispose();
      }

      const mergedBranches = this.mergeBakedGeometries(branchGeos);
      if (mergedBranches) {
        const branchMesh = new THREE.Mesh(mergedBranches, trunkMat);
        branchMesh.castShadow = true;
        canopyGroup.add(branchMesh);
      }

      const canopyCenter = new THREE.Vector3(
        x + leanX * trunkH,
        y + trunkH + 1.4,
        z + leanZ * trunkH
      );

      const mergedFoliage = this.mergeBakedGeometries(foliageParts);
      if (mergedFoliage) {
        const foliageMesh = new THREE.Mesh(mergedFoliage, canopyFoliageMat);
        foliageMesh.castShadow = true;
        foliageMesh.receiveShadow = true;
        foliageMesh.userData.treeId = idx;
        canopyGroup.add(foliageMesh);
        this.treeCanopyTargets.push(foliageMesh);
        this.treeCanopyEntries.push({
          mesh: foliageMesh,
          x: canopyCenter.x,
          z: canopyCenter.z,
          radius: 4.5
        });
      }

      this.currentZone.root.add(treeGroup);
      this.circleColliders.push({ x, z, radius: 0.58 });

      this.trees.push({
        id: idx,
        group: treeGroup,
        canopyGroup,
        position: new THREE.Vector3(x, y, z),
        trunkRadius: 0.58,
        canopyCenter,
        canopyRadius: 3.4,
        shakeTimer: 0,
        shakesLeft: 2
      });
    });

    sharedStainGeo.dispose();
    sharedRootGeo.dispose();

    const mergedStains = this.mergeBakedGeometries(allStainGeos);
    if (mergedStains) {
      const stainsMesh = new THREE.Mesh(mergedStains, stainMat);
      stainsMesh.receiveShadow = false;
      this.currentZone.root.add(stainsMesh);
    }

    const mergedRoots = this.mergeBakedGeometries(allRootGeos);
    if (mergedRoots) {
      const rootsMesh = new THREE.Mesh(mergedRoots, trunkMat);
      rootsMesh.castShadow = false;
      rootsMesh.receiveShadow = true;
      this.currentZone.root.add(rootsMesh);
    }

    const mergedTrunks = this.mergeBakedGeometries(allTrunkGeos);
    if (mergedTrunks) {
      const trunksMesh = new THREE.Mesh(mergedTrunks, trunkMat);
      trunksMesh.castShadow = true;
      trunksMesh.receiveShadow = true;
      this.currentZone.root.add(trunksMesh);
    }
  }

  /**
   * Builds a single multi-blade Konkan grass tuft geometry (5 thin, tapered,
   * outward-splayed blades merged together) normalized to height ~1.0m.
   */
  private createGrassTuftGeometry(): THREE.BufferGeometry {
    const positions: number[] = [];
    const indices: number[] = [];
    const bladeCount = 5;

    for (let b = 0; b < bladeCount; b++) {
      const az = (b / bladeCount) * Math.PI * 2 + (b % 2) * 0.28;
      const r0 = 0.018 + (b % 2) * 0.014;
      const h = 0.78 + (b % 3) * 0.11;
      const splay = 0.12 + (b % 3) * 0.045;
      const w0 = 0.032;
      const w1 = 0.02;

      const rx = Math.cos(az);
      const rz = Math.sin(az);
      const tx = -rz;
      const tz = rx;

      const baseIdx = positions.length / 3;
      const rMid = r0 + splay * 0.42;
      const rTip = r0 + splay;

      // v0, v1: base
      positions.push(rx * r0 - tx * w0, 0, rz * r0 - tz * w0);
      positions.push(rx * r0 + tx * w0, 0, rz * r0 + tz * w0);
      // v2, v3: mid-height tapered outward
      positions.push(rx * rMid - tx * w1, h * 0.52, rz * rMid - tz * w1);
      positions.push(rx * rMid + tx * w1, h * 0.52, rz * rMid + tz * w1);
      // v4: tip
      positions.push(rx * rTip, h, rz * rTip);

      indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
      indices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);
      indices.push(baseIdx + 2, baseIdx + 3, baseIdx + 4);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildInstancedDryLeavesAndGrass(): void {
    this.buildInstancedDryLeavesForZone(this.currentZone, (x, z) => this.getCourtyardHeight(x, z));

    // Multi-blade grass tufts clustered organically along inner wall base, around rocks & tree roots
    const grassGeo = this.createGrassTuftGeometry();
    const grassMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide
    });

    const grassPalette = [
      new THREE.Color(0x5c7333), // muted olive
      new THREE.Color(0x758038), // sunlit moss
      new THREE.Color(0x9a8d47) // dry hillside straw
    ];

    const grassSpots: { x: number; z: number }[] = [];

    const addCluster = (cx: number, cz: number, count: number, spread: number) => {
      for (let k = 0; k < count; k++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.random() * spread;
        const gx = THREE.MathUtils.clamp(cx + Math.cos(ang) * dist, -25.4, 25.4);
        const gz = THREE.MathUtils.clamp(cz + Math.sin(ang) * dist, -26.2, 21.0);
        grassSpots.push({ x: gx, z: gz });
      }
    };

    // 1. Clusters along the inner laterite boundary wall base
    for (let z = -24; z <= 19; z += 4.2) {
      addCluster(-25.15, z + (Math.random() - 0.5) * 1.2, 4, 0.55);
      addCluster(25.15, z + (Math.random() - 0.5) * 1.2, 4, 0.55);
    }
    for (let x = -23; x <= 23; x += 4.4) {
      if (Math.abs(x) < 2.4) continue; // Keep Upper Terrace Gate clear
      addCluster(x + (Math.random() - 0.5) * 1.1, -26.05, 4, 0.5);
    }
    // South wall segments outside the house & Kanta gate
    for (const sx of [-23, -18.5, -14, -10.5, 5.8, 7.8, 14.5, 19.5, 23.5]) {
      addCluster(sx, 20.85, 4, 0.45);
    }

    // 2. Clusters tucked around interior laterite boulder clusters
    for (const spot of this.interiorBoulderSpots) {
      addCluster(spot.x, spot.z, 5, 0.85);
    }

    // 3. Clusters tucked near tree roots
    for (const tree of this.trees) {
      const rootClusterCount = 2 + (tree.id % 2);
      for (let c = 0; c < rootClusterCount; c++) {
        const ang = (c / rootClusterCount) * Math.PI * 2 + tree.id * 0.9;
        const r = 0.52 + Math.random() * 0.35;
        addCluster(tree.position.x + Math.cos(ang) * r, tree.position.z + Math.sin(ang) * r, 3, 0.34);
      }
    }

    const dummy = new THREE.Object3D();
    this.currentZone.totalGrassCount = grassSpots.length;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassSpots.length);
    this.currentZone.grassInst = grassInst;
    const tuftColor = new THREE.Color();

    grassSpots.forEach(({ x: gx, z: gz }, i) => {
      dummy.position.set(gx, this.getCourtyardHeight(gx, gz), gz);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.16,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.16
      );
      const height = 0.18 + Math.random() * 0.2; // 0.18m..0.38m
      const xzScale = 0.85 + Math.random() * 0.45;
      dummy.scale.set(xzScale, height, xzScale);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);

      const baseCol = grassPalette[i % grassPalette.length];
      const nextCol = grassPalette[(i + 1) % grassPalette.length];
      tuftColor.lerpColors(baseCol, nextCol, Math.random() * 0.45);
      tuftColor.offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
      grassInst.setColorAt(i, tuftColor);
    });

    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    this.currentZone.root.add(grassInst);
  }

  private buildInstancedDryLeavesForZone(
    zone: ZoneData,
    heightFn: (x: number, z: number) => number,
    slopeAligned = false
  ): void {
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.14);
    leafGeo.rotateX(-Math.PI / 2);
    const leafMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide
    });
    const leavesPerTree = 32;
    const totalLeaves = zone.trees.length * leavesPerTree;
    zone.totalLeafCount = totalLeaves;
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
    leafInst.receiveShadow = false;
    zone.leafInst = leafInst;

    const palette = [
      new THREE.Color(0xb5863a),
      new THREE.Color(0x9c5328),
      new THREE.Color(0x6f3b1f),
      new THREE.Color(0xc49b54)
    ];
    const dummy = new THREE.Object3D();
    const localQuat = new THREE.Quaternion();
    const slopeQuat = new THREE.Quaternion();
    const localEuler = new THREE.Euler();
    let idx = 0;

    for (const tree of zone.trees) {
      for (let i = 0; i < leavesPerTree; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 0.65 + Math.pow(Math.random(), 0.7) * 3.15;
        const lx = tree.position.x + Math.cos(ang) * r;
        const lz = tree.position.z + Math.sin(ang) * r;
        const ly = heightFn(lx, lz) + 0.03 + Math.random() * 0.015;

        dummy.position.set(lx, ly, lz);
        localEuler.set(
          (Math.random() - 0.5) * 0.25,
          Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 0.25
        );
        localQuat.setFromEuler(localEuler);
        if (slopeAligned) {
          const slope = this.getDongarSlope(lx, lz);
          slopeQuat.setFromUnitVectors(this.scratchUp, slope.normal);
          dummy.quaternion.multiplyQuaternions(slopeQuat, localQuat);
        } else {
          dummy.quaternion.copy(localQuat);
        }
        const s = 0.75 + Math.random() * 0.75;
        dummy.scale.set(s, 1, s * (0.8 + Math.random() * 0.5));
        dummy.updateMatrix();
        leafInst.setMatrixAt(idx, dummy.matrix);
        leafInst.setColorAt(idx, palette[idx % palette.length]);
        idx++;
      }
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    zone.root.add(leafInst);
  }

  private buildDustMotes(): void {
    this.buildDustMotesForZone(this.currentZone, (x, z) => this.getCourtyardHeight(x, z));
  }

  private buildDustMotesForZone(
    zone: ZoneData,
    heightFn: (x: number, z: number) => number
  ): void {
    const count = 160;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      let mx = 0;
      let mz = 0;
      if (i < Math.floor(count * 0.72) && zone.trees.length > 0) {
        const tree = zone.trees[i % zone.trees.length];
        const ang = Math.random() * Math.PI * 2;
        const r = 0.6 + Math.random() * 3.4;
        mx = tree.position.x + Math.cos(ang) * r;
        mz = tree.position.z + Math.sin(ang) * r;
      } else {
        mx = -10 + Math.random() * 20;
        mz = 4 + Math.random() * 12;
      }
      const gy = heightFn(mx, mz);
      positions[i * 3] = mx;
      positions[i * 3 + 1] = gy + 0.75 + Math.random() * 3.15;
      positions[i * 3 + 2] = mz;
      seeds[i] = i;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const moteCanvas = document.createElement('canvas');
    moteCanvas.width = 32;
    moteCanvas.height = 32;
    const ctx = moteCanvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(16, 16, 0.5, 16, 16, 15.5);
    grad.addColorStop(0, 'rgba(255, 230, 163, 0.92)');
    grad.addColorStop(0.35, 'rgba(255, 230, 163, 0.45)');
    grad.addColorStop(0.7, 'rgba(255, 230, 163, 0.12)');
    grad.addColorStop(1, 'rgba(255, 230, 163, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);

    const mat = new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(moteCanvas),
      color: 0xffe6a3,
      size: 0.077,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const uTime = this.dustTimeUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aSeed;\nuniform float uTime;'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.x += sin(uTime * 0.4 + aSeed) * 0.18;
           transformed.y += sin(uTime * 0.7 + aSeed * 1.3) * 0.22;`
        );
    };
    mat.customProgramCacheKey = () => 'dust_motes_v2';

    const motes = new THREE.Points(geo, mat);
    zone.dustMotes = motes;
    zone.root.add(motes);
  }

  public triggerTreeShake(treeId: number): CashewTree | null {
    const tree = this.trees[treeId];
    if (!tree) return null;
    tree.shakeTimer = 0.65;
    this.requestShadowUpdate();
    return tree;
  }

  public resetTreeShakes(): void {
    for (const z of [this.courtyardData, this.dongarData]) {
      for (const tree of z.trees) {
        tree.shakesLeft = 2;
      }
    }
    this.requestShadowUpdate();
  }

  private buildDongarZone(): void {
    this.buildDongarTerrainAndValley();
    this.buildDongarKopiClearing();
    this.buildDongarTrees();
    this.buildDongarCatchBunds();
    this.buildDongarRopePulley();
    this.buildDongarNiroPress();
    this.buildDongarDrumRoaster();
    this.buildDongarMandiCart();
    this.dongarMandiBoardGroup = this.createMandiChalkboardMesh(-0.28 + Math.PI);
    this.dongarMandiBoardGroup.position.copy(this.currentZone.mandiBoardPos);
    this.dongarMandiBoardGroup.visible = false;
    this.currentZone.root.add(this.dongarMandiBoardGroup);
    this.buildDongarFoliageAndMotes();
  }

  private initMandiChalkboardTexture(): void {
    if (this.mandiBoardCanvas) return;
    this.mandiBoardCanvas = document.createElement('canvas');
    this.mandiBoardCanvas.width = 512;
    this.mandiBoardCanvas.height = 256;
    this.mandiBoardTex = new THREE.CanvasTexture(this.mandiBoardCanvas);
    this.mandiBoardTex.colorSpace = THREE.SRGBColorSpace;
    this.mandiBoardFaceMat = new THREE.MeshLambertMaterial({ map: this.mandiBoardTex });
    this.drawChalkboardCanvas(1, null);
  }

  private drawChalkboardCanvas(day: number, bonusId: MandiBonusId | null): void {
    const ctx = this.mandiBoardCanvas.getContext('2d')!;
    const maxTextWidth = 428; // Generous 42px inner padding on each side

    ctx.fillStyle = '#252A26';
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(245, 239, 230, 0.035)';
    ctx.fillRect(18, 18, 476, 220);

    ctx.strokeStyle = 'rgba(245, 239, 230, 0.32)';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 16, 480, 224);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#D89C3C';
    ctx.font = '600 20px "DM Sans", "Segoe UI", sans-serif';
    ctx.fillText(`SAWANT BAUG MANDI · DAY ${day}`, 256, 56, maxTextWidth);

    ctx.strokeStyle = 'rgba(216, 156, 60, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, 74);
    ctx.lineTo(448, 74);
    ctx.stroke();

    ctx.fillStyle = '#F5EFE6';
    ctx.font = 'bold 25px Georgia, serif';
    const headline = bonusId ? MANDI_BONUSES[bonusId].chalkboardLine : 'Standard Konkan Mandi Rates';
    ctx.fillText(headline, 256, 134, maxTextWidth);

    ctx.fillStyle = 'rgba(245, 239, 230, 0.78)';
    ctx.font = '500 18px "DM Sans", "Segoe UI", sans-serif';
    const subline = bonusId
      ? bonusId === 'windy_night'
        ? 'Extra Wild Dongar Kaju & Leaf Mounds Today'
        : 'Bonus applies automatically at Evening Kanta'
      : 'Collect Wet, Dried, Niro & Roasted Kaju';
    ctx.fillText(subline, 256, 190, maxTextWidth);

    this.mandiBoardTex.needsUpdate = true;
  }

  public syncMandiChalkboard(gameState: GameState): void {
    const key = `${gameState.day}|${gameState.dailyMandiBonus ?? 'none'}|${gameState.upperTerraceUnlocked}|${this.activeZone}`;
    if (key === this.lastChalkboardKey) return;
    this.lastChalkboardKey = key;

    const showBoard = gameState.upperTerraceUnlocked || gameState.activeZone === 'dongar';
    if (this.courtyardMandiBoardGroup) {
      this.courtyardMandiBoardGroup.visible = showBoard;
    }
    if (this.dongarMandiBoardGroup) {
      this.dongarMandiBoardGroup.visible = showBoard;
    }
    if (showBoard && this.mandiBoardCanvas) {
      this.drawChalkboardCanvas(gameState.day, gameState.dailyMandiBonus);
    }
    this.requestShadowUpdate();
  }

  private createMandiChalkboardMesh(yaw: number): THREE.Group {
    const group = new THREE.Group();
    group.rotation.y = yaw;

    const frameMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const frameGeos: THREE.BufferGeometry[] = [];
    const pushPart = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0) => {
      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(rx, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      frameGeos.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, false));
    };

    pushPart(new THREE.BoxGeometry(0.09, 1.85, 0.09), -0.56, 0.9, -0.05, 0.14);
    pushPart(new THREE.BoxGeometry(0.09, 1.85, 0.09), 0.56, 0.9, -0.05, 0.14);
    pushPart(new THREE.BoxGeometry(0.08, 1.68, 0.08), 0, 0.82, -0.34, -0.3);
    pushPart(new THREE.BoxGeometry(1.42, 0.9, 0.07), 0, 1.44, 0.02, 0);

    const frameMesh = new THREE.Mesh(this.mergeBakedGeometries(frameGeos)!, frameMat);
    frameMesh.castShadow = true;
    frameMesh.receiveShadow = true;
    frameMesh.userData.interactable = 'mandi_board' satisfies InteractableType;
    group.add(frameMesh);
    this.interactables.push(frameMesh);

    const slate = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.72), this.mandiBoardFaceMat);
    slate.position.set(0, 1.44, 0.06);
    slate.castShadow = false;
    slate.receiveShadow = false;
    slate.userData.interactable = 'mandi_board' satisfies InteractableType;
    group.add(slate);
    this.interactables.push(slate);

    return group;
  }

  private buildDongarNiroPress(): void {
    this.dongarNiroPressGroup = new THREE.Group();
    this.dongarNiroPressGroup.visible = false;
    this.dongarNiroPressGroup.position.copy(this.dongarData.niroPressPos);

    const teakMat = new THREE.MeshLambertMaterial({ color: 0x6a4326 });
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0x7a3827 });
    const ironMat = new THREE.MeshLambertMaterial({ color: 0x3b3d42 });
    const brassMat = new THREE.MeshLambertMaterial({ color: 0xd19c34 });
    const bottleGlassMat = new THREE.MeshLambertMaterial({ color: 0xd9a13b });
    const corkMat = new THREE.MeshLambertMaterial({ color: 0x9b6e3d });

    const teakGeos: THREE.BufferGeometry[] = [];
    const stoneGeos: THREE.BufferGeometry[] = [];
    const pushPart = (arr: THREE.BufferGeometry[], geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      arr.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, false));
    };

    pushPart(stoneGeos, new THREE.BoxGeometry(1.45, 0.24, 1.1), 0, 0.12, 0);
    pushPart(stoneGeos, new THREE.BoxGeometry(0.95, 0.44, 0.75), 0, 0.46, 0);

    pushPart(teakGeos, new THREE.BoxGeometry(0.14, 1.25, 0.16), -0.44, 0.86, 0);
    pushPart(teakGeos, new THREE.BoxGeometry(0.14, 1.25, 0.16), 0.44, 0.86, 0);
    pushPart(teakGeos, new THREE.BoxGeometry(1.12, 0.16, 0.22), 0, 1.5, 0);
    pushPart(teakGeos, new THREE.CylinderGeometry(0.32, 0.28, 0.26, 10), 0, 0.81, 0);
    pushPart(teakGeos, new THREE.BoxGeometry(0.62, 0.56, 0.62), 0.72, 0.28, 0.1);

    const stoneMesh = new THREE.Mesh(this.mergeBakedGeometries(stoneGeos)!, stoneMat);
    stoneMesh.castShadow = true;
    stoneMesh.receiveShadow = true;
    stoneMesh.userData.interactable = 'niro_press' satisfies InteractableType;
    this.dongarNiroPressGroup.add(stoneMesh);

    const teakMesh = new THREE.Mesh(this.mergeBakedGeometries(teakGeos)!, teakMat);
    teakMesh.castShadow = true;
    teakMesh.receiveShadow = true;
    teakMesh.userData.interactable = 'niro_press' satisfies InteractableType;
    this.dongarNiroPressGroup.add(teakMesh);

    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.22, 6), brassMat);
    spout.rotation.x = Math.PI / 2 - 0.15;
    spout.position.set(0.12, 0.72, 0.34);
    spout.castShadow = false;
    spout.receiveShadow = false;
    spout.userData.interactable = 'niro_press' satisfies InteractableType;
    this.dongarNiroPressGroup.add(spout);

    this.niroScrewGroup = new THREE.Group();
    this.niroScrewGroup.position.set(0, 1.18, 0);
    const screwRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.82, 8), ironMat);
    screwRod.position.y = 0.2;
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.76, 7), teakMat);
    crossBar.rotation.z = Math.PI / 2;
    crossBar.position.y = 0.54;
    const platen = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), teakMat);
    platen.position.y = -0.18;
    this.niroScrewGroup.add(screwRod, crossBar, platen);
    this.dongarNiroPressGroup.add(this.niroScrewGroup);

    this.niroTrayBottlesGroup = new THREE.Group();
    this.niroTrayBottlesGroup.position.set(0.72, 0.57, 0.1);
    this.niroTrayBottlesGroup.visible = false;
    this.niroTrayBottleMeshes = [];
    for (let i = 0; i < 6; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const bGroup = new THREE.Group();
      bGroup.position.set((col - 1) * 0.16, 0, (row - 0.5) * 0.22);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.22, 7), bottleGlassMat);
      body.position.y = 0.11;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.032, 0.08, 6), bottleGlassMat);
      neck.position.y = 0.25;
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.03, 6), corkMat);
      cork.position.y = 0.3;
      body.castShadow = false;
      body.receiveShadow = false;
      neck.castShadow = false;
      neck.receiveShadow = false;
      cork.castShadow = false;
      cork.receiveShadow = false;
      bGroup.add(body, neck, cork);
      this.niroTrayBottlesGroup.add(bGroup);
      this.niroTrayBottleMeshes.push(bGroup);
    }
    this.dongarNiroPressGroup.add(this.niroTrayBottlesGroup);

    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 1.75, 1.25),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.set(0.15, 0.88, 0);
    hitProxy.userData.interactable = 'niro_press' satisfies InteractableType;
    this.dongarNiroPressGroup.add(hitProxy);

    this.interactables.push(stoneMesh, teakMesh, spout, hitProxy);
    this.currentZone.root.add(this.dongarNiroPressGroup);
  }

  private buildDongarDrumRoaster(): void {
    this.dongarRoasterGroup = new THREE.Group();
    this.dongarRoasterGroup.visible = false;
    this.dongarRoasterGroup.position.copy(this.dongarData.drumRoasterPos);

    const lateriteMat = new THREE.MeshLambertMaterial({ color: 0x783524 });
    const teakMat = new THREE.MeshLambertMaterial({ color: 0x623e22 });
    const ironMat = new THREE.MeshLambertMaterial({ color: 0x2f3237 });
    const roastedNutMat = new THREE.MeshLambertMaterial({ color: 0xc27b32 });

    const hearthGeos: THREE.BufferGeometry[] = [];
    const trayGeos: THREE.BufferGeometry[] = [];
    const pushPart = (arr: THREE.BufferGeometry[], geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      arr.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, false));
    };

    pushPart(hearthGeos, new THREE.BoxGeometry(1.28, 0.22, 0.95), 0, 0.11, 0);
    pushPart(hearthGeos, new THREE.BoxGeometry(0.18, 0.68, 0.85), -0.52, 0.56, 0);
    pushPart(hearthGeos, new THREE.BoxGeometry(0.18, 0.68, 0.85), 0.52, 0.56, 0);
    pushPart(hearthGeos, new THREE.BoxGeometry(1.16, 0.58, 0.16), 0, 0.5, -0.35);

    pushPart(trayGeos, new THREE.BoxGeometry(0.68, 0.52, 0.68), -0.82, 0.26, 0.05);

    const hearthMesh = new THREE.Mesh(this.mergeBakedGeometries(hearthGeos)!, lateriteMat);
    hearthMesh.castShadow = true;
    hearthMesh.receiveShadow = true;
    hearthMesh.userData.interactable = 'drum_roaster' satisfies InteractableType;
    this.dongarRoasterGroup.add(hearthMesh);

    const trayMesh = new THREE.Mesh(this.mergeBakedGeometries(trayGeos)!, teakMat);
    trayMesh.castShadow = true;
    trayMesh.receiveShadow = true;
    trayMesh.userData.interactable = 'drum_roaster' satisfies InteractableType;
    this.dongarRoasterGroup.add(trayMesh);

    this.roasterEmberMat = new THREE.MeshStandardMaterial({
      color: 0x3b1f16,
      emissive: 0xff5a1f,
      emissiveIntensity: 0,
      roughness: 0.9
    });
    const emberGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const emberPositions: [number, number, number][] = [
      [-0.22, 0.27, 0.06],
      [0.02, 0.28, 0.1],
      [0.24, 0.26, 0.02],
      [-0.1, 0.25, -0.12],
      [0.14, 0.27, -0.1]
    ];
    for (const [ex, ey, ez] of emberPositions) {
      const ember = new THREE.Mesh(emberGeo, this.roasterEmberMat);
      ember.position.set(ex, ey, ez);
      ember.scale.set(1.2, 0.55, 1.1);
      ember.castShadow = false;
      ember.receiveShadow = false;
      this.dongarRoasterGroup.add(ember);
    }

    this.roasterDrumGroup = new THREE.Group();
    this.roasterDrumGroup.position.set(0, 0.86, 0.04);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 12), ironMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.32, 8), ironMat);
    axle.rotation.z = Math.PI / 2;
    const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.05), ironMat);
    crankArm.position.set(0.66, 0.1, 0);
    const crankHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 6), teakMat);
    crankHandle.rotation.z = Math.PI / 2;
    crankHandle.position.set(0.75, 0.2, 0);
    this.roasterDrumGroup.add(drum, axle, crankArm, crankHandle);
    this.dongarRoasterGroup.add(this.roasterDrumGroup);

    this.roasterTrayCashewsGroup = new THREE.Group();
    this.roasterTrayCashewsGroup.position.set(-0.82, 0.54, 0.05);
    this.roasterTrayCashewsGroup.visible = false;
    const nutGeo = new THREE.SphereGeometry(0.055, 5, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = i < 4 ? 0.06 : 0.17;
      const nut = new THREE.Mesh(nutGeo, roastedNutMat);
      nut.position.set(Math.cos(a) * r, i < 4 ? 0.04 : 0.015, Math.sin(a) * r);
      nut.scale.set(1.3, 0.75, 0.95);
      nut.castShadow = false;
      nut.receiveShadow = false;
      this.roasterTrayCashewsGroup.add(nut);
    }
    this.dongarRoasterGroup.add(this.roasterTrayCashewsGroup);

    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.35, 1.15),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitProxy.position.set(-0.22, 0.68, 0);
    hitProxy.userData.interactable = 'drum_roaster' satisfies InteractableType;
    this.dongarRoasterGroup.add(hitProxy);

    this.interactables.push(hearthMesh, trayMesh, hitProxy);
    this.currentZone.root.add(this.dongarRoasterGroup);
  }

  private buildDongarMandiCart(): void {
    this.dongarMandiCartGroup = new THREE.Group();
    this.dongarMandiCartGroup.visible = false;
    const cx = 13.8;
    const cz = 14.8;
    const cy = this.getDongarWorldHeight(cx, cz);
    this.dongarMandiCartGroup.position.set(cx, cy - 0.04, cz);
    this.dongarMandiCartGroup.rotation.y = -0.72;

    const cabMat = new THREE.MeshLambertMaterial({ color: 0x2d6b53 });
    const trimMat = new THREE.MeshLambertMaterial({ color: 0xa6432a });
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x6f4826 });
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x242220 });
    const sackMat = new THREE.MeshLambertMaterial({ color: 0xc8a26a });
    const marigoldMat = new THREE.MeshLambertMaterial({ color: 0xe89b1e });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0xbfd8e2 });

    const cabGeos: THREE.BufferGeometry[] = [];
    const trimGeos: THREE.BufferGeometry[] = [];
    const woodGeos: THREE.BufferGeometry[] = [];
    const tireGeos: THREE.BufferGeometry[] = [];
    const sackGeos: THREE.BufferGeometry[] = [];
    const marigoldGeos: THREE.BufferGeometry[] = [];

    const pushPart = (
      arr: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      x: number,
      y: number,
      z: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(rx, ry, rz);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      arr.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, false));
    };

    pushPart(cabGeos, new THREE.BoxGeometry(1.56, 0.34, 3.2), 0, 0.56, 0);
    pushPart(cabGeos, new THREE.BoxGeometry(1.48, 1.18, 1.08), 0, 1.32, 0.96);
    pushPart(cabGeos, new THREE.BoxGeometry(1.54, 0.14, 1.2), 0, 1.94, 0.96);
    pushPart(trimGeos, new THREE.BoxGeometry(1.54, 0.24, 1.14), 0, 0.85, 0.98);

    pushPart(tireGeos, new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), 0, 0.32, 1.24, 0, 0, Math.PI / 2);
    pushPart(tireGeos, new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), -0.82, 0.36, -0.95, 0, 0, Math.PI / 2);
    pushPart(tireGeos, new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), 0.82, 0.36, -0.95, 0, 0, Math.PI / 2);

    pushPart(woodGeos, new THREE.BoxGeometry(1.62, 0.1, 2.02), 0, 0.76, -0.58);
    pushPart(woodGeos, new THREE.BoxGeometry(0.1, 0.56, 2.0), -0.76, 1.06, -0.58);
    pushPart(woodGeos, new THREE.BoxGeometry(0.1, 0.56, 2.0), 0.76, 1.06, -0.58);
    pushPart(woodGeos, new THREE.BoxGeometry(1.62, 0.52, 0.1), 0, 1.04, -1.54);

    const sackPositions: [number, number, number, number][] = [
      [-0.35, 1.02, -0.3, 0.1],
      [0.32, 1.02, -0.35, -0.15],
      [-0.32, 1.02, -0.98, -0.12],
      [0.34, 1.02, -1.02, 0.2],
      [0, 1.38, -0.62, 0.08]
    ];
    for (const [sx, sy, sz, ry] of sackPositions) {
      pushPart(sackGeos, new THREE.BoxGeometry(0.62, 0.42, 0.56), sx, sy, sz, 0, ry, 0);
    }

    for (let i = -3; i <= 3; i++) {
      pushPart(
        marigoldGeos,
        new THREE.DodecahedronGeometry(0.08, 0),
        i * 0.2,
        1.82 - Math.abs(i) * 0.035,
        1.56
      );
    }

    const addPart = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, rec: boolean) => {
      const merged = this.mergeBakedGeometries(geos);
      if (!merged) return;
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = cast;
      m.receiveShadow = rec;
      this.dongarMandiCartGroup.add(m);
    };

    addPart(cabGeos, cabMat, true, true);
    addPart(trimGeos, trimMat, false, false);
    addPart(woodGeos, woodMat, true, true);
    addPart(tireGeos, tireMat, true, false);
    addPart(sackGeos, sackMat, false, false);
    addPart(marigoldGeos, marigoldMat, false, false);

    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.54), glassMat);
    windshield.position.set(0, 1.44, 1.51);
    windshield.castShadow = false;
    windshield.receiveShadow = false;
    this.dongarMandiCartGroup.add(windshield);

    this.currentZone.root.add(this.dongarMandiCartGroup);
  }

  private buildDongarCatchBunds(): void {
    this.dongarCatchBundsGroup = new THREE.Group();
    this.dongarCatchBundsGroup.visible = false;
    this.catchBundSegments.length = 0;

    const stakeMat = new THREE.MeshLambertMaterial({ color: 0x5d3d24 });
    const weaveMat = new THREE.MeshLambertMaterial({ color: 0xb58d4b });
    const stakeGeos: THREE.BufferGeometry[] = [];
    const weaveGeos: THREE.BufferGeometry[] = [];

    // Curved low bamboo catch-bunds downhill of most Dongar trees,
    // intentionally skipping 4 lower-edge / central walkway trees (indices 1, 2, 3, 6).
    const skippedTreeIndices = new Set([1, 2, 3, 6]);
    const bundDefs: {
      cx: number;
      cz: number;
      width: number;
      yaw: number;
      curveSag: number;
      downX: number;
      downZ: number;
    }[] = [];

    const trees = this.dongarData.trees;
    trees.forEach((tree, idx) => {
      if (skippedTreeIndices.has(idx)) return;
      const tx = tree.position.x;
      const tz = tree.position.z;
      const slope = this.getDongarSlope(tx, tz);
      const rawDx = -slope.dhdx;
      const rawDz = -slope.dhdz;
      const rawLen = Math.hypot(rawDx, rawDz);
      const downX = rawLen > 0.04 ? rawDx / rawLen : 0;
      const downZ = rawLen > 0.04 ? rawDz / rawLen : 1;

      const distDown = 3.35 + (idx % 3) * 0.35; // 3.35m..4.05m downhill from trunk
      let cx = THREE.MathUtils.clamp(tx + downX * distDown, -18.8, 18.8);
      let cz = THREE.MathUtils.clamp(tz + downZ * distDown, -32.8, 9.6);

      // Gently nudge sideways/uphill if center falls right onto a boulder/outcrop collider
      for (const c of this.dongarData.circleColliders) {
        const dx = cx - c.x;
        const dz = cz - c.z;
        const minClear = c.radius + 1.1;
        const dSq = dx * dx + dz * dz;
        if (dSq < minClear * minClear && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          cx = THREE.MathUtils.clamp(c.x + (dx / d) * minClear, -18.8, 18.8);
          cz = THREE.MathUtils.clamp(c.z + (dz / d) * minClear, -32.8, 9.6);
        }
      }

      const yaw = Math.atan2(-downX, downZ);
      const width = 3.95 + (idx % 3) * 0.35;
      bundDefs.push({
        cx,
        cz,
        width,
        yaw,
        curveSag: 0.62,
        downX,
        downZ
      });
    });

    const lookAtVec = new THREE.Vector3();
    for (const def of bundDefs) {
      const segCount = 3;
      const pts: { x: number; z: number }[] = [];
      const cosY = Math.cos(def.yaw);
      const sinY = Math.sin(def.yaw);

      for (let i = 0; i <= segCount; i++) {
        const u = i / segCount - 0.5; // -0.5..0.5
        const lx = u * def.width;
        // Bow slightly downhill in the middle (+lz) to funnel & pocket rolling nuts
        const lz = (1 - 4 * u * u) * def.curveSag;
        const wx = def.cx + lx * cosY - lz * sinY;
        const wz = def.cz + lx * sinY + lz * cosY;
        pts.push({ x: wx, z: wz });
      }

      // Vertical wooden stakes seated firmly below ground at each node
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const gy = this.getDongarWorldHeight(p.x, p.z);
        const stakeH = 0.9;
        this.scratchDummy.position.set(p.x, gy - 0.5 + stakeH * 0.5, p.z);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        stakeGeos.push(
          this.bakeStaticPart(
            new THREE.CylinderGeometry(0.042, 0.055, stakeH, 6),
            this.scratchDummy.matrix,
            false
          )
        );
      }

      // Horizontal woven bamboo rails & uphill-facing physics interception segments
      for (let i = 0; i < segCount; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const ya = this.getDongarWorldHeight(a.x, a.z);
        const yb = this.getDongarWorldHeight(b.x, b.z);
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        let nx = dz / (segLen || 1);
        let nz = -dx / (segLen || 1);
        // Ensure normal always faces directly uphill (opposite local downhill vector)
        if (nx * def.downX + nz * def.downZ > 0) {
          nx = -nx;
          nz = -nz;
        }
        this.catchBundSegments.push({
          ax: a.x,
          az: a.z,
          bx: b.x,
          bz: b.z,
          normalX: nx,
          normalZ: nz
        });

        // 2 stacked woven bamboo courses (~0.36m total height)
        for (const hOff of [0.11, 0.27]) {
          const ax3 = a.x;
          const ay3 = ya + hOff;
          const az3 = a.z;
          const bx3 = b.x;
          const by3 = yb + hOff;
          const bz3 = b.z;
          const fullLen = Math.hypot(bx3 - ax3, by3 - ay3, bz3 - az3) + 0.08;

          this.scratchDummy.position.set(
            (ax3 + bx3) * 0.5,
            (ay3 + by3) * 0.5,
            (az3 + bz3) * 0.5
          );
          this.scratchDummy.scale.set(1, 1, 1);
          lookAtVec.set(bx3, by3, bz3);
          this.scratchDummy.lookAt(lookAtVec);
          this.scratchDummy.updateMatrix();
          weaveGeos.push(
            this.bakeStaticPart(
              new THREE.BoxGeometry(0.065, 0.14, fullLen),
              this.scratchDummy.matrix,
              false
            )
          );
        }
      }
    }

    const mergedStakes = this.mergeBakedGeometries(stakeGeos);
    if (mergedStakes) {
      const m = new THREE.Mesh(mergedStakes, stakeMat);
      m.castShadow = false;
      m.receiveShadow = true;
      this.dongarCatchBundsGroup.add(m);
    }
    const mergedWeave = this.mergeBakedGeometries(weaveGeos);
    if (mergedWeave) {
      const m = new THREE.Mesh(mergedWeave, weaveMat);
      m.castShadow = false;
      m.receiveShadow = true;
      this.dongarCatchBundsGroup.add(m);
    }

    this.currentZone.root.add(this.dongarCatchBundsGroup);
  }

  private buildDongarRopePulley(): void {
    this.dongarPulleyGroup = new THREE.Group();
    this.dongarPulleyGroup.visible = false;
    this.dongarPulleyColliders.length = 0;

    const timberMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const ironMat = new THREE.MeshLambertMaterial({ color: 0x3b3835 });
    const ropeMat = new THREE.MeshLambertMaterial({ color: 0x3a2c20 });
    const crateWoodMat = new THREE.MeshLambertMaterial({ color: 0x7a512f });

    const topPos = this.dongarData.pulleyPos;
    const botPos = new THREE.Vector3(-4.0, 0, 11.4); // Clear line-of-sight landing just north of Field Crate

    // 1. Upper Ridge Loading A-Frame Post (interactive 'rope_pulley')
    const topGroup = new THREE.Group();
    topGroup.position.copy(topPos);

    const topTimberGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-0.42, 0.42]) {
      this.scratchDummy.position.set(sx, 0.9, 0);
      this.scratchDummy.rotation.set(0, 0, sx > 0 ? 0.12 : -0.12);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      topTimberGeos.push(
        this.bakeStaticPart(new THREE.BoxGeometry(0.16, 3.0, 0.16), this.scratchDummy.matrix, false)
      );
    }
    this.scratchDummy.position.set(0, 2.25, 0.12);
    this.scratchDummy.rotation.set(0, 0, 0);
    this.scratchDummy.updateMatrix();
    topTimberGeos.push(
      this.bakeStaticPart(new THREE.BoxGeometry(1.15, 0.18, 0.42), this.scratchDummy.matrix, false)
    );
    // Loading hopper shelf at waist height
    this.scratchDummy.position.set(0, 0.95, 0.25);
    this.scratchDummy.updateMatrix();
    topTimberGeos.push(
      this.bakeStaticPart(new THREE.BoxGeometry(1.05, 0.12, 0.65), this.scratchDummy.matrix, false)
    );

    const topTimberMesh = new THREE.Mesh(this.mergeBakedGeometries(topTimberGeos)!, timberMat);
    topTimberMesh.castShadow = true;
    topTimberMesh.receiveShadow = true;
    topTimberMesh.userData.interactable = 'rope_pulley' satisfies InteractableType;
    topGroup.add(topTimberMesh);

    const topWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), ironMat);
    topWheel.rotation.z = Math.PI / 2;
    topWheel.position.set(0, 2.32, 0.35);
    topWheel.userData.interactable = 'rope_pulley' satisfies InteractableType;
    topGroup.add(topWheel);

    // Invisible forgiving interaction hitbox covering the upper loading post
    const pulleyHit = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.5, 1.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    pulleyHit.position.set(0, 1.25, 0.15);
    pulleyHit.userData.interactable = 'rope_pulley' satisfies InteractableType;
    topGroup.add(pulleyHit);

    this.interactables.push(topTimberMesh, topWheel, pulleyHit);
    this.dongarPulleyColliders.push({ x: topPos.x, z: topPos.z, radius: 0.65 });
    this.dongarPulleyGroup.add(topGroup);

    // 2. Base Receiving Post beside the Field Crate
    const botGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-0.38, 0.38]) {
      this.scratchDummy.position.set(botPos.x + sx, 0.95, botPos.z);
      this.scratchDummy.rotation.set(0, 0, sx > 0 ? 0.1 : -0.1);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      botGeos.push(
        this.bakeStaticPart(new THREE.BoxGeometry(0.16, 2.7, 0.16), this.scratchDummy.matrix, false)
      );
    }
    this.scratchDummy.position.set(botPos.x, 2.18, botPos.z);
    this.scratchDummy.rotation.set(0, 0, 0);
    this.scratchDummy.updateMatrix();
    botGeos.push(
      this.bakeStaticPart(new THREE.BoxGeometry(1.0, 0.16, 0.28), this.scratchDummy.matrix, false)
    );
    const botMesh = new THREE.Mesh(this.mergeBakedGeometries(botGeos)!, timberMat);
    botMesh.castShadow = true;
    botMesh.receiveShadow = true;
    this.dongarPulleyGroup.add(botMesh);

    const botWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), ironMat);
    botWheel.rotation.z = Math.PI / 2;
    botWheel.position.set(botPos.x, 2.24, botPos.z - 0.18);
    this.dongarPulleyGroup.add(botWheel);

    const brassBell = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.18, 8),
      new THREE.MeshLambertMaterial({ color: 0xdca83b })
    );
    brassBell.position.set(botPos.x + 0.42, 2.02, botPos.z);
    this.dongarPulleyGroup.add(brassBell);
    this.dongarPulleyColliders.push({ x: botPos.x, z: botPos.z, radius: 0.55 });

    // 3. Taut Gravity Cable with subtle catenary sag
    const cableStart = new THREE.Vector3(topPos.x, topPos.y + 2.32, topPos.z + 0.35);
    const cableEnd = new THREE.Vector3(botPos.x, botPos.y + 2.24, botPos.z - 0.18);
    const cableMid = cableStart.clone().lerp(cableEnd, 0.5);
    cableMid.y -= 1.05;
    this.pulleyCurve = new THREE.QuadraticBezierCurve3(cableStart, cableMid, cableEnd);

    const cableMesh = new THREE.Mesh(new THREE.TubeGeometry(this.pulleyCurve, 28, 0.022, 5, false), ropeMat);
    cableMesh.castShadow = false;
    cableMesh.receiveShadow = false;
    this.dongarPulleyGroup.add(cableMesh);

    // 4. Animated Hanging Wooden Delivery Crate
    this.pulleyCartGroup = new THREE.Group();
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), ironMat);
    hanger.position.y = -0.36;
    this.pulleyCartGroup.add(hanger);

    const cartBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.62), crateWoodMat);
    cartBox.position.y = -0.84;
    cartBox.castShadow = true;
    this.pulleyCartGroup.add(cartBox);

    this.pulleyCartCashewGroup = new THREE.Group();
    this.pulleyCartCashewGroup.position.y = -0.62;
    const cGeo = new THREE.SphereGeometry(0.075, 5, 4);
    const cGoldMat = new THREE.MeshLambertMaterial({ color: 0xe89b1e });
    const cRedMat = new THREE.MeshLambertMaterial({ color: 0xc92a1d });
    for (let i = 0; i < 9; i++) {
      const nut = new THREE.Mesh(cGeo, i % 2 === 0 ? cGoldMat : cRedMat);
      const ax = ((i % 3) - 1) * 0.18;
      const az = (Math.floor(i / 3) - 1) * 0.15;
      nut.position.set(ax, (i % 2) * 0.04, az);
      nut.scale.set(1.2, 0.8, 1.0);
      this.pulleyCartCashewGroup.add(nut);
    }
    this.pulleyCartCashewGroup.visible = false;
    this.pulleyCartGroup.add(this.pulleyCartCashewGroup);

    this.pulleyCurve.getPoint(0.02, this.pulleyCartGroup.position);
    this.dongarPulleyGroup.add(this.pulleyCartGroup);

    this.currentZone.root.add(this.dongarPulleyGroup);
  }

  private buildDongarTerrainAndValley(): void {
    // 1. Single Continuous Non-Uniform Terrain Mesh (zero seams, zero overlapping planes)
    // High ~0.75m density inside playable slope (x:[-25,25], z:[-38,20]), expanding smoothly to ±230m
    const segX = 124;
    const segZ = 132;
    const mapNonUniform = (t: number, innerHalf: number, outerHalf: number): number => {
      const a = Math.abs(t);
      const sgn = t < 0 ? -1 : 1;
      if (a <= 0.56) {
        return (t / 0.56) * innerHalf;
      }
      const s = (a - 0.56) / 0.44;
      return sgn * (innerHalf + (outerHalf - innerHalf) * (0.24 * s + 0.76 * s * s));
    };

    const terrainGeo = new THREE.PlaneGeometry(2, 2, segX, segZ);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const u = tPos.getX(i); // -1..1
      const v = tPos.getZ(i); // -1..1
      const x = mapNonUniform(u, 25.0, 225.0);
      const z = -9.0 + mapNonUniform(v, 29.0, 235.0);
      tPos.setX(i, x);
      tPos.setZ(i, z);
      tPos.setY(i, this.getDongarWorldHeight(x, z));
    }
    terrainGeo.computeVertexNormals();

    const normals = terrainGeo.attributes.normal;
    const colors: number[] = [];
    const colBaseLaterite = new THREE.Color(0x9e462d);
    const colClearingOchre = new THREE.Color(0xae5938);
    const colRidgeOchre = new THREE.Color(0xbd6c42);
    const colDampGully = new THREE.Color(0x6e3222);
    const colDryGrass = new THREE.Color(0xa68944);
    const colSlopeOlive = new THREE.Color(0x687c39);
    const colRockBand = new THREE.Color(0x7c3927);
    const colValleyGreen = new THREE.Color(0x476b33);
    const colDeepValley = new THREE.Color(0x37592a);
    const colCreekBank = new THREE.Color(0x526b36);
    const colFarMist = new THREE.Color(0x789282);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const y = tPos.getY(i);
      const z = tPos.getZ(i);
      const ny = normals.getY(i);
      const steepness = 1.0 - THREE.MathUtils.clamp(ny, 0, 1);

      const dxOut = x < -21.5 ? -21.5 - x : x > 21.5 ? x - 21.5 : 0;
      const dzNorth = z < -34.5 ? -34.5 - z : 0;
      const dzSouth = z > 18.0 ? z - 18.0 : 0;
      const outDist = Math.hypot(dxOut, Math.max(dzNorth, dzSouth));

      // Playable red-laterite interior shading
      const gx1 = -6.5 + Math.sin(z * 0.085) * 1.6;
      const gx2 = 6.2 + Math.cos(z * 0.075) * 1.6;
      const dGully = Math.min(Math.abs(x - gx1), Math.abs(x - gx2));
      const inGully =
        Math.exp(-(dGully * dGully) / (2 * 2.1 * 2.1)) *
        THREE.MathUtils.smoothstep(-z, -6.5, 1.5) *
        (1 - THREE.MathUtils.smoothstep(-z, 31.0, 36.0));
      const clearingWeight =
        (1 - THREE.MathUtils.smoothstep(-z, -8.5, -4.5)) *
        (1 - THREE.MathUtils.smoothstep(Math.abs(x), 9.5, 13.5));
      const ridgeSun =
        THREE.MathUtils.smoothstep(y, 3.0, 11.5) *
        (0.5 + 0.5 * Math.sin(x * 0.16 + z * 0.12));

      tmpCol.copy(colBaseLaterite);
      tmpCol.lerp(colClearingOchre, clearingWeight * 0.72);
      tmpCol.lerp(colRidgeOchre, ridgeSun * 0.52);
      tmpCol.lerp(colDampGully, inGully * 0.72);

      // Soft 5.5m outward transition: red laterite -> dry golden-ochre grass -> lush valley greens / rock flanks
      const grassTransition = THREE.MathUtils.smoothstep(outDist, 0.2, 5.5);
      if (grassTransition > 0) {
        const dryPatch = 0.5 + 0.5 * Math.sin(x * 0.065 + z * 0.055);
        const extCol = new THREE.Color().lerpColors(colDryGrass, colSlopeOlive, dryPatch * 0.65);

        // Lush deep greens down in the lower valley floor
        const valleyDepth = THREE.MathUtils.smoothstep(-y, 1.0, 12.0);
        extCol.lerp(colValleyGreen, valleyDepth * 0.82);
        extCol.lerp(colDeepValley, THREE.MathUtils.smoothstep(-y, 9.0, 18.0) * 0.65);

        // Exposed rust-brown laterite rock bands on steeper sada flanks
        if (steepness > 0.15) {
          const rockMask = THREE.MathUtils.clamp((steepness - 0.15) * 2.4, 0, 0.78);
          extCol.lerp(colRockBand, rockMask);
        }

        // Moist mossy bank tint near valley creek
        if (z > 32 && z < 190) {
          const cd = Math.abs(x - this.getDongarCreekX(z));
          const bankMask = Math.exp(-(cd * cd) / (2 * 8.0 * 8.0));
          extCol.lerp(colCreekBank, bankMask * 0.55);
        }

        tmpCol.lerp(extCol, grassTransition);
      }

      const micro =
        (Math.sin(x * 0.43 + z * 0.37) * 0.5 + Math.cos(x * 0.91 - z * 0.67) * 0.5) * 0.028;
      tmpCol.offsetHSL(0, 0, micro);

      // Warm atmospheric mist on distant Sahyadri ridges
      const dist = Math.hypot(x, z);
      const farMix =
        THREE.MathUtils.smoothstep(dist, 95, 225) * THREE.MathUtils.smoothstep(y, -4, 24);
      tmpCol.lerp(colFarMist, farMix * 0.68);

      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }

    terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
    );
    terrainMesh.receiveShadow = true;
    this.currentZone.root.add(terrainMesh);

    // 2. Winding Konkan Valley Creek Ribbon + Stepped Green Terrace Patches
    this.buildDongarValleyCreekAndTerraces();

    // 3. Distant Konkan Village Clusters tucked in the lower southern valley (all strictly grounded)
    this.buildDongarValleyVillages();

    // 4. Playable Slope Outcrops (with colliders) & Natural Perimeter Transition Dressing
    this.buildDongarBouldersAndPerimeterShrubs();

    // 5. Lush Valley Groves (Forest Trees, Coconut & Supari Palms) + Soaring Coastal Kites
    this.buildDongarGrovesAndPalms();
    this.buildDongarSoaringBirds();
  }

  private buildDongarValleyCreekAndTerraces(): void {
    // Low-poly winding Konkan creek ribbon nestled into the carved valley floor
    const steps = 42;
    const zStart = 38;
    const zEnd = 176;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const z = THREE.MathUtils.lerp(zStart, zEnd, t);
      const cx = this.getDongarCreekX(z);
      const nextCx = this.getDongarCreekX(z + 1.0);
      const tx = nextCx - cx;
      const tz = 1.0;
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = -tz / tLen;
      const nz = tx / tLen;

      const halfW = 2.6 + Math.sin(t * Math.PI * 3) * 0.65;
      const centerBedY = this.getDongarWorldHeight(cx, z);
      const waterY = centerBedY + 0.62;

      positions.push(cx - nx * halfW, waterY, z - nz * halfW);
      positions.push(cx + nx * halfW, waterY, z + nz * halfW);

      if (i < steps) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const creekGeo = new THREE.BufferGeometry();
    creekGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    creekGeo.setIndex(indices);
    creekGeo.computeVertexNormals();
    const creekMesh = new THREE.Mesh(
      creekGeo,
      new THREE.MeshLambertMaterial({ color: 0x5c96a8, flatShading: true })
    );
    creekMesh.castShadow = false;
    creekMesh.receiveShadow = false;
    this.currentZone.root.add(creekMesh);

    // Faint stepped green paddy/garden terraces beside the valley villages
    const terraceGeos: THREE.BufferGeometry[] = [];
    const terraceClusters: [number, number, number][] = [
      [-34, 58, 0.25],
      [25, 70, -0.35]
    ];
    terraceClusters.forEach(([tx, tz, rotY]) => {
      for (let s = 0; s < 3; s++) {
        const px = tx + Math.sin(rotY) * s * 4.5;
        const pz = tz + Math.cos(rotY) * s * 4.5;
        const gy = this.getDongarWorldHeight(px, pz);
        const stepH = 1.4;
        this.scratchDummy.position.set(px, gy - stepH * 0.5 + 0.28, pz);
        this.scratchDummy.rotation.set(0, rotY, 0);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        terraceGeos.push(
          this.bakeStaticPart(new THREE.BoxGeometry(11.5, stepH, 4.4), this.scratchDummy.matrix, false)
        );
      }
    });
    const mergedTerraces = this.mergeBakedGeometries(terraceGeos);
    if (mergedTerraces) {
      const m = new THREE.Mesh(
        mergedTerraces,
        new THREE.MeshLambertMaterial({ color: 0x567f39, flatShading: true })
      );
      m.castShadow = false;
      m.receiveShadow = false;
      this.currentZone.root.add(m);
    }
  }

  private buildDongarValleyVillages(): void {
    // 3 small village clusters nestled down in the southern Konkan valley among palm groves
    const vPlinthGeos: THREE.BufferGeometry[] = [];
    const vWallGeos: THREE.BufferGeometry[] = [];
    const vRoofGeos: THREE.BufferGeometry[] = [];
    const houseSpots: [number, number, number, number][] = [
      // Cluster 1 (SW valley)
      [-40, 68, 0.42, 0.95],
      [-46, 75, -0.25, 0.85],
      // Cluster 2 (Central creek bend)
      [-9, 88, 0.15, 1.0],
      [-2, 94, -0.5, 0.88],
      [-15, 96, 0.72, 0.92],
      // Cluster 3 (SE shelf)
      [30, 76, -0.35, 0.96],
      [37, 83, 0.55, 0.86]
    ];

    houseSpots.forEach(([hx, hz, rotY, sc]) => {
      const centerY = this.getDongarWorldHeight(hx, hz);
      const minCornerY = Math.min(
        centerY,
        this.getDongarWorldHeight(hx - 3.2 * sc, hz - 3.0 * sc),
        this.getDongarWorldHeight(hx + 3.2 * sc, hz - 3.0 * sc),
        this.getDongarWorldHeight(hx - 3.2 * sc, hz + 3.0 * sc),
        this.getDongarWorldHeight(hx + 3.2 * sc, hz + 3.0 * sc)
      );
      // Plinth extends 1.5m below the lowest corner so zero corners ever float
      const plinthBottom = minCornerY - 1.5;
      const plinthTop = centerY + 0.45 * sc;
      const plinthH = Math.max(1.8, plinthTop - plinthBottom);
      const plinthMidY = (plinthBottom + plinthTop) * 0.5;

      this.scratchDummy.position.set(hx, plinthTop, hz);
      this.scratchDummy.rotation.set(0, rotY, 0);
      this.scratchDummy.scale.set(sc, sc, sc);
      this.scratchDummy.updateMatrix();
      const baseM = this.scratchDummy.matrix.clone();

      // Grounded plinth in world Y
      this.scratchDummy.position.set(hx, plinthMidY, hz);
      this.scratchDummy.rotation.set(0, rotY, 0);
      this.scratchDummy.scale.set(sc, 1, sc);
      this.scratchDummy.updateMatrix();
      vPlinthGeos.push(
        this.bakeStaticPart(new THREE.BoxGeometry(6.4, plinthH, 5.0), this.scratchDummy.matrix, false)
      );

      const pushLocal = (
        arr: THREE.BufferGeometry[],
        g: THREE.BufferGeometry,
        py: number,
        ry = 0,
        sx = 1,
        sy = 1,
        sz = 1
      ) => {
        this.scratchDummy.position.set(0, py, 0);
        this.scratchDummy.rotation.set(0, ry, 0);
        this.scratchDummy.scale.set(sx, sy, sz);
        this.scratchDummy.updateMatrix();
        const m = new THREE.Matrix4().multiplyMatrices(baseM, this.scratchDummy.matrix);
        arr.push(this.bakeStaticPart(g, m, false));
      };

      pushLocal(vWallGeos, new THREE.BoxGeometry(5.4, 2.3, 4.0), 1.15);
      pushLocal(
        vRoofGeos,
        new THREE.ConeGeometry(4.45, 1.65, 4),
        3.05,
        Math.PI / 4,
        1.22,
        1.0,
        1.05
      );
    });

    const addValleyMerged = (geos: THREE.BufferGeometry[], colorHex: number) => {
      const mg = this.mergeBakedGeometries(geos);
      if (!mg) return;
      const m = new THREE.Mesh(
        mg,
        new THREE.MeshLambertMaterial({ color: colorHex, flatShading: true })
      );
      m.castShadow = false;
      m.receiveShadow = false;
      this.currentZone.root.add(m);
    };
    addValleyMerged(vPlinthGeos, 0x7a3423);
    addValleyMerged(vWallGeos, 0xf2e4cc);
    addValleyMerged(vRoofGeos, 0xb5492b);
  }

  private buildDongarBouldersAndPerimeterShrubs(): void {
    // 1. Interior slope outcrops & boundary colliders (grounded cleanly on getDongarWorldHeight)
    const rockGeosA: THREE.BufferGeometry[] = [];
    const rockGeosB: THREE.BufferGeometry[] = [];
    const extBoulderMatrices: THREE.Matrix4[] = [];
    const extBoulderColors: THREE.Color[] = [];

    const boulderProxyMat = new THREE.MeshBasicMaterial({ visible: false });
    const addPlayableBoulderCluster = (
      cx: number,
      cz: number,
      scale: number,
      withCollider: boolean,
      seed: number
    ) => {
      const count = 2 + (seed % 3);
      for (let s = 0; s < count; s++) {
        const ang = (s / count) * Math.PI * 2 + seed * 0.8;
        const dist = s === 0 ? 0 : 0.45 * scale;
        const sx = cx + Math.cos(ang) * dist;
        const sz = cz + Math.sin(ang) * dist;
        const sy = this.getDongarWorldHeight(sx, sz);
        const rad = (s === 0 ? 0.65 : 0.42) * scale;
        // Sunk deeply into slope so edges never hover
        this.scratchDummy.position.set(sx, sy + rad * 0.15 - 0.16, sz);
        this.scratchDummy.rotation.set(seed * 0.5 + s, ang, s * 0.35);
        this.scratchDummy.scale.set(1.3, 0.78, 1.15);
        this.scratchDummy.updateMatrix();
        const baked = this.bakeStaticPart(
          new THREE.DodecahedronGeometry(rad, 0),
          this.scratchDummy.matrix,
          false
        );
        if ((seed + s) % 2 === 0) rockGeosA.push(baked);
        else rockGeosB.push(baked);
      }
      if (withCollider) {
        this.circleColliders.push({ x: cx, z: cz, radius: 0.72 * scale });
        const cy = this.getDongarWorldHeight(cx, cz);
        const proxy = new THREE.Mesh(
          new THREE.BoxGeometry(1.42 * scale, 0.78 * scale, 1.28 * scale),
          boulderProxyMat
        );
        proxy.position.set(cx, cy + 0.2 * scale, cz);
        proxy.castShadow = false;
        proxy.receiveShadow = false;
        proxy.matrixAutoUpdate = false;
        proxy.updateMatrix();
        proxy.matrixWorld.copy(proxy.matrix);
        this.occluders.push(proxy);
        this.occluderEntries.push({ mesh: proxy, x: cx, z: cz, radius: 1.05 * scale });
      }
    };

    // Boundary colliders along West, East & North perimeter + instanced perimeter boulders
    const colA = new THREE.Color(0x763626);
    const colB = new THREE.Color(0x5d4a36);
    const colMossRock = new THREE.Color(0x5b5236);
    const pushExtBoulder = (bx: number, bz: number, rad: number, seed: number) => {
      const by = this.getDongarWorldHeight(bx, bz);
      this.scratchDummy.position.set(bx, by - rad * 0.28, bz);
      this.scratchDummy.rotation.set(seed * 0.7, seed * 1.1, seed * 0.4);
      this.scratchDummy.scale.set(1.35 * rad, 0.75 * rad, 1.15 * rad);
      this.scratchDummy.updateMatrix();
      extBoulderMatrices.push(this.scratchDummy.matrix.clone());
      extBoulderColors.push(seed % 3 === 0 ? colMossRock : seed % 2 === 0 ? colA : colB);
    };

    for (let i = 0; i < 15; i++) {
      const z = -34 + i * 3.5;
      this.circleColliders.push({ x: -22.4, z, radius: 0.9 });
      this.circleColliders.push({ x: 22.4, z, radius: 0.9 });
      pushExtBoulder(-22.8 - (i % 2) * 1.1, z, 0.78 + (i % 3) * 0.22, i + 1);
      pushExtBoulder(22.8 + (i % 2) * 1.1, z, 0.78 + (i % 3) * 0.22, i + 21);
      if (i % 2 === 0) {
        pushExtBoulder(-24.8 - (i % 3) * 0.9, z + 1.4, 0.95, i + 50);
        pushExtBoulder(24.8 + (i % 3) * 0.9, z + 1.4, 0.95, i + 70);
      }
    }
    for (let i = 0; i < 12; i++) {
      const x = -20.5 + i * 3.7;
      this.circleColliders.push({ x, z: -35.4, radius: 0.95 });
      pushExtBoulder(x, -35.8 - (i % 2) * 1.1, 0.88 + (i % 3) * 0.22, i + 90);
      if (i % 2 === 1) {
        pushExtBoulder(x + 1.4, -37.8, 1.05, i + 110);
      }
    }

    // Playable slope outcrops (clear of gullies & trees)
    const slopeOutcrops: [number, number, number][] = [
      [-10.5, 0.5, 0.9],
      [9.5, -1.5, 0.95],
      [-12.0, -12.5, 1.0],
      [8.8, -13.0, 0.92],
      [-5.2, -23.5, 0.88],
      [6.5, -24.0, 0.92]
    ];
    slopeOutcrops.forEach(([ox, oz, sc], idx) => {
      addPlayableBoulderCluster(ox, oz, sc, true, idx + 70);
    });

    const mergedRocksA = this.mergeBakedGeometries(rockGeosA);
    if (mergedRocksA) {
      const m = new THREE.Mesh(
        mergedRocksA,
        new THREE.MeshLambertMaterial({ color: 0x763626, flatShading: true })
      );
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }
    const mergedRocksB = this.mergeBakedGeometries(rockGeosB);
    if (mergedRocksB) {
      const m = new THREE.Mesh(
        mergedRocksB,
        new THREE.MeshLambertMaterial({ color: 0x5d4a36, flatShading: true })
      );
      m.castShadow = true;
      m.receiveShadow = true;
      this.currentZone.root.add(m);
    }

    if (extBoulderMatrices.length > 0) {
      const bInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1.0, 0),
        new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
        extBoulderMatrices.length
      );
      bInst.castShadow = false;
      bInst.receiveShadow = false;
      extBoulderMatrices.forEach((m, i) => {
        bInst.setMatrixAt(i, m);
        bInst.setColorAt(i, extBoulderColors[i]);
      });
      bInst.instanceMatrix.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
      this.currentZone.root.add(bInst);
    }

    // 2. Instanced Wild Konkan Shrubs softening the playable perimeter transition (no shadows)
    const shrubMatrices: THREE.Matrix4[] = [];
    const shrubColors: THREE.Color[] = [];
    const shrubPalette = [
      new THREE.Color(0x3a6e2d),
      new THREE.Color(0x4e7e34),
      new THREE.Color(0x63853a),
      new THREE.Color(0x7a7f38)
    ];

    const addPerimeterShrubCluster = (cx: number, cz: number, scale: number, seed: number) => {
      for (let f = 0; f < 3; f++) {
        const sx = cx + (f - 1) * 0.44 * scale;
        const sz = cz + (f % 2 === 0 ? 0.22 : -0.22) * scale;
        const sy = this.getDongarWorldHeight(sx, sz);
        this.scratchDummy.position.set(sx, sy + 0.16 * scale - 0.18, sz);
        this.scratchDummy.rotation.set(0, seed + f * 1.1, 0);
        this.scratchDummy.scale.set(
          (0.65 + f * 0.1) * scale * 1.25,
          (0.55 + f * 0.08) * scale * 0.85,
          (0.65 + f * 0.1) * scale * 1.15
        );
        this.scratchDummy.updateMatrix();
        shrubMatrices.push(this.scratchDummy.matrix.clone());
        shrubColors.push(shrubPalette[(seed + f) % shrubPalette.length]);
      }
    };

    // West, East, North & south clearing shoulder clusters (leaving central southern vista clear)
    for (let i = 0; i < 16; i++) {
      const z = -34 + i * 3.4;
      addPerimeterShrubCluster(-23.2 - (i % 3) * 1.2, z, 1.15 + (i % 2) * 0.25, i + 3);
      addPerimeterShrubCluster(23.2 + (i % 3) * 1.2, z, 1.15 + (i % 2) * 0.25, i + 19);
    }
    for (let i = 0; i < 13; i++) {
      const x = -21.5 + i * 3.6;
      addPerimeterShrubCluster(x, -36.4 - (i % 3) * 1.1, 1.25, i + 41);
    }
    for (const sx of [-19.5, -15.5, -12.5, 13.0, 16.5, 20.0]) {
      addPerimeterShrubCluster(sx, 18.6, 1.05, Math.abs(Math.round(sx)) + 7);
    }
    slopeOutcrops.forEach(([ox, oz], idx) => {
      addPerimeterShrubCluster(ox + 0.9, oz - 0.55, 0.72, idx + 80);
    });

    this.currentZone.totalExtShrubCount = shrubMatrices.length;
    const extShrubInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.85, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
      shrubMatrices.length
    );
    extShrubInst.castShadow = false;
    extShrubInst.receiveShadow = false;
    shrubMatrices.forEach((m, i) => {
      extShrubInst.setMatrixAt(i, m);
      extShrubInst.setColorAt(i, shrubColors[i]);
    });
    extShrubInst.instanceMatrix.needsUpdate = true;
    if (extShrubInst.instanceColor) extShrubInst.instanceColor.needsUpdate = true;
    this.currentZone.extShrubInst = extShrubInst;
    this.currentZone.root.add(extShrubInst);
  }

  private buildDongarGrovesAndPalms(): void {
    // 1. Coconut palms grouped naturally in lower valley & flank groves (strictly grounded)
    const palmTrunkMat = new THREE.MeshLambertMaterial({ color: 0x73563d });
    const crownMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
      side: THREE.DoubleSide
    });

    const ribCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.35, 0.95),
      new THREE.Vector3(0, 0.12, 2.05),
      new THREE.Vector3(0, -0.58, 3.05)
    ]);
    const ribTemplate = new THREE.TubeGeometry(ribCurve, 8, 0.032, 5, false);
    const bladeTemplate = new THREE.PlaneGeometry(0.95, 0.56);
    bladeTemplate.rotateX(-Math.PI / 2);
    const coconutTemplate = new THREE.SphereGeometry(0.16, 7, 6);

    const frondParts: THREE.BufferGeometry[] = [
      ribTemplate.index ? ribTemplate.toNonIndexed() : ribTemplate.clone()
    ];
    for (let s = 1; s <= 6; s++) {
      const t = s / 6.5;
      const pt = ribCurve.getPoint(t);
      const tangent = ribCurve.getTangent(t);
      const widthScale = Math.sin(t * Math.PI) * 1.15 + 0.32;
      this.scratchDummy.position.copy(pt);
      this.scratchDummy.scale.set(widthScale, 1, 1.15);
      this.scratchDummy.rotation.set(-Math.atan2(tangent.y, tangent.z), 0, 0);
      this.scratchDummy.updateMatrix();
      const bGeo = bladeTemplate.index ? bladeTemplate.toNonIndexed() : bladeTemplate.clone();
      bGeo.applyMatrix4(this.scratchDummy.matrix);
      frondParts.push(bGeo);
    }
    ribTemplate.dispose();
    bladeTemplate.dispose();
    const mergedFrondTemplate = this.mergeBakedGeometries(frondParts)!;

    const palmTrunkGeos: THREE.BufferGeometry[] = [];
    // Grouped into 4 natural Konkan valley & creekside groves (no isolated sticks on bare hilltops)
    const palmSpots: [number, number][] = [
      // SW village grove
      [-34, 62], [-44, 64], [-38, 74], [-48, 72], [-32, 76], [-50, 80],
      // Central creek grove
      [-20, 48], [-12, 56], [-24, 62], [-6, 74], [-18, 82], [-8, 98], [4, 86], [-22, 94],
      // SE shelf village grove
      [22, 66], [34, 70], [27, 82], [41, 78], [32, 88],
      // Lower flank shelter groves (tucked in damp side draws, not bare ridge crests)
      [-29, 4], [-32, 12], [-28, -10], [29, 2], [32, 10], [28, -12]
    ];

    palmSpots.forEach(([px, pz], seed) => {
      const py = this.getDongarWorldHeight(px, pz);
      // Sunk 1.3m below exact terrain height; trunk & crown share exact basePos
      const basePos = new THREE.Vector3(px, py - 1.3, pz);
      const h = 8.2 + (seed % 4) * 0.9;
      const leanAngle = ((seed % 7) / 7) * Math.PI * 2;
      const leanDist = 1.15 + (seed % 3) * 0.42;
      const lx = Math.cos(leanAngle) * leanDist;
      const lz = Math.sin(leanAngle) * leanDist;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lx * 0.2, h * 0.35, lz * 0.2),
        new THREE.Vector3(lx * 0.58, h * 0.72, lz * 0.58),
        new THREE.Vector3(lx, h, lz)
      ]);

      const tubularSegments = 14;
      const radialSegments = 6;
      const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
      const pos = geo.attributes.position;
      const ringSize = radialSegments + 1;
      for (let i = 0; i <= tubularSegments; i++) {
        const t = i / tubularSegments;
        const center = curve.getPointAt(t);
        const radius = THREE.MathUtils.lerp(0.28, 0.12, Math.pow(t, 0.85));
        for (let j = 0; j < ringSize; j++) {
          const idx = i * ringSize + j;
          pos.setXYZ(
            idx,
            center.x + (pos.getX(idx) - center.x) * radius + basePos.x,
            center.y + (pos.getY(idx) - center.y) * radius + basePos.y,
            center.z + (pos.getZ(idx) - center.z) * radius + basePos.z
          );
        }
      }
      geo.computeVertexNormals();
      palmTrunkGeos.push(geo);

      const crown = new THREE.Group();
      const tip = curve.getPoint(1);
      crown.position.set(basePos.x + tip.x, basePos.y + tip.y, basePos.z + tip.z);

      const crownParts: THREE.BufferGeometry[] = [];
      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2 + seed;
        this.scratchDummy.position.set(Math.cos(ca) * 0.17, -0.17, Math.sin(ca) * 0.17);
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1, 1.15, 1);
        this.scratchDummy.updateMatrix();
        crownParts.push(this.createColoredPart(coconutTemplate, 0x4b311d, this.scratchDummy.matrix));
      }
      for (let f = 0; f < 9; f++) {
        const ang = (f / 9) * Math.PI * 2 + seed * 0.4;
        this.scratchDummy.position.set(0, 0, 0);
        this.scratchDummy.rotation.set(0.08 + (f % 3) * 0.14, ang, 0, 'YXZ');
        this.scratchDummy.scale.setScalar(0.88 + (f % 3) * 0.1);
        this.scratchDummy.updateMatrix();
        crownParts.push(
          this.createColoredPart(
            mergedFrondTemplate,
            f % 2 === 0 ? 0x3b7a34 : 0x4e913d,
            this.scratchDummy.matrix
          )
        );
      }
      const crownGeo = this.mergeBakedGeometries(crownParts);
      if (crownGeo) {
        const cm = new THREE.Mesh(crownGeo, crownMat);
        cm.castShadow = false;
        cm.receiveShadow = false;
        crown.add(cm);
      }
      this.currentZone.palmSways.push({ crown, phase: seed * 1.1, speed: 0.85 + (seed % 3) * 0.18 });
      this.currentZone.root.add(crown);
    });

    coconutTemplate.dispose();
    mergedFrondTemplate.dispose();

    const mergedTrunks = this.mergeBakedGeometries(palmTrunkGeos);
    if (mergedTrunks) {
      const m = new THREE.Mesh(mergedTrunks, palmTrunkMat);
      m.castShadow = false;
      m.receiveShadow = false;
      this.currentZone.root.add(m);
    }

    // 2. Slender Supari (Areca Nut) Palm Groves nestled along the creek & village wadis
    const supariTrunkMatrices: THREE.Matrix4[] = [];
    const supariCrownMatrices: THREE.Matrix4[] = [];
    const supariClusters: [number, number][] = [
      [-16, 64],
      [-21, 72],
      [19, 72],
      [-37, 82],
      [4, 102]
    ];
    const supariTrunkH = 10.5;
    supariClusters.forEach(([cx, cz], cIdx) => {
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + cIdx;
        const dist = 1.6 + (k % 3) * 1.4;
        const sx = cx + Math.cos(ang) * dist;
        const sz = cz + Math.sin(ang) * dist;
        const sy = this.getDongarWorldHeight(sx, sz);
        const sc = 0.85 + ((cIdx + k) % 4) * 0.1;
        const baseY = sy - 1.3;
        const leanX = Math.cos(ang + 0.5) * 0.035;
        const leanZ = Math.sin(ang + 0.5) * 0.035;

        this.scratchDummy.position.set(sx, baseY + supariTrunkH * 0.5 * sc, sz);
        this.scratchDummy.rotation.set(leanZ, ang, -leanX);
        this.scratchDummy.scale.set(1, sc, 1);
        this.scratchDummy.updateMatrix();
        supariTrunkMatrices.push(this.scratchDummy.matrix.clone());

        this.scratchDummy.position.set(
          sx + Math.sin(leanX) * supariTrunkH * sc * 0.5,
          baseY + supariTrunkH * sc,
          sz + Math.sin(leanZ) * supariTrunkH * sc * 0.5
        );
        this.scratchDummy.rotation.set(0, ang, 0);
        this.scratchDummy.scale.set(1.45 * sc, 0.72 * sc, 1.45 * sc);
        this.scratchDummy.updateMatrix();
        supariCrownMatrices.push(this.scratchDummy.matrix.clone());
      }
    });

    const supariTrunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.065, 0.13, supariTrunkH, 5),
      new THREE.MeshLambertMaterial({ color: 0x7d654d }),
      supariTrunkMatrices.length
    );
    supariTrunkInst.castShadow = false;
    supariTrunkInst.receiveShadow = false;
    supariTrunkMatrices.forEach((m, i) => supariTrunkInst.setMatrixAt(i, m));
    supariTrunkInst.instanceMatrix.needsUpdate = true;
    this.currentZone.root.add(supariTrunkInst);

    const supariCrownInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.0, 0),
      new THREE.MeshLambertMaterial({ color: 0x458034, flatShading: true }),
      supariCrownMatrices.length
    );
    supariCrownInst.castShadow = false;
    supariCrownInst.receiveShadow = false;
    supariCrownMatrices.forEach((m, i) => supariCrownInst.setMatrixAt(i, m));
    supariCrownInst.instanceMatrix.needsUpdate = true;
    this.currentZone.root.add(supariCrownInst);

    // 3. Lush Konkan Forest & Mango/Jackfruit Groves hugging valley floor, creek & lower flanks
    const groveCenters: [number, number, number][] = [
      // Creekside & valley floor groves
      [-28, 42, 7], [-14, 46, 6], [14, 48, 6], [-26, 78, 8], [16, 84, 7],
      [-48, 56, 7], [-54, 90, 8], [46, 66, 8], [52, 98, 7], [-18, 114, 8], [22, 116, 8],
      // Lower hill flank draws (framing the orchard naturally without floating on high bare ridges)
      [-32, -4, 7], [-34, -22, 7], [-30, -38, 7],
      [32, -6, 7], [34, -24, 7], [30, -38, 7],
      [-14, -46, 6], [14, -46, 6]
    ];

    const trunkH = 4.2;
    const fTrunkMatrices: THREE.Matrix4[] = [];
    const fPuffMatrices: THREE.Matrix4[] = [];
    const fPuffColors: THREE.Color[] = [];
    const canopyPalette = [
      new THREE.Color(0x2e5926), // deep emerald
      new THREE.Color(0x4b7430), // sunlit olive
      new THREE.Color(0x3b682c), // mango/jackfruit green
      new THREE.Color(0x637234)  // warm dry-season foliage
    ];

    let treeCounter = 0;
    groveCenters.forEach(([gx, gz, count], gIdx) => {
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + gIdx * 1.3;
        const rad = 2.5 + ((k * 37 + gIdx * 19) % 100) / 100 * 9.5;
        const tx = gx + Math.cos(ang) * rad;
        const tz = gz + Math.sin(ang) * rad;
        const ty = this.getDongarWorldHeight(tx, tz);
        const sc = 0.85 + ((treeCounter * 29) % 100) / 100 * 0.55;
        // Bottom of trunk is guaranteed 1.3m below exact terrain height
        const baseY = ty - 1.3;

        this.scratchDummy.position.set(tx, baseY + trunkH * 0.5 * sc, tz);
        this.scratchDummy.rotation.set(0, treeCounter * 0.9, ((treeCounter % 3) - 1) * 0.05);
        this.scratchDummy.scale.set(sc, sc, sc);
        this.scratchDummy.updateMatrix();
        fTrunkMatrices.push(this.scratchDummy.matrix.clone());

        const col = canopyPalette[treeCounter % canopyPalette.length];
        for (let p = 0; p < 3; p++) {
          const pa = (p / 3) * Math.PI * 2 + treeCounter;
          const ox = p === 2 ? 0 : Math.cos(pa) * 1.15 * sc;
          const oz = p === 2 ? 0 : Math.sin(pa) * 1.15 * sc;
          const oy = baseY + trunkH * sc + (p === 2 ? 0.95 : 0.2) * sc;
          const puffR = (p === 2 ? 2.15 : 1.75) * sc;
          this.scratchDummy.position.set(tx + ox, oy, tz + oz);
          this.scratchDummy.rotation.set(0, pa, 0);
          this.scratchDummy.scale.set(1.22 * puffR, 0.78 * puffR, 1.15 * puffR);
          this.scratchDummy.updateMatrix();
          fPuffMatrices.push(this.scratchDummy.matrix.clone());
          fPuffColors.push(col);
        }
        treeCounter++;
      }
    });

    const fTrunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.42, trunkH, 6),
      new THREE.MeshLambertMaterial({ color: 0x5c3e2a }),
      fTrunkMatrices.length
    );
    fTrunkInst.castShadow = false;
    fTrunkInst.receiveShadow = false;
    fTrunkMatrices.forEach((m, i) => fTrunkInst.setMatrixAt(i, m));
    fTrunkInst.instanceMatrix.needsUpdate = true;
    this.currentZone.root.add(fTrunkInst);

    const fPuffInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.0, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }),
      fPuffMatrices.length
    );
    fPuffInst.castShadow = false;
    fPuffInst.receiveShadow = false;
    fPuffMatrices.forEach((m, i) => {
      fPuffInst.setMatrixAt(i, m);
      fPuffInst.setColorAt(i, fPuffColors[i]);
    });
    fPuffInst.instanceMatrix.needsUpdate = true;
    if (fPuffInst.instanceColor) fPuffInst.instanceColor.needsUpdate = true;
    this.currentZone.root.add(fPuffInst);
  }

  private buildDongarSoaringBirds(): void {
    // Simple low-poly V-wing coastal kite/eagle silhouette (~12 triangles)
    const positions = new Float32Array([
      // Left wing
      0, 0, 0.25,   -0.95, 0.22, -0.15,   -0.45, 0.08, -0.28,
      0, 0, 0.25,   -0.45, 0.08, -0.28,   0, 0.02, -0.2,
      // Right wing
      0, 0, 0.25,   0.45, 0.08, -0.28,    0.95, 0.22, -0.15,
      0, 0, 0.25,   0, 0.02, -0.2,        0.45, 0.08, -0.28,
      // Tail wedge
      0, 0.02, -0.16,  -0.18, 0.04, -0.52,  0.18, 0.04, -0.52
    ]);
    const birdGeo = new THREE.BufferGeometry();
    birdGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    birdGeo.computeVertexNormals();

    const birdConfigs: SoaringBird[] = [
      { centerX: -12, centerZ: 54, baseY: 19, radiusX: 16, radiusZ: 12, speed: 0.18, phase: 0.0, scale: 1.05 },
      { centerX: 8, centerZ: 64, baseY: 22, radiusX: 19, radiusZ: 14, speed: 0.15, phase: 1.8, scale: 1.15 },
      { centerX: -24, centerZ: 76, baseY: 24, radiusX: 22, radiusZ: 15, speed: 0.13, phase: 3.1, scale: 1.1 },
      { centerX: 18, centerZ: 48, baseY: 18, radiusX: 14, radiusZ: 11, speed: 0.21, phase: 4.4, scale: 0.95 },
      { centerX: -4, centerZ: 88, baseY: 26, radiusX: 24, radiusZ: 16, speed: 0.12, phase: 5.2, scale: 1.2 },
      { centerX: 28, centerZ: 74, baseY: 21, radiusX: 17, radiusZ: 13, speed: 0.16, phase: 2.5, scale: 1.0 }
    ];

    const birdsInst = new THREE.InstancedMesh(
      birdGeo,
      new THREE.MeshLambertMaterial({ color: 0x3b2619, side: THREE.DoubleSide }),
      birdConfigs.length
    );
    birdsInst.castShadow = false;
    birdsInst.receiveShadow = false;
    birdsInst.frustumCulled = false;

    this.currentZone.birds = birdConfigs;
    this.currentZone.birdsInst = birdsInst;
    this.updateSoaringBirds(this.currentZone, 0);
    this.currentZone.root.add(birdsInst);
  }

  private updateSoaringBirds(zone: ZoneData, dt: number): void {
    const inst = zone.birdsInst;
    if (!inst || zone.birds.length === 0) return;
    zone.birdTime += dt;
    const bt = zone.birdTime;

    for (let i = 0; i < zone.birds.length; i++) {
      const b = zone.birds[i];
      const ang = bt * b.speed + b.phase;
      const x = b.centerX + Math.cos(ang) * b.radiusX;
      const z = b.centerZ + Math.sin(ang) * b.radiusZ;
      const y = b.baseY + Math.sin(ang * 2.0 + b.phase) * 1.4;

      const vx = -Math.sin(ang) * b.radiusX;
      const vz = Math.cos(ang) * b.radiusZ;
      const heading = Math.atan2(vx, vz);

      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0.05 * Math.sin(ang * 2), heading, -0.22, 'YXZ');
      this.scratchDummy.scale.setScalar(b.scale);
      this.scratchDummy.updateMatrix();
      inst.setMatrixAt(i, this.scratchDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  private buildDongarKopiClearing(): void {
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xb08b46, roughness: 0.78 });
    const darkBambooMat = new THREE.MeshStandardMaterial({ color: 0x7a5b2c, roughness: 0.85 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0x8c6d3c, roughness: 0.95, flatShading: true });
    const thatchTrimMat = new THREE.MeshStandardMaterial({ color: 0x6e532b, roughness: 0.96, flatShading: true });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x823926, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.82 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x734a2b, roughness: 0.78 });
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const kopiGroup = new THREE.Group();
    kopiGroup.position.set(-1.1, 0, 14.5);

    const bambooGeos: THREE.BufferGeometry[] = [];
    const screenGeos: THREE.BufferGeometry[] = [];
    const thatchGeos: THREE.BufferGeometry[] = [];
    const trimGeos: THREE.BufferGeometry[] = [];

    const pushPart = (
      arr: THREE.BufferGeometry[],
      geo: THREE.BufferGeometry,
      px: number,
      py: number,
      pz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      this.scratchDummy.position.set(px, py, pz);
      this.scratchDummy.rotation.set(rx, ry, rz);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      arr.push(this.bakeStaticPart(geo, this.scratchDummy.matrix, false));
    };

    const addKopiOccluder = (w: number, h: number, d: number, lx: number, ly: number, lz: number) => {
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), proxyMat);
      const wx = kopiGroup.position.x + lx;
      const wy = kopiGroup.position.y + ly;
      const wz = kopiGroup.position.z + lz;
      proxy.position.set(wx, wy, wz);
      proxy.matrixAutoUpdate = false;
      proxy.updateMatrix();
      proxy.matrixWorld.copy(proxy.matrix);
      this.occluders.push(proxy);
      this.occluderEntries.push({
        mesh: proxy,
        x: wx,
        z: wz,
        radius: Math.hypot(w * 0.5, d * 0.5)
      });
    };

    // Compact earthen floor plinth
    const kopiPlinth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 3.6), plinthMat);
    kopiPlinth.position.set(0, 0.07, 0);
    kopiPlinth.receiveShadow = true;
    kopiGroup.add(kopiPlinth);

    // 6 weathered bamboo support poles
    for (const px of [-2.1, 0, 2.1]) {
      for (const pz of [-1.45, 1.45]) {
        const poleH = pz < 0 ? 2.45 : 2.15;
        pushPart(bambooGeos, new THREE.CylinderGeometry(0.065, 0.078, poleH, 7), px, poleH * 0.5, pz);
        this.circleColliders.push({
          x: kopiGroup.position.x + px,
          z: kopiGroup.position.z + pz,
          radius: 0.18
        });
      }
    }

    // Horizontal bamboo cross-beams & rafters
    pushPart(bambooGeos, new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), 0, 2.42, -1.45, 0, 0, Math.PI / 2);
    pushPart(bambooGeos, new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), 0, 2.12, 1.45, 0, 0, Math.PI / 2);
    for (const px of [-2.1, -0.7, 0.7, 2.1]) {
      pushPart(bambooGeos, new THREE.CylinderGeometry(0.042, 0.042, 3.4, 6), px, 2.28, 0, Math.PI / 2 - 0.1, 0, 0);
    }

    // Woven bamboo rear half-screen & side shelter slats
    pushPart(screenGeos, new THREE.BoxGeometry(4.2, 1.35, 0.08), 0, 0.82, 1.45);
    addKopiOccluder(4.2, 1.35, 0.16, 0, 0.82, 1.45);
    this.boxColliders.push({
      minX: kopiGroup.position.x - 2.2,
      maxX: kopiGroup.position.x + 2.2,
      minZ: kopiGroup.position.z + 1.32,
      maxZ: kopiGroup.position.z + 1.62
    });

    // Sloped palm-thatch roof canopy
    pushPart(thatchGeos, new THREE.BoxGeometry(5.1, 0.22, 3.8), 0, 2.44, 0, 0.11, 0, 0);
    addKopiOccluder(5.1, 0.28, 3.8, 0, 2.44, 0);
    // Layered thatch eaves tufts along front & back edges
    for (let i = -5; i <= 5; i++) {
      pushPart(trimGeos, new THREE.ConeGeometry(0.32, 0.45, 5), i * 0.45, 2.52, -1.88, -Math.PI * 0.38, 0, 0);
      pushPart(trimGeos, new THREE.ConeGeometry(0.32, 0.45, 5), i * 0.45, 2.18, 1.88, Math.PI * 0.38, 0, 0);
    }

    // Rustic terracotta water pot & coiled rope tucked beside the east kopi post
    const potPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.2, 0.22),
      new THREE.Vector2(0.11, 0.36),
      new THREE.Vector2(0.14, 0.41)
    ];
    const potMesh = new THREE.Mesh(
      new THREE.LatheGeometry(potPts, 10),
      new THREE.MeshStandardMaterial({ color: 0xa64b32, roughness: 0.78 })
    );
    potMesh.position.set(1.65, 0.14, 0.95);
    potMesh.castShadow = true;
    kopiGroup.add(potMesh);

    const ropeCoil = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.045, 6, 14),
      new THREE.MeshStandardMaterial({ color: 0xc29e61, roughness: 0.92 })
    );
    ropeCoil.rotation.x = Math.PI / 2;
    ropeCoil.position.set(-1.6, 0.18, 0.95);
    kopiGroup.add(ropeCoil);

    const addKopiMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, rec: boolean) => {
      const mGeo = this.mergeBakedGeometries(geos);
      if (!mGeo) return;
      const m = new THREE.Mesh(mGeo, mat);
      m.castShadow = cast;
      m.receiveShadow = rec;
      kopiGroup.add(m);
    };
    addKopiMerged(bambooGeos, bambooMat, true, true);
    addKopiMerged(screenGeos, darkBambooMat, true, true);
    addKopiMerged(thatchGeos, thatchMat, true, true);
    addKopiMerged(trimGeos, thatchTrimMat, false, false);

    this.currentZone.root.add(kopiGroup);

    // Clear 3.5m flat side bay west of kopi (x: -8.5..-5.0) reserved for Sprint 2C Niro Press & Drum Roaster
    // Clear sightline north from Field Crate (-4.0, 12.6) reserved for Sprint 2B Rope-Pulley Chute

    // 1. Field Harvest Crate
    const crateGroup = this.createCrateStation(this.currentZone, woodMat, rimMat);
    this.currentZone.root.add(crateGroup);
    this.boxColliders.push({
      minX: this.cratePos.x - 0.75,
      maxX: this.cratePos.x + 0.75,
      minZ: this.cratePos.z - 0.6,
      maxZ: this.cratePos.z + 0.6
    });

    // 2. Field Workbench
    const benchGroup = this.createWorkbenchStation(this.currentZone, woodMat, rimMat);
    this.currentZone.root.add(benchGroup);
    this.boxColliders.push({
      minX: this.workbenchPos.x - 1.1,
      maxX: this.workbenchPos.x + 1.1,
      minZ: this.workbenchPos.z - 0.6,
      maxZ: this.workbenchPos.z + 0.6
    });

    // 3. Sun-Drying Tarpaulin / Angan Mat
    const matGroup = this.createDryingMatStation(this.currentZone);
    this.currentZone.root.add(matGroup);

    // 4. Evening Kanta Weighing Scale hanging from a wooden tripod near the trailhead
    const tripodGroup = new THREE.Group();
    tripodGroup.position.copy(this.scalePos);

    const ironMat = new THREE.MeshStandardMaterial({ color: 0x3b3835, metalness: 0.65, roughness: 0.4 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca83b, metalness: 0.7, roughness: 0.32 });

    const apex = new THREE.Vector3(0, 2.55, 0);
    for (let p = 0; p < 3; p++) {
      const ang = (p / 3) * Math.PI * 2 + 0.35;
      const foot = new THREE.Vector3(Math.cos(ang) * 1.15, 0, Math.sin(ang) * 1.15);
      const len = foot.distanceTo(apex);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, len, 7), woodMat);
      leg.position.copy(foot).add(apex).multiplyScalar(0.5);
      leg.lookAt(apex);
      leg.rotateX(Math.PI / 2);
      leg.castShadow = true;
      leg.userData.interactable = 'scale' satisfies InteractableType;
      tripodGroup.add(leg);
      this.interactables.push(leg);
    }

    const hookRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), ironMat);
    hookRod.position.set(0, 2.18, 0);
    hookRod.userData.interactable = 'scale' satisfies InteractableType;
    tripodGroup.add(hookRod);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), brassMat);
    beam.position.set(0, 1.85, 0);
    beam.userData.interactable = 'scale' satisfies InteractableType;
    tripodGroup.add(beam);

    const scalePanGroup = this.createScalePanAssembly(ironMat, brassMat, 'scale');
    scalePanGroup.position.set(0, 1.85, 0);
    tripodGroup.add(scalePanGroup);
    this.currentZone.scalePanGroup = scalePanGroup;

    const scaleLantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 0.24, 8),
      new THREE.MeshStandardMaterial({
        color: 0xe6a62e,
        emissive: 0xff9d2e,
        emissiveIntensity: 0.55,
        roughness: 0.35
      })
    );
    scaleLantern.position.set(0.15, 2.25, 0.15);
    scaleLantern.userData.interactable = 'scale' satisfies InteractableType;
    tripodGroup.add(scaleLantern);

    const scaleLanternLight = new THREE.PointLight(0xff9f40, 0, 12, 1.7);
    scaleLanternLight.position.set(0.15, 2.2, 0.15);
    tripodGroup.add(scaleLanternLight);
    this.currentZone.lanternLights.push(scaleLanternLight);

    this.currentZone.root.add(tripodGroup);
    this.interactables.push(hookRod, beam, scaleLantern);
    this.circleColliders.push({ x: this.scalePos.x, z: this.scalePos.z, radius: 0.62 });

    // 5. Return Trail Signpost (rotated so front text faces player clearing)
    const returnSign = this.createTrailSignpost(
      '← Homestead Courtyard',
      'travel_courtyard',
      -2.0
    );
    returnSign.position.copy(this.travelSignPos);
    this.currentZone.root.add(returnSign);
    this.circleColliders.push({
      x: this.travelSignPos.x,
      z: this.travelSignPos.z,
      radius: 0.32
    });
  }

  private buildDongarTrees(): void {
    // 15 wild Konkan cashew trees scattered across lower, mid, and upper slope elevations,
    // clear of the 2 rain gullies (gx1 ~ -6.5, gx2 ~ +6.2), boulders, and base clearing.
    const positions: [number, number][] = [
      // Lower slope (z ~ +2..+4)
      [-16.0, 3.5],
      [-1.5, 2.5],
      [13.5, 3.0],
      [18.0, -1.5],
      // Mid-lower slope (z ~ -5..-10)
      [-17.5, -7.5],
      [-11.5, -5.5],
      [0.5, -8.0],
      [15.5, -9.5],
      // Mid-upper slope (z ~ -17..-21)
      [-16.0, -18.5],
      [-1.0, -17.5],
      [12.5, -18.0],
      [18.2, -21.0],
      // Upper ridge (z ~ -27..-30)
      [-13.5, -28.0],
      [-0.5, -29.5],
      [13.0, -28.5]
    ];

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.92 });
    const canopyFoliageMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true
    });
    const leafColorHexes = [0x34622b, 0x457932, 0x598d39, 0x4b7028];
    const stainMat = new THREE.MeshLambertMaterial({
      map: this.createFeatheredLeafStainTexture(),
      transparent: true,
      depthWrite: false
    });
    const sharedStainGeo = new THREE.PlaneGeometry(7.0, 7.0);
    const sharedRootGeo = new THREE.ConeGeometry(0.17, 0.78, 5);
    const trunkOcclProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const allStainGeos: THREE.BufferGeometry[] = [];
    const allRootGeos: THREE.BufferGeometry[] = [];
    const allTrunkGeos: THREE.BufferGeometry[] = [];
    const treeWorldMat = new THREE.Matrix4();
    const localMat = new THREE.Matrix4();
    const slopeMat = new THREE.Matrix4();
    const lookTarget = new THREE.Vector3();

    positions.forEach(([x, z], idx) => {
      const y = this.getDongarHeight(x, z);
      const slope = this.getDongarSlope(x, z);
      const heightScale = 0.88 + ((idx * 41) % 100) / 100 * 0.42;
      const leanAngle = (((idx * 59) % 100) / 100 - 0.5) * 0.52; // gnarlier wild lean
      const leanDir = idx * 2.15;

      this.scratchDummy.position.set(x, y, z);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      treeWorldMat.copy(this.scratchDummy.matrix);

      // Terrain-normal-aligned ground leaf stain
      this.scratchQuat.setFromUnitVectors(this.scratchUp, slope.normal);
      this.scratchDummy.position.set(x, y + 0.035, z);
      this.scratchDummy.quaternion.copy(this.scratchQuat);
      this.scratchDummy.rotateX(-Math.PI / 2);
      this.scratchDummy.rotateZ(idx * 0.8);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      slopeMat.copy(this.scratchDummy.matrix);
      allStainGeos.push(this.bakeStaticPart(sharedStainGeo.clone(), slopeMat, true));

      // Knobby exposed roots anchored slightly deeper for steep inclines (castShadow = false)
      for (let r = 0; r < 4; r++) {
        const ra = (r / 4) * Math.PI * 2 + idx * 0.65;
        const rx = x + Math.cos(ra) * 0.36;
        const rz = z + Math.sin(ra) * 0.36;
        const ry = this.getDongarHeight(rx, rz);
        this.scratchDummy.position.set(rx, ry + 0.08, rz);
        this.scratchDummy.rotation.set(Math.sin(ra) * 0.98, 0, -Math.cos(ra) * 0.98);
        this.scratchDummy.scale.set(1, 1, 1);
        this.scratchDummy.updateMatrix();
        allRootGeos.push(this.bakeStaticPart(sharedRootGeo.clone(), this.scratchDummy.matrix, false));
      }

      // Trunk extended -0.6m below ground so bases never float on slopes
      const leanX = Math.cos(leanDir) * Math.sin(leanAngle);
      const leanZ = Math.sin(leanDir) * Math.sin(leanAngle);
      const trunkAbove = 1.68 * heightScale;
      const trunkEmbed = 0.6;
      const totalTrunkH = trunkAbove + trunkEmbed;

      const trunkGeo = new THREE.CylinderGeometry(0.25, 0.44, totalTrunkH, 7);
      const midOffset = (trunkAbove - trunkEmbed) * 0.5;
      this.scratchDummy.position.set(leanX * 0.45, midOffset, leanZ * 0.45);
      this.scratchDummy.rotation.set(leanZ, 0, -leanX);
      this.scratchDummy.scale.set(1, 1, 1);
      this.scratchDummy.updateMatrix();
      localMat.multiplyMatrices(treeWorldMat, this.scratchDummy.matrix);
      allTrunkGeos.push(this.bakeStaticPart(trunkGeo.clone(), localMat, false));

      const trunkProxy = new THREE.Mesh(trunkGeo, trunkOcclProxyMat);
      trunkProxy.position.set(x + leanX * 0.45, y + midOffset, z + leanZ * 0.45);
      trunkProxy.rotation.set(leanZ, 0, -leanX);
      trunkProxy.matrixAutoUpdate = false;
      trunkProxy.updateMatrix();
      trunkProxy.matrixWorld.copy(trunkProxy.matrix);
      this.occluders.push(trunkProxy);
      this.occluderEntries.push({
        mesh: trunkProxy,
        x: trunkProxy.position.x,
        z: trunkProxy.position.z,
        radius: Math.max(0.7, totalTrunkH * 0.55)
      });

      const treeGroup = new THREE.Group();
      treeGroup.position.set(x, y, z);

      const canopyGroup = new THREE.Group();
      canopyGroup.position.set(leanX * trunkAbove, trunkAbove * 0.92, leanZ * trunkAbove);
      treeGroup.add(canopyGroup);

      const branchGeos: THREE.BufferGeometry[] = [];
      const foliageParts: THREE.BufferGeometry[] = [];

      const branchCount = 4 + (idx % 2);
      for (let b = 0; b < branchCount; b++) {
        const ang = (b / branchCount) * Math.PI * 2 + idx * 0.8 + (b % 2) * 0.3;
        const dist = (1.42 + ((idx + b) % 3) * 0.34) * Math.sqrt(heightScale);
        const bx = Math.cos(ang) * dist;
        const bz = Math.sin(ang) * dist;
        const by = (0.85 + (b % 2) * 0.48) * heightScale;

        this.scratchDummy.position.set(bx * 0.5, by * 0.5, bz * 0.5);
        this.scratchDummy.scale.set(1, 1, 1);
        lookTarget.set(bx, by + 0.45, bz);
        this.scratchDummy.lookAt(lookTarget);
        this.scratchDummy.rotateX(Math.PI / 2);
        this.scratchDummy.updateMatrix();
        branchGeos.push(
          this.bakeStaticPart(
            new THREE.CylinderGeometry(0.085, 0.19, dist * 1.38, 6),
            this.scratchDummy.matrix,
            false
          )
        );

        const puffRadius = (1.36 + ((idx + b) % 3) * 0.24) * Math.pow(heightScale, 0.35);
        const puffGeo = new THREE.DodecahedronGeometry(puffRadius, 0);
        this.scratchDummy.position.set(bx * 1.05, by + 0.55, bz * 1.05);
        this.scratchDummy.scale.set(1.24, 0.72, 1.14);
        this.scratchDummy.rotation.set(b * 0.3, ang, 0.22);
        this.scratchDummy.updateMatrix();
        foliageParts.push(
          this.createColoredPart(
            puffGeo,
            leafColorHexes[(idx + b) % leafColorHexes.length],
            this.scratchDummy.matrix
          )
        );
        puffGeo.dispose();
      }

      for (let c = 0; c < 2; c++) {
        const crownGeo = new THREE.DodecahedronGeometry(
          (1.68 - c * 0.25) * Math.pow(heightScale, 0.35),
          0
        );
        this.scratchDummy.position.set(
          (c - 0.5) * 0.65,
          (1.65 + c * 0.45) * heightScale,
          (0.5 - c) * 0.5
        );
        this.scratchDummy.rotation.set(0, 0, 0);
        this.scratchDummy.scale.set(1.28, 0.74, 1.18);
        this.scratchDummy.updateMatrix();
        foliageParts.push(
          this.createColoredPart(
            crownGeo,
            leafColorHexes[(idx + c + 1) % leafColorHexes.length],
            this.scratchDummy.matrix
          )
        );
        crownGeo.dispose();
      }

      const mergedBranches = this.mergeBakedGeometries(branchGeos);
      if (mergedBranches) {
        const branchMesh = new THREE.Mesh(mergedBranches, trunkMat);
        branchMesh.castShadow = true;
        canopyGroup.add(branchMesh);
      }

      const canopyCenter = new THREE.Vector3(
        x + leanX * trunkAbove,
        y + trunkAbove + 1.4,
        z + leanZ * trunkAbove
      );

      const mergedFoliage = this.mergeBakedGeometries(foliageParts);
      if (mergedFoliage) {
        const foliageMesh = new THREE.Mesh(mergedFoliage, canopyFoliageMat);
        foliageMesh.castShadow = true;
        foliageMesh.receiveShadow = true;
        foliageMesh.userData.treeId = idx;
        canopyGroup.add(foliageMesh);
        this.treeCanopyTargets.push(foliageMesh);
        this.treeCanopyEntries.push({
          mesh: foliageMesh,
          x: canopyCenter.x,
          z: canopyCenter.z,
          radius: 4.5
        });
      }

      this.currentZone.root.add(treeGroup);
      this.circleColliders.push({ x, z, radius: 0.58 });

      this.trees.push({
        id: idx,
        group: treeGroup,
        canopyGroup,
        position: new THREE.Vector3(x, y, z),
        trunkRadius: 0.58,
        canopyCenter,
        canopyRadius: 3.4,
        shakeTimer: 0,
        shakesLeft: 2
      });
    });

    sharedStainGeo.dispose();
    sharedRootGeo.dispose();

    const mergedStains = this.mergeBakedGeometries(allStainGeos);
    if (mergedStains) {
      const stainsMesh = new THREE.Mesh(mergedStains, stainMat);
      stainsMesh.receiveShadow = false;
      this.currentZone.root.add(stainsMesh);
    }

    const mergedRoots = this.mergeBakedGeometries(allRootGeos);
    if (mergedRoots) {
      const rootsMesh = new THREE.Mesh(mergedRoots, trunkMat);
      rootsMesh.castShadow = false;
      rootsMesh.receiveShadow = true;
      this.currentZone.root.add(rootsMesh);
    }

    const mergedTrunks = this.mergeBakedGeometries(allTrunkGeos);
    if (mergedTrunks) {
      const trunksMesh = new THREE.Mesh(mergedTrunks, trunkMat);
      trunksMesh.castShadow = true;
      trunksMesh.receiveShadow = true;
      this.currentZone.root.add(trunksMesh);
    }
  }

  private buildDongarFoliageAndMotes(): void {
    this.buildInstancedDryLeavesForZone(
      this.currentZone,
      (x, z) => this.getDongarHeight(x, z),
      true
    );

    const grassGeo = this.createGrassTuftGeometry();
    const grassMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide
    });
    const grassPalette = [
      new THREE.Color(0x4e6c2c),
      new THREE.Color(0x6d7c35),
      new THREE.Color(0x9b8c46)
    ];

    const grassSpots: { x: number; z: number; tall: boolean }[] = [];
    const addCluster = (cx: number, cz: number, count: number, spread: number, tall = false) => {
      for (let k = 0; k < count; k++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.random() * spread;
        const gx = THREE.MathUtils.clamp(cx + Math.cos(ang) * dist, -24.5, 24.5);
        const gz = THREE.MathUtils.clamp(cz + Math.sin(ang) * dist, -37.2, 19.2);
        grassSpots.push({ x: gx, z: gz, tall });
      }
    };

    // Wild fern/grass tufts along hill flanks, perimeter transition, tree roots & gully edges
    for (let z = -35; z <= 16; z += 3.8) {
      addCluster(-21.6, z, 5, 1.3, true);
      addCluster(21.6, z, 5, 1.3, true);
    }
    for (let x = -20; x <= 20; x += 3.8) {
      addCluster(x, -35.0, 5, 1.3, true);
    }
    for (const sx of [-19.0, -15.5, -12.5, 13.0, 16.0, 19.2]) {
      addCluster(sx, 17.8, 4, 1.1, true);
    }
    for (const tree of this.trees) {
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2 + tree.id * 0.9;
        const r = 0.55 + Math.random() * 0.4;
        addCluster(tree.position.x + Math.cos(ang) * r, tree.position.z + Math.sin(ang) * r, 3, 0.38);
      }
    }
    for (let z = -28; z <= 4; z += 6) {
      const gx1 = -6.5 + Math.sin(z * 0.085) * 1.6;
      const gx2 = 6.2 + Math.cos(z * 0.075) * 1.6;
      addCluster(gx1 + 1.9, z, 3, 0.6);
      addCluster(gx2 - 1.9, z, 3, 0.6);
    }

    const dummy = new THREE.Object3D();
    this.currentZone.totalGrassCount = grassSpots.length;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassSpots.length);
    grassInst.castShadow = false;
    grassInst.receiveShadow = false;
    this.currentZone.grassInst = grassInst;
    const tuftColor = new THREE.Color();

    grassSpots.forEach(({ x: gx, z: gz, tall }, i) => {
      dummy.position.set(gx, this.getDongarWorldHeight(gx, gz) - 0.02, gz);
      dummy.rotation.set(
        (Math.random() - 0.5) * 0.2,
        Math.random() * Math.PI * 2,
        (Math.random() - 0.5) * 0.2
      );
      const height = tall ? 0.32 + Math.random() * 0.28 : 0.22 + Math.random() * 0.22;
      const xzScale = tall ? 1.05 + Math.random() * 0.55 : 0.9 + Math.random() * 0.5;
      dummy.scale.set(xzScale, height, xzScale);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);

      const baseCol = grassPalette[i % grassPalette.length];
      const nextCol = grassPalette[(i + 1) % grassPalette.length];
      tuftColor.lerpColors(baseCol, nextCol, Math.random() * 0.45);
      tuftColor.offsetHSL(0, 0, (Math.random() - 0.5) * 0.05);
      grassInst.setColorAt(i, tuftColor);
    });

    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    this.currentZone.root.add(grassInst);

    this.buildDustMotesForZone(this.currentZone, (x, z) => this.getDongarHeight(x, z));
  }

  public update(dt: number, gameState: GameState): void {
    this.updateDaylight(gameState.dayProgress);

    const t = performance.now() * 0.001;
    this.dustTimeUniform.value = t;

    // Throttle sun shadow updates (~0.3s cadence when sun advances)
    if (dt > 0) {
      this.shadowThrottleTimer += dt;
      if (
        this.shadowThrottleTimer >= 0.3 &&
        this.scratchSunDir.distanceToSquared(this.lastShadowSunDir) > 0.00001
      ) {
        this.shadowThrottleTimer = 0;
        this.lastShadowSunDir.copy(this.scratchSunDir);
        this.requestShadowUpdate();
      }
    }

    // Sway distant coconut palms & animate Arabian Sea shimmer (courtyard only)
    for (const palm of this.currentZone.palmSways) {
      palm.crown.rotation.z = Math.sin(t * palm.speed + palm.phase) * 0.045;
      palm.crown.rotation.x = Math.cos(t * palm.speed * 0.8 + palm.phase) * 0.03;
    }
    if (this.activeZone === 'courtyard') {
      this.seaTex.offset.x = (t * 0.015) % 1;
      this.seaTex.offset.y = Math.sin(t * 0.25) * 0.03;
    } else if (dt > 0) {
      this.updateSoaringBirds(this.currentZone, dt);
    }

    // Sync Sprint 2B Dongar Slope upgrades visibility & hanging pulley cart position
    if (this.dongarCatchBundsGroup) {
      const wantBunds = gameState.catch_bunds;
      if (this.dongarCatchBundsGroup.visible !== wantBunds) {
        this.dongarCatchBundsGroup.visible = wantBunds;
        this.requestShadowUpdate();
      }
    }
    if (this.dongarPulleyGroup) {
      const wantPulley = gameState.rope_pulley;
      if (this.dongarPulleyGroup.visible !== wantPulley) {
        this.dongarPulleyGroup.visible = wantPulley;
        this.requestShadowUpdate();
      }
      if (wantPulley && this.pulleyCurve && this.pulleyCartGroup) {
        let curveT = 0.02;
        if (gameState.pulleyState === 'loading') {
          curveT = 0.02;
          const children = this.pulleyCartCashewGroup.children;
          const fillAlpha = THREE.MathUtils.clamp((gameState.pulleyProgress - 0.12) / 0.8, 0, 1);
          const shownCount = Math.ceil(fillAlpha * children.length);
          this.pulleyCartCashewGroup.visible = shownCount > 0;
          for (let i = 0; i < children.length; i++) {
            children[i].visible = i < shownCount;
          }
        } else if (gameState.pulleyState === 'descending') {
          curveT = THREE.MathUtils.lerp(0.02, 0.98, gameState.pulleyProgress);
          this.pulleyCartCashewGroup.visible = true;
          for (const ch of this.pulleyCartCashewGroup.children) ch.visible = true;
        } else if (gameState.pulleyState === 'returning') {
          curveT = THREE.MathUtils.lerp(0.98, 0.02, gameState.pulleyProgress);
          this.pulleyCartCashewGroup.visible = false;
        } else {
          this.pulleyCartCashewGroup.visible = false;
        }
        this.pulleyCurve.getPoint(curveT, this.pulleyPosScratch);
        this.pulleyCartGroup.position.copy(this.pulleyPosScratch);
      }
    }

    // Sync Sprint 2C Morning Mandi Chalkboard, Niro Press, Drum Roaster, & Restored Mandi Cart
    this.syncMandiChalkboard(gameState);

    if (this.dongarNiroPressGroup) {
      const wantNiro = gameState.hasNiroPress;
      if (this.dongarNiroPressGroup.visible !== wantNiro) {
        this.dongarNiroPressGroup.visible = wantNiro;
        this.requestShadowUpdate();
      }
      if (wantNiro) {
        const isPressing = gameState.niroActiveCount > 0 && !gameState.isNightfall;
        if (isPressing && dt > 0) {
          this.niroActiveAnimPhase += dt * 4.2;
        }
        this.niroScrewGroup.rotation.y = this.niroActiveAnimPhase;
        this.niroScrewGroup.position.y =
          isPressing ? 1.06 + Math.sin(this.niroActiveAnimPhase * 1.4) * 0.08 : 1.18;

        const readyCashews = gameState.niroReadyCount;
        this.niroTrayBottlesGroup.visible = readyCashews > 0;
        if (readyCashews > 0) {
          const shownBottles = Math.min(6, Math.max(1, Math.round(readyCashews / 5)));
          for (let i = 0; i < this.niroTrayBottleMeshes.length; i++) {
            this.niroTrayBottleMeshes[i].visible = i < shownBottles;
          }
        }
      }
    }

    if (this.dongarRoasterGroup) {
      const wantRoaster = gameState.hasDrumRoaster;
      if (this.dongarRoasterGroup.visible !== wantRoaster) {
        this.dongarRoasterGroup.visible = wantRoaster;
        this.requestShadowUpdate();
      }
      if (wantRoaster) {
        const isRoasting = gameState.roasterActiveCount > 0 && !gameState.isNightfall;
        if (isRoasting && dt > 0) {
          this.roasterActiveAnimPhase += dt * 3.1;
        }
        this.roasterDrumGroup.rotation.x = this.roasterActiveAnimPhase;
        const targetEmissive = isRoasting ? 0.72 + Math.sin(t * 9.0) * 0.16 : 0;
        if (Math.abs(this.roasterEmberMat.emissiveIntensity - targetEmissive) > 0.01) {
          this.roasterEmberMat.emissiveIntensity = targetEmissive;
        }
        this.roasterTrayCashewsGroup.visible = gameState.roasterReadyCount > 0;
      }
    }

    if (this.dongarMandiCartGroup) {
      const wantCart = gameState.dongarCompleted;
      if (this.dongarMandiCartGroup.visible !== wantCart) {
        this.dongarMandiCartGroup.visible = wantCart;
        this.requestShadowUpdate();
      }
    }

    // Tree wobble animation
    let anyTreeShaking = false;
    for (const tree of this.trees) {
      if (tree.shakeTimer > 0) {
        anyTreeShaking = true;
        tree.shakeTimer = Math.max(0, tree.shakeTimer - dt);
        const damp = tree.shakeTimer / 0.65;
        const osc = Math.sin(tree.shakeTimer * 36) * 0.075 * damp;
        tree.canopyGroup.rotation.z = osc;
        tree.canopyGroup.rotation.x = Math.cos(tree.shakeTimer * 28) * 0.045 * damp;
      } else if (tree.canopyGroup.rotation.z !== 0 || tree.canopyGroup.rotation.x !== 0) {
        tree.canopyGroup.rotation.z = 0;
        tree.canopyGroup.rotation.x = 0;
        anyTreeShaking = true;
      }
    }
    if (anyTreeShaking) {
      this.requestShadowUpdate();
    }

    if (this.currentZone.scalePanGroup) {
      this.currentZone.scalePanGroup.rotation.z = Math.sin(t * 1.1) * 0.035;
    }

    // Upper Terrace Gate & Village Trail Signpost in Courtyard
    if (this.courtyardTravelSignGroup) {
      this.courtyardTravelSignGroup.visible = gameState.upperTerraceUnlocked;
    }
    if (this.activeZone === 'courtyard') {
      const targetGateAngle = gameState.upperTerraceUnlocked ? -Math.PI * 0.48 : 0;
      const prevGateY = this.terraceBarPivot.rotation.y;
      this.terraceBarPivot.rotation.y = THREE.MathUtils.lerp(
        prevGateY,
        targetGateAngle,
        Math.min(1, dt * 5)
      );
      if (Math.abs(this.terraceBarPivot.rotation.y - prevGateY) > 0.001) {
        this.requestShadowUpdate();
      }
    }

    // Physical growing mound in Verandah / Field Drop-Off Crate
    const crateSig = `${this.activeZone}_${gameState.crateWetCount}_${gameState.crateWildWetCount}`;
    if (crateSig !== this.lastCrateVisualSig) {
      this.lastCrateVisualSig = crateSig;
      this.rebuildCrateMound(gameState.crateWetCount, gameState.crateWildWetCount);
    }

    // Sun-Drying Angan Mat: visible spread + wet-to-dried color transition + floating progress sprite
    const dryBucket = Math.round(gameState.matDryProgress * 12);
    const matKey = `${this.activeZone}_${gameState.hasDryingMat}_${gameState.matDryingCount}_${gameState.matWildDryingCount}_${gameState.matDriedCount}_${gameState.matWildDriedCount}_${dryBucket}`;
    if (matKey !== this.lastMatVisualKey) {
      this.lastMatVisualKey = matKey;
      if (this.currentZone.matRolledMesh && this.currentZone.matUnrolledGroup) {
        this.currentZone.matRolledMesh.visible = !gameState.hasDryingMat;
        this.currentZone.matUnrolledGroup.visible = gameState.hasDryingMat;
      }
      if (gameState.hasDryingMat) {
        this.rebuildMatSpread(gameState);
      }
    }

    this.updateMatSprite(gameState);

    // Update world-space tutorial waypoint beacon (Homestead Courtyard only)
    if (this.activeZone === 'courtyard' && !gameState.tutorialCompleted) {
      if (gameState.tutorialStep === 1) {
        this.tutorialMarkerGroup.visible = true;
        this.tutorialMarkerGroup.position.set(
          this.cratePos.x,
          1.45 + Math.sin(t * 3.4) * 0.14,
          this.cratePos.z
        );
      } else if (gameState.tutorialStep === 2) {
        this.tutorialMarkerGroup.visible = true;
        this.tutorialMarkerGroup.position.set(
          this.scalePos.x,
          3.95 + Math.sin(t * 3.4) * 0.14,
          this.scalePos.z
        );
      } else if (
        gameState.tutorialStep === 3 ||
        (gameState.tutorialStep === 4 && gameState.balance >= 220)
      ) {
        this.tutorialMarkerGroup.visible = true;
        this.tutorialMarkerGroup.position.set(
          this.workbenchPos.x,
          1.75 + Math.sin(t * 3.4) * 0.14,
          this.workbenchPos.z
        );
      } else {
        this.tutorialMarkerGroup.visible = false;
      }
      this.tutorialMarkerGroup.rotation.y = t * 1.8;
    } else {
      this.tutorialMarkerGroup.visible = false;
    }
  }

  private rebuildCrateMound(wetCount: number, wildWetCount: number): void {
    const mesh = this.currentZone.crateInstancedMesh;
    if (!mesh) return;

    const visualCount = Math.min(54, Math.max(0, wetCount));
    mesh.count = visualCount;
    if (visualCount <= 0) return;

    const wildRatio = wildWetCount / Math.max(1, wetCount);
    const wildVisual = Math.round(visualCount * wildRatio);
    const stdYellow = new THREE.Color(0xf2b705);
    const stdRed = new THREE.Color(0xd94826);
    const wildGold = new THREE.Color(0xe89b1e);
    const wildCrimson = new THREE.Color(0xc92a1d);

    const moundPeak = Math.min(0.42, 0.05 + wetCount * 0.007);

    for (let i = 0; i < visualCount; i++) {
      const frac = i / Math.max(1, visualCount - 1);
      const u = Math.sin(i * 12.9898) * 0.5;
      const v = Math.cos(i * 78.233) * 0.5;
      const taper = 1 - frac * 0.45;
      const rx = u * 0.96 * taper;
      const rz = v * 0.74 * taper;
      const centerLift = (1 - Math.hypot(rx / 0.52, rz / 0.42) * 0.55) * moundPeak;
      const ry = Math.max(0.03, centerLift + frac * 0.14);

      const isWild = i < wildVisual;
      const s = isWild ? 1.18 : 1.0;
      this.scratchDummy.position.set(rx, ry, rz);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1.12 * s, 0.78 * s, 0.92 * s);
      this.scratchDummy.updateMatrix();
      mesh.setMatrixAt(i, this.scratchDummy.matrix);
      mesh.setColorAt(
        i,
        isWild ? (i % 2 === 0 ? wildGold : wildCrimson) : i % 2 === 0 ? stdYellow : stdRed
      );
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private rebuildMatSpread(gameState: GameState): void {
    const mesh = this.currentZone.matInstancedMesh;
    const mat = this.currentZone.matInstancedMat;
    if (!mesh || !mat) return;

    const total = Math.min(48, Math.max(0, gameState.matDryingCount + gameState.matDriedCount));
    mesh.count = total;
    if (total <= 0) return;

    const p = gameState.matDryingCount > 0 ? gameState.matDryProgress : 1;
    this.scratchColorB.lerpColors(this.matWetColor, this.matDriedColor, p);
    this.scratchColorA.lerpColors(this.matWildWetColor, this.matWildDriedColor, p);
    mat.roughness = THREE.MathUtils.lerp(0.32, 0.9, p);

    const totalAll = Math.max(1, gameState.matDryingCount + gameState.matDriedCount);
    const dryingVisual = Math.round(total * (gameState.matDryingCount / totalAll));
    const wildDryingVisual = Math.round(
      dryingVisual * (gameState.matWildDryingCount / Math.max(1, gameState.matDryingCount))
    );
    const driedVisual = total - dryingVisual;
    const wildDriedVisual = Math.round(
      driedVisual * (gameState.matWildDriedCount / Math.max(1, gameState.matDriedCount))
    );

    for (let i = 0; i < total; i++) {
      const isDryingPiece = i < dryingVisual;
      const isWildPiece = isDryingPiece
        ? i < wildDryingVisual
        : i - dryingVisual < wildDriedVisual;
      const rx = Math.sin(i * 19.31) * 1.25;
      const rz = Math.cos(i * 43.17) * 0.85;
      const s = isWildPiece ? 1.18 : 1.0;
      this.scratchDummy.position.set(rx, 0.035, rz);
      this.scratchDummy.rotation.set(0, i * 0.9, 0);
      this.scratchDummy.scale.set(1.18 * s, 0.65 * s, 0.88 * s);
      this.scratchDummy.updateMatrix();
      mesh.setMatrixAt(i, this.scratchDummy.matrix);
      mesh.setColorAt(
        i,
        isDryingPiece
          ? isWildPiece
            ? this.scratchColorA
            : this.scratchColorB
          : isWildPiece
            ? this.matWildDriedColor
            : this.matDriedColor
      );
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }

  private updateMatSprite(gameState: GameState): void {
    const sprite = this.currentZone.matProgressSprite;
    const canvas = this.currentZone.matProgressCanvas;
    const tex = this.currentZone.matProgressTex;
    if (!sprite || !canvas || !tex) return;

    if (!gameState.hasDryingMat || (gameState.matDryingCount === 0 && gameState.matDriedCount === 0)) {
      sprite.visible = false;
      return;
    }

    const key =
      gameState.matDryingCount > 0
        ? `${this.activeZone}_dry_${gameState.matDryRemainingSeconds}_${gameState.matDryingCount}`
        : `${this.activeZone}_done_${gameState.matDriedCount}`;
    if (key === this.lastMatSpriteKey) return;
    this.lastMatSpriteKey = key;

    sprite.visible = true;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 72);

    ctx.fillStyle = 'rgba(18, 13, 10, 0.78)';
    ctx.beginPath();
    ctx.roundRect(12, 8, 232, 56, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 180, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = 'bold 21px Inter, Segoe UI, sans-serif';
    if (gameState.matDryingCount > 0) {
      ctx.fillStyle = '#f7e7ce';
      ctx.fillText(`Sun-Drying · ${gameState.matDryRemainingSeconds}s`, 128, 31);

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(28, 44, 200, 9);
      ctx.fillStyle = '#f2b705';
      ctx.fillRect(28, 44, Math.max(8, 200 * gameState.matDryProgress), 9);
    } else {
      ctx.fillStyle = '#b9e37c';
      ctx.fillText(`${gameState.matDriedCount} Sun-Dried Ready!`, 128, 42);
    }
    tex.needsUpdate = true;
  }

  private updateDaylight(p: number): void {
    const sunAngle = THREE.MathUtils.lerp(0.32, Math.PI - 0.14, p);
    this.scratchSunDir
      .set(Math.cos(sunAngle), Math.sin(sunAngle) * 0.82 + 0.1, -0.38)
      .normalize();

    this.sunLight.position
      .copy(this.currentZone.shadowCenter)
      .addScaledVector(this.scratchSunDir, 54);
    this.skyMat.uniforms.uSunDir.value.copy(this.scratchSunDir);

    // Morning -> Afternoon -> Deep Konkan Tangerine-Violet Sunset
    if (p < 0.45) {
      const t = p / 0.45;
      this.scratchTopCol.lerpColors(this.dlMorningTop, this.dlNoonTop, t);
      this.scratchHorizCol.lerpColors(this.dlMorningHoriz, this.dlNoonHoriz, t);
      this.scratchFogCol.lerpColors(this.dlMorningFog, this.dlNoonFog, t);
      this.scratchSunCol.lerpColors(this.dlMorningSun, this.dlNoonSun, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.2, 2.6, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.95, 1.05, t);
    } else {
      const t = (p - 0.45) / 0.55;
      this.scratchTopCol.lerpColors(this.dlNoonTop, this.dlSunsetTop, t);
      this.scratchHorizCol.lerpColors(this.dlNoonHoriz, this.dlSunsetHoriz, t);
      this.scratchFogCol.lerpColors(this.dlNoonFog, this.dlSunsetFog, t);
      this.scratchSunCol.lerpColors(this.dlNoonSun, this.dlSunsetSun, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(2.6, 1.65, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(1.05, 0.72, t);
    }

    this.skyMat.uniforms.uTopColor.value.copy(this.scratchTopCol);
    this.skyMat.uniforms.uHorizonColor.value.copy(this.scratchHorizCol);
    this.skyMat.uniforms.uSunColor.value.copy(this.scratchSunCol);
    this.sunLight.color.copy(this.scratchSunCol);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scratchFogCol);
      if (this.activeZone === 'dongar') {
        this.scene.fog.density =
          p > 0.72 ? THREE.MathUtils.lerp(0.0056, 0.0092, (p - 0.72) / 0.28) : 0.0056;
      } else {
        this.scene.fog.density =
          p > 0.72 ? THREE.MathUtils.lerp(0.008, 0.0125, (p - 0.72) / 0.28) : 0.008;
      }
    }

    // Warm lantern glow illuminates active zone stations & Kanta scale toward sunset
    const lanternAmt = THREE.MathUtils.smoothstep(p, 0.65, 0.96);
    const intensity = lanternAmt * 3.1;
    const vis = intensity > 0.001;
    for (const light of this.currentZone.lanternLights) {
      light.intensity = intensity;
      if (light.visible !== vis) light.visible = vis;
    }
  }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEMO_GOAL_RUPEES, GameState, GraphicsQuality } from '../game/GameState';

export type InteractableType = 'crate' | 'shop' | 'mat' | 'scale' | 'terrace_gate';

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

export class OrchardScene {
  public readonly scene: THREE.Scene;
  public readonly trees: CashewTree[] = [];
  public readonly interactables: THREE.Object3D[] = [];
  public readonly treeCanopyTargets: THREE.Object3D[] = [];
  public readonly treeCanopyEntries: TreeCanopyEntry[] = [];
  public readonly occluders: THREE.Object3D[] = [];
  public readonly occluderEntries: OccluderEntry[] = [];
  public readonly circleColliders: ColliderCircle[] = [];
  public readonly boxColliders: ColliderBox[] = [];
  public readonly terraceBarCollider: ColliderBox = {
    minX: -1.7,
    maxX: 1.7,
    minZ: -26.0,
    maxZ: -25.6
  };

  public readonly workbenchPos = new THREE.Vector3(0.2, 0, 15.6);
  public readonly cratePos = new THREE.Vector3(-4.2, 0, 15.2);
  public readonly matPos = new THREE.Vector3(5.2, 0, 14.3);
  public readonly scalePos = new THREE.Vector3(10.8, 0, 16.5);
  public readonly terraceGatePos = new THREE.Vector3(0, 0, -25.8);

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private skyMat!: THREE.ShaderMaterial;
  private verandahLanternLight!: THREE.PointLight;
  private scaleLanternLight!: THREE.PointLight;

  private dustMotes!: THREE.Points;
  private readonly dustTimeUniform = { value: 0 };
  private leafInst!: THREE.InstancedMesh;
  private grassInst!: THREE.InstancedMesh;
  private totalLeafCount = 0;
  private totalGrassCount = 0;
  private palmSways: PalmSway[] = [];
  private readonly interiorBoulderSpots: THREE.Vector3[] = [];
  private seaMesh!: THREE.Mesh;
  private seaTex!: THREE.CanvasTexture;
  private shadowUpdater?: () => void;
  private shadowThrottleTimer = 0;
  private readonly lastShadowSunDir = new THREE.Vector3();
  private prevShadowEnabled: boolean | null = null;
  private prevShadowType: THREE.ShadowMapType | null = null;

  private cratePileGroup!: THREE.Group;
  private crateInstancedMesh!: THREE.InstancedMesh;
  private matRolledMesh!: THREE.Mesh;
  private matUnrolledGroup!: THREE.Group;
  private matCashewsGroup!: THREE.Group;
  private matInstancedMesh!: THREE.InstancedMesh;
  private matInstancedMat!: THREE.MeshStandardMaterial;
  private matProgressSprite!: THREE.Sprite;
  private matProgressCanvas!: HTMLCanvasElement;
  private matProgressTex!: THREE.CanvasTexture;
  private scalePanGroup!: THREE.Group;
  private terraceBarPivot!: THREE.Group;
  private tutorialMarkerGroup!: THREE.Group;

  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchSunDir = new THREE.Vector3();
  private readonly scratchColorA = new THREE.Color();
  private readonly scratchColorB = new THREE.Color();
  private readonly scratchTopCol = new THREE.Color();
  private readonly scratchHorizCol = new THREE.Color();
  private readonly scratchFogCol = new THREE.Color();
  private readonly scratchSunCol = new THREE.Color();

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

  private lastCrateVisualCount = -1;
  private lastMatVisualKey = '';
  private lastMatSpriteKey = '';

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xf0d5ae, 0.0085);

    this.setupLightingAndSky();
    this.buildTerrainAndPanorama();
    this.buildBoundaryWalls();
    this.buildVerandahAndCourtyard();
    this.buildUpperTerraceGate();
    this.buildTrees();
    this.buildInstancedDryLeavesAndGrass();
    this.buildDustMotes();
    this.updateDaylight(0);
    this.lastShadowSunDir.copy(this.scratchSunDir);
  }

  public setShadowUpdater(fn: () => void): void {
    this.shadowUpdater = fn;
  }

  public requestShadowUpdate(): void {
    this.shadowUpdater?.();
  }

  public applyQuality(quality: GraphicsQuality, renderer: THREE.WebGLRenderer): void {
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

    const isLow = quality === 'low';
    this.dustMotes.visible = !isLow;
    if (this.grassInst) {
      this.grassInst.count = isLow
        ? Math.ceil(this.totalGrassCount * 0.5)
        : this.totalGrassCount;
    }
    if (this.leafInst) {
      this.leafInst.count = isLow
        ? Math.ceil(this.totalLeafCount * 0.5)
        : this.totalLeafCount;
    }

    this.requestShadowUpdate();
  }

  /**
   * Level playable orchard ground (z in [-26, 21], x in [-26, 26]) with subtle
   * micro-undulation so cashew physics & raycasting stay rock-solid.
   */
  public getTerrainHeight(x: number, z: number): number {
    const flatCourtyard = THREE.MathUtils.smoothstep(z, 12.0, 6.5);
    const subtleWave =
      (Math.sin(x * 0.12) * Math.cos(z * 0.13) * 0.14 +
        Math.sin(x * 0.06 + 1.0) * 0.08) *
      flatCourtyard;
    return Math.max(0, subtleWave);
  }

  /**
   * Resolves a ground placement position clear of laterite walls, tree trunks,
   * the verandah plinth, the 4-walled house AABB, and courtyard stations.
   */
  public resolveClearGroundPosition(nx: number, nz: number, radius: number): THREE.Vector3 {
    let x = THREE.MathUtils.clamp(nx, -25.1 + radius, 25.1 - radius);
    let z = THREE.MathUtils.clamp(nz, -25.9 + radius, 20.7 - radius);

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

      for (const b of this.boxColliders) {
        const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
        const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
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
            // Inside box AABB: push toward nearest exterior edge (prefer north/orchard side)
            const distTop = Math.abs(z - b.minZ);
            const distLeft = Math.abs(x - b.minX);
            const distRight = Math.abs(b.maxX - x);
            if (distTop <= distLeft && distTop <= distRight) {
              z = b.minZ - radius;
            } else if (distLeft <= distRight) {
              x = b.minX - radius;
            } else {
              x = b.maxX + radius;
            }
          }
        }
      }

      x = THREE.MathUtils.clamp(x, -25.1 + radius, 25.1 - radius);
      z = THREE.MathUtils.clamp(z, -25.9 + radius, 20.7 - radius);
    }

    return new THREE.Vector3(x, this.getTerrainHeight(x, z), z);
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
    this.scene.add(ground);

    // Courtyard pad in front of verandah
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.06, 9.2),
      new THREE.MeshStandardMaterial({ color: 0x944830, roughness: 0.88 })
    );
    court.position.set(2.5, 0.01, 16.5);
    court.receiveShadow = true;
    this.scene.add(court);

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
    this.scene.add(extMesh);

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
    this.scene.add(this.seaMesh);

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
    this.scene.add(foamPlane);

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
      this.palmSways.push({ crown, phase: seed * 1.1, speed: 0.85 + (seed % 3) * 0.18 });
      this.scene.add(crown);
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
      this.scene.add(new THREE.Mesh(mergedTrunks, palmTrunkMat));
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
      this.scene.add(trunkInst);
    }

    const puffUnitGeo = new THREE.DodecahedronGeometry(1.0, 0);
    extCanopyMatrices.forEach((matrices, matIdx) => {
      if (matrices.length === 0) return;
      const inst = new THREE.InstancedMesh(puffUnitGeo, canopyMats[matIdx], matrices.length);
      matrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
      inst.instanceMatrix.needsUpdate = true;
      this.scene.add(inst);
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
      this.scene.add(pathMesh);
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
      if (mGeo) this.scene.add(new THREE.Mesh(mGeo, mat));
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
      this.scene.add(rocks);
    }
    const mergedShrubA = this.mergeBakedGeometries(shrubAGeos);
    if (mergedShrubA) this.scene.add(new THREE.Mesh(mergedShrubA, shrubMatA));
    const mergedShrubB = this.mergeBakedGeometries(shrubBGeos);
    if (mergedShrubB) this.scene.add(new THREE.Mesh(mergedShrubB, shrubMatB));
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
      this.scene.add(m);
    }
    const mergedBlockA = this.mergeBakedGeometries(blockAGeos);
    if (mergedBlockA) {
      const m = new THREE.Mesh(mergedBlockA, blockMatA);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    }
    const mergedBlockB = this.mergeBakedGeometries(blockBGeos);
    if (mergedBlockB) {
      const m = new THREE.Mesh(mergedBlockB, blockMatB);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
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

    this.scene.add(gate);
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

    this.scene.add(houseGroup);
    // Solid AABB collision covering all 4 walls and verandah plinth
    this.boxColliders.push({ minX: -8.9, maxX: 4.5, minZ: 16.3, maxZ: 25.6 });
    // Tight collider for the firewood stack tucked against the west side wall
    this.boxColliders.push({ minX: -9.35, maxX: -8.75, minZ: 19.35, maxZ: 20.75 });

    // Courtyard homestead details: Tulsi Vrindavan, subtle worn footpath & perimeter laterite boulders
    this.buildTulsiVrindavan(wallMat, skirtingMat);
    this.buildCourtyardFootpath();
    this.buildInteriorLateriteBoulders();

    // 1. Harvest Drop-Off Crate with physical growing mound
    const crateGroup = new THREE.Group();
    crateGroup.position.copy(this.cratePos);
    const crateBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 1.05), woodMat);
    crateBox.position.y = 0.36;
    crateBox.castShadow = true;
    crateBox.receiveShadow = true;
    crateBox.userData.interactable = 'crate' satisfies InteractableType;
    crateGroup.add(crateBox);

    const rimMat = new THREE.MeshStandardMaterial({ color: 0x734a2b, roughness: 0.78 });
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

    this.cratePileGroup = new THREE.Group();
    this.cratePileGroup.position.y = 0.72;
    crateGroup.add(this.cratePileGroup);

    const crateCashewGeo = new THREE.SphereGeometry(0.088, 6, 5);
    const crateCashewMat = new THREE.MeshStandardMaterial({ roughness: 0.48 });
    this.crateInstancedMesh = new THREE.InstancedMesh(crateCashewGeo, crateCashewMat, 54);
    const crateYellow = new THREE.Color(0xf2b705);
    const crateRed = new THREE.Color(0xd94826);
    for (let i = 0; i < 54; i++) {
      this.crateInstancedMesh.setColorAt(i, i % 2 === 0 ? crateYellow : crateRed);
    }
    if (this.crateInstancedMesh.instanceColor) {
      this.crateInstancedMesh.instanceColor.needsUpdate = true;
    }
    this.crateInstancedMesh.count = 0;
    this.crateInstancedMesh.frustumCulled = false;
    this.cratePileGroup.add(this.crateInstancedMesh);

    this.scene.add(crateGroup);
    this.interactables.push(crateBox, innerDark, rim);
    this.boxColliders.push({ minX: -4.95, maxX: -3.45, minZ: 14.6, maxZ: 15.8 });

    // 2. Workbench / Shop Table + Lantern PointLight
    const benchGroup = new THREE.Group();
    benchGroup.position.copy(this.workbenchPos);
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
        this.interactables.push(leg);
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

    this.verandahLanternLight = new THREE.PointLight(0xff9f40, 0, 12, 1.7);
    this.verandahLanternLight.position.set(0.68, 1.4, -0.15);
    benchGroup.add(this.verandahLanternLight);

    this.scene.add(benchGroup);
    this.interactables.push(benchTop, samplePole, lantern);
    this.boxColliders.push({ minX: -0.9, maxX: 1.3, minZ: 15.0, maxZ: 16.2 });

    // 3. Sun-Drying Courtyard Mat (Angan) + World-Space Progress Sprite
    const matGroup = new THREE.Group();
    matGroup.position.copy(this.matPos);

    const anganBorder = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 2.5),
      new THREE.MeshStandardMaterial({ color: 0x7b3b27, roughness: 0.94 })
    );
    anganBorder.position.y = 0.02;
    anganBorder.receiveShadow = true;
    anganBorder.userData.interactable = 'mat' satisfies InteractableType;
    matGroup.add(anganBorder);

    this.matRolledMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xb58b4f, roughness: 0.85 })
    );
    this.matRolledMesh.rotation.x = Math.PI / 2;
    this.matRolledMesh.position.set(1.2, 0.18, 0);
    this.matRolledMesh.castShadow = true;
    this.matRolledMesh.userData.interactable = 'mat' satisfies InteractableType;
    matGroup.add(this.matRolledMesh);

    this.matUnrolledGroup = new THREE.Group();
    const wovenMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.15, 0.035, 2.25),
      new THREE.MeshStandardMaterial({ map: this.createWovenMatTexture(), roughness: 0.88 })
    );
    wovenMesh.position.y = 0.05;
    wovenMesh.receiveShadow = true;
    wovenMesh.userData.interactable = 'mat' satisfies InteractableType;
    this.matUnrolledGroup.add(wovenMesh);

    this.matCashewsGroup = new THREE.Group();
    this.matCashewsGroup.position.y = 0.08;
    this.matUnrolledGroup.add(this.matCashewsGroup);

    const matCashewGeo = new THREE.SphereGeometry(0.082, 6, 5);
    this.matInstancedMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.03 });
    this.matInstancedMesh = new THREE.InstancedMesh(matCashewGeo, this.matInstancedMat, 48);
    this.matInstancedMesh.count = 0;
    this.matInstancedMesh.frustumCulled = false;
    this.matCashewsGroup.add(this.matInstancedMesh);

    // Floating world-space drying progress sprite
    this.matProgressCanvas = document.createElement('canvas');
    this.matProgressCanvas.width = 256;
    this.matProgressCanvas.height = 72;
    this.matProgressTex = new THREE.CanvasTexture(this.matProgressCanvas);
    this.matProgressTex.colorSpace = THREE.SRGBColorSpace;
    this.matProgressSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.matProgressTex, transparent: true, depthWrite: false })
    );
    this.matProgressSprite.position.set(0, 1.05, 0);
    this.matProgressSprite.scale.set(1.6, 0.45, 1);
    this.matProgressSprite.visible = false;
    this.matUnrolledGroup.add(this.matProgressSprite);

    this.matUnrolledGroup.visible = false;
    matGroup.add(this.matUnrolledGroup);

    this.scene.add(matGroup);
    this.interactables.push(anganBorder, this.matRolledMesh, wovenMesh);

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

    this.scaleLanternLight = new THREE.PointLight(0xff9f40, 0, 12, 1.7);
    this.scaleLanternLight.position.set(0, 2.3, -0.35);
    gateGroup.add(this.scaleLanternLight);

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

    this.scalePanGroup = new THREE.Group();
    this.scalePanGroup.position.set(0, 1.82, 0);
    for (const sx of [-0.46, 0.46]) {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55, 6), ironMat);
      chain.position.set(sx, -0.28, 0);
      chain.userData.interactable = 'scale' satisfies InteractableType;
      this.scalePanGroup.add(chain);
      this.interactables.push(chain);

      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.07, 12), brassMat);
      pan.position.set(sx, -0.56, 0);
      pan.castShadow = true;
      pan.userData.interactable = 'scale' satisfies InteractableType;
      this.scalePanGroup.add(pan);
      this.interactables.push(pan);
    }
    gateGroup.add(this.scalePanGroup);

    this.scene.add(gateGroup);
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
    this.scene.add(this.tutorialMarkerGroup);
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

    this.scene.add(tulsi);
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
      this.scene.add(mesh);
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

      this.circleColliders.push({ x: cx, z: cz, radius: 0.62 });
    });

    const mergedA = this.mergeBakedGeometries(geosA);
    if (mergedA) {
      const m = new THREE.Mesh(mergedA, jambhaMatA);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    }
    const mergedB = this.mergeBakedGeometries(geosB);
    if (mergedB) {
      const m = new THREE.Mesh(mergedB, jambhaMatB);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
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

      this.scene.add(treeGroup);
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
      this.scene.add(stainsMesh);
    }

    const mergedRoots = this.mergeBakedGeometries(allRootGeos);
    if (mergedRoots) {
      const rootsMesh = new THREE.Mesh(mergedRoots, trunkMat);
      rootsMesh.castShadow = false;
      rootsMesh.receiveShadow = true;
      this.scene.add(rootsMesh);
    }

    const mergedTrunks = this.mergeBakedGeometries(allTrunkGeos);
    if (mergedTrunks) {
      const trunksMesh = new THREE.Mesh(mergedTrunks, trunkMat);
      trunksMesh.castShadow = true;
      trunksMesh.receiveShadow = true;
      this.scene.add(trunksMesh);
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
    // 520 scattered low-poly dry cashew leaves clustered beneath canopies
    const leafGeo = new THREE.PlaneGeometry(0.24, 0.14);
    leafGeo.rotateX(-Math.PI / 2);
    const leafMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide
    });
    const leavesPerTree = 32;
    const totalLeaves = this.trees.length * leavesPerTree;
    this.totalLeafCount = totalLeaves;
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
    leafInst.receiveShadow = false;
    this.leafInst = leafInst;

    const palette = [
      new THREE.Color(0xb5863a), // ochre
      new THREE.Color(0x9c5328), // russet
      new THREE.Color(0x6f3b1f), // burnt brown
      new THREE.Color(0xc49b54) // dry tan
    ];
    const dummy = new THREE.Object3D();
    let idx = 0;

    for (const tree of this.trees) {
      for (let i = 0; i < leavesPerTree; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 0.65 + Math.pow(Math.random(), 0.7) * 3.15;
        const lx = tree.position.x + Math.cos(ang) * r;
        const lz = tree.position.z + Math.sin(ang) * r;
        const ly = this.getTerrainHeight(lx, lz) + 0.025 + Math.random() * 0.015;

        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(
          (Math.random() - 0.5) * 0.25,
          Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 0.25
        );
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
    this.scene.add(leafInst);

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

    this.totalGrassCount = grassSpots.length;
    const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassSpots.length);
    this.grassInst = grassInst;
    const tuftColor = new THREE.Color();

    grassSpots.forEach(({ x: gx, z: gz }, i) => {
      dummy.position.set(gx, this.getTerrainHeight(gx, gz), gz);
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
    this.scene.add(grassInst);
  }

  private buildDustMotes(): void {
    const count = 160;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      let mx = 0;
      let mz = 0;
      if (i < Math.floor(count * 0.72) && this.trees.length > 0) {
        // Concentrated under and around sunlit cashew tree canopies
        const tree = this.trees[i % this.trees.length];
        const ang = Math.random() * Math.PI * 2;
        const r = 0.6 + Math.random() * 3.4;
        mx = tree.position.x + Math.cos(ang) * r;
        mz = tree.position.z + Math.sin(ang) * r;
      } else {
        // Warm sunlit courtyard air
        mx = -12 + Math.random() * 26;
        mz = 4 + Math.random() * 14;
      }
      positions[i * 3] = mx;
      positions[i * 3 + 1] = 0.75 + Math.random() * 3.15;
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
           transformed.y = clamp(transformed.y + sin(uTime * 0.7 + aSeed * 1.3) * 0.22, 0.5, 4.2);`
        );
    };
    mat.customProgramCacheKey = () => 'dust_motes_v1';

    this.dustMotes = new THREE.Points(geo, mat);
    this.scene.add(this.dustMotes);
  }

  public triggerTreeShake(treeId: number): CashewTree | null {
    const tree = this.trees[treeId];
    if (!tree) return null;
    tree.shakeTimer = 0.65;
    this.requestShadowUpdate();
    return tree;
  }

  public resetTreeShakes(): void {
    for (const tree of this.trees) {
      tree.shakesLeft = 2;
    }
    this.requestShadowUpdate();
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

    // Sway distant coconut palms & animate Arabian Sea shimmer
    for (const palm of this.palmSways) {
      palm.crown.rotation.z = Math.sin(t * palm.speed + palm.phase) * 0.045;
      palm.crown.rotation.x = Math.cos(t * palm.speed * 0.8 + palm.phase) * 0.03;
    }
    this.seaTex.offset.x = (t * 0.015) % 1;
    this.seaTex.offset.y = Math.sin(t * 0.25) * 0.03;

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

    this.scalePanGroup.rotation.z = Math.sin(t * 1.1) * 0.035;

    // Upper Terrace Gate swings open once unlocked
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

    // Physical growing mound in Verandah Drop-Off Crate
    if (gameState.crateWetCount !== this.lastCrateVisualCount) {
      this.lastCrateVisualCount = gameState.crateWetCount;
      this.rebuildCrateMound(gameState.crateWetCount);
    }

    // Sun-Drying Angan Mat: visible spread + wet-to-dried color transition + floating progress sprite
    const dryBucket = Math.round(gameState.matDryProgress * 12);
    const matKey = `${gameState.hasDryingMat}_${gameState.matDryingCount}_${gameState.matDriedCount}_${dryBucket}`;
    if (matKey !== this.lastMatVisualKey) {
      this.lastMatVisualKey = matKey;
      this.matRolledMesh.visible = !gameState.hasDryingMat;
      this.matUnrolledGroup.visible = gameState.hasDryingMat;
      if (gameState.hasDryingMat) {
        this.rebuildMatSpread(gameState);
      }
    }

    this.updateMatSprite(gameState);

    // Update world-space tutorial waypoint beacon
    if (!gameState.tutorialCompleted) {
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

  private rebuildCrateMound(wetCount: number): void {
    const visualCount = Math.min(54, Math.max(0, wetCount));
    this.crateInstancedMesh.count = visualCount;
    if (visualCount <= 0) return;

    // Mound height scales smoothly with wetCount
    const moundPeak = Math.min(0.42, 0.05 + wetCount * 0.007);

    for (let i = 0; i < visualCount; i++) {
      const frac = i / Math.max(1, visualCount - 1);
      const u = Math.sin(i * 12.9898) * 0.5;
      const v = Math.cos(i * 78.233) * 0.5;
      // Higher items taper inward to form a natural heap
      const taper = 1 - frac * 0.45;
      const rx = u * 0.96 * taper;
      const rz = v * 0.74 * taper;
      const centerLift = (1 - Math.hypot(rx / 0.52, rz / 0.42) * 0.55) * moundPeak;
      const ry = Math.max(0.03, centerLift + frac * 0.14);

      this.scratchDummy.position.set(rx, ry, rz);
      this.scratchDummy.rotation.set(0, 0, 0);
      this.scratchDummy.scale.set(1.12, 0.78, 0.92);
      this.scratchDummy.updateMatrix();
      this.crateInstancedMesh.setMatrixAt(i, this.scratchDummy.matrix);
    }
    this.crateInstancedMesh.instanceMatrix.needsUpdate = true;
  }

  private rebuildMatSpread(gameState: GameState): void {
    const total = Math.min(48, Math.max(0, gameState.matDryingCount + gameState.matDriedCount));
    this.matInstancedMesh.count = total;
    if (total <= 0) return;

    const p = gameState.matDryingCount > 0 ? gameState.matDryProgress : 1;
    this.scratchColorB.lerpColors(this.matWetColor, this.matDriedColor, p);
    this.matInstancedMat.roughness = THREE.MathUtils.lerp(0.32, 0.9, p);

    const dryingRatio =
      gameState.matDryingCount / Math.max(1, gameState.matDryingCount + gameState.matDriedCount);
    const dryingVisual = Math.round(total * dryingRatio);

    for (let i = 0; i < total; i++) {
      const isDryingPiece = i < dryingVisual;
      const rx = Math.sin(i * 19.31) * 1.25;
      const rz = Math.cos(i * 43.17) * 0.85;
      this.scratchDummy.position.set(rx, 0.035, rz);
      this.scratchDummy.rotation.set(0, i * 0.9, 0);
      this.scratchDummy.scale.set(1.18, 0.65, 0.88);
      this.scratchDummy.updateMatrix();
      this.matInstancedMesh.setMatrixAt(i, this.scratchDummy.matrix);
      this.matInstancedMesh.setColorAt(i, isDryingPiece ? this.scratchColorB : this.matDriedColor);
    }
    this.matInstancedMesh.instanceMatrix.needsUpdate = true;
    if (this.matInstancedMesh.instanceColor) {
      this.matInstancedMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateMatSprite(gameState: GameState): void {
    if (!gameState.hasDryingMat || (gameState.matDryingCount === 0 && gameState.matDriedCount === 0)) {
      this.matProgressSprite.visible = false;
      return;
    }

    const key =
      gameState.matDryingCount > 0
        ? `dry_${gameState.matDryRemainingSeconds}_${gameState.matDryingCount}`
        : `done_${gameState.matDriedCount}`;
    if (key === this.lastMatSpriteKey) return;
    this.lastMatSpriteKey = key;

    this.matProgressSprite.visible = true;
    const ctx = this.matProgressCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 72);

    // Translucent dark pill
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
    this.matProgressTex.needsUpdate = true;
  }

  private updateDaylight(p: number): void {
    const sunAngle = THREE.MathUtils.lerp(0.32, Math.PI - 0.14, p);
    this.scratchSunDir
      .set(Math.cos(sunAngle), Math.sin(sunAngle) * 0.82 + 0.1, -0.38)
      .normalize();

    this.sunLight.position.copy(this.scratchSunDir).multiplyScalar(50);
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
      this.scene.fog.density =
        p > 0.72 ? THREE.MathUtils.lerp(0.008, 0.0125, (p - 0.72) / 0.28) : 0.008;
    }

    // Warm lantern glow illuminates verandah and Kanta scale toward sunset
    const lanternAmt = THREE.MathUtils.smoothstep(p, 0.65, 0.96);
    const vIntensity = lanternAmt * 3.2;
    const sIntensity = lanternAmt * 3.0;
    this.verandahLanternLight.intensity = vIntensity;
    this.scaleLanternLight.intensity = sIntensity;
    const vVis = vIntensity > 0.001;
    const sVis = sIntensity > 0.001;
    if (this.verandahLanternLight.visible !== vVis) {
      this.verandahLanternLight.visible = vVis;
    }
    if (this.scaleLanternLight.visible !== sVis) {
      this.scaleLanternLight.visible = sVis;
    }
  }
}

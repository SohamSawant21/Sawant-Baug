import * as THREE from 'three';
import { BucketTier, CashewItem, GameState } from '../game/GameState';
import { OrchardScene } from '../world/OrchardScene';

interface TierSpec {
  height: number;
  rBottom: number;
  rTop: number;
  cashewScale: number;
  cashewCountScale: number;
  yBottom: number;
  yTop: number;
  tossRadius: number;
}

const TIER_SPECS: Record<BucketTier, TierSpec> = {
  paint: {
    height: 0.36,
    rBottom: 0.145,
    rTop: 0.175,
    cashewScale: 0.56,
    cashewCountScale: 15,
    yBottom: 0.055,
    yTop: 0.31,
    tossRadius: 4.5
  },
  woven: {
    height: 0.30,
    rBottom: 0.18,
    rTop: 0.29,
    cashewScale: 0.58,
    cashewCountScale: 60,
    yBottom: 0.055,
    yTop: 0.265,
    tossRadius: 6.5
  },
  jumbo: {
    height: 0.38,
    rBottom: 0.22,
    rTop: 0.36,
    cashewScale: 0.62,
    cashewCountScale: 150,
    yBottom: 0.06,
    yTop: 0.34,
    tossRadius: 8.0
  }
};

const MAX_PILE_INSTANCES = 150;

function createWeaveTexture(baseHex: string, lightHex: string, darkHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const alt = ((x + y) / step) % 2 === 0;
      ctx.fillStyle = alt ? lightHex : darkHex;
      ctx.fillRect(x + 1, y + 2, step - 2, step - 4);
      ctx.fillStyle = 'rgba(55, 32, 12, 0.16)';
      ctx.fillRect(x, y + step - 2, step, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildContainerShellGeometry(
  rBottom: number,
  rTop: number,
  height: number,
  wallThickness: number,
  rimExtra: number,
  segments = 18
): THREE.LatheGeometry {
  const innerBottom = Math.max(0.04, rBottom - wallThickness);
  const innerTop = Math.max(0.05, rTop - wallThickness);
  const rimH = 0.022;
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(rBottom, 0),
    new THREE.Vector2(rTop, height - rimH),
    new THREE.Vector2(rTop + rimExtra, height - rimH * 0.55),
    new THREE.Vector2(rTop + rimExtra, height),
    new THREE.Vector2(innerTop, height),
    new THREE.Vector2(innerBottom, 0.024),
    new THREE.Vector2(0.001, 0.024)
  ];
  return new THREE.LatheGeometry(pts, segments);
}

/**
 * Reusable 3D visual rig for all 3 container tiers + instanced interior cashew pile.
 * Used identically by both the world-placed BucketManager and left-hand ToolViewModel.
 */
export class BucketVisualRig {
  public readonly root = new THREE.Group();

  private readonly paintGroup = new THREE.Group();
  private readonly wovenGroup = new THREE.Group();
  private readonly jumboGroup = new THREE.Group();
  private readonly handlePivot = new THREE.Group();

  private readonly pileMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly yellowColor = new THREE.Color(0xf2b705);
  private readonly redColor = new THREE.Color(0xd94826);
  private readonly wildYellowColor = new THREE.Color(0xe89b1e);
  private readonly wildRedColor = new THREE.Color(0xc92a1d);

  private activeTier: BucketTier = 'paint';
  private handleFoldAlpha = 0;
  private lastPileSignature = '';
  private readonly jumboLeftGripAnchor = new THREE.Vector3(-0.422, 0.433, 0);
  private readonly paintGripAnchor: { position: THREE.Vector3; radius: number };
  private readonly wovenGripAnchor: { position: THREE.Vector3; radius: number };
  private readonly jumboGripAnchor: { position: THREE.Vector3; radius: number };

  constructor(castShadows: boolean) {
    this.buildPaintBucket(castShadows);
    this.buildWovenTopli(castShadows);
    this.buildJumboTopli(castShadows);

    // Compact low-poly cashew apple geometry for interior pile
    const cashewPts = [
      new THREE.Vector2(0.001, -0.055),
      new THREE.Vector2(0.036, -0.05),
      new THREE.Vector2(0.052, -0.022),
      new THREE.Vector2(0.048, 0.015),
      new THREE.Vector2(0.03, 0.045),
      new THREE.Vector2(0.001, 0.058)
    ];
    const cashewGeo = new THREE.LatheGeometry(cashewPts, 8);
    const cashewMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.46,
      metalness: 0.02
    });

    this.pileMesh = new THREE.InstancedMesh(cashewGeo, cashewMat, MAX_PILE_INSTANCES);
    this.pileMesh.count = 0;
    this.pileMesh.castShadow = castShadows;
    this.pileMesh.receiveShadow = castShadows;
    this.pileMesh.frustumCulled = false;
    this.root.add(this.pileMesh);

    this.paintGripAnchor = {
      position: new THREE.Vector3(0, TIER_SPECS.paint.height - 0.036 + 0.2, 0),
      radius: 0.01
    };
    const wovenSpec = TIER_SPECS.woven;
    const wovenAngle = 0.22;
    this.wovenGripAnchor = {
      position: new THREE.Vector3(
        -wovenSpec.rTop * Math.cos(wovenAngle),
        wovenSpec.height - 0.008,
        wovenSpec.rTop * Math.sin(wovenAngle)
      ),
      radius: 0.021
    };
    this.jumboGripAnchor = {
      position: this.jumboLeftGripAnchor.clone(),
      radius: 0.014
    };

    this.setTier('paint');
  }

  private buildPaintBucket(castShadows: boolean): void {
    const spec = TIER_SPECS.paint;
    const plasticMat = new THREE.MeshStandardMaterial({
      color: 0xeae4d3,
      roughness: 0.56,
      metalness: 0.04
    });
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0xc2583a,
      roughness: 0.66,
      metalness: 0.02
    });
    const innerShadowMat = new THREE.MeshStandardMaterial({
      color: 0xc9c1ae,
      roughness: 0.78
    });
    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x9aa2aa,
      metalness: 0.82,
      roughness: 0.25
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x453b34,
      roughness: 0.75
    });

    const shell = new THREE.Mesh(
      buildContainerShellGeometry(spec.rBottom, spec.rTop, spec.height, 0.01, 0.012, 16),
      plasticMat
    );
    shell.castShadow = castShadows;
    shell.receiveShadow = true;
    this.paintGroup.add(shell);

    // Subtle darker bottom disc inside for depth
    const innerFloor = new THREE.Mesh(new THREE.CircleGeometry(spec.rBottom - 0.012, 16), innerShadowMat);
    innerFloor.rotation.x = -Math.PI / 2;
    innerFloor.position.y = 0.026;
    innerFloor.receiveShadow = true;
    this.paintGroup.add(innerFloor);

    // Muted terracotta label band
    const labelGeo = new THREE.CylinderGeometry(0.165, 0.155, 0.105, 16, 1, true);
    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.position.y = 0.175;
    this.paintGroup.add(labelMesh);

    // Thin cream accent pinstripe on label
    const stripeGeo = new THREE.CylinderGeometry(0.1665, 0.1645, 0.016, 16, 1, true);
    const stripeMesh = new THREE.Mesh(stripeGeo, plasticMat);
    stripeMesh.position.y = 0.21;
    this.paintGroup.add(stripeMesh);

    // Side lugs + pivoting metallic wire handle
    for (const sx of [-1, 1]) {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.024), plasticMat);
      lug.position.set(sx * (spec.rTop + 0.008), spec.height - 0.036, 0);
      this.paintGroup.add(lug);
    }

    this.handlePivot.position.set(0, spec.height - 0.036, 0);
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-spec.rTop - 0.01, 0, 0),
      new THREE.Vector3(-spec.rTop * 0.92, 0.13, 0),
      new THREE.Vector3(0, 0.2, 0),
      new THREE.Vector3(spec.rTop * 0.92, 0.13, 0),
      new THREE.Vector3(spec.rTop + 0.01, 0, 0)
    ]);
    const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 16, 0.0045, 6, false), wireMat);
    wireMesh.castShadow = castShadows;
    this.handlePivot.add(wireMesh);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.075, 8), gripMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0, 0.2, 0);
    this.handlePivot.add(grip);

    this.paintGroup.add(this.handlePivot);
    this.root.add(this.paintGroup);
  }

  private buildWovenTopli(castShadows: boolean): void {
    const spec = TIER_SPECS.woven;
    const weaveTex = createWeaveTexture('#C89B54', '#D7AC65', '#B0823E');
    const basketMat = new THREE.MeshStandardMaterial({
      map: weaveTex,
      roughness: 0.88,
      metalness: 0.02
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xa67635,
      roughness: 0.84
    });

    const shell = new THREE.Mesh(
      buildContainerShellGeometry(spec.rBottom, spec.rTop, spec.height, 0.016, 0.01, 20),
      basketMat
    );
    shell.castShadow = castShadows;
    shell.receiveShadow = true;
    this.wovenGroup.add(shell);

    // Thick braided rim
    const rim = new THREE.Mesh(new THREE.TorusGeometry(spec.rTop, 0.021, 7, 22), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = spec.height - 0.008;
    rim.castShadow = castShadows;
    this.wovenGroup.add(rim);

    // Subtle exterior bamboo ribs
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.014, spec.height * 0.92, 0.012), rimMat);
      const midR = (spec.rBottom + spec.rTop) * 0.5 + 0.003;
      rib.position.set(Math.cos(ang) * midR, spec.height * 0.48, Math.sin(ang) * midR);
      rib.rotation.y = -ang;
      rib.rotation.z = -0.34;
      this.wovenGroup.add(rib);
    }

    this.root.add(this.wovenGroup);
  }

  private buildJumboTopli(castShadows: boolean): void {
    const spec = TIER_SPECS.jumbo;
    const weaveTex = createWeaveTexture('#B5823B', '#C7944C', '#97692A');
    const caneMat = new THREE.MeshStandardMaterial({
      map: weaveTex,
      roughness: 0.86,
      metalness: 0.02
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x8a5b24,
      roughness: 0.82
    });

    const shell = new THREE.Mesh(
      buildContainerShellGeometry(spec.rBottom, spec.rTop, spec.height, 0.02, 0.012, 22),
      caneMat
    );
    shell.castShadow = castShadows;
    shell.receiveShadow = true;
    this.jumboGroup.add(shell);

    // Thick reinforced braided rim
    const rim = new THREE.Mesh(new THREE.TorusGeometry(spec.rTop, 0.026, 8, 24), bandMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = spec.height - 0.01;
    rim.castShadow = castShadows;
    this.jumboGroup.add(rim);

    // Reinforced mid-cane bands
    for (const frac of [0.38, 0.72]) {
      const bandR = THREE.MathUtils.lerp(spec.rBottom, spec.rTop, frac) + 0.005;
      const band = new THREE.Mesh(new THREE.TorusGeometry(bandR, 0.011, 6, 22), bandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = spec.height * frac;
      this.jumboGroup.add(band);
    }

    // Twin side-grip handles
    for (const sx of [-1, 1]) {
      const gripCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (spec.rTop - 0.01), spec.height - 0.02, -0.075),
        new THREE.Vector3(sx * (spec.rTop + 0.055), spec.height + 0.045, -0.04),
        new THREE.Vector3(sx * (spec.rTop + 0.055), spec.height + 0.045, 0.04),
        new THREE.Vector3(sx * (spec.rTop - 0.01), spec.height - 0.02, 0.075)
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 12, 0.014, 6, false), bandMat);
      handle.castShadow = castShadows;
      this.jumboGroup.add(handle);
      if (sx === -1) {
        this.jumboLeftGripAnchor.copy(gripCurve.getPoint(0.5));
      }
    }

    this.root.add(this.jumboGroup);
  }

  public setTier(tier: BucketTier): void {
    this.activeTier = tier;
    this.paintGroup.visible = tier === 'paint';
    this.wovenGroup.visible = tier === 'woven';
    this.jumboGroup.visible = tier === 'jumbo';
  }

  public getRimHeight(tier: BucketTier): number {
    return TIER_SPECS[tier].height;
  }

  /**
   * Returns the unscaled local grip position & bar/rim tube radius in BucketVisualRig.root space
   * for attaching the player's left hand cleanly to each container tier.
   */
  public getCarryGripAnchor(tier: BucketTier): { position: THREE.Vector3; radius: number } {
    if (tier === 'paint') return this.paintGripAnchor;
    if (tier === 'woven') return this.wovenGripAnchor;
    return this.jumboGripAnchor;
  }

  public setHandleFold(alpha: number): void {
    this.handleFoldAlpha = THREE.MathUtils.clamp(alpha, 0, 1);
    // Fold neatly forward onto rim when placed on ground
    this.handlePivot.rotation.x = this.handleFoldAlpha * 1.48;
  }

  public updateHandleFoldTowards(targetFold: number, dt: number): void {
    const next = THREE.MathUtils.lerp(this.handleFoldAlpha, targetFold, Math.min(1, dt * 14));
    this.setHandleFold(next);
  }

  public syncCashewPile(tier: BucketTier, count: number, items: CashewItem[]): void {
    if (this.activeTier !== tier) {
      this.setTier(tier);
      this.lastPileSignature = '';
    }

    const clampedCount = Math.min(MAX_PILE_INSTANCES, Math.max(0, count));
    let wildCount = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i].isHeirloom) wildCount++;
    }
    const last = items.length > 0 ? items[items.length - 1] : null;
    const colorTail = last ? `${last.colorType[0]}${last.isHeirloom ? 'w' : 's'}` : 'n';
    const sig = `${tier}_${clampedCount}_${items.length}_${wildCount}_${colorTail}`;
    if (sig === this.lastPileSignature) return;
    this.lastPileSignature = sig;

    this.pileMesh.count = clampedCount;
    if (clampedCount === 0) return;

    const spec = TIER_SPECS[tier];
    const cap = spec.cashewCountScale;

    for (let i = 0; i < clampedCount; i++) {
      const frac = (i + 0.5) / cap;
      const layerY = THREE.MathUtils.lerp(spec.yBottom, spec.yTop, Math.pow(frac, 0.82));
      const heightT = THREE.MathUtils.clamp((layerY - spec.yBottom) / (spec.yTop - spec.yBottom), 0, 1);
      const innerR = THREE.MathUtils.lerp(spec.rBottom - 0.045, spec.rTop - 0.055, heightT);

      const angle = i * 2.3999632 + (i % 5) * 0.18;
      const radialFrac = 0.2 + 0.76 * Math.sqrt(((i * 0.6180339) % 1));
      const r = innerR * radialFrac;

      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      // Slight central crown when mound builds up
      const crown = (1 - radialFrac) * 0.025 * Math.min(1, clampedCount / (cap * 0.4));

      const item = items[i];
      const isWild = item?.isHeirloom ?? false;
      const colType = item?.colorType ?? (i % 2 === 0 ? 'yellow' : 'red');

      this.dummy.position.set(x, layerY + crown, z);
      this.dummy.rotation.set(
        0.55 + Math.sin(i * 3.1) * 0.7,
        i * 1.45,
        Math.cos(i * 2.2) * 0.55
      );
      this.dummy.scale.setScalar(spec.cashewScale * (isWild ? 1.15 : 1.0));
      this.dummy.updateMatrix();
      this.pileMesh.setMatrixAt(i, this.dummy.matrix);

      this.pileMesh.setColorAt(
        i,
        isWild
          ? colType === 'yellow'
            ? this.wildYellowColor
            : this.wildRedColor
          : colType === 'yellow'
            ? this.yellowColor
            : this.redColor
      );
    }

    this.pileMesh.instanceMatrix.needsUpdate = true;
    if (this.pileMesh.instanceColor) {
      this.pileMesh.instanceColor.needsUpdate = true;
    }
  }
}

export class BucketManager {
  private readonly orchard: OrchardScene;
  private readonly placedGroup = new THREE.Group();
  private readonly rigTiltGroup = new THREE.Group();
  private readonly rig = new BucketVisualRig(true);
  private readonly hitMesh: THREE.Mesh;

  private readonly ringGroup = new THREE.Group();
  private ringMat: THREE.MeshBasicMaterial;
  private ringMesh: THREE.Mesh | null = null;
  private builtRingKey = '';

  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchTiltTarget = new THREE.Vector3();
  private readonly maxTiltRad = THREE.MathUtils.degToRad(14);

  private dropAnimTimer = 0;
  private bounceTimer = 0;
  private pourTimer = 0;
  private pourDuration = 0.34;
  private pourYaw = 0;
  private restingYaw = 0;
  private ringPulseTimer = 0;
  private hitTier: BucketTier | null = null;

  constructor(orchard: OrchardScene) {
    this.orchard = orchard;

    this.placedGroup.visible = false;
    this.rigTiltGroup.add(this.rig.root);
    this.placedGroup.add(this.rigTiltGroup);

    // Tier-scaled invisible raycast collider cylinder for picking up the placed bucket
    const hitGeo = new THREE.CylinderGeometry(1, 0.88, 1, 12);
    hitGeo.translate(0, 0.5, 0);
    this.hitMesh = new THREE.Mesh(
      hitGeo,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.userData.interactable = 'bucket';
    this.syncHitboxSize('paint');
    this.placedGroup.add(this.hitMesh);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xf2d28b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.placedGroup.add(this.ringGroup);

    this.orchard.scene.add(this.placedGroup);
  }

  private syncHitboxSize(tier: BucketTier): void {
    if (this.hitTier === tier) return;
    this.hitTier = tier;
    const spec = TIER_SPECS[tier];
    this.hitMesh.scale.set(spec.rTop + 0.035, spec.height + 0.05, spec.rTop + 0.035);
  }

  public getRaycastTarget(): THREE.Object3D | null {
    return this.placedGroup.visible ? this.hitMesh : null;
  }

  public getRimWorldPosition(gameState: GameState): THREE.Vector3 {
    const spec = TIER_SPECS[gameState.bucketTier];
    return new THREE.Vector3(
      gameState.placedBucketPos.x,
      gameState.placedBucketPos.y + spec.height + 0.04,
      gameState.placedBucketPos.z
    );
  }

  private applySlopeTilt(pos: THREE.Vector3): void {
    const slope = this.orchard.getGroundSlope(pos.x, pos.z);
    const angle = Math.acos(THREE.MathUtils.clamp(slope.normal.y, -1, 1));
    if (angle <= 0.001) {
      this.rigTiltGroup.quaternion.identity();
      return;
    }
    if (angle <= this.maxTiltRad) {
      this.rigTiltGroup.quaternion.setFromUnitVectors(this.scratchUp, slope.normal);
      return;
    }
    const t = this.maxTiltRad / angle;
    this.scratchTiltTarget.lerpVectors(this.scratchUp, slope.normal, t).normalize();
    this.rigTiltGroup.quaternion.setFromUnitVectors(this.scratchUp, this.scratchTiltTarget);
  }

  public placeBucket(
    playerPos: THREE.Vector3,
    forwardDir: THREE.Vector3,
    gameState: GameState
  ): THREE.Vector3 {
    if (!gameState.hasBucket) {
      return playerPos.clone();
    }
    const fwdXZ = new THREE.Vector3(forwardDir.x, 0, forwardDir.z);
    if (fwdXZ.lengthSq() < 0.0001) {
      fwdXZ.set(0, 0, -1);
    } else {
      fwdXZ.normalize();
    }

    const spec = TIER_SPECS[gameState.bucketTier];
    const rawX = playerPos.x + fwdXZ.x * 1.15;
    const rawZ = playerPos.z + fwdXZ.z * 1.15;
    const resolved = this.orchard.resolveClearGroundPosition(rawX, rawZ, spec.rTop + 0.14);

    gameState.bucketState = 'placed';
    gameState.placedBucketPos.copy(resolved);

    this.placedGroup.visible = true;
    this.placedGroup.position.copy(resolved);
    this.applySlopeTilt(resolved);
    this.restingYaw = Math.atan2(fwdXZ.x, fwdXZ.z);
    this.rig.root.rotation.set(0, this.restingYaw, 0);
    this.rig.root.position.y = 0;
    this.rig.root.scale.set(1, 1, 1);
    this.rig.setHandleFold(0.15);
    this.syncHitboxSize(gameState.bucketTier);
    this.pourTimer = 0;
    this.bounceTimer = 0;
    this.dropAnimTimer = 0.18;
    this.builtRingKey = '';
    this.rebuildRadiusRing(gameState.bucketTier, resolved);

    return resolved;
  }

  public pickupBucket(gameState: GameState): void {
    gameState.bucketState = 'carried';
    this.placedGroup.visible = false;
    this.pourTimer = 0;
    this.bounceTimer = 0;
    this.dropAnimTimer = 0;
    this.rig.root.position.y = 0;
    this.rig.root.rotation.set(0, this.restingYaw, 0);
    this.rig.root.scale.set(1, 1, 1);
  }

  public onCashewLanded(): void {
    this.bounceTimer = 0.16;
  }

  public triggerPourToward(targetPos: THREE.Vector3, bucketPos: THREE.Vector3, duration = 0.34): void {
    this.pourDuration = duration;
    this.pourTimer = duration;
    this.pourYaw = Math.atan2(targetPos.x - bucketPos.x, targetPos.z - bucketPos.z);
  }

  public triggerRingPulse(): void {
    this.ringPulseTimer = 0.7;
  }

  public update(dt: number, gameState: GameState): void {
    const isPlaced = gameState.hasBucket && gameState.bucketState === 'placed';
    this.placedGroup.visible = isPlaced;
    if (!isPlaced) return;

    this.placedGroup.position.copy(gameState.placedBucketPos);
    this.applySlopeTilt(gameState.placedBucketPos);
    this.syncHitboxSize(gameState.bucketTier);
    this.rig.syncCashewPile(gameState.bucketTier, gameState.bucketCount, gameState.bucketCashews);

    // Fold wire handle neatly down when placed on the ground
    this.rig.updateHandleFoldTowards(1, dt);

    // Rebuild terrain-hugging dashed ring if tier changed
    this.rebuildRadiusRing(gameState.bucketTier, gameState.placedBucketPos);

    // Subtle drop-down settle animation
    let offsetY = 0;
    let scaleY = 1;
    let scaleXZ = 1;
    if (this.dropAnimTimer > 0) {
      this.dropAnimTimer = Math.max(0, this.dropAnimTimer - dt);
      const t = this.dropAnimTimer / 0.18;
      offsetY = t * t * 0.28;
    }

    if (this.bounceTimer > 0) {
      this.bounceTimer = Math.max(0, this.bounceTimer - dt);
      const s = Math.sin((this.bounceTimer / 0.16) * Math.PI);
      scaleY = 1 - s * 0.08;
      scaleXZ = 1 + s * 0.04;
    }

    if (this.pourTimer > 0) {
      this.pourTimer = Math.max(0, this.pourTimer - dt);
      const t = Math.sin((this.pourTimer / this.pourDuration) * Math.PI);
      this.rig.root.rotation.y = this.pourYaw;
      this.rig.root.rotation.x = t * 0.85;
      offsetY += t * 0.22;
    } else {
      this.rig.root.rotation.x = 0;
      this.rig.root.rotation.y = this.restingYaw;
    }

    this.rig.root.position.y = offsetY;
    this.rig.root.scale.set(scaleXZ, scaleY, scaleXZ);

    if (this.ringPulseTimer > 0) {
      this.ringPulseTimer = Math.max(0, this.ringPulseTimer - dt);
      const p = Math.sin((this.ringPulseTimer / 0.7) * Math.PI * 2);
      this.ringMat.opacity = 0.28 + Math.abs(p) * 0.22;
    } else {
      this.ringMat.opacity = 0.28;
    }
  }

  private rebuildRadiusRing(tier: BucketTier, center: THREE.Vector3): void {
    const radius = TIER_SPECS[tier].tossRadius;
    const key = `${tier}_${center.x.toFixed(2)}_${center.z.toFixed(2)}`;
    if (key === this.builtRingKey) return;
    this.builtRingKey = key;

    if (this.ringMesh) {
      this.ringGroup.remove(this.ringMesh);
      this.ringMesh.geometry.dispose();
      this.ringMesh = null;
    }

    const dashCount = 48;
    const dashArcFrac = 0.56;
    const bandHalfWidth = 0.045;
    const rInner = radius - bandHalfWidth;
    const rOuter = radius + bandHalfWidth;

    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < dashCount; i++) {
      const a0 = (i / dashCount) * Math.PI * 2;
      const a1 = a0 + ((Math.PI * 2) / dashCount) * dashArcFrac;
      const aMid = (a0 + a1) * 0.5;

      const angles = [a0, aMid, a1];
      const baseVertex = i * 6;

      for (let s = 0; s < 3; s++) {
        const ang = angles[s];
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);

        const ix = cos * rInner;
        const iz = sin * rInner;
        const iy =
          this.orchard.getTerrainHeight(center.x + ix, center.z + iz) - center.y + 0.032;

        const ox = cos * rOuter;
        const oz = sin * rOuter;
        const oy =
          this.orchard.getTerrainHeight(center.x + ox, center.z + oz) - center.y + 0.032;

        positions.push(ix, iy, iz);
        positions.push(ox, oy, oz);
      }

      // Two quads per dash segment (3 radial cross-sections)
      indices.push(
        baseVertex + 0, baseVertex + 1, baseVertex + 2,
        baseVertex + 2, baseVertex + 1, baseVertex + 3,
        baseVertex + 2, baseVertex + 3, baseVertex + 4,
        baseVertex + 4, baseVertex + 3, baseVertex + 5
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);

    this.ringMesh = new THREE.Mesh(geo, this.ringMat);
    this.ringGroup.add(this.ringMesh);
  }
}

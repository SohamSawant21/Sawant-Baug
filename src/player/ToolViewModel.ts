import * as THREE from 'three';
import { BucketVisualRig } from '../entities/BucketManager';
import { BucketTier, GameState, ToolMode } from '../game/GameState';

interface FingerJointRefs {
  root: THREE.Group;
  mid: THREE.Group;
}

interface LeftPoseConfig {
  wristPos: THREE.Vector3;
  armDir: THREE.Vector3;
  armRoll?: number;
  wristRot: THREE.Euler;
  palmRot: THREE.Euler;
  fingerBaseCurl: number;
  fingerMidCurl: number;
  fingerCurls?: { base: number; mid: number }[];
  thumbRot: THREE.Euler;
  thumbMidRot: THREE.Euler;
  gripOffsetInPalm: THREE.Vector3;
  containerRotInRoot: THREE.Euler;
  containerScale: number;
}

export class ToolViewModel {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly root = new THREE.Group();
  private readonly handsGroup = new THREE.Group();
  private readonly wristJoint = new THREE.Group();
  private readonly palmGroup = new THREE.Group();
  private readonly fingersPivot = new THREE.Group();
  private readonly thumbPivot = new THREE.Group();
  private readonly polePivot = new THREE.Group();

  private readonly nail3Group = new THREE.Group();
  private readonly nailLongGroup = new THREE.Group();
  private readonly nailForkGroup = new THREE.Group();
  private readonly hookGroup = new THREE.Group();
  private readonly clogGroup = new THREE.Group();
  private readonly skeweredGroup = new THREE.Group();
  private readonly sweeperGroup = new THREE.Group();

  // Unified mirrored left arm & hand hierarchy:
  // leftArmRoot -> leftForearm -> leftWristBridge -> leftPalm -> leftFingers + leftThumb
  private readonly leftArmRoot = new THREE.Group();
  private readonly leftForearm = new THREE.Group();
  private readonly leftWristBridge = new THREE.Group();
  private readonly leftPalm = new THREE.Group();
  private readonly leftFingersPivot = new THREE.Group();
  private readonly leftFingerJoints: FingerJointRefs[] = [];
  private readonly leftThumbPivot = new THREE.Group();
  private readonly leftThumbMid = new THREE.Group();
  private readonly leftHandCashewGroup = new THREE.Group();
  private readonly leftHandCashewSlots: { group: THREE.Group; bonda: THREE.Mesh }[] = [];
  private readonly leftContainerMount = new THREE.Group();
  private readonly leftContainerPendulum = new THREE.Group();
  private readonly bucketRig = new BucketVisualRig(false);

  private readonly bondaGeo: THREE.LatheGeometry;
  private readonly nutGeo: THREE.TubeGeometry;
  private readonly yellowMat: THREE.MeshStandardMaterial;
  private readonly redMat: THREE.MeshStandardMaterial;
  private readonly wildYellowMat: THREE.MeshStandardMaterial;
  private readonly wildRedMat: THREE.MeshStandardMaterial;
  private readonly nutMat: THREE.MeshStandardMaterial;

  private walkBobPhase = 0;
  private jabTimer = 0;
  private jabDuration = 0.2;
  private recoilTimer = 0;
  private flickTimer = 0;
  private cleanTimer = 0;
  private grabTimer = 0;
  private hookShakeTimer = 0;
  private leafSweepTimer = 0;
  private bucketPourTimer = 0;
  private bucketPourDuration = 0.42;
  private bucketPulseTimer = 0;
  private bucketCatchTimer = 0;
  private bucketLiftAlpha = 0;
  private leftHandLiftAlpha = 0;
  private leftHandCatchTimer = 0;
  private leftHandDumpTimer = 0;
  private leftHandDumpDuration = 0.34;

  private currentFlipAngle = 0;
  private targetFlipAngle = 0;
  private lastSkewerSignature = '';
  private lastHandfulSignature = '';

  private readonly scratchLookMat = new THREE.Matrix4();
  private readonly scratchOrigin = new THREE.Vector3(0, 0, 0);
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchZAxis = new THREE.Vector3(0, 0, 1);
  private readonly scratchQuatA = new THREE.Quaternion();
  private readonly scratchQuatB = new THREE.Quaternion();
  private readonly scratchQuatC = new THREE.Quaternion();
  private readonly scratchQuatD = new THREE.Quaternion();
  private readonly scratchQuatE = new THREE.Quaternion();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly scratchVecB = new THREE.Vector3();
  private readonly scratchEuler = new THREE.Euler();
  private readonly leftPoseConfigs: Record<'handful' | BucketTier, LeftPoseConfig>;

  constructor(aspect: number) {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.03, 10);

    const hemi = new THREE.HemisphereLight(0xc2e4ff, 0xa8643e, 1.25);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xfff0d0, 1.85);
    dir.position.set(2.2, 3.2, 2.0);
    this.scene.add(dir);

    this.scene.add(this.root);

    const pts = [
      new THREE.Vector2(0.001, -0.048),
      new THREE.Vector2(0.028, -0.044),
      new THREE.Vector2(0.038, -0.022),
      new THREE.Vector2(0.034, 0.008),
      new THREE.Vector2(0.022, 0.034),
      new THREE.Vector2(0.001, 0.048)
    ];
    this.bondaGeo = new THREE.LatheGeometry(pts, 10);
    const nutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.012, 0),
      new THREE.Vector3(0.014, 0, 0),
      new THREE.Vector3(0.009, -0.017, 0),
      new THREE.Vector3(-0.005, -0.022, 0)
    ]);
    this.nutGeo = new THREE.TubeGeometry(nutCurve, 8, 0.013, 6, false);

    this.yellowMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.42 });
    this.redMat = new THREE.MeshStandardMaterial({ color: 0xd94826, roughness: 0.44 });
    this.wildYellowMat = new THREE.MeshStandardMaterial({ color: 0xe89b1e, roughness: 0.38 });
    this.wildRedMat = new THREE.MeshStandardMaterial({ color: 0xc92a1d, roughness: 0.4 });
    this.nutMat = new THREE.MeshStandardMaterial({ color: 0x5c4e45, roughness: 0.72 });

    this.buildBareHands();
    this.buildBambooPole();
    this.buildLeftArmRig();
    this.leftPoseConfigs = {
      handful: this.createLeftArmPoseConfig('handful'),
      paint: this.createLeftArmPoseConfig('paint'),
      woven: this.createLeftArmPoseConfig('woven'),
      jumbo: this.createLeftArmPoseConfig('jumbo')
    };
  }

  /**
   * Builds a softly beveled, slightly concave low-poly palm geometry in leftPalm local space:
   * +Y = palmar surface (cupped hollow), -Y = dorsal back, -Z = fingers, +Z = wrist,
   * -X = radial/thumb side, +X = ulnar/pinky side.
   */
  private createLeftPalmGeometry(): THREE.BufferGeometry {
    const width = 0.086;
    const thickness = 0.025;
    const length = 0.098;
    const geo = new THREE.BoxGeometry(width, thickness, length, 8, 4, 8);
    // Shift so proximal wrist end overlaps wristBridge at z ≈ +0.004 and distal knuckles reach z ≈ -0.094
    geo.translate(0, 0, -length * 0.5 + 0.004);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const halfW = width * 0.5;
    const halfH = thickness * 0.5;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      const u = THREE.MathUtils.clamp(x / halfW, -1, 1); // -1 = thumb (-X), +1 = pinky (+X)
      const v = THREE.MathUtils.clamp((0.004 - z) / length, 0, 1); // 0 = wrist, 1 = knuckles
      const w = THREE.MathUtils.clamp(y / halfH, -1, 1); // +1 = palm, -1 = dorsal

      // Taper width naturally toward wrist and slightly at pinky corner
      const wristTaper = 0.65 + 0.35 * THREE.MathUtils.smoothstep(v, 0, 0.42);
      const pinkySlope = u > 0.35 && v > 0.72 ? 1 - 0.12 * ((u - 0.35) / 0.65) * ((v - 0.72) / 0.28) : 1;
      x *= wristTaper * pinkySlope;

      // Round outer silhouette corners into a soft organic bevel
      const rEdge = Math.hypot(u * 0.92, (v - 0.5) * 1.85);
      const cornerPull = Math.max(0.76, 1 - 0.14 * Math.pow(Math.max(0, rEdge - 0.55), 1.6));
      x *= cornerPull;
      const rimBevel = Math.max(0.36, Math.sqrt(Math.max(0.09, 1 - 0.54 * Math.pow(Math.min(1.05, rEdge), 2.3))));
      const wristThicknessTaper = 0.72 + 0.28 * THREE.MathUtils.smoothstep(v, 0, 0.28);
      y *= rimBevel * wristThicknessTaper;

      // Concave palm hollow on +Y surface, gently convex dorsal arch on -Y surface
      const dHollow = Math.hypot((u - 0.04) * 0.92, (v - 0.52) * 1.5);
      const bowl = Math.max(0, 1 - dHollow * dHollow);
      if (w > 0) {
        const palmarWeight = THREE.MathUtils.smoothstep(w, 0, 1);
        y -= 0.0085 * bowl * palmarWeight;
        // Subtle raised lateral edges & thenar thumb pad for natural palm cradle
        const edgeCup = Math.max(0, Math.abs(u) - 0.52) * 0.0055 * (1 - Math.abs(v - 0.5) * 1.2);
        const thenar = Math.exp(-((u + 0.55) * (u + 0.55) * 4.5 + (v - 0.32) * (v - 0.32) * 7.5)) * 0.0042;
        y += (edgeCup + thenar) * palmarWeight;
      } else {
        const dorsalWeight = THREE.MathUtils.smoothstep(-w, 0, 1);
        y -= 0.0032 * bowl * dorsalWeight;
      }

      pos.setXYZ(i, x, y, z);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Builds the mirrored left arm & hand hierarchy:
   * leftArmRoot -> leftForearm -> leftWristBridge -> leftPalm -> leftFingers + leftThumb
   * Matching the exact skin tone, low-poly style, and rolled cotton shirt cuff of the right arm.
   */
  private buildLeftArmRig(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d4b, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cf, roughness: 0.86 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xe2d2b5, roughness: 0.88 });

    this.leftArmRoot.visible = false;
    this.leftArmRoot.add(this.leftForearm);

    // Rolled cotton sleeve + cuff at back of forearm (mirrors right arm proportions)
    // Note: CylinderGeometry has radiusTop at +Y; rotation.x = -PI/2 maps +Y (top) -> -Z (wrist/cuff)
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.056, 0.19, 12), shirtMat);
    sleeve.rotation.x = -Math.PI / 2;
    sleeve.position.set(0, 0, -0.06);
    this.leftForearm.add(sleeve);

    const rolledCuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.013, 8, 14), cuffMat);
    rolledCuff.position.set(0, 0, -0.155);
    this.leftForearm.add(rolledCuff);

    // Tapered forearm: wide at elbow (+Z, r=0.041) -> slender at wrist (-Z, r=0.024 inside wristCapsule)
    const forearmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.041, 0.205, 12), skinMat);
    forearmMesh.rotation.x = -Math.PI / 2;
    forearmMesh.position.set(0, 0, -0.235);
    this.leftForearm.add(forearmMesh);

    // Overlapping smooth wrist bridge at distal end of forearm (completely envelops forearm tip)
    this.leftWristBridge.position.set(0, 0, -0.31);
    this.leftForearm.add(this.leftWristBridge);

    const wristCapsule = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), skinMat);
    wristCapsule.scale.set(1.06, 0.92, 1.38);
    this.leftWristBridge.add(wristCapsule);

    // Softly beveled, slightly concave low-poly left palm
    this.leftPalm.position.set(0, 0, -0.008);
    this.leftWristBridge.add(this.leftPalm);

    const palmMesh = new THREE.Mesh(this.createLeftPalmGeometry(), skinMat);
    this.leftPalm.add(palmMesh);

    // 4 articulated left-hand fingers: Index (-X, next to thumb) -> Middle (longest) -> Ring -> Pinky (+X, shortest)
    this.leftFingersPivot.position.set(0, 0.001, -0.09);
    this.leftPalm.add(this.leftFingersPivot);

    const leftFingerSpecs = [
      { x: -0.029, z: 0.002, len1: 0.037, len2: 0.029, r: 0.0088, splayY: 0.07 }, // Index (-X)
      { x: -0.01, z: -0.002, len1: 0.042, len2: 0.032, r: 0.0092, splayY: 0.015 }, // Middle (longest)
      { x: 0.01, z: 0.001, len1: 0.037, len2: 0.028, r: 0.0086, splayY: -0.04 }, // Ring
      { x: 0.029, z: 0.007, len1: 0.028, len2: 0.022, r: 0.0076, splayY: -0.1 } // Pinky (+X, shortest)
    ];

    for (const spec of leftFingerSpecs) {
      const fRoot = new THREE.Group();
      fRoot.position.set(spec.x, 0, spec.z);
      fRoot.rotation.y = spec.splayY;

      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 1.02, 8, 6), skinMat);
      fRoot.add(knuckle);

      const seg1 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.84, spec.r, spec.len1, 8),
        skinMat
      );
      seg1.rotation.x = Math.PI / 2;
      seg1.position.set(0, 0, -spec.len1 * 0.5);
      fRoot.add(seg1);

      const midJoint = new THREE.Group();
      midJoint.position.set(0, 0, -spec.len1);
      const midKnuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.85, 7, 6), skinMat);
      midJoint.add(midKnuckle);

      const seg2 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.66, spec.r * 0.84, spec.len2, 8),
        skinMat
      );
      seg2.rotation.x = Math.PI / 2;
      seg2.position.set(0, 0, -spec.len2 * 0.5);
      midJoint.add(seg2);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.66, 7, 6), skinMat);
      tip.position.set(0, 0, -spec.len2);
      midJoint.add(tip);

      fRoot.add(midJoint);
      this.leftFingersPivot.add(fRoot);
      this.leftFingerJoints.push({ root: fRoot, mid: midJoint });
    }

    // Opposable left thumb seated on -X (outer-left when palm-up; rotates to +X inner-right when palm-down)
    this.leftThumbPivot.position.set(-0.038, 0.001, -0.03);
    this.leftPalm.add(this.leftThumbPivot);

    const thumbKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), skinMat);
    this.leftThumbPivot.add(thumbKnuckle);

    const thumbSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0092, 0.0115, 0.032, 8), skinMat);
    thumbSeg1.rotation.x = Math.PI / 2;
    thumbSeg1.position.set(0, 0, -0.016);
    this.leftThumbPivot.add(thumbSeg1);

    this.leftThumbMid.position.set(0, 0, -0.032);
    const thumbMidSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 7, 6), skinMat);
    this.leftThumbMid.add(thumbMidSphere);

    const thumbSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0074, 0.0092, 0.025, 8), skinMat);
    thumbSeg2.rotation.x = Math.PI / 2;
    thumbSeg2.position.set(0, 0, -0.0125);
    this.leftThumbMid.add(thumbSeg2);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0074, 7, 6), skinMat);
    thumbTip.position.set(0, 0, -0.025);
    this.leftThumbMid.add(thumbTip);

    this.leftThumbPivot.add(this.leftThumbMid);

    // 5 cashews seated flush inside the concave left palm bowl (Day 1 Bare Hands)
    this.leftPalm.add(this.leftHandCashewGroup);
    const cashewSlots: { pos: [number, number, number]; rot: [number, number, number] }[] = [
      { pos: [-0.001, 0.015, -0.058], rot: [1.48, 0.42, 0.18] },
      { pos: [-0.019, 0.017, -0.048], rot: [1.38, 1.55, -0.14] },
      { pos: [0.018, 0.017, -0.05], rot: [1.42, 2.45, 0.22] },
      { pos: [-0.008, 0.029, -0.058], rot: [1.52, 0.98, -0.2] },
      { pos: [0.011, 0.03, -0.064], rot: [1.35, 2.85, 0.28] }
    ];
    for (const s of cashewSlots) {
      const slot = new THREE.Group();
      const bonda = new THREE.Mesh(this.bondaGeo, this.yellowMat);
      const nut = new THREE.Mesh(this.nutGeo, this.nutMat);
      nut.position.y = -0.05;
      slot.add(bonda, nut);
      slot.scale.setScalar(0.48);
      slot.position.set(...s.pos);
      slot.rotation.set(...s.rot);
      slot.visible = false;
      this.leftHandCashewGroup.add(slot);
      this.leftHandCashewSlots.push({ group: slot, bonda });
    }

    // Container mount attached directly to leftPalm so hand & bucket/topli move as one rigid unit
    this.leftContainerMount.visible = false;
    this.leftContainerPendulum.add(this.bucketRig.root);
    this.leftContainerMount.add(this.leftContainerPendulum);
    this.leftPalm.add(this.leftContainerMount);

    this.root.add(this.leftArmRoot);
  }

  /**
   * Builds the bare right hand as a single strict parent-child hierarchy:
   * handsGroup -> forearmGroup -> wristJoint -> palmGroup -> fingersPivot & thumbPivot
   */
  private buildBareHands(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d4b, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cf, roughness: 0.86 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xe2d2b5, roughness: 0.88 });

    // Base anchor of right arm in bottom-right view, angled naturally toward reticle
    this.handsGroup.position.set(0.24, -0.24, -0.16);
    this.handsGroup.rotation.set(0.14, 0.22, -0.1);

    const forearmGroup = new THREE.Group();
    this.handsGroup.add(forearmGroup);

    // Rolled cotton sleeve + cuff at back of forearm
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.056, 0.19, 12), shirtMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, -0.06);
    forearmGroup.add(sleeve);

    const rolledCuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.013, 8, 14), cuffMat);
    rolledCuff.position.set(0, 0, -0.155);
    forearmGroup.add(rolledCuff);

    // Smooth tapered forearm extending slightly into wrist bridge so no cylinder cap is visible
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.041, 0.195, 12), skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, -0.232);
    forearmGroup.add(forearm);

    // Seamless spherical wrist joint enveloping forearm tip and bridging into palm
    this.wristJoint.position.set(0, 0, -0.31);
    forearmGroup.add(this.wristJoint);

    const wristBridge = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), skinMat);
    wristBridge.scale.set(1.06, 0.78, 1.25);
    this.wristJoint.add(wristBridge);

    // Sculpted rounded palm attached directly at wristJoint
    this.palmGroup.position.set(0, 0, -0.005);
    this.palmGroup.rotation.set(0.06, 0.05, 0.14);
    this.wristJoint.add(this.palmGroup);

    const palmMesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), skinMat);
    palmMesh.scale.set(0.92, 0.44, 1.15);
    palmMesh.position.set(0, 0, -0.052);
    this.palmGroup.add(palmMesh);

    // Connected fingers pivot embedded inside palm knuckle ridge
    this.fingersPivot.position.set(0, 0.002, -0.098);
    this.palmGroup.add(this.fingersPivot);

    const fingerSpecs = [
      { x: -0.03, len1: 0.038, len2: 0.03, r: 0.0092 }, // Index
      { x: -0.01, len1: 0.042, len2: 0.032, r: 0.0095 }, // Middle
      { x: 0.011, len1: 0.037, len2: 0.028, r: 0.009 }, // Ring
      { x: 0.03, len1: 0.029, len2: 0.023, r: 0.008 } // Pinky
    ];

    fingerSpecs.forEach((spec) => {
      const fingerRoot = new THREE.Group();
      fingerRoot.position.set(spec.x, 0, 0.006);

      // Knuckle embedded inside palm edge
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r, 8, 6), skinMat);
      fingerRoot.add(knuckle);

      // Proximal segment
      const seg1 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.85, spec.r, spec.len1, 8),
        skinMat
      );
      seg1.rotation.x = Math.PI / 2;
      seg1.position.set(0, -0.004, -spec.len1 * 0.5);
      fingerRoot.rotation.x = -0.22;
      fingerRoot.add(seg1);

      // Distal curved tip
      const midJoint = new THREE.Group();
      midJoint.position.set(0, -0.004, -spec.len1);
      midJoint.rotation.x = -0.34;
      const midKnuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.84, 7, 6), skinMat);
      midJoint.add(midKnuckle);

      const seg2 = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.68, spec.r * 0.84, spec.len2, 8),
        skinMat
      );
      seg2.rotation.x = Math.PI / 2;
      seg2.position.set(0, 0, -spec.len2 * 0.5);
      midJoint.add(seg2);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.68, 7, 6), skinMat);
      tip.position.set(0, 0, -spec.len2);
      midJoint.add(tip);

      fingerRoot.add(midJoint);
      this.fingersPivot.add(fingerRoot);
    });

    // Opposable thumb seated firmly into inner-left side of palm at ~40°
    this.thumbPivot.position.set(-0.036, -0.004, -0.036);
    this.thumbPivot.rotation.set(-0.18, 0.68, 0.28);
    this.palmGroup.add(this.thumbPivot);

    const thumbKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 8, 6), skinMat);
    this.thumbPivot.add(thumbKnuckle);

    const thumbSeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.012, 0.034, 8), skinMat);
    thumbSeg1.rotation.x = Math.PI / 2;
    thumbSeg1.position.set(0, 0, -0.017);
    this.thumbPivot.add(thumbSeg1);

    const thumbMid = new THREE.Group();
    thumbMid.position.set(0, 0, -0.034);
    thumbMid.rotation.x = -0.26;
    thumbMid.rotation.y = -0.2;
    const thumbMidSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0094, 7, 6), skinMat);
    thumbMid.add(thumbMidSphere);

    const thumbSeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0078, 0.0094, 0.026, 8), skinMat);
    thumbSeg2.rotation.x = Math.PI / 2;
    thumbSeg2.position.set(0, 0, -0.013);
    thumbMid.add(thumbSeg2);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0078, 7, 6), skinMat);
    thumbTip.position.set(0, 0, -0.026);
    thumbMid.add(thumbTip);

    this.thumbPivot.add(thumbMid);
    this.root.add(this.handsGroup);
  }

  private buildBambooPole(): void {
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xc5a555, roughness: 0.62 });
    const nodeMat = new THREE.MeshStandardMaterial({ color: 0x8d6f2f, roughness: 0.72 });
    const twineMat = new THREE.MeshStandardMaterial({ color: 0x4b3826, roughness: 0.94 });
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x4d5259,
      metalness: 0.86,
      roughness: 0.22
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d4b, roughness: 0.72 });

    this.polePivot.position.set(0.25, -0.22, -0.52);
    this.polePivot.rotation.set(0.18, -0.14, 0.06);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.92, 12), bambooMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = -0.1;
    this.polePivot.add(shaft);

    for (const nz of [0.24, 0.06, -0.13, -0.32, -0.48]) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0038, 7, 14), nodeMat);
      ridge.position.z = nz;
      this.polePivot.add(ridge);
    }

    const gripPalm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    gripPalm.scale.set(0.95, 0.85, 1.25);
    gripPalm.position.set(0.0, -0.01, 0.14);
    this.polePivot.add(gripPalm);

    for (let t = 0; t < 5; t++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 7, 12), twineMat);
      wrap.position.z = -0.53 - t * 0.0085;
      this.polePivot.add(wrap);
    }

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.028, 10), ironMat);
    ferrule.rotation.x = Math.PI / 2;
    ferrule.position.z = -0.575;
    this.polePivot.add(ferrule);

    const nail3 = new THREE.Mesh(new THREE.CylinderGeometry(0.0048, 0.0014, 0.19, 10), ironMat);
    nail3.rotation.x = Math.PI / 2;
    nail3.position.z = -0.67;
    this.nail3Group.add(nail3);
    this.polePivot.add(this.nail3Group);

    const nailLong = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0014, 0.31, 10), ironMat);
    nailLong.rotation.x = Math.PI / 2;
    nailLong.position.z = -0.73;
    this.nailLongGroup.add(nailLong);
    this.polePivot.add(this.nailLongGroup);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.08, 10), ironMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = -0.62;
    this.nailForkGroup.add(stem);

    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.01, 0.012), ironMat);
    crossbar.position.z = -0.65;
    this.nailForkGroup.add(crossbar);

    for (const px of [-0.026, 0, 0.026]) {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0012, 0.28, 8), ironMat);
      prong.rotation.x = Math.PI / 2;
      prong.position.set(px, 0, -0.79);
      this.nailForkGroup.add(prong);
    }
    this.polePivot.add(this.nailForkGroup);

    this.skeweredGroup.position.set(0, 0, -0.6);
    this.polePivot.add(this.skeweredGroup);

    const clogMat = new THREE.MeshStandardMaterial({ color: 0x4e342e, roughness: 0.95 });
    for (let i = 0; i < 4; i++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(0.018 + (i % 2) * 0.007, 7, 6), clogMat);
      blob.position.set(
        Math.cos(i * 1.6) * 0.014,
        Math.sin(i * 1.6) * 0.014,
        -0.66 - i * 0.025
      );
      blob.scale.set(1.2, 0.85, 1.3);
      this.clogGroup.add(blob);
    }
    this.clogGroup.visible = false;
    this.polePivot.add(this.clogGroup);

    for (let t = 0; t < 3; t++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0042, 6, 12), twineMat);
      wrap.position.z = 0.34 + t * 0.008;
      this.hookGroup.add(wrap);
    }
    const hookCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.036, 10), ironMat);
    hookCollar.rotation.x = Math.PI / 2;
    hookCollar.position.z = 0.37;
    this.hookGroup.add(hookCollar);

    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.39),
      new THREE.Vector3(0, 0, 0.53),
      new THREE.Vector3(0, -0.055, 0.59),
      new THREE.Vector3(0, -0.1, 0.54)
    ]);
    const hookMesh = new THREE.Mesh(new THREE.TubeGeometry(hookCurve, 12, 0.0095, 8, false), ironMat);
    this.hookGroup.add(hookMesh);
    this.polePivot.add(this.hookGroup);

    // Bamboo Leaf-Sweeper fan attachment (shown briefly during leaf mound sweep)
    const bristleMat = new THREE.MeshStandardMaterial({ color: 0xb98d44, roughness: 0.88 });
    const lashingMat = new THREE.MeshStandardMaterial({ color: 0x5c3c1e, roughness: 0.9 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.05, 10), lashingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = -0.57;
    this.sweeperGroup.add(collar);

    const crossbarSweep = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.02), nodeMat);
    crossbarSweep.position.set(0, -0.004, -0.61);
    this.sweeperGroup.add(crossbarSweep);

    for (let i = -4; i <= 4; i++) {
      const t = i / 4;
      const bristle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0045, 0.0022, 0.22, 5),
        i % 2 === 0 ? bristleMat : bambooMat
      );
      bristle.rotation.x = Math.PI / 2 + 0.1;
      bristle.rotation.z = -t * 0.42;
      bristle.position.set(t * 0.085, -0.015, -0.71);
      this.sweeperGroup.add(bristle);
    }
    this.sweeperGroup.visible = false;
    this.polePivot.add(this.sweeperGroup);

    this.root.add(this.polePivot);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public triggerGrab(): void {
    this.grabTimer = 0.22;
  }

  public triggerJab(speedMult: number): void {
    this.jabDuration = 0.21 / speedMult;
    this.jabTimer = this.jabDuration;
  }

  public triggerRecoil(): void {
    this.recoilTimer = 0.24;
  }

  public triggerFlick(): void {
    this.flickTimer = 0.26;
  }

  public triggerShakeClean(): void {
    this.cleanTimer = 0.32;
  }

  public triggerHookShake(): void {
    this.hookShakeTimer = 0.45;
  }

  public triggerLeafSweep(): void {
    this.leafSweepTimer = 0.34;
  }

  public triggerFlip(mode: ToolMode, immediate = false): void {
    this.targetFlipAngle = mode === 'hook' ? Math.PI : 0;
    if (immediate) {
      this.currentFlipAngle = this.targetFlipAngle;
      this.lastSkewerSignature = '';
      this.lastHandfulSignature = '';
    }
  }

  public triggerBucketPour(duration = 0.42): void {
    this.bucketPourDuration = duration;
    this.bucketPourTimer = duration;
  }

  public triggerBucketPulse(): void {
    this.bucketPulseTimer = 0.46;
  }

  public onBucketCashewLanded(): void {
    this.bucketCatchTimer = 0.16;
  }

  public onLeftHandCashewAdded(): void {
    this.leftHandCatchTimer = 0.16;
  }

  public triggerLeftHandDump(duration = 0.34): void {
    this.leftHandDumpDuration = duration;
    this.leftHandDumpTimer = duration;
  }

  private viewModelToWorld(vmPos: THREE.Vector3, mainCamera: THREE.Camera): THREE.Vector3 {
    if (mainCamera instanceof THREE.PerspectiveCamera) {
      const vmTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
      const mainTan = Math.tan(THREE.MathUtils.degToRad(mainCamera.fov * 0.5));
      const scale = mainTan / vmTan;
      vmPos.x *= scale;
      vmPos.y *= scale;
    }
    return vmPos.applyMatrix4(mainCamera.matrixWorld);
  }

  public getTipWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const tipZ = this.nailForkGroup.visible ? -0.86 : this.nailLongGroup.visible ? -0.83 : -0.72;
    let pos: THREE.Vector3;
    if (this.polePivot.visible && Math.abs(this.currentFlipAngle) <= Math.PI * 0.5) {
      pos = new THREE.Vector3(0, 0, tipZ);
      this.polePivot.localToWorld(pos);
    } else {
      pos = new THREE.Vector3(
        this.root.position.x + 0.25,
        this.root.position.y - 0.16,
        this.root.position.z - 0.52 + tipZ
      );
    }
    return this.viewModelToWorld(pos, mainCamera);
  }

  public getBasketWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    let pos: THREE.Vector3;
    if (this.leftArmRoot.visible && this.leftContainerMount.visible) {
      this.root.updateMatrixWorld(true);
      pos = new THREE.Vector3(0, 0.25, 0);
      this.bucketRig.root.localToWorld(pos);
    } else {
      pos = new THREE.Vector3(-0.26, -0.15, -0.5);
    }
    return this.viewModelToWorld(pos, mainCamera);
  }

  public getLeftHandWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    let pos: THREE.Vector3;
    if (this.leftArmRoot.visible) {
      this.root.updateMatrixWorld(true);
      pos = new THREE.Vector3(0, 0.02, -0.045);
      this.leftPalm.localToWorld(pos);
    } else {
      pos = new THREE.Vector3(-0.2, -0.13, -0.48);
    }
    return this.viewModelToWorld(pos, mainCamera);
  }

  public update(dt: number, moveSpeed: number, gameState: GameState): void {
    const hasStick = gameState.hasBambooStick;
    const isSweeping = this.leafSweepTimer > 0;
    this.handsGroup.visible = !hasStick && !isSweeping;
    this.polePivot.visible = hasStick || isSweeping;
    this.sweeperGroup.visible = isSweeping;

    if (hasStick && !isSweeping) {
      const hasLong = gameState.hasUpgrade('long_nail');
      const hasFork = gameState.hasUpgrade('multi_prong');
      this.nail3Group.visible = !hasLong && !hasFork;
      this.nailLongGroup.visible = hasLong && !hasFork;
      this.nailForkGroup.visible = hasFork;
      this.hookGroup.visible = gameState.hasBranchHook;
      this.clogGroup.visible = gameState.isNailClogged;
      this.skeweredGroup.visible = true;

      const sig = gameState.skewered
        .map((s) => `${s.colorType[0]}${s.isHeirloom ? 'w' : 's'}`)
        .join('');
      if (sig !== this.lastSkewerSignature) {
        this.lastSkewerSignature = sig;
        this.rebuildSkeweredStack(gameState);
      }
    } else {
      this.nail3Group.visible = false;
      this.nailLongGroup.visible = false;
      this.nailForkGroup.visible = false;
      this.hookGroup.visible = false;
      this.clogGroup.visible = false;
      this.skeweredGroup.visible = false;
    }

    if (moveSpeed > 0.2) {
      this.walkBobPhase += dt * (gameState.isCrouching ? 7.5 : 10.5);
    } else {
      this.walkBobPhase += dt * 1.4;
    }

    const bobAmp = moveSpeed > 0.2 ? 0.016 : 0.003;
    const bobX = Math.cos(this.walkBobPhase * 0.5) * bobAmp;
    const bobY = Math.sin(this.walkBobPhase) * bobAmp;

    this.root.position.set(bobX, bobY + (gameState.isCrouching ? -0.02 : 0), 0);
    this.root.rotation.z = gameState.isCrouching ? 0.06 : 0;

    // Cohesive hierarchical bare-hand grab animation (wrist + fingers + thumb curl together)
    if (this.grabTimer > 0) {
      this.grabTimer = Math.max(0, this.grabTimer - dt);
      const t = Math.sin((this.grabTimer / 0.22) * Math.PI);
      this.handsGroup.position.set(0.24 - t * 0.055, -0.24 - t * 0.035, -0.16 - t * 0.14);
      this.handsGroup.rotation.set(0.14 - t * 0.28, 0.22 + t * 0.08, -0.1);
      this.wristJoint.rotation.x = -t * 0.22;
      this.fingersPivot.rotation.x = -t * 0.72;
      this.thumbPivot.rotation.set(-0.18 - t * 0.35, 0.68 - t * 0.28, 0.28);
    } else {
      this.handsGroup.position.set(0.24, -0.24, -0.16);
      this.handsGroup.rotation.set(0.14, 0.22, -0.1);
      this.wristJoint.rotation.x = 0;
      this.fingersPivot.rotation.x = 0;
      this.thumbPivot.rotation.set(-0.18, 0.68, 0.28);
    }

    this.currentFlipAngle = THREE.MathUtils.lerp(
      this.currentFlipAngle,
      this.targetFlipAngle,
      Math.min(1, dt * 13)
    );

    let offsetZ = 0;
    let offsetY = 0;
    let offsetX = 0;
    let rotX = 0;
    let rotY = 0;
    let rotZ = 0;

    if (this.leafSweepTimer > 0) {
      this.leafSweepTimer = Math.max(0, this.leafSweepTimer - dt);
      const p = 1 - this.leafSweepTimer / 0.34;
      const swing = Math.sin(p * Math.PI * 1.15 - 0.35);
      offsetX += swing * 0.24;
      offsetY -= Math.sin(p * Math.PI) * 0.08;
      offsetZ -= Math.sin(p * Math.PI) * 0.14;
      rotX -= 0.28 * Math.sin(p * Math.PI);
      rotY -= swing * 0.45;
      rotZ -= swing * 0.55;
    }

    if (this.jabTimer > 0) {
      this.jabTimer = Math.max(0, this.jabTimer - dt);
      const t = Math.sin((this.jabTimer / this.jabDuration) * Math.PI);
      offsetZ -= t * 0.28;
      offsetY -= t * 0.1;
      rotX -= t * 0.36;
    }

    if (this.recoilTimer > 0) {
      this.recoilTimer = Math.max(0, this.recoilTimer - dt);
      const p = this.recoilTimer / 0.24;
      const bounce = Math.sin(p * Math.PI * 2) * p;
      offsetZ += p * 0.14;
      offsetY += Math.abs(bounce) * 0.09;
      rotX += p * 0.42;
      rotZ -= bounce * 0.18;
    }

    if (this.flickTimer > 0) {
      this.flickTimer = Math.max(0, this.flickTimer - dt);
      const t = Math.sin((this.flickTimer / 0.26) * Math.PI);
      offsetY += t * 0.16;
      offsetX -= t * 0.14;
      rotX += t * 0.65;
      rotZ += t * 0.28;
    }

    if (this.cleanTimer > 0) {
      this.cleanTimer = Math.max(0, this.cleanTimer - dt);
      const p = this.cleanTimer / 0.32;
      const osc = Math.sin(p * Math.PI * 6) * p;
      offsetX += osc * 0.11;
      rotZ += osc * 0.45;
    }

    if (this.hookShakeTimer > 0) {
      this.hookShakeTimer = Math.max(0, this.hookShakeTimer - dt);
      const p = this.hookShakeTimer / 0.45;
      const tug = Math.sin(p * Math.PI * 4) * p;
      offsetY -= Math.abs(tug) * 0.09;
      offsetZ += p * 0.1;
      rotX -= tug * 0.22;
    }

    this.polePivot.position.set(0.25 + offsetX, -0.22 + offsetY, -0.52 + offsetZ);
    this.polePivot.rotation.set(0.18 + rotX, -0.14 + this.currentFlipAngle + rotY, 0.06 + rotZ);

    this.updateLeftArm(dt, moveSpeed, gameState);
  }

  private createLeftArmPoseConfig(mode: 'handful' | BucketTier): LeftPoseConfig {
    if (mode === 'handful') {
      return {
        wristPos: new THREE.Vector3(-0.215, -0.14, -0.435),
        armDir: new THREE.Vector3(0.13, 0.055, -0.27).normalize(),
        wristRot: new THREE.Euler(0.06, 0.12, 0),
        palmRot: new THREE.Euler(0.18, 0.06, -0.34),
        fingerBaseCurl: 0.76,
        fingerMidCurl: 0.88,
        thumbRot: new THREE.Euler(0.44, 0.36, -0.22),
        thumbMidRot: new THREE.Euler(0.48, -0.36, 0),
        gripOffsetInPalm: new THREE.Vector3(0, 0, 0),
        containerRotInRoot: new THREE.Euler(0, 0, 0),
        containerScale: 1
      };
    }
    if (mode === 'paint') {
      return {
        wristPos: new THREE.Vector3(-0.275, -0.075, -0.44),
        armDir: new THREE.Vector3(0.14, 0.1, -0.26).normalize(),
        wristRot: new THREE.Euler(-0.08, 0.04, 0),
        palmRot: new THREE.Euler(0.16, 0.08, -Math.PI + 0.14),
        fingerBaseCurl: 1.18,
        fingerMidCurl: 1.35,
        thumbRot: new THREE.Euler(0.62, 0.18, -0.32),
        thumbMidRot: new THREE.Euler(0.82, -0.22, 0),
        gripOffsetInPalm: new THREE.Vector3(0, 0.028, -0.086),
        containerRotInRoot: new THREE.Euler(0.42, 0.26, 0.08),
        containerScale: 0.42
      };
    }
    if (mode === 'woven') {
      return {
        wristPos: new THREE.Vector3(-0.34, -0.155, -0.38),
        armDir: new THREE.Vector3(0.03, 0.01, -0.27).normalize(),
        armRoll: -1.26,
        wristRot: new THREE.Euler(0.02, 0.0, 0),
        palmRot: new THREE.Euler(-0.14, 0.0, 0),
        fingerBaseCurl: 0.26,
        fingerMidCurl: 0.32,
        fingerCurls: [
          { base: 0.2, mid: 0.24 }, // Index: ~11° / 14° flush under braided rim
          { base: 0.24, mid: 0.3 }, // Middle: ~14° / 17°
          { base: 0.29, mid: 0.35 }, // Ring: ~17° / 20°
          { base: 0.34, mid: 0.4 } // Pinky: ~19° / 23° hugging tapered lower wall
        ],
        thumbRot: new THREE.Euler(0.32, -0.04, 0.08),
        thumbMidRot: new THREE.Euler(0.4, -0.06, 0),
        gripOffsetInPalm: new THREE.Vector3(-0.034, 0.022, -0.088),
        containerRotInRoot: new THREE.Euler(0.22, -0.04, -0.02),
        containerScale: 0.36
      };
    }
    // Jumbo Cane Topli
    return {
      wristPos: new THREE.Vector3(-0.355, -0.145, -0.39),
      armDir: new THREE.Vector3(0.03, 0.01, -0.27).normalize(),
      armRoll: -1.28,
      wristRot: new THREE.Euler(0.02, 0.0, 0),
      palmRot: new THREE.Euler(-0.1, 0.0, 0),
      fingerBaseCurl: 0.58,
      fingerMidCurl: 0.68,
      fingerCurls: [
        { base: 0.56, mid: 0.7 },
        { base: 0.62, mid: 0.74 },
        { base: 0.56, mid: 0.66 },
        { base: 0.5, mid: 0.58 }
      ],
      thumbRot: new THREE.Euler(0.36, -0.02, 0.12),
      thumbMidRot: new THREE.Euler(0.46, -0.08, 0),
      gripOffsetInPalm: new THREE.Vector3(-0.022, 0.024, -0.095),
      containerRotInRoot: new THREE.Euler(0.24, -0.08, -0.02),
      containerScale: 0.31
    };
  }

  private applyLeftArmPose(
    pose: LeftPoseConfig,
    motionOffset: THREE.Vector3,
    motionRot: THREE.Euler,
    scalePulse: number,
    pendulumX: number,
    pendulumZ: number,
    tier: BucketTier | null
  ): void {
    this.scratchLookMat.lookAt(this.scratchOrigin, pose.armDir, this.scratchUp);
    const baseArmQuat = this.scratchQuatA.setFromRotationMatrix(this.scratchLookMat);
    if (pose.armRoll) {
      baseArmQuat.multiply(this.scratchQuatB.setFromAxisAngle(this.scratchZAxis, pose.armRoll));
    }
    const motionQuat = this.scratchQuatC.setFromEuler(motionRot);

    // Keep forearm anchored smoothly from lower-left while wrist+hand+bucket tilt rigidly during pour
    const targetWrist = this.scratchVecB.copy(pose.wristPos).add(motionOffset);
    const armElbow = targetWrist.addScaledVector(pose.armDir, -0.31);

    this.leftArmRoot.position.copy(armElbow);
    this.leftArmRoot.quaternion.copy(baseArmQuat);
    this.leftArmRoot.scale.setScalar(scalePulse);

    const qWristBase = this.scratchQuatD.setFromEuler(pose.wristRot);
    const qMotionInArm = this.scratchQuatE
      .copy(baseArmQuat)
      .invert()
      .multiply(motionQuat)
      .multiply(baseArmQuat);
    this.leftWristBridge.quaternion.copy(qMotionInArm).multiply(qWristBase);
    this.leftPalm.rotation.copy(pose.palmRot);

    for (let i = 0; i < this.leftFingerJoints.length; i++) {
      const f = this.leftFingerJoints[i];
      const curl = pose.fingerCurls?.[i];
      f.root.rotation.x = curl ? curl.base : pose.fingerBaseCurl;
      f.mid.rotation.x = curl ? curl.mid : pose.fingerMidCurl;
    }
    this.leftThumbPivot.rotation.copy(pose.thumbRot);
    this.leftThumbMid.rotation.copy(pose.thumbMidRot);

    if (tier === null) {
      this.leftHandCashewGroup.visible = true;
      this.leftContainerMount.visible = false;
      this.leftContainerPendulum.rotation.set(0, 0, 0);
      return;
    }

    this.leftHandCashewGroup.visible = false;
    this.leftContainerMount.visible = true;

    const qWrist = this.scratchQuatD.setFromEuler(pose.wristRot);
    const qPalm = this.scratchQuatE.setFromEuler(pose.palmRot);
    const qPalmBaseInRoot = this.scratchQuatB.copy(baseArmQuat).multiply(qWrist).multiply(qPalm);
    const qContainerInRoot = this.scratchQuatC.setFromEuler(pose.containerRotInRoot);

    this.leftContainerMount.position.copy(pose.gripOffsetInPalm);
    this.leftContainerMount.quaternion.copy(qPalmBaseInRoot).invert().multiply(qContainerInRoot);

    const anchor = this.bucketRig.getCarryGripAnchor(tier);
    this.bucketRig.root.scale.setScalar(pose.containerScale);
    this.bucketRig.root.position.copy(anchor.position).multiplyScalar(-pose.containerScale);
    this.leftContainerPendulum.rotation.set(pendulumX, 0, pendulumZ);
  }

  private updateLeftArm(dt: number, moveSpeed: number, gameState: GameState): void {
    const isMoving = moveSpeed > 0.2;

    if (!gameState.hasBucket) {
      this.bucketLiftAlpha = 0;
      const targetLift = gameState.carriedCashews > 0 || this.leftHandDumpTimer > 0 ? 1 : 0;
      this.leftHandLiftAlpha = THREE.MathUtils.lerp(
        this.leftHandLiftAlpha,
        targetLift,
        Math.min(1, dt * 15)
      );

      this.leftArmRoot.visible = this.leftHandLiftAlpha > 0.02;
      if (!this.leftArmRoot.visible) return;

      const sig = gameState.bucketCashews
        .slice(0, 5)
        .map((c) => `${c.colorType[0]}${c.isHeirloom ? 'w' : 's'}`)
        .join('');
      if (sig !== this.lastHandfulSignature) {
        this.lastHandfulSignature = sig;
        for (let i = 0; i < this.leftHandCashewSlots.length; i++) {
          const slot = this.leftHandCashewSlots[i];
          if (i < gameState.carriedCashews) {
            slot.group.visible = true;
            const item = gameState.bucketCashews[i];
            const col = item?.colorType ?? 'yellow';
            const isWild = item?.isHeirloom ?? false;
            slot.group.scale.setScalar(isWild ? 0.56 : 0.48);
            slot.bonda.material = isWild
              ? col === 'yellow'
                ? this.wildYellowMat
                : this.wildRedMat
              : col === 'yellow'
                ? this.yellowMat
                : this.redMat;
          } else {
            slot.group.visible = false;
          }
        }
      }

      const stowDropY = (1 - this.leftHandLiftAlpha) * -0.26;
      const walkSwayX = isMoving ? Math.sin(this.walkBobPhase * 0.5) * 0.007 : 0;
      const walkSwayY = isMoving ? Math.cos(this.walkBobPhase) * 0.006 : 0;

      let catchY = 0;
      if (this.leftHandCatchTimer > 0) {
        this.leftHandCatchTimer = Math.max(0, this.leftHandCatchTimer - dt);
        catchY = -Math.sin((this.leftHandCatchTimer / 0.16) * Math.PI) * 0.018;
      }

      let dumpX = 0;
      let dumpY = 0;
      let dumpZ = 0;
      let dumpRotX = 0;
      let dumpRotZ = 0;
      if (this.leftHandDumpTimer > 0) {
        this.leftHandDumpTimer = Math.max(0, this.leftHandDumpTimer - dt);
        const t = Math.sin((this.leftHandDumpTimer / this.leftHandDumpDuration) * Math.PI);
        dumpX = t * 0.14;
        dumpY = -t * 0.02;
        dumpZ = -t * 0.09;
        dumpRotX = -t * 0.45;
        dumpRotZ = -t * 0.78;
      }

      const pose = this.leftPoseConfigs.handful;
      this.applyLeftArmPose(
        pose,
        this.scratchVecA.set(walkSwayX + dumpX, stowDropY + walkSwayY + catchY + dumpY, dumpZ),
        this.scratchEuler.set(dumpRotX, 0, dumpRotZ),
        1,
        0,
        0,
        null
      );
      return;
    }

    // Carried Bucket / Topli
    this.leftHandLiftAlpha = 0;
    const targetLift = gameState.bucketState === 'carried' ? 1 : 0;
    this.bucketLiftAlpha = THREE.MathUtils.lerp(
      this.bucketLiftAlpha,
      targetLift,
      Math.min(1, dt * 15)
    );

    this.leftArmRoot.visible = this.bucketLiftAlpha > 0.02;
    if (!this.leftArmRoot.visible) return;

    const tier = gameState.bucketTier;
    this.bucketRig.syncCashewPile(tier, gameState.bucketCount, gameState.bucketCashews);
    this.bucketRig.setHandleFold(0);

    const stowDropY = (1 - this.bucketLiftAlpha) * -0.28;
    const walkSwayX = isMoving ? Math.sin(this.walkBobPhase * 0.5) * 0.008 : 0;
    const walkSwayY = isMoving ? Math.cos(this.walkBobPhase) * 0.007 : 0;

    let pourX = 0;
    let pourY = 0;
    let pourZ = 0;
    let pourRotX = 0;
    let pourRotZ = 0;
    if (this.bucketPourTimer > 0) {
      this.bucketPourTimer = Math.max(0, this.bucketPourTimer - dt);
      const t = Math.sin((this.bucketPourTimer / this.bucketPourDuration) * Math.PI);
      pourX = t * 0.15;
      pourY = t * 0.08;
      pourZ = -t * 0.08;
      pourRotX = -t * 0.52;
      pourRotZ = -t * 0.85;
    }

    let pulseScale = 1;
    let pulseY = 0;
    if (this.bucketPulseTimer > 0) {
      this.bucketPulseTimer = Math.max(0, this.bucketPulseTimer - dt);
      const p = Math.sin((this.bucketPulseTimer / 0.46) * Math.PI * 2);
      pulseScale = 1 + Math.abs(p) * 0.07;
      pulseY = Math.abs(p) * 0.028;
    }

    let catchY = 0;
    if (this.bucketCatchTimer > 0) {
      this.bucketCatchTimer = Math.max(0, this.bucketCatchTimer - dt);
      catchY = -Math.sin((this.bucketCatchTimer / 0.16) * Math.PI) * 0.022;
    }

    // Subtle pendulum sway on the hanging Paint Bucket synced to walk bob
    let pendulumX = 0;
    let pendulumZ = 0;
    if (tier === 'paint' && this.bucketPourTimer <= 0) {
      const swayAmp = isMoving ? 0.055 : 0.012;
      pendulumZ = Math.sin(this.walkBobPhase * 0.5 - 0.4) * swayAmp;
      pendulumX = Math.cos(this.walkBobPhase - 0.3) * swayAmp * 0.6;
    }

    const pose = this.leftPoseConfigs[tier];
    this.applyLeftArmPose(
      pose,
      this.scratchVecA.set(walkSwayX + pourX, stowDropY + walkSwayY + pourY + pulseY + catchY, pourZ),
      this.scratchEuler.set(pourRotX, 0, pourRotZ),
      pulseScale,
      pendulumX,
      pendulumZ,
      tier
    );
  }

  private rebuildSkeweredStack(gameState: GameState): void {
    while (this.skeweredGroup.children.length > 0) {
      this.skeweredGroup.remove(this.skeweredGroup.children[0]);
    }

    const spacing = gameState.nailCapacity >= 10 ? 0.025 : gameState.nailCapacity >= 6 ? 0.036 : 0.046;

    gameState.skewered.forEach((item, i) => {
      const g = new THREE.Group();
      const mat = item.isHeirloom
        ? item.colorType === 'yellow'
          ? this.wildYellowMat
          : this.wildRedMat
        : item.colorType === 'yellow'
          ? this.yellowMat
          : this.redMat;
      const b = new THREE.Mesh(this.bondaGeo, mat);
      const n = new THREE.Mesh(this.nutGeo, this.nutMat);
      n.position.y = -0.05;
      g.add(b, n);
      if (item.isHeirloom) {
        g.scale.setScalar(1.16);
      }

      g.rotation.set(Math.PI * 0.42, i * 0.9, 0.25);
      g.position.set(0, 0, -0.16 + i * spacing);
      this.skeweredGroup.add(g);
    });
  }
}

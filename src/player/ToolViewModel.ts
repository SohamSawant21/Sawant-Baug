import * as THREE from 'three';
import { BucketVisualRig } from '../entities/BucketManager';
import { GameState, ToolMode } from '../game/GameState';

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
  private readonly leftBucketPivot = new THREE.Group();
  private readonly bucketRig = new BucketVisualRig(false);
  private readonly leftHandfulPivot = new THREE.Group();
  private readonly leftHandCashewSlots: { group: THREE.Group; bonda: THREE.Mesh }[] = [];

  private readonly bondaGeo: THREE.LatheGeometry;
  private readonly nutGeo: THREE.TubeGeometry;
  private readonly yellowMat: THREE.MeshStandardMaterial;
  private readonly redMat: THREE.MeshStandardMaterial;
  private readonly nutMat: THREE.MeshStandardMaterial;

  private walkBobPhase = 0;
  private jabTimer = 0;
  private jabDuration = 0.2;
  private recoilTimer = 0;
  private flickTimer = 0;
  private cleanTimer = 0;
  private grabTimer = 0;
  private hookShakeTimer = 0;
  private bucketPourTimer = 0;
  private bucketPulseTimer = 0;
  private bucketCatchTimer = 0;
  private bucketLiftAlpha = 0;
  private leftHandLiftAlpha = 0;
  private leftHandCatchTimer = 0;
  private leftHandDumpTimer = 0;

  private currentFlipAngle = 0;
  private targetFlipAngle = 0;
  private lastSkewerSignature = '';
  private lastHandfulSignature = '';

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
    this.nutMat = new THREE.MeshStandardMaterial({ color: 0x5c4e45, roughness: 0.72 });

    this.buildBareHands();
    this.buildBambooPole();
    this.buildLeftHandBucket();
    this.buildLeftHandful();
  }

  private buildLeftHandful(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d4b, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cf, roughness: 0.86 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: 0xe2d2b5, roughness: 0.88 });

    this.leftHandfulPivot.position.set(-0.22, -0.16, -0.42);
    this.leftHandfulPivot.rotation.set(0.22, -0.24, -0.28);
    this.leftHandfulPivot.visible = false;

    // Left forearm + rolled sleeve entering from bottom-left
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.16, 10), shirtMat);
    sleeve.rotation.set(Math.PI * 0.42, 0, -0.32);
    sleeve.position.set(-0.135, -0.075, 0.22);
    this.leftHandfulPivot.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.011, 7, 12), cuffMat);
    cuff.rotation.set(Math.PI * 0.42, 0, -0.32);
    cuff.position.set(-0.105, -0.048, 0.155);
    this.leftHandfulPivot.add(cuff);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.039, 0.17, 10), skinMat);
    forearm.rotation.set(Math.PI * 0.42, 0, -0.32);
    forearm.position.set(-0.065, -0.028, 0.095);
    this.leftHandfulPivot.add(forearm);

    const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), skinMat);
    wrist.scale.set(1.05, 0.72, 1.15);
    wrist.position.set(-0.02, -0.008, 0.035);
    this.leftHandfulPivot.add(wrist);

    // Cupped palm facing upward/inward
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), skinMat);
    palm.scale.set(1.08, 0.38, 1.14);
    palm.position.set(0.005, -0.008, -0.015);
    this.leftHandfulPivot.add(palm);

    // 4 curled fingers cradling the front/outer lip of the cupped hand
    const fingerOffsets = [
      { x: -0.034, z: -0.058, len: 0.042, r: 0.0085 },
      { x: -0.012, z: -0.064, len: 0.046, r: 0.0088 },
      { x: 0.011, z: -0.062, len: 0.042, r: 0.0084 },
      { x: 0.032, z: -0.054, len: 0.035, r: 0.0076 }
    ];
    for (const f of fingerOffsets) {
      const fRoot = new THREE.Group();
      fRoot.position.set(f.x, -0.005, f.z);
      fRoot.rotation.x = 0.72; // curl up toward camera to form a cup

      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 0.84, f.r, f.len * 0.56, 7), skinMat);
      seg1.rotation.x = Math.PI / 2;
      seg1.position.z = -f.len * 0.28;
      fRoot.add(seg1);

      const tipJoint = new THREE.Group();
      tipJoint.position.z = -f.len * 0.56;
      tipJoint.rotation.x = 0.68;

      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 0.65, f.r * 0.84, f.len * 0.44, 7), skinMat);
      seg2.rotation.x = Math.PI / 2;
      seg2.position.z = -f.len * 0.22;
      tipJoint.add(seg2);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.65, 6, 5), skinMat);
      tip.position.z = -f.len * 0.44;
      tipJoint.add(tip);

      fRoot.add(tipJoint);
      this.leftHandfulPivot.add(fRoot);
    }

    // Thumb tucked along inner-right edge of cupped palm
    const thumb = new THREE.Group();
    thumb.position.set(0.046, 0.0, 0.0);
    thumb.rotation.set(0.45, -0.55, -0.55);
    const tSeg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.044, 7), skinMat);
    tSeg.rotation.x = Math.PI / 2;
    tSeg.position.z = -0.022;
    thumb.add(tSeg);
    const tTip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), skinMat);
    tTip.position.z = -0.044;
    thumb.add(tTip);
    this.leftHandfulPivot.add(thumb);

    // 5 visible cashew slots cradled inside the cupped palm
    const cashewPositions: [number, number, number, number][] = [
      [0.0, 0.024, -0.018, 0.3],
      [-0.027, 0.026, -0.002, 1.4],
      [0.025, 0.026, 0.002, 2.3],
      [-0.011, 0.049, -0.012, 0.9],
      [0.015, 0.048, -0.025, 2.8]
    ];
    for (const [cx, cy, cz, rotY] of cashewPositions) {
      const slot = new THREE.Group();
      const bonda = new THREE.Mesh(this.bondaGeo, this.yellowMat);
      const nut = new THREE.Mesh(this.nutGeo, this.nutMat);
      nut.position.y = -0.05;
      slot.add(bonda, nut);
      slot.scale.setScalar(0.6);
      slot.position.set(cx, cy, cz);
      slot.rotation.set(0.85, rotY, 0.25);
      slot.visible = false;
      this.leftHandfulPivot.add(slot);
      this.leftHandCashewSlots.push({ group: slot, bonda });
    }

    this.root.add(this.leftHandfulPivot);
  }

  private buildLeftHandBucket(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xa46d4b, roughness: 0.72 });
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0xf0e4cf, roughness: 0.86 });

    this.leftBucketPivot.position.set(-0.30, -0.27, -0.48);
    this.bucketRig.root.scale.setScalar(0.48);
    this.bucketRig.setHandleFold(0);
    this.leftBucketPivot.add(this.bucketRig.root);

    // Subtle left-hand grip at the rim/handle base for grounded first-person feel
    const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 9, 7), skinMat);
    leftHand.scale.set(0.95, 0.75, 1.15);
    leftHand.position.set(-0.075, 0.135, 0.045);
    this.leftBucketPivot.add(leftHand);

    const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.16, 10), skinMat);
    leftForearm.rotation.set(Math.PI * 0.36, 0, -0.35);
    leftForearm.position.set(-0.115, 0.085, 0.11);
    this.leftBucketPivot.add(leftForearm);

    const leftSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.12, 10), sleeveMat);
    leftSleeve.rotation.set(Math.PI * 0.36, 0, -0.35);
    leftSleeve.position.set(-0.145, 0.045, 0.185);
    this.leftBucketPivot.add(leftSleeve);

    this.root.add(this.leftBucketPivot);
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

  public triggerFlip(mode: ToolMode): void {
    this.targetFlipAngle = mode === 'hook' ? Math.PI : 0;
  }

  public triggerBucketPour(): void {
    this.bucketPourTimer = 0.42;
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

  public triggerLeftHandDump(): void {
    this.leftHandDumpTimer = 0.34;
  }

  public getTipWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    const pos = new THREE.Vector3(0.18, -0.12, -1.05);
    pos.applyMatrix4(mainCamera.matrixWorld);
    return pos;
  }

  public getBasketWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    const pos = new THREE.Vector3(-0.3, -0.15, -0.48);
    pos.applyMatrix4(mainCamera.matrixWorld);
    return pos;
  }

  public getLeftHandWorldPosition(mainCamera: THREE.Camera): THREE.Vector3 {
    const pos = new THREE.Vector3(-0.25, -0.18, -0.44);
    pos.applyMatrix4(mainCamera.matrixWorld);
    return pos;
  }

  public update(dt: number, moveSpeed: number, gameState: GameState): void {
    const hasStick = gameState.hasBambooStick;
    this.handsGroup.visible = !hasStick;
    this.polePivot.visible = hasStick;

    if (hasStick) {
      const hasLong = gameState.hasUpgrade('long_nail');
      const hasFork = gameState.hasUpgrade('multi_prong');
      this.nail3Group.visible = !hasLong && !hasFork;
      this.nailLongGroup.visible = hasLong && !hasFork;
      this.nailForkGroup.visible = hasFork;
      this.hookGroup.visible = gameState.hasBranchHook;
      this.clogGroup.visible = gameState.isNailClogged;

      const sig = gameState.skewered.map((s) => s.colorType[0]).join('');
      if (sig !== this.lastSkewerSignature) {
        this.lastSkewerSignature = sig;
        this.rebuildSkeweredStack(gameState);
      }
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
    let rotZ = 0;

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
    this.polePivot.rotation.set(0.18 + rotX, -0.14 + this.currentFlipAngle, 0.06 + rotZ);

    this.updateLeftBucket(dt, moveSpeed, gameState);
    this.updateLeftHandful(dt, moveSpeed, gameState);
  }

  private updateLeftHandful(dt: number, moveSpeed: number, gameState: GameState): void {
    if (gameState.hasBucket) {
      this.leftHandLiftAlpha = 0;
      this.leftHandfulPivot.visible = false;
      return;
    }

    const targetLift = gameState.carriedCashews > 0 || this.leftHandDumpTimer > 0 ? 1 : 0;
    this.leftHandLiftAlpha = THREE.MathUtils.lerp(
      this.leftHandLiftAlpha,
      targetLift,
      Math.min(1, dt * 15)
    );

    this.leftHandfulPivot.visible = this.leftHandLiftAlpha > 0.02;
    if (!this.leftHandfulPivot.visible) return;

    const sig = gameState.bucketCashews.slice(0, 5).map((c) => c[0]).join('');
    if (sig !== this.lastHandfulSignature) {
      this.lastHandfulSignature = sig;
      for (let i = 0; i < this.leftHandCashewSlots.length; i++) {
        const slot = this.leftHandCashewSlots[i];
        if (i < gameState.carriedCashews) {
          slot.group.visible = true;
          const col = gameState.bucketCashews[i] ?? 'yellow';
          slot.bonda.material = col === 'yellow' ? this.yellowMat : this.redMat;
        } else {
          slot.group.visible = false;
        }
      }
    }

    const stowDropY = (1 - this.leftHandLiftAlpha) * -0.24;
    const walkSwayX = moveSpeed > 0.2 ? Math.sin(this.walkBobPhase * 0.5) * 0.007 : 0;
    const walkSwayY = moveSpeed > 0.2 ? Math.cos(this.walkBobPhase) * 0.006 : 0;

    let catchY = 0;
    if (this.leftHandCatchTimer > 0) {
      this.leftHandCatchTimer = Math.max(0, this.leftHandCatchTimer - dt);
      catchY = -Math.sin((this.leftHandCatchTimer / 0.16) * Math.PI) * 0.02;
    }

    let dumpX = 0;
    let dumpY = 0;
    let dumpZ = 0;
    let dumpRotX = 0;
    let dumpRotZ = 0;
    if (this.leftHandDumpTimer > 0) {
      this.leftHandDumpTimer = Math.max(0, this.leftHandDumpTimer - dt);
      const t = Math.sin((this.leftHandDumpTimer / 0.34) * Math.PI);
      dumpX = t * 0.14;
      dumpY = -t * 0.03;
      dumpZ = -t * 0.1;
      dumpRotX = -t * 0.55;
      dumpRotZ = -t * 0.72;
    }

    this.leftHandfulPivot.position.set(
      -0.22 + walkSwayX + dumpX,
      -0.16 + stowDropY + walkSwayY + catchY + dumpY,
      -0.42 + dumpZ
    );
    this.leftHandfulPivot.rotation.set(
      0.22 + dumpRotX,
      -0.24,
      -0.28 + dumpRotZ
    );
  }

  private updateLeftBucket(dt: number, moveSpeed: number, gameState: GameState): void {
    if (!gameState.hasBucket) {
      this.bucketLiftAlpha = 0;
      this.leftBucketPivot.visible = false;
      return;
    }
    const targetLift = gameState.bucketState === 'carried' ? 1 : 0;
    this.bucketLiftAlpha = THREE.MathUtils.lerp(
      this.bucketLiftAlpha,
      targetLift,
      Math.min(1, dt * 15)
    );

    this.leftBucketPivot.visible = this.bucketLiftAlpha > 0.02;
    if (!this.leftBucketPivot.visible) return;

    const tier = gameState.bucketTier;
    this.bucketRig.syncCashewPile(tier, gameState.bucketCount, gameState.bucketCashews);
    this.bucketRig.setHandleFold(0);

    const tierScale = tier === 'jumbo' ? 0.42 : tier === 'woven' ? 0.45 : 0.49;
    this.bucketRig.root.scale.setScalar(tierScale);

    const tierOffsetX = tier === 'jumbo' ? -0.335 : tier === 'woven' ? -0.315 : -0.29;
    const stowDropY = (1 - this.bucketLiftAlpha) * -0.28;
    const walkSwayX = moveSpeed > 0.2 ? Math.sin(this.walkBobPhase * 0.5) * 0.008 : 0;
    const walkSwayY = moveSpeed > 0.2 ? Math.cos(this.walkBobPhase) * 0.007 : 0;

    let pourX = 0;
    let pourY = 0;
    let pourZ = 0;
    let pourRotX = 0;
    let pourRotZ = 0;

    if (this.bucketPourTimer > 0) {
      this.bucketPourTimer = Math.max(0, this.bucketPourTimer - dt);
      const t = Math.sin((this.bucketPourTimer / 0.42) * Math.PI);
      pourX = t * 0.16;
      pourY = t * 0.09;
      pourZ = -t * 0.08;
      pourRotX = -t * 0.65;
      pourRotZ = -t * 0.95;
    }

    let pulseScale = 1;
    let pulseY = 0;
    if (this.bucketPulseTimer > 0) {
      this.bucketPulseTimer = Math.max(0, this.bucketPulseTimer - dt);
      const p = Math.sin((this.bucketPulseTimer / 0.46) * Math.PI * 2);
      pulseScale = 1 + Math.abs(p) * 0.09;
      pulseY = Math.abs(p) * 0.035;
    }

    let catchY = 0;
    if (this.bucketCatchTimer > 0) {
      this.bucketCatchTimer = Math.max(0, this.bucketCatchTimer - dt);
      catchY = -Math.sin((this.bucketCatchTimer / 0.16) * Math.PI) * 0.025;
    }

    this.leftBucketPivot.position.set(
      tierOffsetX + walkSwayX + pourX,
      -0.27 + stowDropY + walkSwayY + pourY + pulseY + catchY,
      -0.48 + pourZ
    );
    this.leftBucketPivot.rotation.set(
      0.24 + pourRotX,
      0.22,
      -0.1 + pourRotZ
    );
    this.leftBucketPivot.scale.setScalar(pulseScale);
  }

  private rebuildSkeweredStack(gameState: GameState): void {
    while (this.skeweredGroup.children.length > 0) {
      this.skeweredGroup.remove(this.skeweredGroup.children[0]);
    }

    const spacing = gameState.nailCapacity >= 10 ? 0.025 : gameState.nailCapacity >= 6 ? 0.036 : 0.046;

    gameState.skewered.forEach((item, i) => {
      const g = new THREE.Group();
      const b = new THREE.Mesh(this.bondaGeo, item.colorType === 'yellow' ? this.yellowMat : this.redMat);
      const n = new THREE.Mesh(this.nutGeo, this.nutMat);
      n.position.y = -0.05;
      g.add(b, n);

      g.rotation.set(Math.PI * 0.42, i * 0.9, 0.25);
      g.position.set(0, 0, -0.16 + i * spacing);
      this.skeweredGroup.add(g);
    });
  }
}

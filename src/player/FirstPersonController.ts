import * as THREE from 'three';
import { SoundEngine } from '../audio/SoundEngine';
import { BucketManager } from '../entities/BucketManager';
import { CashewManager, HitPart } from '../entities/CashewManager';
import { CashewColorType, DEMO_GOAL_RUPEES, GameState, MANDI_BONUSES, WILD_KOKUM_VALUE } from '../game/GameState';
import { InteractableType, OrchardScene } from '../world/OrchardScene';
import { ToolViewModel } from './ToolViewModel';

export interface CrosshairContext {
  kind: 'default' | 'bonda' | 'nut' | 'rotten' | 'interact';
  hint: string;
}

export interface ControllerCallbacks {
  onInteract: (type: InteractableType) => void;
  onQuickShop: () => void;
  onToast: (message: string, tone?: 'normal' | 'warn' | 'good') => void;
  onFloatingPopup: (text: string, tone?: 'gold' | 'good' | 'warn') => void;
  onToggleDebug: () => void;
  onPointerLockChange: (locked: boolean) => void;
  onHitFlash: () => void;
  onTutorialStepComplete: (finishedAll: boolean) => void;
  onPulseBucketMarker: () => void;
  isGameplayActive: () => boolean;
  isTransitioning?: () => boolean;
  onBalanceEarned?: () => void;
}

export class FirstPersonController {
  public readonly camera: THREE.PerspectiveCamera;
  public isLocked = false;
  public hitStopTimer = 0;

  private readonly canvas: HTMLCanvasElement;
  private readonly orchard: OrchardScene;
  private readonly cashews: CashewManager;
  private readonly buckets: BucketManager;
  private readonly gameState: GameState;
  private readonly viewModel: ToolViewModel;
  private readonly sound: SoundEngine;
  private readonly callbacks: ControllerCallbacks;

  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNDC = new THREE.Vector2(0, 0);
  private readonly scratchForward = new THREE.Vector3();
  private readonly scratchRight = new THREE.Vector3();
  private readonly scratchMoveDir = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly scratchOccluders: THREE.Object3D[] = [];
  private readonly scratchCanopies: THREE.Object3D[] = [];

  private yaw = 0;
  private pitch = -0.12;
  private eyeHeight = 1.65;
  private pitchKick = 0;
  private rollKick = 0;
  private fovOffset = 0;

  private keys = new Set<string>();
  private stepTimer = 0;
  private autoFlickPendingTimer = -1;

  public currentContext: CrosshairContext = { kind: 'default', hint: '' };
  private hoveredInteractable: InteractableType | null = null;
  private hoveredBucket = false;
  private hoveredTreeId: number | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    orchard: OrchardScene,
    cashews: CashewManager,
    buckets: BucketManager,
    gameState: GameState,
    viewModel: ToolViewModel,
    sound: SoundEngine,
    callbacks: ControllerCallbacks
  ) {
    this.canvas = canvas;
    this.orchard = orchard;
    this.cashews = cashews;
    this.buckets = buckets;
    this.gameState = gameState;
    this.viewModel = viewModel;
    this.sound = sound;
    this.callbacks = callbacks;

    this.camera = new THREE.PerspectiveCamera(
      70,
      window.innerWidth / window.innerHeight,
      0.08,
      450
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.65, 11.2);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    this.bindEvents();
  }

  public async requestLock(): Promise<boolean> {
    this.sound.unlock();
    if (document.pointerLockElement === this.canvas) {
      this.isLocked = true;
      return true;
    }
    try {
      const maybePromise = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.then === 'function') {
        await maybePromise;
      }
      const locked = document.pointerLockElement === this.canvas;
      this.isLocked = locked;
      return locked;
    } catch {
      this.isLocked = document.pointerLockElement === this.canvas;
      return false;
    }
  }

  public releaseLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  public setPose(x: number, z: number, yaw: number, pitch: number): void {
    this.camera.position.x = x;
    this.camera.position.z = z;
    this.yaw = yaw;
    this.pitch = pitch;
  }

  public resetRuntimeState(): void {
    this.autoFlickPendingTimer = -1;
    this.hitStopTimer = 0;
    this.pitchKick = 0;
    this.rollKick = 0;
    this.fovOffset = 0;
    this.viewModel.triggerFlip('nail', true);
  }

  private lastNightfallToastTime = 0;
  private lastLeafSweeperToastTime = 0;

  private notifyNightfallLocked(): void {
    const now = performance.now();
    if (now - this.lastNightfallToastTime >= 1100) {
      this.lastNightfallToastTime = now;
      this.callbacks.onToast(
        'Too dark to pick — head to the verandah and weigh your harvest',
        'warn'
      );
    }
  }

  private notifyLeafSweeperRequired(): void {
    const now = performance.now();
    if (now - this.lastLeafSweeperToastTime >= 1100) {
      this.lastLeafSweeperToastTime = now;
      this.callbacks.onToast(
        'Dry leaves stacked deep — buy Bamboo Leaf-Sweeper in Workbench Shop',
        'warn'
      );
    }
  }

  private handleLeafMoundAction(moundId: number): void {
    if (!this.gameState.hasLeafSweeper) {
      if (this.gameState.hasBambooStick) {
        this.viewModel.triggerJab(this.gameState.jabSpeedMultiplier);
      } else {
        this.viewModel.triggerGrab();
      }
      this.cashews.nudgeLeafMound(moundId);
      this.sound.playLeafNudge();
      this.notifyLeafSweeperRequired();
      return;
    }

    this.viewModel.triggerLeafSweep();
    const res = this.cashews.sweepLeafMound(moundId);
    if (res.spotIndex >= 0) {
      this.gameState.markLeafMoundSwept(res.spotIndex);
    }
    this.sound.playLeafSweep();
    this.pitchKick = -0.015;
    this.rollKick = 0.022;

    if (res.kokumRevealed > 0) {
      this.callbacks.onFloatingPopup(
        `+${res.cashewsRevealed} Kaju · +${res.kokumRevealed} Kokum!`,
        'gold'
      );
      this.callbacks.onToast(
        `Swept leaves! Uncovered ${res.cashewsRevealed} Wild Kaju & ${res.kokumRevealed} Wild Kokum`,
        'good'
      );
    } else if (res.cashewsRevealed > 0) {
      this.callbacks.onFloatingPopup(`+${res.cashewsRevealed} Wild Kaju`, 'good');
      this.callbacks.onToast(
        `Swept leaves! Uncovered ${res.cashewsRevealed} Wild Dongar Kaju`,
        'good'
      );
    }
  }

  private handleKokumAction(kokumId: number): void {
    if (this.gameState.hasBambooStick) {
      this.viewModel.triggerJab(this.gameState.jabSpeedMultiplier);
    } else {
      this.viewModel.triggerGrab();
    }
    const pos = this.cashews.collectKokum(kokumId);
    if (!pos) return;
    this.gameState.earnInstantRupees(WILD_KOKUM_VALUE);
    this.cashews.spawnJuiceBurst(pos, 'red', true);
    this.sound.playKokumPluck();
    this.pitchKick = -0.01;
    this.callbacks.onFloatingPopup(`Wild Kokum +₹${WILD_KOKUM_VALUE}`, 'gold');
    this.callbacks.onToast(`Foraged ripe Wild Kokum (+₹${WILD_KOKUM_VALUE})!`, 'good');
    this.callbacks.onBalanceEarned?.();
  }

  private get canProcessGameplayInput(): boolean {
    return this.isLocked && this.callbacks.isGameplayActive();
  }

  private bindEvents(): void {
    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.canvas;
      if (!this.isLocked) {
        this.keys.clear();
      }
      this.callbacks.onPointerLockChange(this.isLocked);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.canProcessGameplayInput) return;
      const sens = 0.0021;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI * 0.46, Math.PI * 0.44);
    });

    window.addEventListener('keydown', (e) => {
      if (this.callbacks.isTransitioning?.()) return;

      if (e.code === 'KeyP' && e.shiftKey && !e.repeat) {
        this.callbacks.onToggleDebug();
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        this.gameState.isMuted = !this.gameState.isMuted;
        this.sound.setMuted(this.gameState.isMuted);
        this.gameState.save();
        return;
      }

      if (!this.canProcessGameplayInput) return;

      this.keys.add(e.code);
      if (e.repeat) return;

      if (
        e.code === 'KeyC' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight' ||
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight'
      ) {
        this.gameState.isCrouching = !this.gameState.isCrouching;
      } else if (e.code === 'KeyQ') {
        if (this.gameState.hasBambooStick && this.gameState.hasBranchHook) {
          this.gameState.toolMode = this.gameState.toolMode === 'nail' ? 'hook' : 'nail';
          if (this.gameState.toolMode === 'hook') {
            this.autoFlickPendingTimer = -1;
          }
          this.viewModel.triggerFlip(this.gameState.toolMode);
          this.sound.playFlipTool();
          this.callbacks.onToast(
            this.gameState.toolMode === 'hook' ? 'Branch-Shaker Hook' : 'Bamboo Nail-Stick'
          );
        }
      } else if (e.code === 'KeyG') {
        this.toggleBucketPlacement();
      } else if (e.code === 'KeyE') {
        if (this.hoveredBucket) {
          this.pickUpPlacedBucket();
        } else if (this.hoveredInteractable) {
          this.callbacks.onInteract(this.hoveredInteractable);
        }
      } else if (e.code === 'KeyB') {
        const distToBench = this.camera.position.distanceTo(this.orchard.workbenchPos);
        if (distToBench <= 7.5) {
          this.callbacks.onQuickShop();
        } else {
          this.callbacks.onToast('Move closer to the Workbench', 'warn');
        }
      } else if (e.code === 'KeyR') {
        if (this.gameState.isNailClogged) {
          this.tryCleanRottenClog();
        } else if (this.gameState.hasBambooStick && this.gameState.skewered.length > 0) {
          this.performFlickToBasket();
        }
      } else if (e.code === 'KeyF') {
        if (this.gameState.isNailClogged) {
          this.tryCleanRottenClog();
        } else if (this.gameState.hasBambooStick && this.gameState.skewered.length > 0) {
          this.performFlickToBasket();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.canProcessGameplayInput || this.hitStopTimer > 0) return;
      if (e.button === 0) {
        this.handlePrimaryAction();
      } else if (e.button === 2) {
        this.handleSecondaryAction();
      }
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.isLocked) {
        e.preventDefault();
      }
    });
  }

  private xzDist(a: THREE.Vector3, b: THREE.Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }

  private toggleBucketPlacement(): void {
    if (!this.gameState.hasBucket) {
      this.callbacks.onFloatingPopup('No Bucket!', 'warn');
      this.callbacks.onToast('Buy the Paint Bucket (₹110) at the Workbench first', 'warn');
      return;
    }

    if (this.gameState.bucketState === 'carried') {
      this.scratchForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.buckets.placeBucket(this.camera.position, this.scratchForward, this.gameState);
      this.orchard.requestShadowUpdate();
      this.sound.playBucketPlace(this.gameState.bucketTier);
      this.callbacks.onToast(
        `Placed ${this.gameState.bucketName} (${this.gameState.bucketTossRadius}m radius)`,
        'good'
      );
      return;
    }

    const dist = this.xzDist(this.camera.position, this.gameState.placedBucketPos);
    if (dist <= 3.5) {
      this.pickUpPlacedBucket();
    } else {
      this.buckets.triggerRingPulse();
      this.callbacks.onPulseBucketMarker();
      this.callbacks.onToast(
        `Bucket is ${dist.toFixed(0)}m away — walk within 3.5m to pick up [G]`,
        'warn'
      );
    }
  }

  private pickUpPlacedBucket(): void {
    if (!this.gameState.hasBucket || this.gameState.bucketState !== 'placed') return;
    this.buckets.pickupBucket(this.gameState);
    this.orchard.requestShadowUpdate();
    this.sound.playBucketPickup(this.gameState.bucketTier);
    this.callbacks.onToast(`Picked up ${this.gameState.bucketName}`, 'good');
  }

  private getActiveBucketTargetPos(): THREE.Vector3 {
    if (this.gameState.bucketState === 'placed') {
      return this.buckets.getRimWorldPosition(this.gameState);
    }
    return this.viewModel.getBasketWorldPosition(this.camera);
  }

  private handleCashewLandedInBucket(
    colorType: CashewColorType,
    fromBareHand: boolean,
    isHeirloom = false
  ): void {
    const prevCount = this.gameState.bucketCount;
    const added = this.gameState.commitCashewToBucket(colorType, true, isHeirloom);
    if (!added) return;

    const fillRatio = this.gameState.bucketCount / this.gameState.carryCapacity;
    this.sound.playCashewLandInBucket(this.gameState.bucketTier, fillRatio);

    if (this.gameState.bucketState === 'placed') {
      this.buckets.onCashewLanded();
    } else {
      this.viewModel.onBucketCashewLanded();
    }

    if (fromBareHand) {
      this.callbacks.onFloatingPopup('+1', 'good');
      if (this.gameState.recordBarePick()) {
        this.callbacks.onTutorialStepComplete(false);
      }
    }

    if (prevCount < this.gameState.carryCapacity && this.gameState.bucketCount >= this.gameState.carryCapacity) {
      this.sound.playBucketFullChime();
      this.callbacks.onFloatingPopup('BUCKET FULL!', 'gold');
      this.callbacks.onToast(
        `Bucket Full (${this.gameState.carryCapacity}/${this.gameState.carryCapacity})! Dump at Crate`,
        'warn'
      );
    }
  }

  private tryCleanRottenClog(): void {
    if (!this.gameState.hasBambooStick) return;
    if (this.gameState.isNailClogged) {
      this.gameState.isNailClogged = false;
      this.viewModel.triggerShakeClean();
      this.sound.playShakeClean();
      this.callbacks.onToast('Nail tip cleaned!', 'good');
    }
  }

  private performFlickToBasket(): void {
    this.autoFlickPendingTimer = -1;
    if (this.hitStopTimer > 0) return;
    if (this.gameState.toolMode !== 'nail') return;
    if (this.gameState.skewered.length === 0) return;

    if (this.gameState.remainingBucketSpace <= 0) {
      this.callbacks.onToast('Basket Full! Dump at Verandah Crate or Mat', 'warn');
      return;
    }

    if (!this.gameState.hasAutoFlick) {
      if (this.gameState.bucketState === 'carried') {
        this.viewModel.triggerBucketPulse();
        this.callbacks.onFloatingPopup('Place Bucket [G]', 'warn');
        this.callbacks.onToast('Place bucket nearby [G] to flick cashews in', 'warn');
        return;
      }
      const dist = this.xzDist(this.camera.position, this.gameState.placedBucketPos);
      if (dist > this.gameState.getEffectiveFlickRadius()) {
        this.buckets.triggerRingPulse();
        this.callbacks.onPulseBucketMarker();
        this.callbacks.onFloatingPopup('Bucket Too Far', 'warn');
        this.callbacks.onToast('Place bucket nearby [G] to flick cashews in', 'warn');
        return;
      }
    } else if (this.gameState.bucketState === 'placed') {
      const dist = this.xzDist(this.camera.position, this.gameState.placedBucketPos);
      if (dist > 16.0) {
        this.buckets.triggerRingPulse();
        this.callbacks.onPulseBucketMarker();
        this.callbacks.onToast('Bucket > 16m away — move closer or pick up [G]', 'warn');
        return;
      }
    }

    const wasFullStack = this.gameState.skewered.length >= this.gameState.nailCapacity;
    const itemsToFly = this.gameState.popSkeweredForFlight();
    if (itemsToFly.length > 0) {
      this.viewModel.triggerFlick();
      this.sound.playFlick(itemsToFly.length);
      this.fovOffset = wasFullStack ? 2.6 : 1.3;
      this.callbacks.onFloatingPopup(`+${itemsToFly.length} Basket`, 'good');

      this.cashews.spawnFlickArc(
        this.viewModel.getTipWorldPosition(this.camera),
        () => this.getActiveBucketTargetPos(),
        itemsToFly,
        (col, isHeirloom) => this.handleCashewLandedInBucket(col, false, isHeirloom)
      );

      if (this.gameState.recordSkewerFlick()) {
        this.callbacks.onTutorialStepComplete(true);
      }
    }
  }

  private handleSecondaryAction(): void {
    if (this.hitStopTimer > 0) return;
    if (!this.gameState.hasBambooStick) return;

    if (this.gameState.isNailClogged) {
      this.tryCleanRottenClog();
      return;
    }

    if (this.gameState.skewered.length > 0) {
      this.performFlickToBasket();
    }
  }

  private handlePrimaryAction(): void {
    if (this.hitStopTimer > 0) return;
    if (this.gameState.isNightfall) {
      this.notifyNightfallLocked();
      return;
    }

    // Check Dongar leaf mounds & Wild Kokum first (work cleanly with any tool or stance)
    if (this.hoveredTreeId === null || this.gameState.toolMode !== 'hook' || !this.gameState.hasBambooStick) {
      const scanReach = Math.max(this.gameState.reachDistance, 3.6);
      const preHit = this.raycastCashew(this.gameState.reachDistance, undefined, scanReach);
      if (preHit?.part === 'leaf_mound') {
        this.handleLeafMoundAction(preHit.cashewId);
        return;
      }
      if (preHit?.part === 'kokum') {
        this.handleKokumAction(preHit.cashewId);
        return;
      }
    }

    // Phase 0 (Bare Hands) & Phase 1 (Paint Bucket, no Bamboo Pole)
    if (!this.gameState.hasBambooStick) {
      const hit = this.raycastCashew(2.2);
      if (!hit) {
        this.viewModel.triggerGrab();
        return;
      }

      if (!this.gameState.isCrouching) {
        this.viewModel.triggerGrab();
        this.callbacks.onToast('Crouch (C or Shift) to reach cashews!', 'warn');
        return;
      }

      if (hit.part === 'rotten') {
        this.viewModel.triggerGrab();
        const entity = this.cashews.removeCashew(hit.cashewId);
        if (entity) this.cashews.spawnRottenSplat(entity.group.position);
        this.sound.playHitRotten();
        this.callbacks.onFloatingPopup('Rotten!', 'warn');
        return;
      }

      // Phase 0: Bare-handed collection directly into player's cupped left hand (max 5)
      if (!this.gameState.hasBucket) {
        if (this.gameState.remainingBucketSpace <= 0) {
          this.callbacks.onFloatingPopup('Hands Full (5/5)', 'warn');
          this.callbacks.onToast('Hands full (5/5) — Dump at Verandah Crate [E]', 'warn');
          return;
        }

        this.viewModel.triggerGrab();
        const entity = this.cashews.removeCashew(hit.cashewId);
        if (!entity) return;

        const prevCount = this.gameState.bucketCount;
        const added = this.gameState.commitCashewToBucket(
          entity.colorType,
          false,
          entity.isHeirloom
        );
        if (!added) return;

        this.cashews.spawnJuiceBurst(entity.group.position, entity.colorType, entity.isHeirloom);
        this.sound.playPickBare(entity.isHeirloom);
        this.viewModel.onLeftHandCashewAdded();
        this.pitchKick = -0.012;
        this.callbacks.onFloatingPopup(entity.isHeirloom ? '+1 Wild' : '+1', 'good');

        if (this.gameState.recordBarePick()) {
          this.callbacks.onTutorialStepComplete(false);
        }

        if (
          prevCount < this.gameState.carryCapacity &&
          this.gameState.bucketCount >= this.gameState.carryCapacity
        ) {
          this.sound.playBucketFullChime();
          this.callbacks.onFloatingPopup('HANDS FULL (5/5)', 'gold');
          this.callbacks.onToast('Hands full (5/5) — Dump at Harvest Crate [E]', 'warn');
        }
        return;
      }

      // Phase 1: Placeable Tree-Side Bucket flow
      if (this.gameState.bucketState === 'carried') {
        this.viewModel.triggerBucketPulse();
        this.callbacks.onFloatingPopup('Place Bucket [G]', 'warn');
        this.callbacks.onToast('Press [G] to place bucket first', 'warn');
        return;
      }

      const distToBucket = this.xzDist(hit.point, this.gameState.placedBucketPos);
      if (distToBucket > this.gameState.bucketTossRadius) {
        this.buckets.triggerRingPulse();
        this.callbacks.onPulseBucketMarker();
        this.callbacks.onFloatingPopup('Bucket Too Far', 'warn');
        this.callbacks.onToast('Bucket too far — move closer or pick it up [E]', 'warn');
        return;
      }

      if (this.gameState.remainingBucketSpace <= 0) {
        this.callbacks.onToast('Bucket Full! Pick up [E]/[G] & dump at Crate', 'warn');
        return;
      }

      this.viewModel.triggerGrab();
      const entity = this.cashews.removeCashew(hit.cashewId);
      if (!entity) return;

      this.gameState.reserveSingleBucketSlot();
      this.cashews.spawnJuiceBurst(entity.group.position, entity.colorType, entity.isHeirloom);
      this.sound.playPickBare(entity.isHeirloom);
      this.pitchKick = -0.012;
      this.cashews.spawnTossToBucket(
        entity.group.position,
        () => this.getActiveBucketTargetPos(),
        entity.colorType,
        (col, isHeirloom) => this.handleCashewLandedInBucket(col, true, isHeirloom),
        entity.isHeirloom
      );
      return;
    }

    // Phase 3: Branch-Shaker Hook mode
    if (this.gameState.toolMode === 'hook') {
      this.viewModel.triggerHookShake();
      if (this.hoveredTreeId !== null) {
        const tree = this.orchard.trees[this.hoveredTreeId];
        if (tree && tree.shakesLeft > 0) {
          this.orchard.triggerTreeShake(tree.id);
          const count = this.cashews.shakeTreeAndRain(tree);
          this.sound.playBranchShake(count);
          this.pitchKick = 0.018;
          this.callbacks.onFloatingPopup(`+${count} Shaken!`, 'gold');
        } else {
          this.sound.playFlipTool();
          this.callbacks.onToast('No ripe clusters left on this tree', 'warn');
        }
      } else {
        this.sound.playFlipTool();
      }
      return;
    }

    // Phase 2+: Bamboo Nail-Stick Jab
    if (this.gameState.isNailClogged) {
      this.viewModel.triggerShakeClean();
      this.callbacks.onToast('Nail clogged! Right-Click or R to clean', 'warn');
      return;
    }

    if (this.gameState.skewered.length >= this.gameState.nailCapacity) {
      this.callbacks.onToast('Nail full! Right-Click or F to flick', 'warn');
      return;
    }

    if (
      this.gameState.bucketCount +
        this.gameState.pendingBucketCount +
        this.gameState.skewered.length >=
      this.gameState.carryCapacity
    ) {
      this.callbacks.onToast('Basket Full! Dump at Verandah', 'warn');
      return;
    }

    this.viewModel.triggerJab(this.gameState.jabSpeedMultiplier);

    const maxUnoccluded = this.getMaxUnoccludedDistance(this.gameState.reachDistance);
    let hit = this.raycastCashew(this.gameState.reachDistance, maxUnoccluded);
    if ((!hit || hit.part === 'nut') && this.gameState.hasMagnetAssist) {
      this.raycaster.setFromCamera(this.centerNDC, this.camera);
      const assisted = this.cashews.findNearbyRipeBonda(
        this.raycaster.ray,
        maxUnoccluded
      );
      if (assisted && (!hit || hit.part === 'nut')) {
        hit = {
          cashewId: assisted.id,
          part: 'bonda',
          point: assisted.group.position.clone(),
          distance: this.camera.position.distanceTo(assisted.group.position)
        };
      }
    }

    if (!hit) return;

    if (hit.part === 'nut') {
      this.viewModel.triggerRecoil();
      this.sound.playHitNut();
      this.cashews.spawnNutSparks(hit.point);
      this.gameState.resetSkewerStreak();
      this.rollKick = (Math.random() > 0.5 ? 1 : -1) * 0.032; // sharp sideways jolt
      this.pitchKick = 0.016;
      this.callbacks.onFloatingPopup('Hard Nut!', 'warn');
      this.callbacks.onToast('Missed! Hit hard nut', 'warn');
      return;
    }

    if (hit.part === 'rotten') {
      const entity = this.cashews.removeCashew(hit.cashewId);
      if (entity) this.cashews.spawnRottenSplat(entity.group.position);
      this.gameState.isNailClogged = true;
      this.gameState.resetSkewerStreak();
      this.sound.playHitRotten();
      this.rollKick = -0.025;
      this.callbacks.onFloatingPopup('Clogged!', 'warn');
      this.callbacks.onToast('Rotten clog! Right-Click or R to clean', 'warn');
      return;
    }

    // Hit ripe "bonda"
    const removed = this.cashews.removeCashew(hit.cashewId);
    if (!removed) return;

    const stackIdx = this.gameState.skewered.length;
    this.gameState.skewered.push({
      colorType: removed.colorType,
      isHeirloom: removed.isHeirloom
    });
    this.gameState.recordSkewer();

    this.cashews.spawnJuiceBurst(removed.group.position, removed.colorType, removed.isHeirloom);
    this.sound.playSkewerBonda(stackIdx, removed.isHeirloom);
    this.hitStopTimer = 0.025;
    this.pitchKick = -0.021; // ~1.2° downward pitch dip + spring recovery
    this.callbacks.onHitFlash();

    const newCount = this.gameState.skewered.length;
    if (newCount >= this.gameState.nailCapacity) {
      this.callbacks.onFloatingPopup('FULL STACK!', 'gold');
    } else {
      this.callbacks.onFloatingPopup(removed.isHeirloom ? `${newCount}× Wild` : `${newCount}×`, 'gold');
    }

    const bucketTotal =
      this.gameState.bucketCount +
      this.gameState.pendingBucketCount +
      this.gameState.skewered.length;
    if (
      this.gameState.hasAutoFlick &&
      (this.gameState.skewered.length >= this.gameState.nailCapacity ||
        bucketTotal >= this.gameState.carryCapacity)
    ) {
      this.autoFlickPendingTimer = 0.14;
    }
  }

  private getMaxUnoccludedDistance(maxDistance: number): number {
    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    this.scratchOccluders.length = 0;
    const entries = this.orchard.occluderEntries;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const dx = e.x - px;
      const dz = e.z - pz;
      const limit = maxDistance + e.radius;
      if (dx * dx + dz * dz <= limit * limit) {
        this.scratchOccluders.push(e.mesh);
      }
    }

    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    let maxDist = maxDistance;
    if (this.scratchOccluders.length > 0) {
      this.raycaster.far = maxDistance;
      const occHits = this.raycaster.intersectObjects(this.scratchOccluders, false);
      if (occHits.length > 0) {
        maxDist = occHits[0].distance;
      }
    }

    // Step-sample Dongar hillside surface along the short ray to block picking through hill crests
    if (this.orchard.activeZone === 'dongar' && maxDist > 0.35) {
      const ray = this.raycaster.ray;
      const ox = ray.origin.x;
      const oy = ray.origin.y;
      const oz = ray.origin.z;
      const dx = ray.direction.x;
      const dy = ray.direction.y;
      const dz = ray.direction.z;
      const step = 0.25;
      for (let d = 0.35; d <= maxDist; d += step) {
        const rx = ox + dx * d;
        const ry = oy + dy * d;
        const rz = oz + dz * d;
        const gy = this.orchard.getDongarHeight(rx, rz);
        if (ry < gy - 0.14) {
          maxDist = d;
          break;
        }
      }
    }

    return maxDist;
  }

  private raycastCashew(
    cashewReach: number,
    precomputedMaxDist?: number,
    broadScanDistance?: number
  ): { cashewId: number; part: HitPart; point: THREE.Vector3; distance: number } | null {
    const maxDist = broadScanDistance ?? cashewReach;
    const effectiveMax = precomputedMaxDist ?? this.getMaxUnoccludedDistance(maxDist);
    const targets = this.cashews.getNearbyRaycastTargets(
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      effectiveMax
    );
    if (targets.length === 0) return null;

    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    this.raycaster.far = effectiveMax;
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const kokumReach = Math.max(cashewReach, 2.8);
    const moundReach = Math.max(cashewReach, 3.6);

    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const part = h.object.userData.hitPart as HitPart | undefined;
      const cashewId = h.object.userData.cashewId as number | undefined;
      if (!part || cashewId === undefined) continue;

      const partLimit =
        part === 'leaf_mound' ? moundReach : part === 'kokum' ? kokumReach : cashewReach;
      if (h.distance <= Math.min(partLimit, effectiveMax)) {
        return { cashewId, part, point: h.point, distance: h.distance };
      }
    }
    return null;
  }

  private isNearAnyStation(px: number, pz: number): boolean {
    const maxSq = 6.5 * 6.5;
    const stations = [
      this.orchard.cratePos,
      this.orchard.workbenchPos,
      this.orchard.matPos,
      this.orchard.scalePos,
      this.orchard.terraceGatePos,
      this.orchard.travelSignPos,
      this.orchard.pulleyPos,
      this.orchard.niroPressPos,
      this.orchard.drumRoasterPos,
      this.orchard.mandiBoardPos
    ];
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const dx = px - s.x;
      const dz = pz - s.z;
      if (dx * dx + dz * dz <= maxSq) return true;
    }
    return false;
  }

  private updateContextRaycast(): void {
    this.hoveredInteractable = null;
    this.hoveredBucket = false;
    this.hoveredTreeId = null;
    this.currentContext = { kind: 'default', hint: '' };
    let hoveredRipeCashewId: number | null = null;
    let hoveredKokumId: number | null = null;

    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    const maxOcc5 = this.getMaxUnoccludedDistance(5.0);
    this.raycaster.setFromCamera(this.centerNDC, this.camera);

    // 1. Check Placed Bucket (3.2m) & Verandah/Courtyard/Gate interactables (3.8m)
    const bucketTarget = this.buckets.getRaycastTarget();
    let bucketHitDist = Infinity;
    if (bucketTarget) {
      const bdx = px - this.gameState.placedBucketPos.x;
      const bdz = pz - this.gameState.placedBucketPos.z;
      if (bdx * bdx + bdz * bdz <= 4.0 * 4.0) {
        this.raycaster.far = Math.min(3.2, maxOcc5);
        const bHits = this.raycaster.intersectObject(bucketTarget, false);
        if (bHits.length > 0) {
          bucketHitDist = bHits[0].distance;
        }
      }
    }

    let stationHitDist = Infinity;
    let activeStationType: InteractableType | undefined;
    if (this.isNearAnyStation(px, pz)) {
      this.raycaster.far = Math.min(3.8, maxOcc5);
      const rawInteractHits = this.raycaster.intersectObjects(this.orchard.interactables, false);
      for (let i = 0; i < rawInteractHits.length; i++) {
        const t = rawInteractHits[i].object.userData.interactable as InteractableType | undefined;
        if (!t) continue;
        if (t === 'rope_pulley' && !this.gameState.hasRopePulley) continue;
        if (t === 'niro_press' && !this.gameState.hasNiroPress) continue;
        if (t === 'drum_roaster' && !this.gameState.hasDrumRoaster) continue;
        if (t === 'travel_dongar' && !this.gameState.upperTerraceUnlocked) continue;
        if (
          t === 'mandi_board' &&
          !this.gameState.upperTerraceUnlocked &&
          this.gameState.activeZone !== 'dongar'
        ) {
          continue;
        }
        stationHitDist = rawInteractHits[i].distance;
        activeStationType = t;
        break;
      }
    }

    if (bucketHitDist < stationHitDist && bucketHitDist <= 3.2) {
      this.hoveredBucket = true;
      this.currentContext = {
        kind: 'interact',
        hint: `[E] Pick Up Bucket (${this.gameState.bucketCount} / ${this.gameState.carryCapacity})`
      };
      this.cashews.setHighlightedCashew(null);
      this.cashews.setHighlightedKokum(null);
      return;
    }

    if (activeStationType) {
      this.hoveredInteractable = activeStationType;
      this.currentContext = {
        kind: 'interact',
        hint: this.getInteractHint(activeStationType)
      };
      this.cashews.setHighlightedCashew(null);
      this.cashews.setHighlightedKokum(null);
      return;
    }

    // 2. Hook mode tree canopy check (broad-phase distance-filtered)
    if (this.gameState.hasBambooStick && this.gameState.toolMode === 'hook') {
      this.scratchCanopies.length = 0;
      const canopyEntries = this.orchard.treeCanopyEntries;
      for (let i = 0; i < canopyEntries.length; i++) {
        const c = canopyEntries[i];
        const dx = c.x - px;
        const dz = c.z - pz;
        const limit = Math.max(7.5, maxOcc5 + c.radius);
        if (dx * dx + dz * dz <= limit * limit) {
          this.scratchCanopies.push(c.mesh);
        }
      }
      if (this.scratchCanopies.length > 0) {
        this.raycaster.far = maxOcc5;
        const treeHits = this.raycaster.intersectObjects(this.scratchCanopies, false);
        if (treeHits.length > 0) {
          const treeId = treeHits[0].object.userData.treeId as number | undefined;
          if (treeId !== undefined) {
            if (this.gameState.isNightfall) {
              this.currentContext = { kind: 'rotten', hint: 'Too dark to harvest' };
              this.cashews.setHighlightedCashew(null);
              return;
            }
            this.hoveredTreeId = treeId;
            const tree = this.orchard.trees[treeId];
            this.currentContext = {
              kind: tree && tree.shakesLeft > 0 ? 'interact' : 'rotten',
              hint: tree && tree.shakesLeft > 0 ? 'Shake Branch' : 'Branch Empty'
            };
            this.cashews.setHighlightedCashew(null);
            this.cashews.setHighlightedKokum(null);
            return;
          }
        }
      }
    }

    // 3. Cashew, Leaf Mound & Wild Kokum raycast check + target highlight
    const scanMax = Math.min(Math.max(this.gameState.reachDistance, 3.6), maxOcc5);
    const hit = this.raycastCashew(this.gameState.reachDistance, scanMax, scanMax);
    if (hit) {
      if (hit.part === 'leaf_mound') {
        if (this.gameState.isNightfall) {
          this.currentContext = { kind: 'rotten', hint: 'Too dark to sweep' };
        } else {
          this.currentContext = this.gameState.hasLeafSweeper
            ? { kind: 'bonda', hint: '[LMB] Sweep Dry Leaf Mound' }
            : { kind: 'default', hint: 'Dry Leaf Mound (Need Leaf-Sweeper)' };
        }
        this.cashews.setHighlightedCashew(null);
        this.cashews.setHighlightedKokum(null);
        return;
      }

      if (hit.part === 'kokum') {
        if (this.gameState.isNightfall) {
          this.currentContext = { kind: 'rotten', hint: 'Too dark to forage' };
        } else {
          hoveredKokumId = hit.cashewId;
          this.currentContext = {
            kind: 'bonda',
            hint: `Pluck Wild Kokum (+₹${WILD_KOKUM_VALUE})`
          };
        }
        this.cashews.setHighlightedCashew(null);
        this.cashews.setHighlightedKokum(hoveredKokumId);
        return;
      }

      if (this.gameState.hasBambooStick && this.gameState.toolMode === 'hook') {
        this.cashews.setHighlightedCashew(null);
        this.cashews.setHighlightedKokum(null);
        return;
      }

      if (this.gameState.isNightfall) {
        this.currentContext = { kind: 'rotten', hint: 'Too dark to harvest' };
        this.cashews.setHighlightedCashew(null);
        this.cashews.setHighlightedKokum(null);
        return;
      }

      const hoveredEntity = this.cashews.getEntityById(hit.cashewId);
      const isWild = hoveredEntity?.isHeirloom ?? false;

      if (hit.part === 'bonda') {
        hoveredRipeCashewId = hit.cashewId;
      }

      if (!this.gameState.hasBambooStick) {
        if (!this.gameState.hasBucket) {
          if (this.gameState.remainingBucketSpace <= 0) {
            this.currentContext = {
              kind: 'default',
              hint: 'Hands full (5/5) — Dump at Harvest Crate [E]'
            };
          } else if (!this.gameState.isCrouching) {
            this.currentContext = { kind: 'default', hint: '[Crouch to Pick]' };
          } else if (hit.part === 'rotten') {
            this.currentContext = { kind: 'rotten', hint: 'Rotten!' };
          } else {
            this.currentContext = {
              kind: 'bonda',
              hint: isWild
                ? `Wild Bonda (${this.gameState.bucketCount}/5)`
                : `Pick Cashew (${this.gameState.bucketCount}/5)`
            };
          }
        } else if (!this.gameState.isCrouching) {
          this.currentContext = { kind: 'default', hint: '[Crouch to Pick]' };
        } else if (hit.part === 'rotten') {
          this.currentContext = { kind: 'rotten', hint: 'Rotten!' };
        } else if (this.gameState.bucketState === 'carried') {
          this.currentContext = { kind: 'default', hint: 'Press [G] to place bucket first' };
        } else if (
          this.xzDist(hit.point, this.gameState.placedBucketPos) > this.gameState.bucketTossRadius
        ) {
          this.currentContext = { kind: 'default', hint: 'Bucket too far — [E] Pick Up' };
        } else {
          this.currentContext = { kind: 'bonda', hint: isWild ? 'Wild Bonda' : 'Pick Cashew' };
        }
      } else if (this.gameState.toolMode === 'nail') {
        if (hit.part === 'bonda') {
          this.currentContext = { kind: 'bonda', hint: isWild ? 'Wild Bonda' : 'Skewer Bonda' };
        } else if (hit.part === 'nut') {
          this.currentContext = { kind: 'nut', hint: isWild ? 'Wild Nut' : 'Hard Nut' };
        } else {
          this.currentContext = { kind: 'rotten', hint: 'Rotten!' };
        }
      }
    }

    this.cashews.setHighlightedCashew(hoveredRipeCashewId);
    this.cashews.setHighlightedKokum(hoveredKokumId);
  }

  private getInteractHint(type: InteractableType): string {
    const hasHarvest =
      this.gameState.bucketCount +
        this.gameState.pendingBucketCount +
        this.gameState.skewered.length >
      0;

    switch (type) {
      case 'crate':
        if (hasHarvest) {
          if (!this.gameState.hasBucket) {
            return '[E] Dump Handful';
          }
          if (
            this.gameState.bucketState === 'placed' &&
            this.xzDist(this.gameState.placedBucketPos, this.orchard.cratePos) > 3.5
          ) {
            return 'Bring Bucket within 3.5m';
          }
          return '[E] Dump Harvest';
        }
        return `Crate (${this.gameState.crateWetCount} wet)`;
      case 'shop':
        return '[E] Workbench Shop';
      case 'mat':
        if (!this.gameState.hasDryingMat) return 'Mat Locked (Shop)';
        if (this.gameState.isNightfall) {
          if (hasHarvest) return 'Too dark to sun-dry';
          if (this.gameState.matDryingCount > 0) {
            return `Mat (${this.gameState.matDryingCount} unfinished · wet rate)`;
          }
          return `Mat (${this.gameState.matDriedCount} dried)`;
        }
        if (hasHarvest) {
          if (
            this.gameState.bucketState === 'placed' &&
            this.xzDist(this.gameState.placedBucketPos, this.orchard.matPos) > 3.5
          ) {
            return 'Bring Bucket within 3.5m';
          }
          return '[E] Dry on Mat';
        }
        if (this.gameState.matDryingCount > 0) {
          return `Drying (${this.gameState.matDryRemainingSeconds}s)`;
        }
        return `Mat (${this.gameState.matDriedCount} dried)`;
      case 'scale':
        if (!this.gameState.isNightfall && this.gameState.sellableCashewsCount === 0) {
          return '[E] Kanta Scale (Nothing to weigh)';
        }
        return this.gameState.isNightfall ? '[E] Kanta Scale (Weigh / Rest)' : '[E] Evening Scale';
      case 'terrace_gate':
        if (this.gameState.upperTerraceUnlocked) return '[E] Travel to Dongar Slope';
        if (this.gameState.balance >= DEMO_GOAL_RUPEES) return '[E] Unlock Dongar Slope';
        return `North Gate (₹${DEMO_GOAL_RUPEES.toLocaleString()})`;
      case 'travel_dongar':
        return '[E] Travel to Dongar Slope';
      case 'travel_courtyard':
        return '[E] Return to Homestead Courtyard';
      case 'rope_pulley':
        if (this.gameState.pulleyState === 'loading') return 'Loading Pulley Crate...';
        if (this.gameState.pulleyState === 'descending') return 'Pulley Crate Zipping Downhill...';
        if (this.gameState.pulleyState === 'returning') return 'Pulley Crate Returning...';
        if (hasHarvest) {
          if (
            this.gameState.bucketState === 'placed' &&
            this.xzDist(this.gameState.placedBucketPos, this.orchard.pulleyPos) > 3.5
          ) {
            return 'Bring Bucket within 3.5m';
          }
          return '[E] Load Pulley Chute (Zip to Base Crate)';
        }
        return 'Rope-Pulley Chute (Load Harvest)';
      case 'niro_press':
        if (this.gameState.niroReadyCount > 0) {
          const bottles = Math.max(1, Math.round(this.gameState.niroReadyCount / 5));
          return `[E] Collect Chilled Niro (${bottles} bottle${bottles === 1 ? '' : 's'})`;
        }
        if (this.gameState.niroActiveCount > 0) {
          return `Pressing Niro... ${this.gameState.niroPressRemainingSeconds}s`;
        }
        if (this.gameState.isNightfall) return 'Too dark to start Niro press';
        return '[E] Load Niro Press (up to 30 wet)';
      case 'drum_roaster':
        if (this.gameState.roasterReadyCount > 0) {
          return `[E] Collect Roasted Kaju (${this.gameState.roasterReadyCount} nuts)`;
        }
        if (this.gameState.roasterActiveCount > 0) {
          return `Roasting Kaju... ${this.gameState.roasterRemainingSeconds}s`;
        }
        if (this.gameState.isNightfall) return 'Too dark to start Drum Roaster';
        if (this.gameState.matDriedCount <= 0) return 'Sun-dry cashews on Mat first';
        return '[E] Roast Dried Kaju (up to 30 dried)';
      case 'mandi_board':
        if (this.gameState.dailyMandiBonus) {
          return `[E] Mandi Chalkboard · ${MANDI_BONUSES[this.gameState.dailyMandiBonus].shortTitle}`;
        }
        return '[E] Morning Mandi Chalkboard';
    }
  }

  public update(dt: number): number {
    if (this.isLocked && this.autoFlickPendingTimer > 0) {
      this.autoFlickPendingTimer -= dt;
      if (this.autoFlickPendingTimer <= 0) {
        this.autoFlickPendingTimer = -1;
        this.performFlickToBasket();
      }
    }

    // Spring-recover camera kick & FOV pulse
    this.pitchKick = THREE.MathUtils.lerp(this.pitchKick, 0, Math.min(1, dt * 16));
    this.rollKick = THREE.MathUtils.lerp(this.rollKick, 0, Math.min(1, dt * 15));
    this.fovOffset = THREE.MathUtils.lerp(this.fovOffset, 0, Math.min(1, dt * 12));

    const targetFov = 70 + this.fovOffset;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.rotation.set(this.pitch + this.pitchKick, this.yaw, this.rollKick);
    const targetEye = this.gameState.isCrouching ? 0.85 : 1.65;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, Math.min(1, dt * 11));

    let moveSpeed = 0;
    if (this.canProcessGameplayInput) {
      const forward = this.scratchForward.set(0, 0, -1).applyAxisAngle(this.scratchUp, this.yaw);
      const right = this.scratchRight.set(1, 0, 0).applyAxisAngle(this.scratchUp, this.yaw);

      const moveDir = this.scratchMoveDir.set(0, 0, 0);
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveDir.add(forward);
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveDir.sub(forward);
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveDir.add(right);
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveDir.sub(right);

      if (moveDir.lengthSq() > 0) {
        moveDir.normalize();
        const base = 4.6 * this.gameState.walkSpeedMultiplier;
        let speed = this.gameState.isCrouching ? base * 0.5 : base;

        // Uphill drag & gentle downhill momentum boost on Dongar hillside
        const slope = this.orchard.getGroundSlope(
          this.camera.position.x,
          this.camera.position.z
        );
        const grade = moveDir.x * slope.dhdx + moveDir.z * slope.dhdz;
        if (grade > 0.02) {
          const steepFactor = THREE.MathUtils.clamp((grade - 0.02) / 0.42, 0, 1);
          if (this.orchard.activeZone === 'dongar' && this.gameState.hasDongarBoots) {
            // Grip Dongar Boots remove climbing drag and grant +8% uphill traction boost
            speed *= 1.0 + steepFactor * 0.08;
          } else {
            const carryLoad =
              this.gameState.hasBucket && this.gameState.bucketState === 'carried'
                ? this.gameState.bucketCount / Math.max(1, this.gameState.carryCapacity)
                : 0;
            const drag = steepFactor * (0.25 + carryLoad * 0.09);
            speed *= Math.max(0.62, 1.0 - drag);
          }
        } else if (grade < -0.02) {
          const downFactor = THREE.MathUtils.clamp((-grade - 0.02) / 0.42, 0, 1);
          speed *= 1.0 + downFactor * 0.11;
        }

        moveSpeed = speed;

        const nextX = this.camera.position.x + moveDir.x * speed * dt;
        const nextZ = this.camera.position.z + moveDir.z * speed * dt;
        const resolved = this.resolveCollisions(nextX, nextZ);
        this.camera.position.x = resolved.x;
        this.camera.position.z = resolved.z;

        this.stepTimer -= dt * (this.gameState.isCrouching ? 0.72 : 1.0) * (speed / base);
        if (this.stepTimer <= 0) {
          this.sound.playFootstep(this.gameState.isCrouching);
          this.stepTimer = 0.42 / this.gameState.walkSpeedMultiplier;
        }
      } else {
        this.stepTimer = 0.1;
      }
    }

    const groundY =
      this.orchard.activeZone === 'courtyard' && this.camera.position.z < -26.5
        ? 0.04
        : this.orchard.getGroundHeight(this.camera.position.x, this.camera.position.z);
    this.camera.position.y = groundY + this.eyeHeight;
    this.camera.updateMatrixWorld();

    this.updateContextRaycast();
    return moveSpeed;
  }

  private clampPlayableBounds(nx: number, nz: number, prevZ: number): { x: number; z: number } {
    if (this.orchard.activeZone === 'dongar') {
      const b = this.orchard.getPlayableBounds('dongar');
      return {
        x: THREE.MathUtils.clamp(nx, b.minX, b.maxX),
        z: THREE.MathUtils.clamp(nz, b.minZ, b.maxZ)
      };
    }

    if (!this.gameState.upperTerraceUnlocked) {
      return {
        x: THREE.MathUtils.clamp(nx, -24.8, 24.8),
        z: THREE.MathUtils.clamp(nz, -25.4, 20.5)
      };
    }

    let x = THREE.MathUtils.clamp(nx, -24.8, 24.8);
    let z = THREE.MathUtils.clamp(nz, -30.0, 20.5);

    if (z < -25.4) {
      if (prevZ >= -25.4 && Math.abs(x) > 1.15) {
        z = -25.4;
      } else if (prevZ <= -27.2 && z > -27.2 && Math.abs(x) > 1.15) {
        z = -27.2;
      } else if (z > -27.2) {
        x = THREE.MathUtils.clamp(x, -1.15, 1.15);
      } else {
        x = THREE.MathUtils.clamp(x, -2.85, 2.85);
      }
    }
    return { x, z };
  }

  private resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    const prevZ = this.camera.position.z;
    let { x, z } = this.clampPlayableBounds(nx, nz, prevZ);
    const playerRadius = 0.42;

    const pushCircle = (c: { x: number; z: number; radius: number }) => {
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.radius + playerRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const push = (minD - d) / d;
        x += dx * push;
        z += dz * push;
      }
    };

    for (const c of this.orchard.circleColliders) {
      pushCircle(c);
    }
    if (this.orchard.activeZone === 'courtyard' && this.gameState.upperTerraceUnlocked) {
      pushCircle(this.orchard.courtyardTravelSignCollider);
    }
    if (this.orchard.activeZone === 'dongar' && this.gameState.hasRopePulley) {
      for (const c of this.orchard.dongarPulleyColliders) {
        pushCircle(c);
      }
    }

    const pushBox = (b: { minX: number; maxX: number; minZ: number; maxZ: number }) => {
      const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < playerRadius * playerRadius) {
        if (dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          const push = (playerRadius - d) / d;
          x += dx * push;
          z += dz * push;
        } else {
          x += playerRadius;
        }
      }
    };

    for (const b of this.orchard.boxColliders) {
      pushBox(b);
    }
    if (this.orchard.activeZone === 'courtyard' && !this.gameState.upperTerraceUnlocked) {
      pushBox(this.orchard.terraceBarCollider);
    }
    if (this.orchard.activeZone === 'courtyard' && this.gameState.upperTerraceUnlocked) {
      pushBox(this.orchard.courtyardMandiBoardCollider);
    }
    if (this.orchard.activeZone === 'dongar') {
      if (this.gameState.upperTerraceUnlocked) {
        pushBox(this.orchard.dongarMandiBoardCollider);
      }
      if (this.gameState.hasNiroPress) {
        pushBox(this.orchard.niroPressCollider);
      }
      if (this.gameState.hasDrumRoaster) {
        pushBox(this.orchard.drumRoasterCollider);
      }
      if (this.gameState.dongarCompleted) {
        pushBox(this.orchard.mandiCartCollider);
      }
    }

    return this.clampPlayableBounds(x, z, prevZ);
  }
}

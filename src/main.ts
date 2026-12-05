import './style.css';
import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine';
import { BucketManager } from './entities/BucketManager';
import { CashewManager } from './entities/CashewManager';
import {
  CASHEWS_PER_NIRO_BOTTLE,
  DAY_DURATION_SECONDS,
  DEMO_GOAL_RUPEES,
  GameState,
  MANDI_BONUSES,
  UpgradeDef,
  ZoneId
} from './game/GameState';
import { FirstPersonController } from './player/FirstPersonController';
import { ToolViewModel } from './player/ToolViewModel';
import { HudManager, ActiveModalType } from './ui/HudManager';
import { InteractableType, OrchardScene } from './world/OrchardScene';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.autoClear = false;

const gameState = new GameState();
const sound = new SoundEngine();
sound.setMuted(gameState.isMuted);
const orchard = new OrchardScene();
orchard.setShadowUpdater(() => {
  if (renderer.shadowMap.enabled) {
    renderer.shadowMap.needsUpdate = true;
  }
});
orchard.applyQuality(gameState.graphicsQuality, renderer);
const cashews = new CashewManager(orchard);
const buckets = new BucketManager(orchard);
const viewModel = new ToolViewModel(window.innerWidth / window.innerHeight);

let hud: HudManager;
let controller: FirstPersonController;
let titleOrbitAngle = 0.25;
let needsStaticFrameRender = true;
let lastRenderedModal: ActiveModalType | undefined = undefined;
const titleLookTarget = new THREE.Vector3(-1.0, 2.0, 14.0);

const canDumpAtStation = (stationPos: THREE.Vector3): boolean => {
  if (!gameState.hasBucket || gameState.bucketState === 'carried') return true;
  const dist = Math.hypot(
    gameState.placedBucketPos.x - stationPos.x,
    gameState.placedBucketPos.z - stationPos.z
  );
  return dist <= 3.5;
};

const applyZoneImmediately = (zone: ZoneId, resetRuntime = true) => {
  cashews.flushPendingToBucket();
  gameState.flushPulleyCargoToCrate();
  if (gameState.hasBucket && gameState.bucketState === 'placed') {
    buckets.pickupBucket(gameState);
  }
  gameState.activeZone = zone;
  sound.setMusicZone(zone);
  orchard.setActiveZone(zone);
  orchard.syncMandiChalkboard(gameState);
  cashews.setActiveZone(zone, gameState);
  const pose = orchard.getSpawnPose(zone);
  if (resetRuntime) {
    controller.resetRuntimeState();
  }
  controller.setPose(pose.x, pose.z, pose.yaw, pose.pitch);
  orchard.requestShadowUpdate();
  needsStaticFrameRender = true;
};

const travelToZone = (targetZone: ZoneId) => {
  hud.playZoneTransition(targetZone, () => {
    applyZoneImmediately(targetZone, true);
    gameState.save();
    if (targetZone === 'dongar') {
      hud.showToast('Arrived at Dongar Slope — Wild Dongar Kaju fetch 2× value!', 'good');
    } else {
      hud.showToast('Returned to Homestead Courtyard', 'good');
    }
  });
};

const handleInteract = (type: InteractableType) => {
  switch (type) {
    case 'crate': {
      cashews.flushPendingToBucket();
      const hasAny = gameState.bucketCount + gameState.skewered.length > 0;
      if (hasAny && !canDumpAtStation(orchard.cratePos)) {
        buckets.triggerRingPulse();
        hud.pulseBucketMarker();
        hud.showToast('Bring your bucket within 3.5m of the Verandah Crate [E]/[G]', 'warn');
        return;
      }

      const pourItems = [
        ...gameState.bucketCashews,
        ...gameState.skewered.map((s) => ({ colorType: s.colorType, isHeirloom: s.isHeirloom }))
      ];
      const prevStep = gameState.tutorialStep;
      const dumped = gameState.dumpToCrate();
      if (dumped > 0) {
        if (!gameState.hasBucket) {
          sound.playHandfulDump(dumped);
          viewModel.triggerLeftHandDump();
          cashews.spawnPourParticles(
            viewModel.getLeftHandWorldPosition(controller.camera),
            orchard.cratePos.clone().add(new THREE.Vector3(0, 0.78, 0)),
            pourItems
          );
          hud.spawnFloatingPopup(`+${dumped} Crate`, 'good');
          hud.showToast(
            `Dumped ${dumped} cashews into Harvest Crate (${gameState.crateWetCount} stored)`,
            'good'
          );
        } else {
          sound.playBucketPour(dumped);
          if (gameState.bucketState === 'carried') {
            viewModel.triggerBucketPour();
            cashews.spawnPourParticles(
              viewModel.getBasketWorldPosition(controller.camera),
              orchard.cratePos.clone().add(new THREE.Vector3(0, 0.78, 0)),
              pourItems
            );
          } else {
            buckets.triggerPourToward(orchard.cratePos, gameState.placedBucketPos);
            cashews.spawnPourParticles(
              buckets.getRimWorldPosition(gameState),
              orchard.cratePos.clone().add(new THREE.Vector3(0, 0.78, 0)),
              pourItems
            );
          }
          hud.spawnFloatingPopup(`+${dumped} Crate`, 'good');
          hud.showToast(`Dumped ${dumped} cashews into Harvest Crate`, 'good');
        }
        if (!gameState.tutorialCompleted && prevStep <= 1 && gameState.tutorialStep === 2) {
          sound.playTutorialChime();
        }
      } else {
        hud.showToast(`Crate holds ${gameState.crateWetCount} wet cashews`);
      }
      break;
    }
    case 'mat': {
      if (!gameState.hasDryingMat) {
        hud.showToast('Buy Sun-Drying Angan Mat at Workbench first', 'warn');
        return;
      }
      cashews.flushPendingToBucket();
      const hasAny = gameState.bucketCount + gameState.skewered.length > 0;
      if (gameState.isNightfall) {
        if (hasAny) {
          hud.showToast(
            'Too dark to sun-dry — dump in crate or weigh your yield at the Gate Scale',
            'warn'
          );
        } else if (gameState.matDriedCount > 0) {
          hud.showToast(`Sun-dried ready for sale: ${gameState.matDriedCount}`);
        } else if (gameState.matDryingCount > 0) {
          hud.showToast(
            `Too dark to sun-dry — ${gameState.matDryingCount} unfinished cashews will sell at wet rate (₹80/kg)`
          );
        } else {
          hud.showToast(
            'Too dark to sun-dry — dump in crate or weigh your yield at the Gate Scale',
            'warn'
          );
        }
        return;
      }
      if (hasAny && !canDumpAtStation(orchard.matPos)) {
        buckets.triggerRingPulse();
        hud.pulseBucketMarker();
        hud.showToast('Bring your bucket within 3.5m of the Drying Mat [E]/[G]', 'warn');
        return;
      }

      const pourItems = [
        ...gameState.bucketCashews,
        ...gameState.skewered.map((s) => ({ colorType: s.colorType, isHeirloom: s.isHeirloom }))
      ];
      const dumped = gameState.dumpToMat();
      if (dumped > 0) {
        if (!gameState.hasBucket) {
          sound.playHandfulDump(dumped);
          viewModel.triggerLeftHandDump();
          cashews.spawnPourParticles(
            viewModel.getLeftHandWorldPosition(controller.camera),
            orchard.matPos.clone().add(new THREE.Vector3(0, 0.14, 0)),
            pourItems
          );
        } else {
          sound.playBucketPour(dumped);
          if (gameState.bucketState === 'carried') {
            viewModel.triggerBucketPour();
            cashews.spawnPourParticles(
              viewModel.getBasketWorldPosition(controller.camera),
              orchard.matPos.clone().add(new THREE.Vector3(0, 0.14, 0)),
              pourItems
            );
          } else {
            buckets.triggerPourToward(orchard.matPos, gameState.placedBucketPos);
            cashews.spawnPourParticles(
              buckets.getRimWorldPosition(gameState),
              orchard.matPos.clone().add(new THREE.Vector3(0, 0.14, 0)),
              pourItems
            );
          }
        }
        hud.spawnFloatingPopup(`+${dumped} Mat`, 'gold');
        hud.showToast(`Spread ${dumped} cashews on Sun-Drying Mat (25s)`, 'good');
      } else if (gameState.matDryingCount > 0) {
        hud.showToast(`Sun-drying in progress (${gameState.matDryRemainingSeconds}s left)`);
      } else {
        hud.showToast(`Sun-dried ready for sale: ${gameState.matDriedCount}`);
      }
      break;
    }
    case 'shop': {
      controller.releaseLock();
      hud.openShop(gameState);
      break;
    }
    case 'scale': {
      cashews.flushPendingToBucket();
      gameState.flushPulleyCargoToCrate();
      if (!gameState.isNightfall && gameState.sellableCashewsCount === 0) {
        if (gameState.unStoredCashewsCount > 0) {
          hud.showToast('Dump your cashews at the Verandah Crate first [E]', 'warn');
        } else {
          hud.showToast(
            'Nothing at the verandah to weigh yet — harvest & store cashews first',
            'warn'
          );
        }
        return;
      }
      controller.releaseLock();
      const summary = gameState.previewEveningSale();
      hud.openScaleSummary(summary);
      break;
    }
    case 'terrace_gate': {
      if (gameState.upperTerraceUnlocked) {
        travelToZone('dongar');
        return;
      }
      if (gameState.balance < DEMO_GOAL_RUPEES) {
        hud.showToast(
          `Need ₹${DEMO_GOAL_RUPEES.toLocaleString()} to unlock the Dongar Slope trail (₹${gameState.balance} saved)`,
          'warn'
        );
        return;
      }
      controller.releaseLock();
      gameState.unlockUpperTerrace();
      orchard.syncMandiChalkboard(gameState);
      sound.playCashRegister();
      hud.openDemoComplete(gameState);
      break;
    }
    case 'travel_dongar': {
      if (!gameState.upperTerraceUnlocked) {
        hud.showToast(`Earn ₹${DEMO_GOAL_RUPEES.toLocaleString()} to unlock Dongar Slope`, 'warn');
        return;
      }
      travelToZone('dongar');
      break;
    }
    case 'travel_courtyard': {
      travelToZone('courtyard');
      break;
    }
    case 'rope_pulley': {
      if (!gameState.hasRopePulley) {
        hud.showToast('Unlock Hillside Rope-Pulley Chute in Workbench Shop', 'warn');
        return;
      }
      cashews.flushPendingToBucket();
      if (gameState.pulleyState !== 'idle') {
        hud.showToast('Pulley chute in transit — wait for basket to return', 'warn');
        return;
      }
      const hasAny = gameState.bucketCount + gameState.skewered.length > 0;
      if (hasAny && !canDumpAtStation(orchard.pulleyPos)) {
        buckets.triggerRingPulse();
        hud.pulseBucketMarker();
        hud.showToast('Bring your bucket within 3.5m of the Pulley Chute [E]/[G]', 'warn');
        return;
      }

      const pourItems = [
        ...gameState.bucketCashews,
        ...gameState.skewered.map((s) => ({ colorType: s.colorType, isHeirloom: s.isHeirloom }))
      ];
      const loaded = gameState.startPulleyZip();
      if (loaded.totalCount > 0) {
        const pulleyRim = orchard.pulleyPos.clone().add(new THREE.Vector3(0, 1.52, 0.35));
        const pourSpan = 1.15;
        if (!gameState.hasBucket) {
          sound.playHandfulDump(loaded.totalCount);
          viewModel.triggerLeftHandDump(0.78);
          cashews.spawnPourParticles(
            viewModel.getLeftHandWorldPosition(controller.camera),
            pulleyRim,
            pourItems,
            pourSpan
          );
        } else if (gameState.bucketState === 'carried') {
          sound.playBucketPour(loaded.totalCount);
          viewModel.triggerBucketPour(0.78);
          cashews.spawnPourParticles(
            viewModel.getBasketWorldPosition(controller.camera),
            pulleyRim,
            pourItems,
            pourSpan
          );
        } else {
          sound.playBucketPour(loaded.totalCount);
          buckets.triggerPourToward(orchard.pulleyPos, gameState.placedBucketPos, 0.78);
          cashews.spawnPourParticles(
            buckets.getRimWorldPosition(gameState),
            pulleyRim,
            pourItems,
            pourSpan
          );
        }
        hud.spawnFloatingPopup(`Loading ${loaded.totalCount}...`, 'good');
        hud.showToast(`Pouring ${loaded.totalCount} cashews into Pulley Crate...`, 'good');
      } else {
        hud.showToast('Gather cashews first, then load the Pulley Chute [E]');
      }
      break;
    }
    case 'niro_press': {
      if (!gameState.hasNiroPress) return;
      if (gameState.niroReadyCount > 0) {
        const res = gameState.collectNiroReady();
        sound.playGlassClink();
        hud.spawnFloatingPopup(`+${res.bottleCount} Niro`, 'gold');
        hud.showToast(
          `Collected ${res.bottleCount} chilled Niro bottle${res.bottleCount === 1 ? '' : 's'}`,
          'good'
        );
        return;
      }
      if (gameState.niroActiveCount > 0) {
        hud.showToast(`Pressing Niro... ${gameState.niroPressRemainingSeconds}s remaining`);
        return;
      }
      if (gameState.isNightfall) {
        hud.showToast(
          'Too late to start a new batch — collect ready goods and weigh at the Kanta',
          'warn'
        );
        return;
      }
      cashews.flushPendingToBucket();
      const allowBucketPull =
        !gameState.hasBucket ||
        gameState.bucketState === 'carried' ||
        canDumpAtStation(orchard.niroPressPos);
      const bucketSnapshot = [
        ...gameState.bucketCashews,
        ...gameState.skewered.map((s) => ({ colorType: s.colorType, isHeirloom: s.isHeirloom }))
      ];
      const prevBucket = gameState.bucketCount;
      const loaded = gameState.startNiroBatch(allowBucketPull);
      if (loaded <= 0) {
        hud.showToast('No wet cashews in bucket or Field Crate to press yet', 'warn');
        return;
      }
      sound.playPressStart();
      if (gameState.bucketCount < prevBucket) {
        const pullVis = bucketSnapshot.slice(0, Math.min(18, prevBucket - gameState.bucketCount));
        const hopperPos = orchard.niroPressPos.clone().add(new THREE.Vector3(0, 0.9, 0));
        if (!gameState.hasBucket) {
          viewModel.triggerLeftHandDump();
          cashews.spawnPourParticles(
            viewModel.getLeftHandWorldPosition(controller.camera),
            hopperPos,
            pullVis
          );
        } else if (gameState.bucketState === 'carried') {
          viewModel.triggerBucketPour();
          cashews.spawnPourParticles(
            viewModel.getBasketWorldPosition(controller.camera),
            hopperPos,
            pullVis
          );
        } else {
          buckets.triggerPourToward(orchard.niroPressPos, gameState.placedBucketPos);
          cashews.spawnPourParticles(
            buckets.getRimWorldPosition(gameState),
            hopperPos,
            pullVis
          );
        }
      }
      hud.spawnFloatingPopup(`Pressing ${loaded}`, 'good');
      hud.showToast(`Loaded ${loaded} wet cashews into Niro Press (15s)`, 'good');
      break;
    }
    case 'drum_roaster': {
      if (!gameState.hasDrumRoaster) return;
      if (gameState.roasterReadyCount > 0) {
        const count = gameState.collectRoasterReady();
        sound.playRoastReadyCollect();
        hud.spawnFloatingPopup(`+${count} Roasted`, 'gold');
        hud.showToast(`Collected ${count} Roasted Kaju (4× base value)!`, 'good');
        return;
      }
      if (gameState.roasterActiveCount > 0) {
        hud.showToast(`Roasting Kaju... ${gameState.roasterRemainingSeconds}s remaining`);
        return;
      }
      if (gameState.isNightfall) {
        hud.showToast(
          'Too late to start a new batch — collect ready goods and weigh at the Kanta',
          'warn'
        );
        return;
      }
      const loaded = gameState.startRoasterBatch();
      if (loaded <= 0) {
        hud.showToast('Sun-dry cashews on the Angan Mat first before roasting', 'warn');
        return;
      }
      sound.playRoasterStart();
      hud.spawnFloatingPopup(`Roasting ${loaded}`, 'gold');
      hud.showToast(`Roasting ${loaded} sun-dried cashews in the Iron Drum (18s)!`, 'good');
      break;
    }
    case 'mandi_board': {
      if (gameState.dailyMandiBonus) {
        hud.showToast(`Today's Mandi Rate: ${MANDI_BONUSES[gameState.dailyMandiBonus].shortTitle}`, 'good');
      } else {
        hud.showToast('Standard Konkan Mandi Rates today');
      }
      break;
    }
  }
};

const triggerLevel2CompleteIfReady = (): boolean => {
  if (!gameState.checkDongarCompleted()) return false;
  orchard.requestShadowUpdate();
  needsStaticFrameRender = true;
  sound.playLevel2CompleteChord();
  hud.openLevel2Complete(gameState);
  controller.releaseLock();
  return true;
};

hud = new HudManager({
  onPlayGame: (startFresh: boolean) => {
    if (startFresh) {
      gameState.resetSave();
      sound.setMusicZone('courtyard');
      orchard.setActiveZone('courtyard');
      cashews.setActiveZone('courtyard', gameState);
      cashews.respawnAll(gameState);
      controller.resetRuntimeState();
    } else {
      sound.setMusicZone(gameState.activeZone);
      orchard.setActiveZone(gameState.activeZone);
      cashews.setActiveZone(gameState.activeZone, gameState);
    }
    orchard.syncMandiChalkboard(gameState);
    orchard.update(0, gameState);
    const spawn = orchard.getSpawnPose(gameState.activeZone);
    controller.setPose(spawn.x, spawn.z, spawn.yaw, spawn.pitch);
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    return controller.requestLock();
  },
  onResumeGame: () => controller.requestLock(),
  onReturnToTitle: () => {
    controller.releaseLock();
    if (gameState.hasBucket && gameState.bucketState === 'placed') {
      buckets.pickupBucket(gameState);
    }
    buckets.update(0, gameState);
    sound.setMusicZone('courtyard');
    orchard.setActiveZone('courtyard');
    orchard.syncMandiChalkboard(gameState);
    orchard.update(0, gameState);
    cashews.setActiveZone('courtyard', gameState);
    hud.openTitleScreen(gameState);
  },
  onBuyUpgrade: (def: UpgradeDef) => {
    const prevStep = gameState.tutorialStep;
    const ok = gameState.buyUpgrade(def);
    if (ok) {
      needsStaticFrameRender = true;
      orchard.requestShadowUpdate();
      sound.playBuyUpgrade();
      hud.showToast(`Unlocked ${def.name}!`, 'good');
      if (!gameState.tutorialCompleted && gameState.tutorialStep > prevStep) {
        sound.playTutorialChime();
      }
    }
    return ok;
  },
  onStartNextMorning: () => {
    cashews.flushPendingToBucket();
    gameState.flushPulleyCargoToCrate();
    const prevStep = gameState.tutorialStep;
    const summary = gameState.settleEveningSale();
    if (summary.totalEarnings > 0) {
      sound.playCashRegister();
      hud.spawnFloatingPopup(`+₹${summary.totalEarnings.toLocaleString()}`, 'gold');
    }
    if (!gameState.tutorialCompleted && prevStep === 2 && gameState.tutorialStep >= 3) {
      sound.playTutorialChime();
    }
    gameState.startNextMorning();
    orchard.syncMandiChalkboard(gameState);
    cashews.respawnAll(gameState);
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    const completedNow = triggerLevel2CompleteIfReady();
    if (!completedNow) {
      if (summary.totalEarnings > 0) {
        hud.showToast(
          `Sold harvest for ₹${summary.totalEarnings.toLocaleString()}! Day ${gameState.day} Morning awaits.`,
          'good'
        );
      } else {
        hud.showToast(`Day ${gameState.day} Morning — Fresh harvest awaits!`, 'good');
      }
    }
  },
  onTravelToDongar: () => {
    gameState.enableEndlessMode();
    travelToZone('dongar');
  },
  onStayInCourtyard: () => {
    gameState.enableEndlessMode();
    needsStaticFrameRender = true;
    hud.showToast('Dongar Slope unlocked! Use the North Gate trail signpost anytime.', 'good');
  },
  onContinueEndlessDongar: () => {
    gameState.enableEndlessMode();
    needsStaticFrameRender = true;
    hud.showToast('Sawant Baug thrives! Continue harvesting across Courtyard & Dongar Slope.', 'good');
  },
  onStartFreshRun: () => {
    gameState.resetSave();
    sound.setMusicZone('courtyard');
    orchard.setActiveZone('courtyard');
    orchard.syncMandiChalkboard(gameState);
    cashews.setActiveZone('courtyard', gameState);
    cashews.respawnAll(gameState);
    controller.resetRuntimeState();
    const spawn = orchard.getSpawnPose('courtyard');
    controller.setPose(spawn.x, spawn.z, spawn.yaw, spawn.pitch);
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    hud.showToast('Started fresh Day 1 harvest!', 'good');
  },
  onToggleMute: () => {
    gameState.isMuted = !gameState.isMuted;
    sound.setMuted(gameState.isMuted);
    gameState.save();
    needsStaticFrameRender = true;
  },
  onToggleMusic: () => {
    const enabled = sound.toggleMusicEnabled();
    needsStaticFrameRender = true;
    return enabled;
  },
  isMusicEnabled: () => sound.isMusicEnabled(),
  onCycleQuality: () => {
    const next = gameState.cycleGraphicsQuality();
    orchard.applyQuality(next, renderer);
    needsStaticFrameRender = true;
    return next;
  },
  onSkipTutorial: () => {
    gameState.skipTutorial();
    needsStaticFrameRender = true;
    hud.showToast('Tutorial skipped — happy harvesting!');
  },
  onDebugAddMoney: () => {
    gameState.balance += 1500;
    gameState.totalRupeesEarned += 1500;
    if (hud.activeModal === 'shop') {
      hud.renderShop(gameState);
    }
    needsStaticFrameRender = true;
    hud.spawnFloatingPopup('+₹1,500', 'gold');
    hud.showToast('Dev: +₹1,500 granted', 'good');
  },
  onDebugSkipSunset: () => {
    gameState.dayTime = DAY_DURATION_SECONDS;
    gameState.isNightfall = true;
    gameState.sunsetPromptShown = true;
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    hud.showToast(
      'Night has fallen — too dark to harvest. Dump & weigh your yield at the gate.',
      'warn'
    );
  },
  onDebugRespawnOrchard: () => {
    cashews.respawnAll(gameState);
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    hud.showToast('Dev: Orchard cashews respawned', 'good');
  },
  onDebugToggleZone: () => {
    const nextZone: ZoneId = gameState.activeZone === 'courtyard' ? 'dongar' : 'courtyard';
    hud.closeDebugPanel();
    travelToZone(nextZone);
  },
  onDebugResetSave: () => {
    hud.closeDebugPanel();
    hud.closeModals();
    gameState.resetSave();
    sound.setMusicZone('courtyard');
    orchard.setActiveZone('courtyard');
    orchard.syncMandiChalkboard(gameState);
    cashews.setActiveZone('courtyard', gameState);
    cashews.respawnAll(gameState);
    controller.resetRuntimeState();
    const spawn = orchard.getSpawnPose('courtyard');
    controller.setPose(spawn.x, spawn.z, spawn.yaw, spawn.pitch);
    orchard.requestShadowUpdate();
    needsStaticFrameRender = true;
    if (!controller.isLocked) {
      hud.openPauseMenu();
    }
    hud.showToast('Dev: Save reset to Day 1', 'warn');
  }
});

controller = new FirstPersonController(
  canvas,
  orchard,
  cashews,
  buckets,
  gameState,
  viewModel,
  sound,
  {
    onInteract: handleInteract,
    onQuickShop: () => {
      controller.releaseLock();
      hud.openShop(gameState);
    },
    onToast: (msg, tone) => hud.showToast(msg, tone),
    onFloatingPopup: (text, tone) => hud.spawnFloatingPopup(text, tone),
    onToggleDebug: () => {
      if (hud.isTransitioning) return;
      if (hud.activeModal === null || hud.activeModal === 'pause') {
        hud.toggleDebugPanel();
      }
    },
    onPointerLockChange: (locked) => {
      if (hud.isTransitioning) return;
      if (!locked && hud.activeModal === null) {
        hud.openPauseMenu();
      } else if (locked && hud.activeModal === 'pause') {
        hud.closeModals();
      }
    },
    onHitFlash: () => hud.triggerHitFlash(),
    onTutorialStepComplete: (finishedAll) => {
      sound.playTutorialChime();
      if (finishedAll) {
        hud.showToast('Tutorial Complete! Earn ₹1,500 to unlock the Upper Terrace.', 'good');
      } else {
        hud.showToast('Step complete! Check your Orchard Checklist.', 'good');
      }
    },
    onPulseBucketMarker: () => hud.pulseBucketMarker(),
    isGameplayActive: () => hud.activeModal === null && !hud.isTransitioning,
    isTransitioning: () => hud.isTransitioning,
    onBalanceEarned: () => {
      triggerLevel2CompleteIfReady();
    }
  }
);

const unlockAudioOnFirstGesture = () => {
  sound.unlock();
  window.removeEventListener('pointerdown', unlockAudioOnFirstGesture, true);
  window.removeEventListener('keydown', unlockAudioOnFirstGesture, true);
};
window.addEventListener('pointerdown', unlockAudioOnFirstGesture, true);
window.addEventListener('keydown', unlockAudioOnFirstGesture, true);

canvas.addEventListener('click', () => {
  if (hud.activeModal === null && !controller.isLocked) {
    void controller.requestLock();
  }
});

(window as unknown as Record<string, unknown>).__konkanInspect = (
  x: number,
  z: number,
  yaw: number,
  pitch: number
) => {
  controller.setPose(x, z, yaw, pitch);
};

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  controller.camera.aspect = w / h;
  controller.camera.updateProjectionMatrix();
  viewModel.setAspect(w / h);
  hud.handleResize(w, h);
  renderer.setSize(w, h);
  needsStaticFrameRender = true;
});

window.addEventListener('beforeunload', () => {
  gameState.save();
});

// Initialize Title Screen and finish loading splash cleanly after first scene frame
hud.setLoadingProgress(60);
hud.openTitleScreen(gameState);

let lastTime = performance.now();
let firstFrameRendered = false;

function animate(now: number): void {
  requestAnimationFrame(animate);

  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  const isTitle = hud.isTitleMode();
  const isPlaying = hud.activeModal === null && controller.isLocked;

  sound.updateMusicContext({
    zone: isTitle ? 'courtyard' : gameState.activeZone,
    dayProgress: isTitle ? 0 : gameState.dayProgress,
    isNightfall: isTitle ? false : gameState.isNightfall,
    isDucked: hud.activeModal !== null && hud.activeModal !== 'title'
  });

  if (isPlaying && controller.hitStopTimer > 0) {
    controller.hitStopTimer = Math.max(0, controller.hitStopTimer - rawDt);
    renderer.clear();
    renderer.render(orchard.scene, controller.camera);
    renderer.clearDepth();
    renderer.render(viewModel.scene, viewModel.camera);
    return;
  }

  if (isPlaying) {
    const {
      dryCompletedCount,
      niroCompletedCount,
      roasterCompletedCount,
      sunsetJustReached
    } = gameState.tick(rawDt);
    if (dryCompletedCount > 0) {
      sound.playDryComplete();
      hud.showToast(`${dryCompletedCount} cashews finished sun-drying (2.25× value)!`, 'good');
    }
    if (niroCompletedCount > 0) {
      const readyBtls = Math.max(1, Math.round(niroCompletedCount / CASHEWS_PER_NIRO_BOTTLE));
      sound.playGlassClink();
      hud.showToast(
        `Niro Press ready — collect ${readyBtls} chilled Niro bottle${readyBtls === 1 ? '' : 's'}!`,
        'good'
      );
    }
    if (roasterCompletedCount > 0) {
      sound.playRoastReadyCollect();
      hud.showToast(`Drum Roaster finished — collect ${roasterCompletedCount} Roasted Kaju!`, 'good');
    }
    if (sunsetJustReached) {
      hud.showToast(
        'Night has fallen — too dark to harvest. Dump & weigh your yield at the gate.',
        'warn'
      );
    }

    if (gameState.pulleyState === 'loading') {
      gameState.pulleyProgress += rawDt / 1.25;
      if (gameState.pulleyProgress >= 1) {
        gameState.pulleyState = 'descending';
        gameState.pulleyProgress = 0;
        sound.playPulleyZip();
        hud.spawnFloatingPopup('Zipping Downhill!', 'gold');
        hud.showToast('Pulley Crate launched downhill to Base Crate!', 'good');
      }
    } else if (gameState.pulleyState === 'descending') {
      gameState.pulleyProgress += rawDt / 3.5;
      if (gameState.pulleyProgress >= 1) {
        const delivered = gameState.commitPulleyArrival();
        sound.playBrassBell();
        if (delivered > 0) {
          hud.spawnFloatingPopup(`+${delivered} Base Crate`, 'gold');
          hud.showToast(`Pulley delivered ${delivered} cashews to Base Crate!`, 'good');
        }
      }
    } else if (gameState.pulleyState === 'returning') {
      gameState.pulleyProgress += rawDt / 1.2;
      if (gameState.pulleyProgress >= 1) {
        gameState.pulleyState = 'idle';
        gameState.pulleyProgress = 0;
      }
    }
  }

  let moveSpeed = 0;
  if (isTitle) {
    lastRenderedModal = 'title';
    needsStaticFrameRender = true;
    // Gentle scenic camera orbit showcasing Sawant Baug house, orchard, hills & sea
    titleOrbitAngle += rawDt * 0.085;
    const camX = Math.sin(titleOrbitAngle) * 14.5;
    const camZ = 4.5 + Math.cos(titleOrbitAngle) * 7.5;
    const camY = 4.4 + Math.sin(titleOrbitAngle * 1.4) * 0.5;
    controller.camera.position.set(camX, camY, camZ);
    controller.camera.lookAt(titleLookTarget);
    orchard.update(rawDt, gameState);

    hud.update(rawDt, gameState, controller.currentContext, controller.camera, false);

    renderer.clear();
    renderer.render(orchard.scene, controller.camera);
  } else if (isPlaying) {
    lastRenderedModal = null;
    needsStaticFrameRender = true;
    moveSpeed = controller.update(rawDt);
    orchard.update(rawDt, gameState);
    cashews.update(rawDt, gameState.hasCatchBunds, gameState.hasRopePulley);
    buckets.update(rawDt, gameState);
    viewModel.update(rawDt, moveSpeed, gameState);

    hud.update(rawDt, gameState, controller.currentContext, controller.camera, true);

    renderer.clear();
    renderer.render(orchard.scene, controller.camera);
    renderer.clearDepth();
    renderer.render(viewModel.scene, viewModel.camera);
  } else {
    if (hud.activeModal !== lastRenderedModal) {
      lastRenderedModal = hud.activeModal;
      needsStaticFrameRender = true;
    }
    if (needsStaticFrameRender) {
      needsStaticFrameRender = false;
      orchard.update(0, gameState);
      viewModel.update(0, 0, gameState);
      hud.update(0, gameState, controller.currentContext, controller.camera, false);

      renderer.clear();
      renderer.render(orchard.scene, controller.camera);
      renderer.clearDepth();
      renderer.render(viewModel.scene, viewModel.camera);
    }
  }

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    hud.finishLoading();
  }
}

requestAnimationFrame(animate);

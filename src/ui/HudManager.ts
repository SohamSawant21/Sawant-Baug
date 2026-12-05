import * as THREE from 'three';
import {
  CASHEWS_PER_KG,
  CASHEWS_PER_NIRO_BOTTLE,
  DaySaleSummary,
  DEMO_GOAL_RUPEES,
  DONGAR_GOAL_RUPEES,
  DRIED_PRICE_PER_KG,
  GameState,
  GraphicsQuality,
  MANDI_BONUSES,
  NIRO_VALUE_MULTIPLIER,
  ROASTED_PRICE_PER_KG,
  UPGRADES,
  UpgradeDef,
  WET_PRICE_PER_KG,
  WILD_DRIED_PRICE_PER_KG,
  WILD_ROASTED_PRICE_PER_KG,
  WILD_WET_PRICE_PER_KG,
  ZoneId
} from '../game/GameState';
import { CrosshairContext } from '../player/FirstPersonController';

const SUN_ICON_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;

const SPEAKER_ON_SVG = `<svg class="svg-sound-on" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;

const SPEAKER_OFF_SVG = `<svg class="svg-sound-off" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>`;

const MUSIC_ON_SVG = `<svg class="svg-music-on" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`;

const MUSIC_OFF_SVG = `<svg class="svg-music-off" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`;

const CHECK_ICON_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

export type ActiveModalType =
  | 'title'
  | 'pause'
  | 'howto'
  | 'shop'
  | 'scale'
  | 'complete'
  | null;

export interface HudActions {
  onPlayGame: (startFresh: boolean) => Promise<boolean>;
  onResumeGame: () => Promise<boolean>;
  onReturnToTitle: () => void;
  onBuyUpgrade: (def: UpgradeDef) => boolean;
  onStartNextMorning: () => void;
  onTravelToDongar: () => void;
  onStayInCourtyard: () => void;
  onContinueEndlessDongar?: () => void;
  onStartFreshRun: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => boolean;
  isMusicEnabled: () => boolean;
  onCycleQuality: () => GraphicsQuality;
  onSkipTutorial: () => void;
  onDebugAddMoney: () => void;
  onDebugSkipSunset: () => void;
  onDebugRespawnOrchard: () => void;
  onDebugToggleZone: () => void;
  onDebugResetSave: () => void;
}

export class HudManager {
  private readonly root: HTMLElement;
  private readonly vignetteEl: HTMLElement;
  private readonly hitFlashEl: HTMLElement;
  private readonly actions: HudActions;

  private loadingScreenEl!: HTMLElement;
  private loadingFillEl!: HTMLElement;
  private zoneTransitionEl!: HTMLElement;
  private zoneTransitionKickerEl!: HTMLElement;
  private zoneTransitionTitleEl!: HTMLElement;
  private zoneTransitionSubEl!: HTMLElement;
  private titleOverlayEl!: HTMLElement;
  private titlePrimaryBtnEl!: HTMLButtonElement;
  private titleNewGameBtnEl!: HTMLButtonElement;

  private dayLabelEl!: HTMLElement;
  private balanceEl!: HTMLElement;
  private dayProgressEl!: HTMLElement;
  private goalRowEl!: HTMLElement;
  private goalLabelEl!: HTMLElement;
  private goalValEl!: HTMLElement;
  private goalFillEl!: HTMLElement;
  private verandahSummaryEl!: HTMLElement;
  private mandiHudHintEl!: HTMLElement;

  private tutorialPanelEl!: HTMLElement;
  private tutorialListEl!: HTMLElement;

  private crosshairDotEl!: HTMLElement;
  private crosshairHintEl!: HTMLElement;
  private popupLayerEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private posturePillEl!: HTMLElement;
  private sunsetBannerEl!: HTMLElement;

  private toolHeaderEl!: HTMLElement;
  private toolBadgeEl!: HTMLElement;
  private clogBadgeEl!: HTMLElement;
  private skewerRowEl!: HTMLElement;
  private skewerDotsEl!: HTMLElement;
  private skewerCountEl!: HTMLElement;
  private basketLabelEl!: HTMLElement;
  private basketCountEl!: HTMLElement;
  private basketStatusEl!: HTMLElement;
  private basketFillEl!: HTMLElement;
  private bucketMarkerEl!: HTMLElement;
  private keybindLegendEl!: HTMLElement;
  private kbBucketEl!: HTMLElement;
  private kbHookEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private muteLabelEl!: HTMLElement;
  private musicBtnEl!: HTMLButtonElement;
  private musicLabelEl!: HTMLElement;
  private pauseMuteBtnEl!: HTMLButtonElement;
  private pauseMusicBtnEl!: HTMLButtonElement;
  private pauseQualityBtnEl!: HTMLButtonElement;
  private pauseSkipTutBtnEl!: HTMLButtonElement;

  private readonly markerWorldTarget = new THREE.Vector3();
  private readonly markerViewPt = new THREE.Vector3();
  private readonly markerNdc = new THREE.Vector3();

  private debugPanelEl!: HTMLElement;
  private pauseModalEl!: HTMLElement;
  private pauseSubtitleEl!: HTMLElement;
  private howtoModalEl!: HTMLElement;
  private shopModalEl!: HTMLElement;
  private shopBalanceEl!: HTMLElement;
  private shopListEl!: HTMLElement;
  private scaleModalEl!: HTMLElement;
  private scaleTitleEl!: HTMLElement;
  private scaleDaySubtitleEl!: HTMLElement;
  private scaleMandiRibbonEl!: HTMLElement;
  private scaleTallyGridEl!: HTMLElement;
  private scaleReminderEl!: HTMLElement;
  private scaleConfirmBtnEl!: HTMLButtonElement;
  private completeModalEl!: HTMLElement;
  private completeTitleEl!: HTMLElement;
  private completeSubtitleEl!: HTMLElement;
  private completeStatsGridEl!: HTMLElement;
  private completeActionsL1El!: HTMLElement;
  private completeActionsL2El!: HTMLElement;

  private toastTimer = 0;
  private hitFlashTimer = 0;
  private markerPulseTimer = 0;
  private debugVisible = false;
  private isResumingLock = false;
  private isTransitioningZone = false;
  private readonly activePopups: { el: HTMLElement; remaining: number }[] = [];
  private howtoReturnTo: 'title' | 'pause' = 'title';
  private lastTutorialSignature = '';
  public activeModal: ActiveModalType = 'title';

  private viewportW = window.innerWidth;
  private viewportH = window.innerHeight;

  // Cached HUD state for dirty-checked DOM updates
  private lastIsPausedClass: boolean | null = null;
  private lastDayText = '';
  private lastNightfall: boolean | null = null;
  private lastBalanceNum = -1;
  private lastBalanceStr = '₹0';
  private lastDayPct = '';
  private lastGoalPct = '';
  private lastGoalLabel = '';
  private lastGoalVal = '';
  private lastGoalClass = '';
  private lastVerandahText = '';
  private lastMandiHintText = '';
  private lastSunsetVisible: boolean | null = null;
  private lastCrouchActive: boolean | null = null;
  private lastCrosshairDotClass = '';
  private lastCrosshairHint = '';
  private lastCrosshairHintVis: boolean | null = null;
  private lastToolHeaderDisp = '';
  private lastToolBadge = '';
  private lastSkewerDisp = '';
  private lastSkewerCount = '';
  private lastSkewerSig = '';
  private lastClogDisp = '';
  private lastBasketLabel = '';
  private lastBasketStatusDisp = '';
  private lastBasketStatusText = '';
  private lastBasketStatusClass = '';
  private lastBasketCountText = '';
  private lastBasketCountClass = '';
  private lastBasketFillPct = '';
  private lastBasketFillClass = '';
  private lastKbBucketDisp = '';
  private lastKbHookDisp = '';
  private lastPauseSkipDisp = '';
  private lastFaded: boolean | null = null;
  private lastIsMuted: boolean | null = null;
  private lastIsMusicEnabled: boolean | null = null;
  private lastQualityLabel = '';
  private lastMarkerVisible: boolean | null = null;
  private lastMarkerLeft = '';
  private lastMarkerTop = '';
  private lastMarkerText = '';
  private lastMarkerPulse: boolean | null = null;

  constructor(actions: HudActions) {
    this.actions = actions;
    this.root = document.getElementById('hud-root')!;
    this.vignetteEl = document.getElementById('crouch-vignette')!;
    this.hitFlashEl = document.getElementById('hit-flash')!;
    this.buildDOM();
    this.root.classList.add('title-mode');
  }

  private buildDOM(): void {
    this.root.innerHTML = `
      <!-- Loading Splash -->
      <div class="loading-screen" id="loading-screen">
        <h1 class="loading-title">Sawant Baug</h1>
        <div class="loading-sub">Preparing orchard…</div>
        <div class="loading-bar-track">
          <div class="loading-bar-fill" id="loading-bar-fill"></div>
        </div>
      </div>

      <!-- Zone Travel Transition Card -->
      <div class="zone-transition" id="zone-transition" aria-live="polite">
        <div class="zone-transition-kicker" id="zone-transition-kicker">Village Trail</div>
        <h2 class="zone-transition-title" id="zone-transition-title">Dongar Slope</h2>
        <p class="zone-transition-sub" id="zone-transition-sub">Heading up the village trail to the Dongar Slope…</p>
      </div>

      <!-- Boxless Scenic Title Screen Overlay -->
      <div class="title-overlay visible" id="modal-title">
        <div class="title-content">
          <div class="title-kicker">Konkan Cashew Orchard</div>
          <h1 class="title-brand">Sawant Baug</h1>
          <p class="title-tagline">
            Pick by hand, craft a bamboo nail-stick, and tend the sunlit Konkan orchard.
          </p>
          <div class="title-actions">
            <button class="primary-btn" id="btn-title-play">Play Game</button>
            <div class="title-sub-actions">
              <button class="title-ghost-btn" id="btn-title-new" style="display:none">New Game</button>
              <button class="title-link-btn" id="btn-title-howto">How to Play</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Weightless Floating Gameplay HUD -->
      <div class="hud-top-left gameplay-hud">
        <div class="day-row">
          <span class="day-label">${SUN_ICON_SVG}<span id="hud-day-label">Day 1 · Morning</span></span>
          <span class="balance-label" id="hud-balance">₹0</span>
        </div>
        <div class="hud-hairline-track">
          <div class="hud-hairline-fill" id="hud-day-progress" style="width:0%"></div>
        </div>
        <div class="goal-wrap">
          <div class="goal-row" id="hud-goal-row">
            <span id="hud-goal-label">Upper Terrace Goal</span>
            <span id="hud-goal-val">₹0 / ₹1,500</span>
          </div>
          <div class="hud-hairline-track">
            <div class="hud-hairline-fill goal-fill" id="hud-goal-fill" style="width:0%"></div>
          </div>
        </div>
        <div class="verandah-summary" id="hud-verandah-summary">Crate: 0 wet</div>
        <div class="mandi-hud-hint" id="hud-mandi-hint" style="display:none"></div>
      </div>

      <div class="hud-top-right gameplay-hud">
        <div class="top-right-buttons">
          <button class="icon-btn" id="hud-music-btn" title="Toggle Background Music">
            ${MUSIC_ON_SVG}${MUSIC_OFF_SVG}<span id="hud-music-label">Music: On</span>
          </button>
          <button class="icon-btn" id="hud-mute-btn" title="Toggle Sound (M)">
            ${SPEAKER_ON_SVG}${SPEAKER_OFF_SVG}<span id="hud-mute-label">Sound</span>
          </button>
        </div>
        <div class="tutorial-panel" id="hud-tutorial-panel">
          <div class="tutorial-head">
            <span class="tutorial-title">Orchard Checklist</span>
            <button class="tutorial-skip" id="btn-skip-tutorial" title="Skip Tutorial">Skip ×</button>
          </div>
          <div class="tutorial-list" id="hud-tutorial-list"></div>
        </div>
      </div>

      <div class="sunset-banner gameplay-hud" id="hud-sunset-banner">
        Nightfall — Dump &amp; weigh your harvest at the Gate Scale (Kanta) [E]
      </div>

      <div id="hud-popup-layer" class="gameplay-hud"></div>
      <div class="bucket-marker gameplay-hud" id="hud-bucket-marker"></div>

      <div class="crosshair-wrap gameplay-hud">
        <div class="crosshair-dot" id="hud-crosshair-dot"></div>
        <div class="crosshair-hint" id="hud-crosshair-hint"></div>
      </div>

      <div class="floating-toast gameplay-hud" id="hud-toast"></div>
      <div class="posture-pill gameplay-hud" id="hud-posture-pill">Crouching</div>

      <div class="hud-bottom-left gameplay-hud" id="hud-keybinds">
        <kbd>WASD</kbd> Move · <kbd>C</kbd> Crouch<span id="hud-kb-bucket" style="display:none"> · <kbd>G</kbd> Bucket</span><span id="hud-kb-hook" style="display:none"> · <kbd>Q</kbd> Hook</span> · <kbd>LMB</kbd> Pick/Jab · <kbd>RMB</kbd> Flick · <kbd>E</kbd> Use · <kbd>B</kbd> Shop · <kbd>M</kbd> Mute · <kbd>Esc</kbd> Pause
      </div>

      <div class="hud-bottom-right gameplay-hud">
        <div class="tool-header" id="hud-tool-header" style="display:none">
          <span class="tool-badge" id="hud-tool-badge">Bare Hands</span>
          <span class="clog-badge" id="hud-clog-badge" style="display:none">CLOGGED [RMB/R]</span>
        </div>
        <div class="skewer-row" id="hud-skewer-row" style="display:none">
          <div class="skewer-dots" id="hud-skewer-dots"></div>
          <span id="hud-skewer-count">0 / 3 on nail</span>
        </div>
        <div>
          <div class="basket-row">
            <span class="basket-title-wrap">
              <span id="hud-basket-label">Bare Hands</span>
              <span class="basket-status" id="hud-basket-status" style="display:none">In Hand</span>
            </span>
            <span id="hud-basket-count">0 / 5</span>
          </div>
          <div class="basket-track">
            <div class="basket-fill" id="hud-basket-fill" style="width:0%"></div>
          </div>
        </div>
      </div>

      <div class="debug-panel" id="hud-debug-panel">
        <div class="debug-title">Playtest Tools (Shift+P)</div>
        <button class="debug-btn" id="dbg-add-money">+ ₹1,500 Grant</button>
        <button class="debug-btn" id="dbg-sunset">Skip to Sunset</button>
        <button class="debug-btn" id="dbg-respawn">Respawn Orchard</button>
        <button class="debug-btn" id="dbg-travel-zone">Travel: Courtyard / Dongar</button>
        <button class="debug-btn danger" id="dbg-reset-save">Reset Save</button>
      </div>

      <!-- Pause Modal (Esc) -->
      <div class="modal-backdrop" id="modal-pause">
        <div class="modal-card" style="max-width:380px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Sawant Baug</h2>
              <p class="modal-subtitle" id="pause-subtitle">Paused — select Resume to return to the orchard.</p>
            </div>
          </div>
          <div class="pause-menu-buttons">
            <button class="primary-btn" id="btn-pause-resume">Resume</button>
            <button class="secondary-btn" id="btn-pause-howto">How to Play</button>
            <button class="secondary-btn" id="btn-pause-skip-tutorial" style="display:none">Skip Tutorial</button>
            <button class="secondary-btn" id="btn-pause-mute">Sound: On</button>
            <button class="secondary-btn" id="btn-pause-music">Music: On</button>
            <button class="secondary-btn" id="btn-pause-quality">Graphics: Balanced</button>
            <button class="secondary-btn" id="btn-pause-fullscreen">Toggle Fullscreen</button>
            <button class="secondary-btn" id="btn-pause-title">Return to Title</button>
          </div>
        </div>
      </div>

      <!-- How to Play Modal -->
      <div class="modal-backdrop" id="modal-howto">
        <div class="modal-card" style="max-width:540px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">How to Play</h2>
              <p class="modal-subtitle">From bare hands to a thriving Konkan cashew harvest.</p>
            </div>
          </div>
          <div class="how-to-grid">
            <div class="how-to-card">
              <h4>1. Pick 5 by Hand</h4>
              <p>Press <strong>C</strong>, <strong>Ctrl</strong>, or <strong>Shift</strong> to crouch and pick ripe cashews (<strong>LMB</strong>, max 5). Dump at the Verandah Crate (<strong>E</strong>) and sell at the Gate Scale (<strong>E</strong>).</p>
            </div>
            <div class="how-to-card">
              <h4>2. Placeable Bucket</h4>
              <p>Buy the <strong>Paint Bucket (₹110)</strong> at the Workbench (<strong>E</strong>/<strong>B</strong>) to carry 15 cashews. Set it under a tree with <strong>G</strong>, crouch to toss nuts in, and pick up with <strong>E</strong> or <strong>G</strong>.</p>
            </div>
            <div class="how-to-card">
              <h4>3. Bamboo Nail-Stick</h4>
              <p>Buy the <strong>Bamboo Pole + Nail (₹220)</strong> to stand tall and skewer soft <em>bondas</em> (<strong>LMB</strong>). Avoid hard nuts and rotten fruit; flick stacks into your bucket with <strong>RMB</strong>, <strong>R</strong>, or <strong>F</strong>.</p>
            </div>
            <div class="how-to-card">
              <h4>4. Sun-Dry &amp; Weigh</h4>
              <p>Drying nuts on the Angan Mat (25s) boosts value 2.25× (₹180/kg). Weigh &amp; sell anytime at the Gate Scale (<strong>E</strong>) to reach ₹1,500.</p>
            </div>
          </div>
          <div class="modal-footer">
            <button class="primary-btn" id="btn-howto-close">Got It</button>
          </div>
        </div>
      </div>

      <!-- Workbench Upgrade Shop Modal -->
      <div class="modal-backdrop" id="modal-shop">
        <div class="modal-card shop-card">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Verandah Workbench</h2>
              <p class="modal-subtitle">Tools, woven containers, and sun-drying gear.</p>
            </div>
            <div class="shop-balance" id="shop-balance">₹0</div>
          </div>
          <div class="shop-list" id="shop-list"></div>
          <div class="modal-footer">
            <span class="modal-esc-hint">Esc to close</span>
            <button class="primary-btn" id="btn-close-shop">Back to Orchard</button>
          </div>
        </div>
      </div>

      <!-- Evening Weighing Scale (Kanta) Modal -->
      <div class="modal-backdrop" id="modal-scale">
        <div class="modal-card" style="max-width:480px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title" id="scale-title">Evening Weighing · Day 1</h2>
              <p class="modal-subtitle" id="scale-day-subtitle">10 cashews = 1 kg · Village Kanta Ledger</p>
            </div>
          </div>
          <div class="mandi-rate-ribbon" id="scale-mandi-ribbon" style="display:none"></div>
          <div class="tally-grid" id="scale-tally-grid"></div>
          <div class="scale-reminder" id="scale-reminder" style="display:none"></div>
          <div class="modal-footer">
            <button class="secondary-btn" id="btn-scale-back">Back to Orchard</button>
            <button class="primary-btn" id="btn-next-morning">Weigh &amp; Start Next Morning</button>
          </div>
        </div>
      </div>

      <!-- Milestone / Level Complete Modal -->
      <div class="modal-backdrop" id="modal-complete">
        <div class="modal-card" style="max-width:500px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title" id="complete-title">Dongar Slope Unlocked · Level 2</h2>
              <p class="modal-subtitle" id="complete-subtitle">
                The village trail is now open to the family's wild hillside cashew slope — home to <strong>2× value Wild <em>Dongar Kaju</em></strong> (₹160/kg wet · ₹360/kg dried).
              </p>
            </div>
          </div>
          <div class="tally-grid" id="complete-stats-grid"></div>
          <div class="modal-footer" id="complete-actions-l1" style="justify-content:space-between">
            <button class="secondary-btn" id="btn-fresh-run">Start Fresh Run</button>
            <div style="display:flex;gap:10px">
              <button class="secondary-btn" id="btn-stay-courtyard">Stay in Courtyard</button>
              <button class="primary-btn" id="btn-travel-dongar">Travel to Dongar Slope</button>
            </div>
          </div>
          <div class="modal-footer" id="complete-actions-l2" style="display:none;justify-content:space-between">
            <button class="secondary-btn" id="btn-fresh-run-l2">Start Fresh Run</button>
            <button class="primary-btn" id="btn-continue-endless">Continue Endless Orchard</button>
          </div>
        </div>
      </div>
    `;

    this.loadingScreenEl = document.getElementById('loading-screen')!;
    this.loadingFillEl = document.getElementById('loading-bar-fill')!;
    this.zoneTransitionEl = document.getElementById('zone-transition')!;
    this.zoneTransitionKickerEl = document.getElementById('zone-transition-kicker')!;
    this.zoneTransitionTitleEl = document.getElementById('zone-transition-title')!;
    this.zoneTransitionSubEl = document.getElementById('zone-transition-sub')!;
    this.titleOverlayEl = document.getElementById('modal-title')!;
    this.titlePrimaryBtnEl = document.getElementById('btn-title-play') as HTMLButtonElement;
    this.titleNewGameBtnEl = document.getElementById('btn-title-new') as HTMLButtonElement;

    this.dayLabelEl = document.getElementById('hud-day-label')!;
    this.balanceEl = document.getElementById('hud-balance')!;
    this.dayProgressEl = document.getElementById('hud-day-progress')!;
    this.goalRowEl = document.getElementById('hud-goal-row')!;
    this.goalLabelEl = document.getElementById('hud-goal-label')!;
    this.goalValEl = document.getElementById('hud-goal-val')!;
    this.goalFillEl = document.getElementById('hud-goal-fill')!;
    this.verandahSummaryEl = document.getElementById('hud-verandah-summary')!;
    this.mandiHudHintEl = document.getElementById('hud-mandi-hint')!;

    this.tutorialPanelEl = document.getElementById('hud-tutorial-panel')!;
    this.tutorialListEl = document.getElementById('hud-tutorial-list')!;

    this.crosshairDotEl = document.getElementById('hud-crosshair-dot')!;
    this.crosshairHintEl = document.getElementById('hud-crosshair-hint')!;
    this.popupLayerEl = document.getElementById('hud-popup-layer')!;
    this.toastEl = document.getElementById('hud-toast')!;
    this.posturePillEl = document.getElementById('hud-posture-pill')!;
    this.sunsetBannerEl = document.getElementById('hud-sunset-banner')!;

    this.toolHeaderEl = document.getElementById('hud-tool-header')!;
    this.toolBadgeEl = document.getElementById('hud-tool-badge')!;
    this.clogBadgeEl = document.getElementById('hud-clog-badge')!;
    this.skewerRowEl = document.getElementById('hud-skewer-row')!;
    this.skewerDotsEl = document.getElementById('hud-skewer-dots')!;
    this.skewerCountEl = document.getElementById('hud-skewer-count')!;
    this.basketLabelEl = document.getElementById('hud-basket-label')!;
    this.basketCountEl = document.getElementById('hud-basket-count')!;
    this.basketStatusEl = document.getElementById('hud-basket-status')!;
    this.basketFillEl = document.getElementById('hud-basket-fill')!;
    this.bucketMarkerEl = document.getElementById('hud-bucket-marker')!;
    this.keybindLegendEl = document.getElementById('hud-keybinds')!;
    this.kbBucketEl = document.getElementById('hud-kb-bucket')!;
    this.kbHookEl = document.getElementById('hud-kb-hook')!;
    this.muteBtnEl = document.getElementById('hud-mute-btn') as HTMLButtonElement;
    this.muteLabelEl = document.getElementById('hud-mute-label')!;
    this.musicBtnEl = document.getElementById('hud-music-btn') as HTMLButtonElement;
    this.musicLabelEl = document.getElementById('hud-music-label')!;
    this.pauseMuteBtnEl = document.getElementById('btn-pause-mute') as HTMLButtonElement;
    this.pauseMusicBtnEl = document.getElementById('btn-pause-music') as HTMLButtonElement;
    this.pauseQualityBtnEl = document.getElementById('btn-pause-quality') as HTMLButtonElement;
    this.pauseSkipTutBtnEl = document.getElementById('btn-pause-skip-tutorial') as HTMLButtonElement;

    this.debugPanelEl = document.getElementById('hud-debug-panel')!;
    this.pauseModalEl = document.getElementById('modal-pause')!;
    this.pauseSubtitleEl = document.getElementById('pause-subtitle')!;
    this.howtoModalEl = document.getElementById('modal-howto')!;
    this.shopModalEl = document.getElementById('modal-shop')!;
    this.shopBalanceEl = document.getElementById('shop-balance')!;
    this.shopListEl = document.getElementById('shop-list')!;
    this.scaleModalEl = document.getElementById('modal-scale')!;
    this.scaleTitleEl = document.getElementById('scale-title')!;
    this.scaleDaySubtitleEl = document.getElementById('scale-day-subtitle')!;
    this.scaleMandiRibbonEl = document.getElementById('scale-mandi-ribbon')!;
    this.scaleTallyGridEl = document.getElementById('scale-tally-grid')!;
    this.scaleReminderEl = document.getElementById('scale-reminder')!;
    this.scaleConfirmBtnEl = document.getElementById('btn-next-morning') as HTMLButtonElement;
    this.completeModalEl = document.getElementById('modal-complete')!;
    this.completeTitleEl = document.getElementById('complete-title')!;
    this.completeSubtitleEl = document.getElementById('complete-subtitle')!;
    this.completeStatsGridEl = document.getElementById('complete-stats-grid')!;
    this.completeActionsL1El = document.getElementById('complete-actions-l1')!;
    this.completeActionsL2El = document.getElementById('complete-actions-l2')!;

    // Title Screen Buttons
    this.titlePrimaryBtnEl.addEventListener('click', () => {
      void this.startOrResumeFromModal(() => this.actions.onPlayGame(false));
    });
    this.titleNewGameBtnEl.addEventListener('click', () => {
      void this.startOrResumeFromModal(() => this.actions.onPlayGame(true));
    });
    document.getElementById('btn-title-howto')!.addEventListener('click', () => {
      this.openHowToPlay('title');
    });

    // Pause Menu Buttons
    document.getElementById('btn-pause-resume')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(() => this.actions.onResumeGame());
    });
    document.getElementById('btn-pause-howto')!.addEventListener('click', () => {
      this.openHowToPlay('pause');
    });
    this.pauseSkipTutBtnEl.addEventListener('click', () => {
      this.actions.onSkipTutorial();
      this.pauseSkipTutBtnEl.style.display = 'none';
    });
    this.pauseMuteBtnEl.addEventListener('click', () => {
      this.actions.onToggleMute();
    });
    this.pauseMusicBtnEl.addEventListener('click', () => {
      const enabled = this.actions.onToggleMusic();
      this.syncMusicLabel(enabled);
    });
    this.pauseQualityBtnEl.addEventListener('click', () => {
      const next = this.actions.onCycleQuality();
      this.syncQualityLabel(next);
    });
    document.getElementById('btn-pause-fullscreen')!.addEventListener('click', () => {
      const appEl = document.getElementById('app')!;
      if (!document.fullscreenElement) {
        void appEl.requestFullscreen?.().catch(() => {});
      } else {
        void document.exitFullscreen?.().catch(() => {});
      }
    });
    document.getElementById('btn-pause-title')!.addEventListener('click', () => {
      this.actions.onReturnToTitle();
    });

    document.getElementById('btn-howto-close')!.addEventListener('click', () => {
      this.closeHowToPlay();
    });

    window.addEventListener('keydown', (e) => {
      if (this.isTransitioningZone) return;
      if (e.code !== 'Escape' || e.repeat) return;
      if (this.activeModal === 'shop' || this.activeModal === 'scale') {
        e.preventDefault();
        void this.startOrResumeFromModal(() => this.actions.onResumeGame());
      } else if (this.activeModal === 'howto') {
        e.preventDefault();
        this.closeHowToPlay();
      }
    });

    document.getElementById('btn-skip-tutorial')!.addEventListener('click', () => {
      this.actions.onSkipTutorial();
    });

    document.getElementById('btn-close-shop')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(() => this.actions.onResumeGame());
    });

    document.getElementById('btn-scale-back')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(() => this.actions.onResumeGame());
    });

    document.getElementById('btn-next-morning')!.addEventListener('click', () => {
      if (this.isResumingLock) return;
      this.actions.onStartNextMorning();
      if (this.activeModal === 'complete') return;
      void this.startOrResumeFromModal(() => this.actions.onResumeGame());
    });

    document.getElementById('btn-travel-dongar')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(
        () => this.actions.onResumeGame(),
        () => this.actions.onTravelToDongar()
      );
    });

    document.getElementById('btn-stay-courtyard')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(
        () => this.actions.onResumeGame(),
        () => this.actions.onStayInCourtyard()
      );
    });

    document.getElementById('btn-fresh-run')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(
        () => this.actions.onResumeGame(),
        () => this.actions.onStartFreshRun()
      );
    });

    document.getElementById('btn-fresh-run-l2')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(
        () => this.actions.onResumeGame(),
        () => this.actions.onStartFreshRun()
      );
    });

    document.getElementById('btn-continue-endless')!.addEventListener('click', () => {
      void this.startOrResumeFromModal(
        () => this.actions.onResumeGame(),
        () => this.actions.onContinueEndlessDongar?.()
      );
    });

    this.muteBtnEl.addEventListener('click', () => {
      this.actions.onToggleMute();
    });
    this.musicBtnEl.addEventListener('click', () => {
      const enabled = this.actions.onToggleMusic();
      this.syncMusicLabel(enabled);
    });
    this.syncMusicLabel(this.actions.isMusicEnabled());

    document.getElementById('dbg-add-money')!.addEventListener('click', () => {
      this.actions.onDebugAddMoney();
    });
    document.getElementById('dbg-sunset')!.addEventListener('click', () => {
      this.actions.onDebugSkipSunset();
    });
    document.getElementById('dbg-respawn')!.addEventListener('click', () => {
      this.actions.onDebugRespawnOrchard();
    });
    document.getElementById('dbg-travel-zone')!.addEventListener('click', () => {
      this.actions.onDebugToggleZone();
    });
    document.getElementById('dbg-reset-save')!.addEventListener('click', () => {
      this.actions.onDebugResetSave();
    });
  }

  public get isTransitioning(): boolean {
    return this.isTransitioningZone;
  }

  public playZoneTransition(targetZone: ZoneId, onSwap: () => void): void {
    if (this.isTransitioningZone) return;
    this.isTransitioningZone = true;

    if (targetZone === 'dongar') {
      this.zoneTransitionKickerEl.textContent = 'Village Trail · Level 2';
      this.zoneTransitionTitleEl.textContent = 'Dongar Slope';
      this.zoneTransitionSubEl.textContent =
        'Heading up the village trail to the Dongar Slope…';
    } else {
      this.zoneTransitionKickerEl.textContent = 'Village Trail · Level 1';
      this.zoneTransitionTitleEl.textContent = 'Homestead Courtyard';
      this.zoneTransitionSubEl.textContent = 'Returning to the Homestead Courtyard…';
    }

    this.zoneTransitionEl.classList.add('visible');

    window.setTimeout(() => {
      onSwap();
      window.setTimeout(() => {
        this.zoneTransitionEl.classList.remove('visible');
        window.setTimeout(() => {
          this.isTransitioningZone = false;
        }, 200);
      }, 300);
    }, 200);
  }

  public finishLoading(): void {
    this.loadingFillEl.style.width = '100%';
    window.setTimeout(() => {
      this.loadingScreenEl.classList.add('hidden');
    }, 320);
  }

  public isTitleMode(): boolean {
    return this.root.classList.contains('title-mode');
  }

  public setLoadingProgress(pct: number): void {
    this.loadingFillEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  public openTitleScreen(gameState: GameState): void {
    this.activeModal = 'title';
    this.root.classList.add('title-mode');
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.howtoModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.scaleModalEl.classList.remove('visible');
    this.completeModalEl.classList.remove('visible');

    if (gameState.hasSavedGame) {
      this.titlePrimaryBtnEl.textContent = `Continue · Day ${gameState.day} (₹${gameState.balance.toLocaleString()})`;
      this.titleNewGameBtnEl.style.display = 'inline-block';
    } else {
      this.titlePrimaryBtnEl.textContent = 'Play Game';
      this.titleNewGameBtnEl.style.display = 'none';
    }

    this.titleOverlayEl.classList.add('visible');
  }

  public openPauseMenu(cooldownNote = false): void {
    if (this.isTransitioningZone) return;
    if (
      this.activeModal === 'title' ||
      this.activeModal === 'howto' ||
      this.activeModal === 'shop' ||
      this.activeModal === 'scale' ||
      this.activeModal === 'complete'
    ) {
      return;
    }
    this.activeModal = 'pause';
    this.pauseSubtitleEl.textContent = cooldownNote
      ? 'Click Resume to return to the orchard.'
      : 'Paused — select Resume to return to the orchard.';
    this.pauseModalEl.classList.add('visible');
  }

  private async startOrResumeFromModal(
    attemptLock: () => Promise<boolean>,
    beforeLock?: () => void
  ): Promise<void> {
    if (this.isResumingLock) return;
    this.isResumingLock = true;
    try {
      beforeLock?.();
      const locked = await attemptLock();
      if (locked) {
        this.closeModals();
      } else {
        this.root.classList.remove('title-mode');
        this.titleOverlayEl.classList.remove('visible');
        this.howtoModalEl.classList.remove('visible');
        this.shopModalEl.classList.remove('visible');
        this.scaleModalEl.classList.remove('visible');
        this.completeModalEl.classList.remove('visible');
        this.activeModal = null;
        this.openPauseMenu(true);
      }
    } finally {
      this.isResumingLock = false;
    }
  }

  private closeHowToPlay(): void {
    this.howtoModalEl.classList.remove('visible');
    if (this.howtoReturnTo === 'title') {
      this.activeModal = 'title';
      this.titleOverlayEl.classList.add('visible');
    } else {
      this.activeModal = 'pause';
      this.pauseModalEl.classList.add('visible');
    }
  }

  private openHowToPlay(returnTo: 'title' | 'pause'): void {
    this.howtoReturnTo = returnTo;
    this.activeModal = 'howto';
    this.titleOverlayEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.howtoModalEl.classList.add('visible');
  }

  public spawnFloatingPopup(text: string, tone: 'gold' | 'good' | 'warn' = 'gold'): void {
    const el = document.createElement('div');
    el.className = `reticle-popup ${tone}`;
    el.textContent = text;
    const jitterX = (Math.random() - 0.5) * 32;
    el.style.marginLeft = `${jitterX.toFixed(0)}px`;
    this.popupLayerEl.appendChild(el);
    this.activePopups.push({ el, remaining: 0.8 });
  }

  public showToast(msg: string, tone: 'normal' | 'warn' | 'good' = 'normal'): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('warn', 'good');
    if (tone !== 'normal') {
      this.toastEl.classList.add(tone);
    }
    this.toastEl.classList.add('visible');
    this.toastTimer = 1.6;
  }

  public triggerHitFlash(): void {
    this.hitFlashEl.classList.add('active');
    this.hitFlashTimer = 0.09;
  }

  public pulseBucketMarker(): void {
    this.markerPulseTimer = 0.75;
  }

  public toggleDebugPanel(): void {
    this.debugVisible = !this.debugVisible;
    this.debugPanelEl.classList.toggle('visible', this.debugVisible);
  }

  public closeDebugPanel(): void {
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
  }

  public openShop(gameState: GameState): void {
    this.activeModal = 'shop';
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.scaleModalEl.classList.remove('visible');
    this.completeModalEl.classList.remove('visible');
    this.renderShop(gameState);
    this.shopModalEl.classList.add('visible');
  }

  public renderShop(gameState: GameState): void {
    this.shopBalanceEl.textContent = `₹${gameState.balance.toLocaleString()}`;
    this.shopListEl.innerHTML = '';

    const showDongarGear = gameState.upperTerraceUnlocked || gameState.activeZone === 'dongar';
    const courtyardDefs = UPGRADES.filter((u) => u.section !== 'dongar');
    const dongarDefs = showDongarGear ? UPGRADES.filter((u) => u.section === 'dongar') : [];

    const appendSectionGrid = (defs: UpgradeDef[]) => {
      const grid = document.createElement('div');
      grid.className = 'shop-grid-section';

      for (const def of defs) {
        const owned = gameState.hasUpgrade(def.id);
        const reqDef = def.requires ? UPGRADES.find((u) => u.id === def.requires) : undefined;
        const reqMissing = Boolean(reqDef && !gameState.hasUpgrade(reqDef.id));
        const canBuy = gameState.canBuyUpgrade(def);

        const item = document.createElement('div');
        item.className = `shop-item ${owned ? 'owned' : reqMissing ? 'locked' : ''}`;

        const info = document.createElement('div');
        info.className = 'shop-item-info';

        const title = document.createElement('div');
        title.className = 'shop-item-title';
        title.textContent = def.name;
        info.appendChild(title);

        const desc = document.createElement('div');
        desc.className = 'shop-item-desc';
        desc.textContent = def.description;
        info.appendChild(desc);

        if (reqMissing && reqDef) {
          const reqNote = document.createElement('div');
          reqNote.className = 'shop-req-note';
          reqNote.textContent = `Requires ${reqDef.name}`;
          info.appendChild(reqNote);
        }

        item.appendChild(info);

        if (owned) {
          const tag = document.createElement('span');
          tag.className = 'owned-tag';
          tag.innerHTML = `${CHECK_ICON_SVG} Owned`;
          item.appendChild(tag);
        } else {
          const btn = document.createElement('button');
          btn.className = 'buy-btn';
          btn.textContent = `₹${def.cost}`;
          btn.disabled = !canBuy;
          btn.addEventListener('click', () => {
            if (this.actions.onBuyUpgrade(def)) {
              this.renderShop(gameState);
            }
          });
          item.appendChild(btn);
        }

        grid.appendChild(item);
      }

      this.shopListEl.appendChild(grid);
    };

    appendSectionGrid(courtyardDefs);

    if (dongarDefs.length > 0) {
      const header = document.createElement('div');
      header.className = 'shop-section-header';
      header.innerHTML = '<span>Dongar Slope Gear</span><span>Hillside Specialist Tools</span>';
      this.shopListEl.appendChild(header);
      appendSectionGrid(dongarDefs);
    }
  }

  public openScaleSummary(summary: DaySaleSummary): void {
    this.activeModal = 'scale';
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.completeModalEl.classList.remove('visible');
    this.scaleTitleEl.textContent = `Evening Weighing · Day ${summary.day}`;
    this.scaleDaySubtitleEl.textContent = `${CASHEWS_PER_KG} cashews = 1 kg · Village Kanta Ledger`;

    if (summary.mandiBonusId) {
      const def = MANDI_BONUSES[summary.mandiBonusId];
      this.scaleMandiRibbonEl.style.display = 'flex';
      this.scaleMandiRibbonEl.innerHTML = `<span>Today's Mandi Rate</span><span>${def.shortTitle}</span>`;
    } else {
      this.scaleMandiRibbonEl.style.display = 'none';
    }

    const hasWildWet = summary.wildWetCount > 0;
    const hasWildDried = summary.wildDriedCount > 0;
    const hasNiroStd = summary.niroStdCount > 0;
    const hasNiroWild = summary.niroWildCount > 0;
    const hasRoastedStd = summary.roastedStdCount > 0;
    const hasRoastedWild = summary.roastedWildCount > 0;

    const driedRateNote = summary.mandiBonusId === 'dried_export' ? ' (+25%)' : '';
    const niroRateNote = summary.mandiBonusId === 'niro_demand' ? ' (+30%)' : '';
    const roastRateNote = summary.mandiBonusId === 'roasted_festival' ? ' (+25%)' : '';
    const niroStdRateKg = Math.round(WET_PRICE_PER_KG * NIRO_VALUE_MULTIPLIER);
    const niroWildRateKg = Math.round(WILD_WET_PRICE_PER_KG * NIRO_VALUE_MULTIPLIER);

    let rowsHtml = `
      <span class="tally-label">Wet Cashews (₹${WET_PRICE_PER_KG}/kg)</span>
      <span class="tally-val" id="tally-wet">0 nuts (0.0 kg) · ₹0</span>

      <span class="tally-label">Sun-Dried Cashews (₹${DRIED_PRICE_PER_KG}/kg${driedRateNote})</span>
      <span class="tally-val" id="tally-dried">0 nuts (0.0 kg) · ₹0</span>
    `;
    if (hasWildWet) {
      rowsHtml += `
        <span class="tally-label">Wild <em>Dongar</em> Wet (₹${WILD_WET_PRICE_PER_KG}/kg)</span>
        <span class="tally-val" id="tally-wild-wet">0 nuts (0.0 kg) · ₹0</span>
      `;
    }
    if (hasWildDried) {
      rowsHtml += `
        <span class="tally-label">Wild <em>Dongar</em> Dried (₹${WILD_DRIED_PRICE_PER_KG}/kg${driedRateNote})</span>
        <span class="tally-val" id="tally-wild-dried">0 nuts (0.0 kg) · ₹0</span>
      `;
    }
    if (hasNiroStd) {
      rowsHtml += `
        <span class="tally-label">Chilled <em>Niro</em> Bottles (₹${niroStdRateKg}/kg${niroRateNote})</span>
        <span class="tally-val" id="tally-niro-std">0 btls (0.0 kg) · ₹0</span>
      `;
    }
    if (hasNiroWild) {
      rowsHtml += `
        <span class="tally-label">Wild <em>Niro</em> Bottles (₹${niroWildRateKg}/kg${niroRateNote})</span>
        <span class="tally-val" id="tally-niro-wild">0 btls (0.0 kg) · ₹0</span>
      `;
    }
    if (hasRoastedStd) {
      rowsHtml += `
        <span class="tally-label">Roasted <em>Kaju</em> (₹${ROASTED_PRICE_PER_KG}/kg${roastRateNote})</span>
        <span class="tally-val" id="tally-roast-std">0 nuts (0.0 kg) · ₹0</span>
      `;
    }
    if (hasRoastedWild) {
      rowsHtml += `
        <span class="tally-label">Wild Roasted <em>Kaju</em> (₹${WILD_ROASTED_PRICE_PER_KG}/kg${roastRateNote})</span>
        <span class="tally-val" id="tally-roast-wild">0 nuts (0.0 kg) · ₹0</span>
      `;
    }
    rowsHtml += `
      <span class="tally-label">Total Harvest Weight</span>
      <span class="tally-val" id="tally-kg">0.0 kg</span>

      <span class="tally-label tally-total">Rupees Earned</span>
      <span class="tally-val tally-total" id="tally-total">₹0</span>
    `;
    this.scaleTallyGridEl.innerHTML = rowsHtml;

    const notes: string[] = [];
    if (summary.unStoredCount > 0) {
      notes.push(
        `Note: You still have ${summary.unStoredCount} cashew${summary.unStoredCount === 1 ? '' : 's'} in your bucket/nail — go back and dump them at the Crate to include them today.`
      );
    }
    const totalUnfinishedMat = summary.unfinishedMatCount + summary.wildUnfinishedMatCount;
    if (totalUnfinishedMat > 0) {
      notes.push(
        `Includes ${totalUnfinishedMat} unfinished cashew${totalUnfinishedMat === 1 ? '' : 's'} from the drying mat settled at wet rate.`
      );
    }
    const totalUnfinishedNiro = summary.unfinishedNiroCount + summary.wildUnfinishedNiroCount;
    if (totalUnfinishedNiro > 0) {
      notes.push(
        `Includes ${totalUnfinishedNiro} unfinished cashew${totalUnfinishedNiro === 1 ? '' : 's'} from the Niro press settled at wet rate.`
      );
    }
    const totalUnfinishedRoast = summary.unfinishedRoasterCount + summary.wildUnfinishedRoasterCount;
    if (totalUnfinishedRoast > 0) {
      notes.push(
        `Includes ${totalUnfinishedRoast} unfinished cashew${totalUnfinishedRoast === 1 ? '' : 's'} from the Drum Roaster settled at sun-dried rate.`
      );
    }

    if (notes.length > 0) {
      this.scaleReminderEl.style.display = 'block';
      this.scaleReminderEl.innerHTML = '';
      notes.forEach((line, idx) => {
        const div = document.createElement('div');
        div.textContent = line;
        if (idx > 0) div.style.marginTop = '5px';
        this.scaleReminderEl.appendChild(div);
      });
    } else {
      this.scaleReminderEl.style.display = 'none';
    }

    const isNightEmpty =
      summary.isNightfall &&
      summary.wetCount === 0 &&
      summary.driedCount === 0 &&
      summary.wildWetCount === 0 &&
      summary.wildDriedCount === 0 &&
      summary.niroStdCount === 0 &&
      summary.niroWildCount === 0 &&
      summary.roastedStdCount === 0 &&
      summary.roastedWildCount === 0;
    this.scaleConfirmBtnEl.textContent = isNightEmpty
      ? 'Rest Until Morning'
      : 'Weigh & Start Next Morning';

    this.scaleModalEl.classList.add('visible');

    const startTime = performance.now();
    const duration = 650;
    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);

      const wetN = Math.round(summary.wetCount * ease);
      const driedN = Math.round(summary.driedCount * ease);
      const wildWetN = Math.round(summary.wildWetCount * ease);
      const wildDriedN = Math.round(summary.wildDriedCount * ease);
      const niroStdB = Math.max(1, Math.round((summary.niroStdCount / CASHEWS_PER_NIRO_BOTTLE) * ease));
      const niroWildB = Math.max(1, Math.round((summary.niroWildCount / CASHEWS_PER_NIRO_BOTTLE) * ease));
      const roastStdN = Math.round(summary.roastedStdCount * ease);
      const roastWildN = Math.round(summary.roastedWildCount * ease);

      const wetKg = (summary.wetKg * ease).toFixed(1);
      const driedKg = (summary.driedKg * ease).toFixed(1);
      const wildWetKg = (summary.wildWetKg * ease).toFixed(1);
      const wildDriedKg = (summary.wildDriedKg * ease).toFixed(1);
      const niroStdKg = (summary.niroStdKg * ease).toFixed(1);
      const niroWildKg = (summary.niroWildKg * ease).toFixed(1);
      const roastStdKg = (summary.roastedStdKg * ease).toFixed(1);
      const roastWildKg = (summary.roastedWildKg * ease).toFixed(1);
      const totalKg = (summary.totalKg * ease).toFixed(1);

      const wetR = Math.round(summary.wetEarnings * ease);
      const driedR = Math.round(summary.driedEarnings * ease);
      const wildWetR = Math.round(summary.wildWetEarnings * ease);
      const wildDriedR = Math.round(summary.wildDriedEarnings * ease);
      const niroStdR = Math.round(summary.niroStdEarnings * ease);
      const niroWildR = Math.round(summary.niroWildEarnings * ease);
      const roastStdR = Math.round(summary.roastedStdEarnings * ease);
      const roastWildR = Math.round(summary.roastedWildEarnings * ease);
      const totalR = Math.round(summary.totalEarnings * ease);

      const wetEl = document.getElementById('tally-wet');
      const driedEl = document.getElementById('tally-dried');
      const wildWetEl = document.getElementById('tally-wild-wet');
      const wildDriedEl = document.getElementById('tally-wild-dried');
      const niroStdEl = document.getElementById('tally-niro-std');
      const niroWildEl = document.getElementById('tally-niro-wild');
      const roastStdEl = document.getElementById('tally-roast-std');
      const roastWildEl = document.getElementById('tally-roast-wild');
      const kgEl = document.getElementById('tally-kg');
      const totalEl = document.getElementById('tally-total');

      if (wetEl) wetEl.textContent = `${wetN} nuts (${wetKg} kg) · ₹${wetR.toLocaleString()}`;
      if (driedEl) driedEl.textContent = `${driedN} nuts (${driedKg} kg) · ₹${driedR.toLocaleString()}`;
      if (wildWetEl) {
        wildWetEl.textContent = `${wildWetN} nuts (${wildWetKg} kg) · ₹${wildWetR.toLocaleString()}`;
      }
      if (wildDriedEl) {
        wildDriedEl.textContent = `${wildDriedN} nuts (${wildDriedKg} kg) · ₹${wildDriedR.toLocaleString()}`;
      }
      if (niroStdEl) {
        niroStdEl.textContent = `${niroStdB} btls (${niroStdKg} kg) · ₹${niroStdR.toLocaleString()}`;
      }
      if (niroWildEl) {
        niroWildEl.textContent = `${niroWildB} btls (${niroWildKg} kg) · ₹${niroWildR.toLocaleString()}`;
      }
      if (roastStdEl) {
        roastStdEl.textContent = `${roastStdN} nuts (${roastStdKg} kg) · ₹${roastStdR.toLocaleString()}`;
      }
      if (roastWildEl) {
        roastWildEl.textContent = `${roastWildN} nuts (${roastWildKg} kg) · ₹${roastWildR.toLocaleString()}`;
      }
      if (kgEl) kgEl.textContent = `${totalKg} kg`;
      if (totalEl) totalEl.textContent = `₹${totalR.toLocaleString()}`;

      if (t < 1 && this.activeModal === 'scale') {
        requestAnimationFrame(animate);
      }
    };
    requestAnimationFrame(animate);
  }

  public openDemoComplete(gameState: GameState): void {
    this.activeModal = 'complete';
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.scaleModalEl.classList.remove('visible');

    this.completeTitleEl.textContent = 'Dongar Slope Unlocked · Level 2';
    this.completeSubtitleEl.innerHTML =
      'The village trail is now open to the family\'s wild hillside cashew slope — home to <strong>2× value Wild <em>Dongar Kaju</em></strong> (₹160/kg wet · ₹360/kg dried).';
    this.completeActionsL1El.style.display = 'flex';
    this.completeActionsL2El.style.display = 'none';

    this.completeStatsGridEl.innerHTML = `
      <span class="tally-label">Days Taken</span>
      <span class="tally-val">${gameState.day}</span>

      <span class="tally-label">Total Cashews Skewered / Picked</span>
      <span class="tally-val">${gameState.totalCashewsSkewered}</span>

      <span class="tally-label">Best Skewer Streak</span>
      <span class="tally-val">${gameState.bestSkewerStreak}×</span>

      <span class="tally-label tally-total">Total ₹ Earned</span>
      <span class="tally-val tally-total">₹${gameState.totalRupeesEarned.toLocaleString()}</span>
    `;

    this.completeModalEl.classList.add('visible');
  }

  public openLevel2Complete(gameState: GameState): void {
    this.activeModal = 'complete';
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.scaleModalEl.classList.remove('visible');

    this.completeTitleEl.textContent = 'Sawant Baug Restored · Level 2 Complete';
    this.completeSubtitleEl.textContent =
      'The family orchard is thriving again, and the village mandi cart now stands ready at the Dongar trailhead to carry Sawant Baug harvests to market.';
    this.completeActionsL1El.style.display = 'none';
    this.completeActionsL2El.style.display = 'flex';

    this.completeStatsGridEl.innerHTML = `
      <span class="tally-label">Days Harvested</span>
      <span class="tally-val">${gameState.day}</span>

      <span class="tally-label">Upgrades Unlocked</span>
      <span class="tally-val">${gameState.unlocked.size} / ${UPGRADES.length}</span>

      <span class="tally-label">Best Skewer Streak</span>
      <span class="tally-val">${gameState.bestSkewerStreak}×</span>

      <span class="tally-label tally-total">Final Balance</span>
      <span class="tally-val tally-total">₹${gameState.balance.toLocaleString()}</span>
    `;

    this.completeModalEl.classList.add('visible');
  }

  public closeModals(): void {
    this.activeModal = null;
    this.root.classList.remove('title-mode');
    this.titleOverlayEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.howtoModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.scaleModalEl.classList.remove('visible');
    this.completeModalEl.classList.remove('visible');
  }

  public handleResize(w: number, h: number): void {
    this.viewportW = w;
    this.viewportH = h;
  }

  public syncMusicLabel(enabled: boolean): void {
    if (this.lastIsMusicEnabled === enabled) return;
    this.lastIsMusicEnabled = enabled;
    const text = enabled ? 'Music: On' : 'Music: Off';
    this.musicLabelEl.textContent = text;
    this.musicBtnEl.classList.toggle('is-off', !enabled);
    this.pauseMusicBtnEl.textContent = text;
  }

  public syncQualityLabel(quality: GraphicsQuality): void {
    const label =
      quality === 'high'
        ? 'Graphics: High'
        : quality === 'balanced'
          ? 'Graphics: Balanced'
          : 'Graphics: Low';
    if (this.lastQualityLabel !== label) {
      this.lastQualityLabel = label;
      this.pauseQualityBtnEl.textContent = label;
    }
  }

  public update(
    dt: number,
    gameState: GameState,
    context: CrosshairContext,
    camera: THREE.Camera,
    isPlaying = true
  ): void {
    const isPausedClass = !isPlaying && !this.isTitleMode();
    if (this.lastIsPausedClass !== isPausedClass) {
      this.lastIsPausedClass = isPausedClass;
      this.root.classList.toggle('is-paused', isPausedClass);
    }

    if (isPlaying) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          this.toastEl.classList.remove('visible');
        }
      }

      if (this.hitFlashTimer > 0) {
        this.hitFlashTimer -= dt;
        if (this.hitFlashTimer <= 0) {
          this.hitFlashEl.classList.remove('active');
        }
      }

      if (this.markerPulseTimer > 0) {
        this.markerPulseTimer = Math.max(0, this.markerPulseTimer - dt);
      }

      for (let i = this.activePopups.length - 1; i >= 0; i--) {
        const p = this.activePopups[i];
        p.remaining -= dt;
        if (p.remaining <= 0) {
          p.el.remove();
          this.activePopups.splice(i, 1);
        }
      }
    }

    const zoneLabel = gameState.activeZone === 'dongar' ? 'Dongar Slope' : 'Homestead';
    const dayText = `Day ${gameState.day} · ${gameState.timeOfDayLabel} · ${zoneLabel}`;
    if (dayText !== this.lastDayText) {
      this.lastDayText = dayText;
      this.dayLabelEl.textContent = dayText;
    }
    if (this.lastNightfall !== gameState.isNightfall) {
      this.lastNightfall = gameState.isNightfall;
      this.dayLabelEl.parentElement?.classList.toggle('nightfall', gameState.isNightfall);
    }

    if (gameState.balance !== this.lastBalanceNum) {
      this.lastBalanceNum = gameState.balance;
      this.lastBalanceStr = `₹${gameState.balance.toLocaleString()}`;
      this.balanceEl.textContent = this.lastBalanceStr;
    }

    const dayPct = `${(gameState.dayProgress * 100).toFixed(1)}%`;
    if (dayPct !== this.lastDayPct) {
      this.lastDayPct = dayPct;
      this.dayProgressEl.style.width = dayPct;
    }

    let goalPct: string;
    let goalLabel: string;
    let goalVal: string;
    let goalClass: string;
    if (gameState.dongarCompleted) {
      goalLabel = 'Sawant Baug';
      goalVal = 'Restored ✓';
      goalClass = 'goal-row ready';
      goalPct = '100%';
    } else if (gameState.upperTerraceUnlocked) {
      goalLabel = 'Dongar Baug Goal';
      if (gameState.balance >= DONGAR_GOAL_RUPEES) {
        goalVal = `₹${DONGAR_GOAL_RUPEES.toLocaleString()} Reached ✓`;
        goalClass = 'goal-row ready';
        goalPct = '100%';
      } else {
        goalVal = `${this.lastBalanceStr} / ₹${DONGAR_GOAL_RUPEES.toLocaleString()}`;
        goalClass = 'goal-row';
        goalPct = `${Math.min(100, (gameState.balance / DONGAR_GOAL_RUPEES) * 100).toFixed(1)}%`;
      }
    } else if (gameState.balance >= DEMO_GOAL_RUPEES) {
      goalLabel = 'North Terrace Gate';
      goalVal = 'Ready! [E]';
      goalClass = 'goal-row ready';
      goalPct = '100.0%';
    } else {
      goalLabel = 'Upper Terrace Goal';
      goalVal = `${this.lastBalanceStr} / ₹${DEMO_GOAL_RUPEES.toLocaleString()}`;
      goalClass = 'goal-row';
      goalPct = `${Math.min(100, (gameState.balance / DEMO_GOAL_RUPEES) * 100).toFixed(1)}%`;
    }
    if (goalPct !== this.lastGoalPct) {
      this.lastGoalPct = goalPct;
      this.goalFillEl.style.width = goalPct;
    }
    if (goalLabel !== this.lastGoalLabel) {
      this.lastGoalLabel = goalLabel;
      this.goalLabelEl.textContent = goalLabel;
    }
    if (goalVal !== this.lastGoalVal) {
      this.lastGoalVal = goalVal;
      this.goalValEl.textContent = goalVal;
    }
    if (goalClass !== this.lastGoalClass) {
      this.lastGoalClass = goalClass;
      this.goalRowEl.className = goalClass;
    }

    let verandahText =
      gameState.crateWildWetCount > 0
        ? `Crate: ${gameState.crateWetCount} wet (${gameState.crateWildWetCount} wild)`
        : `Crate: ${gameState.crateWetCount} wet`;
    if (gameState.hasDryingMat) {
      if (gameState.matDryingCount > 0) {
        verandahText += gameState.isNightfall
          ? ` · Mat: ${gameState.matDryingCount} unfinished`
          : ` · Mat: drying ${gameState.matDryRemainingSeconds}s`;
      } else {
        verandahText += ` · Mat: ${gameState.matDriedCount} dried`;
      }
    }
    if (gameState.hasNiroPress) {
      if (gameState.niroReadyCount > 0) {
        const readyBtls = Math.max(1, Math.round(gameState.niroReadyCount / CASHEWS_PER_NIRO_BOTTLE));
        verandahText += ` · Press: ${readyBtls} btls ready`;
      } else if (gameState.niroActiveCount > 0) {
        verandahText += gameState.isNightfall
          ? ` · Press: ${gameState.niroActiveCount} unfinished`
          : ` · Press: ${gameState.niroPressRemainingSeconds}s`;
      } else if (gameState.niroStoredCount > 0) {
        const storedBtls = Math.max(1, Math.round(gameState.niroStoredCount / CASHEWS_PER_NIRO_BOTTLE));
        verandahText += ` · Niro: ${storedBtls} btls`;
      }
    }
    if (gameState.hasDrumRoaster) {
      if (gameState.roasterReadyCount > 0) {
        verandahText += ` · Roaster: ${gameState.roasterReadyCount} ready`;
      } else if (gameState.roasterActiveCount > 0) {
        verandahText += gameState.isNightfall
          ? ` · Roaster: ${gameState.roasterActiveCount} unfinished`
          : ` · Roaster: ${gameState.roasterRemainingSeconds}s`;
      } else if (gameState.roastedStoredCount > 0) {
        verandahText += ` · Roasted: ${gameState.roastedStoredCount}`;
      }
    }
    if (verandahText !== this.lastVerandahText) {
      this.lastVerandahText = verandahText;
      this.verandahSummaryEl.textContent = verandahText;
    }

    const mandiHint =
      gameState.activeZone === 'dongar' && gameState.dailyMandiBonus
        ? MANDI_BONUSES[gameState.dailyMandiBonus].hudHint
        : '';
    if (mandiHint !== this.lastMandiHintText) {
      this.lastMandiHintText = mandiHint;
      if (mandiHint) {
        this.mandiHudHintEl.textContent = mandiHint;
        this.mandiHudHintEl.style.display = 'block';
      } else {
        this.mandiHudHintEl.style.display = 'none';
      }
    }

    this.renderTutorial(gameState);

    const sunsetVis = gameState.dayProgress >= 1 && this.activeModal === null;
    if (this.lastSunsetVisible !== sunsetVis) {
      this.lastSunsetVisible = sunsetVis;
      this.sunsetBannerEl.classList.toggle('visible', sunsetVis);
    }

    const crouchActive = gameState.isCrouching && this.activeModal !== 'title';
    if (this.lastCrouchActive !== crouchActive) {
      this.lastCrouchActive = crouchActive;
      this.vignetteEl.classList.toggle('active', crouchActive);
      this.posturePillEl.classList.toggle('visible', crouchActive);
    }

    const dotClass = `crosshair-dot ${context.kind === 'default' ? '' : context.kind}`;
    if (dotClass !== this.lastCrosshairDotClass) {
      this.lastCrosshairDotClass = dotClass;
      this.crosshairDotEl.className = dotClass;
    }
    const hintVis = Boolean(context.hint);
    if (context.hint && context.hint !== this.lastCrosshairHint) {
      this.lastCrosshairHint = context.hint;
      this.crosshairHintEl.textContent = context.hint;
    }
    if (this.lastCrosshairHintVis !== hintVis) {
      this.lastCrosshairHintVis = hintVis;
      this.crosshairHintEl.classList.toggle('visible', hintVis);
    }

    const toolHeaderDisp = gameState.hasBucket ? 'flex' : 'none';
    if (toolHeaderDisp !== this.lastToolHeaderDisp) {
      this.lastToolHeaderDisp = toolHeaderDisp;
      this.toolHeaderEl.style.display = toolHeaderDisp;
    }

    let toolBadge = '';
    let skewerDisp = 'none';
    if (!gameState.hasBambooStick) {
      toolBadge = 'Bare Hands';
    } else if (gameState.toolMode === 'hook') {
      toolBadge = 'Branch-Shaker Hook [Q]';
    } else {
      toolBadge = gameState.hasUpgrade('multi_prong')
        ? 'Multi-Prong Fork'
        : 'Bamboo Nail-Stick';
      skewerDisp = 'flex';
      const skewerCountText = `${gameState.skewered.length} / ${gameState.nailCapacity} on nail`;
      if (skewerCountText !== this.lastSkewerCount) {
        this.lastSkewerCount = skewerCountText;
        this.skewerCountEl.textContent = skewerCountText;
      }
      this.renderSkewerDots(gameState);
    }
    if (toolBadge !== this.lastToolBadge) {
      this.lastToolBadge = toolBadge;
      this.toolBadgeEl.textContent = toolBadge;
    }
    if (skewerDisp !== this.lastSkewerDisp) {
      this.lastSkewerDisp = skewerDisp;
      this.skewerRowEl.style.display = skewerDisp;
    }

    const clogDisp = gameState.hasBambooStick && gameState.isNailClogged ? 'inline' : 'none';
    if (clogDisp !== this.lastClogDisp) {
      this.lastClogDisp = clogDisp;
      this.clogBadgeEl.style.display = clogDisp;
    }

    const bLabel = gameState.bucketName;
    if (bLabel !== this.lastBasketLabel) {
      this.lastBasketLabel = bLabel;
      this.basketLabelEl.textContent = bLabel;
    }

    if (!gameState.hasBucket) {
      if (this.lastBasketStatusDisp !== 'none') {
        this.lastBasketStatusDisp = 'none';
        this.basketStatusEl.style.display = 'none';
      }
    } else {
      if (this.lastBasketStatusDisp !== 'inline-block') {
        this.lastBasketStatusDisp = 'inline-block';
        this.basketStatusEl.style.display = 'inline-block';
      }
      let statusText: string;
      let statusClass: string;
      if (gameState.bucketState === 'carried') {
        statusText = 'In Hand';
        statusClass = 'basket-status';
      } else {
        const dist = Math.hypot(
          camera.position.x - gameState.placedBucketPos.x,
          camera.position.z - gameState.placedBucketPos.z
        );
        const maxAllowed = !gameState.hasBambooStick
          ? gameState.bucketTossRadius
          : gameState.getEffectiveFlickRadius();
        const outOfRange = dist > maxAllowed;
        statusText = outOfRange
          ? `Placed · ${dist.toFixed(1)}m (Out of Range)`
          : `Placed · ${dist.toFixed(1)}m`;
        statusClass = outOfRange ? 'basket-status out-of-range' : 'basket-status placed';
      }
      if (statusText !== this.lastBasketStatusText) {
        this.lastBasketStatusText = statusText;
        this.basketStatusEl.textContent = statusText;
      }
      if (statusClass !== this.lastBasketStatusClass) {
        this.lastBasketStatusClass = statusClass;
        this.basketStatusEl.className = statusClass;
      }
    }

    this.updateBucketWaypointMarker(gameState, camera);

    const isFull = gameState.bucketCount >= gameState.carryCapacity;
    const countText = `${gameState.bucketCount} / ${gameState.carryCapacity}${isFull ? ' FULL' : ''}`;
    const countClass = isFull ? 'basket-full' : '';
    const fillPct = `${Math.min(100, (gameState.bucketCount / gameState.carryCapacity) * 100).toFixed(1)}%`;
    const fillClass = `basket-fill ${isFull ? 'full' : ''}`;

    if (countText !== this.lastBasketCountText) {
      this.lastBasketCountText = countText;
      this.basketCountEl.textContent = countText;
    }
    if (countClass !== this.lastBasketCountClass) {
      this.lastBasketCountClass = countClass;
      this.basketCountEl.className = countClass;
    }
    if (fillPct !== this.lastBasketFillPct) {
      this.lastBasketFillPct = fillPct;
      this.basketFillEl.style.width = fillPct;
    }
    if (fillClass !== this.lastBasketFillClass) {
      this.lastBasketFillClass = fillClass;
      this.basketFillEl.className = fillClass;
    }

    const kbBucketDisp = gameState.hasBucket ? 'inline' : 'none';
    if (kbBucketDisp !== this.lastKbBucketDisp) {
      this.lastKbBucketDisp = kbBucketDisp;
      this.kbBucketEl.style.display = kbBucketDisp;
    }
    const kbHookDisp = gameState.hasBambooStick && gameState.hasBranchHook ? 'inline' : 'none';
    if (kbHookDisp !== this.lastKbHookDisp) {
      this.lastKbHookDisp = kbHookDisp;
      this.kbHookEl.style.display = kbHookDisp;
    }
    const pauseSkipDisp = gameState.tutorialCompleted ? 'none' : 'block';
    if (pauseSkipDisp !== this.lastPauseSkipDisp) {
      this.lastPauseSkipDisp = pauseSkipDisp;
      this.pauseSkipTutBtnEl.style.display = pauseSkipDisp;
    }
    const faded = gameState.day > 1;
    if (this.lastFaded !== faded) {
      this.lastFaded = faded;
      this.keybindLegendEl.classList.toggle('faded', faded);
    }

    if (this.lastIsMuted !== gameState.isMuted) {
      this.lastIsMuted = gameState.isMuted;
      this.muteLabelEl.textContent = gameState.isMuted ? 'Muted' : 'Sound';
      this.muteBtnEl.classList.toggle('is-muted', gameState.isMuted);
      this.pauseMuteBtnEl.textContent = gameState.isMuted ? 'Sound: Off' : 'Sound: On';
    }

    this.syncMusicLabel(this.actions.isMusicEnabled());
    this.syncQualityLabel(gameState.graphicsQuality);
  }

  private updateBucketWaypointMarker(gameState: GameState, camera: THREE.Camera): void {
    const setMarkerVisible = (vis: boolean) => {
      if (this.lastMarkerVisible !== vis) {
        this.lastMarkerVisible = vis;
        this.bucketMarkerEl.classList.toggle('visible', vis);
      }
    };

    if (this.activeModal !== null || !gameState.hasBucket || gameState.bucketState !== 'placed') {
      setMarkerVisible(false);
      return;
    }

    const dist = Math.hypot(
      camera.position.x - gameState.placedBucketPos.x,
      camera.position.z - gameState.placedBucketPos.z
    );
    if (dist <= 6.0) {
      setMarkerVisible(false);
      return;
    }

    const w = this.viewportW;
    const h = this.viewportH;
    const padX = 74;
    const padY = 56;

    this.markerWorldTarget.copy(gameState.placedBucketPos);
    this.markerWorldTarget.y += 0.72;
    this.markerViewPt.copy(this.markerWorldTarget).applyMatrix4(camera.matrixWorldInverse);
    this.markerNdc.copy(this.markerWorldTarget).project(camera);

    let sx = (this.markerNdc.x * 0.5 + 0.5) * w;
    let sy = (-this.markerNdc.y * 0.5 + 0.5) * h;

    const behind = this.markerViewPt.z >= 0;
    const outOfBounds = behind || sx < padX || sx > w - padX || sy < padY || sy > h - padY;

    let arrow = '';
    if (outOfBounds) {
      // Direction in camera space (+x right, +y up)
      const dirX = this.markerViewPt.x;
      const dirY = -this.markerViewPt.y;
      const len = Math.hypot(dirX, dirY) || 1;
      const ux = dirX / len;
      const uy = dirY / len;

      const halfW = w * 0.5 - padX;
      const halfH = h * 0.5 - padY;
      const scaleX = Math.abs(ux) > 0.001 ? halfW / Math.abs(ux) : Infinity;
      const scaleY = Math.abs(uy) > 0.001 ? halfH / Math.abs(uy) : Infinity;
      const t = Math.min(scaleX, scaleY);

      sx = w * 0.5 + ux * t;
      sy = h * 0.5 + uy * t;

      if (Math.abs(ux) > Math.abs(uy)) {
        arrow = ux > 0 ? ' ›' : '‹ ';
      } else {
        arrow = uy > 0 ? ' ▾' : '▴ ';
      }
    }

    const leftStr = `${sx.toFixed(1)}px`;
    const topStr = `${sy.toFixed(1)}px`;
    const textStr =
      arrow.startsWith('‹') || arrow.startsWith('▴')
        ? `${arrow}Bucket · ${Math.round(dist)}m`
        : `Bucket · ${Math.round(dist)}m${arrow}`;
    const pulse = this.markerPulseTimer > 0;

    if (leftStr !== this.lastMarkerLeft) {
      this.lastMarkerLeft = leftStr;
      this.bucketMarkerEl.style.left = leftStr;
    }
    if (topStr !== this.lastMarkerTop) {
      this.lastMarkerTop = topStr;
      this.bucketMarkerEl.style.top = topStr;
    }
    if (textStr !== this.lastMarkerText) {
      this.lastMarkerText = textStr;
      this.bucketMarkerEl.textContent = textStr;
    }
    setMarkerVisible(true);
    if (this.lastMarkerPulse !== pulse) {
      this.lastMarkerPulse = pulse;
      this.bucketMarkerEl.classList.toggle('pulse', pulse);
    }
  }

  private renderTutorial(gameState: GameState): void {
    const show = !gameState.tutorialCompleted && this.activeModal !== 'title';
    this.tutorialPanelEl.classList.toggle('hidden', !show);
    if (!show) return;

    const sig = `${gameState.tutorialStep}_${gameState.tutorialPickedCount}_${gameState.crateWetCount}`;
    if (sig === this.lastTutorialSignature) return;
    this.lastTutorialSignature = sig;

    const steps = [
      `Crouch [C]/[Shift] & pick 5 cashews by hand [LMB] (${Math.min(5, gameState.tutorialPickedCount)}/5)`,
      `Dump handfuls at the Verandah Crate [E] until you store 15 cashews (${Math.min(15, gameState.crateWetCount)}/15)`,
      'Sell your Day 1 harvest at the Gate Scale (Kanta) [E]',
      'Buy the Paint Bucket (₹110) at the Workbench [E]/[B]',
      'Place bucket under a tree [G], crouch to fill it, & buy the Bamboo Nail-Stick (₹220)',
      'Stand tall! Skewer ripe bondas [LMB] & flick them into your bucket [RMB]'
    ];

    this.tutorialListEl.innerHTML = '';
    steps.forEach((text, i) => {
      const done = i < gameState.tutorialStep;
      const active = i === gameState.tutorialStep;
      const row = document.createElement('div');
      row.className = `tutorial-step ${done ? 'done' : active ? 'active' : ''}`;

      const icon = document.createElement('span');
      icon.className = 'tutorial-icon';
      if (done) {
        icon.innerHTML = CHECK_ICON_SVG;
      } else {
        icon.textContent = active ? '›' : '·';
      }

      const label = document.createElement('span');
      label.textContent = text;

      row.append(icon, label);
      this.tutorialListEl.appendChild(row);
    });
  }

  private renderSkewerDots(gameState: GameState): void {
    const cap = gameState.nailCapacity;
    const sig = `${cap}_${gameState.skewered.map((s) => s.colorType[0]).join('')}`;
    if (sig === this.lastSkewerSig) return;
    this.lastSkewerSig = sig;

    if (this.skewerDotsEl.children.length !== cap) {
      this.skewerDotsEl.innerHTML = '';
      for (let i = 0; i < cap; i++) {
        const dot = document.createElement('span');
        dot.className = 'skewer-dot';
        this.skewerDotsEl.appendChild(dot);
      }
    }
    for (let i = 0; i < cap; i++) {
      const dot = this.skewerDotsEl.children[i] as HTMLElement;
      const item = gameState.skewered[i];
      dot.className = item ? `skewer-dot ${item.colorType}` : 'skewer-dot';
    }
  }
}

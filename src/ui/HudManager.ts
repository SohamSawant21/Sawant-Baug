import * as THREE from 'three';
import {
  CASHEWS_PER_KG,
  DaySaleSummary,
  DEMO_GOAL_RUPEES,
  DRIED_PRICE_PER_KG,
  GameState,
  UPGRADES,
  UpgradeDef,
  WET_PRICE_PER_KG
} from '../game/GameState';
import { CrosshairContext } from '../player/FirstPersonController';

export type ActiveModalType =
  | 'title'
  | 'pause'
  | 'howto'
  | 'shop'
  | 'scale'
  | 'complete'
  | null;

export interface HudActions {
  onPlayGame: (startFresh: boolean) => void;
  onResumeGame: () => void;
  onReturnToTitle: () => void;
  onBuyUpgrade: (def: UpgradeDef) => boolean;
  onStartNextMorning: () => void;
  onKeepPlayingEndless: () => void;
  onStartFreshRun: () => void;
  onToggleMute: () => void;
  onSkipTutorial: () => void;
  onDebugAddMoney: () => void;
  onDebugSkipSunset: () => void;
  onDebugRespawnOrchard: () => void;
  onDebugResetSave: () => void;
}

export class HudManager {
  private readonly root: HTMLElement;
  private readonly vignetteEl: HTMLElement;
  private readonly hitFlashEl: HTMLElement;
  private readonly actions: HudActions;

  private loadingScreenEl!: HTMLElement;
  private loadingFillEl!: HTMLElement;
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

  private tutorialPanelEl!: HTMLElement;
  private tutorialListEl!: HTMLElement;

  private crosshairDotEl!: HTMLElement;
  private crosshairHintEl!: HTMLElement;
  private popupLayerEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private posturePillEl!: HTMLElement;
  private sunsetBannerEl!: HTMLElement;

  private toolBadgeEl!: HTMLElement;
  private clogBadgeEl!: HTMLElement;
  private skewerRowEl!: HTMLElement;
  private skewerDotsEl!: HTMLElement;
  private skewerCountEl!: HTMLElement;
  private basketCountEl!: HTMLElement;
  private basketStatusEl!: HTMLElement;
  private basketFillEl!: HTMLElement;
  private bucketMarkerEl!: HTMLElement;
  private keybindLegendEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private pauseMuteBtnEl!: HTMLButtonElement;

  private debugPanelEl!: HTMLElement;
  private pauseModalEl!: HTMLElement;
  private howtoModalEl!: HTMLElement;
  private shopModalEl!: HTMLElement;
  private shopBalanceEl!: HTMLElement;
  private shopListEl!: HTMLElement;
  private scaleModalEl!: HTMLElement;
  private scaleDaySubtitleEl!: HTMLElement;
  private scaleTallyGridEl!: HTMLElement;
  private completeModalEl!: HTMLElement;
  private completeStatsGridEl!: HTMLElement;

  private toastTimer = 0;
  private hitFlashTimer = 0;
  private markerPulseTimer = 0;
  private debugVisible = false;
  private howtoReturnTo: 'title' | 'pause' = 'title';
  private lastTutorialSignature = '';
  public activeModal: ActiveModalType = 'title';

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
        <h1 class="loading-title">SAWANT BAUG</h1>
        <div class="loading-sub">Preparing Sawant Baug...</div>
        <div class="loading-bar-track">
          <div class="loading-bar-fill" id="loading-bar-fill"></div>
        </div>
      </div>

      <!-- Scenic Title Screen Overlay -->
      <div class="title-overlay visible" id="modal-title">
        <div class="title-card">
          <div class="title-kicker">Konkan Cashew Orchard</div>
          <h1 class="title-brand">SAWANT BAUG</h1>
          <p class="title-tagline">
            Pick by hand. Craft a bamboo nail-stick. Restore the ancestral Konkan orchard.
          </p>
          <div class="title-actions">
            <button class="primary-btn" id="btn-title-play">Play Game</button>
            <div class="title-sub-actions">
              <button class="secondary-btn" id="btn-title-new" style="display:none">New Game</button>
              <button class="secondary-btn" id="btn-title-howto">How to Play</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Gameplay HUD -->
      <div class="hud-panel hud-top-left gameplay-hud">
        <div class="day-row">
          <span class="day-label" id="hud-day-label">Day 1 · Morning</span>
          <span class="balance-label" id="hud-balance">₹0</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" id="hud-day-progress" style="width:0%"></div>
        </div>
        <div class="goal-wrap">
          <div class="goal-row" id="hud-goal-row">
            <span id="hud-goal-label">Upper Terrace Gate</span>
            <span id="hud-goal-val">₹0 / ₹1,500</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill goal-fill" id="hud-goal-fill" style="width:0%"></div>
          </div>
        </div>
        <div class="verandah-summary" id="hud-verandah-summary">Crate: 0 wet</div>
      </div>

      <div class="hud-top-right gameplay-hud">
        <div class="top-right-buttons">
          <button class="icon-btn" id="hud-mute-btn" title="Toggle Sound (M)">Sound: On</button>
        </div>
        <div class="hud-panel tutorial-panel" id="hud-tutorial-panel">
          <div class="tutorial-head">
            <span class="tutorial-title">Orchard Checklist</span>
            <button class="tutorial-skip" id="btn-skip-tutorial" title="Skip Tutorial">Skip ×</button>
          </div>
          <div class="tutorial-list" id="hud-tutorial-list"></div>
        </div>
      </div>

      <div class="sunset-banner gameplay-hud" id="hud-sunset-banner">
        Sunset — Weigh &amp; sell your harvest at the Gate Scale (Kanta) [E]
      </div>

      <div id="hud-popup-layer" class="gameplay-hud"></div>
      <div class="bucket-marker gameplay-hud" id="hud-bucket-marker"></div>

      <div class="crosshair-wrap gameplay-hud">
        <div class="crosshair-dot" id="hud-crosshair-dot"></div>
        <div class="crosshair-hint" id="hud-crosshair-hint"></div>
      </div>

      <div class="floating-toast gameplay-hud" id="hud-toast"></div>
      <div class="posture-pill gameplay-hud" id="hud-posture-pill">Crouching</div>

      <div class="hud-panel hud-bottom-left gameplay-hud" id="hud-keybinds">
        <div><kbd>WASD</kbd> Move · <kbd>C</kbd>/<kbd>Ctrl</kbd>/<kbd>Shift</kbd> Crouch · <kbd>G</kbd> Place / Pick Bucket</div>
        <div><kbd>LMB</kbd> Pick / Jab / Shake · <kbd>RMB</kbd>/<kbd>R</kbd>/<kbd>F</kbd> Flick</div>
        <div><kbd>Q</kbd> Flip Hook · <kbd>E</kbd> Interact · <kbd>B</kbd> Shop</div>
      </div>

      <div class="hud-panel hud-bottom-right gameplay-hud">
        <div class="tool-header">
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
              <span id="hud-basket-label">Paint Bucket</span>
              <span class="basket-status" id="hud-basket-status">In Hand</span>
            </span>
            <span id="hud-basket-count">0 / 15</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill basket-fill" id="hud-basket-fill" style="width:0%"></div>
          </div>
        </div>
      </div>

      <div class="hud-panel debug-panel" id="hud-debug-panel">
        <div class="debug-title">Playtest Tools (Shift+P)</div>
        <button class="debug-btn" id="dbg-add-money">+ ₹500 Grant</button>
        <button class="debug-btn" id="dbg-sunset">Skip to Sunset</button>
        <button class="debug-btn" id="dbg-respawn">Respawn Orchard</button>
        <button class="debug-btn danger" id="dbg-reset-save">Reset Save</button>
      </div>

      <!-- Pause Modal (Esc) -->
      <div class="modal-backdrop" id="modal-pause">
        <div class="modal-card" style="max-width:400px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Paused — Sawant Baug</h2>
              <p class="modal-subtitle">Click Resume to lock cursor and continue harvesting.</p>
            </div>
          </div>
          <div class="pause-menu-buttons">
            <button class="primary-btn" id="btn-pause-resume">Resume</button>
            <button class="secondary-btn" id="btn-pause-howto">How to Play</button>
            <button class="secondary-btn" id="btn-pause-mute">Sound: On</button>
            <button class="secondary-btn" id="btn-pause-fullscreen">Toggle Fullscreen</button>
            <button class="secondary-btn" id="btn-pause-title">Return to Title</button>
          </div>
        </div>
      </div>

      <!-- How to Play Modal -->
      <div class="modal-backdrop" id="modal-howto">
        <div class="modal-card" style="max-width:560px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">How to Play — Sawant Baug</h2>
              <p class="modal-subtitle">Master the Konkan cashew harvest from bare hands to orchard flow.</p>
            </div>
          </div>
          <div class="how-to-grid">
            <div class="how-to-card">
              <h4>1. Place Bucket, Crouch &amp; Gather</h4>
              <p>Press <strong>G</strong> to set your bucket under a tree, then press <strong>C</strong>, <strong>Ctrl</strong>, or <strong>Shift</strong> to crouch and toss fallen cashews in (<strong>LMB</strong>). Pick it up anytime with <strong>E</strong> or <strong>G</strong>.</p>
            </div>
            <div class="how-to-card">
              <h4>2. Skewer Bonda, Avoid Nut</h4>
              <p>With the Bamboo Nail-Stick, stab the soft yellow/red <em>bonda</em>. Hitting the hard grey nut bounces back; rotten fruit clogs the tip (<strong>RMB</strong> or <strong>R</strong> cleans).</p>
            </div>
            <div class="how-to-card">
              <h4>3. Flick &amp; Store</h4>
              <p>Place your bucket nearby (<strong>G</strong>) and press <strong>Right Click</strong>, <strong>R</strong>, or <strong>F</strong> to flick cashews in. Unlock <em>Spring-Flick Trigger</em> to auto-flick straight into your carried bucket!</p>
            </div>
            <div class="how-to-card">
              <h4>4. Dry &amp; Weigh at Kanta</h4>
              <p>Sun-drying cashews on the Angan Mat doubles their value (₹180/kg). Weigh &amp; sell anytime at the Gate Scale (<strong>E</strong>) to reach ₹1,500!</p>
            </div>
          </div>
          <div style="display:flex; justify-content:flex-end;">
            <button class="primary-btn" id="btn-howto-close">Got It</button>
          </div>
        </div>
      </div>

      <!-- Workbench Upgrade Shop Modal -->
      <div class="modal-backdrop" id="modal-shop">
        <div class="modal-card">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Verandah Workbench</h2>
              <p class="modal-subtitle">Upgrade tools, basket capacity, and sun-drying gear.</p>
            </div>
            <div style="text-align:right">
              <div class="balance-label" id="shop-balance">₹0</div>
            </div>
          </div>
          <div class="shop-list" id="shop-list"></div>
          <div style="display:flex; justify-content:flex-end; margin-top:18px;">
            <button class="primary-btn" id="btn-close-shop">Back to Orchard</button>
          </div>
        </div>
      </div>

      <!-- Evening Weighing Scale (Kanta) Modal -->
      <div class="modal-backdrop" id="modal-scale">
        <div class="modal-card" style="max-width:480px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Evening Weighing Scale (Kanta)</h2>
              <p class="modal-subtitle" id="scale-day-subtitle">Day 1 Harvest Settlement</p>
            </div>
          </div>
          <div class="tally-grid" id="scale-tally-grid"></div>
          <div style="display:flex; justify-content:flex-end;">
            <button class="primary-btn" id="btn-next-morning">Start Next Morning</button>
          </div>
        </div>
      </div>

      <!-- Demo Complete Modal -->
      <div class="modal-backdrop" id="modal-complete">
        <div class="modal-card" style="max-width:500px">
          <div class="modal-header">
            <div>
              <h2 class="modal-title">Upper Terrace Unlocked</h2>
              <p class="modal-subtitle">Ancestral Sawant Baug Restored! You cleared the path to the upper Konkan terrace.</p>
            </div>
          </div>
          <div class="tally-grid" id="complete-stats-grid"></div>
          <div style="display:flex; justify-content:flex-end; gap:10px;">
            <button class="secondary-btn" id="btn-fresh-run">Start Fresh Run</button>
            <button class="primary-btn" id="btn-keep-endless">Keep Playing Endless</button>
          </div>
        </div>
      </div>
    `;

    this.loadingScreenEl = document.getElementById('loading-screen')!;
    this.loadingFillEl = document.getElementById('loading-bar-fill')!;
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

    this.tutorialPanelEl = document.getElementById('hud-tutorial-panel')!;
    this.tutorialListEl = document.getElementById('hud-tutorial-list')!;

    this.crosshairDotEl = document.getElementById('hud-crosshair-dot')!;
    this.crosshairHintEl = document.getElementById('hud-crosshair-hint')!;
    this.popupLayerEl = document.getElementById('hud-popup-layer')!;
    this.toastEl = document.getElementById('hud-toast')!;
    this.posturePillEl = document.getElementById('hud-posture-pill')!;
    this.sunsetBannerEl = document.getElementById('hud-sunset-banner')!;

    this.toolBadgeEl = document.getElementById('hud-tool-badge')!;
    this.clogBadgeEl = document.getElementById('hud-clog-badge')!;
    this.skewerRowEl = document.getElementById('hud-skewer-row')!;
    this.skewerDotsEl = document.getElementById('hud-skewer-dots')!;
    this.skewerCountEl = document.getElementById('hud-skewer-count')!;
    this.basketCountEl = document.getElementById('hud-basket-count')!;
    this.basketStatusEl = document.getElementById('hud-basket-status')!;
    this.basketFillEl = document.getElementById('hud-basket-fill')!;
    this.bucketMarkerEl = document.getElementById('hud-bucket-marker')!;
    this.keybindLegendEl = document.getElementById('hud-keybinds')!;
    this.muteBtnEl = document.getElementById('hud-mute-btn') as HTMLButtonElement;
    this.pauseMuteBtnEl = document.getElementById('btn-pause-mute') as HTMLButtonElement;

    this.debugPanelEl = document.getElementById('hud-debug-panel')!;
    this.pauseModalEl = document.getElementById('modal-pause')!;
    this.howtoModalEl = document.getElementById('modal-howto')!;
    this.shopModalEl = document.getElementById('modal-shop')!;
    this.shopBalanceEl = document.getElementById('shop-balance')!;
    this.shopListEl = document.getElementById('shop-list')!;
    this.scaleModalEl = document.getElementById('modal-scale')!;
    this.scaleDaySubtitleEl = document.getElementById('scale-day-subtitle')!;
    this.scaleTallyGridEl = document.getElementById('scale-tally-grid')!;
    this.completeModalEl = document.getElementById('modal-complete')!;
    this.completeStatsGridEl = document.getElementById('complete-stats-grid')!;

    // Title Screen Buttons
    this.titlePrimaryBtnEl.addEventListener('click', () => {
      this.closeModals();
      this.actions.onPlayGame(false);
    });
    this.titleNewGameBtnEl.addEventListener('click', () => {
      this.closeModals();
      this.actions.onPlayGame(true);
    });
    document.getElementById('btn-title-howto')!.addEventListener('click', () => {
      this.openHowToPlay('title');
    });

    // Pause Menu Buttons
    document.getElementById('btn-pause-resume')!.addEventListener('click', () => {
      this.closeModals();
      this.actions.onResumeGame();
    });
    document.getElementById('btn-pause-howto')!.addEventListener('click', () => {
      this.openHowToPlay('pause');
    });
    this.pauseMuteBtnEl.addEventListener('click', () => {
      this.actions.onToggleMute();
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
      this.howtoModalEl.classList.remove('visible');
      if (this.howtoReturnTo === 'title') {
        this.activeModal = 'title';
        this.titleOverlayEl.classList.add('visible');
      } else {
        this.activeModal = 'pause';
        this.pauseModalEl.classList.add('visible');
      }
    });

    document.getElementById('btn-skip-tutorial')!.addEventListener('click', () => {
      this.actions.onSkipTutorial();
    });

    document.getElementById('btn-close-shop')!.addEventListener('click', () => {
      this.closeModals();
      this.actions.onResumeGame();
    });

    document.getElementById('btn-next-morning')!.addEventListener('click', () => {
      this.closeModals();
      this.actions.onStartNextMorning();
      this.actions.onResumeGame();
    });

    document.getElementById('btn-keep-endless')!.addEventListener('click', () => {
      this.closeModals();
      this.actions.onKeepPlayingEndless();
      this.actions.onResumeGame();
    });

    document.getElementById('btn-fresh-run')!.addEventListener('click', () => {
      this.closeModals();
      this.actions.onStartFreshRun();
      this.actions.onResumeGame();
    });

    this.muteBtnEl.addEventListener('click', () => {
      this.actions.onToggleMute();
    });

    document.getElementById('dbg-add-money')!.addEventListener('click', () => {
      this.actions.onDebugAddMoney();
    });
    document.getElementById('dbg-sunset')!.addEventListener('click', () => {
      this.actions.onDebugSkipSunset();
    });
    document.getElementById('dbg-respawn')!.addEventListener('click', () => {
      this.actions.onDebugRespawnOrchard();
    });
    document.getElementById('dbg-reset-save')!.addEventListener('click', () => {
      this.actions.onDebugResetSave();
    });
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
      this.titlePrimaryBtnEl.textContent = `Continue (Day ${gameState.day} · ₹${gameState.balance})`;
      this.titleNewGameBtnEl.style.display = 'inline-block';
    } else {
      this.titlePrimaryBtnEl.textContent = 'Play Game';
      this.titleNewGameBtnEl.style.display = 'none';
    }

    this.titleOverlayEl.classList.add('visible');
  }

  public openPauseMenu(): void {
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
    this.pauseModalEl.classList.add('visible');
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
    window.setTimeout(() => {
      el.remove();
    }, 800);
  }

  public showToast(msg: string, tone: 'normal' | 'warn' | 'good' = 'normal'): void {
    this.toastEl.textContent = msg;
    this.toastEl.className = `floating-toast visible ${tone === 'normal' ? '' : tone}`;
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
    this.shopBalanceEl.textContent = `₹${gameState.balance}`;
    this.shopListEl.innerHTML = '';

    for (const def of UPGRADES) {
      const owned = gameState.hasUpgrade(def.id);
      const reqMissing = def.requires && !gameState.hasUpgrade(def.requires);
      const canBuy = gameState.canBuyUpgrade(def);

      const item = document.createElement('div');
      item.className = `shop-item ${owned ? 'owned' : ''}`;

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'shop-item-title';
      title.textContent = def.name;
      const desc = document.createElement('div');
      desc.className = 'shop-item-desc';
      desc.textContent = reqMissing
        ? `${def.description} (Requires previous tier)`
        : def.description;
      info.append(title, desc);
      item.appendChild(info);

      if (owned) {
        const tag = document.createElement('span');
        tag.className = 'owned-tag';
        tag.textContent = 'Owned';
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

      this.shopListEl.appendChild(item);
    }
  }

  public openScaleSummary(summary: DaySaleSummary): void {
    this.activeModal = 'scale';
    this.debugVisible = false;
    this.debugPanelEl.classList.remove('visible');
    this.pauseModalEl.classList.remove('visible');
    this.shopModalEl.classList.remove('visible');
    this.completeModalEl.classList.remove('visible');
    this.scaleDaySubtitleEl.textContent = `Day ${summary.day} Harvest Settlement · ${CASHEWS_PER_KG} cashews = 1 kg`;

    this.scaleTallyGridEl.innerHTML = `
      <span class="tally-label">Wet Cashews (₹${WET_PRICE_PER_KG}/kg)</span>
      <span class="tally-val" id="tally-wet">0 nuts (0.0 kg) · ₹0</span>

      <span class="tally-label">Sun-Dried Cashews (₹${DRIED_PRICE_PER_KG}/kg)</span>
      <span class="tally-val" id="tally-dried">0 nuts (0.0 kg) · ₹0</span>

      <span class="tally-label">Total Harvest Weight</span>
      <span class="tally-val" id="tally-kg">0.0 kg</span>

      <span class="tally-label tally-total">Rupees Earned</span>
      <span class="tally-val tally-total" id="tally-total">₹0</span>
    `;

    this.scaleModalEl.classList.add('visible');

    const startTime = performance.now();
    const duration = 650;
    const animate = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);

      const wetN = Math.round(summary.wetCount * ease);
      const driedN = Math.round(summary.driedCount * ease);
      const wetKg = (summary.wetKg * ease).toFixed(1);
      const driedKg = (summary.driedKg * ease).toFixed(1);
      const totalKg = (summary.totalKg * ease).toFixed(1);
      const wetR = Math.round(summary.wetEarnings * ease);
      const driedR = Math.round(summary.driedEarnings * ease);
      const totalR = Math.round(summary.totalEarnings * ease);

      const wetEl = document.getElementById('tally-wet');
      const driedEl = document.getElementById('tally-dried');
      const kgEl = document.getElementById('tally-kg');
      const totalEl = document.getElementById('tally-total');
      if (wetEl) wetEl.textContent = `${wetN} nuts (${wetKg} kg) · ₹${wetR}`;
      if (driedEl) driedEl.textContent = `${driedN} nuts (${driedKg} kg) · ₹${driedR}`;
      if (kgEl) kgEl.textContent = `${totalKg} kg`;
      if (totalEl) totalEl.textContent = `₹${totalR}`;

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

  public update(
    dt: number,
    gameState: GameState,
    context: CrosshairContext,
    camera: THREE.Camera
  ): void {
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

    this.dayLabelEl.textContent = `Day ${gameState.day} · ${gameState.timeOfDayLabel}`;
    this.balanceEl.textContent = `₹${gameState.balance}`;
    this.dayProgressEl.style.width = `${(gameState.dayProgress * 100).toFixed(1)}%`;

    const goalPct = Math.min(100, (gameState.balance / DEMO_GOAL_RUPEES) * 100);
    this.goalFillEl.style.width = `${goalPct.toFixed(1)}%`;
    if (gameState.upperTerraceUnlocked) {
      this.goalLabelEl.textContent = 'Upper Terrace';
      this.goalValEl.textContent = 'Restored ✓';
      this.goalRowEl.className = 'goal-row ready';
      this.goalFillEl.style.width = '100%';
    } else if (gameState.balance >= DEMO_GOAL_RUPEES) {
      this.goalLabelEl.textContent = 'North Terrace Gate';
      this.goalValEl.textContent = 'Ready! [E]';
      this.goalRowEl.className = 'goal-row ready';
    } else {
      this.goalLabelEl.textContent = 'Upper Terrace Goal';
      this.goalValEl.textContent = `₹${gameState.balance} / ₹${DEMO_GOAL_RUPEES.toLocaleString()}`;
      this.goalRowEl.className = 'goal-row';
    }

    let verandahText = `Crate: ${gameState.crateWetCount} wet`;
    if (gameState.hasDryingMat) {
      if (gameState.matDryingCount > 0) {
        verandahText += ` · Mat: drying ${gameState.matDryRemainingSeconds}s`;
      } else {
        verandahText += ` · Mat: ${gameState.matDriedCount} dried`;
      }
    }
    this.verandahSummaryEl.textContent = verandahText;

    this.renderTutorial(gameState);

    this.sunsetBannerEl.classList.toggle(
      'visible',
      gameState.dayProgress >= 1 && this.activeModal === null
    );

    this.vignetteEl.classList.toggle('active', gameState.isCrouching && this.activeModal !== 'title');
    this.posturePillEl.classList.toggle('visible', gameState.isCrouching && this.activeModal !== 'title');

    this.crosshairDotEl.className = `crosshair-dot ${context.kind === 'default' ? '' : context.kind}`;
    if (context.hint) {
      this.crosshairHintEl.textContent = context.hint;
      this.crosshairHintEl.classList.add('visible');
    } else {
      this.crosshairHintEl.classList.remove('visible');
    }

    if (!gameState.hasBambooStick) {
      this.toolBadgeEl.textContent = 'Bare Hands';
      this.skewerRowEl.style.display = 'none';
    } else if (gameState.toolMode === 'hook') {
      this.toolBadgeEl.textContent = 'Branch-Shaker Hook [Q]';
      this.skewerRowEl.style.display = 'none';
    } else {
      this.toolBadgeEl.textContent = gameState.hasUpgrade('multi_prong')
        ? 'Multi-Prong Fork'
        : 'Bamboo Nail-Stick';
      this.skewerRowEl.style.display = 'flex';
      this.skewerCountEl.textContent = `${gameState.skewered.length} / ${gameState.nailCapacity} on nail`;
      this.renderSkewerDots(gameState);
    }

    this.clogBadgeEl.style.display =
      gameState.hasBambooStick && gameState.isNailClogged ? 'inline' : 'none';

    document.getElementById('hud-basket-label')!.textContent = gameState.bucketName;

    if (gameState.bucketState === 'carried') {
      this.basketStatusEl.textContent = 'In Hand';
      this.basketStatusEl.className = 'basket-status';
    } else {
      const dist = Math.hypot(
        camera.position.x - gameState.placedBucketPos.x,
        camera.position.z - gameState.placedBucketPos.z
      );
      const maxAllowed = !gameState.hasBambooStick
        ? gameState.bucketTossRadius
        : gameState.getEffectiveFlickRadius();
      const outOfRange = dist > maxAllowed;
      this.basketStatusEl.textContent = outOfRange
        ? `Placed · ${dist.toFixed(1)}m (Out of Range)`
        : `Placed · ${dist.toFixed(1)}m`;
      this.basketStatusEl.className = outOfRange
        ? 'basket-status out-of-range'
        : 'basket-status placed';
    }

    this.updateBucketWaypointMarker(gameState, camera);

    const isFull = gameState.bucketCount >= gameState.carryCapacity;
    this.basketCountEl.textContent = `${gameState.bucketCount} / ${gameState.carryCapacity}${isFull ? ' FULL' : ''}`;
    this.basketCountEl.className = isFull ? 'basket-full' : '';
    const pct = Math.min(100, (gameState.bucketCount / gameState.carryCapacity) * 100);
    this.basketFillEl.style.width = `${pct.toFixed(1)}%`;
    this.basketFillEl.className = `progress-fill basket-fill ${isFull ? 'full' : ''}`;

    this.keybindLegendEl.classList.toggle('faded', gameState.day > 1);
    const muteText = gameState.isMuted ? 'Sound: Off' : 'Sound: On';
    this.muteBtnEl.textContent = muteText;
    this.pauseMuteBtnEl.textContent = muteText;
  }

  private updateBucketWaypointMarker(gameState: GameState, camera: THREE.Camera): void {
    if (this.activeModal !== null || gameState.bucketState !== 'placed') {
      this.bucketMarkerEl.classList.remove('visible');
      return;
    }

    const dist = Math.hypot(
      camera.position.x - gameState.placedBucketPos.x,
      camera.position.z - gameState.placedBucketPos.z
    );
    if (dist <= 6.0) {
      this.bucketMarkerEl.classList.remove('visible');
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const padX = 74;
    const padY = 56;

    const worldTarget = gameState.placedBucketPos.clone().add(new THREE.Vector3(0, 0.72, 0));
    const viewPt = worldTarget.clone().applyMatrix4(camera.matrixWorldInverse);
    const ndc = worldTarget.clone().project(camera);

    let sx = (ndc.x * 0.5 + 0.5) * w;
    let sy = (-ndc.y * 0.5 + 0.5) * h;

    const behind = viewPt.z >= 0;
    const outOfBounds = behind || sx < padX || sx > w - padX || sy < padY || sy > h - padY;

    let arrow = '';
    if (outOfBounds) {
      // Direction in camera space (+x right, +y up)
      const dirX = viewPt.x;
      const dirY = -viewPt.y;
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

    this.bucketMarkerEl.style.left = `${sx.toFixed(1)}px`;
    this.bucketMarkerEl.style.top = `${sy.toFixed(1)}px`;
    this.bucketMarkerEl.textContent = arrow.startsWith('‹') || arrow.startsWith('▴')
      ? `${arrow}Bucket · ${Math.round(dist)}m`
      : `Bucket · ${Math.round(dist)}m${arrow}`;
    this.bucketMarkerEl.classList.add('visible');
    this.bucketMarkerEl.classList.toggle('pulse', this.markerPulseTimer > 0);
  }

  private renderTutorial(gameState: GameState): void {
    const show = !gameState.tutorialCompleted && this.activeModal !== 'title';
    this.tutorialPanelEl.classList.toggle('hidden', !show);
    if (!show) return;

    const sig = `${gameState.tutorialStep}_${gameState.tutorialPickedCount}`;
    if (sig === this.lastTutorialSignature) return;
    this.lastTutorialSignature = sig;

    const steps = [
      `Place your bucket under a tree [G], crouch [C], & toss 5 cashews in (${gameState.tutorialPickedCount}/5)`,
      'Pick up your bucket [E]/[G] & dump cashews at the Verandah Crate [E]',
      'Head to the Gate Scale (Kanta) & press [E] to sell your harvest',
      'Open Workbench Shop [E]/[B] & buy the Bamboo Pole + Nail (₹80)',
      'Place bucket [G], stand & skewer bondas [LMB], then flick into bucket [RMB]'
    ];

    this.tutorialListEl.innerHTML = '';
    steps.forEach((text, i) => {
      const done = i < gameState.tutorialStep;
      const active = i === gameState.tutorialStep;
      const row = document.createElement('div');
      row.className = `tutorial-step ${done ? 'done' : active ? 'active' : ''}`;

      const icon = document.createElement('span');
      icon.className = 'tutorial-icon';
      icon.textContent = done ? '✓' : active ? '›' : '·';

      const label = document.createElement('span');
      label.textContent = text;

      row.append(icon, label);
      this.tutorialListEl.appendChild(row);
    });
  }

  private renderSkewerDots(gameState: GameState): void {
    const cap = gameState.nailCapacity;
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

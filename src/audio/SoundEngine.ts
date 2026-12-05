import { BucketTier, ZoneId } from '../game/GameState';

const MUSIC_STORAGE_KEY = 'sawant_baug_music_enabled';
const MUSIC_BASE_GAIN = 0.2;

// Warm Raga Bhupali / D Major Pentatonic frequencies (Hz)
const BHUPALI_LOW = [146.83, 164.81, 185.0, 220.0, 246.94]; // D3, E3, F#3, A3, B3
const BHUPALI_MID = [293.66, 329.63, 369.99, 440.0, 493.88]; // D4, E4, F#4, A4, B4
const BHUPALI_HIGH = [587.33, 659.25, 739.99, 880.0, 987.77]; // D5, E5, F#5, A5, B5

const COURTYARD_PLUCK_PATTERNS: number[][] = [
  [0, 3, 5, -1, 4, 2, 3, -1],
  [0, -1, 4, 6, 5, -1, 3, 2],
  [3, 5, 7, -1, 6, 4, 5, -1],
  [0, 3, -1, 5, 4, 2, -1, 3]
];

const DONGAR_PLUCK_PATTERNS: number[][] = [
  [0, 3, 5, 7, 6, 5, 4, -1],
  [2, 4, 6, -1, 7, 5, 4, 3],
  [0, 4, 5, 8, 7, -1, 5, 4],
  [3, 5, 7, 6, 4, 5, 2, -1]
];

const COURTYARD_FLUTE_PHRASES: { stepOffset: number; idx: number; beats: number }[][] = [
  [
    { stepOffset: 0, idx: 6, beats: 1.5 },
    { stepOffset: 2, idx: 7, beats: 1.2 },
    { stepOffset: 4, idx: 8, beats: 2.0 },
    { stepOffset: 7, idx: 7, beats: 1.8 }
  ],
  [
    { stepOffset: 0, idx: 8, beats: 1.4 },
    { stepOffset: 2, idx: 9, beats: 1.4 },
    { stepOffset: 4, idx: 10, beats: 2.4 },
    { stepOffset: 8, idx: 8, beats: 2.0 }
  ],
  [
    { stepOffset: 0, idx: 7, beats: 1.6 },
    { stepOffset: 3, idx: 6, beats: 1.4 },
    { stepOffset: 5, idx: 5, beats: 2.2 }
  ]
];

const DONGAR_FLUTE_PHRASES: { stepOffset: number; idx: number; beats: number }[][] = [
  [
    { stepOffset: 0, idx: 8, beats: 1.2 },
    { stepOffset: 2, idx: 9, beats: 1.1 },
    { stepOffset: 4, idx: 10, beats: 1.8 },
    { stepOffset: 7, idx: 11, beats: 1.6 },
    { stepOffset: 9, idx: 10, beats: 2.0 }
  ],
  [
    { stepOffset: 0, idx: 10, beats: 1.3 },
    { stepOffset: 2, idx: 11, beats: 1.2 },
    { stepOffset: 4, idx: 12, beats: 2.1 },
    { stepOffset: 7, idx: 10, beats: 1.7 }
  ],
  [
    { stepOffset: 0, idx: 7, beats: 1.2 },
    { stepOffset: 2, idx: 8, beats: 1.0 },
    { stepOffset: 4, idx: 10, beats: 1.6 },
    { stepOffset: 6, idx: 9, beats: 1.4 },
    { stepOffset: 8, idx: 8, beats: 2.2 }
  ]
];

const SCALE_NOTES = [...BHUPALI_LOW, ...BHUPALI_MID, ...BHUPALI_HIGH];

export interface MusicContextUpdate {
  zone: ZoneId;
  dayProgress: number;
  isNightfall: boolean;
  isDucked: boolean;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Persistent Generative Music Bus & Nodes
  private musicEnabled = true;
  private musicGraphReady = false;
  private musicDryBus: GainNode | null = null;
  private musicEchoSend: GainNode | null = null;
  private musicDelay: DelayNode | null = null;
  private musicEchoFilter: BiquadFilterNode | null = null;
  private musicEchoFeedback: GainNode | null = null;
  private musicZoneGain: GainNode | null = null;
  private musicDayFadeGain: GainNode | null = null;
  private musicWarmFilter: BiquadFilterNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private nightAmbienceGain: GainNode | null = null;
  private droneOutputGain: GainNode | null = null;

  private musicZone: ZoneId = 'courtyard';
  private musicDucked = false;
  private musicDayProgress = 0;
  private musicIsNightfall = false;
  private musicTimerId: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private barIndex = 0;
  private activePatternIdx = 0;
  private nextFluteBar = 2;
  private scheduledFluteQueue: { triggerStep: number; freq: number; duration: number }[] = [];
  private nextAmbienceTime = 0;

  private lastTargetMusicMaster = -1;
  private lastTargetDayFade = -1;
  private lastTargetNightAmbience = -1;

  private readonly onVisibilityChange = (): void => {
    if (
      typeof document !== 'undefined' &&
      !document.hidden &&
      this.ctx &&
      this.ctx.state === 'suspended' &&
      this.musicEnabled &&
      !this.muted
    ) {
      void this.ctx
        .resume()
        .then(() => {
          this.syncMusicGains(true);
          this.syncMusicScheduler();
        })
        .catch(() => {});
      return;
    }
    this.syncMusicGains(true);
    this.syncMusicScheduler();
  };

  constructor() {
    try {
      const stored = window.localStorage.getItem(MUSIC_STORAGE_KEY);
      this.musicEnabled = stored === null ? true : stored !== 'false';
    } catch {
      this.musicEnabled = true;
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setMusicEnabled(enabled: boolean): void {
    if (this.musicEnabled === enabled) return;
    this.musicEnabled = enabled;
    try {
      window.localStorage.setItem(MUSIC_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota / private mode errors
    }
    this.syncMusicGains(true);
    this.syncMusicScheduler();
  }

  public toggleMusicEnabled(): boolean {
    this.setMusicEnabled(!this.musicEnabled);
    return this.musicEnabled;
  }

  public setMusicZone(zone: ZoneId): void {
    if (this.musicZone === zone) return;
    this.musicZone = zone;
    this.scheduledFluteQueue.length = 0;
    this.activePatternIdx = 0;
    this.nextFluteBar = this.barIndex + 1;

    if (this.ctx && this.musicZoneGain) {
      const now = this.ctx.currentTime;
      const g = this.musicZoneGain.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.06, now, 0.12);
      g.setTargetAtTime(1.0, now + 0.28, 0.16);
    }
  }

  public updateMusicContext(next: MusicContextUpdate): void {
    if (next.zone !== this.musicZone) {
      this.setMusicZone(next.zone);
    }
    const dayDelta = Math.abs(next.dayProgress - this.musicDayProgress);
    if (
      this.musicDucked === next.isDucked &&
      this.musicIsNightfall === next.isNightfall &&
      dayDelta < 0.012
    ) {
      return;
    }
    this.musicDucked = next.isDucked;
    this.musicDayProgress = next.dayProgress;
    this.musicIsNightfall = next.isNightfall;
    this.syncMusicGains(false);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.03);
    }
    this.syncMusicGains(true);
    this.syncMusicScheduler();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.initMusicGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          this.syncMusicGains(true);
          this.syncMusicScheduler();
        })
        .catch(() => {});
    } else {
      this.syncMusicGains(true);
      this.syncMusicScheduler();
    }
  }

  private ensureReady(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private get out(): AudioNode {
    return this.masterGain ?? this.ctx!.destination;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Soft crunching dry-leaf footstep synced to walk speed */
  public playFootstep(crouching: boolean): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(crouching ? 1100 : 1550 + Math.random() * 350, now);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    const peak = crouching ? 0.045 : 0.085;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out);

    const offset = Math.random() * 0.8;
    src.start(now, offset, 0.11);
  }

  /** Bare-hand grab pop */
  public playPickBare(isHeirloom = false): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeirloom ? 290 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(isHeirloom ? 520 : 420, now + 0.06);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.09);

    if (isHeirloom) {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(880, now);
      chime.frequency.exponentialRampToValueAtTime(1046.5, now + 0.09);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.045, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      chime.connect(cg);
      cg.connect(this.out);
      chime.start(now);
      chime.stop(now + 0.13);
    }
  }

  /** Juicy low-pass thwack-squish when skewering a ripe bonda; pitch rises with stack combo */
  public playSkewerBonda(stackIndex: number, isHeirloom = false): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const pitchBoost = Math.pow(1.065, Math.min(stackIndex, 10));

    // Thwack body
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(82 * pitchBoost, now + 0.09);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.22, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(oscGain);
    oscGain.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.11);

    // Subtle higher harmonic bell overtone for Wild Dongar Kaju
    if (isHeirloom) {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(880 * pitchBoost, now);
      chime.frequency.exponentialRampToValueAtTime(1174.66 * pitchBoost, now + 0.11);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.06, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      chime.connect(cg);
      cg.connect(this.out);
      chime.start(now);
      chime.stop(now + 0.16);
    }

    // Juicy squish burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600 * pitchBoost, now);
    lp.frequency.exponentialRampToValueAtTime(420 * pitchBoost, now + 0.08);
    lp.Q.setValueAtTime(2.5, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.out);
    noise.start(now, Math.random() * 0.5, 0.1);
  }

  /** Crisp high metallic tink when hitting a hard nut */
  public playHitNut(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [1920, 2860];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 80, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(f === 1920 ? 0.16 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  /** Wet low splat when hitting a rotten fruit */
  public playHitRotten(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(550, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.18);
    lp.Q.setValueAtTime(4.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.22);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(750, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(this.out);
    noise.start(now, Math.random() * 0.4, 0.16);
  }

  /** Whoosh when shaking off rotten clog */
  public playShakeClean(): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.08);
    bp.frequency.exponentialRampToValueAtTime(600, now + 0.18);
    bp.Q.setValueAtTime(1.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.out);
    src.start(now, 0.1, 0.22);
  }

  /** Flicking skewered cashews into basket */
  public playFlick(count: number): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    // Quick whip whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.12);
    bp.Q.setValueAtTime(1.6, now);

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.exponentialRampToValueAtTime(0.14, now + 0.04);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(bp);
    bp.connect(wGain);
    wGain.connect(this.out);
    src.start(now, 0.2, 0.16);

    // Soft basket plops
    const plops = Math.min(count, 6);
    for (let i = 0; i < plops; i++) {
      const t = now + 0.11 + i * 0.04;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300 + i * 35, t);
      osc.frequency.exponentialRampToValueAtTime(170, t + 0.05);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  /** Pole flip clack/whoosh */
  public playFlipTool(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.09);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(g);
    g.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Cascading leafy rustle + soft ground thuds when shaking a branch */
  public playBranchShake(dropCount: number): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    // Leafy rustle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1250, now);
    bp.frequency.linearRampToValueAtTime(850, now + 0.55);
    bp.Q.setValueAtTime(0.9, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.08, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.out);
    src.start(now, 0.05, 0.65);

    // Staggered ground thuds
    const thuds = Math.min(dropCount, 10);
    for (let i = 0; i < thuds; i++) {
      const t = now + 0.35 + i * 0.075 + Math.random() * 0.05;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120 + Math.random() * 35, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.07);

      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.085, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      osc.connect(tg);
      tg.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  /** Hollow plastic thunk or warm woven-cane rustle-tap when placing container */
  public playBucketPlace(tier: BucketTier): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    if (tier === 'paint') {
      // Hollow muted plastic thunk on laterite soil
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(620, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.14);

      const tap = ctx.createBufferSource();
      tap.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, now);
      bp.Q.setValueAtTime(1.5, now);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.07, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      tap.connect(bp);
      bp.connect(tg);
      tg.connect(this.out);
      tap.start(now, 0.15, 0.07);
    } else {
      // Warm dry woven-cane rustle-tap
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(tier === 'jumbo' ? 880 : 1080, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.14);
      bp.Q.setValueAtTime(1.2, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.15, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.out);
      src.start(now, 0.25, 0.17);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tier === 'jumbo' ? 145 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.09);

      const og = ctx.createGain();
      og.gain.setValueAtTime(0.11, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(og);
      og.connect(this.out);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }

  /** Lifting container back into hand */
  public playBucketPickup(tier: BucketTier): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tier === 'paint' ? 120 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(tier === 'paint' ? 235 : 210, now + 0.08);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.11);

    if (tier !== 'paint') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, now);
      bp.Q.setValueAtTime(1.1, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.08, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.out);
      src.start(now, 0.3, 0.11);
    }
  }

  /** Crisp cashew plop-thud whose resonance shifts as bucket fills */
  public playCashewLandInBucket(tier: BucketTier, fillRatio: number): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clampedFill = Math.min(1, Math.max(0, fillRatio));
    const hollowBase = tier === 'paint' ? 350 : tier === 'woven' ? 265 : 230;
    const fullBase = 165;
    const startFreq = hollowBase + (fullBase - hollowBase) * clampedFill + (Math.random() - 0.5) * 24;
    const endFreq = startFreq * (0.46 + clampedFill * 0.14);

    const osc = ctx.createOscillator();
    osc.type = tier === 'paint' && clampedFill < 0.45 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.065);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400 - clampedFill * 680, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14 - clampedFill * 0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.out);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Gentle completion chime when bucket reaches max capacity */
  public playBucketFullChime(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 783.99]; // D5 -> G5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.085, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Short cascading rattle of tumbling cashews when emptying at Verandah */
  public playBucketPour(count: number): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const steps = Math.min(10, Math.max(4, Math.ceil(count * 0.6)));
    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.036 + Math.random() * 0.012;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210 + (i % 4) * 42 + Math.random() * 30, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.055);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.075);
    }

    const rustle = ctx.createBufferSource();
    rustle.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.32);
    bp.Q.setValueAtTime(1.1, now);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.exponentialRampToValueAtTime(0.09, now + 0.04);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    rustle.connect(bp);
    bp.connect(rg);
    rg.connect(this.out);
    rustle.start(now, 0.12, 0.36);
  }

  /** Soft cascading fruit-thuds when dropping a bare handful into the Verandah Crate */
  public playHandfulDump(count: number): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const thuds = Math.min(5, Math.max(1, count));
    for (let i = 0; i < thuds; i++) {
      const t = now + i * 0.045 + Math.random() * 0.015;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175 + (i % 3) * 28 + Math.random() * 20, t);
      osc.frequency.exponentialRampToValueAtTime(72, t + 0.065);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.085);
    }
  }

  /** Dumping harvest into crate or drying mat */
  public playDump(): void {
    this.playBucketPour(8);
  }

  /** Gentle sun-drying complete chime */
  public playDryComplete(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880]; // D5, F#5, A5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  /** Soft tutorial milestone chime */
  public playTutorialChime(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [659.25, 987.77]; // E5 -> B5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Hanging-scale / cash chime on evening sale */
  public playCashRegister(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [880, 1174.66, 1567.98];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  /** Purchase upgrade chime */
  public playBuyUpgrade(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Soft dry-leaf rustle when nudging a leaf mound without sweeper */
  public playLeafNudge(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.14;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.6;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, now);
    filter.Q.setValueAtTime(2.0, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out);
    src.start(now);
  }

  /** Broad airy bamboo-broom whoosh + crackling leaf scatter */
  public playLeafSweep(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = 0.28;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const p = i / bufferSize;
      const env = Math.sin(p * Math.PI) * (0.65 + 0.35 * Math.sin(p * Math.PI * 6));
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(2700, now + 0.18);
    filter.Q.setValueAtTime(1.4, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out);
    src.start(now);
  }

  /** Plump juicy Wild Kokum pluck + sweet chime */
  public playKokumPluck(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [622.25, 830.61];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.92, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.05);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Wooden pulley wheel release + brisk downhill cable zip */
  public playPulleyZip(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Wooden latch release click
    const click = ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(240, now);
    click.frequency.exponentialRampToValueAtTime(95, now + 0.07);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.18, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    click.connect(clickGain);
    clickGain.connect(this.out);
    click.start(now);
    click.stop(now + 0.09);

    // Cable hum + wheel spin whir
    const whir = ctx.createOscillator();
    whir.type = 'sawtooth';
    whir.frequency.setValueAtTime(340, now + 0.05);
    whir.frequency.exponentialRampToValueAtTime(780, now + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.Q.setValueAtTime(2.5, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now + 0.04);
    g.gain.linearRampToValueAtTime(0.085, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

    whir.connect(filter);
    filter.connect(g);
    g.connect(this.out);
    whir.start(now + 0.04);
    whir.stop(now + 0.54);
  }

  /** Crisp Konkan courtyard brass arrival bell */
  public playBrassBell(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const strikes = [0, 0.14];
    strikes.forEach((delay, sIdx) => {
      const t = now + delay;
      const partials = [1180, 1775, 2840];
      partials.forEach((freq, pIdx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        const g = ctx.createGain();
        const amp = (sIdx === 0 ? 0.12 : 0.085) / (pIdx + 1);
        g.gain.setValueAtTime(amp, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.48 - pIdx * 0.08);

        osc.connect(g);
        g.connect(this.out);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    });
  }

  /** Wooden screw press creak + fresh cashew juice squeeze */
  public playPressStart(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const creak = ctx.createOscillator();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(145, now);
    creak.frequency.exponentialRampToValueAtTime(92, now + 0.24);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.16, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    creak.connect(cg);
    cg.connect(this.out);
    creak.start(now);
    creak.stop(now + 0.28);

    // Subtle trickle drops
    [0.14, 0.24, 0.35].forEach((offset, i) => {
      const t = now + offset;
      const drop = ctx.createOscillator();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(760 + i * 110, t);
      drop.frequency.exponentialRampToValueAtTime(1180 + i * 90, t + 0.055);
      const dg = ctx.createGain();
      dg.gain.setValueAtTime(0.075, t);
      dg.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      drop.connect(dg);
      dg.connect(this.out);
      drop.start(t);
      drop.stop(t + 0.08);
    });
  }

  /** Crisp glass bottle clink when collecting chilled Niro */
  public playGlassClink(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    [0, 0.09].forEach((delay, idx) => {
      const t = now + delay;
      const freqs = idx === 0 ? [2280, 3420] : [2560, 3840];
      freqs.forEach((freq, p) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.1 / (p + 1), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(g);
        g.connect(this.out);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    });
  }

  /** Heavy cast-iron drum rumble + hearth ember crackle */
  public playRoasterStart(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clunk = ctx.createOscillator();
    clunk.type = 'sawtooth';
    clunk.frequency.setValueAtTime(110, now);
    clunk.frequency.exponentialRampToValueAtTime(58, now + 0.22);
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(340, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.18, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    clunk.connect(lpf);
    lpf.connect(cg);
    cg.connect(this.out);
    clunk.start(now);
    clunk.stop(now + 0.26);

    // Hearth ember crackle burst
    const dur = 0.32;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const pop = Math.random() < 0.04 ? 1.0 : 0.15;
      data[i] = (Math.random() * 2 - 1) * pop * (1 - i / len);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(2100, now);
    bpf.Q.setValueAtTime(1.5, now);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(bpf);
    bpf.connect(ng);
    ng.connect(this.out);
    noise.start(now + 0.05);
  }

  /** Warm celebratory chime when collecting Roasted Kaju */
  public playRoastReadyCollect(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  /** Warm celebratory Sawant Baug restored completion chord */
  public playLevel2CompleteChord(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
      osc.connect(g);
      g.connect(this.out);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  private initMusicGraph(ctx: AudioContext): void {
    if (this.musicGraphReady || !this.masterGain) return;
    this.musicGraphReady = true;

    this.musicMasterGain = ctx.createGain();
    this.musicMasterGain.gain.value = 0;
    this.musicMasterGain.connect(this.masterGain);

    this.musicWarmFilter = ctx.createBiquadFilter();
    this.musicWarmFilter.type = 'lowpass';
    this.musicWarmFilter.frequency.value = 2600;
    this.musicWarmFilter.Q.value = 0.45;
    this.musicWarmFilter.connect(this.musicMasterGain);

    this.musicDayFadeGain = ctx.createGain();
    this.musicDayFadeGain.gain.value = 1;
    this.musicDayFadeGain.connect(this.musicWarmFilter);

    this.musicZoneGain = ctx.createGain();
    this.musicZoneGain.gain.value = 1;
    this.musicZoneGain.connect(this.musicDayFadeGain);

    this.musicDryBus = ctx.createGain();
    this.musicDryBus.gain.value = 1;
    this.musicDryBus.connect(this.musicZoneGain);

    // Subtle warm acoustic echo send shared across melodic voices
    this.musicEchoSend = ctx.createGain();
    this.musicEchoSend.gain.value = 0.24;
    this.musicDelay = ctx.createDelay(1.0);
    this.musicDelay.delayTime.value = 0.31;
    this.musicEchoFilter = ctx.createBiquadFilter();
    this.musicEchoFilter.type = 'lowpass';
    this.musicEchoFilter.frequency.value = 1400;
    this.musicEchoFeedback = ctx.createGain();
    this.musicEchoFeedback.gain.value = 0.22;

    this.musicDryBus.connect(this.musicEchoSend);
    this.musicEchoSend.connect(this.musicDelay);
    this.musicDelay.connect(this.musicEchoFilter);
    this.musicEchoFilter.connect(this.musicEchoFeedback);
    this.musicEchoFeedback.connect(this.musicDelay);
    this.musicEchoFilter.connect(this.musicZoneGain);

    // Evening cricket / breeze ambience sub-bus (still respects musicMasterGain & mute)
    this.nightAmbienceGain = ctx.createGain();
    this.nightAmbienceGain.gain.value = 0;
    this.nightAmbienceGain.connect(this.musicMasterGain);

    // Persistent Warm Tanpura-Style Drone (D3 + slightly detuned D3 + fifth A3, zero node leaks)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 540;
    droneFilter.Q.value = 0.4;

    const droneBreathGain = ctx.createGain();
    droneBreathGain.gain.value = 0.85;

    this.droneOutputGain = ctx.createGain();
    this.droneOutputGain.gain.value = 0.045;

    droneFilter.connect(droneBreathGain);
    droneBreathGain.connect(this.droneOutputGain);
    this.droneOutputGain.connect(this.musicZoneGain);

    const droneRoot = ctx.createOscillator();
    droneRoot.type = 'sine';
    droneRoot.frequency.value = 146.83; // D3
    const droneRootGain = ctx.createGain();
    droneRootGain.gain.value = 0.62;
    droneRoot.connect(droneRootGain);
    droneRootGain.connect(droneFilter);

    const droneShimmer = ctx.createOscillator();
    droneShimmer.type = 'triangle';
    droneShimmer.frequency.value = 147.0; // subtle warm chorus beat
    const droneShimmerGain = ctx.createGain();
    droneShimmerGain.gain.value = 0.22;
    droneShimmer.connect(droneShimmerGain);
    droneShimmerGain.connect(droneFilter);

    const droneFifth = ctx.createOscillator();
    droneFifth.type = 'sine';
    droneFifth.frequency.value = 220.0; // A3
    const droneFifthGain = ctx.createGain();
    droneFifthGain.gain.value = 0.42;
    droneFifth.connect(droneFifthGain);
    droneFifthGain.connect(droneFilter);

    const droneLfo = ctx.createOscillator();
    droneLfo.type = 'sine';
    droneLfo.frequency.value = 0.09;
    const droneLfoDepth = ctx.createGain();
    droneLfoDepth.gain.value = 0.14;
    droneLfo.connect(droneLfoDepth);
    droneLfoDepth.connect(droneBreathGain.gain);

    const now = ctx.currentTime;
    droneRoot.start(now);
    droneShimmer.start(now);
    droneFifth.start(now);
    droneLfo.start(now);

    this.syncMusicGains(true);
  }

  private syncMusicGains(force: boolean): void {
    if (!this.ctx || !this.musicMasterGain || !this.musicDayFadeGain || !this.nightAmbienceGain) {
      return;
    }

    const hidden = typeof document !== 'undefined' && document.hidden;
    const duckMult = this.musicDucked ? 0.38 : 1.0;
    const targetMaster =
      !this.musicEnabled || this.muted || hidden ? 0 : MUSIC_BASE_GAIN * duckMult;

    let targetDayFade = 1.0;
    let targetNight = 0.0;
    if (this.musicIsNightfall) {
      targetDayFade = 0.0;
      targetNight = 0.9;
    } else if (this.musicDayProgress > 0.72) {
      const t = Math.min(1, Math.max(0, (this.musicDayProgress - 0.72) / 0.28));
      targetDayFade = 1.0 - t * 0.78;
      targetNight = t * 0.52;
    }

    const now = this.ctx.currentTime;
    if (force || Math.abs(targetMaster - this.lastTargetMusicMaster) > 0.004) {
      this.lastTargetMusicMaster = targetMaster;
      this.musicMasterGain.gain.setTargetAtTime(targetMaster, now, 0.09);
    }
    if (force || Math.abs(targetDayFade - this.lastTargetDayFade) > 0.01) {
      this.lastTargetDayFade = targetDayFade;
      this.musicDayFadeGain.gain.setTargetAtTime(targetDayFade, now, 0.25);
    }
    if (force || Math.abs(targetNight - this.lastTargetNightAmbience) > 0.01) {
      this.lastTargetNightAmbience = targetNight;
      this.nightAmbienceGain.gain.setTargetAtTime(targetNight, now, 0.3);
    }
  }

  private syncMusicScheduler(): void {
    const hidden = typeof document !== 'undefined' && document.hidden;
    const shouldRun =
      Boolean(this.ctx) &&
      this.ctx!.state === 'running' &&
      this.musicEnabled &&
      !this.muted &&
      !hidden;

    if (!shouldRun) {
      if (this.musicTimerId !== null) {
        window.clearInterval(this.musicTimerId);
        this.musicTimerId = null;
      }
      return;
    }

    if (this.musicTimerId === null && this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.08;
      this.nextAmbienceTime = this.ctx.currentTime + 0.5;
      this.musicTimerId = window.setInterval(() => {
        this.tickMusicScheduler();
      }, 140);
    }
  }

  private tickMusicScheduler(): void {
    if (!this.ctx || !this.musicDryBus || this.ctx.state !== 'running') return;
    if (this.muted || !this.musicEnabled || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }

    const horizon = this.ctx.currentTime + 0.26;
    if (this.nextStepTime < this.ctx.currentTime - 0.1) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }

    const bpm = this.musicZone === 'dongar' ? 98 : 82;
    const stepDur = 60 / bpm / 2; // Eighth-note grid

    while (this.nextStepTime < horizon) {
      if (!this.musicIsNightfall || this.lastTargetDayFade > 0.04) {
        this.scheduleMusicalStep(this.nextStepTime, stepDur);
      }
      this.nextStepTime += stepDur;
      this.stepIndex++;
    }

    // Subtle procedural cricket & Konkan evening breeze when sunset/nightfall active
    if (this.musicIsNightfall || this.musicDayProgress > 0.74) {
      if (this.nextAmbienceTime < this.ctx.currentTime) {
        this.nextAmbienceTime = this.ctx.currentTime + 0.1;
      }
      while (this.nextAmbienceTime < horizon + 0.4) {
        this.scheduleNightAmbience(this.nextAmbienceTime);
        this.nextAmbienceTime += 1.4 + Math.random() * 1.9;
      }
    }
  }

  private scheduleMusicalStep(time: number, stepDur: number): void {
    const stepInBar = this.stepIndex % 8;
    if (stepInBar === 0) {
      if (this.stepIndex > 0) {
        this.barIndex++;
      }
      const pool = this.musicZone === 'dongar' ? DONGAR_PLUCK_PATTERNS : COURTYARD_PLUCK_PATTERNS;
      if (this.barIndex % 2 === 0) {
        this.activePatternIdx = (this.activePatternIdx + (Math.random() < 0.65 ? 1 : 2)) % pool.length;
      }

      if (this.barIndex >= this.nextFluteBar) {
        const phrases =
          this.musicZone === 'dongar' ? DONGAR_FLUTE_PHRASES : COURTYARD_FLUTE_PHRASES;
        const phrase = phrases[Math.floor(Math.random() * phrases.length)];
        this.scheduledFluteQueue.length = 0;
        for (const note of phrase) {
          this.scheduledFluteQueue.push({
            triggerStep: this.stepIndex + note.stepOffset,
            freq: SCALE_NOTES[Math.min(SCALE_NOTES.length - 1, Math.max(0, note.idx))],
            duration: note.beats * stepDur * 2
          });
        }
        const pauseBars = this.musicZone === 'dongar' ? 2 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 2);
        this.nextFluteBar = this.barIndex + pauseBars;
      }
    }

    // 1. Acoustic Plucked String arpeggio
    const patterns = this.musicZone === 'dongar' ? DONGAR_PLUCK_PATTERNS : COURTYARD_PLUCK_PATTERNS;
    const pat = patterns[this.activePatternIdx];
    const scaleOffset = this.musicZone === 'dongar' ? 2 : 0;
    const noteIdx = pat[stepInBar];
    if (noteIdx >= 0) {
      const skipChance = this.musicZone === 'dongar' ? 0.14 : 0.22;
      if (stepInBar === 0 || Math.random() > skipChance) {
        const clamped = Math.min(SCALE_NOTES.length - 1, Math.max(0, noteIdx + scaleOffset));
        const vel = stepInBar === 0 ? 0.92 : stepInBar === 4 ? 0.8 : 0.6 + Math.random() * 0.18;
        this.playMusicPluck(SCALE_NOTES[clamped], time, vel);
      }
    }

    // 2. Lyrical Breathy Bansuri lead
    for (let i = this.scheduledFluteQueue.length - 1; i >= 0; i--) {
      const q = this.scheduledFluteQueue[i];
      if (q.triggerStep === this.stepIndex) {
        this.playMusicBansuri(q.freq, time, q.duration, 0.78 + Math.random() * 0.16);
        this.scheduledFluteQueue.splice(i, 1);
      } else if (q.triggerStep < this.stepIndex) {
        this.scheduledFluteQueue.splice(i, 1);
      }
    }

    // 3. Understated Soft Hand Percussion on Dongar Slope only
    if (this.musicZone === 'dongar') {
      if (stepInBar === 0 || stepInBar === 4) {
        this.playSoftHandDrum(stepInBar === 0, time);
      } else if ((stepInBar === 3 || stepInBar === 6) && Math.random() < 0.75) {
        this.playSoftHandDrum(false, time);
      }
    }
  }

  private playMusicPluck(freq: number, time: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicDryBus) return;

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.2;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.65;
    const startCut = Math.min(2200, freq * 3.8 + velocity * 700);
    const endCut = Math.max(420, freq * 1.35);
    filter.frequency.setValueAtTime(startCut, time);
    filter.frequency.exponentialRampToValueAtTime(endCut, time + 0.65);

    const env = ctx.createGain();
    const dur = 1.0 + Math.random() * 0.45;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.16 * velocity, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(filter);
    osc2.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(this.musicDryBus);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);

    osc1.onended = () => {
      osc1.disconnect();
      osc2.disconnect();
      harmonicGain.disconnect();
      filter.disconnect();
      env.disconnect();
    };
  }

  private playMusicBansuri(freq: number, time: number, duration: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicDryBus) return;

    const dur = Math.max(0.55, duration);
    const attack = Math.min(0.13, dur * 0.22);
    const release = Math.min(0.42, dur * 0.34);

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sine';
    mainOsc.frequency.setValueAtTime(freq * 0.992, time);
    mainOsc.frequency.linearRampToValueAtTime(freq, time + attack * 0.9);

    const overtoneOsc = ctx.createOscillator();
    overtoneOsc.type = 'sine';
    overtoneOsc.frequency.setValueAtTime(freq * 2, time);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.13;

    // Gentle delayed vibrato (~4.8 Hz, ~5 cents)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.8, time);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0, time);
    lfoDepth.gain.linearRampToValueAtTime(freq * 0.003, time + Math.min(0.45, dur * 0.45));
    lfo.connect(lfoDepth);
    lfoDepth.connect(mainOsc.frequency);
    lfoDepth.connect(overtoneOsc.frequency);

    const fluteFilter = ctx.createBiquadFilter();
    fluteFilter.type = 'lowpass';
    fluteFilter.frequency.setValueAtTime(2100, time);
    fluteFilter.Q.value = 0.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.14 * velocity, time + attack);
    const sustainEnd = Math.max(time + attack + 0.05, time + dur - release);
    env.gain.setValueAtTime(0.125 * velocity, sustainEnd);
    env.gain.exponentialRampToValueAtTime(0.0006, time + dur);

    mainOsc.connect(fluteFilter);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(fluteFilter);
    fluteFilter.connect(env);
    env.connect(this.musicDryBus);

    // Whisper-quiet breath onset transient
    let breathSrc: AudioBufferSourceNode | null = null;
    let breathFilter: BiquadFilterNode | null = null;
    let breathGain: GainNode | null = null;
    if (this.noiseBuffer) {
      breathSrc = ctx.createBufferSource();
      breathSrc.buffer = this.noiseBuffer;
      breathFilter = ctx.createBiquadFilter();
      breathFilter.type = 'bandpass';
      breathFilter.frequency.setValueAtTime(Math.min(2300, freq * 1.9), time);
      breathFilter.Q.value = 2.4;
      breathGain = ctx.createGain();
      breathGain.gain.setValueAtTime(0.0001, time);
      breathGain.gain.linearRampToValueAtTime(0.017 * velocity, time + attack * 0.7);
      breathGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.26, dur * 0.65));
      breathSrc.connect(breathFilter);
      breathFilter.connect(breathGain);
      breathGain.connect(this.musicDryBus);
      breathSrc.start(time, Math.random() * 0.6, Math.min(0.28, dur * 0.7));
    }

    mainOsc.start(time);
    overtoneOsc.start(time);
    lfo.start(time);
    const stopAt = time + dur + 0.05;
    mainOsc.stop(stopAt);
    overtoneOsc.stop(stopAt);
    lfo.stop(stopAt);

    mainOsc.onended = () => {
      mainOsc.disconnect();
      overtoneOsc.disconnect();
      overtoneGain.disconnect();
      lfo.disconnect();
      lfoDepth.disconnect();
      fluteFilter.disconnect();
      env.disconnect();
      breathSrc?.disconnect();
      breathFilter?.disconnect();
      breathGain?.disconnect();
    };
  }

  private playSoftHandDrum(isAccent: boolean, time: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicDryBus) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 140 : 122, time);
    osc.frequency.exponentialRampToValueAtTime(78, time + 0.072);

    const drumGain = ctx.createGain();
    const peak = isAccent ? 0.088 : 0.052;
    drumGain.gain.setValueAtTime(0.0001, time);
    drumGain.gain.linearRampToValueAtTime(peak, time + 0.005);
    drumGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.16);

    osc.connect(drumGain);
    drumGain.connect(this.musicDryBus);
    osc.start(time);
    osc.stop(time + 0.18);

    let brushSrc: AudioBufferSourceNode | null = null;
    let brushFilter: BiquadFilterNode | null = null;
    let brushGain: GainNode | null = null;
    if (this.noiseBuffer) {
      brushSrc = ctx.createBufferSource();
      brushSrc.buffer = this.noiseBuffer;
      brushFilter = ctx.createBiquadFilter();
      brushFilter.type = 'lowpass';
      brushFilter.frequency.setValueAtTime(620, time);
      brushGain = ctx.createGain();
      brushGain.gain.setValueAtTime(0.0001, time);
      brushGain.gain.linearRampToValueAtTime(isAccent ? 0.018 : 0.012, time + 0.006);
      brushGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.068);
      brushSrc.connect(brushFilter);
      brushFilter.connect(brushGain);
      brushGain.connect(this.musicDryBus);
      brushSrc.start(time, Math.random() * 0.7, 0.08);
    }

    osc.onended = () => {
      osc.disconnect();
      drumGain.disconnect();
      brushSrc?.disconnect();
      brushFilter?.disconnect();
      brushGain?.disconnect();
    };
  }

  private scheduleNightAmbience(time: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.nightAmbienceGain) return;

    // Gentle 3-pulse evening cricket chirp cluster
    const pulseCount = 2 + Math.floor(Math.random() * 2);
    const baseFreq = 3550 + Math.random() * 380;
    for (let i = 0; i < pulseCount; i++) {
      const t = time + i * 0.052;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.016, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
      osc.connect(gain);
      gain.connect(this.nightAmbienceGain);
      osc.start(t);
      osc.stop(t + 0.042);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    }

    // Occasional soft warm night breeze puff
    if (this.noiseBuffer && Math.random() < 0.45) {
      const breeze = ctx.createBufferSource();
      breeze.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(420, time);
      filter.Q.value = 0.85;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.014, time + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 1.25);
      breeze.connect(filter);
      filter.connect(gain);
      gain.connect(this.nightAmbienceGain);
      breeze.start(time, Math.random() * 0.2, 1.3);
      breeze.onended = () => {
        breeze.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
  }
}

import { BucketTier } from '../game/GameState';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 1, this.ctx.currentTime);
    }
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
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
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
}

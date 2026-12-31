import { SoundPack } from '../types';

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  public sfxEnabled = true;
  public musicEnabled = false;
  public soundPack: SoundPack = 'mechanical';
  public spatialEnabled = true;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private panFromPercent(xPct?: number): number {
    if (!this.spatialEnabled || xPct === undefined) return 0;
    return Math.max(-0.85, Math.min(0.85, ((xPct - 50) / 50) * 0.85));
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    endFreq?: number,
    delay = 0,
    xPct?: number
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(this.panFromPercent(xPct), now);
      gain.connect(panner);
      panner.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  keyHit(xPct?: number) {
    if (this.soundPack === 'mechanical') {
      this.tone(520 + Math.random() * 90, 0.04, 'triangle', 0.045, 220, 0, xPct);
    } else if (this.soundPack === 'soft') {
      this.tone(360 + Math.random() * 40, 0.035, 'sine', 0.03, 280, 0, xPct);
    } else {
      this.tone(740 + Math.random() * 120, 0.045, 'square', 0.025, 580, 0, xPct);
    }
  }

  error(xPct?: number) {
    this.tone(175, 0.11, 'sawtooth', 0.06, 110, 0, xPct);
  }

  wordDestroy(isLong = false, xPct?: number) {
    this.tone(540, 0.09, 'triangle', 0.075, 880, 0, xPct);
    this.tone(780, 0.11, 'sine', 0.055, isLong ? 1240 : 1040, 0.03, xPct);
  }

  combo(level: number) {
    const base = Math.min(980, 440 + level * 22);
    this.tone(base, 0.09, 'triangle', 0.065, base * 1.25);
    this.tone(base * 1.25, 0.12, 'sine', 0.055, base * 1.5, 0.05);
  }

  miss(xPct?: number) {
    this.tone(210, 0.22, 'sawtooth', 0.08, 72, 0, xPct);
    this.tone(140, 0.24, 'triangle', 0.07, 60, 0.04, xPct);
  }

  bossSpawn() {
    this.tone(110, 0.45, 'sawtooth', 0.065, 82);
    this.tone(165, 0.42, 'triangle', 0.06, 123, 0.08);
    this.tone(220, 0.35, 'sine', 0.05, 196, 0.16);
  }

  bossDefeat(xPct = 50) {
    [440, 554, 659, 880, 1108].forEach((n, idx) => {
      this.tone(n, 0.18, 'triangle', 0.07, n * 1.02, idx * 0.055, xPct);
    });
  }

  powerUp() {
    [420, 620, 880].forEach((n, idx) => {
      this.tone(n, 0.13, 'sine', 0.07, n * 1.15, idx * 0.045);
    });
  }

  levelUp() {
    [523, 659, 784, 1046].forEach((n, idx) => {
      this.tone(n, 0.2, 'triangle', 0.08, n, idx * 0.07);
    });
  }

  gameOver() {
    [330, 294, 247, 196].forEach((n, idx) => {
      this.tone(n, 0.2, 'triangle', 0.06, n * 0.96, idx * 0.1);
    });
  }

  testSpatialSweep() {
    this.tone(420, 0.18, 'triangle', 0.08, 420, 0, 10);
    this.tone(580, 0.18, 'triangle', 0.08, 580, 0.22, 50);
    this.tone(760, 0.22, 'triangle', 0.08, 760, 0.44, 90);
  }

  startMusic(intensity = 1) {
    this.stopMusic();
    if (!this.musicEnabled) return;
    const notes = [110, 110, 130.8, 110, 146.8, 130.8, 110, 98];
    const stepMs = Math.max(150, Math.round(250 / Math.min(1.6, Math.max(0.85, intensity))));
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = notes[this.musicStep % notes.length];
      this.musicStep++;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.025, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }, stepMs);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const arcadeAudio = new ArcadeAudio();

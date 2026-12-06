// Chiptune Web Audio API Sound Engine (no external audio assets required)
class SoundEngine {
  private ctx: AudioContext | null = null;
  public sfxVolume = 1.0;
  public musicVolume = 0.5;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'square', delay = 0, gainScale = 0.14): void {
    if (this.sfxVolume <= 0.01) return;
    const ctx = this.getCtx();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    const vol = Math.max(0.001, gainScale * this.sfxVolume);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  click(): void {
    this.playTone(520, 0.06, 'square', 0, 0.08);
  }

  brewSuccess(): void {
    this.playTone(440, 0.09, 'triangle', 0, 0.15);
    this.playTone(660, 0.12, 'triangle', 0.06, 0.16);
  }

  brewError(): void {
    this.playTone(210, 0.14, 'sawtooth', 0, 0.12);
    this.playTone(155, 0.18, 'sawtooth', 0.09, 0.12);
  }

  countdownTick(): void {
    this.playTone(480, 0.08, 'square', 0, 0.1);
  }

  roundStart(): void {
    this.playTone(523.25, 0.1, 'square', 0, 0.12);
    this.playTone(659.25, 0.1, 'square', 0.08, 0.12);
    this.playTone(783.99, 0.18, 'square', 0.16, 0.14);
  }

  rareReveal(): void {
    this.playTone(587.33, 0.1, 'triangle', 0, 0.16);
    this.playTone(783.99, 0.1, 'triangle', 0.08, 0.16);
    this.playTone(1046.5, 0.22, 'triangle', 0.16, 0.18);
  }

  primordialFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playTone(n, 0.18, 'triangle', i * 0.07, 0.18));
  }

  jinxZap(): void {
    this.playTone(340, 0.12, 'sawtooth', 0, 0.12);
    this.playTone(240, 0.16, 'sawtooth', 0.08, 0.12);
  }
}

export const sfx = new SoundEngine();

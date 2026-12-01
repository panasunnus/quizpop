const MUTE_KEY = 'quizpop_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = localStorage.getItem(MUTE_KEY) === 'true';

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    localStorage.setItem(MUTE_KEY, String(value));
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    delay = 0,
    gainPeak = 0.14
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJoin(): void {
    this.tone(523.25, 0.12, 'triangle', 0, 0.12);
    this.tone(659.25, 0.16, 'triangle', 0.08, 0.12);
  }

  playTick(urgent = false): void {
    this.tone(urgent ? 880 : 660, 0.07, 'sine', 0, urgent ? 0.12 : 0.07);
  }

  playSubmit(): void {
    this.tone(440, 0.08, 'sine', 0, 0.1);
    this.tone(587.33, 0.12, 'sine', 0.05, 0.1);
  }

  playCorrect(): void {
    this.tone(523.25, 0.12, 'triangle', 0, 0.15);
    this.tone(659.25, 0.12, 'triangle', 0.09, 0.15);
    this.tone(783.99, 0.25, 'triangle', 0.18, 0.16);
  }

  playWrong(): void {
    this.tone(311.13, 0.18, 'sawtooth', 0, 0.08);
    this.tone(246.94, 0.28, 'sawtooth', 0.14, 0.08);
  }

  playReveal(): void {
    this.tone(392.0, 0.1, 'triangle', 0, 0.12);
    this.tone(523.25, 0.18, 'triangle', 0.08, 0.14);
  }

  playPodium(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, idx === notes.length - 1 ? 0.45 : 0.14, 'triangle', idx * 0.11, 0.16);
    });
  }
}

export const sound = new SoundEngine();

export type SoundEvent = 'launch' | 'wall' | 'bumper' | 'target' | 'success' | 'failure' | 'miss' | 'reset';
export interface Tone { frequency: number; end: number; duration: number; delay: number; volume: number; type: OscillatorType }

export function soundTones(event: SoundEvent, chain = 0): Tone[] {
  const tone = (frequency: number, end: number, duration: number, volume = 0.1, delay = 0, type: OscillatorType = 'sine'): Tone => ({ frequency, end, duration, volume, delay, type });
  switch (event) {
    case 'launch': return [tone(210, 520, 0.14, 0.09, 0, 'triangle')];
    case 'wall': return [tone(240, 135, 0.07, 0.065, 0, 'triangle')];
    case 'bumper': return [tone(390, 170, 0.16, 0.085, 0, 'triangle'), tone(780, 400, 0.1, 0.035)];
    case 'target': return [tone(540 * 2 ** (chain % 6 / 6), 650 * 2 ** (chain % 6 / 6), 0.19, 0.085)];
    case 'success': return [0, 4, 7, 12].map((step, index) => tone(440 * 2 ** (step / 12), 440 * 2 ** (step / 12), 0.3, 0.075, index * 0.075));
    case 'failure': return [tone(250, 110, 0.3, 0.07, 0, 'triangle')];
    case 'miss': return [tone(170, 120, 0.13, 0.055)];
    case 'reset': return [tone(320, 480, 0.1, 0.06)];
  }
}

/** No context exists before a gesture. Short bounded voices; no hidden or paused loops. */
export class WorkshopSound {
  private context: AudioContext | null = null;
  private voices = new Set<OscillatorNode>();
  private muted = false;

  activate(): void {
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch { /* The game remains usable when Web Audio is unavailable. */ }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stop();
  }

  play(event: SoundEvent, chain = 0): void {
    const context = this.context;
    if (!context || this.muted || context.state === 'closed') return;
    for (const tone of soundTones(event, chain)) {
      if (this.voices.size >= 10) break;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + tone.delay;
      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(tone.end, start + tone.duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.volume, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      this.voices.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
      oscillator.start(start);
      oscillator.stop(start + tone.duration + 0.01);
    }
  }

  stop(): void {
    for (const oscillator of this.voices) {
      try { oscillator.stop(); } catch { /* A voice may have just ended. */ }
      oscillator.disconnect();
    }
    this.voices.clear();
  }

  dispose(): void {
    this.stop();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
  }
}

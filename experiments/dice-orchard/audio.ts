export type SoundEvent = 'roll' | 'land' | 'hold' | 'release' | 'bank' | 'crow' | 'combo' | 'next' | 'restart';
type Note = { at: number; hz: number; duration: number; volume: number; wave?: OscillatorType };
export const SOUNDS: Record<SoundEvent, readonly Note[]> = {
  roll: Array.from({ length: 6 }, (_, i) => ({ at: i * .045, hz: 115 + (i % 3) * 47, duration: .065, volume: .32, wave: 'triangle' })),
  land: [{ at: 0, hz: 160, duration: .09, volume: .65, wave: 'triangle' }],
  hold: [{ at: 0, hz: 620, duration: .09, volume: .3 }],
  release: [{ at: 0, hz: 410, duration: .07, volume: .25 }],
  bank: [392, 494, 587, 784].map((hz, i) => ({ at: i * .075, hz, duration: .18, volume: .28 })),
  crow: [{ at: 0, hz: 190, duration: .12, volume: .2, wave: 'sawtooth' }, { at: .13, hz: 135, duration: .2, volume: .16, wave: 'sawtooth' }],
  combo: [660, 880, 990].map((hz, i) => ({ at: i * .065, hz, duration: .13, volume: .17 })),
  next: [{ at: 0, hz: 440, duration: .12, volume: .2 }, { at: .06, hz: 660, duration: .16, volume: .2 }],
  restart: [{ at: 0, hz: 330, duration: .1, volume: .2 }, { at: .07, hz: 440, duration: .12, volume: .2 }],
};

export class OrchardAudio {
  private context: AudioContext | null = null;
  private voices = new Set<OscillatorNode>();
  private enabled = true;
  activate() {
    if (!this.enabled) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch { /* Visible game feedback remains available when audio is unsupported. */ }
  }
  setEnabled(enabled: boolean) { this.enabled = enabled; if (!enabled) this.stop(); else this.activate(); }
  play(event: SoundEvent) {
    const context = this.context;
    if (!this.enabled || !context || context.state !== 'running') return;
    if (this.voices.size > 18) this.stop();
    for (const note of SOUNDS[event]) {
      const oscillator = context.createOscillator(); const gain = context.createGain();
      const start = context.currentTime + note.at;
      oscillator.type = note.wave ?? 'sine';
      oscillator.frequency.setValueAtTime(note.hz, start);
      oscillator.frequency.exponentialRampToValueAtTime(note.hz * .7, start + note.duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(note.volume * .2, start + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, start + note.duration);
      oscillator.connect(gain); gain.connect(context.destination);
      this.voices.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
      oscillator.start(start); oscillator.stop(start + note.duration + .02);
    }
  }
  stop() { for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } } this.voices.clear(); }
  dispose() { this.stop(); if (this.context) void this.context.close().catch(() => undefined); this.context = null; }
}

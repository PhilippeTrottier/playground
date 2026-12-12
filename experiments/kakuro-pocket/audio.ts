export type Sound = 'write' | 'note' | 'markSum' | 'erase' | 'undo' | 'turn' | 'conflict' | 'sum' | 'win';

const scores: Record<Sound, readonly number[]> = {
  write: [440], note: [660], markSum: [660, 880], erase: [260], undo: [330, 294], turn: [330, 440],
  conflict: [147, 139], sum: [523, 659], win: [523, 659, 784, 1047],
};

/** Short envelopes, a bounded voice set, and no ambient/background loops. */
export class PocketAudio {
  private context: AudioContext | undefined;
  private voices = new Set<OscillatorNode>();
  private enabled = false;

  async enable(): Promise<boolean> {
    try {
      this.context ??= new AudioContext();
      await this.context.resume();
      this.enabled = this.context.state === 'running';
    } catch { this.enabled = false; }
    return this.enabled;
  }
  mute() {
    this.enabled = false;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    void this.context?.suspend().catch(() => {});
  }
  play(sound: Sound) {
    const context = this.context;
    if (!this.enabled || !context || context.state !== 'running') return;
    if (sound === 'win' || sound === 'conflict' || sound === 'turn') {
      for (const voice of this.voices) voice.stop();
      this.voices.clear();
    }
    if (this.voices.size > 10) return;
    scores[sound].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + index * .075;
      oscillator.type = sound === 'conflict' ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .91, start + .12);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(.045, start + .007);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      this.voices.add(oscillator);
      oscillator.onended = () => { this.voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start);
      oscillator.stop(start + .2);
    });
  }
  dispose() {
    this.mute();
    void this.context?.close().catch(() => {});
    this.context = undefined;
  }
}

import { notes } from './core.ts';

export class Chimes {
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  private voices = new Set<OscillatorNode>();
  private enabled = false;
  private disposed = false;

  async enable(): Promise<void> {
    if (this.disposed) return;
    this.context ??= new AudioContext();
    if (!this.master) {
      this.master = this.context.createGain();
      this.master.gain.value = .7;
      this.master.connect(this.context.destination);
    }
    await this.context.resume();
    if (!this.disposed) this.enabled = true;
  }
  mute(): void {
    this.enabled = false;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }
  strike(note: number): void {
    if (!this.enabled || !this.context || !this.master || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    // Two soft partials, a short attack, and a bounded tail keep chords clear.
    for (const [multiple, level] of [[1, .13], [2.002, .035]]) {
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = notes[note]!.hz * multiple!;
      envelope.gain.setValueAtTime(.0001, now);
      envelope.gain.exponentialRampToValueAtTime(level!, now + .008);
      envelope.gain.exponentialRampToValueAtTime(.0001, now + 1.5);
      oscillator.connect(envelope);
      envelope.connect(this.master);
      this.voices.add(oscillator);
      oscillator.onended = () => {
        this.voices.delete(oscillator);
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + 1.55);
    }
  }
  dispose(): void {
    this.disposed = true;
    this.mute();
    this.master?.disconnect();
    if (this.context) void this.context.close().catch(() => undefined);
  }
}

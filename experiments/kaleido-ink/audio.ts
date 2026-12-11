import type { Brush, Point } from './core.ts';
import { inks, RADIUS } from './core.ts';

/** A pentatonic register follows distance from center; motion opens the tone. */
export function toneFor(point: Point, brush: Brush, speed: number) {
  const radius = Math.min(1, Math.hypot(point.x, point.y) / RADIUS);
  const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19];
  const note = scale[Math.min(scale.length - 1, Math.floor(radius * scale.length))] ?? 0;
  const ink = Math.max(0, inks.findIndex((candidate) => candidate.color === brush.color));
  const energy = Math.min(1, Math.max(0, speed) / 1300);
  return {
    frequency: 110 * 2 ** ((note + ink * 2) / 12),
    cutoff: 650 + energy * 2400,
    gain: .025 + energy * .035,
    harmony: brush.mirror ? 1.5 : 2,
  };
}

/** One bounded voice, silent between gestures; no recording or microphone access. */
export class InkSound {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscillators: OscillatorNode[] = [];

  async enable(): Promise<void> {
    this.dispose();
    const context = new AudioContext();
    this.context = context;
    try {
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      const compressor = context.createDynamicsCompressor();
      gain.gain.value = 0;
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      compressor.threshold.value = -18;
      compressor.ratio.value = 4;
      filter.connect(gain).connect(compressor).connect(context.destination);
      this.gain = gain;
      this.filter = filter;
      this.oscillators = [0, 1].map((index) => {
        const oscillator = context.createOscillator();
        oscillator.type = index ? 'sine' : 'triangle';
        oscillator.connect(filter);
        oscillator.start();
        return oscillator;
      });
      await context.resume();
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  begin(point: Point, brush: Brush): void {
    const context = this.context;
    if (!context) return;
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    this.move(point, brush, 0);
  }

  move(point: Point, brush: Brush, speed: number): void {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    const tone = toneFor(point, brush, speed);
    const time = context.currentTime;
    this.oscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(tone.frequency * (index ? tone.harmony : 1), time, .035);
    });
    this.filter?.frequency.setTargetAtTime(tone.cutoff, time, .045);
    this.gain?.gain.setTargetAtTime(tone.gain, time, .025);
  }

  end(): void {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    this.gain?.gain.setTargetAtTime(0, context.currentTime, .065);
  }

  suspend(): void {
    const context = this.context;
    if (!context || context.state === 'closed') return;
    if (this.gain) this.gain.gain.value = 0;
    void context.suspend().catch(() => undefined);
  }

  dispose(): void {
    const context = this.context;
    this.context = null;
    this.gain = null;
    this.filter = null;
    for (const oscillator of this.oscillators) oscillator.stop();
    this.oscillators = [];
    if (context && context.state !== 'closed') void context.close().catch(() => undefined);
  }
}

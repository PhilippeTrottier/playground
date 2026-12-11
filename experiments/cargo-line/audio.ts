import type { Action, Game } from './core.ts';

export type SoundEvent = 'turn' | 'start' | 'pause' | 'restart' | 'load' | 'belt' | 'switch' | 'deliverA' | 'deliverB' | 'deliverC' | 'jam' | 'clear';

export function soundEvents(before: Game, after: Game, action: Action): SoundEvent[] {
  if (before === after) return [];
  if (action.type === 'turn') return ['turn'];
  if (action.type === 'reset' || action.type === 'revise') return ['restart'];
  if (action.type === 'start') return ['start'];
  if (action.type === 'pause') return ['pause'];
  const events: SoundEvent[] = [];
  if (after.transports.some((item) => item.outcome === 'load')) events.push('load');
  if (after.transports.some((item) => item.previous !== item.cell)) events.push('belt');
  if (Object.keys(after.visits).some((cell) => after.visits[Number(cell)] !== before.visits[Number(cell)])) events.push('switch');
  for (const cargo of ['A', 'B', 'C'] as const) {
    if (after.delivered[cargo] > before.delivered[cargo]) events.push(`deliver${cargo}`);
  }
  if (after.status === 'jammed') events.push('jam');
  if (after.status === 'won') events.push('clear');
  return events;
}

/** Local synthesis: a quiet motor, mechanical contacts, cargo notes and distinct outcomes. */
export class CargoAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private motor: { oscillator: OscillatorNode; gain: GainNode } | null = null;
  private muted = false;
  private voices = new Set<OscillatorNode>();

  activate(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : .55;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
  }

  mute(muted: boolean): void {
    this.muted = muted;
    const context = this.context;
    if (context && this.master) this.master.gain.setTargetAtTime(muted ? 0 : .55, context.currentTime, .015);
  }

  running(running: boolean): void {
    const context = this.context;
    if (!context || !this.master) return;
    if (running && !this.motor) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.value = 58;
      gain.gain.value = .025;
      oscillator.connect(gain).connect(this.master);
      oscillator.start();
      this.motor = { oscillator, gain };
    } else if (!running && this.motor) {
      this.motor.oscillator.stop();
      this.motor.oscillator.disconnect();
      this.motor.gain.disconnect();
      this.motor = null;
    }
  }

  private note(frequency: number, end: number, duration: number, volume: number, delay = 0, type: OscillatorType = 'sine'): void {
    const context = this.context;
    if (!context || !this.master || this.muted || this.voices.size >= 16) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(end, start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(gain).connect(this.master);
    this.voices.add(oscillator);
    oscillator.onended = () => {
      oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator);
    };
    oscillator.start(start);
    oscillator.stop(start + duration + .02);
  }

  play(events: readonly SoundEvent[], travelSeconds: number): void {
    for (const event of events) {
      switch (event) {
        case 'turn': this.note(320, 160, .075, .11, 0, 'triangle'); break;
        case 'restart': this.note(180, 300, .12, .08, 0, 'triangle'); break;
        case 'start': this.note(90, 180, .18, .09, 0, 'triangle'); break;
        case 'pause': this.note(180, 100, .1, .06); break;
        case 'load': this.note(130, 70, .11, .1, 0, 'triangle'); break;
        case 'belt': this.note(75, 55, .075, .045, 0, 'triangle'); break;
        case 'switch': this.note(480, 220, .045, .065, .03, 'triangle'); break;
        case 'deliverA': case 'deliverB': case 'deliverC': {
          const pitch = { deliverA: 523.25, deliverB: 659.25, deliverC: 783.99 }[event];
          this.note(pitch, pitch, .16, .09, travelSeconds * .82);
          this.note(pitch * 1.5, pitch * 1.5, .14, .045, travelSeconds * .82 + .06);
          break;
        }
        case 'jam':
          this.note(190, 55, .27, .12, travelSeconds * .85, 'sawtooth');
          break;
        case 'clear':
          [523.25, 659.25, 783.99, 1046.5].forEach((pitch, index) => this.note(pitch, pitch, .25, .08, travelSeconds + index * .09));
          break;
      }
    }
  }

  silence(): void {
    this.running(false);
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  dispose(): void {
    this.silence();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
    this.master = null;
  }
}

import { pads } from './core.ts';
import type { Point, Shot } from './core.ts';

export const flightSeconds = .14;
export const dissolveSeconds = .42;
export type Cue = 'select' | 'build' | 'upgrade' | 'sell' | 'launch' | 'pause' | 'resume' | 'speed' | 'restart' | 'view' | 'target' | 'reject' | 'clear' | 'win' | 'lose' | 'leak' | 'hit' | 'death' | 'ember' | 'tide' | 'prism';
export function projectileAt(shot: Shot, age: number): Point & { y: number; arrived: boolean } {
  const start = pads[shot.pad]!;
  const t = Math.max(0, Math.min(1, age / flightSeconds));
  return {
    x: start.x + (shot.target.x - start.x) * t,
    z: start.z + (shot.target.z - start.z) * t,
    y: 1.35 + (.55 - 1.35) * t + Math.sin(t * Math.PI) * (shot.kind === 'prism' ? .65 : .15),
    arrived: t === 1,
  };
}

export interface Note { hz: number; endHz?: number; at: number; duration: number; volume: number; shape: OscillatorType }
export function notesFor(cue: Cue, variant = 0): Note[] {
  const shift = 1 + (variant % 3 - 1) * .025;
  const note = (hz: number, duration = .1, volume = .12, endHz = hz): Note => ({ hz: hz * shift, endHz: endHz * shift, duration, volume, at: 0, shape: 'sine' });
  if (cue === 'ember') return [{ ...note(590, .07, .07, 270), shape: 'triangle' }];
  if (cue === 'tide') return [note(330, .12, .09, 660)];
  if (cue === 'prism') return [{ ...note(740, .16, .085, 370), shape: 'triangle' }];
  if (cue === 'hit') return [note(180, .045, .065, 90)];
  if (cue === 'death') return [note(880, .16, .09, 1320)];
  if (cue === 'leak' || cue === 'lose' || cue === 'reject') return [note(220, cue === 'lose' ? .5 : .18, .12, 90)];
  if (cue === 'select' || cue === 'view' || cue === 'target') return [note(cue === 'target' ? 660 : 520, .055, .065)];
  if (cue === 'pause') return [note(390, .1, .08, 260)];
  if (cue === 'speed') return [note(440, .075, .08), { ...note(880, .09, .08), at: .065 }];
  if (cue === 'sell') return [note(740, .13, .1, 370)];
  const sequence = cue === 'win' ? [523, 659, 784, 1046] : cue === 'upgrade' ? [523, 784, 1046] : cue === 'clear' ? [659, 784, 988] : cue === 'restart' ? [392, 523, 659] : cue === 'launch' || cue === 'resume' ? [392, 523] : [659, 880];
  return sequence.map((hz, index) => ({ ...note(hz, .19, .1), at: index * .075 }));
}

// One master bus, capped voices, and separate combat rate limits keep a busy
// final wave soft enough that outcomes and deliberate controls remain audible.
export class GardenAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices = new Set<OscillatorNode>();
  private last = new Map<Cue, number>();
  private combatAt = new Map<string, number>();
  private variation = 0;
  async enable(): Promise<boolean> {
    if (this.context) return this.context.state === 'running';
    const context = new AudioContext();
    this.context = context;
    try {
      this.master = context.createGain(); this.master.gain.value = .38;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -20; compressor.ratio.value = 5;
      this.master.connect(compressor); compressor.connect(context.destination);
      await context.resume(); return this.context === context && context.state === 'running';
    }
    catch { await this.disable(); return false; }
  }
  play(cue: Cue, delay = 0) {
    const context = this.context; const master = this.master;
    if (!context || !master || context.state !== 'running' || document.hidden) return;
    const at = context.currentTime + delay;
    const combat = ['ember', 'tide', 'prism', 'hit', 'death'].includes(cue);
    const channel = cue === 'hit' || cue === 'death' ? 'impact' : 'fire';
    if (combat && (at - (this.last.get(cue) ?? -1) < (cue === 'death' ? .12 : .085) || at - (this.combatAt.get(channel) ?? -1) < .04)) return;
    this.last.set(cue, at); if (combat) this.combatAt.set(channel, at);
    for (const note of notesFor(cue, this.variation++)) {
      if (this.voices.size >= 18) break;
      const oscillator = context.createOscillator(); const gain = context.createGain();
      oscillator.type = note.shape;
      oscillator.frequency.setValueAtTime(note.hz, at + note.at);
      oscillator.frequency.exponentialRampToValueAtTime(note.endHz ?? note.hz, at + note.at + note.duration);
      gain.gain.setValueAtTime(.0001, at + note.at);
      gain.gain.exponentialRampToValueAtTime(note.volume, at + note.at + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, at + note.at + note.duration);
      oscillator.connect(gain); gain.connect(master); this.voices.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
      oscillator.start(at + note.at); oscillator.stop(at + note.at + note.duration + .02);
    }
  }
  stop() { for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } } this.voices.clear(); this.last.clear(); this.combatAt.clear(); }
  async disable() { this.stop(); const context = this.context; this.context = null; this.master = null; await context?.close(); }
}

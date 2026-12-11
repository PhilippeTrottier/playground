import type { Action, Game } from './core.ts';

export interface Sound { frequency: number; end?: number; delay?: number; duration: number; volume: number; wave?: OscillatorType }
export type Cue = 'strike' | 'guard' | 'heal' | 'bomb' | 'hurt' | 'win' | 'clear' | 'loss' | 'pack' | 'leave' | 'enter' | 'reject';

// Short, bounded voices: metal/wood contact, glass, and a shared lantern motif.
export const sounds: Record<Cue, readonly Sound[]> = {
  strike: [{ frequency: 390, end: 95, duration: .11, volume: .11, wave: 'triangle' }, { frequency: 960, end: 280, delay: .15, duration: .07, volume: .055, wave: 'square' }],
  guard: [{ frequency: 180, end: 115, delay: .35, duration: .13, volume: .12, wave: 'triangle' }, { frequency: 680, end: 340, delay: .35, duration: .08, volume: .035 }],
  heal: [0, .08, .16].map((delay, i) => ({ frequency: [523, 659, 784][i]!, delay, duration: .16, volume: .07 })),
  bomb: [{ frequency: 620, end: 980, duration: .15, volume: .045 }, { frequency: 110, end: 35, delay: .22, duration: .22, volume: .16, wave: 'sawtooth' }],
  hurt: [{ frequency: 145, end: 65, delay: .4, duration: .13, volume: .08, wave: 'triangle' }],
  win: [523, 659, 784, 1047].map((frequency, i) => ({ frequency, delay: .28 + i * .1, duration: .24, volume: .055 })),
  clear: [{ frequency: 659, delay: .24, duration: .14, volume: .055 }, { frequency: 880, delay: .34, duration: .2, volume: .055 }],
  loss: [{ frequency: 220, end: 110, delay: .2, duration: .4, volume: .075 }],
  pack: [{ frequency: 420, end: 220, duration: .06, volume: .065, wave: 'triangle' }, { frequency: 760, delay: .06, duration: .05, volume: .025 }],
  leave: [{ frequency: 220, end: 150, duration: .08, volume: .04, wave: 'triangle' }],
  enter: [{ frequency: 392, duration: .1, volume: .045 }, { frequency: 523, delay: .08, duration: .16, volume: .04 }],
  reject: [{ frequency: 120, end: 95, duration: .09, volume: .045, wave: 'triangle' }],
};

export function actionCues(before: Game, after: Game, action: Action): Cue[] {
  if (before === after) return ['reject'];
  const cues: Cue[] = [];
  if (action.type === 'strike' || action.type === 'guard') cues.push(action.type);
  else if (action.type === 'use') cues.push(action.kind === 'tonic' ? 'heal' : 'bomb');
  else if (action.type === 'move' || action.type === 'take') cues.push('pack');
  else if (action.type === 'discard') cues.push('leave');
  if (after.hurt && after.turns !== before.turns) cues.push('hurt');
  if (after.phase === 'won') cues.push('win');
  else if (after.phase === 'lost') cues.push('loss');
  else if (after.phase === 'loot' && before.phase === 'combat') cues.push('clear');
  else if (after.room !== before.room || action.type === 'start') cues.push(after.phase === 'camp' ? 'heal' : 'enter');
  return cues;
}

export function createAudio() {
  let context: AudioContext | undefined;
  let muted = false;
  let disposed = false;
  const voices = new Set<OscillatorNode>();
  function silence() {
    for (const voice of voices) { voice.stop(); voice.disconnect(); }
    voices.clear();
  }
  function activate() {
    if (disposed || muted) return;
    try {
      context ??= new AudioContext();
      if (context.state === 'suspended') void context.resume().catch(() => undefined);
    } catch { /* Visible action feedback remains available without Web Audio. */ }
  }
  function play(cues: readonly Cue[]) {
    if (!context || muted || document.hidden || disposed) return;
    for (const cue of cues) for (const note of sounds[cue]) {
      if (voices.size >= 24) continue;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + (note.delay ?? 0);
      oscillator.type = note.wave ?? 'sine';
      oscillator.frequency.setValueAtTime(note.frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(note.end ?? note.frequency, start + note.duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(note.volume, start + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, start + note.duration);
      oscillator.connect(gain); gain.connect(context.destination);
      voices.add(oscillator);
      oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + note.duration + .01);
    }
  }
  function visibility() { if (document.hidden) silence(); }
  document.addEventListener('visibilitychange', visibility);
  return {
    activate, play, silence,
    mute(value: boolean) { muted = value; if (muted) silence(); },
    dispose() { disposed = true; silence(); document.removeEventListener('visibilitychange', visibility); if (context) void context.close().catch(() => undefined); },
  };
}

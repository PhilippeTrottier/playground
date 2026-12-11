import type { GameEvent } from './core.ts';

export interface Note { at: number; hz: number; end?: number; seconds: number; volume: number; wave?: OscillatorType }
/** One small mechanical vocabulary, shared by the live synth and audio verification. */
export function soundFor(type: string): Note[] {
  switch (type) {
    case 'step': return [{ at: 0, hz: 155, end: 90, seconds: .035, volume: .035, wave: 'triangle' }];
    case 'jump': return [{ at: 0, hz: 230, end: 660, seconds: .13, volume: .1, wave: 'triangle' }];
    case 'land': return [{ at: 0, hz: 180, end: 65, seconds: .07, volume: .1, wave: 'triangle' }];
    case 'reverse': return [0, 1, 2].map((i) => ({ at: i * .045, hz: 430 - i * 85, seconds: .05, volume: .07, wave: 'square' }));
    case 'cog': return [740, 1110].map((hz, i) => ({ at: i * .07, hz, seconds: .2, volume: .09 }));
    case 'stamp': return [880, 1320, 1760].map((hz, i) => ({ at: i * .05, hz, seconds: .17, volume: .065 }));
    case 'checkpoint': return [440, 660, 880].map((hz, i) => ({ at: i * .08, hz, seconds: .2, volume: .07 }));
    case 'fall': return [{ at: 0, hz: 440, end: 80, seconds: .2, volume: .08, wave: 'triangle' }];
    case 'retry': return [{ at: .18, hz: 220, end: 440, seconds: .15, volume: .07 }];
    case 'locked': return [{ at: 0, hz: 135, seconds: .08, volume: .05, wave: 'triangle' }];
    case 'start': return [330, 495].map((hz, i) => ({ at: i * .08, hz, seconds: .13, volume: .08 }));
    case 'clear': return [523, 659, 784, 1047].map((hz, i) => ({ at: i * .09, hz, seconds: .3, volume: .09 }));
    default: return [];
  }
}
export function synthesize(context: BaseAudioContext, destination: AudioNode, notes: Note[], start = context.currentTime) {
  return notes.map((note) => {
    const oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = note.wave ?? 'sine';
    oscillator.frequency.setValueAtTime(note.hz, start + note.at);
    if (note.end) oscillator.frequency.exponentialRampToValueAtTime(note.end, start + note.at + note.seconds);
    gain.gain.setValueAtTime(0, start + note.at);
    gain.gain.linearRampToValueAtTime(note.volume, start + note.at + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, start + note.at + note.seconds);
    oscillator.connect(gain); gain.connect(destination); oscillator.start(start + note.at); oscillator.stop(start + note.at + note.seconds + .01);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    return oscillator;
  });
}
export function createAudio() {
  let context: AudioContext | undefined;
  let muted = false;
  let suspended = false;
  let voices: OscillatorNode[] = [];
  let last = 0;
  const counts: Record<string, number> = {};
  function silence() { voices.forEach((voice) => { try { voice.stop(); } catch { /* Already ended. */ } }); voices = []; }
  return {
    activate() {
      try { context ??= new AudioContext(); if (!suspended && !muted) void context.resume().catch(() => {}); } catch { /* Visual feedback remains available. */ }
    },
    mute(value: boolean) { muted = value; if (value) silence(); },
    pause(value: boolean) {
      suspended = value;
      if (value) { silence(); if (context) void context.suspend().catch(() => {}); }
      else if (context && !muted) void context.resume().catch(() => {});
    },
    consume(events: GameEvent[]) {
      if (events.length && events[events.length - 1]!.id < last) last = 0;
      for (const event of events) {
        if (event.id <= last) continue;
        last = event.id;
        const notes = soundFor(event.type);
        if (!notes.length) continue;
        if (context && !muted && !suspended) {
          counts[event.type] = (counts[event.type] ?? 0) + 1;
          if (voices.length > 24) { silence(); }
          const added = synthesize(context, context.destination, notes);
          voices.push(...added);
          added.forEach((voice) => voice.addEventListener('ended', () => { voices = voices.filter((item) => item !== voice); }));
        }
      }
    },
    counts,
    reset() { last = 0; silence(); },
    dispose() { silence(); if (context) void context.close().catch(() => {}); },
  };
}

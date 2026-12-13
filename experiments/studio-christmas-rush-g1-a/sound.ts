import type { Cue, Game } from './core.ts';

// The bell and the plucked strings share the notes of each two-bar phrase.
const melody = [
  [76, 79, 81, 79, 76, 72, 74, 76],
  [74, 71, 67, 71, 74, 79, 78, 74],
  [72, 76, 79, 83, 81, 76, 72, 69],
  [77, 79, 77, 76, 74, 71, 67, 71],
  [72, 76, 79, 84, 83, 79, 76, 79],
  [81, 77, 72, 77, 81, 84, 83, 81],
  [79, 76, 72, 76, 74, 71, 67, 74],
  [76, 72, 67, 64, 67, 72, 76, 79],
];
const roots = [48, 43, 45, 41, 48, 41, 43, 48];
const major = [0, 2, 4, 7, 9, 12, 14, 16];
type Sound = Cue | 'tap' | 'pause' | 'play';
export function music() {
  let ctx: AudioContext | undefined;
  let sink: GainNode | undefined;
  let filter: BiquadFilterNode | undefined;
  let muted = false, beat = -1, pick = 0;
  const times = new Map<string, number>();
  function unlock() {
    if (!window.AudioContext || muted) return;
    if (!ctx) {
      ctx = new AudioContext();
      sink = ctx.createGain();
      sink.gain.value = .61;
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 6400;
      sink.connect(filter).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => { });
  }
  function tone(midi: number, volume: number, duration: number, delay = 0, type: OscillatorType = 'sine', fall = 0) {
    if (!ctx || !sink || muted || ctx.state !== 'running') return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), envelope = ctx.createGain();
    const hz = 440 * 2 ** ((midi - 69) / 12);
    osc.frequency.setValueAtTime(hz, start);
    if (fall) osc.frequency.exponentialRampToValueAtTime(hz * 2 ** (fall / 12), start + duration);
    osc.type = type;
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + Math.min(.015, duration * .08));
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    osc.connect(envelope).connect(sink);
    osc.start(start); osc.stop(start + duration + .015);
  }
  function chime(note: number, volume: number, delay = 0) {
    tone(note, volume, .6, delay);
    tone(note + 12, volume * .35, .31, delay);
    tone(note + 19.1, volume * .14, .16, delay);
  }
  function sequence(keys: number[], gap: number, volume: number) {
    keys.forEach((k, i) => chime(k, volume, i * gap));
  }
  function sustain(midi: number) {
    if (!ctx || !sink || muted || ctx.state !== 'running') return;
    const start = ctx.currentTime;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    env.gain.setValueAtTime(.0001, start);
    env.gain.linearRampToValueAtTime(.031, start + .23);
    env.gain.linearRampToValueAtTime(.024, start + .71);
    env.gain.exponentialRampToValueAtTime(.0001, start + 1.13);
    osc.connect(env).connect(sink);
    osc.start(start); osc.stop(start + 1.16);
  }
  function tick(g: Game) {
    const next = Math.floor(g.ticks / 15);
    if (beat === next) return;
    beat = next;
    const bar = Math.floor(beat / 8) % 8, at = beat % 8, base = roots[bar]!;
    if (at % 4 === 0) {
      tone(base - 12, .16, .98, 0, 'triangle');
      sustain(base + 12); sustain(base + 19);
      sustain(base + (base === 45 ? 15 : 16));
    }
    if (at % 4 === 2) {
      tone(base + 7, .058, .37, 0, 'triangle');
      tone(base + 12, .054, .32, 0, 'triangle');
    }
    if (at % 2 === 0 || g.foes.length > 23 || g.ticks > 49500) {
      const note = melody[bar]![at]!;
      if (Math.floor(beat / 64) % 2 === 0) chime(note, at % 2 === 0 ? .057 : .032);
      else tone(note - 12, .065, .63, 0, 'triangle');
    }
    if (g.foes.length > 25 || g.hp < 3) {
      tone(at % 4 === 0 ? 49 : 39, .093, .18, 0, 'sine', -18);
      if (at % 2) tone(105, .012, .052, .12, 'triangle', -5);
    }
  }
  function cue(c: Sound) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const gap = c === 'bell' ? .052 : c === 'hit' ? .06 : c === 'pop' ? .11 : c === 'catch' ? .18 : .081;
    if (now - (times.get(c) ?? -1) < gap) return;
    times.set(c, now);
    switch (c) {
      case 'warn': sequence([55, 54, 53], .14, .085); break;
      case 'seal': tone(47, .18, .32, 0, 'triangle', -18); tone(74, .055, .1, .02, 'triangle', -13); break;
      case 'step': tone(57, .032, .073, 0, 'triangle', -20); break;
      case 'cast': tone(70, .026, .122, 0, 'triangle', 9); tone(86, .011, .071, .017, 'sine', 13); break;
      case 'catch': tone(74, .017, .12, 0, 'sine', -7); break;
      case 'pop': tone(60, .074, .14, 0, 'triangle', -19); tone(85, .027, .086, .032, 'triangle', -15); break;
      case 'hit': tone(76, .042, .072, 0, 'triangle', -21); break;
      case 'bell':
        if (now - (times.get('combo') ?? -2) > .67) pick = 0;
        times.set('combo', now);
        chime(79 + major[pick++ % major.length]!, .064);
        break;
      case 'hurt': tone(53, .16, .29, 0, 'triangle', -13); tone(45, .092, .42, .05, 'sawtooth', -10); break;
      case 'rush': tone(51, .056, .53, 0, 'triangle', 12); break;
      case 'gift': sequence([83, 86, 88, 91], .09, .054); break;
      case 'level': sequence([72, 76, 79, 84, 88], .075, .103); break;
      case 'buy': sequence([79, 84, 91], .061, .07); break;
      case 'tap': tone(78, .067, .13, 0, 'triangle', -11); break;
      case 'pause': sequence([72, 67], .071, .077); break;
      case 'play': sequence([60, 67, 72], .079, .086); break;
      case 'lose': sequence([76, 74, 71, 67, 60], .24, .122); tone(41, .17, 2, .5, 'triangle', -3); break;
      case 'win': sequence([72, 76, 79, 84, 79, 81, 83, 86, 88, 91, 96], .137, .125); tone(48, .17, 2, 1, 'triangle'); break;
    }
  }
  function quiet(pause: boolean) {
    if (filter && ctx) filter.frequency.setTargetAtTime(pause ? 780 : 6400, ctx.currentTime, .05);
  }
  function mute(value: boolean) {
    muted = value;
    if (!muted) unlock();
    if (ctx && sink) sink.gain.setTargetAtTime(muted ? 0 : .61, ctx.currentTime, .01);
  }
  function close() { if (ctx) void ctx.close().catch(() => { }); }
  return { tick, cue, unlock, quiet, mute, close };
}

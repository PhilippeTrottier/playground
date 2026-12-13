export type Cue = 'cat' | 'lift' | 'cross' | 'erase' | 'undo' | 'redo' | 'reject' | 'win' | 'chapter' | 'clue' | 'reset' | 'open'
  | 'try' | 'keep' | 'rewind';

export function makeAudio() {
  let audio: AudioContext | undefined;
  let master: GainNode | undefined;
  let last = -1;
  let step = 0;
  const voices = new Set<OscillatorNode>();

  function stop() {
    for (const note of voices) note.stop();
    voices.clear();
  }

  function play(cue: Cue) {
    try {
      const ctx = audio ??= new AudioContext();
      if (!master) {
        master = ctx.createGain();
        master.gain.value = .15;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const now = ctx.currentTime;
      if (cue === 'cross' && now - last < .048) return;
      last = now;
      const pitch = [1, 1.125, 1.25, 1.5, 1.25][step++ % 5]!;
      function pluck(hz: number, length: number, end = hz, delay = 0, volume = .5, type: OscillatorType = 'sine') {
        if (voices.size >= 16) {
          const oldest = voices.values().next().value!;
          oldest.stop();
          voices.delete(oldest);
        }
        const t = now + delay;
        const note = ctx.createOscillator();
        const gain = ctx.createGain();
        note.type = type;
        note.frequency.setValueAtTime(hz, t);
        note.frequency.exponentialRampToValueAtTime(end, t + length);
        gain.gain.setValueAtTime(.0001, t);
        gain.gain.linearRampToValueAtTime(volume, t + .009);
        gain.gain.exponentialRampToValueAtTime(.0001, t + length);
        note.connect(gain).connect(master!);
        voices.add(note);
        note.onended = () => { voices.delete(note); note.disconnect(); gain.disconnect(); };
        note.start(t);
        note.stop(t + length + .01);
      }
      switch (cue) {
        case 'cat':
          pluck(246 * pitch, .27, 392 * pitch, 0, .52, 'triangle');
          pluck(580 * pitch, .32, 340 * pitch, .062, .28);
          pluck(146 * pitch, .19, 117 * pitch, .025, .27);
          break;
        case 'lift': pluck(430, .19, 190); break;
        case 'cross': pluck(700 * pitch, .064, 220, 0, .38, 'triangle'); break;
        case 'erase': pluck(360, .08, 520); break;
        case 'undo': pluck(430, .15, 220, 0, .34, 'triangle'); break;
        case 'redo': pluck(220, .15, 430, 0, .34, 'triangle'); break;
        case 'reject': pluck(155, .22, 116, 0, .55, 'triangle'); pluck(138, .18, 105, .07); break;
        case 'clue': pluck(740, .4); pluck(988, .5, 988, .085, .24); break;
        case 'try': pluck(330, .22, 370); pluck(494, .32, 494, .06, .34); break;
        case 'keep': pluck(494, .25); pluck(659, .38, 659, .06, .32); break;
        case 'rewind':
          [494, 440, 370, 330].forEach((hz, i) => pluck(hz, .21, hz * .94, i * .045, .35, 'triangle'));
          break;
        case 'reset': stop(); pluck(645, .26, 155); break;
        case 'open': pluck(360, .16, 480); break;
        case 'win':
        case 'chapter': {
          const melody = cue === 'win' ? [392, 494, 587, 784] : [392, 494, 587, 784, 659, 880, 988, 1175];
          melody.forEach((f, i) => { pluck(f, .65, f, .112 * i); pluck(f / 2, .72, f / 2, .112 * i, .29, 'triangle'); });
        }
      }
    } catch { /* Visual feedback remains available without Web Audio. */ }
  }
  return { play, stop, dispose() { stop(); void audio?.close().catch(() => undefined); audio = undefined; master = undefined; } };
}

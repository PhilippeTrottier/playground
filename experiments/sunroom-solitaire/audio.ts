import type { Action, Game } from './core.ts';

export type SoundEvent = 'pickup' | 'play' | 'draw' | 'undo' | 'reject' | 'restart' | 'won' | 'stuck';
export function actionSounds(before: Game, after: Game, action: Action): SoundEvent[] {
  if (before === after) return ['reject'];
  const events: SoundEvent[] = [action.type];
  if (after.status !== 'playing' && before.status !== after.status) events.push(after.status);
  return events;
}

const pitches: Record<SoundEvent, number[]> = {
  pickup: [460], play: [520, 680], draw: [330, 440], undo: [440, 330],
  reject: [150, 130], restart: [330, 440, 550], won: [523, 659, 784, 1047], stuck: [330, 294, 262],
};

export function createSound() {
  let context: AudioContext | undefined;
  let enabled = false;
  const voices = new Set<OscillatorNode>();
  function stop() {
    for (const voice of voices) { try { voice.stop(); } catch { /* Already ended. */ } }
    voices.clear();
  }
  function play(event: SoundEvent, chain = 0) {
    if (!enabled || !context || document.hidden) return;
    void context.resume().catch(() => undefined);
    if (voices.size + pitches[event].length > 12) stop();
    const ctx = context;
    const now = ctx.currentTime;
    pitches[event].forEach((pitch, index) => {
      const voice = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + index * (event === 'won' || event === 'stuck' ? .10 : .035);
      const frequency = pitch * (event === 'play' ? 2 ** (Math.min(chain, 12) / 24) : 1);
      voice.type = event === 'reject' ? 'sine' : 'triangle';
      voice.frequency.setValueAtTime(frequency, start);
      voice.frequency.exponentialRampToValueAtTime(frequency * (event === 'pickup' ? 1.5 : .75), start + .10);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(event === 'won' ? .11 : .075, start + .005);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .17);
      voice.connect(gain); gain.connect(ctx.destination);
      voices.add(voice);
      voice.onended = () => { voices.delete(voice); voice.disconnect(); gain.disconnect(); };
      voice.start(start); voice.stop(start + .18);
    });
  }
  return {
    async enable() {
      context ??= new AudioContext();
      await context.resume();
      enabled = true;
    },
    mute() { enabled = false; stop(); },
    stop,
    play,
    dispose() { enabled = false; stop(); void context?.close().catch(() => undefined); },
  };
}

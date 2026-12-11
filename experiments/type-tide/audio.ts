import type { Motion } from './core.ts';

export interface TypeAudio {
  enable(value: boolean): Promise<boolean>;
  active(value: boolean): void;
  pluck(index: number, energy: number, motion: Motion, pan: number): void;
  dispose(): void;
}

// One short, pentatonic voice for each visible crest. No audio context exists before opt-in.
export function createTypeAudio(): TypeAudio {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let enabled = false;
  let active = false;
  let disposed = false;
  let lastNote = -10;
  const voices = new Set<OscillatorNode>();
  const notes = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  function silence() {
    for (const voice of voices) { try { voice.stop(); } catch { /* Already stopped. */ } }
    voices.clear();
  }
  function synchronize() {
    if (!context || disposed) return;
    if (!enabled || !active) {
      silence();
      void context.suspend().catch(() => undefined);
    } else {
      void context.resume().catch(() => undefined);
    }
  }
  return {
    async enable(value) {
      enabled = value;
      if (disposed) return false;
      if (!value) { synchronize(); return false; }
      try {
        context ??= new AudioContext();
        if (!master) {
          master = context.createGain();
          master.gain.value = .55;
          master.connect(context.destination);
        }
        await context.resume();
        if (disposed) return false;
        synchronize();
        return true;
      } catch { enabled = false; return false; }
    },
    active(value) { active = value; synchronize(); },
    pluck(index, energy, motion, pan) {
      if (!enabled || !active || disposed || !context || !master) return;
      const now = context.currentTime;
      if (now - lastNote < .075 || voices.size >= 6 || energy <= 0) return;
      lastNote = now;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const panner = context.createStereoPanner();
      const filter = context.createBiquadFilter();
      oscillator.type = motion === 'twist' ? 'sine' : 'triangle';
      const semitone = notes[index % notes.length]!;
      oscillator.frequency.setValueAtTime(220 * 2 ** (semitone / 12), now);
      oscillator.frequency.exponentialRampToValueAtTime(220 * 2 ** (semitone / 12) * .997, now + .3);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(motion === 'bounce' ? 2300 : 1500, now);
      filter.frequency.exponentialRampToValueAtTime(500, now + .38);
      panner.pan.value = Math.max(-.75, Math.min(.75, pan));
      const level = .045 + Math.min(100, energy) / 100 * .065;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(level, now + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .48);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(master);
      voices.add(oscillator);
      oscillator.onended = () => {
        voices.delete(oscillator);
        oscillator.disconnect();
        filter.disconnect();
        gain.disconnect();
        panner.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + .5);
    },
    dispose() {
      disposed = true;
      silence();
      master?.disconnect();
      if (context) void context.close().catch(() => undefined);
    },
  };
}

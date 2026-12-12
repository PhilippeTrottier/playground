import type { Cue } from './core.ts';

const motifs: Record<Cue, number[]> = {
  select: [540], pencil: [960], ink: [440, 660], erase: [300],
  pin: [660, 990], unpin: [990, 660],
  blocked: [185, 165], unit: [440, 554, 660], undo: [495, 370],
  page: [330, 440, 495], win: [330, 440, 554, 660, 880, 1109], check: [660, 880],
};

// The short filtered noise is the pencil. Longer tones ring out like struck ceramic.
export class Sounds {
  private context?: AudioContext;
  private voices = new Set<OscillatorNode | AudioBufferSourceNode>();

  stop() {
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }

  dispose() {
    this.stop();
    void this.context?.close().catch(() => undefined);
  }

  play(cue: Cue) {
    try {
      const ctx = this.context ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const t = ctx.currentTime;
      const sound = (source: OscillatorNode | AudioBufferSourceNode, start: number, duration: number, volume: number) => {
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + .006);
        gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
        source.connect(gain).connect(ctx.destination);
        if (this.voices.size >= 16) {
          const oldest = this.voices.values().next().value;
          if (oldest) {
            oldest.stop();
            this.voices.delete(oldest);
          }
        }
        this.voices.add(source);
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          this.voices.delete(source);
        };
        source.start(start);
        source.stop(start + duration);
      };
      const lasting = ['unit', 'win', 'page', 'check'].includes(cue);
      const quiet = ['select', 'pencil', 'erase', 'pin', 'unpin'].includes(cue);
      motifs[cue].forEach((note, k) => {
        const tone = ctx.createOscillator();
        tone.type = cue === 'blocked' ? 'triangle' : 'sine';
        tone.frequency.value = note * (quiet ? .96 + Math.random() * .08 : 1);
        const volume = quiet ? .026 : cue === 'blocked' ? .036 : .066;
        sound(tone, t + k * (lasting ? .11 : .042), quiet ? .055 : lasting ? .62 : .185, volume);
      });
      if (['ink', 'pencil', 'erase', 'page'].includes(cue)) {
        const noise = ctx.createBufferSource();
        const duration = cue === 'page' ? .32 : cue === 'erase' ? .2 : .11;
        const sample = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
        const data = sample.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) {
          last = last * .7 + (Math.random() * 2 - 1) * .3;
          data[i] = last * (.65 + .35 * Math.sin(i / ctx.sampleRate * 138));
        }
        noise.buffer = sample;
        sound(noise, t, duration, .14);
      }
    } catch {
      // An unavailable audio device shouldn't stop play.
    }
  }
}

export type Cue = 'lift' | 'land' | 'light' | 'well' | 'wind' | 'break' | 'shutter' | 'finish' |
  'moon' | 'undo' | 'blocked' | 'reset' | 'choose' | 'open';

// Short envelopes keep neighbouring actions distinct. No audio is created on mount.
export class Chimes {
  private context: AudioContext | undefined;
  private voices: OscillatorNode[] = [];
  private step = 0;

  enable() {
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch { /* All cues have a visual counterpart. */ }
  }

  hush() {
    for (const voice of this.voices) voice.stop();
    this.voices = [];
  }

  dispose() {
    this.hush();
    void this.context?.close().catch(() => {});
    this.context = undefined;
  }

  play(cue: Cue, who = 0, chapter = 0) {
    const ctx = this.context;
    if (!ctx || ctx.state === 'closed' || document.hidden) return;
    const base = [392, 523.25, 659.25][who]!;
    const note = (pitch: number, end: number, length: number, volume: number, delay = 0, tone: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const time = ctx.currentTime + delay;
      osc.type = tone;
      osc.frequency.setValueAtTime(pitch, time);
      osc.frequency.exponentialRampToValueAtTime(end, time + length);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(volume, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
      osc.connect(gain).connect(ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        this.voices = this.voices.filter(v => v !== osc);
      };
      if (this.voices.length >= 20) this.voices.shift()?.stop();
      this.voices.push(osc);
      osc.start(time);
      osc.stop(time + length);
    };
    switch (cue) {
      case 'lift': note(base * (.64 + (++this.step % 3) * .03), base * 1.75, .17, .037); break;
      case 'land': note(base * .77, base * .5, .13, .045, 0, 'triangle'); break;
      case 'light': case 'finish': case 'moon': {
        const melody = cue === 'light' ? [1, 1.5] : cue === 'finish' ? [1, 1.25, 1.5, 2] : [1, 1.5, 1.25, 2, 1.88, 1.5, 2, 2.5];
        const tonic = cue === 'light' ? base : [392, 349.23, 440, 329.63, 369.99, 493.88][chapter % 6]!;
        melody.forEach((ratio, i) => {
          note(tonic * ratio, tonic * ratio, .75, .072, i * .104);
          note((2 * tonic + 1) * ratio, 2 * tonic * ratio, .48, .025, i * .104);
        });
        break;
      }
      case 'choose': note(base, base, .25, .07); break;
      case 'blocked': note(166, 93, .21, .069, 0, 'triangle'); break;
      case 'reset': note(659, 392, .33, .056); note(294, 392, .32, .05, .08); break;
      case 'undo': note(base * 1.4, base * .53, .29, .055); break;
      case 'shutter': note(305, 293, .105, .04, 0, 'triangle'); note(367, 349, .07, .03, .04); break;
      case 'break': [0,.036,.08].forEach((d,i) => note(930 - i*150, 170, .113, .077, d, 'triangle')); break;
      case 'well': note(197, 1175, .28, .047); note(1568, 392, .24, .036, .08); break;
      case 'wind': note(587, 882, .205, .044); break;
      case 'open': note(494, 494, .23, .042); note(659, 659, .23, .034, .055); break;
    }
  }
}

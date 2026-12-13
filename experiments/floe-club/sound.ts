import type { Score } from './core.ts';
import { outcome } from './results.ts';

export type Cue = 'aim' | 'bend' | 'drive' | 'slide' | 'brush' | 'rock' | 'hit' | 'snow' | 'out' | 'blocked' | 'point' | 'miss' | 'restart';
const notes: Record<Cue, number[]> = {
  aim: [680], bend: [390, 493], drive: [247, 330], slide: [210, 315],
  brush: [584], rock: [900, 1390], hit: [390, 655], snow: [175],
  out: [270, 164], blocked: [150, 126], point: [440, 554, 659], miss: [370, 294],
  restart: [330, 392, 494],
};

export class Sound {
  private ctx: AudioContext | null = null;
  private noise?: AudioBuffer;
  private last = new Map<Cue, number>();
  private voices = new Set<AudioScheduledSourceNode>();
  private ice: { noise: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private muted = false;

  setMuted(value: boolean) { this.muted = value; }

  activate() {
    if (this.muted) return;
    try {
      const c = this.ctx ??= new AudioContext();
      if (c.state === 'suspended') void c.resume().catch(() => {});
      if (!this.noise) {
        this.noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
    } catch { this.ctx = null; }
  }

  glide(speed: number) {
    const c = this.ctx;
    if (!c || !this.noise || this.muted) return;
    if (speed <= .5) {
      if (this.ice) {
        this.ice.gain.gain.setTargetAtTime(0, c.currentTime, .022);
        this.ice.noise.stop(c.currentTime + .12);
        this.ice = null;
      }
      return;
    }
    if (!this.ice) {
      const noise = c.createBufferSource();
      noise.buffer = this.noise;
      noise.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .52;
      const gain = c.createGain();
      gain.gain.value = 0;
      noise.connect(filter).connect(gain).connect(c.destination);
      noise.start();
      this.ice = { noise, gain, filter };
    }
    const weight = Math.min(1, speed / 95);
    this.ice.filter.frequency.setTargetAtTime(330 + weight * 770, c.currentTime, .08);
    this.ice.gain.gain.setTargetAtTime(.047 * weight, c.currentTime, .08);
  }

  hush() {
    this.ice?.noise.stop();
    this.ice = null;
    for (const source of this.voices) source.stop();
    this.voices.clear();
  }

  close() {
    this.hush();
    if (this.ctx) void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.last.clear();
  }

  finish(score: Score, cup: boolean) {
    const c = this.ctx;
    if (this.muted || !c) return;
    this.hush();
    const now = c.currentTime;
    const play = (hz: number, delay: number, length: number, level: number, tone: OscillatorType) => {
      const start = now + delay;
      const source = c.createOscillator();
      const gain = c.createGain();
      source.type = tone;
      source.frequency.value = hz;
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(level, start + .016);
      gain.gain.exponentialRampToValueAtTime(.0001, start + length);
      source.connect(gain).connect(c.destination);
      this.schedule(source, start, length);
    };
    // A quick ice chime per scoring stone, then the two teams answer in different registers.
    const count = cup ? 0 : score[0] + score[1];
    for (let i = 0; i < count; i++) play(740 + 90 * i, i * .095, .34, .07, 'sine');
    const phrase = {
      win: cup ? [392, 494, 587, 784, 659, 784, 988, 1175] : [494, 587, 784],
      loss: cup ? [587, 494, 440, 370, 294, 370, 330, 247] : [494, 370, 294],
      tie: cup ? [392, 523, 659, 523, 440, 587, 740, 587] : [392, 523, 392, 523],
    }[outcome(score)];
    const beat = cup ? .16 : .125;
    const start = count * .095;
    phrase.forEach((hz, i) => {
      const last = i === phrase.length - 1;
      const at = start + i * beat;
      play(hz, at, last ? 1.1 : .53, .11, 'sine');
      if (!i || last || (cup && i === 4)) play(hz / 2, at, last ? 1.3 : .76, .075, 'triangle');
    });
  }

  private schedule(source: AudioScheduledSourceNode, start: number, duration: number) {
    this.voices.add(source);
    source.onended = () => this.voices.delete(source);
    source.start(start);
    source.stop(start + duration + .01);
  }

  cue(kind: Cue, intensity = 1) {
    const c = this.ctx;
    if (this.muted || !c || this.voices.size >= 12) return;
    const now = c.currentTime;
    if (now - (this.last.get(kind) ?? -1) < (kind === 'brush' ? .23 : kind === 'aim' ? .12 : .055)) return;
    this.last.set(kind, now);
    const gravel = ['brush', 'slide', 'hit', 'snow', 'out'].includes(kind);
    const melody = ['point', 'restart', 'miss'].includes(kind);
    const duration = melody ? .34 : kind === 'aim' ? .045 : kind === 'slide' ? .37 : kind === 'brush' ? .32 : .14;
    notes[kind].forEach((hz, i) => {
      const start = now + i * (melody ? .115 : .043);
      const gain = c.createGain();
      const volume = (kind === 'aim' ? .023 : kind === 'brush' ? .092 : .105) * (.4 + intensity * .6);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + (kind === 'brush' ? .053 : .009));
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      gain.connect(c.destination);
      let source;
      if (gravel && i === 0 && this.noise) {
        source = c.createBufferSource();
        source.buffer = this.noise;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = kind === 'brush' ? 1550 + Math.random() * 850 : kind === 'hit' ? 1250 : 760;
        source.connect(filter).connect(gain);
      } else {
        source = c.createOscillator();
        source.type = kind === 'blocked' ? 'triangle' : 'sine';
        source.frequency.setValueAtTime(hz, start);
        source.frequency.exponentialRampToValueAtTime(hz * (melody ? 1 : kind === 'rock' ? 1.27 : .83), start + duration);
        source.connect(gain);
      }
      this.schedule(source, start, duration);
    });
  }
}

import type { Battle } from './battle.ts';
import { random } from './board.ts';
import type { Cue } from './effects.ts';

type Gesture = 'start' | 'pick' | 'reset' | 'reject' | 'resume' | 'select' | 'undo';
type Node = OscillatorNode | AudioBufferSourceNode;
const notes = [1, 1.125, 1.26, 1.5, 1.682, 2];
const chords = [
  [147, 220, 294, 370], [123, 185, 247, 294], [98, 147, 196, 247],
  [110, 165, 220, 277], [165, 247, 330, 392], [92, 139, 185, 233],
];
const sections = [
  [0, 1, 2, 3, 0, 4, 3, 0],
  [2, 3, 1, 1, 4, 2, 0, 3],
  [1, 2, 4, 5, 1, 3, 4, 5],
];
// Chord steps, with -1 as a rest and 4–7 one octave up.
const celesta = [
  [2, -1, 3, 4, 5, -1, 3, -1],
  [3, -1, 2, -1, 1, 2, 3, -1],
  [5, -1, 3, -1, 4, -1, 2, 3],
  [1, -1, -1, 3, 2, -1, -1, -1],
];

// A small celesta and filtered powder noise. All voices use the audio clock and share a limiter.
export class Sound {
  private context: AudioContext | null = null;
  private mix: GainNode | null = null;
  private powder: AudioBuffer | null = null;
  private voices = new Set<Node>();
  private last = new Map<string, number>();
  private rng = random(7429);
  private beat = 0;
  private wave = 0;
  private next = 0;
  private skate: { source: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  enabled = true;
  music = true;
  unavailable = false;
  private paused = false;

  unlock() {
    if (this.unavailable || !this.enabled || this.paused) return;
    try {
      if (!this.context) {
        const ctx = this.context = new AudioContext();
        const gain = this.mix = ctx.createGain();
        const limiter = ctx.createDynamicsCompressor();
        gain.gain.value = .58;
        limiter.threshold.value = -16;
        limiter.ratio.value = 6;
        limiter.attack.value = .004;
        limiter.release.value = .156;
        gain.connect(limiter).connect(ctx.destination);
        const buffer = this.powder = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const channel = buffer.getChannelData(0);
        for (let i = 0; i < channel.length; i++) channel[i] = this.rng() * 2 - 1;
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => { this.unavailable = true; });
    } catch {
      this.unavailable = true;
      this.dispose();
    }
  }

  private ready() {
    return this.enabled && !this.paused && !this.unavailable && this.context && this.mix;
  }

  private allow(key: string, gap: number) {
    const t = this.context!.currentTime;
    const before = this.last.get(key) ?? -1;
    if (t - before < gap) return false;
    this.last.set(key, t);
    return true;
  }

  private envelope(source: Node, start: number, duration: number, volume: number, filter?: BiquadFilterNode) {
    const ctx = this.context!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.00001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .009);
    gain.gain.exponentialRampToValueAtTime(.00001, start + duration);
    if (filter) source.connect(filter).connect(gain);
    else source.connect(gain);
    gain.connect(this.mix!);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
    };
    source.start(start);
    source.stop(start + duration + .022);
  }

  private note(hz: number, seconds: number, volume: number, delay = 0,
    wave: OscillatorType = 'sine', finish = hz) {
    if (this.voices.size >= 40) return;
    const ctx = this.context!;
    const start = ctx.currentTime + delay;
    const sound = ctx.createOscillator();
    sound.type = wave;
    sound.frequency.setValueAtTime(hz, start);
    if (finish !== hz) sound.frequency.exponentialRampToValueAtTime(finish, start + seconds * .72);
    this.envelope(sound, start, seconds, volume);
  }

  private hush(hz: number, duration: number, volume: number, delay = 0) {
    if (this.voices.size >= 40) return;
    const ctx = this.context!;
    const source = ctx.createBufferSource();
    source.buffer = this.powder;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = .73;
    this.envelope(source, ctx.currentTime + delay, duration, volume, filter);
  }

  private bell(hz: number, gain = .14, delay = 0, duration = .761) {
    this.note(hz, duration, gain, delay);
    this.note(hz * 2.013, duration * .7, gain * .37, delay);
    this.note(hz * 3.92, duration * .36, gain * .108, delay);
  }

  private melody(seq: number[], gap = .122, gain = .139) {
    seq.forEach((n, i) => this.bell(n, gain, i * gap));
  }

  ui(action: Gesture) {
    if (!this.ready()) return;
    switch (action) {
      case 'start': this.melody([294, 440, 587, 740], .083); break;
      case 'undo': this.melody([659, 440, 330], .061, .102); break;
      case 'pick': this.melody([494, 740, 988], .091); break;
      case 'reset': this.melody([740, 494, 370, 440]); break;
      case 'reject': this.note(223, .26, .172, 0, 'triangle', 91); break;
      case 'resume': this.melody([440, 587], .069); break;

      case 'select': this.note(573, .135, .124, 0, 'sine', 856); break;
    }
  }

  play(cue: Cue) {
    if (!this.ready()) return;
    const factor = notes[Math.floor(this.rng() * notes.length)]!;
    switch (cue.type) {
      case 'build':
        this.hush(361, .251, .36);
        this.note(122, .24, .19, 0, 'triangle', 66);
        this.melody([330, 494, 659], .052, .104);
        break;
      case 'sell': this.melody([659, 440, 330], .061, .102); break;
      case 'upgrade': this.melody([392, 494, 659, 784], .066); break;
      case 'fire':
        this.note(492 * factor, .127, .042, 0, 'sine', 237);
        this.hush(2760, .091, .063);
        break;
      case 'launch':
        if (this.allow('launch', .155)) {
          if (cue.source === 'fir' || cue.source === 'prism') {
            this.note(826 * factor, .16, .031, 0, 'sine', 1038 * factor);
            this.hush(2790, .146, .064);
          } else if (cue.source === 'stove' || cue.source === 'candle') {
            this.hush(462, .26, .157);
            this.note(156, .18, .058, 0, 'triangle', 82);
          } else if (cue.source === 'star' || cue.source === 'chime') {
            this.bell(493 * factor, .036, 0, .312);
          } else if (cue.source === 'clock') {
            this.note(314, .087, .053, 0, 'triangle', 189);
            this.hush(1620, .067, .074);
          } else {
            this.note(273 * factor, .131, .048, 0, 'triangle', 134);
            this.hush(1265, .075, .064);
          }
        }
        break;
      case 'spark':
        if (cue.source === 'carousel' && this.allow('carousel', .24)) {
          this.note(212, .384, .052, 0, 'sine', 667);
          this.hush(1039, .52, .124);
        }
        break;
      case 'combo':
        if (this.allow('combo', .235)) {
          this.bell(587, .094, 0, .36);
          this.bell(880, .081, .049, .32);
        }
        break;
      case 'impact':
        if (this.allow('hit', .104)) {
          this.note(175 * factor, .135, .073, 0, 'triangle', 64);
          this.hush(920, .108, .078);
        }
        break;
      case 'break':
        if (cue.source === 'santa') this.melody([147, 220, 294, 440, 587], .119, .184);
        else if (this.allow('break', .127)) {
          this.hush(2630, .24, .153);
          this.bell(411 * factor, .061, .024, .251);
        }
        break;
      case 'bell':
        this.bell(294, .239, 0, 1.34);
        this.bell(440, .157, .06, 1.22);
        this.hush(521, .42, .183);
        break;
      case 'vault':
        this.hush(1138, .56, .221);
        this.note(211, .387, .132, 0, 'sine', 723);
        break;
      case 'land': this.hush(471, .231, .297); break;
      case 'stun': this.note(701, .63, .179, 0, 'triangle', 115); break;
      case 'miss': this.ui('reject'); break;
      case 'ready': this.melody([659, 880], .068, .083); break;
      case 'entry': if (this.allow('entry', 3.5)) this.bell(247, .091); break;
      case 'danger': if (this.allow('danger', .6)) this.melody([294, 277], .112, .112); break;
      case 'fall': if (this.allow('fall', .13)) this.hush(1271, .429, .262); break;
      case 'leak':
        this.note(183, .776, .297, 0, 'triangle', 63);
        this.bell(196, .153);
        break;
      case 'arrival': this.melody([294, 440, 494, 587, 740, 659], .224, .202); break;
      case 'toll':
        this.bell(123, .214, 0, 1.3);
        this.bell(185, .205, .43, 1);
        this.bell(247, .224, .84, .86);
        break;
      case 'santa':
        this.melody([147, 220, 247, 165], .233, .234);
        for (let i = 0; i < 6; i++) this.hush(5460, .283, .136, i * .165);
        break;
      case 'spell': this.melody([330, 494, 659, 784, 988], .142); break;
      case 'collect': this.bell(330 * 2 ** (cue.size / 3), .198); break;
      case 'release': this.melody([659, 494, 587]); break;
      case 'heal': this.melody([392, 370, 277, 185]); break;
      case 'clear': this.melody([392, 494, 587, 784], .143); break;
      case 'win':
        this.silence();
        this.melody([294, 370, 440, 587, 659, 740, 880, 1175], .142, .177); break;
      case 'loss':
        this.silence();
        this.melody([440, 415, 330, 294, 220, 147], .217, .18); break;
    }
  }

  frame(fight: Battle | null) {
    if (!this.ready()) return;
    if (!fight || fight.done) {
      this.stopSkates();
      return;
    }
    const ctx = this.context!;
    const speed = fight.hero.air ? 0 : Math.hypot(fight.hero.vx, fight.hero.vz);
    if (!this.skate) {
      const source = ctx.createBufferSource();
      source.buffer = this.powder;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 2249;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.mix!);
      source.start();
      this.skate = { source, filter, gain };
    }
    this.skate.gain.gain.setTargetAtTime(speed * .0038, ctx.currentTime, .049);
    this.skate.filter.frequency.setTargetAtTime(1332 + speed * 422, ctx.currentTime, .056);
    if (!this.music) return;
    if (this.wave !== fight.book.wave) {
      this.wave = fight.book.wave;
      this.beat = 0;
      this.next = ctx.currentTime + .33;
    }
    if (this.next > ctx.currentTime + .12) return;
    // Schedule ahead on the audio clock, even if frame delivery is uneven.
    const section = fight.boss ? 2 : Math.floor((this.wave - 1) / 6) % 3;
    const bars = sections[section]!;
    const step = this.beat % 8;
    const bar = Math.floor(this.beat / 8);
    const chord = chords[bars[bar % bars.length]!]!;
    const period = fight.boss ? .249 : [.389, .341, .42][section]!;
    if (this.next < ctx.currentTime - .1) this.next = ctx.currentTime;
    const delay = Math.max(0, this.next - ctx.currentTime);
    if (!step) this.note(chord[0]! * (fight.boss ? .5 : 1), period * 7, .108, delay, 'triangle');
    const pattern = celesta[(bar + this.wave) % celesta.length]!;
    const degree = pattern[step]!;
    if (degree >= 0) this.bell(chord[degree % 4]! * (degree > 3 ? 2 : 1), .048, delay, period * 3.35);
    if (fight.boss && step % 2) {
      this.hush(765, .219, .062, delay);
      this.note(103, .165, .066, delay, 'triangle', 68);
    }
    this.next += period;
    this.beat++;
  }

  private stopSkates() {
    if (!this.skate) return;
    this.skate.source.stop();
    this.skate.source.disconnect();
    this.skate.gain.disconnect();
    this.skate.filter.disconnect();
    this.skate = null;
  }

  silence() {
    this.stopSkates();
    for (const source of this.voices) source.stop();
    this.voices.clear();
    this.last.clear();
  }

  quiet(paused: boolean) {
    this.paused = paused;
    if (paused || !this.enabled) this.silence();
    // Suspend only on pause or hiding. Muting and unmuting in play must respond immediately.
    if (paused) {
      if (this.context?.state === 'running') void this.context.suspend().catch(() => undefined);
    } else {
      this.unlock();
    }
  }

  restoreVisibility() {
    this.paused = false;
    if (this.context) this.unlock();
  }

  dispose() {
    this.stopSkates();
    this.voices.clear();
    if (this.context) void this.context.close().catch(() => undefined);
    this.context = null;
  }
}

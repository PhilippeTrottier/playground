import type { Game } from './core.ts';

export type FlightCue = Exclude<Game['event'], ''> | 'lift' | 'glide' | 'restart';

/** Small, locally synthesized flight vocabulary. No context exists before a gesture. */
export class FlightAudio {
  private context: AudioContext | null = null;
  private generation = 0;
  private engine: { nodes: AudioNode[]; sources: (OscillatorNode | AudioBufferSourceNode)[]; pitch: AudioParam; gain: AudioParam } | null = null;
  private voices = new Set<OscillatorNode>();
  private active = false;
  private held = false;
  private speed = 12;
  private lastControlCue = -Infinity;

  async unlock(): Promise<'ready' | 'cancelled' | 'failed'> {
    const generation = ++this.generation;
    let context = this.context;
    try {
      if (!context) { context = new AudioContext(); this.context = context; }
      await context.resume();
      if (this.context !== context || generation !== this.generation) return 'cancelled';
      this.syncEngine();
      return 'ready';
    } catch {
      if (this.context === context) this.context = null;
      if (context && context.state !== 'closed') await context.close();
      return generation === this.generation ? 'failed' : 'cancelled';
    }
  }

  sync(game: Game): void {
    this.active = game.phase === 'flying' && !game.paused && !document.hidden;
    this.held = game.held;
    this.speed = 12 + game.distance / game.gates.at(-1)!.distance * 3;
    this.syncEngine();
  }

  private syncEngine(): void {
    const context = this.context;
    if (!context || context.state !== 'running' || !this.active) {
      this.stopEngine(); return;
    }
    if (!this.engine) {
      const oscillator = context.createOscillator(); oscillator.type = 'triangle';
      const hum = context.createGain(); hum.gain.value = 0;
      oscillator.connect(hum); hum.connect(context.destination);
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      // This noise affects presentation only, never flight or course randomness.
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const wind = context.createBufferSource(); wind.buffer = buffer; wind.loop = true;
      const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 750;
      const air = context.createGain(); air.gain.value = .025;
      wind.connect(filter); filter.connect(air); air.connect(context.destination);
      oscillator.start(); wind.start();
      this.engine = { nodes: [oscillator, hum, wind, filter, air], sources: [oscillator, wind], pitch: oscillator.frequency, gain: hum.gain };
    }
    this.engine.pitch.setTargetAtTime((this.held ? 112 : 76) + (this.speed - 12) * 6, context.currentTime, .09);
    this.engine.gain.setTargetAtTime(this.held ? .045 : .026, context.currentTime, .06);
  }

  private stopEngine(): void {
    if (!this.engine) return;
    for (const source of this.engine.sources) source.stop();
    for (const node of this.engine.nodes) node.disconnect();
    this.engine = null;
  }

  play(cue: FlightCue): void {
    const context = this.context;
    if (!context || context.state !== 'running') return;
    const control = cue === 'lift' || cue === 'glide';
    if (control && context.currentTime - this.lastControlCue < .2) return;
    if (control) this.lastControlCue = context.currentTime;
    const notes = cue === 'won' ? [523, 659, 784, 1046] : cue === 'lost' ? [220, 165, 110]
      : cue === 'spark' ? [988, 1319] : cue === 'clear' ? [660]
      : cue === 'hit' ? [100, 65] : cue === 'lift' ? [240]
      : cue === 'glide' ? [170] : cue === 'restart' ? [392, 523] : [330, 440];
    notes.forEach((frequency, index) => {
      if (this.voices.size >= 12) {
        const oldest = this.voices.values().next().value;
        if (oldest) { oldest.stop(); this.voices.delete(oldest); }
      }
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = context.currentTime + index * .085;
      const short = cue === 'lift' || cue === 'glide';
      const duration = short ? .085 : cue === 'hit' ? .22 : .24;
      oscillator.type = cue === 'hit' ? 'sawtooth' : 'sine';
      oscillator.frequency.setValueAtTime(frequency, at);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * (cue === 'lift' ? 1.3 : cue === 'hit' || cue === 'glide' ? .65 : 1), at + duration);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(short ? .025 : cue === 'hit' ? .04 : .065, at + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      this.voices.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.voices.delete(oscillator); };
      oscillator.start(at); oscillator.stop(at + duration + .02);
    });
  }

  silence(): void {
    this.active = false; this.stopEngine();
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  async dispose(): Promise<void> {
    this.generation++; this.silence(); this.lastControlCue = -Infinity;
    const context = this.context; this.context = null;
    if (context && context.state !== 'closed') await context.close();
  }
}

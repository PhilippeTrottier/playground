export type Sound = 'build' | 'shift' | 'launch' | 'fracture' | 'impact' | 'success';
type Context = AudioContext | OfflineAudioContext;

// Explicit envelopes keep action and outcome sounds short and bounded.
export function synthesize(context: Context, destination: AudioNode, sound: Sound, at = context.currentTime): void {
  function tone(frequency: number, duration: number, volume: number, type: OscillatorType, offset = 0, end = frequency) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at + offset);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), at + offset + duration);
    gain.gain.setValueAtTime(.0001, at + offset);
    gain.gain.exponentialRampToValueAtTime(volume, at + offset + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, at + offset + duration);
    oscillator.connect(gain).connect(destination);
    oscillator.start(at + offset); oscillator.stop(at + offset + duration + .02);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }
  function noise(duration: number, volume: number, cutoff: number) {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let random = 751;
    for (let i = 0; i < samples.length; i++) { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; samples[i] = random / 2147483648 - 1; }
    const source = context.createBufferSource(); source.buffer = buffer;
    const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cutoff;
    const gain = context.createGain(); gain.gain.setValueAtTime(volume, at); gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    source.connect(filter).connect(gain).connect(destination); source.start(at); source.stop(at + duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  switch (sound) {
    case 'build': tone(640, .12, .13, 'triangle', 0, 280); tone(970, .1, .045, 'sine', .035); noise(.05, .08, 2400); break;
    case 'shift': tone(220, .18, .08, 'triangle', 0, 140); noise(.12, .045, 700); break;
    case 'launch': tone(310, .22, .08, 'sine', 0, 620); break;
    case 'fracture': noise(.32, .3, 3400); tone(180, .24, .14, 'sawtooth', 0, 55); break;
    case 'impact': noise(.6, .24, 550); tone(85, .45, .24, 'sine', 0, 28); break;
    case 'success': [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => tone(note, .65, .085, 'sine', i * .12)); break;
  }
}

export class WindwardAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private muted = false;
  private disposed = false;

  activate(): void {
    if (this.disposed) return;
    try {
      if (!this.context) {
        const context = new AudioContext(); this.context = context;
        this.master = context.createGain(); this.master.gain.value = this.muted ? 0 : .7;
        this.master.connect(context.destination);
        const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.windSource = context.createBufferSource(); this.windSource.buffer = buffer; this.windSource.loop = true;
        this.filter = context.createBiquadFilter(); this.filter.type = 'bandpass'; this.filter.frequency.value = 420; this.filter.Q.value = .5;
        this.windGain = context.createGain(); this.windGain.gain.value = 0;
        this.windSource.connect(this.filter).connect(this.windGain).connect(this.master); this.windSource.start();
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch { /* Visible game feedback remains available when audio is unsupported. */ }
  }
  resume(): void { if (this.context?.state === 'suspended' && !this.disposed) void this.context.resume().catch(() => undefined); }
  play(sound: Sound): void { if (this.context && this.master && !this.muted && !this.disposed) synthesize(this.context, this.master, sound); }
  wind(amount: number): void {
    if (!this.context || !this.windGain || !this.filter) return;
    this.windGain.gain.setTargetAtTime(Math.min(.16, Math.abs(amount) * .045), this.context.currentTime, .08);
    this.filter.frequency.setTargetAtTime(280 + Math.abs(amount) * 210, this.context.currentTime, .08);
  }
  mute(value: boolean): void { this.muted = value; if (this.context && this.master) this.master.gain.setTargetAtTime(value ? 0 : .7, this.context.currentTime, .025); }
  silence(): void { if (this.context && this.windGain) { this.windGain.gain.cancelScheduledValues(this.context.currentTime); this.windGain.gain.setValueAtTime(0, this.context.currentTime); } }
  suspend(): void { this.silence(); if (this.context?.state === 'running') void this.context.suspend().catch(() => undefined); }
  dispose(): void { this.disposed = true; this.windSource?.stop(); this.windSource?.disconnect(); this.filter?.disconnect(); this.windGain?.disconnect(); this.master?.disconnect(); if (this.context) void this.context.close().catch(() => undefined); }
}

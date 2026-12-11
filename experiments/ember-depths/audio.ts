import type { Sound } from './presentation.ts';

/** Short, bounded Web Audio voices. No audio graph exists before a user gesture. */
export class MineAudio {
  private context: AudioContext | undefined;
  private voices = new Set<AudioScheduledSourceNode>();
  muted = false;
  activate() {
    if (this.muted) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch { /* Visible action feedback remains available without audio hardware. */ }
  }
  stop() {
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } }
    this.voices.clear();
  }
  dispose() { this.stop(); if (this.context) void this.context.close().catch(() => {}); this.context = undefined; }
  play(sound: Sound) {
    const context = this.context;
    if (!context || this.muted || context.state !== 'running' || document.hidden) return;
    if (this.voices.size > 16) this.stop();
    const tone = (frequency: number, duration: number, type: OscillatorType, volume: number, delay = 0, end = frequency) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + delay;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), start + duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + .008);
      gain.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(gain).connect(context.destination);
      this.voices.add(oscillator);
      oscillator.onended = () => { this.voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start);
      oscillator.stop(start + duration + .02);
    };
    const noise = (duration: number, frequency: number, volume: number) => {
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      filter.type = 'bandpass'; filter.frequency.value = frequency; filter.Q.value = .8;
      gain.gain.value = volume;
      source.buffer = buffer;
      source.connect(filter).connect(gain).connect(context.destination);
      this.voices.add(source);
      source.onended = () => { this.voices.delete(source); source.disconnect(); filter.disconnect(); gain.disconnect(); };
      source.start();
    };
    if (sound === 'engine') tone(105, .13, 'triangle', .045, 0, 65);
    else if (sound === 'soil' || sound === 'basalt' || sound === 'vent') {
      noise(sound === 'vent' ? .28 : .18, sound === 'basalt' ? 700 : sound === 'vent' ? 2600 : 1400, .17);
      tone(sound === 'basalt' ? 70 : 115, .14, 'triangle', .09, 0, 40);
    } else if (sound === 'copper' || sound === 'gold' || sound === 'crystal' || sound === 'relic') {
      noise(.12, 1800, .1);
      tone({ copper: 330, gold: 520, crystal: 790, relic: 990 }[sound], .24, 'sine', .07);
    } else if (sound === 'collect') tone(880, .16, 'sine', .045, 0, 1320);
    else if (sound === 'cool') noise(.3, 3400, .15);
    else if (sound === 'unload') {
      for (let i = 0; i < 5; i++) tone(350 + i * 95, .12, 'triangle', .055, i * .08);
    } else if (sound === 'blocked') tone(140, .15, 'square', .025, 0, 95);
    else if (sound === 'rescue' || sound === 'lost') {
      tone(240, .28, 'triangle', .09, 0, 90); tone(180, .32, 'triangle', .06, .2, 55);
    } else {
      const notes = sound === 'won' ? [523, 659, 784, 1047] : sound === 'upgrade' ? [392, 523, 784] : [262, 392];
      notes.forEach((note, i) => tone(note, .22, 'sine', .065, i * .1));
    }
  }
}

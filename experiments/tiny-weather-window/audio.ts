import { randomAt } from './core.ts';
import type { Weather } from './core.ts';

/** Locally synthesized surf, rain and wind. Created only by the Sound button. */
export class WeatherAudio {
  private readonly context = new AudioContext();
  private readonly master = this.context.createGain();
  private readonly wind = this.context.createGain();
  private readonly rain = this.context.createGain();
  private readonly surf = this.context.createGain();
  private readonly windFilter = this.context.createBiquadFilter();
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly noise: AudioBuffer;
  private lastGust = -10;
  private lastRipple = -10;
  private active = false;
  private closed = false;
  private suspendTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const context = this.context;
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    this.noise = buffer;
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = randomAt(index, 87) * 2 - 1;
    this.master.gain.value = 0;
    this.master.connect(context.destination);
    const noise = (filter: BiquadFilterNode, gain: GainNode, offset: number) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(filter).connect(gain).connect(this.master);
      gain.gain.value = 0;
      source.start(0, offset);
      this.sources.push(source);
    };
    this.windFilter.type = 'lowpass';
    this.windFilter.Q.value = 0.55;
    noise(this.windFilter, this.wind, 0.4);
    const rainFilter = context.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1800;
    noise(rainFilter, this.rain, 1.7);
    const surfFilter = context.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 420;
    noise(surfFilter, this.surf, 2.5);
    const swell = context.createOscillator();
    const swellDepth = context.createGain();
    swell.frequency.value = 0.13;
    swellDepth.gain.value = 0.035;
    swell.connect(swellDepth).connect(this.surf.gain);
    swell.start();
    this.sources.push(swell);
  }

  weather(weather: Weather) {
    const now = this.context.currentTime;
    this.wind.gain.setTargetAtTime(0.025 + weather.wind / 100 * 0.2, now, 0.4);
    this.windFilter.frequency.setTargetAtTime(180 + weather.wind * 9, now, 0.4);
    this.rain.gain.setTargetAtTime(weather.rain / 100 * 0.13, now, 0.4);
    this.surf.gain.setTargetAtTime(0.09 + weather.wind / 100 * 0.07, now, 0.4);
  }

  async setActive(active: boolean) {
    if (this.closed) return;
    this.active = active;
    clearTimeout(this.suspendTimer);
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(active ? 0.55 : 0, now, 0.025);
    if (active) {
      await this.context.resume();
      if (!this.active && !this.closed) await this.context.suspend();
    } else {
      this.suspendTimer = setTimeout(() => {
        if (!this.active && !this.closed) void this.context.suspend().catch(() => undefined);
      }, 100);
    }
  }

  gust() {
    if (!this.active || this.closed) return;
    const now = this.context.currentTime;
    if (now - this.lastGust < 0.2) return;
    this.lastGust = now;
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(250, now);
    filter.frequency.exponentialRampToValueAtTime(1200, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(350, now + 1.6);
    filter.Q.value = 0.5;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.27, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    source.connect(filter).connect(gain).connect(this.master);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start();
    source.stop(now + 1.9);
  }

  ripple() {
    if (!this.active || this.closed) return;
    const now = this.context.currentTime;
    if (now - this.lastRipple < 0.06) return;
    this.lastRipple = now;
    const source = this.context.createOscillator();
    const gain = this.context.createGain();
    source.type = 'sine';
    source.frequency.setValueAtTime(640, now);
    source.frequency.exponentialRampToValueAtTime(180, now + 0.13);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    source.connect(gain).connect(this.master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.start();
    source.stop(now + 0.27);
  }

  close() {
    this.closed = true;
    this.active = false;
    clearTimeout(this.suspendTimer);
    this.sources.forEach((source) => { source.stop(); source.disconnect(); });
    this.master.disconnect();
    void this.context.close().catch(() => undefined);
  }
}

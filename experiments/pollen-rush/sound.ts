import type { Cue } from './core.ts';

type Tone = Cue | 'start' | 'win' | 'finish' | 'cup' | 'loss' | 'pause';
const patterns: Record<Tone, number[]> = {
  start: [392, 523, 784], steer: [340], edge: [148], empty: [192, 130], flying: [480, 360],
  launch: [330, 494, 659, 988], land: [220, 165], leaf: [659, 1108], hoop: [784, 988, 1175, 1568],
  pollen: [880, 1318], skip: [659, 988, 1318, 1760], full: [880, 1175, 1568], clear: [523, 659], burr: [146, 98, 73], snail: [247, 196, 123],
  finish: [392, 587, 523, 659], win: [523, 659, 784, 1046, 1318],
  loss: [495, 440, 392, 330, 294, 392], cup: [523, 659, 784, 659, 784, 1046, 1318, 1568], pause: [494, 370],
};

export class Sound {
  private ctx: AudioContext | undefined;
  private engine: OscillatorNode | undefined;
  private level: GainNode | undefined;
  private voices = new Set<OscillatorNode>();

  enable() {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch { /* Racing still works without Web Audio. */ }
  }

  play(cue: Tone) {
    const ctx = this.ctx;
    if (!ctx) return;
    const hit = cue === 'burr' || cue === 'snail';
    const fanfare = ['win', 'loss', 'cup', 'finish'].includes(cue);
    const duration = fanfare ? .38 : cue === 'steer' ? .063 : .155;
    patterns[cue].forEach((hz, i) => {
      if (this.voices.size > 22) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * (fanfare ? .133 : .052);
      osc.type = hit || fanfare || cue === 'steer' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz, at);
      if (hit || cue === 'steer' || cue === 'launch') osc.frequency.exponentialRampToValueAtTime(hz * (cue === 'launch' ? 1.35 : .55), at + duration);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(cue === 'steer' ? .032 : hit ? .098 : .068, at + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      osc.connect(gain).connect(ctx.destination);
      this.voices.add(osc);
      osc.onended = () => { this.voices.delete(osc); osc.disconnect(); gain.disconnect(); };
      osc.start(at);
      osc.stop(at + duration + .01);
    });
  }

  buzz(speed: number, air: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.engine) {
      this.engine = ctx.createOscillator();
      this.engine.type = 'triangle';
      this.level = ctx.createGain();
      this.level.gain.value = 0;
      this.engine.connect(this.level).connect(ctx.destination);
      this.engine.start();
    }
    this.engine.frequency.setTargetAtTime(55 + speed * (air ? 4.6 : 2.6), ctx.currentTime, .08);
    this.level!.gain.setTargetAtTime(air ? .021 : .009, ctx.currentTime, .06);
  }

  quiet() {
    this.engine?.stop();
    this.engine?.disconnect();
    this.engine = undefined;
    this.level?.disconnect();
    this.level = undefined;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  dispose() {
    this.quiet();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = undefined;
  }
}

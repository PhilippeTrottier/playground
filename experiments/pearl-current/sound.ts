const patterns = {
  pick: [349], back: [330, 262], error: [175, 147], word: [392, 494, 587],
  pearl: [587, 784, 988, 1175, 1568, 1976], swap: [392, 659, 523], stir: [330, 440, 554, 659],
  clear: [523, 659, 784, 1047], lost: [392, 330, 262, 196], won: [523, 659, 784, 988, 1047, 1319, 1568],
  start: [294, 392, 494], click: [523], dive: [659, 494, 392], surface: [392, 494, 659],
};

export class Chimes {
  private context?: AudioContext;
  private voices = new Set<OscillatorNode>();

  play(cue: keyof typeof patterns, step = 0) {
    try {
      const ctx = this.context ??= new AudioContext();
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const ending = ['clear', 'lost', 'won'].includes(cue);
      const duration = ending ? 0.48 : cue === 'pick' ? 0.13 : 0.23;
      patterns[cue].forEach((frequency, index) => {
        if (this.voices.size >= 14) return;
        const sparkle = cue === 'pearl' && index >= 4;
        const start = ctx.currentTime + index * (ending ? 0.13 : sparkle ? 0.079 : 0.055);
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = cue === 'error' || cue === 'lost' ? 'triangle' : 'sine';
        const note = frequency * 2 ** ((step % 9) / 7);
        osc.frequency.setValueAtTime(note, start);
        osc.frequency.exponentialRampToValueAtTime(note * 1.035, start + 0.04);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(sparkle ? 0.029 : cue === 'pick' ? 0.055 : 0.08, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain).connect(ctx.destination);
        this.voices.add(osc);
        osc.onended = () => { this.voices.delete(osc); osc.disconnect(); gain.disconnect(); };
        osc.start(start);
        osc.stop(start + duration);
      });
    } catch { /* Visual feedback is available without Web Audio. */ }
  }

  stop() {
    for (const osc of this.voices) osc.stop();
    this.voices.clear();
  }

  dispose() {
    this.stop();
    if (this.context) void this.context.close().catch(() => undefined);
  }
}

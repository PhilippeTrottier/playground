import type { Reaction } from './core.ts';

type Cue = Reaction['kind'] | 'start' | 'stamp' | 'loss' | 'win';
const notes: Record<Cue, number[]> = {
  queue: [294, 440, 392], fill: [245, 330], lift: [415, 622], serve: [740, 990, 1245],
  ready: [990], burn: [164, 106], miss: [370, 277], discard: [196, 146],
  retry: [262, 196], block: [128], start: [392, 494, 587], stamp: [523, 659, 784, 1046],
  loss: [494, 392, 330, 293], win: [523, 659, 784, 988, 1046, 1319, 1568],
};

export class Kitchen {
  ctx?: AudioContext;
  last = new Map<Cue, number>();
  enable() {
    if (!window.AudioContext) return;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch { return; }
  }
  hush() {
    if (this.ctx) void this.ctx.close().catch(() => {});
    delete this.ctx;
    this.last.clear();
  }
  play(cue: Cue, variation = 0) {
    const c = this.ctx;
    if (!c || c.state === 'closed' || c.currentTime - (this.last.get(cue) ?? -1) < .1) return;
    this.last.set(cue, c.currentTime);
    const cadence = notes[cue].length > 3 ? .114 : .045;
    notes[cue].forEach((freq, index) => {
      const voice = c.createOscillator();
      const volume = c.createGain();
      const now = c.currentTime + cadence * index;
      voice.type = ['fill', 'block', 'burn', 'discard', 'miss'].includes(cue) ? 'triangle' : 'sine';
      voice.frequency.setValueAtTime(freq * (1 + variation * .04), now);
      if (cue === 'fill' || cue === 'burn') voice.frequency.exponentialRampToValueAtTime(freq * .52, now + .11);
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(cue === 'ready' ? .034 : .06, now + .008);
      volume.gain.exponentialRampToValueAtTime(.0001, now + cadence * 4);
      voice.connect(volume).connect(c.destination);
      voice.start(now);
      voice.stop(now + cadence * 4 + .01);
    });
  }
}

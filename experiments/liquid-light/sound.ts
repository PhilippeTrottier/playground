import type { Scene } from './settings.ts';

/** Quiet sustained partials, with short rounded tones for disturbances. No audio before enable(). */
export function createSurfaceSound() {
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let filter: BiquadFilterNode | undefined;
  let pan: StereoPannerNode | undefined;
  const oscillators: OscillatorNode[] = [];
  const ripples = new Set<OscillatorNode>();
  let scene: Scene;
  let enabled = false;
  let playing = false;
  let destroyed = false;
  let lastRipple = -1;
  let activation = 0;
  let suspension: ReturnType<typeof setTimeout> | undefined;

  function initialize(): void {
    const next = new AudioContext();
    try {
      const output = next.createGain();
      output.gain.value = 0;
      const tone = next.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 900;
      const stereo = next.createStereoPanner();
      tone.connect(stereo).connect(output).connect(next.destination);
      for (const ratio of [1, 1.501]) {
        const oscillator = next.createOscillator();
        const gain = next.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = root() * ratio;
        gain.gain.value = 0.13;
        oscillator.connect(gain).connect(tone);
        oscillator.start();
        oscillators.push(oscillator);
      }
      context = next;
      master = output;
      filter = tone;
      pan = stereo;
    } catch (error) {
      oscillators.forEach((oscillator) => { oscillator.stop(); oscillator.disconnect(); });
      oscillators.length = 0;
      void next.close().catch(() => undefined);
      throw error;
    }
  }

  function root(): number {
    return scene.palette === 'lagoon' ? 146.83 : scene.palette === 'ember' ? 110 : 130.81;
  }
  function synchronize(): void {
    if (!context || !master || destroyed) return;
    clearTimeout(suspension);
    const active = enabled && playing && !document.hidden;
    master.gain.setTargetAtTime(active ? 0.16 : 0, context.currentTime, 0.025);
    if (active) void context.resume().catch(() => undefined);
    else {
      const current = context;
      suspension = setTimeout(() => { void current.suspend().catch(() => undefined); }, 110);
    }
  }
  document.addEventListener('visibilitychange', synchronize);

  return {
    async enable(value: boolean): Promise<void> {
      if (destroyed) return;
      const request = ++activation;
      if (value && !context) initialize();
      if (value) await context?.resume();
      if (destroyed || request !== activation) return;
      enabled = value;
      synchronize();
    },
    update(next: Scene, moving: boolean): void {
      scene = next;
      playing = moving;
      if (context) {
        oscillators.forEach((oscillator, index) => {
          oscillator.frequency.setTargetAtTime(root() * (index ? 1.501 : 1), context!.currentTime, 0.4);
        });
      }
      synchronize();
    },
    pointer(x: number, y: number): void {
      if (!context || !filter || !pan) return;
      filter.frequency.setTargetAtTime(500 + (y + 1) * 550, context.currentTime, 0.12);
      pan.pan.setTargetAtTime(x * 0.65, context.currentTime, 0.12);
      oscillators[1]?.frequency.setTargetAtTime(root() * (1.501 + x * 0.035), context.currentTime, 0.12);
    },
    ripple(x: number, y: number): void {
      if (!context || !filter || !enabled || !playing || document.hidden || destroyed) return;
      const now = context.currentTime;
      if (now - lastRipple < 0.1 || ripples.size >= 8) return;
      lastRipple = now;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const note = [2, 2.25, 2.5, 3, 3.375][Math.min(4, Math.floor((x + 1) * 2.5))]!;
      oscillator.frequency.setValueAtTime(root() * note * (1 + y * 0.025), now);
      oscillator.frequency.exponentialRampToValueAtTime(root() * note * 0.99, now + 0.8);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.4, now + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      oscillator.connect(envelope).connect(filter);
      ripples.add(oscillator);
      oscillator.onended = () => {
        ripples.delete(oscillator);
        oscillator.disconnect();
        envelope.disconnect();
      };
      oscillator.start(now);
      oscillator.stop(now + 0.9);
    },
    destroy(): void {
      destroyed = true;
      clearTimeout(suspension);
      document.removeEventListener('visibilitychange', synchronize);
      oscillators.forEach((oscillator) => oscillator.stop());
      ripples.forEach((oscillator) => { oscillator.onended = null; oscillator.stop(); });
      ripples.clear();
      if (context) void context.close().catch(() => undefined);
    },
  };
}

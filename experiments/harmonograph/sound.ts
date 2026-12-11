import { positionAt } from "./core.ts";
import type { Settings } from "./core.ts";

export function soundMotion(settings: Settings, time: number) {
  const point = positionAt(settings, time);
  return {
    frequencies: [55 * settings.x, 55 * settings.y * 1.003] as const,
    pans: [point.across * 0.8, point.along * 0.8] as const,
    levels: [0.035 + Math.abs(point.across) * 0.065, 0.035 + Math.abs(point.along) * 0.065] as const,
    amplitude: point.amplitude,
  };
}

/** Two quiet tones follow the pendulums; creation/resume only happens in an explicit user action. */
export class PendulumSound {
  private readonly context: AudioContext;
  private readonly master: GainNode;
  private readonly voices: { oscillator: OscillatorNode; gain: GainNode; pan: StereoPannerNode }[] = [];
  private enabled = false;
  private suspendTimer: number | null = null;

  constructor() {
    this.context = new AudioContext();
    try {
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
      for (let i = 0; i < 2; i++) {
        const gain = this.context.createGain();
        const pan = this.context.createStereoPanner();
        const oscillator = this.context.createOscillator();
        oscillator.type = "sine";
        gain.gain.value = 0;
        oscillator.connect(gain).connect(pan).connect(this.master);
        oscillator.start();
        this.voices.push({ oscillator, gain, pan });
      }
    } catch (failure) {
      void this.context.close().catch(() => undefined);
      throw failure;
    }
  }

  async enable() {
    this.cancelSuspend();
    await this.context.resume();
    if (this.context.state !== "running") throw new Error("Sound could not start. Try enabling it again.");
    this.enabled = true;
  }

  mute() {
    this.enabled = false;
    this.silence();
  }

  private cancelSuspend() {
    if (this.suspendTimer !== null) window.clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
  }

  silence() {
    if (this.context.state === "closed") return;
    this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.025);
    if (this.context.state === "running" && this.suspendTimer === null) {
      this.suspendTimer = window.setTimeout(() => {
        this.suspendTimer = null;
        void this.context.suspend().catch(() => undefined);
      }, 200);
    }
  }

  update(settings: Settings, time: number, playing: boolean) {
    if (!this.enabled || !playing || document.hidden) {
      this.silence();
      return;
    }
    this.cancelSuspend();
    const motion = soundMotion(settings, time);
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(0.35 * motion.amplitude, now, 0.04);
    this.voices.forEach((voice, i) => {
      voice.oscillator.frequency.setTargetAtTime(motion.frequencies[i]!, now, 0.04);
      voice.gain.gain.setTargetAtTime(motion.levels[i]!, now, 0.04);
      voice.pan.pan.setTargetAtTime(motion.pans[i]!, now, 0.04);
    });
  }

  dispose() {
    this.cancelSuspend();
    this.voices.forEach(({ oscillator }) => oscillator.stop());
    void this.context.close().catch(() => undefined);
  }
}

import type { SoundCue } from './feedback.ts';

// Small, dry plucks: one cue per move, including large flood openings.
export class MineAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices = new Set<OscillatorNode>();
  private generation = 0;
  private lastCue = -Infinity;
  enabled = true;

  stop(): void {
    this.generation++;
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stop();
  }

  async play(cue: SoundCue): Promise<void> {
    if (!this.enabled || document.hidden) return;
    const generation = this.generation;
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.18;
        this.master.connect(this.context.destination);
      }
      const context = this.context;
      if (context.state === 'suspended') await context.resume();
      if (generation !== this.generation || !this.enabled || document.hidden) return;
      const now = context.currentTime;
      if (now - this.lastCue < 0.045 && !['win', 'loss', 'restart'].includes(cue)) return;
      this.lastCue = now;
      if (['win', 'loss', 'restart', 'pause'].includes(cue)) this.stop();
      const notes: [number, number, number, OscillatorType][] = cue === 'win'
        ? [[523, 0, 0.16, 'sine'], [659, 0.09, 0.16, 'sine'], [784, 0.18, 0.16, 'sine'], [1046, 0.3, 0.3, 'sine']]
        : cue === 'loss' ? [[130, 0, 0.3, 'triangle'], [73, 0.04, 0.4, 'sine']]
          : cue === 'open' ? [[440, 0, 0.1, 'sine'], [587, 0.045, 0.12, 'sine'], [740, 0.09, 0.14, 'sine']]
            : cue === 'flag' ? [[660, 0, 0.08, 'triangle'], [880, 0.04, 0.08, 'sine']]
              : cue === 'unflag' ? [[560, 0, 0.08, 'sine'], [420, 0.04, 0.08, 'sine']]
                : cue === 'reject' ? [[155, 0, 0.08, 'triangle']]
                  : cue === 'restart' ? [[330, 0, 0.09, 'sine'], [495, 0.065, 0.13, 'sine']]
                    : cue === 'compare' ? [[698, 0, 0.09, 'sine'], [932, 0.03, 0.08, 'sine']]
                    : cue === 'pause' ? [[330, 0, 0.12, 'sine'], [247, 0.05, 0.14, 'sine']]
                      : cue === 'resume' ? [[370, 0, 0.1, 'sine'], [495, 0.05, 0.12, 'sine']]
                        : [[520, 0, 0.1, 'sine']];
      for (const [frequency, delay, duration, type] of notes) {
        while (this.voices.size >= 12) {
          const oldest = this.voices.values().next().value;
          if (!oldest) break;
          oldest.stop();
          this.voices.delete(oldest);
        }
        const voice = context.createOscillator();
        const envelope = context.createGain();
        const start = now + delay;
        voice.type = type;
        voice.frequency.setValueAtTime(frequency, start);
        voice.frequency.exponentialRampToValueAtTime(frequency * (cue === 'loss' ? 0.45 : 0.88), start + duration);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(0.38, start + 0.004);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
        voice.connect(envelope);
        envelope.connect(this.master!);
        this.voices.add(voice);
        voice.onended = () => {
          this.voices.delete(voice);
          voice.disconnect();
          envelope.disconnect();
        };
        voice.start(start);
        voice.stop(start + duration + 0.01);
      }
    } catch {
      // Audio support or autoplay restrictions must never interrupt a move.
      this.dispose();
    }
  }

  dispose(): void {
    this.stop();
    void this.context?.close().catch(() => undefined);
    this.context = null;
    this.master = null;
    this.lastCue = -Infinity;
  }
}

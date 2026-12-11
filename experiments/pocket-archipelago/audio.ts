import type { Settings } from './core.ts';

export type IslandSound = 'discover' | 'season' | 'light' | 'shape' | 'postcard' | 'water';
const melodies: Record<IslandSound, readonly number[]> = {
  discover: [392, 523.25, 659.25], season: [440, 554.37], light: [329.63, 493.88],
  shape: [293.66], postcard: [523.25, 783.99], water: [261.63, 392],
};
export interface IslandAudio {
  enable(value: boolean): Promise<void>; play(value: boolean): void;
  update(settings: Settings): void; cue(event: IslandSound): void; dispose(): void;
}
/** Entirely local synthesis: filtered surf and sparse birds, with small reactive tones. */
export function createIslandAudio(): IslandAudio {
  const context = new AudioContext();
  const master = context.createGain(); master.gain.value = .42; master.connect(context.destination);
  const surf = context.createGain(); surf.gain.value = .13; surf.connect(master);
  const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 680; filter.Q.value = .3; filter.connect(surf);
  const highpass = context.createBiquadFilter(); highpass.type = 'highpass'; highpass.frequency.value = 120; highpass.connect(filter);
  const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const data = buffer.getChannelData(0); let smooth = 0;
  for (let i = 0; i < data.length; i++) { smooth = (smooth + (Math.random() * 2 - 1) * .08) / 1.08; data[i] = smooth * 3.5; }
  const noise = context.createBufferSource(); noise.buffer = buffer; noise.loop = true; noise.connect(highpass); noise.start();
  const tide = context.createOscillator(); tide.frequency.value = .13;
  const tideDepth = context.createGain(); tideDepth.gain.value = .055; tide.connect(tideDepth); tideDepth.connect(surf.gain); tide.start();
  let enabled = false; let playing = true; let disposed = false; let timer = 0; let lastCue = -1;
  let settings: Settings | undefined;
  const voices = new Map<OscillatorNode, GainNode>();
  function tone(frequency: number, duration: number, delay: number, level: number, end = frequency) {
    if (context.state !== 'running') return;
    const now = context.currentTime + delay; const oscillator = context.createOscillator(); const gain = context.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequency, now); oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(level, now + .018); gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain); gain.connect(master); voices.set(oscillator, gain);
    oscillator.onended = () => { voices.delete(oscillator); oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(now); oscillator.stop(now + duration + .02);
  }
  function bird() {
    if (!enabled || !playing || disposed || document.hidden) return;
    if (settings?.season !== 'winter') {
      tone(1650, .13, 0, .035, 2400); tone(2200, .16, .16, .023, 1450);
    }
    timer = window.setTimeout(bird, 6500 + Math.random() * 5500);
  }
  async function synchronize() {
    window.clearTimeout(timer);
    if (disposed) return;
    if (enabled && playing && !document.hidden) {
      await context.resume();
      if (!disposed && enabled && playing && !document.hidden) timer = window.setTimeout(bird, 2500);
    } else {
      for (const [voice, gain] of voices) { voice.onended = null; voice.stop(); voice.disconnect(); gain.disconnect(); }
      voices.clear();
      await context.suspend();
    }
  }
  function visibility() { void synchronize(); }
  document.addEventListener('visibilitychange', visibility);
  return {
    async enable(value) { enabled = value; await synchronize(); },
    play(value) { playing = value; void synchronize(); },
    update(value) { settings = value; filter.frequency.setTargetAtTime(value.season === 'winter' ? 420 : value.light === 'evening' ? 540 : 680, context.currentTime, .8); },
    cue(event) {
      if (!enabled || !playing || disposed || document.hidden || context.currentTime - lastCue < .12) return;
      lastCue = context.currentTime;
      melodies[event].forEach((note, i) => tone(note, .55, i * .085, .085));
    },
    dispose() {
      disposed = true; window.clearTimeout(timer); document.removeEventListener('visibilitychange', visibility);
      noise.stop(); tide.stop(); for (const [voice, gain] of voices) { voice.onended = null; voice.stop(); voice.disconnect(); gain.disconnect(); } voices.clear();
      noise.disconnect(); tide.disconnect(); tideDepth.disconnect(); highpass.disconnect(); filter.disconnect(); surf.disconnect(); master.disconnect(); void context.close();
    },
  };
}

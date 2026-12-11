/** A quiet paper rustle and two soft resonances, driven by actual crease velocity. */
export function createPaperAudio() {
  const context = new AudioContext();
  const master = context.createGain();
  const pan = context.createStereoPanner();
  const rustle = context.createGain();
  const resonance = context.createGain();
  const highpass = context.createBiquadFilter();
  const lowpass = context.createBiquadFilter();
  const noise = context.createBufferSource();
  const voices = [context.createOscillator(), context.createOscillator()];
  let enabled = false;
  let hidden = document.hidden;
  let disposed = false;
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  noise.buffer = buffer;
  noise.loop = true;
  highpass.type = 'highpass';
  highpass.frequency.value = 1100;
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5400;
  lowpass.Q.value = .4;
  rustle.gain.value = 0;
  resonance.gain.value = 0;
  master.gain.value = .45;
  noise.connect(highpass).connect(lowpass).connect(rustle).connect(pan);
  for (const [index, voice] of voices.entries()) {
    voice.type = 'sine';
    voice.frequency.value = index === 0 ? 130.81 : 196;
    voice.connect(resonance);
    voice.start();
  }
  resonance.connect(pan).connect(master).connect(context.destination);
  noise.start();

  async function synchronize() {
    if (disposed) return;
    if (enabled && !hidden) await context.resume();
    else await context.suspend();
    // A rapid mute or hidden event may arrive while resume is pending.
    if (!disposed && (!enabled || hidden) && context.state === 'running') await context.suspend();
  }
  return {
    async enable(next: boolean) { enabled = next; await synchronize(); },
    quiet(next: boolean) {
      hidden = next;
      rustle.gain.value = 0;
      resonance.gain.value = 0;
      void synchronize().catch(() => { /* A blocked resume remains silent. */ });
    },
    update(fold: number, turn: number, speed: number, turning: boolean) {
      if (!enabled || hidden || disposed) return;
      const time = context.currentTime;
      const motion = Math.min(1, Math.max(0, speed) / 45);
      rustle.gain.setTargetAtTime(motion * .055, time, .055);
      resonance.gain.setTargetAtTime((turning ? .013 : 0) + motion * .019, time, .12);
      lowpass.frequency.setTargetAtTime(2700 + fold * 35, time, .12);
      voices[0]!.frequency.setTargetAtTime(130.81 + fold * .42, time, .12);
      voices[1]!.frequency.setTargetAtTime(196 + fold * .63, time, .12);
      pan.pan.setTargetAtTime(turn / 175, time, .12);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      noise.stop();
      voices.forEach((voice) => voice.stop());
      [noise, highpass, lowpass, rustle, resonance, pan, master, ...voices].forEach((node) => node.disconnect());
      void context.close().catch(() => { /* Already closed by the browser. */ });
    },
  };
}

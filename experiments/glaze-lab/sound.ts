// Short ceramic taps. Each voice decays on its own, with a small shared cap.
export function makeSound() {
  let ctx: AudioContext | undefined;
  let last = -1;
  let serial = 0;
  const voices = new Set<OscillatorNode>();

  function stop() {
    for (const node of voices) {
      node.stop();
      node.disconnect();
    }
    voices.clear();
    last = -1;
  }

  function tap(note: number, brush = false) {
    if (!ctx || document.hidden || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (brush && now - last < .11) return;
    last = now;
    if (voices.size >= 16) return;
    for (const ratio of [1, 2.64]) {
      const node = ctx.createOscillator();
      const gain = ctx.createGain();
      const duration = ratio === 1 ? .46 : .18;
      node.frequency.value = note * ratio;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime((brush ? .05 : .085) / ratio, now + .007);
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      node.connect(gain).connect(ctx.destination);
      node.onended = () => { voices.delete(node); node.disconnect(); gain.disconnect(); };
      voices.add(node);
      node.start();
      node.stop(now + duration);
    }
  }

  return {
    stop, tap,
    async toggle(enabled: boolean) {
      const ticket = ++serial;
      stop();
      if (!enabled) { await ctx?.suspend(); return; }
      ctx ??= new AudioContext();
      await ctx.resume();
      if (ticket === serial) tap(523);
    },
    dispose() {
      serial++;
      stop();
      void ctx?.close().catch(() => undefined);
      ctx = undefined;
    },
  };
}

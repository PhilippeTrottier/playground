export type SoundEvent = 'select' | 'build' | 'remove' | 'reject' | 'launch' | 'creak' | 'snap' | 'impact' | 'splash' | 'success' | 'revise';
export type BridgeAudio = { activate: () => void; mute: (value: boolean) => void; event: (event: SoundEvent) => void; engine: (running: boolean, strain: number) => void; suspend: () => void; dispose: () => void };
export function createAudio(): BridgeAudio {
  let context: AudioContext | null = null; let master: GainNode | null = null; let muted = false;
  let motor: OscillatorNode | null = null; let motorGain: GainNode | null = null; let voices = 0;
  function activate() {
    if (!context) { context = new AudioContext(); master = context.createGain(); master.gain.value = muted ? 0 : .25; master.connect(context.destination); }
    if (context.state === 'suspended') void context.resume();
  }
  function tone(frequency: number, duration: number, volume: number, type: OscillatorType, endFrequency = frequency, delay = 0) {
    if (!context || !master || muted || context.state !== 'running' || voices > 14) return;
    const source = context.createOscillator(); const gain = context.createGain(); const start = context.currentTime + delay;
    source.type = type; source.frequency.setValueAtTime(frequency, start); source.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(volume, start + .008); gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(gain); gain.connect(master); source.start(start); source.stop(start + duration + .02); voices++;
    source.onended = () => { voices--; source.disconnect(); gain.disconnect(); };
  }
  function noise(duration: number, frequency: number, volume: number) {
    if (!context || !master || muted || context.state !== 'running' || voices > 14) return;
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate); const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource(); source.buffer = buffer;
    const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = frequency;
    const gain = context.createGain(); gain.gain.value = volume; source.connect(filter); filter.connect(gain); gain.connect(master); source.start(); voices++;
    source.onended = () => { voices--; source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  function event(event: SoundEvent) {
    switch (event) {
      case 'select': tone(650, .05, .1, 'sine'); break;
      case 'build': noise(.07, 2200, .65); tone(230, .16, .2, 'triangle', 420); break;
      case 'remove': tone(320, .1, .16, 'triangle', 140); break;
      case 'reject': tone(150, .12, .2, 'square', 90); break;
      case 'launch': tone(90, .35, .2, 'sawtooth', 140); break;
      case 'creak': tone(160, .2, .12, 'sawtooth', 85); break;
      case 'snap': noise(.25, 3500, 1); tone(180, .2, .4, 'square', 35); break;
      case 'impact': noise(.35, 450, .8); tone(65, .4, .3, 'sine', 25); break;
      case 'splash': noise(.65, 1400, .65); break;
      case 'success': [392, 494, 587, 784].forEach((note, i) => tone(note, .3, .22, 'triangle', note, i * .1)); break;
      case 'revise': tone(250, .12, .14, 'triangle', 500); break;
    }
  }
  function engine(running: boolean, strain: number) {
    if (!context || !master) return;
    if (!motor) { motor = context.createOscillator(); motor.type = 'triangle'; motor.frequency.value = 55; motorGain = context.createGain(); motorGain.gain.value = 0; motor.connect(motorGain); motorGain.connect(master); motor.start(); }
    motor.frequency.setTargetAtTime(55 + Math.min(1, strain) * 18, context.currentTime, .08);
    motorGain!.gain.setTargetAtTime(running && !muted ? .11 : 0, context.currentTime, .04);
  }
  function suspend() { engine(false, 0); if (context?.state === 'running') void context.suspend(); }
  return { activate, event, engine, suspend, mute(value) { muted = value; if (master && context) master.gain.setTargetAtTime(value ? 0 : .25, context.currentTime, .02); }, dispose() { motor?.stop(); motor?.disconnect(); motorGain?.disconnect(); if (context) void context.close(); context = null; } };
}

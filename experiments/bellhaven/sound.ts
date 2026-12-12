import type { Signal } from './core.ts';

type Cue = Signal['kind'] | 'start' | 'whistle' | 'turn' | 'block' | 'won' | 'lost' | 'break' | 'reset' | 'pause';

export function makeAudio() {
  let ctx: AudioContext | undefined;
  let bus: GainNode | undefined;
  let tick = 0;
  const active = new Set<OscillatorNode>();

  function stop() {
    for (const osc of active) osc.stop();
    active.clear();
  }

  function unlock() {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        bus = ctx.createGain();
        bus.gain.value = .42;
        bus.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    } catch { /* Audio is optional. */ }
  }

  function play(cue: Cue) {
    if (!ctx || !bus) return;
    function note(hz: number, end: number, duration: number, volume: number, delay = 0, wave: OscillatorType = 'sine') {
      if (!ctx || !bus || active.size >= 24) return;
      const start = ctx.currentTime + delay;
      const voice = ctx.createOscillator(), gain = ctx.createGain();
      voice.type = wave;
      voice.frequency.setValueAtTime(hz,start);
      voice.frequency.exponentialRampToValueAtTime(end,start+duration);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(volume,start+(cue==='whistle' ? .039 : .009));
      if (cue==='whistle') gain.gain.linearRampToValueAtTime(volume*.7,start+duration*.52);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      voice.connect(gain);
      gain.connect(bus);
      voice.start(start);
      active.add(voice);
      voice.onended = () => { voice.disconnect(); gain.disconnect(); active.delete(voice); };
      voice.stop(start+duration+.01);
    }
    switch(cue) {
      case 'pass':
      case 'turn':
      case 'spring': {
        const base = cue === 'pass' ? 165 : 348;
        note(base+(++tick%4)*18, 100, .09, .17, 0, 'triangle');
        note(base*1.8, base, .06, .075, .045, 'triangle');
        if(cue==='spring') note(370,800,.21,.09,.065);
        break;
      }
      case 'start':
      case 'send': {
        const length = cue==='send' ? .28 : .68;
        for (const pitch of [523, 659]) note(pitch*.93,pitch*1.04,length,.098,0,'triangle');
        if(cue!=='send') note(784,800,.32,.14,.24);
        break;
      }
      case 'whistle':
        // Two steam-chord blasts, with the second sliding down as the line slows.
        for (const pitch of [395, 499, 589]) {
          note(pitch*.96,pitch*1.06,.27,.083,0,'triangle');
          note(pitch*1.04,pitch*.88,.87,.095,.3,'triangle');
          note(pitch*2.08,pitch*1.76,.72,.02,.31);
        }
        break;
      case 'arrive':
      case 'mail':
        note(659,659,.37,.17);
        note(988,988,.49,.118,.085);
        if(cue==='mail') note(1318,1318,.49,.1,.19);
        break;
      case 'miss':
      case 'block':
        note(220,131,.25,.23,0,'triangle');
        if(cue==='miss') note(165,82,.48,.25,.14,'triangle');
        break;
      case 'won':
      case 'break':
      case 'lost':
        (cue==='lost'?[392,330,294,196]:cue==='won'?[523,659,784,1046,988,1046,1318]:[523,659,784,1046])
          .forEach((pitch,i)=>note(pitch,pitch,.6,.17,.2+.125*i,'triangle'));
        break;
      case 'pause':
      case 'reset':
        note(392,523,.21,.15);
    }
  }

  return { play, unlock, stop, dispose(){
    stop();
    if(ctx) void ctx.close().catch(()=>undefined);
    ctx=undefined;
    bus=undefined;
  }};
}

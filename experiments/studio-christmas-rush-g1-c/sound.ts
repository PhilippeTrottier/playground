import type { EventType,Game } from './core.ts';

// A celesta and plucked bass share a four-bar phrase with the pickup chimes.
const melody=[76,0,79,81,83,0,79,0, 74,0,78,79,81,0,78,0, 72,0,76,79,84,0,83,79, 81,79,78,74,71,0,74,0];
const roots=[43,38,36,38];
export class Carillon {
  private context?:AudioContext;
  private output?:GainNode;
  private step=-1;
  private notes=new Map<string,number>();
  private voices=new Set<OscillatorNode>();
  silent=false;
  wake() {
    if(!('AudioContext' in window) || this.silent)return;
    if(!this.context) {
      try {
        const ctx=new AudioContext();
        this.context=ctx;
        this.output=ctx.createGain();
        this.output.gain.value=.55;
        this.output.connect(ctx.destination);
      } catch { return; }
    }
    if(this.context.state==='suspended')void this.context.resume().catch(()=>{});
  }
  mute(silent:boolean) {
    this.silent=silent;
    if(!silent)this.wake();
    if(this.output && this.context) {
      this.output.gain.setTargetAtTime(silent?0:.55,this.context.currentTime,.012);
    }
  }
  stop() {
    for(const voice of this.voices)voice.stop();
    this.voices.clear();
    this.notes.clear();
    this.step=-1;
  }
  dispose() {
    this.stop();
    if(this.context)void this.context.close().catch(()=>{});
  }
  private note(key:number,duration:number,volume:number,delay=0,wave:OscillatorType='sine',slide=0) {
    const ctx=this.context,bus=this.output;
    if(!ctx || this.silent || !bus || this.voices.size>42)return;
    const start=ctx.currentTime+delay;
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type=wave;
    osc.frequency.setValueAtTime(440*2**((key-69)/12),start);
    if(slide)osc.frequency.exponentialRampToValueAtTime(440*2**((key+slide-69)/12),start+duration);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    osc.connect(gain);gain.connect(bus);
    this.voices.add(osc);
    osc.onended=()=>{ this.voices.delete(osc);osc.disconnect();gain.disconnect(); };
    osc.start(start);osc.stop(start+duration+.01);
  }
  private chime(key:number,v:number,delay=0) {
    this.note(key,.43,v,delay);
    this.note(key+19,.145,v*.19,delay);
  }
  play(event:EventType,g:Game) {
    if(!this.context || this.silent)return;
    const now=this.context.currentTime;
    if(now-(this.notes.get(event)??-10)<(event==='skate'?.24:.065))return;
    this.notes.set(event,now);
    switch(event) {
      case 'heal':this.chime(88,.14);this.chime(91,.12,.09);break;
      case 'bell': this.chime([79,83,86,88][g.xp%4]!,.105);break;
      case 'skate': this.note(73,.082,.015,0,'triangle',-17);break;
      case 'peppermint':this.note(68,.105,.048,0,'triangle',14);break;
      case 'pop':this.note(59,.115,.125,0,'sine',-25);this.chime(83,.045);break;
      case 'click':this.note(81,.126,.075,0,'triangle',-5);break;
      case 'warning':this.note(62,.48,.11,0,'triangle');this.note(61,.38,.12,.35,'triangle');break;
      case 'audit':this.note(56,.29,.22,0,'triangle',-29);break;
      case 'stamp':this.note(49,.155,.081,0,'triangle',-12);break;
      case 'boost':this.note(48,.2,.14,0,'triangle');this.note(55,.2,.12,.11,'triangle');break;
      case 'hurt':this.note(52,.29,.18,0,'triangle',-24);this.note(48,.18,.09,.12,'square',-17);break;
      case 'wrap': [74,79,83,86].forEach((key,i)=>this.chime(key,.13,i*.05));break;
      case 'level':
      case 'gift': [67,71,74,79,83].forEach((key,i)=>this.chime(key,.12,i*.09));break;
      case 'victory': [67,71,74,79,83,81,79,86,91].forEach((key,i)=>this.chime(key,.15,i*.144));break;
      case 'loss': [62,58,55,50].forEach((key,i)=>this.note(key,.56,.13,i*.19,'triangle'));break;
    }
  }
  score(g:Game) {
    const n=Math.floor(g.frame/14);
    if(n===this.step || g.status!=='running')return;
    this.step=n;
    const position=n%32;
    const section=Math.floor(n/32)%4;
    const root=roots[Math.floor(position/8)]!;
    if(n%4===0)this.note(root,.5,.083,0,'triangle');
    if(n%4===2)this.note(root+7,.32,.045,0,'triangle');
    const lead=melody[(position+(section===2?16:0))%32]!;
    if(lead && section!==3)this.chime(lead,.042);
    if(g.foes.length>14 || g.hp<=2) {
      if(n%2===0)this.note(root+12,.22,.029,0,'triangle');
      else this.note(92,.045,.01,0,'triangle',-8);
    }
  }
}

export const FPS = 60, finish = 900 * FPS;
export const auditRadius=41;
export const halfWidth = 218, halfHeight = 88;
export type Point = { x: number; y: number };
type Kind = 'clerk' | 'chief' | 'express';
export type Foe = Point & {
  id: number; kind: Kind; health: number; boost: number; stun: number;
  rush: number; dx: number; dy: number; flash: number; post: Point | null;
};
export type EventType = 'peppermint' | 'pop' | 'wrap' | 'bell' | 'stamp' | 'hurt' |
  'boost' | 'gift' | 'victory' | 'loss' | 'level' | 'skate' | 'click' | 'heal' | 'warning' | 'audit';
export type Cue = Point & { type: EventType; path?: Point[]; count?: number };
const point = ({ x,y }:Point) => ({ x,y });
const distance = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);
const clamp = (x:number,limit:number) => Math.min(limit,Math.max(-limit,x));
export const scenarios = [
  ['First delivery', 'Cross your red ribbon to wrap Scrooge’s clerks.'],
  ['The bonus parcel', 'Reach the guarded present for a risky trade.'],
  ['Overtime', 'Watch for the chief’s stamp and the express lanes.'],
  ['Midnight rush', 'Bring the last few seconds home.']
] as const;

export const perks = {
  spool: ['Silk spool', 'Add 90 cm of ribbon for bigger loops.'],
  mint: ['Double mint', 'Fire one more peppermint in each volley.'],
  laces: ['Silver skates', 'Skate 12% faster. Your ribbon grows by 24 cm.'],
  cocoa: ['Hot cocoa', 'Gain one heart slot and heal three hearts.'],
  chime: ['Choir bells', 'Pull in bells from 30 cm farther away.'],
  sugar: ['Sugar rush', 'Fire 28% more often.'],
  paper: ['Carbon paper', 'Peppermints punch through one more clerk.'],
  bow: ['Velvet bow', 'Each full wrap gives another 0.24 s of protection.'],
  coal: ['Coal contract', 'Double volley damage. Lose 80 cm of ribbon.'],
  bonus: ['Holiday bonus', 'Add 135 cm of ribbon. Lose a heart slot.'],
  leave: ['Paid leave', 'Heal fully. Fire 20% less often.'],
  levy: ['Bell tax', 'Gain 2 heart slots. Bell reach shrinks by up to 24 cm.'],
  sprint: ['Fast post', 'Skate 20% faster. Lose a heart slot.'],
  overtime: ['Paid overtime', 'Fire 50% more often. Skate 8% slower.'],
  mail: ['Heavy mailbag', 'Add 66 cm of bell reach. Fire 10% less often.']
} as const;
export type Choice = keyof typeof perks;
export function start(seed:number, scenario=0, biscuit=false) {
  const game = {
    seed, scenario, biscuit, rng:seed,
    frame:[0,89*60,525*60,889*60][scenario] ?? 0,
    x:0,y:0, fx:1, fy:0, right:true, hp:5, max:5, invincible:0, hurt:0,
    speed:96, damage:1, shots:1, pierce:1, delay:20, cooldown:0,
    magnet:40, length:466, protection:40,
    xp:0, level:1, next:7, kills:0, wraps:0, best:0, caught:0,
    auditIn:scenario===2?130:100*FPS, audit:[] as Point[],
    spawn:90, serial:0, giftIn:78*60, gift:null as Point|null,
    trail:[] as Point[], foes:[] as Foe[], bells:[] as Point[],
    mints:[] as (Point & { dx:number; dy:number; hits:number; last:number })[],
    choices:[] as Choice[], history:[] as Choice[], trade:false,
    status:'running' as 'running'|'won'|'lost', cues:[] as Cue[],
  };
  if(biscuit) {
    game.length=315;
    game.shots=2;
    game.hp=game.max=4;
    game.magnet=50;
  }
  if (!scenario) {
    game.trail = [{x:43,y:0},{x:43,y:-49},{x:-23,y:-49},{x:-23,y:0}, {x:0,y:0}];
    spawn(game,'clerk',14,-28);
    spawn(game,'clerk',76,0);
    spawn(game,'clerk',-105,36);
    spawn(game,'clerk',138,-41);
    spawn(game,'clerk',-134,-52);
    spawn(game,'clerk',114,62);
    spawn(game,'clerk',-89,-38);
    game.bells.push({x:35,y:5},{x:59,y:6});
  } else {
    game.level = scenario*4;
    game.next = game.level*3+2;
    game.giftIn = scenario===1 ? 1 : 52*60;
    for (const perk of (['mint','paper','chime','laces','sugar','spool','cocoa','mint','bow','sugar','cocoa'] as const).slice(0,game.level-1)) {
      apply(game,perk);
    }
    for(let i=0;i<scenario*7+3;i++) {
      const a=6.28*i/(scenario*7+3);
      spawn(game,i%7===0?'chief':i%4===0?'express':'clerk', Math.sin(a)*(95+rand(game)*100),Math.cos(a)*(48+rand(game)*34));
    }
  }
  return game;
}
export type Game = ReturnType<typeof start>;
function rand(g:Game) {
  g.rng = (Math.imul(1664525,g.rng)+1013904223)>>>0;
  return g.rng/4294967296;
}
function spawn(g:Game,kind:Kind,x:number,y:number,post:Point|null=null) {
  g.foes.push({ x,y,kind,post, id:++g.serial, health: (kind==='chief'?4:1) + Math.floor(g.frame/25200), boost:0,
    stun:0, rush:kind==='express'?120:0, dx:0,dy:0,flash:0 });
}
function cue(g:Game,type:EventType,p:Point=g) {
  g.cues.push({type,...point(p)});
}
function draft(g:Game,trade:boolean) {
  const pool:Choice[] = trade ? ['coal','bonus','leave','levy','sprint','overtime','mail'] : ['spool','mint','laces','cocoa','chime','sugar','paper','bow'];
  const available = pool.filter(p=>{
    if(trade) {
      if(p==='coal')return g.length>=240;
      if(p==='levy')return g.magnet>12;
      if(p==='sprint' || p==='bonus')return g.max>1;
      return true;
    }
    return g.history.filter(c=>c===p).length < (p==='mint'||p==='laces'?3:4);
  });
  if(!trade && available.length<3) available.push('cocoa','spool','chime');
  g.trade=trade;
  while (g.choices.length<3 && available.length) {
    const choice=available.splice(Math.floor(rand(g)*available.length),1)[0];
    if(choice && !g.choices.includes(choice)) g.choices.push(choice);
  }
  cue(g,trade?'gift':'level');
}
function apply(g:Game,p:Choice) {
  g.history.push(p);
  switch (p) {
    case 'spool': g.length+=90; break;
    case 'mint': g.shots++; break;
    case 'laces': g.speed*=1.12; g.length+=24; break;
    case 'cocoa': g.max++; g.hp=Math.min(g.max,g.hp+3); break;
    case 'chime': g.magnet+=30; break;
    case 'sugar': g.delay/=1.28; break;
    case 'paper': g.pierce++; break;
    case 'bow': g.protection+=14; break;
    case 'coal': g.damage*=2; g.length=Math.max(160,g.length-80); break;
    case 'bonus': g.length+=135; g.max--; break;
    case 'leave': g.hp=g.max; g.delay*=1.25; break;
    case 'levy': g.max+=2; g.hp+=2; g.magnet=Math.max(12,g.magnet-24); break;
    case 'overtime': g.delay/=1.5; g.speed*=.92; break;
    case 'mail': g.magnet+=66; g.delay/=.9; break;
    case 'sprint': g.speed*=1.2; g.max--; break;
  }
  g.max=Math.max(1,g.max);
  g.hp=Math.min(g.hp,g.max);
}
export function select(g:Game,i:number) {
  const choice=g.choices[i];
  if(!choice)return;
  apply(g,choice);
  g.choices=[];
  g.invincible=Math.max(g.invincible,54);
}
function inside(p:Point,loop:Point[]) {
  let odd=false;
  let a=loop.at(-1)!;
  for(const b of loop) {
    if((a.y>p.y)!==(b.y>p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) odd=!odd;
    a=b;
  }
  return odd;
}
function remove(g:Game,f:Foe,wrapped:boolean) {
  f.health=0;
  g.kills++;
  cue(g,wrapped?'wrap':'pop',f);
  if(g.bells.length>=130)g.bells.shift();
  g.bells.push(point(f));
}
// Clip the tail by distance and snap the skates to a nearby earlier segment.
function trace(g:Game) {
  const trail=g.trail;
  if(trail.length && distance(g,trail.at(-1)!)<3)return;
  trail.push(point(g));
  let length=0,area=0;
  for(let i=trail.length-2;i>=0;i--) {
    const a=trail[i]!,b=trail[i+1]!;
    const len=distance(a,b);
    length+=len;
    if(length>g.length) {
      trail.splice(0,i+1);
      break;
    }
    area+=(a.x-g.x)*(b.y-g.y)-(b.x-g.x)*(a.y-g.y);
    if(length<60 || Math.abs(area)<850 || !len)continue;
    const t=Math.min(1,Math.max(0, ((g.x-a.x)*(b.x-a.x)+(g.y-a.y)*(b.y-a.y))/(len*len)));
    const close={x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
    if(distance(close,g)>6)continue;
    const loop=[close,...trail.slice(i+1)];
    let count=0;
    for(const f of g.foes)if(inside(f,loop)) {
      remove(g,f,true);
      count++;
    }
    g.trail=[point(g)];
    g.cues.push({type:'wrap',...point(g),path:loop,count});
    g.caught+=count;
    g.wraps++;
    g.best=Math.max(count,g.best);
    if(count) g.invincible=Math.max(g.protection,g.invincible);
    if(count>=3 && g.hp<g.max) {
      g.hp++;
      cue(g,'heal');
    }
    break;
  }
}
function wave(g:Game) {
  if(--g.giftIn<=0) {
    for(const f of g.foes)f.post=null;
    g.giftIn=90*60;
    const x=g.x>0?-144:144,y=rand(g)>.5?46:-46;
    g.gift={x,y};
    for(const offset of [-24,0,24])spawn(g,'chief',x+offset,y-8,{x:x+offset,y:y-8});
  }
  if(--g.spawn>0 || g.foes.length>85)return;
  const phase=g.frame/finish;
  const rush=(g.frame%3600)>2650;
  g.spawn=Math.ceil((rush?39:77)/(1+phase*3.4));
  let x:number,y:number;
  do {
    const side=rand(g)<.5?-1:1;
    if(rand(g)<.67) {x=rand(g)*420-210;y=side*halfHeight;}
    else {x=side*halfWidth;y=rand(g)*168-84;}
  } while(distance(g,{x,y})<95);
  const roll=rand(g);
  const kind=g.frame>900 && roll<.13?'chief':g.frame>1800 && roll<.31?'express':'clerk';
  spawn(g,kind,x,y);
}

export const size=(f:Foe)=>f.kind==='chief'?11:7;
function damage(g:Game) {
  g.hp--;
  g.invincible=102;g.hurt=21;
  cue(g,'hurt');
  if(!g.hp) {
    g.status='lost';
    cue(g,'loss');
  }
}
// A fixed schedule of audits marks the current route, giving two seconds to move.
function audit(g:Game) {
  if(--g.auditIn===120) {
    g.audit=[point(g)];
    const n=g.frame>600*FPS ? 2 : 1;
    const direction=g.x>0?-1:1;
    for(let i=1;i<=n;i++)g.audit.push({x:g.x+direction*79*i,y:g.y*.7});
    cue(g,'warning');
  }
  if(g.auditIn>0)return;
  for(const p of g.audit) {
    cue(g,'audit',p);
    for(const f of g.foes)if(distance(f,p)<auditRadius)f.boost=150;
    if(!g.invincible && distance(g,p)<auditRadius)damage(g);
  }
  g.audit=[];
  g.auditIn=(g.frame<450*FPS?30:20)*FPS;
}
function advance(g:Game) {
  for(const f of g.foes) {
    if(!f.health) continue;
    if(f.flash) f.flash--;
    if(f.boost) f.boost--;
    if(f.stun) {f.stun--;continue;}
    const target=f.post && g.gift && distance(g,f.post)>54 ? f.post : g;
    const d=distance(target,f)||1;
    let speed=(f.kind==='chief'?14:19)+g.frame/finish*20;
    if(f.kind==='chief' && (g.frame+f.id*19)%180===0) {
      cue(g,'boost',f);
      for(const p of g.foes) if(p!==f && distance(f,p)<70)p.boost=95;
    }
    if(f.kind==='express') {
      f.rush--;
      if(f.rush===60) {f.dx=(g.x-f.x)/d; f.dy=(g.y-f.y)/d;}
      if(f.rush===30)cue(g,'stamp',f);
      if(f.rush===0)f.rush=168;
      if(f.rush<=60) {
        if(f.rush<=30){f.x+=f.dx*2.85;f.y+=f.dy*2.85;}
        speed=0;
      }
    }
    if(f.boost) speed*=2.2;
    f.x+=(target.x-f.x)/d*speed/FPS;
    f.y+=(target.y-f.y)/d*speed/FPS;
  }
  for(let i=0;i<g.foes.length;i++) {
    const f=g.foes[i]!;
    for(let j=i+1;j<g.foes.length;j++) {
      const p=g.foes[j]!;
      if(Math.abs(p.x-f.x)>23 || Math.abs(p.y-f.y)>23)continue;
      const dx=f.x-p.x,dy=f.y-p.y;
      const d=Math.hypot(dx,dy)||1;
      const force=(size(f)+size(p)-d)*.36/d;
      if(force<=0)continue;
      const weight=(a:Foe)=>a.kind==='chief'||a.boost ? 2.5 : 1;
      const ratio=2*weight(p)/(weight(f)+weight(p));
      f.x+=dx*force*ratio;f.y+=dy*force*ratio;
      p.x-=dx*force*(2-ratio);p.y-=dy*force*(2-ratio);
    }
    f.x=clamp(f.x,halfWidth);f.y=clamp(f.y,halfHeight);
    if(f.health && distance(g,f)<size(f)+4 && !g.invincible) {
      damage(g);
      f.stun=53;
      if(!g.hp)return;
    }
  }
}
function shoot(g:Game) {
  if(--g.cooldown<=0) {
    g.cooldown=Math.max(3,Math.round(g.delay));
    cue(g,'peppermint');
    for(let i=0;i<g.shots;i++) {
      const angle=Math.atan2(g.fy,g.fx)+.19*(i-(g.shots-1)/2);
      g.mints.push({...point(g),dx:Math.cos(angle)*4,dy:Math.sin(angle)*4,hits:g.pierce,last:-1});
    }
  }
  g.mints=g.mints.filter(m=>{
    m.x+=m.dx;m.y+=m.dy;
    for(const f of g.foes) {
      if(f.health<=0 || f.id===m.last || distance(m,f)>size(f)+4)continue;
      m.last=f.id;
      f.health-=g.damage;
      f.flash=7;
      if(f.health<=0)remove(g,f,false);
      else {f.x+=m.dx*.65;f.y+=m.dy*.65;cue(g,'stamp',f);}
      if(!--m.hits)return false;
    }
    return Math.abs(m.x)<halfWidth+8 && Math.abs(m.y)<halfHeight+8;
  });
}
export function tick(g:Game,x:number,y:number) {
  g.cues=[];
  if(g.status!=='running'||g.choices.length)return;
  if(++g.frame>=finish) {
    g.status='won';
    g.foes=[];g.mints=[];g.audit=[];
    cue(g,'victory');
    return;
  }
  if(g.invincible) g.invincible--;
  if(g.hurt)g.hurt--;
  const magnitude=Math.hypot(x,y);
  if(magnitude>.01) {
    g.fx=x/magnitude;g.fy=y/magnitude;
    if(x)g.right=x>0;
    const travel=g.speed*Math.min(1,magnitude)/FPS;
    g.x=clamp(g.x+g.fx*travel,halfWidth);g.y=clamp(g.y+g.fy*travel,halfHeight);
    if(g.frame%7===0)cue(g,'skate');
    trace(g);
  }
  wave(g);
  shoot(g);
  g.foes=g.foes.filter(f=>f.health>0);
  audit(g);
  if(g.hp>0)advance(g);
  if(g.hp<=0)return;
  g.bells=g.bells.filter(b=>{
    const d=distance(b,g);
    if(d<9) {g.xp++;cue(g,'bell',b);return false;}
    if(d<g.magnet) {b.x+=(g.x-b.x)*4/d;b.y+=(g.y-b.y)*4/d;}
    return true;
  });
  if(g.gift && distance(g.gift,g)<15) {
    g.gift=null;
    draft(g,true);
  } else if(g.xp>=g.next) {
    g.level++;
    if(g.hp<g.max) {g.hp++;cue(g,'heal');}
    g.xp-=g.next;
    g.next=Math.round(g.next*1.21+1);
    draft(g,false);
  }
}

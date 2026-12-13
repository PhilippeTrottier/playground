import { artSet, block, disk, lamps, pose, sceneryHeight, sceneryWidth, village } from './art.ts';
import { auditRadius, type Cue, type Game, type Point } from './core.ts';

type Brush=CanvasRenderingContext2D;
type Effect = Cue & { age:number; life:number };
type Trail = { path:Point[]; age:number };
const cream='#fff6d8', red='#d61d44', gold='#ffdc53', dark='#342647';
const nearest=Math.round;
function line(c:Brush,path:Point[],color:string,width:number,yOffset=0) {
  for(let i=1;i<path.length;i++) {
    const a=path[i-1]!,b=path[i]!;
    const steps=Math.ceil(Math.max(Math.abs(b.x-a.x),Math.abs(b.y-a.y)))||1;
    for(let j=0;j<=steps;j++) {
      block(c, a.x+(b.x-a.x)*j/steps-Math.floor(width/2),
        a.y+(b.y-a.y)*j/steps-Math.floor(width/2)+yOffset,width,width,color);
    }
  }
}
function spark(c:Brush,x:number,y:number,n=2,color=cream) {
  block(c,x-n,y,2*n+1,1,color);
  block(c,x,y-n,1,2*n+1,color);
  block(c,x,y,1,1,'#fff');
}
function halo(c:Brush,x:number,y:number,r:number,color:string) {
  const grad=c.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color);
  grad.addColorStop(1,'transparent');
  c.fillStyle=grad;
  c.fillRect(x-r,y-r,r*2,r*2);
}
function label(c:Brush,text:string,x:number,y:number,color=cream) {
  c.font='bold 9px monospace';
  c.textAlign='center';
  c.lineJoin='round';
  c.strokeStyle=dark;
  c.lineWidth=3;
  c.strokeText(text,nearest(x),nearest(y));
  c.fillStyle=color;
  c.fillText(text,nearest(x),nearest(y));
}
function ring(c:Brush,x:number,y:number,r:number,color:string,dots=28) {
  for(let i=0;i<dots;i++) {
    const a=i*6.283/dots;
    block(c,x+r*Math.cos(a),y+r*Math.sin(a),2,2,color);
  }
}
function ribbon(c:Brush,path:Point[]) {
  line(c,path,'#7e799f',4,1);
  line(c,path,'#982643',4);
  line(c,path,'#ef3145',3,-1);
  line(c,path,'#ff8970',1,-1);
  for(let i=0;i<path.length;i+=3) {
    const p=path[i]!;
    block(c,p.x-1,p.y-1,2,2,'#ffd699');
  }
  const head=path[0];
  if(head) {
    disk(c,head.x,head.y,4,4,'#812243');
    disk(c,head.x,head.y-1,3,3,gold);
    block(c,head.x-1,head.y-2,2,2,'#fff');
  }
}
function arrow(c:Brush,g:Game) {
  const x=g.x+g.fx*17,y=g.y+g.fy*17;
  const pts=[-1,1].map(s=>({x:x-4*g.fx+4*s*g.fy,y:y-4*g.fy-4*s*g.fx}));
  pts.splice(1,0,{x,y});
  line(c,pts,'#522443',3);
  line(c,pts,gold,1,-1);
}

export function makePainter(canvas:HTMLCanvasElement) {
  const context=canvas.getContext('2d',{alpha:false});
  if(!context)throw new Error('The ice rink needs Canvas 2D.');
  const c=context; const bg=village();
  const art=artSet();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let scale=1, time=0, shake=0, stride=0, moving=0;
  let effects:Effect[]=[], loops:Trail[]=[];
  function resize() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    scale=Math.min(w/500,h/276)||1;
    canvas.width=Math.max(1,Math.ceil(w/scale));
    canvas.height=Math.max(1,Math.ceil(h/scale));
  }
  resize();
  function pointer(x:number,y:number) {
    const bounds=canvas.getBoundingClientRect();
    return {x:(x-bounds.left)/scale-canvas.width/2,y:(y-bounds.top)/scale-canvas.height/2};
  }
  function trigger(cue:Cue) {
    if(cue.type==='skate')moving=10;
    if(cue.path)loops.push({path:cue.path,age:0});
    if(cue.type==='hurt')shake=10;
    if(cue.type==='wrap' && !cue.path)shake=Math.max(shake,4);
    const life=cue.type==='wrap'||cue.type==='boost'?35:cue.type==='hurt'?32:cue.type==='skate'?22:15;
    effects.push({...cue,age:0,life});
  }
  function reset() {
    effects=[];loops=[];shake=0;time=0;moving=0;
  }
  function render(g:Game,seconds:number,active:boolean,ready:boolean) {
    const delta=seconds*60,calm=reduced.matches;
    if(active || ready || g.status==='won')time+=delta;
    if(active || ready || g.status!=='running') {
      shake=Math.max(0,shake-delta);
      moving=Math.max(0,moving-delta);
      if(moving)stride+=delta*.17;
      effects=effects.filter(e=>(e.age+=delta)<e.life);
      loops=loops.filter(e=>(e.age+=delta)<24);
    }
    const cx=nearest(canvas.width/2),cy=nearest(canvas.height/2);
    c.setTransform(1,0,0,1,cx+(calm?0:nearest(Math.sin(time*2)*shake*.28)),cy+(calm?0:nearest(Math.cos(time*2)*shake*.22)));
    c.imageSmoothingEnabled=false;
    c.fillStyle='#314063';
    c.fillRect(-cx-4,-cy-4,2*cx+9,2*cy+9);
    c.drawImage(bg,-sceneryWidth/2,-sceneryHeight/2);
    const clock=calm?40:time;
    for(const x of lamps)for(const y of [-123,94]) {
      halo(c,x,y,17+Math.sin(clock*.08+x),'#ffb9368a');
      block(c,x-1,y-1,3,3,'#fffacd');
    }
    for(const side of [-1,1]) {
      // A robin takes a short hop between the fence posts.
      const beat=(clock+side*312+560)%560;
      const x=side*(100+(beat<25?beat*.52:beat<280?13:beat<305?13-(beat-280)*.52:0));
      const y=-109-(beat%280<25?Math.sin(beat%280/25*Math.PI)*5:0);
      disk(c,x,y,4,3,'#59324a');disk(c,x-side,y+1,3,2,'#f38a46');
      block(c,x-side*2,y-2,1,1,cream);block(c,x+4*side,y-1,2,2,'#6b3a43');
      block(c,x-side*5,y,2,1,gold);
    }
    for(let i=0;i<8;i++) {
      const x=i*61-233;
      const y=-137-(i%2)*4;
      c.globalAlpha=.4;
      for(let k=0;k<4;k++) {
        const t=(clock*.18+9*k+i*4)%36;
        disk(c,x+Math.sin(t*.29)*2+t*.24,y-t,2+Math.floor(t/9),2+Math.floor(t/11),'#d8ecff');
      }
    }
    c.globalAlpha=1;
    for(let i=0;i<35;i++) {
      const x=((i*137)%426)-211,y=((i*83)%173)-86;
      const power=Math.sin(i*51+clock*.042);
      if(power>.94)spark(c,x,y,power>.985?2:1,'#f5ffff');
    }
    if(g.gift && g.status!=='won') {
      const {x,y}=g.gift;
      halo(c,x,y,30,'#ffcc55ce');
      disk(c,x,y+7,11,3,'#947a8c');
      c.drawImage(art.gift,nearest(x)-10,nearest(y)-10+nearest(Math.sin(clock*.12)*2));
      label(c,'TRADE',x,y-16);
    }
    if(g.frame>=18000) {
      const evening=Math.min(1,(g.frame-18000)/32000);
      c.globalAlpha=evening;
      c.fillStyle='#2c317c38';
      c.fillRect(-cx,-cy,2*cx,2*cy);
      for(const x of lamps)for(const y of [-95,95])halo(c,x,y,54,'#ffcf658c');
      c.globalAlpha=1;
    }
    for(const {x,y} of g.audit) {
      const redInk='#aa2945';
      c.globalAlpha=.14+(120-g.auditIn)*.001;
      disk(c,x,y,auditRadius,auditRadius,redInk);
      c.globalAlpha=1;
      ring(c,x,y,auditRadius,redInk,68);
      ring(c,x,y,Math.ceil(auditRadius*g.auditIn/120),cream,46);
      label(c,'AUDIT!',x,y+3,'#ff9478');
    }
    for(const e of loops) {
      const p=e.path;
      c.globalAlpha=(1-e.age/24)*.85;
      c.fillStyle='#fff6b4';
      c.beginPath();
      for(const v of p)c.lineTo(v.x,v.y);
      c.closePath();c.fill('evenodd');
      line(c,p,'#ffb522',3);
      line(c,p,cream,2,-1);
      c.globalAlpha=1;
    }
    for(const e of effects) {
      if(e.type==='skate') {
        c.globalAlpha=1-e.age/e.life;
        block(c,e.x-4,e.y+4,3,1,cream);block(c,e.x+2,e.y+4,4,1,cream);
      }
    }
    c.globalAlpha=1;
    if(g.status!=='won')ribbon(c,g.trail);
    for(const f of g.foes) {
      if(f.kind==='express' && f.rush<=60 && f.rush>30) {
        for(let j=0;j<85;j+=5) {
          const x=f.x+f.dx*j,y=f.y+f.dy*j;
          if(Math.abs(x)<218 && Math.abs(y)<88)block(c,x,y,3,3,'#c54144');
        }
        label(c,'!',f.x,f.y-18,gold);
      }
      if(f.boost)ring(c,f.x,f.y,11,'#f89528',11);
      if(f.kind==='chief' && (g.frame+f.id*19)%180>137)ring(c,f.x,f.y,70,'#9b4d86',42);
    }
    for(const [i,b] of g.bells.entries()) {
      const y=nearest(b.y+Math.sin(i*3+clock*.11));
      c.drawImage(art.bell,nearest(b.x)-5,y-5);
      if(Math.sin(clock*.12+i)>.93)spark(c,b.x+3,y-5,1);
    }
    for(const m of g.mints) {
      block(c,m.x-m.dx-2,m.y-m.dy-1,4,3,'#fff5bc');
      c.drawImage(art.mint[Math.floor(clock/3)%4]!,nearest(m.x)-5,nearest(m.y)-5);
    }
    const people=g.status==='won'?[]:[...g.foes.toSorted((a,b)=>a.y-b.y),g];
    for(const p of people) {
      if('hp' in p) {
        if(g.invincible)ring(c,g.x,g.y-5,17,cream);
        pose(c,g,art,p,moving?stride:(Math.sin(clock*.08)>0?0:1));
      } else {
        pose(c,g,art,p,p.stun?0:clock*(p.boost?.23:.105)+p.id);
        if(p.boost) {
          for(let i=0;i<2;i++)block(c,p.x-6+i*5,p.y-18-(clock*.4+i*7)%7,2,3,'#ff9f30');
        }
      }
    }
    if(g.status!=='won')arrow(c,g);
    for(const e of effects) {
      const {x,y,type,age}=e,t=age/e.life;
      if(type==='skate' || type==='peppermint')continue;
      if(type==='audit') {
        ring(c,x,y,auditRadius,'#b5344e',96);
        ring(c,x,y,auditRadius-4,'#b5344e',96);
        label(c,'STAMPED',x,y+2);
        continue;
      }
      if(type==='boost') {
        ring(c,x,y,70*t,'#91487e');
        label(c,'OVERTIME!',x,y-22-8*t);
        continue;
      }
      if(type==='click') {
        ring(c,x,y,4+t*14,'#fff',14);
        spark(c,x,y,2,'#df3953');
        continue;
      }
      if(type==='wrap' && !e.path) {
        c.drawImage(art.gift,nearest(x)-10,nearest(y-12-12*Math.sin(t*Math.PI)));
      }
      if(type==='wrap' && e.path) {
        label(c,e.count?'WRAPPED ×'+e.count:'BOW!',x,y-26-8*t,gold);
      }
      if(type==='heal')label(c,'+1 HEART',x,y-14-3*t,'#ffde95');
      if(type==='hurt')label(c,'−1',x,y-20-12*t,'#ff9778');
      if(calm)continue;
      const n=type==='pop'?10:type==='wrap'?9:4;
      for(let i=0;i<n;i++) {
        const a=i*2.4+age*.04,r=t*(14+i%3*5);
        const px=x+r*Math.cos(a),py=y-6+r*Math.sin(a)+8*t*t;
        if(type==='bell')spark(c,px,py,1,gold);
        else block(c,px,py,t>.7?1:3,2,[cream,gold,'#e13450'][i%3]!);
      }
    }
    if(g.hurt>10 && !calm) {
      c.fillStyle='#d0193521';
      c.fillRect(-cx,-cy,2*cx,2*cy);
    }
    for(let i=0;i<(calm?36:150);i++) {
      const x=((i*431+clock*.11*(1+i%2))%(canvas.width+20))-cx-10+Math.sin(clock*.016+i)*4;
      const y=((i*79+clock*.16*(1+i%3))%(canvas.height+12))-cy-6;
      if(i%17===0)spark(c,x,y,1,'#fff');
      else block(c,x,y,i%4===0?2:1,i%4===0?2:1,'#ffffffc9');
    }
    if(g.status==='won') {
      for(let i=0;i<6;i++) {
        const t=(clock+i*53)%90/90;
        const x=(i%2===0?-1:1)*(149+(i*43)%64),y=(i*53)%145-76;
        const color=[red,gold,cream][i%3]!;
        c.globalAlpha=1-t;
        for(let j=0;j<15;j++) {
          const a=j*Math.PI*2/15,r=42*Math.sqrt(t);
          spark(c,x+Math.cos(a)*r,y+Math.sin(a)*r+t*t*23,1,color);
        }
      }
      c.globalAlpha=1;
      // The last delivery crosses the rink in a sleigh.
      const x=calm?15:nearest(clock*.91%(canvas.width+128))-cx-18;
      const y=-61+nearest(Math.sin(clock*.06)*2);
      disk(c,x,y+3,28,3,'#6c86a5');
      for(let i=0;i<3;i++) {
        const gx=x-36-i*22;
        c.drawImage(art.gift,gx-10,y-12+nearest(Math.sin(clock*.15+i)*2));
        block(c,gx+9,y,5,1,gold);
      }
      c.drawImage(art.biscuit[Math.floor(clock/7)%4]!,x-33,y-39);
      c.drawImage(art.hero[Math.floor(clock/7)%4]!,x-12,y-39);
      block(c,x-24,y-10,48,10,'#7e233b');
      block(c,x-23,y-9,46,6,red);
      block(c,x-25,y-11,50,2,gold);
      block(c,x-15,y,2,3,dark);block(c,x+15,y,2,3,dark);
      block(c,x-25,y+2,52,2,gold);
      block(c,x+26,y-2,2,5,gold);
      block(c,x+24,y-3,3,2,gold);
      for(let i=-2;i<=2;i++)spark(c,x+i*9,y-6,2,gold);
      for(let i=0;i<164;i++) {
        const x=(i*57+8*Math.sin(clock*.06+i))%490-245,y=(i*67+clock*(1+i%3)*.72)%290-145;
        block(c,x,y,3,1+i%4,[red,cream,gold,'#1aa16e'][i%4]!);
      }
    }
  }
  return { render,trigger,pointer,resize,reset };
}

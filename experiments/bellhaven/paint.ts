import { onTrack, random, stops, trackFor, type Game, type MapData, type Point, type Track, type Train } from './core.ts';

type Pen = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const ink = '#18363c', gold = '#ffda55', ivory = '#fff8df';

function oval(c: Pen, x: number, y: number, r: number, color: string, h = r) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, tau);
  c.fill();
}

function rect(c: Pen, x: number, y: number, w: number, h: number, color: string, corner = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, corner);
  c.fill();
}

function path(c: Pen, d: string, color: string, stroke = 0) {
  if (stroke) {
    c.lineWidth = stroke;
    c.strokeStyle = color;
    c.stroke(new Path2D(d));
  } else {
    c.fillStyle = color;
    c.fill(new Path2D(d));
  }
}

function line(c: Pen, d: Path2D, color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(d);
}

export const signs = [
  'M0 17 C-38 -7 -11 -27 0 -12 C11 -27 38 -7 0 17Z',
  'M0 -20 L6 -7 20 -6 10 4 13 18 0 11 -13 18 -10 4 -20 -6 -6 -7Z',
  'M5 -18 A18 18 0 1 0 18 5 A16 16 0 0 1 5 -18',
  'M-14 13 Q-24 -14 17 -18 Q20 18 -10 16 L9 -10Z',
  'M0 -20 L17 0 0 20 -17 0Z',
  'M-4 -20 Q9 -13 9 -2 L14 -9 Q26 15 0 19 Q-24 18 -14 -6 L-9 0 Q-1 -10 -4 -20',
  'M-6 -8 C-20 -28 20 -28 6 -8 C25 -21 29 11 10 5 C27 22 -6 26 0 10 C-7 30 -28 9 -10 4 C-31 8 -21 -21 -6 -8',
  'M-3 -10 H3 V-5 H12 V0 H3 V12 Q10 11 12 6 L8 5 19 0 Q20 15 0 20 Q-20 15 -19 0 L-8 5 -12 6 Q-10 11 -3 12 V0 H-12 V-5 H-3Z',
];
const symbols = signs.map(d => new Path2D(d));

export function badge(c: Pen, id: number, x: number, y: number, size = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  oval(c, 0, 2, 33, ink);
  oval(c, 0, 0, 30, ivory);
  oval(c, 0, 0, 26, stops[id]!.color);
  c.fillStyle = id === 1 ? '#553216' : '#fffced';
  c.fill(symbols[id]!);
  if (id === 6) oval(c, 0, 0, 5, '#ffc54d');
  if (id === 7) {
    oval(c, 0, -12, 7, ivory);
    oval(c, 0, -12, 3, ink);
  }
  c.restore();
}

const colors = [
  ['#a4ce85','#81ba78','#448857','#367760','#cee084','#f48854'],
  ['#efc779','#eeb86c','#ba7849','#437963','#f39839','#dc5842'],
  ['#a6c9bb','#8dbbaa','#558d7f','#2e6d63','#e9aed2','#b577cf'],
  ['#eb9962','#d98659','#ac6352','#5a7658','#edb536','#cc5144'],
  ['#cada8c','#acc975','#719c5a','#35836a','#f3d548','#f49444'],
  ['#cda3c5','#b18bb5','#8c7292','#555e85','#faafa4','#b8507c'],
  ['#ffc693','#ea9d87','#b67879','#58716c','#ffd097','#ec6367'],
  ['#80aab3','#7292a3','#496981','#304f65','#84c4ad','#e87e6a'],
] as const;

function tree(c: Pen, x: number, y: number, s: number, hue: string, fir: boolean) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  oval(c, 4, 0, 13, '#113e3e30', 6);
  rect(c,-2,-14,4,15,'#815339');
  if (fir) {
    path(c,'M0 -39 L-13 -9 Q0 -4 13 -9Z',hue);
    path(c,'M0 -39 L-6 -13 -13 -9Z','#fff6bb52');
    path(c,'M0 -39 L4 -12 13 -9Z','#173d4838');
  } else {
    oval(c,0,-18,13,'#2146394d',16);
    oval(c,-1,-21,13,hue,15);
    oval(c,-5,-26,7,'#fffcb944',6);
    path(c,'M-11 -13 Q2 -9 11 -24 Q11 -3 -7 -8Z','#153c482e');
  }
  c.restore();
}

function house(c: Pen, x: number, y: number, h: number, paint: string) {
  c.save();
  c.translate(x,y);
  c.scale(h,h);
  oval(c,5,2,30,'#26393335',10);
  rect(c,-23,-29,46,32,'#a06844',2);
  rect(c,-22,-28,44,28,'#ffde9f');
  rect(c,-22,-28,13,28,'#d69a69');
  rect(c,2,-12,7,13,'#824d34');
  for (const dx of [-17,-6,13]) {
    rect(c,dx,-15,6,9,'#465958');
    rect(c,dx+1,-14,4,5,'#fff0a0');
  }
  path(c,'M-28 -19 L-15 -39 H17 L28 -19Z','#87453d');
  path(c,'M-28 -23 L-15 -42 H17 L28 -23Z',paint);
  path(c,'M-28 -23 L-15 -42 -7 -23Z','#712d393f');
  rect(c,-15,-43,33,3,'#ffd39a',1);
  rect(c,6,-49,6,14,'#9e5941');
  rect(c,5,-50,8,3,'#ffdec0');
  c.restore();
}

function railPath(track: Track) {
  const shape = new Path2D();
  const { points } = track;
  for (let i = 0; i < points.length; i += 4) shape.lineTo(points[i]!.x, points[i]!.y);
  shape.lineTo(points.at(-1)!.x, points.at(-1)!.y);
  return shape;
}

function landscape(c: Pen, g: Game, tracks: Track[]) {
  const rand = random(g.seed ^ (g.shift * 577));
  const [base, lawn, hedge, pine, leaf, fruit] = colors[g.shift]!;
  const closeToLine = (x: number, y: number) => tracks.some(t => {
    for (let i=0; i<t.points.length; i+=12) {
      const p = t.points[i]!;
      if ((x-p.x)**2 + (y-p.y)**2 < 68*68) return true;
    }
    return false;
  });
  rect(c,0,0,800,800,base);
  for (let i=0; i<36; ++i) oval(c,rand()*800,rand()*800,40+rand()*160,lawn,40+rand()*75);
  for (let i=0; i<1400; ++i) oval(c,rand()*800,rand()*800,1+rand()*4,i%3 ? '#fff39237':'#123d4430',1.4);
  const river = new Path2D('M-80 670 C180 780 282 583 535 676 S875 540 743 439 S401 347 421 208 S480 34 443 -64');
  c.save();
  c.translate(400,400);
  c.rotate(g.shift % 2 ? Math.PI : 0);
  c.translate(-400,-400);
  for (const [width,color] of [[112, hedge],[101,'#ffdf9c'],[83,'#479da0'],[72,'#6fd2c5']] as const) line(c,river,color,width);
  c.lineWidth = 59;
  for (let i=0; i<900; i++){
    const x=rand()*800, y=rand()*800;
    const p = new DOMPoint(x,y).matrixTransform(c.getTransform());
    if (c.isPointInStroke(river,p.x,p.y)) oval(c,x,y,4+rand()*11,'#fff9ce66',1.3);
  }
  c.restore();
  for (let group=0; group<64; ++group) {
    const x=rand()*800, y=rand()*800;
    for (let i=0; i<6; i++) {
      const dx=x+rand()*70, dy=y+i*8;
      if (closeToLine(dx,dy)) continue;
      const dry = g.shift%2 === 0 ? {x: dx, y: dy} : {x: 800-dx, y: 800-dy};
      c.lineWidth = 105;
      const scale = c.getTransform().a;
      if (c.isPointInStroke(river,dry.x*scale,dry.y*scale)) continue;
      if(i===2 && group%3 === 0) house(c,dx,dy,.9,fruit);
      else tree(c,dx,dy,.65+rand()*.65, [pine,pine,leaf,hedge,fruit][Math.floor(rand()*5)]!,i%3===0);
    }
  }
  const overRiver=(p:Point) => {
    const scale = c.getTransform().a;
    c.lineWidth=117;
    return c.isPointInStroke(river,(g.shift%2 ? 800-p.x : p.x)*scale,(g.shift%2 ? 800-p.y : p.y)*scale);
  };
  for (const t of tracks) {
    const d = railPath(t);
    for(let j=0; j<t.length; j+=8){
      const p=onTrack(t,j), b=onTrack(t,j+5);
      if(!overRiver(p)) continue;
      c.save();
      c.translate(p.x,p.y);
      c.rotate(Math.atan2(b.y-p.y,b.x-p.x));
      rect(c,-5,-21,11,48,'#10414d75');
      rect(c,-5,-23,10,46,'#7e4c37');
      rect(c,-4,-22,7,44,'#dfa167');
      if(j%32===0) for (const dir of [-1,1]) {
        oval(c,0,dir*22,5,ink);
        oval(c,-1,dir*22,3.5,'#ffe3a5');
      }
      c.restore();
    }
    line(c,d,'#213a402f',35);
    line(c,d,'#dbbd83',31);
    line(c,d,'#614636',22);
    c.setLineDash([5,7]);
    line(c,d,'#cf9760',28);
    c.setLineDash([]);
    line(c,d,ink,17);
    line(c,d,'#dec9a2',13);
    line(c,d,'#5c5149',8);
  }
  const dock = g.map.entry.points[0]!;
  rect(c,dock.x-36,dock.y-30,72,60,ink,18);
  rect(c,dock.x-31,dock.y-26,62,52,'#ce6947',14);
  rect(c,dock.x-26,dock.y-20,52,40,'#3e3c42',10);
  for (const s of g.map.stations) {
    house(c,s.x,s.y-9,1.25,'#d65340');
    rect(c,s.x-43,s.y+3,86,20,'#744633',6);
    rect(c,s.x-43,s.y-2,86,19,'#efc584',6);
    for(const side of [-1,1]){
      rect(c,s.x+side*43-3,s.y-19,6,34,ink,2);
      oval(c,s.x+side*43,s.y-19,7,ink);
      oval(c,s.x+side*43,s.y-19,4.5,'#ffc159');
    }
  }
}

export type Effect = { kind: string; p: Point; age: number; badge?: number };

function trainBody(c: Pen, t: Track, at: number, id: number, mail: boolean, moving: boolean, incoming?: Track) {
  const p = onTrack(t,at);
  // Aim the carriage along the actual line it just traversed, even through a tight fork.
  const rear = incoming && at<36 ? onTrack(incoming, incoming.length+at-36) : onTrack(t,at-36);
  const nose = onTrack(t,at+7);
  const angle = Math.atan2(nose.y-rear.y,nose.x-rear.x);
  c.save();
  c.translate(p.x,p.y);
  c.rotate(angle);
  rect(c,-58,-19,95,47,'#16363d66',10);
  rect(c,-55,-23,88,46,ink,8);
  rect(c,-49,-19,79,38,stops[id]!.color,6);
  for(const k of [-1,1]){
    rect(c,-49,19*k-3,71,6,'#e09c46',2);
    rect(c,-53,22*k-3,23,6,ink,2);
    rect(c,-6,22*k-3,21,6,ink,2);
  }
  rect(c,-52,-24,33,48,ink,4);
  rect(c,-49,-20,23,40,'#dd7550',4);
  rect(c,-45,-16,12,32,'#ffc760',3);
  rect(c,-43,-14,7,28,'#476775',2);
  rect(c,-46,-2,16,4,'#ffc760',1);
  rect(c,29,-21,8,42,'#aa4130',2);
  rect(c,35,-15,5,30,ink,2);
  oval(c,33,0,10,ink);
  oval(c,33,0,6,'#f8de89');
  oval(c,33,0,4,'#585c56');
  if (moving) for (let i=0; i<4; ++i) {
    const n = (at/39 + i/4)%1;
    c.globalAlpha = (1-n)*.8;
    oval(c,30-101*n,-18-27*n,5+n*10,ivory);
  }
  c.restore();
  badge(c,id,p.x,p.y,.84);
  if(mail){
    rect(c,p.x-16,p.y-46,32,21,ink,3);
    rect(c,p.x-13,p.y-43,26,15,gold,2);
    c.save();
    c.translate(p.x,p.y-42);
    path(c,'M-13 0 L0 9 13 0',ink,2);
    c.restore();
  }
}

function switchPlate(c: Pen, p: Point, spring: boolean, active: Track) {
  const tip = active.points[32]!;
  const marker=active.points[71]!, ahead=active.points[81]!;
  c.save();
  c.translate(marker.x,marker.y);
  c.rotate(Math.atan2(ahead.y-marker.y,ahead.x-marker.x));
  path(c,'M-13 -16 L14 0 -13 16 -7 0Z',ink);
  path(c,'M-9 -10 L9 0 -9 10 -4 0Z',gold);
  c.restore();
  c.save();
  c.translate(p.x,p.y);
  oval(c,0,4,37,'#123a418c');
  oval(c,0,0,35,ink);
  oval(c,0,-2,30,spring ? '#dc6a25' : gold);
  c.rotate(Math.atan2(tip.y-p.y,tip.x-p.x));
  path(c,'M-17 -6 L1 -6 1 -17 21 0 1 17 1 6 -17 6Z',spring? ivory:ink);
  c.restore();
  if(spring){
    rect(c,p.x-38,p.y+15,42,22,ink,8);
    c.save();
    c.translate(p.x-33,p.y+26);
    path(c,'M0 0 L5 -5 10 5 15 -5 20 5 25 -5 30 0',gold,3);
    c.restore();
  }
}

export function position(map: MapData, train: Train, time: number) {
  return onTrack(trackFor(map, train), (time-train.start)*map.speed);
}

export function renderer(canvas: HTMLCanvasElement, g: Game) {
  const c = canvas.getContext('2d');
  const paper = document.createElement('canvas');
  const under = paper.getContext('2d');
  if (!c || !under) return null;
  const scale = Math.min(2,Math.max(1,Math.ceil(canvas.clientWidth*window.devicePixelRatio/800)));
  canvas.width=canvas.height=paper.width=paper.height=scale*800;
  c.scale(scale,scale);
  under.scale(scale,scale);
  under.lineCap='round';
  const map=g.map;
  const all=[map.entry, ...map.forks.flatMap(f=>f.paths)];
  const drawn=new Map(all.map(t=>[t,railPath(t)]));
  landscape(under,g,all);
  c.lineJoin='round';
  c.lineCap='round';
  return (effects: Effect[], motion: boolean) => {
    c.drawImage(paper,0,0,800,800);
    for (const f of map.forks) {
      const t=f.paths[g.right[f.id] ? 1 : 0];
      line(c,drawn.get(t)!, '#453413', 12);
      line(c,drawn.get(t)!, gold, 8);
    }
    for (const s of map.stations) badge(c,s.badge,s.x,s.y,1.2);
    for (const f of map.forks) switchPlate(c,f,f.spring,f.paths[g.right[f.id]?1:0]);
    if (g.status==='ready') trainBody(c,map.entry,0,map.schedule[0]!.badge,false,false);
    for (const t of g.trains) {
      const job=map.schedule[t.id]!;
      trainBody(c,trackFor(map,t),(g.time-t.start)*map.speed,job.badge,job.mail,motion,all.find(r=>r.to===t.from));
    }
    // Preserve the switch number even as a cab covers the arrow at the crossing.
    for (const f of map.forks) {
      oval(c,f.x+28,f.y+28,16,ink);
      c.fillStyle=ivory;
      c.font='bold 22px system-ui';
      c.textAlign='center';
      c.fillText(String(f.id),f.x+28,f.y+35);
    }
    for (const e of effects) {
      const progress=e.age/(e.kind==='pass' ? .3 : .72);
      if (progress>=1) continue;
      const rise=motion?progress:0;
      c.save();
      c.globalAlpha=Math.min(1,(1-progress)*2);
      c.translate(e.p.x,e.p.y);
      const miss=e.kind==='miss';
      const success=e.kind==='arrive'||e.kind==='mail';
      if (miss && e.badge!==undefined && motion) {
        c.save();
        c.rotate(-rise);
        c.globalAlpha=1-progress;
        badge(c,e.badge,0,-rise*44,.84*(1-progress));
        c.restore();
      }
      const hue=miss?'#a01738':success?'#005d48':ivory;
      c.strokeStyle=hue;
      c.lineWidth=6*(1-progress);
      c.beginPath();
      c.arc(0,0,39+rise*(e.kind==='pass'?14:32),0,tau);
      c.stroke();
      if (success || miss) {
        c.translate(0,-53-rise*30);
        if (e.p.y<120) c.translate(0,110+rise*60);
        rect(c,-40,-17,80,37,hue,15);
        c.fillStyle=ivory;
        c.font='bold 24px system-ui';
        c.textAlign='center';
        c.fillText(miss?'−1':e.kind==='mail'?'×2':'✓',0,10);
      }
      c.restore();
    }
    if (g.slowUntil>g.time) {
      c.strokeStyle='#cdfffd';
      c.lineWidth=16;
      c.strokeRect(0,0,800,800);
    }
  };
}

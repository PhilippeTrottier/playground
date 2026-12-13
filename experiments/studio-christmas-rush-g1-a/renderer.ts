import { cast } from './cast.ts';
import { pulses, duration, limit, radius, sealTime, stripHalfWidth, type Cue, type Foe, type Game, type Point } from './core.ts';
import { cream, drawBell, glow, gold, ink, locally, noise, oval, paper, parcel, path, sparkle, star, wash, type Pen } from './ink.ts';
import { landscape } from './village.ts';

interface Effect extends Point { cue: Cue | 'tap'; age: number; phase: number; }
const tau = Math.PI * 2;

function trailPath(p: Pen, pts: Point[], color: string, thickness: number) {
  p.strokeStyle = color;
  p.lineCap = 'round'; p.lineJoin = 'round';
  p.beginPath();
  for (const pt of pts) p.lineTo(pt.x, pt.y);
  p.lineWidth = thickness;
  p.stroke();
}

function drawStar(back: boolean) {
  const p = paper(76, 76, 2);
  p.translate(38, 38);
  glow(p, 0, 0, 31, back ? '#11a390bf' : '#f79626ee');
  glow(p, 0, 0, 20, '#fff9c9');
  path(p, star, back ? wash(p, 0, -9, 0, 8, '#ecffff', '#81f0d7', '#13adab') : wash(p, 0, -10, 0, 9, '#ffffff', '#ffe44c', '#ff982c'), back ? '#196168' : '#a64722', 1.5);
  path(p, 'M-5 -2 L-2 -2 L0 -8 M-4 6L0 4', '', '#fffce4', 1.9);
  oval(p, 1, 0, 1.2, 1.2, '#fff');
  return p.canvas;
}
function drawPrize() {
  const p = paper(44, 44);
  p.translate(22, 22);
  glow(p, 0, 0, 20, '#ffee88c0');
  p.rotate(.2);
  drawBell(p);
  return p.canvas;
}
function shadow(p: Pen, pt: Point, size: number) {
  oval(p, pt.x + 3, pt.y + size * .81, size * 1.04, size * .39, '#31518344');
  oval(p, pt.x, pt.y + size * .83, size * .79, size * .26, '#32506e44');
}
function dialHands(p: Pen, g: Game) {
  const rad = Math.PI * 2 * (g.ticks / duration - 1) / 4;
  for (const [a, r] of [[rad, 137], [rad / 12, 99]] as const) {
    locally(p, 0, 0, a, r / 137, () => {
      path(p, 'M-4 26 L-3 -105 L-8 -100 L0 -129 L8 -100 L3 -105 L4 26Z', '#7096b98f', '#eefaffaa', 1.7);
    });
  }
  oval(p, 0, 0, 10, 10, '#8badbd', '#effafe', 2);
}
export function renderer(canvas: HTMLCanvasElement) {
  const p = canvas.getContext('2d', { alpha: false });
  if (!p) throw new Error('Canvas unavailable');
  const sprite = cast(), map = landscape(), outbound = drawStar(false), returning = drawStar(true), bell = drawPrize();
  const rng = noise(3483);
  const snow = Array.from({ length: 136 }, () => ({ x: rng() * 1800, y: rng() * 1120, fall: .19 + rng() * .49, r: .62 + rng() * 1.72 }));
  let effects: Effect[] = [];
  let t = 0, zoom = 0, offsetX = 0, offsetY = -11, shake = 0, w = 1, h = 1, dpr = 1, scale = 1;
  let frozen = false;
  const shade = paper(480, 320, 1);
  const vignette = shade.createRadialGradient(240, 160, 72, 240, 160, 301);
  vignette.addColorStop(0, '#15244700');
  vignette.addColorStop(.62, '#12244808');
  vignette.addColorStop(1, '#14234268');
  shade.fillStyle = vignette; shade.fillRect(0, 0, 480, 320);
  let lastWalk = 0, walkAge = 40, direction = 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function resize() {
    frozen = false;
    const box = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio, 1.65);
    w = Math.max(1, box.width); h = Math.max(1, box.height);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  function effect(cue: Effect['cue'], point: Point) {
    effects.push({ cue, x: point.x, y: point.y, age: 0, phase: rng() * tau });
    if (cue === 'hurt') shake = 14;
    if (cue === 'win') {
      for (let j = 0; j < 52; j++)effects.push({ cue: 'pop', x: rng() * 1080 - 540, y: rng() * 550 - 275, age: -j * 1.5, phase: rng() * tau });
    }
  }
  function worldPoint(x: number, y: number) { return { x: (x - w / 2) / scale + offsetX, y: (y - h / 2) / scale + offsetY }; }
  function reset() { frozen = false; t = 0; zoom = 0; offsetX = offsetY = 0; shake = 0; effects = []; direction = 1; lastWalk = 0; walkAge = 40; }

  function drawEffect(p: Pen, e: Effect, chain: boolean) {
    const { age, cue, phase } = e;
    if (age < 0) return;
    const u = age / (cue === 'step' ? 79 : cue === 'pop' ? 34 : cue === 'tap' ? 30 : cue === 'gift' ? 80 : 22);
    if (u >= 1) return;
    p.save();
    p.translate(e.x, e.y);
    p.globalAlpha = 1 - u * u;
    if (cue === 'pop') {
      for (let j = 0; j < 5; j++) {
        const a = j * 1.256 + phase, r = 11 + u * (22 + 14 * Math.sin(j));
        locally(p, Math.cos(a) * r, Math.sin(a) * r - 75 * u + 88 * u * u, a + u * 6, 1 - u * .4, () => {
          if (j % 2) path(p, sparkle, '#ffec9f', '#d37c3b', .9);
          else {
            path(p, 'M-6 -4 L5 -4 L6 4L-6 4Z', cream, '#a0715f', .8);
            path(p, 'M-4 -1L2 -1M-3 1L4 1', '', j === 0 ? '#c93027' : '#907e79', .8);
          }
        });
      }
    } else if (cue === 'step') {
      oval(p, -3, 23, 4.2, 2.5, '#35648955', '', 1, phase);
      if (u < .3) oval(p, 3, 20 - u * 24, 2.7, 2.7, '#fff');
    } else if (cue === 'tap' || cue === 'gift' || cue === 'hurt' || cue === 'bell' || cue === 'buy' || cue === 'level') {
      const r = (cue === 'bell' && chain ? 112 : cue === 'hurt' ? 90 : cue === 'gift' ? 68 : 36) * Math.sqrt(u);
      const color = cue === 'hurt' ? '#d72536' : cue === 'tap' ? '#1b6e77' : cue === 'bell' ? '#d99526' : '#ef8736';
      oval(p, 0, 0, r, r, '', color, 2);
      oval(p, 0, 0, r + 3, r + 3, '', cream, 2.2);
      for (let j = 0; j < 6; j++) {
        const a = phase + j * tau / 6 + u;
        locally(p, Math.cos(a) * r, Math.sin(a) * r, a, 1 - u * .75, () => path(p, sparkle, cream, color, 1.3));
      }
    } else if (cue === 'hit') {
      for (let j = 0; j < 7; j++) {
        const a = phase + j * tau / 7, r = u * 18 + 9;
        locally(p, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2, 1 - u, () => path(p, sparkle, cream, '#ffa32a', 1));
      }
    } else if (cue === 'catch' || cue === 'cast') {
      locally(p, Math.cos(phase) * (u * 12 + 6), -8 - u * 18, phase, u + .1, () => path(p, sparkle, '#fffff2', '#e5a83a', 1));
    }
    p.restore();
  }
  function drawFoe(p: Pen, f: Foe, g: Game) {
    const a = g.ticks * .22 + f.id;
    const bob = reduce.matches ? 0 : Math.abs(Math.sin(a)) * (f.kind === 'mail' ? 6 : 3);
    p.save(); p.translate(f.x, f.y - bob);
    p.scale(g.x >= f.x ? 1 : -1, 1);
    if (f.rush > 37) p.translate(Math.sin(g.ticks * 2.3) * 2, 2);
    if (f.hurt) { p.rotate(-f.hurt * .04); p.scale(1 + f.hurt * .035, 1 - f.hurt * .043); }
    if (f.kind === 'clerk') p.scale(1.09, 1.09);
    p.rotate(.063 * Math.cos(a));
    sprite(p, f.kind, a);
    if (f.haste) for (let j = 0; j < 2; j++)path(p, `M-21 ${-6 + j * 4}l-7 0`, '', '#bf334b', 1.6);
    if (f.hurt > 4) glow(p, 0, 0, 31, '#fff4bbee');
    p.restore();
  }
  function render(g: Game, dt: number, intro: boolean) {
    if (!p || frozen && dt === 0) return;
    frozen = dt === 0;
    t += dt;
    if (g.stride !== lastWalk) { lastWalk = g.stride; walkAge = 0; }
    walkAge += dt;
    effects = effects.filter(e => (e.age += dt) < 80);
    if (effects.length > 540) effects.splice(0, effects.length - 540);
    shake = Math.max(0, shake - dt);
    const factor = reduce.matches ? 1 : 1 - .92 ** dt;
    zoom += ((intro ? 0 : 1) - zoom) * factor;
    scale = Math.max(Math.min(w / (1240 - zoom * 220), h / (805 - zoom * 190)), w / 1780, h / 1090);
    const maxX = Math.max(0, 890 - w / scale / 2), maxY = Math.max(0, 545 - h / scale / 2);
    offsetX += (limit(g.x * .77, maxX) - offsetX) * factor;
    offsetY += (limit(g.y * .79 + (intro ? -3 : -7), maxY) - offsetY) * factor;
    const jolt = reduce.matches ? 0 : shake * .31;
    p.setTransform(dpr, 0, 0, dpr, 0, 0);
    p.save();
    p.translate(w / 2 + jolt * Math.cos(t * 1.6), h / 2 + jolt * Math.sin(t * 2));
    p.scale(scale, scale);
    p.translate(-offsetX, -offsetY);
    const mw = w / scale + 10, mh = h / scale + 10;
    const mx = offsetX - mw / 2, my = offsetY - mh / 2;
    p.drawImage(map, (mx + 900) * 1.5, (my + 560) * 1.5, mw * 1.5, mh * 1.5, mx, my, mw, mh);
    dialHands(p, g);
    for (const strip of g.audits) {
      if (strip.delay) continue;
      p.save();
      const border = new Path2D();
      border.roundRect(-548, -308, 1096, 616, 36);
      p.clip(border);
      p.translate(strip.x, strip.y);
      p.rotate(strip.angle);
      const progress = strip.age / sealTime, sw = stripHalfWidth;
      const sealed = progress >= 1;
      p.globalAlpha = sealed ? Math.min(1, (sealTime + 33 - strip.age) / 20) : .58 + progress * .41;
      p.fillStyle = sealed ? '#bd2037ac' : '#d742522a';
      p.fillRect(-1350, -sw, 2700, sw * 2);
      for (const sign of [-1, 1]) {
        p.strokeStyle = '#b13042';
        p.setLineDash([12, 6]);
        p.lineWidth = 3;
        p.beginPath(); p.moveTo(-1350, sw * sign); p.lineTo(1350, sw * sign); p.stroke();
        p.setLineDash([]);
        p.fillStyle = sealed ? '#ffd3ab' : '#a3253f4d';
        p.fillRect(-1350, sw * sign * (sealed ? .82 : 1 - progress), 2700, 3);
      }
      p.font = 'bold 20px Georgia';
      p.textAlign = 'center'; p.textBaseline = 'middle';
      for (let j = -6; j <= 6; j++) {
        locally(p, j * 182, 0, -.055, 1, () => {
          const c = sealed ? '#fff4dc' : '#ac1e34';
          path(p, 'M-63 -17 H63 V17 H-63 Z M-61 -14 H61 V14 H-61 Z', '', c, 1.8);
          p.fillStyle = c;
          p.fillText(sealed ? 'DENIED' : 'AUDIT', 0, 1);
        });
      }
      p.restore();
    }
    for (let i = 0; i < 27; i++) {
      const a = i * 427.38, k = .14 + Math.sin(t * .063 + a) * .28;
      if (k > .05) locally(p, Math.cos(a) * 478, Math.sin(a * 9.73) * 276, 0, k * 1.5, () => path(p, sparkle, '#fff', ''));
    }
    for (const f of g.foes) {
      if (f.kind === 'chief') {
        oval(p, f.x, f.y, 117, 117, '#d3474914');
        p.setLineDash([4, 8]);
        oval(p, f.x, f.y, 117, 117, '', '#bc445a77', 1.8);
        p.setLineDash([]);
      }
      if (f.rush > 37) {
        locally(p, f.x, f.y, f.angle, 1, () => {
          path(p, 'M0 -16H227 L258 0L227 16H0Z', '#bf203522', '#be273e98', 1.6);
          const r = (79 - f.rush) / 42;
          path(p, `M0 -3 h${242 * r} l8 3 l-8 3 H0Z`, '#bd2a46aa', '');
        });
      }
    }
    const chain = pulses(g);
    for (const e of effects) if (e.cue === 'step') drawEffect(p, e, chain);
    for (const b of g.bells) {
      const r = b.value > 2 ? 29 : 22;
      const y = b.y + Math.sin(t * .081 + b.x) * 2;
      oval(p, b.x, b.y + 8, 6, 3, '#31598845');
      p.drawImage(bell, b.x - r, y - r, r * 2, r * 2);
    }
    if (g.gift) {
      const { x, y } = g.gift;
      glow(p, x, y, 69, '#ffe892');
      for (let i = 0; i < 6; i++)locally(p, x + Math.sin(i + t * .04) * 30, y + Math.cos(i + t * .04) * 31, 0, .71, () => path(p, sparkle, '#ffffff', '#e8a13b', 1));
      shadow(p, g.gift, 20);
      locally(p, x, y - 4 + Math.sin(t * .1) * 3, -.12, 1.22, () => parcel(p));
    }
    for (const s of g.stars) {
      const back = s.age >= 31;
      trailPath(p, s.trail, back ? '#1c987875' : '#dd622170', 8);
      trailPath(p, s.trail, back ? '#edfffa' : '#ffffcf', 4.3);
      for (let j = 1; j < s.trail.length; j += 3) {
        const pt = s.trail[j]!;
        oval(p, pt.x + Math.cos(j) * 7, pt.y + Math.sin(j) * 7, 2, 2, cream);
      }
    }
    for (const f of g.foes) shadow(p, f, f.r);
    for (const f of [...g.foes].sort((a, b) => a.y - b.y)) drawFoe(p, f, g);
    for (const s of g.stars) {
      const actual = radius(g, s);
      const r = Math.min(21, actual) / 12 * 38;
      if (actual > 21) oval(p, s.x, s.y, actual, actual, '#43cfb322', '#17877288', 1.3);
      p.globalAlpha = s.age >= 31 ? .89 : 1;
      locally(p, s.x, s.y, s.age * .18, 1, () => p.drawImage(s.age >= 31 ? returning : outbound, -r, -r, 2 * r, 2 * r));
    }
    p.globalAlpha = 1;
    for (const e of effects) if (e.cue !== 'step' && e.cue !== 'tap') drawEffect(p, e, chain);
    const hero = 1 + (1 - zoom) * .38;
    const bob = (reduce.matches ? 0 : walkAge < 9 ? Math.abs(Math.sin(g.stride * .082)) * 4 : Math.sin(t * .071) * 1.6);
    if (Math.abs(Math.cos(g.facing)) > .1) direction = Math.sign(Math.cos(g.facing));
    glow(p, g.x, g.y, 64, '#fff8cd94');
    oval(p, g.x, g.y + 24 * hero, 24 * hero, 9 * hero, '#38557a61');
    if (g.inv > 0) oval(p, g.x, g.y, 39, 40, '#fffcc95e', '#ffffff', 2 + Math.sin(g.inv * .39));
    locally(p, g.x, g.y - bob, g.status === 'lost' ? -1.1 : .025 * Math.cos(t * .053), hero, () => {
      p.scale(direction, 1);
      sprite(p, g.hero, walkAge < 9 ? g.stride * .082 : tau + .38 * Math.sin(t * .079));
    });
    if (g.status === 'play') {
      locally(p, g.x, g.y, g.facing, hero, () => {
        const x = 39 + Math.sin(t * .15) * 2;
        path(p, `M${x} -8 l12 8 l-12 8 l3 -8Z`, '#ffefae', '#9c4026', 1.7);
      });
    }

    for (const e of effects) if (e.cue === 'tap') drawEffect(p, e, chain);
    p.globalAlpha = .8;
    p.fillStyle = '#ffffff';
    p.beginPath();
    for (const flake of snow) {
      const tm = reduce.matches ? 0 : t;
      const x = flake.x - 900 + Math.sin(tm * .027 + flake.y) * 11, y = (flake.y + flake.fall * tm) % 1120 - 560;
      p.moveTo(x + flake.r, y); p.arc(x, y, flake.r, 0, tau);
    }
    p.fill();
    p.globalAlpha = 1;
    p.restore();
    p.drawImage(shade.canvas, 0, 0, w, h);
    if (shake > 0) {
      p.globalAlpha = shake / 14;
      p.strokeStyle = '#c8254099'; p.lineWidth = 22; p.strokeRect(0, 0, w, h); p.globalAlpha = 1;
    }
    if (g.status === 'won') {
      for (let i = 0; i < 145; i++) {
        const x = (i * 259.86 + Math.cos(t * .037 + i) * 12) % w, y = (i * 135 + t * (1.2 + i % 4 * .65)) % h;
        locally(p, x, y, t * .063 + i, .8, () => path(p, i % 6 ? 'M-3 -5L3 -5L3 5L-3 5Z' : star, [gold, '#ef4045', '#15815e', cream][i % 4], ink, .7));
      }
    }
  }
  resize();
  return { resize, render, effect, worldPoint, reset };
}

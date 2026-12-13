export interface Point { x: number; y: number; }
export interface Foe extends Point {
  guard: boolean; id: number; kind: 'clerk' | 'chief' | 'stamp' | 'mail'; hp: number; r: number; haste: boolean; hurt: number;
  rush: number; angle: number; dx: number; dy: number;
}
export interface Star extends Point { age: number; angle: number; trail: Point[]; hit: number[]; }
export interface Prize extends Point { value: number; magnet: boolean; }
export interface Audit extends Point { angle: number; delay: number; age: number; }
export const duration = 15 * 60 * 60;
export const upgrades = {
  chorus: ['Choir of stars', 'One more star in each fan. Wider spread, 5% slower volleys.'],
  comet: ['Comet tail', 'Returning stars deal 3 more damage and grow wider.'],
  frost: ['Peppermint', 'Deal 2 more damage on the way out. Push crowds farther.'],
  quick: ['Quick stitch', 'Shorten time between volleys by 18%.'],
  heart: ['Hot cocoa', 'Add a heart and heal three.'],
  magnet: ['Bell ringer', 'Collect bells from farther away. Heal on every new level.'],
  rear: ['Backstitch', 'Send an extra star behind you with every volley.'],
  drift: ['Ice skates', 'Move 10% faster. Stay safe longer after a hit.'],
};
export type Perk = keyof typeof upgrades;
export const bargains = {
  fire: ['Blazing star', 'Double all star damage. Lose two heart containers.'],
  mirror: ['Looking glass', 'Double every fan with a backward volley. Move 15% slower.'],
  snow: ['Snowball', 'Double the size of your returning stars. Outgoing hits lose half their power.'],
  locket: ['Lucky locket', 'Gain three hearts and heal completely. Volleys take 25% longer.'],
  chain: ['Bell storm', 'Collect a bell to strike nearby foes. Halve your collection range.'],
};
export type Deal = keyof typeof bargains;
export type Choice = Perk | Deal;
export type Cue = 'cast' | 'catch' | 'hit' | 'hurt' | 'pop' | 'bell' | 'level' | 'lose' | 'win' | 'rush' | 'step' | 'gift' | 'buy' | 'seal' | 'warn';
export type Emit = (cue: Cue, p: Point) => void;
export const castList = ['fox', 'hare', 'mouse'] as const;
export type Hero = typeof castList[number];
export const profiles = {
  fox: ['Pip', 'Returning stars grow larger and hit harder.'],
  hare: ['Nell', 'Two stars, fast skates and only four hearts.'],
  mouse: ['Milo', 'Attract bells to zap nearby foes. Slower volleys.'],
};
export interface Game extends Point {
  hero: Hero;
  seed: number; rng: number; ticks: number; id: number; hp: number; max: number; inv: number; facing: number; stride: number;
  spawn: number; volley: number; xp: number; level: number; kills: number; returns: number;
  foes: Foe[]; stars: Star[]; bells: Prize[]; gift: Point | null; choices: Choice[]; history: Choice[];
  audits: Audit[]; status: 'play' | 'won' | 'lost'; demo: boolean;
}
export const limit = (n: number, b: number) => Math.min(b, Math.max(-b, n));
export const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
export function count(g: Game, k: Choice) {
  let n = 0;
  for (const c of g.history) if (c === k) n++;
  return n;
}
export const target = (g: Game) => 7 + g.level * 5 + Math.floor(g.level * g.level * .62);
export const clock = (g: Game) => {
  const s = Math.ceil((duration - g.ticks) / 60);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
function random(g: Game) {
  g.rng = (Math.imul(g.rng, 1664525) + 1013904223) >>> 0;
  return g.rng / 4294967296;
}
function spawn(g: Game, kind: Foe['kind'], x: number, y: number) {
  const hp = { clerk: 2, chief: 8, stamp: 6, mail: 1 }[kind] * (1 + Math.floor(g.ticks / 4500) ** 1.56 * .32);
  g.foes.push({
    guard: false, id: g.id++, kind, x, y, r: { clerk: 14, chief: 23, stamp: 19, mail: 12 }[kind],
    haste: false, hurt: 0, hp: Math.round(hp), rush: -Math.floor(45 + random(g) * 85), angle: 0, dx: 0, dy: 0
  });
}
export function start(seed: number, seconds = 0, hero: Hero = 'fox'): Game {
  const hearts = { fox: 6, hare: 4, mouse: 7 }[hero];
  const g: Game = {
    hero, seed, rng: seed, ticks: seconds * 60, id: 1, hp: hearts, max: hearts, inv: 0, x: 0, y: 0, facing: 0, stride: 0,
    spawn: 70, volley: 5, xp: 0, level: 0, kills: 0, returns: 0,
    foes: [], stars: [], bells: [], gift: null, audits: [], choices: [], history: [], status: 'play', demo: seconds > 0
  };
  if (!seconds) {
    for (const [x, y] of [[162, 2], [213, -6], [253, 16], [-192, -70], [-367, 102], [25, -192], [329, -125], [-405, -125], [68, 225]] as const)
      spawn(g, 'clerk', x, y);
    for (const [x, y] of [[62, 0], [94, 5], [-80, -43], [119, -102], [-127, -61]] as const)
      g.bells.push({ x, y, value: 1, magnet: false });
  } else {
    const build: Perk[] = [
      'chorus', 'quick', 'frost', 'comet', 'rear', 'heart', 'magnet', 'quick', 'chorus', 'frost', 'drift', 'comet',
      'chorus', 'quick', 'frost', 'comet', 'rear', 'heart', 'magnet', 'quick', 'heart', 'frost', 'drift', 'comet', 'frost'
    ];
    for (const k of build.slice(0, 3 + Math.floor(seconds / 32))) apply(g, k);
    for (let j = 0; j < 24 + Math.floor(seconds / 30); j++) {
      const a = random(g) * Math.PI * 2, r = 145 + random(g) * 185;
      spawn(g, j % 8 === 0 ? 'chief' : j % 4 === 0 ? 'stamp' : j % 3 === 0 ? 'mail' : 'clerk', Math.cos(a) * r * 1.3, Math.sin(a) * r * .85);
    }
    g.gift = { x: -119, y: -30 };
    g.xp = 0;
    if (seconds === 460) g.audits.push({ x: 0, y: 0, angle: Math.PI * .25, delay: 6, age: 0 });
    for (let j = 0; j < 16; j++)g.bells.push({ x: random(g) * 345 - 172, y: random(g) * 206 - 103, value: 2, magnet: false });
  }
  return g;
}
function apply(g: Game, k: Choice) {
  g.history.push(k);
  if (k === 'heart') { g.max++; g.hp = Math.min(g.max, g.hp + 3); }
  if (k === 'locket') { g.max += 3; g.hp = g.max; }
  if (k === 'fire') { g.max -= 2; g.hp = Math.min(g.max, g.hp); }
  if (k in upgrades) g.level++;
}
export function choose(g: Game, k: Choice) {
  if (!g.choices.includes(k)) return;
  apply(g, k);
  g.choices = [];
}
function offer(g: Game) {
  const list = (Object.keys(upgrades) as Perk[]).filter(k =>
    count(g, k) < ({ chorus: 3, quick: 4, rear: 2, drift: 3, magnet: 2, comet: 6, frost: 7, heart: 5 }[k]));
  while (list.length && g.choices.length < 3) g.choices.push(...list.splice(Math.floor(random(g) * list.length), 1));
  if (!g.choices.length) g.choices = ['heart', 'frost', 'comet'];
}
function wave(g: Game) {
  const progress = g.ticks / duration;
  const surge = g.ticks % 3600 > 2580;
  g.spawn = Math.max(9, Math.round((74 - 58 * Math.sqrt(progress)) * (surge ? .62 : 1)));
  if (g.foes.length >= 130) return;
  const n = random(g);
  const kind = g.ticks > 1500 && n < .105 ? 'chief' : g.ticks > 760 && n < .26 ? 'stamp' : g.ticks > 920 && n < .47 ? 'mail' : 'clerk';
  const side = random(g) < .5;
  const sign = random(g) < .5 ? -1 : 1;
  const x = side ? sign * 606 : random(g) * 1060 - 530;
  const y = side ? random(g) * 530 - 265 : sign * 353;
  const size = kind === 'clerk' ? (g.ticks < 3200 ? 1 : 2) + Math.floor(progress * 3 + random(g) * 2) : kind === 'mail' && g.ticks > 3500 ? 2 : 1;
  for (let j = 0; j < size; j++)spawn(g, kind, x + (side ? j * sign * 26 : j * 30), y + (side ? j * 30 : j * sign * 26));
}
function hurt(g: Game, emit: Emit) {
  if (g.inv > 0) return;
  g.hp--; g.inv = 109 + 12 * count(g, 'drift');
  emit('hurt', g);
  if (!g.hp) { g.status = 'lost'; emit('lose', g); return; }
  for (const q of g.foes) if (distance(q, g) < 87) {
    const b = Math.atan2(q.y - g.y, q.x - g.x);
    q.dx = Math.cos(b) * 11; q.dy = Math.sin(b) * 11;
  }
}
export const stripHalfWidth = 51;
export const sealTime = 105;
function audit(g: Game, emit: Emit) {
  const interval = g.ticks > 39600 ? 540 : g.ticks > 19200 ? 807 : 1170;
  if (g.ticks >= 2670 && g.ticks % interval === 320) {
    const n = g.ticks > 39600 ? 3 : g.ticks > 9600 ? 2 : 1;
    const angle = Math.floor(random(g) * 4) * Math.PI / 4;
    for (let j = 0; j < n; j++) {
      const a = angle + j * Math.PI / (n === 3 ? 3 : 2);
      g.audits.push({ x: g.x, y: g.y, angle: a, delay: j * 21, age: 0 });
    }
    emit('warn', g);
  }
  for (const strip of g.audits) {
    if (strip.delay) { strip.delay--; continue; }
    strip.age++;
    if (strip.age === sealTime) emit('seal', strip);
    const d = Math.abs((g.x - strip.x) * Math.sin(strip.angle) - (g.y - strip.y) * Math.cos(strip.angle));
    if (strip.age >= sealTime && strip.age <= sealTime + 12 && d < stripHalfWidth) hurt(g, emit);
  }
  g.audits = g.audits.filter(v => v.age < sealTime + 33);
}
function march(g: Game, emit: Emit) {
  const chiefs = g.foes.filter(f => f.kind === 'chief');
  for (const f of g.foes) {
    if (f.hurt > 0) f.hurt--;
    f.haste = chiefs.some(c => c !== f && distance(f, c) < 117);
    const guarding = g.gift && f.guard && distance(g, g.gift) > 165;
    const destination = guarding && g.gift ? { x: g.gift.x + Math.cos(f.id * 4 + g.ticks * .014) * 72, y: g.gift.y + Math.sin(f.id * 4 + g.ticks * .014) * 72 } : g;
    let a = Math.atan2(destination.y - f.y, destination.x - f.x);
    let speed = ({ clerk: .72, mail: 1.62, chief: .73, stamp: .91 }[f.kind] + g.ticks / duration * 1.15) * (f.haste ? 1.49 : 1);
    if (guarding) speed = Math.min(speed, distance(f, destination));
    if (f.kind === 'mail') a += .48 * Math.sin(g.ticks * .066 + f.id);
    if (f.kind === 'stamp') {
      if (f.rush < 0) f.rush++;
      if (!guarding && f.rush === 0 && distance(f, g) < 269) { f.rush = 79; f.angle = a; emit('rush', f); }
      if (f.rush > 0) {
        speed = f.rush > 37 ? 0 : 6.8;
        a = f.angle;
        if (--f.rush === 0) f.rush = -142;
      }
    }
    f.x += Math.cos(a) * speed + f.dx;
    f.y += Math.sin(a) * speed + f.dy;
    f.dx *= .82; f.dy *= .82;
    for (const q of g.foes) {
      if (q === f) break;
      const dx = q.x - f.x, dy = q.y - f.y, min = (q.r + f.r) * .86;
      if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
      const d = Math.hypot(dx, dy) || .1;
      if (d >= min) continue;
      const push = (min - d) * .63 / d;
      const share = f.rush > 0 ? .95 : q.rush > 0 ? .05 : f.r / (q.r + f.r);
      q.x += dx * push * share; q.y += dy * push * share;
      f.x -= dx * push * (1 - share); f.y -= dy * push * (1 - share);
    }
    if (g.inv === 0 && distance(f, g) < f.r + 12) {
      hurt(g, emit);
      if (!g.hp) return;
    }
  }
}
export const pulses = (g: Game) => g.hero === 'mouse' || g.history.includes('chain');
export const radius = (g: Game, s: Star) => s.age < 31 ? 11 : ((g.hero === 'fox' ? 20 : 14) + 2 * count(g, 'comet')) * (1 + count(g, 'snow'));
function fire(g: Game, emit: Emit) {
  if (--g.volley <= 0) {
    const fan = (g.hero === 'hare' ? 2 : 1) + count(g, 'chorus');
    g.volley = Math.round((g.hero === 'mouse' ? 33 : 25) * (1 + .25 * count(g, 'locket')) * (1 + .05 * (fan - 1)) * .82 ** count(g, 'quick'));
    function cast(n: number, a: number) {
      for (let i = 0; i < n; i++)g.stars.push({ x: g.x, y: g.y, age: 0, angle: a + (i - (n - 1) / 2) * .31, trail: [], hit: [] });
    }
    cast(fan, g.facing);
    cast(count(g, 'rear') + count(g, 'mirror') * fan, g.facing + Math.PI);
    emit('cast', g);
  }
  const comet = count(g, 'comet'), frost = count(g, 'frost');
  g.stars = g.stars.filter(s => {
    s.age++;
    if (s.age === 31) s.hit = [];
    const back = s.age >= 31;
    s.trail.unshift({ x: s.x, y: s.y });
    if (s.trail.length > 9) s.trail.pop();
    if (back) {
      if (distance(g, s) < 11) { emit('catch', s); return false; }
      s.angle = Math.atan2(g.y - s.y, g.x - s.x);
    }
    const speed = back ? Math.min(11, 4 + (s.age - 30) * .7) : 11 - s.age * .175;
    s.x += speed * Math.cos(s.angle); s.y += speed * Math.sin(s.angle);
    const r = radius(g, s);
    for (const f of g.foes) {
      if (f.hp <= 0 || Math.abs(f.x - s.x) > r + f.r || distance(s, f) > r + f.r || s.hit.includes(f.id)) continue;
      s.hit.push(f.id);
      f.hp -= (back ? (g.hero === 'fox' ? 6 : 3) + comet * 3 : (2 + frost * 2) / (1 + count(g, 'snow'))) * (1 + count(g, 'fire'));
      f.hurt = 7;
      f.dx = Math.cos(s.angle) * (back ? 1 : 3 + .5 * frost);
      f.dy = Math.sin(s.angle) * (back ? 1 : 3 + .5 * frost);
      if (f.hp <= 0 && back) g.returns++;
      emit('hit', f);
    }
    return true;
  });
}
export function step(g: Game, x: number, y: number, emit: Emit = () => { }) {
  if (g.status !== 'play' || g.choices.length) return;
  if (++g.ticks >= duration) {
    g.status = 'won';
    for (const f of g.foes) emit('pop', f);
    g.foes = []; g.stars = []; g.audits = []; emit('win', g); return;
  }
  if (g.inv > 0) g.inv--;
  const length = Math.hypot(x, y);
  if (length > .06) {
    g.facing = Math.atan2(y, x);
    const speed = (g.hero === 'hare' ? 3.92 : 3.4) * (1 + .1 * count(g, 'drift')) * (count(g, 'mirror') ? .85 : 1) / Math.max(1, length);
    const old = g.stride;
    g.stride += speed * length;
    g.x = limit(g.x + x * speed, 523); g.y = limit(g.y + y * speed, 282);
    if (Math.floor(old / 38) !== Math.floor(g.stride / 38)) emit('step', g);
  }
  audit(g, emit);
  if (!g.hp) return;
  if (--g.spawn <= 0) wave(g);
  if (g.ticks % 10800 === 1800 && !g.gift && g.history.filter(k => k in bargains).length < 3) {
    g.gift = { x: random(g) < .5 ? -314 : 314, y: random(g) < .5 ? -121 : 121 };
    if (distance(g, g.gift) < 220) g.gift.x *= -1;
    for (let i = 0; i < 5; i++) {
      spawn(g, i ? 'stamp' : 'chief', g.gift.x + Math.cos(i * 1.257) * 60, g.gift.y + Math.sin(i * 1.257) * 60);
      g.foes.at(-1)!.guard = true;
    }
    emit('gift', g.gift);
  }
  march(g, emit);
  if (!g.hp) return;
  fire(g, emit);
  const range = ((g.hero === 'mouse' ? 90 : 52) + 39 * count(g, 'magnet')) * (count(g, 'chain') ? .5 : 1);
  g.bells = g.bells.filter(b => {
    const d = distance(g, b);
    if (d < range) b.magnet = true;
    if (!b.magnet) return true;
    if (d > 13) { b.x += (g.x - b.x) * 9 / d; b.y += (g.y - b.y) * 9 / d; return true; }
    g.xp += b.value; emit('bell', b);
    if (pulses(g)) for (const f of g.foes) if (distance(g, f) < 113) { f.hp -= (g.hero === 'mouse' ? 2 : 0) + 6 * count(g, 'chain'); f.hurt = 7; emit('hit', f); }
    return false;
  });
  g.foes = g.foes.filter(f => {
    if (f.hp > 0) return true;
    g.kills++; emit('pop', f);
    const p = { x: limit(f.x, 526), y: limit(f.y, 282) };
    const value = f.kind === 'chief' ? 5 : f.kind === 'stamp' ? 2 : 1;
    const near = g.bells.find(b => distance(p, b) < 17);
    if (near) near.value += value;
    else g.bells.push({ ...p, value, magnet: false });
    return false;
  });
  if (g.gift && distance(g, g.gift) < 32) {
    const pool = (Object.keys(bargains) as Deal[]).filter(k => !g.history.includes(k));
    while (g.choices.length < 3 && pool.length) g.choices.push(...pool.splice(Math.floor(random(g) * pool.length), 1));
    g.gift = null;
    for (const f of g.foes) f.guard = false;
    emit('level', g);
  } else if (g.xp >= target(g)) {
    g.xp -= target(g);
    g.hp = Math.min(g.max, g.hp + count(g, 'magnet'));
    offer(g); emit('level', g);
  }
}

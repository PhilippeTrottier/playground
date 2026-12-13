export type Point = { x: number; y: number };
export type Side = 0 | 1;
export type Score = [number, number];
export type Shot = Point & { curl: number; drive: boolean };
export type Stone = Point & { side: Side; id: number };
export type Floe = Point & { r: number };
export type Rink = {
  name: string;
  house: Point;
  star: Point | null;
  floes: Floe[];
  frost: Floe[];
};
export const launch = { x: 180, y: 527 };
export const radius = 12;
export const rings = 83;
export const bonusRadius = 40;
export const throws = 10;
export const ends = 10;
export const step = 1 / 90;
export const brush = 3;
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function rink(seed: number, end: number): Rink {
  const roll = random(seed ^ Math.imul(end + 1, 0x9284f55));
  const sign = roll() < .5 ? 1 : -1;
  const jitter = (amount: number) => Math.round((roll() * 2 - 1) * amount);
  const side = [0, 1, -1, 1, -1, -1, 1, 1, -1, 1][end] ?? 1;
  const house = { x: 180 + sign * side * (end === 0 ? 0 : 42 + jitter(12)), y: 127 + jitter(14) };
  const star = [3, 5, 6, 8, 9].includes(end)
    ? { x: 180 - sign * side * (105 + jitter(7)), y: 180 + jitter(44) } : null;
  const floes: Floe[] = [];
  const frost: Floe[] = [];
  const rock = (offset: number, y: number, r: number) =>
    floes.push({ x: 180 + sign * (offset + jitter(9)), y: y + jitter(13), r });
  const snow = (offset: number, y: number, r: number) =>
    frost.push({ x: 180 + sign * (offset + jitter(10)), y: y + jitter(9), r });
  switch (end) {
    case 1: rock(17, 292, 23); break;
    case 2: rock(-70, 260, 22); rock(19, 343, 20); break;
    case 3: rock(-22, 293, 24); break;
    case 4: snow(-28, 303, 56); break;
    case 5: snow(10, 345, 48); rock(-75, 270, 17); break;
    case 6: rock(54, 271, 22); rock(-48, 312, 23); snow(8, 400, 38); break;
    case 7: rock(-10, 260, 18); rock(90, 327, 20); rock(-94, 349, 21); break;
    case 8: snow(-98, 304, 40); snow(43, 350, 48); rock(-16, 267, 19); break;
    case 9: rock(34, 273, 24); rock(-66, 353, 23); snow(64, 379, 43); break;
  }
  const name = ['First light', 'Split rock', 'The narrows', 'Star cove', 'Snow squall',
    'Glass bay', 'Twin peaks', 'Needle pass', 'Moon drift', 'Crown inlet'][end]!;
  return { name, floes, frost, house, star };
}

export type Tally = { score: Score; counting: number[]; bonus: number | undefined };

export function tally(r: Rink, stones: Stone[]): Tally {
  const score: Score = [0, 0];
  const counting: number[] = [];
  const by = (p: Point) => (a: Point, b: Point) => distance(a, p) - distance(b, p);
  const order = stones.filter(s => distance(s, r.house) <= rings).sort(by(r.house));
  const leader = order[0];
  if (leader) {
    const other = order.find(s => s.side !== leader.side);
    for (const s of order) {
      if (other && distance(s, r.house) + .01 >= distance(other, r.house)) break;
      counting.push(s.id);
      score[s.side]++;
    }
  }
  const star = r.star;
  let bonus: number | undefined;
  if (star) {
    const [first, next] = stones.filter(s => distance(s, star) <= bonusRadius).sort(by(star));
    if (first && (!next || first.side === next.side || distance(first, star) + .01 < distance(next, star))) {
      score[first.side]++;
      bonus = first.id;
    }
  }
  return { score, counting, bonus };
}

export const shortMark = 374;
export const longMark = 20;

export function aimAt(p: Point, curl = 0, drive = false): Shot {
  return { x: clamp(Math.round(p.x), 18, 342), y: clamp(Math.round(p.y), longMark, shortMark), curl, drive };
}

// Parameterize the bend by forward distance so its endpoint stays on the marker.
// Beyond the marker a drive follows the tangent. Impact releases a free stone.
export function path(shot: Shot, t: number): Point {
  const bend = shot.curl * 255 * t * (1 - Math.min(t, 1));
  return {
    x: launch.x + (shot.x - launch.x) * t + (t > 1 ? shot.curl * 255 * (1 - t) : bend),
    y: launch.y + (shot.y - launch.y) * t,
  };
}

export type Body = Stone & { vx: number; vy: number; out: boolean; angle: number };
export type Impact = Point & { kind: 'rock' | 'hit' | 'out' | 'snow'; strength: number };
const drag = 10.8;
const body = (s: Stone): Body => ({ ...s, vx: 0, vy: 0, out: false, angle: 0 });

export class Flight {
  readonly pieces: Body[];
  readonly moving: Body;
  readonly rink: Rink;
  readonly shot: Shot;
  readonly length: number;
  readonly events: Impact[] = [];
  speed: number;
  travel = 0;
  elapsed = 0;
  guided = true;
  snowy = false;
  private sweepTicks = 0;
  get swept() { return this.sweepTicks * step; }
  done = false;

  constructor(r: Rink, stones: Stone[], id: number, side: Side, shot: Shot) {
    this.rink = r;
    this.shot = shot;
    this.pieces = stones.map(body);
    this.moving = body({ ...launch, side, id });
    this.pieces.push(this.moving);
    this.length = distance(launch, shot);
    this.speed = Math.sqrt(2 * drag * this.length * (shot.drive ? 1.57 : 1));
  }

  private impact(s: Body, kind: Impact['kind'], velocity: number) {
    this.events.push({ x: s.x, y: s.y, kind, strength: Math.min(1, velocity / 88) });
    if (s === this.moving && kind !== 'snow') this.guided = false;
  }

  private advance(s: Body, sweep: boolean) {
    const sliding = s === this.moving && this.guided;
    const speed = sliding ? this.speed : Math.hypot(s.vx, s.vy);
    if (speed === 0) return;
    const snow = this.rink.frost.some(f => distance(f, s) <= f.r);
    if (sliding) {
      if (snow && !this.snowy) this.impact(s, 'snow', speed);
      this.snowy = snow;
    }
    const reduced = sweep && sliding && this.swept < brush;
    if (reduced) this.sweepTicks++;
    const next = Math.max(0, speed - step * drag * (reduced ? .65 : snow ? 1.78 : 1));
    const move = step * (next + speed) / 2;
    if (sliding) {
      this.speed = next;
      this.travel += move;
      const p = path(this.shot, this.travel / this.length);
      s.vx = next ? (p.x - s.x) / step : 0;
      s.vy = next ? (p.y - s.y) / step : 0;
      s.x = p.x;
      s.y = p.y;
    } else {
      s.x += move * s.vx / speed;
      s.y += move * s.vy / speed;
      s.vx *= next / speed;
      s.vy *= next / speed;
    }
    s.angle += move * (this.shot.curl || .5) * .72;
    if (s.x < radius || s.x > 360 - radius || s.y < radius || s.y > 560 - radius) {
      this.impact(s, 'out', speed);
      s.out = true;
      return;
    }
    for (const f of this.rink.floes) {
      const d = distance(f, s);
      if (d >= radius + f.r) continue;
      const nx = (s.x - f.x) / d;
      const ny = (s.y - f.y) / d;
      s.x = f.x + nx * (radius + f.r);
      s.y = f.y + ny * (radius + f.r);
      const along = s.vx * nx + s.vy * ny;
      if (along >= 0) continue;
      this.impact(s, 'rock', -along);
      s.vx -= 1.8 * along * nx;
      s.vy -= 1.8 * along * ny;
    }
  }

  tick(sweep = false) {
    if (this.done) return;
    this.events.length = 0;
    this.elapsed += step;
    for (const s of this.pieces) if (!s.out) this.advance(s, sweep);
    for (let i = 0; i < this.pieces.length; i++) {
      const a = this.pieces[i]!;
      if (a.out) continue;
      for (let j = i + 1; j < this.pieces.length; j++) {
        const b = this.pieces[j]!;
        if (b.out) continue;
        const d = distance(a, b);
        if (d >= 2 * radius) continue;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        const approach = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        const push = (2 * radius - d) / 2;
        a.x -= push * nx;
        a.y -= push * ny;
        b.x += push * nx;
        b.y += push * ny;
        if (approach <= 0) continue;
        this.impact(b, 'hit', approach);
        a.vx -= nx * approach * .94;
        a.vy -= ny * approach * .94;
        b.vx += nx * approach * .94;
        b.vy += ny * approach * .94;
      }
    }
    this.done = !this.pieces.some(p => !p.out && (p.vx || p.vy));
  }

  // Until the first impact, every other object is stationary. Run the very same
  // delivery forward without brushing to mark the next contact or resting spot.
  coast(): Point | null {
    if (!this.guided || this.done) return null;
    const f = new Flight(this.rink, [], this.moving.id, this.moving.side, this.shot);
    Object.assign(f.moving, this.moving);
    f.speed = this.speed;
    f.travel = this.travel;
    while (f.speed > 0 && f.guided) {
      f.advance(f.moving, false);
      if (this.pieces.some(p => p !== this.moving && distance(p, f.moving) <= radius * 2)) break;
    }
    return { x: f.moving.x, y: f.moving.y };
  }

  result(): Stone[] {
    return this.pieces.filter(p => !p.out && p.y < 440).map(({ x, y, side, id }) => ({ x, y, side, id }));
  }
}

export type Match = { seed: number; end: number; turn: number; stones: Stone[]; card: Score[] };
export function fresh(seed: number): Match {
  return { seed, end: 0, turn: 0, stones: [], card: [] };
}
export function sideFor(m: Match): Side {
  return (m.turn + m.end) % 2 === 0 ? 0 : 1;
}
export function settle(m: Match, stones: Stone[]): Match {
  return { ...m, turn: m.turn + 1, stones };
}
export function totals(card: Score[]): Score {
  return card.reduce<Score>((a, s) => [a[0] + s[0], a[1] + s[1]], [0, 0]);
}
export function nextEnd(m: Match): Match {
  const card = [...m.card, tally(rink(m.seed, m.end), m.stones).score];
  return { ...m, turn: 0, end: m.end + 1, stones: [], card };
}

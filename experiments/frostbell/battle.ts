import { canStand, center, distance2, random, same, TREE,
  type Gate, type Paths, type Point } from './board.ts';
import { bellRange, CAST_RANGE, chargeCost, DESIGNS, FINAL, attack, hitPower, radius, stamp, PLANS, type Seal,
  type Kind } from './catalog.ts';
import type { Ledger, Tower } from './campaign.ts';
import { ARRIVAL, health, TYPES, type Spawn, type Toy, type Wave } from './waves.ts';

export const STEP = 1 / 30;
export const VAULT_TIME = .43;
export const SPELL_TIME = 12;
export const HERO_SPEED = 5.3;
export const CAST_PERIOD = .315;

export interface Controls extends Point {
  target?: number;
  vault: boolean;
}
export const IDLE: Controls = { x: 0, z: 0, vault: false };

export type EffectType = 'fire' | 'launch' | 'impact' | 'spark' | 'combo' | 'miss' | 'vault' | 'land' | 'ready'
  | 'bell' | 'chill' | 'break' | 'leak' | 'entry' | 'spell' | 'fall' | 'stun' | 'collect' | 'charge'
  | 'arrival' | 'toll' | 'release' | 'clear' | 'loss' | 'win' | 'santa' | 'danger' | 'heal';
export interface Effect extends Point {
  type: EffectType;
  source: Kind | 'fox' | Toy;
  size: number;
  to?: Point;
}

export interface Body extends Point {
  px: number;
  pz: number;
  yaw: number;
}
interface Leap {
  start: Point;
  end: Point;
  time: number;
  hit: Set<number>;
}
export interface Hero extends Body {
  vx: number;
  vz: number;
  y: number;
  py: number;
  air: Leap | null;
  vaultCd: number;
  castCd: number;
  bell: number;
  stun: number;
  shield: number;
}

export interface Enemy extends Body {
  id: number;
  gate: Gate;
  toy: Toy;
  left: number;
  max: number;
  hp: number;
  pace: number;
  guard: boolean;
  cold: number;
  ice: number;
  mark: number;
  burn: number;
  scorch: number;
  foxScorch: number;
  doubled: number;
  flash: number;
  born: number;
  step: number;
  bend: number;
}
export interface TowerState extends Tower {
  pos: Point;
  reach: number;
  ready: number;
  count: number;
  last: number;
  streak: number;
  damage: number;
  angle: number;
  fired: number;
}
export interface Shot extends Point {
  from: Point;
  origin: number;
  target: Enemy;
  kind: Kind | 'fox';
  age: number;
  duration: number;
  hit: number;
  chill: boolean;
}
export interface Storm extends Point {
  delay: number;
  total: number;
  size: number;
}
export interface Boss {
  santa: Enemy;
  phase: number;
  spell: number;
  stars: Point[];
  nextToll: number;
}
export interface Damage {
  towerDamage: number;
  towerKills: number;
  total: number;
  fox: number;
  vault: number;
  bell: number;
  hits: number;
  stunned: number;
  collected: number;
}

function state(t: Tower, book: Ledger): TowerState {
  const { kind, level } = t;
  return {
    ...t, pos: center(t), ready: 0, count: 0, last: -1, streak: 0, angle: 0, fired: -1,
    reach: radius(kind, level, book.picks),
    damage: attack(book.seed, kind, level, book.picks),
  };
}

function commonTail(a: Point[], b: Point[]) {
  let length = 0;
  while (length < a.length && length < b.length && same(a[a.length - 1 - length]!, b[b.length - 1 - length]!)) length++;
  return length - 1;
}

export function startPoint(paths: Paths, wave: Wave) {
  const path = paths.lanes[wave.gates[0]!]!;
  return path[Math.min(4, path.length - 2)]!;
}

// Sweep from the far end back toward the fox. A leap can cross walls but must land on ice.
export function landing(hero: Point, x: number, z: number, blocked: Uint8Array) {
  for (let i = 30; i >= 3; i--) {
    const p = { x: hero.x + x * i * .16, z: hero.z + z * i * .16 };
    if (canStand(p, blocked)) return p;
  }
  return null;
}

export const clampRush = (step: number) => Math.min(1.35, Math.max(0, (step - 18) * .04));

export class Battle {
  readonly book: Ledger;
  readonly paths: Paths;
  readonly wave: Wave;
  readonly towers: TowerState[];
  readonly hero: Hero;
  readonly enemies: Enemy[] = [];
  readonly shots: Shot[] = [];
  readonly storms: Storm[] = [];
  toll: (Point & { age: number }) | null = null;
  readonly events: Effect[] = [];
  readonly joins: number[][];
  readonly chargeMax: number;
  readonly bellReach: number;
  readonly hit: number;
  readonly stamps: Partial<Record<Kind, Seal>> = {};
  readonly rng: () => number;
  readonly damage: Damage = { total: 0, towerDamage: 0, towerKills: 0, fox: 0, vault: 0, bell: 0, hits: 0, stunned: 0, collected: 0 };
  boss: Boss | null = null;
  life: number;
  kills = 0;
  time = 0;
  cursor = 0;
  weather = 5;
  done = false;
  private queues: Spawn[][] = [[], [], [], []];
  private id = 0;

  constructor(book: Ledger, paths: Paths, wave: Wave) {
    this.book = book;
    this.paths = paths;
    this.wave = wave;
    this.life = book.life;
    if (book.wave === FINAL) this.weather += ARRIVAL;
    this.towers = book.towers.map(t => state(t, book));
    this.joins = paths.lanes.map(a => paths.lanes.map(b => commonTail(a, b)));
    this.chargeMax = chargeCost(book.picks);
    this.bellReach = bellRange(book.picks);
    this.hit = hitPower(book.wave);
    for (const p of PLANS) this.stamps[p] = stamp(book.seed, p)!;
    this.rng = random(book.seed ^ (book.wave * 0x67f005));
    const p = startPoint(paths, wave);
    const gate = paths.lanes[wave.gates[0]!]![0]!;
    this.hero = {
      ...p, px: p.x, pz: p.z, y: 0, py: 0, vx: 0, vz: 0,
      yaw: Math.atan2(gate.x - p.x, gate.z - p.z),
      air: null, vaultCd: 0, castCd: 0, bell: 0, stun: 0, shield: 0,
    };
  }

  private event(type: EffectType, p: Point, source: Effect['source'] = 'fox', size = 1, to?: Point) {
    const e: Effect = { type, x: p.x, z: p.z, source, size };
    if (to) e.to = { x: to.x, z: to.z };
    this.events.push(e);
  }

  private spawn({ gate, toy }: Spawn) {
    const path = this.paths.lanes[gate]!;
    const pos = path[0]!;
    const next = path[1]!;
    const hp = health(this.wave, toy);
    const enemy: Enemy = {
      ...pos, id: ++this.id, gate, toy, hp, max: hp, left: path.length - 1,
      px: pos.x, pz: pos.z, yaw: Math.atan2(next.x - pos.x, next.z - pos.z),
      guard: false, cold: 0, ice: 0, mark: 0, burn: 0, scorch: 0, foxScorch: 0, doubled: 0, flash: 0,
      pace: TYPES[toy].speed, born: this.time, step: 0, bend: 0,
    };
    this.enemies.push(enemy);
    this.event(toy === 'santa' ? 'santa' : 'entry', pos, toy);
    if (toy === 'santa') this.boss = { santa: enemy, phase: 1, spell: 0, stars: [], nextToll: this.time + 5 };
    if (toy === 'snow') this.fall(this.hero, 1.65, 1.9);
  }

  get towerPercent() {
    return this.damage.total ? Math.round(100 * this.damage.towerDamage / this.damage.total) : 0;
  }

  get pending() {
    return this.wave.spawns.length - this.cursor + this.queues.reduce((n, q) => n + q.length, 0);
  }

  get nextSpawn() {
    let next = this.wave.spawns[this.cursor];
    for (const queue of this.queues) {
      if (queue[0] && (!next || queue[0].at < next.at)) next = queue[0];
    }
    return next;
  }

  private dispatch() {
    const spawns = this.wave.spawns;
    while (this.cursor < spawns.length && this.time >= spawns[this.cursor]!.at) {
      const s = spawns[this.cursor++]!;
      this.queues[s.gate]!.push(s);
    }
    for (const queue of this.queues) {
      if (!queue.length) continue;
      const gate = queue[0]!.gate;
      const path = this.paths.lanes[gate]!;
      if (!this.enemies.some(e => e.gate === gate && e.left > path.length - 2)) this.spawn(queue.shift()!);
    }
  }

  private fall(pos: Point, size: number, delay: number) {
    this.storms.push({ x: pos.x, z: pos.z, size, delay, total: delay });
    this.event('danger', pos, 'snow', size);
  }

  private freeze() {
    const h = this.hero;
    if (h.air || h.shield > 0) return;
    h.stun = 1.24;
    h.shield = 2.25;
    h.bell = Math.max(0, h.bell - 3);
    this.damage.stunned++;
    this.event('stun', h);
  }

  private tollBell() {
    const boss = this.boss;
    if (!boss) return;
    if (!boss.spell && this.time >= boss.nextToll) {
      this.toll = { x: boss.santa.x, z: boss.santa.z, age: -1.3 };
      this.event('toll', boss.santa, 'santa');
      boss.nextToll = this.time + 9 - boss.phase;
    }
    const t = this.toll;
    if (!t) return;
    t.age += STEP;
    if (t.age >= 0 && Math.abs(Math.sqrt(distance2(t, this.hero)) - t.age * 5.2) < .32) this.freeze();
    if (t.age >= 1.85) this.toll = null;
  }

  private blizzard() {
    const h = this.hero;
    const phase = this.boss?.phase ?? 0;
    if (this.time >= this.weather && (this.enemies.length || this.cursor < this.wave.spawns.length)) {
      this.weather = this.time + this.wave.blizzard - Math.max(phase - 1, 0) * .43;
      const delay = 1.68 - this.book.wave * .021;
      this.fall(h, 1.7, delay);
      if (phase > 0 || this.book.wave >= 9) {
        const a = this.rng() * Math.PI * 2;
        const dx = Math.sin(a) * 2.95;
        const dz = Math.cos(a) * 2.95;
        this.fall({ x: h.x + dx, z: h.z + dz }, 1.65, delay + .26);
        if (phase >= 2) this.fall({ x: h.x - dx, z: h.z - dz }, 1.65, delay + .26);
        if (phase >= 3) {
          this.fall({ x: h.x + dz, z: h.z - dx }, 1.6, delay + .5);
          this.fall({ x: h.x - dz, z: h.z + dx }, 1.6, delay + .5);
        }
      }
    }
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const s = this.storms[i]!;
      s.delay -= STEP;
      if (s.delay > 0) continue;
      this.event('fall', s, 'snow', s.size);
      if (distance2(s, h) < s.size ** 2) this.freeze();
      this.storms.splice(i, 1);
    }
  }

  private beginSpell(b: Boss) {
    b.spell = SPELL_TIME;
    b.phase++;
    this.event('spell', b.santa, 'santa', b.phase);
    // Draw from empty cells on the actual routes. The stars stay reachable even in a tight maze.
    const candidates = this.paths.lanes.flat().filter(p =>
      !same(p, TREE) && distance2(p, b.santa) > 3 && distance2(p, this.hero) > 2);
    for (let i = 0; i < 3; i++) {
      let best = -Infinity;
      let chosen = candidates[0]!;
      for (const p of candidates) {
        const spacing = Math.min(25, ...b.stars.map(s => distance2(p, s)));
        const value = (spacing < 7 ? -1000 : 0) + spacing * 1.75 - Math.abs(distance2(p, b.santa) - 20) + this.rng() * 12;
        if (value > best && !b.stars.includes(p)) {
          chosen = p;
          best = value;
        }
      }
      b.stars.push(chosen);
    }
  }

  private magic(b: Boss) {
    b.spell -= STEP;
    for (let i = b.stars.length - 1; i >= 0; i--) {
      const star = b.stars[i]!;
      if (distance2(this.hero, star) > 1.25 ** 2) continue;
      this.event('collect', star, 'santa', 4 - b.stars.length, this.hero);
      this.damage.collected++;
      this.charge(3);
      b.stars.splice(i, 1);
    }
    if (b.spell <= 0 || !b.stars.length) {
      b.spell = 0;
      this.event(b.stars.length ? 'heal' : 'release', b.santa, 'santa', b.stars.length);
      b.santa.hp = Math.min(b.santa.max, b.santa.hp + b.santa.max * .075 * b.stars.length);
      b.stars = [];
    }
  }

  private move(e: Enemy, ahead: (Enemy | undefined)[]) {
    e.px = e.x;
    e.pz = e.z;
    e.mark = Math.max(0, e.mark - STEP);
    e.doubled = Math.max(0, e.doubled - STEP);
    e.flash = Math.max(0, e.flash - STEP);
    e.cold = Math.max(0, e.cold - STEP);
    e.ice = Math.max(0, e.ice - STEP);
    if (e.burn > 0) {
      const time = Math.min(STEP, e.burn);
      const hit = e.scorch * time / e.burn;
      this.hurt(e, hit, 'burn');
      e.foxScorch *= 1 - time / e.burn;
      e.scorch -= hit;
      e.burn -= time;
    }
    if (e.hp <= 0) return;
    const santa = e.toy === 'santa';
    const pace = e.pace * (1 + clampRush(e.step)) * (santa && this.boss?.phase === 3 ? 1.3 : 1);
    const slow = santa ? (e.cold ? .89 : 1) : e.ice ? 0 : e.cold ? .7 : 1;
    let next = santa && this.boss?.spell ? e.left : e.left - pace * slow * STEP;
    // Stable single-file queues with zipper merges. Only compare lanes once their tails meet.
    for (const lead of ahead) {
      if (!lead) continue;
      const join = this.joins[e.gate]![lead.gate]!;
      if (lead.left < join + 1 && next < join + 1) next = Math.max(next, Math.min(join, lead.left) + 1);
    }
    next = Math.min(next, e.left);
    e.bend = Math.max(0, e.bend - (e.left - next));
    e.step += e.left - next;
    e.left = next;
    if (next <= 0) {
      this.event('leak', TREE, e.toy, TYPES[e.toy].leak);
      this.life = Math.max(0, this.life - TYPES[e.toy].leak);
      e.hp = 0;
      return;
    }
    ahead[e.gate] = e;
    const lane = this.paths.lanes[e.gate]!;
    const tile = Math.ceil(next);
    const from = lane[lane.length - tile - 1]!;
    const to = lane[lane.length - tile]!;
    e.x = from.x + (to.x - from.x) * (tile - next);
    e.z = from.z + (to.z - from.z) * (tile - next);
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    if (yaw !== e.yaw) e.bend = 2;
    e.yaw = yaw;
    e.guard = (e.toy === 'bauble' && e.hp > .5 * e.max) ||
      this.enemies.some(other => other.toy === 'drum' && other.hp > 0 && distance2(other, e) < 2.55 ** 2);
  }

  private hurt(e: Enemy, amount: number, who: 'fox' | 'vault' | 'bell' | 'tower' | 'burn') {
    if (e.hp <= 0) return;
    const b = e.toy === 'santa' ? this.boss : null;
    // Each spell is a recovery window for the parade. Show the shield even when attacking it.
    if (b?.spell) return;
    const floor = b && b.phase < 3 ? e.max * (3 - b.phase) / 3 : 0;
    const damage = Math.min(e.hp - floor, amount);
    e.hp = Math.max(floor, e.hp - damage);
    // Split mixed burns by remaining damage and credit a finishing tick to its larger source.
    const share = who === 'tower' ? 1 : who === 'burn' ? 1 - e.foxScorch / e.scorch : 0;
    this.damage.towerDamage += damage * share;
    this.damage.total += damage;
    if (who !== 'tower' && who !== 'burn') this.damage[who] += damage;
    if (who !== 'burn') e.flash = .105;
    if (e.hp <= 0) {
      this.kills++;
      if (share >= .5) this.damage.towerKills++;
      this.event('break', e, e.toy, e.toy === 'santa' ? 3 : 1);
      if (b) {
        this.boss = null;
        this.toll = null;
        // Breaking the spell sends every surviving member of Santa's parade home.
        this.cursor = this.wave.spawns.length;
        this.queues.forEach(queue => { queue.length = 0; });
        for (const toy of this.enemies) {
          if (toy.hp > 0) {
            toy.hp = 0;
            this.kills++;
            this.event('break', toy, toy.toy);
          }
        }
      }
    } else if (b && e.hp <= floor + .00001) {
      this.beginSpell(b);
    }
  }

  private charge(amount: number) {
    const h = this.hero;
    if (h.bell >= this.chargeMax) return;
    h.bell = Math.min(this.chargeMax, h.bell + amount);
    if (h.bell >= this.chargeMax) this.event('ready', h);
  }

  private mark(e: Enemy, time: number) {
    e.mark = Math.max(e.mark, time * (this.book.picks.includes('ribbon') ? 2 : 1));
  }

  private chill(e: Enemy, time: number) {
    if (!e.cold) this.event('chill', e);
    e.cold = Math.max(e.cold, time * (this.book.picks.includes('rime') ? 2 : 1));
  }

  private burn(e: Enemy, damage: number, fox = false) {
    const amount = damage * (this.book.picks.includes('coal') ? 2 : 1);
    e.burn = 3;
    e.scorch += amount;
    if (fox) e.foxScorch += amount;
  }

  private hittable(e: Enemy) {
    return e.hp > 0 && !(this.boss?.spell && e === this.boss.santa);
  }

  private hitToy(e: Enemy, kind: Kind, base: number, chill = false) {
    if (!this.hittable(e)) return;
    const picks = this.book.picks;
    if (kind === 'fir' || chill) this.chill(e, kind === 'fir' ? 2 : 3);
    if (kind === 'star' || (kind === 'cane' && picks.includes('tinsel'))) this.mark(e, kind === 'star' ? 4 : 2);
    let hit = base;
    switch (this.stamps[kind]) {
      case 'frost': if (e.cold) hit *= 2.4; break;
      case 'ember': if (e.burn) hit *= 2.4; break;
      case 'fox': if (distance2(e, this.hero) < 9) hit *= 2; break;
      case 'bend': if (e.bend) hit *= 2.6; break;
    }
    if (e.mark) {
      hit *= picks.includes('ribbon') ? 1.9 : 1.45;
      if (picks.includes('braid')) this.charge(this.chargeMax * .03);
    } else if (e.guard) hit *= .55;
    if (e.cold) {
      if (kind === 'prism') hit *= 1.75;
      if (picks.includes('crack')) hit *= 1.45;
    }
    if (e.burn) {
      if (kind === 'carousel') hit *= 2;
      if (picks.includes('lantern')) hit *= 1.45;
    }
    if ((e.hp > .5 * e.max && picks.includes('aurora')) || (e.hp < .5 * e.max && picks.includes('midnight'))) hit *= 1.55;
    if (e.doubled) {
      e.doubled = 0;
      hit *= 2;
      this.event('combo', e, kind);
    }
    if (kind === 'stove' || kind === 'candle') this.burn(e, hit * (kind === 'stove' ? .75 : 1.35));
    this.hurt(e, hit, 'tower');
    this.event('impact', e, kind);
  }

  private impact(s: Shot) {
    const { kind, hit, target: e } = s;
    if (kind === 'fox') {
      if (!this.hittable(e)) return;
      this.mark(e, 3.25);
      this.charge(1);
      this.damage.hits++;
      if (this.book.picks.includes('rime')) this.chill(e, 1.5);
      if (this.book.picks.includes('flint')) this.burn(e, hit * .5, true);
      if (this.book.picks.includes('flare')) {
        const other = this.enemies.find(a => a !== e && a.hp > 0 && distance2(a, e) < 2.1 ** 2);
        if (other) {
          this.hurt(other, hit * .675, 'fox');
          this.event('spark', e, 'fox', 1, other);
        }
        this.hurt(e, hit * 1.35, 'fox');
      } else this.hurt(e, hit, 'fox');
      this.event('impact', e);
    } else if (kind === 'stove' || kind === 'fir') {
      const splash = kind === 'fir' ? 1.25 : 1.65;
      this.event('spark', e, kind, splash);
      for (const other of this.enemies) {
        if (other.hp > 0 && distance2(other, e) < splash ** 2) this.hitToy(other, kind, hit);
      }
    } else if (kind === 'chime') {
      const jumps = e.mark ? 5 : 3;
      if (!this.enemies.some(a => a !== e && a.hp > 0 && distance2(a, e) <= 4.01)) {
        if (e.hp > 0) this.hitToy(e, kind, hit * 2);
        return;
      }
      let target = e;
      const visited: Enemy[] = [];
      for (let i = 0; i < jumps; i++) {
        if (target.hp > 0) this.hitToy(target, kind, hit);
        visited.push(target);
        const next = this.enemies.find(a => a.hp > 0 && !visited.includes(a) && distance2(a, target) <= 4.01);
        if (!next) break;
        this.event('spark', target, kind, 1, next);
        target = next;
      }
    } else if (e.hp > 0) this.hitToy(e, kind, hit, s.chill);
  }

  private bolt(from: Point, target: Enemy, kind: Kind | 'fox', hit: number, chill = false) {
    const origin = kind === 'fox' ? this.hero.y + .92 : 1.36;
    this.shots.push({ x: from.x, z: from.z, from: { x: from.x, z: from.z }, target, kind, age: 0,
      duration: .085 + Math.sqrt(distance2(from, target)) / 29, hit, chill, origin });
    this.event(kind === 'fox' ? 'fire' : 'launch', from, kind, 1, target);
  }

  private tower(t: TowerState) {
    const { pos, reach, kind, damage } = t;
    t.ready -= STEP;
    if (t.ready > 0) return;
    t.ready = 0;
    let target: Enemy | undefined;
    let best = -Infinity;
    for (const e of this.enemies) {
      if (!this.hittable(e) || distance2(pos, e) > reach ** 2) continue;
      let score = -e.left;
      if (kind === 'clock' || kind === 'candle') score = e.hp;
      else if (kind === 'star' && !e.mark) score += 500;
      if (score > best) {
        target = e;
        best = score;
      }
    }
    if (!target) return;
    t.count++;
    t.ready += DESIGNS[kind].period;
    t.fired = this.time;
    t.angle = Math.atan2(target.x - pos.x, target.z - pos.z);
    if (kind === 'carousel') {
      this.event('spark', pos, kind, reach);
      for (const e of this.enemies) {
        if (e.hp > 0 && distance2(pos, e) <= reach ** 2) this.hitToy(e, kind, damage);
      }
      return;
    }
    t.streak = t.last === target.id ? Math.min(6, t.streak + 1) : 0;
    t.last = target.id;
    const hit = kind === 'clock' ? damage * (1 + t.streak * .18) : damage;
    this.bolt(pos, target, kind, hit, kind === 'prism' && t.count % 3 === 0);
  }

  private skate(input: Controls) {
    const h = this.hero;
    const picks = this.book.picks;
    h.px = h.x;
    h.pz = h.z;
    h.py = h.y;
    h.shield = Math.max(0, h.shield - STEP);
    h.stun = Math.max(0, h.stun - STEP);
    h.vaultCd = Math.max(0, h.vaultCd - STEP);
    h.castCd = Math.max(0, h.castCd - STEP);
    const length = Math.hypot(input.x, input.z);
    const dx = length ? input.x / length : 0;
    const dz = length ? input.z / length : 0;

    if (h.stun) {
      h.vx = h.vz = 0;
      return;
    }
    if (input.vault && !h.vaultCd && !h.air) {
      const x = length ? dx : Math.sin(h.yaw);
      const z = length ? dz : Math.cos(h.yaw);
      const end = landing(h, x, z, this.paths.blocked);
      if (end) {
        this.event('vault', h, 'fox', 1, end);
        h.yaw = Math.atan2(x, z);
        h.air = { start: { x: h.x, z: h.z }, end, time: 0, hit: new Set() };
        h.vaultCd = picks.includes('boots') ? 2.2 : 3.5;
      } else this.event('miss', h);
    }

    if (h.air) {
      const a = h.air;
      a.time += STEP;
      const t = Math.min(1, a.time / VAULT_TIME);
      h.x = a.start.x + (a.end.x - a.start.x) * t;
      h.z = a.start.z + (a.end.z - a.start.z) * t;
      h.y = Math.sin(t * Math.PI) * 2.3;
      h.vx = h.vz = 0;
      for (const e of this.enemies) {
        if (!this.hittable(e) || a.hit.has(e.id) || distance2(h, e) > 1.15 ** 2) continue;
        a.hit.add(e.id);
        this.mark(e, 4);
        e.doubled = 4;
        if (picks.includes('cookie')) this.chill(e, 4);
        this.hurt(e, this.hit * (picks.includes('boots') ? 4 : 2), 'vault');
        this.event('impact', e);
      }
      if (t >= 1) {
        h.air = null;
        h.y = 0;
        this.event('land', h);
      }
    } else {
      h.vx += (dx * HERO_SPEED - h.vx) * .36;
      h.vz += (dz * HERO_SPEED - h.vz) * .36;
      const nx = h.x + h.vx * STEP;
      const nz = h.z + h.vz * STEP;
      if (canStand({ x: nx, z: h.z }, this.paths.blocked)) h.x = nx;
      else h.vx = 0;
      if (canStand({ x: h.x, z: nz }, this.paths.blocked)) h.z = nz;
      else h.vz = 0;
      if (length) h.yaw = Math.atan2(dx, dz);
    }

    if (h.bell >= this.chargeMax) {
      const caught = this.enemies.filter(e => this.inReach(e, this.bellReach));
      if (caught.length) {
        h.bell = 0;
        this.event('bell', h, 'fox', this.bellReach);
        for (const e of caught) {
          const hit = this.hit * (e.cold ? 6 : 3.75) * (picks.includes('cookie') ? 1.5 : 1);
          if (picks.includes('cookie')) this.chill(e, 4);
          e.ice = .86;
          this.mark(e, 4);
          this.hurt(e, hit, 'bell');
          this.event('impact', e);
        }
      }
    }
    const aim = this.target(input.target);
    if (aim) {
      if (!length && !h.air) h.yaw = Math.atan2(aim.x - h.x, aim.z - h.z);
      if (!h.castCd) {
        this.bolt(h, aim, 'fox', this.hit);
        h.castCd = CAST_PERIOD;
      }
    }
  }

  inReach(e: Enemy, range: number) {
    return this.hittable(e) && distance2(e, this.hero) <= range ** 2;
  }

  target(focus?: number) {
    let aim: Enemy | undefined;
    for (const e of this.enemies) {
      if (!this.inReach(e, CAST_RANGE)) continue;
      if (focus === e.id) return e;
      if (!aim || distance2(e, this.hero) < distance2(aim, this.hero)) aim = e;
    }
    return aim;
  }

  tick(input: Controls) {
    this.events.length = 0;
    if (this.done) return;
    this.time += STEP;
    this.dispatch();
    this.skate(input);
    if (this.boss?.spell) this.magic(this.boss);
    if (this.book.wave === FINAL && this.time >= .31 && this.time - STEP < .31) this.event('arrival', TREE, 'santa');
    this.blizzard();
    this.tollBell();
    this.enemies.sort((a, b) => a.left - b.left || a.id - b.id);
    const ahead: (Enemy | undefined)[] = [];
    for (const enemy of this.enemies) this.move(enemy, ahead);
    for (const t of this.towers) this.tower(t);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      s.age += STEP;
      const t = Math.min(1, s.age / s.duration);
      s.x = s.from.x + (s.target.x - s.from.x) * t;
      s.z = s.from.z + (s.target.z - s.from.z) * t;
      if (t >= 1) {
        this.impact(s);
        this.shots.splice(i, 1);
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i]!.hp <= 0) this.enemies.splice(i, 1);
    }
    if (!this.life || (this.cursor === this.wave.spawns.length && !this.enemies.length &&
      !this.queues.some(q => q.length))) {
      this.done = true;
      this.event(!this.life ? 'loss' : this.book.wave === FINAL ? 'win' : 'clear', TREE);
    }
  }
}

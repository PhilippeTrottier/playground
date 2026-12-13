import { TAU, GOLD, SNOW, RED, LIGHT, MINT } from './craft.ts';
import { figures } from './figures.ts';
import type { Toy } from './waves.ts';
import { STEP, type Battle, type Effect } from './battle.ts';
import type { Batches } from './batch.ts';
import { mix, type Rig } from './camera.ts';
import { DESIGNS, type Kind } from './catalog.ts';
import { random, TREE, type Point } from './board.ts';

export type Cue = Effect | (Point & { type: 'build' | 'sell' | 'upgrade'; source: Kind; size: number });

interface Flare { x: number; y: number; z: number; dx: number; dy: number; dz: number;
  age: number; life: number; tone: string; size: number; spin: number; }
export interface Ripple { cue: Cue; age: number; life: number; color: string }

const energy = ['#fbe472', '#ff9a32', '#ff5252', '#b3fcff', '#61ffca'];
function paint(e: Cue) {
  if (e.type === 'stun' || e.type === 'leak' || e.type === 'loss') return RED;
  if (e.type === 'chill' || e.type === 'fall') return '#a2e9ff';
  if (e.type === 'combo') return GOLD;
  if (e.type === 'vault') return MINT;
  if (e.source in DESIGNS) return DESIGNS[e.source as Kind].color;
  return e.source === 'fox' ? LIGHT : GOLD;
}

export class Effects {
  readonly ripples: Ripple[] = [];
  readonly bits: Flare[] = [];
  private rng = random(67145);
  private fireworks = 0;
  private trail = 0;

  clear() {
    this.ripples.length = this.bits.length = 0;
    this.fireworks = 0;
    this.trail = 0;
  }

  private spray(p: Point, height: number, color: string, count: number, amount: number) {
    const rand = this.rng;
    for (let i = 0; i < count && this.bits.length < 285; i++) {
      const a = rand() * TAU;
      const speed = (.42 + rand() * 2.7) * amount;
      this.bits.push({ x: p.x, y: height, z: p.z, dx: speed * Math.sin(a), dz: speed * Math.cos(a),
        dy: (.63 + rand() * 2.9) * amount, age: 0, life: (.274 + rand() * .418) * Math.min(amount, 2),
        size: (.035 + rand() * .076) * Math.min(amount, 1.6), spin: a,
        tone: i % 3 ? color : energy[Math.floor(rand() * energy.length)]! });
    }
  }

  emit(e: Cue, rig: Rig, reduced: boolean) {
    if (e.type === 'launch' || e.type === 'fire' || e.type === 'danger') return;
    const color = paint(e);
    const smash = e.type === 'break';
    const giant = e.type === 'santa' || (smash && e.source === 'santa');
    const wave = e.type === 'bell' || e.type === 'land' || e.type === 'spell' || e.type === 'release';
    const crash = e.type === 'fall' || e.type === 'leak' || e.type === 'loss' || e.type === 'stun';
    const plan = e.type === 'upgrade' || e.type === 'build' || e.type === 'sell';
    const hit = e.type === 'impact';
    if (this.ripples.length < 140) {
      this.ripples.push({ cue: e, age: 0, life: giant || e.type === 'leak' ? .91 :
        hit ? .186 : e.type === 'spark' ? .23 : .474, color });
    }
    if (reduced) return;
    if (giant || wave || crash) rig.shake = Math.max(rig.shake, giant ? .175 : wave ? .079 : .113);
    if (e.type === 'win') this.fireworks = 3;
    if (e.type === 'loss') this.spray(e, 3.41, RED, 35, 1.52);
    if (giant || smash || wave || crash || plan || hit) {
      this.spray(e, giant ? 1.247 : wave ? .291 : .608, color, giant ? 56 :
        smash || crash || wave ? 13 : plan ? 21 : 3, giant ? 2.46 : hit ? .58 : 1);
    }
  }

  draw(batch: Batches, rig: Rig, fight: Battle | null, alpha: number, dt: number, reduced: boolean) {
    if (this.fireworks > 0 && dt > 0) {
      this.fireworks -= dt;
      if (this.rng() < dt * 8) {
        const h = fight?.hero ?? TREE;
        this.spray({ x: h.x + this.rng() * 6 - 3, z: h.z + this.rng() * 6 - 3 }, 1.986,
          energy[Math.floor(this.rng() * energy.length)]!, 26, 1.85);
      }
    }
    const h = fight?.hero;
    if (h && !fight?.done && !reduced) {
      this.trail += dt;
      if (this.trail > .046 && (h.air || Math.hypot(h.vx, h.vz) > 1.5)) {
        this.trail = 0;
        this.spray(h, h.y + .056, h.air ? GOLD : SNOW, h.air ? 6 : 2, .45);
      }
    }
    const chip = batch.part('flake', c => c.gem(SNOW, 0, 0, 0, 1, 1.8, 1), 320);
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const p = this.bits[i]!;
      p.age += dt;
      if (p.age >= p.life) { this.bits.splice(i, 1); continue; }
      const r = 1 - p.age / p.life;
      p.y += p.dy * dt;
      p.dy -= dt * 10;
      if (p.y < .09) { p.y = .09; p.dy = Math.abs(p.dy) * .35; }
      p.x += p.dx * dt;
      p.z += p.dz * dt;
      batch.put(chip, p.x, p.y, p.z, p.spin, p.size * Math.sqrt(r), p.spin + p.age * 8, p.age * 9, 1, p.tone);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const pulse = this.ripples[i]!;
      pulse.age += dt;
      if (pulse.age > pulse.life) { this.ripples.splice(i, 1); continue; }
      const { cue, age, color, life } = pulse;
      const t = age / life;
      const r = 1 - t;
      if (!reduced && cue.type === 'break') {
        const toy = cue.source as Toy;
        batch.put(batch.part(toy, figures[toy], 64), cue.x, Math.sin(t * Math.PI) * .61, cue.z,
          t * 4.69, Math.max(.01, r), t * 1.631, t * 1.246, 1, SNOW);
      }
      const hasWave = cue.type === 'bell' || cue.type === 'fall' || cue.type === 'entry' ||
        cue.type === 'land' || cue.type === 'build' || cue.type === 'upgrade' || cue.type === 'spark';
      if (hasWave && !('to' in cue && cue.to)) {
        batch.circle(cue.x, cue.z, cue.size * (reduced ? 1 : 1 - r ** 3), color);
      }
      if ('to' in cue && cue.to && (cue.type === 'spark' || cue.type === 'vault' || cue.type === 'collect')) {
        for (let j = 0; j < 8; j++) {
          const a = j / 8;
          batch.glowAt(mix(cue.x, cue.to.x, a), .634 + .078 * Math.sin(j * 3), mix(cue.z, cue.to.z, a), .328 * r, color, rig.eye);
        }
      } else if (cue.type !== 'miss') {
        batch.glowAt(cue.x, .57, cue.z, r * (cue.type === 'impact' ? .61 : 1.42), color, rig.eye);
      }
    }

    if (!fight) return;
    const shot = batch.part('shot', c => c.orb(SNOW, 0, 0, 0, 1, 1, 1, [0, 0, 0], 6), 180);
    for (const s of fight.shots) {
      const primary = s.kind === 'fox';
      const tint = s.kind === 'fox' ? LIGHT : DESIGNS[s.kind].color;
      const t = Math.max(0, s.age - STEP * (1 - alpha)) / s.duration;
      const x = mix(s.from.x, s.target.x, t);
      const z = mix(s.from.z, s.target.z, t);
      const height = (a: number) => mix(s.origin, s.target.toy === 'santa' ? 1.44 : .696, a) +
        Math.sin(a * Math.PI) * (primary ? .448 : .771);
      const y = height(t);
      batch.put(shot, x, y, z, 0, primary ? .094 : .157, 0, 0, 1, tint);
      batch.glowAt(x, y, z, primary ? .314 : .53, tint, rig.eye);
      if (!primary && !reduced) {
        // Leave a taper of colored beads on the actual arc, even on short-range shots.
        for (let i = 1; i <= 4; i++) {
          const a = t - i * .084;
          if (a <= 0) break;
          batch.put(shot, mix(s.from.x, s.target.x, a), height(a), mix(s.from.z, s.target.z, a),
            0, .134 - i * .022, 0, 0, 1, tint);
        }
      }
    }
  }
}

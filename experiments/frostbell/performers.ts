import type { Batches } from './batch.ts';
import { mix, portrait, wrap, type View } from './camera.ts';
import { boot, figures, fox, santaArm, scarf, sleeve, tail } from './figures.ts';
import { GOLD, LIGHT, SNOW } from './craft.ts';
import type { Rig } from './camera.ts';
import { sleigh } from './toys.ts';
import { FINAL } from './catalog.ts';
import { ARRIVAL, santaGate } from './waves.ts';
import type { Enemy } from './battle.ts';

const sleighVisible = (v: View, t: number) =>
  v.game.book.wave === FINAL && t < ARRIVAL + 1.69 && !v.reduced;

const signs = [-1, 1];
export const standHeight = (e: Enemy) => e.toy === 'santa' ? 2.51 : e.toy === 'snow' ? 1.64 :
  e.toy === 'drum' ? 1.59 : 1.23;

export class Performers {
  private gait = 0;
  private facing = .55;
  private headings = new Map<number, number>();

  clear() {
    this.gait = 0;
    this.headings.clear();
  }

  skater(batch: Batches, rig: Rig, v: View, time: number, dt: number) {
    const h = v.game.fight?.hero;
    const speed = h ? Math.min(1, Math.hypot(h.vx, h.vz) / 5.3) : 0;
    const x = h ? mix(h.px, h.x, v.alpha) : portrait.x;
    const y = h ? mix(h.py, h.y, v.alpha) : 0;
    const z = h ? mix(h.pz, h.z, v.alpha) : portrait.z;
    const target = h?.yaw ?? .42 + (v.reduced ? 0 : Math.sin(time * .858) * .272);
    this.facing += wrap(target - this.facing) * (1 - Math.exp(-dt * 17));
    if (!h && !time) this.facing = target;
    const yaw = this.facing;
    const feel = v.reduced ? 0 : 1;
    const stunned = h && h.stun > 0;
    const leap = y / 2.3;
    this.gait += dt * speed * 10;
    const stride = Math.sin(this.gait) * speed;
    const rise = (Math.abs(stride) * .033 + Math.sin(time * 2.9) * .016) * feel;
    const kick = h ? h.castCd * 3 : 0;
    const baseY = y + rise;
    const part = (right: number, ahead: number) => ({
      x: x + right * Math.cos(yaw) + ahead * Math.sin(yaw),
      z: z - right * Math.sin(yaw) + ahead * Math.cos(yaw),
    });
    batch.shadow(x, z, .694 - leap * .15);
    if (h) {
      batch.circle(x, z, .492, h.stun ? '#ff4766' : '#fff4af');
      batch.circle(x, z, .534, '#1b7583');
    }
    const lean = stunned ? -.212 : (speed * .07 + leap * .147) * feel;
    batch.put(batch.part('fox', fox, 1), x, baseY, z, yaw, 1, lean, feel * .059 * stride);
    const root = part(-.026, -.158);
    batch.put(batch.part('tail', tail, 1), root.x, baseY + .343, root.z,
      yaw + Math.sin(time * 3.9) * .241 * feel, 1, .15 - speed * .44 + leap * .422);
    for (const sign of signs) {
      const foot = part(sign * (.109 + speed * .034), sign * stride * .173);
      const lift = Math.max(0, stride * sign) * .091;
      batch.put(batch.part('skates', c => boot(c, 'fox'), 2), foot.x, y + .251 + lift, foot.z,
        yaw + sign * speed * .33, 1, leap * .55 + stride * sign * .291, sign * .066);
      const paw = part(sign * .24, .03 + lean * .71);
      const cast = sign === -1;
      const swing = cast ? -.48 - kick * .77 : stride * .397;
      batch.put(batch.part(cast ? 'baton' : 'mitt', c => sleeve(c, cast), 1),
        paw.x, baseY + .652, paw.z, yaw, 1, swing - .143, sign * (.214 + leap * .68));
      const end = part(.146 + sign * .116, -.341);
      batch.put(batch.part('scarf', scarf, 2), end.x, baseY + .724, end.z,
        yaw - sign * .205, 1, -.53 + speed * .604 + feel * Math.sin(time * 8 + sign) * .134);
    }
    if (h) {
      if (h.bell >= (v.game.fight?.chargeMax ?? 9)) {
        batch.glowAt(x, y + .841, z, 1.045, '#a16512', rig.eye);
      }
      if (stunned) {
        batch.put(batch.part('ice', c => c.gem('#8fefff', 0, .71, 0, .722, 1.192, .722), 1, true), x, 0, z);
      }
      if (leap > 0) batch.glowAt(x, y + .224, z, .878, '#5beada', rig.eye);
    }
  }

  parade(batch: Batches, rig: Rig, v: View, time: number, dt: number) {
    const fight = v.game.fight;
    if (!fight) return;
    if (sleighVisible(v, fight.time)) {
      const gate = santaGate(fight.book.seed);
      const p = v.game.board.gates[gate]!;
      const yaw = -gate * Math.PI / 2;
      const before = fight.time < ARRIVAL;
      const t = before ? (ARRIVAL - fight.time) / ARRIVAL : (fight.time - ARRIVAL) / 1.69;
      const depth = -6 * t;
      const x = p.x + Math.sin(yaw) * depth;
      const z = p.z + Math.cos(yaw) * depth;
      const y = .074 + (before ? 4.1 * t : 6 * t);
      batch.put(batch.part('sleigh', sleigh, 1), x, y, z, yaw, .88, -.063);
      batch.glowAt(x, y + .43, z, 1.51, '#ff982a', rig.eye);
      if (before) {
        batch.put(batch.part('driver', figures.santa, 1), x, y + .31, z, yaw, .97);
        for (const s of signs) {
          batch.put(batch.part('driverArm' + s, c => santaArm(c, s === 1), 1),
            x + s * .384 * Math.cos(yaw), y + 1.415, z - s * .384 * Math.sin(yaw), yaw, .97, -1.246, s * .288);
        }
      }
    }
    if (fight.toll) {
      const { x, z, age } = fight.toll;
      const size = age < 0 ? 1.2 - age * 1.92 : Math.max(.4, age * 5.2);
      batch.circle(x, z, size, age < 0 ? '#ff9d51' : '#ff194e', .141);
      batch.circle(x, z, size + .081, '#ff2448', .247);
      if (age > 0) {
        for (let i = 0; i < 36; i++) {
          const a = Math.PI * 2 * i / 36;
          batch.put(batch.part('wave', c => c.gem('#ff214f', 0, 0, 0, .083, .32, .083), 42),
            x + Math.sin(a) * size, .297, z + Math.cos(a) * size);
        }
      }
    }
    for (const e of fight.enemies) {
      if (!rig.sees(e, 1.94)) continue;
      const { toy } = e;
      const heading = this.headings.get(e.id) ?? e.yaw;
      const yaw = heading + wrap(e.yaw - heading) * (1 - Math.exp(-dt * 18));
      this.headings.set(e.id, yaw);
      const x = mix(e.px, e.x, v.alpha);
      const z = mix(e.pz, e.z, v.alpha);
      const boss = toy === 'santa';
      const big = boss || toy === 'snow';
      const height = standHeight(e);
      const swing = Math.sin(e.step * (boss ? 6 : 8.5));
      const rise = v.reduced ? 0 : Math.abs(swing) * (big ? .036 : .064);
      const stunned = e.ice > 0;
      const pop = e.flash * (v.reduced ? 0 : .85);
      const icy = e.cold > 0 || stunned;
      const flash = e.flash > 0 && !v.reduced;
      const hood = boss && fight.boss?.spell;
      const tone = flash ? '#ffe1b0' : icy ? '#96deff' : '#ffffff';
      const lean = v.reduced ? 0 : Math.sin(e.step * 5) * (toy === 'bauble' ? .237 : .046);
      const age = fight.time - e.born;
      const entry = v.reduced ? 1 : Math.min(1, age * 4.8 + .15);
      const y = rise + (boss ? .057 + (1 - entry) * .383 : 0);
      const visible = boss ? 1 : entry;
      // A slow boss can cover the fox for several seconds while crossing the camera sightline.
      const fade = fight.hero.y < height * .75 && rig.blocks(v, x, z, boss ? .73 : big ? .55 : .42);
      batch.shadow(x, z, big ? .748 : .559);
      batch.put(batch.part(toy, figures[toy], 64, fade), x, y, z, yaw, visible * (1 + pop), stunned ? -.151 : 0,
        lean, 1 - pop * 1.385, tone);
      for (const s of signs) {
        const offset = (boss ? .158 : .111) * s;
        const ahead = s * swing * .127 + (toy === 'deer' ? .152 : 0);
        const bx = x + offset * Math.cos(yaw) + ahead * Math.sin(yaw);
        const bz = z - offset * Math.sin(yaw) + ahead * Math.cos(yaw);
        const scale = boss ? 1.58 : 1;
        batch.put(batch.part(toy + 'feet', c => boot(c, toy), 128, fade), bx, .222 * scale + Math.max(0, s * swing) * .086,
          bz, yaw, scale * visible, -s * swing * .468);
        if (boss) {
          const lift = fight.toll && fight.toll.age < 0 && s > 0 ? 1.631 : 0;
          const arm = -.523 + s * swing * .53 - lift - (hood && !v.reduced ? 1.295 + .35 * Math.sin(time * 6) : 0);
          batch.put(batch.part('arm' + s, c => santaArm(c, s > 0), 1, fade),
            x + s * .39 * Math.cos(yaw), 1.134 + y, z - s * .39 * Math.sin(yaw), yaw, 1, arm, s * .259);
        }
      }
      if (e.guard && !e.mark) batch.circle(x, z, .469, '#ffc24d');
      if (e.mark) {
        batch.put(batch.part('marked', c => c.star(GOLD, 0, 0, 0, .116), 64),
          x, height + .087, z, v.yaw, 1, -.381);
      }
      if (e.burn) {
        batch.glowAt(x, .541, z, .791, '#ff4918', rig.eye);
        batch.put(batch.part('embers', c => c.gem('#ff7317', 0, 0, 0, .147, .328, .126), 64),
          x - .277, .37 + .056 * Math.sin(time * 13), z);
      }
      if (icy) batch.circle(x, z, .397, '#adffff');
      if (hood) {
        batch.put(batch.part('dome', c => c.orb('#ffe881', 0, 1.205, 0, 1.131, 1.605, 1.131, [0, 0, 0], 12),
          1, true), x, 0, z);
        batch.circle(x, z, 1.054, LIGHT);
        batch.glowAt(x, 1.124, z, 1.77, '#bc642b', rig.eye);
      }
    }
    for (const p of fight.boss?.stars ?? []) {
      batch.circle(p.x, p.z, .78, GOLD);
      batch.put(batch.part('prize', c => c.star(LIGHT, 0, 0, 0, .439), 4),
        p.x, .927 + .122 * Math.sin(time * 5), p.z, v.yaw + Math.sin(time * 3) * .678);
      batch.glowAt(p.x, .903, p.z, 1.22, GOLD, rig.eye);
    }
    for (const storm of fight.storms) {
      const t = 1 - storm.delay / storm.total;
      batch.circle(storm.x, storm.z, storm.size, '#e01851');
      batch.circle(storm.x, storm.z, storm.size * t, '#ff5318', .077);
      batch.put(batch.part('storm', c => {
        c.gem('#6198ed', 0, 0, 0, .414, .844, .414);
        c.gem(SNOW, .133, .165, 0, .291, .735, .298);
      }, 20), storm.x, .461 + (1 - t ** 3) * 6, storm.z, time * 1.9);
    }
  }
}

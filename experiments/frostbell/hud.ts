import { clamp, COMPASS, distance2, GATES, LANES, MID, SIZE, TREE, type Point } from './board.ts';
import { CAST_RANGE } from './catalog.ts';
import { arriving, mix, opening, type Rig, type View } from './camera.ts';
import { standHeight } from './performers.ts';
import type { Effects } from './effects.ts';
import type { Battle } from './battle.ts';
import { TYPES } from './waves.ts';

const ink = '#132342';
const cream = '#fff5c0';
const bright = '#ffe184';
const snow = '#f6fbff';
const font = 'system-ui, sans-serif';

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  color: string, radius = 8) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  color = snow, bg = ink, size = 14) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = '750 ' + size + 'px ' + font;
  const width = ctx.measureText(text).width + 14;
  pill(ctx, x - width / 2, y - size * .82, width, size * 1.64, bg);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function radar(ctx: CanvasRenderingContext2D, view: View, fight: Battle, width: number) {
  const span = width < 1150 ? 144 : 169;
  const cell = span / SIZE;
  const left = width - span - 24;
  const top = 76;
  ctx.save();
  ctx.translate(left, top);
  pill(ctx, -10, -10, span + 20, span + 20, '#061733eb', 14);
  pill(ctx, 0, 0, span, span, '#31537b', 7);
  ctx.translate(cell / 2, cell / 2);
  for (const p of view.game.board.rocks) {
    ctx.fillStyle = '#122844';
    ctx.fillRect((p.x - .44) * cell, (p.z - .44) * cell, 1.88 * cell, 1.88 * cell);
  }
  for (const t of fight.towers) {
    const firing = fight.time - t.fired < .36;
    ctx.fillStyle = firing ? bright : '#8598ae';
    ctx.fillRect((t.x - .44) * cell, (t.z - .44) * cell, 1.88 * cell, 1.88 * cell);
  }
  for (const shot of fight.shots) {
    // Trace tower volleys even when they are behind the camera.
    if (shot.kind === 'fox') continue;
    ctx.beginPath();
    ctx.moveTo(shot.from.x * cell, shot.from.z * cell);
    ctx.lineTo(shot.x * cell, shot.z * cell);
    ctx.strokeStyle = bright;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const next = fight.nextSpawn;
  for (const g of GATES) {
    const route = fight.paths.lanes[g]!;
    ctx.strokeStyle = fight.wave.gates.includes(g) ? '#dbe6ff8a' : '#6581aa67';
    ctx.lineWidth = cell * .46;
    ctx.beginPath();
    for (const p of route) ctx.lineTo(p.x * cell, p.z * cell);
    ctx.stroke();
    const p = route[0]!;
    if (next?.gate === g) dot(ctx, p.x * cell, p.z * cell, 7, snow);
    dot(ctx, p.x * cell, p.z * cell, 4, LANES[g]);
  }
  ctx.font = 'bold 12px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = snow;
  ctx.fillText('N', 7, 8);
  dot(ctx, MID * cell, MID * cell, 6, bright);
  for (const e of fight.enemies) {
    const size = e.toy === 'santa' ? 6.6 : 3.3;
    dot(ctx, e.x * cell, e.z * cell, size + .85, ink);
    dot(ctx, e.x * cell, e.z * cell, size, e.toy === 'santa' ? '#ffdb98' : '#ff5269');
  }
  for (const p of fight.boss?.stars ?? []) {
    dot(ctx, p.x * cell, p.z * cell, 7, ink);
    ctx.fillStyle = '#ffe341';
    ctx.fillText('★', p.x * cell, p.z * cell + 1);
  }
  ctx.translate(fight.hero.x * cell, fight.hero.z * cell);
  ctx.rotate(-view.yaw);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-29, -33); ctx.lineTo(29, -33); ctx.closePath();
  ctx.fillStyle = '#ebf8ff37'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(7, 6); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 6); ctx.closePath();
  ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke(); ctx.fillStyle = snow; ctx.fill();
  ctx.restore();
}

export function closestStar(b: Battle) {
  return b.boss?.stars.slice().sort((a, c) => distance2(b.hero, a) - distance2(b.hero, c))[0];
}

function guide(ctx: CanvasRenderingContext2D, v: View, rig: Rig, goal: Point, text: string, color: string) {
  const h = v.game.fight!.hero;
  const p = rig.project(goal.x, .75, goal.z);
  if (p.visible && p.y > 67 && p.y < rig.height - 75) return;
  const a = Math.atan2(goal.x - h.x, h.z - goal.z) + v.yaw;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const sx = rig.width * .5 - 102;
  const sy = rig.height * .5 - 126;
  const r = Math.min(sx / Math.abs(dx), sy / Math.abs(dy));
  const y = dy * r + rig.height * .5;
  const x = Math.min(dx * r + rig.width * .5, rig.width - (y < 278 ? 266 : 102));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(0, -27); ctx.lineTo(11, -11); ctx.lineTo(-11, -11); ctx.closePath();
  ctx.fillStyle = color; ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke(); ctx.fill();
  ctx.restore();
  label(ctx, text, x, y, color);
}

function enemies(ctx: CanvasRenderingContext2D, rig: Rig, v: View, b: Battle) {
  const target = b.target(v.controls.target);
  for (const e of b.enemies) {
    const x = mix(e.px, e.x, v.alpha);
    const z = mix(e.pz, e.z, v.alpha);
    const p = rig.project(x, standHeight(e) + .279, z);
    if (!p.visible) continue;
    const active = target === e;
    const w = e.toy === 'santa' ? 76 : active ? 48 : 33;
    const urgent = e.left < 4;
    const y = p.y;
    pill(ctx, p.x - w / 2 - 2, y - 3, w + 4, 9, ink, 4);
    pill(ctx, p.x - w / 2, y - 1, Math.max(1, e.hp / e.max * w), 5,
      urgent ? '#ff6a45' : e.cold ? '#76f2ff' : '#fc6088', 2);
    if (e.doubled) label(ctx, '×2', p.x, y - 17, ink, bright, 12);
    if (e.guard && !e.mark) dot(ctx, p.x + w / 2 + 3, y + 1, 4, bright);
    if (active) {
      ctx.strokeStyle = '#fffce8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x - w / 2 - 5, y - 6, w + 10, 15, 6);
      ctx.stroke();
    }
  }
  for (const p of b.boss?.stars ?? []) {
    const pt = rig.project(p.x, 1.627, p.z);
    if (pt.visible) label(ctx, '★', pt.x, clamp(pt.y, 136, rig.height - 88), ink, bright, 17);
  }
  const first = b.enemies[0];
  const next = b.nextSpawn;
  const star = closestStar(b);
  if (star) {
    guide(ctx, v, rig, star, '★ Collect', bright);
  } else if (first) {
    guide(ctx, v, rig, first, TYPES[first.toy].title, first.left < 4 ? '#ff865f' : cream);
  } else if (next) {
    guide(ctx, v, rig, b.paths.lanes[next.gate]![0]!, COMPASS[next.gate], '#a0f3db');
  }
}

export function aim(rig: Rig, b: Battle, x: number, y: number) {
  let target: number | undefined;
  let best = 89 ** 2;
  for (const e of b.enemies) {
    if (!b.inReach(e, CAST_RANGE)) continue;
    const p = rig.project(e.x, standHeight(e) * .57, e.z);
    const score = (x - p.x) ** 2 + (y - p.y) ** 2;
    if (p.visible && score < best) {
      best = score;
      target = e.id;
    }
  }
  return target;
}

function footprint(ctx: CanvasRenderingContext2D, rig: Rig, p: Point, action: 'sell' | 'build' | 'blocked') {
  const a = rig.project(p.x - .45, 0, p.z - .45);
  const d = rig.project(p.x + 1.45, 0, p.z + 1.45);
  ctx.save();
  ctx.strokeStyle = action === 'build' ? '#075145' : '#a62143';
  ctx.lineWidth = 3;
  if (action === 'sell') {
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(a.x, a.y, d.x - a.x, d.y - a.y);
  } else {
    const size = (d.x - a.x) * .24;
    ctx.beginPath();
    for (const x of [a.x, d.x]) for (const y of [a.y, d.y]) {
      ctx.moveTo(x + (x === a.x ? size : -size), y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + (y === a.y ? size : -size));
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function overlay(ctx: CanvasRenderingContext2D, v: View, rig: Rig, fx: Effects) {
  const { game } = v;
  const { width, height } = rig;
  ctx.clearRect(0, 0, width, height);
  if (rig.moving || opening(v) || arriving(v)) return;
  const b = game.fight;
  if (!b) {
    const lanes = v.preview?.paths?.lanes ?? game.paths.lanes;
    for (const g of GATES) {
      const p = game.board.gates[g]!;
      const pt = rig.project(p.x, 0, p.z);
      const active = game.schedule.gates.includes(g);
      const x = pt.x + (g === 1 ? 20 : g === 3 ? -20 : 0);
      const y = pt.y + (g === 0 ? -25 : g === 2 ? 22 : 0);
      label(ctx, COMPASS[g][0]! + '  ' + (lanes[g]!.length - 1), x, y,
        active ? cream : snow, active ? ink : '#233755ce', 13);
      if (active) dot(ctx, x - 24, y, 5, LANES[g]);
      const delta = v.preview?.delta[g];
      if (delta) {
        const side = g === 1 || g === 3;
        label(ctx, (delta > 0 ? '+' : '−') + Math.abs(delta), x + (side ? 0 : 47), y + (side ? 23 : 0),
          snow, delta > 0 ? '#00615c' : '#a62143', 13);
      }
    }
    for (const [i, t] of game.book.towers.entries()) {
      if (i === v.selected && v.preview?.action === 'sell') {
        footprint(ctx, rig, t, 'sell');
        continue;
      }
      const p = rig.project(t.x + .5, 0, t.z + .5);
      dot(ctx, p.x + 11, p.y + 10, 9, ink);
      ctx.font = 'bold 12px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = bright;
      ctx.fillText(String(t.level), p.x + 11, p.y + 10);
    }
    if (v.cursor && v.preview?.action !== 'sell') {
      const { x, z } = v.cursor;
      if (!v.tool) {
        const a = rig.project(x - .45, .038, z - .45);
        const d = rig.project(x + .45, .038, z + .45);
        ctx.strokeStyle = ink; ctx.lineWidth = 2;
        ctx.strokeRect(a.x, a.y, d.x - a.x, d.y - a.y);
      } else {
        footprint(ctx, rig, v.cursor, v.preview?.reason ? 'blocked' : 'build');
      }
      if (v.preview?.reason) {
        const p = rig.project(x + .5, .063, z + .5);
        label(ctx, v.preview.reason, clamp(p.x, 181, width - 181), clamp(p.y - 44, 76, height - 48), snow, '#9a2347');
      }
    }
    return;
  }
  if (b.done) return;
  enemies(ctx, rig, v, b);
  radar(ctx, v, b, width);
  const h = b.hero;
  if (h.stun) label(ctx, 'Frozen  ' + Math.max(.1, h.stun).toFixed(1) + 's', width / 2, height * .504, snow, '#295a98', 17);
  const danger = b.storms.find(s => !h.air && distance2(h, s) < s.size ** 2);
  const sweep = b.toll ? Math.sqrt(distance2(b.toll, h)) / 5.2 - b.toll.age : 100;
  if (!h.stun && !h.air && sweep > 0 && sweep <= 1.8) {
    label(ctx, sweep < .36 ? 'Space · Vault now!' : 'Shock wave · ' + sweep.toFixed(1) + 's',
      width / 2, height * .496, snow, '#a21142', 17);
  } else if (!h.stun && danger) label(ctx, 'Move or vault', width / 2, height * .497, snow, '#aa2142', 16);
  for (const { cue, age, life } of fx.ripples) {
    if (cue.type === 'combo') {
      const p = rig.project(cue.x, 1.48, cue.z);
      if (p.visible) label(ctx, '★ ×2', p.x, p.y - (v.reduced ? 18 : 12 + 30 * age / life), bright, ink);
    }
    if (cue.type === 'miss') label(ctx, 'No landing', width / 2, height * .721, snow, '#962c3c');
    if (cue.type !== 'leak') continue;
    const t = rig.project(TREE.x, 2, TREE.z);
    const x = t.visible ? t.x : 129;
    const y = t.visible ? t.y : 109;
    label(ctx, '−' + cue.size + ' tree', x, y - (v.reduced ? 0 : 23 * age / life), snow, '#a62143', 17);
  }
}

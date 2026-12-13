import { bendAt, laneAt, tracks, type Course, type Row } from './course.ts';
import { clamp, flight, landing, type Cue, type Race, type Rider } from './core.ts';
import { oval, shape, type Pictures } from './sprites.ts';

export interface Flash { cue: Cue; time: number; lane: number }
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number) => fract(Math.sin(x * 15.47) * 28437.123);
const laneWidth = .38;

function panorama(c: Pen, width: number, h: number, track: Course, phase: number, time: number) {
  const p = tracks[track.stage]!;
  const sky = c.createLinearGradient(0, 0, 0, .34 * h);
  sky.addColorStop(0, p.sky);
  sky.addColorStop(1, p.light);
  c.fillStyle = sky;
  c.fillRect(0, 0, width, h);
  const sun = width * .73 - phase * h * .06;
  for (const k of [1.8, 1.35, 1]) oval(c, sun, .16 * h, k * .065 * h, k * .065 * h, k === 1 ? '#fff8c7' : '#fffbd330');
  if (track.stage === 4) {
    for (let i = 1; i < 70; i++) oval(c, hash(i) * width, hash(i + 96) * h * .25, 1.6, 1.6, '#fffad8');
  } else {
    for (let i = -1; i <= Math.ceil(width / h * 2) + 1; i++) {
      const x = (i * .5 + hash(i + 2) * .17 - phase * .05 - fract(time / 50) * .5) * h;
      const y = h * (.11 + .07 * hash(i + 20));
      for (const j of [-1, 0, 1]) oval(c, x + j * .047 * h, y + (j ? .015 : 0) * h, .05 * h, (j ? .017 : .035) * h, '#fffbe4a6');
    }
  }
  c.fillStyle = p.grass;
  c.fillRect(0, h * .285, width, h);
  for (let n = 0; n < 2; n++) {
    const step = h * (n ? .09 : .23);
    for (let i = -3; i < width / step + 4; i++) {
      const k = hash(i + track.seed % 97 + n);
      const x = step * (i - phase * (n + .5));
      const y = h * (n ? .327 : .285);
      const r = h * (n ? .035 + k * .05 : .06 + k * .11);
      const color = n ? p.grass : p.hill;
      if (!n && (track.stage === 3 || track.stage === 6)) {
        shape(c, [x - step, y, x, y - r, x + step, y], color);
        shape(c, [x - step * .33, y - r * .67, x, y - r, x + step * .33, y - r * .67], '#fff5d2');
      } else {
        oval(c, x, y, step * .85, r, color);
        if (!n) oval(c, x - .03 * h, y - r * .76, .035 * h, .012 * h, '#fff8c226', '', 0, -.5);
      }
    }
  }
}

export function draw(c: Pen, w: number, h: number, pics: Pictures, track: Course, race: Race, flash: Flash | null, reduced: boolean) {
  const me = race.riders[0]!;
  const time = race.time;
  const d = me.d;
  const bend = bendAt(track, d + 36);
  const theme = tracks[track.stage]!;
  const half = Math.min(w * .485, h * .86);
  const ground = h * .815;
  const horizon = h * .20;
  function project(z: number) {
    const p = 24 / (z + 24);
    const width = half * p;
    const center = w / 2 + width * (bend * .00043 * z * z - me.x * .058);
    return { x: center, y: horizon + (ground - horizon) * p, width };
  }
  panorama(c, w, h, track, bend, reduced ? 0 : time);
  const band = (z1: number, z2: number, left: number, right: number, color: string) => {
    const a = project(z1), b = project(z2);
    shape(c, [a.x + a.width * left, a.y + 1, b.x + b.width * left, b.y, b.x + b.width * right, b.y, a.x + a.width * right, a.y + 1], color);
  };
  const stripe = Math.floor(d / 4);
  for (let i = stripe + 39; i >= stripe - 3; i--) {
    const z = i * 4 - d;
    if (z < -13) continue;
    const odd = i % 2;
    band(z, z + 4, -9, 9, odd && !reduced ? '#13202c0d' : '#ffffff05');
    band(z, z + 4, -1.085, 1.085, odd ? '#fff7cf' : '#e24538');
    band(z, z + 4, -1, 1, theme.clay);
    if (i % 3 === 0 && !reduced) band(z, z + 4, -1, 1, '#fff7c60a');
    for (const l of [-1.5, -.5, .5, 1.5]) {
      if (odd) band(z, z + 4, l * laneWidth - .008, l * laneWidth + .008, '#fff5cb92');
    }
    for (const l of [-1, 1]) {
      const p = project(z);
      oval(c, p.x + p.width * l * (.22 + hash(i + l) * .7), p.y, p.width * .025, p.width * .006, '#522e311f');
      oval(c, p.x + p.width * l * (1.4 + hash(i - l) * .4), p.y, p.width * .065, p.width * .015, '#17283636');
    }
  }
  band(0, 24, (me.lane - .46) * laneWidth, (me.lane + .46) * laneWidth, '#fff7b82e');
  for (let j = 1; j < 4; j++) {
    const offset = track.length * j / 4 - d;
    if (offset < 0 || offset > 120) continue;
    band(offset, offset + 1.2, -1, 1, '#fff3bb');
    band(offset + 1.2, offset + 2.4, -1, 1, '#237a87');
  }
  const end = track.length - d;
  if (end < 135) {
    for (let i = 0; i < 14; i++) {
      for (let j = 0; j < 2; j++) {
        band(end + j * 2, end + j * 2 + 2, i / 7 - 1, (i + 1) / 7 - 1, (i + j) % 2 ? '#fffcea' : '#332847');
      }
    }
    const { x, y, width: a } = project(end);
    c.fillStyle = '#38283e';
    for (const side of [-1, 1]) c.fillRect(x + side * 1.04 * a, y - .84 * a, .03 * a, .84 * a);
    c.fillRect(x - a * 1.13, y - .87 * a, a * 2.26, .22 * a);
    c.font = '900 ' + .17 * a + 'px system-ui';
    c.textAlign = 'center';
    c.fillStyle = '#fff7bd';
    c.fillText('★ FINISH ★', x, y - .7 * a);
  }
  for (let i = Math.floor(d / 8) + 15; i >= (d - 10) / 8; i--) {
    for (const side of [-1, 1]) {
      const key = i * 3 + side + track.stage * 23;
      if (hash(key + 80) < .24) continue;
      const p = project(i * 8 - d + hash(key) * 3);
      const x = p.x + side * p.width * (1.37 + hash(key + 8) * .8);
      const size = p.width * (.36 + .61 * hash(key - 2));
      if (x + size < 0 || x - size > w) continue;
      oval(c, x, p.y, .37 * size, .058 * size, '#19203c33');
      const type = hash(key - 6) < .22 ? 1 : hash(key + 31) > (track.stage ? .71 : .25) ? 0 : 2;
      c.drawImage(pics.flowers[type]!, x - size / 2, p.y - size * .95, size, size);
    }
  }
  if (track.stage === 4) {
    for (let i = 1; i < 60; i++) {
      const x = hash(i + 13) * w, y = (.26 + hash(i) * .69) * h;
      if (Math.abs(x - w / 2) < (y / h - .08) * half * 1.7) continue;
      const bright = reduced ? .8 : .6 + .4 * Math.cos(i + time * 2.5);
      oval(c, x, y, 8 * bright, 8 * bright, '#d1f79b4a');
      oval(c, x, y, 2 * bright, 2 * bright, '#ffffa5');
    }
  }
  function objects(row: Row) {
    const p = project(row.d - d);
    for (const item of [...row.items].reverse()) {
      const k = item.kind;
      const side = laneAt(item, time);
      const x = p.x + side * laneWidth * p.width;
      const size = p.width * (k === 'hoop' ? .39 : k === 'snail' ? .39 : k === 'leaf' ? .43 : .315);
      const bob = reduced ? 0 : .019 * Math.sin(time * 6 + row.d);
      const lift = k === 'hoop' ? .5 : k === 'pollen' ? .2 + bob : k === 'leaf' ? .035 : .116;
      const y = p.y - p.width * lift;
      oval(c, x, p.y, size * .4, size * .075, '#3b1d444d');
      if (k === 'snail' && Math.cos(time * 1.45) * item.lane < 0) {
        c.save();
        c.translate(x * 2, 0);
        c.scale(-1, 1);
      }
      const height = k === 'leaf' ? size * .54 : size;
      c.drawImage(pics.items[k], x - size / 2, y - height / 2, size, height);
      if (k === 'snail' && Math.cos(time * 1.45) * item.lane < 0) c.restore();
    }
  }
  function rider(bug: Rider, id: number) {
    const z = bug.d - d;
    const p = project(z);
    const x = p.x + bug.x * p.width * laneWidth;
    const size = p.width * (id ? .31 : .417);
    const lift = bug.air > 0 ? (reduced ? .29 : .13 + .22 * Math.sin(bug.air / flight * Math.PI)) : 0;
    const y = p.y - size * (.24 + lift + (reduced ? 0 : Math.sin(24 * time + id) * .014));
    c.save();
    if (id && time) c.globalAlpha = clamp(.28 + z / 43 + Math.abs(bug.x - me.x) * .14, .13, .91);
    oval(c, x, p.y, size * .36, size * .085, '#351c3c60');
    if (bug.rush || bug.air) {
      for (const dir of [-1, 1]) {
        shape(c, [x + dir * size * .12, y, x + dir * size * .21, y + size * .73, x + dir * size * .3, y], bug.rush ? '#8bfaffb5' : '#fff38b9a');
      }
    }
    c.translate(x, y);
    c.rotate(clamp((bug.lane - bug.x) * .32, -.48, .48) + (bug.stun && !reduced ? Math.sin(time * 34) * .13 : 0));
    if (bug.air) {
      for (const dir of [-1, 1]) {
        const flap = reduced ? .4 : Math.cos(time * 36) * .41;
        oval(c, dir * size * .32, size * .1, size * .32, size * .13, '#ecfffee0', '#ffffff', 1, dir * (.24 + flap));
      }
    }
    c.drawImage(pics.racers[id]![bug.air ? 1 : 0], -size / 2, -size / 2, size, size);
    if (!id && bug.stun) oval(c, 0, 0, size * .39, size * .4, '#ff19442e', '#ffe6bf', 2);
    c.restore();
  }
  const others = race.riders.map((r, id) => ({ r, id })).filter(({ r, id }) => id && r.d - d > -5 && r.d - d < 115 && !r.finish);
  others.sort((a, b) => b.r.d - a.r.d);
  for (const { r, id } of others) rider(r, id);
  for (let i = Math.min(track.rows.length - 1, me.row + 6); i >= me.row; i--) {
    const row = track.rows[i]!;
    if (row.d - d < 135) objects(row);
  }
  // Bracket the projected touchdown, even before the player takes off.
  // The shadow remains on the ground while the shell rises.
  const z = landing(me);
  if ((me.air || me.charges) && z < end) {
    const p = project(z);
    const x = p.x + me.lane * laneWidth * p.width;
    const r = p.width * .176;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(x + side * r * .65, p.y - r * .1);
      c.lineTo(x + side * r, p.y - r * .1);
      c.lineTo(x + side * r * 1.09, p.y + r * .15);
      c.lineTo(x + side * r * .65, p.y + r * .15);
      c.strokeStyle = '#332340';
      c.lineWidth = Math.max(3, r * .15);
      c.stroke();
      c.lineWidth *= .58;
      c.strokeStyle = me.air ? '#a9fffb' : '#fff5a6';
      c.stroke();
    }
    oval(c, x, p.y + .025 * r, r * .5, r * .09, me.air ? '#affff6' : '#fff9bf', '#332340', 1);
  }
  rider(me, 0);
  if (!reduced && flash && time - flash.time < .54) {
    const t = (time - flash.time) / .54;
    c.globalAlpha = 1 - t;
    for (let i = 0; i < 12; i++) {
      const a = tau * i / 12;
      const p = project(0);
      const x = p.x + p.width * laneWidth * flash.lane;
      const r = p.width * (.12 + .28 * t);
      oval(c, x + r * Math.cos(a), ground - .12 * half + r * Math.sin(a), half * .016, half * .016, me.stun ? '#fb2a57' : '#fff8b2');
    }
    c.globalAlpha = 1;
  }
}

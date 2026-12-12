import * as THREE from 'three';
import { BRASS, GOLD, INK, LIGHT, MINT, RED, SNOW, TAU, type Craft } from './craft.ts';
import { GATES, LANES, MID, random, SIZE, type Board, type Gate, type Paths, type Point } from './board.ts';
import { fir } from './toys.ts';
import type { Projection } from './planning.ts';

const villages = ['#7041a5', '#124787', '#983451', '#00665b'];
const roofs = ['#503477', '#c82646', '#205593', '#24507f'];
const wood = '#572942';

function cottage(c: Craft, tone: number) {
  const color = villages[tone]!;
  c.box(color, 0, 1.116, 0, 2.913, 2.22, 2.524);
  c.box(color, 0, 2.397, 0, 1.697, .814, 2.57);
  c.box(wood, 0, 2.214, 1.318, 2.744, .127, .098);
  c.box(wood, 0, 2.593, 1.312, .121, .851, .123);
  c.gem(GOLD, 0, 2.529, 1.415, .146, .203, .089);
  const roof = roofs[tone]!;
  for (const s of [-1, 1]) {
    c.box(roof, .863 * s, 2.65, 0, 2.232, .244, 3.041, [0, 0, -s * .649]);
    c.box(SNOW, .878 * s, 2.82, 0, 2.274, .186, 3.118, [0, 0, -s * .649]);
    c.box(wood, s * .941, 1.188, 1.267, .824, 1.097, .127);
    c.box(LIGHT, s * .941, 1.188, 1.338, .642, .934, .035);
    c.box(wood, s * .941, 1.188, 1.36, .06, .974, .038);
    c.box(wood, s * .941, 1.21, 1.369, .646, .071, .042);
    c.box(SNOW, s * .941, .673, 1.356, .863, .149, .182);
  }
  c.box(wood, 0, .828, 1.309, .672, 1.659, .122);
  c.box('#ffa740', 0, 1.182, 1.375, .36, .469, .024);
  c.box(wood, .962, 3.312, -.531, .451, 1.276, .489);
  c.box(SNOW, .962, 4.004, -.531, .537, .167, .594);
  for (let i = -3; i <= 3; i++) {
    c.gem(i % 2 ? GOLD : RED, i * .499, 2.91 - Math.abs(i) * .317, 1.518, .119, .152, .107);
  }
}

export function outskirts(c: Craft, seed: number) {
  const rand = random(seed ^ 0x3faf7);
  c.box('#7199c1', MID, -.61, MID, 110, .709, 110);
  c.box('#658fc3', MID, -.187, MID, SIZE + 1.074, .313, SIZE + 1.074);
  c.box('#ffca70', MID, -.087, MID, SIZE + .422, .143, SIZE + .422);
  for (let i = 0; i < 33; i++) {
    const angle = i * TAU / 33;
    const distance = 36 + rand() * 16;
    const height = 7 + rand() * 15;
    const r = 5 + rand() * 7;
    c.at(MID + Math.sin(angle) * distance, 0, MID + Math.cos(angle) * distance, 1, angle, () => {
      c.drum(i % 3 ? '#5365a1' : '#757ec3', 0, height / 2 - .88, 0, r, 0, height, 6);
      c.drum('#8b9ecf', 0, height * .788 - .78, 0, r * .453, 0, height * .447, 6);
    });
  }
  for (let i = 0; i < 4; i++) {
    c.at(MID, 0, MID, 1, Math.PI / 2 * i, () => {
      for (let j = -3; j <= 3; j++) {
        c.at(j * 4.67 + rand() - .5, -.261, -18.22 - rand() * 2.4,
          .928 + rand() * .482, rand() * .36 - .18, () => cottage(c, Math.floor(rand() * 4)));
      }
      for (let j = -8; j <= 8; j++) {
        const x = j * 1.841 + rand() - .5;
        const z = -14.27 - rand() * 1.689;
        c.at(x, -.264, z, .637 + rand() * .552, rand(), () => fir(c, false));
        c.orb(SNOW, x - .37, -.201, z + .61, 1.36, .26 + rand() * .32, .949, [0, 0, 0], 6);
      }
    });
  }
}

export function fence(c: Craft, board: Board) {
  for (const g of GATES) {
    const angle = -Math.PI / 2 * g;
    c.at(MID, 0, MID, 1, angle, () => {
      const gate = board.gates[g]!;
      const gap = (gate.x - MID) * Math.cos(angle) - (gate.z - MID) * Math.sin(angle);
      for (let i = -MID - 1; i <= MID; i++) {
        const x = i + .5;
        if (Math.abs(x - gap) < 1.1) continue;
        c.box(wood, x, .195, -11.722, .19, .534, .2);
        c.box(SNOW, x, .468, -11.722, .212, .076, .241);
        if (Math.abs(x + .5 - gap) > 1 && i !== MID) {
          c.box('#387985', x + .5, .19, -11.726, .941, .112, .097);
        }
        c.gem([RED, GOLD, MINT, '#db7eff'][(i + SIZE) % 4]!, x, .566, -11.727, .088, .142, .088);
      }
    });
  }
}

export function arch(c: Craft, gate: Gate) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) c.drum(i % 2 ? RED : SNOW, s * 1.12, .134 + i * .281, 0, .138, .138, .284);
    c.orb(GOLD, s * 1.12, 2.233, 0, .197);
    c.box(INK, s * 1.125, .191, 0, .462, .383, .462);
    c.box(GOLD, s * 1.125, .392, 0, .52, .086, .529);
    c.box(LANES[gate], s * .61, 2.388, 0, 1.432, .331, .426, [0, 0, -s * .364]);
    c.box(SNOW, s * .61, 2.572, 0, 1.42, .081, .465, [0, 0, -s * .364]);
    c.gem(LIGHT, s * .73, 2.047, 0, .128, .198, .128);
  }
  c.star(GOLD, 0, 2.563, .228, .398);
  c.star(GOLD, 0, 2.563, -.228, .398);
  c.drum(BRASS, 0, 2.122, 0, .281, .146, .455);
  c.orb(GOLD, 0, 1.904, 0, .108);
}

export function drawing(size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This game needs a browser with Canvas 2D.');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { ctx, texture };
}

function snowflake(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  ctx.lineWidth = .034;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    ctx.rotate(TAU / 6);
    ctx.moveTo(0, 0); ctx.lineTo(0, 1);
    for (const s of [-1, 1]) {
      ctx.moveTo(0, .354); ctx.lineTo(s * .216, .528);
      ctx.moveTo(0, .6); ctx.lineTo(s * .247, .841);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export function ice(ctx: CanvasRenderingContext2D, board: Board) {
  const s = ctx.canvas.width / SIZE;
  const rand = random(8176);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  const bg = ctx.createRadialGradient(SIZE / 2, 10, 0, SIZE / 2, SIZE / 2, 17);
  bg.addColorStop(0, '#94dbe4');
  bg.addColorStop(.57, '#70bde1');
  bg.addColorStop(1, '#4e76b8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.strokeStyle = '#eefeff41';
  for (let i = 0; i < 330; i++) {
    ctx.beginPath();
    ctx.arc(rand() * SIZE, rand() * SIZE, 3 + rand() * 12, rand() * 4, rand() * 5);
    ctx.lineWidth = .007;
    ctx.stroke();
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#edf6ff0f' : '#265a900d';
      ctx.fillRect(x, y, 1, 1);
      if (rand() < .104) snowflake(ctx, x + .5, y + .5, .15 + rand() * .217);
    }
  }
  for (const g of GATES) {
    const p = board.gates[g]!;
    ctx.fillStyle = LANES[g]!;
    ctx.beginPath();
    ctx.arc(p.x + .5, p.z + .5, .51, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#fbfff469';
  snowflake(ctx, MID + .5, MID + .5, 3.48);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(MID + .5, MID + .5);
    ctx.rotate(Math.PI / 2 * i);
    ctx.fillStyle = '#edfaffb0';
    for (let j = 0; j < 128; j++) {
      ctx.beginPath();
      ctx.arc(rand() * SIZE - SIZE / 2, -SIZE / 2 - .041, .061 + rand() * .21, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function paintPaths(ctx: CanvasRenderingContext2D, snow: HTMLCanvasElement, paths: Paths,
  active: Gate[], preview: { p: Point; valid: boolean } | null, planning: boolean, night: number,
  projection: Projection | null) {
  const s = ctx.canvas.width / SIZE;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.drawImage(snow, 0, 0, SIZE, SIZE);
  if (night) {
    ctx.fillStyle = 'rgba(27, 53, 118, ' + night * .34 + ')';
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  if (planning) {
    ctx.beginPath();
    ctx.lineWidth = .025;
    ctx.strokeStyle = '#346797a1';
    for (let i = 0; i <= SIZE; i++) {
      ctx.moveTo(i, 0); ctx.lineTo(i, SIZE);
      ctx.moveTo(0, i); ctx.lineTo(SIZE, i);
    }
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Paint the reachable stretches beneath all lanes so merges retain their arrows.
  if (projection?.reach && projection.covered.length) {
    const { reach } = projection;
    ctx.save();
    ctx.beginPath();
    ctx.arc(reach.x + .5, reach.z + .5, reach.radius, 0, TAU);
    ctx.clip();
    ctx.beginPath();
    for (const gate of projection.covered) {
      const lane = paths.lanes[gate]!;
      ctx.moveTo(lane[0]!.x + .5, lane[0]!.z + .5);
      for (const p of lane) ctx.lineTo(p.x + .5, p.z + .5);
    }
    ctx.strokeStyle = '#63330f';
    ctx.lineWidth = .98;
    ctx.stroke();
    ctx.strokeStyle = '#ffd048';
    ctx.lineWidth = .86;
    ctx.stroke();
    ctx.restore();
  }
  for (const g of [...GATES].sort((a, b) => Number(active.includes(a)) - Number(active.includes(b)))) {
    const lane = paths.lanes[g]!;
    const lit = active.includes(g);
    if (!lit && !planning) continue;
    ctx.strokeStyle = lit ? '#ffffffe0' : '#eef7ff9c';
    ctx.lineWidth = planning ? lit ? .61 : .211 : .437;
    ctx.beginPath();
    for (const p of lane) ctx.lineTo(p.x + .5, p.z + .5);
    ctx.stroke();
    if (lit) {
      ctx.strokeStyle = LANES[g]!;
      ctx.globalAlpha = planning ? .88 : .37;
      ctx.lineWidth = planning ? .429 : .282;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffec';
      for (let i = 0; i < lane.length - 1; i += 2) {
        const p = lane[i]!;
        const to = lane[i + 1]!;
        ctx.save();
        ctx.translate(p.x + .5, p.z + .5);
        ctx.rotate(Math.atan2(to.z - p.z, to.x - p.x));
        ctx.beginPath();
        ctx.moveTo(-.12, -.174); ctx.lineTo(.185, 0); ctx.lineTo(-.12, .174);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  if (preview) {
    const { p, valid } = preview;
    ctx.fillStyle = valid ? '#19b77866' : '#ff215a85';
    ctx.strokeStyle = valid ? '#096451' : '#b11539';
    ctx.lineWidth = .09;
    ctx.fillRect(p.x, p.z, 2, 2);
    ctx.strokeRect(p.x + .042, p.z + .042, 1.916, 1.916);
  }
}

export function haloTexture() {
  const { texture, ctx } = drawing(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff');
  g.addColorStop(.44, '#ffffff98');
  g.addColorStop(.74, '#ffffff36');
  g.addColorStop(1, '#ffffff00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texture;
}

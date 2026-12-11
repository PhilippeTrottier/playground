import { paletteAt, rainDrop, randomAt, wrap } from './core.ts';
import type { Motion, Weather } from './core.ts';

export const WIDTH = 1000;
export const HEIGHT = 650;

const LAND = 'M0 432Q133 404 238 418Q382 390 513 458Q606 482 661 524Q753 562 777 650H0Z';
const BEACH = 'M0 445Q133 412 238 428Q382 400 513 469Q606 493 661 536Q753 573 777 650H0Z';
const ISLAND = 'M1000 364Q910 352 865 379L843 394 1000 402Z';

function treeContains(context: CanvasRenderingContext2D, x: number, y: number, treeX: number, treeY: number, scale: number, sway: number): boolean {
  context.save();
  context.translate(treeX, treeY);
  context.scale(scale, scale);
  context.rotate(sway * 0.025);
  const trunk = new Path2D('M-5 0L-3-127 4-127 7 0Z');
  const canopy = new Path2D();
  for (const [cx, cy, rx, ry] of [[-24 + sway, -122, 37, 42], [26 + sway, -136, 43, 49], [sway * 1.5, -165, 35, 45], [-24 + sway, -135, 31, 33], [23 + sway, -116, 28, 28]]) {
    if (cx === undefined || cy === undefined || rx === undefined || ry === undefined) continue;
    canopy.moveTo(cx + rx, cy);
    canopy.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  }
  const hit = context.isPointInPath(trunk, x, y) || context.isPointInPath(canopy, x, y);
  context.restore();
  return hit;
}

/** Hit detection follows the drawn shore, cottage and moving tree silhouettes. */
export function isWater(context: CanvasRenderingContext2D, x: number, y: number, weather: Weather, motion: Motion): boolean {
  if (x < 0 || x > WIDTH || y < 366 || y > HEIGHT) return false;
  context.save();
  context.resetTransform();
  const cottage = 'M204 367L250 287H375V268H402V287H445L489 340L476 346V449L418 478H371V485H222V369Z';
  let blocked = [LAND, BEACH, ISLAND, cottage].some((path) => context.isPointInPath(new Path2D(path), x, y));
  const wind = Math.min(130, weather.wind + motion.gust * 65);
  const sway = Math.sin(motion.time * 1.5) * wind / 18 + motion.gust * 5;
  if (!blocked) blocked = treeContains(context, x, y, 151, 469, 0.93, sway) || treeContains(context, x, y, 534, 514, 0.76, sway) || treeContains(context, x, y, 60, 514, 1.28, sway);
  context.restore();
  return !blocked;
}
function shape(context: CanvasRenderingContext2D, path: string, fill: string, stroke?: string, lineWidth = 1) {
  const outline = new Path2D(path);
  context.fillStyle = fill;
  context.fill(outline);
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    context.stroke(outline);
  }
}

function ellipse(context: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
}

function line(context: CanvasRenderingContext2D, x: number, y: number, x2: number, y2: number, color: string, width = 1) {
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x2, y2);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function tree(context: CanvasRenderingContext2D, x: number, y: number, scale: number, sway: number, leaves: string, light: string) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.rotate(sway * 0.025);
  shape(context, 'M-5 0L-3-127 4-127 7 0Z', '#5d6856');
  line(context, 0, -60, -27, -97, '#5d6856', 5);
  line(context, 0, -82, 29, -115, '#5d6856', 4);
  ellipse(context, -24 + sway, -122, 37, 42, leaves);
  ellipse(context, 26 + sway, -136, 43, 49, leaves);
  ellipse(context, sway * 1.5, -165, 35, 45, light);
  ellipse(context, -24 + sway, -135, 31, 33, light);
  ellipse(context, 23 + sway, -116, 28, 28, leaves);
  line(context, 0, -69, 0, -120, '#4f6d59', 3);
  context.restore();
}

let grain: { light: Path2D; dark: Path2D } | undefined;
function drawGrain(context: CanvasRenderingContext2D) {
  if (!grain) {
    grain = { light: new Path2D(), dark: new Path2D() };
    for (let index = 0; index < 1000; index++) {
      (index % 2 ? grain.light : grain.dark).rect(randomAt(index, 61) * WIDTH, randomAt(index, 62) * HEIGHT, 1.5, 1.5);
    }
  }
  context.fillStyle = '#fff8df0b'; context.fill(grain.light);
  context.fillStyle = '#233a5108'; context.fill(grain.dark);
}

export function drawWeather(context: CanvasRenderingContext2D, weather: Weather, motion: Motion): void {
  const palette = paletteAt(weather);
  const { time, gust } = motion;
  const wind = Math.min(130, weather.wind + gust * 65);
  const sway = Math.sin(time * 1.5) * wind / 18 + gust * 5;
  context.save();
  context.beginPath();
  context.rect(0, 0, WIDTH, HEIGHT);
  context.clip();
  context.clearRect(0, 0, WIDTH, HEIGHT);
  const sky = context.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyBottom);
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  // A softly printed sun or moon, with stars that emerge as the light falls.
  if (palette.night < 0.5) {
    context.globalAlpha = (1 - palette.night) * (1 - weather.rain / 140);
    ellipse(context, 750 - (weather.hour - 12) * 14, 156 + palette.twilight * 34, 68, 68, '#ffe9aa');
    ellipse(context, 750 - (weather.hour - 12) * 14, 156 + palette.twilight * 34, 83, 83, '#ffe9aa20');
  } else {
    shape(context, 'M799 99A37 37 0 1 0 799 165A31 35 0 0 1 799 99Z', '#fff0bf');
  }
  context.globalAlpha = Math.max(0, palette.night - 0.25) * (1 - weather.cloud / 140);
  for (let index = 0; index < 45; index++) {
    const x = randomAt(index, 11) * 1000;
    const y = randomAt(index, 12) * 265 + 20;
    ellipse(context, x, y, 1.5 + randomAt(index, 13), 1.5 + randomAt(index, 13), '#fff1cd');
  }
  context.globalAlpha = 1;

  // Distant paper-cut headlands establish the bay's depth.
  shape(context, 'M0 320Q90 236 156 285T285 280Q360 236 433 292T605 273Q689 253 773 300T1000 285V465H0Z', palette.farMountain);
  shape(context, 'M0 350Q130 286 230 330Q326 377 403 321T560 332Q659 392 743 335T1000 352V465H0Z', palette.mountain);

  // Clouds drift at different speeds but remain composed in the still scene.
  for (let index = 0; index < 7; index++) {
    const visibility = Math.min(1, Math.max(0, weather.cloud / 100 * 2.1 - index * 0.19));
    if (!visibility) continue;
    const x = wrap(index * 213 + 70 + time * (1.5 + wind / 12), 1350) - 180;
    const y = 72 + (index % 3) * 58;
    const size = 0.7 + randomAt(index, 21) * 0.65;
    context.save();
    context.translate(x, y);
    context.scale(size, size);
    context.globalAlpha = visibility * 0.88;
    shape(context, 'M-95 22C-126 22-127-7-102-12C-94-41-54-48-35-25C-14-70 47-67 62-28C90-35 117-18 110 6Q144 27 103 29H-86Z', palette.cloud);
    shape(context, 'M-104 14Q-24 35 100 13Q122 30 91 30H-86Z', '#607b8f19');
    context.restore();
  }

  const sea = context.createLinearGradient(0, 345, 0, 650);
  sea.addColorStop(0, palette.seaLight);
  sea.addColorStop(1, palette.sea);
  context.fillStyle = sea;
  context.fillRect(0, 366, 1000, 284);
  for (let index = 0; index < 76; index++) {
    const x = randomAt(index, 31) * 1080 - 40;
    const y = 374 + randomAt(index, 32) * 276;
    const drift = Math.sin(time * (0.7 + wind / 60) + index) * (1 + wind / 14);
    context.globalAlpha = 0.15 + randomAt(index, 33) * 0.24;
    line(context, x + drift, y, x + drift + 9 + randomAt(index, 34) * 49, y, '#e0f0d4', 1.2);
  }
  context.globalAlpha = 1;
  // Broken light reflects across the open water and is scattered by wind/rain.
  for (let index = 0; index < 24; index++) {
    const y = 380 + index * 10;
    const spread = (7 + index * 2.3) * (0.55 + randomAt(index, 71) * 0.7);
    const lightX = palette.night > 0.5 ? 795 : 750 - (weather.hour - 12) * 14;
    const x = lightX + Math.sin(time * 0.7 + index * 1.7) * (3 + wind / 14) + (randomAt(index, 72) - 0.5) * (8 + index * 0.8);
    context.globalAlpha = (0.08 + palette.night * 0.12) * (1 - weather.cloud / 150) * (1 - index / 32);
    line(context, x - spread, y, x + spread, y, palette.night > 0.5 ? '#e3d9ff' : '#ffe5a4', 1 + index / 24);
  }
  context.globalAlpha = 1;
  // Direct touches send concentric rings across the bay, including a paused still.
  for (const ripple of motion.ripples ?? []) {
    for (let ring = 0; ring < 3; ring++) {
      const age = ripple.age + ring * 0.15;
      const radius = 4 + age * 42;
      context.beginPath();
      context.ellipse(ripple.x, ripple.y, radius, radius * 0.3, 0, 0, Math.PI * 2);
      context.strokeStyle = `rgba(243,247,212,${Math.max(0, 0.8 - age / 3.5)})`;
      context.lineWidth = 1.6;
      context.stroke();
    }
  }
  shape(context, ISLAND, palette.land);
  shape(context, BEACH, '#ded1a2');
  shape(context, LAND, palette.landLight);
  shape(context, 'M0 491Q185 449 341 505T578 544Q685 567 726 650H0Z', palette.land);
  shape(context, 'M340 466Q349 487 320 510Q287 541 344 569Q383 597 350 650H442Q467 592 396 563Q347 542 374 514Q397 491 377 468Z', palette.night > 0.7 ? '#9e9c9b' : '#d6bf9a');

  // The cottage: a warm west-facing wall, deep eaves, and lamplit windows.
  ellipse(context, 339, 480, 155, 15, '#163e3d30');
  shape(context, 'M222 365H418V478H222Z', palette.night > 0.55 ? '#c3b8b0' : '#f6ddbb');
  shape(context, 'M418 365L476 337V449L418 478Z', palette.night > 0.55 ? '#8f8b94' : '#cab9a0');
  for (let row = 0; row < 9; row++) line(context, 225, 378 + row * 11, 416, 378 + row * 11, '#715c6b18');
  shape(context, 'M204 367L250 287H445L489 340L418 375Z', '#ac635b');
  shape(context, 'M250 287H445L489 340L418 375Z', '#c87a63');
  shape(context, 'M204 367L250 287L294 342L418 375Z', '#af5c54');
  line(context, 203, 368, 419, 377, '#704c4c', 6);
  line(context, 419, 377, 489, 341, '#704c4c', 5);
  for (let index = 0; index < 8; index++) line(context, 274 + index * 22, 293, 311 + index * 19, 345 + index * 3, '#e5a18360', 2);
  shape(context, 'M375 312V268H402V323Z', '#9e6b60');
  shape(context, 'M370 267H407V277H370Z', '#76535b');
  // Chimney smoke bends with wind; it stays gentle even in the strongest weather.
  for (let index = 0; index < 5; index++) {
    const phase = wrap(time * 0.17 + index / 5, 1);
    context.globalAlpha = (1 - phase) * 0.25;
    ellipse(context, 388 + phase * wind * 0.6, 260 - phase * 74, 8 + phase * 17, 7 + phase * 10, '#e6dfcb');
  }
  context.globalAlpha = 1;
  const glow = palette.night > 0.25 ? '#ffcd78' : '#598a91';
  for (const x of [245, 328]) {
    if (palette.night > 0.25) ellipse(context, x + 20, 411, 33, 40, '#ffca6616');
    context.fillStyle = '#6d6c65';
    context.fillRect(x - 4, 385, 48, 50);
    context.fillStyle = glow;
    context.fillRect(x, 389, 40, 42);
    line(context, x + 20, 388, x + 20, 432, '#f5d7ae', 4);
    line(context, x, 409, x + 40, 409, '#f5d7ae', 4);
    context.fillStyle = '#9d7770';
    context.fillRect(x - 7, 435, 55, 6);
  }
  shape(context, 'M387 424H414V477H387Z', '#426b6e');
  ellipse(context, 407, 454, 2, 2, '#eac899');
  shape(context, 'M376 477H428L424 485H371Z', '#bba88f');
  // A tiny windsock on the roof makes the air direction immediately readable.
  line(context, 282, 290, 282, 253, '#665f61', 3);
  const flag = 23 + wind / 3;
  shape(context, `M283 255Q${296 + flag / 2} ${252 + sway} ${283 + flag} ${258 + sway}L${278 + flag} ${270 + sway}Q300 266 283 270Z`, '#efc763');

  tree(context, 151, 469, 0.93, sway, palette.leaves, palette.leavesLight);
  tree(context, 534, 514, 0.76, sway, palette.leaves, palette.leavesLight);
  tree(context, 60, 514, 1.28, sway, palette.leaves, palette.leavesLight);
  for (let index = 0; index < 25; index++) {
    const x = randomAt(index, 41) * 530;
    const y = 539 + randomAt(index, 42) * 130;
    const height = 9 + randomAt(index, 43) * 18;
    line(context, x, y, x + sway * 0.7, y - height, '#9cb883', 1.5);
    if (index % 2 === 0) {
      ellipse(context, x + sway * 0.7, y - height, 3.5, 3.5, index % 4 === 0 ? '#edb1a2' : '#eacb74');
    }
  }

  // A little anchored boat bobs without sailing out of the composition.
  const bob = Math.sin(time * (1 + wind / 55)) * (1 + wind / 35);
  context.save();
  context.translate(796, 458 + bob);
  context.rotate(Math.sin(time * 0.8) * wind / 2300);
  line(context, 0, 7, 0, -55, '#5d6365', 3);
  shape(context, 'M-30 10H32L22 22H-20Z', '#b96e61');
  shape(context, `M-4-52L${-32 - wind / 9}-1H-4Z`, '#f4e7c2');
  shape(context, `M4-44L${23 + wind / 12} 1H4Z`, '#e7bc7d');
  line(context, -32, 25, 35, 25, '#d3e2c080', 2);
  context.restore();

  // A widening wake lets the boat and the sea react together to stronger wind.
  for (let index = 0; index < 4; index++) {
    const phase = wrap(time * 0.25 + index / 4, 1);
    context.beginPath();
    context.ellipse(797, 487 + bob + phase * 12, 31 + phase * (15 + wind / 3), 2 + phase * 5, 0, 0, Math.PI * 2);
    context.strokeStyle = `rgba(223,239,213,${(1 - phase) * (0.13 + wind / 500)})`;
    context.stroke();
  }

  // Small foreground rocks and a weather-worn fence finish the composition.
  for (let index = 0; index < 5; index++) {
    const x = 470 + index * 27;
    const y = 549 + index * 12;
    line(context, x, y, x - 2, y - 31, '#d4be98', 5);
    if (index < 4) line(context, x - 2, y - 24, x + 27, y - 12, '#d4be98', 3);
  }
  ellipse(context, 649, 591, 23, 12, '#718e88');
  ellipse(context, 679, 612, 15, 8, '#617f7c');

  // Rain is seeded and time-based; pause freezes every particle and ripple.
  context.lineCap = 'round';
  for (let index = 0; index < Math.round(weather.rain * 2.1); index++) {
    const drop = rainDrop(index, time, wind);
    line(context, drop.x, drop.y, drop.x + drop.dx, drop.y + drop.length, '#e0f1f3a6', 1.25);
  }
  for (let index = 0; index < Math.round(weather.rain * 0.35); index++) {
    const phase = wrap(time * 0.9 + randomAt(index, 51), 1);
    const x = 715 + randomAt(index, 52) * 270;
    const y = 401 + randomAt(index, 53) * 240;
    context.beginPath();
    context.ellipse(x, y, 3 + phase * 13, 1 + phase * 4, 0, 0, Math.PI * 2);
    context.strokeStyle = `rgba(210,235,230,${(1 - phase) * 0.5})`;
    context.lineWidth = 1;
    context.stroke();
  }
  if (gust > 0) {
    // Wind carries leaves from the foreground trees toward the water.
    for (let index = 0; index < 11; index++) {
      const phase = wrap(time * 0.4 + index / 11, 1);
      const x = 100 + phase * 800;
      const y = 380 + Math.sin(phase * 8 + index) * 48 + index * 8;
      context.save();
      context.translate(x, y); context.rotate(time * 3 + index);
      context.globalAlpha = gust * Math.sin(phase * Math.PI);
      ellipse(context, 0, 0, 5, 2, index % 3 ? '#d2c566' : '#d98966');
      context.restore();
    }
    context.globalAlpha = gust * 0.6;
    for (let index = 0; index < 3; index++) {
      const x = wrap(time * 220 + index * 340, 1200) - 100;
      context.beginPath();
      context.moveTo(x, 235 + index * 35);
      context.bezierCurveTo(x + 45, 216 + index * 35, x + 64, 245 + index * 35, x + 99, 224 + index * 35);
      context.strokeStyle = '#f3e8c8';
      context.lineWidth = 2;
      context.stroke();
    }
    context.globalAlpha = 1;
  }
  // Grain paths are cached; the printed texture does not need 1000 fills per frame.
  drawGrain(context);
  context.restore();
}

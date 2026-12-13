export type Pen = CanvasRenderingContext2D;
export type Paint = string | CanvasGradient | CanvasPattern;
export const ink = '#342338', navy = '#253049', cream = '#fff5d8', red = '#c02d38', gold = '#ffbc42', green = '#126653';
export function paper(w: number, h: number, scale = 2) {
  const c = document.createElement('canvas');
  c.width = w * scale; c.height = h * scale;
  const p = c.getContext('2d')!;
  p.scale(scale, scale);
  p.lineCap = 'round'; p.lineJoin = 'round';
  return p;
}
export function path(p: Pen, d: string | Path2D, fill: Paint = '', stroke: Paint = ink, width = 1.75) {
  const shape = typeof d === 'string' ? new Path2D(d) : d;
  if (fill) { p.fillStyle = fill; p.fill(shape); }
  if (stroke) { p.lineWidth = width; p.strokeStyle = stroke; p.stroke(shape); }
}
export function oval(p: Pen, x: number, y: number, w: number, h: number, fill: Paint, stroke: Paint = '', width = 1.75, a = 0) {
  const s = new Path2D();
  s.ellipse(x, y, w, h, a, 0, Math.PI * 2);
  path(p, s, fill, stroke, width);
}
export function wash(p: Pen, x: number, y: number, z: number, w: number, ...colors: string[]) {
  const grad = p.createLinearGradient(x, y, z, w);
  colors.forEach((color, i) => grad.addColorStop(i / (colors.length - 1), color));
  return grad;
}
export function glow(p: Pen, x: number, y: number, r: number, color: string) {
  const g = p.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
  oval(p, x, y, r, r, g);
}
export function locally(p: Pen, x: number, y: number, angle: number, scale: number, draw: () => void) {
  p.save(); p.translate(x, y); p.rotate(angle); p.scale(scale, scale); draw(); p.restore();
}
export function noise(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function grain(p: Pen, amount: number) {
  const pixels = p.getImageData(0, 0, p.canvas.width, p.canvas.height), data = pixels.data;
  const rnd = noise(191);
  for (let i = 0; i < data.length; i += 4) {
    const delta = (rnd() - .5) * amount;
    for (let j = i; j < i + 3; j++)data[j] = data[j]! + delta;
  }
  p.putImageData(pixels, 0, 0);
}
export const sparkle = 'M0 -8 Q1 -1 6 0 Q1 1 0 8 Q-1 1 -6 0 Q-1 -1 0 -8Z';
export const star = 'M0 -12 Q1 -13 2 -10 L4 -4 L11 -3 Q13 -3 11 -1 L6 4 L7 10 Q7 12 5 11 L0 8 L-6 11 Q-8 12 -7 9 L-6 3 L-11 -2 Q-13 -4 -10 -4 L-4 -5 Z';
export function drawBell(p: Pen) {
  oval(p, 0, -7, 2.9, 3.3, '', ink, 2.7);
  oval(p, 0, -7, 2.9, 3.3, '', gold, 1.35);
  oval(p, 0, 6.3, 2.4, 2.4, '#b95921', ink, 1.1);
  path(p, 'M-8 4 Q-5 2 -5 -2 C-4 -9 4 -9 5 -2 Q5 2 8 4 Q9 7 0 6 Q-9 7 -8 4Z', wash(p, -6, -3, 5, 0, '#db8732', '#ffef96', '#ffba1e', '#e7741b'), '#784228', 1.2);
  path(p, 'M-6 3 Q0 4 6 3 M-2 -3 L-2 0', '', '#fffbc4', 1.3);
}
export function bauble(p: Pen, x: number, y: number, r: number, tint: string) {
  oval(p, x, y, r, r, tint, '#37233b99', 1);
  oval(p, x - r * .2, y - r * .42, r * .32, r * .25, '#fffbd2');
}
export function parcel(p: Pen) {
  path(p, 'M-16 -8L14 -9L15 16L-14 17Z', wash(p, -16, 0, 14, 0, red, '#ec4537', '#8b2230'));
  path(p, 'M-19 -13L17 -14L18 -5L-18 -3Z', '#e63738');
  path(p, 'M-5 -13L3 -13L4 16L-4 17Z', gold, '#874227', 1.25);
  path(p, 'M0 -12 C-20 -10 -16 -30 -6 -22 L0 -16 Q10 -30 13 -20 Q15 -11 0 -12Z', gold, '#632f2d', 1.6);
  path(p, 'M-9 -19 L-5 -16 M9 -19 L5 -16', '', '#bc5026', 2.5);
  bauble(p, 0, -15, 4.6, '#ffdb57');
  path(p, 'M-12 -1L-11 12 M7 -11L14 -11', '', '#ff9168', 1.6);
}

import { racers } from './core.ts';
import type { Kind } from './course.ts';

type Pen = CanvasRenderingContext2D;
const ink = '#26203b';

export function oval(c: Pen, x: number, y: number, rx: number, ry: number, fill: string, edge = '', width = 2.5, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.lineWidth = width;
    c.strokeStyle = edge;
    c.stroke();
  }
}

export function shape(c: Pen, points: number[], color: string, edge = '', width = 2) {
  c.beginPath();
  c.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}

function sprite(paint: (c: Pen) => void) {
  const img = document.createElement('canvas');
  img.width = img.height = 320;
  const c = img.getContext('2d')!;
  c.scale(2.5, 2.5);
  c.translate(64, 64);
  c.lineJoin = c.lineCap = 'round';
  paint(c);
  return img;
}

function star(c: Pen, radius: number, n: number, inset: number, fill: string, stroke: string) {
  const points = [];
  for (let i = 0; i < n * 2; i++) {
    const a = i * Math.PI / n;
    const r = i % 2 ? inset : radius;
    points.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape(c, points, fill, stroke, 3);
}

function beetle(c: Pen, id: number, open: boolean) {
  const { trim, coat } = racers[id]!;
  for (const dir of [-1, 1]) {
    c.save();
    c.scale(dir, 1);
    c.beginPath();
    c.moveTo(9, -23);
    c.quadraticCurveTo(6, -48, 29, -48);
    c.strokeStyle = ink;
    c.lineWidth = 3.5;
    c.stroke();
    oval(c, 29, -48, 5, 5, '#ffe47a', ink, 3);
    for (const y of [0, 15, 29]) oval(c, 32, y, 10, 5, ink, '', 0, y < 10 ? -.7 : .5);
    c.restore();
  }
  oval(c, 0, -19, 27, 22, ink);
  oval(c, -7, -31, 11, 4, '#615977', '', 1, -.24);
  oval(c, 0, 8, 34, 34, '#39344b', ink);
  for (const y of [15, 25, 33]) oval(c, 0, y, 16 - y * .16, 2.4, '#f7bb54');
  for (const dir of [-1, 1]) {
    c.save();
    c.scale(dir, 1);
    c.translate(0, -20);
    c.rotate(open ? -.6 : 0);
    c.beginPath();
    c.moveTo(0, 2);
    c.bezierCurveTo(40, -7, 58, 54, 3, 62);
    c.quadraticCurveTo(-2, 30, 0, 2);
    c.fillStyle = trim;
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.stroke();
    oval(c, 17, 27, 15, 25, coat, '', 2, -.2);
    oval(c, 13, 13, 6.3, 6, ink);
    oval(c, 25, 29, 7, 7, ink);
    oval(c, 11, 42, 5.5, 6, ink);
    oval(c, 19, 10, 4, 9, '#ffffffa5', '', 2, -.86);
    c.restore();
  }
  // A fluttering neckerchief picks out the red racer in a crowd.
  if (!id) {
    shape(c, [-21, -23, -46, -26, -36, -17, -47, -12, -20, -13], '#ffce36', ink);
    oval(c, 0, -20, 24, 5, '#ffe765', ink);
    oval(c, -20, -18, 6, 6, '#ffad35', ink);
  }
}

function snail(c: Pen) {
  oval(c, 0, 26, 54, 13, '#fead80', ink, 4);
  oval(c, 37, 11, 17, 27, '#ff995b', ink, 4);
  for (const x of [32, 48]) {
    oval(c, x, -13, 3, 15, ink);
    oval(c, x, -23, 8, 9, '#fffbe6', ink);
    oval(c, x + 2, -22, 4, 5, ink);
  }
  oval(c, -13, -6, 35, 35, '#f94080', ink, 4);
  c.beginPath();
  for (let i = 0; i < 10; i += .1) c.lineTo(-13 + i * 2.9 * Math.cos(i), -6 + i * 2.9 * Math.sin(i));
  c.lineWidth = 5;
  c.strokeStyle = '#ffcece';
  c.stroke();
}

function daisy(c: Pen, color: string) {
  oval(c, 0, 26, 4, 36, '#174e4a');
  for (const i of [-1, 1]) oval(c, i * 14, 35, 20, 7, '#55bb61', '#154e46', 2, -i * .6);
  c.translate(0, -14);
  for (let i = 0; i < 9; i++) {
    c.rotate(Math.PI * 2 / 9);
    oval(c, 0, -24, 11, 20, color, '#58244a6b', 2);
  }
  oval(c, 0, 0, 19, 19, '#f8a927', '#9d432e');
  oval(c, -4, -4, 13, 11, '#ffe86c');
  oval(c, -8, -7, 5, 3, '#ffffd7');
}

function mushroom(c: Pen) {
  oval(c, 0, 23, 15, 33, '#ffc99a', ink);
  oval(c, 3, 32, 9, 22, '#fff3da');
  c.beginPath();
  c.moveTo(-52, 2);
  c.bezierCurveTo(-49, -67, 37, -74, 53, -1);
  c.bezierCurveTo(36, 20, -44, 22, -52, 2);
  c.fillStyle = '#fa5554';
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.stroke();
  oval(c, 1, 3, 48, 11, '#ce4052', ink);
  oval(c, -22, -22, 12, 8, '#fff9d4', '', 1, -.57);
  oval(c, 6, -36, 9, 6, '#fff9d4');
  oval(c, 28, -18, 10, 8, '#fff9d4', '', 1, .56);
}

function fern(c: Pen, color: string) {
  for (const side of [-1, 0, 1]) {
    c.save();
    c.translate(0, 59);
    c.rotate(side * .58);
    c.scale(side ? .78 : 1, side ? .78 : 1);
    oval(c, 0, -49, 3, 50, '#1c554f');
    for (let i = 1; i <= 6; i++) {
      for (const dir of [-1, 1]) {
        const size = 22 - i * 1.8;
        oval(c, dir * size * .79, -i * 14, size, 6, color, '#19594c', 1.7, -dir * .54);
      }
    }
    oval(c, 0, -99, 6.5, 12, color, '#19594c', 2);
    c.restore();
  }
}

function spire(c: Pen, color: string) {
  for (const side of [-1, 1, 0]) {
    c.save();
    c.translate(side * 25, 55);
    c.scale(side ? .73 : 1, side ? .66 : 1);
    shape(c, [-26, -4, -18, -90, -10, -107, 11, -108, 18, -91, 25, -6], color, '#783955', 3);
    shape(c, [8, -105, 17, -90, 24, -6, 3, -2], '#64204b61');
    for (const i of [-80, -52, -48, -24]) shape(c, [-17, i, 17, i - 3, 18, i + 2, -17, i + 6], '#fffede42');
    c.restore();
  }
}

function lavender(c: Pen) {
  for (const side of [-1, 1, 0]) {
    c.save();
    c.translate(side * 16, 60);
    c.rotate(side * .26);
    c.scale(side ? .86 : 1, side ? .8 : 1);
    oval(c, 0, -44, 4, 45, '#215850');
    for (let i = 0; i < 5; i++) {
      for (const dir of [-1, 1]) {
        oval(c, dir * 5, -50 - i * 12, 8, 12, i % 2 ? '#9b60d4' : '#cc9bf2', '#563883', 2, dir * .43);
      }
    }
    oval(c, 0, -110, 8, 10, '#efbcff', '#563883', 2);
    c.restore();
  }
}

export function sprites(bloom: string, stage: number) {
  const items: Record<Kind, HTMLCanvasElement> = {
    pollen: sprite(c => {
      star(c, 59, 8, 28, '#ffffd7b0', '#fff6b6');
      oval(c, 0, 0, 36, 36, '#f78e1b', '#7f3c29', 4);
      oval(c, 0, -4, 32, 30, '#ffd428');
      oval(c, 0, -3, 24, 23, '#f8a016', '#ffef83', 3);
      star(c, 23, 4, 9, '#fffdea', '#fff0a9');
    }),
    burr: sprite(c => {
      star(c, 55, 11, 33, '#ed3162', '#521d41');
      oval(c, 0, 0, 35, 35, '#b81556');
      oval(c, -3, -7, 31, 26, '#f63868');
      for (const s of [-1, 1]) {
        oval(c, 13 * s, -2, 11, 6, '#fff5ed', ink, 3, s * -.5);
        oval(c, 10 * s, 0, 4, 6, ink);
      }
      oval(c, -13, -23, 9, 4, '#ff9fbd', '', 1, -.52);
    }),
    leaf: sprite(c => {
      shape(c, [0, -61, 48, -26, 45, 37, 0, 58, -45, 37, -48, -26], '#14bee2', '#0a4776', 4);
      for (const y of [-19, 18]) shape(c, [-33, y, 0, y - 22, 33, y, 33, y + 19, 0, y - 3, -33, y + 19], '#e1ffff');
    }),
    hoop: sprite(c => {
      for (const [color, width] of [['#863b20', 15], ['#ffb324', 11], ['#fff6a4', 4]] as const) {
        oval(c, 0, 0, 51, 51, 'transparent', color, width);
      }
      shape(c, [-16, 0, 0, -18, 16, 0, 8, 0, 8, 12, -8, 12, -8, 0], '#ffde4e', '#904021');
    }),
    snail: sprite(snail),
  };
  return {
    items, flowers: [
      sprite(c => daisy(c, bloom)), sprite(mushroom),
      sprite(c => {
        if (stage === 1 || stage === 5) fern(c, stage === 1 ? '#a8ed50' : '#62eaba');
        else if (stage === 2) lavender(c);
        else if (stage === 3 || stage === 6) spire(c, stage === 3 ? '#e47445' : '#b95771');
        else daisy(c, stage === 4 ? '#d0bcff' : '#fff3ac');
      }),
    ],
    racers: racers.map((_, id) => [sprite(c => beetle(c, id, false)), sprite(c => beetle(c, id, true))] as const),
  };
}
export type Pictures = ReturnType<typeof sprites>;

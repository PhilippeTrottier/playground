import type { Choice } from './core.ts';
import { cream, drawBell, gold, ink, locally, oval, path, red, sparkle, star, wash } from './ink.ts';

export function wish(canvas: HTMLCanvasElement, kind: Choice) {
  const p = canvas.getContext('2d');
  if (!p) return;
  p.setTransform(2, 0, 0, 2, 72, 60);
  p.clearRect(-36, -30, 72, 60);
  p.lineCap = 'round'; p.lineJoin = 'round';
  const littleStar = (x: number, y: number, a: number, r: number, back = false) => locally(p, x, y, a, r, () => {
    path(p, star, back ? wash(p, 0, -10, 0, 10, '#e7ffff', '#47d8bb') : wash(p, -5, -9, 5, 9, '#fff6ad', gold, '#f07832'), ink, 1.35);
    path(p, 'M-5 -2L-2 -2L0 -7', '', cream, 1.9);
  });
  const line = (d: string) => path(p, d, '', cream, 2.3);
  switch (kind) {
    case 'heart':
      path(p, 'M-15 -8 Q-14 20 -7 20H8Q13 18 14 6Q30 7 26 -5Q24 -10 14 -7L14 -9Z', red, ink, 2.1);
      oval(p, 19, -1, 4, 3.5, cream, ink, 1.5);
      oval(p, 0, -8, 15, 4, cream, ink, 2);
      oval(p, 0, -8, 12, 2.6, '#7c4133');
      oval(p, 3, -10, 5, 3.8, 'white');
      path(p, 'M0 15 Q-13 6 -6 3 Q-2 1 0 6 Q5 -1 8 6Q10 9 0 15Z', cream, '');
      line('M-6 -13Q-10 -16 -5 -21 M3 -16Q8 -19 4 -24');
      break;
    case 'magnet': case 'chain':
      locally(p, 0, -1, .34, 2, () => drawBell(p));
      for (const side of [-1, 1]) {
        p.save(); p.scale(side, 1);
        line(kind === 'chain' ? 'M20 -11L28 -14L22 -3H28L21 7' : 'M19 -9 Q27 -4 25 4 M24 -14Q31 -9 30 -1');
        p.restore();
      }
      break;
    case 'drift':
      path(p, 'M-15 -20L1 -20Q-1 -5 14 -4Q24 -4 24 6Q8 13 -9 9 L-18 11L-19 2Z', red, ink, 2.5);
      path(p, 'M-18 -21 H2L4 -15L-18 -14Z', cream, ink, 1.5);
      line('M-11 12V17 M14 10V17 M-21 17H21Q26 17 27 13 M-4 -9L1 -11 M-1 -5L4 -7 M4 -2L7 -4');
      break;
    case 'locket':
      path(p, 'M-8 -15Q-14 -29 2 -24Q9 -22 8 -14', '', gold, 3);
      oval(p, 0, 3, 17, 20, gold, ink, 2);
      oval(p, 0, 3, 14, 16, cream, '#bb633c', 1.6);
      path(p, 'M0 14Q-14 3 -8 -2Q-4 -5 0 0Q6 -7 9 -1Q13 3 0 14Z', red, '');
      break;
    case 'chorus':
      littleStar(-19, 5, -.36, .93);
      littleStar(18, 6, .52, 1.03);
      littleStar(0, -7, .14, 1.34);
      break;
    case 'rear': case 'mirror':
      littleStar(-15, 6, -.36, 1.2, true);
      littleStar(13, -5, .4, 1.25);
      line('M-24 -9L-10 -16L-14 -12M24 9L10 16L14 12');
      break;
    case 'snow':
      oval(p, 0, 0, 21, 21, '#c7effa', '#82b8e3', 2);
      littleStar(0, 0, .16, 1.35, true);
      break;
    case 'frost':
      oval(p, 0, 0, 18, 18, cream, ink, 2);
      for (let j = 0; j < 6; j++)locally(p, 0, 0, j * Math.PI / 3, 1, () => {
        path(p, 'M0 0 Q5 -7 0 -17 Q6 -17 9 -14 Q11 -7 0 0Z', red, '');
      });
      break;
    case 'comet': case 'quick': case 'fire':
      line('M-28 -2 Q-14 -1 4 -9 M-27 5 Q-15 7 7 -3 M-18 13 Q-8 15 8 4');
      if (kind === 'fire') path(p, 'M7 14 Q-12 8 -10 -13 L1 -8 L3 -24 Q6 -15 11 -13 L18 -19 Q29 -7 19 12Z', '#eb5136', ink, 1.5);
      littleStar(9, -2, .26, 1.54, kind === 'comet');
      break;
  }
  for (const side of [-1, 1]) locally(p, 27 * side, 16 * side, .16, .77, () => path(p, sparkle, cream, ''));
}

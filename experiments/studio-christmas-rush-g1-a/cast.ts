import { bauble, cream, drawBell, gold, green, ink, locally, navy, oval, paper, path, red, wash, type Pen } from './ink.ts';
import type { Foe, Hero } from './core.ts';

function mouseFace(p: Pen) {
  const fur = wash(p, -17, -12, 19, 9, '#706381', '#95829c', '#d7b9ae');
  for (const x of [-14, 12]) {
    oval(p, x, -12, 12, 13, fur, ink, 2.2);
    oval(p, x, -12, 8, 8.8, '#e0898f', '#79465e', 1.2);
    path(p, `M${x - 4} -14q1 -4 5 -4`, '', '#ffa394', 1.5);
  }
  path(p, 'M-15 7 Q-24 -9 -7 -15 Q11 -21 17 -3 L25 4 Q26 9 16 11 Q-3 20 -15 7Z', fur, ink, 2);
  path(p, 'M-13 7 Q-1 9 3 6 Q7 -1 21 3 L23 6 Q18 12 2 13 Q-9 13 -13 7Z', cream, '');
  oval(p, 5, -1, 2.9, 4.1, ink);
  oval(p, 5.6, -2.6, 1.05, 1.24, 'white');
  oval(p, 15, -2, 1.82, 2.62, ink);
  oval(p, 15.4, -3.1, .62, .74, 'white');
  oval(p, 23, 3, 3.7, 2.9, '#e05969', ink, 1.5);
  oval(p, 22, 2, 1, .74, cream);
  path(p, 'M10 8Q14 11 17 7 M0 -7 Q2 -9 6 -8 M10 4L1 5 M12 6L2 8 M21 6L30 4 M21 7L29 8', '', ink, 1);
  oval(p, -3, 3, 3.5, 1.8, '#e4838d');
  path(p, 'M-14 -14 C-9 -32 1 -24 3 -31 Q16 -26 12 -14Z', '#2c7666', ink, 1.9);
  path(p, 'M-12 -17Q-6 -30 1 -26 M-6 -17Q-2 -26 2 -26 M1 -16 Q3 -21 4 -25', '', '#69b79a', 1.5);
  path(p, 'M-13 -18Q-5 -21 11 -19Q16 -17 12 -12 Q-3 -15 -12 -10 Q-17 -12 -13 -18Z', gold, ink, 1.85);
  oval(p, 4, -30, 5.8, 5.8, cream, ink, 1.7);
}
function hareFace(p: Pen, phase: number) {
  for (const j of [-1, 1]) {
    locally(p, j * 9, -7, (j === -1 ? -.73 : .12) + Math.sin(phase) * .16, 1, () => {
      path(p, 'M-4 0 C-8 -12 -10 -39 -1 -39 C7 -39 6 -17 4 0Z', cream, ink, 2.1);
      path(p, 'M-2 -6 C-5 -16 -6 -34 -2 -34 Q2 -34 1 -5Z', '#ed9391', '');
    });
  }
  path(p, 'M-17 6Q-24 4 -15 -4Q-14 -17 1 -18 Q15 -19 17 -5 L22 0 Q23 12 9 13Q-8 17 -17 6Z', wash(p, 0, -8, -7, 13, '#fff9dd', '#f6e0c9', '#c39792'), ink, 2);
  oval(p, -2, 4, 4.5, 2.2, '#ed9188');
  oval(p, 4, -1, 3.2, 4.2, ink);
  oval(p, 4.9, -2.1, 1.2, 1.44, '#fff');
  oval(p, 17, -2, 1.7, 3.2, ink);
  oval(p, 17.5, -3, .66, .9, cream);
  path(p, 'M0 -8Q3 -11 6 -9 M13 5Q9 9 6 5 M13 5Q17 8 18 5', '', ink, 1.35);
  path(p, 'M10 2Q13 -1 16 2L13 5Z', '#db6373', ink, 1.2);
  path(p, 'M9 7 L10 10L14 10L15 7Z', '#fff', ink, .8);
  path(p, 'M-18 -6Q-10 -26 9 -18L14 -14Q-9 -12 -11 -2Z', '#b8323d', ink, 1.5);
  oval(p, -15, -3, 7, 8, red, ink, 2);
  oval(p, -16, -4, 4.6, 5.2, '#e24d49');
  path(p, 'M-18 -5L-14 -2 M-17 -2L-15 -6', '', gold, 1.2);
}
function heroSprite(p: Pen, phase: number, hero: Hero) {
  const sway = Math.sin(phase);
  const orange = wash(p, -18, 0, 20, 6, '#b63819', '#f86520', '#ff9b38');
  // Swooping tail and arctic tip
  if (hero === 'hare') oval(p, -17, 8, 8.8, 8.4, cream, ink, 2);
  if (hero === 'mouse') {
    const tail = `M-8 9 C-24 24 -41 10 -33 ${-1 + 5 * sway} q4 -6 10 0`;
    path(p, tail, '', ink, 4.7);
    path(p, tail, '', '#e89f9b', 2.5);
  }
  if (hero === 'fox') locally(p, -9, 10, .12 * sway, 1, () => {
    path(p, 'M3 4 C-15 24 -41 14 -43 -15 L-39 -12 L-40 -21 C-26 -7 -19 -21 -12 -7 Q-7 0 3 -4Z', orange, ink, 2.3);
    path(p, 'M-32 8 Q-42 0 -43 -15 L-39 -12 L-40 -21 Q-34 -15 -24 -15 L-28 -8 L-24 -8 L-31 2 L-26 0Z', cream, ink, 1.15);
    path(p, 'M-23 11 Q-14 10 -6 5', '', '#ac341e', 2);
    path(p, 'M-21 -11 Q-16 -11 -13 -5', '', '#ffb34f', 1.6);
  });
  for (const side of [-1, 1]) {
    locally(p, side * 7 + sway * side * 5, 14 - Math.max(sway * side * 4, 0), -.6 * side * sway, 1, () => {
      path(p, 'M-2 6V11M5 6V11M-6 11H9Q12 11 12 8', '', ink, 2.7);
      path(p, 'M-5 11H9Q12 11 12 8', '', '#bee7ee', 1.2);
      path(p, 'M-4 -5 L4 -5 Q3 0 7 1 Q12 8 0 8 Q-5 8 -5 4Z', '#653133', ink, 2);
      path(p, 'M-3 5Q1 6 6 4', '', '#cf7a42', 1.4);
    });
  }
  const coat = hero === 'mouse' ? '#be8728' : hero === 'hare' ? '#187570' : wash(p, -8, 0, 12, 10, '#e03e2e', '#b81f2b', '#771d36');
  path(p, 'M-5 -8 C-14 -6 -19 4 -14 13 Q-7 18 8 14 Q17 10 8 -5Z', coat, ink, 2.2);
  path(p, 'M-13 10 Q0 14 11 8 L12 13 Q2 20 -14 14Z', cream, ink, 1.3);
  path(p, 'M5 -1 L8 10', '', '#ffdd96', 1.4);
  oval(p, 4, 7, 1.2, 1.2, gold);
  locally(p, -8, -2, sway * .7, 1, () => {
    path(p, 'M0 -3 Q-15 8 -6 11 Q-2 13 4 4Z', '#b1262a');
    oval(p, -5, 8, 5.4, 3.1, cream, ink, 1.1, .6);
    oval(p, -7, 11, 4.3, 4.8, green, ink, 1.3, .4);
  });
  // Knit scarf
  locally(p, -9, -5, sway * .11, 1, () => {
    path(p, 'M3 -4 C-12 9 -18 -7 -32 1 L-35 -6 C-17 -17 -12 -3 1 -11Z', green);
    path(p, 'M-30 -7 L-28 -2 M-24 -9 L-23 -4 M-17 -8 L-17 -3', '', gold, 2);
    path(p, 'M-33 -5L-37 -4M-32 -3L-36 -1M-32 0L-35 2', '', green, 1.3);
  });
  path(p, 'M-17 -9 Q-5 -3 13 -10 Q18 -6 13 0 Q0 8 -16 0Z', '#128168', ink, 2.1);
  path(p, 'M-12 -5L-12 -1 M-8 -4 L-7 1 M-3 -3L-2 1 M1 -3L2 1', '', '#58b786', 1.6);
  locally(p, 9, 1, .2, .53, () => drawBell(p));
  locally(p, 11, 1, -sway * .5, 1, () => {
    oval(p, 4, 1, 5, 5, cream, ink, 1.6);
    oval(p, 7, -1, 5.4, 5.2, green, ink, 1.6);
  });
  // Ears, cheeks and hat
  locally(p, 1, -18, sway * .045, 1, () => {
    if (hero === 'hare') { hareFace(p, phase); return; }
    if (hero === 'mouse') { mouseFace(p); return; }
    path(p, 'M4 -9 Q10 -23 19 -27 Q22 -17 16 -7Z', '#dd5620', ink, 2.2);
    path(p, 'M10 -11 L18 -23 L15 -11Z', '#63273a', '');
    path(p, 'M-15 -6 Q-15 -19 2 -18 Q16 -17 18 -5 L23 -1 L19 0 L21 3 Q17 13 8 14 Q-5 18 -19 8 L-16 6 L-22 4Z', orange, ink, 2.1);
    path(p, 'M-16 1 Q-7 -1 2 7 Q7 3 14 4 Q17 1 22 1 Q19 13 7 14 Q-7 16 -18 8 L-14 6 L-20 4Z', cream, '');
    path(p, 'M14 4 Q19 2 22 2 L25 4 Q21 11 11 12', cream, ink, 1.25);
    oval(p, 23, 3, 3.4, 2.35, ink, ink, 1, -.12);
    oval(p, 22, 2, 1.2, .6, '#eac6a1');
    oval(p, 5, -1, 2.85, 4.3, ink);
    oval(p, 5.5, -2.7, 1.17, 1.4, cream);
    oval(p, 16, -2, 1.75, 3.1, ink);
    oval(p, 16.2, -3, .62, .87, cream);
    oval(p, -2, 4, 3.7, 1.8, '#ee735d');
    path(p, 'M1 -6 Q3 -9 6 -8 M11 9 Q15 11 17 7 M-9 5L-10 7 M-6 6 L-7 8', '', ink, 1.2);
    path(p, 'M-14 -9 Q-22 -14 -26 -28 Q-13 -24 -5 -16Z', '#e65e21', ink, 2.1);
    path(p, 'M-20 -22L-10 -15L-14 -11Z', '#65313e', '');
    path(p, 'M-17 -17 Q-19 -22 -24 -22 Q-17 -37 -4 -34 Q7 -34 14 -17Z', wash(p, 4, -36, -6, -19, '#fc6244', red, '#8d1b35'), ink, 2.1);
    path(p, 'M-15 -28 Q-4 -36 6 -24', '', '#ff995f', 1.6);
    path(p, 'M-16 -18 Q-10 -27 14 -20 Q19 -19 18 -13 Q17 -10 12 -11 Q-2 -15 -12 -9 Q-20 -9 -16 -18Z', cream, ink, 1.8);
    path(p, 'M-13 -13 Q-10 -12 -8 -15 Q-5 -13 -2 -16 Q2 -14 4 -16', '', '#d7b997', 1.4);
    oval(p, -24, -24, 7, 7, cream, ink, 1.9);
    oval(p, -26, -26, 3, 3, '#fff');
  });
}
function clerk(p: Pen, phase: number) {
  const s = Math.sin(phase);
  for (const d of [-1, 1]) oval(p, d * (7 + s * 3), 12 - 2 * s * d, 6, 3.1, '#7c3d32', ink, 1.5, s * .35);
  path(p, 'M-11 -7 Q-21 4 -15 11 L-11 8 Q-9 15 4 13 Q16 13 14 1 L10 -6Z', wash(p, -12, -4, 11, 6, '#62506b', navy, '#1a1934'));
  path(p, 'M-4 -1 L7 -2 L5 9Z', cream);
  path(p, 'M0 0 L4 0 L5 9 L3 11 L1 8Z', red, '#56273c', .8);
  oval(p, 0, -7, 13.8, 11.6, '#3d3852', ink, 1.85);
  path(p, 'M-9 -5 Q-10 -13 1 -10 Q7 -15 12 -10 Q18 0 6 2 Q-6 5 -9 -5Z', '#fff1d4', '');
  for (const x of [0, 9]) {
    oval(p, x, -6, 4.6, 4.2, '#bcdbe366', '#573d49', 1.1);
    oval(p, x + 1, -6, 1.6, 2.5, ink);
  }
  path(p, 'M-3 -11 L3 -8 M8 -9 L12 -12', '', ink, 1.55);
  path(p, 'M2 -2 Q7 -7 11 -3 L6 0Z', gold, ink, 1);
  locally(p, -1, -15, -.12 + s * .11, 1, () => {
    path(p, 'M-9 -1 Q-12 -12 -2 -13 Q10 -14 9 -1Z', wash(p, 0, -13, 0, 0, '#625677', '#252037'));
    path(p, 'M-9 -5 Q0 -3 9 -5L9 -1 L-9 0Z', '#a13541', '');
    oval(p, 0, 0, 14, 2.45, '#41375b', ink, 1.65);
    path(p, 'M-6 -7 Q-6 -10 -2 -10 M-10 -1 L-4 0', '', '#9183a6', 1.3);
  });
  locally(p, 11, 6 + s * 1.65, .2, .83, () => {
    path(p, 'M-7 -9 L6 -9L9 8L-6 9Z', '#daac74');
    path(p, 'M-5 -10L8 -11L9 6L-4 8Z', '#fff0cd', ink, 1.45);
    path(p, 'M-2 -6L5 -7 M-1 -3L4 -4 M-1 0L2 -1', '', '#83695d', 1.1);
    oval(p, 5, 2, 2.6, 2.7, red);
    oval(p, -6, 5, 4.1, 3.5, '#39324b', ink, 1.5);
  });
}
function chief(p: Pen, phase: number) {
  for (const d of [-1, 1]) oval(p, d * 10, 14 + d * Math.sin(phase) * 3, 8, 4, ink);
  path(p, 'M-13 -17 Q-30 0 -21 16 Q-2 23 19 12 Q26 -3 11 -19Z', wash(p, -23, 0, 22, 11, '#a92949', '#802741', '#3d2039'), ink, 2.2);
  path(p, 'M-6 -5 L14 -6 L8 12Z', '#ffe6bc');
  path(p, 'M-12 -7 L-8 1 L-12 2 L1 12 L-4 -5Z', '#cc5763', ink, 1.4);
  for (let i = 0; i < 3; i++)bauble(p, -5 + i * 2, 5 + 4 * i, 1.5, gold);
  oval(p, 0, -13, 18, 14, '#c79b86', ink, 2);
  path(p, 'M-16 -19 L-8 -21 M11 -21L16 -19', '', '#fff3d2', 3);
  oval(p, 1, -14, 2, 3, ink);
  oval(p, 13, -15, 1.9, 2.6, ink);
  oval(p, 1, -14, 5.4, 5.4, '#ffffff33', gold, 1.2);
  path(p, 'M-4 -12 Q-4 -1 -13 -6 M-2 -17L1 -18', '', gold, 1);
  path(p, 'M6 -10 Q11 -17 16 -11 Q24 -5 26 -9 Q22 4 7 -4 Q-12 6 -17 -8 Q-11 -4 -7 -9 Q0 -15 6 -10Z', cream, ink, 1.4);
  path(p, 'M2 -6 L6 5 L8 -5 M12 -6L16 3L16 -5', cream, ink, 1);
  oval(p, 7, -11, 5, 3.5, '#833344', ink, 1.35);
  locally(p, -2, -23, -.15, 1, () => {
    path(p, 'M-11 -1L-16 -20 Q-5 -25 13 -21 L10 1Z', wash(p, -12, 0, 12, 0, '#443048', '#62596d', '#25223c'));
    path(p, 'M-11 -7L11 -7L11 -1L-11 -1Z', '#ba3540', ink, 1);
    oval(p, 0, 0, 20, 3, navy, ink, 1.5);
    path(p, 'M-12 -19L-9 -9 M-8 -20L-7 -10', '', '#84768a', 1);
    bauble(p, 4, -5, 2.2, gold);
  });
  locally(p, 20, 1 + 3 * Math.cos(phase), .23, 1, () => {
    oval(p, 0, 0, 9, 10, gold, ink, 1.7);
    oval(p, 0, 0, 6.5, 7.3, cream, '#b05a36', 1.35);
    path(p, 'M-1 -5L0 0L4 -2', '', ink, 1.5);
    oval(p, -2, -11, 2, 2, gold, ink, 1.25);
  });
}
function stamp(p: Pen, phase: number) {
  for (const d of [-1, 1]) oval(p, d * 8, 13 + d * Math.sin(phase) * 3, 7, 3.7, '#812b37', ink, 1.5);
  path(p, 'M-13 -16 C-28 12 -13 14 2 13 Q17 13 15 -2 Q12 -16 5 -17Z', '#883043', ink, 2);
  path(p, 'M-17 -10 Q-27 -25 -13 -26 Q-7 -27 0 -22 Q13 -29 15 -21 Q22 -9 11 -3 Q-7 4 -17 -10Z', '#532c48');
  path(p, 'M-7 -11Q-14 -21 -7 -22 L3 -17 L12 -20 Q19 -12 10 -7 Q0 -3 -7 -11Z', '#ffe5ba', '');
  path(p, 'M-9 -19L4 -16 M8 -17 L14 -21', '', ink, 2.8);
  oval(p, 0, -14, 2.4, 2.8, ink);
  oval(p, 11, -15, 1.8, 2.5, ink);
  path(p, 'M2 -10L6 -13L11 -11L7 -6Z', gold, ink, 1.2);
  locally(p, 7, 3, .03 + Math.sin(phase) * .13, 1, () => {
    path(p, 'M-4 0 Q-2 -4 -6 -8 C-17 -18 13 -18 6 -9 Q2 -5 5 0Z', '#d75f30');
    path(p, 'M-17 -1 Q-11 -5 15 -3 L18 6 L-17 7Z', '#e76a38');
    path(p, 'M-17 3 L18 2L19 9 L-17 10Z', '#aa213e');
    path(p, 'M-13 6L14 5 M-8 -1L9 -2', '', '#ffb784', 1.6);
    oval(p, -14, -3, 5, 5, navy, ink);
  });
}
function mail(p: Pen, phase: number) {
  for (const side of [-1, 1]) {
    p.save(); p.scale(side, 1);
    locally(p, 7, -2, Math.sin(phase) * .66, 1, () => {
      path(p, 'M-3 -1 Q5 -10 17 -11 L13 -5 L15 -5 Q11 3 0 2Z', '#f8dbaf', ink, 1.45);
      path(p, 'M5 -3L10 -6', '', '#c78259', 1.1);
    });
    p.restore();
  }
  path(p, 'M-12 -9 L11 -9 L12 8 L-11 9Z', '#eed09b', ink, 1.6);
  path(p, 'M-12 -9 L0 1 L11 -9Z', '#fffbe2', ink, 1.4);
  path(p, 'M-10 7 L-3 0 M10 6 L3 0', '', '#a26046', 1.25);
  bauble(p, 0, 1, 4.5, '#c02e37');
  path(p, 'M-3 -6L-1 -4 M5 -6L3 -4', '', ink, 2);
}

export function cast() {
  const sprites = new Map<string, HTMLCanvasElement>();
  return (p: Pen, who: Hero | Foe['kind'], phase: number) => {
    const frame = Math.floor(phase * 12 / (2 * Math.PI)) % 12;
    const key = who + frame;
    let img = sprites.get(key);
    if (!img) {
      const tile = paper(136, 120, 2);
      tile.translate(68, 76);
      const a = frame * Math.PI / 6;
      if (who === 'fox' || who === 'hare' || who === 'mouse') {
        tile.scale(1.27, 1.27);
        tile.translate(0, 5);
        heroSprite(tile, a, who);
      } else ({ clerk, chief, stamp, mail })[who](tile, a);
      img = tile.canvas; sprites.set(key, img);
    }
    p.drawImage(img, -68, -76, 136, 120);
  };
}

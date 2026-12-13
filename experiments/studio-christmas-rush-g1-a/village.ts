import { bauble, cream, glow, grain, locally, navy, noise, oval, paper, path, star, wash, type Pen } from './ink.ts';

const snow = '#edfaff', ice = '#9ab4d2', pine = '#184054', outline = '#283a56', trim = '#833d42';
const lamps = ['#ffce65', '#ea5348', '#5ce8bd', '#fea441'];
function fairy(p: Pen, x: number, y: number, color: string, r = 3) {
  glow(p, x, y, r * 5, color + '88');
  oval(p, x, y, r, r * 1.27, color);
  oval(p, x - r * .15, y - r * .33, r * .52, r * .48, '#fff6c8');
}
function garland(p: Pen, x: number, y: number, w: number, depth: number, n: number) {
  path(p, `M${x} ${y} q${w * .5} ${depth * 2} ${w} 0`, '', outline, 2.2);
  for (let j = 1; j < n; j++) {
    const t = j / n;
    fairy(p, x + w * t, y + 4 * t * (1 - t) * depth + 2, lamps[j % 4]!);
  }
}
function pineTree(p: Pen, seed: number, decorated: boolean) {
  const rnd = noise(seed);
  oval(p, 7, 2, 59, 13, '#43608766');
  path(p, 'M-10 -1 L-8 -59 L9 -60 L8 0 Q4 5 -10 -1Z', '#684153', outline, 3);
  path(p, 'M-16 1Q-14 -5 -7 -4Q-1 0 7 -5Q17 -4 18 1Q1 6 -16 1Z', ice, '');
  const leaf = 'M-2 -93 Q-16 -59 -42 -47 L-32 -45 Q-41 -32 -60 -26 Q-51 -20 -43 -22 L-48 -16 Q-34 -11 -20 -17 Q-22 -13 -28 -9 Q-15 -4 -5 -9 L-7 -3 Q9 -6 16 -14 L14 -8 Q32 -7 39 -14 L37 -19 Q50 -17 57 -22 Q37 -33 33 -46 L43 -44 Q16 -62 -2 -93Z';
  const cap = 'M-2 -93 Q-22 -57 -36 -52 Q-36 -45 -26 -47 Q-32 -37 -53 -28 Q-58 -21 -39 -26 Q-36 -22 -27 -28 Q-31 -22 -37 -20 Q-31 -13 -18 -21 Q-13 -19 -7 -23 Q-7 -18 -19 -14 Q-18 -8 -8 -12 Q4 -11 10 -20 Q18 -14 27 -15 Q32 -14 32 -18 L28 -22 Q37 -20 43 -24 Q51 -20 50 -26 Q34 -35 29 -48 Q41 -44 36 -51 Q18 -63 -2 -93Z';
  for (let i = 0; i < 4; i++) {
    locally(p, (rnd() - .5) * 4, -8 - i * 32, (rnd() - .5) * .1, 1 - i * .14, () => {
      if (i === 3) p.scale(.86, 1.37);
      path(p, leaf, wash(p, 0, -66, 0, -4, '#426a74', '#245264', pine), outline, 1.6);
      for (let k = 0; k < 32; k++) {
        const x = rnd() * 75 - 37;
        const y = -27 + rnd() * 9 + Math.sin(x / 19) * 5;
        path(p, `M${x} ${y}l${x * .21} ${4 + rnd() * 3}`, '', rnd() < .6 ? '#6b939788' : '#102f44a3', 1.35);
      }
      path(p, cap, wash(p, -10, -57, 0, -14, snow, '#cadcf1', ice), '#597395', 1.25);
      path(p, 'M-41 -30Q-26 -36 -23 -44 M-29 -23Q-20 -25 -18 -32 M-11 -16Q-3 -18 0 -29 M11 -25Q18 -21 21 -22', '', snow, 3.2);
      if (decorated) {
        garland(p, -43, -24, 83, 11, 8);
        for (let j = 0; j < 4; j++) {
          const x = -33 + j * 21 + rnd() * 7;
          bauble(p, x, -9 - rnd() * 12 + (18 - Math.abs(x)) * .25, 4 + rnd() * 2, j % 2 ? '#ce2d44' : '#ec9d3d');
        }
      }
    });
  }
  if (decorated) {
    glow(p, 0, -177, 39, '#ffcb5899');
    locally(p, 0, -176, -.11, 1.14, () => path(p, star, '#ffe892', '#ad6333'));
  } else path(p, 'M0 -177Q2 -159 -14 -149 Q-10 -150 -8 -147 Q-10 -142 -18 -139 Q-10 -134 -1 -142 Q10 -134 18 -138 Q4 -151 0 -177Z', snow, '');
}
function windowPane(p: Pen, w: number, h: number) {
  path(p, `M${-w} 0v${-h} a${w} ${w} 0 0 1 ${2 * w} 0v${h}Z`, wash(p, 0, -h - w, 0, 0, '#ff9640', '#ffe994', '#ffb854'), outline, 4);
  path(p, `M0 0v${-h - w} M${-w} ${-h * .6}h${w * 2}`, '', '#7a3d37', 2.6);
  path(p, `M${-w - 3} 0h${w * 2 + 6}v5h${-w * 2 - 6}Z`, trim, outline);
  oval(p, -1, 0, w + 4, 2.4, snow);
  glow(p, 0, -h * .5, w * 2.6, '#ffb75566');
}
function house(p: Pen, seed: number) {
  const rnd = noise(124 * seed);
  const [siding, side, roof] = ([
    ['#ad4e47', '#7a3947', '#633144'], ['#ae7643', '#795045', '#54415a'],
    ['#367373', '#254d62', '#59374d'], ['#a05a54', '#733e46', '#603953']
  ] as const)[seed % 4]!;
  oval(p, 2, 2, 111, 19, '#57769999');
  path(p, 'M-93 -3 L-93 -87 L-34 -152 L30 -81 L30 -3Z', siding, outline, 3);
  path(p, 'M30 -81 L97 -91 L96 -8 L30 -3Z', side, outline, 3);
  for (let i = 0; i < 9; i++) {
    const y = -8 - i * 9;
    path(p, `M-91 ${y}H30l65 -6`, '', '#3a1f383d', 2.5);
    for (let j = 0; j < 4; j++) {
      const x = rnd() * 160 - 85;
      path(p, `M${x} ${y - 3}l${15 * rnd()} -.6`, '', '#fff1ae30', 1.5);
    }
  }
  path(p, 'M-91 -80V-6 M26 -83V-6 M95 -86V-9', '', outline, 7);
  path(p, 'M-88 -80V-8 M23 -81V-8 M92 -86V-9', '', '#e8bb8c', 1.5);
  path(p, 'M-51 -5V-41Q-35 -63 -17 -41V-5Z', pine, outline, 4);
  locally(p, -34, -29, 0, .74, () => windowPane(p, 11, 13));
  bauble(p, -26, -17, 2.7, '#dda84a');
  for (const x of [-69, 5, 51, 79]) locally(p, x, x > 30 ? -28 : -24, 0, x > 30 ? .78 : 1, () => windowPane(p, 11, 25));
  locally(p, -34, -79, 0, .88, () => windowPane(p, 12, 11));
  path(p, 'M-34 -155 L40 -159 L110 -93 L31 -84Z', roof, outline, 3);
  path(p, 'M-33 -154 L40 -159 L110 -93 L32 -84Z', wash(p, 40, -153, 65, -88, '#bdd0e8', '#879fc4'), outline, 2);
  for (let j = 0; j < 35; j++) {
    const r = rnd();
    const x = -25 + 60 * rnd() + 64 * r;
    const y = -154 + r * 63;
    path(p, `M${x} ${y}l${rnd() * 12} ${rnd() * 7}`, '', '#ffffff33', 1 + rnd() * 2);
  }
  path(p, 'M20 -151V-180L41 -184V-153Z', trim, outline, 3);
  path(p, 'M16 -182L16 -173L46 -175L46 -185Z', '#623349', outline, 2);
  path(p, 'M12 -182 Q14 -194 28 -191 Q39 -195 48 -188 Q50 -181 42 -181 Q36 -179 13 -181Z', snow, '#879bbb', 1.3);
  path(p, 'M-104 -76 L-35 -153 L37 -79 L37 -89 L-33 -165 L-107 -89Z', '#803f49', outline, 3);
  path(p, 'M-109 -84 Q-119 -89 -110 -97 L-47 -164 Q-37 -176 -22 -168 Q-15 -163 -12 -155 L42 -93 Q58 -92 76 -101 Q99 -98 106 -103 Q119 -101 113 -90 Q102 -82 91 -88 Q85 -78 77 -84 Q72 -80 61 -82 Q38 -72 30 -86 Q18 -93 16 -104 Q0 -112 -2 -120 Q-13 -121 -19 -134 Q-32 -141 -34 -150 Q-42 -134 -55 -131 Q-58 -118 -69 -114 Q-70 -103 -87 -99 Q-94 -84 -109 -84Z', wash(p, 0, -118, 0, -80, snow, '#a7bedb'), '#6f87a9', 1.6);
  for (const x of [43, 65, 82, 91, 104]) path(p, `M${x} -86 l2 ${8 + rnd() * 12}l2 -18`, '#c6ecf8', '');
  garland(p, -90, -76, 113, 17, 11);
  garland(p, 31, -76, 63, 11, 7);
  for (let j = 0; j < 12; j++) {
    const x = rnd() * 192 - 96;
    oval(p, x, -4, rnd() * 17 + 5, rnd() * 6 + 4, '#d2e6f7');
  }
  glow(p, -33, 6, 77, '#ffa95c66');
}
function lantern(p: Pen) {
  oval(p, 0, 4, 18, 6, '#42678a66');
  path(p, 'M-10 0L-6 -6 L-4 -17 L-3 -70 L4 -70 L5 -16 L7 -7 L11 -2 Q6 5 -10 0Z', navy, outline, 2);
  path(p, 'M-2 -11V-64 M-6 -6L5 -6', '', '#a69786', 1.7);
  path(p, 'M-8 -67L-13 -98L13 -98L9 -67Z', wash(p, 0, -98, 0, -67, '#ffca65', '#fffab6', '#ffb644'), outline, 3);
  path(p, 'M-4 -68L-5 -98M4 -68L5 -98', '', trim, 1.8);
  path(p, 'M-16 -96 L0 -114 L17 -96Z', navy, outline, 2);
  path(p, 'M-17 -95 Q-20 -99 -10 -106 Q-9 -114 0 -113 Q8 -117 12 -104 Q20 -100 18 -96 Q14 -99 7 -96 Q-2 -99 -17 -95Z', snow, ice);
  bauble(p, 0, -114, 4, navy);
  glow(p, 0, -83, 65, '#ffb03988'); glow(p, 0, -83, 20, '#fff8a5bb');
  glow(p, 0, 0, 67, '#ffe7a588');
  path(p, 'M0 -59 Q-12 -68 -14 -60Q-20 -50 -3 -55L-11 -42L-4 -45L1 -54L6 -42L10 -44L4 -55Q20 -49 15 -61Q14 -66 0 -59Z', '#c93638', '#6d283f', 1.3);
  bauble(p, 1, -58, 4, '#e34b3c');
}
function dial(p: Pen) {
  p.save(); p.scale(1, .9);
  for (const [r, w] of [[214, 2], [207, 5], [198, 1], [161, 2], [145, 1], [48, 1], [42, 2]] as const) {
    oval(p, 0, 0, r, r, '', '#faffff99', w + 2);
    oval(p, 0, -1, r, r, '', '#7198b566', w);
  }
  p.font = 'italic 23px Georgia, serif';
  p.textAlign = 'center';
  for (let j = 0; j < 60; j++) {
    p.rotate(Math.PI / 30);
    if (j % 5 === 4) {
      p.fillStyle = '#5680a3a0';
      p.fillText(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][Math.floor(j / 5)]!, 0, -172);
      path(p, 'M0 -145 L7 -96 L1 -36 L-5 -94Z', '#76aec52d', '#f5fdff99', 1.65);
      oval(p, 0, -207, 4, 4, '#f4fbff', '#89a8c4', 1.2);
      path(p, 'M-9 -131L0 -141L9 -131 M-5 -122L0 -128L5 -122', '', '#f7fcff99', 2);
    } else {
      path(p, 'M0 -197V-191', '', '#6e99b680', 2.5);
    }
  }
  p.restore();
}
function rink(p: Pen) {
  const rnd = noise(215);
  p.fillStyle = wash(p, 0, -380, 88, 408, '#6a89b4', '#b4d0e3', '#b0cde1', '#799ec4');
  p.fillRect(-900, -560, 1800, 1120);
  const edge = new Path2D();
  edge.roundRect(-548, -308, 1096, 616, 36);
  path(p, edge, wash(p, 0, -309, 75, 335, '#9fbad9', '#c7e2eb', '#d1e8ee', '#b3d6e5', '#8daccb'), '#7292b0', 12);
  p.save();
  p.clip(edge);
  for (let j = 0; j < 370; j++) {
    const x = rnd() * 1160 - 580, y = rnd() * 650 - 325;
    oval(p, x, y, 22 + rnd() * 166, 6 + rnd() * 12, rnd() < .45 ? '#fbffff13' : '#437db609', '', 0, -.21 + rnd() * .16);
  }
  for (let j = 0; j < 480; j++) {
    const x = rnd() * 1100 - 550, y = rnd() * 632 - 316, d = rnd() * 90 + 10;
    path(p, `M${x} ${y}q${d * .45} ${(rnd() - .6) * 16} ${d} ${(rnd() - .8) * 38}`, '', rnd() < .37 ? '#548bb41f' : '#ffffff55', rnd() * 1.7 + .3);
  }
  for (let j = 0; j < 600; j++) {
    const x = rnd() * 1100 - 550, y = rnd() * 620 - 310;
    oval(p, x, y, 1 + rnd() * 6, .6 + rnd() * 1.4, rnd() < .5 ? '#f7fcff66' : '#6da0bc2e');
  }
  for (let j = 0; j < 200; j++) {
    oval(p, (rnd() - .5) * 1100, Math.sign(rnd() - .5) * (301 - rnd() ** 2 * 25), rnd() * 54, rnd() * 13, '#e2f6ff42');
    oval(p, Math.sign(rnd() - .5) * (547 - rnd() ** 2 * 34), (rnd() - .5) * 620, rnd() * 24, rnd() * 54, '#e2f6ff42');
  }
  path(p, edge, '', '#f4fcff88', 6);
  dial(p);
  p.restore();
  for (const d of [-1, 1]) {
    for (let i = 0; i < 80; i++) {
      const x = rnd() * 1100 - 550, y = d * (312 + Math.sin(i) * 4);
      oval(p, x, y, rnd() * 39 + 7, 5 + rnd() * 8, '#ccdeef');
      oval(p, x, y - 4, rnd() * 29 + 7, 4 + rnd() * 7, '#e6f3fc');
      const yy = rnd() * 616 - 308, xx = d * (560 + rnd() * 10);
      oval(p, xx, yy, 11 + rnd() * 19, rnd() * 26 + 5, '#d9e9f4');
    }
  }
}
export function landscape() {
  const p = paper(1800, 1120, 1.5);
  p.translate(900, 560);
  rink(p);
  for (let i = 0; i < 24; i++)locally(p, -828 + i * 72, -410, 0, 1.2, () => pineTree(p, i, false));
  for (let i = 0; i < 7; i++)locally(p, (i - 3) * 212, -319 - (i % 2) * 14, 0, 1, () => house(p, i + 1));
  for (let i = 0; i < 8; i++)locally(p, (i - 3.5) * 211, -305, -.04, .73 + i % 3 * .08, () => pineTree(p, i + 2, i % 2 === 0));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++)locally(p, side * (745 + i % 2 * 28), -235 + i * 106, 0, 1.06, () => house(p, i + (side > 0 ? 1 : 2)));
    for (let i = 0; i < 10; i++) {
      const y = i * 78 - 282;
      locally(p, side * (602 + 18 * (i % 3)), y, side * .036, .9 + (i % 4) * .09, () => pineTree(p, i + 22, i % 3 === 1));
    }
    for (let i = 0; i < 3; i++)locally(p, side * 557, i * 237 - 168, 0, .96, () => lantern(p));
    for (let i = 0; i < 3; i++)locally(p, side * (214 * i + 40), -305, 0, .94, () => lantern(p));
  }
  for (let i = 0; i < 18; i++) {
    locally(p, (i - 8.5) * 85, 447 + i % 3 * 16, 0, .76 + i % 3 * .09, () => pineTree(p, i + 117, i % 4 === 0));
  }
  for (let i = 0; i < 10; i++) {
    const x = (i - 5) * 134;
    garland(p, x, 321, 134, 24, 13);
    locally(p, x, 345, 0, .46, () => lantern(p));
  }
  for (let i = 0; i < 14; i++) {
    locally(p, (i - 6.5) * 112, 558, 0, 1.03 + i % 2 * .16, () => pineTree(p, i + 66, i % 3 === 1));
  }
  grain(p, 13);
  return p.canvas;
}
export function wreath(p: Pen) {
  const rnd = noise(23);
  for (let j = 0; j < 42; j++) {
    p.rotate(Math.PI / 21);
    const hue = j % 2 ? '#0d5548' : '#2c8060';
    for (const side of [-1, 1]) {
      path(p, `M-9 -39 L${-8 + 12 * rnd()} ${-40 + side * 10} L7 -39Z`, hue, '#133a38', .8);
    }
    if (j % 5 === 0) {
      bauble(p, -1, -42, 3.65, '#b82536');
      bauble(p, 3, -39, 3.95, '#ec4b36');
    }
    if (j % 3 === 1) oval(p, 0, -42, 1.5, 1.5, cream);
  }
}

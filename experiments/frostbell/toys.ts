import { BRASS, GOLD, INK, LIGHT, MINT, NAVY, RED, SNOW, TAU, type Craft, type Paint } from './craft.ts';
import { DESIGNS, type Kind } from './catalog.ts';

export function present(c: Craft, body: Paint, tie: Paint, size = 1.7) {
  c.at(0, 0, 0, size, 0, () => {
    c.box(body, 0, .225, 0, .94, .45, .94);
    c.box(INK, 0, .428, 0, .95, .036, .95);
    c.box(body, 0, .493, 0, 1, .106, 1);
    c.box(tie, 0, .278, 0, .155, .556, 1.01);
    c.box(tie, 0, .274, 0, 1.01, .556, .155);
    for (const s of [-1, 1]) {
      c.hoop(tie, s * .114, .614, 0, .095, .031, [.62, .2, 0], 8);
      c.box(tie, s * .206, .562, -.113, .288, .026, .09, [0, s * .54, 0]);
    }
    c.orb(tie, 0, .606, 0, .082);
  });
}

export function fir(c: Craft, decorated: boolean) {
  c.drum(BRASS, 0, .42, 0, .14, .105, .84);
  const levels = decorated ? 4 : 3;
  for (let i = 0; i < levels; i++) {
    const radius = .85 - i * .153;
    const y = .84 + i * .53;
    const green = i % 2 ? '#149678' : '#08665d';
    c.drum(green, 0, y, 0, radius, 0, 1.28, 9, [0, i * .48, 0]);
    c.drum(SNOW, 0, y + .163, 0, radius * .856, 0, 1.12, 9, [0, i * .48, 0]);
    if (!decorated) continue;
    const n = 11 - i;
    for (let j = 0; j < n; j++) {
      const a = j * TAU / n;
      const shade = [RED, GOLD, '#a14ae6', '#60eeff'][(i + j) % 4]!;
      const h = y - .428 + Math.cos(a * 4) * .072;
      const ring = radius * .875;
      c.orb(shade, Math.sin(a) * ring, h, Math.cos(a) * ring, .082, .097, .082, [0, 0, 0], 6);
    }
    c.hoop(GOLD, 0, y - .29, 0, radius * .795, .025, [.5 * Math.PI + .101, 0, .162], 15);
  }
  if (decorated) {
    c.star(GOLD, 0, 3.334, 0, .431);
    c.star(LIGHT, 0, 3.334, 0, .282, [0, Math.PI / 2, 0]);
  }
}

function candy(c: Craft) {
  for (let i = 0; i < 9; i++) c.drum(i % 2 ? RED : SNOW, -.163, .075 + i * .126, 0, .144, .144, .127);
  for (let i = 0; i < 9; i++) {
    const a = i * Math.PI / 8;
    c.drum(i % 2 ? SNOW : RED, .126 - Math.cos(a) * .289, 1.132 + Math.sin(a) * .289,
      0, .148, .148, .15, 8, [0, 0, -a]);
  }
  for (const s of [-1, 1]) c.orb(MINT, -.163 + s * .123, .671, .131, .158, .129, .054, [0, 0, s * .27]);
  c.orb(GOLD, -.163, .671, .186, .071);
}

function frost(c: Craft) {
  for (let i = 0; i < 3; i++) {
    const r = .658 - i * .116;
    const y = .299 + i * .377;
    c.drum(i % 2 ? '#0d8d8b' : '#136268', 0, y, 0, r, 0, .831, 9);
    c.drum('#ddffff', 0, y + .097, 0, r * .834, 0, .744, 9);
    for (let j = 0; j < 6; j++) {
      const a = TAU * j / 6;
      c.gem('#5bdaff', Math.sin(a) * r * .92, y - .335, Math.cos(a) * r * .92, .054, .121, .054);
    }
  }
  c.gem('#62daff', 0, 1.5, 0, .174, .261, .174);
}

function prism(c: Craft) {
  c.drum(NAVY, 0, .173, 0, .53, .346, .307, 6);
  c.drum(GOLD, 0, .332, 0, .403, .394, .073, 6);
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5;
    c.at(0, 0, 0, 1, a, () => c.gem('#5279ef', .366, .543, 0, .211, .47, .19, [0, 0, -.492]));
  }
  c.gem('#80f4ff', 0, 1.009, 0, .378, .784, .378);
  c.hoop(GOLD, 0, .927, 0, .46, .041, [1.85, 0, -.44]);
}

function stove(c: Craft) {
  c.box('#ba4826', 0, .467, 0, 1.021, .885, .837);
  c.box('#6e2b46', 0, .377, .441, .697, .587, .079);
  for (let i = -1; i <= 1; i++) c.gem(i ? GOLD : '#ff6616', i * .155, .328, .483, .131, i ? .217 : .324, .085);
  c.box(BRASS, 0, .886, 0, 1.158, .15, .993);
  c.box(SNOW, 0, .975, 0, 1.116, .092, .964);
  c.drum('#833529', .216, 1.209, -.121, .234, .198, .49, 7);
  c.drum(INK, .216, 1.464, -.121, .245, .24, .138, 7);
  c.gem(GOLD, .216, 1.64, -.121, .137, .282, .139);
  c.star(GOLD, -.32, 1.07, .289, .165);
}

function candle(c: Craft) {
  c.drum(BRASS, 0, .131, 0, .492, .628, .222, 12);
  c.hoop(GOLD, 0, .216, 0, .56, .051);
  c.drum('#fff5b2', 0, .646, 0, .279, .279, .96, 12);
  for (const i of [-1, 0, 1]) c.hoop(RED, 0, .622 + .198 * i, 0, .28, .044, [1.801, 0, .276]);
  c.orb('#ff7b15', 0, 1.329, 0, .221, .309, .221);
  c.gem('#fff6a1', .029, 1.49, .01, .222, .385, .226, [0, 0, -.207]);
}

function chime(c: Craft) {
  for (const s of [-1, 1]) {
    c.drum('#563788', s * .515, .64, 0, .122, .107, 1.271, 8);
    c.orb(GOLD, s * .515, 1.28, 0, .134);
    c.box('#9e62d6', s * .316, 1.357, 0, .758, .163, .33, [0, 0, -s * .296]);
    c.box(SNOW, s * .316, 1.447, 0, .762, .066, .357, [0, 0, -s * .296]);
  }
  c.drum(GOLD, 0, .843, 0, .357, .173, .684, 11);
  c.hoop(LIGHT, 0, .543, 0, .368, .05);
  c.orb(BRASS, 0, .454, 0, .109);
  c.star(LIGHT, 0, 1.484, .085, .197);
}

function star(c: Craft) {
  c.drum(NAVY, 0, .24, 0, .524, .231, .478, 8);
  c.drum(GOLD, 0, .493, 0, .224, .316, .141, 8);
  c.hoop(BRASS, 0, 1.043, 0, .585, .041, [.15, -.3, 0]);
  c.hoop(LIGHT, 0, 1.043, 0, .56, .026, [-.75, 1.29, 0]);
  c.star(GOLD, 0, 1.036, 0, .472);
  c.star(LIGHT, 0, 1.036, .085, .235);
}

function carousel(c: Craft) {
  c.drum(RED, 0, .096, 0, .648, .662, .18, 12);
  c.drum('#8a305b', 0, .589, 0, .155, .187, .858, 10);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4;
    c.at(0, 0, 0, 1, a, () => {
      c.drum(GOLD, .421, .616, 0, .038, .039, .907, 6);
      c.orb(i % 2 ? '#58f2d9' : LIGHT, .421, .514, 0, .115, .211, .235, [0, 0, 0], 6);
      c.orb(SNOW, .421, .66, .187, .111, .145, .103, [0, 0, 0], 6);
    });
  }
  c.drum(GOLD, 0, 1.04, 0, .748, .765, .113, 12);
  c.drum('#ed3981', 0, 1.283, 0, .734, .038, .44, 12);
  for (let i = 0; i < 6; i++) c.rod(SNOW, [0, 1.51, 0],
    [.705 * Math.sin(i * TAU / 6), 1.11, .705 * Math.cos(i * TAU / 6)], .042);
  c.orb(GOLD, 0, 1.566, 0, .133);
}

function clock(c: Craft) {
  c.box('#754036', 0, .655, 0, .879, 1.25, .588);
  for (const s of [-1, 1]) {
    c.box('#1d897b', s * .267, 1.346, 0, .733, .176, .914, [0, 0, -s * .6]);
    c.box(SNOW, s * .267, 1.446, 0, .749, .092, .927, [0, 0, -s * .6]);
  }
  c.drum(LIGHT, 0, .882, .32, .306, .306, .098, 12, [Math.PI / 2, 0, 0]);
  c.hoop(GOLD, 0, .882, .37, .296, .031, [0, 0, 0], 12);
  c.rod(NAVY, [0, .882, .387], [.122, 1, .387], .024);
  c.rod(NAVY, [0, .882, .387], [-.186, .939, .387], .02);
  c.box(GOLD, 0, .37, .331, .043, .521, .048);
  c.orb(GOLD, 0, .193, .382, .13);
}

const tops: Record<Kind, (c: Craft) => void> = { cane: candy, fir: frost, prism, stove, candle, chime, star, carousel, clock };

export function base(c: Craft, kind: Kind) {
  const color = DESIGNS[kind].color;
  c.box(NAVY, 0, .073, 0, 1.95, .146, 1.95);
  c.box(color, 0, .166, 0, 1.89, .134, 1.89);
  c.box('#cbf4fa', 0, .246, 0, 1.778, .099, 1.778);
  c.drum(color, 0, .331, 0, .775, .67, .106, 12);
  for (const x of [-.767, .767]) {
    for (const z of [-.767, .767]) c.gem(GOLD, x, .327, z, .09, .147, .09);
  }
}

export function mechanism(c: Craft, kind: Kind) {
  c.at(0, 0, 0, .88, 0, () => tops[kind](c));
}

export function sleigh(c: Craft) {
  c.box('#921741', 0, .36, 0, 1.43, .277, 2.39);
  c.box(RED, 0, .68, -1.044, 1.344, .59, .215);
  c.box(BRASS, 0, .47, .286, 1.174, .156, 1.594);
  for (const s of [-1, 1]) {
    c.box(RED, s * .597, .625, 0, .156, .506, 2.17);
    c.box(GOLD, s * .597, .882, 0, .171, .08, 2.197);
    c.rod(GOLD, [s * .564, .096, -1.324], [s * .564, .096, 1.192], .064);
    c.hoop(GOLD, s * .564, .342, 1.202, .252, .048, [0, Math.PI / 2, 0]);
    for (const z of [-.768, .77]) {
      c.rod(BRASS, [s * .547, .098, z], [s * .547, .397, z], .054);
      c.star(LIGHT, s * .695, .565, z, .162, [0, Math.PI / 2, 0]);
    }
  }
  c.at(-.183, .524, -.698, .45, .066, () => present(c, MINT, RED));
  c.at(.34, .523, -.557, .427, -.19, () => present(c, NAVY, GOLD));
}

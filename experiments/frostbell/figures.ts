import { BRASS, GOLD, INK, LIGHT, MINT, NAVY, RED, SNOW, TAU, type Craft, type Paint } from './craft.ts';
import type { Toy } from './waves.ts';

const cream = '#ffe6b0';
const russet = '#ff7125';
const ocean = '#006f7d';
const brown = '#743135';
const leather = '#422239';
const icing = '#fff8df';
const sides = [-1, 1];

function eyes(c: Craft, y: number, z: number, apart: number, radius: number) {
  for (const s of sides) {
    c.orb(INK, s * apart, y, z, radius, radius * 1.25, radius * .82);
    c.orb(SNOW, s * apart - radius * .27, y + radius * .46, z + radius * .64, radius * .29,
      radius * .37, radius * .32, [0, 0, 0], 5);
  }
}

function jacket(c: Craft, color: Paint, belt: Paint) {
  c.drum(color, 0, .5, 0, .26, .2, .47, 12);
  c.drum(cream, 0, .273, 0, .26, .27, .06, 12);
  c.drum(belt, 0, .45, 0, .259, .24, .098, 12);
  c.box(GOLD, 0, .45, .246, .125, .106, .045);
  c.box(leather, 0, .45, .27, .065, .046, .012);
  for (let i = 0; i < 2; i++) c.orb(GOLD, 0, .57 + i * .084, .222, .028);
}

export function fox(c: Craft) {
  jacket(c, ocean, leather);
  c.orb(russet, 0, 1.02, .025, .365, .318, .315, [0, 0, 0], 13);
  for (const s of sides) {
    c.drum(brown, s * .25, 1.328, .016, .145, .018, .338, 5, [0, .25, -s * .27]);
    c.drum(russet, s * .244, 1.287, .013, .154, .058, .24, 5, [0, .25, -s * .27]);
    c.gem('#ffae93', s * .258, 1.332, .076, .094, .126, .042, [0, 0, -s * .29]);
    c.orb(cream, s * .17, .945, .181, .205, .123, .15, [0, 0, s * .24], 10);
    c.orb(brown, s * .138, 1.146, .308, .073, .015, .018, [0, 0, -s * .19]);
  }
  eyes(c, 1.065, .309, .143, .042);
  c.orb(cream, 0, .949, .294, .154, .113, .149);
  c.orb(INK, 0, .994, .43, .066, .046, .044);
  c.orb(RED, 0, .756, .01, .305, .121, .274, [0, 0, 0], 12);
  c.hoop('#ff6955', 0, .736, 0, .271, .02);
  c.orb(GOLD, 0, .7, .28, .066);
  // A green knitted cap, a drooping point and an ivory bobble.
  c.drum(ocean, 0, 1.343, -.006, .252, .122, .218, 10, [-.32, 0, .14]);
  c.drum(MINT, -.048, 1.456, -.114, .127, .036, .255, 9, [-1.18, 0, .34]);
  c.orb(cream, -.103, 1.47, -.239, .093);
  c.hoop(MINT, 0, 1.252, 0, .231, .047);
  c.star(LIGHT, 0, 1.298, .233, .085);
  // Leather rucksack and the brass clasp visible from behind the player.
  c.box(brown, 0, .528, -.206, .32, .285, .178);
  c.box('#b94c27', 0, .578, -.276, .345, .126, .086);
  c.box(GOLD, 0, .534, -.329, .066, .075, .032);
}

export function tail(c: Craft) {
  c.orb(russet, .092, .044, -.27, .133, .135, .316, [.23, -.36, -.15], 10);
  c.orb(russet, .215, .165, -.478, .16, .178, .224, [.57, -.46, 0], 10);
  c.orb(cream, .31, .29, -.604, .134, .15, .166, [.6, -.48, 0]);
  c.gem(cream, .35, .36, -.69, .116, .12, .135, [.65, -.36, 0]);
}

export function sleeve(c: Craft, wand: boolean) {
  c.drum(ocean, 0, -.113, 0, .082, .088, .27);
  c.drum(SNOW, 0, -.237, 0, .089, .089, .075);
  c.orb(brown, 0, -.313, 0, .08, .094, .094);
  if (wand) {
    c.rod(BRASS, [0, -.4, -.1], [0, -.29, .46], .03);
    c.hoop(GOLD, 0, -.29, .37, .103, .024, [0, 0, 0]);
    c.star(LIGHT, 0, -.29, .51, .157, [Math.PI / 2, 0, 0]);
  }
}

export function scarf(c: Craft) {
  c.box(RED, 0, 0, -.16, .146, .04, .35);
  c.box(cream, 0, 0, -.275, .148, .044, .035);
  c.box(cream, 0, 0, -.32, .148, .044, .016);
}

function cookie(c: Craft) {
  c.orb('#bb612e', 0, .43, 0, .22, .266, .124);
  c.orb('#d7843b', 0, .808, 0, .325, .306, .155, [0, 0, 0], 10);
  c.hoop(icing, 0, .807, .072, .261, .022, [0, 0, 0], 11);
  eyes(c, .853, .144, .119, .035);
  for (const s of sides) {
    c.rod(icing, [0, .692, .15], [s * .082, .735, .152], .014, 5);
    c.orb('#c06229', s * .247, .472, 0, .208, .101, .106, [0, 0, -s * .54], 6);
    c.orb(icing, s * .31, .43, 0, .03, .106, .111, [0, 0, -s * .54], 6);
    c.orb(RED, s * .08, .562, .123, .085, .058, .04, [0, 0, s * .35], 6);
  }
  c.orb(MINT, 0, .414, .126, .041);
  c.orb(RED, 0, .302, .117, .037);
}

function deer(c: Craft) {
  c.orb('#b64c29', 0, .383, -.01, .19, .205, .33);
  c.orb(cream, 0, .49, -.33, .086, .092, .101);
  c.orb('#cd7034', 0, .68, .183, .246, .217, .224, [0, 0, 0], 9);
  c.orb(cream, 0, .626, .339, .165, .124, .111);
  c.orb(RED, 0, .667, .443, .072);
  c.hoop('#258b61', 0, .534, .145, .193, .041);
  c.orb(GOLD, 0, .518, .352, .056);
  eyes(c, .743, .371, .107, .034);
  for (const s of sides) {
    c.orb(brown, .242 * s, .787, .126, .158, .072, .066, [0, 0, s * .5]);
    c.rod(GOLD, [.122 * s, .817, .134], [.244 * s, 1.132, .058], .031);
    c.rod(GOLD, [.182 * s, .947, .091], [.317 * s, 1.032, .087], .032);
    c.rod(GOLD, [.165 * s, .936, .091], [.124 * s, 1.051, .09], .026);
    c.rod(leather, [s * .094, .339, -.212], [s * .148, .11, -.325], .062);
  }
}

function drum(c: Craft) {
  jacket(c, RED, NAVY);
  c.drum('#ffd49a', 0, .898, 0, .224, .23, .381);
  c.drum(NAVY, 0, 1.212, 0, .27, .255, .368);
  c.drum(GOLD, 0, 1.084, 0, .281, .28, .048);
  c.drum(RED, 0, 1.376, 0, .267, .273, .052);
  c.star(GOLD, 0, 1.228, .253, .103);
  c.orb(RED, 0, 1.456, 0, .082);
  eyes(c, .951, .209, .109, .024);
  c.drum('#138db8', 0, .436, .328, .237, .237, .209);
  c.drum(GOLD, 0, .534, .328, .252, .252, .046);
  c.drum(GOLD, 0, .33, .328, .252, .252, .033);
  for (const s of sides) {
    c.orb(INK, s * .076, .843, .221, .105, .045, .044, [0, 0, s * .27]);
    c.rod(RED, [s * .24, .635, 0], [s * .302, .525, .172], .091);
    c.rod(cream, [s * .315, .536, .168], [s * .128, .632, .382], .024);
    c.orb(SNOW, s * .133, .636, .392, .048);
  }
}

function snow(c: Craft) {
  c.orb('#c2ebff', 0, .477, 0, .418, .401, .39, [0, 0, 0], 10);
  c.orb(SNOW, 0, 1.014, 0, .338, .333, .342, [0, 0, 0], 10);
  c.hoop('#875dea', 0, .771, 0, .281, .066);
  c.drum(INK, 0, 1.257, 0, .399, .39, .071);
  c.drum(NAVY, 0, 1.417, 0, .227, .237, .282);
  c.drum('#a67cff', 0, 1.341, 0, .235, .238, .088);
  eyes(c, 1.093, .312, .11, .041);
  c.drum('#ff7518', 0, .981, .397, .08, 0, .21, 7, [Math.PI / 2, 0, 0]);
  for (const s of sides) {
    c.rod(brown, [s * .254, .534, 0], [s * .463, .715, .195], .042);
    c.orb(RED, s * .45, .717, .184, .096, .126, .112);
    c.orb(INK, 0, .42 + s * .121, .385, .04);
  }
}

function bauble(c: Craft) {
  c.orb('#bc268e', 0, .55, 0, .393, .405, .393, [0, 0, 0], 11);
  c.hoop(GOLD, 0, .516, 0, .393, .04);
  c.hoop(LIGHT, 0, .38, 0, .356, .027);
  c.drum(GOLD, 0, .963, 0, .126, .11, .107);
  c.hoop(GOLD, 0, 1.076, 0, .087, .023, [0, 0, 0]);
  eyes(c, .696, .348, .125, .051);
  for (let i = 0; i < 6; i++) {
    const a = TAU * i / 6;
    c.gem(LIGHT, .35 * Math.sin(a), .341, .35 * Math.cos(a), .046, .094, .046);
  }
}

function santa(c: Craft) {
  c.orb('#d61739', 0, .788, 0, .447, .507, .412, [0, 0, 0], 14);
  c.drum(icing, 0, .383, 0, .391, .418, .102, 16);
  c.drum(INK, 0, .65, 0, .438, .451, .14, 14);
  c.box(GOLD, 0, .655, .439, .21, .137, .041);
  c.box(leather, 0, .655, .468, .116, .071, .025);
  c.orb('#fcad83', 0, 1.52, .01, .39, .403, .389, [0, 0, 0], 14);
  c.orb(icing, 0, 1.197, .243, .405, .39, .273, [0, 0, 0], 12);
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      c.orb(icing, s * (.086 + i * .118), .976 + i * .12, .31, .159, .178, .185);
    }
    c.orb(icing, s * .355, 1.411, .101, .115, .22, .153);
    c.orb('#ed7562', s * .249, 1.433, .286, .098, .071, .061);
    c.orb(SNOW, s * .139, 1.352, .443, .192, .098, .096, [0, 0, -s * .295], 10);
    c.orb(icing, s * .147, 1.652, .36, .112, .031, .036, [0, 0, s * .124]);
    c.hoop(GOLD, s * .148, 1.543, .409, .113, .011, [0, 0, 0]);
  }
  eyes(c, 1.57, .372, .144, .039);
  c.orb('#f57764', 0, 1.46, .427, .097, .091, .101);
  c.drum('#ea183f', 0, 1.956, 0, .412, .169, .449, 12, [-.24, 0, -.12]);
  c.drum(RED, .174, 2.141, -.139, .193, .036, .418, 12, [-1.05, 0, -1.4]);
  c.orb(icing, .369, 2.064, -.157, .138);
  for (let i = 0; i < 14; i++) {
    const a = i * TAU / 14;
    c.orb(icing, Math.sin(a) * .36, 1.773, Math.cos(a) * .36, .119, .094, .109);
  }
  c.orb('#9d1e49', 0, .887, -.339, .402, .43, .259, [0, 0, 0], 11);
  c.orb(GOLD, 0, 1.188, -.457, .14, .121, .113);
}

export function santaArm(c: Craft, bell: boolean) {
  c.drum('#dc1739', 0, -.173, 0, .148, .128, .403, 10);
  c.drum(SNOW, 0, -.332, 0, .153, .156, .118, 10);
  c.orb('#0c695f', 0, -.435, 0, .124, .143, .135);
  if (bell) {
    c.rod(BRASS, [0, -.41, .1], [0, -.388, .367], .049);
    c.drum(GOLD, 0, -.451, .388, .23, .089, .294, 10);
    c.hoop(LIGHT, 0, -.594, .388, .216, .027);
    c.orb(BRASS, 0, -.656, .388, .062);
  }
}

export function boot(c: Craft, kind: Toy | 'fox') {
  const color = kind === 'cookie' ? '#ad5023' : kind === 'snow' ? NAVY : leather;
  const santa = kind === 'santa';
  c.drum(color, 0, -.069, 0, .074, .067, .168, 7);
  c.orb(color, 0, -.152, .046, .092, .08, .131, [0, 0, 0], 7);
  if (kind === 'fox') {
    c.box('#abcbdc', 0, -.226, .039, .029, .048, .272);
    c.orb(LIGHT, 0, -.206, .171, .02, .025, .036);
  } else if (santa) c.drum(GOLD, 0, -.023, 0, .089, .087, .04);
}

export const figures: Record<Toy, (c: Craft) => void> = { cookie, deer, drum, snow, bauble, santa };

export const motions = ['ripple', 'bounce', 'twist'] as const;
export type Motion = typeof motions[number];
export const colorways = ['sorbet', 'pool', 'after-hours'] as const;
export type Colorway = typeof colorways[number];
export interface Settings { text: string; motion: Motion; energy: number; tempo: number; colorway: Colorway }
export const initial: Settings = { text: 'MAKE WAVES', motion: 'ripple', energy: 65, tempo: 50, colorway: 'sorbet' };
export const palettes = {
  sorbet: { name: 'Sorbet', background: '#f6d9de', floor: '#edbdcd', ink: '#4b244d', colors: ['#f55a3c', '#8035d0', '#fcae2b', '#236dce', '#dd3672'] },
  pool: { name: 'Pool party', background: '#bfeadf', floor: '#99d4cb', ink: '#164d51', colors: ['#076f9b', '#ff653d', '#e2a310', '#9e3cab', '#139b78'] },
  'after-hours': { name: 'After hours', background: '#242c54', floor: '#313e6a', ink: '#edf3ff', colors: ['#ff7c71', '#f8ca4f', '#89d7dc', '#b69bf0', '#f2a5ce'] },
} as const;

// An original compact block alphabet. The masks are also the production geometry source.
const alphabet: Record<string, string> = {
  A: '01110/11011/11011/11111/11011/11011/11011', B: '11110/11011/11011/11110/11011/11011/11110',
  C: '01111/11000/11000/11000/11000/11000/01111', D: '11110/11011/11011/11011/11011/11011/11110',
  E: '11111/11000/11000/11110/11000/11000/11111', F: '11111/11000/11000/11110/11000/11000/11000',
  G: '01111/11000/11000/11011/11011/11011/01110', H: '11011/11011/11011/11111/11011/11011/11011',
  I: '11111/00100/00100/00100/00100/00100/11111', J: '00111/00011/00011/00011/11011/11011/01110',
  K: '11011/11011/11110/11100/11110/11011/11011', L: '11000/11000/11000/11000/11000/11000/11111',
  M: '10001/11011/11111/10101/10001/10001/10001', N: '10001/11001/11101/11111/10111/10011/10001',
  O: '01110/11011/11011/11011/11011/11011/01110', P: '11110/11011/11011/11110/11000/11000/11000',
  Q: '01110/11011/11011/11011/11011/11110/01101', R: '11110/11011/11011/11110/11110/11011/11011',
  S: '01111/11000/11000/01110/00011/00011/11110', T: '11111/00100/00100/00100/00100/00100/00100',
  U: '11011/11011/11011/11011/11011/11011/01110', V: '11011/11011/11011/11011/11011/01110/00100',
  W: '10001/10001/10001/10101/10101/11111/11011', X: '11011/11011/01110/00100/01110/11011/11011',
  Y: '11011/11011/01110/00100/00100/00100/00100', Z: '11111/00011/00110/00100/01100/11000/11111',
  '0': '01110/11011/11011/11011/11011/11011/01110', '1': '00100/01100/00100/00100/00100/00100/01110',
  '2': '01110/11011/00011/00110/01100/11000/11111', '3': '11110/00011/00011/01110/00011/00011/11110',
  '4': '11011/11011/11011/11111/00011/00011/00011', '5': '11111/11000/11000/11110/00011/00011/11110',
  '6': '01110/11000/11000/11110/11011/11011/01110', '7': '11111/00011/00011/00110/00100/01100/01100',
  '8': '01110/11011/11011/01110/11011/11011/01110', '9': '01110/11011/11011/01111/00011/00011/01110',
  '!': '00100/00100/00100/00100/00100/00000/00100', '?': '01110/11011/00011/00110/00100/00000/00100',
  '&': '01100/11010/11010/01100/11011/11010/01101', '.': '00000/00000/00000/00000/00000/00100/00100',
  '-': '00000/00000/00000/11111/00000/00000/00000', ',': '00000/00000/00000/00000/00000/00100/01100',
};
export const supportedCharacters = Object.keys(alphabet).join('');
export function normalizePhrase(input: string): { text: string; error: string | null } {
  const text = input.toUpperCase().trim().replace(/\s+/g, ' ');
  if (!text) return { text, error: 'Give the sculpture a few letters.' };
  if (text.length > 18) return { text, error: 'Keep it to 18 characters, including spaces.' };
  if ([...text].some((letter) => letter !== ' ' && !alphabet[letter])) {
    return { text, error: 'Use A–Z, numbers, spaces, or ! ? & . , -' };
  }
  return { text, error: null };
}
export function glyphMask(letter: string): string[] { return alphabet[letter]?.split('/') ?? []; }
export type Point = readonly [number, number];
export function glyphContours(letter: string): Point[][] {
  const mask = glyphMask(letter);
  const edges: { from: Point; to: Point }[] = [];
  function filled(x: number, y: number) { return mask[6 - y]?.[x] === '1'; }
  for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) {
    if (!filled(x, y)) continue;
    if (!filled(x, y - 1)) edges.push({ from: [x, y], to: [x + 1, y] });
    if (!filled(x + 1, y)) edges.push({ from: [x + 1, y], to: [x + 1, y + 1] });
    if (!filled(x, y + 1)) edges.push({ from: [x + 1, y + 1], to: [x, y + 1] });
    if (!filled(x - 1, y)) edges.push({ from: [x, y + 1], to: [x, y] });
  }
  const contours: Point[][] = [];
  while (edges.length) {
    const first = edges.shift()!;
    const points: Point[] = [first.from];
    let previous = first.from;
    let cursor = first.to;
    for (let limit = 0; limit < 200; limit++) {
      points.push(cursor);
      if (cursor[0] === first.from[0] && cursor[1] === first.from[1]) break;
      const candidates = edges.flatMap((edge, index) => edge.from[0] === cursor[0] && edge.from[1] === cursor[1] ? [index] : []);
      // At a diagonal contact, turn left to retain separate, non-crossing contours.
      const dx = cursor[0] - previous[0];
      const dy = cursor[1] - previous[1];
      candidates.sort((a, b) => {
        function turn(index: number) {
          const to = edges[index]!.to;
          const nx = to[0] - cursor[0];
          const ny = to[1] - cursor[1];
          return Math.atan2(dx * ny - dy * nx, dx * nx + dy * ny);
        }
        return turn(b) - turn(a);
      });
      const index = candidates[0];
      if (index === undefined) throw new Error('Open glyph contour.');
      const edge = edges.splice(index, 1)[0]!;
      previous = cursor;
      cursor = edge.to;
    }
    contours.push(points);
  }
  return contours;
}
// Remove collinear pixel edges before beveling: fewer triangles and no redundant bevel seams.
export function simplifyContour(points: readonly Point[]): Point[] {
  const ring = points.slice(0, -1);
  const corners = ring.filter((point, index) => {
    const previous = ring[(index + ring.length - 1) % ring.length]!;
    const next = ring[(index + 1) % ring.length]!;
    return (point[0] - previous[0]) * (next[1] - point[1]) !== (point[1] - previous[1]) * (next[0] - point[0]);
  });
  return corners.length ? [...corners, corners[0]!] : [...points];
}
export function signedArea(points: readonly Point[]): number {
  return points.reduce((sum, point, i) => {
    const next = points[(i + 1) % points.length]!;
    return sum + point[0] * next[1] - point[1] * next[0];
  }, 0) / 2;
}
export interface Glyph { character: string; x: number; y: number; row: number; index: number }
export interface Layout { glyphs: Glyph[]; width: number; height: number; lines: string[] }
export function layoutPhrase(text: string): Layout {
  const valid = normalizePhrase(text);
  if (valid.error) throw new Error(valid.error);
  let lines = [valid.text];
  if (valid.text.length > 8) {
    const spaces = [...valid.text].flatMap((char, i) => char === ' ' && i > 0 && i < valid.text.length - 1 ? [i] : []);
    const split = spaces.sort((a, b) => Math.abs(a - valid.text.length / 2) - Math.abs(b - valid.text.length / 2))[0];
    if (split !== undefined && split <= 10 && valid.text.length - split - 1 <= 10) lines = [valid.text.slice(0, split), valid.text.slice(split + 1)];
    else lines = [valid.text.slice(0, Math.ceil(valid.text.length / 2)), valid.text.slice(Math.ceil(valid.text.length / 2))];
  }
  const glyphs: Glyph[] = [];
  for (let row = 0; row < lines.length; row++) {
    const line = lines[row]!;
    for (let column = 0; column < line.length; column++) {
      const character = line[column]!;
      if (character !== ' ') glyphs.push({ character, x: (column - (line.length - 1) / 2) * 1.08, y: (lines.length - row - 1) * 2.04, row, index: glyphs.length });
    }
  }
  return { glyphs, width: Math.max(...lines.map((line) => line.length)) * 1.08, height: lines.length * 2.04, lines };
}
export function wavePhase(glyph: Glyph, time: number, tempo: number): number {
  return time * (0.5 + Math.min(100, Math.max(0, tempo)) / 100 * 1.9) + glyph.index * .5;
}
export function springPulse(glyph: Glyph, source: Glyph, elapsed: number): number {
  const delay = Math.hypot(glyph.x - source.x, (glyph.y - source.y) * .6) * .07;
  const local = elapsed - delay;
  return local >= 0 && local < 2 ? Math.sin(local * 15) * Math.exp(-local * 3) * .42 : 0;
}
export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number; scaleY: number }
export function pose(glyph: Glyph, time: number, settings: Settings): Pose {
  const energy = Math.min(100, Math.max(0, settings.energy)) / 100;
  const phase = wavePhase(glyph, time, settings.tempo);
  const wave = Math.sin(phase);
  const base: Pose = { x: glyph.x, y: glyph.y, z: 0, rx: 0, ry: 0, rz: 0, scaleY: 1 };
  if (energy === 0) return base;
  if (settings.motion === 'ripple') {
    base.y += wave * energy * .53;
    base.z = Math.cos(phase) * energy * .27;
    base.rz = Math.cos(phase) * energy * .15;
    base.rx = wave * energy * .15;
  } else if (settings.motion === 'bounce') {
    const jump = (1 - Math.cos(phase)) / 2;
    base.y += jump * energy * .9;
    base.scaleY = 1 + Math.cos(phase) * energy * -.1;
    base.rz = wave * energy * .12;
  } else {
    base.ry = wave * energy * .65;
    base.z = wave * energy * .52;
    base.rz = Math.cos(phase) * energy * .2;
    base.y += Math.cos(phase) * energy * .2;
  }
  return base;
}
export function advanceTime(time: number, delta: number, playing: boolean, visible: boolean): number {
  return time + (playing && visible && Number.isFinite(delta) ? Math.max(0, Math.min(delta, .05)) : 0);
}
export function exportName(text: string): string {
  return `type-tide-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'print'}.png`;
}

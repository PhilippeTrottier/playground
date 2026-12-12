import { adjacent, cascade, rare, refill, spell, squares, Stream, y } from './board.ts';

export const depths = 10;
export const casts = 13;
export const maxTools = 5;
export const names = ['Sunlit Shoal', 'Shell Beach', 'Ribbon Reef', 'Blue Arch', 'Turtle Cove',
  'Kelp Forest', 'Jade Lagoon', 'Wreck Bay', 'Moon Garden', 'Pearl Palace'];

export const bonuses = [
  'Finish on a pearl', 'Use a corner tile', 'Above and below row 3',
  'Use a letter twice', 'Trace 5+ tiles', 'Start and end on vowels',
  'Use two diagonal steps', 'Collect two pearls', 'Avoid diagonal steps',
] as const;

export type Route = { bonus: number; goal: number; pearls: number; deep: boolean; flow: number };
export type Move = { kind: 'word'; path: number[] } | { kind: 'swap'; a: number; b: number }
  | { kind: 'stir' } | { kind: 'next'; deep: boolean } | { kind: 'retry' };
export type Phase = 'playing' | 'choice' | 'lost' | 'won';
export interface Dive {
  seed: number;
  rng: number;
  reef: number;
  phase: Phase;
  route: Route;
  letters: string;
  pearls: number[];
  star: number;
  tools: number;
  points: number;
  score: number;
  words: string[];
  longest: string;
  retries: number;
  log: Move[];
}
export type Dictionary = ReadonlySet<string>;
export function route(seed: number, reef: number, deep: boolean): Route {
  const rng = new Stream(seed);
  const order = rng.mix([1, 2, 3, 4, 5, 6, 7, 8]);
  const bonus = reef === 0 ? 0 : order[(reef - 1 + (deep ? 4 : 0)) % order.length]!;
  const flow = reef === 0 ? 0 : (rng.roll(4) + reef + (deep ? 2 : 0)) % 4;
  return {
    bonus, deep, flow,
    goal: 37 + reef * 3 + (deep ? 10 : 0),
    pearls: 4 + Math.floor(reef / 3) + (deep ? 1 : 0),
  };
}

function enter(seed: number, reef: number, deep: boolean, tools: number) {
  const r = route(seed, reef, deep);
  const rng = new Stream((seed ^ Math.imul(reef + 1, 0x9e3779b9) ^ (deep ? 0xabcd : 0)) >>> 0);
  const letters = refill(rng, '', cascade(squares, r.flow), []);
  const places = rng.mix(squares.filter(i => i !== 12));
  // A twin site holds two pearls and needs a second word through the square.
  const pairs = Math.floor(reef / 3);
  const pearls = [...places.slice(0, r.pearls), ...places.slice(0, pairs)];
  return {
    rng: rng.seed, reef, letters, pearls, route: r, points: 0, star: 12, words: [] as string[],
    phase: 'playing' as const, tools: Math.min(maxTools, tools),
  };
}
export function start(seed: number): Dive {
  return { seed, ...enter(seed, 0, false, 3), score: 0, retries: 0, longest: '', log: [] };
}

export function reward(s: Dive, path: number[]) {
  const word = spell(s.letters, path);
  const pearls = path.filter(i => s.pearls.includes(i)).length;
  const diagonals = path.slice(1).filter((b, i) => [4, 6].includes(Math.abs(b - path[i]!))).length;
  const end = path.at(-1)!;
  const special = [
    s.pearls.includes(end),
    path.some(i => [0, 4, 20, 24].includes(i)),
    path.some(i => y(i) < 2) && path.some(i => y(i) > 2),
    new Set(word).size < word.length,
    path.length >= 5,
    /^[aeiou].*[aeiou]$/.test(word),
    diagonals >= 2,
    pearls >= 2,
    diagonals === 0,
  ][s.route.bonus];
  const length = path.length;
  const base = length < 4 ? 2 : length === 4 ? 4 : 7 + (length - 5) * 4;
  const star = path[0] === s.star;
  const gems = path.filter(i => rare.includes(s.letters.charAt(i))).length;
  return { word, pearls, special, star, gems, total: base + (special ? 2 : 0) + (star ? 2 : 0) + 2 * gems };
}

export function problem(s: Dive, path: number[], words: Dictionary) {
  if (path.length < 3) return 'Use at least 3 tiles';
  if (path.some((i, j) => !squares.includes(i) || (j > 0 && !adjacent(path[j - 1]!, i)))) return 'Connect neighboring tiles';
  if (new Set(path).size < path.length) return 'Each tile can be used once';
  const word = spell(s.letters, path);
  if (s.words.includes(word)) return 'Already played on this reef';
  if (!words.has(word)) return 'Outside the word list';
  return '';
}

export function current(s: Dive) {
  return (s.route.flow + (s.reef >= 5 ? s.words.length : 0)) % 4;
}

export function retryScore(s: Dive) {
  return Math.max(0, s.score - s.points - 25);
}

export function canSwitch(s: Dive) {
  return s.phase === 'playing' && s.log.at(-1)?.kind === 'next';
}

// Scouting replaces only an untouched opening. The saved voyage still
// contains exactly one route choice, even after switching back and forth.
export function switchRoute(s: Dive): Dive {
  if (!canSwitch(s)) return s;
  const deep = !s.route.deep;
  return {
    ...s, ...enter(s.seed, s.reef, deep, s.tools),
    log: [...s.log.slice(0, -1), { kind: 'next', deep }],
  };
}

export function opening(s: Dive, deep: boolean) {
  return enter(s.seed, s.reef + 1, deep, s.tools + 1);
}

export function play(s: Dive, move: Move, words: Dictionary): Dive {
  const log = [...s.log, move];
  if (move.kind === 'next' && s.phase === 'choice' && typeof move.deep === 'boolean') {
    return { ...s, log, ...opening(s, move.deep) };
  }
  if (move.kind === 'retry' && s.phase === 'lost') {
    return {
      ...s, log, ...enter(s.seed, s.reef, s.route.deep, 3),
      retries: s.retries + 1, score: retryScore(s),
    };
  }
  if (s.phase !== 'playing') return s;
  const rng = new Stream(s.rng);
  if (move.kind === 'word' && !problem(s, move.path, words)) {
    const { path } = move;
    const result = reward(s, path);
    const used = [...s.words, result.word];
    const points = s.points + result.total;
    const pearls = [...s.pearls];
    for (const i of path) if (pearls.includes(i)) pearls.splice(pearls.indexOf(i), 1);
    const done = !pearls.length && points >= s.route.goal;
    const phase = done ? s.reef === depths - 1 ? 'won' : 'choice' : used.length === casts ? 'lost' : 'playing';
    const prize = done ? (casts - used.length) * 3 + (s.route.deep ? 25 : 0) : 0;
    const letters = refill(rng, s.letters, cascade(path, current(s)), used);
    return {
      ...s, log, phase, letters, pearls, points, words: used, rng: rng.seed,
      star: path.at(-1)!, score: s.score + result.total + prize,
      longest: result.word.length > s.longest.length ? result.word : s.longest,
    };
  }
  if (s.tools > 0 && move.kind === 'swap' && squares.includes(move.a) && squares.includes(move.b)
    && s.letters[move.a] !== s.letters[move.b]) {
    const swapped = [...s.letters];
    [swapped[move.a], swapped[move.b]] = [swapped[move.b]!, swapped[move.a]!];
    return { ...s, log, letters: swapped.join(''), tools: s.tools - 1 };
  }
  if (s.tools > 0 && move.kind === 'stir') {
    const letters = refill(rng, '', cascade(squares, s.route.flow), s.words);
    return { ...s, log, letters, rng: rng.seed, tools: s.tools - 1 };
  }
  return s;
}

export function restore(json: string, dictionary: Dictionary) {
  const data = JSON.parse(json) as { version: number; seed: number; log: Move[]; muted: boolean; record?: number };
  if (data.version !== 1 || data.seed >>> 0 !== data.seed || !Array.isArray(data.log) ||
    data.log.length > 3000 || typeof data.muted !== 'boolean') throw Error('Invalid dive');
  let s = start(data.seed);
  for (const move of data.log) {
    const next = play(s, move, dictionary);
    if (s === next) throw Error('Invalid move');
    s = next;
  }
  const record = data.record && Number.isSafeInteger(data.record) && data.record > 0 ? data.record : 0;
  return { dive: s, muted: data.muted, record };
}

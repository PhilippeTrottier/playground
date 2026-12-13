import { adjacent, spell, squares, traceWord } from './board.ts';

export const duration = 90_000;
export type Dictionary = ReadonlySet<string>;
export interface Round {
  letters: string;
  words: string[];
  remaining: number;
  since: number | null;
}

export function start(letters: string, now: number): Round {
  return { letters, words: [], remaining: duration, since: now };
}

const values = Object.fromEntries(
  ['aeilnorstu', 'dg', 'bcmp', 'fhvwy', 'k', '', '', 'jx', '', 'qz']
    .flatMap((group, i) => [...group].map(a => [a, i + 1] as const)),
);
export const value = (a: string) => values[a]!;
export const bonus = (word: string) => 2 * Math.max(0, word.length - 3);
export const points = (word: string) => [...word].reduce((sum, a) => sum + value(a), bonus(word));
export const score = (round: Round) => round.words.reduce((sum, w) => sum + points(w), 0);

// The monotonic clock is authoritative even if the timeout rendering
// the next second has been delayed. A paused round has no running clock.
export function tick(round: Round, now: number): Round {
  if (round.since === null || now <= round.since) return round;
  const remaining = Math.max(0, round.remaining - (now - round.since));
  return { ...round, remaining, since: remaining ? now : null };
}

export function pause(round: Round, now: number): Round {
  return { ...tick(round, now), since: null };
}

export function resume(round: Round, now: number): Round {
  return round.since === null && round.remaining ? { ...round, since: now } : round;
}

export function problem(round: Round, path: number[], dictionary: Dictionary) {
  if (!round.remaining) return 'Time’s up';
  if (round.since === null) return 'Round paused';
  if (path.length < 3) return 'Use at least 3 letters';
  if (path.some((i, j) => !squares.includes(i) || (j > 0 && !adjacent(path[j - 1]!, i)))) return 'Connect neighboring tiles';
  if (new Set(path).size < path.length) return 'Use each tile once';
  const word = spell(round.letters, path);
  if (round.words.includes(word)) return 'Already found';
  if (!dictionary.has(word)) return 'Not on the noun or verb list';
  return '';
}

export function submit(round: Round, path: number[], dictionary: Dictionary, now: number) {
  const next = tick(round, now);
  const error = problem(next, path, dictionary);
  const word = spell(round.letters, path);
  return { round: error ? next : { ...next, words: [...next.words, word] }, error, word };
}

export interface Save {
  version: 2;
  round: Round | null;
  muted: boolean;
  best: number;
  most: number;
}

export function restore(raw: string, dictionary: Dictionary): Save {
  const data = JSON.parse(raw) as Save;
  if (data.version !== 2 || typeof data.muted !== 'boolean' ||
      ![data.best, data.most].every(n => Number.isSafeInteger(n) && n >= 0)) throw Error('Invalid records');
  const r = data.round;
  if (!r) return { ...data, round: null };
  if (typeof r.letters !== 'string' || !/^[a-z]{25}$/.test(r.letters) ||
      !Number.isFinite(r.remaining) || r.remaining < 0 || r.remaining > duration ||
      !Array.isArray(r.words) || r.words.length > 1000 || r.words.length !== new Set(r.words).size ||
      r.words.some(w => !dictionary.has(w) || !traceWord(r.letters, w))) throw Error('Invalid round');
  return { ...data, round: { ...r, since: null } };
}

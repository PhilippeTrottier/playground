import { combinations, makePuzzle, runProblem } from './core.ts';
import type { Puzzle } from './core.ts';

export type Difficulty = 'gentle' | 'steady' | 'tricky';
export interface LogicReport {
  solved: boolean;
  squares: number;
  openingSingles: number;
  placementWaves: number;
  crossingRounds: number;
  crossingEliminations: number;
  maxChoices: number;
}
export interface GeneratedPage {
  puzzle: Puzzle;
  difficulty: Difficulty;
  seed: number;
  attempts: number;
  logic: LogicReport;
}

const ALL = 0b1111111110;
const digits = (mask: number) => Array.from({ length: 9 }, (_, i) => i + 1).filter((digit) => mask & (1 << digit));
const single = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const counts = Array.from({ length: 1024 }, (_, mask) => { let count = 0; while (mask) { mask &= mask - 1; count++; } return count; });
const bitCount = (mask: number) => counts[mask]!;
const permutationCache = new Map<string, readonly (readonly number[])[]>();

/** Ordered assignments are generated from clue sums, never answer digits. */
function assignments(length: number, target: number): readonly (readonly number[])[] {
  const key = `${length}/${target}`;
  const cached = permutationCache.get(key);
  if (cached) return cached;
  const result: number[][] = [];
  function permute(left: readonly number[], prefix: number[]) {
    if (!left.length) { result.push(prefix); return; }
    left.forEach((digit, index) => permute(left.filter((_, i) => i !== index), [...prefix, digit]));
  }
  combinations(length, target).forEach((combination) => permute(combination, []));
  permutationCache.set(key, result);
  return result;
}

function initialDomains(puzzle: Puzzle): number[] {
  return puzzle.solution.map((digit) => digit ? ALL : 0);
}

function basicPass(puzzle: Puzzle, domains: readonly number[]): number[] {
  const next = [...domains];
  for (const run of puzzle.runs) {
    const used = run.cells.filter((cell) => single(domains[cell]!)).map((cell) => digits(domains[cell]!)[0]!);
    if (new Set(used).size !== used.length) return next.map(() => 0);
    const usedMask = used.reduce((mask, digit) => mask | (1 << digit), 0);
    const possible = combinations(run.cells.length, run.target).filter((combination) => used.every((digit) => combination.includes(digit)));
    const union = possible.flat().reduce((mask, digit) => mask | (1 << digit), 0);
    for (const cell of run.cells) next[cell] = next[cell]! & (single(domains[cell]!) ? union : union & ~usedMask);
  }
  return next;
}

/** Restrict each position to assignments compatible with both crossing runs. */
function crossingPass(puzzle: Puzzle, domains: readonly number[]): number[] {
  const next = [...domains];
  for (const run of puzzle.runs) {
    const supports = run.cells.map(() => 0);
    for (const assignment of assignments(run.cells.length, run.target)) {
      if (!run.cells.every((cell, index) => domains[cell]! & (1 << assignment[index]!))) continue;
      assignment.forEach((digit, index) => { supports[index] = supports[index]! | (1 << digit); });
    }
    run.cells.forEach((cell, index) => { next[cell] = next[cell]! & supports[index]!; });
  }
  return next;
}

function viable(puzzle: Puzzle, domains: readonly number[]) {
  return puzzle.solution.every((digit, cell) => !digit || domains[cell]);
}
function finished(puzzle: Puzzle, domains: readonly number[]) {
  if (!puzzle.solution.every((digit, cell) => !digit || single(domains[cell]!))) return false;
  const values = domains.map((mask) => single(mask) ? digits(mask)[0]! : 0);
  return puzzle.runs.every((run) => !runProblem(run, values));
}
function changed(before: readonly number[], after: readonly number[]) {
  return before.some((mask, index) => mask !== after[index]);
}

/** A deliberately limited grader: sum combinations, singles, then positional crossing support.
 * It never guesses; a stalled or contradictory page is rejected by the generator.
 */
export function analyzeLogic(puzzle: Puzzle): LogicReport {
  let domains = initialDomains(puzzle);
  const report: LogicReport = { solved: false, squares: puzzle.solution.filter(Boolean).length, openingSingles: 0, placementWaves: 0, crossingRounds: 0, crossingEliminations: 0, maxChoices: 0 };
  let first = true;
  for (let round = 0; round < 100; round++) {
    let next = basicPass(puzzle, domains);
    if (!viable(puzzle, next)) return report;
    const newlyPlaced = next.filter((mask, cell) => single(mask) && !single(domains[cell]!)).length;
    if (first) {
      report.openingSingles = newlyPlaced;
      report.maxChoices = Math.max(...next.map(bitCount));
      first = false;
    }
    if (newlyPlaced) report.placementWaves++;
    if (changed(domains, next)) { domains = next; continue; }
    if (finished(puzzle, domains)) { report.solved = true; return report; }
    next = crossingPass(puzzle, domains);
    if (!viable(puzzle, next)) return report;
    if (!changed(domains, next)) return report;
    report.crossingRounds++;
    report.crossingEliminations += domains.reduce((count, mask, cell) => count + bitCount(mask) - bitCount(next[cell]!), 0);
    if (next.some((mask, cell) => single(mask) && !single(domains[cell]!))) report.placementWaves++;
    domains = next;
  }
  return report;
}

/** Bounded exact search using clue-only positional constraints. 3 means the node budget was exhausted. */
export function countSolutions(puzzle: Puzzle, limit = 2, budget = 20_000): number {
  let count = 0;
  let nodes = 0;
  function search(start: number[]) {
    if (count >= limit || nodes++ >= budget) return;
    let domains = start;
    for (;;) {
      const next = crossingPass(puzzle, domains);
      if (!viable(puzzle, next)) return;
      if (!changed(domains, next)) break;
      domains = next;
    }
    if (finished(puzzle, domains)) { count++; return; }
    let cell = -1;
    let size = 10;
    domains.forEach((mask, index) => {
      const choices = bitCount(mask);
      if (choices > 1 && choices < size) { cell = index; size = choices; }
    });
    if (cell < 0) return;
    for (const digit of digits(domains[cell]!)) {
      const next = [...domains];
      next[cell] = 1 << digit;
      search(next);
      if (count >= limit || nodes >= budget) return;
    }
  }
  search(initialDomains(puzzle));
  return nodes >= budget ? 3 : count;
}

/** Every shape has two runs per square, connected crossings, and no singleton runs. */
const shapes = [
  ['111', '111', '111'],
  ['1111', '1111', '1100', '1100'],
  ['1100', '1111', '1111', '0011'],
  ['11000', '11110', '01111', '00011'],
  ['11100', '11111', '00111', '11111', '11100'],
  ['110000', '111100', '011110', '001111', '000011'],
  ['111000', '111100', '011110', '001111', '000111'],
  ['110000', '111100', '011110', '001111', '000111', '000011'],
  ['01110', '11111', '11011', '11111', '01110'],
  ['111100', '111100', '001111', '001111'],
  ['11100', '11100', '11111', '00111', '00111'],
  ['01100', '11110', '11111', '01111', '00110'],
] as const;

function randomSource(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let n = state;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

export function candidate(seed: number, index: number, difficulty?: Difficulty): Puzzle {
  const random = randomSource((seed + Math.imul(index, 0x9e3779b9)) >>> 0);
  const pool = shapes.filter((shape) => { const size = shape.join('').replaceAll('0', '').length; return difficulty === 'gentle' ? size <= 16 : difficulty === 'tricky' ? size >= 16 : size <= 21; });
  const shape = pool[Math.floor(random() * pool.length)]!;
  let mask = shape.map((row) => [...row].map(Number));
  if (random() < .5) mask.reverse();
  if (random() < .5) mask = mask.map((row) => row.toReversed());
  if (random() < .5) mask = mask[0]!.map((_, x) => mask.map((row) => row[x]!));
  const empty = makePuzzle('', '', mask);
  const rows = mask.map((row) => row.map(() => 0));
  const byCell = empty.solution.map((_, cell) => empty.runs.filter((run) => run.cells.includes(cell)));
  const values = [...empty.solution].map(() => 0);
  for (const cell of shuffle(empty.solution.flatMap((digit, cell) => digit ? [cell] : []), random)) {
    const banned = new Set(byCell[cell]!.flatMap((run) => run.cells.map((index) => values[index]!)));
    const choices = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !banned.has(digit));
    const digit = choices[Math.floor(random() ** 5 * choices.length)]!;
    values[cell] = digit;
    rows[Math.floor(cell / empty.width) - 1]![cell % empty.width - 1] = digit;
  }
  if (random() < .5) rows.forEach((row) => row.forEach((digit, x) => { if (digit) row[x] = 10 - digit; }));
  return makePuzzle(`Page ${(seed >>> 0).toString(36).toUpperCase()}`, '', rows);
}

export function meetsDifficulty(report: LogicReport, difficulty: Difficulty): boolean {
  if (!report.solved || report.openingSingles > Math.ceil(report.squares * .35)) return false;
  if (difficulty === 'gentle') return report.squares <= 16 && report.crossingRounds === 0 && report.placementWaves >= 3;
  if (difficulty === 'steady') return report.squares >= 12 && report.squares <= 21 && report.crossingRounds >= 1 && report.crossingRounds <= 2 && report.crossingEliminations >= 4;
  return report.squares >= 16 && report.crossingRounds >= 3 && report.crossingEliminations >= 16 && report.openingSingles <= 2;
}

export function generatePage(seed: number, difficulty: Difficulty, maxAttempts = 30_000): GeneratedPage {
  for (let index = 0; index < maxAttempts; index++) {
    const puzzle = candidate(seed, index, difficulty);
    const logic = analyzeLogic(puzzle);
    if (!meetsDifficulty(logic, difficulty)) continue;
    if (countSolutions(puzzle) !== 1) continue;
    return { puzzle: { ...puzzle, mood: difficulty }, difficulty, seed: seed >>> 0, attempts: index + 1, logic };
  }
  throw new Error('No page passed the logical screen. Try a different seed.');
}

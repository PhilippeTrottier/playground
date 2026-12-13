import { combinations, makePuzzle, runProblem } from './core.ts';
import type { Puzzle } from './core.ts';

export type PageSize = 'pocket' | 'large';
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
  size: PageSize;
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

const combinationMasks = new Map<number, number[]>();
function basicPass(puzzle: Puzzle, domains: readonly number[]): number[] {
  const next = [...domains];
  for (const run of puzzle.runs) {
    let used = 0;
    for (const cell of run.cells) {
      const mask = domains[cell]!;
      if (!single(mask)) continue;
      if (used & mask) return next.fill(0);
      used |= mask;
    }
    const key = run.cells.length * 100 + run.target;
    let options = combinationMasks.get(key);
    if (!options) {
      options = combinations(run.cells.length, run.target).map((digits) => digits.reduce((mask, d) => mask | (1 << d), 0));
      combinationMasks.set(key, options);
    }
    let union = 0;
    for (const option of options) if ((option & used) === used) union |= option;
    for (const cell of run.cells) next[cell] = next[cell]! & (single(domains[cell]!) ? union : union & ~used);
  }
  return next;
}

/** Restrict each position to assignments compatible with both crossing runs. */
function crossingPass(puzzle: Puzzle, domains: readonly number[]): number[] {
  const next = [...domains];
  for (const run of puzzle.runs) {
    const supports = run.cells.map(() => 0);
    for (const assignment of assignments(run.cells.length, run.target)) {
      let index = 0;
      while (index < run.cells.length && (domains[run.cells[index]!]! & (1 << assignment[index]!))) index++;
      if (index < run.cells.length) continue;
      for (let i = 0; i < assignment.length; i++) supports[i] = supports[i]! | (1 << assignment[i]!);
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
  return grade(puzzle, Infinity).report;
}

function grade(puzzle: Puzzle, maxRounds: number) {
  let domains = initialDomains(puzzle);
  const report: LogicReport = { solved: false, squares: puzzle.solution.filter(Boolean).length, openingSingles: 0, placementWaves: 0, crossingRounds: 0, crossingEliminations: 0, maxChoices: 0 };
  let first = true;
  for (let round = 0; round < 100; round++) {
    let next = basicPass(puzzle, domains);
    if (!viable(puzzle, next)) return { report, domains };
    const newlyPlaced = next.filter((mask, cell) => single(mask) && !single(domains[cell]!)).length;
    if (first) {
      report.openingSingles = newlyPlaced;
      report.maxChoices = Math.max(...next.map(bitCount));
      first = false;
    }
    if (newlyPlaced) report.placementWaves++;
    if (changed(domains, next)) { domains = next; continue; }
    if (finished(puzzle, domains)) { report.solved = true; return { report, domains }; }
    if (report.crossingRounds >= maxRounds) return { report, domains };
    next = crossingPass(puzzle, domains);
    if (!viable(puzzle, next)) return { report, domains };
    if (!changed(domains, next)) return { report, domains };
    report.crossingRounds++;
    report.crossingEliminations += domains.reduce((count, mask, cell) => count + bitCount(mask) - bitCount(next[cell]!), 0);
    if (next.some((mask, cell) => single(mask) && !single(domains[cell]!))) report.placementWaves++;
    domains = next;
  }
  return { report, domains };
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

function orient(shape: readonly string[], random: () => number) {
  let mask = shape.map((row) => [...row].map(Number));
  if (random() < .5) mask.reverse();
  if (random() < .5) mask = mask.map((row) => row.toReversed());
  if (random() < .5) mask = mask[0]!.map((_, x) => mask.map((row) => row[x]!));
  return mask;
}

export function candidate(seed: number, index: number, difficulty?: Difficulty): Puzzle {
  const random = randomSource((seed + Math.imul(index, 0x9e3779b9)) >>> 0);
  const pool = shapes.filter((shape) => { const size = shape.join('').replaceAll('0', '').length; return difficulty === 'gentle' ? size <= 16 : difficulty === 'tricky' ? size >= 16 : size <= 21; });
  const shape = pool[Math.floor(random() * pool.length)]!;
  const mask = orient(shape, random);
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

export function meetsDifficulty(report: LogicReport, difficulty: Difficulty, size: PageSize = 'pocket'): boolean {
  if (!report.solved || report.openingSingles > Math.ceil(report.squares * .35)) return false;
  if (size === 'large' && report.squares < 40) return false;
  if (difficulty === 'gentle') return (size === 'large' || report.squares <= 16) && report.crossingRounds === 0 && report.placementWaves >= 3;
  if (difficulty === 'steady') return report.squares >= 12 && (size === 'large' || report.squares <= 21) && report.crossingRounds >= 1 && report.crossingRounds <= 2 && report.crossingEliminations >= 4;
  return report.squares >= 16 && report.crossingRounds >= 3 && report.crossingEliminations >= 16 && report.openingSingles <= 2;
}

export function generatePage(seed: number, difficulty: Difficulty, maxAttempts = 30_000, size: PageSize = 'pocket'): GeneratedPage {
  if (size === 'large') return generateLarge(seed, difficulty, maxAttempts);
  for (let index = 0; index < maxAttempts; index++) {
    const puzzle = candidate(seed, index, difficulty);
    const logic = analyzeLogic(puzzle);
    if (!meetsDifficulty(logic, difficulty)) continue;
    if (countSolutions(puzzle) !== 1) continue;
    return { puzzle: { ...puzzle, mood: difficulty }, difficulty, size, seed: seed >>> 0, attempts: index + 1, logic };
  }
  throw new Error('No page passed the logical screen. Try a different seed.');
}

// Each row describes the playable cells inside the clue border.
// Runs of length 2–5 keep the positional pass small enough for interactive generation.
const largeShapes = [
  '01101111 01101111 00111100 11011110 11000011 11110111 00111110 00111000',
  '01111011 01111011 11110111 11011100 11101110 00110110 01111011 01111011',
  '11110111 11110111 00011110 00111000 01100011 11110111 11011100 11001100',
  '11001111 11001111 11110110 00111011 11001111 11011100 11110000 01110000',
  '11110111 11110111 00011100 01111000 01100011 11110111 11011100 11001100',
  '01110011 11110011 11000011 01101111 00111100 01110111 11101111 11001100',
  '01100111 11101111 11001100 01110111 00111011 01101110 11110110 11110000',
  '11101111 11101111 00111000 00111011 01110111 11011100 11101100 11100000',
  '11011110 11011110 11000011 11101111 00111100 01110111 01100011 01100011',
  '11011100 11011100 11110111 00110011 01111011 11101100 11000110 11000110',
  '11101110 11101110 11011011 01110011 00110111 11101100 11101100 11001100',
  '11101111 11101111 00111011 00011011 00111100 11110110 11100111 11000011',
];

/** Full random fills rarely solve on a dense grid. Improve one crossing at a time,
 * allowing occasional setbacks and trying another layout if the search stalls. */
function generateLarge(seed: number, difficulty: Difficulty, maxAttempts: number): GeneratedPage {
  const random = randomSource(seed);
  const maxRounds = difficulty === 'gentle' ? 0 : difficulty === 'steady' ? 2 : Infinity;
  const batch = 500;
  for (let start = 0; start < maxAttempts; start += batch) {
    const shape = largeShapes[Math.floor(random() * largeShapes.length)]!;
    const mask = orient(shape.split(' '), random);
    const grid = makePuzzle(`Page ${(seed >>> 0).toString(36).toUpperCase()}`, difficulty, mask);
    const cells = grid.solution.flatMap((digit, cell) => digit ? [cell] : []);
    const neighbors = grid.solution.map((_, cell) => grid.runs.filter((run) => run.cells.includes(cell)).flatMap((run) => run.cells));
    const values = grid.solution.map(() => 0);
    const complement = random() < .5;
    function change(cell: number) {
      // Include the cell itself to exclude its current digit on subsequent edits.
      const banned = neighbors[cell]!.reduce((used, c) => used | (1 << values[c]!), 0);
      const choices = digits(ALL & ~banned);
      if (!choices.length) return;
      const index = Math.floor(random() ** 3 * choices.length);
      values[cell] = choices[complement ? choices.length - 1 - index : index]!;
    }
    shuffle(cells, random).forEach(change);
    let score = -Infinity;
    for (let i = start; i < Math.min(start + batch, maxAttempts); i++) {
      const cell = cells[Math.floor(random() * cells.length)]!;
      const previous = values[cell]!;
      change(cell);
      const runs = grid.runs.map((run) => ({ ...run, target: run.cells.reduce((total, c) => total + values[c]!, 0) }));
      const puzzle = { ...grid, solution: values, runs };
      const { report: logic, domains } = grade(puzzle, maxRounds);
      if (meetsDifficulty(logic, difficulty, 'large') && countSolutions(puzzle) === 1) {
        return { puzzle, difficulty, size: 'large', seed: seed >>> 0, attempts: i + 1, logic };
      }
      // Reward resolved squares more than partial eliminations. Tricky pages
      // must still start with at most two singles, even on the larger grid.
      const progress = cells.reduce((sum, c) => sum + (single(domains[c]!) ? 15 : 9 - bitCount(domains[c]!)), 0);
      const quality = progress - (difficulty === 'tricky' ? Math.max(0, logic.openingSingles - 2) * 16 : 0);
      if (quality >= score || random() < .01) score = quality;
      else values[cell] = previous;
    }
  }
  throw new Error('No page passed the logical screen. Try a different seed.');
}

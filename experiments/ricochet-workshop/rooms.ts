import { LAUNCH, MAX_ANGLE, MIN_ANGLE, traceShot } from './core.ts';
import type { Bumper, Room, Target } from './core.ts';

export const difficulties = ['casual', 'standard', 'expert'] as const;
export type Difficulty = typeof difficulties[number];
export const difficultyNames: Record<Difficulty, string> = { casual: 'Casual', standard: 'Standard', expert: 'Expert' };
export interface Challenge { seed: number; difficulty: Difficulty }
export const DEFAULT_CHALLENGE: Challenge = { seed: 1049, difficulty: 'casual' };

export function parseChallenge(search: string): Challenge {
  const query = new URLSearchParams(search);
  const seedText = query.get('seed') ?? '';
  const seed = /^\d{1,9}$/.test(seedText) && Number(seedText) > 0 ? Number(seedText) : DEFAULT_CHALLENGE.seed;
  const value = query.get('level');
  const difficulty = difficulties.find((item) => item === value) ?? DEFAULT_CHALLENGE.difficulty;
  return { seed, difficulty };
}

function randomSource(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let word = Math.imul(value ^ value >>> 15, 1 | value);
    word ^= word + Math.imul(word ^ word >>> 7, 61 | word);
    return ((word ^ word >>> 14) >>> 0) / 4294967296;
  };
}

export interface Coverage { mask: number; angle: number; count: number; widestRun: number }
export interface RoomQuality {
  minimumShots: number;
  patterns: Coverage[];
  targetWindows: number[];
  pairSolutions: number;
  robustPairs: number;
  strandedChains: number;
  bestChain: number;
  randomWin: number;
  solution: number[];
}

/** Exhaustive player-visible quarter-degree coverage, also used in generation tests. */
export function evaluateRoom(room: Room): RoomQuality {
  const full = (1 << room.targets.length) - 1;
  const patterns = new Map<number, Coverage>();
  const targetWindows = room.targets.map(() => 0);
  let bestChain = 0;
  let lastMask = -1;
  let run = 0;
  for (let angle = MIN_ANGLE; angle <= MAX_ANGLE; angle += 0.25) {
    const shot = traceShot(room, angle);
    const mask = shot.hits.reduce((value, id) => value | 1 << room.targets.findIndex((target) => target.id === id), 0);
    const previous = patterns.get(mask);
    run = mask === lastMask ? run + 1 : 1;
    lastMask = mask;
    patterns.set(mask, { mask, angle: previous?.angle ?? angle, count: (previous?.count ?? 0) + 1, widestRun: Math.max(previous?.widestRun ?? 0, run) });
    bestChain = Math.max(bestChain, shot.hits.length);
    room.targets.forEach((_, index) => { if (mask & 1 << index) targetWindows[index]!++; });
  }
  const options = [...patterns.values()];
  const paths = new Map<number, number[]>([[0, []]]);
  let probability = new Map<number, number>([[0, 1]]);
  for (let shot = 1; shot <= room.shots; shot++) {
    const nextProbability = new Map<number, number>();
    for (const [collected, chance] of probability) {
      for (const option of options) {
        const mask = collected | option.mask;
        nextProbability.set(mask, (nextProbability.get(mask) ?? 0) + chance * option.count / 601);
      }
    }
    probability = nextProbability;
    for (const [mask, path] of [...paths]) {
      if (path.length >= shot) continue;
      for (const option of options) {
        const combined = mask | option.mask;
        if (!paths.has(combined)) paths.set(combined, [...path, option.angle]);
      }
    }
  }
  let pairSolutions = 0;
  let robustPairs = 0;
  const bits = (mask: number): number => mask.toString(2).replaceAll('0', '').length;
  const strandedChains = options.filter((option) => bits(option.mask) >= 2 && option.widestRun >= 3 && !options.some((other) => (option.mask | other.mask) === full)).length;
  for (const left of options) for (const right of options) if ((left.mask | right.mask) === full) {
    pairSolutions += left.count * right.count;
    if (left.widestRun >= 3 && right.widestRun >= 3) robustPairs++;
  }
  const solution = paths.get(full) ?? [];
  return {
    minimumShots: paths.has(full) ? solution.length : Infinity,
    patterns: options,
    targetWindows,
    pairSolutions,
    robustPairs,
    strandedChains,
    bestChain,
    randomWin: probability.get(full) ?? 0,
    solution,
  };
}

const arrangements: readonly { name: string; bumpers: readonly Bumper[] }[] = [
  { name: 'Open banks', bumpers: [] },
  { name: 'Big orbit', bumpers: [{ x: 300, y: 280, r: 52 }] },
  { name: 'Split lane', bumpers: [{ x: 195, y: 270, r: 40 }, { x: 410, y: 310, r: 38 }] },
  { name: 'Slalom', bumpers: [{ x: 210, y: 180, r: 36 }, { x: 390, y: 355, r: 46 }] },
  { name: 'Triangle', bumpers: [{ x: 180, y: 225, r: 35 }, { x: 410, y: 200, r: 35 }, { x: 310, y: 385, r: 35 }] },
  { name: 'Side spin', bumpers: [{ x: 150, y: 320, r: 49 }, { x: 420, y: 270, r: 58 }] },
];

function candidate(random: () => number, family: number, difficulty: Difficulty): Room {
  const shape = arrangements[family]!;
  const bumpers = shape.bumpers.map((bumper) => ({ x: Math.round(bumper.x + (random() - 0.5) * 65), y: Math.round(bumper.y + (random() - 0.5) * 65), r: Math.round(bumper.r + (random() - 0.5) * 12) }));
  const targets: Target[] = [];
  const count = difficulty === 'casual' ? 4 : difficulty === 'standard' ? 5 : 6;
  for (let attempt = 0; targets.length < count && attempt < 150; attempt++) {
    const target = { id: String(targets.length), x: Math.round(80 + random() * 440), y: Math.round(80 + random() * 400) };
    if (Math.hypot(target.x - LAUNCH.x, target.y - LAUNCH.y) < 115) continue;
    if (targets.some((other) => Math.hypot(target.x - other.x, target.y - other.y) < 100)) continue;
    if (bumpers.some((bumper) => Math.hypot(target.x - bumper.x, target.y - bumper.y) < bumper.r + 47)) continue;
    targets.push(target);
  }
  return { name: shape.name, note: '', targets, bumpers, shots: difficulty === 'casual' ? 3 : 2 };
}

export function acceptableRoom(room: Room, quality: RoomQuality, difficulty: Difficulty): boolean {
  const count = difficulty === 'casual' ? 4 : difficulty === 'standard' ? 5 : 6;
  if (room.targets.length !== count || quality.minimumShots !== 2) return false;
  const xs = room.targets.map((target) => target.x);
  const ys = room.targets.map((target) => target.y);
  if (Math.max(...xs) - Math.min(...xs) < 240 || Math.max(...ys) - Math.min(...ys) < 220) return false;
  if (difficulty === 'expert' && [xs.filter((x) => x < 300).length, xs.filter((x) => x >= 300).length, ys.filter((y) => y < 280).length, ys.filter((y) => y >= 280).length].some((value) => value < 2)) return false;
  if (quality.targetWindows.some((width) => width < 28)) return false;
  if (quality.robustPairs < 2) return false;
  if (quality.patterns.length < (difficulty === 'expert' ? 25 : 12)) return false;
  if (quality.bestChain < Math.ceil(count / 2) || quality.bestChain >= count) return false;
  if (difficulty === 'casual') return quality.randomWin >= 0.08 && quality.randomWin <= 0.32;
  if (difficulty === 'standard') return quality.strandedChains >= 1 && quality.randomWin >= 0.01 && quality.randomWin <= 0.06;
  return quality.strandedChains >= 3 && quality.bestChain <= count - 2 && quality.randomWin >= 0.003 && quality.randomWin <= 0.025;
}

/** Every accepted room needs complementary shots, without showing those shots to the player. */
export function generateRoom(challenge: Challenge): Room {
  const random = randomSource(challenge.seed);
  const family = challenge.seed % arrangements.length;
  for (let attempt = 0; attempt < 240; attempt++) {
    const room = candidate(random, (family + Math.floor(attempt / 40)) % arrangements.length, challenge.difficulty);
    const quality = evaluateRoom(room);
    if (acceptableRoom(room, quality, challenge.difficulty)) return room;
  }
  throw new Error('This room could not be built. Choose a new room.');
}

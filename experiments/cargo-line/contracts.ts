import { act, createGame, simulate } from './core.ts';
import type { Cargo, Direction, Level, Tile } from './core.ts';
import { levels } from './levels.ts';

export interface Quality {
  configurations: number;
  solutions: number;
  essentialJunctions: number;
  peakTraffic: number;
  collisionFailures: number;
  wrongDockFailures: number;
  clearBeats: number;
}
export interface Contract { seed: number; family: string; level: Level; quality: Quality }

export function configurations(level: Level): Record<number, number>[] {
  let result: Record<number, number>[] = [{}];
  level.tiles.forEach((tile, cell) => {
    if (tile?.kind === 'junction') result = result.flatMap((setting) =>
      tile.directions.map((_, index) => ({ ...setting, [cell]: index })));
  });
  return result;
}

export function evaluate(level: Level): Quality {
  const outcomes = configurations(level).map((settings) => simulate(level, settings));
  let game = act(createGame(level, level.solution), { type: 'start' });
  let peakTraffic = 0;
  const visited = new Set<number>();
  while (game.status === 'running') {
    game = act(game, { type: 'tick' });
    peakTraffic = Math.max(peakTraffic, game.parcels.length);
    Object.keys(game.visits).forEach((cell) => visited.add(Number(cell)));
  }
  const essentialJunctions = [...visited].filter((cell) => {
    const tile = level.tiles[cell];
    return tile?.kind === 'junction' && tile.directions.every((_, index) =>
      index === level.solution[cell] || simulate(level, { ...level.solution, [cell]: index }).status !== 'won');
  }).length;
  return {
    configurations: outcomes.length, solutions: outcomes.filter((outcome) => outcome.status === 'won').length,
    essentialJunctions, peakTraffic, clearBeats: game.beat,
    collisionFailures: outcomes.filter((outcome) => /Two parcels|Head-on/.test(outcome.message)).length,
    wrongDockFailures: outcomes.filter((outcome) => /reached dock/.test(outcome.message)).length,
  };
}

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function mesh(twoBays: boolean): Level {
  const rows = ['a<1>3>b', '..^.v..', twoBays ? 'S>0<<<T' : 'S>0<<..', '..v.^..', 'b<2>4>c'];
  const special: Record<string, Tile> = {
    S: { kind: 'source', direction: 'E', label: '1', dispatches: [] },
    T: { kind: 'source', direction: 'W', label: '2', dispatches: [] },
    0: { kind: 'junction', directions: ['N', 'S'], alternating: true, initial: 0 },
    1: { kind: 'junction', directions: ['W', 'E'], alternating: true, initial: 0 },
    2: { kind: 'junction', directions: ['W', 'E'], alternating: true, initial: 0 },
    3: { kind: 'junction', directions: ['E', 'S'], alternating: false, initial: 0 },
    4: { kind: 'junction', directions: ['E', 'N'], alternating: false, initial: 0 },
  };
  const directions: Record<string, Direction> = { '>': 'E', '<': 'W', '^': 'N', v: 'S' };
  return {
    name: 'Return lanes', instruction: '', insight: '', width: 7, height: 5, solution: {}, maxBeats: 90,
    tiles: rows.join('').split('').map((character) => special[character]
      ?? (directions[character] ? { kind: 'belt', direction: directions[character] }
        : 'abc'.includes(character) ? { kind: 'dock', cargo: character.toUpperCase() as Cargo } : null)),
  };
}

function reflect(level: Level, horizontal: boolean, vertical: boolean): Level {
  function cellAt(cell: number): number {
    const x = cell % level.width;
    const y = Math.floor(cell / level.width);
    return (vertical ? level.height - 1 - y : y) * level.width + (horizontal ? level.width - 1 - x : x);
  }
  function directionAt(direction: Direction): Direction {
    if (horizontal && (direction === 'E' || direction === 'W')) return direction === 'E' ? 'W' : 'E';
    if (vertical && (direction === 'N' || direction === 'S')) return direction === 'N' ? 'S' : 'N';
    return direction;
  }
  const tiles: (Tile | null)[] = Array.from({ length: level.tiles.length }, () => null);
  const solution: Record<number, number> = {};
  level.tiles.forEach((tile, cell) => {
    tiles[cellAt(cell)] = !tile ? null : tile.kind === 'belt' || tile.kind === 'source'
      ? { ...tile, direction: directionAt(tile.direction) }
      : tile.kind === 'junction' ? { ...tile, directions: tile.directions.map(directionAt) } : tile;
    if (level.solution[cell] !== undefined) solution[cellAt(cell)] = level.solution[cell]!;
  });
  return { ...level, tiles, solution };
}

/** Build a dispatch with the exact production movement/collision rules, then assign its cargo from arrivals. */
function candidate(base: Level, roll: () => number): Level | null {
  const pick = (length: number) => Math.floor(roll() * length);
  const labels: Cargo[] = ['A', 'B', 'C'];
  for (let index = labels.length - 1; index > 0; index--) {
    const other = pick(index + 1);
    [labels[index], labels[other]] = [labels[other]!, labels[index]!];
  }
  const solution: Record<number, number> = {};
  const desiredDocks = new Map<number, Cargo>();
  const count = 6 + pick(5);
  const spacing = 2 + pick(5);
  let sourceIndex = 0;
  const tiles = base.tiles.map((tile, cell): Tile | null => {
    if (!tile) return null;
    if (tile.kind === 'junction') {
      solution[cell] = pick(tile.directions.length);
      return { ...tile, alternating: tile.alternating || roll() < .22, initial: pick(tile.directions.length) };
    }
    if (tile.kind === 'dock') {
      desiredDocks.set(cell, labels[(['A', 'B', 'C'] as const).indexOf(tile.cargo)]!);
      return { ...tile, cargo: 'A' };
    }
    if (tile.kind === 'source') {
      const offset = sourceIndex++ === 0 ? 1 : 1 + pick(7);
      let beat = offset;
      return { ...tile, dispatches: Array.from({ length: sourceIndex === 1 ? count : 3 + pick(3) }, (_, index) => {
        if (index) beat += spacing + (roll() < .3 ? pick(3) : 0);
        return { beat, cargo: 'A' };
      }) };
    }
    return tile;
  });
  const provisional = { ...base, tiles, solution, maxBeats: 100 };
  let game = act(createGame(provisional, solution), { type: 'start' });
  const cargoByParcel = new Map<string, Cargo>();
  while (game.status === 'running') {
    game = act(game, { type: 'tick' });
    for (const parcel of game.transports) {
      if (parcel.outcome === 'deliver') cargoByParcel.set(parcel.id, desiredDocks.get(parcel.cell)!);
    }
  }
  if (game.status !== 'won') return null;
  const result: Level = {
    ...provisional,
    tiles: tiles.map((tile, cell) => tile?.kind === 'dock' ? { ...tile, cargo: desiredDocks.get(cell)! }
      : tile?.kind === 'source' ? { ...tile, dispatches: tile.dispatches.map((dispatch, index) =>
        ({ ...dispatch, cargo: cargoByParcel.get(`${cell}-${index}`)! })) } : tile),
  };
  const cargoKinds = new Set(result.tiles.flatMap((tile) => tile?.kind === 'source' ? tile.dispatches.map((item) => item.cargo) : []));
  if (cargoKinds.size < 2 || simulate(result, {}).status === 'won') return null;
  return reflect(result, roll() < .5, roll() < .5);
}

/** Rejection sampling is bounded; candidates must pass route relevance, traffic and solution-density gates. */
export function generateContract(seed: number): Contract {
  const safeSeed = Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff ? seed : 1;
  const roll = random(safeSeed);
  const families = [
    { name: 'Return lanes', level: mesh(false) },
    { name: 'Two-way depot', level: mesh(true) },
    { name: 'Priority merge', level: levels[5]! },
    { name: 'Three-way sort', level: levels[3]! },
  ];
  const family = families[safeSeed % families.length]!;
  for (let attempt = 0; attempt < 600; attempt++) {
    const level = candidate(family.level, roll);
    if (!level) continue;
    const quality = evaluate(level);
    if (quality.essentialJunctions < 4 || quality.solutions === 0
      || quality.solutions / quality.configurations > .125 || quality.peakTraffic < 3
      || quality.wrongDockFailures < 2 || quality.clearBeats > 64
      || ((family.name === 'Two-way depot' || family.name === 'Priority merge') && quality.collisionFailures < 2)) continue;
    return {
      seed: safeSeed, family: family.name, quality,
      level: { ...level, name: family.name, instruction: 'Set the junctions. Match every parcel to its dock without a collision.', insight: '' },
    };
  }
  throw new Error(`No evaluated contract found for seed ${safeSeed}.`);
}

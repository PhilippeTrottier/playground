import type { Cargo, Direction, Dispatch, Level, Tile } from './core.ts';

const fixed: Record<string, Direction> = { '^': 'N', '>': 'E', v: 'S', '<': 'W' };
function queue(cargo: string, beats: readonly number[]): readonly Dispatch[] {
  return beats.map((beat, index) => ({ beat, cargo: cargo[index % cargo.length] as Cargo }));
}
function bay(label: string, cargo: string, beats: readonly number[]): Tile {
  return { kind: 'source', direction: 'E', label, dispatches: queue(cargo, beats) };
}
function junction(directions: readonly Direction[], alternating = false): Tile {
  return { kind: 'junction', directions, alternating, initial: 0 };
}
function level(
  name: string, instruction: string, insight: string, rows: readonly string[],
  special: Readonly<Record<string, Tile>>, solution: Readonly<Record<string, number>>,
): Level {
  const width = rows[0]!.length;
  if (rows.some((row) => row.length !== width)) throw new Error(`Uneven board: ${name}`);
  const settings: Record<number, number> = {};
  const tiles = rows.join('').split('').map((character, cell): Tile | null => {
    const direction = fixed[character];
    if (direction) return { kind: 'belt', direction };
    if (character === '.') return null;
    if (character === '#') return { kind: 'wall' };
    if ('abc'.includes(character)) return { kind: 'dock', cargo: character.toUpperCase() as Cargo };
    if (solution[character] !== undefined) settings[cell] = solution[character];
    const tile = special[character];
    if (!tile) throw new Error(`Unknown tile ${character}: ${name}`);
    return tile;
  });
  return { name, instruction, insight, width, height: rows.length, tiles, solution: settings, maxBeats: 64 };
}

export const levels: readonly Level[] = [
  level('First delivery', 'Turn the amber junctions. Send every A parcel to dock A.',
    'A junction points to its next cell. The dark belts stay fixed.', [
      '.......',
      '..>>1>a',
      '..^.v..',
      'S>0>>>b',
      '.......',
    ], { S: bay('1', 'A', [1, 4, 7, 10]), 0: junction(['E', 'N']), 1: junction(['S', 'E']) }, { 0: 1, 1: 1 }),
  level('Taking turns', 'Striped switches alternate after each parcel. Choose which way goes first.',
    'The large arrow is next. The small arrow follows it; then they swap.', [
      '.......',
      '..>>1>a',
      'S>0.#..',
      '..>>2>b',
      '.......',
    ], {
      S: bay('1', 'AB', [1, 4, 7, 10, 13, 16]),
      0: junction(['S', 'N'], true), 1: junction(['S', 'E']), 2: junction(['N', 'E']),
    }, { 0: 1, 1: 1, 2: 1 }),
  level('Merge window', 'Two bays, one dock. Keep the merge clear by choosing the shorter route.',
    'Parcels move one cell per beat. A detour changes when they reach a merge.', [
      '..>>v..',
      'S>0v<..',
      '...>1>a',
      'T>>^...',
      '.......',
    ], {
      S: bay('1', 'A', [1, 9, 17]), T: bay('2', 'A', [5, 13, 21]),
      0: junction(['N', 'E']), 1: junction(['N', 'E']),
    }, { 0: 1, 1: 1 }),
  level('Three addresses', 'Split the B parcels away, then alternate the remaining A and C parcels.',
    'Each striped switch has its own memory. It only changes when a parcel leaves it.', [
      'c<1>v..',
      '..^>2>a',
      'S>0.>^.',
      '..>>3>b',
      '.......',
    ], {
      S: bay('1', 'ABCB', [1, 4, 7, 10, 13, 16, 19, 22]),
      0: junction(['S', 'N'], true), 1: junction(['W', 'E'], true),
      2: junction(['N', 'E']), 3: junction(['N', 'E']),
    }, { 0: 1, 1: 1, 2: 1, 3: 1 }),
  level('Double sorting', 'Parcels arrive in pairs. Coordinate three switches and close the return loops.',
    'There is more than one clear route. Docks with the same letter are interchangeable.', [
      'b<1>3>a',
      '..^.v..',
      'S>0<<..',
      '..v.^..',
      'a<2>4>b',
    ], {
      S: bay('1', 'AABB', [1, 4, 7, 10, 13, 16, 19, 22]),
      0: junction(['N', 'S'], true), 1: junction(['W', 'E'], true),
      2: junction(['E', 'W'], true), 3: junction(['S', 'E']), 4: junction(['N', 'E']),
    }, { 0: 0, 1: 1, 2: 1, 3: 1, 4: 1 }),
  level('Priority lane', 'Both bays leave together. Delay one line, then sort the alternating arrivals.',
    'A longer route can prevent a jam. Read the departure beats, then use Step to inspect the merge.', [
      'S>0>v..',
      '..v<<2a',
      '..>1>3.',
      '..^.>4b',
      'T>^....',
    ], {
      S: bay('1', 'A', [1, 9, 17]), T: bay('2', 'B', [1, 9, 17]),
      0: junction(['S', 'E']), 1: junction(['N', 'S', 'E']),
      2: junction(['W', 'E']), 3: junction(['N', 'S'], true), 4: junction(['W', 'E']),
    }, { 0: 1, 1: 2, 2: 1, 3: 1, 4: 1 }),
];

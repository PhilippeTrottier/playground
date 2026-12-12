export const colors = ['#ffc64a', '#55e4ff', '#ff829d'];
// A map is a square of up to eight cells per side. Positions are row-major.
// Each route is deterministic, including the troublesome case of loops in a current.
export const directions = ['up', 'right', 'down', 'left'] as const;
export const names = ['Sun', 'Tide', 'Rose'] as const;
export const markers = 'ABC';
export const owner = (tile: string) => 'abcxyz'.indexOf(tile) % 3;
export const currents = '^>v<';
export interface Board {
  size: number;
  map: string;
  starts: number[];
  flowers: number[];
  cracks: number[];
  pools: number[];
  ordered: boolean;
  relay: boolean;
  phases: boolean;
  all: number;
  paths: number[][];
}
export interface Position {
  moths: number[];
  lit: number;
  broken: number;
  phase: number;
  passed: number;
}

export function readBoard(diagram: string): Board {
  const ordered = diagram.includes('!');
  const relay = diagram.includes('~');
  const map = diagram.replace(/[!~\s/]/g, '');
  const size = Math.sqrt(map.length);
  const starts = Array.from(markers, c => map.indexOf(c)).filter(p => p >= 0);
  const find = (tiles: string) => [...map].flatMap((c, i) => tiles.includes(c) ? [i] : []);
  const flowers = find('abcxyz');
  const pools = find('O');
  const cracks = find('*');
  if (!Number.isInteger(size) || size > 8 || !starts.length || !flowers.length ||
    flowers.length > 6 || cracks.length > 3 || (pools.length !== 0 && pools.length !== 2)) {
    throw Error('Invalid grove');
  }
  const phases = /[+-]/.test(map);
  const paths: number[][] = [];
  for (let cell = 0; cell < map.length; cell++) {
    for (let d = 0; d < 4; d++) {
      let p = cell;
      let dir = d;
      const path: number[] = [];
      // Stop when the ray meets its own tail. A later collision with another
      // moth or a shutter can still make a looping launch legal.
      const seen = new Set<number>();
      for (;;) {
        if (seen.has(4 * p + dir)) {
          path.push(-1);
          break;
        }
        seen.add(4 * p + dir);
        if ((dir === 1 && p % size === size - 1) || (dir === 3 && p % size === 0)) break;
        p += [-size, 1, size, -1][dir]!;
        const tile = map[p];
        if (!tile || tile === '#') break;
        path.push(p);
        if (tile === 'O') {
          p = pools[0] === p ? pools[1]! : pools[0]!;
          path.push(p);
        } else if (currents.includes(tile)) dir = currents.indexOf(tile);
      }
      paths.push(path);
    }
  }
  return { size, map, starts, flowers, cracks, pools, ordered, relay, phases, paths, all: 2 ** flowers.length - 1 };
}

export function start(board: Board): Position {
  return { moths: [...board.starts], lit: 0, broken: 0, phase: 0, passed: 0 };
}

export function shut(tile: string, phase: number) {
  return tile === (phase ? '-' : '+');
}

export function nextFlower(state: Position) {
  // Count consecutive lit bits, reading in page order.
  return Math.log2(state.lit + 1);
}

export function fly(board: Board, state: Position, move: number, trail?: number[]): Position | string {
  const who = move >> 2;
  const source = state.moths[who];
  if (source === undefined || state.lit === board.all) return 'Flight complete.';
  if (state.passed === who+1) return 'Pass the turn to the other moth.';
  let to = source;
  const neighbour = source + [-board.size,1,board.size,-1][move%4]!;
  const wrapped = (move%4 === 1 && source%board.size === board.size-1) || (move%4 === 3 && source%board.size === 0);
  let reason = !wrapped && board.map[neighbour] === '#' ? 'A stone blocks that direction.' : 'The hedge stops you.';
  let crossing = false;
  let broken = state.broken;
  for (const p of board.paths[4 * source + move % 4]!) {
    if (p === -1) return 'Endless current. Try another direction.';
    const tile = board.map[p]!;
    if (state.moths.some((cell, i) => i !== who && cell === p)) {
      reason = 'Another moth is in the way.';
      break;
    }
    if (shut(tile, state.phase)) {
      reason = 'The shutter is closed. Fly elsewhere to open it.';
      break;
    }
    if (tile === '*') {
      const bit = 1 << board.cracks.indexOf(p);
      if (!(broken & bit)) {
        reason = 'Leave space to fly into the shell.';
        if (!crossing) broken |= bit;
        break;
      }
    }
    // Pools and wind cells are transit-only. If their exit is blocked, land
    // immediately before entering the chain instead of covering its symbol.
    trail?.push(p);
    crossing = currents.includes(tile) || tile === 'O';
    if (!crossing) to = p;
  }
  if (to === source) return crossing ? 'No landing beyond that crossing.' : reason;
  if (trail) trail.length = trail.lastIndexOf(to) + 1;
  const moths = state.moths.slice();
  moths[who] = to;
  const flower = board.flowers.indexOf(to);
  let lit = state.lit;
  if ('xyz'.includes(board.map[source]!)) lit &= ~(1 << board.flowers.indexOf(source));
  if (flower >= 0 && (!board.ordered || nextFlower(state) === flower) &&
      owner(board.map[to]!) === who) lit |= 1 << flower;
  return { moths, lit, broken, passed: board.relay ? who+1 : 0, phase: board.phases ? state.phase ^ 1 : 0 };
}

export function key(s: Position) {
  return ((((s.moths[0]! * 64 + (s.moths[1] ?? 0)) * 64 + (s.moths[2] ?? 0)) * 64 + s.lit) * 16
    + s.broken * 2 + s.phase) * 4 + s.passed;
}

export function replay(board: Board, moves: number[]) {
  const states = [start(board)];
  for (const move of moves) {
    if (!Number.isInteger(move) || move < 0 || move >= board.starts.length * 4) return;
    const next = fly(board, states.at(-1)!, move);
    if (typeof next === 'string') return;
    states.push(next);
  }
  return states;
}

export type Point = { x: number; z: number };
export type Gate = 0 | 1 | 2 | 3;
export const SIZE = 23;
export const MID = Math.floor(SIZE / 2);
export const TREE = { x: MID, z: MID };
export const GATES: Gate[] = [0, 1, 2, 3];
export const COMPASS = ['North', 'East', 'South', 'West'] as const;
export const LANES = ['#ff5c6e', '#8e62ff', '#f58726', '#0fba94'] as const;

export function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let n = Math.imul(s ^ (s >>> 15), 1 | s);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], rand: () => number) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const distance2 = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
export const cell = (p: Point) => p.x + p.z * SIZE;
export const same = (a: Point, b: Point) => a.x === b.x && a.z === b.z;
export const center = (p: Point) => ({ x: p.x + .5, z: p.z + .5 });
export const contains = (box: Point, p: Point) =>
  p.x >= box.x && p.x <= box.x + 1 && p.z >= box.z && p.z <= box.z + 1;

export interface Board {
  gates: Point[];
  rocks: Point[];
}
export interface Paths {
  blocked: Uint8Array;
  lanes: Point[][];
}
const steps = [-SIZE, 1, SIZE, -1];
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, z: Math.floor(i / SIZE) }));
const neighbors = cells.map((p, i) => steps.map(d => i + d).filter(n => cells[n] && distance2(p, cells[n]) === 1));

// A single distance field both validates the placement and supplies all four routes.
// Sharing a parent per cell makes merges unambiguous. The same arrows apply at preview and at launch.
export function trace(board: Board, towers: readonly Point[]): Paths | null {
  const blocked = new Uint8Array(SIZE * SIZE);
  for (const boxes of [board.rocks, towers]) {
    for (const p of boxes) {
      if (!Number.isInteger(p.x) || !Number.isInteger(p.z) || p.x < 0 || p.z < 0 ||
        p.x >= SIZE - 1 || p.z >= SIZE - 1) return null;
      const i = cell(p);
      if (blocked[i] || blocked[i + 1] || blocked[i + SIZE] || blocked[i + SIZE + 1]) return null;
      blocked[i] = blocked[i + 1] = blocked[i + SIZE] = blocked[i + SIZE + 1] = 1;
    }
  }
  if (blocked[cell(TREE)]) return null;

  const distance = new Int16Array(SIZE * SIZE);
  const queue = new Int16Array(SIZE * SIZE);
  const parent = new Int16Array(SIZE * SIZE);
  distance[cell(TREE)] = 1;
  queue[0] = cell(TREE);
  let length = 1;
  for (let head = 0; head < length; head++) {
    const i = queue[head]!;
    for (const n of neighbors[i]!) {
      if (!blocked[n] && !distance[n]) {
        queue[length++] = n;
        distance[n] = distance[i]! + 1;
        parent[n] = i;
      }
    }
  }
  const lanes: Point[][] = [];
  for (const gate of board.gates) {
    let i = cell(gate);
    if (!distance[i]) return null;
    const route: Point[] = [gate];

    while (distance[i]! > 1) {
      i = parent[i]!;
      route.push(cells[i]!);
    }
    lanes.push(route);
  }
  return { blocked, lanes };
}

export function makeBoard(seed: number): Board {
  const rand = random(seed ^ 0x31f987);
  const offset = () => MID - 4 + Math.floor(rand() * 9);
  const board: Board = {
    gates: [
      { x: offset(), z: 0 }, { x: SIZE - 1, z: offset() },
      { x: offset(), z: SIZE - 1 }, { x: 0, z: offset() },
    ],
    rocks: [],
  };
  // Small islands of wrapped presents make existing bends to extend or bypass.
  for (let attempt = 0; attempt < 150 && board.rocks.length < 11; attempt++) {
    const rock = { x: 1 + Math.floor(rand() * (SIZE - 3)), z: 1 + Math.floor(rand() * (SIZE - 3)) };
    if (distance2(center(rock), TREE) < 7 || board.rocks.some(p => distance2(rock, p) < 10)) continue;
    if (trace(board, [rock])) board.rocks.push(rock);
  }
  return board;
}

export function canStand(p: Point, blocked: Uint8Array) {
  const radius = .285;
  if (p.x < radius - .5 || p.z < radius - .5 || p.x > SIZE - .5 - radius || p.z > SIZE - .5 - radius) return false;
  for (let z = Math.round(p.z - radius); z <= Math.round(p.z + radius); z++) {
    for (let x = Math.round(p.x - radius); x <= Math.round(p.x + radius); x++) {
      if (blocked[x + z * SIZE] || (x === MID && z === MID)) return false;
    }
  }
  return true;
}

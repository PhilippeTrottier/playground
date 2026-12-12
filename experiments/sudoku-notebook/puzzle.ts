export const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const cells = Array.from({ length: 81 }, (_, i) => i);
export const row = (i: number) => Math.floor(i / 9);
export const col = (i: number) => i % 9;
const box = (i: number) => 3 * Math.floor(i / 27) + Math.floor(col(i) / 3);
const groups = [row, col, box];
export const units = groups.flatMap(group => digits.map(n => cells.filter(i => group(i) === n - 1)));
export const peers = cells.map(i => cells.filter(j => i !== j && groups.some(g => g(i) === g(j))));
export const bit = (n: number) => 1 << n;
const all = 1022;
const single = (m: number) => !!m && !(m & (m - 1));
export const possible = (board: number[], i: number) =>
  peers[i]!.reduce((mask, j) => mask & ~bit(board[j]!), all);

function randomStream(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let x = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
  };
}

function shuffle(items: number[], random: () => number) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// Count up to a limit. Randomizing ties and candidate order builds fresh full grids.
export function search(start: number[], limit = 2, random?: () => number) {
  const grid = [...start];
  const used = Array<number>(27).fill(0);
  const order = random ? shuffle(cells, random) : cells;
  let count = 0;
  let first: number[] = [];

  function toggle(i: number, mask: number) {
    for (const key of [row(i), 9 + col(i), 18 + box(i)]) used[key] = used[key]! ^ mask;
  }
  function choices(i: number) {
    return all & ~(used[row(i)]! | used[9 + col(i)]! | used[18 + box(i)]!);
  }
  function visit() {
    let best = -1;
    let minimum = 10;
    for (const i of order) {
      if (grid[i]) continue;
      const mask = choices(i);
      if (!mask) return;
      let size = 0;
      for (let x = mask; x; x &= x - 1) size++;
      if (size < minimum) {
        best = i;
        minimum = size;
        if (size === 1) break;
      }
    }
    if (best === -1) {
      if (!count++) first = [...grid];
      return;
    }
    const available = choices(best);
    for (const n of random ? shuffle(digits, random) : digits) {
      if (!(available & bit(n))) continue;
      grid[best] = n;
      toggle(best, bit(n));
      visit();
      grid[best] = 0;
      toggle(best, bit(n));
      if (count >= limit) return;
    }
  }
  for (const i of cells) {
    if (!grid[i]) continue;
    if (!(choices(i) & bit(grid[i]))) return { count, first };
    toggle(i, bit(grid[i]));
  }
  visit();
  return { count, first };
}

export type Step = {
  kind: 'single' | 'hidden' | 'lock' | 'pair';
  targets: number[];
  mask: number;
};

export function deduction(masks: number[]): Step | undefined {
  const forced = masks.findIndex(single);
  if (forced !== -1) return { kind: 'single', targets: [forced], mask: masks[forced]! };
  for (const unit of units) {
    let seen = 0;
    let repeated = 0;
    for (const i of unit) {
      repeated |= seen & masks[i]!;
      seen |= masks[i]!;
    }
    const unique = seen & ~repeated;
    if (unique) {
      const mask = unique & -unique;
      return { kind: 'hidden', mask, targets: [unit.find(i => masks[i]! & mask)!] };
    }
  }
  // A digit confined to the intersection of two units is excluded elsewhere in the second.
  for (const [k, unit] of units.entries()) {
    for (const n of digits) {
      const mask = bit(n);
      const places = unit.filter(i => masks[i]! & mask);
      if (places.length < 2 || places.length > 3) continue;
      for (const g of k < 18 ? [2] : [0, 1]) {
        const group = groups[g]!;
        const key = group(places[0]!);
        if (places.every(i => group(i) === key)) {
          const targets = units[g * 9 + key]!.filter(i => !places.includes(i) && (masks[i]! & mask));
          if (targets.length) return { kind: 'lock', targets, mask };
        }
      }
    }
  }
  for (const unit of units) {
    for (const i of unit) {
      const mask = masks[i]!;
      if (!single(mask & (mask - 1))) continue;
      if (unit.some(j => j !== i && masks[j] === mask)) {
        const targets = unit.filter(j => masks[j] !== mask && (masks[j]! & mask));
        if (targets.length) return { kind: 'pair', targets, mask };
      }
    }
  }
}

export function analyze(board: number[]) {
  const masks = cells.map(i => board[i] ? 0 : possible(board, i));
  const steps: Step[] = [];
  while (masks.some(Boolean)) {
    const step = deduction(masks);
    if (!step) return;
    steps.push(step);
    if (step.kind === 'single' || step.kind === 'hidden') {
      const i = step.targets[0]!;
      masks[i] = 0;
      for (const j of peers[i]!) masks[j] = masks[j]! & ~step.mask;
    } else {
      for (const j of step.targets) masks[j] = masks[j]! & ~step.mask;
    }
  }
  return steps;
}

export const levels = ['Gentle', 'Steady', 'Intricate'] as const;
export type Level = typeof levels[number];

export function grade(steps: Step[]) {
  if (steps.some(step => step.kind === 'pair')) return 'Intricate';
  if (steps.some(step => step.kind === 'lock') || steps.filter(s => s.kind === 'hidden').length >= 9) return 'Steady';
  return 'Gentle';
}

export function generate(seed: number, level: Level) {
  const random = randomStream(seed);
  for (let attempt = 0; attempt < 120; attempt++) {
    const board = search(cells.map(() => 0), 1, random).first;
    let clues = 81;
    const target = level === 'Gentle' ? 34 + Math.floor(random() * 4) : 29 + Math.floor(random() * 3);
    for (const i of shuffle(cells, random)) {
      const prev = board[i]!;
      board[i] = 0;
      if (search(board).count !== 1) {
        board[i] = prev;
        continue;
      }
      if (--clues > target) continue;
      const steps = analyze(board);
      if (!steps) break;
      if (grade(steps) === level) return board;
      if (level === 'Gentle' || clues < 24) break;
    }
  }
  throw new Error('No matching page found.');
}

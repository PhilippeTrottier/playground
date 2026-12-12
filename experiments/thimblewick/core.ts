export interface Group {
  name: string;
  cells: number[];
  need: number;
  anchor?: number;
}

export interface Quilt {
  size: number;
  count: number;
  print: string;
  clues: string;
  cells: number[];
  around: number[][];
  groups: Group[];
  belongs: Group[][];
  start: string;
}

// The first digit sets the line quota. A second digit sets the quota inside each seam.
export function quilt(pattern: string): Quilt {
  const [quota = '', print = '', marks = ''] = pattern.split('/');
  const count = Number(quota[0]);
  const size = Math.sqrt(print.length);
  const clues = marks.padEnd(print.length, '.');
  const cells = Array.from(print, (_, i) => i);
  const row = (i: number) => Math.floor(i / size);
  const col = (i: number) => i % size;
  const around = cells.map(i => cells.filter(j => i !== j &&
    Math.abs(row(i) - row(j)) <= 1 && Math.abs(col(i) - col(j)) <= 1));
  const groups: Group[] = [];
  for (let k = 0; k < size; k++) {
    groups.push({ name: 'Row ' + (k + 1), need: count, cells: cells.filter(i => row(i) === k) });
    groups.push({ name: 'Column ' + (k + 1), need: count, cells: cells.filter(i => col(i) === k) });
  }
  for (const label of new Set(print)) {
    groups.push({ name: 'Patch ' + (parseInt(label, 36) + 1), need: Number(quota[1]),
      cells: cells.filter(i => print[i] === label) });
  }
  const start = Array.from(clues, (ch, i) => {
    if (/[abc]/.test(ch) && clues.indexOf(ch) === i) {
      groups.push({ name: 'Pair ' + ch.toUpperCase(), need: 1, cells: cells.filter(j => clues[j] === ch) });
    }
    if (/[0-4A-E]/.test(ch)) {
      const diagonal = ch >= 'A';
      groups.push({ name: (diagonal ? 'Diamond ' : 'Bell ') + coordinate(size, i), anchor: i,
        need: diagonal ? ch.charCodeAt(0) - 65 : Number(ch),
        cells: around[i]!.filter(j => !diagonal || (row(i) !== row(j) && col(i) !== col(j))) });
    }
    return /[.abc]/.test(ch) ? '.' : '#';
  }).join('');
  return { size, count, print, clues, cells, around, groups, start,
    belongs: cells.map(i => groups.filter(group => group.cells.includes(i))) };
}

export function coordinate(size: number, i: number) {
  return '(' + (Math.floor(i / size) + 1) + ', ' + (i % size + 1) + ')';
}

export function change(state: string, cells: number[], mark: string) {
  const next = [...state];
  for (const i of cells) next[i] = mark;
  return next.join('');
}

export function inspect(board: Quilt, state: string) {
  const cats = board.cells.filter(i => state[i] === 'o');
  const block = new Map<number, string>();
  const conflict = new Set<number>();
  let problem = '';
  for (const cat of cats) {
    for (const j of board.around[cat]!) {
      block.set(j, 'Cats need space, even at the corners.');
      if (state[j] === 'o') {
        conflict.add(cat);
        conflict.add(j);
        problem = block.get(j)!;
      }
    }
  }
  for (const g of board.groups) {
    const found = g.cells.filter(i => state[i] === 'o');
    if (found.length < g.need) continue;
    for (const i of g.cells) if (!block.has(i)) block.set(i, g.name + ' is full.');
    if (found.length > g.need) {
      found.forEach(i => conflict.add(i));
      problem = g.name + ' has too many cats.';
    }
  }
  let shortage: Group | undefined;
  for (const g of board.groups) {
    if (g.cells.filter(i => state[i] === 'o' || (state[i] === '.' && !block.has(i))).length < g.need) {
      shortage = g;
      g.cells.forEach(i => conflict.add(i));
      if (g.anchor !== undefined) conflict.add(g.anchor);
      problem ||= g.name + ' needs more room. Undo or remove a mark.';
      break;
    }
  }
  return { cats, block, conflict, problem, shortage, won: !problem && cats.length === board.size * board.count };
}

export function describe(board: Quilt, i: number) {
  const clue = board.clues[i]!;
  if (clue === '#') return 'Button. No cat can sit here.';
  if (/[abc]/.test(clue)) return 'Exactly one cat on the two ' + clue.toUpperCase() + ' squares.';
  const g = board.groups.find(g => g.anchor === i);
  if (g) return g.need + (g.need === 1 ? ' cat' : ' cats') +
    (clue >= 'A' ? ' diagonally next to this diamond.' : ' around this bell, corners included.');
  return '';
}

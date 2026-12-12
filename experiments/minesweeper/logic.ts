// The solver sees a square's number only after committing to opening it.
// A failed proof discards the whole layout, never a single unlucky move.
export function proveOpening(
  around: number[][],
  mines: number,
  opening: number,
  uncover: (index: number) => number,
): boolean {
  const unknown = -2;
  const flag = -1;
  const board = new Int8Array(around.length).fill(unknown);
  const frontier = new Set<number>();
  let safe = around.length - mines;
  let remaining = mines;

  function mark(index: number, mined: boolean) {
    if (mined) {
      board[index] = flag;
      remaining--;
    } else {
      board[index] = uncover(index);
      frontier.add(index);
      safe--;
    }
  }

  // Follow the opening flood before making deductions. Keep at least
  // one covered safe cell per mine so a large flood can't win at once.
  mark(opening, false);
  for (const index of frontier) {
    if (board[index] !== 0) continue;
    for (const other of around[index]!) {
      if (board[other] === unknown) mark(other, false);
    }
    frontier.delete(index);
  }
  if (safe < mines) return false;

  while (safe > 0 && remaining > 0) {
    const before = safe + remaining;
    const constraints: { count: number; cells: number[] }[] = [];
    for (const index of frontier) {
      let count = board[index]!;
      const cells: number[] = [];
      for (const other of around[index]!) {
        if (board[other] === flag) count--;
        if (board[other] === unknown) cells.push(other);
      }
      if (count === 0 || count === cells.length) {
        for (const other of cells) mark(other, count > 0);
        frontier.delete(index);
      } else {
        constraints.push({ count, cells });
      }
    }
    if (before !== safe + remaining) continue;

    // Subtract two clues. If A needs exactly as many extra mines as
    // squares unique to A, those are all mines and B's extras are safe.
    for (const a of constraints) {
      for (const b of constraints) {
        if (a === b || a.count < b.count) continue;
        const extra = a.cells.filter((cell) => !b.cells.includes(cell));
        if (a.count - b.count !== extra.length) continue;
        const clear = b.cells.filter((cell) => !a.cells.includes(cell));
        if (!extra.length && !clear.length) continue;
        for (const cell of extra) mark(cell, true);
        for (const cell of clear) mark(cell, false);
        break;
      }
      if (before !== safe + remaining) break;
    }
    if (before === safe + remaining) return false;
  }
  // Once all mines are accounted for the rest are safe by the global count.
  return true;
}

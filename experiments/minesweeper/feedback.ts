import { neighbors } from './core.ts';
import type { Action, Game, VisibleCell } from './core.ts';

export type SoundCue = 'reveal' | 'open' | 'flag' | 'unflag' | 'reject' | 'win' | 'loss' | 'restart' | 'pause' | 'resume' | 'compare';

interface CellFeedback {
  cue: SoundCue;
  origin: number;
  cells: number[];
}

export function actionFeedback(before: Game, after: Game, action: Action): CellFeedback {
  const changed = after.cells.flatMap((cell, index) =>
    cell.revealed !== before.cells[index]?.revealed || cell.flagged !== before.cells[index]?.flagged
      ? [index]
      : [],
  );
  const cue: SoundCue = after === before ? 'reject'
    : after.status === 'lost' ? 'loss'
      : after.status === 'won' ? 'win'
        : action.type === 'flag' ? after.cells[action.index]?.flagged ? 'flag' : 'unflag'
          : changed.length > 1 ? 'open' : 'reveal';
  return { cue, cells: changed.length ? changed : [action.index], origin: action.index };
}

// Keep both ends and the relative pan position, even when the cell size changes.
export function resizedOffset(offset: number, oldRange: number, newRange: number, center = 0) {
  const target = oldRange > 0 ? offset / oldRange * newRange : center;
  return Math.max(0, Math.min(newRange, target));
}

export function nextCell(index: number, key: string, width: number, height: number): number | null {
  const rowStart = Math.floor(index / width) * width;
  if (key === 'ArrowLeft') return Math.max(rowStart, index - 1);
  if (key === 'ArrowRight') return Math.min(rowStart + width - 1, index + 1);
  if (key === 'ArrowUp') return Math.max(index % width, index - width);
  if (key === 'ArrowDown') return Math.min((height - 1) * width + index % width, index + width);
  if (key === 'Home') return rowStart;
  if (key === 'End') return rowStart + width - 1;
  return null;
}

// Only count what the player can see. A matching flag count can still be wrong.
export function inspectNumber(visible: VisibleCell[], width: number, index: number) {
  const number = visible[index];
  if (typeof number !== 'number' || number === 0) return null;
  const adjacent = neighbors(index, width, visible.length / width);
  const covered = adjacent.filter((i) => visible[i] === 'covered');
  const flags = adjacent.filter((i) => visible[i] === 'flag');
  const count = flags.length;
  const message = !covered.length ? 'No covered neighbors remain.'
    : count === number ? `Opens ${covered.length} · Check your flags first.`
      : `Nearby flags ${count}/${number} · ${covered.length} covered`;
  return { covered, flags, message };
}

type ComparisonMark = 'A' | 'B' | 'only A' | 'only B' | 'both';

// A comparison is scratch work. Treat flags as the player's assumptions,
// never consult hidden mines, and don't recommend a particular move.
export function compareNumbers(visible: VisibleCell[], width: number, pair: number[]) {
  const marks = new Map<number, ComparisonMark>();
  const counts: string[] = [];
  let shared = 0;
  for (const [position, index] of pair.entries()) {
    const clue = visible[index];
    const group = inspectNumber(visible, width, index);
    if (typeof clue !== 'number' || !group) continue;
    const name = position === 0 ? 'A' : 'B';
    marks.set(index, name);
    for (const other of group.covered) {
      if (marks.has(other)) {
        shared++;
        marks.set(other, 'both');
      } else marks.set(other, name === 'A' ? 'only A' : 'only B');
    }
    const remaining = clue - group.flags.length;
    counts.push(remaining < 0 || remaining > group.covered.length
      ? `${name}: check flags`
      : `${name} needs ${remaining} of ${group.covered.length}`);
  }
  const message = counts.length === 0 ? 'Pick two numbers to compare. No squares open.'
    : counts.length === 1 ? `${counts[0]} · Pick another number.`
      : `${counts.join(' · ')} · ${shared} shared`;
  return { marks, message };
}

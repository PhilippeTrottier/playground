import { neighbors } from './core.ts';
import type { Action, Game, VisibleCell } from './core.ts';

export type SoundCue = 'reveal' | 'open' | 'flag' | 'unflag' | 'reject' | 'win' | 'loss' | 'restart' | 'pause' | 'resume';

export function actionFeedback(before: Game, after: Game, action: Action) {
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

import type { Action, Game } from './core.ts';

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

import { Ink } from './art.tsx';
import type { Frame, Obstruction } from './core.ts';
import { noteDigits, titleFor, visibleNotes } from './core.ts';
import { cells, col, peers, row } from './puzzle.ts';
import styles from './styles.module.css';

type Props = {
  frame: Frame;
  clues: number[];
  selected: number;
  pinned: number | null;
  select: (cell: number) => void;
  errors: number[];
  celebration: number[];
  issue: Obstruction | undefined;
  changes: number[];
};

export function Board({ frame, clues, selected, pinned, select, errors, celebration, issue, changes }: Props) {
  const focusDigit = issue ? null : pinned ?? frame.values[selected];
  const label = pinned ? `Sudoku grid. ${pinned} pinned. Arrows move, Space applies.` : 'Sudoku grid. Use arrow keys to move.';
  return <div className={styles['board']} role="group" aria-label={label}>
    {cells.map(i => {
      const value = frame.values[i]!;
      const notes = noteDigits(visibleNotes(frame, i));
      const description = value ? (clues[i] ? 'clue ' : 'entered ') + value
        : notes.length ? 'notes ' + notes.join(', ') : 'empty';
      const error = errors.includes(i);
      const changed = changes.includes(i);
      const inspected = issue?.area.includes(i);
      const blocker = issue?.blockers.includes(i);
      const related = !issue && !pinned && peers[selected]!.includes(i);
      const same = value && value === focusDigit;
      return <button key={i} type="button" data-cell={i}
        className={[styles['cell'], related && styles['peer'], same && styles['twin'], error && styles['error'],
          pinned && !issue && notes.includes(pinned) ? styles['traced'] : '',
          changed && styles['changed'], inspected && styles['inspected'], blocker && styles['blocker'],
          selected === i && styles['selected'], celebration.includes(i) && styles['flourish'],
          col(i) % 3 === 2 && col(i) < 8 && styles['east'], row(i) % 3 === 2 && row(i) < 8 && styles['south'],
        ].filter(Boolean).join(' ')}
        onClick={() => select(i)} tabIndex={selected === i ? 0 : -1}
        aria-pressed={selected === i} aria-invalid={error}
        aria-label={titleFor(i) + ', ' + description + (changed ? ', changed since bookmark' : '') +
          (error ? ', duplicate' : '') + (inspected ? ', blocked area' : '') + (blocker ? ', blocking digit' : '')}>
        {clues[i] ? value : value ? <Ink key={value} digit={value} /> :
          notes.map(n => <span key={n} className={n === focusDigit ? styles['matched'] : styles['note']}
            style={{ gridRow: rowForNote(n), gridColumn: ((n - 1) % 3) + 1 }}>{n}</span>)}
      </button>;
    })}
  </div>;
}

function rowForNote(n: number) {
  return Math.ceil(n / 3);
}

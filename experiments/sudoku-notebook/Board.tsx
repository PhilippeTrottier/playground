import { Ink } from './art.tsx';
import type { Frame } from './core.ts';
import { noteDigits, titleFor, visibleNotes } from './core.ts';
import { cells, col, peers, row } from './puzzle.ts';
import styles from './styles.module.css';

type Props = {
  frame: Frame;
  clues: number[];
  selected: number;
  select: (cell: number) => void;
  errors: number[];
  celebration: number[];
};

export function Board({ frame, clues, selected, select, errors, celebration }: Props) {
  const focusDigit = frame.values[selected];
  return <div className={styles['board']} role="group" aria-label="Sudoku grid. Use arrow keys to move.">
    {cells.map(i => {
      const value = frame.values[i]!;
      const notes = noteDigits(visibleNotes(frame, i));
      const description = value ? (clues[i] ? 'clue ' : 'entered ') + value
        : notes.length ? 'notes ' + notes.join(', ') : 'empty';
      const error = errors.includes(i);
      const related = peers[selected]!.includes(i);
      const same = value && value === focusDigit;
      return <button key={i} type="button" data-cell={i}
        className={[styles['cell'], related && styles['peer'], same && styles['twin'], error && styles['error'],
          selected === i && styles['selected'], celebration.includes(i) && styles['flourish'],
          col(i) % 3 === 2 && col(i) < 8 && styles['east'], row(i) % 3 === 2 && row(i) < 8 && styles['south'],
        ].filter(Boolean).join(' ')}
        onClick={() => select(i)} tabIndex={selected === i ? 0 : -1}
        aria-pressed={selected === i} aria-invalid={error}
        aria-label={titleFor(i) + ', ' + description + (error ? ', duplicate' : '')}>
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

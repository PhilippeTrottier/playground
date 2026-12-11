import { useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { act, cellRuns, conflicts, createGame, isComplete, runProblem } from './core.ts';
import type { Action, Run } from './core.ts';
import { puzzles } from './puzzles.ts';
import styles from './styles.module.css';

type IconName = 'undo' | 'pencil' | 'erase' | 'spark' | 'restart' | 'check';
const paths: Record<IconName, string> = {
  undo: 'M8 4 3 9l5 5M3 9h10a7 7 0 0 1 0 14',
  pencil: 'm4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4M4 16l4 4',
  erase: 'm4 15 9-11a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L12 22H8l-4-4a2 2 0 0 1 0-3Zm5-6 9 9M11 22h11',
  spark: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
  restart: 'M4 10a8 8 0 1 1 1 8M4 4v6h6',
  check: 'm4 12 5 5L20 6',
};
function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function App() {
  const [sessions, setSessions] = useState(() => puzzles.map(createGame));
  const [pageIndex, setPageIndex] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const squareButtons = useRef(new Map<number, HTMLButtonElement>());
  const puzzle = puzzles[pageIndex]!;
  const game = sessions[pageIndex]!;
  const complete = isComplete(puzzle, game);
  const completed = sessions.filter((session, index) => isComplete(puzzles[index]!, session)).length;
  const runs = cellRuns(puzzle, game.selected);
  const activeRun = runs.find((run) => run.direction === game.direction)!;
  const bad = conflicts(puzzle, game.values);
  const problem = puzzle.runs.map((run) => runProblem(run, game.values)).find(Boolean);
  const filled = puzzle.solution.filter((digit, cell) => digit && game.values[cell]).length;
  const total = puzzle.solution.filter(Boolean).length;

  function dispatch(action: Action, focus = false) {
    const next = act(puzzle, game, action);
    setSessions(sessions.map((session, index) => index === pageIndex ? next : session));
    setConfirming(false);
    if (focus) squareButtons.current.get(next.selected)?.focus({ preventScroll: true });
  }

  function changePage(index: number) {
    setPageIndex(index);
    setConfirming(false);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLSelectElement || event.altKey) return;
    const key = event.key.toLowerCase();
    let action: Action | undefined;
    if ((event.ctrlKey || event.metaKey) && key === 'z' && !event.shiftKey) action = { type: 'undo' };
    else if (event.ctrlKey || event.metaKey) return;
    else if (/^[1-9]$/.test(key)) action = { type: 'digit', digit: Number(key) };
    else if (key === 'backspace' || key === 'delete' || key === '0') action = { type: 'erase' };
    else if (key === 'n') action = { type: 'pencil' };
    else if (key === 'arrowright') action = { type: 'move', dx: 1, dy: 0 };
    else if (key === 'arrowleft') action = { type: 'move', dx: -1, dy: 0 };
    else if (key === 'arrowdown') action = { type: 'move', dx: 0, dy: 1 };
    else if (key === 'arrowup') action = { type: 'move', dx: 0, dy: -1 };
    else if (key === 'escape') setConfirming(false);
    if (action) {
      event.preventDefault();
      dispatch(action, true);
    }
  }

  function sumCard(run: Run) {
    const sum = run.cells.reduce((value, cell) => value + game.values[cell]!, 0);
    const count = run.cells.filter((cell) => game.values[cell]).length;
    const valid = count === run.cells.length && !runProblem(run, game.values);
    return (
      <button
        type="button" key={run.id}
        className={`${styles['sumCard']} ${game.direction === run.direction ? styles['activeSum'] : ''}`}
        aria-pressed={game.direction === run.direction}
        aria-label={`${run.direction} ${run.target}, ${run.cells.length} squares, current sum ${sum}`}
        onClick={() => dispatch({ type: 'select', cell: game.selected, direction: run.direction })}
      >
        <span className={styles['sumTitle']}><span aria-hidden="true">{run.direction === 'across' ? '→' : '↓'}</span> {run.direction} <strong>{run.target}</strong>{valid && <Icon name="check" />}</span>
        <span className={styles['sumDetail']}>sum {sum} <span>·</span> {count}/{run.cells.length} filled</span>
      </button>
    );
  }

  let status = game.notice || (filled ? `${filled} of ${total} squares filled. Follow the crossing sums.` : 'Choose a square, then add a digit.');
  if (problem) status = problem;
  if (complete) status = `${completed === puzzles.length ? 'Book complete!' : 'Page complete!'} ${game.reveals ? `${game.reveals} reveal${game.reveals === 1 ? '' : 's'} used.` : 'Every sum, beautifully balanced.'}`;

  return (
    <div className={styles['root']} onKeyDown={handleKeys}>
      <div className={styles['book']}>
        <div className={styles['bookbar']}>
          <div className={styles['pagePicker']}>
            <label htmlFor="kakuro-page">POCKET BOOK <span> / {puzzle.mood}</span></label>
            <select id="kakuro-page" value={pageIndex} onChange={(event) => changePage(Number(event.target.value))}>
              {puzzles.map((page, index) => <option key={page.name} value={index}>{String(index + 1).padStart(2, '0')} · {page.name}{isComplete(page, sessions[index]!) ? ' ✓' : ''}</option>)}
            </select>
          </div>
          <div className={styles['bookActions']}>
            <span className={styles['bookCount']} aria-label={`${completed} of ${puzzles.length} puzzles complete`}><Icon name="check" />{completed}/{puzzles.length}</span>
            <button type="button" className={styles['restart']} aria-label="Restart current puzzle" aria-expanded={confirming} onClick={() => setConfirming(!confirming)}><Icon name="restart" /><span>Restart</span></button>
          </div>
        </div>

        <div className={styles['playArea']}>
          <section className={styles['boardSide']} aria-label="Cross-sum puzzle">
            <div className={styles['boardMat']}>
              <div className={`${styles['grid']} ${complete ? styles['finishedGrid'] : ''}`} style={{ '--columns': puzzle.width } as CSSProperties} role="group" aria-label="Kakuro grid. Arrow keys move between squares.">
                {puzzle.solution.map((digit, cell) => {
                  const clues = puzzle.runs.filter((run) => run.clue === cell);
                  if (!digit) return (
                    <div key={cell} className={`${styles['clue']} ${clues.length ? styles['hasClue'] : ''}`} aria-hidden="true">
                      {!clues.length && cell === 0 && <span className={styles['cornerMark']}>✦</span>}
                      {clues.map((run) => <span key={run.id} className={`${styles[`clue${run.direction === 'across' ? 'Across' : 'Down'}`]} ${activeRun.id === run.id ? styles['litClue'] : ''}`}><small>{run.direction === 'across' ? '→' : '↓'}</small>{run.target}</span>)}
                    </div>
                  );
                  const cellClues = cellRuns(puzzle, cell);
                  const selected = cell === game.selected;
                  const inActive = activeRun.cells.includes(cell);
                  const crossing = !inActive && runs.some((run) => run.cells.includes(cell));
                  const noteDigits = Array.from({ length: 9 }, (_, index) => index + 1).filter((value) => game.notes[cell]! & (1 << value));
                  const label = `Row ${Math.floor(cell / puzzle.width)}, column ${cell % puzzle.width}, ${game.values[cell] || 'empty'}${noteDigits.length ? `, notes ${noteDigits.join(', ')}` : ''}. ${cellClues.map((run) => `${run.direction} ${run.target} in ${run.cells.length} squares`).join('. ')}${bad.has(cell) ? '. Sum conflict' : ''}`;
                  return (
                    <button
                      type="button" key={cell}
                      ref={(element) => { if (element) squareButtons.current.set(cell, element); else squareButtons.current.delete(cell); }}
                      className={`${styles['square']} ${selected ? styles['selected'] : ''} ${inActive ? styles['inRun'] : ''} ${crossing ? styles['crossing'] : ''} ${bad.has(cell) ? styles['conflict'] : ''}`}
                      aria-label={label} aria-pressed={selected} tabIndex={selected ? 0 : -1}
                      onClick={() => dispatch({ type: 'select', cell })}
                    >
                      {game.values[cell] ? <span className={styles['digit']} key={game.values[cell]}>{game.values[cell]}</span> : <span className={styles['notes']} aria-hidden="true">{Array.from({ length: 9 }, (_, index) => <span key={index}>{noteDigits.includes(index + 1) ? index + 1 : ''}</span>)}</span>}
                      {bad.has(cell) && <span className={styles['conflictMark']} aria-hidden="true">!</span>}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className={styles['ruleLine']}><strong>1–9, once per sum.</strong> Match each arrow’s total.<br /><span>The two halves of a clue point right and down.</span></p>
          </section>

          <section className={styles['controls']} aria-label="Puzzle controls">
            <div className={styles['deskHeading']}><h2>Follow the sums</h2><span>{total} little squares</span></div>
            <div className={styles['sumReadout']}>{runs.map(sumCard)}</div>
            <div className={styles['keypad']} role="group" aria-label={game.pencil ? 'Pencil note digits' : 'Enter a digit'}>
              {Array.from({ length: 9 }, (_, index) => index + 1).map((digit) => (
                <button
                  type="button" key={digit} className={`${styles['numberKey']} ${game.pencil ? styles['pencilKey'] : ''}`}
                  aria-label={`${game.pencil ? 'Toggle note' : 'Enter'} ${digit}`} disabled={complete}
                  onClick={() => dispatch({ type: 'digit', digit })}
                >{digit}<span aria-hidden="true">{game.pencil ? '·' : ''}</span></button>
              ))}
              <button type="button" className={styles['eraseKey']} aria-label="Erase selected square" disabled={complete || (!game.values[game.selected] && !game.notes[game.selected])} onClick={() => dispatch({ type: 'erase' })}><Icon name="erase" /><span>Erase</span></button>
            </div>
            <div className={styles['toolRow']}>
              <button type="button" aria-label="Pencil notes" aria-pressed={game.pencil} aria-keyshortcuts="N" disabled={complete} onClick={() => dispatch({ type: 'pencil' })}><Icon name="pencil" /><span>Pencil</span></button>
              <button type="button" disabled={!game.history.length} onClick={() => dispatch({ type: 'undo' })}><Icon name="undo" /><span>Undo</span></button>
              <button type="button" disabled={complete} onClick={() => dispatch({ type: 'reveal' })}><Icon name="spark" /><span>Reveal</span></button>
            </div>
            <p className={styles['keyboardNote']}>Arrows to move · 1–9 to write · N for notes<br />Delete to erase · Ctrl/⌘ Z to undo</p>
            <div className={`${styles['status']} ${complete ? styles['statusWin'] : ''} ${problem ? styles['statusProblem'] : ''}`}>
              {confirming ? <div className={styles['confirmation']}><span>Clear this page?</span><button type="button" onClick={() => dispatch({ type: 'restart' })}>Clear</button><button type="button" onClick={() => setConfirming(false)}>Cancel</button></div> : <>
                <p role="status" key={complete ? 'complete' : 'playing'}>{complete && <Icon name="check" />}{status}</p>
                {complete && completed < puzzles.length && <button type="button" className={styles['nextPage']} onClick={() => changePage(sessions.findIndex((session, index) => !isComplete(puzzles[index]!, session)))}>Next page <span aria-hidden="true">→</span></button>}
              </>}
            </div>
          </section>
        </div>
        <div className={styles['bookFooter']}><span aria-hidden="true">✦</span> No clock. No rush. Just a satisfying little sum.<span>Progress stays in this page until reload.</span></div>
      </div>
    </div>
  );
}

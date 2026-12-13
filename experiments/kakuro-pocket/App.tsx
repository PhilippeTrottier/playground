import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { act, cellRuns, conflicts, emptySumCells, isComplete, noteState, runProblem } from './core.ts';
import type { Action, Game, Run } from './core.ts';
import { pageLimit, readBook, resume, savePage } from './book.ts';
import { PocketAudio } from './audio.ts';
import type { Sound } from './audio.ts';
import type { GeneratedPage } from './generator.ts';
import type { GeneratorReply } from './generator.worker.ts';
import { levelDescription, levelLabel, levels, parseRequest } from './session.ts';
import styles from './styles.module.css';

type IconName = 'undo' | 'pencil' | 'erase' | 'restart' | 'check' | 'sound' | 'muted' | 'new';
const paths: Record<IconName, string> = {
  undo: 'M8 4 3 9l5 5M3 9h10a7 7 0 0 1 0 14',
  pencil: 'm4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4M4 16l4 4',
  erase: 'm4 15 9-11a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3L12 22H8l-4-4a2 2 0 0 1 0-3Zm5-6 9 9M11 22h11',
  restart: 'M4 10a8 8 0 1 1 1 8M4 4v6h6',
  check: 'm4 12 5 5L20 6',
  sound: 'M4 9h4l5-5v16l-5-5H4ZM17 8a6 6 0 0 1 0 8M20 4a11 11 0 0 1 0 16',
  muted: 'M4 9h4l5-5v16l-5-5H4ZM17 9l5 6M22 9l-5 6',
  new: 'M12 4v16M4 12h16',
};
function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}
function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}
interface Session extends GeneratedPage { game: Game }
const digits = Array.from({ length: 9 }, (_, index) => index + 1);
function notesAt(game: Game, cell: number) {
  return digits.filter((digit) => game.notes[cell]! & (1 << digit));
}

export function App() {
  const query = useQueryString();
  const [fallbackSeed] = useState(randomSeed);
  const request = parseRequest(query, fallbackSeed);
  const { key, seed, difficulty, size } = request;
  const [book] = useState(readBook);
  const [saveFailed, setSaveFailed] = useState(false);
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const [soundOn, setSoundOn] = useState(false);
  const audio = useRef(new PocketAudio());
  const soundRequest = useRef(0);
  const session = sessions[key];

  useEffect(() => {
    updateQuery({ seed: String(seed), level: difficulty, size: size === 'large' ? size : null });
    if (sessions[key]) return;
    let alive = true;
    const worker = new Worker(new URL('./generator.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<GeneratorReply>) => {
      if (!alive) return;
      if ('page' in event.data) {
        const page = event.data.page;
        const game = resume(page, book.find(mark => mark.key === key));
        setSessions((current) => ({ ...current, [key]: { ...page, game } }));
      } else setFailure({ key, message: event.data.error });
    };
    worker.onerror = () => {
      if (alive) setFailure({ key, message: 'The puzzle worker could not start. Reload, or try New page.' });
    };
    worker.postMessage({ seed, difficulty, size });
    return () => { alive = false; worker.terminate(); };
  }, [key, seed, difficulty, size, sessions, book]);

  useEffect(() => {
    const player = audio.current;
    const requestToken = soundRequest;
    function visibility() {
      if (document.hidden) {
        requestToken.current++;
        player.mute();
        setSoundOn(false);
      }
    }
    document.addEventListener('visibilitychange', visibility);
    return () => { requestToken.current++; document.removeEventListener('visibilitychange', visibility); player.dispose(); };
  }, []);

  async function toggleSound() {
    const token = ++soundRequest.current;
    if (soundOn) { audio.current.mute(); setSoundOn(false); return; }
    const enabled = await audio.current.enable();
    if (token !== soundRequest.current) { audio.current.mute(); return; }
    setSoundOn(enabled);
    if (enabled) audio.current.play('note');
  }
  function newPage(level = difficulty, pageSize = size) {
    audio.current.play('turn');
    updateQuery({ seed: String(randomSeed()), level, size: pageSize === 'large' ? pageSize : null }, 'push');
  }
  function changeGame(game: Game) {
    if (!session || session.game === game) return;
    if (game.revision !== session.game.revision) {
      setSaveFailed(!savePage(request, session.puzzle, game));
    }
    setSessions(current => ({ ...current, [key]: { ...session, game } }));
  }
  const pages = new Map(book.map(mark => [mark.key, {
    seed: mark.seed, size: mark.size, difficulty: mark.difficulty, complete: mark.complete, filled: mark.filled, total: mark.total,
  }]));
  for (const [pageKey, page] of Object.entries(sessions)) {
    pages.set(pageKey, {
      seed: page.seed, size: page.size, difficulty: page.difficulty,
      complete: isComplete(page.puzzle, page.game), filled: page.game.values.filter(Boolean).length, total: page.logic.squares,
    });
  }
  function choosePage(nextKey: string) {
    const page = pages.get(nextKey);
    if (page) updateQuery({ seed: String(page.seed), level: page.difficulty, size: page.size === 'large' ? page.size : null }, 'push');
  }
  const entries = [...pages];
  const completed = entries.filter(([, page]) => page.complete).length;
  const error = failure?.key === key ? failure.message : '';
  const number = entries.findIndex(([entryKey]) => entryKey === key) + 1;

  return (
    <div className={styles['root']}>
      <div className={styles['book']} data-size={size}>
        <div className={styles['bookbar']}>
          <div className={styles['pagePicker']}>
            <label htmlFor="kakuro-page">OPEN BOOK <span> / {completed} complete</span></label>
            <select id="kakuro-page" aria-label="Open page" value={key} onChange={(event) => choosePage(event.target.value)}>
              {!pages.has(key) && <option value={key}>Preparing a page…</option>}
              {entries.map(([entryKey, page], index) => (
                <option key={entryKey} value={entryKey}>
                  {String(index + 1).padStart(2, '0')} · {levelLabel(page.difficulty)}{page.size === 'large' ? ' 9×9' : ''}
                  {page.complete ? ' ✓' : page.filled ? ` · ${page.filled}/${page.total}` : ''}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className={styles['soundButton']} aria-label={soundOn ? 'Mute sound' : 'Enable sound'} aria-pressed={soundOn} onClick={() => { void toggleSound(); }}>
            <Icon name={soundOn ? 'sound' : 'muted'} /><span>Sound {soundOn ? 'on' : 'off'}</span>
          </button>
        </div>
        <div className={styles['replayBar']}>
          <div className={styles['levelPicker']}><label htmlFor="kakuro-level">Difficulty</label><select id="kakuro-level" value={difficulty} onChange={(event) => newPage(levels.find((level) => level === event.target.value) ?? 'gentle')}>{levels.map((level) => <option key={level} value={level}>{levelLabel(level)}</option>)}</select></div>
          <div className={styles['levelPicker']}>
            <label htmlFor="kakuro-size">Page size</label>
            <select id="kakuro-size" value={size} onChange={(event) => newPage(difficulty, event.target.value === 'large' ? 'large' : 'pocket')}>
              <option value="pocket">Pocket</option>
              <option value="large">Large 9×9</option>
            </select>
          </div>
          <p>{levelDescription[difficulty]}</p>
          <button type="button" className={styles['newButton']} onClick={() => newPage()}><Icon name="new" />New page</button>
        </div>
        {session ? <PuzzleDesk key={key} session={session} number={number} onSound={(sound) => audio.current.play(sound)} onNew={() => newPage()} onChange={changeGame} /> :
          <div className={styles['loading']} role="status" aria-live="polite"><span className={styles['loadingMark']} aria-hidden="true">✦</span><strong>{error ? 'Page unavailable' : 'Preparing your sums…'}</strong><p>{error || 'Checking a unique solution and logical deductions.'}</p></div>}
        <div className={styles['bookFooter']}>
          {saveFailed ? <span role="alert">Couldn’t save. Reloading may lose changes.</span>
            : <span>This tab keeps the last {pageLimit} edited pages through reloads.</span>}
          <span>Links share the blank puzzle.</span>
        </div>
      </div>
    </div>
  );
}

function PuzzleDesk({ session, number, onChange, onSound, onNew }: { session: Session; number: number; onChange: (game: Game) => void; onSound: (sound: Sound) => void; onNew: () => void }) {
  const { puzzle, game } = session;
  const [confirming, setConfirming] = useState(false);
  const clearButton = useRef<HTMLButtonElement>(null);
  const mat = useRef<HTMLDivElement>(null);
  const squareButtons = useRef(new Map<number, HTMLButtonElement>());
  const complete = isComplete(puzzle, game);
  const runs = cellRuns(puzzle, game.selected);
  const activeRun = runs.find((run) => run.direction === game.direction)!;
  const emptyCells = emptySumCells(puzzle, game);
  const targets = game.wholeSum ? emptyCells : [game.selected];
  const canGroup = game.pencil && emptyCells.length >= 2;
  const bad = conflicts(puzzle, game.values);
  const problems = puzzle.runs.filter((run) => runProblem(run, game.values));
  const problemRun = problems.includes(activeRun) ? activeRun : runs.find((run) => problems.includes(run));
  const filled = puzzle.solution.filter((digit, cell) => digit && game.values[cell]).length;
  const total = session.logic.squares;

  // Reopening a page or rotating a short phone can leave the selection outside the mat.
  useEffect(() => {
    const board = mat.current;
    const square = squareButtons.current.get(game.selected);
    if (!board || !square) return;
    const observer = new ResizeObserver(() => {
      const bounds = board.getBoundingClientRect();
      const cell = square.getBoundingClientRect();
      if (cell.left < bounds.left || cell.right > bounds.right || cell.top < bounds.top || cell.bottom > bounds.bottom) {
        square.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
    observer.observe(board);
    observer.observe(square);
    return () => observer.disconnect();
  }, [game.selected]);

  function dispatch(action: Action, focus = false) {
    const next = act(puzzle, game, action);
    onChange(next);
    setConfirming(false);
    if (next.revision !== game.revision) {
      const completedSums = (state: Game) => puzzle.runs.filter((run) => run.cells.every((cell) => state.values[cell]) && !runProblem(run, state.values)).length;
      if (!complete && isComplete(puzzle, next)) onSound('win');
      else if (conflicts(puzzle, next.values).size > bad.size) onSound('conflict');
      else if (completedSums(next) > completedSums(game)) onSound('sum');
      else if (action.type === 'digit') onSound(game.wholeSum ? 'markSum' : game.pencil ? 'note' : 'write');
      else onSound(action.type === 'restart' ? 'turn' : action.type === 'undo' ? 'undo' : 'erase');
    } else if (action.type === 'pencil' || action.type === 'wholeSum') onSound('note');
    if (focus || action.type === 'undo') {
      const button = squareButtons.current.get(next.selected);
      if (focus || !next.history.length) button?.focus({ preventScroll: true });
      button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function cancelClear() {
    setConfirming(false);
    clearButton.current?.focus();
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
    else if (key === 's' && canGroup) action = { type: 'wholeSum' };
    else if (key === 'arrowright') action = { type: 'move', dx: 1, dy: 0 };
    else if (key === 'arrowleft') action = { type: 'move', dx: -1, dy: 0 };
    else if (key === 'arrowdown') action = { type: 'move', dx: 0, dy: 1 };
    else if (key === 'arrowup') action = { type: 'move', dx: 0, dy: -1 };
    else if (key === 'escape' && confirming) cancelClear();
    else if (key === 'escape' && game.wholeSum) action = { type: 'wholeSum' };
    if (action) {
      event.preventDefault();
      if (event.repeat && (action.type === 'digit' || action.type === 'pencil' || action.type === 'wholeSum')) return;
      dispatch(action, true);
    }
  }
  function sumCard(run: Run) {
    const sum = run.cells.reduce((value, cell) => value + game.values[cell]!, 0);
    const count = run.cells.filter((cell) => game.values[cell]).length;
    const conflict = problems.includes(run);
    const valid = count === run.cells.length && !conflict;
    return (
      <button type="button" key={run.id} className={`${styles['sumCard']} ${game.direction === run.direction ? styles['activeSum'] : ''} ${valid ? styles['validSum'] : ''}`}
        aria-pressed={game.direction === run.direction} aria-invalid={conflict} aria-label={`${run.direction} ${run.target}, ${count} of ${run.cells.length} filled, current sum ${sum}${valid ? ', complete' : conflict ? ', conflict' : ''}`}
        onClick={() => dispatch({ type: 'select', cell: game.selected, direction: run.direction })}>
        <span className={styles['sumTitle']}><span aria-hidden="true">{run.direction === 'across' ? '→' : '↓'}</span> {run.direction} <strong>{run.target}</strong>{valid && <Icon name="check" />}{conflict && <b aria-hidden="true">!</b>}</span>
        <span className={styles['sumDetail']}>sum {sum} <span>·</span> {count}/{run.cells.length} filled</span>
      </button>
    );
  }
  const selectedNotes = notesAt(game, game.selected);
  const hasPartialMarks = game.wholeSum && digits.some((digit) => noteState(game, targets, digit) === 'mixed');
  let status = filled ? `${filled} of ${total} squares filled.` : 'Choose a square. Match each sum without repeats.';
  if (game.pencil) {
    status = selectedNotes.length ? `Pencil notes · ${selectedNotes.join(', ')}` : 'Tap a digit to add a pencil note.';
    if (game.values[game.selected]) status = 'Erase this square before adding pencil notes.';
  }
  if (game.notice) status = game.notice;
  if (problemRun) status = `${problemRun.direction === 'across' ? 'Across' : 'Down'} ${problemRun.target} · ${runProblem(problemRun, game.values)}`;
  else if (problems.length) status = `${problems.length === 1 ? '1 sum needs' : `${problems.length} sums need`} attention. Select a ! square.`;
  if (game.wholeSum) {
    const guide = hasPartialMarks ? 'Tap − to mark all, ✓ to remove all.' : 'Tap a digit to mark all.';
    status = `${targets.length} squares · ${game.notice || guide}`;
  }
  if (complete) status = `Page ${String(number).padStart(2, '0')} complete!`;

  return (
    <div className={styles['desk']} onKeyDown={handleKeys}>
      <div className={styles['playArea']}>
        <section className={styles['boardSide']} aria-label="Cross-sum puzzle">
          <div ref={mat} className={styles['boardMat']} style={{ '--columns': puzzle.width, '--rows': puzzle.height } as CSSProperties}>
            <div className={`${styles['grid']} ${complete ? styles['finishedGrid'] : ''}`} role="group" aria-label="Kakuro grid. Arrow keys move between squares.">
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
                const grouped = game.wholeSum && targets.includes(cell);
                const undone = game.undone.includes(cell);
                const inActive = activeRun.cells.includes(cell);
                const crossing = !inActive && runs.some((run) => run.cells.includes(cell));
                const noteDigits = selected ? selectedNotes : notesAt(game, cell);
                const label = `Row ${Math.floor(cell / puzzle.width)}, column ${cell % puzzle.width}, ${game.values[cell] || 'empty'}${noteDigits.length ? `, notes ${noteDigits.join(', ')}` : ''}. ${cellClues.map((run) => `${run.direction} ${run.target} in ${run.cells.length} squares`).join('. ')}${bad.has(cell) ? '. Sum conflict' : ''}${undone ? '. Edit undone' : ''}`;
                return (
                  <button type="button" key={cell}
                    ref={(element) => { if (element) squareButtons.current.set(cell, element); else squareButtons.current.delete(cell); }}
                    className={`${styles['square']} ${selected && !game.wholeSum ? styles['selected'] : ''} ${inActive ? styles['inRun'] : ''} ${crossing ? styles['crossing'] : ''} ${bad.has(cell) ? styles['conflict'] : ''} ${grouped ? styles['grouped'] : ''} ${undone ? styles['undone'] : ''}`}
                    aria-label={grouped ? `${label}. Marking whole sum` : label} aria-pressed={game.wholeSum ? grouped : selected} tabIndex={selected ? 0 : -1}
                    onClick={() => dispatch({ type: 'select', cell, direction: selected && !game.wholeSum ? (game.direction === 'across' ? 'down' : 'across') : game.direction })}>
                    {game.values[cell] ? <span className={styles['digit']} key={game.values[cell]}>{game.values[cell]}</span> : <span className={styles['notes']} aria-hidden="true">{digits.map((value) => <span key={value}>{noteDigits.includes(value) ? value : ''}</span>)}</span>}
                    {bad.has(cell) && <span className={styles['conflictMark']} aria-hidden="true">!</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <p className={styles['ruleLine']}><strong>1–9, once per sum.</strong> Match each arrow’s total.<br /><span>Tap a sum card to change the highlighted direction.</span></p>
          <span className={styles['seedLabel']}>Seed {session.seed} · {total} squares</span>
        </section>
        <section className={styles['controls']} aria-label="Puzzle controls">
          <div className={styles['deskHeading']}><h2>Crossing sums</h2><span className={styles['levelBadge']}>{levelLabel(session.difficulty)}</span></div>
          <div className={styles['sumReadout']}>{runs.map(sumCard)}</div>
          <div className={styles['keypad']} role="group" aria-label={game.wholeSum ? `Notes for ${targets.length} empty squares in ${game.direction} ${activeRun.target}` : game.pencil ? 'Pencil note digits' : 'Enter a digit'}>
            {digits.map((digit) => {
              const marked = noteState(game, targets, digit);
              return (
                <button type="button" key={digit} className={`${styles['numberKey']} ${game.pencil ? styles['pencilKey'] : ''}`}
                  aria-label={game.wholeSum ? `Toggle note ${digit} in all ${targets.length} squares` : `${game.pencil ? 'Toggle note' : 'Enter'} ${digit}`}
                  aria-description={marked === 'mixed' ? 'Add this note to the remaining squares.' : undefined}
                  aria-pressed={game.pencil ? marked : undefined} disabled={complete}
                  onClick={() => dispatch({ type: 'digit', digit })}>
                  {digit}{game.pencil && marked === true && <Icon name="check" />}
                  {marked === 'mixed' && <span className={styles['mixed']} aria-hidden="true">−</span>}
                </button>
              );
            })}
            <button type="button" className={styles['eraseKey']} aria-label={game.wholeSum ? 'Erase notes in highlighted sum' : 'Erase selected square'} disabled={complete || !targets.some((cell) => game.values[cell] || game.notes[cell])} onClick={() => dispatch({ type: 'erase' })}>
              <Icon name="erase" /><span>{game.wholeSum ? 'Erase sum notes' : 'Erase'}</span>
              {game.wholeSum && <b aria-hidden="true">×{targets.length}</b>}
            </button>
          </div>
          <div className={styles['toolRow']}>
            <button type="button" aria-label="Pencil notes" aria-pressed={game.pencil} aria-keyshortcuts="N" disabled={complete} onClick={() => dispatch({ type: 'pencil' })}><Icon name="pencil" /><span>Pencil</span></button>
            <button type="button" disabled={!game.history.length} onClick={() => dispatch({ type: 'undo' })}><Icon name="undo" /><span>Undo</span></button>
            <button ref={clearButton} type="button" aria-label="Clear current puzzle" aria-expanded={confirming} onClick={() => setConfirming(!confirming)}><Icon name="restart" /><span>Clear</span></button>
          </div>
          <p className={styles['keyboardNote']}>{canGroup ? 'S for whole sum · Esc for one square · N for ink' : 'Arrows to move · 1–9 to write · N for notes'}<br />Delete to erase · Ctrl/⌘ Z to undo</p>
          <div className={`${styles['status']} ${complete ? styles['statusWin'] : ''} ${problems.length && !game.wholeSum ? styles['statusProblem'] : ''}`}>
            {confirming ? <div className={styles['confirmation']}><span>Clear entries & notes?</span><button type="button" onClick={() => dispatch({ type: 'restart' }, true)}>Clear</button><button type="button" onClick={cancelClear}>Cancel</button></div> : <>
              <p role="status">{complete && <Icon name="check" />}{status}</p>
              {canGroup && <button type="button" className={styles['wholeSum']} aria-label={`Whole sum, ${game.direction} ${activeRun.target}, ${emptyCells.length} empty squares`}
                aria-pressed={game.wholeSum} aria-keyshortcuts="S" onClick={() => dispatch({ type: 'wholeSum' })}>
                <span aria-hidden="true">{game.direction === 'across' ? '→' : '↓'} {activeRun.target}</span> Whole sum
              </button>}
              {complete && <button type="button" className={styles['nextPage']} onClick={onNew}>New page <span aria-hidden="true">→</span></button>}
            </>}
          </div>
        </section>
      </div>
    </div>
  );
}

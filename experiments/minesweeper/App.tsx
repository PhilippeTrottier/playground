import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import {
  act,
  advance,
  difficulties,
  formatTime,
  readSettings,
  startSession,
  visibleCells,
} from './core.ts';
import type { Action, Difficulty, Settings, VisibleCell } from './core.ts';
import { MineAudio } from './audio.ts';
import { actionFeedback, compareNumbers, inspectNumber, nextCell, resizedOffset } from './feedback.ts';
import type { SoundCue } from './feedback.ts';
import styles from './styles.module.css';

function newSeed(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0);
}

function label(cell: VisibleCell, index: number, width: number): string {
  const position = `Row ${Math.floor(index / width) + 1}, column ${(index % width) + 1}`;
  return `${position}: ${typeof cell === 'number' ? (cell ? `${cell} adjacent mines` : 'clear') : cell === 'covered' ? 'covered' : cell === 'flag' ? 'flagged' : cell === 'wrong-flag' ? 'incorrect flag' : 'mine'}`;
}

function pulseDelay(index: number, origin: number, width: number): string {
  const distance = Math.abs(index % width - origin % width)
    + Math.abs(Math.floor(index / width) - Math.floor(origin / width));
  return `${Math.min(120, distance * 15)}ms`;
}

function centeredCell(frame: HTMLElement, cell: HTMLElement) {
  const target = cell.getBoundingClientRect();
  const view = frame.getBoundingClientRect();
  return {
    left: frame.scrollLeft + target.left - view.left + (target.width - frame.clientWidth) / 2,
    top: frame.scrollTop + target.top - view.top + (target.height - frame.clientHeight) / 2,
  };
}

function centerOpening(board: HTMLDivElement | null, opening: number | null) {
  if (opening === null) return;
  const frame = board?.parentElement;
  const cell = board?.querySelector<HTMLElement>(`[data-cell="${opening}"]`);
  if (frame && cell) frame.scrollTo(centeredCell(frame, cell));
}

// Preserve the part of a large field the player is inspecting across rotation and fullscreen.
function trackField(board: HTMLDivElement) {
  const frame = board.parentElement;
  if (!frame) return;
  const measure = () => ({
    x: frame.scrollWidth - frame.clientWidth,
    y: frame.scrollHeight - frame.clientHeight,
  });
  let range = measure();
  let left = frame.scrollLeft;
  let top = frame.scrollTop;
  const remember = () => {
    // The browser can clamp a scroll position before reporting the resize.
    const next = measure();
    if (next.x === range.x && next.y === range.y) {
      left = frame.scrollLeft;
      top = frame.scrollTop;
    }
  };
  const observer = new ResizeObserver(() => {
    const next = measure();
    if (next.x === range.x && next.y === range.y) return;
    // A newly scrollable axis has no previous offset. Start at the active cell.
    const cell = board.querySelector<HTMLElement>('[tabindex="0"]');
    const center = cell && (!range.x || !range.y) ? centeredCell(frame, cell) : null;
    frame.scrollTo(
      resizedOffset(left, range.x, next.x, center?.left),
      resizedOffset(top, range.y, next.y, center?.top),
    );
    range = next;
    remember();
  });
  observer.observe(frame);
  observer.observe(board);
  frame.addEventListener('scroll', remember);
  return () => {
    observer.disconnect();
    frame.removeEventListener('scroll', remember);
  };
}

function Session({ settings, sound, soundEnabled, toggleSound, expand, expanded }: {
  settings: Settings;
  sound: (cue: SoundCue) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  expand: () => void;
  expanded: boolean;
}) {
  const [game, setGame] = useState(() => startSession(settings));
  const [mode, setMode] = useState<'reveal' | 'flag' | 'compare'>('reveal');
  const [pair, setPair] = useState<number[]>([]);
  const [paused, setPaused] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [focus, setFocus] = useState(settings.opening ?? 0);
  const [inspection, setInspection] = useState<number | null>(null);
  const [blocked, setBlocked] = useState('');
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<ReturnType<typeof actionFeedback> & { id: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const playing = game.status === 'playing';
  const ended = game.status === 'won' || game.status === 'lost';
  const visible = visibleCells(game);
  const comparison = playing && !paused && mode === 'compare'
    ? compareNumbers(visible, game.width, pair) : null;
  const preview = playing && !paused && !comparison && inspection !== null
    ? inspectNumber(visible, game.width, inspection) : null;
  const highlighted = new Set(feedback?.cells);
  const flags = game.cells.filter((cell) => cell.flagged).length;
  const cleared = game.cells.filter((cell) => cell.revealed && !cell.mine).length;
  const percent = Math.round((cleared / (game.cells.length - game.mines)) * 100);

  const initialOpening = useRef(settings.opening);
  useLayoutEffect(() => {
    if (!board.current) return;
    centerOpening(board.current, initialOpening.current);
    return trackField(board.current);
  }, []);

  useEffect(() => {
    if (!playing || paused) return;
    let previous = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const elapsed = now - previous;
      previous = now;
      if (!document.hidden) setGame((current) => advance(current, elapsed));
    }, 250);
    const visibility = () => {
      if (document.hidden) setPaused(true);
      previous = performance.now();
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [playing, paused]);

  function chooseMode(next: typeof mode) {
    setMode(next);
    setPair([]);
    inspect(null);
    setConfirmSwitch(false);
    if (next === 'compare') sound('compare');
  }

  function compare(index: number) {
    const group = inspectNumber(visible, game.width, index);
    const valid = !!group?.covered.length;
    const cue = valid ? 'compare' : 'reject';
    sound(cue);
    setFeedback((previous) => ({ cue, origin: index, cells: [index], id: (previous?.id ?? 0) + 1 }));
    if (!valid) {
      setBlocked('Choose a number touching a covered square.');
      return;
    }
    setBlocked('');
    setPair(pair.includes(index) ? pair.filter((i) => i !== index)
      : pair.length < 2 ? [...pair, index] : [index]);
  }

  function perform(action: Action): void {
    if (paused || ended) return;
    setConfirmSwitch(false);
    if (comparison) {
      compare(action.index);
      return;
    }
    const next = act(game, action);
    const response = actionFeedback(game, next, action);
    setFeedback((previous) => ({ ...response, id: (previous?.id ?? 0) + 1 }));
    sound(response.cue);
    setNotice('');
    setInspection(null);
    if (next !== game) setBlocked('');
    else if (action.type === 'chord') {
      setInspection(action.index);
      setBlocked(visible[action.index] === 0 ? 'Choose a number to open its neighbors.' : '');
    } else if (action.type === 'reveal') setBlocked('Remove the flag before revealing this square.');
    else if (game.cells[action.index]?.revealed) setBlocked('Only covered squares can be flagged.');
    else setBlocked('No flags left. Remove one to place another.');
    setGame(next);
    if (game.opening === null && next.opening !== null)
      updateQuery({ seed: String(settings.seed), open: String(next.opening) }, 'replace');
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      perform({ type: 'flag', index });
      return;
    }
    const next = nextCell(index, event.key, game.width, game.height);
    if (next === null) return;
    event.preventDefault();
    setFocus(next);
    board.current?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus();
  }

  async function share(): Promise<void> {
    updateQuery(
      {
        seed: String(settings.seed),
        mode: settings.noGuess ? 'logic' : null,
        level: settings.difficulty === 'meadow' ? null : settings.difficulty,
        open: game.opening === null ? null : String(game.opening),
      },
      'replace',
    );
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice(
        game.opening === null
          ? 'Seed link copied. The layout also depends on the first cell you open.'
          : 'Board link copied, including the same safe opening.',
      );
    } catch {
      setNotice('Copy the address bar to share this board.');
    }
  }

  function switchRules() {
    sound('restart');
    updateQuery({
      mode: settings.noGuess ? null : 'logic',
      seed: game.moves ? newSeed() : String(game.seed),
      open: null,
    }, 'push');
  }

  function replayBoard() {
    setConfirmSwitch(false);
    setGame(startSession({ ...settings, opening: game.opening }));
    if (mode === 'compare') chooseMode('reveal');
    setPaused(false);
    setFocus(game.opening ?? 0);
    setFeedback(null);
    setInspection(null);
    setBlocked('');
    centerOpening(board.current, game.opening);
    setNotice('Board restarted.');
    sound('restart');
  }

  function togglePause() {
    setConfirmSwitch(false);
    setInspection(null);
    setBlocked('');
    sound(paused ? 'resume' : 'pause');
    setPaused((value) => !value);
  }

  function inspect(index: number | null) {
    setInspection(index);
    setBlocked('');
  }

  function boardStatus() {
    if (paused) return 'Paused';
    if (game.status === 'won') return 'All safe squares revealed.';
    if (game.status === 'lost') return 'Mine hit. Replay or choose a new board.';
    if (preview) return preview.message;
    if (blocked) return blocked;
    if (comparison) return comparison.message;
    if (mode === 'flag') return 'Flag mode · Mark or unmark a covered square.';
    if (game.status === 'ready') return 'Your first reveal and its neighbors are safe.';
    return settings.noGuess
      ? 'Compare nearby numbers and count mines left.'
      : 'Numbers count nearby mines, including diagonals.';
  }

  return (
    <>
      <div className={styles['rules']}>
        <div className={styles['mode']} role="group" aria-label="Board rules">
          {[false, true].map((noGuess) => {
            const selected = settings.noGuess === noGuess;
            const title = noGuess ? 'No guess' : 'Classic';
            return (
              <button
                key={title}
                aria-pressed={selected}
                onClick={() => {
                  if (selected) setConfirmSwitch(false);
                  else if (game.moves && !ended) setConfirmSwitch(true);
                  else switchRules();
                }}
              >
                {title}
              </button>
            );
          })}
        </div>
        {confirmSwitch ? (
          <div className={styles['confirm']} role="group" aria-label="Changing rules resets the board">
            <button className={styles['primary']} onClick={switchRules}>
              {settings.noGuess ? 'Start classic' : 'Start no guess'}
            </button>
            <button onClick={() => setConfirmSwitch(false)}>Cancel</button>
          </div>
        ) : (
          <span>{comparison
            ? 'Stripes mark shared squares. Counts assume correct flags.'
            : settings.noGuess ? 'Every board has a logical solution.' : 'Some boards need a guess.'}</span>
        )}
      </div>
      <div className={styles['gameBar']}>
        <div className={styles['mode']} role="group" aria-label="Cell action">
          <button aria-pressed={mode === 'reveal'} onClick={() => chooseMode('reveal')}>
            Reveal
          </button>
          <button aria-pressed={mode === 'flag'} onClick={() => chooseMode('flag')}>
            ⚑ Flag
          </button>
          <button disabled={!playing || paused} aria-pressed={mode === 'compare'} onClick={() => chooseMode('compare')}>
            Compare
          </button>
        </div>
        <button aria-pressed={soundEnabled} onClick={toggleSound}>
          Sound {soundEnabled ? 'on' : 'off'}
        </button>
        <button aria-label={expanded ? 'Exit expanded view' : 'Expand view'} onClick={expand}>
          {expanded ? 'Exit view' : 'Expand'}
        </button>
        <div className={styles['gameActions']}>
          <button disabled={!playing} onClick={togglePause}>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={replayBoard}>Replay board</button>
          <button
            className={styles['primary']}
            onClick={() => {
              sound('restart');
              updateQuery({ seed: newSeed(), open: null }, 'push');
            }}
          >
            New board
          </button>
        </div>
      </div>
      <section className={styles['game']} aria-label="Minesweeper game" data-outcome={game.status}>
        <div className={styles['scoreboard']}>
          <div>
            <span>FLAGS LEFT</span>
            <strong>{String(game.mines - flags).padStart(2, '0')}</strong>
          </div>
          <div className={styles['face']} aria-hidden="true">
            {game.status === 'won' ? '✳' : game.status === 'lost' ? '✹' : '❋'}
          </div>
          <div>
            <span>TIME</span>
            <strong>{formatTime(game.elapsedMs)}</strong>
          </div>
        </div>
        <p className={styles['status']} role="status">
          {boardStatus()}
        </p>
        <div className={styles['boardFrame']}>
          <div className={styles['boardScroll']}>
            <div
              ref={board}
              data-level={game.difficulty}
              className={`${styles['board']} ${ended ? styles['ended'] : ''}`}
              role="group"
              aria-label={`${game.width} by ${game.height} minefield`}
              aria-hidden={paused}
              onPointerLeave={(event) => { if (event.pointerType !== 'touch') setInspection(null); }}
              onBlur={() => setInspection(null)}
              style={
                {
                  '--columns': game.width,
                  '--board-width': `${game.width * 36}px`,
                } as CSSProperties
              }
            >
              {visible.map((cell, index) => (
                <button
                  key={index}
                  type="button"
                  className={`${styles['cell']} ${typeof cell === 'number' ? styles['revealed'] : ''} ${cell === 'flag' ? styles['flagged'] : ''} ${cell === 'mine' ? styles['mine'] : ''} ${index === game.exploded ? styles['exploded'] : ''}`}
                  data-number={typeof cell === 'number' ? cell : undefined}
                  data-cell={index}
                  data-neighbor={preview?.covered.includes(index) || preview?.flags.includes(index) || undefined}
                  data-inspecting={preview && inspection === index ? true : undefined}
                  data-compare={comparison?.marks.get(index)}
                  aria-label={`${label(cell, index, game.width)}${index === game.exploded ? ', exploded' : ''}${comparison?.marks.has(index) ? ', ' + comparison.marks.get(index) : ''}`}
                  disabled={paused}
                  aria-disabled={ended || paused}
                  tabIndex={focus === index ? 0 : -1}
                  onPointerEnter={(event) => {
                    if (!comparison && event.pointerType !== 'touch') inspect(typeof cell === 'number' && cell > 0 ? index : null);
                  }}
                  onFocus={() => { setFocus(index); if (!comparison) inspect(index); }}
                  onKeyDown={(event) => keyboard(event, index)}
                  onClick={() =>
                    perform({ type: game.cells[index]?.revealed ? 'chord' : mode === 'flag' ? 'flag' : 'reveal', index })
                  }
                  onContextMenu={(event) => {
                    event.preventDefault();
                    perform({ type: 'flag', index });
                  }}
                >
                  {feedback && highlighted.has(index) && (
                    <span
                      key={feedback.id}
                      aria-hidden="true"
                      className={styles['cellPulse']}
                      data-cue={feedback.cue}
                      style={{ animationDelay: pulseDelay(index, feedback.origin, game.width) }}
                    />
                  )}
                  {typeof cell === 'number'
                    ? cell || ''
                    : cell === 'flag'
                      ? '⚑'
                      : cell === 'mine'
                        ? '✹'
                        : cell === 'wrong-flag'
                          ? '×'
                          : ''}
                </button>
              ))}
            </div>
          </div>
          {paused && (
            <div className={styles['pauseOverlay']}>
              <span aria-hidden="true">Ⅱ</span>
              <h2>Game paused</h2>
              <button onClick={togglePause}>Resume game</button>
            </div>
          )}
        </div>
        <div className={styles['progress']}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className={styles['boardFooter']}>
          <span>
            {cleared} / {game.cells.length - game.mines} clear squares
          </span>
          <span>{game.moves} {game.moves === 1 ? 'move' : 'moves'}</span>
        </div>
      </section>
      <div className={styles['instructions']}>
        <p>
          <strong>Reveal</strong> a square or mark it with <strong>Flag</strong> or right-click.
          <br />
          Select a number with matching flags to open its remaining neighbors. Wrong flags can cost you the game.
        </p>
        <details>
          <summary>Keyboard and board controls</summary>
          <p>
            <strong>Keyboard:</strong> arrows to move · Enter / Space to act · F to flag.
            <br />
            Wide boards scroll horizontally and vertically when needed.
            <br />
            <strong>Compare</strong> counts unflagged squares around two numbers. Stripes mean shared squares.
            Counts assume your flags are right. Choose Reveal or Flag to continue.
          </p>
        </details>
      </div>
      <div className={styles['shareRow']}>
        <span>
          Seed {game.seed} ·{' '}
          {game.opening === null
            ? 'Opening not chosen'
            : `Opening ${Math.floor(game.opening / game.width) + 1}, ${(game.opening % game.width) + 1}`}
        </span>
        <button
          onClick={() => {
            void share();
          }}
        >
          Share board
        </button>
      </div>
      <p className={styles['notice']} role="status">
        {notice || 'Progress resets on refresh.'}
      </p>
    </>
  );
}

export function App() {
  const settings = readSettings(useQueryString());
  const root = useRef<HTMLDivElement>(null);
  const [audio] = useState(() => new MineAudio());
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try { return localStorage.getItem(storageKey('minesweeper', 'sound-v1')) !== 'off'; }
    catch { return true; }
  });
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const stopWhenHidden = () => { if (document.hidden) audio.stop(); };
    document.addEventListener('visibilitychange', stopWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden);
      audio.dispose();
    };
  }, [audio]);

  useEffect(() => {
    const exit = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false);
    };
    const fullscreen = () => setExpanded(document.fullscreenElement === root.current);
    document.addEventListener('keydown', exit);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => {
      document.removeEventListener('keydown', exit);
      document.removeEventListener('fullscreenchange', fullscreen);
    };
  }, []);

  function sound(cue: SoundCue) {
    audio.setEnabled(soundEnabled);
    void audio.play(cue);
  }

  function toggleSound() {
    const enabled = !soundEnabled;
    setSoundEnabled(enabled);
    audio.setEnabled(enabled);
    if (enabled) void audio.play('reveal');
    try { localStorage.setItem(storageKey('minesweeper', 'sound-v1'), enabled ? 'on' : 'off'); }
    catch { /* A blocked preference store still permits this session's control. */ }
  }

  async function expand() {
    if (expanded) {
      setExpanded(false);
      if (document.fullscreenElement === root.current) await document.exitFullscreen().catch(() => undefined);
    } else {
      setExpanded(true);
      await root.current?.requestFullscreen?.().catch(() => undefined);
    }
  }

  function keepExpandedFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!expanded || event.key !== 'Tab') return;
    const targets = [...event.currentTarget.querySelectorAll<HTMLElement>('button, summary, [href]')]
      .filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
    const first = targets[0];
    const last = targets.at(-1);
    if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} onKeyDown={keepExpandedFocus}>
      <div className={styles['content']}>

        <div className={styles['difficulties']} role="group" aria-label="Difficulty">
          {(Object.keys(difficulties) as Difficulty[]).map((level) => (
            <button
              key={level}
              aria-pressed={level === settings.difficulty}
              onClick={() => {
                if (level === settings.difficulty) return;
                sound('restart');
                updateQuery(
                  { level: level === 'meadow' ? null : level, seed: newSeed(), open: null },
                  'push',
                );
              }}
            >
              <strong>{difficulties[level].title}</strong>
              <span>
                {difficulties[level].width} × {difficulties[level].height} ·{' '}
                {difficulties[level].mines} mines
              </span>
            </button>
          ))}
        </div>
        <Session
          key={`${settings.difficulty}:${settings.seed}:${settings.noGuess}`}
          settings={settings}
          sound={sound}
          soundEnabled={soundEnabled}
          toggleSound={toggleSound}
          expanded={expanded}
          expand={() => { void expand(); }}
        />
      </div>
    </div>
  );
}

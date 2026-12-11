import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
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
import styles from './styles.module.css';

function newSeed(): string {
  return String(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0);
}

function label(cell: VisibleCell, index: number, width: number): string {
  const position = `Row ${Math.floor(index / width) + 1}, column ${(index % width) + 1}`;
  return `${position}: ${typeof cell === 'number' ? (cell ? `${cell} adjacent mines` : 'clear') : cell === 'covered' ? 'covered' : cell === 'flag' ? 'flagged' : cell === 'wrong-flag' ? 'incorrect flag' : 'mine'}`;
}

function Session({ settings }: { settings: Settings }) {
  const [game, setGame] = useState(() => startSession(settings));
  const [mode, setMode] = useState<'reveal' | 'flag'>('reveal');
  const [paused, setPaused] = useState(false);
  const [focus, setFocus] = useState(settings.opening ?? 0);
  const [notice, setNotice] = useState('');
  const board = useRef<HTMLDivElement>(null);
  const playing = game.status === 'playing';
  const ended = game.status === 'won' || game.status === 'lost';
  const visible = visibleCells(game);
  const flags = game.cells.filter((cell) => cell.flagged).length;
  const cleared = game.cells.filter((cell) => cell.revealed && !cell.mine).length;
  const percent = Math.round((cleared / (game.cells.length - game.mines)) * 100);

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

  function perform(action: Action): void {
    if (paused || ended) return;
    const next = act(game, action);
    if (
      next === game &&
      action.type === 'flag' &&
      flags === game.mines &&
      !game.cells[action.index]?.flagged
    )
      setNotice('All flags are placed. Remove one before placing another.');
    else setNotice('');
    setGame(next);
    if (game.opening === null && next.opening !== null)
      updateQuery({ seed: String(settings.seed), open: String(next.opening) }, 'replace');
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      perform({ type: 'flag', index });
      return;
    }
    const directions: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -game.width,
      ArrowDown: game.width,
    };
    const delta = directions[event.key];
    let next: number;
    if (delta !== undefined) next = Math.max(0, Math.min(game.cells.length - 1, index + delta));
    else if (event.key === 'Home') next = Math.floor(index / game.width) * game.width;
    else if (event.key === 'End')
      next = Math.floor(index / game.width) * game.width + game.width - 1;
    else return;
    event.preventDefault();
    setFocus(next);
    board.current?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus();
  }

  async function share(): Promise<void> {
    updateQuery(
      {
        seed: String(settings.seed),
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

  function replayBoard() {
    setGame(startSession(settings));
    setPaused(false);
    setFocus(settings.opening ?? 0);
    setNotice('Same board, a fresh start.');
  }

  const status = paused
    ? 'Take your time. The meadow can wait.'
    : game.status === 'ready'
      ? 'Your first move is always a clear opening.'
      : game.status === 'won'
        ? 'A clean sweep. Beautifully done.'
        : game.status === 'lost'
          ? 'One mine too many. Give it another go.'
          : 'Follow the numbers. Trust your deductions.';
  return (
    <>
      <div className={styles['gameBar']}>
        <div className={styles['mode']} role="group" aria-label="Cell action">
          <button aria-pressed={mode === 'reveal'} onClick={() => setMode('reveal')}>
            Reveal
          </button>
          <button aria-pressed={mode === 'flag'} onClick={() => setMode('flag')}>
            ⚑ Flag
          </button>
        </div>
        <div className={styles['gameActions']}>
          <button disabled={!playing} onClick={() => setPaused((value) => !value)}>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={replayBoard}>Replay board</button>
          <button
            className={styles['primary']}
            onClick={() => updateQuery({ seed: newSeed(), open: null }, 'push')}
          >
            New board
          </button>
        </div>
      </div>
      <section className={styles['game']} aria-label="Minesweeper game">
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
          {status}
        </p>
        <div className={styles['boardFrame']}>
          <div className={styles['boardScroll']}>
            <div
              ref={board}
              className={`${styles['board']} ${ended ? styles['ended'] : ''}`}
              role="group"
              aria-label={`${game.width} by ${game.height} minefield`}
              aria-hidden={paused}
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
                  aria-label={label(cell, index, game.width)}
                  disabled={paused || ended}
                  tabIndex={focus === index ? 0 : -1}
                  onFocus={() => setFocus(index)}
                  onKeyDown={(event) => keyboard(event, index)}
                  onClick={() =>
                    perform({ type: game.cells[index]?.revealed ? 'chord' : mode, index })
                  }
                  onContextMenu={(event) => {
                    event.preventDefault();
                    perform({ type: 'flag', index });
                  }}
                >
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
              <h2>A little breather.</h2>
              <button onClick={() => setPaused(false)}>Resume game</button>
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
          <span>{game.moves} moves</span>
        </div>
      </section>
      <div className={styles['instructions']}>
        <p>
          <strong>Click</strong> to reveal · <strong>Right-click</strong> or use Flag mode to mark.
          <br />
          Click a revealed number to open its neighbors when enough flags are placed.
        </p>
        <p>
          <strong>Keyboard:</strong> arrows to move · Enter / Space to act · F to flag.
          <br />
          Wide boards scroll horizontally on small screens.
        </p>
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
        {notice || 'Fresh games, no streaks. Some boards require a guess.'}
      </p>
    </>
  );
}

export function App() {
  const settings = readSettings(useQueryString());
  return (
    <div className={styles['root']}>
      <div className={styles['content']}>
        <header className={styles['header']}>
          <p>ONE SQUARE AT A TIME</p>
          <h1>
            Minesweeper<span>✳</span>
          </h1>
          <p>A little risk. A little reason. One more round.</p>
        </header>
        <div className={styles['difficulties']} role="group" aria-label="Difficulty">
          {(Object.keys(difficulties) as Difficulty[]).map((level) => (
            <button
              key={level}
              aria-pressed={level === settings.difficulty}
              onClick={() =>
                updateQuery(
                  { level: level === 'meadow' ? null : level, seed: newSeed(), open: null },
                  'push',
                )
              }
            >
              <strong>{difficulties[level].title}</strong>
              <span>
                {difficulties[level].width} × {difficulties[level].height} ·{' '}
                {difficulties[level].mines} mines
              </span>
            </button>
          ))}
        </div>
        <Session key={`${settings.difficulty}:${settings.seed}`} settings={settings} />
      </div>
    </div>
  );
}

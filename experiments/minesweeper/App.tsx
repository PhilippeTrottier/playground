import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import {
  act,
  advance,
  difficulties,
  formatTime,
  neighbors,
  readSettings,
  startSession,
  visibleCells,
} from './core.ts';
import type { Action, Difficulty, Settings, VisibleCell } from './core.ts';
import { MineAudio } from './audio.ts';
import { actionFeedback, nextCell } from './feedback.ts';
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

function Session({ settings, sound, soundEnabled, toggleSound, expand, expanded }: {
  settings: Settings;
  sound: (cue: SoundCue) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  expand: () => void;
  expanded: boolean;
}) {
  const [game, setGame] = useState(() => startSession(settings));
  const [mode, setMode] = useState<'reveal' | 'flag'>('reveal');
  const [paused, setPaused] = useState(false);
  const [focus, setFocus] = useState(settings.opening ?? 0);
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<ReturnType<typeof actionFeedback> & { id: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const playing = game.status === 'playing';
  const ended = game.status === 'won' || game.status === 'lost';
  const visible = visibleCells(game);
  const highlighted = new Set(feedback?.cells);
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
    const response = actionFeedback(game, next, action);
    setFeedback((previous) => ({ ...response, id: (previous?.id ?? 0) + 1 }));
    sound(response.cue);
    if (
      next === game &&
      action.type === 'flag' &&
      flags === game.mines &&
      !game.cells[action.index]?.flagged
    )
      setNotice('All flags are placed. Remove one before placing another.');
    else if (next === game && action.type === 'chord')
      setNotice(neighbors(action.index, game.width, game.height).some((index) =>
        !game.cells[index]?.revealed && !game.cells[index]?.flagged)
        ? 'Adjacent flags must match the number before opening its covered neighbors.'
        : 'No covered neighbors remain.');
    else if (next === game && action.type === 'flag')
      setNotice('A revealed square cannot be flagged.');
    else if (next === game && action.type === 'reveal' && game.cells[action.index]?.flagged)
      setNotice('Remove this flag before revealing the square.');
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
    setGame(startSession({ ...settings, opening: game.opening }));
    setPaused(false);
    setFocus(game.opening ?? 0);
    setFeedback(null);
    setNotice('Board restarted.');
    sound('restart');
  }

  function togglePause() {
    sound(paused ? 'resume' : 'pause');
    setPaused((value) => !value);
  }

  const status = paused
    ? 'Paused'
    : game.status === 'ready'
      ? 'Open a square to start. Your first opening is safe.'
      : game.status === 'won'
        ? 'All safe squares revealed.'
        : game.status === 'lost'
          ? 'Mine hit. Replay or choose a new board.'
          : 'Reveal every safe square.';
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
                  aria-label={`${label(cell, index, game.width)}${index === game.exploded ? ', exploded' : ''}`}
                  disabled={paused}
                  aria-disabled={ended || paused}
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
          <strong>Click</strong> to reveal · <strong>Right-click</strong> or use Flag mode to mark.
          <br />
          Click a revealed number to open its neighbors when enough flags are placed.
        </p>
        <details>
          <summary>Keyboard and board controls</summary>
          <p>
            <strong>Keyboard:</strong> arrows to move · Enter / Space to act · F to flag.
            <br />
            Wide boards scroll horizontally and vertically when needed.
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
        {notice || 'Some boards require a guess. Progress resets on refresh.'}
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
          key={`${settings.difficulty}:${settings.seed}`}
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

import { useCallback, useEffect, useRef, useState } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import { act, createGame, snapshot, stepSeconds, tick } from './core.ts';
import type { Action, Difficulty, Game } from './core.ts';
import { createAudio } from './audio.ts';
import type { FactoryScene } from './scene.ts';
import styles from './styles.module.css';

function copy(game: Game): Game { return { ...game, held: { ...game.held }, collected: [...game.collected], stamps: [...game.stamps], lifts: game.lifts.map((lift) => ({ ...lift })), events: [...game.events] }; }
function clock(seconds: number) { return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`; }
function retryCount(count: number) { return `${count} ${count === 1 ? 'retry' : 'retries'}`; }
function newSeed() { return crypto.getRandomValues(new Uint32Array(1))[0]! % 999999 + 1; }
function isWon(game: Game) { return game.phase === 'won'; }
const muteKey = storageKey('second-shift', 'mute');
function readMute() { try { return localStorage.getItem(muteKey) === 'true'; } catch { return false; } }
function settings(seed: number, difficulty: Difficulty) { updateQuery({ seed: String(seed), mode: difficulty }, 'push'); }
export function App() {
  const query = new URLSearchParams(useQueryString());
  const raw = Number(query.get('seed'));
  const seed = Number.isSafeInteger(raw) && raw > 0 && raw <= 999999 ? raw : 1977;
  const difficulty = query.get('mode') === 'overtime' ? 'overtime' : 'standard';
  return <Factory key={`${seed}:${difficulty}`} seed={seed} difficulty={difficulty} />;
}
function Factory({ seed, difficulty }: { seed: number; difficulty: Difficulty }) {
  const live = useRef(createGame(0, seed, difficulty));
  const [game, setGame] = useState(() => createGame(0, seed, difficulty));
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(readMute);
  const [expanded, setExpanded] = useState(false);
  const [best, setBest] = useState<{ stamps: number; retries: number; time: number } | null>(null);
  const host = useRef<HTMLDivElement>(null), focus = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const scene = useRef<FactoryScene | null>(null), audio = useRef<ReturnType<typeof createAudio> | null>(null);
  const accumulator = useRef(0);
  const dispatch = useCallback((action: Action) => {
    audio.current?.activate();
    if (act(live.current, action)) {
      if (['start', 'pause', 'retry', 'restart', 'next'].includes(action)) accumulator.current = 0;
      if (action === 'restart') audio.current?.reset();
      audio.current?.pause(live.current.paused);
      audio.current?.consume(live.current.events);
      setGame(copy(live.current));
    }
  }, []);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false, refresh = 0;
    const engine = createAudio(); engine.mute(readMute()); audio.current = engine;
    void import('./scene.ts').then(({ createFactoryScene }) => {
      if (disposed) return;
      scene.current = createFactoryScene(element, {
        read: () => ({ game: live.current, alpha: live.current.paused || live.current.phase !== 'playing' ? 1 : accumulator.current / stepSeconds }),
        advance: (seconds) => {
          const current = live.current;
          if (current.phase !== 'playing' || current.paused) { accumulator.current = 0; return; }
          const serial = current.serial;
          accumulator.current = Math.min(accumulator.current + seconds, stepSeconds * 8);
          while (accumulator.current >= stepSeconds) { tick(current); accumulator.current -= stepSeconds; }
          engine.consume(current.events);
          element.dataset['audio'] = JSON.stringify(engine.counts);
          if (isWon(current)) setBest((previous) => !previous || current.totalStamps > previous.stamps || (current.totalStamps === previous.stamps && (current.retries < previous.retries || (current.retries === previous.retries && current.totalTime < previous.time))) ? { stamps: current.totalStamps, retries: current.retries, time: current.totalTime } : previous);
          refresh += seconds;
          if (refresh >= .08 || serial !== current.serial) { refresh = 0; setGame(copy(current)); }
        },
        fail: (message) => { if (live.current.phase === 'playing' && !live.current.paused) act(live.current, 'pause'); engine.pause(true); setError(message); setGame(copy(live.current)); },
      });
    }).catch(() => { if (!disposed) setError('WebGL 2 is unavailable. Enable graphics acceleration, then reload.'); });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; engine.dispose(); audio.current = null; };
  }, []);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (event.target instanceof HTMLButtonElement && (key === ' ' || key === 'enter')) return;
      let action: Action | undefined;
      if (key === 'arrowleft' || key === 'a') action = 'left';
      if (key === 'arrowright' || key === 'd') action = 'right';
      if (!event.repeat && [' ', 'arrowup', 'w'].includes(key)) action = 'jump';
      if (!event.repeat && (key === 'x' || key === 'shift')) action = 'reverse';
      if (!event.repeat && (key === 'p' || key === 'escape')) action = 'pause';
      if (!event.repeat && key === 'r') action = 'retry';
      if (action && live.current.phase === 'playing') { event.preventDefault(); dispatch(action); }
    }
    function keyup(event: KeyboardEvent) { const key = event.key.toLowerCase(); if (key === 'arrowleft' || key === 'a') dispatch('left-up'); if (key === 'arrowright' || key === 'd') dispatch('right-up'); }
    function blur() { if (live.current.phase === 'playing' && !live.current.paused) dispatch('pause'); }
    function visibility() { if (document.hidden) blur(); }
    function fullscreen() { setExpanded(document.fullscreenElement === root.current); }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup); window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility); document.addEventListener('fullscreenchange', fullscreen);
    return () => { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility); document.removeEventListener('fullscreenchange', fullscreen); };
  }, [dispatch]);
  function play(action: Action) { focus.current?.focus({ preventScroll: true }); dispatch(action); }
  function toggleSound() {
    audio.current?.activate(); audio.current?.mute(!muted); setMuted(!muted);
    try { localStorage.setItem(muteKey, String(!muted)); } catch { /* Sound still changes for this session. */ }
  }
  async function immerse() {
    if (document.fullscreenElement) { await document.exitFullscreen(); setExpanded(false); }
    else if (expanded) setExpanded(false);
    else { setExpanded(true); try { await root.current?.requestFullscreen(); } catch { /* Expanded view is the fallback. */ } }
  }
  function directionButton(direction: 'left' | 'right') {
    return <button className={`${styles['move']} ${game.held[direction] ? styles['held'] : ''}`} aria-label={`Move ${direction} (hold)`} disabled={!playing || game.paused || !!error}
      onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); play(direction); }}
      onPointerUp={() => dispatch(`${direction}-up`)} onPointerCancel={() => dispatch(`${direction}-up`)} onLostPointerCapture={() => dispatch(`${direction}-up`)}
      onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); dispatch(direction); } }}
      onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); dispatch(`${direction}-up`); } }}
      onBlur={() => dispatch(`${direction}-up`)}>{direction === 'left' ? '←' : '→'}</button>;
  }
  const room = game.course[game.room]!, playing = game.phase === 'playing', clear = game.phase === 'room-clear' || game.phase === 'won';
  const count = game.collected.filter(Boolean).length;
  const nearbyLift = room.platforms[game.grounded]?.lift;
  const cue = count === room.cogs.length ? 'All cogs aboard · loading door →' : nearbyLift ? 'X reverses this lift' : game.time < 5 ? '← → move · Space jump · X reverse machinery' : game.message;
  return <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
    <div className={styles['stage']} ref={focus} tabIndex={-1} aria-label="Factory play area. Arrows move, Space jumps, X reverses machinery, P pauses, R retries.">
      <div className={styles['scene']} ref={host} role="img" aria-label="A brass robot crosses conveyors and coral lifts. Gold cogs float above decks; coral saws sit in the gaps. The loading door opens when every cog is collected." />
      <div className={styles['hud']}>
        <div className={styles['floor']}><small>FLOOR {game.room + 1} / {game.course.length}</small><strong>{room.name}</strong></div>
        <span className={styles['cogs']} aria-label={`${count} of ${room.cogs.length} cogs collected`}><span className={styles['cogIcon']} aria-hidden="true">✹ </span>{count}<small> / {room.cogs.length}</small></span>
        <button aria-label={game.paused ? 'Resume game' : 'Pause game'} disabled={!playing || !!error} onClick={() => play('pause')}>{game.paused ? '▶' : 'Ⅱ'}</button>
        <button aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} onClick={toggleSound}><span className={styles['soundText']}>{muted ? 'Sound off' : 'Sound on'}</span><span className={styles['soundIcon']} aria-hidden="true">{muted ? '♪×' : '♪'}</span></button>
        <button aria-label={expanded ? 'Exit full view' : 'Enter full view'} onClick={() => { void immerse(); }}>{expanded ? '↙' : '⛶'}</button>
      </div>
      <div className={styles['floorStatus']}><span>{game.checkpoint ? '⚑ Saved' : '⚐ Checkpoint ahead'}</span><span>◇ {game.totalStamps} / 12 aerial stamps</span><span>{difficulty === 'overtime' ? 'Overtime' : 'Standard'} · #{seed}</span></div>
      <p className={styles['cue']} role="status" aria-live="polite">{playing && !game.paused ? cue : ''}</p>
      {game.flash > 0 && <div className={styles['respawn']} aria-hidden="true">↺ Cogs kept</div>}
      {game.phase === 'ready' && !error && <section className={styles['card']}>
        <h2>Collect. Jump. Deliver.</h2><p>Collect every gold cog and reach each loading door. X reverses belts and lifts. High mint diamonds are optional aerial stamps.</p>
        <label>Shift <select aria-label="Difficulty" value={difficulty} onChange={(event) => settings(seed, event.target.value as Difficulty)}><option value="standard">Standard · wider decks</option><option value="overtime">Overtime · longer gaps</option></select></label>
        <button className={styles['primary']} onClick={() => play('start')}>Clock in →</button>
        <button className={styles['secondary']} onClick={() => settings(newSeed(), difficulty)}>New layout</button>
        <small>Unlimited retries · no countdown</small>
      </section>}
      {game.paused && !error && <section className={styles['card']}><h2>Paused</h2><p>{clock(game.totalTime)} played · {retryCount(game.retries)}</p>
        <button className={styles['primary']} onClick={() => play('pause')}>Resume ▶</button>
        <button className={styles['secondary']} onClick={() => { play('pause'); play('retry'); }}>Retry from flag</button>
        <button className={styles['secondary']} onClick={() => play('restart')}>Restart this shift</button>
      </section>}
      {clear && !error && <section className={styles['card']}><span className={styles['medal']} aria-hidden="true">✹</span><h2>{game.phase === 'won' ? 'Shift delivered' : 'Floor delivered'}</h2>
        <p>{game.totalCogs} cogs · {game.totalStamps} / 12 stamps<br />{clock(game.totalTime)} played · {retryCount(game.retries)}</p>
        {game.phase === 'won' && <p>{game.totalStamps === 12 && game.retries === 0 ? 'Full stamp book. Clean shift.' : 'Replay for more stamps and fewer retries.'}{best && <small>Session best: {best.stamps} stamps · {retryCount(best.retries)} · {clock(best.time)}</small>}</p>}
        <button className={styles['primary']} onClick={() => play(game.phase === 'won' ? 'restart' : 'next')}>{game.phase === 'won' ? 'Replay this shift' : 'Next floor →'}</button>
        {game.phase === 'won' && <><button className={styles['secondary']} onClick={() => settings(newSeed(), difficulty)}>New layout</button><button className={styles['secondary']} onClick={() => settings(seed, difficulty === 'standard' ? 'overtime' : 'standard')}>Switch to {difficulty === 'standard' ? 'Overtime' : 'Standard'}</button></>}
      </section>}
      {error && <section className={styles['card']} role="alert"><h2>Graphics unavailable</h2><p>{error}</p><button className={styles['primary']} onClick={() => window.location.reload()}>Reload</button></section>}
    </div>
    <div className={styles['controls']}>
      <div className={styles['movement']}>{directionButton('left')}{directionButton('right')}<kbd>← → / A D</kbd></div>
      <button className={styles['jump']} disabled={!playing || game.paused || !!error} onClick={() => play('jump')}>↑ Jump <kbd>SPACE</kbd></button>
      <button className={`${styles['reverse']} ${game.direction === -1 ? styles['reversed'] : ''}`} disabled={!playing || game.paused || !!error} aria-pressed={game.direction === -1} onClick={() => play('reverse')}>⇄ Reverse <kbd>X</kbd></button>
      <button className={styles['retry']} disabled={!playing || game.paused || !!error} aria-label="Retry from flag" onClick={() => play('retry')}>↺ <kbd>R</kbd></button>
    </div>
  </div>;
}

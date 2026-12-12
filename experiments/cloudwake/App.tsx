import { useCallback, useEffect, useRef, useState } from 'react';
import { act, boundaryWarning, createGame, gateCount, sector, snapshot, stepSeconds, tick } from './core.ts';
import type { Action, Game } from './core.ts';
import { FlightAudio } from './audio.ts';
import type { FlightScene } from './scene.ts';
import styles from './styles.module.css';

function copy(game: Game): Game { return { ...game, gates: game.gates.map((gate) => ({ ...gate })) }; }

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const lift = useRef<HTMLButtonElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const scene = useRef<FlightScene | null>(null);
  const accumulator = useRef(0);
  const holds = useRef(new Set<string | number>());
  const [error, setError] = useState('');
  const [sound, setSound] = useState(true);
  const soundEnabled = useRef(true);
  const audio = useRef(new FlightAudio());
  const [expanded, setExpanded] = useState(false);

  const unlock = useCallback(async () => {
    if (!soundEnabled.current) return false;
    const result = await audio.current.unlock();
    if (result === 'cancelled' || !soundEnabled.current) return false;
    if (result === 'ready') audio.current.sync(live.current);
    else { soundEnabled.current = false; setSound(false); }
    return result === 'ready';
  }, []);
  async function toggleSound() {
    soundEnabled.current = !soundEnabled.current;
    setSound(soundEnabled.current);
    if (!soundEnabled.current) await audio.current.dispose();
    else if (await unlock()) audio.current.play('clear');
  }
  const dispatch = useCallback((action: Action) => {
    if (!act(live.current, action)) return;
    if (action === 'pause' || action === 'launch') holds.current.clear();
    audio.current.sync(live.current);
    if (action === 'launch') {
      accumulator.current = 0;
      void unlock().then((ready) => { if (ready && live.current.phase === 'flying' && !live.current.paused) audio.current.play('launch'); });
    } else if (action === 'press' || action === 'release') {
      if (live.current.phase === 'flying' && !live.current.paused) audio.current.play(action === 'press' ? 'lift' : 'glide');
    } else if (action === 'pause') { accumulator.current = 0; audio.current.silence(); if (!live.current.paused) audio.current.sync(live.current); }
    setGame(copy(live.current));
  }, [unlock]);
  const hold = useCallback((source: string | number) => {
    if (live.current.phase !== 'flying' || live.current.paused) return;
    holds.current.add(source);
    dispatch('press');
  }, [dispatch]);
  const release = useCallback((source: string | number) => {
    if (holds.current.delete(source) && !holds.current.size) dispatch('release');
  }, [dispatch]);
  function restart(newSky = false) {
    let seed = live.current.seed;
    if (newSky) {
      const draw = crypto.getRandomValues(new Uint32Array(1))[0]! % 99999 + 1;
      seed = draw === seed ? draw % 99999 + 1 : draw;
    }
    live.current = createGame(seed); accumulator.current = 0;
    audio.current.sync(live.current); audio.current.play('restart');
    setGame(copy(live.current));
  }
  async function toggleExpanded() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false); return;
    }
    try { await root.current?.requestFullscreen(); } catch { /* Expanded view also works without Fullscreen API support. */ }
    setExpanded(true);
  }
  useEffect(() => {
    function fullscreen() { setExpanded(!!document.fullscreenElement); }
    document.addEventListener('fullscreenchange', fullscreen);
    return () => document.removeEventListener('fullscreenchange', fullscreen);
  }, []);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let refresh = 0;
    void import('./scene.ts').then(({ createFlightScene }) => {
      if (disposed) return;
      scene.current = createFlightScene(element, {
        read: () => ({ game: live.current, interpolation: accumulator.current / stepSeconds }),
        fail: (message) => {
          if (live.current.phase === 'flying' && !live.current.paused) act(live.current, 'pause');
          audio.current.silence(); setError(message); setGame(copy(live.current));
        },
        advance: (dt) => {
          const current = live.current;
          if (current.phase !== 'flying' || current.paused) { accumulator.current = 0; return; }
          accumulator.current = Math.min(accumulator.current + dt, stepSeconds * 8);
          const serial = current.eventSerial;
          while (accumulator.current >= stepSeconds && current.phase === 'flying') {
            const before = current.eventSerial;
            tick(current); accumulator.current -= stepSeconds;
            if (current.eventSerial !== before) audio.current.play(current.event || 'clear');
          }
          audio.current.sync(current);
          refresh += dt;
          if (refresh >= .06 || current.eventSerial !== serial) { refresh = 0; setGame(copy(current)); }
        },
      });
    }).catch(() => {
      if (!disposed) { audio.current.silence(); setError('This flight needs WebGL 2. Enable graphics acceleration or try a modern browser, then reload.'); }
    });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; };
  }, []);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && expanded && !document.fullscreenElement) { setExpanded(false); return; }
      if ((event.key.toLowerCase() === 'p' || event.key === 'Escape') && live.current.phase === 'flying') {
        event.preventDefault(); if (!event.repeat) dispatch('pause'); return;
      }
      if (event.key === ' ' && event.target instanceof HTMLButtonElement && event.target !== lift.current) return;
      if (event.key === ' ' || event.key === 'ArrowUp' || event.key === 'Enter' && event.target === lift.current) {
        if (live.current.phase !== 'flying' || live.current.paused) return;
        event.preventDefault(); if (!event.repeat) hold(event.key);
      }
    }
    function keyup(event: KeyboardEvent) { release(event.key); }
    function blur() { if (live.current.phase === 'flying' && !live.current.paused) dispatch('pause'); }
    function visibility() { if (document.hidden) { blur(); audio.current.silence(); } }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility);
    };
  }, [dispatch, expanded, hold, release]);
  useEffect(() => { const flightAudio = audio.current; return () => { void flightAudio.dispose(); }; }, []);
  useEffect(() => {
    const button = game.phase === 'flying' && !game.paused ? lift.current : primary.current;
    button?.focus({ preventScroll: true });
  }, [game.phase, game.paused]);

  const flying = game.phase === 'flying';
  const ended = game.phase === 'won' || game.phase === 'lost';
  const next = game.gates[game.passed];
  const warning = flying && !game.paused ? boundaryWarning(game) : null;
  const movement = game.velocity > .15 ? 'Climbing ↑' : game.velocity < -.15 ? 'Descending ↓' : 'Level';
  const instruction = game.paused ? 'Flight paused' : movement + (game.held ? ' · release to descend' : ' · hold to climb');
  function pointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!flying || game.paused || error || event.button !== 0) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    lift.current?.focus({ preventScroll: true }); hold(event.pointerId);
  }
  function pointerUp(event: React.PointerEvent<HTMLElement>) { release(event.pointerId); }

  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={`${styles['stage']} ${game.cooldown > 0 ? styles['hit'] : ''}`}>
        <div className={styles['scene']} ref={host}
          onPointerDown={(event) => { if (!(event.target instanceof HTMLButtonElement)) pointerDown(event); }}
          onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}
          role="img" aria-label="Golden glider above a cloud sea. Colorful hoops climb, dive, and sway ahead. Hold to climb; release to descend." />
        <div className={styles['dashboard']} aria-label="Flight status">
          <div className={styles['hull']} aria-label={`${game.hearts} of 3 hull remaining`}><span>HULL</span><strong>{'♥'.repeat(game.hearts)}<i>{'♡'.repeat(3 - game.hearts)}</i></strong></div>
          <div><span>HOOPS</span><strong>{game.passed}<small> / {gateCount}</small></strong></div>
          <div><span>SCORE</span><strong>{String(game.score).padStart(4, '0')}</strong></div>
          <button className={styles['sound']} onClick={() => { void toggleSound(); }} aria-label={sound ? 'Mute sound' : 'Enable sound'} aria-pressed={sound}>{sound ? '♫ On' : '♪ Off'}</button>
          <button className={styles['expand']} onClick={() => { void toggleExpanded(); }} aria-label={expanded ? 'Exit expanded view' : 'Expand flight view'}>{expanded ? '↙' : '⛶'}</button>
        </div>
        <div className={styles['courseLabel']}><span className={styles['dot']} />{game.phase === 'ready' ? '18-HOOP VOYAGE' : game.phase === 'lost' ? 'FLIGHT ENDED' : ended ? 'LANDFALL' : game.paused ? 'FLIGHT PAUSED' : sector(game.passed)}<small>SKY {String(game.seed).padStart(3, '0')}</small></div>
        <div className={styles['route']} aria-label="Course progress">{game.gates.map((gate, index) => <span key={index} className={`${gate.result === 'clear' ? styles['cleared'] : gate.result === 'hit' ? styles['missed'] : ''} ${index === game.passed ? styles['next'] : ''}`} title={`Hoop ${index + 1}: ${gate.result}`}>{gate.collected ? '✦' : gate.result === 'hit' ? '×' : '·'}</span>)}</div>
        {warning && (
          <div className={styles['warning']} data-edge={warning}>
            {warning === 'low' ? '↑ Cloud bank' : '↓ Ceiling'}
          </div>
        )}
        {game.phase === 'ready' && !error && (
          <section className={styles['intro']}>
            <h2>Thread 18 hoops</h2>
            <p>Stay between the cloud bank and ceiling. Each strike costs a heart.</p>
            <button ref={primary} className={styles['launch']} onClick={() => dispatch('launch')}>Launch glider <span>↗</span></button>
            <button className={styles['quiet']} onClick={() => restart(true)}>Change sky</button>
            <small>✦ Sparks +75 · Chain hoops for more.</small>
          </section>
        )}
        {game.paused && !error && (
          <section className={styles['outcome']}>
            <span className={styles['outcomeIcon']}>Ⅱ</span><h2>Flight paused.</h2>
            <p>{game.passed} of {gateCount} hoops · {game.hearts} hull hearts</p>
            <button ref={primary} className={styles['launch']} onClick={() => dispatch('pause')}>Resume flight ↗</button>
            <button className={styles['quiet']} onClick={() => restart()}>Start over</button>
          </section>
        )}
        {ended && !error && (
          <section className={styles['outcome']}>
            <span className={styles['outcomeIcon']}>{game.phase === 'won' ? '☀' : '↺'}</span>
            <h2>{game.phase === 'won' ? 'Landfall!' : 'Hull lost.'}</h2>
            <p>{game.phase === 'won' ? `${game.cleared} clean hoops · ${game.sparks} sparks` : `${game.passed} of ${gateCount} hoops reached`}<br />Best clean chain: {game.bestStreak}</p>
            <strong className={styles['finalScore']}>{game.score}<small>points</small></strong>
            <button ref={primary} className={styles['launch']} onClick={() => restart()}>Fly this sky again ↗</button>
            <button className={styles['quiet']} onClick={() => restart(true)}>Find a new sky</button>
          </section>
        )}
        {error && <div className={styles['outcome']} role="alert"><h2>The sky couldn’t open.</h2><p>{error}</p><button className={styles['launch']} onClick={() => window.location.reload()}>Reload sky</button></div>}
        {flying && !game.paused && <div className={styles['flightNote']} aria-hidden="true">{next ? `HOOP ${game.passed + 1} · ${Math.max(0, Math.round(next.distance - game.distance))} m${game.streak > 1 ? ` · ${game.streak} CLEAN CHAIN` : ''}` : 'LANDFALL AHEAD'}</div>}
      </div>
      <div className={styles['controls']}>
        <div className={styles['guidance']}><strong>{flying ? instruction : 'Hold to climb. Release to descend.'}</strong><span>Space / ↑ or hold the sky · P / Esc to pause</span></div>
        <button ref={lift} className={`${styles['lift']} ${game.held ? styles['lifting'] : ''}`}
          disabled={!flying || game.paused || !!error} aria-pressed={game.held} aria-label={game.held ? 'Release to descend' : 'Hold to climb'}
          onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}>
          <span>↑</span>{game.held ? 'Lift on' : 'Hold to climb'}
        </button>
        <button className={styles['pause']} disabled={!flying || !!error} aria-label={game.paused ? 'Resume flight' : 'Pause flight'} onClick={() => dispatch('pause')}>{game.paused ? '▶' : 'Ⅱ'}</button>
      </div>
      <div className={styles['status']} role="status" aria-live="polite">{game.paused ? 'Flight paused.' : game.phase === 'ready' ? (sound ? 'Sound starts on launch.' : 'Sound muted.') : game.message}</div>
    </div>
  );
}

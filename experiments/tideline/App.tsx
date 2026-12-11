import { useCallback, useEffect, useRef, useState } from 'react';
import { act, createGame, duration, initializePhysics, Run, snapshot, stepSeconds } from './core.ts';
import type { Game, Input } from './core.ts';
import styles from './styles.module.css';

function copy(game: Game): Game { return { ...game, cores: game.cores.map((core) => ({ ...core })) }; }
const directions: Record<string, { x: number; z: number }> = {
  ArrowUp: { x: 0, z: -1 }, w: { x: 0, z: -1 }, ArrowDown: { x: 0, z: 1 }, s: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 }, a: { x: -1, z: 0 }, ArrowRight: { x: 1, z: 0 }, d: { x: 1, z: 0 },
};

export function App() {
  const [game, setGame] = useState(createGame);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLDivElement>(null);
  const run = useRef<Run | null>(null);
  const keys = useRef(new Set<string>());
  const boost = useRef(false);
  const accumulator = useRef(0);
  const clearInput = useCallback(() => { keys.current.clear(); boost.current = false; accumulator.current = 0; }, []);

  const dispatch = useCallback((action: 'start' | 'pause') => {
    const current = run.current?.game;
    if (!current || !act(current, action)) return;
    clearInput(); setGame(copy(current));
    if (current.phase === 'playing') focus.current?.focus({ preventScroll: true });
  }, [clearInput]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let scene: { dispose(): void } | undefined;
    let refresh = 0;
    void Promise.all([initializePhysics(), import('./scene.ts')]).then(([, { createScene }]) => {
      if (disposed) return;
      run.current = new Run();
      scene = createScene(element, {
        read: () => ({ game: run.current!.game, alpha: accumulator.current / stepSeconds }),
        advance: (dt) => {
          const active = run.current;
          if (!active || active.game.phase !== 'playing') { accumulator.current = 0; return; }
          const serial = active.game.eventSerial;
          const input: Input = { x: 0, z: 0 };
          for (const key of keys.current) { const direction = directions[key]; if (direction) { input.x += direction.x; input.z += direction.z; } }
          accumulator.current = Math.min(accumulator.current + dt, stepSeconds * 5);
          while (accumulator.current >= stepSeconds && active.game.phase === 'playing') {
            input.boost = boost.current; boost.current = false;
            active.step(input); accumulator.current -= stepSeconds;
          }
          refresh += dt;
          if (refresh >= .08 || active.game.eventSerial !== serial) { setGame(copy(active.game)); refresh = 0; }
        },
        fail: (message) => {
          if (run.current?.game.phase === 'playing') act(run.current.game, 'pause');
          clearInput(); setError(message);
        },
      });
      setLoaded(true);
    }).catch(() => {
      if (!disposed) {
        run.current?.dispose(); run.current = null;
        setError('This harbor needs WebGL 2 and WebAssembly. Enable graphics acceleration or try a modern browser, then reload.');
      }
    });
    return () => { disposed = true; scene?.dispose(); run.current?.dispose(); run.current = null; };
  }, [clearInput]);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const current = run.current?.game;
      if ((key === 'p' || key === 'Escape') && current && ['playing', 'paused'].includes(current.phase)) {
        event.preventDefault(); if (!event.repeat) dispatch('pause'); return;
      }
      if (current?.phase !== 'playing') return;
      if (directions[key]) { event.preventDefault(); keys.current.add(key); }
      if ((key === ' ' || key === 'Shift') && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault(); if (!event.repeat) boost.current = true;
      }
    }
    function keyup(event: KeyboardEvent) { keys.current.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key); }
    function pause() { if (run.current?.game.phase === 'playing') dispatch('pause'); else clearInput(); }
    function visibility() { if (document.hidden) pause(); }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup);
    window.addEventListener('blur', pause); document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', pause); document.removeEventListener('visibilitychange', visibility);
    };
  }, [clearInput, dispatch]);

  function restart(newShift = false) {
    const seed = newShift ? crypto.getRandomValues(new Uint32Array(1))[0]! % 99999 : game.seed;
    run.current?.dispose(); run.current = new Run(seed);
    clearInput(); setGame(copy(run.current.game));
  }
  function touchDown(event: React.PointerEvent<HTMLButtonElement>, key: string) {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); keys.current.add(key);
  }
  function touchUp(key: string) { keys.current.delete(key); }
  const playing = game.phase === 'playing';
  const ended = game.phase === 'won' || game.phase === 'lost';
  const remaining = Math.max(0, Math.ceil(duration - game.time));
  const active = loaded && !error;
  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['dashboard']} aria-label="Recovery status">
        <div className={styles['mission']}><span className={styles['missionIcon']}>↗</span><div><span>RECOVERY SHIFT</span><strong>{String(game.seed).padStart(3, '0')}</strong></div></div>
        <div className={styles['cargo']}><span>CORES ABOARD</span><strong>{game.count}<small> / 3 needed</small></strong><div aria-label={`${game.count} of 5 cores collected`}>{game.cores.map((core, i) => <i key={i} className={core.collected ? styles['collected'] : ''}>{core.collected ? '◆' : '◇'}</i>)}</div></div>
        <div className={styles['hull']}><span>HULL</span><strong aria-label={`${game.hull} of 3 hull`}>{'▰'.repeat(game.hull)}<i>{'▱'.repeat(3 - game.hull)}</i></strong></div>
        <div className={`${styles['timer']} ${remaining <= 15 ? styles['urgent'] : ''}`}><span>TIDE IN</span><strong>{String(remaining).padStart(2, '0')}<small>s</small></strong></div>
        <button className={styles['pause']} onClick={() => dispatch('pause')} disabled={!active || !['playing', 'paused'].includes(game.phase)} aria-label={game.phase === 'paused' ? 'Resume recovery' : 'Pause recovery'}>{game.phase === 'paused' ? '▶' : 'Ⅱ'}</button>
      </div>
      <div ref={focus} tabIndex={0} className={`${styles['stage']} ${game.event === 'hit' ? styles['impact'] : ''}`} aria-label="Harbor controls. Use WASD or arrow keys to steer. Space boosts. P pauses.">
        <div className={styles['scene']} ref={host} role="img" aria-label="A three-dimensional harbor platform with a golden salvage rover, colorful containers, five glowing cores, pink patrol sentries, and a green extraction dock." />
        <div className={styles['sceneLabel']}><span className={styles['liveDot']} />{game.phase === 'paused' ? 'SHIFT PAUSED' : ended ? 'SHIFT CLOSED' : 'LOW TIDE · EAST HARBOR'}<small>NO CARGO LEFT BEHIND*</small></div>
        <div className={styles['legend']} aria-hidden="true"><span>◆ Core</span><span>◉ Sentry</span><span>⊕ Dock</span></div>
        {game.phase === 'ready' && !error && <section className={styles['intro']}>
          <span className={styles['eyebrow']}>SMALL ROVER. PRECIOUS CARGO.</span>
          <h2>Beat the tide.</h2>
          <p>Recover <b>3 glowing cores</b>.<br />Dodge the sentries. Make it home.</p>
          <div className={styles['brief']}><span>↗ <b>Steer</b><small><span className={styles['desktopHint']}>WASD / arrows</span><span className={styles['mobileHint']}>Direction pad</span></small></span><span>↯ <b>Boost</b><small><span className={styles['desktopHint']}>Space / Shift</span><span className={styles['mobileHint']}>Tap Boost</span></small></span></div>
          <button className={styles['primary']} disabled={!active} onClick={() => dispatch('start')}>{loaded ? 'Begin recovery' : 'Opening harbor…'}<span>→</span></button>
          <small className={styles['finePrint']}>*Extra cores are worth the detour. Usually.</small>
        </section>}
        {game.phase === 'paused' && !error && <section className={styles['outcome']}>
          <span className={styles['eyebrow']}>TAKE YOUR TIME</span><h2>Anchors down.</h2>
          <p>The tide timer is paused.</p>
          <button className={styles['primary']} onClick={() => dispatch('pause')}>Resume recovery <span>→</span></button>
          <button className={styles['secondary']} onClick={() => restart()}>Restart shift</button>
        </section>}
        {ended && !error && <section className={styles['outcome']}>
          <span className={styles['eyebrow']}>{game.phase === 'won' ? 'CARGO SECURED' : 'RECOVERY INTERRUPTED'}</span>
          <h2>{game.phase === 'won' ? game.count === 5 ? 'A clean sweep.' : 'Home with the goods.' : game.hull <= 0 ? 'Tow needed.' : 'Tide’s in.'}</h2>
          <p>{game.phase === 'won' ? `${game.count} cores · ${game.hull} hull · ${game.time.toFixed(1)} seconds` : game.message}</p>
          {game.phase === 'won' && <strong className={styles['score']}>{game.score}<small>recovery points</small></strong>}
          <button className={styles['primary']} onClick={() => restart()}>Retry this shift <span>↺</span></button>
          <button className={styles['secondary']} onClick={() => restart(true)}>New shift →</button>
        </section>}
        {error && <section className={styles['outcome']} role="alert"><h2>Harbor unavailable.</h2><p>{error}</p><button className={styles['primary']} onClick={() => window.location.reload()}>Reload harbor</button></section>}
        {playing && <div className={`${styles['objective']} ${game.count >= 3 ? styles['dockOpen'] : ''}`}><b>{game.count >= 3 ? '⊕ Dock is open' : `◆ Recover ${3 - game.count} more core${game.count === 2 ? '' : 's'}`}</b><span>{game.count >= 3 ? 'Return now, or chase the extras.' : 'Glowing gold. Collected on contact.'}</span></div>}
      </div>
      <div className={styles['controls']}>
        <div className={styles['keyboard']}><div><kbd>W</kbd><span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span></div><p><strong>Steer your rover</strong><span>or arrow keys · P to pause</span></p></div>
        <div className={styles['touchPad']} aria-label="Rover direction controls">
          {[{ key: 'ArrowUp', text: '↑', name: 'Move north' }, { key: 'ArrowLeft', text: '←', name: 'Move west' }, { key: 'ArrowDown', text: '↓', name: 'Move south' }, { key: 'ArrowRight', text: '→', name: 'Move east' }].map((direction) => (
            <button
              key={direction.key} disabled={!playing || !active} aria-label={direction.name}
              onPointerDown={(event) => touchDown(event, direction.key)}
              onPointerUp={() => touchUp(direction.key)} onPointerCancel={() => touchUp(direction.key)} onLostPointerCapture={() => touchUp(direction.key)}
              onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); keys.current.add(direction.key); } }}
              onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') touchUp(direction.key); }}
              onBlur={() => touchUp(direction.key)}
            >{direction.text}</button>
          ))}
        </div>
        <div className={styles['boostHelp']}><strong>{game.boost > 0 ? 'Shielded & speeding' : game.recharge > 0 ? 'Boost recharging' : 'A little burst of courage.'}</strong><span>Boost through pink sentries safely.</span></div>
        <button className={styles['boost']} disabled={!playing || !active || game.recharge > 0} onClick={() => { boost.current = true; focus.current?.focus({ preventScroll: true }); }}><span>↯</span><div>{game.recharge > 0 ? `${game.recharge.toFixed(1)}s` : 'Boost'}<small><span className={styles['desktopHint']}>SPACE / SHIFT</span><span className={styles['mobileHint']}>TAP TO DASH</span></small></div><i style={{ transform: `scaleX(${1 - game.recharge / 2.3})` }} /></button>
      </div>
      <div className={styles['status']} role="status" aria-live="polite">{game.message}</div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { act, createGame, rooms, snapshot, stepSeconds, tick } from './core.ts';
import type { Action, Game } from './core.ts';
import type { FactoryScene } from './scene.ts';
import styles from './styles.module.css';

function copy(game: Game): Game {
  return { ...game, held: { ...game.held }, collected: [...game.collected], lifts: game.lifts.map((lift) => ({ ...lift })) };
}

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLDivElement>(null);
  const scene = useRef<FactoryScene | null>(null);
  const accumulator = useRef(0);
  const dispatch = useCallback((action: Action) => {
    if (act(live.current, action)) {
      if (['start', 'pause', 'retry', 'restart', 'next'].includes(action)) accumulator.current = 0;
      setGame(copy(live.current));
    }
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let refresh = 0;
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
          refresh += seconds;
          if (refresh >= .08 || serial !== current.serial) { refresh = 0; setGame(copy(current)); }
        },
        fail: (message) => {
          if (live.current.phase === 'playing' && !live.current.paused) act(live.current, 'pause');
          setError(message); setGame(copy(live.current));
        },
      });
    }).catch(() => {
      if (!disposed) setError('This factory needs WebGL 2. Enable graphics acceleration or use a modern browser, then reload.');
    });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; };
  }, []);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLButtonElement) return;
      const key = event.key.toLowerCase();
      let action: Action | undefined;
      if (key === 'arrowleft' || key === 'a') action = 'left';
      if (key === 'arrowright' || key === 'd') action = 'right';
      if (!event.repeat && [' ', 'arrowup', 'w'].includes(key)) action = 'jump';
      if (!event.repeat && (key === 'x' || key === 'shift')) action = 'reverse';
      if (!event.repeat && (key === 'p' || key === 'escape')) action = 'pause';
      if (!event.repeat && key === 'r') action = 'retry';
      if (action && live.current.phase === 'playing') { event.preventDefault(); dispatch(action); }
    }
    function keyup(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') dispatch('left-up');
      if (key === 'arrowright' || key === 'd') dispatch('right-up');
    }
    function blur() {
      if (live.current.phase === 'playing' && !live.current.paused) dispatch('pause');
    }
    function visibility() { if (document.hidden) blur(); }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility);
    };
  }, [dispatch]);

  function play(action: Action) {
    focus.current?.focus({ preventScroll: true }); dispatch(action);
  }
  function hold(event: React.PointerEvent<HTMLButtonElement>, action: 'left' | 'right') {
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); play(action);
  }
  function directionButton(direction: 'left' | 'right') {
    return (
      <button
        className={`${styles['move']} ${game.held[direction] ? styles['held'] : ''}`}
        aria-label={`Move ${direction} (hold)`} disabled={!playing || game.paused || !!error}
        onPointerDown={(event) => hold(event, direction)}
        onPointerUp={() => dispatch(`${direction}-up`)}
        onPointerCancel={() => dispatch(`${direction}-up`)}
        onLostPointerCapture={() => dispatch(`${direction}-up`)}
        onKeyDown={(event) => {
          if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); dispatch(direction); }
        }}
        onKeyUp={(event) => {
          if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); dispatch(`${direction}-up`); }
        }}
        onBlur={() => dispatch(`${direction}-up`)}
      >{direction === 'left' ? '←' : '→'}</button>
    );
  }

  const room = rooms[game.room]!;
  const playing = game.phase === 'playing';
  const clear = game.phase === 'room-clear' || game.phase === 'won';
  const count = game.collected.filter(Boolean).length;
  const direction = game.direction === 1 ? 'Forwards' : 'Reverse';
  const status = game.paused ? 'Paused. Take your time.' : game.message || room.tip;
  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['dashboard']}>
        <div className={styles['roomName']}><span>ROOM {String(game.room + 1).padStart(2, '0')} / 03</span><strong>{room.name}</strong></div>
        <div className={styles['cogCount']} aria-label={`${count} of 3 cogs collected`}>
          {game.collected.map((collected, index) => <span key={index} className={collected ? styles['collected'] : ''} aria-hidden="true">✹</span>)}
          <strong>{count}<small> / 3</small></strong>
        </div>
        <button className={styles['quiet']} disabled={!playing || !!error} onClick={() => play('pause')} aria-label={game.paused ? 'Resume game' : 'Pause game'}>{game.paused ? '▶' : 'Ⅱ'}<span>{game.paused ? 'Resume' : 'Pause'}</span></button>
        <button className={styles['quiet']} disabled={!playing || game.paused || !!error} onClick={() => play('retry')} aria-label="Retry from flag">↺<span>Retry</span></button>
      </div>

      <div className={`${styles['stage']} ${game.flash > 0 ? styles['retrying'] : ''}`} ref={focus} tabIndex={-1} aria-label="Factory play area. Arrow keys to move, Space to jump, X to reverse, P to pause.">
        <div className={styles['scene']} ref={host} role="img" aria-label="A brass wind-up robot crosses colorful three-dimensional conveyors and lifts in a clockwork factory. Gold cogs float above platforms. Arrows mark the direction needed for gates and the exit." />
        <div className={styles['sceneTop']} aria-hidden="true"><span><i />{room.subtitle}</span><span className={styles['flagState']}>{game.checkpoint ? '⚑ FLAG SAVED' : '⚐ FLAG AHEAD'}</span></div>
        <div className={styles['route']} aria-label={`Room progress: ${Math.round(game.x / room.width * 100)} percent`}>
          <span className={styles['routeTrack']}><i style={{ width: `${Math.min(100, game.x / room.width * 100)}%` }} />
            {room.cogs.map((cog, index) => <b key={index} className={game.collected[index] ? styles['routeFound'] : ''} style={{ left: `${cog.x / room.width * 100}%` }}>✹</b>)}
            <em style={{ left: `${game.x / room.width * 100}%` }}>●</em>
          </span><span>EXIT {room.exit.direction === 1 ? '→' : '←'}</span>
        </div>

        {game.phase === 'ready' && !error && (
          <section className={styles['card']}>
            <span className={styles['eyebrow']}>A SMALL ROBOT. A BIG SHIFT.</span>
            <h2>Turn the factory around.</h2>
            <p>Jump the gaps. Gather the cogs.<br />Reverse the machinery to find your way.</p>
            <button className={styles['primary']} onClick={() => play('start')}>Clock in <span>→</span></button>
            <small>3 short rooms · instant retries · no timer</small>
          </section>
        )}
        {game.paused && !error && (
          <section className={styles['card']}>
            <span className={styles['eyebrow']}>TOOLS DOWN</span><h2>A well-earned break.</h2>
            <p>Your place in the factory is safe.</p>
            <button className={styles['primary']} onClick={() => play('pause')}>Back to work <span>▶</span></button>
            <button className={styles['textButton']} onClick={() => play('restart')}>Restart all three rooms</button>
          </section>
        )}
        {clear && !error && (
          <section className={`${styles['card']} ${styles['clearCard']}`}>
            <span className={styles['medal']} aria-hidden="true">✹</span>
            <span className={styles['eyebrow']}>{game.phase === 'won' ? 'SPECIAL DELIVERY' : 'SHIFT COMPLETE'}</span>
            <h2>{game.phase === 'won' ? 'All in a day’s work.' : 'Beautifully engineered.'}</h2>
            <p>{game.phase === 'won' ? 'Nine cogs delivered. The factory hums again.' : 'Three cogs delivered. The next room is ready.'}</p>
            <div className={styles['result']}><strong>{game.totalCogs}<span>COGS SAVED</span></strong><strong>{game.retries}<span>FRESH WIND-UPS</span></strong></div>
            <button className={styles['primary']} onClick={() => play(game.phase === 'won' ? 'restart' : 'next')}>{game.phase === 'won' ? 'Another shift' : `Enter room ${game.room + 2}`} <span>→</span></button>
          </section>
        )}
        {error && <section className={styles['card']} role="alert"><h2>The factory couldn’t open.</h2><p>{error}</p><button className={styles['primary']} onClick={() => window.location.reload()}>Reload factory ↻</button></section>}
      </div>

      <div className={styles['controlDeck']}>
        <div className={styles['movement']}>
          {directionButton('left')}{directionButton('right')}
          <span>MOVE <kbd>← →</kbd></span>
        </div>
        <button className={styles['jump']} disabled={!playing || game.paused || !!error} onClick={() => play('jump')}>↑ <strong>Jump</strong><kbd>SPACE</kbd></button>
        <button className={`${styles['reverse']} ${game.direction === -1 ? styles['reversed'] : ''}`} disabled={!playing || game.paused || !!error} aria-pressed={game.direction === -1} onClick={() => play('reverse')}>
          <span className={styles['reverseIcon']}>⇄</span><span><strong>Reverse</strong><small>{direction} {game.direction === 1 ? '→' : '←'}</small></span><kbd>X</kbd>
        </button>
      </div>
      <div className={styles['status']} role="status" aria-live="polite"><span className={styles['statusIcon']} aria-hidden="true">{game.event === 'cog' || clear ? '✹' : '↳'}</span>{status}</div>
    </div>
  );
}

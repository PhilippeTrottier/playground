import { useCallback, useEffect, useRef, useState } from 'react';
import { act, createGame, gateCount, snapshot, stepSeconds, tick } from './core.ts';
import type { Action, Game } from './core.ts';
import type { FlightScene } from './scene.ts';
import styles from './styles.module.css';

function copy(game: Game): Game { return { ...game, gates: game.gates.map((gate) => ({ ...gate })) }; }

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const host = useRef<HTMLDivElement>(null);
  const lift = useRef<HTMLButtonElement>(null);
  const scene = useRef<FlightScene | null>(null);
  const accumulator = useRef(0);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const audioGeneration = useRef(0);

  const tone = useCallback((event: Game['event']) => {
    const context = audio.current;
    if (!context || context.state !== 'running') return;
    const notes = event === 'won' ? [523, 659, 784, 1046] : event === 'lost' ? [330, 247, 196]
      : event === 'hit' ? [160] : event === 'spark' ? [784, 1046] : event === 'clear' ? [659] : [392, 523];
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = context.currentTime + index * .09;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.045, at + .012);
      gain.gain.exponentialRampToValueAtTime(.001, at + .18);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(at); oscillator.stop(at + .2);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
  }, []);
  async function toggleSound() {
    const generation = ++audioGeneration.current;
    if (audio.current) {
      const context = audio.current; audio.current = null;
      setSound(false); await context.close(); return;
    }
    let context: AudioContext | undefined;
    try {
      context = new AudioContext(); audio.current = context;
      await context.resume();
      if (generation !== audioGeneration.current || audio.current !== context) return;
      setSound(true); tone('spark');
    } catch {
      if (audio.current === context) { audio.current = null; setSound(false); }
      if (context && context.state !== 'closed') await context.close();
    }
  }
  const dispatch = useCallback((action: Action) => {
    if (!act(live.current, action)) return;
    if (action === 'launch') { accumulator.current = 0; tone('launch'); }
    if (action === 'pause') accumulator.current = 0;
    setGame(copy(live.current));
  }, [tone]);
  function restart(newSky = false) {
    const seed = newSky ? crypto.getRandomValues(new Uint32Array(1))[0]! % 99999 + 1 : live.current.seed;
    live.current = createGame(seed); accumulator.current = 0;
    setGame(copy(live.current)); tone('launch');
  }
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
          setError(message); setGame(copy(live.current));
        },
        advance: (dt) => {
          const current = live.current;
          if (current.phase !== 'flying' || current.paused) { accumulator.current = 0; return; }
          const serial = current.eventSerial;
          accumulator.current = Math.min(accumulator.current + dt, stepSeconds * 8);
          while (accumulator.current >= stepSeconds && current.phase === 'flying') {
            tick(current); accumulator.current -= stepSeconds;
          }
          refresh += dt;
          if (refresh >= .08 || current.eventSerial !== serial) {
            refresh = 0; setGame(copy(current));
          }
          if (current.eventSerial !== serial) tone(current.event);
        },
      });
    }).catch(() => {
      if (!disposed) setError('This flight needs WebGL 2. Enable graphics acceleration or try a modern browser, then reload.');
    });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; };
  }, [tone]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLButtonElement && event.target !== lift.current) return;
      if (event.key === ' ' || event.key === 'ArrowUp') {
        if (live.current.phase !== 'flying' || live.current.paused) return;
        event.preventDefault();
        if (!event.repeat) dispatch('press');
      } else if ((event.key === 'p' || event.key === 'Escape') && live.current.phase === 'flying') {
        event.preventDefault(); if (!event.repeat) dispatch('pause');
      }
    }
    function keyup(event: KeyboardEvent) {
      if (event.key === ' ' || event.key === 'ArrowUp') dispatch('release');
    }
    function blur() { if (live.current.phase === 'flying' && !live.current.paused) dispatch('pause'); }
    function visibility() { if (document.hidden) blur(); }
    window.addEventListener('keydown', keydown); window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility);
    };
  }, [dispatch]);
  useEffect(() => () => { audioGeneration.current++; void audio.current?.close(); }, []);
  useEffect(() => {
    if (game.phase === 'flying' && !game.paused) lift.current?.focus({ preventScroll: true });
  }, [game.phase, game.paused]);

  const flying = game.phase === 'flying';
  const ended = game.phase === 'won' || game.phase === 'lost';
  const next = game.gates[game.passed];
  const instruction = game.paused ? 'The sky can wait. Resume when you’re ready.'
    : game.held ? 'Climbing ↑ · release to glide' : 'Gliding ↓ · hold to climb';
  function pointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!flying || game.paused || error) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    lift.current?.focus({ preventScroll: true }); dispatch('press');
  }
  function pointerUp() { dispatch('release'); }

  return (
    <div className={styles['root']} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['dashboard']} aria-label="Flight status">
        <div className={styles['hull']} aria-label={`${game.hearts} of 3 hull remaining`}><span>HULL</span><strong>{'♥'.repeat(game.hearts)}<i>{'♡'.repeat(3 - game.hearts)}</i></strong></div>
        <div><span>HOOPS</span><strong>{game.passed}<small> / {gateCount}</small></strong></div>
        <div><span>SCORE</span><strong>{String(game.score).padStart(4, '0')}</strong></div>
        <button className={styles['sound']} onClick={() => { void toggleSound(); }} aria-label={sound ? 'Sound on' : 'Sound off'} aria-pressed={sound}>{sound ? '♫ On' : '♪ Off'}<span className={styles['soundLabel']}>Sound</span></button>
      </div>
      <div className={`${styles['stage']} ${game.event === 'hit' ? styles['hit'] : ''}`}>
        <div
          className={styles['scene']}
          ref={host}
          onPointerDown={(event) => { if (!(event.target instanceof HTMLButtonElement)) pointerDown(event); }}
          onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}
          role="img" aria-label="Three-dimensional cloud sea with floating islands and colorful sky hoops. Your golden glider flies forward automatically. Hold the climb control to rise; release to descend."
        />
        <div className={styles['courseLabel']}><span className={styles['dot']} />{game.phase === 'ready' ? 'CLOUD SEA' : game.phase === 'lost' ? 'FLIGHT ENDED' : ended ? 'VOYAGE COMPLETE' : game.paused ? 'FLIGHT PAUSED' : next ? `HOOP ${game.passed + 1} · ${Math.max(0, Math.round(next.distance - game.distance))} m` : 'LANDFALL AHEAD'}<small>SKY {String(game.seed).padStart(3, '0')}</small></div>
        <div className={styles['route']} aria-label="Course progress">{game.gates.map((gate, index) => <span key={index} className={`${gate.result === 'clear' ? styles['cleared'] : gate.result === 'hit' ? styles['missed'] : ''} ${index === game.passed ? styles['next'] : ''}`} title={`Hoop ${index + 1}: ${gate.result}`}>{gate.collected ? '✦' : gate.result === 'hit' ? '×' : '·'}</span>)}</div>
        {game.phase === 'ready' && !error && (
          <section className={styles['intro']}>
            <span className={styles['eyebrow']}>A LITTLE FLIGHT, A BIG SKY</span>
            <h2>Follow the sun.</h2>
            <p>Hold to climb. Let go to glide.<br />Thread 12 hoops on your way home.</p>
            <button className={styles['launch']} onClick={() => dispatch('launch')}>Launch glider <span>↗</span></button>
            <small>✦ Chase sun sparks for bonus points.</small>
          </section>
        )}
        {game.paused && !error && (
          <section className={styles['outcome']}>
            <span className={styles['outcomeIcon']}>Ⅱ</span><h2>A moment in the clouds.</h2>
            <p>Your voyage is paused.</p>
            <button className={styles['launch']} onClick={() => { dispatch('pause'); lift.current?.focus({ preventScroll: true }); }}>Resume flight ↗</button>
            <button className={styles['quiet']} onClick={() => restart()}>Start over</button>
          </section>
        )}
        {ended && !error && (
          <section className={styles['outcome']}>
            <span className={styles['outcomeIcon']}>{game.phase === 'won' ? '☀' : '↺'}</span>
            <h2>{game.phase === 'won' ? 'Hello, horizon.' : 'Another breeze awaits.'}</h2>
            <p>{game.phase === 'won' ? `${game.cleared} clean hoops · ${game.sparks} sun sparks` : `${game.passed} of 12 hoops reached. Try shorter holds.`}</p>
            <strong className={styles['finalScore']}>{game.score}<small>points</small></strong>
            <button className={styles['launch']} onClick={() => restart()}>Fly this sky again ↗</button>
            <button className={styles['quiet']} onClick={() => restart(true)}>Find a new sky</button>
          </section>
        )}
        {error && <div className={styles['outcome']} role="alert"><h2>The sky couldn’t open.</h2><p>{error}</p><button className={styles['launch']} onClick={() => window.location.reload()}>Reload sky</button></div>}
        <div className={styles['flightNote']} aria-hidden="true">{game.phase === 'ready' ? 'ONE BUTTON · ABOUT 32 SECONDS · ENDLESS SKIES' : game.phase === 'won' ? 'A PERFECT PLACE TO BEGIN AGAIN' : `✦ ${game.sparks} SUN SPARK${game.sparks === 1 ? '' : 'S'} · +50 EACH`}</div>
      </div>
      <div className={styles['controls']}>
        <div className={styles['guidance']}><strong>{flying ? instruction : 'A gentle touch goes a long way.'}</strong><span>{flying ? 'Space / ↑ or hold the sky · P to pause' : 'Touch & hold, or hold Space / ↑ on a keyboard'}</span></div>
        <button
          ref={lift} className={`${styles['lift']} ${game.held ? styles['lifting'] : ''}`}
          disabled={!flying || game.paused || !!error} aria-pressed={game.held}
          aria-label={game.held ? 'Climbing. Release to glide' : 'Hold to climb'}
          onPointerDown={pointerDown} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp}
        >
          <span>↑</span>{game.held ? 'Climbing' : 'Hold to climb'}
        </button>
        <button className={styles['pause']} disabled={!flying || !!error} aria-label={game.paused ? 'Resume flight' : 'Pause flight'} onClick={() => dispatch('pause')}>{game.paused ? '▶' : 'Ⅱ'}</button>
      </div>
      <div className={styles['status']} role="status" aria-live="polite">{game.paused ? 'Flight paused.' : game.message}</div>
    </div>
  );
}

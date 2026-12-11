import { useEffect, useRef, useState } from 'react';
import { act, advance, cost, createGame, forecast, gustSeconds, pieces, sites } from './core.ts';
import type { Action, Piece } from './core.ts';
import type { TowerScene } from './scene.ts';
import styles from './styles.module.css';

export function App() {
  const [game, setGame] = useState(() => createGame());
  const [selected, setSelected] = useState(0);
  const [completed, setCompleted] = useState<boolean[]>(() => sites.map(() => false));
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TowerScene | null>(null);
  const gameRef = useRef(createGame());
  const selectedRef = useRef(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let sinceNotify = 0;
    let disposed = false;
    void import('./scene.ts').then(({ createTowerScene }) => {
      if (disposed) return;
      sceneRef.current = createTowerScene(host, {
        read: () => ({ game: gameRef.current, selected: selectedRef.current }),
        step(dt) {
          const before = gameRef.current;
          const next = advance(before, dt);
          gameRef.current = next;
          sinceNotify += dt;
          if (next.mode !== before.mode) {
            if (next.mode === 'lost' && next.report) {
              selectedRef.current = next.report.weakFloor;
              setSelected(next.report.weakFloor);
            }
            if (next.mode === 'won') setCompleted((current) => current.map((done, i) => done || i === next.site));
          }
          if (next !== before && (sinceNotify >= .12 || next.mode !== before.mode)) {
            setGame(next); sinceNotify = 0;
          }
        },
        select(floor) { selectedRef.current = floor; setSelected(floor); },
        fail: setError,
      });
      setReady(true);
    }).catch(() => {
      if (!disposed) setError('This scene needs WebGL graphics. Try a browser with hardware acceleration enabled, then reload.');
    });
    return () => { disposed = true; sceneRef.current?.dispose(); sceneRef.current = null; };
  }, []);

  function chooseFloor(floor: number) { selectedRef.current = floor; setSelected(floor); }
  function dispatch(action: Action) {
    gameRef.current = act(gameRef.current, action);
    setGame(gameRef.current);
  }
  function chooseSite(index: number) {
    gameRef.current = createGame(index);
    setGame(gameRef.current);
    chooseFloor(0);
  }
  const site = sites[game.site]!;
  const preview = forecast(game);
  const currentFloor = game.floors[selected]!;
  const load = preview.loads[selected]!;
  const spent = cost(game.floors);
  const overBudget = spent > site.budget;
  const building = game.mode === 'build';
  const lit = completed.filter(Boolean).length;
  const isLast = game.site === sites.length - 1;
  const gustIndex = Math.min(site.gusts.length - 1, Math.floor(game.elapsed / gustSeconds));
  const outcome = game.mode === 'won'
    ? lit === sites.length ? 'The whole coast is glowing.' : 'Beacon lit. Beautifully balanced.'
    : game.mode === 'lost' ? `Floor ${game.report!.weakFloor + 1} buckled at ${Math.ceil(game.report!.peak * 100)}% load.`
    : game.mode === 'test' ? game.paused ? 'Sea trial paused.' : `Gust ${gustIndex + 1} of ${site.gusts.length} · ${site.gusts[gustIndex]! > 0 ? 'from the left' : 'from the right'}`
    : overBudget ? `Remove ${spent - site.budget} bolt${spent - site.budget === 1 ? '' : 's'} to test.` : preview.safe ? 'Forecast looks sound. Ready to test.' : `Weakest: floor ${preview.weakFloor + 1} · ${Math.ceil(preview.peak * 100)}% load.`;

  return (
    <div className={styles['root']} data-mode={game.mode}>
      <div className={styles['siteBar']}>
        <label>
          COASTAL SITE
          <select value={game.site} onChange={(event) => chooseSite(Number(event.target.value))}>
            {sites.map((item, i) => (
              <option key={item.name} value={i}>
                {i + 1}. {item.name}{completed[i] ? ' ✓' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className={styles['progress']} aria-label={`${lit} of ${sites.length} beacons lit`}>
          <div>
            {sites.map((item, i) => (
              <span key={item.name} data-lit={completed[i]} data-current={i === game.site} aria-hidden="true">
                {completed[i] ? '✦' : i + 1}
              </span>
            ))}
          </div>
          <span>{lit} / 5 beacons lit</span>
        </div>
      </div>

      <section className={styles['stage']} aria-label="Tower scene">
        <div className={styles['siteHeading']}>
          <span>SEA TRIAL {String(game.site + 1).padStart(2, '0')}</span>
          <h2>{site.name}</h2>
          <p>{site.subtitle}</p>
        </div>
        <div className={styles['windForecast']}>
          <span>WIND FORECAST</span>
          <div>
            {site.gusts.map((gust, i) => (
              <strong key={i} data-active={game.mode === 'test' && gustIndex === i}>
                <span className={styles['srOnly']}>Gust {i + 1}, {gust > 0 ? 'from the left' : 'from the right'}, strength </span>
                <b aria-hidden="true">{gust > 0 ? '→' : '←'}</b> {Math.abs(gust).toFixed(1)}
              </strong>
            ))}
          </div>
        </div>
        <div
          ref={hostRef}
          className={styles['viewport']}
          tabIndex={0}
          role="img"
          aria-label="Interactive three-dimensional beacon tower. Drag to orbit, tap a floor to select, or use the numbered floor buttons. Left and right arrow keys rotate the view; Home resets it."
        />
        {!ready && !error && (
          <div className={styles['loading']} role="status">Unfolding the coast…</div>
        )}
        {error && (
          <div className={styles['failure']} role="alert">
            <strong>Graphics unavailable</strong>
            <p>{error}</p>
            <button onClick={() => window.location.reload()}>Reload scene</button>
          </div>
        )}
        <div className={styles['sceneFooter']}>
          <span>Drag to orbit · tap a floor to build</span>
          <div aria-label="Scene view">
            <button aria-label="Rotate view left" disabled={!ready || !!error} onClick={() => sceneRef.current?.view('left')}>↶</button>
            <button disabled={!ready || !!error} onClick={() => sceneRef.current?.view('home')}>Home view</button>
            <button aria-label="Rotate view right" disabled={!ready || !!error} onClick={() => sceneRef.current?.view('right')}>↷</button>
          </div>
        </div>
        {game.mode === 'test' && (
          <div className={styles['trialProgress']} aria-hidden="true">
            <div style={{ width: `${game.elapsed / (site.gusts.length * gustSeconds) * 100}%` }} />
          </div>
        )}
      </section>

      <section className={styles['panel']} aria-label="Tower construction">
        <div className={styles['budget']} data-over={overBudget}>
          <div>
            <span>BUILD BUDGET</span>
            <strong><b>{spent}</b> / {site.budget} <small>bolts</small></strong>
          </div>
          <div className={styles['boltTrack']} aria-hidden="true">
            {Array.from({ length: Math.max(site.budget, spent) }, (_, i) => (
              <i key={i} data-used={i < spent} />
            ))}
          </div>
        </div>
        <div className={styles['builder']}>
          <fieldset className={styles['floorField']}>
            <legend>01 <span>Choose a floor</span> <small>base → crown</small></legend>
            <div className={styles['floorButtons']}>
              {game.floors.map((floor, i) => (
                <button
                  key={i}
                  aria-label={`Floor ${i + 1}${i === 0 ? ', base' : i === game.floors.length - 1 ? ', crown' : ''}`}
                  aria-pressed={selected === i}
                  onClick={() => chooseFloor(i)}
                >
                  <span>{i + 1}</span>
                  <i style={{ background: pieces[floor.piece].color }} />
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={!building || !ready || !!error}>
            <legend>02 <span>Fit a structure</span></legend>
            <div className={styles['pieceButtons']}>
              {(Object.keys(pieces) as Piece[]).map((piece) => (
                <button
                  key={piece}
                  aria-pressed={currentFloor.piece === piece}
                  onClick={() => dispatch({ type: 'piece', floor: selected, piece })}
                  title={`${pieces[piece].description}. Strength ${pieces[piece].strength}; weight ${pieces[piece].mass}.`}
                >
                  <i aria-hidden="true" style={{ color: pieces[piece].color }}>
                    {piece === 'open' ? 'Π' : piece === 'truss' ? '╳' : '▣'}
                  </i>
                  <strong>{pieces[piece].name}</strong>
                  <small>{pieces[piece].cost} bolt{pieces[piece].cost > 1 ? 's' : ''}</small>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={!building || !ready || !!error}>
            <legend>03 <span>Set its lean</span> <small>relative to floor below</small></legend>
            <div className={styles['leanButtons']}>
              {[-1, 0, 1].map((shift) => (
                <button
                  key={shift}
                  aria-pressed={currentFloor.shift === shift}
                  onClick={() => dispatch({ type: 'shift', floor: selected, shift })}
                >
                  {shift === -1 ? '← Left' : shift === 0 ? '│ Straight' : 'Right →'}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className={styles['load']} data-danger={load.ratio > 1}>
          <div>
            <strong>Floor {selected + 1} · worst load</strong>
            <output>{Math.ceil(load.ratio * 100)}% {load.ratio > 1 ? '!' : '✓'}</output>
          </div>
          <div className={styles['loadTrack']}>
            <i style={{ width: `${Math.min(100, load.ratio * 100)}%` }} />
          </div>
          <p>
            {load.ratio > 1 ? 'Overstressed. Reinforce or adjust the lean.' : `Within strength · ${Math.round((1 - load.ratio) * 100)}% reserve`}
            <span>Fails above 100%</span>
          </p>
        </div>
        <div className={styles['hint']}>
          <span aria-hidden="true">✧</span>
          <p>{site.hint}</p>
        </div>
        <div className={styles['outcome']} data-result={game.mode}>
          <div role="status">
            <strong>
              {game.mode === 'won' ? '✦ ' : game.mode === 'lost' ? '↯ ' : ''}{outcome}
            </strong>
            <p>
              {game.mode === 'lost' ? 'Your design is intact. Revise and try again.'
                : game.mode === 'won' ? `${game.attempts} sea trial${game.attempts === 1 ? '' : 's'} · ${spent} bolts used`
                : game.mode === 'test' ? 'Watch the tower weather the full forecast.'
                : `${site.floors} floors · ${site.gusts.length} forecast gust${site.gusts.length > 1 ? 's' : ''} · no time limit`}
            </p>
          </div>
          <div className={styles['actions']}>
            {building ? (
              <button className={styles['primary']} disabled={overBudget || !ready || !!error} onClick={() => dispatch({ type: 'test' })}>
                Test the forecast <span>→</span>
              </button>
            ) : game.mode === 'test' ? (
              <button className={styles['primary']} onClick={() => dispatch({ type: 'pause' })}>
                {game.paused ? 'Resume sea trial' : 'Pause sea trial'} <span>{game.paused ? '▶' : 'Ⅱ'}</span>
              </button>
            ) : game.mode === 'lost' ? (
              <button className={styles['primary']} onClick={() => dispatch({ type: 'revise' })}>
                Revise the tower <span>↶</span>
              </button>
            ) : (
              <button className={styles['primary']} onClick={() => chooseSite(isLast ? 0 : game.site + 1)}>
                {isLast ? 'Return to first site' : 'Next coastal site'} <span>→</span>
              </button>
            )}
            <button
              className={styles['reset']}
              onClick={() => dispatch(game.mode === 'test' || game.mode === 'won' ? { type: 'revise' } : { type: 'reset' })}
            >
              {game.mode === 'test' || game.mode === 'won' ? 'Revise' : 'Reset'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

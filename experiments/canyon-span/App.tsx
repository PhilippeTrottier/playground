import { useEffect, useRef, useState } from 'react';
import { act, advance, cost, createGame, crossingSeconds, currentFrame, materials, memberCost, members, sites } from './core.ts';
import type { Action, Material } from './core.ts';
import type { BridgeScene } from './scene.ts';
import styles from './styles.module.css';

export function App() {
  const [game, setGame] = useState(createGame);
  const [selected, setSelected] = useState(0);
  const [completed, setCompleted] = useState<boolean[]>([false, false, false]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<BridgeScene | null>(null);
  const gameRef = useRef(createGame());
  const selectedRef = useRef(0);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let sinceNotify = 0;
    void import('./scene.ts').then(({ createScene }) => {
      if (disposed) return;
      sceneRef.current = createScene(host, {
        read: () => ({ game: gameRef.current, selected: selectedRef.current }),
        select(index) {
          selectedRef.current = index;
          setSelected(index);
        },
        step(dt) {
          const before = gameRef.current;
          const next = advance(before, dt);
          gameRef.current = next;
          sinceNotify += dt;
          if (next.mode === 'won' && before.mode !== 'won') {
            setCompleted((current) => current.map((done, i) => done || i === next.site));
          }
          if (next.mode === 'lost' && before.mode !== 'lost') {
            const failure = currentFrame(next);
            if (failure && failure.stress[failure.weak]! > 1) {
              selectedRef.current = failure.weak;
              setSelected(failure.weak);
            }
          }
          if (next !== before && (sinceNotify >= .1 || next.mode !== before.mode)) {
            setGame(next);
            sinceNotify = 0;
          }
        },
        fail: setError,
      });
      setReady(true);
    }).catch(() => {
      if (!disposed) setError('This scene needs WebGL graphics. Enable hardware acceleration in a supported browser, then reload.');
    });
    return () => {
      disposed = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);
  function dispatch(action: Action) {
    gameRef.current = act(gameRef.current, action);
    setGame(gameRef.current);
  }
  function choose(index: number) {
    selectedRef.current = index;
    setSelected(index);
  }
  function chooseSite(index: number) {
    gameRef.current = createGame(index);
    setGame(gameRef.current);
    choose(0);
  }
  const site = sites[game.site]!;
  const slots = members(site);
  const spent = cost(site, game.design);
  const building = game.mode === 'build';
  const frame = currentFrame(game);
  const overBudget = spent > site.budget;
  const allDone = completed.every(Boolean);
  const status = game.mode === 'won' ? allDone ? 'Every crossing connected!' : 'Delivery complete!'
    : game.mode === 'lost' ? 'The bridge gave way.' : game.mode === 'running' ? game.paused ? 'Crossing paused.' : 'Truck on the span…'
    : overBudget ? `Over budget by ${spent - site.budget} credits.` : 'Build a bridge within the budget.';
  return (
    <div className={styles['root']} data-mode={game.mode}>
      <div className={styles['mission']}>
        <label>
          CONTRACT
          <select aria-label="Crossing" value={game.site} onChange={(event) => chooseSite(Number(event.target.value))}>
            {sites.map((item, i) => (
              <option key={item.name} value={i}>
                {i + 1}. {item.name}{completed[i] ? ' ✓' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className={styles['stamps']} aria-label={`${completed.filter(Boolean).length} of 3 crossings complete`}>
          {completed.map((done, i) => (
            <span key={i} data-done={done} data-current={i === game.site} aria-hidden="true">
              {done ? '✓' : `0${i + 1}`}
            </span>
          ))}
        </div>
      </div>
      <section className={styles['stage']} aria-label="Bridge and canyon">
        <div className={styles['brief']}>
          <span>DELIVERY {String(game.site + 1).padStart(2, '0')}</span>
          <h2>{site.name}</h2>
          <p>{site.note}</p>
        </div>
        <div className={styles['payload']}>
          <span>PAYLOAD</span>
          <strong>{site.load} <small>tonnes</small></strong>
        </div>
        <div
          ref={hostRef}
          className={styles['viewport']}
          role="img"
          aria-label="Three-dimensional bridge construction scene. Drag to orbit. Select a member by clicking its line, or use the numbered member controls."
        />
        {!ready && !error && (
          <div className={styles['loading']} role="status">Surveying the canyon…</div>
        )}
        {error && (
          <div className={styles['error']} role="alert">
            <strong>Graphics unavailable</strong>
            <p>{error}</p>
            <button onClick={() => window.location.reload()}>Reload scene</button>
          </div>
        )}
        <div className={styles['sceneFoot']}>
          <span>{building ? 'Select a line to build · drag to orbit' : 'Teal: safe · amber: strained · red: failed'}</span>
          <div>
            <button disabled={!ready || !!error} onClick={() => sceneRef.current?.view(true)}>Side</button>
            <button disabled={!ready || !!error} onClick={() => sceneRef.current?.view(false)}>3D</button>
          </div>
        </div>
        {game.mode !== 'build' && (
          <div className={styles['trialTrack']} aria-label="Crossing progress">
            <i style={{ width: `${game.elapsed / crossingSeconds * 100}%` }} />
          </div>
        )}
      </section>
      <section className={styles['workbench']} aria-label="Bridge construction">
        <div className={styles['budget']} data-over={overBudget}>
          <div>
            <span>MATERIAL BUDGET</span>
            <strong>{spent} <small>/ {site.budget} credits</small></strong>
          </div>
          <div className={styles['budgetTrack']} aria-hidden="true">
            <i style={{ width: `${Math.min(100, spent / site.budget * 100)}%` }} />
          </div>
        </div>
        <fieldset className={styles['slots']}>
          <legend><b>1</b> Choose a member <small>{slots.length} available lines</small></legend>
          <div>
            {slots.map((slot, i) => (
              <button
                key={i}
                aria-label={`Member ${i + 1}, ${slot.name}${game.design[i] ? `, ${game.design[i]}` : ', empty'}`}
                aria-pressed={selected === i}
                data-material={game.design[i] ?? 'empty'}
                onClick={() => choose(i)}
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                <i aria-hidden="true">
                  {slot.name.includes('upright') ? '│' : slot.name.includes('rising') ? '╱' : slot.name.includes('falling') ? '╲' : '─'}
                </i>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles['fitting']} disabled={!building || !ready || !!error}>
          <legend><b>2</b> Fit the selected line</legend>
          <p className={styles['selectedName']}>
            <strong>{String(selected + 1).padStart(2, '0')}</strong> {slots[selected]!.name}
          </p>
          <div>
            {(Object.keys(materials) as Material[]).map((material) => (
              <button
                key={material}
                data-material={material}
                aria-pressed={game.design[selected] === material}
                onClick={() => dispatch({ type: 'fit', index: selected, material })}
              >
                <i aria-hidden="true">{material === 'timber' ? '▰' : '▤'}</i>
                <strong>{materials[material].name}</strong>
                <small>{memberCost(site, selected, material)} credits</small>
              </button>
            ))}
            <button
              aria-pressed={game.design[selected] === null}
              onClick={() => dispatch({ type: 'fit', index: selected, material: null })}
            >
              <i aria-hidden="true">×</i>
              <strong>Remove</strong>
              <small>Full refund</small>
            </button>
          </div>
        </fieldset>
        <div className={styles['hint']}>
          <span aria-hidden="true">△</span>
          <p>{site.hint}</p>
        </div>
        <div className={styles['result']} role="status">
          <strong>{game.mode === 'won' ? '✓ ' : game.mode === 'lost' ? '↯ ' : ''}{status}</strong>
          <p>
            {game.mode === 'lost' ? frame!.reason
              : game.mode === 'won' ? `${spent} credits · ${site.budget - spent} saved · ${game.attempts} trial${game.attempts === 1 ? '' : 's'}`
              : game.mode === 'running' ? `Peak stress now ${Math.round((frame?.peak ?? 0) * 100)}% · fails above 100%`
              : 'Timber is economical. Steel takes heavier loads.'}
          </p>
        </div>
        <div className={styles['actions']}>
          {building ? (
            <button className={styles['primary']} disabled={overBudget || !ready || !!error} onClick={() => dispatch({ type: 'test' })}>
              Send the truck <span>→</span>
            </button>
          ) : game.mode === 'running' ? (
            <button className={styles['primary']} onClick={() => dispatch({ type: 'pause' })}>
              {game.paused ? 'Resume crossing' : 'Pause crossing'} <span>{game.paused ? '▶' : 'Ⅱ'}</span>
            </button>
          ) : game.mode === 'lost' ? (
            <button className={styles['primary']} onClick={() => dispatch({ type: 'revise' })}>
              Revise the bridge <span>↶</span>
            </button>
          ) : (
            <button className={styles['primary']} onClick={() => chooseSite(game.site === sites.length - 1 ? 0 : game.site + 1)}>
              {game.site === sites.length - 1 ? 'Back to the creek' : 'Next crossing'} <span>→</span>
            </button>
          )}
          {building ? (
            <button disabled={!game.history.length} onClick={() => dispatch({ type: 'undo' })}>Undo</button>
          ) : (
            <button onClick={() => dispatch({ type: 'revise' })}>Edit</button>
          )}
          <button disabled={building && !game.design.some(Boolean)} onClick={() => dispatch({ type: 'reset' })}>
            Clear
          </button>
        </div>
      </section>
    </div>
  );
}

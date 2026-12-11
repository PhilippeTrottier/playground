import { useEffect, useRef, useState } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import { act, advance, aligned, cost, createGame, gustSeconds, pieces, positions, siteFor, sites } from './core.ts';
import type { Action, Piece } from './core.ts';
import type { TowerScene } from './scene.ts';
import { WindwardAudio } from './audio.ts';
import styles from './styles.module.css';

function setting(query: string, key: string, maximum: number): number {
  const value = new URLSearchParams(query).get(key) ?? '0';
  return /^\d{1,6}$/.test(value) && Number(value) <= maximum ? Number(value) : 0;
}
function soundMuted(): boolean { try { return localStorage.getItem(storageKey('windward', 'muted')) === 'true'; } catch { return false; } }

export function App() {
  const query = useQueryString();
  const site = setting(query, 'site', sites.length - 1);
  const seed = setting(query, 'weather', 999999);
  const [completed, setCompleted] = useState<boolean[]>(() => sites.map(() => false));
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function change() { setExpanded(!!document.fullscreenElement); }
    function key(event: KeyboardEvent) { if (event.key === 'Escape') setExpanded(false); }
    document.addEventListener('fullscreenchange', change); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('fullscreenchange', change); document.removeEventListener('keydown', key); };
  }, []);
  async function immerse() {
    if (expanded) { if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined); setExpanded(false); }
    else { setExpanded(true); await rootRef.current?.requestFullscreen?.().catch(() => undefined); }
  }
  return (
    <div ref={rootRef} className={styles['root']} data-expanded={expanded}>
      <Tower
        key={`${site}:${seed}`}
        siteIndex={site}
        seed={seed}
        completed={completed}
        onComplete={() => setCompleted((current) => current.map((done, i) => done || i === site))}
        expanded={expanded}
        immerse={() => { void immerse(); }}
      />
    </div>
  );
}

interface TowerProps { siteIndex: number; seed: number; completed: boolean[]; onComplete: () => void; expanded: boolean; immerse: () => void }

function Tower({ siteIndex, seed, completed, onComplete, expanded, immerse }: TowerProps) {
  const [game, setGame] = useState(() => createGame(siteIndex, seed));
  const [selected, setSelected] = useState(0);
  const [muted, setMuted] = useState(soundMuted);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TowerScene | null>(null);
  const audioRef = useRef<WindwardAudio | null>(null);
  const gameRef = useRef(createGame(siteIndex, seed));
  const selectedRef = useRef(0);
  const completeRef = useRef(onComplete);
  useEffect(() => { completeRef.current = onComplete; }, [onComplete]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let sinceNotify = 0;
    let disposed = false;
    const audio = new WindwardAudio(); audio.mute(soundMuted()); audioRef.current = audio;
    function visibility() { if (document.hidden) audio.suspend(); else if (!gameRef.current.paused) audio.resume(); }
    document.addEventListener('visibilitychange', visibility);
    void import('./scene.ts').then(({ createTowerScene }) => {
      if (disposed) return;
      sceneRef.current = createTowerScene(host, {
        read: () => ({ game: gameRef.current, selected: selectedRef.current }),
        step(dt) {
          const before = gameRef.current;
          const next = advance(before, dt); gameRef.current = next; sinceNotify += dt;
          if (next.mode !== before.mode) {
            if (next.mode === 'lost' && next.report) { selectedRef.current = next.report.weakFloor; setSelected(next.report.weakFloor); audio.play('fracture'); }
            if (next.mode === 'won') { completeRef.current(); audio.play('success'); }
          }
          if (next !== before && (sinceNotify >= .1 || next.mode !== before.mode)) { setGame(next); sinceNotify = 0; }
        },
        select(floor) { audio.activate(); selectedRef.current = floor; setSelected(floor); },
        sound: (sound) => audio.play(sound), wind: (amount) => audio.wind(amount),
        fail(message) { audio.suspend(); setError(message); },
      });
      setReady(true);
    }).catch(() => { if (!disposed) setError('This scene needs WebGL. Enable hardware acceleration, then reload.'); });
    return () => { disposed = true; sceneRef.current?.dispose(); sceneRef.current = null; audio.dispose(); audioRef.current = null; document.removeEventListener('visibilitychange', visibility); };
  }, []);
  function activate() { audioRef.current?.activate(); }
  function chooseFloor(floor: number) { activate(); selectedRef.current = floor; setSelected(floor); }
  function dispatch(action: Action) {
    activate();
    const before = gameRef.current; const next = act(before, action);
    if (next === before) return;
    if (action.type === 'piece' || action.type === 'reset' || action.type === 'revise') audioRef.current?.play('build');
    if (action.type === 'shift') audioRef.current?.play('shift');
    if (action.type === 'test') audioRef.current?.play('launch');
    if (action.type === 'pause' && next.paused) audioRef.current?.suspend();
    if (action.type === 'revise' || action.type === 'reset') audioRef.current?.silence();
    gameRef.current = next; setGame(next);
  }
  function chooseSite(index: number) { updateQuery({ site: index ? String(index) : null }, 'push'); }
  function newWeather() { const next = (seed * 1664525 + Date.now()) % 999999 + 1; updateQuery({ weather: String(Math.floor(next)) }, 'push'); }
  function toggleSound() { activate(); audioRef.current?.mute(!muted); setMuted(!muted); try { localStorage.setItem(storageKey('windward', 'muted'), String(!muted)); } catch { /* The control still works without storage. */ } }
  const site = siteFor(game);
  const currentFloor = game.floors[selected]!;
  const spent = cost(game.floors); const overBudget = spent > site.budget;
  const building = game.mode === 'build'; const inBerth = aligned(game);
  const crown = Math.round((positions(game.floors).at(-1) ?? 0) / .42); const target = Math.round(site.reach / .42);
  const lit = completed.filter(Boolean).length;
  const gustIndex = Math.min(site.gusts.length - 1, Math.floor(game.elapsed / gustSeconds));
  const outcome = game.mode === 'won' ? 'Beacon lit' : game.mode === 'lost' ? `Floor ${game.report!.weakFloor + 1} fractured`
    : game.mode === 'test' ? game.paused ? 'Sea trial paused' : `Gust ${gustIndex + 1} / ${site.gusts.length}`
    : overBudget ? `${spent - site.budget} bolts over budget` : !inBerth ? 'Bring the lantern into its berth' : 'Ready for the forecast';
  const direction = (steps: number) => steps === 0 ? 'center' : `${Math.abs(steps)} ${steps < 0 ? 'left' : 'right'}`;
  return <>
    <div className={styles['siteBar']}>
      <label>
        <span className={styles['srOnly']}>Coastal site</span>
        <select value={game.site} onChange={(event) => chooseSite(Number(event.target.value))}>
          {sites.map((item, i) => <option key={item.name} value={i}>{i + 1}. {item.name}{completed[i] ? ' ✓' : ''}</option>)}
        </select>
      </label>
      <button className={styles['weather']} onClick={newWeather} title="A new reproducible weather brief">New weather ↻</button>
      <span className={styles['progress']}>{lit} / 5 lit</span>
      <div className={styles['tools']}>
        <button onClick={toggleSound} aria-pressed={!muted} aria-label="Sound" title={muted ? 'Unmute sound' : 'Mute sound'}>{muted ? 'Sound off' : 'Sound on'}</button>
        <button onClick={immerse} aria-label={expanded ? 'Exit fullscreen' : 'Enter fullscreen'}>{expanded ? 'Exit ⤡' : 'Expand ⤢'}</button>
      </div>
    </div>
    <section className={styles['stage']} aria-label="Tower scene" data-mode={game.mode}>
      <div className={styles['siteHeading']}>
        <span>COAST {String(game.site + 1).padStart(2, '0')} · BRIEF {seed || '01'}</span>
        <h2>{site.name}</h2>
        <p>{site.subtitle}</p>
      </div>
      <div className={styles['windForecast']} aria-label="Announced wind forecast">
        <span>FORECAST</span>
        <div>{site.gusts.map((gust, i) => (
          <strong key={i} data-active={game.mode === 'test' && gustIndex === i}>
            <span className={styles['srOnly']}>Gust {i + 1}, from the {gust > 0 ? 'left' : 'right'}, strength </span>
            <b aria-hidden="true">{gust > 0 ? '→' : '←'}</b> {Math.abs(gust).toFixed(1)}
          </strong>
        ))}</div>
      </div>
      <div ref={hostRef} className={styles['viewport']} tabIndex={0} role="img" aria-label="Interactive three-dimensional beacon tower. Drag to orbit, tap a floor to select. Arrow keys rotate the view; Home resets it." />
      {!ready && !error && <div className={styles['loading']} role="status">Loading coast…</div>}
      {error && (
        <div className={styles['failure']} role="alert">
          <strong>Graphics unavailable</strong><p>{error}</p>
          <button onClick={() => window.location.reload()}>Reload scene</button>
        </div>
      )}
      <div className={styles['sceneFooter']}><span>{building ? 'Tap a floor · drag to orbit' : game.mode === 'lost' ? 'Revise to rebuild your blueprint' : game.mode === 'won' ? 'Lantern in service' : game.paused ? 'Paused' : 'Trial in progress'}</span><button onClick={() => sceneRef.current?.view('home')}>Home view</button></div>
      {game.mode === 'test' && <div className={styles['trialProgress']} aria-hidden="true"><div style={{ width: `${game.elapsed / (site.gusts.length * gustSeconds) * 100}%` }} /></div>}
    </section>
    <section className={styles['panel']} aria-label="Tower construction" data-building={building}>
      <div className={styles['brief']}>
        <div className={styles['budget']} data-over={overBudget}><span>Bolts</span><strong>{spent}<small> / {site.budget}</small></strong></div>
        <div className={styles['berth']} data-aligned={inBerth}><span>Lantern berth</span><strong>{direction(target)} <b>{inBerth ? '✓' : '○'}</b></strong><small>Crown: {direction(crown)} · lens {site.payload.toFixed(1)}t</small></div>
      </div>
      <div className={styles['builder']} hidden={!building}>
        <fieldset className={styles['floorField']}>
          <legend>Select a floor <small>base → crown</small></legend>
          <div className={styles['floorButtons']}>{game.floors.map((floor, i) => (
            <button
              key={i}
              aria-label={`Floor ${i + 1}${i === 0 ? ', base' : i === game.floors.length - 1 ? ', crown' : ''}`}
              aria-pressed={selected === i}
              onClick={() => chooseFloor(i)}
            >
              <span>{i + 1}</span><i style={{ background: pieces[floor.piece].color }} />
            </button>
          ))}</div>
        </fieldset>
        <fieldset disabled={!ready || !!error}>
          <legend>Floor {selected + 1} · structure</legend>
          <div className={styles['pieceButtons']}>{(Object.keys(pieces) as Piece[]).map((piece) => (
            <button key={piece} aria-pressed={currentFloor.piece === piece} onClick={() => dispatch({ type: 'piece', floor: selected, piece })}>
              <i aria-hidden="true" style={{ color: pieces[piece].color }}>{piece === 'open' ? 'Π' : piece === 'truss' ? '╳' : '▣'}</i>
              <strong>{pieces[piece].name}</strong>
              <small>{pieces[piece].cost} bolt{pieces[piece].cost > 1 ? 's' : ''}</small>
            </button>
          ))}</div>
          <p className={styles['materialNote']}>{pieces[currentFloor.piece].description}</p>
        </fieldset>
        <fieldset disabled={!ready || !!error}>
          <legend>Lean <small>relative to floor below</small></legend>
          <div className={styles['leanButtons']}>{[-1, 0, 1].map((shift) => (
            <button key={shift} aria-pressed={currentFloor.shift === shift} onClick={() => dispatch({ type: 'shift', floor: selected, shift })}>
              {shift === -1 ? '← Left' : shift === 0 ? 'Straight' : 'Right →'}
            </button>
          ))}</div>
        </fieldset>
      </div>
      {!building && <div className={styles['trialCard']}><span>{game.mode === 'lost' ? 'FRACTURE REPORT' : game.mode === 'won' ? 'SEA TRIAL COMPLETE' : 'SEA TRIAL'}</span><strong>{game.mode === 'lost' ? `${Math.ceil(game.report!.peak * 100)}% load` : game.mode === 'won' ? '✦' : site.gusts[gustIndex]! > 0 ? '→' : '←'}</strong><p>{game.mode === 'lost' ? `Connection ${game.report!.weakFloor + 1} exceeded its strength. Your blueprint is saved for revision.` : game.mode === 'won' ? `${game.attempts} trial${game.attempts === 1 ? '' : 's'} · ${spent} bolts used` : `Wind from the ${site.gusts[gustIndex]! > 0 ? 'left' : 'right'} · strength ${Math.abs(site.gusts[gustIndex]!).toFixed(1)}`}</p></div>}
      <div className={styles['outcome']} data-result={game.mode}>
        <strong role="status">{outcome}</strong>
        <div className={styles['actions']}>
          {building ? <button className={styles['primary']} disabled={overBudget || !inBerth || !ready || !!error} onClick={() => dispatch({ type: 'test' })}>Test the forecast →</button>
            : game.mode === 'test' ? <button className={styles['primary']} onClick={() => dispatch({ type: 'pause' })}>{game.paused ? 'Resume sea trial ▶' : 'Pause sea trial Ⅱ'}</button>
            : game.mode === 'lost' ? <button className={styles['primary']} onClick={() => dispatch({ type: 'revise' })}>Revise the tower ↶</button>
            : <button className={styles['primary']} onClick={() => chooseSite((game.site + 1) % sites.length)}>{game.site === sites.length - 1 ? 'Return to first site →' : 'Next coastal site →'}</button>}
          <button className={styles['reset']} onClick={() => dispatch(building ? { type: 'reset' } : { type: 'revise' })}>{building ? 'Reset' : 'Revise'}</button>
        </div>
      </div>
    </section>
  </>;
}

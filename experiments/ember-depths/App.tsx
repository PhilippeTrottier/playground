import { useCallback, useEffect, useRef, useState } from 'react';
import { act, capacity, cargoSize, cargoValue, createGame, depth, emergencyRescue, labels, maxFuel, moveCost, nextPosition, returnDistance, snapshot, tileAt, upgradeCosts } from './core.ts';
import type { Action, Direction, Upgrade } from './core.ts';
import { MineAudio } from './audio.ts';
import { sequence } from './presentation.ts';
import type { MineScene } from './scene.ts';
import styles from './styles.module.css';

const directions: { action: Direction; arrow: string }[] = [
  { action: 'up', arrow: '↑' }, { action: 'left', arrow: '←' },
  { action: 'right', arrow: '→' }, { action: 'down', arrow: '↓' },
];
const systems: Record<Upgrade, { name: string; detail: readonly string[] }> = {
  tank: { name: 'Fuel tank', detail: ['110 → 165 fuel', '165 → 220 fuel', '220 fuel'] },
  hold: { name: 'Cargo hold', detail: ['6 → 10 slots', '10 → 14 slots', '14 slots'] },
  drill: { name: 'Drill', detail: ['Cut through basalt', 'Recover the buried sun', 'Relic-ready · efficient'] },
};

function Meter({ label, value, max, warning }: { label: string; value: number; max: number; warning: boolean }) {
  return <div className={`${styles['meter']} ${warning ? styles['warning'] : ''}`}>
    <span>{label} <b>{value}<small>/{max}</small></b></span>
    <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}><i style={{ width: `${value / max * 100}%` }} /></div>
  </div>;
}

export function App() {
  const live = useRef(createGame());
  const [game, setGame] = useState(createGame);
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const moving = useRef(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [survey, setSurvey] = useState<number | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [workshop, setWorkshop] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const scene = useRef<MineScene | null>(null);
  const audio = useRef(new MineAudio());
  const graphicsFailed = useRef(false);
  const sync = useCallback(() => setGame(structuredClone(live.current)), []);
  const dispatch = useCallback((action: Action | 'tow') => {
    if (graphicsFailed.current || !scene.current) return;
    audio.current.activate();
    if (action === 'pause') {
      act(live.current, action);
      if (live.current.paused) audio.current.stop();
      sync();
      return;
    }
    if (moving.current || live.current.paused) return;
    const before = structuredClone(live.current);
    const after = structuredClone(before);
    if (action === 'tow') emergencyRescue(after); else act(after, action);
    if (after.serial === before.serial) return;
    const value = sequence(before, after, action, matchMedia('(prefers-reduced-motion: reduce)').matches);
    setActionMessage(value.tow ? 'Rescue tug following the tunnel…' : value.depositAt >= 0 ? 'Returning to the dock…' : value.tile !== 'air' ? `Cutting ${labels[value.tile].split(' · ')[0]}…` : 'Following the tunnel…');
    setSurvey(null);
    setMapOpen(false);
    scene.current.survey(null);
    const complete = () => {
      // Pause belongs to the live presentation, including a pause during a return.
      after.paused = live.current.paused;
      live.current = after;
      moving.current = false;
      setBusy(false);
      if (after.y !== 0) setWorkshop(false);
      sync();
    };
    moving.current = true;
    setBusy(true);
    scene.current.play(value, (sound) => {
      audio.current.play(sound);
      if (sound === 'unload') setActionMessage('Unloading cargo into the dock…');
    }, complete);
  }, [sync]);

  function restart(fresh = false) {
    scene.current?.cancel();
    audio.current.stop();
    audio.current.activate();
    audio.current.play('start');
    moving.current = false;
    setBusy(false);
    live.current = createGame(fresh ? crypto.getRandomValues(new Uint32Array(1))[0]! : live.current.seed);
    setSurvey(null); setMapOpen(false); setWorkshop(false);
    scene.current?.survey(null);
    sync();
  }
  function inspect(value: number) { setSurvey(value); scene.current?.survey(value); }
  async function immerse() {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (expanded) { setExpanded(false); return; }
    try { if (!root.current?.requestFullscreen) throw new Error('Unavailable'); await root.current.requestFullscreen(); }
    catch { setExpanded(true); }
  }
  useEffect(() => {
    let disposed = false;
    const sound = audio.current;
    void import('./scene.ts').then(({ createMineScene }) => {
      if (disposed || !host.current) return;
      scene.current = createMineScene({ host: host.current, getGame: () => live.current, onMove: dispatch,
        onError: () => { graphicsFailed.current = true; sound.stop(); setError('Graphics were interrupted. Reload to reopen the mine.'); },
      });
      setReady(true);
    }).catch(() => {
      if (!disposed) { graphicsFailed.current = true; setError('This mine needs WebGL 2. Enable graphics acceleration or try a modern browser.'); }
    });
    return () => { disposed = true; scene.current?.dispose(); scene.current = null; sound.dispose(); };
  }, [dispatch]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === 'Escape' && expanded) { setExpanded(false); return; }
      const keys: Record<string, Action> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', c: 'cool', r: 'return', p: 'pause' };
      const action = keys[event.key] ?? keys[event.key.toLowerCase()];
      if (!action || live.current.phase !== 'mining') return;
      event.preventDefault();
      if (!event.repeat) dispatch(action);
    }
    function hidden() { if (document.hidden) { audio.current.stop(); if (live.current.phase === 'mining' && !live.current.paused) dispatch('pause'); } }
    function fullscreen() { setExpanded(!!document.fullscreenElement); }
    window.addEventListener('keydown', keydown);
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('fullscreenchange', fullscreen);
    return () => { window.removeEventListener('keydown', keydown); document.removeEventListener('visibilitychange', hidden); document.removeEventListener('fullscreenchange', fullscreen); };
  }, [dispatch, expanded]);

  const mining = game.phase === 'mining';
  const docked = game.y === 0 && !busy;
  const reserve = returnDistance(game);
  const active = mining && !game.paused && !error && ready && !busy;
  const ended = game.phase === 'won' || game.phase === 'lost';
  const warning = game.fuel <= reserve + 12;
  const viewDepth = survey ?? game.y;
  const modal = game.phase === 'ready' || game.paused || ended || !!error;
  const message = busy ? actionMessage : game.message;

  return <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={game.phase} data-busy={busy} data-snapshot={JSON.stringify(snapshot(game))}>
    <div ref={host} className={styles['scene']} role="img" aria-label={`Cutaway mine. Ship at ${game.y * 10} meters, column ${game.x + 1}. Tap an adjoining tile or use the direction controls.`} />
    <div className={styles['top']}>
      <div className={styles['instruments']} aria-label="Ship instruments">
        <Meter label="Fuel" value={game.fuel} max={maxFuel(game)} warning={warning} />
        <Meter label="Heat" value={game.heat} max={100} warning={game.heat >= 75} />
        <div className={styles['hold']}><span>Hold <b>{cargoSize(game)}/{capacity(game)}</b></span><strong>◈ {cargoValue(game)} <small>aboard</small></strong></div>
      </div>
      <div className={styles['tools']}>
        <button aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} onClick={() => { const next = !muted; audio.current.muted = next; if (next) audio.current.stop(); else { audio.current.activate(); audio.current.play('start'); } setMuted(next); }}>{muted ? 'Sound off' : 'Sound on'}</button>
        <button aria-label={expanded ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={() => { void immerse(); }}>{expanded ? 'Exit view' : 'Full view'}</button>
        <button disabled={!mining || !!error} aria-label={game.paused ? 'Resume expedition' : 'Pause expedition'} onClick={() => dispatch('pause')}>{game.paused ? '▶' : 'Ⅱ'}</button>
      </div>
    </div>
    <div className={styles['location']}><b>{busy ? 'IN TRANSIT' : docked ? 'SURFACE DOCK' : `${game.y * 10} m`}</b><span>{game.phase === 'won' ? '☀ Sun recovered' : game.relic ? '☀ Sun aboard · return home' : `Hull ${'◆'.repeat(game.hull)}${'◇'.repeat(3 - game.hull)}`}</span></div>
    <div className={styles['surveyControl']}>
      <button aria-expanded={mapOpen} disabled={busy} onClick={() => { setMapOpen(!mapOpen); if (mapOpen) { setSurvey(null); scene.current?.survey(null); } }}>Survey {game.seed} {mapOpen ? '−' : '+'}</button>
      {mapOpen && <section className={styles['survey']} aria-label="Mine survey">
        <div className={styles['map']} aria-label="Full mine survey; all deposits are visible">{game.grid.flatMap((row, y) => row.map((tile, x) => <i key={`${x}-${y}`} className={`${styles[tile] ?? ''} ${game.x === x && game.y === y ? styles['shipDot'] : ''}`} />))}</div>
        <div><label htmlFor="ember-survey">Inspect {viewDepth * 10} m</label><input id="ember-survey" type="range" min="0" max={depth} value={viewDepth} onChange={(event) => inspect(Number(event.target.value))} /><button onClick={() => { setSurvey(null); scene.current?.survey(null); }}>Follow ship</button><p>Cu 8 · Au 18 · Crystal 32<br />Sun: 240 m · drill II<br />Basalt: drill I</p></div>
      </section>}
    </div>
    {!modal && !busy && <>
      <div className={styles['context']}>
        {docked ? <><strong>◈ {game.credits} banked</strong><button aria-expanded={workshop} onClick={() => setWorkshop(!workshop)}>Dock workshop {workshop ? '−' : '+'}</button><small>Free fuel & cooling · drill down to depart</small></> : <><strong className={warning ? styles['danger'] : ''}>{reserve} fuel to home</strong><small>{game.fuel < reserve ? 'Reserve spent. Find a shortcut or request a tow.' : cargoSize(game) === capacity(game) ? 'Hold full. Return to bank your ore.' : game.heat >= 75 ? 'Drill is hot. Cool before cutting more rock.' : 'Open tunnels use 1 fuel and cool the drill.'}</small></>}
      </div>
      {docked && workshop && <section className={styles['workshop']} aria-label="Dock workshop"><div><h2>Dock workshop<small>◈ {game.credits} banked</small></h2><button aria-label="Close workshop" onClick={() => setWorkshop(false)}>×</button></div>{(['drill', 'tank', 'hold'] as const).map((kind) => { const level = game.upgrades[kind]; const info = systems[kind]; const cost = upgradeCosts[kind][level]; return <button key={kind} disabled={!active || cost === undefined || game.credits < cost} aria-label={`${info.name} ${level < 2 ? `upgrade ${level + 1}, ${cost} credits` : 'fully upgraded'}`} onClick={() => dispatch(kind)}><span><strong>{info.name} {'▪'.repeat(level)}{'▫'.repeat(2 - level)}</strong><small>{info.detail[level]}</small></span><b>{cost === undefined ? '✓' : `◈ ${cost}`}</b></button>; })}</section>}
    </>}
    <div className={styles['bottom']}>
      <div className={styles['status']} role="status" aria-live="polite">{message}</div>
      <div className={styles['controls']}>
        <div className={styles['utility']}><button disabled={!active || docked} onClick={() => dispatch('tow')}>Emergency tow<small>−1 hull · lose cargo</small></button><button aria-label="Restart mine" onClick={() => restart()}>↺ Restart</button></div>
        <div className={styles['driveActions']}><button disabled={!active || docked || !game.heat} onClick={() => dispatch('cool')}>❄ Cool<small>−38 heat · 2 fuel</small></button><button disabled={!active || docked || game.fuel < reserve} onClick={() => dispatch('return')}>↑ Return<small>{reserve} fuel · bank ore</small></button></div>
        <div className={styles['dpad']} aria-label="Drill direction"><span aria-hidden="true">▼</span>{directions.map(({ action, arrow }) => { const target = nextPosition(game, action); const tile = tileAt(game, target.x, target.y); return <button key={action} className={styles[action]} disabled={!active} aria-label={`Drill ${action}: ${tile ? `${labels[tile]} · ${moveCost(game, tile).fuel} fuel` : 'survey edge'}`} onClick={() => dispatch(action)}>{arrow}</button>; })}</div>
      </div>
      <small className={styles['keys']}>ARROWS / WASD · C COOL · R RETURN · P PAUSE · TAP ADJOINING TILES</small>
    </div>
    {modal && <section className={styles['overlay']} aria-label={error ? 'Graphics error' : game.paused ? 'Expedition paused' : ended ? 'Expedition result' : 'Expedition briefing'}>
      <span className={styles['resultIcon']}>{error ? '!' : game.paused ? 'Ⅱ' : game.phase === 'lost' ? '↺' : '☀'}</span>
      <h2>{error ? 'The mine couldn’t open.' : game.paused ? 'Expedition paused' : game.phase === 'won' ? 'The sun is home.' : game.phase === 'lost' ? 'Hull spent.' : 'Bring the buried sun home.'}</h2>
      <p>{error || (game.paused ? 'Plan your next cut. Fuel and heat only change when you act.' : game.phase === 'won' ? `${game.trips} trips · ${game.earned} credits earned · ${game.hull} hull remaining` : game.phase === 'lost' ? `Reached ${game.deepest * 10} m. Bank ore early and watch your return reserve.` : 'Mine ore and return to bank it. Fit drill I + II at the surface to recover the sun at 240 m.')}</p>
      <button className={styles['primary']} disabled={!error && !ready} onClick={() => error ? window.location.reload() : game.paused ? dispatch('pause') : ended ? restart() : dispatch('launch')}>{error ? 'Reload mine' : game.paused ? 'Resume expedition' : ended ? 'Try this mine again' : ready ? 'Begin expedition' : 'Opening mine…'}</button>
      {ended && !error && <button onClick={() => restart(true)}>Explore a new mine</button>}
      {game.phase === 'ready' && !error && <small>Turn-based · no hurry · free refills<br />Arrow keys / WASD or tap the direction pad</small>}
    </section>}
  </div>;
}

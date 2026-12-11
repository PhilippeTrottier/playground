import { useCallback, useEffect, useRef, useState } from 'react';
import { act, award, boostRecharge, contractCount, createGame, initializePhysics, Run, snapshot, stepSeconds } from './core.ts';
import type { Game, Input } from './core.ts';
import { createCourse } from './course.ts';
import { HarborAudio } from './audio.ts';
import { readProgress, recordWin } from './progress.ts';
import { storageKey } from '../../src/shared/storage.ts';
import styles from './styles.module.css';

function hasWon(game: Game): boolean { return game.phase === 'won'; }
function copy(game: Game): Game { return { ...game, cores: game.cores.map((core) => ({ ...core })), events: [...game.events] }; }
const saveKey = storageKey('tideline','progress-v1'); const soundKey = storageKey('tideline','muted');
function savedProgress() { try { return readProgress(localStorage.getItem(saveKey)); } catch { return readProgress(null); } }
function savedMute() { try { return localStorage.getItem(soundKey) === 'true'; } catch { return false; } }
const directions: Record<string, { x: number; z: number }> = {
  ArrowUp: { x: 0, z: -1 }, w: { x: 0, z: -1 }, ArrowDown: { x: 0, z: 1 }, s: { x: 0, z: 1 },
  ArrowLeft: { x: -1, z: 0 }, a: { x: -1, z: 0 }, ArrowRight: { x: 1, z: 0 }, d: { x: 1, z: 0 },
};
export function App() {
  const [session, setSession] = useState({ seed: 431, stage: 0 });
  const [game, setGame] = useState(createGame);
  const [progress, setProgress] = useState(savedProgress);
  const progressRef = useRef(progress);
  const [muted, setMuted] = useState(savedMute);
  const initialMuted = useRef(muted);
  const [loaded, setLoaded] = useState(false); const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false); const [immersive, setImmersive] = useState(false);
  const root = useRef<HTMLDivElement>(null); const host = useRef<HTMLDivElement>(null); const focus = useRef<HTMLDivElement>(null);
  const run = useRef<Run | null>(null); const audio = useRef<HarborAudio | null>(null);
  const keys = useRef(new Set<string>()); const boost = useRef(false); const accumulator = useRef(0);
  const clearInput = useCallback(() => { keys.current.clear(); boost.current = false; accumulator.current = 0; }, []);
  const dispatch = useCallback((action: 'start' | 'pause') => {
    const current = run.current?.game; if (!current) return;
    if (action === 'start' || current.phase === 'paused') audio.current?.activate();
    if (!act(current,action)) return;
    audio.current?.update(current); clearInput(); setGame(copy(current));
    if (current.phase === 'playing') focus.current?.focus({ preventScroll: true });
  },[clearInput]);
  useEffect(() => {
    const sound = new HarborAudio(initialMuted.current); audio.current = sound;
    return () => { sound.dispose(); audio.current = null; };
  },[]);
  useEffect(() => {
    const element = host.current; if (!element) return;
    let disposed = false; let scene: { dispose(): void } | undefined; let refresh = 0;
    void Promise.all([initializePhysics(),import('./scene.ts')]).then(([, { createScene }]) => {
      if (disposed) return;
      const active = new Run(session.seed,session.stage); run.current = active;
      audio.current?.reset();
      scene = createScene(element,{
        read: () => ({ game: active.game, alpha: accumulator.current / stepSeconds }),
        advance: (dt) => {
          if (active.game.phase !== 'playing') { accumulator.current = 0; audio.current?.update(active.game); if (root.current && audio.current) root.current.dataset['audio'] = JSON.stringify(audio.current.signals); return; }
          const serial = active.game.eventSerial; const input: Input = { x: 0, z: 0 };
          for (const key of keys.current) { const direction = directions[key]; if (direction) { input.x += direction.x; input.z += direction.z; } }
          accumulator.current = Math.min(accumulator.current + dt,stepSeconds * 5);
          while (accumulator.current >= stepSeconds && active.game.phase === 'playing') {
            input.boost = boost.current; boost.current = false; active.step(input); accumulator.current -= stepSeconds;
          }
          audio.current?.update(active.game);
          if (root.current && audio.current) root.current.dataset['audio'] = JSON.stringify(audio.current.signals);
          if (hasWon(active.game)) {
            const updated = recordWin(progressRef.current,active.game.course.stage,{ score: active.game.score,cargo: active.game.count,hull: active.game.hull,time: active.game.time });
            progressRef.current = updated; setProgress(updated);
            try { localStorage.setItem(saveKey,JSON.stringify(updated)); } catch { /* Play remains available without storage. */ }
          }
          refresh += dt;
          if (refresh >= .08 || active.game.eventSerial !== serial) { setGame(copy(active.game)); refresh = 0; }
        },
        fail: (message) => { if (active.game.phase === 'playing') act(active.game,'pause'); audio.current?.silence(); clearInput(); setError(message); },
      });
      setLoaded(true);
    }).catch(() => {
      if (!disposed) { run.current?.dispose(); run.current = null; setError('This harbor needs WebGL 2 and WebAssembly. Enable graphics acceleration or try a modern browser, then reload.'); }
    });
    return () => { disposed = true; scene?.dispose(); run.current?.dispose(); run.current = null; audio.current?.silence(); };
  },[clearInput,session]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key; const current = run.current?.game;
      if ((key === 'p' || key === 'Escape') && current && ['playing','paused'].includes(current.phase)) {
        event.preventDefault(); if (!event.repeat) dispatch('pause'); return;
      }
      if (current?.phase !== 'playing') return;
      if (directions[key]) { event.preventDefault(); keys.current.add(key); }
      if ((key === ' ' || key === 'Shift') && !(event.target instanceof HTMLButtonElement)) { event.preventDefault(); if (!event.repeat) boost.current = true; }
    }
    function keyup(event: KeyboardEvent) { keys.current.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key); }
    function pause() { audio.current?.silence(); if (run.current?.game.phase === 'playing') dispatch('pause'); else clearInput(); }
    function visibility() { if (document.hidden) pause(); }
    window.addEventListener('keydown',keydown); window.addEventListener('keyup',keyup); window.addEventListener('blur',pause); document.addEventListener('visibilitychange',visibility);
    return () => { window.removeEventListener('keydown',keydown); window.removeEventListener('keyup',keyup); window.removeEventListener('blur',pause); document.removeEventListener('visibilitychange',visibility); };
  },[clearInput,dispatch]);
  useEffect(() => {
    function change() { setImmersive(Boolean(document.fullscreenElement)); }
    document.addEventListener('fullscreenchange',change);
    return () => document.removeEventListener('fullscreenchange',change);
  },[]);
  function restart(stage = game.course.stage, newVoyage = false) {
    const seed = newVoyage ? crypto.getRandomValues(new Uint32Array(1))[0]! % 99999 : game.seed;
    clearInput(); audio.current?.silence(); setLoaded(false); setError(''); setGame(createGame(seed,stage)); setSession({ seed,stage });
  }
  function toggleSound() {
    const value = !muted; setMuted(value); audio.current?.activate(); audio.current?.mute(value);
    try { localStorage.setItem(soundKey,String(value)); } catch { /* Sound works without storage. */ }
  }
  async function fullscreen() {
    if (document.fullscreenElement) { await document.exitFullscreen(); return; }
    if (expanded) { setExpanded(false); return; }
    try { if (root.current?.requestFullscreen) await root.current.requestFullscreen(); else setExpanded(true); } catch { setExpanded(true); }
  }
  function touchDown(event: React.PointerEvent<HTMLButtonElement>, key: string) { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); keys.current.add(key); }
  function touchUp(key: string) { keys.current.delete(key); }
  const playing = game.phase === 'playing'; const ended = game.phase === 'won' || game.phase === 'lost';
  const remaining = Math.max(0,Math.ceil(game.course.seconds - game.time)); const active = loaded && !error;
  const record = progress.records[game.course.stage]; const secured = game.count >= game.course.quota;
  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-phase={game.phase} data-snapshot={JSON.stringify(snapshot(game))}>
      <div className={styles['stage']} ref={focus} tabIndex={0} aria-label="Harbor controls. WASD or arrows steer. Space boosts. P pauses.">
        <div className={styles['scene']} ref={host} role="img" aria-label={`3D harbor: ${game.course.name}. Golden rover, glowing cargo, pink patrols and green extraction dock.`} />
        <div className={styles['topbar']}>
          <div className={styles['contract']}><span>CONTRACT {game.course.stage + 1} / {contractCount}</span><strong>{game.course.name}</strong></div>
          <div className={styles['tools']}>
            <button onClick={toggleSound} aria-label={muted ? 'Enable sound' : 'Mute sound'} aria-pressed={!muted}>{muted ? 'Sound off' : 'Sound on'}</button>
            <button onClick={() => { void fullscreen(); }} aria-label={expanded || immersive ? 'Exit full view' : 'Enter full view'}>⛶<span className={styles['fullText']}>{expanded || immersive ? ' Exit view' : ' Full view'}</span></button>
            <button onClick={() => dispatch('pause')} disabled={!active || !['playing','paused'].includes(game.phase)} aria-label={game.phase === 'paused' ? 'Resume recovery' : 'Pause recovery'}>{game.phase === 'paused' ? '▶' : 'Ⅱ'}</button>
          </div>
        </div>
        {(playing || game.phase === 'paused') && <div className={styles['hud']} aria-label="Recovery status">
          <div className={styles['cargo']}><span>◆ CARGO</span><strong>{game.count}<small> / {game.course.quota}</small></strong><div aria-label={`${game.count} of ${game.cores.length} cores collected`}>{game.cores.map((core,i) => <i key={i} className={core.collected ? styles['collected'] : ''}>{core.collected ? '◆' : '◇'}</i>)}</div></div>
          <div className={styles['hull']}><span>HULL</span><strong aria-label={`${game.hull} of 3 hull`}>{'▰'.repeat(game.hull)}<i>{'▱'.repeat(3-game.hull)}</i></strong></div>
          <div className={remaining <= 10 ? styles['urgent'] : ''}><span>TIDE IN</span><strong>{remaining}<small>s</small></strong></div>
        </div>}
        {game.phase === 'ready' && !error && <section className={styles['intro']}>
          <span className={styles['eyebrow']}>VOYAGE {String(game.seed).padStart(5,'0')}</span>
          <h2>{game.course.name}</h2><p>{game.course.brief}<br />{game.course.quota} needed · {game.cores.length} available · {game.course.seconds}s · 3 hull</p>
          <div className={styles['brief']}><span><b>Steer</b><small className={styles['desktopHint']}>WASD / arrows</small><small className={styles['mobileHint']}>Hold direction pad</small></span><span><b>Shielded boost</b><small className={styles['desktopHint']}>Space / Shift</small><small className={styles['mobileHint']}>Tap Boost</small></span></div>
          <button className={styles['primary']} disabled={!active} onClick={() => dispatch('start')}>{loaded ? 'Begin recovery' : 'Opening harbor…'}<span aria-hidden="true">→</span></button>
          <nav className={styles['contracts']} aria-label="Select contract">{Array.from({ length: contractCount },(_,stage) => <button key={stage} disabled={!active || stage > progress.unlocked} aria-label={`Contract ${stage+1}: ${createCourse(game.seed,stage).name}${stage > progress.unlocked ? ', locked' : ''}`} aria-current={stage === game.course.stage ? 'step' : undefined} onClick={() => restart(stage)}>{stage+1}{progress.records[stage] && <i>✓</i>}</button>)}</nav>
          <div className={styles['record']}>{record ? `Best ${record.score} · ${record.cargo} cargo · ${record.hull} hull` : game.course.stage === contractCount-1 ? 'Final contract. Extract to clear the voyage.' : 'Extract to unlock the next contract.'}</div>
          <button className={styles['textButton']} disabled={!active} onClick={() => restart(0,true)}>New voyage</button>
        </section>}
        {game.phase === 'paused' && !error && <section className={styles['outcome']}>
          <span className={styles['eyebrow']}>RECOVERY PAUSED</span><h2>Paused</h2><p>The rover and tide are stopped.</p>
          <button className={styles['primary']} onClick={() => dispatch('pause')}>Resume recovery <span aria-hidden="true">→</span></button>
          <button className={styles['secondary']} onClick={() => restart()}>Restart contract</button>
        </section>}
        {ended && !error && <section className={styles['outcome']}>
          <span className={styles['eyebrow']}>{game.phase === 'won' ? award(game) === 'sweep' ? 'FULL CARGO · INTACT HULL' : award(game) === 'clean' ? 'INTACT HULL' : 'CARGO SECURED' : 'CONTRACT LOST'}</span>
          <h2>{game.phase === 'won' ? 'Extracted' : game.hull <= 0 ? 'Hull lost' : 'Tide arrived'}</h2>
          <p>{game.phase === 'won' ? `${game.count} cores · ${game.hull} hull · ${game.time.toFixed(1)}s` : game.message}</p>
          {game.phase === 'won' && <strong className={styles['score']}>{game.score}<small>{record && game.score >= record.score ? 'Best recovery' : `Best ${record?.score ?? game.score}`}</small></strong>}
          {game.phase === 'won' && <button className={styles['primary']} onClick={() => restart(game.course.stage < contractCount-1 ? game.course.stage+1 : 0,game.course.stage === contractCount-1)}>{game.course.stage < contractCount-1 ? 'Next contract' : 'New voyage'} <span aria-hidden="true">→</span></button>}
          <button className={game.phase === 'lost' ? styles['primary'] : styles['secondary']} onClick={() => restart()}>Retry contract <span aria-hidden="true">↺</span></button>
          <button className={styles['textButton']} onClick={() => restart(0,true)}>Change voyage</button>
        </section>}
        {error && <section className={styles['outcome']} role="alert"><h2>Harbor unavailable</h2><p>{error}</p><button className={styles['primary']} onClick={() => window.location.reload()}>Reload harbor</button></section>}
        {playing && <div className={`${styles['objective']} ${secured ? styles['dockOpen'] : ''}`}><b>{secured ? '⊕ Dock open' : `◆ ${game.course.quota-game.count} more to open dock`}</b><span>{secured ? 'Extract or collect extra cargo' : 'Collect glowing cores on contact'}</span></div>}
        {playing && game.event === 'hit' && game.invulnerable > .9 && <div className={styles['hit']} role="presentation">−1 HULL</div>}
      </div>
      <div className={styles['controls']}>
        <div className={styles['keyboard']}><div><kbd>W</kbd><span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span></div><p><strong>Steer</strong><span>Arrows also work · P pauses</span></p></div>
        <div className={styles['touchPad']} aria-label="Rover direction controls">{[{ key:'ArrowUp',text:'↑',name:'Move north' },{ key:'ArrowLeft',text:'←',name:'Move west' },{ key:'ArrowDown',text:'↓',name:'Move south' },{ key:'ArrowRight',text:'→',name:'Move east' }].map((direction) => <button key={direction.key} disabled={!playing || !active} aria-label={direction.name}
          onPointerDown={(event) => touchDown(event,direction.key)} onPointerUp={() => touchUp(direction.key)} onPointerCancel={() => touchUp(direction.key)} onLostPointerCapture={() => touchUp(direction.key)}
          onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); keys.current.add(direction.key); } }} onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') touchUp(direction.key); }} onBlur={() => touchUp(direction.key)}>{direction.text}</button>)}</div>
        <div className={styles['boostHelp']}><strong>{game.boost > 0 ? 'Shield active' : game.recharge > 0 ? 'Boost recharging' : 'Boost through patrol shields'}</strong><span>More cargo adds weight.</span></div>
        <button className={styles['boost']} disabled={!playing || !active || game.recharge > 0} onClick={() => { boost.current = true; focus.current?.focus({ preventScroll: true }); }}><span>↯</span><div>{game.recharge > 0 ? `${game.recharge.toFixed(1)}s` : 'Boost'}<small className={styles['desktopHint']}>SPACE / SHIFT</small></div><i style={{ transform: `scaleX(${1-game.recharge/boostRecharge})` }} /></button>
      </div>
      <div className={styles['status']} role="status" aria-live="polite">{game.phase === 'ready' ? 'Extra cores: 250 points each. More cargo adds weight.' : game.message}</div>

    </div>
  );
}

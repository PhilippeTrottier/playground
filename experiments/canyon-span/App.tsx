import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { storageKey } from '../../src/shared/storage.ts';
import { act, advance, approachSeconds, cost, createGame, crossingSeconds, currentFrame, joints, materials, memberCost, memberIndex, members, siteFor, sites } from './core.ts';
import type { Action, Material } from './core.ts';
import { createAudio } from './audio.ts';
import type { BridgeAudio } from './audio.ts';
import { soundEvents } from './presentation.ts';
import type { BridgeScene } from './scene.ts';
import styles from './styles.module.css';

const recordKey = storageKey('canyon-span', 'records-v1');
const muteKey = storageKey('canyon-span', 'muted');
function readMuted() { try { return localStorage.getItem(muteKey) === 'true'; } catch { return false; } }
function readRecords(): Record<string, number> {
  try { const value: unknown = JSON.parse(localStorage.getItem(recordKey) ?? '{}'); if (!value || typeof value !== 'object' || Array.isArray(value)) return {}; return Object.fromEntries(Object.entries(value).filter(([key, price]) => /^\d{1,3}$/.test(key) && Number(key) < 120 && Number.isInteger(price) && Number(price) > 0 && Number(price) < 1000)); } catch { return {}; }
}
export function App() {
  const query = useQueryString(); const parameter = new URLSearchParams(query).get('survey');
  const seed = parameter !== null && /^\d{1,3}$/.test(parameter) && Number(parameter) < 120 ? Number(parameter) : 0;
  return <Bridge key={seed} seed={seed} />;
}
function Bridge({ seed }: { seed: number }) {
  const [game, setGame] = useState(() => createGame(seed));
  const [from, setFrom] = useState(0); const [to, setTo] = useState(() => members(siteFor(seed))[0]!.b);
  const [anchor, setAnchor] = useState<number | null>(null); const [tool, setTool] = useState<Material | 'remove'>('timber');
  const [records, setRecords] = useState(readRecords); const [muted, setMuted] = useState(readMuted); const [expanded, setExpanded] = useState(false);
  const [surveyDraft, setSurveyDraft] = useState(String(seed + 1));
  const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('Tap two numbered joints to fit a bar.');
  const rootRef = useRef<HTMLDivElement>(null); const hostRef = useRef<HTMLDivElement>(null); const sceneRef = useRef<BridgeScene | null>(null);
  const audioRef = useRef<BridgeAudio | null>(null); const activated = useRef(false); const mutedRef = useRef(muted);
  const gameRef = useRef(createGame(seed)); const choiceRef = useRef({ from, to, anchor, tool });
  function activate() { activated.current = true; audioRef.current?.activate(); }
  function dispatch(action: Action) {
    activate(); const before = gameRef.current; const next = act(before, action); gameRef.current = next; setGame(next);
    const sound = action.type === 'fit' ? next === before ? 'reject' : action.material ? 'build' : 'remove' : action.type === 'test' ? next === before ? 'reject' : 'launch' : action.type === 'undo' ? 'remove' : action.type === 'pause' ? 'select' : 'revise';
    audioRef.current?.event(sound); audioRef.current?.engine(next.mode === 'running' && !next.paused, currentFrame(next)?.peak ?? 0);
    if (action.type === 'reset' || action.type === 'revise') { setAnchor(null); choiceRef.current.anchor = null; setNotice('Tap two numbered joints to fit a bar.'); }
    return next !== before;
  }
  function fit(a: number, b: number) {
    const site = siteFor(seed); const index = memberIndex(site, a, b);
    if (index < 0) { activate(); audioRef.current?.event('reject'); setNotice(a === b ? 'Choose two different joints.' : 'That line is unavailable: use a shorter bar or an intermediate joint.'); return; }
    const changed = dispatch({ type: 'fit', index, material: choiceRef.current.tool === 'remove' ? null : choiceRef.current.tool });
    if (!changed) { setNotice(choiceRef.current.tool === 'remove' ? 'This line is already empty.' : 'This material is already fitted.'); return; }
    setNotice(choiceRef.current.tool === 'remove' ? 'Bar removed. Its full cost is refunded.' : `${materials[choiceRef.current.tool].name} fitted: ${joints(site)[a]!.label} to ${joints(site)[b]!.label}.`);
  }
  function chooseJoint(index: number) {
    const current = choiceRef.current;
    activate(); audioRef.current?.event('select');
    if (current.anchor === null) { current.anchor = index; current.from = index; setFrom(index); setAnchor(index); setNotice(`Joint ${index + 1} selected. Choose its other end.`); }
    else { const start = current.anchor; current.to = index; setTo(index); fit(start, index); current.anchor = null; setAnchor(null); }
  }
  function chooseMember(index: number) {
    const bar = members(siteFor(seed))[index]!; choiceRef.current.from = bar.a; choiceRef.current.to = bar.b; choiceRef.current.anchor = null; setFrom(bar.a); setTo(bar.b); setAnchor(null); activate(); audioRef.current?.event('select');
    if (choiceRef.current.tool === 'remove') dispatch({ type: 'fit', index, material: null }); else setNotice('Bar selected. Choose a material and Fit bar to replace it.');
  }
  const onJoint = useEffectEvent(chooseJoint);
  const onMember = useEffectEvent(chooseMember);
  useEffect(() => {
    const host = hostRef.current; if (!host) return;
    let disposed = false; let sinceNotify = 0; let creakTime = 0; const audio = createAudio(); audioRef.current = audio; audio.mute(mutedRef.current);
    function visibility() { if (document.hidden) audio.suspend(); else if (activated.current) audio.activate(); }
    document.addEventListener('visibilitychange', visibility);
    void import('./scene.ts').then(({ createScene }) => {
      if (disposed) return;
      sceneRef.current = createScene(host, {
        read: () => ({ game: gameRef.current, selected: memberIndex(siteFor(seed), choiceRef.current.from, choiceRef.current.to), anchor: choiceRef.current.anchor }),
        joint: (index) => onJoint(index), member: (index) => onMember(index),
        step(dt) {
          const before = gameRef.current; const next = advance(before, dt); gameRef.current = next; sinceNotify += dt;
          for (const event of soundEvents(before, next)) audio.event(event);
          const strain = currentFrame(next)?.peak ?? 0; audio.engine(next.mode === 'running' && !next.paused, strain);
          if (next.mode === 'running' && !next.paused && strain > .72) { creakTime += dt; if (creakTime > .7) { audio.event('creak'); creakTime = 0; } }
          if (next.mode === 'won' && before.mode !== 'won') {
            const price = cost(siteFor(seed), next.design);
            setRecords((current) => ({ ...current, [seed]: Math.min(current[seed] ?? Infinity, price) }));
          }
          if (next !== before && (sinceNotify >= .1 || next.mode !== before.mode)) { setGame(next); sinceNotify = 0; }
        },
        fail(message) { audio.engine(false, 0); setError(message); },
      }); setReady(true);
    }).catch(() => { if (!disposed) setError('This scene needs WebGL graphics. Enable hardware acceleration in a supported browser, then reload.'); });
    return () => { disposed = true; sceneRef.current?.dispose(); sceneRef.current = null; audio.dispose(); audioRef.current = null; document.removeEventListener('visibilitychange', visibility); };
  }, [seed]);
  useEffect(() => { try { localStorage.setItem(recordKey, JSON.stringify(records)); } catch { /* Best scores remain available for this visit. */ } }, [records]);
  useEffect(() => {
    function fullscreen() { setExpanded(document.fullscreenElement === rootRef.current); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape') setExpanded(false); }
    document.addEventListener('fullscreenchange', fullscreen); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('fullscreenchange', fullscreen); document.removeEventListener('keydown', escape); };
  }, []);
  async function immerse() {
    activate();
    if (expanded) { if (document.fullscreenElement) await document.exitFullscreen(); setExpanded(false); }
    else { setExpanded(true); try { await rootRef.current?.requestFullscreen?.(); } catch { /* Expanded view remains available when fullscreen is unsupported. */ } }
  }
  function chooseTool(value: Material | 'remove') { setTool(value); choiceRef.current.tool = value; activate(); audioRef.current?.event('select'); }
  function chooseSite(index: number) { activate(); updateQuery({ survey: String((index + 120) % 120) }, 'push'); }
  function loadSurvey() {
    const number = Number(surveyDraft);
    if (Number.isInteger(number) && number >= 1 && number <= 120) chooseSite(number - 1);
    else setNotice('Choose a survey number from 1 to 120.');
  }
  const site = siteFor(seed); const nodes = joints(site); const slots = members(site); const selected = memberIndex(site, from, to);
  const spent = cost(site, game.design); const building = game.mode === 'build'; const active = game.mode === 'running' || game.mode === 'collapsing'; const frame = currentFrame(game); const overBudget = spent > site.budget;
  const status = game.mode === 'won' ? 'Delivery complete' : game.mode === 'lost' ? 'Bridge lost' : game.mode === 'collapsing' ? game.paused ? 'Collapse paused' : 'The bridge is breaking' : game.mode === 'running' ? game.paused ? 'Crossing paused' : 'Truck on the span' : overBudget ? `${spent - site.budget} credits over budget` : notice;
  return (
    <div ref={rootRef} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-mode={game.mode}>
      <div className={styles['mission']}>
        <select aria-label="Crossing" value={seed % 8} onChange={(event) => chooseSite(Math.floor(seed / 8) * 8 + Number(event.target.value))}>
          {sites.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}
        </select>
        <div className={styles['survey']}><label>Survey <input aria-label="Survey number" type="number" min={1} max={120} value={surveyDraft} onChange={(event) => setSurveyDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') loadSurvey(); }} /></label><button onClick={loadSurvey}>Go</button><button onClick={() => chooseSite(seed + 17)}>New survey</button></div>
        <div className={styles['tools']}><button aria-pressed={muted} onClick={() => { activate(); audioRef.current?.mute(!muted); mutedRef.current = !muted; setMuted(!muted); try { localStorage.setItem(muteKey, String(!muted)); } catch { /* Sound still follows the current choice. */ } }}>{muted ? 'Sound off' : 'Sound on'}</button><button onClick={() => { void immerse(); }}>{expanded ? 'Exit view' : 'Full view'}</button></div>
      </div>
      <section className={styles['stage']} aria-label="Bridge and canyon">
        <div className={styles['brief']}><h2>{site.name}</h2><p>{site.note}</p></div>
        <div className={styles['payload']}><strong>{site.load} t</strong><span>payload</span></div>
        <div ref={hostRef} className={styles['viewport']} role="img" aria-label="Bridge construction scene. Tap two numbered joints to build, or use the From and To controls. Drag to orbit in 3D." />
        {!ready && !error && <div className={styles['loading']} role="status">Loading canyon…</div>}
        {error && <div className={styles['error']} role="alert"><strong>Graphics unavailable</strong><p>{error}</p><button onClick={() => window.location.reload()}>Reload scene</button></div>}
        <div className={styles['sceneFoot']}><span>{building ? anchor === null ? 'Tap two joints to build' : `From ${anchor + 1} · choose the other end` : 'Teal: safe · amber: strained · red: failed'}</span><div><button onClick={() => sceneRef.current?.view(true)}>Side</button><button onClick={() => sceneRef.current?.view(false)}>3D</button></div></div>
        {!building && <div className={styles['trialTrack']} aria-label="Crossing progress"><i style={{ width: `${game.elapsed / (approachSeconds + crossingSeconds) * 100}%` }} /></div>}
      </section>
      <section className={styles['bench']} aria-label="Bridge controls">
        <div className={styles['budget']} data-over={overBudget}><strong>{spent}<small> / {site.budget} credits</small></strong><span>{records[seed] ? `Best ${records[seed]} credits` : `${game.design.filter(Boolean).length} bars fitted`}</span></div>
        {building && <div className={styles['construction']}>
          <div className={styles['materials']} aria-label="Building material">{(['timber', 'steel', 'remove'] as const).map((value) => <button key={value} aria-pressed={tool === value} data-material={value} onClick={() => chooseTool(value)}>{value === 'remove' ? 'Remove' : materials[value].name}</button>)}</div>
          <div className={styles['connection']}><label>From<select aria-label="From joint" value={from} onChange={(event) => { const value = Number(event.target.value); setFrom(value); choiceRef.current.from = value; setAnchor(null); choiceRef.current.anchor = null; }}>{nodes.map((node, i) => <option key={i} value={i}>{i + 1}. {node.label}</option>)}</select></label><span>→</span><label>To<select aria-label="To joint" value={to} onChange={(event) => { const value = Number(event.target.value); setTo(value); choiceRef.current.to = value; }}>{nodes.map((node, i) => <option key={i} value={i}>{i + 1}. {node.label}</option>)}</select></label><button disabled={!ready || !!error} onClick={() => fit(from, to)}>{tool === 'remove' ? 'Remove bar' : 'Fit bar'}<small>{selected >= 0 && tool !== 'remove' ? `${memberCost(site, selected, tool)} cr` : selected >= 0 ? 'Refund' : 'Unavailable'}</small></button></div>
        </div>}
        {!building && <div className={styles['crossingInfo']}><strong>{game.mode === 'won' ? `${site.budget - spent} credits saved` : `Peak load ${Math.round((frame?.peak ?? 0) * 100)}%`}</strong><span>{game.mode === 'won' ? `${Math.round((1 - game.trial!.peak) * 100)}% strength reserve · try a cheaper design` : game.mode === 'lost' ? `${game.attempts} trial${game.attempts === 1 ? '' : 's'}` : game.mode === 'collapsing' ? frame?.reason : 'Fails above 100% load · deformation shown at 3×'}</span></div>}
        <div className={styles['status']} role="status"><strong>{status}</strong>{game.mode === 'lost' && <span>{frame?.reason}</span>}</div>
        <div className={styles['actions']}>
          {building ? <button className={styles['primary']} disabled={overBudget || !ready || !!error} onClick={() => dispatch({ type: 'test' })}>Send the truck →</button>
            : active ? <button className={styles['primary']} onClick={() => dispatch({ type: 'pause' })}>{game.paused ? 'Resume crossing' : 'Pause crossing'}</button>
            : game.mode === 'lost' ? <button className={styles['primary']} onClick={() => dispatch({ type: 'revise' })}>Revise the bridge</button>
            : <button className={styles['primary']} onClick={() => chooseSite(seed + 1)}>Next crossing →</button>}
          {building ? <button disabled={!game.history.length} onClick={() => dispatch({ type: 'undo' })}>Undo</button> : <button onClick={() => dispatch({ type: 'revise' })}>Edit</button>}
          <button disabled={building && !game.design.some(Boolean)} onClick={() => dispatch({ type: 'reset' })}>Clear</button>
        </div>
      </section>
      <details className={styles['details']}><summary>Built bars & controls</summary><p>Tap two joints to fit the selected material. Bars up to 4.8 m long join only at their ends. Road and supports are provided. Removing a bar refunds its cost. Drag in 3D to orbit.</p><div className={styles['barList']}>{slots.map((slot, i) => game.design[i] && <button key={i} disabled={!building} onClick={() => chooseMember(i)}>{slot.name} · {game.design[i]}</button>)}</div><button onClick={() => { try { localStorage.removeItem(recordKey); } catch { /* Optional records. */ } setRecords({}); }}>Forget best scores</button></details>
    </div>
  );
}

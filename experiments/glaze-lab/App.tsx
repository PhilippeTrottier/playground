import { useEffect, useMemo, useRef, useState } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { forms, inks, readSettings } from './core.ts';
import type { Form, Ink, Settings, Tool } from './core.ts';
import { recipes } from './field.ts';
import type { Recipe } from './field.ts';
import { Icon, Stamp } from './Icons.tsx';
import { workshop } from './workshop.ts';
import styles from './styles.module.css';

const sizes = [2.8, 5, 9];
const tools: Tool[] = ['Turn', 'Paint', 'Erase'];

export function App() {
  const query = useQueryString();
  const settings = useMemo(() => readSettings(query), [query]);
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [spin, setSpin] = useState(true);
  const [tile, setTile] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [tool, setTool] = useState<Tool>('Turn');
  const [size, setSize] = useState(1);
  const [sound, setSound] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [undo, setUndo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState('Pattern');
  const [notice, setNotice] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const session = useRef<ReturnType<typeof workshop> | null>(null);
  const timer = useRef<number | undefined>(undefined);

  function message(text: string) {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = window.setTimeout(() => setNotice(''), 2800);
  }
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    function reduce() { if (media.matches) setPlaying(false); }
    function fullscreen() { setExpanded(document.fullscreenElement === root.current); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape' && !document.fullscreenElement) setExpanded(false); }
    media.addEventListener('change', reduce);
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', escape);
    session.current = workshop(host.current!, cursor.current!, {
      fallback() { setFallback(true); setTile(true); setTool('Paint'); },
      manualTurn() { setSpin(false); },
      history: setUndo, message,
    });
    return () => {
      clearTimeout(timer.current);
      media.removeEventListener('change', reduce);
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', escape);
      session.current?.dispose();
      session.current = null;
    };
  }, []);
  useEffect(() => {
    session.current?.update({ settings, playing, spin: spin && playing && tool === 'Turn', tile, tool, radius: sizes[size]! });
  }, [settings, playing, spin, tool, size, tile]);

  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    const start = patch.seed !== undefined || patch.recipe !== undefined;
    updateQuery({
      form: next.form, recipe: next.recipe, ink: next.ink, seed: String(next.seed),
      reverse: next.reverse ? '1' : null, density: String(next.density),
    }, start ? 'push' : 'replace');
    if (patch.density === undefined) session.current?.sound.tap(start ? 392 : 587);
  }
  function selectView(flat: boolean) {
    if (flat === tile) return;
    setTile(flat);
    if (flat && tool === 'Turn') setTool('Paint');
    if (!flat) setTool('Turn');
    session.current?.sound.tap(flat ? 523 : 330);
  }
  function edit(action: 'Undo' | 'Clear' | 'Reset') {
    if (action === 'Clear') setTool('Paint');
    if (action === 'Undo') setPlaying(false);
    session.current?.edit(action);
    message({ Clear: 'Cleared. Paint to start growing.', Undo: 'Rewound and paused.', Reset: 'Starter restored.' }[action]);
  }
  function play() {
    if (playing) session.current?.sound.stop();
    else session.current?.sound.tap(440);
    setPlaying(!playing);
  }
  async function toggleSound() {
    setSound(!sound);
    try { await session.current?.sound.toggle(!sound); }
    catch { setSound(false); message('Audio unavailable.'); }
  }
  async function expand() {
    setExpanded(!expanded);
    try {
      if (!expanded) await root.current?.requestFullscreen?.();
      else if (document.fullscreenElement === root.current) await document.exitFullscreen();
    } catch {
      setExpanded(!expanded || document.fullscreenElement === root.current);
    }
  }
  async function save() {
    setBusy(true);
    try {
      await session.current?.download();
      if (session.current) message('Tile exported · 3072 × 1536 PNG');
    } catch { if (session.current) message('PNG export failed. Try again.'); }
    finally { if (session.current) setBusy(false); }
  }

  const hint = tool === 'Turn' ? 'Drag to turn · Choose Paint to draw' : tile
    ? 'Paint the center tile · Edges wrap' : 'Draw on the glaze · Turn to reach the back';
  return <div ref={root} className={styles['lab']} data-expanded={expanded}>
    <section className={styles['stage']} aria-label="Glazing studio" data-flat={tile}>
      <div className={styles['top']}>
        <div className={styles['group']}>
          <button disabled={fallback} aria-pressed={!tile} onClick={() => selectView(false)}>Vessel</button>
          <button aria-pressed={tile} onClick={() => selectView(true)}>Tile</button>
        </div>
        <div className={styles['group']}>
          {!tile && <button aria-pressed={spin && tool === 'Turn'} aria-label="Auto turn" title="Auto turn"
            onClick={() => {
              if (!spin || tool !== 'Turn') { setTool('Turn'); setPlaying(true); setSpin(true); }
              else setSpin(false);
            }}><Icon name="Spin" /></button>}
          <button aria-label={sound ? 'Mute sound' : 'Enable sound'} title={sound ? 'Mute sound' : 'Enable sound'}
            onClick={() => void toggleSound()}><Icon name={sound ? 'Sound' : 'Silent'} /></button>
          <button aria-label={expanded ? 'Exit full view' : 'Expand'} title={expanded ? 'Exit full view' : 'Expand'}
            onClick={() => void expand()}><Icon name={expanded ? 'Exit' : 'Expand'} /></button>
        </div>
      </div>
      <div ref={host} className={styles['host']} data-turn={tool === 'Turn'} tabIndex={0}
        role="application" aria-label={tool === 'Turn' ? 'Drag or use arrows to turn the vessel' : tool + ' with pointer or arrows and Space'}>
        <div ref={cursor} className={styles['cursor']} hidden />
      </div>
      <div className={styles['dock']}>
        {fallback && <div role="status">3D unavailable. Reload to retry WebGL 2.</div>}
        <div className={styles['hint']} role="status">{notice || hint}</div>
        <div className={styles['row']}>
          <button onClick={play} className={styles['play']} title={playing ? 'Pause growth' : 'Grow pattern'}
            aria-label={playing ? 'Pause growth' : 'Grow pattern'}><Icon name={playing ? 'Pause' : 'Play'} /></button>
          <div className={styles['group']}>
            {tools.filter(t => !tile || t !== 'Turn').map(t => <button key={t} aria-pressed={tool === t}
              onClick={() => setTool(t)}><Icon name={t} />{t}</button>)}
            {tool !== 'Turn' && <button aria-label={'Brush size ' + ['small', 'medium', 'large'][size] + '. Change size'}
              title="Change brush size" onClick={() => setSize((size + 1) % sizes.length)}>
              <span className={styles['dot']} style={{ width: 8 + size * 6 }} /></button>}
            <button title="Undo" aria-label="Undo" disabled={!undo} onClick={() => edit('Undo')}><Icon name="Undo" /></button>
          </div>
        </div>
      </div>
    </section>

    <aside className={styles['bench']} aria-label="Design controls" data-panel={panel}>
      <div className={styles['tabs']}>
        {['Pattern', 'Finish'].map(tab => <button key={tab} aria-pressed={tab === panel} onClick={() => setPanel(tab)}>{tab}</button>)}
      </div>
      <div className={styles['patterns']}>
        <div className={styles['heading']}><h2>Start pattern</h2><span>#{settings.seed}</span></div>
        <div className={styles['choices']} role="group" aria-label="Start a new pattern">
          {(Object.keys(recipes) as Recipe[]).map(recipe => <button key={recipe} aria-pressed={recipe === settings.recipe}
            onClick={() => { if (recipe !== settings.recipe) change({ recipe }); else edit('Reset'); }}>
            <Stamp name={recipe} />{recipes[recipe].name}</button>)}
        </div>
        <div className={styles['actions']}>
          <button onClick={() => change({ seed: Math.floor(Math.random() * 999999) })}><Icon name="Shuffle" />Shuffle</button>
          <button onClick={() => edit('Reset')}><Icon name="Reset" />Reset</button>
          <button onClick={() => edit('Clear')}><Icon name="Clear" />Clear</button>
        </div>
      </div>
      <div className={styles['finish']}>
        {!tile && <>
          <div className={styles['heading']}><h2>Form</h2></div>
          <div className={styles['choices']} role="group" aria-label="Vessel form">
            {(Object.keys(forms) as Form[]).map(form => <button key={form} aria-pressed={settings.form === form}
              onClick={() => change({ form })}><Stamp name={form} />{forms[form]}</button>)}
          </div>
        </>}
        <div className={styles['heading']}><h2>Ink pair</h2><span>{inks[settings.ink][0]}</span></div>
        <div className={styles['swatches']} role="group" aria-label="Ink pair">
          {(Object.keys(inks) as Ink[]).map(ink => {
            const [name, dark, light] = inks[ink];
            return <button key={ink} aria-label={name} title={name} aria-pressed={ink === settings.ink} onClick={() => change({ ink })}>
              <span style={{ background: 'linear-gradient(135deg,' + dark + ' 50%,' + light + ' 50%)', rotate: settings.reverse ? '180deg' : '0deg' }} />
            </button>;
          })}
          <button title="Swap inks" aria-label="Swap inks" onClick={() => change({ reverse: !settings.reverse })}><Icon name="Swap" /></button>
        </div>
        <label className={styles['weight']}>Ink weight
          <input type="range" min="0" max="100" value={settings.density} onChange={event => change({ density: event.target.valueAsNumber })} />
        </label>
      </div>
      <button className={styles['save']} disabled={busy} onClick={() => void save()}><Icon name="Save" />{busy ? 'Saving…' : 'Save tile'}<span>PNG</span></button>
    </aside>
  </div>;
}

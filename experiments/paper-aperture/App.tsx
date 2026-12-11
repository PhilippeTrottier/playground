import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { buildSculpture, formLabels, forms, palettes, papers, presets, readSettings, settingsQuery } from './core.ts';
import type { Form, Settings } from './core.ts';
import { createPaperScene } from './scene.ts';
import type { PaperScene } from './scene.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const studyNumbers: Record<Form, string> = { crown: '01', bloom: '02', pinwheel: '03' };
const symbols: Record<Form, string> = { crown: '♜', bloom: '✳', pinwheel: '✺' };

export function App() {
  const query = useQueryString();
  const settings = useMemo(() => readSettings(query), [query]);
  const model = useMemo(() => buildSculpture(settings), [settings]);
  const reduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [turnChoice, setTurnChoice] = useState<boolean>();
  const [breathing, setBreathing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('Start with a study. Make it your own.');
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<PaperScene | null>(null);
  const downloads = useRef(new Set<string>());
  const alive = useRef(true);
  const turning = turnChoice ?? !reduced;

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    alive.current = true;
    const urls = downloads.current;
    function fail(message: string) {
      if (!alive.current) return;
      container!.querySelector('[role="alert"]')?.remove();
      const error = document.createElement('p');
      error.setAttribute('role', 'alert');
      error.className = styles['failure']!;
      error.textContent = message;
      container!.append(error);
    }
    try { controller.current = createPaperScene(container, fail); }
    catch { fail('This studio needs WebGL 2. Try a current browser with graphics acceleration enabled, then reload. Your construction settings remain in the address bar.'); }
    return () => {
      alive.current = false;
      controller.current?.dispose();
      controller.current = null;
      container.replaceChildren();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);
  useEffect(() => { controller.current?.update(settings, reduced); }, [settings, reduced]);
  useEffect(() => { controller.current?.motion(turning, breathing); }, [turning, breathing]);

  function change(patch: Partial<Settings>, mode: 'push' | 'replace' = 'replace') {
    updateQuery(settingsQuery({ ...settings, ...patch }), mode);
  }
  function choose(form: Form) {
    updateQuery(settingsQuery(presets[form]), 'push');
    setNotice(`${formLabels[form]} study opened. Try unfolding it to see the construction.`);
  }
  function reset() {
    updateQuery(settingsQuery(presets[settings.form]), 'push');
    controller.current?.camera('home');
    setNotice('A fresh sheet. This study is back to its original folds.');
  }
  function cutPaper(cut: number) {
    change({ cut }, 'push');
    setNotice(`${['Uncut paper', 'Slits', 'Windows'][cut]} catch the light in a different way.`);
  }
  function toggleTurntable() {
    setTurnChoice(!turning);
    setNotice(turning ? 'Turntable paused. A quiet moment to look closer.' : 'Turntable moving. Pause whenever the light is right.');
  }
  function toggleBreathing() {
    setBreathing(!breathing);
    setNotice(breathing ? 'The creases are still.' : 'The creases are breathing. Your chosen fold stays saved.');
  }
  async function share() {
    updateQuery(settingsQuery(settings));
    try {
      await navigator.clipboard.writeText(window.location.href);
      if (alive.current) setNotice('Construction link copied. Share a little paper magic.');
    } catch {
      if (alive.current) setNotice('Your construction is in the address bar. Copy its address to share.');
    }
  }
  async function save() {
    setSaving(true);
    try {
      const blob = await controller.current?.print();
      if (!blob) throw new Error('Studio unavailable.');
      if (!alive.current) return;
      for (const url of downloads.current) URL.revokeObjectURL(url);
      downloads.current.clear();
      const url = URL.createObjectURL(blob);
      downloads.current.add(url);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `paper-${settings.form}-${settings.fold}.png`;
      anchor.click();
      setNotice('Studio print saved at 1600 × 1200. Made of folds and light.');
    } catch {
      if (alive.current) setNotice('The print could not be saved. Check that the 3D scene is available and try again.');
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  return (
    <div className={styles['root']}>
      <section className={styles['studio']} aria-label="Paper sculpture studio">
        <div className={styles['caption']}>
          <span className={styles['eyebrow']}>KIRIGAMI STUDIES <span aria-hidden="true">/</span> {studyNumbers[settings.form]}</span>
          <h2>{formLabels[settings.form]}</h2>
          <p>{model.strips} ribbons · {model.strips * 3} creases · a little light</p>
        </div>
        <div
          ref={host}
          className={styles['viewport']}
          role="group"
          tabIndex={0}
          aria-label={`${formLabels[settings.form]} paper sculpture, ${settings.fold}% folded, ${settings.turn} degree turn, ${['solid paper', 'narrow slits', 'open windows'][settings.cut]}.`}
          aria-describedby="paper-camera-help"
        />
        <div className={styles['viewTools']}>
          <span id="paper-camera-help">Drag to orbit · scroll or pinch to zoom</span>
          <div className={styles['cameraButtons']} aria-label="Camera controls">
            <button type="button" aria-label="Turn view left" onClick={() => controller.current?.camera('left')}>↶</button>
            <button type="button" aria-label="Turn view right" onClick={() => controller.current?.camera('right')}>↷</button>
            <button type="button" aria-label="Zoom out" onClick={() => controller.current?.camera('out')}>−</button>
            <button type="button" aria-label="Zoom in" onClick={() => controller.current?.camera('in')}>+</button>
            <button type="button" className={styles['home']} onClick={() => controller.current?.camera('home')}>Reset view</button>
          </div>
        </div>
        <span className={styles['studioStamp']} aria-hidden="true">CUT / FOLD / WONDER</span>
      </section>
      <aside className={styles['panel']} aria-label="Construction controls">
        <fieldset className={styles['formField']}>
          <legend><span>01</span> Choose a study</legend>
          <div className={styles['forms']}>
            {forms.map((form) => (
              <button type="button" key={form} aria-pressed={settings.form === form} onClick={() => choose(form)}>
                <span aria-hidden="true">{symbols[form]}</span>{formLabels[form]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles['foldField']}>
          <legend><span>02</span> Shape the paper</legend>
          <div className={styles['sliders']}>
            <label htmlFor="paper-fold">
              <span>Fold <output>{settings.fold}%</output></span>
              <input
                id="paper-fold" type="range" min="0" max="100" value={settings.fold}
                onChange={(event) => change({ fold: Number(event.target.value) })}
              />
            </label>
            <label htmlFor="paper-turn">
              <span>Turn <output>{settings.turn}°</output></span>
              <input
                id="paper-turn" type="range" min="-70" max="70" value={settings.turn}
                onChange={(event) => change({ turn: Number(event.target.value) })}
              />
            </label>
          </div>
        </fieldset>
        <fieldset className={styles['cutField']}>
          <legend><span>03</span> Cut pattern</legend>
          <div className={styles['cuts']}>
            {['Solid', 'Slits', 'Windows'].map((label, cut) => (
              <button type="button" key={label} aria-pressed={settings.cut === cut} onClick={() => cutPaper(cut)}>
                <span className={styles['cutIcon']} data-cut={cut} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles['paperField']}>
          <legend><span>04</span> Paper color</legend>
          <div className={styles['papers']}>
            {papers.map((paper) => (
              <button type="button" key={paper} aria-pressed={settings.paper === paper} onClick={() => change({ paper }, 'push')}>
                <span className={styles['swatches']} aria-hidden="true">
                  {palettes[paper].front.slice(0, 3).map((color) => <i key={color} style={{ backgroundColor: color }} />)}
                </span>
                {palettes[paper].name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles['motion']} aria-label="Motion controls">
          <button type="button" aria-pressed={turning} onClick={toggleTurntable}>
            <span aria-hidden="true">{turning ? 'Ⅱ' : '▷'}</span> Turntable
          </button>
          <button type="button" aria-pressed={breathing} onClick={toggleBreathing}>
            <span aria-hidden="true">{breathing ? 'Ⅱ' : '≈'}</span> Breathe
          </button>
        </div>
        <div className={styles['actions']}>
          <button type="button" className={styles['save']} disabled={saving} onClick={() => void save()}>
            <span aria-hidden="true">↗</span> {saving ? 'Printing…' : 'Save print'}
          </button>
          <button type="button" onClick={() => void share()}>Copy link</button>
          <button type="button" aria-label="Reset current study" onClick={reset}>Reset</button>
        </div>
        <p className={styles['notice']} role="status">{notice}</p>
      </aside>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { generateWorld, lights, readSettings, seasonalDescription, seasons, settingsQuery } from './core.ts';
import type { Settings } from './core.ts';
import { createIslandScene } from './scene.ts';
import type { IslandScene } from './scene.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

const seasonLabels = { spring: 'Blossom', summer: 'Verdant', autumn: 'Amber', winter: 'Frost' };
const seasonIcons = { spring: '✿', summer: '☀', autumn: '❧', winter: '❄' };

export function App() {
  const query = useQueryString();
  const settings = useMemo(() => readSettings(query), [query]);
  const world = useMemo(() => generateWorld(settings), [settings]);
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [motionChoice, setMotionChoice] = useState<boolean>();
  const [notice, setNotice] = useState('A little place with nowhere you need to be.');
  const [saving, setSaving] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<IslandScene | null>(null);
  const playing = motionChoice ?? !reducedMotion;

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    function showFailure(message: string) {
      const error = document.createElement('p');
      error.setAttribute('role', 'alert');
      error.className = styles['failure']!;
      error.textContent = message;
      container!.append(error);
    }
    try {
      controller.current = createIslandScene(container, showFailure);
    } catch {
      showFailure('This island needs WebGL 2. Try a current browser with graphics acceleration enabled, then reload. Your island settings remain in the address bar.');
    }
    return () => {
      controller.current?.dispose();
      controller.current = null;
      container.replaceChildren();
    };
  }, []);

  useEffect(() => { controller.current?.update(settings); }, [settings]);
  useEffect(() => { controller.current?.play(playing); }, [playing]);

  function change(patch: Partial<Settings>, mode: 'push' | 'replace' = 'replace') {
    updateQuery(settingsQuery({ ...settings, ...patch }), mode);
  }

  function discover() {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    const seed = (values[0]! % 999999) + 1;
    change({ seed }, 'push');
    setNotice('A new island, fresh out of the sea. Turn it around to explore.');
  }

  async function copyLink() {
    updateQuery(settingsQuery(settings));
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Island link copied. A tiny getaway to share.');
    } catch {
      setNotice('Your island settings are in the address bar. Copy the address to share.');
    }
  }

  async function savePostcard() {
    setSaving(true);
    try {
      if (!controller.current) throw new Error('Scene unavailable.');
      const blob = await controller.current.postcard(world.name, settings.seed);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `pocket-island-${settings.seed}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('Postcard saved. Wish you were very, very small.');
    } catch {
      setNotice('The postcard could not be saved. Check that the 3D scene is available and try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles['root']}>
      <section className={styles['scene']} aria-label="Your miniature island">
        <div className={styles['sceneHeading']}>
          <span className={styles['eyebrow']}>A WORLD IN MINIATURE <span aria-hidden="true">/</span> {String(settings.seed).padStart(6, '0')}</span>
          <h2>{world.name}</h2>
          <span className={styles['sceneCaption']}>{seasonLabels[settings.season]} season · {settings.light === 'day' ? 'clear daylight' : `${settings.light} light`}</span>
        </div>
        <div ref={host} className={styles['viewport']} tabIndex={0} role="group" aria-label={seasonalDescription(settings, world)} aria-describedby="camera-help" />
        <div className={styles['viewTools']}>
          <span id="camera-help">Drag to orbit · pinch or scroll to zoom</span>
          <div className={styles['cameraButtons']} aria-label="Camera controls">
            <button type="button" title="Turn left (Left arrow)" aria-label="Turn view left" onClick={() => controller.current?.turn(-1)}>↶</button>
            <button type="button" title="Turn right (Right arrow)" aria-label="Turn view right" onClick={() => controller.current?.turn(1)}>↷</button>
            <button type="button" aria-label="Zoom out" onClick={() => controller.current?.zoom(-1)}>−</button>
            <button type="button" aria-label="Zoom in" onClick={() => controller.current?.zoom(1)}>+</button>
            <button type="button" className={styles['home']} onClick={() => { controller.current?.home(); setNotice('Back to the postcard view.'); }}>Reset view</button>
          </div>
        </div>
        <div className={styles['islandStamp']} aria-hidden="true"><span>31 × 29</span><span>little squares of sea</span></div>
      </section>

      <aside className={styles['panel']} aria-label="Shape your island">
        <div className={styles['panelIntro']}><span className={styles['eyebrow']}>THE ISLAND KEEPER</span><p>Make yourself a little elsewhere.</p></div>
        <fieldset className={styles['seasonField']}>
          <legend>01 <span>Season</span></legend>
          <div className={styles['seasons']}>
            {seasons.map((season) => (
              <button type="button" key={season} aria-pressed={settings.season === season} aria-label={`${season[0]!.toUpperCase()}${season.slice(1)}`} data-season={season} onClick={() => { change({ season }, 'push'); setNotice(`${seasonLabels[season]} season on ${world.name}.`); }}>
                <span aria-hidden="true">{seasonIcons[season]}</span><span>{season[0]!.toUpperCase()}{season.slice(1)}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles['lightField']}>
          <legend>02 <span>Light</span></legend>
          <div className={styles['lights']}>
            {lights.map((light) => <button type="button" key={light} aria-pressed={settings.light === light} onClick={() => change({ light }, 'push')}><span aria-hidden="true">{light === 'morning' ? '◔' : light === 'day' ? '☀' : '◒'}</span>{light === 'day' ? 'Daylight' : `${light[0]!.toUpperCase()}${light.slice(1)}`}</button>)}
          </div>
        </fieldset>
        <fieldset className={styles['landField']}>
          <legend>03 <span>Landscape</span></legend>
          <div className={styles['sliders']}>
            <label htmlFor="island-relief"><span>Hills <output>{settings.relief}%</output></span><input id="island-relief" type="range" min="0" max="100" value={settings.relief} onChange={(event) => change({ relief: Number(event.target.value) })} /></label>
            <label htmlFor="island-grove"><span>Grove <output>{settings.grove}%</output></span><input id="island-grove" type="range" min="0" max="100" value={settings.grove} onChange={(event) => change({ grove: Number(event.target.value) })} /></label>
          </div>
        </fieldset>
        <div className={styles['seedRow']}>
          <label htmlFor="island-seed">Island no.<input id="island-seed" aria-label="Island number" type="number" inputMode="numeric" min="1" max="999999" value={settings.seed} onChange={(event) => { if (event.target.value !== '') change({ seed: Math.max(1, Math.min(999999, Math.round(Number(event.target.value)))) }); }} /></label>
          <button type="button" className={styles['discover']} onClick={discover}><span aria-hidden="true">✧</span> New island</button>
        </div>
        <div className={styles['actions']}>
          <button type="button" className={styles['postcard']} disabled={saving} onClick={() => void savePostcard()}><span aria-hidden="true">↗</span> {saving ? 'Making postcard…' : 'Save postcard'}</button>
          <div className={styles['secondaryActions']}>
            <button type="button" onClick={() => void copyLink()}><span aria-hidden="true">⌁</span> Copy link</button>
            <button type="button" aria-pressed={!playing} onClick={() => { setMotionChoice(!playing); setNotice(playing ? 'A perfectly still little moment. Camera controls still work.' : 'The waves, trees, clouds, and boat are moving again.'); }}><span aria-hidden="true">{playing ? 'Ⅱ' : '▷'}</span> {playing ? 'Pause' : 'Play motion'}</button>
          </div>
        </div>
        <p className={styles['notice']} role="status">{notice}</p>
      </aside>
    </div>
  );
}

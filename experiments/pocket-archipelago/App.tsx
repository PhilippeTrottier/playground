import type { FormEvent } from 'react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { generateWorld, lights, readSettings, seasonalDescription, seasons, settingsQuery } from './core.ts';
import type { Settings } from './core.ts';
import { createIslandScene } from './scene.ts';
import type { IslandScene } from './scene.ts';
import { createIslandAudio } from './audio.ts';
import type { IslandAudio, IslandSound } from './audio.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)'); media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const seasonIcons = { spring: '✿', summer: '☀', autumn: '❧', winter: '❄' };
export function App() {
  const query = useQueryString();
  const settings = useMemo(() => readSettings(query), [query]);
  const world = useMemo(() => generateWorld(settings), [settings]);
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [motionChoice, setMotionChoice] = useState<boolean>();
  const [notice, setNotice] = useState('Drag to orbit. Scroll or pinch to zoom.');
  const [saving, setSaving] = useState(false);
  const [sound, setSound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<IslandScene | null>(null);
  const audio = useRef<IslandAudio | null>(null);
  const exportTimer = useRef(0);
  const exportUrl = useRef<string | null>(null);
  const playing = motionChoice ?? !reducedMotion;
  useEffect(() => {
    const container = host.current; if (!container) return;
    function showFailure(message: string) {
      audio.current?.play(false);
      const error = document.createElement('p'); error.setAttribute('role', 'alert'); error.className = styles['failure']!; error.textContent = message; container!.append(error);
    }
    try { controller.current = createIslandScene(container, showFailure, () => audio.current?.cue('water')); }
    catch { showFailure('This island needs WebGL 2. Enable graphics acceleration in a current browser, then reload. Your settings remain in the address bar.'); }
    return () => { controller.current?.dispose(); controller.current = null; container.replaceChildren(); };
  }, []);
  useEffect(() => { controller.current?.update(settings); audio.current?.update(settings); }, [settings]);
  useEffect(() => { controller.current?.play(playing); audio.current?.play(playing); }, [playing]);
  useEffect(() => () => { audio.current?.dispose(); audio.current = null; window.clearTimeout(exportTimer.current); if (exportUrl.current) URL.revokeObjectURL(exportUrl.current); }, []);
  useEffect(() => {
    function fullscreen() { setImmersive(document.fullscreenElement === root.current); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape' && !document.fullscreenElement) setImmersive(false); }
    document.addEventListener('fullscreenchange', fullscreen); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('fullscreenchange', fullscreen); document.removeEventListener('keydown', escape); };
  }, []);
  function change(patch: Partial<Settings>, mode: 'push' | 'replace' = 'replace', cue: IslandSound = 'shape') {
    updateQuery(settingsQuery({ ...settings, ...patch }), mode); audio.current?.cue(cue);
  }
  function loadSeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Number(new FormData(event.currentTarget).get('seed'));
    if (Number.isFinite(value)) { change({ seed: Math.max(1, Math.min(999999, Math.round(value))) }, 'push', 'discover'); setNotice('Island number loaded.'); }
  }
  function discover() {
    const values = new Uint32Array(1); crypto.getRandomValues(values);
    const seed = (values[0]! % 999999) + 1;
    change({ seed }, 'push', 'discover'); setNotice('New coastline, village and walking routes.');
  }
  async function toggleSound() {
    try {
      const next = !sound;
      if (!audio.current) { audio.current = createIslandAudio(); audio.current.update(settings); audio.current.play(playing); }
      await audio.current.enable(next); setSound(next);
      if (next) audio.current.cue('light');
      setNotice(next ? playing ? 'Sound on: surf, birds and soft tones.' : 'Sound enabled. Play motion to hear the island.' : 'Sound muted.');
    } catch { setNotice('Audio is unavailable in this browser.'); }
  }
  async function toggleFullscreen() {
    if (immersive) { if (document.fullscreenElement) await document.exitFullscreen(); setImmersive(false); }
    else {
      setEditing(false);
      try { if (root.current?.requestFullscreen) await root.current.requestFullscreen(); else setImmersive(true); }
      catch { setImmersive(true); }
    }
  }
  async function copyLink() {
    updateQuery(settingsQuery(settings));
    try { await navigator.clipboard.writeText(window.location.href); setNotice('Island link copied.'); }
    catch { setNotice('Copy the address bar to share these island settings.'); }
  }
  async function savePostcard() {
    setSaving(true);
    try {
      if (!controller.current) throw new Error('Scene unavailable.');
      const blob = await controller.current.postcard(world.name, settings.seed); if (exportUrl.current) URL.revokeObjectURL(exportUrl.current);
      const url = URL.createObjectURL(blob); exportUrl.current = url;
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = `pocket-island-${settings.seed}.png`; anchor.click();
      window.clearTimeout(exportTimer.current); exportTimer.current = window.setTimeout(() => { URL.revokeObjectURL(url); exportUrl.current = null; }, 1000);
      audio.current?.cue('postcard'); setNotice('Postcard saved as a 1600 × 1100 PNG.');
    } catch { setNotice('The postcard could not be saved. Check the 3D scene and try again.'); }
    finally { setSaving(false); }
  }
  return (
    <div ref={root} className={`${styles['root']} ${immersive ? styles['immersive'] : ''}`}>
      <section className={styles['scene']} aria-label="Your miniature island">
        <div ref={host} className={styles['viewport']} tabIndex={0} role="group"
          aria-label={seasonalDescription(settings, world)} aria-describedby="camera-help" />
        <div className={styles['sceneHeading']}>
          <span className={styles['eyebrow']}>ISLAND {String(settings.seed).padStart(6, '0')}</span>
          <h2>{world.name}</h2>
          <span className={styles['sceneCaption']}>{settings.season} · {settings.light === 'day' ? 'daylight' : settings.light}</span>
        </div>
        <div className={styles['topTools']}>
          <button type="button" aria-pressed={sound} onClick={() => void toggleSound()} title="Ambient surf and birds">
            {sound ? '♫ Sound on' : '♫ Sound off'}
          </button>
          <button type="button" aria-label={immersive ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={() => void toggleFullscreen()}>
            {immersive ? '↙ Exit' : '⛶ Fullscreen'}
          </button>
        </div>
        <div className={styles['viewTools']}>
          <span id="camera-help">Drag to orbit · tap the sea</span>
          <div className={styles['cameraButtons']} aria-label="Camera controls">
            <button type="button" title="Turn left (Left arrow)" aria-label="Turn view left" onClick={() => controller.current?.turn(-1)}>↶</button>
            <button type="button" title="Turn right (Right arrow)" aria-label="Turn view right" onClick={() => controller.current?.turn(1)}>↷</button>
            <button type="button" aria-label="Zoom out" onClick={() => controller.current?.zoom(-1)}>−</button>
            <button type="button" aria-label="Zoom in" onClick={() => controller.current?.zoom(1)}>+</button>
            <button type="button" className={styles['home']} onClick={() => { controller.current?.home(); setNotice('View reset.'); }}>Reset view</button>
          </div>
        </div>
        <div className={styles['sceneActions']}>
          <button type="button" aria-pressed={!playing} onClick={() => {
            setMotionChoice(!playing);
            setNotice(playing ? 'Motion and ambient sound paused. Camera controls remain active.' : 'Motion resumed.');
          }}>{playing ? 'Ⅱ Pause' : '▷ Play motion'}</button>
          <button type="button" aria-expanded={editing} aria-controls="island-editor" onClick={() => setEditing(!editing)}>
            {editing ? '✕ Close' : '☷ Landscape'}
          </button>
        </div>
        {editing && (
          <aside id="island-editor" className={styles['panel']} aria-label="Shape your island">
            <fieldset>
              <legend>Season</legend>
              <div className={styles['seasons']}>
                {seasons.map((season) => (
                  <button type="button" key={season} aria-pressed={settings.season === season}
                    aria-label={`${season[0]!.toUpperCase()}${season.slice(1)}`} data-season={season}
                    onClick={() => change({ season }, 'push', 'season')}>
                    <span aria-hidden="true">{seasonIcons[season]}</span>{season[0]!.toUpperCase()}{season.slice(1)}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Light</legend>
              <div className={styles['lights']}>
                {lights.map((light) => (
                  <button type="button" key={light} aria-pressed={settings.light === light} onClick={() => change({ light }, 'push', 'light')}>
                    {light === 'day' ? 'Daylight' : `${light[0]!.toUpperCase()}${light.slice(1)}`}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className={styles['sliders']}>
              <label htmlFor="island-relief">
                <span>Hills <output>{settings.relief}%</output></span>
                <input id="island-relief" type="range" min="0" max="100" value={settings.relief}
                  onChange={(event) => change({ relief: Number(event.target.value) })} />
              </label>
              <label htmlFor="island-grove">
                <span>Grove <output>{settings.grove}%</output></span>
                <input id="island-grove" type="range" min="0" max="100" value={settings.grove}
                  onChange={(event) => change({ grove: Number(event.target.value) })} />
              </label>
            </div>
            <form className={styles['seed']} onSubmit={loadSeed}>
              <label htmlFor="island-seed">Island number</label>
              <input key={settings.seed} id="island-seed" name="seed" type="number" inputMode="numeric"
                min="1" max="999999" defaultValue={settings.seed} required />
              <button type="submit" aria-label="Load island number">Go</button>
            </form>
          </aside>
        )}
      </section>
      <div className={styles['bottomBar']}>
        <button type="button" className={styles['discover']} onClick={discover}>✧ New island</button>
        <p role="status" className={styles['notice']}>{notice}</p>
        <div className={styles['exportActions']}>
          <button type="button" onClick={() => void copyLink()}>Copy link</button>
          <button type="button" className={styles['postcard']} disabled={saving} onClick={() => void savePostcard()}>
            {saving ? 'Saving…' : '↗ Save postcard'}
          </button>
        </div>
      </div>
    </div>
  );
}

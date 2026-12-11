import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { colorways, exportName, initial, motions, normalizePhrase, palettes } from './core.ts';
import type { Colorway, Motion, Settings } from './core.ts';
import { createTypeScene } from './scene.ts';
import type { TypeScene } from './scene.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const motionLabels = { ripple: 'Ripple', bounce: 'Bounce', twist: 'Twist' };
const motionIcons = { ripple: '≈', bounce: '↥', twist: '⤨' };

export function App() {
  const [settings, setSettings] = useState<Settings>(initial);
  const [phrase, setPhrase] = useState(initial.text);
  const [error, setError] = useState<string | null>(null);
  const [playChoice, setPlayChoice] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [notice, setNotice] = useState('Tap a letter to send a wave. Drag to turn the view.');
  const [editing, setEditing] = useState(false);
  const [immersed, setImmersed] = useState(false);
  const [sound, setSound] = useState(false);
  const [enablingSound, setEnablingSound] = useState(false);
  const reduced = useSyncExternalStore(subscribeMotion, () => matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const playing = playChoice ?? !reduced;
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<TypeScene | null>(null);
  const alive = useRef(true);
  const downloads = useRef(new Set<string>());

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    alive.current = true;
    const urls = downloads.current;
    function fail(message: string) { if (alive.current) setFailed(message); }
    try {
      controller.current = createTypeScene(container, fail, () => {
        setPlayChoice(true);
        setNotice('Wave sent. Pause to save a still.');
      });
    } catch { fail('This studio needs WebGL 2. Try a current browser with graphics acceleration enabled, then reload.'); }
    return () => {
      alive.current = false;
      controller.current?.dispose();
      controller.current = null;
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);
  useEffect(() => { controller.current?.update(settings); }, [settings]);
  useEffect(() => { controller.current?.play(playing); }, [playing]);
  useEffect(() => {
    function fullscreen() { if (document.fullscreenElement !== root.current) setImmersed(false); }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.fullscreenElement) setImmersed(false);
    }
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  function change(patch: Partial<Settings>) { setSettings((current) => ({ ...current, ...patch })); }
  function chooseMotion(motion: Motion) {
    change({ motion });
    setNotice(motion === 'bounce' ? 'Bounce: a spring through each row.' : motion === 'twist' ? 'Twist: turn the view to see the depth.' : 'Ripple: a rolling wave through the letters.');
  }
  function chooseColorway(colorway: Colorway) {
    change({ colorway });
    setNotice(palettes[colorway].name + ' palette selected.');
  }
  function applyPhrase(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = normalizePhrase(phrase);
    setError(result.error);
    if (result.error) return;
    setPhrase(result.text);
    change({ text: result.text });
    controller.current?.rewind();
    setNotice('Phrase set. Your text stays on this device.');
  }
  function togglePlay() {
    setPlayChoice(!playing);
    setNotice(playing ? 'Paused. Save this view or resume with Play.' : 'Motion resumed.');
  }
  function rewind() {
    controller.current?.rewind();
    setNotice('Motion and view reset.');
  }
  function nudge() {
    controller.current?.kick();
    setPlayChoice(true);
    setNotice('Wave sent. Tap a letter to choose its starting point.');
  }
  async function toggleSound() {
    if (sound) {
      await controller.current?.sound(false);
      if (alive.current) setSound(false);
      return;
    }
    setEnablingSound(true);
    try {
      const enabled = await controller.current?.sound(true);
      if (!alive.current) return;
      setSound(!!enabled);
      setNotice(enabled ? 'Sound on. Notes follow the wave; pause or mute to stop.' : 'Audio is unavailable in this browser.');
    } finally { if (alive.current) setEnablingSound(false); }
  }
  async function toggleImmersion() {
    if (immersed) {
      if (document.fullscreenElement === root.current) await document.exitFullscreen().catch(() => undefined);
      setImmersed(false);
      return;
    }
    setImmersed(true);
    setEditing(false);
    try { await root.current?.requestFullscreen?.(); }
    catch { /* The fixed expanded view remains available when fullscreen is unavailable. */ }
  }
  async function save() {
    setSaving(true);
    try {
      const blob = await controller.current?.print();
      if (!blob) throw new Error('The studio is unavailable.');
      if (!alive.current) return;
      for (const url of downloads.current) URL.revokeObjectURL(url);
      downloads.current.clear();
      const url = URL.createObjectURL(blob);
      downloads.current.add(url);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = exportName(settings.text);
      anchor.click();
      setNotice('Saved a 1920 × 1200 PNG without controls.');
    } catch {
      if (alive.current) setNotice('The image could not be saved. Check that the 3D scene is available and try again.');
    } finally { if (alive.current) setSaving(false); }
  }

  return (
    <div ref={root} className={styles['root']} data-colorway={settings.colorway} data-editing={editing} data-immersed={immersed}>
      <section className={styles['studio']} aria-label="Kinetic typography studio">
        <div className={styles['topTools']}>
          <button type="button" aria-expanded={editing} aria-controls="type-controls" onClick={() => setEditing(!editing)}>
            {editing ? 'Close controls' : 'Customize'} <span aria-hidden="true">{editing ? '×' : '☷'}</span>
          </button>
          <button type="button" aria-pressed={immersed} onClick={() => void toggleImmersion()}>
            {immersed ? 'Exit view' : 'Immerse'} <span aria-hidden="true">{immersed ? '↙' : '⛶'}</span>
          </button>
        </div>
        <div
          ref={host} className={styles['viewport']} tabIndex={0} role="group"
          aria-label={'3D block letters spelling ' + settings.text + '. ' + motionLabels[settings.motion] + ' motion, ' + (playing ? 'playing' : 'paused') + '.'}
          aria-describedby="type-view-help"
        />
        {failed && <p className={styles['failure']} role="alert">{failed}</p>}
        <div className={styles['bottomTools']}>
          <div className={styles['viewTools']}>
            <span id="type-view-help">Tap letters · drag to turn<br />Arrows turn · Space sends a wave</span>
            <div>
              <button type="button" aria-label="Turn view left" onClick={() => controller.current?.view('left')}>↶</button>
              <button type="button" aria-label="Reset view" onClick={() => controller.current?.view('home')}>◎</button>
              <button type="button" aria-label="Turn view right" onClick={() => controller.current?.view('right')}>↷</button>
            </div>
          </div>
          <div className={styles['actions']}>
            <button type="button" className={styles['play']} aria-pressed={playing} onClick={togglePlay}>
              <span aria-hidden="true">{playing ? 'Ⅱ' : '▷'}</span> {playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" onClick={nudge} disabled={!!failed}>Nudge <span aria-hidden="true">≈</span></button>
            <button type="button" aria-pressed={sound} disabled={!!failed || enablingSound} onClick={() => void toggleSound()}>
              {sound ? 'Mute' : 'Sound on'} <span aria-hidden="true">{sound ? '♪' : '♩'}</span>
            </button>
            <button type="button" className={styles['save']} disabled={saving || !!failed} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save PNG'} <span aria-hidden="true">↓</span>
            </button>
          </div>
          <p className={styles['notice']} role="status">{notice}</p>
        </div>
      </section>
      {editing && <aside id="type-controls" className={styles['panel']} aria-label="Typography controls">
        <form className={styles['phrase']} onSubmit={applyPhrase}>
          <label htmlFor="type-phrase">Your phrase <span>18 characters max</span></label>
          <div>
            <input
              id="type-phrase" value={phrase} maxLength={40} autoComplete="off" spellCheck={false}
              aria-invalid={!!error} aria-describedby="type-phrase-help"
              onChange={(event) => { setPhrase(event.target.value); setError(null); }}
            />
            <button type="submit">Set <span aria-hidden="true">↗</span></button>
          </div>
          <p id="type-phrase-help" className={error ? styles['error'] : styles['hint']} role={error ? 'alert' : undefined}>
            {error ?? 'A–Z, 0–9, spaces, ! ? & . , - · stays local'}
          </p>
        </form>
        <fieldset className={styles['motionField']}>
          <legend>Motion</legend>
          <div className={styles['motionButtons']}>
            {motions.map((motion) => (
              <button type="button" key={motion} aria-pressed={settings.motion === motion} onClick={() => chooseMotion(motion)}>
                <span aria-hidden="true">{motionIcons[motion]}</span>{motionLabels[motion]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles['sliders']}>
          <label htmlFor="type-energy">
            <span>Energy <output>{settings.energy}%</output></span>
            <input id="type-energy" type="range" min="0" max="100" value={settings.energy} onChange={(event) => change({ energy: Number(event.target.value) })} />
          </label>
          <label htmlFor="type-tempo">
            <span>Tempo <output>{settings.tempo}%</output></span>
            <input id="type-tempo" type="range" min="0" max="100" value={settings.tempo} onChange={(event) => change({ tempo: Number(event.target.value) })} />
          </label>
        </div>
        <fieldset className={styles['colorField']}>
          <legend>Palette</legend>
          <div className={styles['colorButtons']}>
            {colorways.map((colorway) => (
              <button type="button" key={colorway} aria-pressed={settings.colorway === colorway} onClick={() => chooseColorway(colorway)}>
                <span className={styles['swatches']} aria-hidden="true">
                  {palettes[colorway].colors.slice(0, 3).map((color) => <i key={color} style={{ backgroundColor: color }} />)}
                </span>
                {palettes[colorway].name}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="button" className={styles['rewind']} onClick={rewind}>Rewind motion & view</button>
      </aside>}
    </div>
  );
}

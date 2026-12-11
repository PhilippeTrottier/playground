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
  const [notice, setNotice] = useState('Make something worth a little wave.');
  const reduced = useSyncExternalStore(subscribeMotion, () => matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const playing = playChoice ?? !reduced;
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
    try { controller.current = createTypeScene(container, fail); }
    catch { fail('This studio needs WebGL 2. Try a current browser with graphics acceleration enabled, then reload.'); }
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

  function change(patch: Partial<Settings>) { setSettings((current) => ({ ...current, ...patch })); }
  function editPhrase(value: string) {
    setPhrase(value);
    setError(null);
  }
  function chooseMotion(motion: Motion) {
    change({ motion });
    setNotice(`${motionLabels[motion]} selected. Try a different energy to change its character.`);
  }
  function chooseColorway(colorway: Colorway) {
    change({ colorway });
    setNotice(`${palettes[colorway].name} is on the press.`);
  }
  function applyPhrase(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = normalizePhrase(phrase);
    setError(result.error);
    if (result.error) return;
    setPhrase(result.text);
    change({ text: result.text });
    controller.current?.rewind();
    setNotice('Fresh letters, freshly set. Your phrase stays on this device.');
  }
  function togglePlay() {
    setPlayChoice(!playing);
    setNotice(playing ? 'A still moment. Save it, or press Play to keep moving.' : 'Letters in motion. Pause when the composition feels right.');
  }
  function rewind() {
    controller.current?.rewind();
    setNotice('Back to the first wave, with the view reset.');
  }
  function nudge() {
    controller.current?.kick();
    setPlayChoice(true);
    setNotice('A little nudge travels through the letters.');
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
      setNotice('Your 1920 × 1200 PNG is ready. A little type to keep.');
    } catch {
      if (alive.current) setNotice('The image could not be saved. Check that the 3D scene is available and try again.');
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  return (
    <div className={styles['root']} data-colorway={settings.colorway}>
      <section className={styles['studio']} aria-label="Kinetic typography studio">
        <div className={styles['caption']}>
          <span className={styles['eyebrow']}>THE SOFT BLOCK COLLECTION <span aria-hidden="true">✳</span></span>
        </div>
        <span className={styles['edition']} aria-hidden="true">LETTERS<br />IN GOOD<br />SPIRITS.</span>
        <div
          ref={host} className={styles['viewport']} tabIndex={0} role="group"
          aria-label={`3D block letters spelling ${settings.text}. ${motionLabels[settings.motion]} motion, ${playing ? 'playing' : 'paused'}.`}
          aria-describedby="type-view-help"
        />
        {failed && <p className={styles['failure']} role="alert">{failed}</p>}
        <div className={styles['viewTools']}>
          <span id="type-view-help">Drag to peek around · arrow keys turn</span>
          <div>
            <button type="button" aria-label="Turn view left" onClick={() => controller.current?.view('left')}>↶</button>
            <button type="button" aria-label="Reset view" onClick={() => controller.current?.view('home')}>◎</button>
            <button type="button" aria-label="Turn view right" onClick={() => controller.current?.view('right')}>↷</button>
          </div>
        </div>
      </section>
      <aside className={styles['panel']} aria-label="Typography controls">
        <div className={styles['panelIntro']}>
          <span className={styles['eyebrow']}>YOUR LITTLE LETTERPRESS</span>
          <h2>Set the mood.</h2>
        </div>
        <form className={styles['phrase']} onSubmit={applyPhrase}>
          <label htmlFor="type-phrase">Your phrase <span>18 characters max</span></label>
          <div>
            <input
              id="type-phrase" value={phrase} maxLength={40} autoComplete="off" spellCheck={false}
              aria-invalid={!!error} aria-describedby="type-phrase-help"
              onChange={(event) => editPhrase(event.target.value)}
            />
            <button type="submit">Set <span aria-hidden="true">↗</span></button>
          </div>
          <p id="type-phrase-help" className={error ? styles['error'] : styles['hint']} role={error ? 'alert' : undefined}>
            {error ?? 'A–Z, 0–9, spaces, ! ? & . , -  ·  stays local'}
          </p>
        </form>
        <fieldset className={styles['motionField']}>
          <legend>01 <span>Pick a motion</span></legend>
          <div className={styles['motionButtons']}>
            {motions.map((motion) => (
              <button
                type="button" key={motion} aria-pressed={settings.motion === motion}
                onClick={() => chooseMotion(motion)}
              >
                <span aria-hidden="true">{motionIcons[motion]}</span>{motionLabels[motion]}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles['sliders']}>
          <label htmlFor="type-energy">
            <span>Energy <output>{settings.energy}%</output></span>
            <input
              id="type-energy" type="range" min="0" max="100" value={settings.energy}
              onChange={(event) => change({ energy: Number(event.target.value) })}
            />
          </label>
          <label htmlFor="type-tempo">
            <span>Tempo <output>{settings.tempo}%</output></span>
            <input
              id="type-tempo" type="range" min="0" max="100" value={settings.tempo}
              onChange={(event) => change({ tempo: Number(event.target.value) })}
            />
          </label>
        </div>
        <fieldset className={styles['colorField']}>
          <legend>02 <span>Find your color</span></legend>
          <div className={styles['colorButtons']}>
            {colorways.map((colorway) => (
              <button
                type="button" key={colorway} aria-pressed={settings.colorway === colorway}
                onClick={() => chooseColorway(colorway)}
              >
                <span className={styles['swatches']} aria-hidden="true">
                  {palettes[colorway].colors.slice(0, 3).map((color) => <i key={color} style={{ backgroundColor: color }} />)}
                </span>
                {palettes[colorway].name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles['actions']}>
          <button type="button" className={styles['play']} aria-pressed={playing} onClick={togglePlay}>
            <span aria-hidden="true">{playing ? 'Ⅱ' : '▷'}</span> {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" onClick={rewind}>Rewind</button>
          <button type="button" onClick={nudge} disabled={!!failed}>Nudge <span aria-hidden="true">✳</span></button>
          <button type="button" className={styles['save']} disabled={saving || !!failed} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save PNG'} <span aria-hidden="true">↓</span>
          </button>
        </div>
        <p className={styles['notice']} role="status">{notice}</p>
      </aside>
    </div>
  );
}

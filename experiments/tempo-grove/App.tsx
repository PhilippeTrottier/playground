import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ChangeEvent, CSSProperties } from 'react';
import { Chimes } from './audio.ts';
import { colors, exportScene, importScene, notes, preset, presetNames } from './core.ts';
import type { PresetName, Voice } from './core.ts';
import { createGroveScene } from './scene.ts';
import type { GroveScene } from './scene.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

export function App() {
  const reduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [settings, setSettings] = useState(() => preset('Tide'));
  const [study, setStudy] = useState<string>('Tide');
  const [selection, setSelection] = useState(0);
  const [playChoice, setPlayChoice] = useState<boolean>();
  const [sound, setSound] = useState(false);
  const [soundPending, setSoundPending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tuning, setTuning] = useState(false);
  const [notice, setNotice] = useState('Choose a pendulum to tune its part. Enable sound to hear it.');
  const root = useRef<HTMLDivElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const tuneButton = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GroveScene | null>(null);
  const chimes = useRef<Chimes | null>(null);
  const current = useRef(settings);
  const voiceButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const progress = useRef<HTMLDivElement>(null);
  const beatText = useRef<HTMLOutputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const requests = useRef({ audio: 0, file: 0 });
  const downloads = useRef(new Set<string>());
  const running = playChoice ?? !reduced;
  const voice = settings.voices[selection]!;

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    alive.current = true;
    const urls = downloads.current;
    const tokens = requests.current;
    const pulses = new Set<Animation>();
    const instrument = new Chimes();
    chimes.current = instrument;
    function fail(message: string) {
      if (!alive.current) return;
      container!.querySelector('[role="alert"]')?.remove();
      const alert = document.createElement('p');
      alert.className = styles['failure']!;
      alert.setAttribute('role', 'alert');
      alert.textContent = message;
      container!.append(alert);
    }
    try {
      scene.current = createGroveScene(container, {
        strike(index) {
          instrument.strike(current.current.voices[index]!.note);
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const pulse = voiceButtons.current[index]?.animate(
              [{ filter: 'brightness(1.65)' }, { filter: 'brightness(1)' }],
              { duration: 380 },
            );
            if (pulse) {
              pulses.add(pulse);
              pulse.onfinish = () => { pulses.delete(pulse); };
              pulse.oncancel = () => { pulses.delete(pulse); };
            }
          }
        },
        beat(value) {
          const fraction = (value % 16) / 16;
          if (progress.current) progress.current.style.transform = `scaleX(${fraction})`;
          if (beatText.current) beatText.current.value = `${String(Math.floor(value % 16) + 1).padStart(2, '0')} / 16`;
        },
        select(index) { setSelection(index); setTuning(true); },
        fail,
      });
    } catch {
      fail('This sculpture needs WebGL 2. Try a current browser with graphics acceleration, then reload. You can still tune and export a scene.');
    }
    return () => {
      alive.current = false;
      tokens.audio++;
      tokens.file++;
      scene.current?.dispose();
      scene.current = null;
      instrument.dispose();
      for (const pulse of pulses) pulse.cancel();
      pulses.clear();
      chimes.current = null;
      container.replaceChildren();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);
  useEffect(() => {
    current.current = settings;
    scene.current?.update(settings);
  }, [settings]);
  useEffect(() => { scene.current?.play(running); }, [running]);
  useEffect(() => { scene.current?.select(selection); }, [selection]);

  useEffect(() => {
    const container = root.current;
    if (!expanded || !container) return;
    function fullscreenChange() {
      if (document.fullscreenElement === container) return;
      setExpanded(false);
      setTuning(false);
      expandButton.current?.focus();
    }
    function expandedKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab') {
        const focusable = [...container!.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]')]
          .filter((element) => element.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!container?.contains(document.activeElement) || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
      if (event.key !== 'Escape' || document.fullscreenElement) return;
      event.preventDefault();
      if (tuning) {
        setTuning(false);
        tuneButton.current?.focus();
      } else {
        setExpanded(false);
        expandButton.current?.focus();
      }
    }
    document.addEventListener('fullscreenchange', fullscreenChange);
    document.addEventListener('keydown', expandedKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreenChange);
      document.removeEventListener('keydown', expandedKeyDown);
    };
  }, [expanded, tuning]);

  function toggleExpanded() {
    if (expanded) {
      setExpanded(false);
      setTuning(false);
      if (document.fullscreenElement === root.current) void document.exitFullscreen().catch(() => undefined);
      expandButton.current?.focus();
      return;
    }
    setTuning(false);
    setExpanded(true);
    // Keep the expanded layout when fullscreen is unavailable or declined.
    void root.current?.requestFullscreen?.().catch(() => undefined);
  }
  function closeTuning() {
    setTuning(false);
    tuneButton.current?.focus();
  }
  function changeVoice(patch: Partial<Voice>) {
    requests.current.file++;
    setSettings((old) => ({
      ...old,
      voices: old.voices.map((item, index) => index === selection ? { ...item, ...patch } : item),
    }));
    setStudy('Custom');
    setNotice(`Part ${selection + 1} updated. Export the scene to keep your arrangement.`);
  }
  function changeSetting(key: 'tempo' | 'spread', value: number) {
    requests.current.file++;
    setSettings((old) => ({ ...old, [key]: value }));
    setStudy('Custom');
  }
  function choose(name: PresetName) {
    requests.current.file++;
    setSettings(preset(name));
    setStudy(name);
    scene.current?.rewind();
    setNotice(`${name} loaded from the beginning.`);
  }
  function togglePlay() {
    setPlayChoice(!running);
    setNotice(running ? 'Motion paused.' : 'The pendulums are moving. Each center crossing strikes a note.');
  }
  async function toggleSound() {
    if (sound) {
      chimes.current?.mute();
      setSound(false);
      setNotice('Sound muted. The strike markers still light up.');
      return;
    }
    const token = ++requests.current.audio;
    setSoundPending(true);
    try {
      await chimes.current?.enable();
      if (!alive.current || requests.current.audio !== token) return;
      setSound(true);
      chimes.current?.strike(current.current.voices[selection]!.note);
      setNotice('Sound enabled. A soft chime plays at each lit center marker.');
    } catch {
      if (alive.current && requests.current.audio === token) setNotice('Audio could not start. Try enabling sound again in a browser that supports Web Audio.');
    } finally {
      if (alive.current && requests.current.audio === token) setSoundPending(false);
    }
  }
  function rewind() {
    scene.current?.rewind();
    setNotice('Back to the first beat. Your tuning stays in place.');
  }
  function exportFile() {
    for (const url of downloads.current) URL.revokeObjectURL(url);
    downloads.current.clear();
    const url = URL.createObjectURL(new Blob([exportScene(settings)], { type: 'application/json' }));
    downloads.current.add(url);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tempo-grove.scene.json';
    anchor.click();
    setNotice('Scene exported. Import it here to restore all five parts.');
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const token = ++requests.current.file;
    try {
      if (file.size > 16_384) throw new Error('Choose a Tempo grove scene smaller than 16 KB.');
      const next = importScene(await file.text());
      if (!alive.current || token !== requests.current.file) return;
      setSettings(next);
      setStudy('Imported');
      setPlayChoice(false);
      scene.current?.rewind();
      setNotice('Scene restored. Press play whenever you are ready.');
    } catch (error) {
      if (alive.current && token === requests.current.file) setNotice(error instanceof Error ? error.message : 'This scene could not be opened.');
    }
  }

  return (
    <div
      ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`} data-tuning={expanded && tuning}
      role={expanded ? 'dialog' : undefined} aria-modal={expanded ? true : undefined}
      aria-label={expanded ? 'Tempo grove expanded view' : undefined}
    >
      <section className={styles['stage']} aria-label="Kinetic music sculpture">
        <div className={styles['stageHeader']}>
          <div>
            <span className={styles['eyebrow']}>KINETIC MUSIC SCULPTURE</span>
            <h2>{study}</h2>
          </div>
          <div className={styles['stageActions']}>
            <span className={styles['state']}>
              <i data-running={running} />{running ? 'In motion' : 'At rest'}
            </span>
            {expanded && (
              <button ref={tuneButton} type="button" aria-expanded={tuning} aria-controls="grove-controls" onClick={() => setTuning(!tuning)}>
                Tune
              </button>
            )}
            <button ref={expandButton} type="button" aria-pressed={expanded} aria-label={expanded ? 'Exit expanded view' : 'Expand view'} onClick={toggleExpanded}>
              <span aria-hidden="true">{expanded ? '↙' : '↗'}</span> {expanded ? 'Exit view' : 'Expand view'}
            </button>
          </div>
        </div>
        <div
          ref={host} className={styles['viewport']} tabIndex={0} role="group"
          aria-label="Five colorful pendulums on a mechanical frame. Drag to orbit, scroll or pinch to zoom. Left and right arrows rotate the view; Home resets it."
        />
        <div className={styles['viewTools']}>
          <span>Drag to orbit · tap a pendulum to tune</span>
          <div aria-label="Camera controls">
            <button type="button" aria-label="Rotate view left" onClick={() => scene.current?.camera('left')}>↶</button>
            <button type="button" onClick={() => scene.current?.camera('home')}>Home view</button>
            <button type="button" aria-label="Rotate view right" onClick={() => scene.current?.camera('right')}>↷</button>
          </div>
        </div>
        <div className={styles['transport']}>
          <button type="button" className={styles['play']} aria-pressed={running} onClick={togglePlay}>
            <span aria-hidden="true">{running ? 'Ⅱ' : '▶'}</span>{running ? 'Pause' : 'Play'}
          </button>
          <button type="button" aria-pressed={sound} disabled={soundPending} onClick={() => void toggleSound()}>
            {soundPending ? 'Starting…' : sound ? 'Sound on' : 'Enable sound'}
            <span aria-hidden="true">{sound ? ' ♪' : ' ♩'}</span>
          </button>
          <button type="button" onClick={rewind} aria-label="Rewind to the first beat">
            ↺ <span>Rewind</span>
          </button>
        </div>
      </section>
      <aside id="grove-controls" className={styles['panel']} aria-label="Music controls" hidden={expanded && !tuning}>
        {expanded && (
          <div className={styles['panelHeading']}>
            <strong>Tuning</strong>
            <button type="button" onClick={closeTuning}>Close tuning</button>
          </div>
        )}
        <fieldset className={styles['presetField']}>
          <legend><span>01</span> Start with a pattern</legend>
          <div className={styles['presets']}>
            {presetNames.map((name, index) => (
              <button type="button" key={name} aria-pressed={study === name} onClick={() => choose(name)}>
                <span aria-hidden="true">{['≋', '⋈', '✳'][index]}</span>{name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles['score']}>
          <div>
            <span>16-BEAT LOOP</span>
            <output ref={beatText} aria-label="Current beat" aria-live="off">01 / 16</output>
          </div>
          <div className={styles['track']} aria-hidden="true"><div ref={progress} /></div>
        </div>
        <fieldset className={styles['shapeField']}>
          <legend><span>02</span> Set the feeling</legend>
          <div className={styles['ranges']}>
            <label htmlFor="grove-tempo">
              <span>Tempo <output>{settings.tempo} BPM</output></span>
              <input
                id="grove-tempo" type="range" min="50" max="140" value={settings.tempo}
                onChange={(event) => changeSetting('tempo', Number(event.target.value))}
              />
            </label>
            <label htmlFor="grove-swing">
              <span>Swing <output>{settings.spread}°</output></span>
              <input
                id="grove-swing" type="range" min="12" max="34" value={settings.spread}
                onChange={(event) => changeSetting('spread', Number(event.target.value))}
              />
            </label>
          </div>
        </fieldset>
        <fieldset className={styles['voiceField']}>
          <legend><span>03</span> Tune a pendulum</legend>
          <div className={styles['voices']}>
            {settings.voices.map((item, index) => (
              <button
                type="button" key={index}
                ref={(element) => { voiceButtons.current[index] = element; }}
                style={{ '--voice': colors[index] } as CSSProperties}
                aria-pressed={selection === index}
                aria-label={`Pendulum ${index + 1}, ${notes[item.note]!.name}${item.enabled ? '' : ', muted'}`}
                onClick={() => setSelection(index)}
              >
                <i aria-hidden="true" data-muted={!item.enabled} />
                <span>{notes[item.note]!.name}</span><small>{index + 1}</small>
              </button>
            ))}
          </div>
          <div className={styles['inspector']} style={{ '--voice': colors[selection] } as CSSProperties}>
            <div className={styles['partHeading']}>
              <strong>Part {selection + 1}</strong>
              <button type="button" aria-pressed={!voice.enabled} onClick={() => changeVoice({ enabled: !voice.enabled })}>
                {voice.enabled ? 'Mute part' : 'Unmute part'}
              </button>
            </div>
            <div className={styles['selects']}>
              <label htmlFor="grove-note">
                Note
                <select id="grove-note" value={voice.note} onChange={(event) => changeVoice({ note: Number(event.target.value) })}>
                  {notes.map((note, index) => <option key={note.name} value={index}>{note.name}</option>)}
                </select>
              </label>
              <label htmlFor="grove-speed">
                Cycles / loop
                <select id="grove-speed" value={voice.cycles} onChange={(event) => changeVoice({ cycles: Number(event.target.value) })}>
                  {[1, 2, 3, 4, 5, 6].map((cycles) => (
                    <option key={cycles} value={cycles}>{cycles} {cycles === 1 ? 'cycle' : 'cycles'}</option>
                  ))}
                </select>
              </label>
              <label htmlFor="grove-offset">
                Offset
                <select id="grove-offset" value={voice.offset} onChange={(event) => changeVoice({ offset: Number(event.target.value) })}>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((offset) => <option key={offset} value={offset}>{offset}/8 turn</option>)}
                </select>
              </label>
            </div>
          </div>
        </fieldset>
        <div className={styles['footer']}>
          <p className={styles['hint']}>Each center crossing rings a note.<br />Change the speeds. Hear the pattern unfold.</p>
          <div className={styles['files']}>
            <button type="button" onClick={exportFile}>Export scene ↗</button>
            <button type="button" onClick={() => fileInput.current?.click()}>Import scene</button>
          </div>
          <input
            className={styles['fileInput']} ref={fileInput} type="file" accept=".json,application/json"
            aria-label="Import a Tempo grove scene" onChange={(event) => void importFile(event)}
          />
          <p className={styles['notice']} role="status">{notice}</p>
        </div>
      </aside>
    </div>
  );
}

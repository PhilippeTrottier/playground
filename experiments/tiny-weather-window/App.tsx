import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { activeMood, advanceMotion, approachWeather, clockLabel, moods, readWeather, weatherDescription, weatherQuery } from './core.ts';
import type { Motion, Ripple, Weather } from './core.ts';
import { WeatherAudio } from './audio.ts';
import { drawWeather, HEIGHT, isWater, WIDTH } from './render.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void): () => void {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function WeatherCanvas({ weather, playing, gust, ripple, reducedMotion, onWater, onGust }: {
  weather: Weather; playing: boolean; gust: number; ripple: Ripple | undefined; reducedMotion: boolean;
  onWater: (x: number, y: number) => void; onGust: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef<Motion>({ time: 0, gust: 0, ripples: [] });
  const visualRef = useRef(weather);
  const targetRef = useRef(weather);
  const gustRef = useRef(gust);
  const rippleRef = useRef(ripple);

  useEffect(() => {
    targetRef.current = weather;
    if (gustRef.current !== gust) {
      motionRef.current = { ...motionRef.current, gust: 1 };
      gustRef.current = gust;
    }
    if (ripple && rippleRef.current !== ripple) {
      motionRef.current = { ...motionRef.current, ripples: [...(motionRef.current.ripples ?? []).slice(-5), ripple] };
      rippleRef.current = ripple;
    }
    if (!playing || reducedMotion) visualRef.current = weather;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const scale = canvas.width / WIDTH;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    drawWeather(context, visualRef.current, motionRef.current);
  }, [weather, playing, gust, ripple, reducedMotion]);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let animation = 0;
    let previous = 0;
    const draw = () => {
      const scale = canvas.width / WIDTH;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      drawWeather(context, visualRef.current, motionRef.current);
    };
    const resize = () => {
      const width = Math.max(1, Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
      canvas.width = width;
      canvas.height = Math.round(width * HEIGHT / WIDTH);
      draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const frame = (now: number) => {
      const seconds = previous ? (now - previous) / 1000 : 0;
      previous = now;
      if (!document.hidden) {
        motionRef.current = advanceMotion(motionRef.current, seconds, true);
        visualRef.current = approachWeather(visualRef.current, targetRef.current, seconds);
        draw();
      }
      animation = requestAnimationFrame(frame);
    };
    if (playing) animation = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(animation); observer.disconnect(); };
  }, [playing]);

  return (
    <canvas ref={canvasRef} className={styles['canvas']} role="button" tabIndex={0}
      aria-label={`${weatherDescription(weather)} Tap the sea for ripples, or the sky and land for a gust. Press Enter to ripple the bay.`}
      width={WIDTH} height={HEIGHT}
      onPointerDown={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width * WIDTH;
        const y = (event.clientY - bounds.top) / bounds.height * HEIGHT;
        const context = event.currentTarget.getContext('2d');
        if (context && isWater(context, x, y, visualRef.current, motionRef.current)) onWater(x, y); else onGust();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onWater(870, 530); }
      }}
    >A cottage above a coastal bay. Change the weather using the controls.</canvas>
  );
}

function Slider({ name, value, max = 100, step = 1, label, onChange }: {
  name: keyof Weather; value: number; max?: number; step?: number; label: string;
  onChange: (name: keyof Weather, value: number) => void;
}) {
  return (
    <label className={styles['slider']} htmlFor={`weather-${name}`}>
      <span className={styles['sliderTop']}><span>{label}</span><output htmlFor={`weather-${name}`} aria-live="off">{name === 'hour' ? clockLabel(value) : `${value}%`}</output></span>
      <input id={`weather-${name}`} type="range" min="0" max={max} step={step} value={value}
        aria-valuetext={name === 'hour' ? clockLabel(value) : `${value} percent`}
        onChange={(event) => onChange(name, Number(event.target.value))} />
    </label>
  );
}

export function App() {
  const query = useQueryString();
  const weather = useMemo(() => readWeather(query), [query]);
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [motionChoice, setMotionChoice] = useState<boolean | undefined>();
  const [gust, setGust] = useState(0);
  const [ripple, setRipple] = useState<Ripple>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('Tap the water for ripples. Tap the sky to send a gust.');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<WeatherAudio | undefined>(undefined);
  const soundRequest = useRef(0);
  const playing = motionChoice ?? !reducedMotion;
  const selected = activeMood(weather);

  useEffect(() => {
    const audio = soundRef.current;
    if (!audio) return;
    audio.weather(weather);
    const sync = () => { void audio.setActive(soundEnabled && playing && !document.hidden).catch(() => { if (soundRef.current === audio) setNotice('Sound is unavailable. Try enabling it again.'); }); };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [weather, soundEnabled, playing]);

  useEffect(() => {
    const fullscreen = () => { if (!document.fullscreenElement) { setImmersive(false); setControlsOpen(false); } };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setImmersive(false); setControlsOpen(false); } };
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('fullscreenchange', fullscreen);
      document.removeEventListener('keydown', escape);
      soundRef.current?.close();
      soundRef.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (!immersive) return;
    const root = rootRef.current;
    if (!root) return;
    const keepFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const targets = Array.from(root.querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')).filter((target) => target.offsetParent !== null);
      const first = targets[0];
      const last = targets.at(-1);
      if (event.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keepFocus);
    return () => document.removeEventListener('keydown', keepFocus);
  }, [immersive]);
  function changeWeather(name: keyof Weather, value: number) { updateQuery(weatherQuery({ ...weather, [name]: value })); }
  function chooseMood(next: Weather, name: string) { updateQuery(weatherQuery(next), 'push'); setNotice(`${name} selected.`); }
  function sendGust() {
    setMotionChoice(true);
    setGust((value) => value + 1);
    const audio = soundRef.current;
    if (soundEnabled && audio) void audio.setActive(true).then(() => audio.gust()).catch(() => undefined);
    setNotice('Gust sent through the trees, sail and water.');
  }
  function rippleWater(x: number, y: number) {
    setRipple({ x, y, age: 0 });
    soundRef.current?.ripple();
    setNotice(playing ? 'Ripple added to the bay.' : 'Ripple added. Play to watch it spread.');
  }
  async function toggleSound() {
    const request = ++soundRequest.current;
    if (soundEnabled) { setSoundEnabled(false); return; }
    try {
      soundRef.current ??= new WeatherAudio();
      const audio = soundRef.current;
      audio.weather(weather);
      await audio.setActive(playing && !document.hidden);
      if (request === soundRequest.current && soundRef.current === audio) { setSoundEnabled(true); setNotice(playing ? 'Sound on: surf, rain and wind follow your weather.' : 'Sound on. Play motion to hear the weather.'); }
    } catch { if (request === soundRequest.current && rootRef.current?.isConnected) setNotice('Sound is unavailable in this browser.'); }
  }
  async function toggleImmersion() {
    if (immersive) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setImmersive(false); setControlsOpen(false);
    } else {
      setImmersive(true);
      try { await rootRef.current?.requestFullscreen?.(); } catch { /* The fixed expanded view remains usable when fullscreen is unavailable. */ }
    }
  }
  async function copyLink() {
    updateQuery(weatherQuery(weather));
    try { await navigator.clipboard.writeText(window.location.href); setNotice('Weather link copied.'); }
    catch { setNotice('Copy the address bar to share this weather.'); }
  }
  async function savePostcard() {
    setSaving(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1800; canvas.height = 1250;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable.');
      context.fillStyle = '#faf3e3'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.save(); context.translate(40, 40); context.scale(1.72, 1.72);
      drawWeather(context, weather, { time: 0, gust: 0 }); context.restore();
      context.fillStyle = '#3e5b59'; context.font = '22px Georgia, serif';
      context.fillText('Coastal weather', 45, 1210);
      context.font = '18px system-ui, sans-serif'; context.textAlign = 'right';
      context.fillText(clockLabel(weather.hour), 1755, 1210);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not create an image.')), 'image/png'));
      const url = URL.createObjectURL(blob);
      try { const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'a-little-weather.png'; anchor.click(); }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setNotice('Postcard saved as a still composition.');
    } catch { setNotice('The postcard could not be saved. Please try again.'); }
    finally { setSaving(false); }
  }

  return (
    <div ref={rootRef} className={`${styles['root']} ${immersive ? styles['immersive'] : ''}`}>
      <div className={styles['workspace']}>
        <section className={styles['window']} aria-label="Your coastal weather scene">
          <div className={styles['scene']}>
            <WeatherCanvas weather={weather} playing={playing} gust={gust} ripple={ripple} reducedMotion={reducedMotion} onWater={rippleWater} onGust={sendGust} />
            <span className={styles['stamp']} aria-hidden="true">{clockLabel(weather.hour)}<br />COASTAL STUDY</span>
          </div>
          <div className={styles['sceneBar']}>
            <span className={styles['sceneCaption']}><span className={styles['liveDot']} data-playing={playing} aria-hidden="true" />{playing ? 'Live weather' : 'Motion paused'}</span>
            <div className={styles['sceneActions']}>
              <button onClick={() => setMotionChoice(!playing)} aria-label={playing ? 'Pause motion' : 'Play motion'}>{playing ? 'Ⅱ Pause' : '▷ Play'}</button>
              <button onClick={() => { void toggleSound(); }} aria-pressed={soundEnabled} aria-label={soundEnabled ? 'Mute weather sound' : 'Enable weather sound'}>{soundEnabled ? '♫ Sound on' : '♫ Sound off'}</button>
              <button className={styles['gust']} onClick={sendGust} aria-label="Send a gust">≋ Gust</button>
              {immersive && <button onClick={() => setControlsOpen(!controlsOpen)} aria-expanded={controlsOpen} aria-controls="weather-controls">Weather</button>}
              <button onClick={() => { void toggleImmersion(); }} aria-label={immersive ? 'Exit fullscreen view' : 'Enter fullscreen view'}>{immersive ? '↙ Exit' : '⛶ Fullscreen'}</button>
            </div>
          </div>
        </section>
        <aside id="weather-controls" className={`${styles['controls']} ${controlsOpen ? styles['controlsOpen'] : ''}`} aria-label="Make your own weather" inert={immersive && !controlsOpen}>
          <div className={styles['controlHeading']}><h2>Weather</h2>{immersive && <button onClick={() => setControlsOpen(false)} aria-label="Close weather controls">×</button>}</div>
          <div className={styles['moods']} aria-label="Weather moods">
            {moods.map((mood) => <button key={mood.id} aria-pressed={selected === mood.id} onClick={() => chooseMood(mood.weather, mood.name)} title={mood.note}><span className={styles['moodIcon']} aria-hidden="true">{mood.icon}</span><span>{mood.name}</span></button>)}
          </div>
          <div className={styles['sliders']}>
            <Slider name="hour" value={weather.hour} max={24} step={0.5} label="Time of day" onChange={changeWeather} />
            <Slider name="cloud" value={weather.cloud} label="Cloud cover" onChange={changeWeather} />
            <Slider name="rain" value={weather.rain} label="Rainfall" onChange={changeWeather} />
            <Slider name="wind" value={weather.wind} label="Wind" onChange={changeWeather} />
          </div>
          <p className={styles['forecast']}>{weatherDescription(weather)}</p>
        </aside>
      </div>
      <div className={styles['keepsake']}><div>
        <button onClick={() => { void copyLink(); }}>Copy weather link ↗</button>
        <button className={styles['save']} onClick={() => { void savePostcard(); }} disabled={saving}>{saving ? 'Making postcard…' : 'Save postcard ↓'}</button>
      </div></div>
      <p className={styles['notice']} role="status">{notice}</p>
    </div>
  );
}

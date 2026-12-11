import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { activeMood, advanceMotion, clockLabel, moods, readWeather, weatherDescription, weatherQuery } from './core.ts';
import type { Motion, Weather } from './core.ts';
import { drawWeather, HEIGHT, WIDTH } from './render.ts';
import styles from './styles.module.css';

function subscribeMotion(callback: () => void): () => void {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function WeatherCanvas({ weather, playing, gust }: { weather: Weather; playing: boolean; gust: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef<Motion>({ time: 0, gust: 0 });
  const gustRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    if (gustRef.current !== gust) {
      motionRef.current = { ...motionRef.current, gust: 1 };
      gustRef.current = gust;
    }
    let animation = 0;
    let previous = 0;
    const draw = () => {
      const scale = canvas.width / WIDTH;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      drawWeather(context, weather, motionRef.current);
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
      if (previous === 0) previous = now;
      if (now - previous >= 1000 / 30) {
        if (!document.hidden) {
          motionRef.current = advanceMotion(motionRef.current, (now - previous) / 1000, true);
          draw();
        }
        previous = now;
      }
      animation = requestAnimationFrame(frame);
    };
    if (playing) animation = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(animation);
      observer.disconnect();
    };
  }, [weather, playing, gust]);

  return (
    <canvas
      ref={canvasRef}
      className={styles['canvas']}
      role="img"
      aria-label={`An illustrated cottage above a quiet bay. ${weatherDescription(weather)} Trees, a sailboat, and warm windows respond to the weather.`}
      width={WIDTH}
      height={HEIGHT}
    >
      A cottage above a coastal bay. Use the weather controls to change its light, clouds, rain, and wind.
    </canvas>
  );
}

function Slider({ name, value, max = 100, step = 1, label, hint, onChange }: {
  name: keyof Weather;
  value: number;
  max?: number;
  step?: number;
  label: string;
  hint: string;
  onChange: (name: keyof Weather, value: number) => void;
}) {
  return (
    <label className={styles['slider']} htmlFor={`weather-${name}`}>
      <span className={styles['sliderTop']}>
        <span>{label}</span>
        <output htmlFor={`weather-${name}`} aria-live="off">{name === 'hour' ? clockLabel(value) : `${value}%`}</output>
      </span>
      <input
        id={`weather-${name}`}
        type="range"
        min="0"
        max={max}
        step={step}
        value={value}
        aria-valuetext={name === 'hour' ? clockLabel(value) : `${value} percent`}
        onChange={(event) => onChange(name, Number(event.target.value))}
      />
      <span className={styles['hint']}>{hint}</span>
    </label>
  );
}

export function App() {
  const query = useQueryString();
  const weather = useMemo(() => readWeather(query), [query]);
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => true);
  const [motionChoice, setMotionChoice] = useState<boolean | undefined>();
  const [gust, setGust] = useState(0);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('A little world, entirely at your pace.');
  const playing = motionChoice ?? !reducedMotion;
  const selected = activeMood(weather);

  function changeWeather(name: keyof Weather, value: number) {
    updateQuery(weatherQuery({ ...weather, [name]: value }));
  }

  function chooseMood(next: Weather, name: string) {
    updateQuery(weatherQuery(next), 'push');
    setNotice(`${name}. Make it your own with the four controls.`);
  }

  function sendGust() {
    setMotionChoice(true);
    setGust((value) => value + 1);
    setNotice(playing ? 'A little gust. Watch the trees and the pennant.' : 'Motion resumed. A little gust through the trees.');
  }

  async function copyLink() {
    updateQuery(weatherQuery(weather));
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Weather link copied. Send someone a little atmosphere.');
    } catch {
      setNotice('Your weather is in the address bar. Copy it to share.');
    }
  }

  async function savePostcard() {
    setSaving(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1800;
      canvas.height = 1250;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable.');
      context.fillStyle = '#faf3e3';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.save();
      context.translate(40, 40);
      context.scale(1.72, 1.72);
      drawWeather(context, weather, { time: 0, gust: 0 });
      context.restore();
      context.fillStyle = '#3e5b59';
      context.font = '22px Georgia, serif';
      context.fillText('A little weather from the coast', 45, 1210);
      context.font = '18px system-ui, sans-serif';
      context.textAlign = 'right';
      context.fillText(clockLabel(weather.hour), 1755, 1210);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not create an image.')), 'image/png'));
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'a-little-weather.png';
        anchor.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setNotice('Postcard saved: a still composition of your weather.');
    } catch {
      setNotice('The postcard could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles['root']}>
      <div className={styles['intro']}>
        <p><span className={styles['dot']} aria-hidden="true" /> THE COTTAGE AT LOW TIDE</p>
        <span>Invented weather. A real moment of quiet.</span>
      </div>
      <div className={styles['workspace']}>
        <section className={styles['window']} aria-label="Your coastal weather scene">
          <div className={styles['scene']}>
            <WeatherCanvas weather={weather} playing={playing} gust={gust} />
            <span className={styles['stamp']} aria-hidden="true">N° 10<br />COASTAL STUDY</span>
          </div>
          <div className={styles['sceneBar']}>
            <span className={styles['sceneCaption']}><span className={styles['liveDot']} data-playing={playing} aria-hidden="true" />{playing ? 'A world in motion' : 'A quiet still'}</span>
            <div className={styles['sceneActions']}>
              <button onClick={() => setMotionChoice(!playing)} aria-label={playing ? 'Pause motion' : 'Play motion'}>
                <span aria-hidden="true">{playing ? 'Ⅱ' : '▷'}</span> {playing ? 'Pause' : 'Play'}
              </button>
              <button className={styles['gust']} onClick={sendGust}><span aria-hidden="true">≋</span> Send a gust</button>
            </div>
          </div>
        </section>
        <aside className={styles['controls']} aria-label="Make your own weather">
          <div className={styles['controlHeading']}><h2>A change in the air</h2><span aria-hidden="true">↗</span></div>
          <div className={styles['moods']} aria-label="Weather moods">
            {moods.map((mood) => (
              <button key={mood.id} aria-pressed={selected === mood.id} onClick={() => chooseMood(mood.weather, mood.name)} title={mood.note}>
                <span className={styles['moodIcon']} aria-hidden="true">{mood.icon}</span>
                <span>{mood.name}<small>{mood.note}</small></span>
                <span className={styles['selected']} aria-hidden="true">{selected === mood.id ? '●' : '○'}</span>
              </button>
            ))}
          </div>
          <div className={styles['sliders']}>
            <Slider name="hour" value={weather.hour} max={24} step={0.5} label="Time of day" hint="Midnight → noon → midnight" onChange={changeWeather} />
            <Slider name="cloud" value={weather.cloud} label="Cloud cover" hint="Open sky → tucked in" onChange={changeWeather} />
            <Slider name="rain" value={weather.rain} label="Rainfall" hint="Dry spell → silver shower" onChange={changeWeather} />
            <Slider name="wind" value={weather.wind} label="Wind" hint="Still air → blustery" onChange={changeWeather} />
          </div>
          <p className={styles['forecast']}>{weatherDescription(weather)}<span>No forecast to follow. Just a mood to make.</span></p>
        </aside>
      </div>
      <div className={styles['keepsake']}>
        <p><span aria-hidden="true">✳</span> Keep a little of the atmosphere.</p>
        <div>
          <button onClick={() => { void copyLink(); }}>Copy weather link <span aria-hidden="true">↗</span></button>
          <button className={styles['save']} onClick={() => { void savePostcard(); }} disabled={saving}>{saving ? 'Making postcard…' : 'Save postcard'} <span aria-hidden="true">↓</span></button>
        </div>
      </div>
      <p className={styles['notice']} role="status">{notice}</p>
    </div>
  );
}

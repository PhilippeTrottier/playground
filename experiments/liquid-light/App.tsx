import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { createRenderer } from './renderer.ts';
import type { Renderer } from './renderer.ts';
import { createSurfaceSound } from './sound.ts';
import { palettes, readScene } from './settings.ts';
import styles from './styles.module.css';

export function App() {
  const search = useQueryString();
  const scene = useMemo(() => readScene(search), [search]);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const audio = useRef<ReturnType<typeof createSurfaceSound> | null>(null);
  const keyboardPoint = useRef<[number, number]>([0, 0]);
  const lastRipple = useRef(0);
  const audioRequest = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sound, setSound] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [allowMotion, setAllowMotion] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const playing = !scene.still && allowMotion && !error;
  const immersive = fullscreen || expanded;

  useEffect(() => {
    if (!canvas.current) return;
    try {
      renderer.current = createRenderer(canvas.current, readScene(window.location.search), () =>
        setError('The graphics context was lost. Reopen the canvas to continue.'),
      );
    } catch (failure) {
      // External setup failures are not derived UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Report synchronous graphics initialization failures.
      setError(failure instanceof Error ? failure.message : 'Graphics are unavailable.');
    }
    return () => {
      renderer.current?.destroy();
      renderer.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    const surface = createSurfaceSound();
    audio.current = surface;
    return () => {
      surface.destroy();
      if (audio.current === surface) audio.current = null;
    };
  }, []);
  useEffect(() => {
    renderer.current?.update(scene);
    renderer.current?.play(playing);
    audio.current?.update(scene, playing);
  }, [scene, playing, attempt]);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => setAllowMotion(!preference.matches);
    preference.addEventListener('change', changed);
    const fullscreenChanged = () => setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', fullscreenChanged);
    return () => {
      preference.removeEventListener('change', changed);
      document.removeEventListener('fullscreenchange', fullscreenChanged);
    };
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const previous = document.activeElement;
    root.current?.querySelector<HTMLButtonElement>('[data-expand]')?.focus();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, [expanded]);

  async function toggleImmersion() {
    if (immersive) {
      try {
        if (document.fullscreenElement === root.current) await document.exitFullscreen();
      } catch {
        setNotice('Press Escape to leave fullscreen.');
      }
      setExpanded(false);
      return;
    }
    try {
      if (!root.current?.requestFullscreen) throw new Error('Fullscreen unavailable');
      await root.current.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  }
  function containFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!expanded) return;
    if (event.key === 'Escape') { setExpanded(false); return; }
    if (event.key !== 'Tab') return;
    const targets = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), summary, input, canvas')]
      .filter((element) => element.getClientRects().length > 0);
    const first = targets[0];
    const last = targets.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  }
  function position(event: PointerEvent<HTMLCanvasElement>): [number, number] {
    const bounds = event.currentTarget.getBoundingClientRect();
    return [
      Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width) * 2 - 1)),
      Math.max(-1, Math.min(1, 1 - ((event.clientY - bounds.top) / bounds.height) * 2)),
    ];
  }
  function disturb(x: number, y: number, strength = 1) {
    renderer.current?.ripple(x, y, strength);
    audio.current?.ripple(x, y);
  }
  function releasePointer() {
    renderer.current?.pointer(0, 0);
    audio.current?.pointer(0, 0);
  }
  function keyboardSurface(event: KeyboardEvent<HTMLCanvasElement>) {
    const point = keyboardPoint.current;
    if (event.key === 'ArrowLeft') point[0] = Math.max(-1, point[0] - 0.12);
    else if (event.key === 'ArrowRight') point[0] = Math.min(1, point[0] + 0.12);
    else if (event.key === 'ArrowUp') point[1] = Math.min(1, point[1] + 0.12);
    else if (event.key === 'ArrowDown') point[1] = Math.max(-1, point[1] - 0.12);
    else if (event.key === ' ' || event.key === 'Enter') disturb(...point);
    else if (event.key === 'Home') { point[0] = 0; point[1] = 0; renderer.current?.resetPointer(); }
    else return;
    event.preventDefault();
    renderer.current?.pointer(...point);
    audio.current?.pointer(...point);
  }
  async function toggleSound() {
    const request = ++audioRequest.current;
    const surface = audio.current;
    const next = !sound;
    setSound(next);
    try {
      await surface?.enable(next);
    } catch {
      if (surface === audio.current && request === audioRequest.current) {
        setSound(false);
        setNotice('Sound is unavailable in this browser.');
      }
    }
  }
  async function capture() {
    try {
      const blob = await renderer.current?.capture();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `liquid-light-${scene.palette}-${scene.seed}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setNotice('PNG saved.');
    } catch {
      setNotice('Could not save this frame. Pause and try again.');
    }
  }
  async function share() {
    renderer.current?.resetPointer();
    updateQuery({ t: (renderer.current?.time() ?? scene.time).toFixed(3), still: '1' }, 'replace');
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice('Paused scene link copied. Framing follows the screen shape.');
    } catch {
      setNotice('Scene paused. Copy the address bar to share.');
    }
  }

  return (
    <div ref={root} className={`${styles['root']} ${expanded ? styles['expanded'] : ''}`}
      role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined}
      aria-label={expanded ? 'Expanded liquid-light artwork' : undefined} onKeyDown={containFocus}>
      <section className={styles['stage']} aria-label="Interactive liquid-light artwork">
        <canvas key={attempt} ref={canvas} className={styles['canvas']} tabIndex={0} role="img"
          aria-label="Liquid-light surface. Move to bend; press or drag for ripples. Arrow keys bend, Space sends a ripple, Home centers. Vertical swipes scroll outside fullscreen."
          onKeyDown={keyboardSurface} onBlur={releasePointer}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            const point = position(event);
            renderer.current?.pointer(...point);
            disturb(...point);
            lastRipple.current = performance.now();
          }}
          onPointerMove={(event) => {
            const point = position(event);
            const bend: [number, number] = [point[0], event.pointerType === 'touch' && !immersive ? 0 : point[1]];
            renderer.current?.pointer(...bend);
            audio.current?.pointer(...bend);
            if (event.buttons && performance.now() - lastRipple.current > 140) {
              disturb(...point, 0.65);
              lastRipple.current = performance.now();
            }
          }}
          onPointerUp={(event) => { if (event.pointerType === 'touch') releasePointer(); }}
          onPointerLeave={releasePointer} onPointerCancel={releasePointer}
        />
        <div className={styles['topbar']}>
          <div className={styles['sceneLabel']}>
            <span>{scene.palette}</span><span>#{scene.seed.toString().padStart(6, '0')}</span>
          </div>
          <div className={styles['buttons']}>
            <button aria-pressed={sound} onClick={() => { void toggleSound(); }} disabled={!!error}>
              Sound {sound ? 'on' : 'off'}
            </button>
            <button data-expand onClick={() => { void toggleImmersion(); }}>
              {immersive ? 'Exit view' : 'Fullscreen'}
            </button>
          </div>
        </div>
        <div className={styles['bottom']}>
          <p className={styles['hint']}>
            <span className={styles['pointerHint']}>Move to bend · Press or drag for ripples</span>
            <span className={styles['keyboardHint']}>Arrow keys bend · Space ripples · Home centers</span>
          </p>
          <p className={styles['notice']} role="status">
            {notice || (!allowMotion ? 'Motion paused for reduced motion. Press Play to animate.' : '')}
          </p>
          <div className={styles['toolbar']}>
            <button className={styles['primary']} disabled={!!error} onClick={() => {
              setNotice('');
              setAllowMotion(true);
              updateQuery({ still: playing ? '1' : null }, 'push');
            }}>{playing ? 'Pause' : 'Play'}</button>
            <button onClick={() => {
              setNotice('');
              updateQuery({ seed: String(1 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 999_999)), t: null }, 'push');
            }} disabled={!!error}>New formation</button>
            <details className={styles['controls']}>
              <summary>Shape & color</summary>
              <div className={styles['panel']}>
                <div className={styles['palettes']} aria-label="Palette">
                  {palettes.map((palette) => (
                    <button key={palette} aria-pressed={scene.palette === palette} onClick={() => updateQuery({ palette }, 'push')}>
                      <span className={`${styles['swatch']} ${styles[palette]}`} />{palette}
                    </button>
                  ))}
                </div>
                <label className={styles['slider']}>
                  <span>Flow <output>{scene.speed.toFixed(2)}</output></span>
                  <input aria-label="Flow speed" type="range" min="0.1" max="2" step="0.05" value={scene.speed}
                    onChange={(event) => updateQuery({ speed: event.target.value })} />
                </label>
                <label className={styles['slider']}>
                  <span>Folds <output>{scene.scale.toFixed(2)}</output></span>
                  <input aria-label="Fold scale" type="range" min="0.6" max="1.8" step="0.05" value={scene.scale}
                    onChange={(event) => updateQuery({ scale: event.target.value })} />
                </label>
                <div className={styles['exports']}>
                  <button disabled={!!error} onClick={() => { void share(); }}>Copy scene link</button>
                  <button disabled={!!error} onClick={() => { void capture(); }}>Save PNG</button>
                </div>
              </div>
            </details>
          </div>
        </div>
        {error && (
          <div className={styles['error']} role="alert">
            <h2>Graphics unavailable</h2><p>{error}</p>
            <button onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Reopen canvas</button>
          </div>
        )}
      </section>
    </div>
  );
}

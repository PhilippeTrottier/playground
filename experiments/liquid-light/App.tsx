import { useEffect, useMemo, useRef, useState } from 'react';
import { updateQuery, useQueryString } from '../../src/shared/query-state.ts';
import { createRenderer } from './renderer.ts';
import type { Renderer } from './renderer.ts';
import { palettes, readScene } from './settings.ts';
import styles from './styles.module.css';

export function App() {
  const search = useQueryString();
  const scene = useMemo(() => readScene(search), [search]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [allowMotion, setAllowMotion] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const playing = !scene.still && allowMotion;

  useEffect(() => {
    if (!canvas.current) return;
    try {
      renderer.current = createRenderer(canvas.current, readScene(window.location.search), () =>
        setError('The graphics context was lost. Reopen the canvas to continue.'),
      );
    } catch (failure) {
      // External renderer setup can fail synchronously; this is not derived UI state.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Show setup failures immediately without scheduling an obsolete callback.
      setError(failure instanceof Error ? failure.message : 'Graphics are unavailable.');
    }
    return () => {
      renderer.current?.destroy();
      renderer.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    renderer.current?.update(scene);
    renderer.current?.play(playing);
  }, [scene, playing, attempt]);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const changed = () => setAllowMotion(!preference.matches);
    preference.addEventListener('change', changed);
    return () => preference.removeEventListener('change', changed);
  }, []);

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
      setNotice('Your still is ready.');
    } catch {
      setNotice('Could not save a still. Try pausing the scene first.');
    }
  }
  async function share() {
    renderer.current?.resetPointer();
    updateQuery({ t: (renderer.current?.time() ?? scene.time).toFixed(3), still: '1' }, 'replace');
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice(
        'Scene paused and link copied. The link restores this scene; framing depends on screen shape.',
      );
    } catch {
      setNotice('Scene paused. Copy the address bar to share this scene.');
    }
  }

  return (
    <div className={styles['root']}>
      <section className={styles['stage']} aria-label="Interactive liquid-light artwork">
        <canvas
          key={attempt}
          ref={canvas}
          className={styles['canvas']}
          aria-label="An iridescent field of slowly folding liquid metal. Move a pointer or drag sideways to shift the surface. Swipe vertically to scroll."
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            renderer.current?.pointer(
              ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
              event.pointerType === 'touch'
                ? 0
                : 1 - ((event.clientY - bounds.top) / bounds.height) * 2,
            );
          }}
          onPointerLeave={() => renderer.current?.resetPointer()}
          onPointerCancel={() => renderer.current?.resetPointer()}
        />
        <header className={styles['header']}>
          <p>AN INTERACTIVE LIGHT STUDY</p>
          <h1>
            Liquid light<span>.</span>
          </h1>
          <p>Somewhere between water, silk, and a daydream.</p>
        </header>
        <span className={styles['hint']}>
          Move or drag sideways to bend · Swipe vertically to scroll
        </span>
        {error && (
          <div className={styles['error']} role="alert">
            <h2>A little more graphics power, please.</h2>
            <p>{error}</p>
            <button
              onClick={() => {
                setError('');
                setAttempt((value) => value + 1);
              }}
            >
              Reopen canvas
            </button>
          </div>
        )}
        <div className={styles['sceneLabel']}>
          <span>{scene.palette.toUpperCase()}</span>
          <span>SEED {scene.seed.toString().padStart(6, '0')}</span>
        </div>
      </section>
      <section className={styles['controls']} aria-label="Shape the scene">
        <div className={styles['paletteGroup']}>
          <span className={styles['label']}>PALETTE</span>
          <div className={styles['palettes']}>
            {palettes.map((palette) => (
              <button
                key={palette}
                aria-pressed={scene.palette === palette}
                onClick={() => updateQuery({ palette }, 'push')}
              >
                <span className={`${styles['swatch']} ${styles[palette]}`} />
                {palette}
              </button>
            ))}
          </div>
        </div>
        <label className={styles['slider']}>
          <span>
            FLOW <output>{scene.speed.toFixed(2)}</output>
          </span>
          <input
            aria-label="Flow speed"
            type="range"
            min="0.1"
            max="2"
            step="0.05"
            value={scene.speed}
            onChange={(event) => updateQuery({ speed: event.target.value })}
          />
        </label>
        <label className={styles['slider']}>
          <span>
            FOLDS <output>{scene.scale.toFixed(2)}</output>
          </span>
          <input
            aria-label="Fold scale"
            type="range"
            min="0.6"
            max="1.8"
            step="0.05"
            value={scene.scale}
            onChange={(event) => updateQuery({ scale: event.target.value })}
          />
        </label>
        <div className={styles['buttons']}>
          <button
            className={styles['primary']}
            disabled={!!error}
            onClick={() => {
              setAllowMotion(true);
              updateQuery({ still: playing ? '1' : null }, 'push');
            }}
          >
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            onClick={() =>
              updateQuery(
                {
                  seed: String(1 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 999_999)),
                  t: null,
                },
                'push',
              )
            }
          >
            New formation
          </button>
        </div>
      </section>
      <footer className={styles['footer']}>
        <p role="status">
          {notice ||
            (!allowMotion
              ? 'Motion is paused to respect your device preference. Play whenever you like.'
              : 'A small moment, made entirely of light.')}
        </p>
        <div>
          <button
            disabled={!!error}
            onClick={() => {
              void share();
            }}
          >
            Copy scene link
          </button>
          <button
            disabled={!!error}
            onClick={() => {
              void capture();
            }}
          >
            Save PNG
          </button>
        </div>
      </footer>
    </div>
  );
}

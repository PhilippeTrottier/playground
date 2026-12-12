import { memo, useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import {
  appendPoints, clearDrawing, commitStroke, constrainPoint, copyTransforms,
  defaultBrush, inks, newHistory, pathData, pointFromClient, redo, RADIUS,
  patterns, replaceDrawing, starterDrawing, strokeCapacity, svgDocument, symmetries, undo, widths,
} from './core.ts';
import type { Brush, Point, Stroke } from './core.ts';
import { download, pngBlob } from './export.ts';
import { InkSound } from './audio.ts';
import styles from './styles.module.css';

type IconName = 'undo' | 'redo' | 'clear' | 'save' | 'guides' | 'mirror' | 'spark' | 'expand' | 'sound';
const iconPaths: Record<IconName, string> = {
  undo: 'M9 5 4 10l5 5M4 10h9a6 6 0 0 1 0 12',
  redo: 'm15 5 5 5-5 5m5-5h-9a6 6 0 0 0 0 12',
  clear: 'm8 7 9 0m-12 0h14M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6m4-6v6',
  save: 'M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5',
  guides: 'M12 2v20M2 12h20M5 5l14 14M5 19 19 5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  mirror: 'M12 3v18M9 6 3 18h6V6Zm6 0 6 12h-6V6Z',
  expand: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
  sound: 'M11 4 5 9H2v6h3l6 5V4Zm5 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  spark: 'm12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z',
};

function Icon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={iconPaths[name]} /></svg>;
}

const DrawingStroke = memo(function DrawingStroke({ stroke, id }: { stroke: Stroke; id: string }) {
  return (
    <g className={styles['inkStroke']}>
      <defs><path id={id} d={pathData(stroke.points)} /></defs>
      {copyTransforms(stroke).map((transform) => (
        <g key={transform} transform={transform} stroke={stroke.color} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <use href={`#${id}`} strokeWidth={stroke.width + 7} opacity=".07" />
          <use href={`#${id}`} strokeWidth={stroke.width} opacity=".95" />
        </g>
      ))}
    </g>
  );
});

const starters = patterns.map((name) => ({ name, strokes: starterDrawing(name) }));

// Heavier lines keep the same geometry legible at icon size.
const PatternPreview = memo(function PatternPreview({ name, strokes }: (typeof starters)[number]) {
  return (
    <svg viewBox="-460 -460 920 920" aria-hidden="true">
      {strokes.map((stroke, index) => {
        const id = `preview-${name}-${index}`;
        return (
          <g key={id} stroke={stroke.color} strokeWidth={stroke.width * 5}>
            <defs><path id={id} d={pathData(stroke.points)} /></defs>
            {copyTransforms(stroke).map((transform) => (
              <use key={transform} href={`#${id}`} transform={transform} />
            ))}
          </g>
        );
      })}
    </svg>
  );
});

interface ActiveStroke {
  source: number | 'keyboard';
  stroke: Stroke;
  limit: number;
}

export function App() {
  const [history, setHistory] = useState(() => newHistory(starters[0]?.strokes));
  const [brush, setBrush] = useState<Brush>(defaultBrush);
  const [liveStroke, setLiveStroke] = useState<Stroke | null>(null);
  const [guides, setGuides] = useState(false);
  const [cursor, setCursor] = useState<Point>({ x: 220, y: -65 });
  const [hovered, setHovered] = useState(false);
  const [keyboardCursor, setKeyboardCursor] = useState(false);
  const [notice, setNotice] = useState('Export to keep your drawing before leaving.');
  const [immersed, setImmersed] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const room = useRef<HTMLDivElement>(null);
  const sound = useRef<InkSound | null>(null);
  const lastSoundPoint = useRef<{ point: Point; time: number } | null>(null);
  const [saving, setSaving] = useState<'png' | 'svg' | null>(null);
  const [revision, setRevision] = useState(0);
  const surface = useRef<HTMLDivElement>(null);
  const active = useRef<ActiveStroke | null>(null);
  const exportRequest = useRef<AbortController | null>(null);
  const releaseDownload = useRef<(() => void) | null>(null);
  const copies = brush.symmetry * (brush.mirror ? 2 : 1);
  const drawing = liveStroke !== null;
  const inkName = inks.find((ink) => ink.color === brush.color)?.name ?? 'Flamingo';

  useEffect(() => {
    const cancel = () => {
      if (!active.current) return;
      active.current = null;
      sound.current?.end();
      setLiveStroke(null);
      setNotice('Unfinished stroke cancelled.');
    };
    const visibility = () => { if (document.hidden) { cancel(); sound.current?.suspend(); } };
    const fullscreen = () => setImmersed(document.fullscreenElement === room.current);
    window.addEventListener('blur', cancel);
    document.addEventListener('fullscreenchange', fullscreen);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('fullscreenchange', fullscreen);
      sound.current?.dispose();
      sound.current = null;
      document.removeEventListener('visibilitychange', visibility);
      exportRequest.current?.abort();
      exportRequest.current = null;
      releaseDownload.current?.();
      releaseDownload.current = null;
    };
  }, []);

  useEffect(() => {
    if (!immersed) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [immersed]);

  async function toggleImmersion(): Promise<void> {
    if (immersed) {
      if (document.fullscreenElement === room.current) await document.exitFullscreen().catch(() => undefined);
      setImmersed(false);
      return;
    }
    setImmersed(true);
    // Expanded view remains usable when a browser does not support fullscreen.
    await room.current?.requestFullscreen?.().catch(() => undefined);
  }

  async function toggleSound(): Promise<void> {
    if (soundEnabled) {
      sound.current?.dispose();
      sound.current = null;
      setSoundEnabled(false);
      return;
    }
    sound.current?.dispose();
    const voice = new InkSound();
    sound.current = voice;
    try {
      await voice.enable();
      if (sound.current === voice) {
        setSoundEnabled(true);
        setNotice('Sound on. Draw to play; distance changes pitch and speed changes brightness.');
      }
    } catch {
      if (sound.current === voice) {
        sound.current = null;
        setNotice('Sound is unavailable in this browser.');
      }
    }
  }

  function loadPattern(pattern: (typeof starters)[number]): void {
    if (history.strokes === pattern.strokes) return;
    cancelStroke();
    setHistory((previous) => replaceDrawing(previous, pattern.strokes));
    setRevision((previous) => previous + 1);
    setNotice(pattern.name + ' loaded. Undo restores your previous drawing.');
  }

  function beginStroke(source: ActiveStroke['source'], point: Point, time: number): void {
    const limit = strokeCapacity(history.strokes);
    if (!limit) {
      setNotice('This sheet is full. Undo a stroke or clear the sheet to keep drawing.');
      return;
    }
    const stroke = { ...brush, points: [point] };
    active.current = { source, stroke, limit };
    setLiveStroke(stroke);
    lastSoundPoint.current = { point, time };
    sound.current?.begin(point, brush);
    setNotice(source === 'keyboard' ? 'Drawing. Move with arrows; press Space to finish.' : '');
  }

  function finishStroke(long = false): void {
    const current = active.current;
    if (!current) return;
    active.current = null;
    sound.current?.end();
    setLiveStroke(null);
    setHistory((previous) => commitStroke(previous, current.stroke));
    setNotice(long ? 'Long stroke saved. Lift and start another mark.' : 'Stroke added.');
  }

  function extendStroke(points: readonly Point[], time: number): void {
    const current = active.current;
    if (!current) return;
    const stroke = appendPoints(current.stroke, points, current.limit);
    active.current = { ...current, stroke };
    setLiveStroke(stroke);
    const point = stroke.points.at(-1);
    if (point) {
      const previous = lastSoundPoint.current;
      const speed = previous ? Math.hypot(point.x - previous.point.x, point.y - previous.point.y) / Math.max(.008, (time - previous.time) / 1000) : 0;
      sound.current?.move(point, stroke, speed);
      lastSoundPoint.current = { point, time };
    }
    if (stroke.points.length >= current.limit) finishStroke(true);
  }

  function cancelStroke(): void {
    if (!active.current) return;
    active.current = null;
    sound.current?.end();
    setLiveStroke(null);
    setNotice('Unfinished stroke cancelled.');
  }

  function clientPoint(event: { clientX: number; clientY: number }): Point {
    const bounds = surface.current?.getBoundingClientRect();
    return bounds ? pointFromClient(event.clientX, event.clientY, bounds) : { x: 0, y: 0 };
  }

  function pointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (!event.isPrimary || event.button !== 0 || active.current) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    setKeyboardCursor(false);
    const point = clientPoint(event);
    setCursor(point);
    beginStroke(event.pointerId, point, event.timeStamp);
    if (active.current) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (!event.isPrimary || active.current?.source === 'keyboard') return;
    const point = clientPoint(event);
    setCursor(point);
    setKeyboardCursor(false);
    setHovered(event.pointerType !== 'touch');
    if (active.current?.source !== event.pointerId) return;
    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [];
    extendStroke((samples.length ? samples : [event]).map(clientPoint), event.timeStamp);
  }

  function pointerUp(event: PointerEvent<HTMLDivElement>): void {
    if (active.current?.source === event.pointerId) {
      extendStroke([clientPoint(event)], event.timeStamp);
      finishStroke();
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (event.pointerType === 'touch') setHovered(false);
  }

  function keyboardDraw(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const directions: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
    };
    const direction = directions[event.key];
    if (direction || event.key === 'Home') {
      event.preventDefault();
      if (active.current && active.current.source !== 'keyboard') return;
      setKeyboardCursor(true);
      const step = event.shiftKey ? 2 : 12;
      const next = constrainPoint(direction
        ? { x: cursor.x + direction.x * step, y: cursor.y + direction.y * step }
        : { x: 0, y: 0 });
      setCursor(next);
      if (active.current) extendStroke([next], event.timeStamp);
    } else if (event.key === ' ') {
      event.preventDefault();
      if (event.repeat || (active.current && active.current.source !== 'keyboard')) return;
      setKeyboardCursor(true);
      if (active.current?.source === 'keyboard') finishStroke();
      else if (!active.current) beginStroke('keyboard', cursor, event.timeStamp);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelStroke();
    }
  }

  function edit(action: 'undo' | 'redo' | 'clear'): void {
    cancelStroke();
    setHistory((previous) => action === 'undo' ? undo(previous) : action === 'redo' ? redo(previous) : clearDrawing(previous));
    setRevision((previous) => previous + 1);
    setNotice(action === 'clear' ? 'A fresh sheet. Clear can be undone.' : action === 'undo' ? 'Last edit undone.' : 'Edit restored.');
  }

  function shortcuts(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'Escape' && immersed && !active.current) {
      void toggleImmersion();
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      edit(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
  }

  async function save(format: 'png' | 'svg'): Promise<void> {
    const request = new AbortController();
    exportRequest.current?.abort();
    exportRequest.current = request;
    setSaving(format);
    setNotice(`Preparing your ${format.toUpperCase()} print…`);
    try {
      const svg = svgDocument(history.strokes);
      const blob = format === 'png'
        ? await pngBlob(svg, request.signal)
        : new Blob([svg], { type: 'image/svg+xml' });
      request.signal.throwIfAborted();
      releaseDownload.current?.();
      releaseDownload.current = download(blob, `kaleido-ink.${format}`);
      setNotice(`${format.toUpperCase()} downloaded.`);
      setRevision((previous) => previous + 1);
    } catch (error) {
      if (!request.signal.aborted) setNotice(error instanceof Error ? error.message : 'Export failed. Please try again.');
    } finally {
      if (exportRequest.current === request) {
        exportRequest.current = null;
        setSaving(null);
      }
    }
  }

  return (
    <div ref={room} className={`${styles['root']} ${immersed ? styles['immersed'] : ''}`} onKeyDown={shortcuts}>
      <div className={styles['studio']}>
        <section className={styles['drawingRoom']} aria-label="Your drawing">
          <div className={styles['stageBar']}>
            <button type="button" className={styles['soundButton']} aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'} onClick={() => { void toggleSound(); }}>
              <Icon name="sound" /><span>Sound {soundEnabled ? 'on' : 'off'}</span>
            </button>
            <div className={styles['stageActions']}>
              <button
                type="button" aria-label="Undo" title="Undo (Ctrl / ⌘ Z)"
                disabled={!history.past.length || drawing}
                onClick={() => edit('undo')}
              ><Icon name="undo" /></button>
              <button
                type="button" aria-label="Redo" title="Redo (Ctrl / ⌘ Shift Z)"
                disabled={!history.future.length || drawing}
                onClick={() => edit('redo')}
              ><Icon name="redo" /></button>
              <button
                type="button" aria-label="Show drawing guides" aria-pressed={guides}
                title="Drawing guides" onClick={() => setGuides(!guides)}
              ><Icon name="guides" /></button>
              <button
                type="button" className={styles['clear']}
                disabled={!history.strokes.length || drawing}
                onClick={() => edit('clear')}
              >Clear</button>
              <button type="button" aria-label={immersed ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={immersed ? 'Exit fullscreen (Escape)' : 'Fullscreen'} aria-pressed={immersed}
                onClick={() => { void toggleImmersion(); }}><Icon name="expand" /></button>
            </div>
          </div>
          <div
            ref={surface}
            className={`${styles['surface']} ${drawing ? styles['drawing'] : ''}`}
            tabIndex={0}
            role="group"
            aria-roledescription="drawing surface"
            aria-label="Round kaleidoscope sheet"
            aria-describedby="drawing-help keyboard-help"
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={cancelStroke}
            onLostPointerCapture={() => {
              if (typeof active.current?.source === 'number') cancelStroke();
            }}
            onPointerLeave={() => setHovered(false)}
            onKeyDown={keyboardDraw}
            onFocus={(event) => setKeyboardCursor(event.currentTarget.matches(':focus-visible'))}
            onBlur={() => {
              setKeyboardCursor(false);
              if (active.current?.source === 'keyboard') finishStroke();
            }}
          >
            <svg className={styles['artwork']} viewBox="-500 -500 1000 1000" aria-hidden="true">
              <defs>
                <radialGradient id="drawing-paper">
                  <stop stopColor="#28213f" /><stop offset="1" stopColor="#19172c" />
                </radialGradient>
                <clipPath id="drawing-sheet"><circle r={RADIUS} /></clipPath>
              </defs>
              <circle
                r={RADIUS} fill="url(#drawing-paper)"
                stroke="#4d4263" strokeWidth="1"
              />
              {guides && (
                <g className={styles['guides']} fill="none" stroke="#c5b6e9">
                  <circle r="150" /><circle r="300" />
                  {Array.from({ length: copies }, (_, index) => (
                    <path
                      key={index} transform={`rotate(${index * 360 / copies})`}
                      d={`M0 0H${RADIUS}`}
                    />
                  ))}
                </g>
              )}
              <g clipPath="url(#drawing-sheet)">
                {history.strokes.map((stroke, index) => (
                  <DrawingStroke key={index} stroke={stroke} id={`mark-${index}`} />
                ))}
                {liveStroke && <DrawingStroke stroke={liveStroke} id="mark-live" />}
              </g>
              {(hovered || keyboardCursor || drawing) && (
                <g className={styles['cursors']} stroke={brush.color} fill="none">
                  {copyTransforms(brush).map((transform, index) => (
                    <circle
                      key={transform} transform={transform}
                      cx={cursor.x} cy={cursor.y} r={brush.width / 2 + 5}
                      opacity={index === 0 ? 1 : 0.38}
                    />
                  ))}
                  <circle cx={cursor.x} cy={cursor.y} r="1.5" fill={brush.color} />
                </g>
              )}
              <g className={styles['centerMark']} fill="none" stroke="#a79abd">
                <path d="M-5 0H5M0-5V5" />
              </g>
            </svg>
            {!history.strokes.length && !drawing && !keyboardCursor && (
              <div className={styles['empty']}>
                <Icon name="spark" /><span>Draw on the sheet.</span>
                <small>Drag, tap, or use the keyboard.</small>
              </div>
            )}
            {revision > 0 && <span key={revision} className={styles['ripple']} aria-hidden="true" />}
          </div>
          <p id="drawing-help" className={styles['drawingHint']}>
            {keyboardCursor ? (drawing ? 'Space to finish · Esc to cancel' : 'Arrows to move · Space to draw') : 'Drag to draw.'}
            <span>{copies} copies · {history.strokes.length} {history.strokes.length === 1 ? 'stroke' : 'strokes'}</span>
          </p>
          <p id="keyboard-help" className={styles['srOnly']}>
            Keyboard: arrows move the cursor, Shift moves finely, Space starts or ends a stroke,
            Escape cancels, and Home moves to the center.
          </p>
        </section>
        <section className={styles['desk']} aria-label="Drawing tools">
          <div className={styles['deskHeading']}>
            <h2>Next stroke</h2><p>Settings apply to new marks.</p>
          </div>
          <fieldset className={styles['colorField']}>
            <legend>Next ink <span>{inkName}</span></legend>
            <div className={styles['swatches']}>
              {inks.map((ink) => (
                <button
                  type="button" key={ink.name}
                  style={{ '--ink': ink.color } as CSSProperties}
                  aria-label={`${ink.name} ink`} aria-pressed={brush.color === ink.color}
                  title={ink.name} disabled={drawing}
                  onClick={() => setBrush({ ...brush, color: ink.color })}
                >
                  <span />
                  {brush.color === ink.color && (
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-8" /></svg>
                  )}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles['weightField']}>
            <legend>Line <span>{brush.width === widths[0] ? 'Fine' : 'Bold'}</span></legend>
            <div className={`${styles['segments']} ${styles['weights']}`}>
              {widths.map((width) => (
                <button
                  type="button" key={width}
                  aria-label={`${width === widths[0] ? 'Fine' : 'Bold'} line`}
                  aria-pressed={brush.width === width} disabled={drawing}
                  onClick={() => setBrush({ ...brush, width })}
                >
                  <svg viewBox="0 0 56 20" aria-hidden="true">
                    <path d="M4 15Q18-3 28 10T52 5" strokeWidth={width} />
                  </svg>
                  <span>{width === widths[0] ? 'Fine' : 'Bold'}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className={styles['symmetryField']}>
            <legend>Rotations <span>{brush.symmetry}-fold</span></legend>
            <div className={styles['segments']}>
              {symmetries.map((symmetry) => (
                <button
                  type="button" key={symmetry} aria-label={`${symmetry} rotations`}
                  aria-pressed={brush.symmetry === symmetry} disabled={drawing}
                  onClick={() => setBrush({ ...brush, symmetry })}
                >{symmetry}</button>
              ))}
            </div>
          </fieldset>
          <div className={styles['mirrorField']}>
            <span className={styles['mobileLabel']}>Reflection</span>
            <button
              type="button" className={styles['mirror']} aria-pressed={brush.mirror}
              disabled={drawing} onClick={() => setBrush({ ...brush, mirror: !brush.mirror })}
            >
              <Icon name="mirror" /><span>Mirror</span>
              <span className={styles['switch']} aria-hidden="true" />
            </button>
          </div>
          <fieldset className={styles['patterns']}>
            <legend>Starting patterns <span>Replace sheet · Undo to restore</span></legend>
            <div>{starters.map((pattern) => (
              <button type="button" key={pattern.name} disabled={drawing}
                aria-pressed={history.strokes === pattern.strokes}
                onClick={() => loadPattern(pattern)}>
                <PatternPreview {...pattern} />
                {pattern.name}
              </button>
            ))}</div>
          </fieldset>
          <div className={styles['exports']}>
            <button
              type="button" className={styles['savePng']}
              disabled={drawing || saving !== null || !history.strokes.length}
              onClick={() => { void save('png'); }}
            ><Icon name="save" />{saving === 'png' ? 'Saving…' : 'Save PNG'}</button>
            <button
              type="button" className={styles['saveSvg']}
              disabled={drawing || saving !== null || !history.strokes.length}
              onClick={() => { void save('svg'); }}
            >{saving === 'svg' ? 'Saving…' : 'Save SVG'}<span aria-hidden="true">↗</span></button>
          </div>
          <p className={styles['notice']} role="status">{notice}</p>
        </section>
      </div>
    </div>
  );
}

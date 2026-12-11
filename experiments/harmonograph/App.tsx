import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";
import { updateQuery, useQueryString } from "../../src/shared/query-state.ts";
import { activeStudy, createTrace, DURATION, inks, positionAt, readScene, settingsQuery, studies, svgDocument } from "./core.ts";
import type { Ink, Settings } from "./core.ts";
import { download, pngBlob } from "./export.ts";
import { createPlayback, playbackForQuery, playbackSpeeds, transitionPlayback } from "./playback.ts";
import type { PlaybackAction } from "./playback.ts";
import { createDrawingRenderer, updateInstrument } from "./renderer.ts";
import { PendulumSound } from "./sound.ts";
import styles from "./styles.module.css";

const previews = studies.map((study) => createTrace(study.settings, 0.08).path);

function Instrument({ settings, time, diagramRef }: { settings: Settings; time: number; diagramRef: RefObject<SVGSVGElement | null> }) {
  const point = positionAt(settings, time);
  const rotation = (point.angle * 180) / Math.PI;
  return (
    <div className={styles["mechanism"]}>
      <div className={styles["sectionHeading"]}>
        <h2>The instrument</h2>

      </div>
      <svg
        ref={diagramRef}
        viewBox="0 0 300 126"
        role="img"
        aria-label="Two pendulum gauges and a rotating table show the motions making this drawing."
      >
        <g fill="none" stroke="currentColor" strokeWidth="1">
          <path d="M12 87H85M108 87H181" opacity=".25" />
          <path
            d="M14 50A34 34 0 0 0 82 50M110 50A34 34 0 0 0 178 50"
            strokeDasharray="2 3"
            opacity=".4"
          />
          <path d="M48 12V84M144 12V84" strokeDasharray="2 4" opacity=".2" />
          <line data-motion="across-line" x1="48" y1="18" x2={48 + point.across * 29} y2="65" />
          <line data-motion="along-line" x1="144" y1="18" x2={144 + point.along * 29} y2="65" />
          <circle cx="48" cy="18" r="3" />
          <circle cx="144" cy="18" r="3" />
          <circle cx="244" cy="51" r="36" opacity=".35" />
          <g data-motion="table" transform={`rotate(${rotation} 244 51)`}>
            <rect x="220" y="27" width="48" height="48" rx="1" />
            <path d="M244 15V25M244 77V87M208 51H218M270 51H280" />
            <path d="M244 51L244 27" opacity=".4" />
          </g>
          <circle cx="244" cy="51" r="3" />
        </g>
        <g fill="#e7b277">
          <circle data-motion="across-bob" cx={48 + point.across * 29} cy="65" r="6" />
          <circle data-motion="along-bob" cx={144 + point.along * 29} cy="65" r="6" />
          <circle
            data-motion="table-pen"
            cx={244 + (point.x - 400) / 13}
            cy={51 + (point.y - 400) / 13}
            r="3.5"
          />
        </g>
        <g
          fill="currentColor"
          textAnchor="middle"
          fontSize="9"
          letterSpacing="1.6"
          fontFamily="monospace"
        >
          <text x="48" y="114">
            01 ACROSS
          </text>
          <text x="144" y="114">
            02 ALONG
          </text>
          <text x="244" y="114">
            03 TABLE
          </text>
        </g>
      </svg>

    </div>
  );
}


export function App() {
  const search = useQueryString();
  const scene = useMemo(() => readScene(search), [search]);
  const { x, y, turn, decay, phase } = scene.settings;
  const trace = useMemo(() => createTrace({ x, y, turn, decay, phase }), [x, y, turn, decay, phase]);
  const [playback, setPlayback] = useState(() => createPlayback(search, scene.time));
  const current = useMemo(() => playbackForQuery(playback, search, scene.time), [playback, search, scene.time]);
  const [frame, setFrame] = useState({ source: search, time: scene.time });
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [adjustment, setAdjustment] = useState<"ratio" | "turn" | "decay" | "phase">("turn");
  const [panel, setPanel] = useState<"tune" | "save" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [sound, setSound] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const transitionRef = useRef<HTMLCanvasElement>(null);
  const previousDrawingRef = useRef<{ trace: typeof trace; ink: Ink } | null>(null);
  const penRef = useRef<SVGGElement>(null);
  const instrumentRef = useRef<SVGSVGElement>(null);
  const tailRef = useRef<SVGLineElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const tuneRef = useRef<HTMLButtonElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const audioRef = useRef<PendulumSound | null>(null);
  const time = frame.source === search ? frame.time : scene.time;
  const { playing, speed } = current;
  const study = activeStudy(scene.settings);
  const ink = inks.find((item) => item.id === scene.ink) ?? inks[0];

  useEffect(() => {
    const restore = () => {
      const source = window.location.search;
      const restoredTime = readScene(source).time;
      setPlayback((previous) => transitionPlayback(previous, { type: "restore", source, time: restoredTime }, 0));
      setFrame({ source, time: restoredTime });
      setNotice("");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pen = penRef.current;
    const tail = tailRef.current;
    if (!canvas || !pen || !tail) return;
    const settings = { x, y, turn, decay, phase };
    const previous = previousDrawingRef.current;
    const changing = previous && (previous.trace !== trace || previous.ink !== scene.ink);
    const snapshot = transitionRef.current;
    if (changing && snapshot) {
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext("2d")?.drawImage(canvas, 0, 0);
    }
    previousDrawingRef.current = { trace, ink: scene.ink };
    let renderer: ReturnType<typeof createDrawingRenderer>;
    try {
      renderer = createDrawingRenderer(canvas, pen, tail, trace, settings, scene.ink);
    } catch (failure) {
      if (errorRef.current) {
        errorRef.current.hidden = false;
        errorRef.current.textContent = failure instanceof Error ? failure.message : "Drawing is unavailable. Try SVG export.";
      }
      return;
    }
    let animation = 0;
    let lastReadout = 0;
    const present = (nextTime: number, moving: boolean) => {
      renderer.render(nextTime);
      if (instrumentRef.current) updateInstrument(instrumentRef.current, settings, nextTime);
      audioRef.current?.update(settings, nextTime, moving);
    };
    present(current.time, current.playing);
    const fade = changing && snapshot && !matchMedia("(prefers-reduced-motion: reduce)").matches
      ? snapshot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }) : null;
    const tick = (now: number) => {
      const next = transitionPlayback(current, { type: "tick" }, now);
      present(next.time, next.playing);
      // The drawing follows every display frame; only the clock uses a slower readout.
      if (now - lastReadout >= 100 || !next.playing) {
        setFrame({ source: current.source, time: next.time });
        lastReadout = now;
      }
      if (next.playing) animation = requestAnimationFrame(tick);
      else {
        setPlayback(next);
        updateQuery({ t: String(DURATION) });
      }
    };
    const hide = () => {
      if (!document.hidden) return;
      audioRef.current?.silence();
      const next = transitionPlayback(current, { type: "hidden" }, performance.now());
      setPlayback(next);
      setFrame({ source: next.source, time: next.time });
      updateQuery({ t: next.time.toFixed(3) });
    };
    if (current.playing) animation = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(animation);
      document.removeEventListener("visibilitychange", hide);
      fade?.cancel();
      renderer.dispose();
      audioRef.current?.silence();
    };
  }, [current, trace, scene.ink, x, y, turn, decay, phase]);

  useEffect(() => () => audioRef.current?.dispose(), []);

  useEffect(() => {
    const fullscreen = () => setExpanded(document.fullscreenElement === rootRef.current);
    const escape = (event: KeyboardEvent) => {
      if (expanded && event.key === "Tab") {
        const controls = Array.from(rootRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, select, summary") ?? [])
          .filter((element) => element.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first?.focus();
        }
      }
      if (event.key !== "Escape") return;
      if (panel) {
        setPanel(null);
        (panel === "tune" ? tuneRef : saveRef).current?.focus();
      } else if (document.fullscreenElement === rootRef.current) {
        void document.exitFullscreen().catch(() => undefined);
      } else setExpanded(false);
    };
    document.addEventListener("fullscreenchange", fullscreen);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", fullscreen);
      document.removeEventListener("keydown", escape);
    };
  }, [panel, expanded]);

  useEffect(() => {
    if (panel) panelRef.current?.focus();
  }, [panel]);

  function applyPlayback(action: PlaybackAction, now: number) {
    const next = transitionPlayback(current, action, now);
    setPlayback(next);
    setFrame({ source: next.source, time: next.time });
    return next;
  }

  function changeSettings(patch: Partial<Settings>, push = false) {
    setNotice("");
    applyPlayback({ type: "settings" }, 0);
    updateQuery({ ...settingsQuery({ ...scene.settings, ...patch }), t: String(DURATION) }, push ? "push" : "replace");
  }

  function changeInk(value: Ink, now: number) {
    const next = applyPlayback({ type: "pause" }, now);
    updateQuery({ ink: value, t: next.time.toFixed(3) });
  }

  function togglePlayback() {
    setNotice("");
    const next = applyPlayback({ type: playing ? "pause" : "play" }, performance.now());
    if (!next.playing) updateQuery({ t: next.time.toFixed(3) });
    else if (sound) {
      void audioRef.current?.enable().catch(() => {
        setSound(false);
        setNotice("Sound could not resume. Try enabling it again.");
      });
    }
  }

  async function toggleSound() {
    if (sound) {
      audioRef.current?.mute();
      setSound(false);
      return;
    }
    try {
      audioRef.current ??= new PendulumSound();
      await audioRef.current.enable();
      const next = transitionPlayback(current, { type: "tick" }, performance.now());
      audioRef.current.update(scene.settings, next.time, next.playing);
      setSound(true);
      setNotice("");
    } catch {
      setNotice("Sound is unavailable. Try enabling it again.");
    }
  }

  async function toggleExpanded() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen();
      setExpanded(false);
    } else {
      setExpanded(true);
      try { await rootRef.current?.requestFullscreen(); }
      catch { /* The expanded layout remains available when fullscreen is unsupported. */ }
    }
  }

  async function save(format: "svg" | "png") {
    setSaving(true);
    setNotice("");
    const capturedTime = transitionPlayback(current, { type: "tick" }, performance.now()).time;
    const captured = { ...scene, time: capturedTime };
    try {
      const blob = format === "svg"
        ? new Blob([svgDocument(captured, trace)], { type: "image/svg+xml;charset=utf-8" })
        : await pngBlob(captured, trace);
      download(blob, `harmonograph-${study?.id ?? "custom"}-${capturedTime.toFixed(1)}s.${format}`);
      setNotice(`${format.toUpperCase()} saved at ${capturedTime.toFixed(1)} seconds.`);
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : "Could not save this print. Try again.");
    } finally { setSaving(false); }
  }

  async function share() {
    const next = applyPlayback({ type: "pause" }, performance.now());
    updateQuery({ ...settingsQuery(scene.settings), ink: scene.ink, t: next.time.toFixed(3) });
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Link copied with this ink, tuning, and moment.");
    } catch { setNotice("Copy the address bar to share this moment."); }
  }

  return (
    <div ref={rootRef} role={expanded ? "dialog" : undefined} aria-modal={expanded ? true : undefined} aria-label={expanded ? "Harmonograph full view" : undefined} className={`${styles["root"]} ${expanded ? styles["expanded"] : ""}`}>
      <div className={styles["workspace"]}>
        <section className={styles["stage"]} aria-label="Harmonograph drawing">
          <div className={styles["paper"]}>
            <div className={styles["paperHeading"]}>
              <span>{study?.name ?? "Custom study"}</span><span>{ink.label}</span>
            </div>
            <canvas ref={canvasRef} className={styles["art"]} width="800" height="800" role="img"
              aria-label={`${study?.name ?? "Custom"} harmonograph in ${ink.label.toLowerCase()} ink, ${Math.round(time / DURATION * 100)} percent complete.`} />
            <canvas ref={transitionRef} className={styles["transitionOverlay"]} aria-hidden="true" />
            <svg className={styles["penOverlay"]} viewBox="0 0 800 800" aria-hidden="true">
              <line ref={tailRef} strokeWidth=".85" />
              <g ref={penRef}>
                <circle r="8" fill="#fffdf5" stroke="currentColor" strokeWidth="1.5" />
                <circle r="2.5" fill="currentColor" />
              </g>
            </svg>
            <div className={styles["paperFooter"]}><span>{x} : {y}</span><span>{turn.toFixed(3)} rotation · {decay.toFixed(3)} damping</span></div>
            <p ref={errorRef} hidden className={styles["drawingError"]} role="alert" />
          </div>
        </section>

        <div className={styles["studyRail"]} role="group" aria-label="Choose a study">
          {studies.map((item, index) => (
            <button key={item.id} className={styles["study"]} aria-pressed={study?.id === item.id}
              onClick={() => changeSettings(item.settings, true)}>
              <svg viewBox="0 0 800 800" aria-hidden="true"><path d={previews[index]} fill="none" stroke="currentColor" strokeWidth="5" /></svg>
              <span>{item.name}</span>
            </button>
          ))}
        </div>

        <section className={styles["transport"]} aria-label="Drawing controls">
          <div className={styles["transportTop"]}>
            <button className={styles["play"]} onClick={togglePlayback}
              aria-label={playing ? "Pause drawing" : time >= DURATION ? "Draw again" : "Play drawing"}>
              <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>{playing ? "Pause" : time >= DURATION ? "Draw again" : "Play"}
            </button>
            <div className={styles["speed"]} role="group" aria-label="Playback speed">
              {playbackSpeeds.map((value) => <button key={value} aria-pressed={speed === value}
                onClick={() => applyPlayback({ type: "speed", speed: value }, performance.now())}>{value}×</button>)}
            </div>
            <output className={styles["clock"]} aria-live="off">{time.toFixed(1)}<span> / 120 s</span></output>
            <div className={styles["tools"]}>
              <button aria-pressed={sound} onClick={() => { void toggleSound(); }}>{sound ? "Sound on" : "Sound off"}</button>
              <button ref={tuneRef} aria-expanded={panel === "tune"} aria-controls="harmonograph-panel" onClick={() => setPanel(panel === "tune" ? null : "tune")}>Tune</button>
              <button ref={saveRef} aria-expanded={panel === "save"} aria-controls="harmonograph-panel" onClick={() => setPanel(panel === "save" ? null : "save")}>Save / share</button>
              <button aria-pressed={expanded} onClick={() => { void toggleExpanded(); }}>{expanded ? "Exit view" : "Full view"}</button>
            </div>
          </div>
          <label className={styles["timeline"]}>
            <span className={styles["srOnly"]}>Drawing time</span>
            <input type="range" min="0" max={DURATION} step="0.1" value={time}
              onChange={(event) => {
                const value = Number(event.target.value);
                applyPlayback({ type: "scrub", time: value }, performance.now());
                updateQuery({ t: value.toFixed(1) });
              }} aria-valuetext={`${time.toFixed(1)} of 120 seconds`} />
          </label>
          <p className={styles["notice"]} role="status">{notice || (playing ? "Drawing" : time >= DURATION ? "Complete · draw again or tune a study" : "Paused · scrub to explore")}</p>
        </section>
      </div>

      {panel && <aside ref={panelRef} id="harmonograph-panel" className={styles["panel"]} tabIndex={-1} aria-label={panel === "tune" ? "Tune the harmonograph" : "Save and share"}>
        <div className={styles["sectionHeading"]}><h2>{panel === "tune" ? "Tune" : "Save this moment"}</h2>
          <button onClick={() => { setPanel(null); (panel === "tune" ? tuneRef : saveRef).current?.focus(); }} aria-label="Close panel">×</button></div>
        {panel === "save" ? <>
          <p>Exports capture the current drawing on warm paper.</p>
          <div className={styles["exportActions"]}>
            <button disabled={saving} onClick={() => { void save("svg"); }}>Save SVG</button>
            <button disabled={saving} onClick={() => { void save("png"); }}>Save PNG</button>
            <button onClick={() => { void share(); }}>Copy study link</button>
          </div>
          <p className={styles["panelNotice"]} role="status">{saving ? "Preparing print…" : notice}</p>
        </> : <>
          <div className={styles["inkChoice"]} role="group" aria-label="Ink">
            {inks.map((item) => <button key={item.id} aria-label={`${item.label} ink`} aria-pressed={scene.ink === item.id}
              style={{ "--swatch": item.color } as CSSProperties} onClick={() => changeInk(item.id, performance.now())}>
              <span className={item.id === "prism" ? styles["prism"] : ""} />
            </button>)}<span>{ink.label}</span>
          </div>
          <label className={styles["adjustment"]}>Adjust
            <select value={adjustment} onChange={(event) => {
              const value = event.target.value;
              if (value === "ratio" || value === "turn" || value === "decay" || value === "phase") setAdjustment(value);
            }}>
              <option value="turn">Table rotation</option><option value="ratio">Frequency ratio</option>
              <option value="decay">Damping</option><option value="phase">Starting phase</option>
            </select>
          </label>
          {adjustment === "ratio" && <div className={styles["ratio"]}>
            {(["x", "y"] as const).map((axis) => <label key={axis}><span>{axis === "x" ? "Across frequency" : "Along frequency"}</span>
              <select value={scene.settings[axis]} onChange={(event) => changeSettings({ [axis]: Number(event.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map((value) => <option key={value}>{value}</option>)}
              </select></label>)}
          </div>}
          {([
            { key: "turn", label: "Table rotation", min: -0.15, max: 0.15, step: 0.001 },
            { key: "decay", label: "Damping", min: 0, max: 0.025, step: 0.001 },
            { key: "phase", label: "Starting phase", min: 0, max: 180, step: 1 },
          ] as const).filter((control) => control.key === adjustment).map((control) => <label key={control.key} className={styles["control"]}>
            <span>{control.label}<output htmlFor={`harmonograph-${control.key}`} aria-live="off">{control.key === "phase" ? `${phase}°` : scene.settings[control.key].toFixed(3)}</output></span>
            <input id={`harmonograph-${control.key}`} aria-label={control.label} type="range" min={control.min} max={control.max} step={control.step} value={scene.settings[control.key]}
              onChange={(event) => changeSettings({ [control.key]: Number(event.target.value) })} />
          </label>)}
          <button className={styles["reset"]} onClick={() => changeSettings((study ?? studies[0]!).settings, true)}>Reset tuning</button>
          <details className={styles["instrumentDetails"]}><summary>Instrument</summary><Instrument settings={scene.settings} time={current.time} diagramRef={instrumentRef} /></details>
        </>}
      </aside>}
    </div>
  );
}

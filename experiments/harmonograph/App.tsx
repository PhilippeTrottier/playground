import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { updateQuery, useQueryString } from "../../src/shared/query-state.ts";
import {
  activeStudy,
  createTrace,
  DURATION,
  inks,
  pathAt,
  positionAt,
  readScene,
  settingsQuery,
  studies,
  svgDocument,
} from "./core.ts";
import type { Settings } from "./core.ts";
import { download, pngBlob } from "./export.ts";
import {
  createPlayback,
  playbackForQuery,
  playbackSpeeds,
  transitionPlayback,
} from "./playback.ts";
import type { PlaybackAction } from "./playback.ts";
import styles from "./styles.module.css";

const previews = studies.map((study) => createTrace(study.settings, 0.08).path);

function Instrument({ settings, time }: { settings: Settings; time: number }) {
  const point = positionAt(settings, time);
  const rotation = (point.angle * 180) / Math.PI;
  return (
    <div className={styles["mechanism"]}>
      <div className={styles["sectionHeading"]}>
        <h2>The instrument</h2>
        <span>THREE SIMPLE MOTIONS</span>
      </div>
      <svg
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
          <line x1="48" y1="18" x2={48 + point.across * 29} y2="65" />
          <line x1="144" y1="18" x2={144 + point.along * 29} y2="65" />
          <circle cx="48" cy="18" r="3" />
          <circle cx="144" cy="18" r="3" />
          <circle cx="244" cy="51" r="36" opacity=".35" />
          <g transform={`rotate(${rotation} 244 51)`}>
            <rect x="220" y="27" width="48" height="48" rx="1" />
            <path d="M244 15V25M244 77V87M208 51H218M270 51H280" />
            <path d="M244 51L244 27" opacity=".4" />
          </g>
          <circle cx="244" cy="51" r="3" />
        </g>
        <g fill="#e7b277">
          <circle cx={48 + point.across * 29} cy="65" r="6" />
          <circle cx={144 + point.along * 29} cy="65" r="6" />
          <circle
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
      <p>Two swings. A turning sheet. One continuous line.</p>
    </div>
  );
}

export function App() {
  const search = useQueryString();
  const scene = useMemo(() => readScene(search), [search]);
  const { x, y, turn, decay, phase } = scene.settings;
  const trace = useMemo(
    () => createTrace({ x, y, turn, decay, phase }),
    [x, y, turn, decay, phase],
  );
  const [playback, setPlayback] = useState(() =>
    createPlayback(search, scene.time),
  );
  const current = useMemo(
    () => playbackForQuery(playback, search, scene.time),
    [playback, search, scene.time],
  );
  const [frame, setFrame] = useState({ source: search, time: scene.time });
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const time = frame.source === search ? frame.time : scene.time;
  const { playing, speed } = current;
  const study = activeStudy(scene.settings);
  const ink = inks.find((item) => item.id === scene.ink) ?? inks[0];
  const pen = positionAt(
    scene.settings,
    Math.floor(time / trace.step) * trace.step,
  );

  useEffect(() => {
    const restore = () => {
      const source = window.location.search;
      const time = readScene(source).time;
      setPlayback((previous) =>
        transitionPlayback(previous, { type: "restore", source, time }, 0),
      );
      setFrame({ source, time });
      setNotice("");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    if (!current.playing) return;
    let animation = 0;
    let lastFrame = 0;
    const tick = (now: number) => {
      const next = transitionPlayback(current, { type: "tick" }, now);
      if (now - lastFrame >= 32 || !next.playing) {
        setFrame({ source: current.source, time: next.time });
        lastFrame = now;
      }
      if (!next.playing) {
        setPlayback(next);
        updateQuery({ t: String(DURATION) });
      } else {
        animation = window.requestAnimationFrame(tick);
      }
    };
    const hide = () => {
      if (document.hidden) {
        const next = transitionPlayback(
          current,
          { type: "hidden" },
          performance.now(),
        );
        setPlayback(next);
        setFrame({ source: next.source, time: next.time });
        updateQuery({ t: next.time.toFixed(3) });
      }
    };
    animation = window.requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.cancelAnimationFrame(animation);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [current]);

  function applyPlayback(action: PlaybackAction, now: number) {
    const next = transitionPlayback(current, action, now);
    setPlayback(next);
    setFrame({ source: next.source, time: next.time });
    return next;
  }

  function changeSettings(patch: Partial<Settings>, push = false) {
    setNotice("");
    applyPlayback({ type: "settings" }, 0);
    updateQuery(
      {
        ...settingsQuery({ ...scene.settings, ...patch }),
        t: String(DURATION),
      },
      push ? "push" : "replace",
    );
  }

  function scrub(value: number) {
    applyPlayback({ type: "scrub", time: value }, 0);
    updateQuery({ t: value.toFixed(1) });
  }

  function togglePlayback() {
    setNotice("");
    const next = applyPlayback(
      { type: playing ? "pause" : "play" },
      performance.now(),
    );
    if (!next.playing) updateQuery({ t: next.time.toFixed(3) });
  }

  async function save(format: "svg" | "png") {
    setSaving(true);
    setNotice("");
    const captured = { ...scene, time };
    try {
      const blob =
        format === "svg"
          ? new Blob([svgDocument(captured, trace)], {
              type: "image/svg+xml;charset=utf-8",
            })
          : await pngBlob(captured, trace);
      download(
        blob,
        `harmonograph-${study?.id ?? "custom"}-${time.toFixed(1)}s.${format}`,
      );
      setNotice(
        `${format.toUpperCase()} print saved at ${time.toFixed(1)} seconds.`,
      );
    } catch (failure) {
      setNotice(
        failure instanceof Error
          ? failure.message
          : "Could not save this print. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function share() {
    const next = applyPlayback({ type: "pause" }, performance.now());
    updateQuery({
      ...settingsQuery(scene.settings),
      ink: scene.ink,
      t: next.time.toFixed(3),
    });
    try {
      await navigator.clipboard.writeText(window.location.href);
      setNotice("Study paused. Link copied with this ink, tuning, and moment.");
    } catch {
      setNotice("Study paused. Copy the address bar to share this moment.");
    }
  }

  return (
    <div className={styles["root"]}>
      <header className={styles["header"]}>
        <div>
          <p className={styles["eyebrow"]}>
            THE DRAWING INSTRUMENT <span>—</span> No. 04
          </p>
          <h1>
            Harmonograph<span>.</span>
          </h1>
          <p className={styles["intro"]}>
            A little clockwork. A thousand quiet lines.
          </p>
        </div>
        <div className={styles["headerNote"]}>
          <span className={styles["seal"]}>∞</span>
          <p>
            Simple motions.
            <br />
            Extraordinary patterns.
          </p>
        </div>
      </header>

      <div className={styles["workspace"]}>
        <section
          className={styles["drawing"]}
          aria-label="Drawing and playback"
        >
          <div className={styles["paper"]}>
            <div className={styles["paperHeading"]}>
              <span>
                {study ? `0${studies.indexOf(study) + 1}` : "✳"} /{" "}
                {study?.name ?? "Custom study"}
              </span>
              <span>A STUDY IN MOTION</span>
            </div>
            <svg
              className={styles["art"]}
              viewBox="0 0 800 800"
              role="img"
              aria-label={`${study?.name ?? "Custom"} harmonograph drawing in ${ink.label.toLowerCase()} ink, ${Math.round((time / DURATION) * 100)} percent complete.`}
            >
              <defs>
                <pattern
                  id="harmonograph-grid"
                  width="40"
                  height="40"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M40 0H0V40"
                    fill="none"
                    stroke="#c8c1ad"
                    strokeWidth=".6"
                  />
                </pattern>
              </defs>
              <rect
                x="40"
                y="40"
                width="720"
                height="720"
                fill="url(#harmonograph-grid)"
                opacity=".18"
              />
              <path
                d="M400 384V416M384 400H416"
                stroke="#bbb49f"
                strokeWidth=".8"
              />
              <path
                className={styles["inkLine"]}
                d={pathAt(trace, time)}
                fill="none"
                stroke={ink.color}
                strokeWidth=".85"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {time < DURATION && (
                <g>
                  <circle
                    cx={pen.x}
                    cy={pen.y}
                    r="7"
                    fill="#fffdf5"
                    stroke={ink.color}
                    strokeWidth="1.5"
                  />
                  <circle cx={pen.x} cy={pen.y} r="2" fill={ink.color} />
                </g>
              )}
            </svg>
            <div className={styles["paperFooter"]}>
              <span>
                {x} : {y} <i>frequency ratio</i>
              </span>
              <span>
                {ink.label} ink <i>on warm paper</i>
              </span>
            </div>
          </div>
          <div className={styles["transport"]}>
            <div className={styles["transportTop"]}>
              <button
                className={styles["play"]}
                onClick={togglePlayback}
                aria-label={
                  playing
                    ? "Pause drawing"
                    : time >= DURATION
                      ? "Draw again"
                      : "Play drawing"
                }
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  {playing ? (
                    <path d="M5 4h3v12H5zm7 0h3v12h-3z" />
                  ) : (
                    <path d="m6 3 11 7-11 7z" />
                  )}
                </svg>
                {playing ? "Pause" : time >= DURATION ? "Draw again" : "Play"}
              </button>
              <div className={styles["speed"]} aria-label="Playback speed">
                {playbackSpeeds.map((value) => (
                  <button
                    key={value}
                    aria-pressed={speed === value}
                    onClick={() => {
                      applyPlayback(
                        { type: "speed", speed: value },
                        performance.now(),
                      );
                    }}
                  >
                    {value}×
                  </button>
                ))}
              </div>
              <output className={styles["clock"]} aria-live="off">
                {time.toFixed(1).padStart(5, "0")}
                <span> / 120 s</span>
              </output>
            </div>
            <label className={styles["timeline"]}>
              <span className={styles["srOnly"]}>Drawing time</span>
              <input
                type="range"
                min="0"
                max={DURATION}
                step="0.1"
                value={time}
                onChange={(event) => scrub(Number(event.target.value))}
                aria-valuetext={`${time.toFixed(1)} of 120 seconds`}
              />
            </label>
            <div className={styles["timelineLabels"]}>
              <span>FIRST MARK</span>
              <span>
                {playing
                  ? "THE PEN IS MOVING"
                  : time >= DURATION
                    ? "STUDY COMPLETE · DRAW IT AGAIN"
                    : "PAUSED · SCRUB TO EXPLORE"}
              </span>
              <span>FINISHED</span>
            </div>
          </div>
        </section>

        <aside className={styles["desk"]} aria-label="Tune the harmonograph">
          <section className={styles["studies"]}>
            <div className={styles["sectionHeading"]}>
              <h2>Choose a study</h2>
              <span>01—04</span>
            </div>
            <div className={styles["studyGrid"]}>
              {studies.map((item, index) => (
                <button
                  className={styles["study"]}
                  key={item.id}
                  aria-pressed={study?.id === item.id}
                  title={item.note}
                  onClick={() => changeSettings(item.settings, true)}
                >
                  <svg viewBox="0 0 800 800" aria-hidden="true">
                    <path
                      d={previews[index]}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                  </svg>
                  <span>
                    <small>0{index + 1}</small>
                    {item.name}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className={styles["tuning"]}>
            <div className={styles["sectionHeading"]}>
              <h2>Fine-tune</h2>
              <button
                className={styles["reset"]}
                onClick={() =>
                  changeSettings((study ?? studies[0]!).settings, true)
                }
              >
                Reset
              </button>
            </div>
            <div className={styles["ratio"]}>
              <label>
                <span>ACROSS</span>
                <select
                  aria-label="Across frequency"
                  value={x}
                  onChange={(event) =>
                    changeSettings({ x: Number(event.target.value) })
                  }
                >
                  {[1, 2, 3, 4, 5, 6].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <span className={styles["ratioColon"]}>:</span>
              <label>
                <span>ALONG</span>
                <select
                  aria-label="Along frequency"
                  value={y}
                  onChange={(event) =>
                    changeSettings({ y: Number(event.target.value) })
                  }
                >
                  {[1, 2, 3, 4, 5, 6].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                The rhythm
                <br />
                of the two swings.
              </p>
            </div>
            <div className={styles["control"]}>
              <span>
                <label htmlFor="harmonograph-turn">Table rotation</label>
                <output htmlFor="harmonograph-turn" aria-live="off">
                  {turn.toFixed(3)}
                </output>
              </span>
              <input
                id="harmonograph-turn"
                type="range"
                min="-0.15"
                max="0.15"
                step="0.001"
                value={turn}
                onChange={(event) =>
                  changeSettings({ turn: Number(event.target.value) })
                }
              />
              <span className={styles["rangeEnds"]}>
                <span>ANTICLOCKWISE</span>
                <span>CLOCKWISE</span>
              </span>
            </div>
            <div className={styles["control"]}>
              <span>
                <label htmlFor="harmonograph-decay">Damping</label>
                <output htmlFor="harmonograph-decay" aria-live="off">
                  {decay.toFixed(3)}
                </output>
              </span>
              <input
                id="harmonograph-decay"
                type="range"
                min="0"
                max="0.025"
                step="0.001"
                value={decay}
                onChange={(event) =>
                  changeSettings({ decay: Number(event.target.value) })
                }
              />
              <span className={styles["rangeEnds"]}>
                <span>KEEP SWINGING</span>
                <span>SETTLE INWARD</span>
              </span>
            </div>
            <div className={styles["control"]}>
              <span>
                <label htmlFor="harmonograph-phase">Starting phase</label>
                <output htmlFor="harmonograph-phase" aria-live="off">
                  {phase}°
                </output>
              </span>
              <input
                id="harmonograph-phase"
                type="range"
                min="0"
                max="180"
                step="1"
                value={phase}
                onChange={(event) =>
                  changeSettings({ phase: Number(event.target.value) })
                }
              />
            </div>
            <div className={styles["inkChoice"]}>
              <span>INK</span>
              <div>
                {inks.map((item) => (
                  <button
                    key={item.id}
                    aria-label={`${item.label} ink`}
                    aria-pressed={scene.ink === item.id}
                    style={{ "--ink": item.color } as CSSProperties}
                    onClick={() => {
                      const next = applyPlayback(
                        { type: "pause" },
                        performance.now(),
                      );
                      updateQuery({ ink: item.id, t: next.time.toFixed(3) });
                    }}
                  >
                    <span />
                  </button>
                ))}
              </div>
              <small>{ink.label}</small>
            </div>
          </section>
          <Instrument settings={scene.settings} time={time} />
        </aside>
      </div>

      <footer className={styles["footer"]}>
        <div>
          <p className={styles["footerTitle"]}>
            Keep a little piece of the motion.
          </p>
          <p>
            Save the current drawing as a print, or send someone the instrument.
          </p>
        </div>
        <div className={styles["exportActions"]}>
          <button
            onClick={() => {
              void share();
            }}
          >
            Copy study link <span aria-hidden="true">↗</span>
          </button>
          <button
            disabled={saving}
            onClick={() => {
              void save("svg");
            }}
          >
            Save SVG
          </button>
          <button
            disabled={saving}
            onClick={() => {
              void save("png");
            }}
          >
            Save PNG <span aria-hidden="true">↓</span>
          </button>
        </div>
        <p className={styles["notice"]} role="status">
          {notice ||
            (saving
              ? "Preparing your print…"
              : "Made of mathematics. Drawn entirely on your device.")}
        </p>
      </footer>
    </div>
  );
}

export const DURATION = 120;
export const SAMPLE_STEP = 0.015;
export const PAPER_SIZE = 800;
export const CENTER = PAPER_SIZE / 2;
export const RADIUS = 246;

export interface Settings {
  x: number;
  y: number;
  turn: number;
  decay: number;
  phase: number;
}

export const inks = [
  { id: "copper", label: "Copper", color: "#a7472f" },
  { id: "blue", label: "Prussian blue", color: "#214e68" },
  { id: "green", label: "Forest", color: "#35614d" },
  { id: "plum", label: "Plum", color: "#70425f" },
  { id: "prism", label: "Prism", color: "#a62e93" },
] as const;
export type Ink = (typeof inks)[number]["id"];

export const studies: {
  id: string;
  name: string;
  note: string;
  settings: Settings;
}[] = [
  {
    id: "rosette",
    name: "Rosette",
    note: "A slow, opening flower",
    settings: { x: 3, y: 3, turn: 0.055, decay: 0.003, phase: 45 },
  },
  {
    id: "ribbon",
    name: "Ribbon",
    note: "Folded silk in orbit",
    settings: { x: 3, y: 2, turn: 0.008, decay: 0.002, phase: 0 },
  },
  {
    id: "lattice",
    name: "Lattice",
    note: "A finely woven knot",
    settings: { x: 4, y: 3, turn: 0.012, decay: 0.004, phase: 90 },
  },
  {
    id: "shell",
    name: "Shell",
    note: "An inward-turning spiral",
    settings: { x: 2, y: 2, turn: 0.12, decay: 0.018, phase: 38 },
  },
];

export const defaults: Settings = { ...studies[0]!.settings };
export interface Scene {
  settings: Settings;
  ink: Ink;
  time: number;
}

function numberIn(
  params: URLSearchParams,
  key: string,
  fallback: number,
  min: number,
  max: number,
  step: number,
): number {
  const value = params.get(key);
  if (value === null || value.trim() === "") return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  const bounded = Math.min(max, Math.max(min, number));
  return Number((Math.round(bounded / step) * step).toFixed(3));
}

export function readScene(search: string): Scene {
  const params = new URLSearchParams(search);
  return {
    settings: {
      x: numberIn(params, "x", defaults.x, 1, 6, 1),
      y: numberIn(params, "y", defaults.y, 1, 6, 1),
      turn: numberIn(params, "turn", defaults.turn, -0.15, 0.15, 0.001),
      decay: numberIn(params, "decay", defaults.decay, 0, 0.025, 0.001),
      phase: numberIn(params, "phase", defaults.phase, 0, 180, 1),
    },
    ink: inks.find((ink) => ink.id === params.get("ink"))?.id ?? "prism",
    time: numberIn(params, "t", DURATION, 0, DURATION, 0.001),
  };
}

export function settingsQuery(settings: Settings): Record<string, string> {
  return Object.fromEntries(
    Object.entries(settings).map(([key, value]) => [key, String(value)]),
  );
}

export function boundedTime(time: number): number {
  return Number.isFinite(time) ? Math.min(DURATION, Math.max(0, time)) : 0;
}

export function advanceTime(
  time: number,
  elapsed: number,
  speed: number,
): number {
  if (!Number.isFinite(elapsed) || !Number.isFinite(speed))
    return boundedTime(time);
  return boundedTime(time + Math.max(0, elapsed) * Math.max(0, speed));
}

export interface Position {
  x: number;
  y: number;
  across: number;
  along: number;
  angle: number;
  amplitude: number;
}

/** Two damped pendulums draw against a slowly rotating sheet. Frequencies are radians/second. */
export function positionAt(settings: Settings, time: number): Position {
  const t = boundedTime(time);
  const amplitude = Math.exp(-settings.decay * t);
  const across =
    Math.sin(settings.x * t + (settings.phase * Math.PI) / 180) * amplitude;
  const along = Math.sin(settings.y * t) * amplitude;
  const angle = settings.turn * t;
  return {
    x: CENTER + RADIUS * (across * Math.cos(angle) - along * Math.sin(angle)),
    y: CENTER + RADIUS * (across * Math.sin(angle) + along * Math.cos(angle)),
    across,
    along,
    angle,
    amplitude,
  };
}

export interface Trace {
  path: string;
  ends: number[];
  points: { x: number; y: number }[];
  step: number;
}

export function createTrace(settings: Settings, step = SAMPLE_STEP): Trace {
  if (!Number.isFinite(step) || step < 0.005 || step > 1)
    throw new Error("Invalid sampling step.");
  const count = Math.ceil(DURATION / step);
  let path = "";
  const ends: number[] = [];
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= count; i++) {
    const point = positionAt(settings, Math.min(DURATION, i * step));
    path += `${i === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    ends.push(path.length);
    points.push({ x: point.x, y: point.y });
  }
  return { path, ends, points, step };
}

export function traceIndex(trace: Trace, time: number): number {
  if (boundedTime(time) === DURATION) return trace.ends.length - 1;
  return Math.min(
    trace.ends.length - 1,
    Math.floor(boundedTime(time) / trace.step + 1e-8),
  );
}

export function pathAt(trace: Trace, time: number): string {
  return trace.path.slice(0, trace.ends[traceIndex(trace, time)]);
}

export function activeStudy(
  settings: Settings,
): (typeof studies)[number] | undefined {
  return studies.find((study) =>
    Object.entries(study.settings).every(
      ([key, value]) => settings[key as keyof Settings] === value,
    ),
  );
}

const prismColors = Array.from({ length: DURATION + 1 }, (_, second) => {
  const hue = ((195 + second * 2.6) % 360) / 60;
  const chroma = 0.544;
  const secondary = chroma * (1 - Math.abs(hue % 2 - 1));
  const channels = [
    [chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary],
    [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary],
  ][Math.floor(hue)]!;
  return `#${channels.map((channel) => Math.round((channel + 0.128) * 255).toString(16).padStart(2, "0")).join("")}`;
});

/** Color follows simulated drawing time; hex colors also work in common SVG editors. */
export function inkColor(ink: Ink, time: number): string {
  return ink === "prism" ? prismColors[Math.floor(boundedTime(time))]!
    : inks.find((item) => item.id === ink)!.color;
}

export function paintedPaths(trace: Trace, time: number, ink: Ink): { path: string; color: string }[] {
  if (ink !== "prism") return [{ path: pathAt(trace, time), color: inkColor(ink, 0) }];
  const last = traceIndex(trace, time);
  const first = trace.points[0]!;
  const paths: { path: string; color: string }[] = [];
  let path = `M${first.x.toFixed(2)},${first.y.toFixed(2)}`;
  let color = inkColor(ink, trace.step);
  for (let i = 1; i <= last; i++) {
    const nextColor = inkColor(ink, i * trace.step);
    if (nextColor !== color) {
      paths.push({ path, color });
      const previous = trace.points[i - 1]!;
      path = `M${previous.x.toFixed(2)},${previous.y.toFixed(2)}`;
      color = nextColor;
    }
    const point = trace.points[i]!;
    path += `L${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  }
  paths.push({ path, color });
  return paths;
}

export function svgDocument(scene: Scene, trace: Trace): string {
  const title = activeStudy(scene.settings)?.name ?? "Custom study";
  const caption = `${scene.settings.x}:${scene.settings.y} / turn ${scene.settings.turn.toFixed(3)} / decay ${scene.settings.decay.toFixed(3)} / phase ${scene.settings.phase}° / ${boundedTime(scene.time).toFixed(1)} s`;
  const paths = paintedPaths(trace, scene.time, scene.ink).map(({ path, color }) => `<path d="${path}" fill="none" stroke="${color}" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1800" viewBox="0 0 800 800"><title>Harmonograph — ${title}</title><rect width="800" height="800" fill="#fffdf5"/><rect x="25" y="25" width="750" height="750" fill="none" stroke="#d9d3c4"/><text x="48" y="59" fill="#3a4945" font-family="Georgia,serif" font-size="16">Harmonograph / ${title}</text>${paths}<text x="48" y="750" fill="#657169" font-family="monospace" font-size="9">${caption}</text></svg>`;
}

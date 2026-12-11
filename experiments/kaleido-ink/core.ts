export interface Point {
  x: number;
  y: number;
}

export const symmetries = [4, 6, 8, 12] as const;
export type Symmetry = (typeof symmetries)[number];
export const inks = [
  { name: 'Flamingo', color: '#ff86ae' },
  { name: 'Citron', color: '#e2ee8a' },
  { name: 'Lagoon', color: '#75e2d1' },
  { name: 'Lilac', color: '#bca7ff' },
  { name: 'Porcelain', color: '#fff0d9' },
] as const;
export type Ink = (typeof inks)[number]['color'];
export const widths = [2.5, 6] as const;
export type Width = (typeof widths)[number];
export interface Brush {
  symmetry: Symmetry;
  mirror: boolean;
  color: Ink;
  width: Width;
}
export interface Stroke extends Brush {
  points: readonly Point[];
}
export interface History {
  strokes: readonly Stroke[];
  past: readonly (readonly Stroke[])[];
  future: readonly (readonly Stroke[])[];
}
export const RADIUS = 460;
export const MAX_STROKES = 100;
export const MAX_STROKE_POINTS = 1200;
export const MAX_DRAWING_POINTS = 18_000;
const MAX_HISTORY = 60;
export const defaultBrush: Brush = {
  symmetry: 6,
  mirror: true,
  color: '#ff86ae',
  width: 2.5,
};

/** Keeps a captured pointer on the round sheet, even when dragged beyond it. */
export function constrainPoint(point: Point): Point {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return { x: 0, y: 0 };
  const length = Math.hypot(point.x, point.y);
  const factor = length > RADIUS ? RADIUS / length : 1;
  return { x: point.x * factor, y: point.y * factor };
}

export function pointFromClient(
  x: number,
  y: number,
  bounds: { left: number; top: number; width: number; height: number },
): Point {
  if (bounds.width <= 0 || bounds.height <= 0) return { x: 0, y: 0 };
  return constrainPoint({
    x: ((x - bounds.left) / bounds.width - 0.5) * 1000,
    y: ((y - bounds.top) / bounds.height - 0.5) * 1000,
  });
}

export function pointCount(strokes: readonly Stroke[]): number {
  return strokes.reduce((total, stroke) => total + stroke.points.length, 0);
}

export function strokeCapacity(strokes: readonly Stroke[]): number {
  if (strokes.length >= MAX_STROKES) return 0;
  return Math.max(0, Math.min(MAX_STROKE_POINTS, MAX_DRAWING_POINTS - pointCount(strokes)));
}

/** Distance filtering bounds path size without tying the mark to event frequency. */
export function appendPoints(stroke: Stroke, samples: readonly Point[], limit: number): Stroke {
  const points = [...stroke.points];
  for (const sample of samples) {
    if (points.length >= limit) break;
    const point = constrainPoint(sample);
    const last = points.at(-1);
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) >= 1.5) points.push(point);
  }
  return points.length === stroke.points.length ? stroke : { ...stroke, points };
}

function number(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** Quadratic joins soften a hand-drawn mark; a tap remains a round ink dot. */
export function pathData(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return '';
  const pair = (point: Point) => `${number(point.x)} ${number(point.y)}`;
  if (points.length === 1) return `M${pair(first)}l0.01 0`;
  let path = `M${pair(first)}`;
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index];
    const next = points[index + 1];
    if (point && next) {
      path += `Q${pair(point)} ${number((point.x + next.x) / 2)} ${number((point.y + next.y) / 2)}`;
    }
  }
  const last = points.at(-1);
  return last ? `${path}L${pair(last)}` : path;
}

export function copyTransforms(brush: Pick<Brush, 'symmetry' | 'mirror'>): string[] {
  return Array.from({ length: brush.symmetry }, (_, index) => {
    const rotation = `rotate(${(index * 360) / brush.symmetry})`;
    return brush.mirror ? [rotation, `${rotation} scale(1 -1)`] : [rotation];
  }).flat();
}

export function newHistory(strokes: readonly Stroke[] = []): History {
  return { strokes, past: [], future: [] };
}

export function replaceDrawing(history: History, strokes: readonly Stroke[]): History {
  return {
    strokes,
    past: [...history.past, history.strokes].slice(-MAX_HISTORY),
    future: [],
  };
}

export function commitStroke(history: History, stroke: Stroke): History {
  const capacity = strokeCapacity(history.strokes);
  if (!capacity || !stroke.points.length) return history;
  const safeStroke = { ...stroke, points: stroke.points.slice(0, capacity).map(constrainPoint) };
  return replaceDrawing(history, [...history.strokes, safeStroke]);
}

export function clearDrawing(history: History): History {
  return history.strokes.length ? replaceDrawing(history, []) : history;
}

export function undo(history: History): History {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    strokes: previous,
    past: history.past.slice(0, -1),
    future: [...history.future, history.strokes],
  };
}

export function redo(history: History): History {
  const next = history.future.at(-1);
  if (!next) return history;
  return {
    strokes: next,
    past: [...history.past, history.strokes],
    future: history.future.slice(0, -1),
  };
}

function curve(color: Ink, width: Width, makePoint: (t: number) => Point, closed = false): Stroke {
  const points = Array.from({ length: 97 }, (_, index) => constrainPoint(makePoint(index / 96)));
  if (closed && points[0]) points.push(points[0]);
  return { ...defaultBrush, color, width, points };
}

/** A hand-composed invitation: every petal is made by the same marks as the user. */
export const patterns = ['Petals', 'Orbits', 'Lattice'] as const;
export type Pattern = (typeof patterns)[number];

export function starterDrawing(pattern: Pattern = 'Petals'): readonly Stroke[] {
  const polar = (radius: number, angle: number): Point => ({
    x: radius * Math.cos(angle), y: radius * Math.sin(angle),
  });
  if (pattern === 'Orbits') {
    return [
      ...[0, 1, 2, 3].map((index): Stroke => ({
        ...curve(inks[index]?.color ?? '#ff86ae', 2.5, (t) => {
          const a = t * Math.PI * 2;
          return { x: 208 + (134 + index * 23) * Math.cos(a), y: (44 + index * 22) * Math.sin(a) };
        }, true), symmetry: 4, mirror: false,
      })),
      { ...defaultBrush, symmetry: 8, color: '#e2ee8a', width: 6, points: [polar(420, Math.PI / 8)] },
      curve('#fff0d9', 2.5, (t) => polar(79 + 13 * Math.sin(t * Math.PI), t * Math.PI / 3)),
    ];
  }
  if (pattern === 'Lattice') {
    return [
      ...[0, 1, 2, 3].map((index): Stroke => ({
        ...curve(inks[index]?.color ?? '#ff86ae', 2.5, (t) => {
          const r = 65 + t * 350;
          return polar(r, .03 + index * .04 + .24 * Math.sin(t * Math.PI * 2));
        }), symmetry: 8, mirror: true,
      })),
      { ...defaultBrush, symmetry: 8, color: '#fff0d9', width: 6, points: [polar(430, Math.PI / 8)] },
      { ...defaultBrush, symmetry: 8, color: '#e2ee8a', width: 6, points: [polar(145, 0)] },
    ];
  }
  return [
    curve('#bca7ff', 2.5, (t) => polar(414 + 12 * Math.sin(t * Math.PI), (t - 0.5) * Math.PI / 3)),
    curve('#ff86ae', 2.5, (t) => {
      const angle = t * Math.PI * 2;
      return polar(258 + 132 * Math.cos(angle), 0.13 + 0.13 * Math.sin(angle));
    }, true),
    curve('#75e2d1', 2.5, (t) => {
      const angle = t * Math.PI * 2;
      return polar(227 + 102 * Math.cos(angle), 0.18 + 0.125 * Math.sin(angle));
    }, true),
    curve('#bca7ff', 2.5, (t) => polar(135 + t * 236, 0.04 + 0.2 * Math.sin(t * Math.PI))),
    curve('#e2ee8a', 2.5, (t) => {
      const angle = t * Math.PI * 2;
      return polar(69 + 45 * Math.cos(angle), 0.23 * Math.sin(angle));
    }, true),
    curve('#ff86ae', 2.5, (t) => polar(139 + 8 * Math.cos(t * Math.PI * 2), (t - 0.5) * Math.PI / 3)),
    { ...defaultBrush, color: '#e2ee8a', width: 6, points: [polar(399, Math.PI / 6)] },
    { ...defaultBrush, color: '#fff0d9', width: 6, points: [polar(346, 0)] },
    { ...defaultBrush, color: '#75e2d1', width: 6, points: [polar(185, Math.PI / 6)] },
  ];
}

export const paperDefinitions = '<radialGradient id="paper"><stop stop-color="#28213f"/><stop offset="1" stop-color="#19172c"/></radialGradient><clipPath id="sheet"><circle r="460"/></clipPath>';

/** Only generated numeric geometry and fixed ink values enter this standalone SVG. */
export function svgDocument(strokes: readonly Stroke[]): string {
  const paths = strokes.map((stroke, index) => `<path id="s${index}" d="${pathData(stroke.points)}"/>`).join('');
  const marks = strokes.map((stroke, index) => copyTransforms(stroke).map((transform) =>
    `<g transform="${transform}" stroke="${stroke.color}" fill="none" stroke-linecap="round" stroke-linejoin="round"><use href="#s${index}" stroke-width="${stroke.width + 7}" opacity=".07"/><use href="#s${index}" stroke-width="${stroke.width}" opacity=".95"/></g>`,
  ).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000" viewBox="-500 -500 1000 1000"><title>Kaleido ink drawing</title><defs>${paperDefinitions}${paths}</defs><rect x="-500" y="-500" width="1000" height="1000" fill="#19172c"/><circle r="460" fill="url(#paper)" stroke="#4d4263" stroke-width="1"/><g clip-path="url(#sheet)">${marks}</g></svg>`;
}

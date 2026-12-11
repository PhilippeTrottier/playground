import { describe, expect, it } from 'vitest';
import {
  appendPoints, clearDrawing, commitStroke, constrainPoint, copyTransforms,
  defaultBrush, inks, MAX_DRAWING_POINTS, MAX_STROKE_POINTS, MAX_STROKES,
  newHistory, pathData, patterns, pointCount, pointFromClient, RADIUS, redo, replaceDrawing,
  starterDrawing, strokeCapacity, svgDocument, symmetries, undo,
} from './core.ts';
import type { History, Stroke } from './core.ts';

const tap: Stroke = { ...defaultBrush, points: [{ x: 180, y: 50 }] };
const line: Stroke = { ...defaultBrush, points: [{ x: 0, y: 0 }, { x: 100, y: 40 }, { x: 200, y: 0 }] };

describe('drawing geometry', () => {
  it('maps pointer coordinates to the artwork independently of display size', () => {
    expect(pointFromClient(250, 270, { left: 50, top: 70, width: 400, height: 400 })).toEqual({ x: 0, y: 0 });
    expect(pointFromClient(150, 170, { left: 50, top: 70, width: 400, height: 400 })).toEqual({ x: -250, y: -250 });
    expect(pointFromClient(50, 50, { left: 0, top: 0, width: 100, height: 100 })).toEqual({ x: 0, y: 0 });
    expect(pointFromClient(0, 0, { left: 0, top: 0, width: 0, height: 100 })).toEqual({ x: 0, y: 0 });
  });

  it('keeps captured pointers on the sheet without changing their direction', () => {
    expect(constrainPoint({ x: 920, y: 0 })).toEqual({ x: RADIUS, y: 0 });
    const diagonal = constrainPoint({ x: -1000, y: 1000 });
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(RADIUS);
    expect(diagonal.x).toBeCloseTo(-diagonal.y);
    expect(constrainPoint({ x: Infinity, y: NaN })).toEqual({ x: 0, y: 0 });
  });

  it('makes a full turn of evenly spaced rotations, with optional reflection', () => {
    for (const symmetry of symmetries) {
      const rotations = copyTransforms({ symmetry, mirror: false });
      const mirrored = copyTransforms({ symmetry, mirror: true });
      expect(rotations).toHaveLength(symmetry);
      expect(mirrored).toHaveLength(symmetry * 2);
      expect(new Set(mirrored).size).toBe(mirrored.length);
      // Parse the actual SVG transforms, then check their geometry on an off-axis mark.
      for (const [index, transform] of mirrored.entries()) {
        const angle = Number(/rotate\(([^)]+)\)/.exec(transform)?.[1]) * Math.PI / 180;
        const reflected = transform.includes('scale(1 -1)');
        const y = reflected ? -30 : 30;
        const xOut = 100 * Math.cos(angle) - y * Math.sin(angle);
        const yOut = 100 * Math.sin(angle) + y * Math.cos(angle);
        expect(Math.hypot(xOut, yOut)).toBeCloseTo(Math.hypot(100, 30));
        expect(angle).toBeCloseTo(Math.floor(index / 2) * Math.PI * 2 / symmetry);
        expect(reflected).toBe(index % 2 === 1);
      }
    }
  });

  it('filters subpixel samples, retains taps, and bounds a long coalesced batch', () => {
    expect(appendPoints(tap, [{ x: 180.1, y: 50.1 }], 20)).toBe(tap);
    const extended = appendPoints(tap, [{ x: 184, y: 50 }, { x: 188, y: 50 }, { x: 192, y: 50 }], 3);
    expect(extended.points).toEqual([{ x: 180, y: 50 }, { x: 184, y: 50 }, { x: 188, y: 50 }]);
    expect(tap.points).toHaveLength(1);
  });

  it('emits a rounded tap and smooth, finite paths including the final point', () => {
    expect(pathData([])).toBe('');
    expect(pathData(tap.points)).toBe('M180 50l0.01 0');
    expect(pathData(line.points)).toBe('M0 0Q100 40 150 20L200 0');
    expect(pathData([{ x: 1.234, y: -8.876 }, { x: 2, y: 4 }])).toBe('M1.2 -8.9L2 4');
  });
});

describe('drawing edits and limits', () => {
  it('completes draw, clear, undo, redo, and branching without mutating earlier art', () => {
    const original = newHistory(starterDrawing());
    const before = JSON.stringify(original);
    const drawn = commitStroke(original, line);
    expect(drawn.strokes).toHaveLength(10);
    const cleared = clearDrawing(drawn);
    expect(cleared.strokes).toEqual([]);
    expect(undo(cleared).strokes).toEqual(drawn.strokes);
    expect(undo(undo(cleared)).strokes).toEqual(original.strokes);
    expect(redo(undo(cleared)).strokes).toEqual([]);
    const branched = commitStroke(undo(cleared), tap);
    expect(branched.future).toEqual([]);
    expect(redo(branched)).toBe(branched);
    expect(JSON.stringify(original)).toBe(before);
  });

  it('treats empty edits and exhausted undo/redo as no-ops', () => {
    const blank = newHistory();
    expect(undo(blank)).toBe(blank);
    expect(redo(blank)).toBe(blank);
    expect(clearDrawing(blank)).toBe(blank);
    expect(commitStroke(blank, { ...line, points: [] })).toBe(blank);
    const drawing = commitStroke(blank, tap);
    expect(undo(drawing).strokes).toEqual([]);
    expect(redo(undo(drawing)).strokes).toEqual([tap]);
  });

  it('limits history while retaining the latest edits and valid redo order', () => {
    let history = newHistory();
    for (let index = 0; index < 75; index++) history = commitStroke(history, tap);
    expect(history.past).toHaveLength(60);
    let restored: History = history;
    for (let index = 0; index < 60; index++) restored = undo(restored);
    expect(restored.strokes).toHaveLength(15);
    expect(undo(restored)).toBe(restored);
    for (let index = 0; index < 60; index++) restored = redo(restored);
    expect(restored.strokes).toEqual(history.strokes);
  });

  it('bounds complete drawings by stroke count and refuses to silently discard art', () => {
    let history = newHistory();
    for (let index = 0; index < MAX_STROKES; index++) history = commitStroke(history, tap);
    expect(strokeCapacity(history.strokes)).toBe(0);
    expect(commitStroke(history, line)).toBe(history);
    expect(strokeCapacity(undo(history).strokes)).toBeGreaterThan(0);
    expect(strokeCapacity(clearDrawing(history).strokes)).toBe(MAX_STROKE_POINTS);
  });

  it('caps per-stroke and total point budgets even for oversized programmatic input', () => {
    const oversized = { ...line, points: Array.from({ length: MAX_STROKE_POINTS + 50 }, (_, x) => ({ x, y: 0 })) };
    let history = newHistory();
    history = commitStroke(history, oversized);
    expect(history.strokes[0]?.points).toHaveLength(MAX_STROKE_POINTS);
    while (strokeCapacity(history.strokes)) history = commitStroke(history, oversized);
    expect(pointCount(history.strokes)).toBe(MAX_DRAWING_POINTS);
    expect(history.strokes.length).toBeLessThan(MAX_STROKES);
    expect(commitStroke(history, tap)).toBe(history);
    expect(history.strokes.every((stroke) => stroke.points.every((point) => Math.hypot(point.x, point.y) <= RADIUS + 0.001))).toBe(true);
  });

  it('captures brush settings in each stroke instead of recoloring or reshaping old art', () => {
    const brush = { ...defaultBrush };
    const history = commitStroke(newHistory(), { ...brush, points: tap.points });
    brush.symmetry = 12;
    brush.color = '#75e2d1';
    expect(history.strokes[0]?.symmetry).toBe(6);
    expect(history.strokes[0]?.color).toBe('#ff86ae');
  });
});

describe('starter and portable print', () => {
  it('starts with a deterministic, bounded composition in the available inks', () => {
    const strokes = starterDrawing();
    expect(strokes).toHaveLength(9);
    expect(strokes).toEqual(starterDrawing());
    expect(pointCount(strokes)).toBeLessThan(1000);
    for (const stroke of strokes) {
      expect(inks.some((ink) => ink.color === stroke.color)).toBe(true);
      expect(stroke.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Math.hypot(point.x, point.y) <= RADIUS)).toBe(true);
    }
  });

  it('offers structurally different bounded starting patterns and restores replaced art through undo', () => {
    const drawings = patterns.map((pattern) => starterDrawing(pattern));
    expect(new Set(drawings.map((drawing) => svgDocument(drawing))).size).toBe(patterns.length);
    expect(drawings.map((drawing) => drawing[0]?.symmetry)).toEqual([6, 4, 8]);
    for (const drawing of drawings) {
      expect(pointCount(drawing)).toBeLessThan(1000);
      expect(drawing.every((stroke) => stroke.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && Math.hypot(point.x, point.y) <= RADIUS))).toBe(true);
    }
    const original = commitStroke(newHistory(), line);
    const changed = replaceDrawing(original, starterDrawing('Orbits'));
    expect(undo(changed).strokes).toEqual([line]);
    expect(redo(undo(changed)).strokes).toEqual(changed.strokes);
    expect(replaceDrawing(undo(changed), starterDrawing('Lattice')).future).toEqual([]);
  });

  it('exports the exact marks with internal reusable paths, a background, and no UI or remote resources', () => {
    const strokes = [line, { ...tap, symmetry: 4 as const, mirror: false }];
    const svg = svgDocument(strokes);
    expect(svg).toContain('width="2000" height="2000"');
    expect(svg).toContain('viewBox="-500 -500 1000 1000"');
    expect(svg).toContain(`d="${pathData(line.points)}"`);
    expect(svg).toContain('clip-path="url(#sheet)"');
    expect(svg.match(/<path id=/g)).toHaveLength(2);
    expect(svg.match(/<use /g)).toHaveLength((12 + 4) * 2);
    expect(svg.match(/href="#s0"/g)).toHaveLength(24);
    expect(svg.match(/href="#s1"/g)).toHaveLength(8);
    expect(svg).not.toMatch(/<script|https?:\/\/[^w]|foreignObject|drawing-help|cursors|NaN|undefined/);
    expect(svgDocument([])).toContain('<rect');
  });
});

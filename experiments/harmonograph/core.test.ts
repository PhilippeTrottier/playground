import { describe, expect, it } from "vitest";
import {
  activeStudy,
  advanceTime,
  CENTER,
  createTrace,
  defaults,
  DURATION,
  inks,
  inkColor,
  paintedPaths,
  pathAt,
  positionAt,
  RADIUS,
  readScene,
  settingsQuery,
  studies,
  svgDocument,
  traceIndex,
} from "./core.ts";
import type { Settings } from "./core.ts";

describe("scene and URL restoration", () => {
  it("restores a complete study from a portable query", () => {
    for (const study of studies) {
      const query = new URLSearchParams({
        ...settingsQuery(study.settings),
        ink: "plum",
        t: "43.2",
      });
      expect(readScene(query.toString())).toEqual({
        settings: study.settings,
        ink: "plum",
        time: 43.2,
      });
      expect(activeStudy(study.settings)?.id).toBe(study.id);
    }
  });

  it("rejects invalid values and clamps and quantizes finite settings", () => {
    expect(
      readScene(
        "?x=NaN&y=Infinity&turn=&decay=hello&phase=1e99&t=-Infinity&ink=%3Cscript%3E",
      ),
    ).toEqual({
      settings: { ...defaults, phase: 180 },
      ink: "prism",
      time: DURATION,
    });
    expect(
      readScene("?x=-20&y=99&turn=-9&decay=-1&phase=33.7&t=3.456"),
    ).toEqual({
      settings: { x: 1, y: 6, turn: -0.15, decay: 0, phase: 34 },
      ink: "prism",
      time: 3.456,
    });
    expect(readScene("?t=999&decay=1&turn=0.03444").settings).toMatchObject({
      turn: 0.034,
      decay: 0.025,
    });
    expect(activeStudy({ ...defaults, phase: 13 })).toBeUndefined();
  });
});

describe("idealized instrument", () => {
  const circle: Settings = { x: 2, y: 2, turn: 0, decay: 0, phase: 90 };

  it("reproduces a circle and a known quarter-turn with equal orthogonal swings", () => {
    expect(positionAt(circle, 0)).toMatchObject({
      x: CENTER + RADIUS,
      y: CENTER,
    });
    const quarter = positionAt(circle, Math.PI / 4);
    expect(quarter.x).toBeCloseTo(CENTER, 8);
    expect(quarter.y).toBeCloseTo(CENTER + RADIUS, 8);
    for (let t = 0; t < DURATION; t += 0.73) {
      const point = positionAt(circle, t);
      expect(Math.hypot(point.x - CENTER, point.y - CENTER)).toBeCloseTo(
        RADIUS,
        8,
      );
    }
  });

  it("rotates the sheet without changing the radius and damps with the expected half-life", () => {
    const halfLife = 60;
    const damped = { ...circle, decay: Math.log(2) / halfLife, turn: -0.13 };
    const point = positionAt(damped, halfLife);
    expect(Math.hypot(point.x - CENTER, point.y - CENTER)).toBeCloseTo(
      RADIUS / 2,
      8,
    );
    const angle = (circle.x + damped.turn) * halfLife;
    expect(point.x).toBeCloseTo(CENTER + (Math.cos(angle) * RADIUS) / 2, 8);
    expect(point.y).toBeCloseTo(CENTER + (Math.sin(angle) * RADIUS) / 2, 8);
  });

  it("keeps every supported setting inside the printable drawing area", () => {
    const configurations = [
      ...studies.map((study) => study.settings),
      { x: 6, y: 5, turn: -0.15, decay: 0, phase: 0 },
      { x: 1, y: 6, turn: 0.15, decay: 0.025, phase: 180 },
    ];
    for (const settings of configurations) {
      for (let t = 0; t <= DURATION; t += 0.071) {
        const point = positionAt(settings, t);
        expect(point.x).toBeGreaterThan(50);
        expect(point.x).toBeLessThan(750);
        expect(point.y).toBeGreaterThan(50);
        expect(point.y).toBeLessThan(750);
      }
    }
  });

  it("has adequate curve resolution even at the fastest supported oscillation", () => {
    const settings = { x: 6, y: 6, turn: 0.15, decay: 0, phase: 90 };
    const trace = createTrace(settings);
    let maxError = 0;
    for (let i = 1; i < trace.points.length; i++) {
      const a = trace.points[i - 1]!;
      const b = trace.points[i]!;
      const mid = positionAt(settings, (i - 0.5) * trace.step);
      maxError = Math.max(
        maxError,
        Math.hypot(mid.x - (a.x + b.x) / 2, mid.y - (a.y + b.y) / 2),
      );
    }
    expect(maxError).toBeLessThan(0.3);
  });
});

describe("complete drawing, scrubbing, and print", () => {
  it("returns deterministic trace prefixes at requested times, including its final point", () => {
    const trace = createTrace(defaults);
    expect(createTrace(defaults).path).toBe(trace.path);
    expect(trace.points).toHaveLength(8001);
    expect(pathAt(trace, -1)).toBe(
      `M${trace.points[0]!.x.toFixed(2)},${trace.points[0]!.y.toFixed(2)}`,
    );
    expect(pathAt(trace, 30).length).toBeLessThan(pathAt(trace, 60).length);
    expect(pathAt(trace, 60).startsWith(pathAt(trace, 30))).toBe(true);
    expect(pathAt(trace, DURATION)).toBe(trace.path);
    expect(pathAt(trace, 999)).toBe(trace.path);
    expect(traceIndex(trace, DURATION)).toBe(trace.points.length - 1);
    const unevenTrace = createTrace(defaults, 0.07);
    expect(pathAt(unevenTrace, DURATION)).toBe(unevenTrace.path);
    expect(trace.points.at(-1)).toEqual({
      x: positionAt(defaults, DURATION).x,
      y: positionAt(defaults, DURATION).y,
    });
    expect(() => createTrace(defaults, 0)).toThrow("sampling");
    expect(
      new Set(studies.map((study) => createTrace(study.settings).path)).size,
    ).toBe(4);
  });

  it("bounds the elapsed-time arithmetic and applies a speed multiplier", () => {
    let time = 0;
    for (let frame = 0; frame < 450; frame++)
      time = advanceTime(time, 1 / 30, 8);
    expect(time).toBeCloseTo(DURATION);
    expect(advanceTime(time, 100, 8)).toBe(DURATION);
    expect(advanceTime(0, 5, 8)).toBe(40);
    expect(advanceTime(35, -8, 8)).toBe(35);
    expect(advanceTime(35, 2, -1)).toBe(35);
    expect(advanceTime(35, NaN, 8)).toBe(35);
    expect(advanceTime(NaN, 2, 8)).toBe(0);
    expect(advanceTime(0, 10, 4)).toBe(advanceTime(0, 5, 8));
  });

  it("exports only the visible trace with useful metadata and a local, vector-safe palette", () => {
    const scene = readScene("?t=42.5&ink=blue");
    const trace = createTrace(scene.settings);
    const svg = svgDocument(scene, trace);
    expect(svg).toContain('width="1800" height="1800"');
    expect(svg).toContain(`d="${pathAt(trace, scene.time)}"`);
    expect(svg).not.toContain(`d="${trace.path}"`);
    expect(svg).toContain("42.5 s");
    expect(svg).toContain(inks[1].color);
    expect(svg).not.toMatch(/script|href=|foreignObject|<image/i);
  });
});


describe("Prism ink across scrubbing and export", () => {
  it("keeps every sampled segment and shares boundary points between colors", () => {
    const trace = createTrace(defaults);
    const time = 42.5;
    const sections = paintedPaths(trace, time, "prism");
    expect(sections.length).toBeGreaterThan(40);
    for (const section of sections) expect(section.color).toMatch(/^#[a-f0-9]{6}$/);
    const actual = sections.flatMap(({ path }) => path.match(/L[^ML]+/g) ?? []);
    const expected = pathAt(trace, time).match(/L[^ML]+/g) ?? [];
    expect(actual).toEqual(expected);
    for (let i = 1; i < sections.length; i++) {
      const previousEnd = sections[i - 1]!.path.match(/L([^ML]+)$/)?.[1];
      expect(sections[i]!.path.startsWith(`M${previousEnd}`)).toBe(true);
    }
    expect(sections.at(-1)!.color).toBe(inkColor("prism", Math.floor(time / trace.step) * trace.step));
    const svg = svgDocument({ settings: defaults, ink: "prism", time }, trace);
    expect((svg.match(/<path /g) ?? []).length).toBe(sections.length);
    expect(svg).not.toMatch(/script|href=|foreignObject|<image/i);
    expect(readScene("?ink=prism&t=42.5").ink).toBe("prism");
    expect(paintedPaths(trace, time, "blue")).toEqual([{ path: pathAt(trace, time), color: inks[1].color }]);
  });
});

import { describe, expect, it } from "vitest";
import { soundMotion } from "./sound.ts";
import { defaults } from "./core.ts";

describe("pendulum sonification", () => {
  it("follows frequency ratios, axis displacement and damping without unbounded gain or pan", () => {
    const tuned = { ...defaults, x: 6, y: 2, decay: 0.025 };
    const start = soundMotion(tuned, 0);
    const later = soundMotion(tuned, 120);
    expect(start.frequencies[0] / start.frequencies[1]).toBeCloseTo(3 / 1.003);
    expect(later.amplitude).toBeCloseTo(Math.exp(-3));
    expect(later.amplitude).toBeLessThan(start.amplitude / 10);
    const motions = Array.from({ length: 100 }, (_, i) => soundMotion(tuned, i * 1.2));
    expect(new Set(motions.map((motion) => motion.pans[0])).size).toBe(100);
    for (const motion of motions) {
      for (const pan of motion.pans) expect(Math.abs(pan)).toBeLessThanOrEqual(0.8);
      for (const level of motion.levels) expect(level).toBeGreaterThanOrEqual(0.035);
      for (const level of motion.levels) expect(level).toBeLessThanOrEqual(0.1);
    }
  });
});

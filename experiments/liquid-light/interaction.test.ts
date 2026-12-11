import { describe, expect, it } from 'vitest';
import { addWake, advanceWakes, approach } from './interaction.ts';

describe('surface interaction continuity', () => {
  it('eases toward input consistently at different display rates', () => {
    let slow: [number, number] = [0, 0];
    let fast: [number, number] = [0, 0];
    for (let frame = 0; frame < 30; frame++) slow = approach(slow, [1, -1], 1 / 30);
    for (let frame = 0; frame < 120; frame++) fast = approach(fast, [1, -1], 1 / 120);
    expect(slow[0]).toBeCloseTo(fast[0], 8);
    expect(approach([0, 0], [1, 1], 1 / 60)[0]).toBeGreaterThan(0);
    expect(approach([0, 0], [1, 1], 1 / 60)[0]).toBeLessThan(1);
  });

  it('bounds overlapping disturbances, freezes them at zero time, and clears expired waves', () => {
    let wakes = addWake([], [0, 0]);
    for (let i = 0; i < 20; i++) wakes = addWake(wakes, [i / 20, 0]);
    expect(wakes).toHaveLength(3);
    expect(advanceWakes(wakes, 0)).toEqual(wakes);
    expect(advanceWakes(wakes, 100)[0]!.age).toBeCloseTo(0.13);
    for (let i = 0; i < 101; i++) wakes = advanceWakes(wakes, 0.05);
    expect(wakes).toEqual([]);
  });
});

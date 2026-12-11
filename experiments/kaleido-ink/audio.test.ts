import { describe, expect, it } from 'vitest';
import { toneFor } from './audio.ts';
import { defaultBrush, RADIUS } from './core.ts';

describe('gesture sound mapping', () => {
  it('moves through a bounded musical register and opens the filter with gesture speed', () => {
    const center = toneFor({ x: 0, y: 0 }, defaultBrush, 0);
    const edge = toneFor({ x: RADIUS, y: 0 }, defaultBrush, 1300);
    const beyond = toneFor({ x: RADIUS * 2, y: 0 }, defaultBrush, 1e9);
    expect(edge.frequency).toBeGreaterThan(center.frequency * 2);
    expect(edge.cutoff).toBeGreaterThan(center.cutoff);
    expect(edge.gain).toBeGreaterThan(center.gain);
    expect(beyond).toEqual(edge);
    expect(edge.gain).toBeLessThan(.07);
    expect(toneFor({ x: 0, y: 0 }, defaultBrush, -10)).toEqual(center);
  });

  it('gives mirror and ink changes audible consequences without depending on viewport scale', () => {
    const point = { x: 200, y: 100 };
    const mirrored = toneFor(point, defaultBrush, 500);
    const rotated = toneFor(point, { ...defaultBrush, mirror: false }, 500);
    const lagoon = toneFor(point, { ...defaultBrush, color: '#75e2d1' }, 500);
    expect(rotated.harmony).not.toBe(mirrored.harmony);
    expect(rotated.frequency).toBe(mirrored.frequency);
    expect(lagoon.frequency).not.toBe(mirrored.frequency);
    expect(toneFor({ x: -point.y, y: point.x }, defaultBrush, 500)).toEqual(mirrored);
  });
});

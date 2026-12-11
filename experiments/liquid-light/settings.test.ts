import { describe, expect, it } from 'vitest';
import { drawingSize, nextQuality, nextTime, readScene } from './settings.ts';

describe('liquid-light scene controls', () => {
  it('validates URLs and clamps unsafe or invalid values', () => {
    expect(readScene('?palette=nope&seed=NaN&speed=Infinity&scale=-9&t=oops')).toEqual({
      palette: 'opal',
      seed: 42,
      speed: 0.65,
      scale: 0.6,
      time: 12,
      still: false,
    });
    expect(readScene('?palette=lagoon&seed=19&t=22.5&still=1').time).toBe(22.5);
    expect(readScene('?seed=999999999').seed).toBe(999_999);
  });
  it('keeps render resolution bounded on high-density screens', () => {
    const [width, height] = drawingSize(3840, 2160, 3);
    expect(width * height).toBeLessThan(1_405_000);
    expect(width / height).toBeCloseTo(3840 / 2160, 2);
    expect(drawingSize(0, 0, 2)).toEqual([1, 1]);
  });
  it('avoids time jumps after background suspension and wraps long sessions', () => {
    expect(nextTime(10, 100, 1)).toBe(10.05);
    expect(nextTime(10, -1, 1)).toBe(10);
    expect(nextTime(9999.99, 0.05, 1)).toBeCloseTo(0.04);
  });
  it('reduces sustained slow rendering while keeping resolution bounded and recovering gradually', () => {
    const slow = nextQuality(1, 60);
    expect(slow).toBeGreaterThanOrEqual(0.45);
    expect(slow).toBeLessThan(0.6);
    expect(nextQuality(0.45, 500)).toBe(0.45);
    expect(nextQuality(0.6, 15)).toBeCloseTo(0.64);
    expect(nextQuality(1, 15)).toBe(1);
    expect(nextQuality(0.7, 20)).toBe(0.7);
    const [width, height] = drawingSize(1366, 704, 1, slow);
    expect(width * height).toBeLessThan(300_000);
    expect(width / height).toBeCloseTo(1366 / 704, 2);
  });
});

import { describe, expect, it } from 'vitest';
import { advanceTime, exportName, glyphContours, glyphMask, initial, layoutPhrase, motions, normalizePhrase, pose, signedArea, supportedCharacters } from './core.ts';

describe('local typography and layout', () => {
  it('normalizes supported phrases without silently dropping unsupported characters', () => {
    expect(normalizePhrase('  hello   world! ')).toEqual({ text: 'HELLO WORLD!', error: null });
    expect(normalizePhrase('')).toHaveProperty('error', 'Give the sculpture a few letters.');
    expect(normalizePhrase('hello 🌊').error).toBeTruthy();
    expect(normalizePhrase('1234567890123456789').error).toBeTruthy();
  });
  it('provides bounded, populated glyph masks for the whole supported alphabet', () => {
    for (const char of supportedCharacters) {
      const mask = glyphMask(char);
      expect(mask).toHaveLength(7);
      expect(mask.every((row) => /^[01]{5}$/.test(row))).toBe(true);
      expect(mask.join('')).toContain('1');
    }
  });
  it('traces closed silhouettes and correctly preserves counters and disconnected dots', () => {
    for (const char of supportedCharacters) {
      const contours = glyphContours(char);
      expect(contours.every((points) => JSON.stringify(points[0]) === JSON.stringify(points.at(-1)))).toBe(true);
      const pixels = glyphMask(char).join('').split('').filter((bit) => bit === '1').length;
      expect(contours.reduce((sum, points) => sum + signedArea(points), 0)).toBe(pixels);
    }
    expect(glyphContours('O').some((points) => signedArea(points) < 0)).toBe(true);
    expect(glyphContours('!').filter((points) => signedArea(points) > 0)).toHaveLength(2);
  });
  it('wraps long phrases and centers every row without discarding characters', () => {
    for (const text of ['A', 'MAKE WAVES', 'EIGHTEENCHARACTERS', 'I LOVE 3D TYPE', '123456789012345678']) {
      const layout = layoutPhrase(text);
      expect(layout.lines.length).toBeLessThanOrEqual(2);
      expect(layout.glyphs.map((glyph) => glyph.character).join('')).toBe(text.replaceAll(' ', ''));
      expect(layout.width).toBeLessThanOrEqual(10.8);
      for (const row of [0, 1]) {
        const glyphs = layout.glyphs.filter((glyph) => glyph.row === row);
        expect(glyphs.every((glyph) => Math.abs(glyph.x) < layout.width / 2)).toBe(true);
      }
    }
    expect(layoutPhrase('MAKE WAVES').lines).toEqual(['MAKE', 'WAVES']);
    expect(() => layoutPhrase('☃')).toThrow();
  });
});
describe('continuous production motion', () => {
  it('is deterministic, bounded, and has no discontinuous jump across phases', () => {
    const glyphs = layoutPhrase(initial.text).glyphs;
    for (const motion of motions) {
      const settings = { ...initial, energy: 100, motion };
      for (let time = 0; time < 40; time += .037) {
        for (const glyph of glyphs) {
          const current = pose(glyph, time, settings);
          const next = pose(glyph, time + 1 / 144, settings);
          expect(current).toEqual(pose(glyph, time, settings));
          expect(Math.abs(current.y - glyph.y)).toBeLessThanOrEqual(.91);
          expect(Math.abs(current.z)).toBeLessThanOrEqual(.53);
          expect(Math.abs(current.y - next.y)).toBeLessThan(.02);
          expect(current.scaleY).toBeGreaterThanOrEqual(.9);
        }
      }
    }
  });
  it('lets zero energy make a completely still composition', () => {
    const glyph = layoutPhrase('A').glyphs[0]!;
    for (const motion of motions) expect(pose(glyph, 100, { ...initial, energy: 0, motion })).toEqual(pose(glyph, 0, { ...initial, energy: 0, motion }));
  });
  it('freezes pause/hidden tabs, clamps interruptions, and rejects invalid deltas', () => {
    expect(advanceTime(3, 1, true, true)).toBe(3.05);
    expect(advanceTime(3, .016, false, true)).toBe(3);
    expect(advanceTime(3, .016, true, false)).toBe(3);
    expect(advanceTime(3, NaN, true, true)).toBe(3);
    expect(advanceTime(3, -1, true, true)).toBe(3);
  });
  it('creates safe useful image filenames', () => {
    expect(exportName('MAKE WAVES!')).toBe('type-tide-make-waves.png');
    expect(exportName('!!!')).toBe('type-tide-print.png');
  });
});

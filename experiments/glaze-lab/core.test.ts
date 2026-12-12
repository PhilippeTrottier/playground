import { describe, expect, it } from 'vitest';
import { colors, createCulture, encode, print, readSettings, threshold } from './core.ts';
import { blank, grow, height, recipes, starter, stroke, width } from './field.ts';
import type { Recipe } from './field.ts';

const defaults = readSettings('');

describe('a wrapped glaze', () => {
  it('accepts bounded settings and ignores inherited names, malformed seeds and extremes', () => {
    expect(readSettings('?form=flask&ink=ember&recipe=pearl&seed=0&density=100&reverse=1')).toEqual({
      form: 'flask', ink: 'ember', recipe: 'pearl', seed: 0, density: 100, reverse: true,
    });
    expect(readSettings('?form=__proto__&ink=valueOf&recipe=constructor&seed=-7&density=101&reverse=true')).toEqual(defaults);
    expect(readSettings('?seed=111111111&density=5.5')).toEqual(defaults);
  });

  it('wraps the chemistry on both axes and takes the short path across the back of the jar', () => {
    const field = blank();
    const left = { x: 4, y: 0 }, right = { x: width - 4, y: 0 };
    stroke(field, left, right, 3, false);
    expect(field.b[0]).toBeGreaterThan(.3);
    expect(field.b[width / 2]).toBe(0);
    expect(field.b[(height - 1) * width]).toBeGreaterThan(.3);
    stroke(field, left, right, 3, true);
    expect(field.b.every(value => value < .1)).toBe(true);
    stroke(field, left, right, 3, false, false);
    expect(field.b[width / 2]).toBeGreaterThan(.3);
    const spot = blank();
    spot.b[0] = .3;
    grow(spot, blank(), 'maze', 1);
    expect(spot.b[1]).toBeGreaterThan(0);
    expect(spot.b[1]).toBe(spot.b[width - 1]);
    expect(spot.b[width]).toBe(spot.b[width * (height - 1)]);
  });

  it.each(Object.keys(recipes) as Recipe[])('%s produces usable coverage and continues to change after warmup', recipe => {
    const field = starter(recipe, 26718);
    const scratch = blank();
    grow(field, scratch, recipe, recipes[recipe].age);
    const start = encode(field);
    const coverage = start.filter(value => value >= threshold(50) * 255).length / start.length;
    expect(coverage).toBeGreaterThan(.1);
    expect(coverage).toBeLessThan(.72);
    grow(field, scratch, recipe, 110);
    expect(encode(field).filter((value, i) => Math.abs(value - start[i]!) > 10).length).toBeGreaterThan(800);
    expect(field.b.every(value => value >= 0 && value <= .5)).toBe(true);
  });

  it('replays fixed time, bounds catch-up and restores the exact field after clear, growth, undo and reset', () => {
    const culture = createCulture(defaults);
    const first = encode(culture.field);
    const expected = { a: culture.field.a.slice(), b: culture.field.b.slice() };
    grow(expected, blank(), 'maze', 100);
    for (let i = 0; i < 144; i++) culture.advance(1 / 144);
    expect(encode(culture.field)).toEqual(encode(expected));
    culture.edit('Clear');
    expect(culture.advance(10)).toBe(8);
    expect(encode(culture.field).some(Boolean)).toBe(false);
    culture.remember();
    const point = { x: 31, y: 21 };
    stroke(culture.field, point, point, 4, false);
    culture.advance(.07);
    expect(encode(culture.field).some(Boolean)).toBe(true);
    culture.edit('Undo');
    expect(encode(culture.field).some(Boolean)).toBe(false);
    culture.edit('Undo');
    expect(encode(culture.field)).toEqual(encode(expected));
    expect(culture.canUndo).toBe(false);
    culture.edit('Reset');
    expect(encode(culture.field)).toEqual(first);
    for (let i = 0; i < 14; i++) culture.remember();
    for (let i = 0; i < 12; i++) culture.edit('Undo');
    expect(culture.canUndo).toBe(false);
  });

  it('outputs exactly two opaque inks and interpolates through a repeated tile boundary', () => {
    const samples = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) samples[y * width] = 255;
    const out = print(samples, defaults, 4);
    const swatches = colors(defaults);
    const rgba = (hex: string) => parseInt(hex.slice(1) + 'ff', 16);
    const pixels = new DataView(out.buffer);
    expect(out.length).toBe(width * height * 16 * 4);
    expect(pixels.getUint32(0)).toBe(rgba(swatches.foreground));
    expect(pixels.getUint32((width * 4 - 1) * 4)).toBe(rgba(swatches.foreground));
    expect(pixels.getUint32((width * 4 - 2) * 4)).toBe(rgba(swatches.background));
    const unique = new Set<number>();
    for (let i = 0; i < out.length; i += 4) unique.add(pixels.getUint32(i));
    expect(unique).toEqual(new Set([rgba(swatches.foreground), rgba(swatches.background)]));
    expect(colors({ ...defaults, reverse: true }).foreground).toBe(swatches.background);
    expect(threshold(100)).toBeLessThan(threshold(0));
  });
});

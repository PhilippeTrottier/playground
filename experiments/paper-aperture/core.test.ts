import { describe, expect, it } from 'vitest';
import { buildSculpture, forms, lengths, normalize, paperArea, presets, readSettings, settingsQuery } from './core.ts';

function distance(a: readonly number[], b: readonly number[]) {
  return Math.hypot(...a.map((value, i) => value - b[i]!));
}

describe('rigid folded paper', () => {
  it('preserves panel lengths, widths, and total paper area throughout every fold', () => {
    for (const form of forms) {
      const flat = buildSculpture({ ...presets[form], fold: 0, cut: 0 });
      for (const fold of [0, 15, 50, 72, 100]) {
        for (const turn of [-70, 0, 70]) {
          const model = buildSculpture({ ...presets[form], fold, turn, cut: 0 });
          expect(paperArea(model)).toBeCloseTo(paperArea(flat), 9);
          for (const facet of model.facets) {
            const [a, b, c, d] = facet.corners;
            expect(distance(a, b)).toBeCloseTo(lengths[facet.segment]!, 10);
            expect(distance(a, d)).toBeCloseTo(form === 'bloom' ? .5 : .4, 10);
            expect(distance(a, b)).toBeCloseTo(distance(c, d), 10);
            expect(distance(a, d)).toBeCloseTo(distance(b, c), 10);
            for (const vertex of facet.corners) {
              expect(vertex.every(Number.isFinite)).toBe(true);
              expect(vertex[1]).toBeGreaterThanOrEqual(.079999);
              expect(Math.hypot(vertex[0], vertex[2])).toBeLessThan(4.1);
            }
          }
        }
      }
    }
  });

  it('keeps adjacent rigid panels attached along their complete hinge edges', () => {
    for (const form of forms) {
      const model = buildSculpture({ ...presets[form], cut: 0 });
      expect(model.creases).toHaveLength(model.strips * 3);
      for (let strip = 0; strip < model.strips; strip++) {
        for (let segment = 0; segment < 3; segment++) {
          const current = model.facets[strip * 4 + segment]!;
          const next = model.facets[strip * 4 + segment + 1]!;
          expect(distance(current.corners[1], next.corners[0])).toBeLessThan(1e-12);
          expect(distance(current.corners[2], next.corners[3])).toBeLessThan(1e-12);
        }
      }
    }
  });

  it('removes the intended amount of paper for real slits and windows', () => {
    for (const form of forms) {
      const solid = paperArea(buildSculpture({ ...presets[form], cut: 0 }));
      const slits = paperArea(buildSculpture({ ...presets[form], cut: 1 }));
      const windows = paperArea(buildSculpture({ ...presets[form], cut: 2 }));
      expect(slits / solid).toBeCloseTo(1 - .7 * .18, 10);
      expect(windows / solid).toBeCloseTo(1 - .7 * .54, 10);
      expect(windows).toBeLessThan(slits);
    }
  });

  it('has distinct, deterministic finished studies and handles a long parameter sweep', () => {
    const signatures = new Set<string>();
    for (const form of forms) {
      const model = buildSculpture(presets[form]);
      expect(model).toEqual(buildSculpture(presets[form]));
      signatures.add(`${model.strips}:${model.height.toFixed(2)}:${model.span.toFixed(2)}`);
    }
    expect(signatures.size).toBe(3);
    for (let i = 0; i < 1000; i++) {
      const model = buildSculpture({ ...presets[forms[i % 3]!], fold: i % 101, turn: i % 141 - 70, cut: i % 3 });
      expect(model.facets.length).toBeLessThanOrEqual(288);
      expect(model.height).toBeLessThan(2.8);
      expect(model.span).toBeLessThan(8.2);
    }
  });
});

describe('construction links', () => {
  it('round trips all presets, edited settings, and reset through the production parser', () => {
    for (const form of forms) {
      for (const settings of [presets[form], { ...presets[form], fold: 0, turn: -70, cut: 0 }]) {
        const query = new URLSearchParams(settingsQuery(settings)).toString();
        expect(readSettings(query)).toEqual(settings);
      }
    }
    expect(readSettings('')).toEqual(presets.crown);
    expect(readSettings('?form=bloom')).toEqual(presets.bloom);
  });

  it('rejects unknown choices and clamps finite numbers without NaN escaping', () => {
    expect(readSettings('?form=bad&paper=bad&fold=Infinity&turn=no&cut=99')).toEqual({ ...presets.crown, cut: 2 });
    expect(readSettings('?fold=-50&turn=800&cut=-2')).toEqual({ ...presets.crown, fold: 0, turn: 70, cut: 0 });
    expect(readSettings('?form=pinwheel&fold=&turn=NaN')).toEqual(presets.pinwheel);
    expect(normalize({ ...presets.crown, fold: NaN, turn: Infinity, cut: NaN })).toEqual(presets.crown);
  });
});

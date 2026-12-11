import { describe, expect, it } from 'vitest';
import {
  addSwatch, assignRole, colorFor, contrast, createWorkshop, editSwatch, exportCSS,
  luminance, moveSwatch, normalizeHex, passesAAA, removeSwatch, repairPair, roles,
  suggestColor, suggestPair,
} from './core.ts';

describe('WCAG opaque sRGB contrast', () => {
  it('normalizes common hex input and rejects malformed or alpha colors', () => {
    expect(normalizeHex(' aBc ')).toBe('#AABBCC');
    expect(normalizeHex('#ab12ef')).toBe('#AB12EF');
    for (const value of ['', '#1234', 'red', '#12345678', '12345g', '##123']) {
      expect(normalizeHex(value)).toBeNull();
    }
  });

  it('matches reference luminance and contrast vectors', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#FFFFFF')).toBe(1);
    expect(luminance('#FF0000')).toBeCloseTo(0.2126, 8);
    expect(luminance('#00FF00')).toBeCloseTo(0.7152, 8);
    expect(luminance('#0000FF')).toBeCloseTo(0.0722, 8);
    expect(contrast('#FFFFFF', '#000000')).toBe(21);
    expect(contrast('#123456', '#123456')).toBe(1);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.47808945, 7);
    expect(contrast('#777777', '#FFFFFF')).toBe(contrast('#FFFFFF', '#777777'));
  });

  it('does not round a failing ratio up to the AAA threshold', () => {
    expect(contrast('#59595A', '#FFFFFF').toFixed(2)).toBe('7.00');
    expect(passesAAA('#59595A', '#FFFFFF')).toBe(false);
    expect(passesAAA('#595959', '#FFFFFF')).toBe(true);
  });
});

describe('palette and theme edits', () => {
  it('starts with four ordinary-size AAA text pairs', () => {
    const workshop = createWorkshop();
    for (const name of ['light', 'dark'] as const) {
      expect(passesAAA(colorFor(workshop, name, 'foreground'), colorFor(workshop, name, 'background'))).toBe(true);
      expect(passesAAA(colorFor(workshop, name, 'accentText'), colorFor(workshop, name, 'accent'))).toBe(true);
    }
  });

  it('reorders without changing either theme and preserves the input state', () => {
    const original = createWorkshop();
    const reordered = moveSwatch(original, 'c3', -1);
    expect(reordered.swatches.map((swatch) => swatch.id)).toEqual(['c1', 'c3', 'c2', 'c4', 'c5']);
    expect(reordered.themes).toEqual(original.themes);
    expect(original.swatches[1]?.id).toBe('c2');
    expect(moveSwatch(original, 'c1', -1)).toBe(original);
    expect(moveSwatch(original, 'missing', 1)).toBe(original);
  });

  it('edits a shared color everywhere but rejects malformed edits', () => {
    const original = createWorkshop();
    const changed = editSwatch(original, 'c1', '#abc');
    expect(colorFor(changed, 'light', 'background')).toBe('#AABBCC');
    expect(colorFor(changed, 'dark', 'foreground')).toBe('#AABBCC');
    expect(colorFor(original, 'light', 'background')).toBe('#FAF8F1');
    expect(editSwatch(original, 'c1', 'oops')).toBe(original);
  });

  it('reassigns deleted references and protects the final two colors', () => {
    let workshop = removeSwatch(createWorkshop(), 'c1');
    for (const theme of ['light', 'dark'] as const) {
      for (const role of roles) expect(() => colorFor(workshop, theme, role)).not.toThrow();
    }
    expect(colorFor(workshop, 'light', 'background')).toBe('#20253D');
    workshop = removeSwatch(workshop, 'c2');
    workshop = removeSwatch(workshop, 'c3');
    expect(workshop.swatches).toHaveLength(2);
    expect(removeSwatch(workshop, 'c4')).toBe(workshop);
    const added = addSwatch(workshop, '#012345');
    expect(added.swatches.at(-1)).toEqual({ id: 'c6', hex: '#012345' });
    expect(assignRole(added, 'light', 'background', 'c6').themes.light.background).toBe('c6');
    expect(assignRole(added, 'light', 'background', 'missing')).toBe(added);
  });
});

describe('contrast repairs and export', () => {
  it('handles text-only, surface-only, and both-color repairs', () => {
    expect(suggestPair('#AAAAAA', '#FFFFFF').changed).toBe('text');
    expect(suggestColor('#FFFFFF', '#777777')).toBeNull();
    expect(suggestPair('#FFFFFF', '#777777').changed).toBe('surface');
    expect(suggestPair('#777777', '#888888').changed).toBe('both');
    expect(suggestColor('#123456', '#FFFFFF')).toBe('#123456');
  });

  it('produces actual passing quantized pairs across varied colors', () => {
    for (let index = 0; index < 512; index += 1) {
      const foreground = `#${((index * 7325671) % 0x1000000).toString(16).padStart(6, '0')}`;
      const background = `#${((index * 219421 + 0x777777) % 0x1000000).toString(16).padStart(6, '0')}`;
      const repair = suggestPair(foreground, background);
      expect(passesAAA(repair.foreground, repair.background), `${foreground} / ${background}`).toBe(true);
    }
  });

  it('repairs a same-swatch pair without changing any other role or original swatch', () => {
    let original = createWorkshop();
    original = assignRole(original, 'light', 'foreground', 'c1');
    const repaired = repairPair(original, 'light', false);
    expect(passesAAA(colorFor(repaired, 'light', 'foreground'), colorFor(repaired, 'light', 'background'))).toBe(true);
    expect(repaired.themes.dark).toEqual(original.themes.dark);
    expect(repaired.themes.light.accent).toBe(original.themes.light.accent);
    expect(repaired.themes.light.accentText).toBe(original.themes.light.accentText);
    expect(repaired.swatches.slice(0, 5)).toEqual(original.swatches);
    expect(repaired.swatches).toHaveLength(6);
    expect(repairPair(repaired, 'light', false)).toBe(repaired);
  });

  it('repairs button text independently and exports the exact reordered values', () => {
    let workshop = createWorkshop();
    workshop = assignRole(workshop, 'dark', 'accentText', 'c4');
    workshop = repairPair(workshop, 'dark', true);
    expect(passesAAA(colorFor(workshop, 'dark', 'accentText'), colorFor(workshop, 'dark', 'accent'))).toBe(true);
    expect(workshop.themes.light).toEqual(createWorkshop().themes.light);
    workshop = moveSwatch(workshop, 'c2', -1);
    const css = exportCSS(workshop);
    expect(css).toContain('--palette-1: #20253D;');
    expect(css).toContain('--color-canvas: #FAF8F1;');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain(`--color-button-text: ${colorFor(workshop, 'dark', 'accentText')};`);
    expect(css).not.toContain('undefined');
  });
});

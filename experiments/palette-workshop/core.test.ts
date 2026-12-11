import { describe, expect, it } from 'vitest';
import {
  addSwatch, assignRole, colorFor, contrast, createWorkshop, editSwatch, exportCSS,
  luminance, moveSwatch, normalizeHex, passesAAA, removeSwatch, repairPair, roles,
  suggestColor, suggestPair, buildPalette, harmonyColors, harmonies, toHSL, fromHSL, exportProject, importProject,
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
    expect(editSwatch(original, 'c1', '#FAF8F1')).toBe(original);
    expect(editSwatch(original, 'missing', '#123456')).toBe(original);
    expect(assignRole(original, 'light', 'background', 'c1')).toBe(original);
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

describe('seed-driven palette creation', () => {
  it('uses exact complementary and triadic hue relationships for primary red', () => {
    expect(harmonyColors('#F00', 'complementary').map((color) => color.hex)).toEqual(['#FF0000', '#00FFFF']);
    expect(harmonyColors('#FF0000', 'triadic').map((color) => color.hex)).toEqual(['#FF0000', '#00FF00', '#0000FF']);
    const analogous = harmonyColors('#FF0000', 'analogous');
    expect(toHSL(analogous[1]?.hex ?? '').h).toBeCloseTo(330, 0);
    expect(toHSL(analogous[2]?.hex ?? '').h).toBeCloseTo(30, 0);
    const split = harmonyColors('#FF0000', 'split-complementary');
    expect(toHSL(split[1]?.hex ?? '').h).toBeCloseTo(150, 0);
    expect(toHSL(split[2]?.hex ?? '').h).toBeCloseTo(210, 0);
  });

  it('keeps monochromatic tones on the same hue and handles gray without inventing hue', () => {
    const colors = harmonyColors('#487CB0', 'monochromatic');
    expect(toHSL(colors[1]?.hex ?? '').l).toBeGreaterThan(toHSL('#487CB0').l);
    expect(toHSL(colors[2]?.hex ?? '').l).toBeLessThan(toHSL('#487CB0').l);
    // Eight-bit RGB quantization slightly shifts HSL hue for tints and shades.
    for (const color of colors) expect(Math.abs(toHSL(color.hex).h - 210)).toBeLessThan(1);
    for (const harmony of harmonies) {
      for (const color of harmonyColors('#888888', harmony.name)) expect(toHSL(color.hex).s).toBe(0);
    }
    expect(() => harmonyColors('nope', 'triadic')).toThrow('valid seed');
  });

  it('round-trips sRGB colors through HSL including primaries, extremes, and varied hues', () => {
    for (const hex of ['#000000', '#FFFFFF', '#777777', '#FF0000', '#00FF00', '#0000FF', '#5830AA']) expect(fromHSL(toHSL(hex))).toBe(hex);
    for (let index = 0; index < 128; index += 1) {
      const hex = `#${((index * 3271967) % 0x1000000).toString(16).padStart(6, '0').toUpperCase()}`;
      expect(fromHSL(toHSL(hex))).toBe(hex);
    }
  });

  it('preserves each exact harmony color while assigning four passing theme pairs for varied seeds', () => {
    const seeds = ['#000000', '#FFFFFF', '#777777', '#FFFF00', '#0000FF', '#FF0000', '#00FFFF', '#010203', '#FAF8F1'];
    for (let index = 0; index < 48; index += 1) seeds.push(`#${((index * 2712389) % 0x1000000).toString(16).padStart(6, '0')}`);
    for (const seed of seeds) {
      for (const { name } of harmonies) {
        const workshop = buildPalette(seed, name);
        const hexes = workshop.swatches.map((color) => color.hex);
        for (const color of harmonyColors(seed, name)) expect(hexes).toContain(color.hex);
        expect(new Set(hexes).size).toBe(hexes.length);
        expect(new Set(workshop.swatches.map((color) => color.id)).size).toBe(hexes.length);
        for (const theme of ['light', 'dark'] as const) {
          expect(passesAAA(colorFor(workshop, theme, 'foreground'), colorFor(workshop, theme, 'background')), `${seed} ${name} ${theme} body`).toBe(true);
          expect(passesAAA(colorFor(workshop, theme, 'accentText'), colorFor(workshop, theme, 'accent')), `${seed} ${name} ${theme} button`).toBe(true);
        }
        const added = addSwatch(workshop);
        expect(new Set(added.swatches.map((color) => color.id)).size).toBe(added.swatches.length);
      }
    }
  });
});

describe('editable palette files', () => {
  it('round-trips an actual generated, edited, reordered and repaired project through JSON and CSS', () => {
    let workshop = buildPalette('#CE4B27', 'triadic');
    const seed = workshop.swatches.find((color) => color.hex === '#CE4B27');
    expect(seed).toBeDefined();
    workshop = editSwatch(workshop, seed?.id ?? '', '#DA6B24');
    workshop = moveSwatch(workshop, seed?.id ?? '', -1);
    workshop = assignRole(workshop, 'dark', 'accentText', workshop.themes.dark.accent);
    workshop = repairPair(workshop, 'dark', true);
    const restored = importProject(exportProject(workshop));
    expect(restored.swatches.map((color) => color.hex)).toEqual(workshop.swatches.map((color) => color.hex));
    expect(exportCSS(restored)).toBe(exportCSS(workshop));
    for (const theme of ['light', 'dark'] as const) for (const role of roles) expect(colorFor(restored, theme, role)).toBe(colorFor(workshop, theme, role));
    const removed = removeSwatch(restored, restored.themes.light.background);
    for (const theme of ['light', 'dark'] as const) for (const role of roles) expect(() => colorFor(removed, theme, role)).not.toThrow();
  });

  it('validates file size, versions, colors, identifiers and every role reference', () => {
    expect(() => importProject('x'.repeat(100_001))).toThrow('100 KB');
    expect(() => importProject('{nope}')).toThrow('valid JSON');
    expect(() => importProject('null')).toThrow('version 1');
    const original = JSON.parse(exportProject(createWorkshop())) as { version: number; swatches: { id: string; hex: string }[]; themes: { light: { background: string } } };
    expect(() => importProject(JSON.stringify({ ...original, version: 2 }))).toThrow('version 1');
    expect(() => importProject(JSON.stringify({ ...original, swatches: [] }))).toThrow('at least 2');
    expect(() => importProject(JSON.stringify({ ...original, swatches: [original.swatches[0], original.swatches[0]] }))).toThrow('repeated color ID');
    expect(() => importProject(JSON.stringify({ ...original, swatches: [{ id: 'x', hex: '#1234' }, original.swatches[1]] }))).toThrow('hex digits');
    expect(() => importProject(JSON.stringify({ ...original, themes: { light: { background: 'missing' } } }))).toThrow('missing color');
    expect(() => importProject(JSON.stringify({ ...original, themes: {} }))).toThrow('light theme is missing');
  });

  it('normalizes imported IDs so subsequent additions cannot overwrite existing assignments', () => {
    const json = exportProject(createWorkshop()).replaceAll('c1', 'c999');
    const restored = importProject(json);
    expect(restored.themes.light.background).toBe('c1');
    expect(restored.nextId).toBe(6);
    expect(addSwatch(restored).swatches.at(-1)?.id).toBe('c6');
  });
});

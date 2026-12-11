export type Swatch = { id: string; hex: string; label?: string };
export type ThemeName = 'light' | 'dark';
export type Role = 'background' | 'foreground' | 'accent' | 'accentText';
export type Theme = Record<Role, string>;
export type Workshop = {
  swatches: Swatch[];
  themes: Record<ThemeName, Theme>;
  nextId: number;
};
export const AAA_TARGET = 7;
export const roles: Role[] = ['background', 'foreground', 'accent', 'accentText'];
export const roleLabels: Record<Role, string> = {
  background: 'Canvas', foreground: 'Text', accent: 'Button', accentText: 'Button text',
};

export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) return `#${[...hex].map((digit) => digit + digit).join('').toUpperCase()}`;
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : null;
}

function channels(hex: string): number[] {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error('Expected a three- or six-digit hex color.');
  return [1, 3, 5].map((start) => Number.parseInt(normalized.slice(start, start + 2), 16));
}

export function luminance(hex: string): number {
  const linear = channels(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return (linear[0] ?? 0) * 0.2126 + (linear[1] ?? 0) * 0.7152 + (linear[2] ?? 0) * 0.0722;
}

export function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function passesAAA(first: string, second: string): boolean {
  return contrast(first, second) >= AAA_TARGET;
}

export function createWorkshop(): Workshop {
  return {
    swatches: [
      { id: 'c1', hex: '#FAF8F1' },
      { id: 'c2', hex: '#20253D' },
      { id: 'c3', hex: '#5830AA' },
      { id: 'c4', hex: '#DCF577' },
      { id: 'c5', hex: '#F7ADCC' },
    ],
    themes: {
      light: { background: 'c1', foreground: 'c2', accent: 'c3', accentText: 'c1' },
      dark: { background: 'c2', foreground: 'c1', accent: 'c4', accentText: 'c2' },
    },
    nextId: 6,
  };
}

export function colorFor(workshop: Workshop, theme: ThemeName, role: Role): string {
  const id = workshop.themes[theme][role];
  const swatch = workshop.swatches.find((color) => color.id === id);
  if (!swatch) throw new Error(`Missing swatch for ${theme} ${role}.`);
  return swatch.hex;
}

export function editSwatch(workshop: Workshop, id: string, value: string): Workshop {
  const hex = normalizeHex(value);
  if (!hex || !workshop.swatches.some((swatch) => swatch.id === id && swatch.hex !== hex)) return workshop;
  return { ...workshop, swatches: workshop.swatches.map((swatch) => swatch.id === id ? { ...swatch, hex } : swatch) };
}

export function moveSwatch(workshop: Workshop, id: string, direction: -1 | 1): Workshop {
  const index = workshop.swatches.findIndex((swatch) => swatch.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= workshop.swatches.length) return workshop;
  const swatches = [...workshop.swatches];
  const [swatch] = swatches.splice(index, 1);
  if (!swatch) return workshop;
  swatches.splice(target, 0, swatch);
  return { ...workshop, swatches };
}

export function addSwatch(workshop: Workshop, hex = '#F7ADCC'): Workshop {
  const normalized = normalizeHex(hex);
  if (!normalized) return workshop;
  return {
    ...workshop,
    nextId: workshop.nextId + 1,
    swatches: [...workshop.swatches, { id: `c${workshop.nextId}`, hex: normalized }],
  };
}

export function assignRole(workshop: Workshop, theme: ThemeName, role: Role, id: string): Workshop {
  if (workshop.themes[theme][role] === id || !workshop.swatches.some((swatch) => swatch.id === id)) return workshop;
  return {
    ...workshop,
    themes: { ...workshop.themes, [theme]: { ...workshop.themes[theme], [role]: id } },
  };
}

export function removeSwatch(workshop: Workshop, id: string): Workshop {
  if (workshop.swatches.length <= 2) return workshop;
  const index = workshop.swatches.findIndex((swatch) => swatch.id === id);
  if (index < 0) return workshop;
  const swatches = workshop.swatches.filter((swatch) => swatch.id !== id);
  const fallback = swatches[Math.min(index, swatches.length - 1)];
  if (!fallback) return workshop;
  const replace = (theme: Theme): Theme => ({
    background: theme.background === id ? fallback.id : theme.background,
    foreground: theme.foreground === id ? fallback.id : theme.foreground,
    accent: theme.accent === id ? fallback.id : theme.accent,
    accentText: theme.accentText === id ? fallback.id : theme.accentText,
  });
  return { ...workshop, swatches, themes: { light: replace(workshop.themes.light), dark: replace(workshop.themes.dark) } };
}

function hexFromChannels(values: number[]): string {
  return `#${values.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** Smallest sRGB mix toward black or white that reaches 7:1 after quantization. */
export function suggestColor(moving: string, fixed: string): string | null {
  if (passesAAA(moving, fixed)) return normalizeHex(moving);
  const source = channels(moving);
  const candidates = [0, 255].flatMap((endpoint) => {
    const mix = (amount: number) => hexFromChannels(source.map((value) => value + (endpoint - value) * amount));
    if (!passesAAA(mix(1), fixed)) return [];
    let low = 0;
    let high = 1;
    for (let step = 0; step < 28; step += 1) {
      const middle = (low + high) / 2;
      if (passesAAA(mix(middle), fixed)) high = middle;
      else low = middle;
    }
    return [mix(high)];
  });
  const distance = (hex: string) => channels(hex).reduce((total, value, index) => total + (value - (source[index] ?? 0)) ** 2, 0);
  return candidates.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

export type Repair = { foreground: string; background: string; changed: 'text' | 'surface' | 'both' };

export function suggestPair(foreground: string, background: string): Repair {
  const text = suggestColor(foreground, background);
  if (text) return { foreground: text, background, changed: 'text' };
  const surface = suggestColor(background, foreground);
  if (surface) return { foreground, background: surface, changed: 'surface' };
  // Mid-luminance pairs can make 7:1 impossible with either color held fixed.
  return luminance(background) > 0.179
    ? { foreground: '#000000', background: '#FFFFFF', changed: 'both' }
    : { foreground: '#FFFFFF', background: '#000000', changed: 'both' };
}

/** Reuse or add swatches; never alter other theme roles while repairing a pair. */
export function repairPair(workshop: Workshop, theme: ThemeName, button: boolean): Workshop {
  const foregroundRole = button ? 'accentText' : 'foreground';
  const backgroundRole = button ? 'accent' : 'background';
  const foreground = colorFor(workshop, theme, foregroundRole);
  const background = colorFor(workshop, theme, backgroundRole);
  if (passesAAA(foreground, background)) return workshop;
  const repair = suggestPair(foreground, background);
  let next = workshop;
  for (const [role, hex] of [[foregroundRole, repair.foreground], [backgroundRole, repair.background]] as const) {
    let swatch = next.swatches.find((color) => color.hex === hex);
    if (!swatch) {
      next = addSwatch(next, hex);
      swatch = next.swatches.at(-1);
    }
    if (swatch) next = assignRole(next, theme, role, swatch.id);
  }
  return next;
}

export function exportCSS(workshop: Workshop): string {
  const themeLines = (name: ThemeName) => [
    `  --color-canvas: ${colorFor(workshop, name, 'background')};`,
    `  --color-text: ${colorFor(workshop, name, 'foreground')};`,
    `  --color-button: ${colorFor(workshop, name, 'accent')};`,
    `  --color-button-text: ${colorFor(workshop, name, 'accentText')};`,
  ].join('\n');
  const palette = workshop.swatches.map((swatch, index) => `  --palette-${index + 1}: ${swatch.hex};`).join('\n');
  return `/* Palette workshop · WCAG contrast uses opaque sRGB colors. */
:root {
${palette}
${themeLines('light')}
  color-scheme: light;
}

@media (prefers-color-scheme: dark) {
  :root {
${themeLines('dark').replace(/^ {2}/gm, '    ')}
    color-scheme: dark;
  }
}

/* Example usage */
body { background: var(--color-canvas); color: var(--color-text); }
button { background: var(--color-button); color: var(--color-button-text); }
`;
}
export type HarmonyName = 'complementary' | 'triadic' | 'analogous' | 'split-complementary' | 'monochromatic';
export type HarmonyColor = { hex: string; label: string };
export type HSL = { h: number; s: number; l: number };

export const harmonies: { name: HarmonyName; label: string; description: string }[] = [
  { name: 'complementary', label: 'Complementary', description: 'Opposite hues, 180° apart. A strong two-color contrast.' },
  { name: 'triadic', label: 'Triadic', description: 'Three hues, 120° apart. A balanced, colorful starting point.' },
  { name: 'analogous', label: 'Analogous', description: 'Neighboring hues, 30° apart. A quieter, connected palette.' },
  { name: 'split-complementary', label: 'Split complementary', description: 'Two hues beside the opposite, at 150° and 210°.' },
  { name: 'monochromatic', label: 'Monochromatic', description: 'One hue with lighter and darker tones.' },
];

/** HSL hue relationships are a design starting point, not perceptual color distances. */
export function toHSL(hex: string): HSL {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
  }
  return { h: (h + 360) % 360, s: delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1)), l };
}

export function fromHSL({ h, s, l }: HSL): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = Math.max(0, Math.min(1, s));
  const lightness = Math.max(0, Math.min(1, l));
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = lightness - chroma / 2;
  const sector = Math.floor(hue / 60);
  const rgb = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]][sector] ?? [0, 0, 0];
  return hexFromChannels(rgb.map((value) => (value + m) * 255));
}

export function harmonyColors(seed: string, mode: HarmonyName): HarmonyColor[] {
  const hex = normalizeHex(seed);
  if (!hex) throw new Error('Choose a valid seed color.');
  const hsl = toHSL(hex);
  if (mode === 'monochromatic') {
    return [
      { hex, label: 'Seed' },
      { hex: fromHSL({ ...hsl, l: hsl.l + (1 - hsl.l) * 0.48 }), label: 'Tint' },
      { hex: fromHSL({ ...hsl, l: hsl.l * 0.52 }), label: 'Shade' },
    ];
  }
  const offsets = {
    complementary: [{ offset: 180, label: 'Opposite' }],
    triadic: [{ offset: 120, label: '+120°' }, { offset: 240, label: '+240°' }],
    analogous: [{ offset: -30, label: '−30°' }, { offset: 30, label: '+30°' }],
    'split-complementary': [{ offset: 150, label: '+150°' }, { offset: 210, label: '+210°' }],
  }[mode];
  return [
    { hex, label: 'Seed' },
    ...offsets.map(({ offset, label }) => ({ hex: fromHSL({ ...hsl, h: hsl.h + offset }), label })),
  ];
}

/** Keep the original harmony colors; add independent role colors only when needed. */
export function buildPalette(seed: string, mode: HarmonyName): Workshop {
  const related = harmonyColors(seed, mode);
  const base = related[0];
  if (!base) throw new Error('A palette needs a seed.');
  const hsl = toHSL(base.hex);
  const canvas = fromHSL({ ...hsl, s: hsl.s * 0.18, l: 0.975 });
  const ink = fromHSL({ ...hsl, s: hsl.s * 0.35, l: 0.105 });
  const swatches: Swatch[] = [];
  const include = (hex: string, label: string): string => {
    const existing = swatches.find((swatch) => swatch.hex === hex);
    if (existing) return existing.id;
    const id = `c${swatches.length + 1}`;
    swatches.push({ id, hex, label });
    return id;
  };
  const canvasId = include(canvas, 'Light neutral');
  const inkId = include(ink, 'Dark neutral');
  for (const color of related) include(color.hex, color.label);
  // White-ish/black-ish neutrals always admit a 7:1 counterpart. Repairs are
  // quantized before checking, and never overwrite a seed or companion swatch.
  const lightButton = suggestColor(base.hex, canvas) ?? ink;
  const partner = related[1]?.hex ?? base.hex;
  const darkButton = suggestColor(partner, ink) ?? canvas;
  const lightButtonId = include(lightButton, 'Light button shade');
  const darkButtonId = include(darkButton, 'Dark button tint');
  return {
    swatches,
    themes: {
      light: { background: canvasId, foreground: inkId, accent: lightButtonId, accentText: canvasId },
      dark: { background: inkId, foreground: canvasId, accent: darkButtonId, accentText: inkId },
    },
    nextId: swatches.length + 1,
  };
}

const PROJECT_FORMAT = 'palette-workshop';
export const MAX_PROJECT_BYTES = 100_000;

/** Portable editable projects do not evaluate CSS, markup, or scripts. */
export function exportProject(workshop: Workshop): string {
  return JSON.stringify({ format: PROJECT_FORMAT, version: 1, swatches: workshop.swatches, themes: workshop.themes }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function importProject(text: string): Workshop {
  if (new TextEncoder().encode(text).length > MAX_PROJECT_BYTES) throw new Error('Use a palette file smaller than 100 KB.');
  let data: unknown;
  try { data = JSON.parse(text); }
  catch { throw new Error('This file is not valid JSON. Open a saved palette-workshop.json file.'); }
  if (!isRecord(data) || data['format'] !== PROJECT_FORMAT || data['version'] !== 1) {
    throw new Error('Use a Palette workshop project with version 1.');
  }
  if (!Array.isArray(data['swatches']) || data['swatches'].length < 2) {
    throw new Error('A palette file needs at least 2 colors.');
  }
  const swatches: Swatch[] = [];
  const ids = new Map<string, string>();
  for (const item of data['swatches'] as unknown[]) {
    if (!isRecord(item) || typeof item['id'] !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(item['id']) || ids.has(item['id'])) {
      throw new Error('The palette has an invalid or repeated color ID.');
    }
    const hex = typeof item['hex'] === 'string' ? normalizeHex(item['hex']) : null;
    if (!hex) throw new Error('Every palette color must use 3 or 6 hex digits.');
    const id = `c${swatches.length + 1}`;
    ids.set(item['id'], id);
    const label = typeof item['label'] === 'string' ? item['label'].trim().slice(0, 40) : '';
    swatches.push(label ? { id, hex, label } : { id, hex });
  }
  const sourceThemes = data['themes'];
  if (!isRecord(sourceThemes)) throw new Error('Both light and dark theme assignments are required.');
  const readTheme = (name: ThemeName): Theme => {
    const source = sourceThemes[name];
    if (!isRecord(source)) throw new Error(`The ${name} theme is missing.`);
    const theme = {} as Theme;
    for (const role of roles) {
      const originalId = source[role];
      const id = typeof originalId === 'string' ? ids.get(originalId) : undefined;
      if (!id) throw new Error(`The ${name} ${roleLabels[role].toLowerCase()} refers to a missing color.`);
      theme[role] = id;
    }
    return theme;
  };
  return { swatches, themes: { light: readTheme('light'), dark: readTheme('dark') }, nextId: swatches.length + 1 };
}

export type Swatch = { id: string; hex: string };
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
  if (!hex) return workshop;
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
  if (!workshop.swatches.some((swatch) => swatch.id === id)) return workshop;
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

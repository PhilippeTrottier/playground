import { blank, grow, height, recipes, starter, width } from './field.ts';
import type { Field, Recipe } from './field.ts';

export const forms = { jar: 'Jar', flask: 'Flask', cup: 'Cup' };
export type Form = keyof typeof forms;
export const inks = {
  lapis: ['Lapis', '#183d99', '#fff2d3'],
  ember: ['Ember', '#c5351f', '#ffdc97'],
  jade: ['Jade', '#00574c', '#aceac3'],
  mulberry: ['Mulberry', '#64214f', '#ffa499'],
  coal: ['Charcoal', '#24252b', '#f2e5d7'],
  iris: ['Iris', '#503087', '#c5bbff'],
} as const;
export type Ink = keyof typeof inks;
export type Settings = { form: Form; ink: Ink; recipe: Recipe; seed: number; density: number; reverse: boolean };
export type Tool = 'Turn' | 'Paint' | 'Erase';

function key<T extends string>(object: Record<T, unknown>, value: string | null, fallback: T): T {
  return value && Object.hasOwn(object, value) ? value as T : fallback;
}

export function readSettings(query: string): Settings {
  const q = new URLSearchParams(query);
  const seed = q.get('seed') ?? '';
  const density = q.get('density') ?? '';
  return {
    form: key(forms, q.get('form'), 'jar'),
    recipe: key(recipes, q.get('recipe'), 'maze'),
    ink: key(inks, q.get('ink'), 'lapis'),
    seed: /^\d{1,8}$/.test(seed) ? Number(seed) : 683,
    density: /^\d{1,3}$/.test(density) && Number(density) <= 100 ? Number(density) : 50,
    reverse: q.get('reverse') === '1',
  };
}

export function colors({ ink, reverse }: Settings) {
  const [, dark, light] = inks[ink];
  return reverse ? { foreground: light, background: dark } : { foreground: dark, background: light };
}

// Use the same quantized samples for linear filtering on the GPU and in PNGs.
export function encode(field: Field, bytes = new Uint8Array(width * height)) {
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.min(255, Math.round(field.b[i]! * 510));
  return bytes;
}

export function threshold(density: number) {
  return .49 - .0028 * density;
}

export function print(bytes: Uint8Array, settings: Settings, scale: number) {
  const { foreground, background } = colors(settings);
  const ink = parseInt(foreground.slice(1), 16);
  const base = parseInt(background.slice(1), 16);
  const data = new Uint8ClampedArray(width * height * 4 * scale * scale);
  const cutoff = threshold(settings.density) * 255;
  let index = 0;
  for (let y = 0; y < height * scale; y++) {
    const v = (y + .5) / scale - .5 + height;
    const row = Math.floor(v) % height * width;
    const next = (row + width) % bytes.length;
    const dy = v % 1;
    for (let x = 0; x < width * scale; x++) {
      const u = (x + .5) / scale - .5 + width;
      const left = Math.floor(u) % width;
      const right = (left + 1) % width;
      const dx = u % 1;
      const top = bytes[row + left]! * (1 - dx) + bytes[row + right]! * dx;
      const bottom = bytes[next + left]! * (1 - dx) + bytes[next + right]! * dx;
      const value = top + (bottom - top) * dy >= cutoff ? ink : base;
      data[index++] = value >> 16;
      data[index++] = (value >> 8) & 255;
      data[index++] = value & 255;
      data[index++] = 255;
    }
  }
  return data;
}

export function createCulture({ recipe, seed }: Settings) {
  let field = starter(recipe, seed);
  const scratch = blank();
  grow(field, scratch, recipe, recipes[recipe].age);
  const initial = { a: field.a.slice(), b: field.b.slice() };
  const history: Field[] = [];
  let fraction = 0;
  function remember() {
    history.push({ a: field.a.slice(), b: field.b.slice() });
    if (history.length > 12) history.shift();
  }
  return {
    get field() { return field; },
    get canUndo() { return history.length > 0; },
    remember,
    edit(action: 'Undo' | 'Reset' | 'Clear') {
      if (action === 'Undo') field = history.pop() ?? field;
      else {
        remember();
        field = action === 'Clear' ? blank() : { a: initial.a.slice(), b: initial.b.slice() };
      }
      fraction = 0;
    },
    advance(seconds: number) {
      fraction += Math.min(.08, seconds) * 100;
      const steps = Math.floor(fraction + 1e-8);
      grow(field, scratch, recipe, steps);
      fraction -= steps;
      return steps;
    },
  };
}

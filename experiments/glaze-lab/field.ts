// The glaze is a periodic, two-species Gray–Scott field. Row zero touches the lip.
export const width = 192;
export const height = 96;
const count = width * height;
export const recipes = {
  maze: { name: 'Maze', feed: .0545, kill: .062, dots: 146, age: 360 },
  pearl: { name: 'Pearls', feed: .03, kill: .062, dots: 125, age: 475 },
  coral: { name: 'Coral', feed: .022, kill: .051, dots: 34, age: 365 },
};
export type Recipe = keyof typeof recipes;
export type Point = { x: number; y: number };

export function blank() {
  return { a: new Float32Array(count).fill(1), b: new Float32Array(count) };
}
export type Field = ReturnType<typeof blank>;

// Wrap both axes, so an exported print can be tiled in any direction.
function stamp({ a, b }: Field, x: number, y: number, radius: number, erase: boolean, soften = false) {
  const extent = radius + (soften ? 1 : 0);
  for (let j = Math.ceil(y - extent); j <= y + extent; j++) {
    const row = ((j + height) % height) * width;
    for (let i = Math.ceil(x - extent); i <= x + extent; i++) {
      const distance = Math.hypot(i - x, j - y);
      if (distance > extent) continue;
      const index = row + (i + width) % width;
      // Subcell feathering keeps paused strokes smooth at print resolution.
      const amount = soften ? Math.min(1, (extent - distance) / 2) : 1;
      a[index] = a[index]! + ((erase ? 1 : .36) - a[index]!) * amount;
      b[index] = b[index]! + ((erase ? 0 : .31) - b[index]!) * amount;
    }
  }
}

export function stroke(field: Field, from: Point, to: Point, radius: number, erase: boolean, wrapStroke = true) {
  let dx = to.x - from.x;
  if (wrapStroke && Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
  const dy = to.y - from.y;
  // Top and bottom are distinct physical edges even though the chemistry wraps.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.min(1, radius * .45)));
  for (let i = 1; i <= steps; i++) {
    stamp(field, from.x + (i / steps) * dx, from.y + (i / steps) * dy, radius, erase, true);
  }
}

export function starter(recipe: Recipe, seed: number) {
  const field = blank();
  let state = seed;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < recipes[recipe].dots; i++) {
    stamp(field, random() * width, random() * height, 1.7 + 2.2 * random(), false);
  }
  return field;
}

// Reuse one scratch pair and swap buffers. A unit time step uses a nine-point
// Laplacian (0.2 orthogonal, 0.05 diagonal) and diffusivities 0.56 and 0.28.
export function grow(field: Field, scratch: Field, recipe: Recipe, steps: number) {
  const { feed, kill } = recipes[recipe];
  for (let step = 0; step < steps; step++) {
    const { a, b } = field;
    for (let row = 0; row < count; row += width) {
      const above = row === 0 ? count - width : row - width;
      const below = row === count - width ? 0 : row + width;
      for (let x = 0; x < width; x++) {
        const left = x === 0 ? width - 1 : x - 1;
        const right = x === width - 1 ? 0 : x + 1;
        const i = row + x;
        const u = a[i]!, v = b[i]!;
        const reaction = u * v * v;
        const avgA = .2 * (a[row + left]! + a[row + right]! + a[above + x]! + a[below + x]!)
          + .05 * (a[above + left]! + a[above + right]! + a[below + left]! + a[below + right]!);
        const avgB = .2 * (b[row + left]! + b[row + right]! + b[above + x]! + b[below + x]!)
          + .05 * (b[above + left]! + b[above + right]! + b[below + left]! + b[below + right]!);
        scratch.a[i] = u + .56 * (avgA - u) - reaction + feed * (1 - u);
        scratch.b[i] = v + .28 * (avgB - v) + reaction - (kill + feed) * v;
      }
    }
    field.a = scratch.a;
    field.b = scratch.b;
    scratch.a = a;
    scratch.b = b;
  }
}

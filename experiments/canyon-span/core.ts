export type Material = 'timber' | 'steel';
export type Joint = { x: number; y: number };
export type Member = { a: number; b: number; name: string };
export type Site = { name: string; note: string; panels: number; budget: number; load: number; hint: string };

export const sites: Site[] = [
  { name: 'Juniper creek', note: 'A light delivery on a short span', panels: 3, budget: 72, load: 42, hint: 'Triangles carry the load. A lone upright cannot brace a road.' },
  { name: 'Copper gorge', note: 'A longer span, a heavier payload', panels: 4, budget: 110, load: 58, hint: 'The middle of a longer span needs help. Join the upper chords.' },
  { name: 'Sunset pass', note: 'One last, fully loaded crossing', panels: 5, budget: 164, load: 78, hint: 'Steel resists compression well. Spend it where the stress gathers.' },
];
export const materials = {
  timber: { name: 'Timber', color: '#f7b449', stiffness: 11000, tension: 75, compression: 48, price: 3 },
  steel: { name: 'Steel', color: '#24c9ce', stiffness: 33000, tension: 210, compression: 145, price: 7 },
};
export function joints(site: Site): Joint[] {
  return [
    ...Array.from({ length: site.panels + 1 }, (_, i) => ({ x: i * 2, y: 0 })),
    ...Array.from({ length: site.panels - 1 }, (_, i) => ({ x: (i + 1) * 2, y: 2 })),
  ];
}
export function members(site: Site): Member[] {
  const result: Member[] = [];
  for (let i = 1; i < site.panels; i++) {
    const top = site.panels + i;
    result.push({ a: i - 1, b: top, name: `Bay ${i} · rising brace` });
    result.push({ a: i, b: top, name: `Bay ${i} · upright` });
    result.push({ a: top, b: i + 1, name: `Bay ${i} · falling brace` });
  }
  for (let i = 1; i < site.panels - 1; i++) result.push({ a: site.panels + i, b: site.panels + i + 1, name: `Upper link ${i}` });
  return result;
}
export type Design = (Material | null)[];
export function emptyDesign(site: Site): Design { return members(site).map(() => null); }
export function memberCost(site: Site, index: number, material: Material): number {
  const nodes = joints(site);
  const member = members(site)[index];
  if (!member) return 0;
  const a = nodes[member.a]!; const b = nodes[member.b]!;
  return Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * materials[material].price);
}
export function cost(site: Site, design: Design): number {
  return design.reduce((sum, material, i) => sum + (material ? memberCost(site, i, material) : 0), 0);
}

function solve(matrix: number[][], forces: number[]): number[] {
  const a = matrix.map((row, i) => [...row, forces[i]!]);
  const size = a.length;
  for (let i = 0; i < size; i++) {
    let pivot = i;
    for (let j = i + 1; j < size; j++) if (Math.abs(a[j]![i]!) > Math.abs(a[pivot]![i]!)) pivot = j;
    [a[i], a[pivot]] = [a[pivot]!, a[i]!];
    const divisor = a[i]![i]!;
    if (Math.abs(divisor) < 1e-10) return Array<number>(size).fill(0);
    for (let k = i; k <= size; k++) a[i]![k] = a[i]![k]! / divisor;
    for (let j = i + 1; j < size; j++) {
      const factor = a[j]![i]!;
      for (let k = i; k <= size; k++) a[j]![k] = a[j]![k]! - factor * a[i]![k]!;
    }
  }
  const result = Array<number>(size).fill(0);
  for (let i = size - 1; i >= 0; i--) {
    result[i] = a[i]![size]!;
    for (let j = i + 1; j < size; j++) result[i] = result[i]! - a[i]![j]! * result[j]!;
  }
  return result;
}

export type LoadFrame = { x: number; displacement: Joint[]; stress: number[]; deckStress: number[]; peak: number; weak: number; reason: string };
// A small linear elastic 2D model: axial truss bars plus bending stiffness in the road.
// The visual bridge has two identical sides; these constants describe the pair together.
export function loadFrame(site: Site, design: Design, x: number): LoadFrame {
  const nodes = joints(site); const bars = members(site); const count = nodes.length * 2;
  const matrix = Array.from({ length: count }, () => Array<number>(count).fill(0));
  const forces = Array<number>(count).fill(0);
  function stiffness(indices: number[], direction: number[], value: number) {
    for (let i = 0; i < indices.length; i++) for (let j = 0; j < indices.length; j++) {
      const row = matrix[indices[i]!]!;
      row[indices[j]!] = row[indices[j]!]! + direction[i]! * direction[j]! * value;
    }
  }
  function axial(a: number, b: number, value: number) {
    const dx = nodes[b]!.x - nodes[a]!.x; const dy = nodes[b]!.y - nodes[a]!.y;
    const length = Math.hypot(dx, dy);
    stiffness([a * 2, a * 2 + 1, b * 2, b * 2 + 1], [-dx / length, -dy / length, dx / length, dy / length], value / length);
  }
  for (let i = 0; i < site.panels; i++) axial(i, i + 1, 18000);
  for (let i = 1; i < site.panels; i++) {
    stiffness([(i - 1) * 2 + 1, i * 2 + 1, (i + 1) * 2 + 1], [1, -2, 1], 140);
    forces[i * 2 + 1] = -2;
  }
  for (const [i, material] of design.entries()) if (material && bars[i]) axial(bars[i].a, bars[i].b, materials[material].stiffness);
  // Two axles make the load travel continuously between the visible road joints.
  for (const axle of [x - .35, x + .35]) {
    const position = Math.max(0, Math.min(site.panels, axle / 2));
    const left = Math.min(site.panels - 1, Math.floor(position)); const fraction = position - left;
    forces[left * 2 + 1] = forces[left * 2 + 1]! - site.load * .5 * (1 - fraction);
    forces[(left + 1) * 2 + 1] = forces[(left + 1) * 2 + 1]! - site.load * .5 * fraction;
  }
  const fixed = new Set([0, 1, site.panels * 2 + 1]);
  const free = Array.from({ length: count }, (_, i) => i).filter((i) => !fixed.has(i));
  // A negligible regularizer keeps unused/dangling joints numerically harmless.
  const reduced = free.map((i) => free.map((j) => matrix[i]![j]! + (i === j ? .0000001 : 0)));
  const solution = solve(reduced, free.map((i) => forces[i]!));
  const displacement = nodes.map(() => ({ x: 0, y: 0 }));
  free.forEach((dof, i) => { const node = displacement[Math.floor(dof / 2)]!; if (dof % 2) node.y = solution[i]!; else node.x = solution[i]!; });
  const stress = bars.map((bar, i) => {
    const material = design[i]; if (!material) return 0;
    const a = nodes[bar.a]!; const b = nodes[bar.b]!;
    const dx = b.x - a.x; const dy = b.y - a.y; const length = Math.hypot(dx, dy);
    const da = displacement[bar.a]!; const db = displacement[bar.b]!;
    const force = materials[material].stiffness / length * ((db.x - da.x) * dx / length + (db.y - da.y) * dy / length);
    const limit = force >= 0 ? materials[material].tension : materials[material].compression * (2 / length) ** 2;
    return Math.abs(force) / limit;
  });
  const deckStress = Array.from({ length: site.panels - 1 }, (_, i) => {
    const curvature = displacement[i]!.y - 2 * displacement[i + 1]!.y + displacement[i + 2]!.y;
    return Math.abs(curvature) * 140 / 25;
  });
  const sag = Math.max(...displacement.slice(0, site.panels + 1).map((d) => Math.abs(d.y))) / .22;
  const peak = Math.max(sag, ...stress, ...deckStress);
  const weak = stress.indexOf(Math.max(...stress));
  const reason = peak === sag ? 'The road sagged too far.' : peak === Math.max(...deckStress) ? 'A road panel bent beyond its limit.' : `Member ${weak + 1}: ${bars[weak]!.name.toLowerCase()} ${stress[weak]! > 1 ? 'exceeded its strength' : 'carries the highest load'}.`;
  return { x, displacement, stress, deckStress, peak, weak, reason };
}

export const crossingSeconds = 8;
export type Trial = { frames: LoadFrame[]; failure: number | null; peak: number };
export function evaluate(site: Site, design: Design): Trial {
  const frames = Array.from({ length: 81 }, (_, i) => loadFrame(site, design, i / 80 * site.panels * 2));
  const failure = frames.findIndex((frame) => frame.peak > 1);
  return { frames, failure: failure < 0 ? null : failure, peak: Math.max(...frames.map((frame) => frame.peak)) };
}
export type Game = { site: number; design: Design; mode: 'build' | 'running' | 'won' | 'lost'; elapsed: number; paused: boolean; trial: Trial | null; attempts: number; history: Design[] };
export function createGame(site = 0): Game {
  const safeSite = Number.isInteger(site) && site >= 0 && site < sites.length ? site : 0;
  return { site: safeSite, design: emptyDesign(sites[safeSite]!), mode: 'build', elapsed: 0, paused: false, trial: null, attempts: 0, history: [] };
}
export type Action = { type: 'fit'; index: number; material: Material | null } | { type: 'test' | 'pause' | 'revise' | 'reset' | 'undo' };
export function act(game: Game, action: Action): Game {
  if (action.type === 'reset') return { ...createGame(game.site), attempts: game.attempts };
  if (action.type === 'revise') return { ...game, mode: 'build', elapsed: 0, paused: false, trial: null };
  if (action.type === 'pause') return game.mode === 'running' ? { ...game, paused: !game.paused } : game;
  if (game.mode !== 'build') return game;
  if (action.type === 'undo') {
    const previous = game.history.at(-1);
    return previous ? { ...game, design: previous, history: game.history.slice(0, -1) } : game;
  }
  const site = sites[game.site]!;
  if (action.type === 'test') {
    if (cost(site, game.design) > site.budget) return game;
    return { ...game, trial: evaluate(site, game.design), mode: 'running', elapsed: 0, paused: false, attempts: game.attempts + 1 };
  }
  if (action.type !== 'fit' || action.index < 0 || action.index >= game.design.length || !Number.isInteger(action.index) || game.design[action.index] === action.material) return game;
  const design = [...game.design]; design[action.index] = action.material;
  return { ...game, design, history: [...game.history.slice(-59), game.design] };
}
export function advance(game: Game, seconds: number): Game {
  if (game.mode !== 'running' || game.paused || !Number.isFinite(seconds) || seconds <= 0) return game;
  const end = game.trial!.failure === null ? crossingSeconds : game.trial!.failure / 80 * crossingSeconds;
  const elapsed = Math.min(end, game.elapsed + seconds);
  return { ...game, elapsed, mode: elapsed >= end ? game.trial!.failure === null ? 'won' : 'lost' : 'running' };
}
export function currentFrame(game: Game): LoadFrame | null {
  if (!game.trial) return null;
  return game.trial.frames[Math.min(80, Math.round(game.elapsed / crossingSeconds * 80))]!;
}

import { surveyBudgets } from './contracts.ts';
export type Material = 'timber' | 'steel';
export type Joint = { x: number; y: number; label?: string };
export type Member = { a: number; b: number; name: string };
export type Site = { seed: number; name: string; note: string; panels: number; budget: number; load: number; upper: number; lower: number; blockedUpper: number[]; blockedLower: number[]; palette: number };

const routes = [
  { name: 'Juniper creek', panels: 3, upper: 2, lower: 1.6, load: 42, budget: 74, note: 'Short span · upper and lower joints' },
  { name: 'Copper gorge', panels: 4, upper: 2, lower: 2.6, load: 58, budget: 112, note: 'Deep lower truss · heavier delivery' },
  { name: 'Sunset pass', panels: 5, upper: 2.6, lower: 2, load: 72, budget: 170, note: 'Long span · two levels to work with' },
  { name: 'Ferry narrows', panels: 4, upper: 2.4, lower: 0, load: 52, budget: 104, note: 'Boat channel · keep the underside clear' },
  { name: 'Low arch', panels: 4, upper: 0, lower: 2.4, load: 52, budget: 104, note: 'Low flight path · build below the road' },
  { name: 'Broken shelf', panels: 5, upper: 2.2, lower: 2.4, load: 64, budget: 168, note: 'Rock shelf blocks one lower joint' },
  { name: 'Long reach', panels: 6, upper: 2.8, lower: 2.4, load: 66, budget: 268, note: 'Longest span · long bars cost more' },
  { name: 'Eagle notch', panels: 5, upper: 2.4, lower: 2.2, load: 64, budget: 184, note: 'One upper joint is out of reach' },
];
const siteCache = new Map<number, Site>();
const nodeCache = new WeakMap<Site, Joint[]>();
const barCache = new WeakMap<Site, Member[]>();
export function siteFor(seed = 0): Site {
  const safe = Number.isInteger(seed) && seed >= 0 && seed < 120 ? seed : 0;
  const cached = siteCache.get(safe); if (cached) return cached;
  const route = routes[safe % routes.length]!;
  const variation = Math.floor(safe / routes.length) % 5;
  const site: Site = { ...route, seed: safe, load: route.load + variation * 3 - (safe % 8 === 3 ? Math.floor(safe / 40) * 5 : 0), budget: surveyBudgets[safe] ?? route.budget + variation * 5,
    upper: route.upper ? route.upper + (Math.floor(safe / 40) % 3) * .2 : 0,
    lower: route.lower ? route.lower + (Math.floor(safe / 40) % 3) * .2 : 0,
    blockedUpper: safe % 8 === 7 ? [2 + Math.floor(safe / 8) % 2] : [],
    blockedLower: safe % 8 === 5 ? [2 + Math.floor(safe / 8) % 2] : [], palette: safe % 4 };
  siteCache.set(safe, site); return site;
}
export const sites = routes.map((_, i) => siteFor(i));
export const materials = {
  timber: { name: 'Timber', color: '#f7b449', stiffness: 11000, tension: 75, compression: 48, price: 3 },
  steel: { name: 'Steel', color: '#24c9ce', stiffness: 33000, tension: 210, compression: 145, price: 7 },
};
export function joints(site: Site): Joint[] {
  const cached = nodeCache.get(site); if (cached) return cached;
  const result: Joint[] = Array.from({ length: site.panels + 1 }, (_, i) => ({ x: i * 2, y: 0, label: `Road ${i + 1}` }));
  for (const [height, blocked, label] of [[site.upper, site.blockedUpper, 'Upper'], [-site.lower, site.blockedLower, 'Lower']] as const) {
    if (!height) continue;
    for (let i = 1; i < site.panels; i++) if (!blocked.includes(i)) result.push({ x: i * 2, y: height, label: `${label} ${i}` });
  }
  nodeCache.set(site, result); return result;
}
export function members(site: Site): Member[] {
  const cached = barCache.get(site); if (cached) return cached;
  const nodes = joints(site); const result: Member[] = [];
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) {
    if (a <= site.panels && b <= site.panels) continue;
    const left = nodes[a]!; const right = nodes[b]!;
    if (Math.hypot(left.x - right.x, left.y - right.y) > 4.8) continue;
    // A bar cannot pass through a third joint. Crossing bars join only at their ends.
    if (nodes.some((node, i) => i !== a && i !== b && Math.abs((node.x - left.x) * (right.y - left.y) - (node.y - left.y) * (right.x - left.x)) < .001 && (node.x - left.x) * (node.x - right.x) + (node.y - left.y) * (node.y - right.y) < 0)) continue;
    result.push({ a, b, name: `${left.label} – ${right.label}` });
  }
  barCache.set(site, result); return result;
}
export type Design = (Material | null)[];
export function emptyDesign(site: Site): Design { return members(site).map(() => null); }
export function memberIndex(site: Site, a: number, b: number) { return members(site).findIndex((bar) => bar.a === Math.min(a, b) && bar.b === Math.max(a, b)); }
export function memberCost(site: Site, index: number, material: Material): number {
  const nodes = joints(site); const member = members(site)[index]; if (!member) return 0;
  const a = nodes[member.a]!; const b = nodes[member.b]!;
  return Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * materials[material].price);
}
export function cost(site: Site, design: Design): number { return design.reduce((sum, material, i) => sum + (material ? memberCost(site, i, material) : 0), 0); }

function solve(matrix: number[][], forces: number[]): number[] {
  const a = matrix.map((row, i) => [...row, forces[i]!]); const size = a.length;
  for (let i = 0; i < size; i++) {
    let pivot = i;
    for (let j = i + 1; j < size; j++) if (Math.abs(a[j]![i]!) > Math.abs(a[pivot]![i]!)) pivot = j;
    [a[i], a[pivot]] = [a[pivot]!, a[i]!];
    const divisor = a[i]![i]!; if (Math.abs(divisor) < 1e-10) return Array<number>(size).fill(0);
    for (let k = i; k <= size; k++) a[i]![k] = a[i]![k]! / divisor;
    for (let j = i + 1; j < size; j++) { const factor = a[j]![i]!; for (let k = i; k <= size; k++) a[j]![k] = a[j]![k]! - factor * a[i]![k]!; }
  }
  const result = Array<number>(size).fill(0);
  for (let i = size - 1; i >= 0; i--) { result[i] = a[i]![size]!; for (let j = i + 1; j < size; j++) result[i] = result[i]! - a[i]![j]! * result[j]!; }
  return result;
}
export type LoadFrame = { x: number; displacement: Joint[]; stress: number[]; deckStress: number[]; peak: number; weak: number; failureKind: 'member' | 'deck'; failureJoint: number; reason: string };
export function loadFrame(site: Site, design: Design, x: number): LoadFrame {
  const nodes = joints(site); const bars = members(site); const count = nodes.length * 2;
  const matrix = Array.from({ length: count }, () => Array<number>(count).fill(0)); const forces = Array<number>(count).fill(0);
  function stiffness(indices: number[], direction: number[], value: number) {
    for (let i = 0; i < indices.length; i++) for (let j = 0; j < indices.length; j++) { const row = matrix[indices[i]!]!; row[indices[j]!] = row[indices[j]!]! + direction[i]! * direction[j]! * value; }
  }
  function axial(a: number, b: number, value: number) {
    const dx = nodes[b]!.x - nodes[a]!.x; const dy = nodes[b]!.y - nodes[a]!.y; const length = Math.hypot(dx, dy);
    stiffness([a * 2, a * 2 + 1, b * 2, b * 2 + 1], [-dx / length, -dy / length, dx / length, dy / length], value / length);
  }
  for (let i = 0; i < site.panels; i++) axial(i, i + 1, 18000);
  for (let i = 1; i < site.panels; i++) { stiffness([(i - 1) * 2 + 1, i * 2 + 1, (i + 1) * 2 + 1], [1, -2, 1], 140); forces[i * 2 + 1] = -2; }
  for (const [i, material] of design.entries()) if (material && bars[i]) axial(bars[i].a, bars[i].b, materials[material].stiffness);
  for (const axle of [x - .35, x + .35]) {
    const position = Math.max(0, Math.min(site.panels, axle / 2)); const left = Math.min(site.panels - 1, Math.floor(position)); const fraction = position - left;
    forces[left * 2 + 1] = forces[left * 2 + 1]! - site.load * .5 * (1 - fraction);
    forces[(left + 1) * 2 + 1] = forces[(left + 1) * 2 + 1]! - site.load * .5 * fraction;
  }
  const fixed = new Set([0, 1, site.panels * 2 + 1]); const free = Array.from({ length: count }, (_, i) => i).filter((i) => !fixed.has(i));
  const reduced = free.map((i) => free.map((j) => matrix[i]![j]! + (i === j ? .0000001 : 0)));
  const solution = solve(reduced, free.map((i) => forces[i]!)); const displacement = nodes.map(() => ({ x: 0, y: 0 }));
  free.forEach((dof, i) => { const node = displacement[Math.floor(dof / 2)]!; if (dof % 2) node.y = solution[i]!; else node.x = solution[i]!; });
  const stress = bars.map((bar, i) => {
    const material = design[i]; if (!material) return 0;
    const a = nodes[bar.a]!; const b = nodes[bar.b]!; const dx = b.x - a.x; const dy = b.y - a.y; const length = Math.hypot(dx, dy);
    const da = displacement[bar.a]!; const db = displacement[bar.b]!;
    const force = materials[material].stiffness / length * ((db.x - da.x) * dx / length + (db.y - da.y) * dy / length);
    const limit = force >= 0 ? materials[material].tension : materials[material].compression * (2 / length) ** 2;
    return Math.abs(force) / limit;
  });
  const deckStress = Array.from({ length: site.panels - 1 }, (_, i) => Math.abs(displacement[i]!.y - 2 * displacement[i + 1]!.y + displacement[i + 2]!.y) * 140 / 25);
  const sags = displacement.slice(0, site.panels + 1).map((d) => Math.abs(d.y) / .22);
  const sag = Math.max(...sags); const peak = Math.max(sag, ...stress, ...deckStress); const weak = stress.indexOf(Math.max(...stress));
  const failureKind = peak === sag || peak === Math.max(...deckStress) ? 'deck' : 'member';
  const failureJoint = peak === sag ? sags.indexOf(sag) : deckStress.indexOf(Math.max(...deckStress)) + 1;
  const reason = failureKind === 'deck' ? peak === sag ? `Road joint ${failureJoint + 1} sagged too far.` : `The deck bent at road joint ${failureJoint + 1}.` : `${bars[weak]!.name} ${stress[weak]! > 1 ? 'exceeded its strength' : 'carries the highest load'}.`;
  return { x, displacement, stress, deckStress, peak, weak, failureKind, failureJoint, reason };
}
export const crossingSeconds = 8;
export const approachSeconds = .7;
export const collapseSeconds = 2.2;
export type Trial = { frames: LoadFrame[]; failure: number | null; peak: number };
export function evaluate(site: Site, design: Design): Trial {
  const frames = Array.from({ length: 81 }, (_, i) => loadFrame(site, design, i / 80 * site.panels * 2)); const failure = frames.findIndex((frame) => frame.peak > 1);
  return { frames, failure: failure < 0 ? null : failure, peak: Math.max(...frames.map((frame) => frame.peak)) };
}
export type Game = { site: number; design: Design; mode: 'build' | 'running' | 'collapsing' | 'won' | 'lost'; elapsed: number; collapse: number; paused: boolean; trial: Trial | null; attempts: number; history: Design[] };
export function createGame(seed = 0): Game {
  const site = siteFor(seed); return { site: site.seed, design: emptyDesign(site), mode: 'build', elapsed: 0, collapse: 0, paused: false, trial: null, attempts: 0, history: [] };
}
export type Action = { type: 'fit'; index: number; material: Material | null } | { type: 'test' | 'pause' | 'revise' | 'reset' | 'undo' };
export function act(game: Game, action: Action): Game {
  if (action.type === 'reset') return { ...createGame(game.site), attempts: game.attempts };
  if (action.type === 'revise') return { ...game, mode: 'build', elapsed: 0, collapse: 0, paused: false, trial: null };
  if (action.type === 'pause') return game.mode === 'running' || game.mode === 'collapsing' ? { ...game, paused: !game.paused } : game;
  if (game.mode !== 'build') return game;
  if (action.type === 'undo') { const previous = game.history.at(-1); return previous ? { ...game, design: previous, history: game.history.slice(0, -1) } : game; }
  const site = siteFor(game.site);
  if (action.type === 'test') { if (cost(site, game.design) > site.budget) return game; return { ...game, trial: evaluate(site, game.design), mode: 'running', elapsed: 0, collapse: 0, paused: false, attempts: game.attempts + 1 }; }
  if (action.type !== 'fit' || action.index < 0 || action.index >= game.design.length || !Number.isInteger(action.index) || game.design[action.index] === action.material) return game;
  const design = [...game.design]; design[action.index] = action.material; return { ...game, design, history: [...game.history.slice(-79), game.design] };
}
export function advance(game: Game, seconds: number): Game {
  if ((game.mode !== 'running' && game.mode !== 'collapsing') || game.paused || !Number.isFinite(seconds) || seconds <= 0) return game;
  if (game.mode === 'collapsing') { const collapse = Math.min(collapseSeconds, game.collapse + seconds); return { ...game, collapse, mode: collapse >= collapseSeconds ? 'lost' : 'collapsing' }; }
  const end = approachSeconds + (game.trial!.failure === null ? crossingSeconds : game.trial!.failure / 80 * crossingSeconds);
  const elapsed = Math.min(end, game.elapsed + seconds);
  if (elapsed < end) return { ...game, elapsed };
  if (game.trial!.failure === null) return { ...game, elapsed, mode: 'won' };
  return advance({ ...game, elapsed, mode: 'collapsing' }, Math.max(0, seconds - (end - game.elapsed)));
}
export function currentFrame(game: Game): LoadFrame | null { return game.trial?.frames[Math.min(80, Math.round(Math.max(0, game.elapsed - approachSeconds) / crossingSeconds * 80))] ?? null; }

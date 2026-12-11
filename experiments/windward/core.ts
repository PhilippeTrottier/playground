export type Piece = 'open' | 'truss' | 'collar';
export interface Floor { piece: Piece; shift: number }
export interface Site { name: string; subtitle: string; floors: number; budget: number; gusts: number[]; hint: string; color: string }
export interface Load { floor: number; moment: number; ratio: number; direction: number }
export interface Report { loads: Load[]; peak: number; weakFloor: number; gust: number; safe: boolean }
export interface Game { site: number; floors: Floor[]; mode: 'build' | 'test' | 'won' | 'lost'; elapsed: number; paused: boolean; report: Report | null; attempts: number }
export type Action = { type: 'piece'; floor: number; piece: Piece } | { type: 'shift'; floor: number; shift: number } | { type: 'test' } | { type: 'pause' } | { type: 'revise' } | { type: 'reset' };

export const pieces: Record<Piece, { name: string; cost: number; mass: number; area: number; strength: number; color: string; description: string }> = {
  open: { name: 'Open frame', cost: 1, mass: 1, area: .65, strength: 4.8, color: '#25b6bc', description: 'Light & economical' },
  truss: { name: 'Cross truss', cost: 2, mass: 1.4, area: .75, strength: 11.5, color: '#ffb74c', description: 'Braced for bending' },
  collar: { name: 'Stone collar', cost: 3, mass: 3.4, area: .35, strength: 21, color: '#a9a2ff', description: 'Strong, heavy & sheltered' },
};

export const sites: Site[] = [
  { name: 'First light', subtitle: 'A gentle sea breeze', floors: 4, budget: 6, gusts: [2.1], hint: 'The bottom floor carries every floor above it. Start by reinforcing the base.', color: '#25b6bc' },
  { name: 'Trade winds', subtitle: 'Build into the breeze', floors: 5, budget: 7, gusts: [1.7], hint: 'A small lean toward the incoming wind can offset its push. Every shift is relative to the floor below.', color: '#ffa84c' },
  { name: 'Crosswind', subtitle: 'Two sides of the same storm', floors: 5, budget: 9, gusts: [1.8, -1.5], hint: 'The wind changes direction. A dramatic lean may survive one gust and fail the next.', color: '#a9a2ff' },
  { name: 'Headland', subtitle: 'A taller order', floors: 6, budget: 11, gusts: [2.0, -1.7], hint: 'Collars resist bending but their weight loads the floors below. Use them deliberately.', color: '#ff7f96' },
  { name: 'Last beacon', subtitle: 'Seven floors. One wild coast.', floors: 7, budget: 13, gusts: [2.2, -1.8, 2.5], hint: 'Plan for the strongest gust, then check the reverse wind. A balanced base leaves room for a light crown.', color: '#a7d75e' },
];

export const gustSeconds = 2.4;
export function createGame(site = 0): Game {
  const index = Number.isInteger(site) && site >= 0 && site < sites.length ? site : 0;
  return { site: index, floors: Array.from({ length: sites[index]!.floors }, () => ({ piece: 'open', shift: 0 })), mode: 'build', elapsed: 0, paused: false, report: null, attempts: 0 };
}
export function cost(floors: Floor[]): number { return floors.reduce((sum, floor) => sum + pieces[floor.piece].cost, 0); }
export function positions(floors: Floor[]): number[] {
  let x = 0;
  return floors.map((floor) => { x += floor.shift * .42; return x; });
}

// A transparent structural puzzle model, not a general engineering solver.
// Each connection carries the bending moment from gravity and wind above it.
export function evaluate(floors: Floor[], gust: number): Report {
  const x = positions(floors);
  const loads = floors.map((floor, i): Load => {
    const base = i === 0 ? 0 : x[i - 1]!;
    let moment = 0;
    for (let j = i; j < floors.length; j++) {
      const p = pieces[floors[j]!.piece];
      const crown = j === floors.length - 1 ? .7 : 0;
      moment += (p.mass + crown) * (x[j]! - base) + gust * .45 * p.area * (j - i + .65);
    }
    return { floor: i, moment: Math.abs(moment), ratio: Math.abs(moment) / pieces[floor.piece].strength, direction: Math.sign(moment) };
  });
  const weakest = loads.reduce<Load | undefined>((a, b) => !a || b.ratio > a.ratio ? b : a, undefined);
  return { loads, peak: weakest?.ratio ?? 0, weakFloor: weakest?.floor ?? 0, gust, safe: (weakest?.ratio ?? 0) <= 1 };
}
export function forecast(game: Game): Report {
  return sites[game.site]!.gusts.map((gust) => evaluate(game.floors, gust)).reduce((a, b) => b.peak > a.peak ? b : a);
}
export function act(game: Game, action: Action): Game {
  if (action.type === 'reset') return createGame(game.site);
  if (action.type === 'pause') return game.mode === 'test' ? { ...game, paused: !game.paused } : game;
  if (action.type === 'revise') return { ...game, mode: 'build', elapsed: 0, paused: false, report: null };
  if (game.mode !== 'build') return game;
  if (action.type === 'test') {
    if (cost(game.floors) > sites[game.site]!.budget) return game;
    return { ...game, mode: 'test', elapsed: 0, paused: false, report: evaluate(game.floors, sites[game.site]!.gusts[0]!), attempts: game.attempts + 1 };
  }
  if (!Number.isInteger(action.floor) || !game.floors[action.floor]) return game;
  const floors = game.floors.map((floor) => ({ ...floor }));
  if (action.type === 'piece') {
    if (!Object.hasOwn(pieces, action.piece)) return game;
    floors[action.floor]!.piece = action.piece;
  } else {
    if (!Number.isInteger(action.shift) || Math.abs(action.shift) > 1) return game;
    floors[action.floor]!.shift = action.shift;
  }
  return { ...game, floors };
}
export function advance(game: Game, seconds: number): Game {
  if (game.mode !== 'test' || game.paused || !Number.isFinite(seconds) || seconds <= 0) return game;
  const duration = sites[game.site]!.gusts.length * gustSeconds;
  const elapsed = Math.min(duration, game.elapsed + seconds);
  // Inspect every crossed gust so a large headless step cannot skip a failure.
  let report = game.report!;
  for (let i = Math.floor(game.elapsed / gustSeconds); i <= Math.min(sites[game.site]!.gusts.length - 1, Math.floor(elapsed / gustSeconds)); i++) {
    report = evaluate(game.floors, sites[game.site]!.gusts[i]!);
    if (!report.safe && elapsed >= i * gustSeconds + 1.5) return { ...game, elapsed: i * gustSeconds + 1.5, mode: 'lost', report };
  }
  return { ...game, elapsed, report, mode: elapsed >= duration ? 'won' : 'test' };
}
export function snapshot(game: Game): string {
  const peak = forecast(game);
  return `${sites[game.site]!.name}: ${game.mode}, ${cost(game.floors)}/${sites[game.site]!.budget} bolts, peak ${Math.round(peak.peak * 100)}% at floor ${peak.weakFloor + 1}; ${game.floors.map((f) => `${f.piece}:${f.shift}`).join(' ')}`;
}

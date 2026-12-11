export type Piece = 'open' | 'truss' | 'collar';
export interface Floor { piece: Piece; shift: number }
export interface Site { name: string; subtitle: string; floors: number; budget: number; gusts: number[]; color: string; reach: number; payload: number; exposure: number[] }
export interface Load { floor: number; moment: number; ratio: number; direction: number }
export interface Report { loads: Load[]; peak: number; weakFloor: number; gust: number; safe: boolean }
export interface Game { site: number; seed: number; floors: Floor[]; mode: 'build' | 'test' | 'won' | 'lost'; elapsed: number; paused: boolean; report: Report | null; attempts: number }
export type Action = { type: 'piece'; floor: number; piece: Piece } | { type: 'shift'; floor: number; shift: number } | { type: 'test' } | { type: 'pause' } | { type: 'revise' } | { type: 'reset' };

export const pieces: Record<Piece, { name: string; cost: number; mass: number; area: number; strength: number; color: string; description: string }> = {
  open: { name: 'Open frame', cost: 1, mass: 1, area: .65, strength: 4.8, color: '#25b6bc', description: 'Light & economical' },
  truss: { name: 'Cross truss', cost: 2, mass: 1.4, area: .75, strength: 11.5, color: '#ffb74c', description: 'Braced for bending' },
  collar: { name: 'Stone collar', cost: 3, mass: 3.4, area: .35, strength: 21, color: '#a9a2ff', description: 'Strong, heavy & sheltered' },
};

export const sites: Site[] = [
  { name: 'Sandbar', subtitle: 'Shallow water · light lantern', floors: 4, budget: 6, gusts: [2.1], color: '#25b6bc', reach: 0, payload: .7, exposure: [1, 1, 1, 1] },
  { name: 'Copper stack', subtitle: 'Open sea · offset lantern berth', floors: 5, budget: 8, gusts: [1.8, 2.3], color: '#ffa84c', reach: -.84, payload: .9, exposure: [.65, .8, 1, 1, 1] },
  { name: 'Twin harbors', subtitle: 'Sheltered base · reversing squalls', floors: 5, budget: 9, gusts: [1.9, -1.7], color: '#a9a2ff', reach: .42, payload: 1.2, exposure: [.5, .65, .85, 1, 1] },
  { name: 'Rose cliffs', subtitle: 'Tall bluff · heavy fog lens', floors: 6, budget: 12, gusts: [2, -1.8], color: '#ff7f96', reach: -.42, payload: 1.8, exposure: [.5, .7, .9, 1, 1, 1] },
  { name: 'Polar reach', subtitle: 'Seven floors · exposed crown', floors: 7, budget: 15, gusts: [2.2, -1.8, 2.5], color: '#a7d75e', reach: .84, payload: 1.1, exposure: [.65, .8, .9, 1, 1, 1, 1] },
];

export const gustSeconds = 2.4;
export function createGame(site = 0, seed = 0): Game {
  const index = Number.isInteger(site) && site >= 0 && site < sites.length ? site : 0;
  return { site: index, seed: Number.isInteger(seed) && seed >= 0 && seed <= 999999 ? seed : 0, floors: Array.from({ length: sites[index]!.floors }, () => ({ piece: 'open', shift: 0 })), mode: 'build', elapsed: 0, paused: false, report: null, attempts: 0 };
}
// A brief is reproducible and shared in the URL. Weather stays fixed for every retry.
export function siteFor(game: Pick<Game, 'site' | 'seed'>): Site {
  const base = sites[game.site]!;
  if (!game.seed) return base;
  let value = (Math.imul(game.seed + 17, 1664525) + game.site * 1013904223) >>> 0;
  const random = () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; };
  const mirror = random() < .5 ? -1 : 1;
  const strength = .82 + random() * .23;
  return {
    ...base,
    gusts: base.gusts.map((gust) => Number((gust * strength * mirror).toFixed(1))),
    reach: Number((base.reach * mirror).toFixed(2)),
    payload: Number((base.payload * (.8 + random() * .35)).toFixed(1)),
    exposure: base.exposure.map((amount) => Math.min(1, amount * (.9 + random() * .12))),
  };
}
export function aligned(game: Game): boolean { return Math.abs((positions(game.floors).at(-1) ?? 0) - siteFor(game).reach) < .1; }
export function cost(floors: Floor[]): number { return floors.reduce((sum, floor) => sum + pieces[floor.piece].cost, 0); }
export function positions(floors: Floor[]): number[] {
  let x = 0;
  return floors.map((floor) => { x += floor.shift * .42; return x; });
}

// A transparent structural puzzle model, not a general engineering solver.
// Each connection carries the bending moment from gravity and wind above it.
export function evaluate(floors: Floor[], gust: number, site?: Pick<Site, 'payload' | 'exposure'>): Report {
  const x = positions(floors);
  const loads = floors.map((floor, i): Load => {
    const base = i === 0 ? 0 : x[i - 1]!;
    let moment = 0;
    for (let j = i; j < floors.length; j++) {
      const p = pieces[floors[j]!.piece];
      const crown = j === floors.length - 1 ? site?.payload ?? .7 : 0;
      moment += (p.mass + crown) * (x[j]! - base) + gust * .45 * p.area * (site?.exposure[j] ?? 1) * (j - i + .65);
    }
    return { floor: i, moment: Math.abs(moment), ratio: Math.abs(moment) / pieces[floor.piece].strength, direction: Math.sign(moment) };
  });
  const weakest = loads.reduce<Load | undefined>((a, b) => !a || b.ratio > a.ratio ? b : a, undefined);
  return { loads, peak: weakest?.ratio ?? 0, weakFloor: weakest?.floor ?? 0, gust, safe: (weakest?.ratio ?? 0) <= 1 };
}
export function forecast(game: Game): Report {
  const site = siteFor(game);
  return site.gusts.map((gust) => evaluate(game.floors, gust, site)).reduce((a, b) => b.peak > a.peak ? b : a);
}
export function act(game: Game, action: Action): Game {
  if (action.type === 'reset') return createGame(game.site, game.seed);
  if (action.type === 'pause') return game.mode === 'test' ? { ...game, paused: !game.paused } : game;
  if (action.type === 'revise') return { ...game, mode: 'build', elapsed: 0, paused: false, report: null };
  if (game.mode !== 'build') return game;
  if (action.type === 'test') {
    const site = siteFor(game);
    if (cost(game.floors) > site.budget || !aligned(game)) return game;
    return { ...game, mode: 'test', elapsed: 0, paused: false, report: evaluate(game.floors, site.gusts[0]!, site), attempts: game.attempts + 1 };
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
  const site = siteFor(game);
  const duration = site.gusts.length * gustSeconds;
  const elapsed = Math.min(duration, game.elapsed + seconds);
  // Inspect every crossed gust so a large headless step cannot skip a failure.
  let report = game.report!;
  for (let i = Math.floor(game.elapsed / gustSeconds); i <= Math.min(site.gusts.length - 1, Math.floor(elapsed / gustSeconds)); i++) {
    report = evaluate(game.floors, site.gusts[i]!, site);
    if (!report.safe && elapsed >= i * gustSeconds + 1.5) return { ...game, elapsed: i * gustSeconds + 1.5, mode: 'lost', report };
  }
  return { ...game, elapsed, report, mode: elapsed >= duration ? 'won' : 'test' };
}
export function snapshot(game: Game): string {
  const peak = forecast(game);
  return `${sites[game.site]!.name}: ${game.mode}, ${cost(game.floors)}/${sites[game.site]!.budget} bolts, peak ${Math.round(peak.peak * 100)}% at floor ${peak.weakFloor + 1}; ${game.floors.map((f) => `${f.piece}:${f.shift}`).join(' ')}`;
}

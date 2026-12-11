export const width = 11;
export const depth = 24;
export const dockX = 5;
export type Tile = 'air' | 'soil' | 'basalt' | 'copper' | 'gold' | 'crystal' | 'vent' | 'relic';
export type Direction = 'left' | 'right' | 'up' | 'down';
export type Upgrade = 'tank' | 'hold' | 'drill';
export type Action = Direction | 'cool' | 'return' | 'pause' | 'launch' | Upgrade;
export type Ore = 'copper' | 'gold' | 'crystal';
export const oreValue: Record<Ore, number> = { copper: 8, gold: 18, crystal: 32 };
export const labels: Record<Tile, string> = {
  air: 'open tunnel', soil: 'soft rock', basalt: 'basalt · drill I', copper: 'copper · 8 credits',
  gold: 'gold · 18 credits', crystal: 'crystal · 32 credits', vent: 'hot vent · +32 heat', relic: 'buried sun · drill II',
};
export const upgradeCosts: Record<Upgrade, readonly number[]> = { tank: [30, 55], hold: [24, 40], drill: [40, 75] };
export interface Game {
  seed: number;
  phase: 'ready' | 'mining' | 'won' | 'lost';
  paused: boolean;
  grid: Tile[][];
  x: number;
  y: number;
  fuel: number;
  heat: number;
  hull: number;
  cargo: Ore[];
  relic: boolean;
  credits: number;
  earned: number;
  upgrades: Record<Upgrade, number>;
  turns: number;
  trips: number;
  deepest: number;
  rescued: number;
  event: 'move' | 'dig' | 'ore' | 'cool' | 'dock' | 'upgrade' | 'rescue' | 'won' | 'lost' | 'blocked' | 'relic' | 'start';
  serial: number;
  message: string;
}

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function createGame(seed = 427): Game {
  seed = Number.isFinite(seed) ? seed >>> 0 : 427;
  const rng = random(seed);
  const grid: Tile[][] = Array.from({ length: depth + 1 }, (_, y) => Array.from({ length: width }, (_, x): Tile => {
    if (!y) return 'air';
    const n = rng();
    if (y > 13 && n < .07 && x !== dockX) return 'vent';
    if (y > 16 && n < .2) return 'crystal';
    if (y > 7 && n < .25) return 'gold';
    if (n < .33) return 'copper';
    return y > 12 ? 'basalt' : 'soil';
  }));
  // Visible starter veins prevent an unlucky seed from starving the upgrade economy.
  for (let x = 2; x <= 8; x++) grid[3]![x] = 'copper';
  for (let x = 1; x <= 9; x++) grid[8]![x] = x % 2 ? 'gold' : 'copper';
  grid[1]![dockX] = 'copper';
  grid[depth]![dockX] = 'relic';
  return {
    seed, phase: 'ready', paused: false, grid, x: dockX, y: 0, fuel: 110, heat: 0, hull: 3,
    cargo: [], relic: false, credits: 0, earned: 0, upgrades: { tank: 0, hold: 0, drill: 0 },
    turns: 0, trips: 0, deepest: 0, rescued: 0, event: 'start', serial: 0,
    message: 'Mine ore, return to bank it, and upgrade your drill twice to recover the buried sun at 240 m.',
  };
}

export function maxFuel(game: Game) { return 110 + game.upgrades.tank * 55; }
export function capacity(game: Game) { return 6 + game.upgrades.hold * 4; }
export function cargoValue(game: Game) { return game.cargo.reduce((sum, ore) => sum + oreValue[ore], 0); }
export function cargoSize(game: Game) { return game.cargo.length + (game.relic ? 2 : 0); }
export function tileAt(game: Game, x: number, y: number): Tile | undefined { return game.grid[y]?.[x]; }
export function nextPosition(game: Game, direction: Direction) {
  return {
    x: game.x + (direction === 'left' ? -1 : direction === 'right' ? 1 : 0),
    y: game.y + (direction === 'up' ? -1 : direction === 'down' ? 1 : 0),
  };
}

/** Shortest drilled route to the surface; auto-return consumes the same 1 fuel per tunnel step. */
export function returnRoute(game: Game): { x: number; y: number }[] {
  const queue = [{ x: game.x, y: game.y, parent: -1 }];
  const seen = new Set([game.y * width + game.x]);
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    if (current.y === 0) {
      const route: { x: number; y: number }[] = [];
      for (let index = i; index >= 0; index = queue[index]!.parent) {
        const point = queue[index]!;
        route.unshift({ x: point.x, y: point.y });
      }
      return route;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = current.x + dx!;
      const y = current.y + dy!;
      const key = y * width + x;
      if (x < 0 || x >= width || y < 0 || y > depth || seen.has(key) || tileAt(game, x, y) !== 'air') continue;
      seen.add(key);
      queue.push({ x, y, parent: i });
    }
  }
  return [];
}

export function returnDistance(game: Game): number {
  const route = returnRoute(game);
  return route.length ? route.length - 1 : Infinity;
}

function feedback(game: Game, event: Game['event'], message: string) {
  game.event = event;
  game.message = message;
  game.serial++;
}
function refuse(game: Game, message: string) { feedback(game, 'blocked', message); return false; }
function dock(game: Game) {
  const value = cargoValue(game);
  game.credits += value;
  game.earned += value;
  game.cargo = [];
  game.fuel = maxFuel(game);
  game.heat = 0;
  game.x = dockX;
  game.trips++;
  if (game.relic) {
    game.phase = 'won';
    feedback(game, 'won', `The buried sun is home! ${game.earned} credits banked in ${game.trips} expeditions.`);
  } else feedback(game, 'dock', `Docked. ${value ? `Banked ${value} credits. ` : ''}Fuel and cooling restored for free.`);
}
function rescue(game: Game, reason: string) {
  game.hull--;
  game.rescued++;
  game.cargo = [];
  // A dropped relic stays recoverable; upgrades and all drilled tunnels survive a rescue.
  if (game.relic) { game.grid[depth]![dockX] = 'relic'; game.relic = false; }
  game.x = dockX;
  game.y = 0;
  game.heat = 0;
  game.fuel = maxFuel(game);
  if (!game.hull) {
    game.phase = 'lost';
    feedback(game, 'lost', `${reason} The hull is spent. Start a new expedition and watch your return reserve.`);
  } else feedback(game, 'rescue', `${reason} Rescue cost one hull and your cargo. Tunnels and upgrades are safe.`);
}

export function moveCost(game: Game, tile: Tile) {
  if (tile === 'air') return { fuel: 1, heat: -2 };
  const hard = tile === 'basalt' || tile === 'crystal' || tile === 'relic';
  return {
    fuel: (hard ? 5 : 3) - (game.upgrades.drill === 2 ? 1 : 0),
    heat: tile === 'vent' ? 32 : hard ? 15 : 9,
  };
}

/** Production action interface: no browser, render timing, or hidden realtime rules. */
export function act(game: Game, action: Action): boolean {
  if (action === 'launch') {
    if (game.phase !== 'ready') return false;
    game.phase = 'mining';
    feedback(game, 'start', 'The copper below is a good first find. Arrow keys / WASD or the direction pad to drill.');
    return true;
  }
  if (game.phase !== 'mining') return false;
  if (action === 'pause') { game.paused = !game.paused; return true; }
  if (game.paused) return false;
  if (action === 'tank' || action === 'hold' || action === 'drill') {
    if (game.y !== 0) return refuse(game, 'Upgrades are fitted at the surface dock.');
    const cost = upgradeCosts[action][game.upgrades[action]];
    if (cost === undefined) return refuse(game, 'That system is fully upgraded.');
    if (game.credits < cost) return refuse(game, `Bank ${cost - game.credits} more credits for this upgrade.`);
    game.credits -= cost;
    game.upgrades[action]++;
    game.fuel = maxFuel(game);
    feedback(game, 'upgrade', `${action === 'tank' ? 'Fuel tank' : action === 'hold' ? 'Cargo hold' : 'Drill'} upgraded to ${game.upgrades[action] === 1 ? 'I' : 'II'}. Ready to go deeper.`);
    return true;
  }
  if (action === 'return') {
    if (!game.y) return refuse(game, 'You are already docked. Drill down to begin.');
    const reserve = returnDistance(game);
    if (game.fuel < reserve) return refuse(game, `Return needs ${reserve} fuel. Your reserve is spent; use emergency rescue or find a shorter tunnel.`);
    game.fuel -= reserve;
    game.y = 0;
    game.turns += reserve;
    dock(game);
    return true;
  }
  if (action === 'cool') {
    if (!game.y || !game.heat) return refuse(game, 'The drill is already cool.');
    if (game.fuel < 2) { rescue(game, 'Fuel exhausted while cooling.'); return true; }
    game.fuel -= 2;
    game.heat = Math.max(0, game.heat - 38);
    game.turns++;
    feedback(game, 'cool', 'Cooling burst: −38 heat, −2 fuel.');
    if (!game.fuel) rescue(game, 'Fuel exhausted.');
    return true;
  }
  const target = nextPosition(game, action);
  const tile = tileAt(game, target.x, target.y);
  if (!tile) return refuse(game, 'Edge of the survey. Choose another direction.');
  if (target.y === 0 && game.y === 0) return refuse(game, 'The dock is here. Drill down to begin.');
  if (tile === 'basalt' && !game.upgrades.drill) return refuse(game, 'Basalt needs drill I. Bank 40 credits at the dock.');
  if (tile === 'relic' && game.upgrades.drill < 2) return refuse(game, 'The buried sun needs drill II. Fit both drill upgrades at the dock.');
  const isOre = tile === 'copper' || tile === 'gold' || tile === 'crystal';
  if ((isOre || tile === 'relic') && cargoSize(game) + (tile === 'relic' ? 2 : 1) > capacity(game)) {
    return refuse(game, 'Hold full. Return to bank your ore, or drill through plain rock. The relic needs two free slots.');
  }
  const cost = moveCost(game, tile);
  if (game.fuel < cost.fuel) { rescue(game, 'The fuel tank ran dry.'); return true; }
  game.fuel -= cost.fuel;
  game.heat = Math.max(0, game.heat + cost.heat);
  game.x = target.x;
  game.y = target.y;
  game.deepest = Math.max(game.deepest, game.y);
  game.turns++;
  game.grid[game.y]![game.x] = 'air';
  if (isOre) game.cargo.push(tile);
  if (tile === 'relic') game.relic = true;
  if (game.y === 0) dock(game);
  else if (game.heat >= 100) rescue(game, 'The drill overheated.');
  else if (game.fuel <= 0) rescue(game, 'The fuel tank ran dry.');
  else if (tile === 'relic') feedback(game, 'relic', 'The buried sun is aboard! Return to the dock to complete the expedition.');
  else if (isOre) feedback(game, 'ore', `${tile[0]!.toUpperCase()}${tile.slice(1)} collected · +${oreValue[tile]} cargo value.`);
  else feedback(game, tile === 'air' ? 'move' : 'dig', tile === 'air' ? 'Following the tunnel. Open tunnels cost only 1 fuel and cool the drill.' : tile === 'vent' ? 'Hot vent! +32 heat. Cool before drilling again.' : 'Rock cleared. Keep an eye on your heat and return reserve.');
  return true;
}

export function emergencyRescue(game: Game): boolean {
  if (game.phase !== 'mining' || game.paused || !game.y) return false;
  rescue(game, 'Emergency tow requested.');
  return true;
}

export function snapshot(game: Game) {
  return {
    phase: game.phase, paused: game.paused, seed: game.seed, position: [game.x, game.y],
    fuel: game.fuel, heat: game.heat, hull: game.hull, cargo: [...game.cargo], relic: game.relic,
    credits: game.credits, upgrades: { ...game.upgrades }, turns: game.turns, trips: game.trips,
    returnCost: returnDistance(game), deepest: game.deepest * 10, event: game.event,
  };
}

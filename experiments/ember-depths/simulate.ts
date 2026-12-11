import { act, capacity, cargoSize, cargoValue, createGame, depth, dockX, emergencyRescue, maxFuel, moveCost, nextPosition, returnDistance, tileAt, upgradeCosts, width } from './core.ts';
import type { Action, Direction, Game, Upgrade } from './core.ts';

export type Policy = 'cautious' | 'direct' | 'greedy';
const directions: Direction[] = ['down', 'left', 'right', 'up'];
interface Route { x: number; y: number; fuel: number; actions: Direction[] }

/** A public-survey policy: all ore positions are visible on the player's full-mine overview. */
function routes(game: Game, avoidVents: boolean): Route[] {
  const queue: Route[] = [{ x: game.x, y: game.y, fuel: 0, actions: [] }];
  const best = new Map<number, number>([[game.y * width + game.x, 0]]);
  const result: Route[] = [];
  while (queue.length) {
    queue.sort((a, b) => a.fuel - b.fuel);
    const current = queue.shift()!;
    if (current.fuel !== best.get(current.y * width + current.x)) continue;
    result.push(current);
    for (const direction of directions) {
      const next = nextPosition({ ...game, x: current.x, y: current.y }, direction);
      const tile = tileAt(game, next.x, next.y);
      if (!tile || next.y === 0 || (avoidVents && tile === 'vent') || (tile === 'basalt' && !game.upgrades.drill) || (tile === 'relic' && game.upgrades.drill < 2)) continue;
      const fuel = current.fuel + moveCost(game, tile).fuel;
      const key = next.y * width + next.x;
      if (fuel >= (best.get(key) ?? Infinity)) continue;
      best.set(key, fuel);
      queue.push({ x: next.x, y: next.y, fuel, actions: [...current.actions, direction] });
    }
  }
  return result;
}

export function runCampaign(seed: number, policy: Policy = 'direct', maxActions = 1800) {
  const game = createGame(seed);
  const plan: Upgrade[] = policy === 'cautious' ? ['hold', 'drill', 'tank', 'drill'] : policy === 'greedy' ? ['drill', 'drill'] : ['drill', 'tank', 'drill'];
  let stage = 0;
  let actions = 0;
  let target: Direction[] = [];
  const trace: Action[] = [];
  function submit(action: Action) { trace.push(action); return act(game, action); }
  submit('launch');
  while (game.phase === 'mining' && actions++ < maxActions) {
    const upgrade = plan[stage];
    const cost = upgrade ? upgradeCosts[upgrade][game.upgrades[upgrade]] : undefined;
    if (!game.y && upgrade && cost !== undefined && game.credits >= cost) {
      submit(upgrade);
      stage++;
      target = [];
      continue;
    }
    if (game.relic) { submit('return'); continue; }
    if (game.heat >= (policy === 'greedy' ? 86 : 68)) { submit('cool'); continue; }
    const reserve = returnDistance(game);
    const buffer = policy === 'greedy' ? 3 : 12;
    const ready = stage === plan.length;
    const desiredValue = cost === undefined ? Infinity : cost - game.credits;
    if (game.y && (cargoSize(game) >= capacity(game) - (ready ? 2 : 0) || game.fuel <= reserve + buffer || (policy !== 'greedy' && cargoValue(game) >= desiredValue))) {
      if (!submit('return')) emergencyRescue(game);
      target = [];
      continue;
    }
    if (!target.length) {
      const candidates = routes(game, policy !== 'greedy');
      if (ready) {
        const route = candidates.find((candidate) => candidate.x === dockX && candidate.y === depth);
        if (route && route.fuel + reserve + route.actions.length + 2 * Math.ceil(route.actions.length / 5) <= game.fuel) target = route.actions;
        else if (game.y) { submit('return'); continue; }
        else if (maxFuel(game) < 165 && game.credits >= 30) { submit('tank'); continue; }
      }
      if (!target.length) {
        const ranked = candidates.filter((route) => {
          const tile = tileAt(game, route.x, route.y);
          return route.actions.length && (tile === 'copper' || tile === 'gold' || tile === 'crystal') && route.fuel + reserve + route.actions.length + buffer + 4 <= game.fuel;
        }).sort((a, b) => {
          const value = (route: Route) => {
            const tile = tileAt(game, route.x, route.y);
            return tile === 'crystal' ? 32 : tile === 'gold' ? 18 : 8;
          };
          return a.fuel / value(a) - b.fuel / value(b);
        });
        target = ranked[0]?.actions ?? [];
      }
    }
    const next = target.shift();
    if (!next) {
      if (game.y) submit('return');
      else break;
      continue;
    }
    const destination = nextPosition(game, next);
    const tile = tileAt(game, destination.x, destination.y)!;
    if (game.heat + moveCost(game, tile).heat >= 100) { target.unshift(next); submit('cool'); continue; }
    if (!submit(next)) target = [];
    if (game.y === 0) target = [];
  }
  return { game, actions, policy, seed, trace };
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/ember-depths/simulate.ts')) {
  const start = Number(process.argv[2] ?? 1000);
  const count = Number(process.argv[3] ?? 40);
  if (!Number.isSafeInteger(start) || !Number.isInteger(count) || count < 1 || count > 200) throw new Error('Usage: simulate.ts [first-seed] [count 1–200]');
  for (const policy of ['cautious', 'direct', 'greedy'] as const) {
    const runs = Array.from({ length: count }, (_, index) => runCampaign(start + index, policy));
    const average = (get: (game: Game) => number) => Math.round(runs.reduce((sum, run) => sum + get(run.game), 0) / runs.length * 10) / 10;
    console.log(JSON.stringify({ policy, seeds: `${start}–${start + count - 1}`, runs: runs.length, wins: runs.filter((run) => run.game.phase === 'won').length,
      actions: [Math.min(...runs.map((run) => run.actions)), Math.max(...runs.map((run) => run.actions))],
      trips: [Math.min(...runs.map((run) => run.game.trips)), Math.max(...runs.map((run) => run.game.trips))],
      earned: [Math.min(...runs.map((run) => run.game.earned)), Math.max(...runs.map((run) => run.game.earned))],
      meanTrips: average((game) => game.trips), meanEarned: average((game) => game.earned), meanRescues: average((game) => game.rescued) }));
  }
}

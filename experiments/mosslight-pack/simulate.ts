import { act, canPlace, createGame, equipment, firstFit, HEIGHT, intent, items, MAX_HEALTH, WIDTH } from './core.ts';
import type { Action, Game, ItemKind } from './core.ts';

export type Policy = 'reckless' | 'careful' | 'collector';
export function combatAction(game: Game, policy: Policy): Action {
  const incoming = intent(game);
  const gear = equipment(game);
  const hp = game.enemy!.health;
  const damage = Math.max(0, gear.attack + game.focus - incoming.armor);
  const tonic = game.pack.some((item) => item.kind === 'tonic');
  const bomb = game.pack.some((item) => item.kind === 'bomb');
  if (damage >= hp) return { type: 'strike' };
  if (bomb && hp <= 11 && incoming.damage > 0) return { type: 'use', kind: 'bomb' };
  if (policy === 'reckless') {
    if (tonic && game.health <= 12) return { type: 'use', kind: 'tonic' };
    if (bomb && game.health <= incoming.damage) return { type: 'use', kind: 'bomb' };
    return { type: 'strike' };
  }
  if (tonic && game.health <= MAX_HEALTH - 8 && (incoming.damage === 0 || game.health <= incoming.damage)) return { type: 'use', kind: 'tonic' };
  if (bomb && (incoming.armor > 0 || game.health <= incoming.damage && hp <= 11)) return { type: 'use', kind: 'bomb' };
  if (game.focus < 4 && (incoming.damage >= 5 || incoming.armor > 0)) return { type: 'guard' };
  return { type: 'strike' };
}

function desiredFind(game: Game, policy: Policy): ItemKind[] {
  const gear = equipment(game);
  return [...game.offers].sort((a, b) => {
    function value(kind: ItemKind) {
      if (policy === 'collector') return kind === 'relic' ? 100 : kind === 'tonic' ? 40 : kind === 'bomb' ? 30 : 0;
      const info = items[kind];
      if (info.attack && info.attack > gear.attack) return 100 + info.attack;
      if (info.block && info.block > gear.block) return policy === 'reckless' ? 40 : 95;
      if (kind === 'tonic') return game.health < 19 ? 80 : 35;
      if (kind === 'bomb') return 65;
      if (kind === 'relic') return 50;
      return 0;
    }
    return value(b) - value(a);
  });
}
// A small, player-legal packing planner: discard replaced gear and, if necessary,
// try moving one existing item. It does not invent a separate inventory model.
export function lootActions(game: Game, policy: Policy): Action[] {
  for (const kind of desiredFind(game, policy)) {
    let current = game;
    const actions: Action[] = [];
    const info = items[kind];
    const gear = equipment(game);
    if ((info.attack && info.attack > gear.attack) || (info.block && info.block > gear.block)) {
      for (const packed of game.pack) {
        const old = items[packed.kind];
        if (info.attack && old.attack || info.block && old.block) {
          const action: Action = { type: 'discard', id: packed.id };
          current = act(current, action); actions.push(action);
        }
      }
    }
    let fit = firstFit(current.pack, kind);
    if (!fit) {
      outer: for (const packed of current.pack) for (const rotated of [false, true]) for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
        if (!canPlace(current.pack, packed.kind, x, y, rotated, packed.id)) continue;
        const move: Action = { type: 'move', id: packed.id, x, y, rotated };
        const moved = act(current, move);
        const candidate = firstFit(moved.pack, kind);
        if (candidate) { actions.push(move); fit = candidate; break outer; }
      }
    }
    if (fit) return [...actions, { type: 'take', kind, ...fit }];
  }
  return [{ type: 'skip' }];
}

export function simulate(seed: number, policy: Policy) {
  let game = act(createGame(seed), { type: 'start' });
  const trace: Action[] = [{ type: 'start' }];
  for (let n = 0; n < 300 && game.phase !== 'won' && game.phase !== 'lost'; n++) {
    const actions = game.phase === 'combat' ? [combatAction(game, policy)] : lootActions(game, policy);
    for (const action of actions) { game = act(game, action); trace.push(action); }
  }
  return { game, trace };
}
export function measure(start: number, count: number, policy: Policy) {
  const results = Array.from({ length: count }, (_, i) => simulate(start + i, policy).game);
  const wins = results.filter((game) => game.phase === 'won');
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
  return {
    policy, seeds: [start, start + count - 1], count, wins: wins.length, winRate: wins.length / count,
    meanTurns: mean(results.map((game) => game.turns)), minTurns: Math.min(...results.map((game) => game.turns)), maxTurns: Math.max(...results.map((game) => game.turns)),
    meanWinningHealth: mean(wins.map((game) => game.health)), meanWinningTreasure: mean(wins.map((game) => equipment(game).treasure)),
    treasureRange: wins.length ? [Math.min(...wins.map((game) => equipment(game).treasure)), Math.max(...wins.map((game) => equipment(game).treasure))] : [],
  };
}

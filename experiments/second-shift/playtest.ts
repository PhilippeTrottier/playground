import { act, tick } from './core.ts';
import type { Action, Game } from './core.ts';

/** A test-only policy using the same geometry and cog positions visible to a player. */
export function nextInput(game: Game, reverse = true, aerial = false): Action[] {
  if (game.phase === 'ready') return ['start'];
  if (game.phase === 'room-clear') return ['next'];
  if (game.phase !== 'playing') return [];
  const room = game.course[game.room]!;
  const cog = room.cogs.find((_, index) => !game.collected[index]);
  const target = cog?.x ?? room.exit.x;
  const move = target > game.x ? 1 : -1;
  const actions: Action[] = [move > 0 ? 'left-up' : 'right-up', Math.abs(target - game.x) < .16 ? (move > 0 ? 'right-up' : 'left-up') : (move > 0 ? 'right' : 'left')];
  if (game.grounded >= 0) {
    const deck = room.platforms[game.grounded]!;
    if (reverse && deck.belt && deck.belt * game.direction !== move && game.cooldown <= 0) actions.push('reverse');
    const stamp = room.stamps.some((point, index) => !game.stamps[index] && Math.abs(point.x - deck.x - deck.width - .1) < .01);
    if (move > 0 && target > deck.x + deck.width && deck.x + deck.width - game.x < (aerial && stamp ? 1.15 : .45)) actions.push('jump');
    if (move < 0 && target < deck.x && game.x - deck.x < .45) actions.push('jump');
  }
  return actions;
}
export function runShift(game: Game, reverse = true, maximum = 60000, aerial = false) {
  const events = new Set<string>();
  for (let step = 0; step < maximum && game.phase !== 'won'; step++) {
    nextInput(game, reverse, aerial).forEach((action) => act(game, action));
    tick(game);
    game.events.forEach((event) => events.add(event.type));
  }
  return { phase: game.phase, retries: game.retries, seconds: game.totalTime, cogs: game.totalCogs, stamps: game.totalStamps, events: [...events] };
}

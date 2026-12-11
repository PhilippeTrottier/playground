import { act, bustChance, createGame, DAYS, GOAL, total } from './core.ts';
import type { BasketSize, Game } from './core.ts';

export type Policy = 'cautious' | 'bold' | 'adaptive';

// Policies inspect only the same current basket, crows, and picks shown to players.
export function choose(game: Game, policy: Policy): BasketSize | 'bank' {
  if (policy === 'cautious') return game.picks >= 2 || game.crows >= 2 ? 'bank' : 5;
  if (policy === 'bold') return 5;
  if (game.crows >= 2 && game.haul >= 7) return 'bank';
  if (game.crows === 1 && game.haul >= 16) return 'bank';
  if (game.haul >= 24) return 'bank';
  return game.crows === 1 ? 3 : 5;
}

export function simulate(seed: number, policy: Policy): Game {
  let game = createGame(seed);
  for (let actions = 0; game.status !== 'finished'; actions++) {
    if (actions >= DAYS * 6) throw new Error('Season did not terminate.');
    if (game.status === 'day-over') game = act(game, { type: 'next' });
    else {
      const choice = choose(game, policy);
      game = act(game, choice === 'bank' ? { type: 'bank' } : { type: 'pick', dice: choice });
    }
  }
  return game;
}

export function measure(start: number, count: number, policy: Policy) {
  const scores: number[] = [];
  let busts = 0;
  let picks = 0;
  let threeDayBustSeasons = 0;
  let zeroScoreSeasons = 0;
  let longestBustStreak = 0;
  for (let seed = start; seed < start + count; seed++) {
    const game = simulate(seed, policy);
    scores.push(total(game));
    if (total(game) === 0) zeroScoreSeasons++;
    let streak = 0;
    let seasonStreak = 0;
    for (const day of game.results) {
      streak = day.reason === 'crows' ? streak + 1 : 0;
      seasonStreak = Math.max(seasonStreak, streak);
    }
    if (seasonStreak >= 3) threeDayBustSeasons++;
    longestBustStreak = Math.max(longestBustStreak, seasonStreak);
    busts += game.results.filter((day) => day.reason === 'crows').length;
    picks += game.results.reduce((sum, day) => sum + day.picks, 0);
  }
  scores.sort((a, b) => a - b);
  return {
    policy, seeds: count, mean: scores.reduce((sum, score) => sum + score, 0) / count,
    min: scores[0], p10: scores[Math.floor(count * 0.1)],
    median: scores[Math.floor(count * 0.5)], p90: scores[Math.floor(count * 0.9)],
    max: scores[count - 1], winRate: scores.filter((score) => score >= GOAL).length / count,
    bustRate: busts / (count * DAYS), picksPerSeason: picks / count,
    threeDayBustSeasonRate: threeDayBustSeasons / count,
    zeroScoreSeasonRate: zeroScoreSeasons / count, longestBustStreak,
  };
}

export const odds = [0, 1, 2].map((crows) => ({
  crows, small: bustChance(crows, 3), large: bustChance(crows, 5),
}));

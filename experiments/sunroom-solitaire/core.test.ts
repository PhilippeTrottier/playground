import { describe, expect, it } from 'vitest';
import { act, adjacent, cardName, createGame, hint, legalColumns, rankName, snapshot } from './core.ts';
import type { Game } from './core.ts';

function finish(seed: number, first = false): Game {
  let game = createGame(seed);
  for (let move = 0; move < 52 && game.status === 'playing'; move++) {
    const column = first ? legalColumns(game)[0] : hint(game);
    game = act(game, column === undefined ? { type: 'draw' } : { type: 'play', column });
  }
  return game;
}
function allIds(game: Game) {
  return [...game.columns.flat(), ...game.stock, ...game.waste].map((card) => card.id).sort((a, b) => a - b);
}

describe('Sunroom Golf solitaire production rules', () => {
  it('shuffles one complete deck reproducibly, including a zero seed', () => {
    for (const seed of [0, 1, 31, 4294967295]) {
      const game = createGame(seed);
      expect(game).toEqual(createGame(seed));
      expect(allIds(game)).toEqual(Array.from({ length: 52 }, (_, index) => index));
      expect(game.columns.map((column) => column.length)).toEqual([5, 5, 5, 5, 5, 5, 5]);
      expect(game.stock).toHaveLength(16);
      expect(game.waste).toHaveLength(1);
      expect(game.history).toEqual([]);
    }
    expect(createGame(NaN).seed).toBe(1);
    expect(createGame(-1).seed).toBe(4294967295);
    expect(createGame(1).columns).not.toEqual(createGame(2).columns);
  });

  it('allows rank neighbors in both directions and ace–king wrapping, regardless of suit', () => {
    expect(adjacent(1, 13)).toBe(true);
    expect(adjacent(13, 1)).toBe(true);
    expect(adjacent(1, 2)).toBe(true);
    expect(adjacent(7, 6)).toBe(true);
    expect(adjacent(7, 7)).toBe(false);
    expect(adjacent(1, 12)).toBe(false);
    expect(rankName(11)).toBe('J');
    expect(rankName(12)).toBe('Q');
    expect(cardName({ id: 0, rank: 13, suit: 1 })).toBe('K of hearts');
  });

  it('rejects invalid or nonmatching moves without mutating state or history', () => {
    const game = createGame(31);
    for (const column of [-1, 7, .5, NaN]) expect(act(game, { type: 'play', column })).toBe(game);
    const invalid = game.columns.findIndex((_, index) => !legalColumns(game).includes(index));
    expect(act(game, { type: 'play', column: invalid })).toBe(game);
    expect(act(game, { type: 'undo' })).toBe(game);
    expect(game).toEqual(createGame(31));
  });

  it('moves only the exposed card, keeps all cards, counts chains, and undoes exactly', () => {
    let game = createGame(31);
    while (!legalColumns(game).length) game = act(game, { type: 'draw' });
    const before = game;
    const column = legalColumns(game)[0]!;
    const top = before.columns[column]!.at(-1)!;
    game = act(game, { type: 'play', column });
    expect(game.columns[column]).toEqual(before.columns[column]!.slice(0, -1));
    expect(game.waste.at(-1)).toEqual(top);
    expect(game.chain).toBe(1);
    expect(game.removed).toBe(1);
    expect(game.bestChain).toBe(1);
    expect(allIds(game)).toEqual(allIds(before));
    expect(act(game, { type: 'undo' })).toEqual(before);
    const drawn = act(game, { type: 'draw' });
    expect(drawn.chain).toBe(0);
    expect(drawn.bestChain).toBe(1);
    expect(drawn.stock).toHaveLength(game.stock.length - 1);
    expect(act(drawn, { type: 'undo' })).toEqual(game);
  });

  it('hints use exposed tableau information without peeking at the hidden stock', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const game = createGame(seed);
      const choice = hint(game);
      if (choice !== undefined) expect(legalColumns(game)).toContain(choice);
      expect(hint({ ...game, stock: [...game.stock].reverse() })).toBe(choice);
    }
  });

  it('completes real winning and losing deals, permits post-outcome undo, and restarts reproducibly', () => {
    const games = Array.from({ length: 100 }, (_, index) => finish(index + 1));
    const winner = games.find((game) => game.status === 'won');
    const loser = games.find((game) => game.status === 'stuck');
    expect(winner).toBeDefined();
    expect(loser).toBeDefined();
    for (const game of games) {
      expect(game.status).not.toBe('playing');
      expect(allIds(game)).toEqual(Array.from({ length: 52 }, (_, index) => index));
      expect(game.history.length).toBeLessThanOrEqual(51);
      expect(game.removed).toBe(35 - game.columns.flat().length);
      expect(act(game, { type: 'draw' })).toBe(game);
      expect(act(game, { type: 'play', column: 0 })).toBe(game);
      let rewind = game;
      while (rewind.history.length) rewind = act(rewind, { type: 'undo' });
      expect(rewind).toEqual(createGame(game.seed));
    }
    expect(winner!.columns.every((column) => !column.length)).toBe(true);
    expect(loser!.stock).toEqual([]);
    expect(legalColumns(loser!)).toEqual([]);
    expect(act(winner!, { type: 'undo' }).status).toBe('playing');
    expect(act(loser!, { type: 'undo' }).status).toBe('playing');
    expect(snapshot(winner!)).toContain('cleared 35/35');
    expect(finish(winner!.seed)).toEqual(winner);
  });

  it('handles long deterministic action runs without card loss or history corruption', () => {
    for (let seed = 1001; seed <= 1050; seed++) {
      const game = finish(seed, true);
      expect(game.status).not.toBe('playing');
      expect(new Set(allIds(game)).size).toBe(52);
      expect(game.bestChain).toBeGreaterThan(0);
      expect(game.history[0]).toMatchObject({ removed: 0, chain: 0 });
    }
  });
});

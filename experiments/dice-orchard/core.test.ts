import { describe, expect, it } from 'vitest';
import { act, bustChance, createGame, DAYS, fruit, GOAL, PICKS, snapshot, total } from './core.ts';
import type { BasketSize } from './core.ts';
import { measure, simulate } from './simulation.ts';

function pick(seed: number, size: BasketSize = 5) {
  return act(createGame(seed), { type: 'pick', dice: size });
}

describe('Dice Orchard production rules', () => {
  it('starts cleanly, validates seeds, and ignores premature or invalid actions', () => {
    const game = createGame(42);
    expect(game.day).toBe(1);
    expect(game.dice).toEqual([]);
    expect(game.results).toEqual([]);
    expect(act(game, { type: 'bank' })).toBe(game);
    expect(act(game, { type: 'next' })).toBe(game);
    expect(act(game, { type: 'pick', dice: 4 as BasketSize })).toBe(game);
    expect(createGame(Number.NaN).seed).toBe(1);
    expect(createGame(-1).seed).toBe(4_294_967_295);
    expect(createGame(0).seed).toBe(0);
  });

  it('reproduces dice, scores their actual faces, and leaves the old state untouched', () => {
    const original = createGame(42);
    const game = act(original, { type: 'pick', dice: 5 });
    expect(game).toEqual(pick(42));
    expect(game.dice).toHaveLength(5);
    expect(game.lastGain).toBe(game.dice.reduce((sum, face) => sum + fruit[face].value, 0));
    expect(game.crows).toBe(game.dice.filter((face) => face === 'crow').length);
    expect(original.random).toBe(42);
    expect(original.picks).toBe(0);
    expect(original.dice).toEqual([]);
    expect(pick(0)).toEqual(pick(0));
    expect(pick(42, 3).dice).toEqual(game.dice.slice(0, 3));
  });

  it('banks only the current basket and resets crows/picks on a new day', () => {
    const picked = pick(42);
    expect(picked.status).toBe('playing');
    const banked = act(picked, { type: 'bank' });
    expect(banked.status).toBe('day-over');
    expect(total(banked)).toBe(picked.haul);
    expect(banked.results[0]?.reason).toBe('banked');
    expect(act(banked, { type: 'bank' })).toBe(banked);
    expect(act(banked, { type: 'pick', dice: 5 })).toBe(banked);
    const tomorrow = act(banked, { type: 'next' });
    expect(tomorrow).toMatchObject({ day: 2, crows: 0, picks: 0, haul: 0, dice: [] });
    expect(tomorrow.results).toEqual(banked.results);
    expect(tomorrow.random).toBe(banked.random);
  });

  it('loses all fruit on the third crow, including new fruit, while protecting previous days', () => {
    let game = act(pick(42), { type: 'bank' });
    const protectedScore = total(game);
    game = act(game, { type: 'next' });
    const atRisk = { ...game, crows: 2, haul: 19, picks: 1 };
    let busted = act(atRisk, { type: 'pick', dice: 5 });
    for (let seed = 1; busted.status === 'playing'; seed++) {
      busted = act({ ...atRisk, random: seed }, { type: 'pick', dice: 5 });
    }
    expect(busted.status).toBe('day-over');
    expect(busted.haul).toBe(0);
    expect(busted.results.at(-1)).toMatchObject({ reason: 'crows', score: 0, lost: 19 + busted.lastGain });
    expect(total(busted)).toBe(protectedScore);
    expect(atRisk.haul).toBe(19);
  });

  it('automatically banks a safe fourth pick, but a fourth-pick bust takes priority', () => {
    const game = { ...createGame(42), picks: PICKS - 1, haul: 10 };
    const safe = act(game, { type: 'pick', dice: 3 });
    expect(safe.status).toBe('day-over');
    expect(safe.results.at(-1)).toMatchObject({ reason: 'full', score: 10 + safe.lastGain, picks: PICKS });
    let seed = 0;
    while (pick(seed).crows === 0) seed++;
    const bust = act({ ...game, random: seed, crows: 2 }, { type: 'pick', dice: 5 });
    expect(bust.results.at(-1)?.reason).toBe('crows');
    expect(total(bust)).toBe(0);
  });

  it('allows a first-pick bust and never creates a free safe first roll', () => {
    let seed = 0;
    while (pick(seed).crows < 3) seed++;
    const game = pick(seed);
    expect(game.status).toBe('day-over');
    expect(game.results[0]).toMatchObject({ score: 0, picks: 1, reason: 'crows' });
    expect(snapshot(game)).toContain('basket 0');
  });

  it('shows exact full-pick risk rather than single-die risk', () => {
    expect(bustChance(0, 3)).toBeCloseTo(1 / 216, 12);
    expect(bustChance(0, 5)).toBeCloseTo(276 / 7776, 12);
    expect(bustChance(1, 3)).toBeCloseTo(16 / 216, 12);
    expect(bustChance(2, 3)).toBeCloseTo(1 - (5 / 6) ** 3, 12);
    expect(bustChance(2, 5)).toBeCloseTo(1 - (5 / 6) ** 5, 12);
    expect(bustChance(3, 5)).toBe(1);
    for (const crows of [0, 1, 2]) expect(bustChance(crows, 3)).toBeLessThan(bustChance(crows, 5));
  });

  it('completes winning and losing seasons, freezes final actions, and replays exactly', () => {
    const games = Array.from({ length: 100 }, (_, seed) => simulate(seed, 'adaptive'));
    const won = games.find((game) => total(game) >= GOAL);
    const lost = games.find((game) => total(game) < GOAL);
    expect(won).toBeDefined();
    expect(lost).toBeDefined();
    for (const game of games) {
      expect(game.status).toBe('finished');
      expect(game.results).toHaveLength(DAYS);
      expect(game.day).toBe(DAYS);
      expect(game.results.every((day, i) => day.day === i + 1 && day.picks <= PICKS)).toBe(true);
      expect(act(game, { type: 'pick', dice: 3 })).toBe(game);
      expect(act(game, { type: 'bank' })).toBe(game);
      expect(act(game, { type: 'next' })).toBe(game);
      expect(simulate(game.seed, 'adaptive')).toEqual(game);
      expect(createGame(game.seed).results).toEqual([]);
    }
  });

  it('keeps reproducible complete-season balance within reviewed broad ranges', () => {
    const measured = measure(100001, 1000, 'adaptive');
    expect(measured.mean).toBeGreaterThan(76);
    expect(measured.mean).toBeLessThan(90);
    expect(measured.winRate).toBeGreaterThan(.45);
    expect(measured.winRate).toBeLessThan(.7);
    expect(measured.bustRate).toBeGreaterThan(.12);
    expect(measured.bustRate).toBeLessThan(.26);
    expect(measured.picksPerSeason).toBeGreaterThan(10);
    expect(measured.picksPerSeason).toBeLessThan(20);
  });
});

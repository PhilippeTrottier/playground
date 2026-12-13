import { describe, expect, it } from 'vitest';
import { Campaign, checkpoint, restore } from './campaign.ts';
import { compare, site, touches, uncovered } from './planning.ts';

function start() {
  const game = new Campaign(1);
  game.choose(game.choices[0]!);
  return game;
}

describe('planning comparisons', () => {
  it('previews a detour, sale and interest without touching the book, paths or undo stack', () => {
    const game = start();
    const before = checkpoint(game);
    const first = game.paths;
    const p = { x: 1, z: 12 };
    const build = site(game, 'cane', p);
    expect(build).toMatchObject({ balance: 63, dividend: 6, covered: [3], delta: [0, 0, 0, 2] });
    expect(checkpoint(game)).toBe(before);
    expect(game.paths).toBe(first);
    expect(game.undo()).toBe(false);
    expect(game.place('cane', p)).toBe(true);
    expect(game.paths).toEqual(build.paths);
    const placed = checkpoint(game);
    const sale = compare(game, 0, 'sell')!;
    expect(sale).toMatchObject({ balance: 75, dividend: 7, reach: null, delta: [0, 0, 0, -2] });
    expect(sale.paths).toEqual(first);
    expect(checkpoint(game)).toBe(placed);
    expect(game.history).toHaveLength(1);
    const resumed = restore(placed)!;
    expect(resumed.sell(0)).toBe(true);
    expect(resumed.book.gold).toBe(sale.balance);
    expect(resumed.paths).toEqual(sale.paths);
    expect(resumed.undo()).toBe(true);
    expect(checkpoint(resumed)).toBe(placed);
  });

  it('shows when an upgrade brings the active lane within reach and matches the launched tower', () => {
    const game = start();
    game.place('cane', { x: 0, z: 9 });
    expect(compare(game, 0, 'inspect')?.covered).toEqual([]);
    expect(uncovered(game)).toEqual([3]);
    const upgrade = compare(game, 0, 'upgrade')!;
    expect(upgrade).toMatchObject({ balance: 46, dividend: 4, covered: [3] });
    expect(game.upgrade(0)).toBe(true);
    expect(game.book.gold).toBe(upgrade.balance);
    expect(uncovered(game)).toEqual([]);
    game.launch();
    expect(game.fight!.towers[0]!.reach).toBe(upgrade.reach!.radius);
    expect(compare(game, 0, 'sell')).toBeNull();
  });

  it('recognizes a short crossing between cell centers in both directions', () => {
    const segment = [{ x: 0, z: 0 }, { x: 0, z: 1 }];
    const reach = { x: 3.5, z: .5, radius: 3.51 };
    expect(touches(segment, reach)).toBe(true);
    expect(touches(segment.reverse(), reach)).toBe(true);
    expect(touches(segment, { ...reach, radius: 3.49 })).toBe(false);
  });

  it('handles invalid sites, unaffordable plans, perks and the final wave', () => {
    const game = start();
    expect(site(game, 'cane', { x: 11, z: 11 })).toMatchObject({ paths: null, reach: null, covered: [] });
    const p = { x: 0, z: 9 };
    game.book.gold = 10;
    expect(site(game, 'cane', p)).toMatchObject({ balance: -5, dividend: null, reason: 'Not enough coins.' });
    expect(game.place('cane', p)).toBe(false);
    game.book.gold = 200;
    game.book.picks.push('bank', 'lens');
    expect(site(game, 'cane', p)).toMatchObject({ dividend: 20, covered: [3] });
    game.book.wave = 18;
    expect(site(game, 'cane', p).dividend).toBeNull();
  });
});

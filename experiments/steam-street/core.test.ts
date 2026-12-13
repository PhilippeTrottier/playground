import { describe, expect, it } from 'vitest';
import { act, advance, duration, hot, lastGoal, open, result, scorch, stamps, steam, ticket } from './core.ts';
import { readSave, start } from './save.ts';
import { play, sweep } from './trials.ts';

describe('the night shift', () => {
  it('cooks to order, blocks early lifts and keeps a mis-sauced bao on the plate', () => {
    const s = open(98, 0);
    const { food, sauce } = s.orders[0]!;
    expect(act(s, { kind: 'fill', food, pot: 2 }).kind).toBe('fill');
    expect(act(s, { kind: 'fill', food, pot: 2 }).kind).toBe('block');
    advance(s, steam[food]! - .5);
    expect(act(s, { kind: 'lift', pot: 2 }).kind).toBe('block');
    expect(advance(s, .5)[0]?.kind).toBe('ready');
    act(s, { kind: 'lift', pot: 2 });
    expect(act(s, { kind: 'serve', sauce: 2 }).kind).toBe('block');
    expect(s.plate?.food).toBe(food);
    expect(s.plate?.retry).toBeUndefined();
    expect(act(s, { kind: 'serve', sauce }).kind).toBe('serve');
    expect(s.coins).toBe(5);
    expect(s.orders[0]?.id).toBe(4);
    expect(s.plate).toBeNull();
  });

  it('keeps mistakes recoverable but pays one coin even on a hot express order', () => {
    const game = start(9951);
    const s = game.shift = open(9951, 2);
    game.mode = 'live';
    game.history = [result(open(9951, 0)), result(open(9951, 1))];
    const order = s.orders.find(o => o.express)!;
    const wrong = 1 - order.sauce;
    expect(s.orders.some(o => o.food === order.food && o.sauce === wrong)).toBe(false);
    act(s, { kind: 'fill', food: order.food });
    advance(s, steam[order.food]!);
    act(s, { kind: 'lift', pot: 0 });
    expect(act(s, { kind: 'serve', sauce: wrong }).kind).toBe('retry');
    expect(readSave(JSON.stringify(game))?.shift.plate?.retry).toBe(true);
    expect(act(s, { kind: 'serve', sauce: order.sauce }).coins).toBe(1);
    expect(s).toMatchObject({ coins: 1, tips: 0, sold: 1, recovered: 1, express: 0 });
    expect(readSave(JSON.stringify(game))).toBeTruthy();
  });

  it('cools on the plate but burns only in the basket', () => {
    const s = open(417, 1);
    const { food, sauce } = s.orders[1]!;
    for (let i=0; i<2; i++) act(s, { kind: 'fill', food });
    advance(s, steam[food]! + hot);
    act(s, { kind: 'lift', pot: 1 });
    expect(advance(s, scorch-hot).map(e => e.kind)).toEqual(['burn']);
    expect(act(s, { kind: 'lift', pot: 0 }).kind).toBe('discard');
    act(s, { kind: 'serve', sauce });
    expect(s.coins).toBe(3);
    expect(s.burnt).toBe(1);
  });

  it('delivers the express ticket first and replaces guests who give up', () => {
    const s = open(211, 5);
    s.orders[0] = { ...s.orders[1]!, express: true, due: 15, id: 0 };
    s.orders[1] = { ...s.orders[1]!, express: false, due: 24 };
    const { food, sauce } = s.orders[0];
    act(s, { kind: 'fill', food });
    advance(s, steam[food]!);
    act(s, { kind: 'lift', pot: 0 });
    expect(act(s, { kind: 'serve', sauce }).seat).toBe(0);
    expect(s.coins).toBe(8);
    expect(s.orders[0]).toEqual(ticket(211, 5, 4, s.time));
    advance(s, 24-s.time);
    expect(s.missed).toBeGreaterThan(0);
    expect(s.orders[1]?.id).toBeGreaterThan(4);
    advance(s, duration);
    expect(s.time).toBe(duration);
    expect(act(s, { kind: 'fill', food }).kind).toBe('block');
  });

  it('queues one refill, lets it change and starts it only when space opens', () => {
    const s = open(768, 2);
    for (const food of [0, 1, 2]) act(s, { kind: 'fill', food });
    act(s, { kind: 'fill', food: 0 });
    expect(s.refill).toBe(0);
    expect(act(s, { kind: 'fill', food: 0 }).kind).toBe('queue');
    expect(s.refill).toBeNull();
    for (const food of [1, 2]) act(s, { kind: 'fill', food });
    expect(s.refill).toBe(2);
    advance(s, 6);
    expect(act(s, { kind: 'lift', pot: 0 }).reload).toBe(2);
    expect(s.pots[0]).toEqual({ food: 2, ready: 16 });
    expect(s.refill).toBeNull();
  });

  it('charges once at burning, with a zero floor and a recoverable steamer', () => {
    const s = open(42, 6);
    s.coins = 5;
    for (const food of [0, 0, 0, 1]) act(s, { kind: 'fill', food });
    advance(s, 12);
    expect(s.coins).toBe(0);
    advance(s, .2);
    expect(s.lost).toBe(5);
    expect(s.burnt).toBe(3);
    act(s, { kind: 'lift', pot: 2 });
    expect(s.pots[2]?.food).toBe(1);
  });

  it('preserves a live order on reload and rejects damaged counters', () => {
    const game = start(95);
    game.mode = 'live';
    act(game.shift, { kind: 'fill', food: 1 });
    advance(game.shift, 7.5);
    expect(readSave(JSON.stringify(game))).toEqual({ ...game, mode: 'pause' });
    expect(readSave('broken')).toBeNull();
    expect(readSave('{}')).toBeNull();
    game.shift.orders[1]!.due = 80;
    expect(readSave(JSON.stringify(game))).toBeNull();
    game.shift = open(95, 1);
    game.history = [result(open(95, 0))];
    expect(readSave(JSON.stringify(game))).toBeTruthy();
    game.shift.pots[1] = { food: 6, ready: 4 };
    expect(readSave(JSON.stringify(game))).toBeNull();
  });

  it('offers only reachable ribbons and rewards reading the tickets', () => {
    expect([3, 4, 5, 6].map(lastGoal)).toEqual([
      'Last stamp · Ribbon out of reach', 'Stamp for Bronze', 'Stamp for Silver', 'Stamp for Gold',
    ]);
    const blind = sweep(842319);
    const planned = play(842319, 'refill', .25);
    expect(stamps(blind)).toBeLessThan(5);
    expect(stamps(planned)).toBe(7);
    expect(blind[6]!.recovered).toBeGreaterThan(0);
    expect(planned[6]!.recovered).toBe(0);
  });

  it('supports both a ribbon and a failed week on the same queue', () => {
    const good = play(64823, 'plan');
    expect(stamps(good)).toBeGreaterThanOrEqual(5);
    expect(stamps(play(64823, 'single'))).toBeLessThan(5);
    expect(play(64823, 'plan')).toEqual(good);
  });
});

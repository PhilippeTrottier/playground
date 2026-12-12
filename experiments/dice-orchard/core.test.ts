import { describe, expect, it } from 'vitest';
import { act, bustChance, createGame, crowCount, currentOrder, DAYS, GOAL, ORDERS, ROLLS, rollIndices, scoreHand, total } from './core.ts';
import { measure, orderDecisions, simulate } from './simulation.ts';
import type { Face, Game, Order } from './core.ts';
function rolled(seed = 42) { return act(createGame(seed), { type: 'roll' }); }
function hand(dice: Face[], order: Order = ORDERS[0]) { return scoreHand(dice, order); }
function fixture(dice: Face[], extra: Partial<Game> = {}): Game { return { ...createGame(42), dice, held: dice.map(() => false), rolls: 1, ...extra }; }

describe('Dice Orchard hands and decisions', () => {
  it('scores the best combination plus fruit and the visible market order once', () => {
    expect(hand(['apple','apple'])).toMatchObject({ base:2, combo:'One pair', bonus:4, order:0, total:6 });
    expect(hand(['apple','pear','plum'])).toMatchObject({ base:6, combo:'Fruit trio', bonus:8, total:14 });
    expect(hand(['apple','apple','pear','plum'])).toMatchObject({ combo:'Fruit trio', bonus:8 });
    expect(hand(['apple','apple','pear','pear'])).toMatchObject({ combo:'Two pairs', bonus:12 });
    expect(hand(['apple','apple','apple'])).toMatchObject({ combo:'Three of a kind', bonus:12, order:8, total:23 });
    expect(hand(['apple','apple','apple','pear','pear'])).toMatchObject({ combo:'Full house', bonus:22, total:37 });
    expect(hand(['pear','pear','pear','pear'])).toMatchObject({ combo:'Four of a kind', bonus:24, total:32 });
    expect(hand(['plum','plum','plum','plum','plum'], ORDERS[2])).toMatchObject({ combo:'Five of a kind', bonus:40, order:10, total:65 });
    expect(hand(['crow','crow','apple'])).toMatchObject({ base:1, bonus:0, total:1 });
    for (const order of ORDERS) expect(scoreHand(['apple','apple','apple','pear','pear'], order).order).toBe(['apples','pairs','full'].includes(order.id) ? order.bonus : 0);
  });
  it('counts order progress in distinct pairs, types or individual fruit, capped at the target', () => {
    const dice: Face[] = ['apple','apple','apple','apple','pear'];
    expect(ORDERS.map(order => scoreHand(dice, order).matched)).toEqual([3,1,0,2,1,5]);
    expect(hand(['apple','apple','pear','pear','crow'], ORDERS[4])).toMatchObject({ matched:2, order:8 });
    expect(hand(['apple','pear','plum','crow','crow'], ORDERS[3])).toMatchObject({ matched:3, order:7 });
    expect(hand(['apple','pear','pear','plum','crow'], ORDERS[5])).toMatchObject({ matched:4, order:0 });
  });
  it('keeps seeded rolls and shuffled orders reproducible and leaves old states untouched', () => {
    const initial = createGame(42); const next = act(initial,{ type:'roll' });
    expect(next).toEqual(rolled()); expect(initial.dice).toEqual([]); expect(next.dice).toHaveLength(5);
    expect(new Set(next.orders.map(order => order.id)).size).toBe(DAYS);
    expect(createGame(Number.NaN).seed).toBe(1); expect(createGame(-1).seed).toBe(4294967295);
  });
  it('holds only selected fruit, keeps crows locked, and consumes randomness only for rerolled dice', () => {
    const initial = fixture(['apple','pear','plum','crow','apple']);
    const held = act(act(initial,{ type:'hold',index:0 }),{ type:'hold',index:2 });
    expect(rollIndices(held)).toEqual([1,4]);
    const next = act(held,{ type:'roll' });
    expect(next.dice[0]).toBe('apple'); expect(next.dice[2]).toBe('plum'); expect(next.dice[3]).toBe('crow');
    expect(next.held).toEqual([true,false,true,false,false]);
    expect(initial.held).toEqual([false,false,false,false,false]);
    expect(act(held,{type:'hold',index:3})).toBe(held); expect(act(held,{type:'hold',index:NaN})).toBe(held);
    expect(act(createGame(0),{type:'bank'}).results).toEqual([]);
    const allHeld = { ...held, held:[true,true,true,false,true] }; expect(act(allHeld,{type:'roll'})).toBe(allHeld);
  });
  it('protects previous deliveries on a crow loss and gives bust priority on the last roll', () => {
    const banked = act(rolled(),{type:'bank'}); const before = total(banked);
    let bust = fixture(['apple','pear','plum','crow','crow'],{ rolls:ROLLS-1, results:banked.results });
    for (let seed=0; crowCount(bust)<3; seed++) bust = act(fixture(['apple','pear','plum','crow','crow'],{ random:seed,rolls:ROLLS-1,results:banked.results }),{type:'roll'});
    expect(bust.results.at(-1)?.reason).toBe('crows'); expect(bust.results.at(-1)?.score).toBe(0); expect(total(bust)).toBe(before);
    const safe = act(fixture(['apple','apple','apple','apple','pear'],{ rolls:ROLLS-1,held:[true,true,true,true,false] }),{type:'roll'});
    expect(safe.results.at(-1)?.reason).toBe('full'); expect(total(safe)).toBe(scoreHand(safe.dice,currentOrder(safe)).total);
    const next = act(banked,{type:'next'}); expect(next).toMatchObject({day:2,rolls:0,dice:[],held:[]}); expect(next.random).toBe(banked.random);
  });
  it('calculates the risk of selected dice rather than one die or all dice', () => {
    expect(bustChance(0,5)).toBeCloseTo(276/7776,12); expect(bustChance(1,1)).toBe(0);
    expect(bustChance(2,1)).toBeCloseTo(1/6,12); expect(bustChance(2,2)).toBeCloseTo(11/36,12);
    expect(bustChance(2,0)).toBe(0); expect(bustChance(3,0)).toBe(1);
  });
  it('completes winning and losing seasons, supports exact replay, and freezes finished actions', () => {
    const games=Array.from({length:100},(_,seed)=>simulate(seed,'market'));
    expect(games.some(game=>total(game)>=GOAL)).toBe(true); expect(games.some(game=>total(game)<GOAL)).toBe(true);
    for (const game of games) {
      expect(game.results).toHaveLength(DAYS); expect(game.status).toBe('finished');
      expect(game.results.every(result=>result.rolls>=1 && result.rolls<=ROLLS)).toBe(true);
      expect(act(game,{type:'roll'})).toBe(game); expect(act(game,{type:'bank'})).toBe(game); expect(act(game,{type:'next'})).toBe(game);
      expect(simulate(game.seed,'market')).toEqual(game);
    }
  });
  it('rewards selected holds over immediate banking and changes decisions with market orders', () => {
    const safe=measure(100001,1000,'first-roll'); const market=measure(100001,1000,'market');
    expect(market.mean-safe.mean).toBeGreaterThan(20); expect(safe.winRate).toBeLessThan(.25);
    expect(market.winRate).toBeGreaterThan(.42); expect(market.winRate).toBeLessThan(.65);
    expect(market.bustRate).toBeLessThan(.15); expect(market.ordersPerSeason).toBeGreaterThan(2);
    expect(orderDecisions().fraction).toBeGreaterThan(.15);
  });
});

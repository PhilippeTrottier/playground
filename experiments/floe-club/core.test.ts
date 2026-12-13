import { describe, expect, it } from 'vitest';
import {
  aimAt, bonusRadius, brush, distance, ends, Flight, fresh, launch, nextEnd,
  longMark, path, radius, random, rings, rink, settle, shortMark, sideFor, step, tally, throws, totals,
} from './core.ts';
import type { Rink, Stone } from './core.ts';
import { choose, play } from './skip.ts';
import { endStory, outcome, tourStory } from './results.ts';
import { valid } from './save.ts';

const plain: Rink = { ...rink(1, 0), house: { x: 180, y: 120 } };
const stone = (id: number, x: number, y = 120): Stone => ({ x, y, id, side: id % 2 ? 1 : 0 });

describe('tour rules', () => {
  it('counts stones until the first rival and allows a separate star point', () => {
    const field = { ...plain, star: { x: 40, y: 120 } };
    const stones = [stone(0, 178), stone(1, 220), stone(2, 210), stone(3, 35), stone(4, 111)];
    expect(tally(field, stones)).toEqual({ score: [2, 1], counting: [0, 2], bonus: 3 });
    expect(tally(field, [stone(0, 160), stone(1, 200)])).toMatchObject({ score: [0, 0] });
    expect(tally(field, [stone(0, 180 + rings), stone(1, 40, 120 + bonusRadius)])).toMatchObject({ score: [1, 1] });
    expect(tally(plain, [stone(0, 180 + rings + .1)])).toMatchObject({ score: [0, 0] });
  });

  it('keeps targets apart, fixed objects off the launch and lanes varied across fresh tours', () => {
    const roll = random(4702);
    const layouts = new Set<string>();
    for (let i = 0; i < 150; i++) {
      const seed = roll() * 0xffffffff >>> 0;
      for (let end = 0; end < ends; end++) {
        const r = rink(seed, end);
        layouts.add(JSON.stringify(r));
        const circles = [{ ...r.house, r: rings }, ...r.floes, ...r.frost];
        if (r.star) circles.push({ ...r.star, r: bonusRadius });
        circles.forEach((a, j) => {
          expect(distance(a, launch)).toBeGreaterThan(a.r + radius);
          for (const b of circles.slice(j + 1)) expect(distance(a, b)).toBeGreaterThan(a.r + b.r);
        });
      }
    }
    expect(layouts.size).toBeGreaterThan(1300);
  });

  it('completes a seeded tour with alternating last throw, valid checkpoints, and clean restart', () => {
    let match = fresh(24);
    for (let i = 0; i < ends; i++) {
      for (let j = 0; j < throws; j++) {
        expect(sideFor(match)).toBe((i + j) % 2);
        const arena = rink(match.seed, match.end);
        const result = play(arena, match, aimAt(arena.house, j % 3 - 1, j % 2 === 1));
        expect(result.elapsed).toBeLessThan(22);
        match = settle(match, result.result());
        expect(valid(match)).toBe(true);
      }
      match = nextEnd(match);
      expect(match.end).toBe(i + 1);
      expect(match.stones).toHaveLength(0);
    }
    expect(totals(match.card).reduce((a, b) => a + b)).toBeGreaterThan(0);
    expect(valid(match)).toBe(true);
    expect(fresh(match.seed)).toMatchObject({ end: 0, card: [], turn: 0, stones: [] });
  });

  it('rejects corrupt saves and duplicate or impossible stones', () => {
    expect(valid({ ...fresh(9), card: [[34, 1]], end: 1 })).toBe(false);
    expect(valid({ ...fresh(9), turn: 1, stones: [stone(0, Infinity)] })).toBe(false);
    expect(valid({ ...fresh(9), turn: 2, stones: [stone(0, 12), stone(0, 55)] })).toBe(false);
    expect(valid({ ...fresh(9), turn: 11 })).toBe(false);
    expect(valid({ ...fresh(9), turn: 1, end: 10 })).toBe(false);
  });
});

describe('delivery', () => {
  it('curves on opposite sides and reaches the marker on clean ice', () => {
    for (const curl of [-1, 0, 1]) {
      const shot = aimAt(plain.house, curl);
      const f = new Flight(plain, [], 0, 0, shot);
      for (let n = 0; n < 150; n++) f.tick();
      expect(Math.sign(f.moving.x - launch.x)).toBe(curl);
      expect(f.moving.y).toBeGreaterThan(plain.house.y);
      expect(f.moving.y).toBeLessThan(launch.y);
      expect(path(shot, 1)).toEqual(plain.house);
      while (!f.done) f.tick();
      expect(distance(f.result()[0]!, plain.house)).toBeLessThan(.002);
    }
  });

  it('transfers momentum on contact and takes a stone out with a drive', () => {
    const match = { ...fresh(3), turn: 1, stones: [stone(0, 180)] };
    const shot = aimAt(plain.house, 0, true);
    const f = play(plain, match, shot);
    expect(f.result().map(s => s.id)).toEqual([1]);
    expect(f.guided).toBe(false);
    expect(tally(plain, f.result()).score).toEqual([0, 1]);
    expect(play(plain, fresh(3), shot).result()).toHaveLength(0);
    const reply = choose(match, 0);
    expect(tally(rink(3, 0), play(rink(3, 0), match, reply).result()).score).toEqual([0, 1]);
  });

  it('lets an arc bypass a floe, and removes short rebounds', () => {
    const ice = { ...plain, floes: [{ x: 180, y: 330, r: 23 }] };
    const straight = play(ice, fresh(1), aimAt(plain.house));
    expect(straight.guided).toBe(false);
    expect(straight.result()).toHaveLength(0);
    const arc = play(ice, fresh(1), aimAt(plain.house, 1));
    expect(tally(ice, arc.result()).score).toEqual([1, 0]);
  });

  it('lets a timed sweep offset snow and adds greater distance early', () => {
    const snow = { ...plain, frost: [{ x: 180, y: 330, r: 54 }] };
    const aim = aimAt(plain.house);
    expect(play(snow, fresh(1), aim, true).moving.y).toBeLessThan(play(snow, fresh(1), aim).moving.y - 65);
    const glide = (start: number) => {
      const f = new Flight(plain, [], 0, 0, aimAt({ x: 180, y: 230 }));
      while (!f.done) f.tick(f.elapsed >= start && f.swept < brush);
      expect(f.swept).toBeLessThanOrEqual(brush + step);
      return f.moving.y;
    };
    expect(glide(0)).toBeLessThan(glide(4));
  });
});

it('projects a coast through snow without advancing play and caps a held sweep', () => {
  const r = { ...plain, frost: [{ x: 180, y: 330, r: 54 }] };
  const f = new Flight(r, [], 0, 0, aimAt(plain.house));
  const before = f.coast()!;
  expect(f.moving.y).toBe(launch.y);
  for (let i = 0; i < 135; i++) f.tick(true);
  const mark = f.coast()!;
  expect(mark.y).toBeLessThan(before.y);
  while (!f.done) f.tick();
  expect(distance(mark, f.moving)).toBeLessThan(.001);
  const held = new Flight(plain, [], 0, 0, aimAt({ x: 180, y: 210 }));
  while (!held.done) held.tick(true);
  expect(held.swept).toBeCloseTo(brush, 2);
});

describe('shot length and results', () => {
  it('leaves a short guard on clear ice without changing the bend or lateral aim', () => {
    const shot = aimAt({ x: 192, y: launch.y }, -1);
    const stone = play(plain, fresh(1), shot).result()[0]!;
    expect(shot).toMatchObject({ x: 192, y: shortMark, curl: -1 });
    expect(distance(stone, shot)).toBeLessThan(.002);
    expect(tally(plain, [stone]).counting).toEqual([]);
    expect(aimAt({ x: 192, y: -1 }, -1).y).toBe(longMark);
  });

  it('distinguishes a blank end from a tie split between the rings and star', () => {
    const field = { ...plain, star: { x: 40, y: 120 } };
    const m = { ...fresh(1), stones: [stone(1, 180), stone(2, 40)] };
    const split = tally(field, m.stones);
    expect(outcome(split.score)).toBe('tie');
    expect(endStory(split, m)).toBe('Otter scored 1 in the rings. You took the star.');
    expect(endStory(tally(field, []), fresh(1))).toBe('No points this end.');
  });

  it('uses cumulative scores for the cup even when the final end goes the other way', () => {
    const m = fresh(3);
    m.card = [[0, 2], [1, 0]];
    expect(outcome(totals(m.card))).toBe('loss');
    expect(tourStory(m)).toBe('Otter’s best end was First light with 2 points.');
    m.card.push([1, 0]);
    expect(tourStory(m)).toBe('You drew level on the last end.');
    m.card.push([0, 1], [2, 0]);
    expect(outcome(totals(m.card))).toBe('win');
    expect(tourStory(m)).toBe('You came from behind on the last end.');
  });
});

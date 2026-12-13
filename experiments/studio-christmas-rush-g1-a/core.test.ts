import { describe, expect, it } from 'vitest';
import { bargains, choose, duration, sealTime, start, step, target, type Cue, type Game } from './core.ts';
import { restore, save } from './bookmark.ts';

function play(g: Game, ticks: number, x = 0, y = 0) {
  const cues: Cue[] = [];
  const track = (cue: Cue) => { cues.push(cue); };
  for (let i = 0; i < ticks; i++)step(g, x, y, track);
  return cues;
}
function empty() {
  const g = start(147);
  g.foes = []; g.bells = []; g.spawn = 100000;
  return g;
}
describe('Clock Square', () => {
  it('fires where the skater last faced, then hooks back to the moving skater', () => {
    const g = empty();
    step(g, -1, 0);
    expect(play(g, 5)).toContain('cast');
    const s = g.stars[0]!;
    expect(s.x).toBeLessThan(g.x);
    play(g, 29, 0, 1);
    expect(s.age).toBeGreaterThanOrEqual(31);
    expect(s.angle).toBeGreaterThan(0);
    expect(s.angle).toBeLessThan(Math.PI / 2);
    expect(play(g, 50, 0, 1)).toContain('catch');
    expect(g.stars).not.toContain(s);
  });
  it('recognizes the second hit only on return', () => {
    const g = empty();
    const foe = start(147).foes[0]!;
    foe.hp = 7;
    g.foes.push(foe);
    g.volley = 1;
    step(g, 0, 0);
    g.volley = 150;
    const out = play(g, 29);
    expect(out.filter(c => c === 'hit')).toHaveLength(1);
    expect(foe.hp).toBe(5);
    expect(play(g, 25)).toContain('pop');
    expect(g.returns).toBe(1);
    expect(g.kills).toBe(1);
    expect(g.bells).toHaveLength(1);
  });
  it('preserves analog input and distinct skater abilities', () => {
    const slow = empty(), fast = empty();
    step(slow, .5, 0); step(fast, 1, 0);
    expect(slow.x * 2).toBeCloseTo(fast.x);
    const hare = start(1, 0, 'hare'), mouse = start(1, 0, 'mouse');
    play(hare, 6, 1, 0);
    expect(hare.stars).toHaveLength(2);
    expect(hare.x).toBeGreaterThan(fast.x * 6);
    expect(hare.hp).toBeLessThan(mouse.hp);
    expect(play(mouse, 12)).toContain('bell');
  });
  it('freezes during a wish and only applies an offered effect once', () => {
    const g = empty();
    g.bells.push({ x: 0, y: 0, value: target(g), magnet: true });
    expect(play(g, 1)).toEqual(['bell', 'level']);
    expect(new Set(g.choices).size).toBe(3);
    const saved = structuredClone(g);
    play(g, 61, -1, 0); choose(g, 'fire');
    expect(g).toEqual(saved);
    const k = g.choices[0]!;
    choose(g, k); choose(g, k);
    expect(g.level).toBe(1);
    expect(g.history).toEqual([k]);
    expect(g.choices).toEqual([]);
  });
  it('guards a parcel, then presents three one-time tradeoffs', () => {
    const g = empty();
    g.ticks = 1799;
    expect(play(g, 1)).toContain('gift');
    expect(g.foes.filter(f => f.guard)).toHaveLength(5);
    g.x = g.gift!.x; g.y = g.gift!.y;
    step(g, 0, 0);
    expect(new Set(g.choices).size).toBe(3);
    expect(g.choices.every(k => k in bargains)).toBe(true);
    expect(g.foes.some(f => f.guard)).toBe(false);
    const k = g.choices[0]!;
    choose(g, k);
    expect(g.history).toContain(k);
    expect(g.level).toBe(0);
  });
  it('gives time to skate clear before an audit hits', () => {
    const g = empty();
    g.audits.push({ x: 0, y: 0, angle: 0, age: 0, delay: 0 });
    const escaped = structuredClone(g);
    play(g, sealTime - 1);
    expect(g.hp).toBe(g.max);
    expect(play(g, 1)).toEqual(expect.arrayContaining(['seal', 'hurt']));
    play(escaped, sealTime + 13, 0, 1);
    expect(escaped.hp).toBe(escaped.max);
  });
  it('reproduces a run from a saved mid-volley snapshot', () => {
    const g = start(321, 460);
    play(g, 27, .3, -.4);
    const result = restore(save(g, 'escalation'));
    expect(result.note).toBe('escalation');
    expect(play(result.game, 128, 1, 0)).toEqual(play(g, 128, 1, 0));
    expect(result.game).toEqual(g);
    expect(() => restore(save(g, '').replace('fox-clock', 'other'))).toThrow();
    expect(() => restore(save(g, '').replace('"hero":"fox"', '"hero":5'))).toThrow();
    expect(() => restore('{}')).toThrow();
  });
  it('pushes overlapping clerks apart and boosts them only near a chief', () => {
    const g = empty();
    const clerk = start(123).foes[0]!;
    const chief = start(123, 460).foes.find(f => f.kind === 'chief')!;
    const partner = { ...clerk, x: clerk.x + 3, id: 12 };
    g.foes.push(clerk, partner, { ...chief, x: clerk.x + 59, y: clerk.y });
    step(g, 0, 0);
    expect(clerk.haste).toBe(true);
    expect(partner.x - clerk.x).toBeGreaterThan(10);
    g.foes.pop();
    step(g, 0, 0);
    expect(clerk.haste).toBe(false);
  });
  it('ends immediately on a lethal collision', () => {
    const g = empty();
    g.hp = 1;
    g.foes.push({ ...start(8).foes[0]!, x: 0, y: 0 });
    expect(play(g, 10, 1, 0)).toEqual(['hurt', 'lose']);
    expect(g.status).toBe('lost');
    expect(g.ticks).toBe(1);
    expect(g.hp).toBe(0);
  });
  it('wins exactly at midnight even with an enemy in contact', () => {
    const g = empty();
    g.ticks = duration - 2; g.hp = 1;
    step(g, 0, 0);
    expect(g.status).toBe('play');
    g.foes.push({ ...start(8).foes[0]!, x: 0, y: 0 });
    expect(play(g, 4)).toEqual(['pop', 'win']);
    expect(g.ticks).toBe(duration);
    expect(g.status).toBe('won');
    expect(g.foes).toHaveLength(0);
  });
});

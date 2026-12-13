import { describe, expect, it } from 'vitest';
import { course, tracks, type Course } from './course.ts';
import { dt, landing, launch, order, points, result, retryGoal, standings, start, steer, tick, type Cue } from './core.ts';
import { decode, stageOf, type Run } from './save.ts';
import { trackTest, trial } from './trials.ts';

describe('racing lines', () => {
  it('gives every row a ground pickup and keeps initial instruction rows fair', () => {
    for (const seed of [0, 377, 2311, 4294967295]) {
      tracks.forEach((_, i) => {
        const track = course(seed, i);
        expect(track.rows[0]!.items).toEqual([{ kind: 'pollen', lane: 0 }]);
        for (const row of track.rows) {
          const safe = row.items.find(item => ['pollen', 'leaf'].includes(item.kind))!;
          expect(safe).toBeDefined();
          expect(row.items.some(item => item.kind === 'burr' && item.lane === safe.lane)).toBe(false);
        }
      });
    }
  });
  it('interpolates lane changes, stays on the road and spends one charge per takeoff', () => {
    const race = start(), track = course(0, 2), me = race.riders[0]!;
    expect(steer(me, 3)).toBe('edge');
    steer(me, 1);
    for (let i = 0; i < 6; i++) tick(track, race);
    expect(me.x).toBeCloseTo(.5);
    expect(launch(me)).toBe('launch');
    expect(launch(me)).toBe('flying');
    const events: Cue[] = [];
    for (let i = 0; i < 99; i++) tick(track, race, cue => events.push(cue));
    expect(events).toEqual(['land']);
    expect(me.x).toBe(1);
    expect(launch(me)).toBe('empty');
  });
  it('resolves flight and ground routes at the crossing, including recovery', () => {
    const track: Course = { ...course(1, 3), rows: [
      { d: 1, items: [{ kind: 'burr', lane: 0 }, { kind: 'hoop', lane: 0 }, { kind: 'leaf', lane: 1 }] },
      { d: 6, items: [{ kind: 'pollen', lane: 0 }] },
    ] };
    const race = start(), me = race.riders[0]!;
    const events: Cue[] = [];
    for (let i = 0; i < 6; i++) tick(track, race, cue => events.push(cue));
    expect(events).toEqual(['burr']);
    expect(me.stun).toBeGreaterThan(1);
    launch(me);
    expect(me.stun).toBe(0);
    const fly = start(), air = fly.riders[0]!;
    launch(air);
    for (let i = 0; i < 30; i++) tick(track, fly, cue => events.push(cue));
    expect(events).toEqual(['burr', 'hoop']);
    expect(air.charges).toBe(1);
    expect(air.pickups).toBe(0);
    expect(air.rush).toBeGreaterThan(1);
  });
  it('restores a mid-flight save exactly and rejects corrupt checkpoints', () => {
    const run: Run = { seed: 0, results: [], race: start(), version: 1, sound: false };
    const track = course(0, 0);
    for (let i = 0; i < 10 / dt; i++) tick(track, run.race);
    launch(run.race.riders[0]!);
    const restored = decode(JSON.stringify(run))!;
    expect(stageOf(restored)).toBe(0);
    expect(result(track, restored.race)).toEqual(result(track, run.race));
    run.race.riders[0]!.d = -1;
    expect(decode(JSON.stringify(run))).toBeNull();
    expect(decode('null')).toBeNull();
    expect(decode('{')).toBeNull();
  });
  it('forecasts a natural landing and awards a touchdown on a nearby leaf', () => {
    const race = start(), me = race.riders[0]!;
    const forecast = landing(me);
    const track: Course = { ...course(2, 1), rows: [
      { d: forecast + 3, items: [{ kind: 'leaf', lane: 0 }] },
    ] };
    launch(me);
    const cues: Cue[] = [];
    while (me.air > 0) tick(track, race, cue => cues.push(cue));
    expect(Math.abs(me.d - forecast)).toBeLessThan(1);
    while (!me.row) tick(track, race, cue => cues.push(cue));
    expect(cues).toEqual(['land', 'skip']);
    expect(me.charges).toBe(1);
    expect(me.skips).toBe(1);
    expect(me.rush).toBeGreaterThan(2);
  });
  it('keeps quarter splits and a previous attempt when reloading a retry', () => {
    const track = course(2318, 0), race = start();
    while (!race.riders[0]!.finish) tick(track, race);
    expect(race.splits).toHaveLength(4);
    expect(race.splits[3]).toBe(race.riders[0]!.finish);
    const retry: Run = { seed: 2318, results: [], race: start(), best: race.splits, version: 1, sound: true };
    expect(decode(JSON.stringify(retry))?.best).toEqual(race.splits);
    retry.best = [1, 2];
    expect(decode(JSON.stringify(retry))).toBeNull();
  });
  it('settles points ties with combined time', () => {
    const sample = result(course(9, 0), start());
    const results = [{ ...sample, times: [100, 99, 110, 115, 120] }, { ...sample, times: [95, 97, 111, 115, 120] }];
    expect(standings(results)[0]).toEqual({ id: 0, score: points[0]! + points[1]!, total: 195 });
    expect(order(sample.times)).toHaveLength(5);
  });
  it('sets a reachable retry target and measures the closing quarter', () => {
    const track = course(523137, 0);
    const race = start();
    const outcome = result(track, race);
    expect(outcome.closing).toBeLessThan(0);
    const previous = { ...outcome, times: [100.003, 100, 102, 103, 104] };
    const last = { ...outcome, times: [105, 100.019, 107, 108, 110] };
    expect(retryGoal([previous, last])).toBe('Beat 1:40.01 for 1st in the cup.');
    expect(retryGoal([{ ...outcome, times: [99, 100, 101, 102, 103] }])).toBe('');
  });
  it('lets the player dodge each follow-up in the first-course weave', () => {
    const { rows } = course(148, 0);
    const pairs = rows.filter((r, i) => i && Math.abs(r.d - rows[i - 1]!.d - 19) < .001);
    expect(pairs.length).toBeGreaterThan(3);
    for (const pair of pairs) {
      const [burr, pollen] = pair.items;
      expect(Math.abs(burr!.lane - pollen!.lane)).toBe(1);
    }
  });
  it('reaches both cup outcomes and rewards looking beyond a single held action', () => {
    const deliberate = trial(trackTest(19805, 'read'));
    const repeat = trial(trackTest(19805, 'spam'));
    expect(deliberate.place).toBe(0);
    expect(repeat.place).toBe(4);
    expect(repeat.duration - deliberate.duration).toBeGreaterThan(90);
  });
});

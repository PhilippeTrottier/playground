import { describe, expect, it } from 'vitest';
import { act, createGame, dockX, emergencyRescue, returnDistance, returnRoute } from './core.ts';
import { sampleSequence, sequence } from './presentation.ts';
import type { Action } from './core.ts';

function started() { const game = createGame(); act(game, 'launch'); return game; }
function transition(before: ReturnType<typeof createGame>, action: Action) {
  const after = structuredClone(before);
  act(after, action);
  return sequence(before, after, action);
}

describe('Mining action choreography', () => {
  it('shows material impact, intermediate travel, then ore collection without mutating rules', () => {
    const before = started();
    const value = transition(before, 'down');
    expect(value.cues.map((cue) => cue.sound)).toEqual(['engine', 'copper', 'collect']);
    expect(sampleSequence(value, .16)).toMatchObject({ x: dockX, y: .5, done: false });
    expect(value.impactAt).toBeLessThan(.16);
    expect(value.cues.find((cue) => cue.sound === 'collect')!.time).toBeGreaterThan(.16);
    expect(before.cargo).toEqual([]);
    expect(value.after.cargo).toEqual(['copper']);
  });
  it('follows every bend of the fuel-cost route before unloading at the dock', () => {
    const before = started();
    for (const [x, y] of [[5, 1], [5, 2], [6, 2], [7, 2]]) before.grid[y!]![x!] = 'air';
    before.x = 7; before.y = 2; before.cargo = ['gold'];
    const route = returnRoute(before);
    expect(route.length - 1).toBe(returnDistance(before));
    const value = transition(before, 'return');
    expect(value.points.map(({ x, y }) => ({ x, y }))).toEqual(route);
    for (let i = 1; i < value.points.length; i++) {
      const a = value.points[i - 1]!; const b = value.points[i]!;
      const middle = sampleSequence(value, (a.time + b.time) / 2);
      expect(middle.x).toBe((a.x + b.x) / 2);
      expect(middle.y).toBe((a.y + b.y) / 2);
    }
    expect(value.depositAt).toBe(value.points.at(-1)!.time);
    expect(sampleSequence(value, value.depositAt)).toMatchObject({ x: dockX, y: 0, done: false });
    expect(value.cues.find((cue) => cue.sound === 'unload')!.time).toBe(value.depositAt);
    expect(sampleSequence(value, value.duration).done).toBe(true);
    expect(before.credits).toBe(0);
    expect(value.after.credits).toBe(18);
  });
  it('keeps reduced-motion travel continuous and exposes failure, cooling and upgrade sounds', () => {
    const before = started(); act(before, 'down');
    const returned = structuredClone(before); act(returned, 'return');
    const reduced = sequence(before, returned, 'return', true);
    expect(sampleSequence(reduced, .04).y).toBe(.5);
    expect(reduced.duration).toBeLessThan(sequence(before, returned, 'return').duration);
    expect(transition(before, 'cool').cues.map((cue) => cue.sound)).toContain('cool');
    expect(transition(before, 'tank').cues.map((cue) => cue.sound)).toContain('blocked');
    returned.credits = 40;
    expect(transition(returned, 'drill').cues.map((cue) => cue.sound)).toContain('upgrade');
    const rescued = structuredClone(before); emergencyRescue(rescued);
    expect(sequence(before, rescued, 'tow').cues.map((cue) => cue.sound)).toContain('rescue');
  });
  it('shows the overheating cut before towing through its newly opened tunnel', () => {
    const before = started(); act(before, 'down');
    before.grid[2]![dockX] = 'vent'; before.heat = 80;
    const value = transition(before, 'down');
    expect(value.after.event).toBe('rescue');
    expect(value.points.map(({ y }) => y)).toEqual([1, 2, 1, 0]);
    expect(value.cues.find((cue) => cue.sound === 'vent')!.time).toBeLessThan(value.cues.find((cue) => cue.sound === 'rescue')!.time);
  });
  it('keeps a refused return at the rig instead of animating a trip that never happened', () => {
    const before = started(); act(before, 'down'); before.fuel = 0;
    const value = transition(before, 'return');
    expect(value.points).toEqual([{ x: dockX, y: 1, time: 0 }]);
    expect(value.cues).toEqual([{ time: 0, sound: 'blocked' }]);
  });
});

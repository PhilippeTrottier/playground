import { describe, expect, it } from 'vitest';
import { act, createGame } from './core.ts';
import { levels } from './levels.ts';
import { soundEvents } from './audio.ts';
import { transportFrames } from './motion.ts';

describe('Transport presentation events', () => {
  it('retains dock-bound carriers for their full final journey, then clears stale motion on revision', () => {
    let game = act(createGame(levels[0]!, levels[0]!.solution), { type: 'start' });
    let arrivals = 0;
    const heard = new Set<string>();
    while (game.status === 'running') {
      const before = game;
      game = act(game, { type: 'tick' });
      soundEvents(before, game, { type: 'tick' }).forEach((event) => heard.add(event));
      for (const item of game.transports) {
        if (item.outcome === 'travel' || item.outcome === 'deliver') {
          const frames = transportFrames(item, game.level, false);
          expect(frames[0]!['transform']).not.toBe(frames.at(-1)!['transform']);
          expect(item.previous).not.toBe(item.cell);
        }
        if (item.outcome === 'deliver') {
          arrivals++;
          expect(game.parcels.some((parcel) => parcel.id === item.id)).toBe(false);
          expect(transportFrames(item, game.level, false).at(-1)!['opacity']).toBe(0);
        }
      }
    }
    expect(arrivals).toBe(4);
    expect([...heard]).toEqual(expect.arrayContaining(['load', 'belt', 'switch', 'deliverA', 'clear']));
    expect(game.transports.some((item) => item.outcome === 'deliver')).toBe(true);
    expect(act(game, { type: 'revise' }).transports).toEqual([]);
  });

  it('keeps both letters visible after a same-cell collision, including reduced motion', () => {
    let game = act(createGame(levels[5]!), { type: 'start' });
    while (game.status === 'running') game = act(game, { type: 'tick' });
    const pair = game.transports.filter((item) => item.outcome === 'fault');
    expect(pair).toHaveLength(2);
    expect(pair[0]!.cell).toBe(pair[1]!.cell);
    for (const reduced of [false, true]) expect(transportFrames(pair[0]!, game.level, reduced, -8).at(-1)!['transform'])
      .not.toBe(transportFrames(pair[1]!, game.level, reduced, 8).at(-1)!['transform']);
  });

  it('emits failure/restart/pause/edit events and a restrained reduced-motion alternative', () => {
    const ready = createGame(levels[0]!);
    const running = act(ready, { type: 'start' });
    expect(soundEvents(ready, running, { type: 'start' })).toEqual(['start']);
    expect(soundEvents(running, act(running, { type: 'pause' }), { type: 'pause' })).toEqual(['pause']);
    let game = running;
    let previous = game;
    while (game.status === 'running') { previous = game; game = act(game, { type: 'tick' }); }
    expect(soundEvents(previous, game, { type: 'tick' })).toContain('jam');
    expect(game.transports.some((item) => item.outcome === 'fault')).toBe(true);
    expect(soundEvents(game, act(game, { type: 'revise' }), { type: 'revise' })).toEqual(['restart']);
    const item = game.transports[0]!;
    const frames = transportFrames(item, game.level, true);
    expect(frames[0]!['transform']).toBe(frames[1]!['transform']);
  });
});

import { describe, expect, it } from 'vitest';
import { act, createGame, manifest, output, parcelCount, simulate, snapshot, totalParcels } from './core.ts';
import type { Game, Level, Tile } from './core.ts';
import { levels } from './levels.ts';

function tick(game: Game, count = 1): Game {
  for (let index = 0; index < count; index++) game = act(game, { type: 'tick' });
  return game;
}

function fixture(width: number, height: number, tiles: readonly (Tile | null)[], maxBeats = 20): Level {
  return { name: 'Test route', instruction: '', insight: '', width, height, tiles, maxBeats, solution: {} };
}

function combinations(level: Level): Record<number, number>[] {
  let choices: Record<number, number>[] = [{}];
  level.tiles.forEach((tile, cell) => {
    if (tile?.kind !== 'junction') return;
    choices = choices.flatMap((settings) => tile.directions.map((_, index) => ({ ...settings, [cell]: index })));
  });
  return choices;
}

describe('Cargo line production rules', () => {
  it('validates every handcrafted board and completes all six reference routes', () => {
    expect(levels).toHaveLength(6);
    for (const level of levels) {
      expect(level.tiles).toHaveLength(level.width * level.height);
      const dispatches = level.tiles.flatMap((tile) => tile?.kind === 'source' ? [tile.dispatches] : []);
      for (const queue of dispatches) {
        expect(new Set(queue.map((item) => item.beat)).size).toBe(queue.length);
        expect(queue.every((item) => item.beat > 0 && Number.isInteger(item.beat))).toBe(true);
      }
      const before = JSON.stringify(level);
      const result = simulate(level, level.solution);
      expect(result.status, snapshot(result)).toBe('won');
      expect(result.delivered).toEqual(manifest(level));
      expect(result.parcels).toEqual([]);
      expect(result.beat).toBeLessThan(level.maxBeats);
      expect(result.fault).toEqual([]);
      expect(JSON.stringify(level)).toBe(before);
      expect(simulate(level, level.solution)).toEqual(result);
      expect(simulate(level, {}).status).toBe('jammed');
    }
  });

  it('exhaustively checks all switch configurations, including alternatives to the reference route', () => {
    const measurements = levels.map((level) => {
      const states = combinations(level);
      const outcomes = states.map((settings) => simulate(level, settings));
      expect(outcomes.every((game) => game.status === 'won' || game.status === 'jammed')).toBe(true);
      expect(outcomes.every((game) => game.beat <= level.maxBeats)).toBe(true);
      for (const game of outcomes.filter((game) => game.status === 'won')) {
        expect(parcelCount(game)).toBe(totalParcels(level));
        expect(game.delivered).toEqual(manifest(level));
      }
      return { configurations: states.length, solutions: outcomes.filter((game) => game.status === 'won').length };
    });
    expect(measurements.every((item) => item.solutions > 0 && item.solutions < item.configurations)).toBe(true);
    expect(measurements[4]!.solutions).toBeGreaterThan(1);
  });

  it('does not advance until dispatched, freezes on pause, and steps exactly one beat', () => {
    const ready = createGame(levels[0]!);
    expect(act(ready, { type: 'tick' })).toBe(ready);
    expect(act(ready, { type: 'pause' })).toBe(ready);
    let game = act(ready, { type: 'step' });
    expect(game.status).toBe('paused');
    expect(game.beat).toBe(1);
    expect(game.parcels).toHaveLength(1);
    expect(act(game, { type: 'tick' })).toBe(game);
    game = tick(act(game, { type: 'start' }));
    expect(game.beat).toBe(2);
    game = act(game, { type: 'pause' });
    expect(tick(game, 100)).toBe(game);
  });

  it('alternates on departure, rather than arrival, empty beats, or display reads', () => {
    const level = levels[1]!;
    const cell = level.tiles.findIndex((tile) => tile?.kind === 'junction' && tile.alternating);
    let game = tick(act(createGame(level, level.solution), { type: 'start' }), 3);
    expect(game.parcels[0]?.cell).toBe(cell);
    expect(output(game, cell)).toBe('N');
    expect(output(game, cell)).toBe('N');
    game = tick(game);
    expect(game.visits[cell]).toBe(1);
    expect(output(game, cell)).toBe('S');
    game = tick(game, 2);
    expect(output(game, cell)).toBe('S');
    game = tick(game);
    expect(output(game, cell)).toBe('N');
    expect(game.visits[cell]).toBe(2);
  });

  it('resets traffic and switch phases when revised while retaining the chosen arrows', () => {
    const level = levels[1]!;
    const old = tick(act(createGame(level, level.solution), { type: 'start' }), 12);
    const paused = act(old, { type: 'pause' });
    expect(parcelCount(paused)).toBeGreaterThan(0);
    const revised = act(paused, { type: 'revise' });
    expect(revised).toEqual(createGame(level, level.solution));
    const cell = Number(Object.keys(level.solution)[0]);
    const edited = act(paused, { type: 'turn', cell });
    expect(edited.beat).toBe(0);
    expect(edited.delivered).toEqual({ A: 0, B: 0, C: 0 });
    expect(edited.visits).toEqual({});
    expect(edited.settings[cell]).not.toBe(paused.settings[cell]);
    expect(old.beat).toBe(12);
    expect(act(old, { type: 'turn', cell })).toBe(old);
    expect(act(revised, { type: 'reset' })).toEqual(createGame(level));
  });

  it('rejects invalid settings and edits without mutating the board', () => {
    const level = levels[5]!;
    const cell = Number(Object.keys(level.solution)[0]);
    expect(createGame(level, { [cell]: Number.NaN }).settings[cell]).toBe(0);
    expect(createGame(level, { [cell]: -1 }).settings[cell]).toBe(0);
    expect(createGame(level, { [cell]: 99 }).settings[cell]).toBe(0);
    expect(createGame(level, { [cell]: 0.5 }).settings[cell]).toBe(0);
    const game = createGame(level);
    for (const index of [-1, 999, 0]) expect(act(game, { type: 'turn', cell: index })).toBe(game);
    let rotated = game;
    const tile = level.tiles[cell];
    if (tile?.kind !== 'junction') throw new Error('Missing test junction');
    for (let index = 0; index < tile.directions.length; index++) rotated = act(rotated, { type: 'turn', cell });
    expect(rotated).toEqual(game);
  });

  it('exposes timing pressure: a detour breaks shift 3, but prevents the shift 6 collision', () => {
    const merge = levels[2]!;
    const wrong = simulate(merge, { ...merge.solution, 9: 0 });
    expect(wrong.status).toBe('jammed');
    expect(wrong.beat).toBe(9);
    expect(wrong.message).toContain('Two parcels met at D3');
    const priority = levels[5]!;
    const direct = simulate(priority, { ...priority.solution, 2: 0 });
    expect(direct.status).toBe('jammed');
    expect(direct.beat).toBe(5);
    expect(direct.message).toContain('Two parcels met at C3');
    expect(simulate(priority, priority.solution).status).toBe('won');
  });

  it('detects wrong docks and broken routes, and keeps failures visible until revision', () => {
    const level = levels[0]!;
    const wrongDock = simulate(level, { ...level.solution, 23: 0 });
    expect(wrongDock.message).toContain('Parcel A reached dock B');
    expect(wrongDock.fault).toContain(27);
    const edge = fixture(2, 1, [
      { kind: 'source', direction: 'W', label: '1', dispatches: [{ cargo: 'A', beat: 1 }] }, null,
    ]);
    const off = simulate(edge, {});
    expect(off.status).toBe('jammed');
    expect(off.beat).toBe(2);
    expect(off.fault).toEqual([0]);
    for (const game of [off, wrongDock, simulate(level, level.solution)]) {
      for (const type of ['tick', 'step', 'start', 'pause'] as const) expect(act(game, { type })).toBe(game);
      expect(act(game, { type: 'revise' }).status).toBe('ready');
    }
  });

  it('allows close following, including a parcel leaving a source as the next one spawns', () => {
    const level = fixture(4, 1, [
      { kind: 'source', direction: 'E', label: '1', dispatches: [1, 2, 3].map((beat) => ({ beat, cargo: 'A' })) },
      { kind: 'belt', direction: 'E' }, { kind: 'belt', direction: 'E' }, { kind: 'dock', cargo: 'A' },
    ]);
    expect(simulate(level, {}).status).toBe('won');
    expect(simulate(level, {}).beat).toBe(6);
  });

  it('detects head-on swaps and simultaneous dock arrivals before counting deliveries', () => {
    const headOn = fixture(4, 1, [
      { kind: 'source', direction: 'E', label: '1', dispatches: [{ cargo: 'A', beat: 1 }] },
      { kind: 'belt', direction: 'E' }, { kind: 'belt', direction: 'W' },
      { kind: 'source', direction: 'W', label: '2', dispatches: [{ cargo: 'B', beat: 1 }] },
    ]);
    expect(simulate(headOn, {}).message).toContain('Head-on');
    const dock = fixture(3, 2, [
      null, { kind: 'source', direction: 'S', label: '1', dispatches: [{ cargo: 'A', beat: 1 }] }, null,
      { kind: 'source', direction: 'E', label: '2', dispatches: [{ cargo: 'A', beat: 1 }] }, { kind: 'dock', cargo: 'A' }, null,
    ]);
    const jammed = simulate(dock, {});
    expect(jammed.message).toContain('Two parcels met');
    expect(parcelCount(jammed)).toBe(0);
  });

  it('keeps unaccepted dock arrivals visible when another parcel jams the same beat', () => {
    const concurrent = fixture(6, 1, [
      { kind: 'source', direction: 'E', label: '1', dispatches: [{ cargo: 'A', beat: 1 }] },
      { kind: 'dock', cargo: 'A' }, null,
      { kind: 'source', direction: 'E', label: '2', dispatches: [{ cargo: 'B', beat: 1 }] },
      { kind: 'dock', cargo: 'A' }, null,
    ]);
    const result = simulate(concurrent, {});
    expect(result.status).toBe('jammed');
    expect(result.delivered).toEqual({ A: 0, B: 0, C: 0 });
    expect(result.transports.find((item) => item.id === '0-0')?.outcome).toBe('travel');
    expect(result.transports.every((item) => item.outcome !== 'deliver')).toBe(true);
  });

  it('stops infinite recirculation in bounded simulated time', () => {
    const loop = fixture(3, 2, [
      { kind: 'source', direction: 'E', label: '1', dispatches: [{ cargo: 'A', beat: 1 }] },
      { kind: 'belt', direction: 'E' }, { kind: 'belt', direction: 'S' },
      null, { kind: 'belt', direction: 'N' }, { kind: 'belt', direction: 'W' },
    ], 12);
    const result = simulate(loop, {});
    expect(result.status).toBe('jammed');
    expect(result.beat).toBe(12);
    expect(result.message).toContain('going in circles');
    expect(result.fault).toHaveLength(1);
  });
});

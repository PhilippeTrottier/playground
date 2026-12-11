import { describe, expect, it } from 'vitest';
import { BALL, LAUNCH, MAX_DISTANCE, clampAngle, createGame, fire, guidePoints, positionAt, snapshot, traceShot, usefulAngle } from './core.ts';
import type { Room } from './core.ts';
import { rooms } from './rooms.ts';

const solutions = [[-154.5], [-113], [-140.5], [-165, -157.5], [-164.5, -58], [-164.5, -57.5]];
const empty: Room = { name: 'Fixture', note: '', shots: 2, targets: [], bumpers: [] };

/** Scan the same quarter-degree choices offered by the slider; no hidden state. */
function patterns(room: Room): Map<number, number> {
  const options = new Map<number, number>();
  for (let angle = -165; angle <= -15; angle += 0.25) {
    const shot = traceShot(room, angle);
    const mask = shot.hits.reduce((value, id) => value | 1 << room.targets.findIndex((target) => target.id === id), 0);
    if (!options.has(mask)) options.set(mask, angle);
  }
  return options;
}

describe('Ricochet workshop production geometry and game loop', () => {
  it('finishes every handcrafted room using reproducible legal actions', () => {
    expect(rooms).toHaveLength(6);
    rooms.forEach((room, index) => {
      const original = JSON.stringify(room);
      let game = createGame(room);
      for (const angle of solutions[index]!) game = fire(game, angle);
      expect(game.status, snapshot(game)).toBe('cleared');
      expect(game.remaining).toEqual([]);
      expect(game.shotsUsed).toBeLessThanOrEqual(room.shots);
      expect(fire(game, -90)).toBe(game);
      expect(createGame(room)).toEqual({ room, remaining: room.targets.map((target) => target.id), shotsUsed: 0, status: 'ready', lastShot: null });
      expect(JSON.stringify(room)).toBe(original);
    });
  });

  it('enumerates 601 angles per room and proves the two-shot rooms need chains', () => {
    const measurements = rooms.map((room) => {
      const options = patterns(room);
      const full = (1 << room.targets.length) - 1;
      const distances = new Map<number, number>([[0, 0]]);
      for (let shot = 1; shot <= room.shots; shot++) {
        for (const [mask, count] of [...distances]) {
          if (count >= shot) continue;
          for (const hit of options.keys()) {
            const next = mask | hit;
            if (!distances.has(next)) distances.set(next, shot);
          }
        }
      }
      expect(distances.get(full)).toBeLessThanOrEqual(room.shots);
      expect(options.has(0)).toBe(true);
      for (const target of room.targets) {
        expect([...options.keys()].some((mask) => mask & 1 << room.targets.indexOf(target))).toBe(true);
      }
      return { patterns: options.size, minimumShots: distances.get(full), oneShotAngles: [...options.keys()].filter((mask) => mask === full).length };
    });
    expect(measurements.map((item) => item.minimumShots)).toEqual([1, 1, 1, 2, 2, 2]);
    expect(measurements.map((item) => item.patterns)).toEqual([8, 16, 16, 29, 30, 58]);
  });

  it('reflects from flat walls and symmetric round bumpers with finite bounded traces', () => {
    const vertical = traceShot(empty, -90);
    expect(vertical.points[1]!.x).toBeCloseTo(300, 8);
    expect(vertical.points[1]!.y).toBeCloseTo(25, 8);
    expect(vertical.points[2]!.y).toBeCloseTo(575, 8);
    const bumperRoom: Room = { ...empty, bumpers: [{ x: 300, y: 300, r: 40 }] };
    const direct = traceShot(bumperRoom, -90);
    expect(direct.points[1]!.kind).toBe('bumper');
    expect(direct.points[1]!.y).toBeCloseTo(345, 8);
    expect(direct.points[2]!.y).toBeCloseTo(575, 8);
    const left = traceShot(bumperRoom, -95);
    const right = traceShot(bumperRoom, -85);
    expect(left.points.length).toBe(right.points.length);
    left.points.forEach((point, index) => {
      expect(point.x + right.points[index]!.x).toBeCloseTo(600, 5);
      expect(point.y).toBeCloseTo(right.points[index]!.y, 5);
    });
    for (const room of rooms) {
      for (let angle = -165; angle <= -15; angle += 1) {
        const shot = traceShot(room, angle);
        expect(shot.distance).toBeLessThanOrEqual(MAX_DISTANCE + 0.001);
        expect(shot.points.length).toBeLessThanOrEqual(1 + 12 + room.targets.length + 1);
        expect(new Set(shot.hits).size).toBe(shot.hits.length);
        for (const point of shot.points) {
          expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
          expect(point.x).toBeGreaterThanOrEqual(25 - 0.001);
          expect(point.x).toBeLessThanOrEqual(575 + 0.001);
          expect(point.y).toBeGreaterThanOrEqual(25 - 0.001);
          expect(point.y).toBeLessThanOrEqual(575 + 0.001);
        }
      }
    }
  });

  it('counts touching a ring, never recollects it, and does not reflect off targets', () => {
    const room: Room = { ...empty, targets: [{ id: 'top', x: 300, y: 200 }] };
    const shot = traceShot(room, -90);
    expect(shot.hits).toEqual(['top']);
    expect(shot.points[1]!.kind).toBe('target');
    expect(shot.points[1]!.y).toBeCloseTo(200 + 17 + BALL, 8);
    expect(shot.points[2]!.kind).toBe('wall');
    expect(shot.points[2]!.y).toBeCloseTo(25, 8);
    expect(traceShot(room, -90, []).hits).toEqual([]);
    expect(traceShot(room, -90, []).distance).toBeCloseTo(shot.distance, 4);
    const game = fire(createGame(room), -90);
    expect(game.status).toBe('cleared');
    expect(game.shotsUsed).toBe(1);
  });

  it('preserves old game snapshots for undo, fails at the shot limit, and rejects invalid actions', () => {
    const room = rooms[4]!;
    const ready = createGame(room);
    const missing = [...patterns(room)].find(([mask]) => mask === 0)![1];
    const first = fire(ready, missing);
    const failed = fire(first, missing);
    expect(first.status).toBe('ready');
    expect(failed.status).toBe('failed');
    expect(failed.remaining).toHaveLength(room.targets.length);
    expect(fire(failed, -58)).toBe(failed);
    expect(ready.shotsUsed).toBe(0);
    expect(first.shotsUsed).toBe(1);
    expect(fire(first, -58).shotsUsed).toBe(2);
    for (const angle of [NaN, Infinity, -166, 0, 90]) expect(fire(ready, angle)).toBe(ready);
    expect(fire(ready, -154.51).lastShot?.angle).toBe(-154.5);
    expect(clampAngle(NaN)).toBe(-90);
    expect(clampAngle(-200)).toBe(-165);
    expect(clampAngle(0)).toBe(-15);
  });

  it('exposes matching animation positions and a short first-bounce guide without leaking the whole shot', () => {
    const shot = traceShot(rooms[1]!, -113);
    expect(positionAt(shot, -1)).toEqual(LAUNCH);
    const point = shot.points[1]!;
    expect(positionAt(shot, point.distance).x).toBeCloseTo(point.x);
    expect(positionAt(shot, point.distance).y).toBeCloseTo(point.y);
    expect(positionAt(shot, 99999).x).toBeCloseTo(shot.points.at(-1)!.x);
    const guide = guidePoints(shot);
    expect(guide[0]).toMatchObject(LAUNCH);
    expect(guide.length).toBeLessThan(shot.points.length);
    expect(traceShot(rooms[1]!, -113)).toEqual(shot);
  });

  it('supports a complete six-room visit and independent restarts without saved hidden advantages', () => {
    let totalShots = 0;
    rooms.forEach((room, index) => {
      const initial = createGame(room);
      const complete = solutions[index]!.reduce(fire, initial);
      expect(complete.status).toBe('cleared');
      totalShots += complete.shotsUsed;
      expect(createGame(room)).toEqual(initial);
    });
    expect(totalShots).toBe(9);
  });
});

describe('Optional useful-angle assistance', () => {
  it('plays a complete visit with the visible-state greedy assistance policy', () => {
    for (const room of rooms) {
      let game = createGame(room);
      while (game.status === 'ready') {
        const hint = usefulAngle(game);
        expect(hint.hits).toBeGreaterThan(0);
        const next = fire(game, hint.angle);
        expect(next.lastShot?.hits.length).toBe(hint.hits);
        game = next;
      }
      expect(game.status, snapshot(game)).toBe('cleared');
    }
  });
});

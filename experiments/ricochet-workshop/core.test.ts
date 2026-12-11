import { describe, expect, it } from 'vitest';
import { BALL, LAUNCH, MAX_DISTANCE, clampAngle, createGame, fire, positionAt, traceShot } from './core.ts';
import type { Room } from './core.ts';
import { advanceFlight, FLIGHT_SPEED, flightTail, newFlight } from './flight.ts';
import { acceptableRoom, difficulties, evaluateRoom, generateRoom, parseChallenge } from './rooms.ts';
import { soundTones } from './sound.ts';

const empty: Room = { name: 'Fixture', note: '', shots: 2, targets: [], bumpers: [] };
const calibrationSeeds = [1049, 1050, 1051, 1052, 1053, 1054];
const heldOutSeeds = [93017, 93018, 93019, 93020, 93021, 93022];

describe('production collision rules', () => {
  it('reflects at the visible wall and expanded bumper boundaries, including symmetry', () => {
    const vertical = traceShot(empty, -90);
    expect(vertical.points[1]).toMatchObject({ y: 25, kind: 'wall' });
    expect(vertical.points[1]!.x).toBeCloseTo(300, 8);
    expect(vertical.points[2]!.y).toBeCloseTo(575, 8);
    const room: Room = { ...empty, bumpers: [{ x: 300, y: 300, r: 40 }] };
    const direct = traceShot(room, -90);
    expect(direct.points[1]).toMatchObject({ kind: 'bumper', y: 345 });
    expect(direct.points[2]!.y).toBeCloseTo(575, 8);
    const left = traceShot(room, -95);
    const right = traceShot(room, -85);
    left.points.forEach((point, index) => {
      expect(point.x + right.points[index]!.x).toBeCloseTo(600, 5);
      expect(point.y).toBeCloseTo(right.points[index]!.y, 5);
    });
  });

  it('collects without reflecting, never recollects, and ends on the last live ring', () => {
    const room: Room = { ...empty, targets: [{ id: 'first', x: 300, y: 350 }, { id: 'last', x: 300, y: 150 }] };
    const shot = traceShot(room, -90);
    expect(shot.hits).toEqual(['first', 'last']);
    expect(shot.points[1]!.y).toBeCloseTo(350 + 17 + BALL, 8);
    expect(shot.points.at(-1)).toMatchObject({ kind: 'target', target: 'last', y: 172 });
    expect(shot.distance).toBeCloseTo(378);
    expect(traceShot(room, -90, ['last']).hits).toEqual(['last']);
    const won = fire(createGame(room), -90);
    expect(won.status).toBe('cleared');
    expect(won.shotsUsed).toBe(1);
    expect(fire(won, -90)).toBe(won);
  });

  it('preserves undo snapshots, exhausts the budget, and rejects invalid input', () => {
    const room: Room = { ...empty, targets: [{ id: 'miss', x: 100, y: 100 }] };
    const initial = createGame(room);
    const first = fire(initial, -90);
    const failed = fire(first, -90);
    expect(first.status).toBe('ready');
    expect(failed.status).toBe('failed');
    expect(fire(failed, -115)).toBe(failed);
    expect(initial.shotsUsed).toBe(0);
    expect(first.remaining).toEqual(['miss']);
    expect(createGame(room)).toEqual(initial);
    for (const angle of [NaN, Infinity, -166, 0, 90]) expect(fire(initial, angle)).toBe(initial);
    expect(fire(initial, -154.51).lastShot?.angle).toBe(-154.5);
    expect(clampAngle(NaN)).toBe(-90);
    expect(clampAngle(-200)).toBe(-165);
    expect(clampAngle(0)).toBe(-15);
  });
});

describe('flight clock reveals the instant result in contact order', () => {
  const room: Room = { ...empty, targets: [{ id: 'ring', x: 300, y: 200 }] };
  const shot = traceShot(room, -90);
  it('moves through actual intermediate positions and collects only at the collision time', () => {
    const initial = newFlight();
    const early = advanceFlight(shot, initial, 100);
    expect(early.clock.distance).toBe(FLIGHT_SPEED / 10);
    expect(early.events).toEqual([]);
    expect(positionAt(shot, early.clock.distance)).toEqual({ x: 300, y: 456 });
    expect(initial.distance).toBe(0);
    const justBefore = advanceFlight(shot, initial, (shot.distance - 0.01) / FLIGHT_SPEED * 1000);
    expect(justBefore.events).toHaveLength(0);
    const hit = advanceFlight(shot, justBefore.clock, 1);
    expect(hit.events.map((event) => event.target)).toEqual(['ring']);
    expect(hit.clock.done).toBe(true);
    expect(advanceFlight(shot, hit.clock, 500).events).toEqual([]);
    expect(positionAt(shot, -1)).toEqual(LAUNCH);
    expect(positionAt(shot, 99999)).toMatchObject({ x: 300, y: 222 });
  });
  it('does not repeat events after pause, resumes without a jump, and bounds the trail', () => {
    const long = traceShot(empty, -110);
    const first = advanceFlight(long, newFlight(), 400);
    expect(advanceFlight(long, first.clock, 0)).toEqual({ clock: first.clock, events: [] });
    expect(advanceFlight(long, first.clock, NaN).clock).toBe(first.clock);
    const resumed = advanceFlight(long, first.clock, 16);
    expect(resumed.clock.distance - first.clock.distance).toBeCloseTo(FLIGHT_SPEED * 0.016);
    const final = advanceFlight(long, resumed.clock, 10000);
    expect([...first.events, ...resumed.events, ...final.events]).toEqual(long.points.slice(1));
    const tail = flightTail(long, 900);
    expect(tail[0]).toEqual(positionAt(long, 780));
    expect(tail.at(-1)).toEqual(positionAt(long, 900));
  });
});

describe('seeded challenge quality and complete visits', () => {
  for (const difficulty of difficulties) {
    for (const seed of [...calibrationSeeds, ...heldOutSeeds]) {
      it(`${difficulty} #${seed} is varied, reachable, and needs complementary shots`, () => {
        const room = generateRoom({ seed, difficulty });
        const quality = evaluateRoom(room);
        expect(acceptableRoom(room, quality, difficulty)).toBe(true);
        expect(quality.minimumShots).toBe(2);
        expect(quality.robustPairs).toBeGreaterThanOrEqual(2);
        if (difficulty !== 'casual') expect(quality.strandedChains).toBeGreaterThanOrEqual(difficulty === 'expert' ? 3 : 1);
        expect(quality.targetWindows.every((count) => count >= 28)).toBe(true);
        expect(quality.patterns.some((pattern) => pattern.mask === 0)).toBe(true);
        const initial = createGame(room);
        const complete = quality.solution.reduce(fire, initial);
        expect(complete.status).toBe('cleared');
        expect(complete.shotsUsed).toBeLessThanOrEqual(room.shots);
        expect(initial.remaining).toHaveLength(room.targets.length);
        for (const target of room.targets) {
          expect(room.targets.filter((other) => other.id !== target.id).every((other) => Math.hypot(other.x - target.x, other.y - target.y) >= 100)).toBe(true);
          expect(room.bumpers.every((bumper) => Math.hypot(bumper.x - target.x, bumper.y - target.y) >= bumper.r + 47)).toBe(true);
        }
        for (let angle = -165; angle <= -15; angle += 5) {
          const shot = traceShot(room, angle);
          expect(shot.distance).toBeLessThanOrEqual(MAX_DISTANCE + 0.001);
          expect(new Set(shot.hits).size).toBe(shot.hits.length);
          for (const point of shot.points) {
            expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
            expect(point.x).toBeGreaterThanOrEqual(25 - 0.001);
            expect(point.x).toBeLessThanOrEqual(575 + 0.001);
            expect(point.y).toBeGreaterThanOrEqual(25 - 0.001);
            expect(point.y).toBeLessThanOrEqual(575 + 0.001);
          }
        }
      });
    }
  }
  it('reproduces geometry, changes every composition, and includes all six bank families', () => {
    const rooms = Array.from({ length: 30 }, (_, index) => generateRoom({ seed: 201701 + index * 971, difficulty: 'standard' }));
    expect(new Set(rooms.map((room) => room.name)).size).toBe(6);
    expect(new Set(rooms.map((room) => JSON.stringify(room.targets))).size).toBe(30);
    expect(generateRoom({ seed: 201701, difficulty: 'standard' })).toEqual(rooms[0]);
  });
  it('validates room links without accepting unbounded input', () => {
    expect(parseChallenge('?seed=93017&level=expert')).toEqual({ seed: 93017, difficulty: 'expert' });
    for (const seed of ['0', '-1', '1.5', 'Infinity', '1000000000', 'bad']) expect(parseChallenge(`?seed=${seed}`).seed).toBe(1049);
    expect(parseChallenge('?level=impossible').difficulty).toBe('casual');
  });
});

describe('action sound vocabulary', () => {
  it('has bounded audible voices for every meaningful action and distinct contact timbres', () => {
    for (const event of ['launch', 'wall', 'bumper', 'target', 'success', 'failure', 'miss', 'reset'] as const) {
      const tones = soundTones(event);
      expect(tones.length).toBeGreaterThan(0);
      for (const tone of tones) {
        expect(tone.frequency).toBeGreaterThanOrEqual(110);
        expect(tone.end).toBeLessThan(2000);
        expect(tone.duration + tone.delay).toBeLessThan(0.6);
        expect(tone.volume).toBeGreaterThan(0);
        expect(tone.volume).toBeLessThanOrEqual(0.1);
      }
    }
    expect(soundTones('wall')).not.toEqual(soundTones('bumper'));
    expect(soundTones('target', 0)).not.toEqual(soundTones('target', 3));
  });
});

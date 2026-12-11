import { dockX, nextPosition, returnRoute, tileAt } from './core.ts';
import type { Action, Game, Tile } from './core.ts';

export type Sound = 'engine' | 'soil' | 'basalt' | 'copper' | 'gold' | 'crystal' | 'vent' | 'relic' | 'collect' | 'unload' | 'upgrade' | 'blocked' | 'cool' | 'rescue' | 'lost' | 'won' | 'start';
interface Point { x: number; y: number; time: number }
export interface Sequence {
  before: Game;
  after: Game;
  points: Point[];
  duration: number;
  impactAt: number;
  depositAt: number;
  tile: Tile;
  tow: boolean;
  cues: { time: number; sound: Sound }[];
}

/** Choreography shares the exact return route used for fuel costs, including bends. */
export function sequence(before: Game, after: Game, action: Action | 'tow', reduced = false): Sequence {
  const direction = action === 'up' || action === 'down' || action === 'left' || action === 'right';
  const target = direction ? nextPosition(before, action) : before;
  const tile = direction ? tileAt(before, target.x, target.y) ?? 'air' : 'air';
  const tow = after.event === 'rescue' || after.event === 'lost';
  const deposit = after.event === 'dock' || after.event === 'won';
  const travel = tow || (action === 'return' && deposit);
  const rescueMoved = tow && direction && after.turns > before.turns;
  const points: Point[] = [{ x: before.x, y: before.y, time: 0 }];
  const cues: Sequence['cues'] = [];
  let time = 0;
  const append = (x: number, y: number, duration: number) => {
    cues.push({ time, sound: 'engine' });
    time += duration;
    points.push({ x, y, time });
  };
  if (travel) {
    // An overheating cut still happens before the tow begins; don't erase that last step.
    if (rescueMoved) append(target.x, target.y, reduced ? .13 : tile === 'air' ? .18 : .32);
    if (tow) cues.push({ time, sound: 'rescue' });
    const origin = rescueMoved ? { ...after, x: target.x, y: target.y } : before;
    for (const point of returnRoute(origin).slice(1)) append(point.x, point.y, reduced ? .08 : .13);
    const last = points.at(-1)!;
    if (last.x !== dockX) append(dockX, 0, Math.abs(last.x - dockX) * .08);
  } else if (direction && (before.x !== after.x || before.y !== after.y || deposit)) {
    append(target.x, target.y, reduced ? .13 : tile === 'air' ? .18 : .32);
    if (deposit && target.x !== dockX) append(dockX, 0, Math.abs(target.x - dockX) * .08);
  }
  const moved = points.length > 1;
  const impactAt = (!travel || rescueMoved) && moved && tile !== 'air' ? .06 : -1;
  if (impactAt >= 0) cues.push({ time: impactAt, sound: tile === 'air' ? 'soil' : tile });
  if (!tow && (after.event === 'ore' || after.event === 'relic')) cues.push({ time: Math.max(.08, time - .04), sound: 'collect' });
  const depositAt = deposit ? time : -1;
  if (deposit) {
    cues.push({ time, sound: 'unload' });
    time += reduced ? .2 : .65;
    if (after.event === 'won') cues.push({ time: time - .1, sound: 'won' });
  } else if (tow) {
    time += .25;
    if (after.event === 'lost') cues.push({ time: time - .1, sound: 'lost' });
  } else if (!moved) {
    const sound = after.event === 'start' ? 'start' : after.event === 'move' || after.event === 'dig' || after.event === 'ore' || after.event === 'dock' ? 'blocked' : after.event;
    cues.push({ time: 0, sound });
    time = after.event === 'cool' ? .28 : 0;
  }
  return { before, after, points, duration: time, impactAt, depositAt, tile, tow, cues: cues.sort((a, b) => a.time - b.time) };
}

export function sampleSequence(value: Sequence, elapsed: number) {
  const end = value.points.findIndex((point) => point.time > elapsed);
  const a = value.points[end <= 0 ? value.points.length - 1 : end - 1]!;
  const b = end < 0 ? a : value.points[end]!;
  const t = a === b ? 1 : Math.max(0, Math.min(1, (elapsed - a.time) / (b.time - a.time)));
  // Linear movement through adjoining tunnels keeps a return journey continuous.
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dy: b.y - a.y, moving: a !== b, done: elapsed >= value.duration };
}

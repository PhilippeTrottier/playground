import { positionAt } from './core.ts';
import type { Point, Shot, Waypoint } from './core.ts';

export const FLIGHT_SPEED = 940;
export interface FlightClock { distance: number; eventIndex: number; done: boolean }
export const newFlight = (): FlightClock => ({ distance: 0, eventIndex: 1, done: false });

/** One clock drives the ball, contact effects, collections, sound and outcome. */
export function advanceFlight(shot: Shot, clock: FlightClock, milliseconds: number): { clock: FlightClock; events: Waypoint[] } {
  if (clock.done || !Number.isFinite(milliseconds) || milliseconds <= 0) return { clock, events: [] };
  const distance = Math.min(shot.distance, clock.distance + milliseconds * FLIGHT_SPEED / 1000);
  let eventIndex = clock.eventIndex;
  const events: Waypoint[] = [];
  while (eventIndex < shot.points.length && shot.points[eventIndex]!.distance <= distance) {
    events.push(shot.points[eventIndex++]!);
  }
  return { clock: { distance, eventIndex, done: distance >= shot.distance }, events };
}

export function flightTail(shot: Shot, distance: number): Point[] {
  const start = Math.max(0, distance - 120);
  return [positionAt(shot, start), ...shot.points.filter((point) => point.distance > start && point.distance < distance), positionAt(shot, distance)];
}

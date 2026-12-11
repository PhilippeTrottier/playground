export interface Point { x: number; y: number }
export interface Target extends Point { id: string }
export interface Bumper extends Point { r: number }
export interface Room {
  name: string;
  note: string;
  shots: number;
  targets: readonly Target[];
  bumpers: readonly Bumper[];
}
export interface Waypoint extends Point {
  distance: number;
  kind: 'launch' | 'wall' | 'bumper' | 'target' | 'end';
  target?: string;
}
export interface Shot { points: Waypoint[]; hits: string[]; distance: number; angle: number }
export interface Game {
  room: Room;
  remaining: string[];
  shotsUsed: number;
  status: 'ready' | 'cleared' | 'failed';
  lastShot: Shot | null;
}
export const LAUNCH: Point = { x: 300, y: 550 };
export const BALL = 5;
export const TARGET = 17;
export const MIN_ANGLE = -165;
export const MAX_ANGLE = -15;
export const MAX_DISTANCE = 2500;
const EDGE = 25;
const FAR_EDGE = 575;
const EPSILON = 0.00001;

export function clampAngle(angle: number): number {
  return Number.isFinite(angle) ? Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, angle)) : -90;
}

function circleDistance(origin: Point, direction: Point, center: Point, radius: number): number {
  const dx = origin.x - center.x;
  const dy = origin.y - center.y;
  const projection = dx * direction.x + dy * direction.y;
  const discriminant = projection ** 2 - (dx ** 2 + dy ** 2 - radius ** 2);
  if (discriminant < 0) return Infinity;
  const near = -projection - Math.sqrt(discriminant);
  return near > EPSILON / 2 ? near : Infinity;
}

/** Exact ray / circle collisions. Targets collect without altering the trajectory. */
export function traceShot(room: Room, inputAngle: number, remaining = room.targets.map((target) => target.id)): Shot {
  const angle = clampAngle(inputAngle);
  const radians = angle * Math.PI / 180;
  let direction = { x: Math.cos(radians), y: Math.sin(radians) };
  let origin = { ...LAUNCH };
  let distance = 0;
  let bounces = 0;
  const live = new Set(remaining);
  const points: Waypoint[] = [{ ...origin, distance: 0, kind: 'launch' }];
  const hits: string[] = [];
  while (distance < MAX_DISTANCE && bounces < 12) {
    const horizontal = direction.x > EPSILON ? (FAR_EDGE - origin.x) / direction.x
      : direction.x < -EPSILON ? (EDGE - origin.x) / direction.x : Infinity;
    const vertical = direction.y > EPSILON ? (FAR_EDGE - origin.y) / direction.y
      : direction.y < -EPSILON ? (EDGE - origin.y) / direction.y : Infinity;
    let travel = Math.min(horizontal, vertical, MAX_DISTANCE - distance);
    let kind: Waypoint['kind'] = travel === MAX_DISTANCE - distance ? 'end' : 'wall';
    let bumper: Bumper | undefined;
    let target: Target | undefined;
    for (const item of room.bumpers) {
      const candidate = circleDistance(origin, direction, item, item.r + BALL);
      if (candidate < travel) { travel = candidate; kind = 'bumper'; bumper = item; }
    }
    for (const item of room.targets) {
      if (!live.has(item.id)) continue;
      const candidate = circleDistance(origin, direction, item, TARGET + BALL);
      if (candidate < travel) { travel = candidate; kind = 'target'; target = item; }
    }
    origin = { x: origin.x + direction.x * travel, y: origin.y + direction.y * travel };
    distance += travel;
    points.push({ ...origin, distance, kind, ...(kind === 'target' && target ? { target: target.id } : {}) });
    if (kind === 'end') break;
    if (kind === 'target' && target) { live.delete(target.id); hits.push(target.id); }
    if (kind === 'wall') {
      if (Math.abs(travel - horizontal) < EPSILON) direction.x *= -1;
      if (Math.abs(travel - vertical) < EPSILON) direction.y *= -1;
      bounces++;
    }
    if (kind === 'bumper' && bumper) {
      const normal = { x: (origin.x - bumper.x) / (bumper.r + BALL), y: (origin.y - bumper.y) / (bumper.r + BALL) };
      const dot = direction.x * normal.x + direction.y * normal.y;
      direction = { x: direction.x - 2 * dot * normal.x, y: direction.y - 2 * dot * normal.y };
      bounces++;
    }
    origin = { x: origin.x + direction.x * EPSILON, y: origin.y + direction.y * EPSILON };
    distance += EPSILON;
  }
  return { points, hits, distance, angle };
}

export function createGame(room: Room): Game {
  return { room, remaining: room.targets.map((target) => target.id), shotsUsed: 0, status: 'ready', lastShot: null };
}

export function fire(game: Game, angle: number): Game {
  if (game.status !== 'ready' || !Number.isFinite(angle) || angle < MIN_ANGLE || angle > MAX_ANGLE) return game;
  const lastShot = traceShot(game.room, Math.round(angle * 4) / 4, game.remaining);
  const remaining = game.remaining.filter((id) => !lastShot.hits.includes(id));
  const shotsUsed = game.shotsUsed + 1;
  const status = remaining.length === 0 ? 'cleared' : shotsUsed >= game.room.shots ? 'failed' : 'ready';
  return { ...game, remaining, shotsUsed, lastShot, status };
}

export function positionAt(shot: Shot, distance: number): Point {
  const bounded = Math.max(0, Math.min(shot.distance, distance));
  for (let index = 1; index < shot.points.length; index++) {
    const next = shot.points[index]!;
    const previous = shot.points[index - 1]!;
    if (next.distance >= bounded) {
      const fraction = (bounded - previous.distance) / Math.max(EPSILON, next.distance - previous.distance);
      return { x: previous.x + (next.x - previous.x) * fraction, y: previous.y + (next.y - previous.y) * fraction };
    }
  }
  return shot.points.at(-1) ?? LAUNCH;
}

export function guidePoints(shot: Shot): Point[] {
  const end = shot.points.find((point) => point.kind === 'wall' || point.kind === 'bumper');
  const distance = Math.min((end?.distance ?? 200) + 90, 850);
  return [...shot.points.filter((point) => point.distance < distance), positionAt(shot, distance)];
}

export function snapshot(game: Game): string {
  return `${game.room.name}: ${game.status}; shots ${game.shotsUsed}/${game.room.shots}; rings left ${game.remaining.join(', ') || 'none'}`;
}

/** Optional assistance uses only the visible room and remaining rings. */
export function usefulAngle(game: Game): { angle: number; hits: number } {
  let best = { angle: -90, hits: -1 };
  for (let angle = MIN_ANGLE; angle <= MAX_ANGLE; angle += 0.25) {
    const hits = traceShot(game.room, angle, game.remaining).hits.length;
    if (hits > best.hits) best = { angle, hits };
  }
  return best;
}

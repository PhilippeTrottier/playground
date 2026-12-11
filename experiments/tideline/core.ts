import RAPIER from '@dimforge/rapier3d-compat';
import { createCourse, normalizeSeed, patrolPositions } from './course.ts';
import type { Course, Position } from './course.ts';
export { createCourse, contractCount, patrolPositions } from './course.ts';
export type { Course, Position } from './course.ts';

export const stepSeconds = 1 / 60;
export const dock = { x: 0, z: 8 };
export const boostRecharge = 2.6;
export type Phase = 'ready' | 'playing' | 'paused' | 'won' | 'lost';
export type EventKind = 'ready' | 'start' | 'core' | 'hit' | 'boost' | 'bump' | 'won' | 'lost' | 'pause';
export interface Input { x: number; z: number; boost?: boolean }
export interface Core extends Position { collected: boolean }
export interface GameEvent { kind: EventKind; serial: number }
export interface Game {
  seed: number; course: Course; phase: Phase; x: number; z: number; previousX: number; previousZ: number;
  vx: number; vz: number; heading: number; time: number; hull: number; invulnerable: number;
  boost: number; recharge: number; cores: Core[]; count: number; score: number; bumps: number; bumpCooldown: number;
  event: EventKind; events: GameEvent[]; eventSerial: number; message: string;
}
let initialized: Promise<void> | undefined;
export function initializePhysics(): Promise<void> { initialized ??= RAPIER.init(); return initialized; }
export function createGame(seed = 431, stage = 0): Game {
  const course = createCourse(seed, stage);
  return {
    seed: normalizeSeed(seed), course,
    phase: 'ready', x: dock.x, z: dock.z, previousX: dock.x, previousZ: dock.z,
    vx: 0, vz: 0, heading: Math.PI, time: 0, hull: 3, invulnerable: 0, boost: 0, recharge: 0,
    cores: course.cores.map((position) => ({ ...position, collected: false })), count: 0, score: 0, bumps: 0, bumpCooldown: 0,
    event: 'ready', events: [], eventSerial: 0, message: course.brief,
  };
}
function event(game: Game, kind: EventKind, message?: string) {
  game.event = kind; game.eventSerial++; if (message) game.message = message;
  game.events.push({ kind, serial: game.eventSerial }); if (game.events.length > 16) game.events.shift();
}
export function act(game: Game, action: 'start' | 'pause'): boolean {
  if (action === 'start' && game.phase === 'ready') {
    game.phase = 'playing'; event(game, 'start', game.course.brief); return true;
  }
  if (action === 'pause' && (game.phase === 'playing' || game.phase === 'paused')) {
    game.phase = game.phase === 'playing' ? 'paused' : 'playing';
    game.vx = 0; game.vz = 0; game.previousX = game.x; game.previousZ = game.z;
    event(game, 'pause', game.phase === 'paused' ? 'Recovery paused.' : game.course.brief); return true;
  }
  return false;
}
export function award(game: Game): 'secured' | 'clean' | 'sweep' {
  return game.count === game.cores.length && game.hull === 3 ? 'sweep' : game.hull === 3 ? 'clean' : 'secured';
}

/** The browser and route comparisons use this same Rapier character controller. */
export class Run {
  readonly game: Game;
  private readonly world: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private disposed = false;
  constructor(seed = 431, stage = 0) {
    this.game = createGame(seed, stage);
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 }); this.world.timestep = stepSeconds;
    for (const block of this.game.course.obstacles) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(block.width / 2, block.height / 2, block.depth / 2).setTranslation(block.x, block.height / 2, block.z));
    }
    for (const sign of [-1, 1]) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(.2, 1, 11.5).setTranslation(sign * 12, 0, 0));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(12, 1, .2).setTranslation(0, 0, sign * 11));
    }
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(dock.x, .55, dock.z));
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.ball(.43), this.body);
    this.controller = this.world.createCharacterController(.025); this.controller.setSlideEnabled(true); this.world.step();
  }
  step(input: Input = { x: 0, z: 0 }): void {
    const game = this.game;
    if (this.disposed || game.phase !== 'playing') return;
    game.previousX = game.x; game.previousZ = game.z;
    game.time += stepSeconds;
    game.invulnerable = Math.max(0, game.invulnerable - stepSeconds);
    game.recharge = Math.max(0, game.recharge - stepSeconds);
    game.boost = Math.max(0, game.boost - stepSeconds);
    game.bumpCooldown = Math.max(0, game.bumpCooldown - stepSeconds);
    let x = Number.isFinite(input.x) ? input.x : 0; let z = Number.isFinite(input.z) ? input.z : 0;
    const length = Math.hypot(x, z); if (length > 1) { x /= length; z /= length; }
    if (input.boost && game.recharge <= 0 && length > .01) {
      game.boost = .34; game.recharge = boostRecharge;
      event(game, 'boost', 'Shielded boost active.');
    }
    const speed = (game.boost > 0 ? 10.5 : 4.8) * (1 - game.count * .025);
    const easing = game.boost > 0 ? .7 : .28;
    game.vx += (x * speed - game.vx) * easing; game.vz += (z * speed - game.vz) * easing;
    if (length > .01) game.heading = Math.atan2(x, z);
    this.controller.computeColliderMovement(this.collider, { x: game.vx * stepSeconds, y: 0, z: game.vz * stepSeconds });
    const movement = this.controller.computedMovement();
    if (length > .5 && Math.hypot(game.vx, game.vz) > 2 && Math.hypot(movement.x,movement.z) < Math.hypot(game.vx,game.vz) * stepSeconds * .35 && game.bumpCooldown <= 0) {
      game.bumpCooldown = .75; game.bumps++; event(game, 'bump');
    }
    this.body.setNextKinematicTranslation({ x: game.x + movement.x, y: .55, z: game.z + movement.z }); this.world.step();
    const position = this.body.translation(); game.x = position.x; game.z = position.z;
    for (const core of game.cores) {
      if (!core.collected && Math.hypot(game.x - core.x, game.z - core.z) < 1.05) {
        core.collected = true; game.count++;
        event(game, 'core', game.count >= game.course.quota ? 'Dock open. Extract now or collect the remaining cargo.' : `${game.count} of ${game.course.quota} required cores aboard.`);
      }
    }
    if (game.invulnerable <= 0 && game.boost <= 0 && patrolPositions(game.time, game.course).some((sentry) => Math.hypot(game.x - sentry.x, game.z - sentry.z) < 1.12)) {
      game.hull--; game.invulnerable = 1.65;
      event(game, 'hit', `${game.hull} hull remaining.`);
    }
    if (game.hull <= 0 || game.time >= game.course.seconds) {
      game.phase = 'lost'; game.vx = 0; game.vz = 0;
      event(game, 'lost', game.hull <= 0 ? 'Hull lost to patrol shields.' : 'The tide reached the quay before extraction.');
    } else if (game.count >= game.course.quota && Math.hypot(game.x - dock.x, game.z - dock.z) < 1.55) {
      game.phase = 'won'; game.score = game.count * 250 + game.hull * 150 + Math.round((game.course.seconds - game.time) * 12);
      game.vx = 0; game.vz = 0; event(game, 'won', `${game.count} cores secured in ${game.time.toFixed(1)} seconds.`);
    }
  }
  dispose(): void { if (!this.disposed) { this.disposed = true; this.world.free(); } }
}
export function snapshot(game: Game) {
  return { seed: game.seed, stage: game.course.stage, phase: game.phase, x: +game.x.toFixed(3), z: +game.z.toFixed(3), time: +game.time.toFixed(3),
    hull: game.hull, count: game.count, cores: game.cores, score: game.score, boost: game.boost, recharge: game.recharge, quota: game.course.quota,
    seconds: game.course.seconds, events: game.events, bumps: game.bumps };
}

import RAPIER from '@dimforge/rapier3d-compat';

export const stepSeconds = 1 / 60;
export const duration = 65;
export const dock = { x: 0, z: 8 };
export const obstacles = [
  { x: -4, z: 1, width: 2.6, depth: 4, height: 1.8, color: '#ef725e' },
  { x: 4.1, z: -1, width: 2.8, depth: 3.6, height: 1.5, color: '#467bca' },
  { x: -2.7, z: -6, width: 3.8, depth: 1.8, height: 1.2, color: '#e9ad32' },
  { x: 7.8, z: 6.5, width: 2.8, depth: 1.5, height: 1.1, color: '#5ba6a3' },
] as const;
const locations = [{ x: -8, z: 4.5 }, { x: 8.5, z: 1.7 }, { x: -8, z: -6.8 }, { x: 7, z: -7.5 }, { x: .8, z: -9 }];
export type Phase = 'ready' | 'playing' | 'paused' | 'won' | 'lost';
export interface Input { x: number; z: number; boost?: boolean }
export interface Core { x: number; z: number; collected: boolean }
export interface Position { x: number; z: number }
export interface Game {
  seed: number; phase: Phase; x: number; z: number; previousX: number; previousZ: number;
  vx: number; vz: number; heading: number; time: number; hull: number; invulnerable: number;
  boost: number; recharge: number; cores: Core[]; count: number; score: number;
  event: 'ready' | 'start' | 'core' | 'hit' | 'boost' | 'won' | 'lost' | 'pause';
  eventSerial: number; message: string;
}
let initialized: Promise<void> | undefined;
export function initializePhysics(): Promise<void> { initialized ??= RAPIER.init(); return initialized; }
export function sentries(time: number, seed: number): Position[] {
  const phase = (seed % 97) * .13;
  return [
    { x: Math.sin(time * .78 + phase) * 9.6, z: 3.1 },
    { x: Math.sin(time * .92 + phase + 2.3) * 9.3, z: -3.9 },
    { x: 3.1 + Math.cos(time * 1.1 + phase) * 3.1, z: -8.2 + Math.sin(time * 1.1 + phase) * 1.6 },
    { x: 8.3, z: -3 + Math.sin(time * .85 + phase + 1) * 6.2 },
  ];
}
export function createGame(seed = 431): Game {
  return {
    seed: Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % 100000 : 431,
    phase: 'ready', x: dock.x, z: dock.z, previousX: dock.x, previousZ: dock.z,
    vx: 0, vz: 0, heading: Math.PI, time: 0, hull: 3, invulnerable: 0, boost: 0, recharge: 0,
    cores: locations.map((position) => ({ ...position, collected: false })), count: 0, score: 0,
    event: 'ready', eventSerial: 0, message: 'Recover any 3 cores, then return to the green dock. Extra cores earn more.',
  };
}
function event(game: Game, kind: Game['event'], message: string) {
  game.event = kind; game.eventSerial++; game.message = message;
}
export function act(game: Game, action: 'start' | 'pause'): boolean {
  if (action === 'start' && game.phase === 'ready') {
    game.phase = 'playing'; event(game, 'start', 'Find the glowing cores. Bring at least 3 back to the dock.'); return true;
  }
  if (action === 'pause' && (game.phase === 'playing' || game.phase === 'paused')) {
    game.phase = game.phase === 'playing' ? 'paused' : 'playing';
    game.vx = 0; game.vz = 0; game.previousX = game.x; game.previousZ = game.z;
    event(game, 'pause', game.phase === 'paused' ? 'Recovery paused.' : 'Back on the tide.'); return true;
  }
  return false;
}

/** Owns the same Rapier character controller used in the browser and in simulations. */
export class Run {
  readonly game: Game;
  private readonly world: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private disposed = false;

  constructor(seed = 431) {
    this.game = createGame(seed);
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = stepSeconds;
    for (const block of obstacles) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(block.width / 2, block.height / 2, block.depth / 2)
        .setTranslation(block.x, block.height / 2, block.z));
    }
    for (const sign of [-1, 1]) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(.2, 1, 11.5).setTranslation(sign * 12, 0, 0));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(12, 1, .2).setTranslation(0, 0, sign * 11));
    }
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(dock.x, .55, dock.z));
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.ball(.43), this.body);
    this.controller = this.world.createCharacterController(.025);
    this.controller.setSlideEnabled(true);
    this.world.step();
  }

  step(input: Input = { x: 0, z: 0 }): void {
    const game = this.game;
    if (this.disposed || game.phase !== 'playing') return;
    game.previousX = game.x; game.previousZ = game.z;
    game.time += stepSeconds;
    game.invulnerable = Math.max(0, game.invulnerable - stepSeconds);
    game.recharge = Math.max(0, game.recharge - stepSeconds);
    game.boost = Math.max(0, game.boost - stepSeconds);
    let x = Number.isFinite(input.x) ? input.x : 0;
    let z = Number.isFinite(input.z) ? input.z : 0;
    const length = Math.hypot(x, z);
    if (length > 1) { x /= length; z /= length; }
    if (input.boost && game.recharge <= 0 && length > .01) {
      game.boost = .32; game.recharge = 2.3;
      event(game, 'boost', 'Boost! Sentry shields cannot hurt you while the trail is lit.');
    }
    const speed = game.boost > 0 ? 10.5 : 4.8;
    const easing = game.boost > 0 ? .7 : .24;
    game.vx += (x * speed - game.vx) * easing;
    game.vz += (z * speed - game.vz) * easing;
    if (length > .01) game.heading = Math.atan2(x, z);
    this.controller.computeColliderMovement(this.collider, { x: game.vx * stepSeconds, y: 0, z: game.vz * stepSeconds });
    const movement = this.controller.computedMovement();
    this.body.setNextKinematicTranslation({ x: game.x + movement.x, y: .55, z: game.z + movement.z });
    this.world.step();
    const position = this.body.translation();
    game.x = position.x; game.z = position.z;
    for (const core of game.cores) {
      if (!core.collected && Math.hypot(game.x - core.x, game.z - core.z) < 1.05) {
        core.collected = true; game.count++;
        event(game, 'core', game.count >= 3 ? `${game.count} cores aboard. Return to the green dock, or risk the rest.` : `${game.count} of 3 required cores recovered.`);
      }
    }
    if (game.invulnerable <= 0 && game.boost <= 0 && sentries(game.time, game.seed).some((sentry) => Math.hypot(game.x - sentry.x, game.z - sentry.z) < 1.1)) {
      game.hull--; game.invulnerable = 1.9;
      event(game, 'hit', `${game.hull} hull remaining. Boost through sentries or wait for a gap.`);
    }
    if (game.hull <= 0 || game.time >= duration) {
      game.phase = 'lost';
      event(game, 'lost', game.hull <= 0 ? 'Your rover needs a tow. The recovered cores are still out there.' : 'The tide arrived before extraction. Try a shorter route.');
    } else if (game.count >= 3 && Math.hypot(game.x - dock.x, game.z - dock.z) < 1.55) {
      game.phase = 'won';
      game.score = game.count * 200 + game.hull * 100 + Math.round((duration - game.time) * 5);
      event(game, 'won', `${game.count} cores recovered in ${game.time.toFixed(1)} seconds. Safe and sound.`);
    }
  }
  dispose(): void { if (!this.disposed) { this.disposed = true; this.world.free(); } }
}
export function snapshot(game: Game) {
  return { seed: game.seed, phase: game.phase, x: +game.x.toFixed(3), z: +game.z.toFixed(3), time: +game.time.toFixed(3), hull: game.hull, count: game.count, cores: game.cores, score: game.score, boost: game.boost, recharge: game.recharge };
}

export const stepSeconds = 1 / 120;
export const gateCount = 18;
export const floor = 1;
export const ceiling = 13;
// The glider's tail fin reaches about half a world unit above its center.
export const radius = .5;

export interface Gate {
  distance: number;
  center: number;
  half: number;
  spark: number;
  sway: number;
  offset: number;
  result: 'waiting' | 'clear' | 'hit';
  collected: boolean;
}
export interface Game {
  seed: number;
  phase: 'ready' | 'flying' | 'won' | 'lost';
  paused: boolean;
  held: boolean;
  distance: number;
  previousDistance: number;
  altitude: number;
  previousAltitude: number;
  velocity: number;
  time: number;
  hearts: number;
  cooldown: number;
  passed: number;
  cleared: number;
  sparks: number;
  streak: number;
  bestStreak: number;
  score: number;
  event: 'launch' | 'clear' | 'spark' | 'hit' | 'won' | 'lost' | '';
  eventSerial: number;
  message: string;
  gates: Gate[];
}
export type Action = 'launch' | 'press' | 'release' | 'pause';

function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clamp(value: number, min: number, max: number) { return Math.max(min, Math.min(max, value)); }

export function gateCenter(gate: Gate, time: number): number {
  return gate.center + Math.sin(time * 1.45 + gate.offset) * gate.sway;
}
export function gateSpark(gate: Gate, time: number): number {
  return gateCenter(gate, time) + gate.spark;
}
export function flightSpeed(game: Game): number {
  return 12 + Math.min(1, game.distance / game.gates.at(-1)!.distance) * 3;
}
// Allow time to reverse a fast dive or climb before the hull takes damage.
// The near-edge band stays lit while the glider turns back.
export function boundaryWarning({ altitude, velocity }: Game) {
  const margin = 1 + Math.abs(velocity) * .45;
  if (altitude - floor <= (velocity < 0 ? margin : 1)) return 'low';
  if (ceiling - altitude <= (velocity > 0 ? margin : 1)) return 'high';
  return null;
}

export function sector(passed: number): string {
  return passed < 6 ? 'SUNLIT STEPS' : passed < 12 ? 'SWITCHBACK REACH' : 'DANCING STRAITS';
}

export function createGame(seed = 731): Game {
  seed = Number.isFinite(seed) ? seed >>> 0 : 731;
  const rng = random(seed);
  let distance = 32;
  let center = 7;
  let direction = rng() < .5 ? -1 : 1;
  // Three-hoop phrases make climbs, dives, and reversals, rather than a random
  // walk that can accidentally remain flat for an entire voyage.
  const motifs = [[1, 1, -1], [1, -1, -1], [1, -1, 1], [1, 1, 1]];
  let motif = motifs[0]!;
  const gates: Gate[] = Array.from({ length: gateCount }, (_, index) => {
    if (index) {
      const previousCenter = center;
      if (index % 3 === 1) {
        direction = center > 8 ? -1 : center < 6 ? 1 : rng() < .5 ? -1 : 1;
        motif = motifs[Math.floor(rng() * motifs.length)]!;
      }
      const amount = index < 3 ? 2.6 : 3.1 + rng() * .8;
      const sign = Math.sign(motif[(index - 1) % 3]! * direction);
      center = clamp(center + sign * amount, 3.4, 10.6);
      // Never repeat a boundary height after a phrase clips the sky limits.
      if (Math.abs(center - previousCenter) < 1.7) center = clamp(previousCenter - Math.sign(sign) * amount, 3.4, 10.6);
      distance += (index < 6 ? 27 : index < 12 ? 24 : 23) + rng() * 4;
    }
    const half = index < 3 ? 2.13 : index < 6 ? 1.93 : index < 12 ? 1.68 : 1.48;
    return {
      distance, center, half,
      spark: (rng() < .5 ? -1 : 1) * (half - .84),
      sway: index < 6 ? 0 : index < 12 ? .2 : .6,
      offset: rng() * Math.PI * 2,
      result: 'waiting', collected: false,
    };
  });
  return {
    seed, phase: 'ready', paused: false, held: false,
    distance: 0, previousDistance: 0, altitude: 7, previousAltitude: 7,
    velocity: 0, time: 0, hearts: 3, cooldown: 0, passed: 0, cleared: 0,
    sparks: 0, streak: 0, bestStreak: 0, score: 0, event: '', eventSerial: 0,
    message: 'Hold to climb. Release to descend. Thread 18 hoops; edge sparks are optional.', gates,
  };
}

function feedback(game: Game, event: Game['event'], message: string) {
  game.event = event; game.eventSerial++; game.message = message;
}
export function act(game: Game, action: Action): boolean {
  if (action === 'launch') {
    if (game.phase !== 'ready') return false;
    game.phase = 'flying';
    feedback(game, 'launch', 'Flight started. Hold Space / ↑ or the sky to climb; release to descend.');
    return true;
  }
  if (action === 'release') { const changed = game.held; game.held = false; return changed; }
  if (game.phase !== 'flying') return false;
  if (action === 'pause') {
    game.paused = !game.paused; game.held = false;
    game.previousAltitude = game.altitude; game.previousDistance = game.distance;
    return true;
  }
  if (game.paused || game.held) return false;
  game.held = true;
  return true;
}
function damage(game: Game, message: string) {
  game.streak = 0;
  if (game.cooldown > 0) return;
  game.hearts--;
  game.cooldown = 1.05;
  if (game.hearts <= 0) {
    game.phase = 'lost'; game.held = false;
    feedback(game, 'lost', 'Hull lost. Retry this course or explore a new sky.');
  } else feedback(game, 'hit', message);
}

/** One production simulation step. No rendering, clocks, or browser state. */
export function tick(game: Game): void {
  if (game.phase !== 'flying' || game.paused) return;
  game.previousAltitude = game.altitude; game.previousDistance = game.distance;
  game.time += stepSeconds;
  game.cooldown = Math.max(0, game.cooldown - stepSeconds);
  const acceleration = (game.held ? 13 : -10) - game.velocity * 1.5;
  game.velocity = clamp(game.velocity + acceleration * stepSeconds, -5.8, 6.2);
  game.altitude += game.velocity * stepSeconds;
  game.distance += flightSpeed(game) * stepSeconds;
  if (game.altitude < floor || game.altitude > ceiling) {
    const low = game.altitude < floor;
    game.altitude = clamp(game.altitude, floor, ceiling);
    game.velocity = low ? 2 : -2;
    damage(game, low ? 'Cloud bank strike · hull −1' : 'Upper sky strike · hull −1');
  }
  const gate = game.gates[game.passed];
  if (game.phase === 'flying' && gate && game.distance >= gate.distance) {
    game.passed++;
    const fraction = (gate.distance - game.previousDistance) / (game.distance - game.previousDistance);
    const crossing = game.previousAltitude + (game.altitude - game.previousAltitude) * fraction;
    const crossingTime = game.time - stepSeconds * (1 - fraction);
    if (Math.abs(crossing - gateCenter(gate, crossingTime)) + radius <= gate.half) {
      gate.result = 'clear'; game.cleared++; game.streak++;
      game.bestStreak = Math.max(game.bestStreak, game.streak);
      const points = 100 + Math.min(4, game.streak - 1) * 25;
      game.score += points;
      if (Math.abs(crossing - gateSpark(gate, crossingTime)) < .4) {
        gate.collected = true; game.sparks++; game.score += 75;
        feedback(game, 'spark', `Sun spark +${points + 75} · ${game.streak} clean in a row`);
      } else feedback(game, 'clear', `Clean hoop +${points} · ${game.streak} in a row`);
    } else {
      gate.result = 'hit';
      damage(game, 'Hoop strike · hull −1 · clean chain reset');
    }
  }
  const finish = game.gates.at(-1)!.distance + 16;
  if (game.phase === 'flying' && game.distance >= finish) {
    game.phase = 'won'; game.held = false; game.score += game.hearts * 100;
    feedback(game, 'won', 'Landfall. Course complete!');
  }
}

export function snapshot(game: Game) {
  return {
    seed: game.seed, phase: game.phase, paused: game.paused, held: game.held,
    time: +game.time.toFixed(3), distance: +game.distance.toFixed(3), altitude: +game.altitude.toFixed(3),
    velocity: +game.velocity.toFixed(3), hearts: game.hearts,
    passed: game.passed, cleared: game.cleared, sparks: game.sparks, score: game.score,
    streak: game.streak, bestStreak: game.bestStreak, speed: +flightSpeed(game).toFixed(2),
    gates: game.gates.map((gate) => ({ ...gate, center: gateCenter(gate, game.time), spark: gateSpark(gate, game.time) })),
  };
}

export const stepSeconds = 1 / 120;
export const gateCount = 12;
export const speed = 11.5;
export const floor = 1;
export const ceiling = 13;
export const radius = .32;

export interface Gate {
  distance: number;
  center: number;
  half: number;
  spark: number;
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

export function createGame(seed = 731): Game {
  seed = Number.isFinite(seed) ? seed >>> 0 : 731;
  const rng = random(seed);
  let center = 7;
  const gates: Gate[] = Array.from({ length: gateCount }, (_, index) => {
    if (index) center = clamp(center + (rng() * 2 - 1) * 2.6, 3.9, 10.1);
    const half = index < 3 ? 2.35 : index < 8 ? 2.15 : 2;
    return {
      distance: 40 + index * 27, center, half,
      spark: center + (rng() < .5 ? -1 : 1) * (half - .8),
      result: 'waiting', collected: false,
    };
  });
  return {
    seed, phase: 'ready', paused: false, held: false,
    distance: 0, previousDistance: 0, altitude: 7, previousAltitude: 7,
    velocity: 0, time: 0, hearts: 3, cooldown: 0, passed: 0, cleared: 0,
    sparks: 0, score: 0, event: '', eventSerial: 0,
    message: 'Hold to climb. Release to glide. Fly through 12 sky hoops.', gates,
  };
}

function feedback(game: Game, event: Game['event'], message: string) {
  game.event = event; game.eventSerial++; game.message = message;
}
export function act(game: Game, action: Action): boolean {
  if (action === 'launch') {
    if (game.phase !== 'ready') return false;
    game.phase = 'flying';
    feedback(game, 'launch', 'Find the middle of the first hoop. Small holds are enough.');
    return true;
  }
  if (action === 'release') { game.held = false; return true; }
  if (game.phase !== 'flying') return false;
  if (action === 'pause') {
    game.paused = !game.paused; game.held = false;
    game.previousAltitude = game.altitude; game.previousDistance = game.distance;
    return true;
  }
  if (game.paused) return false;
  game.held = true;
  return true;
}
function damage(game: Game, message: string) {
  if (game.cooldown > 0) return;
  game.hearts--;
  game.cooldown = 1.1;
  if (game.hearts <= 0) {
    game.phase = 'lost'; game.held = false;
    feedback(game, 'lost', 'Voyage ended. Try short holds and aim for the center.');
  } else feedback(game, 'hit', message);
}

/** One production simulation step. No rendering, clocks, or browser state. */
export function tick(game: Game): void {
  if (game.phase !== 'flying' || game.paused) return;
  game.previousAltitude = game.altitude; game.previousDistance = game.distance;
  game.time += stepSeconds;
  game.cooldown = Math.max(0, game.cooldown - stepSeconds);
  const acceleration = (game.held ? 10 : -7) - game.velocity * 1.3;
  game.velocity = clamp(game.velocity + acceleration * stepSeconds, -4.8, 5.4);
  game.altitude += game.velocity * stepSeconds;
  game.distance += speed * stepSeconds;
  if (game.altitude < floor || game.altitude > ceiling) {
    const low = game.altitude < floor;
    game.altitude = clamp(game.altitude, floor, ceiling);
    game.velocity = low ? 2 : -2;
    damage(game, low ? 'Cloud bank! Hold a little longer to stay aloft.' : 'Too high! Release to glide back down.');
  }
  const gate = game.gates[game.passed];
  if (game.phase === 'flying' && gate && game.distance >= gate.distance) {
    game.passed++;
    // Evaluate altitude at the actual crossing, rather than at the end of the step.
    const fraction = (gate.distance - game.previousDistance) / (game.distance - game.previousDistance);
    const crossing = game.previousAltitude + (game.altitude - game.previousAltitude) * fraction;
    if (Math.abs(crossing - gate.center) + radius <= gate.half) {
      gate.result = 'clear'; game.cleared++; game.score += 100;
      if (Math.abs(crossing - gate.spark) < .62) {
        gate.collected = true; game.sparks++; game.score += 50;
        feedback(game, 'spark', `Sun spark! +150 · ${game.passed} of 12 hoops`);
      } else feedback(game, 'clear', `Clean passage! +100 · ${game.passed} of 12 hoops`);
    } else {
      gate.result = 'hit';
      damage(game, 'Clipped a hoop. Look ahead and make gentle corrections.');
    }
  }
  const finish = game.gates.at(-1)!.distance + 22;
  if (game.phase === 'flying' && game.distance >= finish) {
    game.phase = 'won'; game.held = false; game.score += game.hearts * 100;
    feedback(game, 'won', 'Landfall! Your glider made it through the cloud sea.');
  }
}

export function snapshot(game: Game) {
  return {
    seed: game.seed, phase: game.phase, paused: game.paused, held: game.held,
    distance: +game.distance.toFixed(3), altitude: +game.altitude.toFixed(3),
    velocity: +game.velocity.toFixed(3), hearts: game.hearts,
    passed: game.passed, cleared: game.cleared, sparks: game.sparks, score: game.score,
    gates: game.gates.map((gate) => ({ ...gate })),
  };
}

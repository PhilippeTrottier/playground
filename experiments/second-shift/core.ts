export const stepSeconds = 1 / 120;
export const playerWidth = .62;
export const playerHeight = 1.02;

export interface Platform {
  x: number; y: number; width: number;
  belt?: number;
  lift?: { low: number; high: number; start: number; speed: number };
}
export interface Room {
  name: string; subtitle: string; tip: string; width: number;
  platforms: Platform[];
  cogs: { x: number; y: number }[];
  saws: { x: number; y: number; radius: number }[];
  gates: { x: number; y: number; open: 1 | -1 }[];
  checkpoint: { x: number; y: number };
  exit: { x: number; y: number; direction: 1 | -1 };
}

export const rooms: Room[] = [
  {
    name: 'Belt & braces', subtitle: '01 / THE PACKING FLOOR', width: 24,
    tip: 'Collect three brass cogs. Reverse the belts to open the amber exit.',
    platforms: [
      { x: 0, y: 0, width: 6, belt: 1 },
      { x: 7.3, y: .45, width: 4.2, belt: -1 },
      { x: 12.8, y: 1.55, width: 3.5, belt: 1 },
      { x: 17.5, y: 1.05, width: 6.5 },
    ],
    cogs: [{ x: 3.8, y: 1.1 }, { x: 9.3, y: 1.55 }, { x: 14.6, y: 2.65 }],
    saws: [{ x: 6.65, y: -1.1, radius: .5 }, { x: 12.15, y: -1.1, radius: .5 }, { x: 16.9, y: -.8, radius: .5 }],
    gates: [], checkpoint: { x: 10, y: .45 }, exit: { x: 22.4, y: 1.05, direction: -1 },
  },
  {
    name: 'Elevator pitch', subtitle: '02 / THE LIFT HALL', width: 26,
    tip: 'Ride a lift before jumping high. Reverse changes its travel direction.',
    platforms: [
      { x: 0, y: 0, width: 5.1, belt: 1 },
      { x: 6.2, y: 0, width: 2.8, lift: { low: 0, high: 2.5, start: .2, speed: 1.05 } },
      { x: 10.2, y: 3.5, width: 4.7, belt: -1 },
      { x: 16.1, y: 0, width: 2.8, lift: { low: 1.1, high: 3.5, start: 2.7, speed: .9 } },
      { x: 20.1, y: 2.1, width: 5.9 },
    ],
    cogs: [{ x: 3.3, y: 1.1 }, { x: 12.4, y: 4.6 }, { x: 22.8, y: 3.2 }],
    saws: [{ x: 9.6, y: .1, radius: .55 }, { x: 15.5, y: .3, radius: .55 }, { x: 19.5, y: -.2, radius: .55 }],
    gates: [{ x: 10.1, y: 3.5, open: -1 }],
    checkpoint: { x: 13.2, y: 3.5 }, exit: { x: 24.4, y: 2.1, direction: 1 },
  },
  {
    name: 'The last dispatch', subtitle: '03 / THE ROOFTOP LINE', width: 29,
    tip: 'Amber gates open in reverse. Teal gates open forwards. Watch the arrows.',
    platforms: [
      { x: 0, y: 0, width: 5, belt: 1 },
      { x: 6.2, y: .9, width: 3.8, belt: -1 },
      { x: 11.2, y: 1.8, width: 3.8, belt: 1 },
      { x: 16.2, y: 0, width: 2.8, lift: { low: 1.0, high: 3.3, start: 1.8, speed: 1.15 } },
      { x: 20.2, y: 3.4, width: 3.4, belt: -1 },
      { x: 24.7, y: 2.5, width: 4.3 },
    ],
    cogs: [{ x: 7.8, y: 2 }, { x: 13.1, y: 2.9 }, { x: 21.7, y: 4.5 }],
    saws: [{ x: 5.6, y: -.8, radius: .5 }, { x: 10.6, y: -.1, radius: .5 }, { x: 15.6, y: .1, radius: .5 }, { x: 19.6, y: .3, radius: .5 }, { x: 24.15, y: 1, radius: .5 }],
    gates: [{ x: 9, y: .9, open: -1 }, { x: 14.1, y: 1.8, open: 1 }, { x: 22.7, y: 3.4, open: -1 }],
    checkpoint: { x: 12.6, y: 1.8 }, exit: { x: 27.5, y: 2.5, direction: 1 },
  },
];

export interface Game {
  room: number; phase: 'ready' | 'playing' | 'room-clear' | 'won'; paused: boolean;
  x: number; y: number; previousX: number; previousY: number;
  vx: number; vy: number; facing: number; grounded: number;
  held: { left: boolean; right: boolean }; coyote: number; buffer: number;
  direction: 1 | -1; lifts: { y: number; previous: number; travel: number }[];
  collected: boolean[]; checkpoint: boolean; retries: number; totalCogs: number;
  time: number; cooldown: number; flash: number; event: string; serial: number; message: string;
}
export type Action = 'start' | 'left' | 'right' | 'left-up' | 'right-up' | 'jump' | 'reverse' | 'pause' | 'retry' | 'next' | 'restart';

export function createGame(room = 0): Game {
  const definition = rooms[room] ?? rooms[0]!;
  return {
    room: rooms.indexOf(definition), phase: 'ready', paused: false,
    x: 1.2, y: 0, previousX: 1.2, previousY: 0, vx: 0, vy: 0, facing: 1, grounded: 0,
    held: { left: false, right: false }, coyote: .1, buffer: 0,
    direction: 1, lifts: definition.platforms.map((p) => ({ y: p.lift?.start ?? p.y, previous: p.lift?.start ?? p.y, travel: 1 })),
    collected: definition.cogs.map(() => false), checkpoint: false, retries: 0, totalCogs: 0,
    time: 0, cooldown: 0, flash: 0, event: '', serial: 0, message: definition.tip,
  };
}

function emit(game: Game, event: string, message: string) {
  game.event = event; if (message) game.message = message; game.serial++;
}
function release(game: Game) { game.held.left = false; game.held.right = false; game.buffer = 0; }

export function retry(game: Game) {
  const room = rooms[game.room]!;
  const spawn = game.checkpoint ? room.checkpoint : { x: 1.2, y: 0 };
  game.x = spawn.x; game.y = spawn.y; game.previousX = game.x; game.previousY = game.y;
  game.vx = 0; game.vy = 0; game.grounded = -1; game.coyote = .12; game.buffer = 0;
  game.retries++; game.flash = .5; release(game);
  emit(game, 'retry', game.checkpoint ? 'Back at the flag. Your cogs are safe.' : 'A fresh wind-up. Your cogs are safe.');
}

export function act(game: Game, action: Action): boolean {
  if (action === 'restart') { Object.assign(game, createGame()); return true; }
  if (action === 'start' && game.phase === 'ready') {
    game.phase = 'playing'; emit(game, 'start', rooms[game.room]!.tip); return true;
  }
  if (action === 'next' && game.phase === 'room-clear') {
    const next = createGame(game.room + 1);
    next.phase = 'playing'; next.totalCogs = game.totalCogs; next.retries = game.retries;
    Object.assign(game, next); emit(game, 'start', rooms[game.room]!.tip); return true;
  }
  if (action === 'left-up' || action === 'right-up') {
    game.held[action === 'left-up' ? 'left' : 'right'] = false; return true;
  }
  if (game.phase !== 'playing') return false;
  if (action === 'pause') {
    game.paused = !game.paused; release(game); emit(game, 'pause', game.paused ? 'Factory paused.' : rooms[game.room]!.tip); return true;
  }
  if (game.paused) return false;
  if (action === 'retry') { retry(game); return true; }
  if (action === 'reverse') {
    if (game.cooldown > 0) return false;
    game.direction = game.direction === 1 ? -1 : 1; game.cooldown = .18;
    emit(game, 'reverse', game.direction === 1 ? 'Forwards: teal gates open.' : 'Reverse: amber gates open.'); return true;
  }
  if (action === 'jump') { game.buffer = .14; return true; }
  if (action === 'left' || action === 'right') { game.held[action] = true; return true; }
  return false;
}

export function tick(game: Game) {
  if (game.phase !== 'playing' || game.paused) return;
  const dt = stepSeconds;
  const room = rooms[game.room]!;
  game.time += dt; game.cooldown = Math.max(0, game.cooldown - dt); game.flash = Math.max(0, game.flash - dt);
  game.previousX = game.x; game.previousY = game.y;
  for (const [index, platform] of room.platforms.entries()) {
    const lift = game.lifts[index]!; lift.previous = lift.y;
    if (platform.lift) {
      lift.y += platform.lift.speed * lift.travel * game.direction * dt;
      if (lift.y >= platform.lift.high) { lift.y = platform.lift.high; lift.travel = -game.direction; }
      if (lift.y <= platform.lift.low) { lift.y = platform.lift.low; lift.travel = game.direction; }
    }
  }
  if (game.grounded >= 0) {
    const support = game.lifts[game.grounded]!;
    game.y += support.y - support.previous;
    game.coyote = .1;
  } else game.coyote = Math.max(0, game.coyote - dt);
  game.buffer = Math.max(0, game.buffer - dt);
  if (game.buffer > 0 && game.coyote > 0) {
    game.vy = 11.8; game.grounded = -1; game.coyote = 0; game.buffer = 0;
    emit(game, 'jump', '');
  }
  const move = Number(game.held.right) - Number(game.held.left);
  if (move) game.facing = move;
  const target = move * 4.7;
  const acceleration = game.grounded >= 0 ? 42 : 26;
  game.vx += Math.max(-acceleration * dt, Math.min(acceleration * dt, target - game.vx));
  const belt = game.grounded >= 0 ? (room.platforms[game.grounded]!.belt ?? 0) * game.direction * 1.6 : 0;
  const oldX = game.x;
  game.x = Math.max(playerWidth / 2, Math.min(room.width - playerWidth / 2, game.x + (game.vx + belt) * dt));
  for (const gate of room.gates) {
    if (gate.open === game.direction || game.y >= gate.y + 2.55 || game.y + playerHeight <= gate.y) continue;
    if (game.x + playerWidth / 2 > gate.x - .12 && game.x - playerWidth / 2 < gate.x + .12) {
      game.x = oldX <= gate.x ? gate.x - .12 - playerWidth / 2 : gate.x + .12 + playerWidth / 2;
      game.vx = 0;
    }
  }
  const oldY = game.y;
  game.vy -= 29 * dt; game.y += game.vy * dt; game.grounded = -1;
  if (game.vy <= 0) {
    let highest = -Infinity;
    for (const [index, platform] of room.platforms.entries()) {
      const top = game.lifts[index]!.y;
      const previousTop = game.lifts[index]!.previous;
      if (game.x + .24 > platform.x && game.x - .24 < platform.x + platform.width && oldY >= Math.min(top, previousTop) - .035 && game.y <= top && top > highest) {
        game.grounded = index; highest = top;
      }
    }
    if (game.grounded >= 0) { game.y = highest; game.vy = 0; }
  }
  for (const [index, cog] of room.cogs.entries()) {
    if (!game.collected[index] && Math.hypot(game.x - cog.x, game.y + .6 - cog.y) < .78) {
      game.collected[index] = true; game.totalCogs++;
      emit(game, 'cog', `${game.collected.filter(Boolean).length} of 3 cogs collected.`);
    }
  }
  if (!game.checkpoint && game.x >= room.checkpoint.x - .35 && Math.abs(game.y - room.checkpoint.y) < .3 && game.grounded >= 0) {
    game.checkpoint = true; emit(game, 'checkpoint', 'Flag saved. Instant retries return here.');
  }
  if (game.y < -3 || room.saws.some((saw) => Math.hypot(game.x - saw.x, game.y + .45 - saw.y) < saw.radius + .3)) {
    retry(game); return;
  }
  if (Math.abs(game.x - room.exit.x) < .7 && Math.abs(game.y - room.exit.y) < .4) {
    const count = game.collected.filter(Boolean).length;
    if (count === 3 && game.direction === room.exit.direction) {
      game.phase = game.room === rooms.length - 1 ? 'won' : 'room-clear'; release(game);
      emit(game, 'clear', game.phase === 'won' ? 'All nine cogs delivered. Factory restored!' : `${room.name} complete. Three cogs delivered.`);
    } else if (game.event !== 'locked') {
      emit(game, 'locked', count < 3 ? `The exit needs all three cogs. You have ${count}.` : `Reverse the machine to ${room.exit.direction === 1 ? 'forwards' : 'reverse'} to open the exit.`);
    }
  }
}

export function advance(game: Game, seconds: number) {
  for (let i = 0; i < Math.max(0, Math.floor(seconds / stepSeconds)); i++) tick(game);
}
export function snapshot(game: Game) {
  return {
    room: game.room + 1, phase: game.phase, paused: game.paused,
    x: +game.x.toFixed(3), y: +game.y.toFixed(3), grounded: game.grounded,
    direction: game.direction, cogs: game.collected.filter(Boolean).length,
    totalCogs: game.totalCogs, checkpoint: game.checkpoint, retries: game.retries,
  };
}

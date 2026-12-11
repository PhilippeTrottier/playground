export const stepSeconds = 1 / 120;
export const playerWidth = .62;
export const playerHeight = 1.3;
export type Difficulty = 'standard' | 'overtime';
export interface Platform {
  x: number; y: number; width: number; belt?: number;
  lift?: { low: number; high: number; start: number; speed: number };
}
export interface Cog { x: number; y: number; platform: number }
export interface Room {
  name: string; width: number; platforms: Platform[]; cogs: Cog[];
  stamps: { x: number; y: number }[];
  saws: { x: number; y: number; radius: number }[];
  checkpoint: { x: number; y: number; platform: number };
  exit: { x: number; y: number };
}
const names = ['Packing floor', 'Roller works', 'Lift hall', 'Copper crossing', 'Upper assembly', 'Dispatch roof'];
/** A reproducible course with bounded, jumpable gaps; lifts never gate progress. */
export function generateShift(seed: number, difficulty: Difficulty = 'standard'): Room[] {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const hard = difficulty === 'overtime';
  return names.map((name, sector) => {
    const platforms: Platform[] = [{ x: 0, y: 0, width: 5.5, belt: 1 }];
    const saws: Room['saws'] = [];
    const count = 6 + Math.floor(sector / 2);
    for (let i = 1; i < count; i++) {
      const previous = platforms[i - 1]!;
      const gap = (hard ? 1.4 : .95) + random() * .55;
      const y = Math.max(0, Math.min(3, previous.y + (random() - .42) * (hard ? 1.8 : 1.4)));
      const platform: Platform = { x: previous.x + previous.width + gap, y, width: (hard ? 2.8 : 3.5) + random() * 1.4 };
      if (i < count - 1 && sector >= 1 && (i + sector) % 3 === 0) {
        platform.lift = { low: y, high: y + 1.1, start: y, speed: .7 + sector * .07 };
      } else if (i < count - 1) platform.belt = random() > .48 ? 1 : -1;
      platforms.push(platform);
      saws.push({ x: platform.x - gap / 2, y: Math.min(previous.y, y) - 1.1, radius: .42 });
    }
    const cogs = platforms.slice(0, -1).map((p, index) => ({ x: p.x + p.width * .57, y: p.y + .85, platform: index }));
    const flagIndex = Math.floor(count / 2);
    // A save flag stands on a fixed deck; a retry cannot spawn under a lift.
    delete platforms[flagIndex]!.lift;
    const flag = platforms[flagIndex]!, last = platforms[count - 1]!;
    const stampDecks = platforms.slice(1, -1).filter((platform) => !platform.lift);
    const stamps = [stampDecks[0]!, stampDecks[stampDecks.length - 1]!].map((deck) => ({ x: deck.x + deck.width + .1, y: deck.y + 2.95 }));
    return { name, platforms, cogs, stamps, saws, width: last.x + last.width,
      checkpoint: { x: flag.x + .8, y: flag.y, platform: flagIndex }, exit: { x: last.x + last.width - 1.3, y: last.y } };
  });
}
export interface GameEvent { id: number; type: string; x: number; y: number }
export interface Game {
  seed: number; difficulty: Difficulty; course: Room[];
  room: number; phase: 'ready' | 'playing' | 'room-clear' | 'won'; paused: boolean;
  x: number; y: number; previousX: number; previousY: number;
  vx: number; vy: number; facing: number; grounded: number;
  held: { left: boolean; right: boolean }; coyote: number; buffer: number;
  direction: 1 | -1; lifts: { y: number; previous: number; travel: number }[];
  collected: boolean[]; stamps: boolean[]; totalStamps: number; checkpoint: boolean; retries: number; totalCogs: number;
  time: number; totalTime: number; cooldown: number; flash: number; event: string; serial: number; message: string;
  events: GameEvent[]; footstep: number;
}
export type Action = 'start' | 'left' | 'right' | 'left-up' | 'right-up' | 'jump' | 'reverse' | 'pause' | 'retry' | 'next' | 'restart';
export function createGame(room = 0, seed = 1977, difficulty: Difficulty = 'standard'): Game {
  const course = generateShift(seed, difficulty), definition = course[room] ?? course[0]!;
  return { seed, difficulty, course, room: course.indexOf(definition), phase: 'ready', paused: false,
    x: 1.2, y: 0, previousX: 1.2, previousY: 0, vx: 0, vy: 0, facing: 1, grounded: 0,
    held: { left: false, right: false }, coyote: .1, buffer: 0, direction: 1,
    lifts: definition.platforms.map((p) => ({ y: p.lift?.start ?? p.y, previous: p.lift?.start ?? p.y, travel: 1 })),
    collected: definition.cogs.map(() => false), stamps: definition.stamps.map(() => false), totalStamps: 0, checkpoint: false, retries: 0, totalCogs: 0,
    time: 0, totalTime: 0, cooldown: 0, flash: 0, event: '', serial: 0, message: 'Collect the cogs, then reach the loading door.', events: [], footstep: 0 };
}
function emit(game: Game, type: string, message = '') {
  game.event = type; if (message) game.message = message; game.serial++;
  game.events.push({ id: game.serial, type, x: game.x, y: game.y });
  if (game.events.length > 32) game.events.shift();
}
function release(game: Game) { game.held.left = false; game.held.right = false; game.buffer = 0; }
export function retry(game: Game) {
  const room = game.course[game.room]!, spawn = game.checkpoint ? room.checkpoint : { x: 1.2, y: 0 };
  game.x = spawn.x; game.y = spawn.y; game.previousX = game.x; game.previousY = game.y;
  game.vx = 0; game.vy = 0; game.grounded = game.checkpoint ? room.checkpoint.platform : 0;
  game.coyote = .12; game.buffer = 0; game.retries++; game.flash = .5; release(game);
  emit(game, 'retry', game.checkpoint ? 'Cogs kept. Back at the flag.' : 'Cogs kept. Back at the start.');
}
export function act(game: Game, action: Action): boolean {
  if (action === 'restart') { Object.assign(game, createGame(0, game.seed, game.difficulty)); return true; }
  if (action === 'start' && game.phase === 'ready') { game.phase = 'playing'; emit(game, 'start'); return true; }
  if (action === 'next' && game.phase === 'room-clear') {
    const next = createGame(game.room + 1, game.seed, game.difficulty);
    next.phase = 'playing'; next.totalCogs = game.totalCogs; next.totalStamps = game.totalStamps; next.retries = game.retries; next.totalTime = game.totalTime;
    next.serial = game.serial; next.events = game.events; Object.assign(game, next); emit(game, 'start'); return true;
  }
  if (action === 'left-up' || action === 'right-up') { game.held[action === 'left-up' ? 'left' : 'right'] = false; return true; }
  if (game.phase !== 'playing') return false;
  if (action === 'pause') { game.paused = !game.paused; release(game); emit(game, 'pause'); return true; }
  if (game.paused) return false;
  if (action === 'retry') { retry(game); return true; }
  if (action === 'reverse') {
    if (game.cooldown > 0) return false;
    game.direction = game.direction === 1 ? -1 : 1; game.cooldown = .18;
    emit(game, 'reverse', 'Conveyors and lifts reversed.'); return true;
  }
  if (action === 'jump') { game.buffer = .14; return true; }
  if (action === 'left' || action === 'right') { game.held[action] = true; return true; }
  return false;
}
export function cogPosition(game: Game, cog: Cog) {
  const platform = game.course[game.room]!.platforms[cog.platform]!;
  return { x: cog.x, y: cog.y + game.lifts[cog.platform]!.y - platform.y };
}
export function tick(game: Game) {
  if (game.phase !== 'playing' || game.paused) return;
  const dt = stepSeconds, room = game.course[game.room]!;
  game.time += dt; game.totalTime += dt; game.cooldown = Math.max(0, game.cooldown - dt); game.flash = Math.max(0, game.flash - dt);
  game.previousX = game.x; game.previousY = game.y;
  for (const [index, platform] of room.platforms.entries()) {
    const lift = game.lifts[index]!; lift.previous = lift.y;
    if (platform.lift) {
      lift.y += platform.lift.speed * lift.travel * game.direction * dt;
      if (lift.y >= platform.lift.high) { lift.y = platform.lift.high; lift.travel = -game.direction; }
      if (lift.y <= platform.lift.low) { lift.y = platform.lift.low; lift.travel = game.direction; }
    }
  }
  if (game.grounded >= 0) { const support = game.lifts[game.grounded]!; game.y += support.y - support.previous; game.coyote = .1; }
  else game.coyote = Math.max(0, game.coyote - dt);
  game.buffer = Math.max(0, game.buffer - dt);
  if (game.buffer > 0 && game.coyote > 0) { game.vy = 11.8; game.grounded = -1; game.coyote = 0; game.buffer = 0; emit(game, 'jump'); }
  const move = Number(game.held.right) - Number(game.held.left);
  if (move) game.facing = move;
  const acceleration = game.grounded >= 0 ? 42 : 26;
  game.vx += Math.max(-acceleration * dt, Math.min(acceleration * dt, move * 4.7 - game.vx));
  const belt = game.grounded >= 0 ? (room.platforms[game.grounded]!.belt ?? 0) * game.direction * 1.35 : 0;
  game.x = Math.max(playerWidth / 2, Math.min(room.width - playerWidth / 2, game.x + (game.vx + belt) * dt));
  const oldY = game.y, oldGround = game.grounded;
  game.vy -= 29 * dt; game.y += game.vy * dt; game.grounded = -1;
  if (game.vy <= 0) {
    let highest = -Infinity;
    for (const [index, platform] of room.platforms.entries()) {
      const top = game.lifts[index]!.y, previousTop = game.lifts[index]!.previous;
      if (game.x + .24 > platform.x && game.x - .24 < platform.x + platform.width && oldY >= Math.min(top, previousTop) - .035 && game.y <= top && top > highest) { game.grounded = index; highest = top; }
    }
    if (game.grounded >= 0) { game.y = highest; game.vy = 0; if (oldGround < 0) emit(game, 'land'); }
  }
  if (game.grounded >= 0 && Math.abs(game.vx) > 1) {
    game.footstep += dt * Math.abs(game.vx);
    if (game.footstep > 1.05) { game.footstep = 0; emit(game, 'step'); }
  }
  for (const [index, cog] of room.cogs.entries()) {
    const point = cogPosition(game, cog);
    if (!game.collected[index] && Math.hypot(game.x - point.x, game.y + .6 - point.y) < .9) { game.collected[index] = true; game.totalCogs++; emit(game, 'cog', `${game.collected.filter(Boolean).length} / ${room.cogs.length} cogs`); }
  }
  room.stamps.forEach((stamp, index) => {
    if (!game.stamps[index] && Math.hypot(game.x - stamp.x, game.y + .6 - stamp.y) < .3) { game.stamps[index] = true; game.totalStamps++; emit(game, 'stamp', 'Aerial stamp collected.'); }
  });
  if (!game.checkpoint && game.x >= room.checkpoint.x - .35 && game.grounded === room.checkpoint.platform) { game.checkpoint = true; emit(game, 'checkpoint', 'Flag saved. Cogs stay collected after retries.'); }
  if (game.y < -3 || room.saws.some((saw) => Math.hypot(game.x - saw.x, game.y + .45 - saw.y) < saw.radius + .28)) { emit(game, 'fall'); retry(game); return; }
  if (game.grounded === room.platforms.length - 1 && Math.abs(game.x - room.exit.x) < .7) {
    if (game.collected.every(Boolean)) { game.phase = game.room === game.course.length - 1 ? 'won' : 'room-clear'; release(game); emit(game, 'clear', 'Cogs delivered.'); }
    else if (game.event !== 'locked') emit(game, 'locked', `${room.cogs.length - game.collected.filter(Boolean).length} cogs still on this floor.`);
  }
}
export function advance(game: Game, seconds: number) { for (let i = 0; i < Math.max(0, Math.floor(seconds / stepSeconds)); i++) tick(game); }
export function snapshot(game: Game) {
  return { seed: game.seed, difficulty: game.difficulty, room: game.room + 1, phase: game.phase, paused: game.paused,
    x: +game.x.toFixed(3), y: +game.y.toFixed(3), grounded: game.grounded, direction: game.direction,
    cogs: game.collected.filter(Boolean).length, totalCogs: game.totalCogs, stamps: game.totalStamps, checkpoint: game.checkpoint, retries: game.retries, time: +game.totalTime.toFixed(2) };
}

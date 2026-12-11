export type TowerKind = 'ember' | 'tide' | 'prism';
export type EnemyKind = 'wisp' | 'dart' | 'shell';
export interface Point { x: number; z: number }
export const route: Point[] = [
  { x: -7, z: -3 }, { x: -4, z: -3 }, { x: -4, z: 1 },
  { x: 0, z: 1 }, { x: 0, z: -3 }, { x: 4, z: -3 },
  { x: 4, z: 3 }, { x: 7, z: 3 },
];
export const pads: (Point & { name: string })[] = [
  { name: 'A', x: -5.6, z: -.5 }, { name: 'B', x: -2.1, z: -1.1 },
  { name: 'C', x: -2.1, z: 2.8 }, { name: 'D', x: 1.9, z: -1.1 },
  { name: 'E', x: 2, z: -4.6 }, { name: 'F', x: 5.8, z: -.9 },
  { name: 'G', x: 2.1, z: 2.2 }, { name: 'H', x: 5.8, z: 4.7 },
];
export const towerKinds = {
  ember: { name: 'Ember', cost: 35, upgrade: 35, color: '#ff8b54', description: 'Fast single shots. Reliable damage.', damage: 9, cooldown: .48, range: 2.8 },
  tide: { name: 'Tide', cost: 45, upgrade: 40, color: '#52e6d5', description: 'Slows spirits by 45%. Buys time.', damage: 6, cooldown: .9, range: 2.75 },
  prism: { name: 'Prism', cost: 60, upgrade: 50, color: '#c39cff', description: 'Splash bursts. Strong against groups.', damage: 17, cooldown: 1.5, range: 3.1 },
} as const;
export const enemyKinds = {
  wisp: { name: 'Wisps', hp: 27, speed: 1.45, bounty: 3, armor: 0, color: '#fff0a6', trait: 'Steady, unarmored spirits.' },
  dart: { name: 'Darts', hp: 21, speed: 2.3, bounty: 3, armor: 0, color: '#ffa6c6', trait: 'Quick spirits. Tide slows their rush.' },
  shell: { name: 'Shells', hp: 230, speed: .88, bounty: 8, armor: 3, color: '#b5b1ff', trait: 'Armored: each hit loses 3 damage.' },
} as const;
export interface Wave { name: string; groups: { kind: EnemyKind; count: number; gap: number }[]; bonus: number }
export const waves: Wave[] = [
  { name: 'First lights', groups: [{ kind: 'wisp', count: 9, gap: .55 }], bonus: 20 },
  { name: 'The rush', groups: [{ kind: 'dart', count: 12, gap: .48 }], bonus: 22 },
  { name: 'Heavy footsteps', groups: [{ kind: 'shell', count: 5, gap: 2 }, { kind: 'wisp', count: 8, gap: .35 }], bonus: 24 },
  { name: 'A thousand wings', groups: [{ kind: 'wisp', count: 22, gap: .24 }, { kind: 'dart', count: 10, gap: .35 }], bonus: 26 },
  { name: 'Moon procession', groups: [{ kind: 'shell', count: 9, gap: 1.6 }, { kind: 'dart', count: 14, gap: .32 }], bonus: 28 },
  { name: 'The long night', groups: [{ kind: 'shell', count: 14, gap: 1.4 }, { kind: 'dart', count: 22, gap: .24 }], bonus: 0 },
];
const lengths = route.slice(1).map((p, i) => Math.hypot(p.x - route[i]!.x, p.z - route[i]!.z));
export const routeLength = lengths.reduce((a, b) => a + b, 0);
export const stepSeconds = 1 / 30;
export interface Tower { pad: number; kind: TowerKind; level: 1 | 2; cooldown: number; hits: number }
export interface Enemy { id: number; kind: EnemyKind; distance: number; previousDistance: number; hp: number; slow: number }
export interface Shot { id: number; pad: number; kind: TowerKind; target: Point; age: number; level: number }
export interface Game {
  phase: 'build' | 'wave' | 'won' | 'lost'; paused: boolean; wave: number; hearts: number;
  coins: number; earned: number; kills: number; leaks: number; time: number; tick: number;
  towers: Tower[]; enemies: Enemy[]; shots: Shot[]; schedule: { at: number; kind: EnemyKind }[];
  spawned: number; nextId: number; message: string;
}
export type Action = { type: 'build'; pad: number; kind: TowerKind } | { type: 'upgrade' | 'sell'; pad: number } | { type: 'launch' } | { type: 'pause' };
export function createGame(): Game {
  return { phase: 'build', paused: false, wave: 0, hearts: 10, coins: 110, earned: 0, kills: 0, leaks: 0, time: 0, tick: 0, towers: [], enemies: [], shots: [], schedule: [], spawned: 0, nextId: 1, message: 'Build your first lanterns, then welcome the night.' };
}
export function positionAt(distance: number): Point {
  let rest = Math.max(0, distance);
  for (let i = 0; i < lengths.length; i++) {
    if (rest <= lengths[i]!) {
      const a = route[i]!; const b = route[i + 1]!; const t = rest / lengths[i]!;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
    rest -= lengths[i]!;
  }
  return { ...route[route.length - 1]! };
}
export function stats(tower: Tower) {
  const base = towerKinds[tower.kind];
  return { damage: base.damage * (tower.level === 2 ? 1.85 : 1), range: base.range + (tower.level === 2 ? .4 : 0), cooldown: base.cooldown * (tower.level === 2 ? .88 : 1) };
}
export function sellValue(tower: Tower): number {
  return Math.floor((towerKinds[tower.kind].cost + (tower.level === 2 ? towerKinds[tower.kind].upgrade : 0)) * .8);
}
export function act(game: Game, action: Action): boolean {
  if (action.type === 'pause') {
    if (game.phase !== 'wave') return false;
    game.paused = !game.paused; return true;
  }
  if (game.phase !== 'build') return false;
  if (action.type === 'launch') {
    game.schedule = []; let at = .4;
    for (const group of waves[game.wave]!.groups) {
      for (let i = 0; i < group.count; i++) { game.schedule.push({ at, kind: group.kind }); at += group.gap; }
      at += .6;
    }
    game.phase = 'wave'; game.time = 0; game.spawned = 0; game.paused = false; game.shots = [];
    game.message = `${waves[game.wave]!.name} — keep the beacon burning.`;
    return true;
  }
  if (!Number.isInteger(action.pad) || !pads[action.pad]) return false;
  const tower = game.towers.find((t) => t.pad === action.pad);
  if (action.type === 'build') {
    const spec = towerKinds[action.kind];
    if (tower || game.coins < spec.cost) return false;
    game.coins -= spec.cost;
    game.towers.push({ pad: action.pad, kind: action.kind, level: 1, cooldown: 0, hits: 0 });
    game.message = `${spec.name} lantern built at ${pads[action.pad]!.name}.`;
  } else if (action.type === 'upgrade') {
    if (!tower || tower.level === 2 || game.coins < towerKinds[tower.kind].upgrade) return false;
    game.coins -= towerKinds[tower.kind].upgrade; tower.level = 2;
    game.message = `${towerKinds[tower.kind].name} at ${pads[action.pad]!.name} is now radiant.`;
  } else {
    if (!tower) return false;
    game.coins += sellValue(tower); game.towers = game.towers.filter((t) => t !== tower);
    game.message = `Site ${pads[action.pad]!.name} cleared. 80% of its cost returned.`;
  }
  return true;
}
export function tick(game: Game): void {
  if (game.phase !== 'wave' || game.paused) return;
  game.time += stepSeconds; game.tick++;
  for (const shot of game.shots) shot.age += stepSeconds;
  game.shots = game.shots.filter((shot) => shot.age < .38);
  while (game.spawned < game.schedule.length && game.schedule[game.spawned]!.at <= game.time + 1e-8) {
    const kind = game.schedule[game.spawned++]!.kind;
    game.enemies.push({ id: game.nextId++, kind, distance: 0, previousDistance: 0, hp: enemyKinds[kind].hp, slow: 0 });
  }
  for (const enemy of game.enemies) {
    enemy.previousDistance = enemy.distance;
    enemy.distance += enemyKinds[enemy.kind].speed * (enemy.slow > 0 ? .55 : 1) * stepSeconds;
    enemy.slow = Math.max(0, enemy.slow - stepSeconds);
  }
  for (const tower of game.towers) {
    tower.cooldown = Math.max(0, tower.cooldown - stepSeconds);
    if (tower.cooldown > 1e-8) continue;
    const spec = stats(tower); const pad = pads[tower.pad]!;
    const target = game.enemies.filter((enemy) => {
      const p = positionAt(enemy.distance);
      return enemy.hp > 0 && enemy.distance < routeLength && Math.hypot(p.x - pad.x, p.z - pad.z) <= spec.range;
    }).sort((a, b) => b.distance - a.distance || a.id - b.id)[0];
    if (!target) continue;
    const p = positionAt(target.distance);
    const victims = tower.kind === 'prism' ? game.enemies.filter((enemy) => {
      const q = positionAt(enemy.distance);
      return enemy.hp > 0 && Math.hypot(q.x - p.x, q.z - p.z) <= 1;
    }) : [target];
    for (const enemy of victims) {
      enemy.hp -= Math.max(1, spec.damage - enemyKinds[enemy.kind].armor);
      if (tower.kind === 'tide') enemy.slow = 1.6;
      if (enemy.hp <= 0) { game.kills++; game.coins += enemyKinds[enemy.kind].bounty; game.earned += enemyKinds[enemy.kind].bounty; }
    }
    tower.hits++; tower.cooldown = spec.cooldown;
    game.shots.push({ id: game.nextId++, pad: tower.pad, kind: tower.kind, target: p, age: 0, level: tower.level });
  }
  game.enemies = game.enemies.filter((enemy) => {
    if (enemy.hp <= 0) return false;
    if (enemy.distance >= routeLength) { game.hearts--; game.leaks++; return false; }
    return true;
  });
  if (game.hearts <= 0) {
    game.hearts = 0; game.phase = 'lost'; game.shots = [];
    game.message = 'The beacon faded. Try a new arrangement.';
  } else if (game.spawned === game.schedule.length && game.enemies.length === 0) {
    const bonus = waves[game.wave]!.bonus;
    game.coins += bonus; game.earned += bonus;
    game.wave++;
    game.shots = [];
    game.phase = game.wave === waves.length ? 'won' : 'build';
    game.message = game.phase === 'won' ? 'Dawn is here. The lantern route is safe!' : `Wave held. +${bonus} light. Build or upgrade before the next wave.`;
  }
}
export function runWave(game: Game): void {
  let ticks = 0;
  while (game.phase === 'wave' && !game.paused && ticks++ < 30 * 180) tick(game);
  if (ticks >= 30 * 180) throw new Error('Wave exceeded simulation bound');
}
export function snapshot(game: Game) {
  return { phase: game.phase, wave: game.wave, hearts: game.hearts, coins: game.coins, kills: game.kills, leaks: game.leaks, towers: game.towers.map((t) => `${pads[t.pad]!.name}:${t.kind}:${t.level}`), enemies: game.enemies.length };
}

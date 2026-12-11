export const WIDTH = 4;
export const HEIGHT = 3;
export const MAX_HEALTH = 25;
export const ROOM_COUNT = 7;
export type ItemKind = 'blade' | 'buckler' | 'pike' | 'maul' | 'ward' | 'knife' | 'tonic' | 'bomb' | 'relic';
export interface ItemInfo {
  name: string; width: number; height: number; color: string; icon: string; description: string;
  attack?: number; block?: number; value?: number;
}
export const items: Record<ItemKind, ItemInfo> = {
  blade: { name: 'Trail blade', width: 1, height: 3, color: '#b9d7ea', icon: 'blade', description: 'Strike for 4. Only your strongest weapon attacks.', attack: 4 },
  buckler: { name: 'Oak shield', width: 2, height: 2, color: '#dfaa62', icon: 'shield', description: 'Guard blocks 4. Only your strongest shield blocks.', block: 4 },
  pike: { name: 'Moon pike', width: 1, height: 3, color: '#72d8c2', icon: 'blade', description: 'Strike for 6. Long, light, and reliable.', attack: 6 },
  maul: { name: 'Sun hammer', width: 2, height: 2, color: '#ffbe62', icon: 'hammer', description: 'Strike for 7. A powerful but bulky weapon.', attack: 7 },
  ward: { name: 'Fern ward', width: 2, height: 2, color: '#82c899', icon: 'shield', description: 'Guard blocks 6. Makes heavy attacks manageable.', block: 6 },
  knife: { name: 'Glass dagger', width: 1, height: 2, color: '#caaff0', icon: 'blade', description: 'Strike for 4. Saves one square over your trail blade.', attack: 4 },
  tonic: { name: 'Berry tonic', width: 1, height: 1, color: '#f58fa8', icon: 'tonic', description: 'Drink to restore 8 health. Uses a turn; consumed.' },
  bomb: { name: 'Spark jar', width: 1, height: 1, color: '#ffc663', icon: 'bomb', description: 'Throw for 11 damage, ignoring armor. Uses a turn; consumed.' },
  relic: { name: 'Amber relic', width: 2, height: 1, color: '#f9d074', icon: 'relic', description: 'Worth 25 treasure if you bring it through the final door.', value: 25 },
};
export interface PackedItem { id: number; kind: ItemKind; x: number; y: number; rotated: boolean }
export type EnemyKind = 'sprout' | 'moth' | 'sentinel' | 'warden';
export interface Intent { name: string; damage: number; armor: number }
interface EnemyInfo { name: string; health: number; color: string; pattern: readonly Intent[] }
export const enemies: Record<EnemyKind, EnemyInfo> = {
  sprout: { name: 'Bramble imp', health: 12, color: '#b2db72', pattern: [
    { name: 'Thorn swipe', damage: 4, armor: 0 }, { name: 'Winding up', damage: 0, armor: 0 }, { name: 'Bramble slam', damage: 8, armor: 0 },
  ] },
  moth: { name: 'Velvet moth', health: 15, color: '#c6a0ed', pattern: [
    { name: 'Wing cut', damage: 5, armor: 0 }, { name: 'Wing cut', damage: 5, armor: 0 }, { name: 'Catching breath', damage: 0, armor: 0 },
  ] },
  sentinel: { name: 'Moss sentinel', health: 21, color: '#80c8b4', pattern: [
    { name: 'Stone guard', damage: 0, armor: 3 }, { name: 'Stone fist', damage: 9, armor: 0 }, { name: 'Recovering', damage: 0, armor: 0 },
  ] },
  warden: { name: 'The Rootkeeper', health: 34, color: '#f1bb6a', pattern: [
    { name: 'Root lash', damage: 7, armor: 0 }, { name: 'Amber shell', damage: 0, armor: 4 },
    { name: 'Crown crash', damage: 12, armor: 0 }, { name: 'Recovering', damage: 0, armor: 0 },
  ] },
};
export interface Enemy { kind: EnemyKind; health: number; maxHealth: number; turn: number }
export interface Room { kind: EnemyKind | 'camp'; label: string }
export interface Game {
  seed: number; phase: 'ready' | 'combat' | 'loot' | 'camp' | 'won' | 'lost'; room: number; route: Room[];
  health: number; focus: number; pack: PackedItem[]; offers: ItemKind[]; enemy: Enemy | null; turns: number;
  nextId: number; serial: number; event: 'start' | 'enter' | 'strike' | 'guard' | 'heal' | 'bomb' | 'victory' | 'loss' | 'pack';
  dealt: number; hurt: number; message: string;
}
export type Action =
  | { type: 'start' | 'strike' | 'guard' | 'next' | 'skip' }
  | { type: 'use'; kind: 'tonic' | 'bomb' }
  | { type: 'take'; kind: ItemKind; x: number; y: number; rotated: boolean }
  | { type: 'move'; id: number; x: number; y: number; rotated: boolean }
  | { type: 'discard'; id: number };

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let n = state;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
export function size(kind: ItemKind, rotated: boolean) {
  const info = items[kind];
  return rotated ? { width: info.height, height: info.width } : { width: info.width, height: info.height };
}
export function occupied(item: PackedItem, x: number, y: number): boolean {
  const bounds = size(item.kind, item.rotated);
  return x >= item.x && x < item.x + bounds.width && y >= item.y && y < item.y + bounds.height;
}
export function canPlace(pack: readonly PackedItem[], kind: ItemKind, x: number, y: number, rotated = false, ignoreId = -1): boolean {
  const bounds = size(kind, rotated);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + bounds.width > WIDTH || y + bounds.height > HEIGHT) return false;
  for (let dy = 0; dy < bounds.height; dy++) for (let dx = 0; dx < bounds.width; dx++) {
    if (pack.some((item) => item.id !== ignoreId && occupied(item, x + dx, y + dy))) return false;
  }
  return true;
}
export function firstFit(pack: readonly PackedItem[], kind: ItemKind): { x: number; y: number; rotated: boolean } | null {
  for (const rotated of [false, true]) for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    if (canPlace(pack, kind, x, y, rotated)) return { x, y, rotated };
  }
  return null;
}
export function equipment(game: Game) {
  return {
    attack: Math.max(2, ...game.pack.map((item) => items[item.kind].attack ?? 0)),
    block: Math.max(1, ...game.pack.map((item) => items[item.kind].block ?? 0)),
    treasure: game.pack.reduce((sum, item) => sum + (items[item.kind].value ?? 0), 0),
  };
}
export function intent(game: Game): Intent {
  if (!game.enemy) return { name: 'Quiet chamber', damage: 0, armor: 0 };
  const enemy = game.enemy;
  const pattern = enemies[enemy.kind].pattern;
  const base = pattern[enemy.turn % pattern.length]!;
  // Visible pressure makes endless guarding a losing plan.
  const pressure = Math.max(0, Math.floor((enemy.turn - 6) / 3));
  return { ...base, damage: base.damage ? base.damage + pressure : 0 };
}
function roomOffers(game: Game): ItemKind[] {
  const rng = random(game.seed ^ Math.imul(game.room + 1, 0x9e3779b1));
  const gear: ItemKind[] = ['pike', 'maul', 'ward', 'knife'];
  return [gear[Math.floor(rng() * gear.length)]!, rng() < .5 ? 'tonic' : 'bomb', 'relic'];
}
export function createGame(seed = 731): Game {
  seed = Number.isFinite(seed) ? seed >>> 0 : 731;
  const rng = random(seed);
  const middle: EnemyKind[] = rng() < .5 ? ['moth', 'sentinel'] : ['sentinel', 'moth'];
  return {
    seed, phase: 'ready', room: 0, health: MAX_HEALTH, focus: 0, turns: 0,
    route: [
      { kind: 'sprout', label: 'Bramble gate' }, { kind: middle[0]!, label: 'The violet vault' }, { kind: 'camp', label: 'A little refuge' },
      { kind: middle[1]!, label: 'The sunken gallery' }, { kind: 'sentinel', label: 'Roots below' },
      { kind: 'camp', label: 'The last lantern' }, { kind: 'warden', label: 'Heart of the grove' },
    ],
    pack: [
      { id: 1, kind: 'blade', x: 0, y: 0, rotated: false }, { id: 2, kind: 'buckler', x: 1, y: 0, rotated: false },
      { id: 3, kind: 'tonic', x: 3, y: 0, rotated: false },
    ],
    offers: [], enemy: null, nextId: 4, serial: 0, event: 'start', dealt: 0, hurt: 0,
    message: 'Seven chambers. One small pack. Defeat the Rootkeeper and bring your treasures home.',
  };
}
function enter(game: Game): Game {
  const room = game.route[game.room]!;
  if (room.kind === 'camp') {
    const healing = Math.min(6, MAX_HEALTH - game.health);
    const next = { ...game, health: game.health + healing, phase: 'camp' as const, enemy: null, focus: 0, event: 'heal' as const, hurt: 0, dealt: 0 };
    return { ...next, offers: roomOffers(next), message: `A warm lantern restores ${healing} health. Choose one find before you leave.` };
  }
  const info = enemies[room.kind];
  const variation = room.kind === 'warden' ? 0 : ((game.seed + game.room * 13) % 3) - 1;
  const hp = info.health + variation;
  return { ...game, phase: 'combat', enemy: { kind: room.kind, health: hp, maxHealth: hp, turn: 0 }, focus: 0, offers: [], event: 'enter', dealt: 0, hurt: 0,
    message: `${info.name} blocks the door. Your action happens first; a finishing blow prevents retaliation.` };
}
function resolve(game: Game, action: 'strike' | 'guard' | 'tonic' | 'bomb'): Game {
  if (game.phase !== 'combat' || !game.enemy) return game;
  const item = action === 'tonic' || action === 'bomb' ? game.pack.find((item) => item.kind === action) : null;
  if ((action === 'tonic' || action === 'bomb') && !item) return game;
  if (action === 'tonic' && game.health === MAX_HEALTH) return game;
  const incoming = intent(game);
  const gear = equipment(game);
  const dealt = action === 'strike' ? Math.max(0, gear.attack + game.focus - incoming.armor) : action === 'bomb' ? 11 : 0;
  const foeHealth = Math.max(0, game.enemy.health - dealt);
  const hurt = foeHealth === 0 ? 0 : Math.max(0, incoming.damage - (action === 'guard' ? gear.block : 0));
  const healing = action === 'tonic' ? Math.min(8, MAX_HEALTH - game.health) : 0;
  const health = Math.max(0, game.health + healing - hurt);
  const focus = action === 'guard' ? Math.min(4, game.focus + 2) : action === 'strike' ? 0 : game.focus;
  const enemy = { ...game.enemy, health: foeHealth, turn: game.enemy.turn + 1 };
  let next: Game = {
    ...game, enemy, health, focus, dealt, hurt, turns: game.turns + 1,
    pack: item ? game.pack.filter((packed) => packed.id !== item.id) : game.pack,
    event: action === 'tonic' ? 'heal' : action, serial: game.serial + 1,
    message: action === 'guard' ? `Guard: blocked ${Math.min(incoming.damage, gear.block)}. Focus ${focus}/4.${hurt ? ` Took ${hurt} damage.` : ''}`
      : `${action === 'tonic' ? `Restored ${healing} health.` : `Dealt ${dealt} damage.`}${hurt ? ` Took ${hurt} damage.` : ' No damage taken.'}`,
  };
  if (!health) return { ...next, phase: 'lost', event: 'loss', message: 'Your lantern went out. The route is waiting for another attempt.' };
  if (!foeHealth) {
    if (game.room === ROOM_COUNT - 1) return { ...next, phase: 'won', event: 'victory', message: 'The grove is free. Every relic in your pack is coming home with you.' };
    next = { ...next, phase: 'loot', focus: 0, event: 'victory', message: 'The chamber is clear. Choose one find, or leave them and travel light.' };
    return { ...next, offers: roomOffers(next) };
  }
  return next;
}
export function act(game: Game, action: Action): Game {
  if (action.type === 'start') return game.phase === 'ready' ? enter({ ...game, serial: game.serial + 1 }) : game;
  if (action.type === 'strike' || action.type === 'guard') return resolve(game, action.type);
  if (action.type === 'use') return resolve(game, action.kind);
  if (action.type === 'next' || action.type === 'skip') {
    if (game.phase !== 'loot' && game.phase !== 'camp') return game;
    return enter({ ...game, room: game.room + 1, serial: game.serial + 1 });
  }
  if (game.phase === 'won' || game.phase === 'lost') return game;
  if (action.type === 'discard') {
    if (!game.pack.some((item) => item.id === action.id)) return game;
    return { ...game, pack: game.pack.filter((item) => item.id !== action.id), serial: game.serial + 1, event: 'pack', message: 'Item left behind. An open square can be more useful than spare equipment.' };
  }
  if (action.type === 'move') {
    const item = game.pack.find((item) => item.id === action.id);
    if (!item || !canPlace(game.pack, item.kind, action.x, action.y, action.rotated, item.id)) return game;
    return { ...game, pack: game.pack.map((item) => item.id === action.id ? { ...item, x: action.x, y: action.y, rotated: action.rotated } : item), serial: game.serial + 1, event: 'pack', message: 'A little room to breathe. Rearranging never uses a combat turn.' };
  }
  if (action.type === 'take') {
    if ((game.phase !== 'loot' && game.phase !== 'camp') || !game.offers.includes(action.kind) || !canPlace(game.pack, action.kind, action.x, action.y, action.rotated)) return game;
    return enter({ ...game, room: game.room + 1, serial: game.serial + 1,
      pack: [...game.pack, { id: game.nextId, kind: action.kind, x: action.x, y: action.y, rotated: action.rotated }], nextId: game.nextId + 1 });
  }
  return game;
}
export function snapshot(game: Game) {
  return { seed: game.seed, phase: game.phase, room: game.room + 1, health: game.health, focus: game.focus, turns: game.turns,
    enemy: game.enemy, intent: intent(game), equipment: equipment(game), pack: game.pack, offers: game.offers };
}

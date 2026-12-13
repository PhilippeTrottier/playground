import { storageKey } from '../../src/shared/storage.ts';
import { duration, nights, open, steam, ticket, type Basket, type Result, type Shift } from './core.ts';

export interface Game {
  shift: Shift;
  history: Result[];
  best?: Result;
  mode: 'intro' | 'live' | 'pause' | 'report';
}

export const key = storageKey('steam-street', 'week-1');

export function start(seed: number): Game {
  return { shift: open(seed, 0), history: [], mode: 'intro' };
}

function count(n: number) { return Number.isInteger(n) && n >= 0 && n < 10000; }
function score(r: Result) {
  return [r.sold, r.recovered, r.tips, r.express, r.burnt, r.missed, r.lost, r.coins].every(count)
    && r.tips <= r.sold - r.recovered && r.express <= r.sold - r.recovered
    && r.lost <= 3 * r.burnt && r.coins + r.lost === r.sold * 3 - r.recovered * 2 + r.tips * 2 + r.express * 3;
}

export function readSave(raw: string | null): Game | null {
  if (!raw || raw.length > 8192) return null;
  try {
    const game = JSON.parse(raw) as Game;
    const { shift: s, history, mode } = game;
    if (!['intro', 'pause', 'report', 'live'].includes(mode) || !Array.isArray(history)
      || !count(s.day) || s.day >= nights.length || history.length !== s.day
      || !history.every(score) || !score(s) || !Number.isInteger(s.seed) || s.seed < 0 || s.seed > 0xffffffff
      || !Number.isFinite(s.time) || s.time < 0 || s.time > duration || (s.time === duration) !== (mode === 'report')
      || !count(s.next) || s.next !== s.sold + s.missed + 4) return null;
    const basket = (b: Basket | null) => b === null || (
      count(b.food) && b.food < (s.day ? 3 : 2) && Number.isFinite(b.ready)
      && b.ready >= steam[b.food]! && b.ready <= s.time + steam[b.food]!);
    if (game.best !== undefined && !score(game.best)) return null;
    if (s.refill !== null && (!count(s.refill) || s.refill >= (s.day ? 3 : 2) || s.pots.includes(null))) return null;
    if (!Array.isArray(s.pots) || s.pots.length !== 3 || !s.pots.every(basket)
      || !basket(s.plate) || (s.plate && s.plate.ready > s.time)) return null;
    if (s.plate?.retry !== undefined && typeof s.plate.retry !== 'boolean') return null;
    if (!Array.isArray(s.orders) || s.orders.length !== 4 || new Set(s.orders.map(o => o.id)).size !== 4) return null;
    for (const o of s.orders) {
      if (!count(o.id) || o.id >= s.next || !Number.isFinite(o.arrived) || o.arrived < 0 ||
        o.arrived > s.time || o.due <= s.time) return null;
      const expected = ticket(s.seed, s.day, o.id, o.arrived);
      for (const k of Object.keys(expected) as (keyof typeof expected)[]) if (o[k] !== expected[k]) return null;
    }
    if (mode === 'live') game.mode = 'pause';
    return game;
  } catch { return null; }
}

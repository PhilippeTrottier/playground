import { storageKey } from '../../src/shared/storage.ts';
import { ends, fresh, sideFor, throws } from './core.ts';
import type { Match } from './core.ts';

const key = storageKey('floe-club', 'tour-v1');
const integer = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;

export function valid(m: Match) {
  return m && integer(m.seed, 0xffffffff) && integer(m.end, ends) && integer(m.turn, m.end === ends ? 0 : throws)
    && Array.isArray(m.card) && m.card.length === m.end
    && m.card.every(a => Array.isArray(a) && a.length === 2 && a.every(n => integer(n, 5)))
    && Array.isArray(m.stones) && m.stones.length <= m.turn
    && new Set(m.stones.map(s => s.id)).size === m.stones.length
    && m.stones.every(s => integer(s.id, m.turn - 1) && sideFor({ ...m, turn: s.id }) === s.side
      && Number.isFinite(s.x) && s.x > 0 && s.x < 360 && Number.isFinite(s.y) && s.y > 0 && s.y < 440);
}

export function newTour() {
  return fresh(crypto.getRandomValues(new Uint32Array(1))[0]!);
}

export function load() {
  try {
    const data = localStorage.getItem(key);
    if (data) {
      const { match, mute } = JSON.parse(data) as { match: Match; mute: boolean };
      if (valid(match) && typeof mute === 'boolean') return { match, mute, message: '' };
      throw new Error('Invalid tour');
    }
  } catch {
    return { match: newTour(), mute: false, message: 'Couldn’t read that tour. Starting fresh.' };
  }
  return { match: newTour(), mute: false, message: '' };
}

export function save(match: Match, mute: boolean) {
  try {
    localStorage.setItem(key, JSON.stringify({ match, mute }));
    return '';
  } catch {
    return 'Save unavailable. Keep this tab open.';
  }
}

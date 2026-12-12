import { storageKey } from '../../src/shared/storage.ts';
import { advance, command, create, type Game, type Command } from './core.ts';

type Entry = [number, Command];
export type Session = {
  game: Game; log: Entry[]; elapsed: number; paused: boolean; muted: boolean;
  high: number; unsaved: boolean;
};
export const key = storageKey('bellhaven', 'session');

export function fresh(seed: number, muted = false, high = 0): Session {
  return { game: create(seed), paused: false, elapsed: 0, log: [], muted, high, unsaved: false };
}

export function move(session: Session, action: Command) {
  if (session.paused || !command(session.game, action)) return false;
  session.log.push([session.elapsed, action]);
  session.elapsed = 0;
  return true;
}

export function serialize(s: Session) {
  return JSON.stringify({ v: 1, seed: s.game.seed, elapsed: s.elapsed, log: s.log, high: s.high, muted: s.muted });
}

function duration(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 600;
}

// Rebuild from accepted commands. Saved maps and train positions never enter the renderer.
export function decode(raw: string): Session | undefined {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const { seed, elapsed, log, high, muted } = data;
    if (data['v'] !== 1 || typeof seed !== 'number' || !Number.isSafeInteger(seed) ||
        typeof muted !== 'boolean' || typeof high !== 'number' || high < 0 || !Number.isSafeInteger(high) ||
        !duration(elapsed) || !Array.isArray(log) || log.length > 50000) return;
    const s = fresh(seed, muted, high);
    for (const entry of log as unknown[]) {
      if (!Array.isArray(entry) || entry.length !== 2 || !duration(entry[0])) return;
      const cmd = entry[1] as Command;
      advance(s.game, entry[0]);
      if (!command(s.game, cmd)) return;
      s.log.push([entry[0], cmd]);
    }
    advance(s.game, elapsed);
    s.elapsed = elapsed;
    s.paused = s.game.status === 'running';
    return s;
  } catch {
    return;
  }
}

export function load() {
  const seed = Math.floor(Math.random()*1e9);
  try {
    const raw = localStorage.getItem(key);
    return (raw && decode(raw)) || fresh(seed);
  } catch {
    return { ...fresh(seed), unsaved: true };
  }
}

export function save(s: Session) {
  try {
    localStorage.setItem(key, serialize(s));
    s.unsaved = false;
  } catch {
    s.unsaved = true;
  }
}

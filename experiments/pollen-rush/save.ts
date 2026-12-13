import { storageKey } from '../../src/shared/storage.ts';
import { start, type Race, type Result } from './core.ts';
import { course, tracks } from './course.ts';

export const key = storageKey('pollen-rush', 'cup');
export interface Run {
  seed: number;
  results: Result[];
  race: Race;
  sound: boolean;
  best?: number[];
  retry?: Result;
  version: 1;
}

export function fresh(sound = true): Run {
  return { version: 1, results: [], race: start(), seed: crypto.getRandomValues(new Uint32Array(1))[0]!, sound };
}

export function stageOf(run: Run) {
  return run.results.length - (run.race.riders[0]!.finish ? 1 : 0);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000;
}

export function decode(value: string): Run | null {
  try {
    const run = JSON.parse(value) as Run;
    if (run.version !== 1 || typeof run.sound !== 'boolean' || run.seed !== (run.seed >>> 0)) return null;
    if (!Array.isArray(run.results) || run.results.length > tracks.length || !Array.isArray(run.race.riders) ||
      !finite(run.race.time) || run.race.riders.length !== 5) return null;
    if (!Array.isArray(run.race.splits) || run.race.splits.length > 4 || !run.race.splits.every(finite)) return null;
    if (run.best !== undefined && (!Array.isArray(run.best) || run.best.length !== 4 || !run.best.every(finite))) return null;
    const attempts = run.retry === undefined ? run.results : [...run.results, run.retry];
    for (const item of attempts) {
      if (item.closing !== undefined && !Number.isFinite(item.closing)) return null;
      if (!Array.isArray(item.times) || item.times.length !== 5 || !item.times.every(finite) ||
        ![item.hits, item.flights, item.pickups, item.leaves, item.hoops, item.skips].every(finite)) return null;
    }
    const stage = stageOf(run);
    if (stage < 0 || stage >= tracks.length) return null;
    const track = course(run.seed, stage);
    for (const r of run.race.riders) {
      if (r.atThreeQuarters !== undefined && !finite(r.atThreeQuarters)) return null;
      if (![r.air, r.rush, r.stun, r.speed, r.hits, r.flights, r.pickups, r.hoops, r.leaves, r.skips, r.touchdown, r.finish, r.charges].every(finite) ||
        !Number.isInteger(r.charges) || r.charges > 2 || !Number.isInteger(r.lane) || Math.abs(r.lane) > 2 ||
        !Number.isFinite(r.x) || Math.abs(r.x) > 2 || !Number.isFinite(r.d) || r.d < 0 || r.d > track.length + 1 ||
        !Number.isInteger(r.row) || r.row < 0 || r.row > track.rows.length || !Number.isInteger(r.plan) ||
        Boolean(r.finish) !== (r.d >= track.length) || r.air > 1.56 || r.speed > 38 || r.stun > 1.4 || r.rush > 1.7) return null;
    }
    return run;
  } catch { return null; }
}

export function load() {
  try {
    const value = localStorage.getItem(key);
    if (!value) return { run: fresh(), warning: '' };
    const run = decode(value);
    return run ? { run, warning: '' } : { run: fresh(), warning: 'Unreadable save. A new cup is ready.' };
  } catch { return { run: fresh(), warning: 'Storage unavailable. Progress stays in this tab.' }; }
}

export function save(run: Run) {
  try {
    localStorage.setItem(key, JSON.stringify(run));
    return true;
  } catch { return false; }
}

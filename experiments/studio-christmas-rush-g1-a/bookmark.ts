import { bargains, castList, duration, upgrades, type Game } from './core.ts';
const version = 'fox-clock/1';
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const num = (value: unknown, limit = 10000000) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
function point(v: unknown): v is Record<string, unknown> {
  return record(v) && num(v['x'], 2000) && num(v['y'], 2000);
}
function list(v: unknown, max: number, test: (i: unknown) => boolean) {
  return Array.isArray(v) && v.length <= max && v.every(test);
}
function range(v: unknown, lo: number, hi: number) {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
}
function valid(g: unknown): g is Game {
  const ids = [...Object.keys(bargains), ...Object.keys(upgrades)];
  const choice = (v: unknown) => typeof v === 'string' && ids.includes(v);
  if (!point(g) || !range(g['ticks'], 0, duration) || !range(g['seed'], 0, 4294967295) || !range(g['rng'], 0, 4294967295)) return false;
  if (!castList.some(hero => hero === g['hero'])) return false;
  if (!['id', 'hp', 'max', 'inv', 'spawn', 'volley', 'xp', 'level', 'kills', 'returns'].every(k => range(g[k], 0, 999999))) return false;
  if (!range(g['max'], 1, 80) || !range(g['hp'], 0, 80) || !num(g['facing'], 7) || !num(g['stride'])) return false;
  if (typeof g['status'] !== 'string' || !['play', 'lost', 'won'].includes(g['status']) || typeof g['demo'] !== 'boolean') return false;
  if (!list(g['choices'], 3, choice) || !list(g['history'], 100, choice)) return false;
  if (g['gift'] !== null && !point(g['gift'])) return false;
  if (!list(g['audits'], 4, a => point(a) && num(a['angle'], 8) && range(a['age'], 0, 145) && range(a['delay'], 0, 90))) return false;
  return list(g['foes'], 155, f => point(f) && typeof f['kind'] === 'string' && ['clerk', 'chief', 'stamp', 'mail'].includes(f['kind'])
    && ['hp', 'r', 'hurt', 'rush', 'angle', 'dx', 'dy'].every(k => num(f[k], 500)) && typeof f['guard'] === 'boolean' && range(f['r'], 1, 40) && typeof f['haste'] === 'boolean' && range(f['id'], 1, 999999))
    && list(g['bells'], 4000, b => point(b) && range(b['value'], 1, 999999) && typeof b['magnet'] === 'boolean')
    && list(g['stars'], 420, s => point(s) && range(s['age'], 0, 300) && num(s['angle'], 8)
      && list(s['trail'], 10, point) && list(s['hit'], 200, i => range(i, 0, 999999)));
}
export function save(game: Game, note: string) {
  return JSON.stringify({ version, note, game });
}
export function restore(data: string) {
  const input: unknown = JSON.parse(data);
  if (!record(input) || input['version'] !== version || typeof input['note'] !== 'string' || input['note'].length > 600 || !valid(input['game'])) {
    throw new Error('Cannot open bookmark');
  }
  return { game: input['game'], note: input['note'] };
}

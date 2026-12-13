import { create, end, type Game, type Scene } from './core.ts'

export const scenes: Scene[] = ['Opening', 'Sealed present', 'Tax parade', 'Gift rush', 'Last chime']
const edition = 'nettle-ice-2'
const fail = () => { throw new Error('Choose a bookmark saved by this version of The Ribbon Run.') }

export function writeBookmark(game: Game, note: string) {
  return JSON.stringify({ edition, note: note.slice(0, 280), game })
}

function integer(value: unknown, high: number) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= high
}

function shape(data: unknown, sample: object) {
  if (typeof data !== 'object' || !data || Array.isArray(data)) return false
  return Object.entries(sample).every(([key, value]) => {
    const actual = (data as Record<string, unknown>)[key]
    if (Array.isArray(value)) return Array.isArray(actual)
    if (typeof value === 'number') return typeof actual === 'number' && Number.isFinite(actual) && Math.abs(actual) < 1e10
    return typeof value === typeof actual
  })
}

export function readBookmark(text: string) {
  if (text.length > 1_000_000) return fail()
  const data = JSON.parse(text) as { edition: string; note: string; game: Game } | null
  if (!data || data.edition !== edition || typeof data.note !== 'string' || data.note.length > 280) return fail()
  const g = data.game
  const point = {x: 0, y: 0}
  if (!shape(g, create(0)) || !scenes.includes(g.scene) || !integer(g.tick, end) ||
    !shape(g.present, { ...point, life: 0 }) || !integer(g.health, 8) || !integer(g.max, 8) || g.max < 3 || g.health > g.max ||
    !integer(g.seed, 4294967295) || !integer(g.level, 1600) || g.required <= 0 ||
    !['playing', 'won', 'lost'].includes(g.status) || (g.status === 'lost') !== (g.health === 0) ||
    (g.status === 'won') !== (g.tick === end) || !integer(g.carol, 1_000_000) ||
    !integer(g.present.life, 1320) || !integer(g.invincible, 1_000_000) ||
    !g.ribbon.length || g.ribbon.length > 266 || g.tied.length > 266 ||
    g.bells.length > 512 || g.drops.length > 2048 || g.flashes.length > 2048 ||
    !g.ribbon.every(p => shape(p, point)) || !g.tied.every(p => shape(p, point)) ||
    !g.bells.every(b => shape(b, { ...point, vx: 0, vy: 0, age: 0, hits: [] }) && b.hits.every(n => integer(n, 999999))) ||
    !g.drops.every(d => shape(d, { ...point, gift: true, age: 0, attracted: true })) ||
    !g.flashes.every(f => shape(f, { ...point, kind: '', age: 0, label: '' }) && f.label.length < 80) ||
    !g.agents.every(a => shape(a, { ...point, vx: 0, vy: 0, hit: 0, role: '', life: 0, id: 1, boosted: true, step: 0 }) &&
      ['clerk', 'boss', 'runner'].includes(a.role)) ||
    g.agents.length > 160 || g.choices.length > 3 || !g.choices.every(n => integer(n, 13)) ||
    g.build.length !== 14 || !g.build.every((n, i) => integer(n, [4,2,3,4,3,4,1,1,1,1,1,1600,1600,1600][i]!)) ||
    g.max !== 5 + g.build[2]! - 2 * g.build[8]! ||
    g.choices.some(n => g.sealed !== (n >= 6 && n <= 10) || (g.sealed && g.build[n]))) return fail()
  g.cues = []
  return { game: g, note: data.note }
}

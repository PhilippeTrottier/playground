import { describe, expect, it } from 'vitest'
import { readBookmark, writeBookmark } from './bookmark.ts'
import { create, step, choose, end, hz, type Game } from './core.ts'

function skate(g: Game, x: number, y: number, frames: number) {
  for (let i = 0; i < frames; i++) step(g, x, y)
}

function clearRink() {
  const g = create(442)
  g.agents = []
  g.drops = []
  g.spawn = 999
  return g
}

function closeSquare(g: Game) {
  skate(g, 1, 0, 46)
  skate(g, 0, 1, 46)
  skate(g, -1, 0, 46)
  skate(g, 0, -1, 46)
}

describe('the ribbon run', () => {
  it('uses analog magnitude and remembers the last bearing at a stop', () => {
    const half = clearRink()
    const fast = clearRink()
    skate(half, 0, -.5, 12)
    skate(fast, 0, -1, 12)
    expect(half.y * 2).toBeCloseTo(fast.y)
    skate(half, 0, 0, 20)
    expect(half.bells).toHaveLength(2)
    expect(half.bells.at(-1)?.vy).toBeLessThan(0)
  })

  it('makes a real crossing necessary and pulls enclosed stars home', () => {
    const g = clearRink()
    skate(g, 1, 0, 52)
    skate(g, -1, 0, 52)
    expect(g.tied).toHaveLength(0)
    const square = clearRink()
    square.drops.push({x: 74, y: 72, attracted:false, age: 0, gift:false})
    closeSquare(square)
    expect(square.tied.length).toBeGreaterThan(10)
    expect(square.drops[0]?.attracted).toBe(true)
    skate(square, 0, 0, 20)
    expect(square.xp).toBe(1)
  })

  it('converts a group, restores a heart on the eighth wrap and starts a carol', () => {
    const g = clearRink()
    g.health = 2
    g.wrapped = 7
    skate(g, 1, 0, 46)
    skate(g, 0, 1, 46)
    skate(g, -1, 0, 46)
    g.agents = create(25).agents.slice(0,2)
    Object.assign(g.agents[0]!, {x: 77,y: 76})
    Object.assign(g.agents[1]!, {x: 117,y: 64})
    skate(g, 0, -1, 46)
    expect(g.wrapped).toBe(9)
    expect(g.health).toBe(3)
    expect(g.record).toBe(2)
    expect(g.carol).toBeGreaterThan(6*hz)
    expect(g.drops.every(d => d.gift)).toBe(true)
  })

  it('offers three mandatory tradeoffs when wrapping a sealed present', () => {
    const g = clearRink()
    g.present = {x: 80, y: 70, life: 190}
    closeSquare(g)
    expect(g.sealed).toBe(true)
    expect(new Set(g.choices).size).toBe(3)
    expect(g.choices.every(i => i >= 6 && i <= 10)).toBe(true)
    const frozen = structuredClone(g)
    choose(g, 0)
    step(g, 1, 0)
    expect(g).toEqual(frozen)
    const pick = g.choices[0]!
    choose(g, pick)
    expect(g.level).toBe(1)
    expect(g.build[pick]).toBe(1)
    expect(g.sealed).toBe(false)
  })

  it('separates a clerk from a heavier boss and boosts its speed', () => {
    const g = clearRink()
    g.agents = create(25).agents.slice(0,2)
    const [clerk, boss] = g.agents
    Object.assign(clerk!, {x: -120, y: 0})
    Object.assign(boss!, {x: -126, y: 0, role: 'boss'})
    step(g, 0, 0)
    expect(clerk?.boosted).toBe(true)
    expect(clerk!.x - boss!.x).toBeGreaterThan(10)
  })

  it('reproduces upgrades and restores a bookmarked run at a decision', () => {
    const a = create(788,'Gift rush')
    const b = create(788,'Gift rush')
    skate(a, 1, 0, 55)
    skate(b, 1, 0, 55)
    expect(a).toEqual(b)
    expect(a.choices.length).toBe(3)
    const copy = readBookmark(writeBookmark(a, 'North of the parcel'))
    expect(copy.note).toBe('North of the parcel')
    for (const g of [a,copy.game]) {
      choose(g, g.choices[0]!)
      skate(g, 0, -1, 69)
    }
    expect(a).toEqual(copy.game)
  })

  it('rejects a different edition and malformed game state', () => {
    expect(() => readBookmark('{}')).toThrow()
    const g = create(7)
    g.health = 0
    expect(() => readBookmark(writeBookmark(g, ''))).toThrow()
    g.health = 1
    g.agents[0]!.vy = Infinity
    expect(() => readBookmark(writeBookmark(g, ''))).toThrow()
  })

  it('ends immediately on the final heart', () => {
    const g = create(17)
    g.health = 1
    Object.assign(g.agents[0]!, {x: -2, y: 1})
    step(g, 1, 0)
    expect(g.status).toBe('lost')
    expect(g.cues).toContain('lost')
    skate(g, -1, 0, 60)
    expect(g.tick).toBe(1)
  })

  it('dispels every collector on the last active tick without requiring a kill', () => {
    const g = create(117, 'Last chime')
    g.invincible = 16 * hz
    g.required = 100000
    skate(g, 0, 0, 15 * hz - 1)
    expect(g.status).toBe('playing')
    expect(g.agents.length).toBeGreaterThan(0)
    step(g, 0, 0)
    expect(g.status).toBe('won')
    expect(g.tick).toBe(end)
    expect(g.agents).toHaveLength(0)
    expect(g.cues).toContain('won')
  })
})

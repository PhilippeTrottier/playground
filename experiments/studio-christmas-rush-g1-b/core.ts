export type Point = { x: number; y: number }
type Class = 'clerk' | 'boss' | 'runner'
export type Agent = Point & { role: Class; life: number; boosted: boolean; step: number; hit: number; id: number; vx: number; vy: number }
type Bell = Point & { vx: number; vy: number; age: number; hits: number[] }
type Drop = Point & { gift: boolean; age: number; attracted: boolean }
export type Cue = 'knot' | 'wrap' | 'hit' | 'fire' | 'hurt' | 'collect' | 'level' | 'won' | 'lost' | 'step' | 'choice' | 'carol' | 'present'
export type Flash = Point & { kind: Cue; age: number; label: string }
export const arena = { x: 514, y: 235 }
export const hz = 60
export const end = hz * 900
export const names = ['Velvet spool', 'Sleigh choir', 'Holly tea', 'Seven-league boots', 'Star anise', 'Double bow',
  'Clerk amnesty', 'Winter silk', 'Rush delivery', 'Golden ticket', 'Quiet night',
  'Choir practice', 'Marzipan', 'Thick ice'] as const
export const descriptions = [
  'Extend your ribbon by a quarter of its starting length.',
  'Send two extra bells out in a fan with every volley.',
  'Heal two hearts and add one to your limit.',
  'Run faster and ring your bells more often.',
  'Draw in stars and parcels from farther away.',
  'Every successful loop casts bells in all directions.',
  'One bell clears a clerk. Flying notices take two hits.',
  'A much longer ribbon. Bells fire 30% less often.',
  'Add two bells per volley. Give up two heart slots.',
  'Stars count double. Clerks move 20% faster.',
  'Wrapping gives a long shield. Your bells can only hit one target.',
  'Trigger a bonus carol for 20 seconds.',
  'Recover three hearts.',
  'Stay protected from contact for 12 seconds.'
]
export type Scene = 'Opening' | 'Sealed present' | 'Tax parade' | 'Gift rush' | 'Last chime'
export type Game = ReturnType<typeof create>

function roll(g: { random: number }) {
  g.random = (Math.imul(g.random, 1664525) + 1013904223) >>> 0
  return g.random / 4294967296
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const bound = (x: number, max: number) => Math.min(max, Math.max(-max, x))
function hire(g: Game, role: Class, x: number, y: number) {
  g.agents.push({
    id: ++g.nextId, role, x, y, life: role === 'boss' ? 5 : role === 'runner' ? (g.build[6] ? 2 : 1) : (g.build[6] ? 1 : 2),
    boosted: false, step: roll(g) * 7, hit: 0, vx: 0, vy: 0
  })
}

export function create(seed: number, scene: Scene = 'Opening') {
  const g = {
    scene, seed, random: seed >>> 0, tick: 0, health: 5, max: 5, x: 0, y: 0, dx: 1, dy: 0, face: 1,
    invincible: 0, pace: 0, moving: false, nextId: 0, cooldown: 0, spawn: 110,
    xp: 0, level: 1, required: 5, wrapped: 0, cleared: 0, record: 0,
    choices: [] as number[], build: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    carol: 0, present: { x: 0, y: 0, life: 0 }, sealed: false,
    agents: [] as Agent[], bells: [] as Bell[], drops: [] as Drop[],
    ribbon: [{ x: 0, y: 0 }], tied: [] as Point[], flashes: [] as Flash[], cues: [] as Cue[],
    status: 'playing' as 'playing' | 'won' | 'lost'
  }
  if (scene === 'Opening') {
    for (const [x, y] of [[135, 0], [270, -103], [315, 84], [-210, -133], [-166, 68], [-263, 110], [440, 140], [-420, -48]] as const)
      hire(g, 'clerk', x, y)
    for (const [x, y] of [[72, 4], [104, 2], [-70, 28], [-118, 14], [-140, -42]] as const)
      g.drops.push({ x, y, gift: false, attracted: false, age: 0 })
  } else {
    const parade = scene === 'Tax parade'
    g.tick = scene === 'Last chime' ? end - 15 * hz : (parade ? 180 : 570) * hz
    g.build.splice(0, 6, ...(parade ? [1, 0, 0, 0, 0, 1] : [1, 2, 1, 1, 1, 1]))
    g.level = 1 + g.build.reduce((a, b) => a + b)
    g.max = g.health = 5 + g.build[2]!
    g.required = cost(g.level)
    for (let i = 0; i < (scene === 'Sealed present' ? 12 : parade ? 24 : 56); i++) {
      const a = roll(g) * Math.PI * 2, r = .51 + .56 * roll(g)
      hire(g, i % 8 === 0 ? 'boss' : i % 3 === 0 ? 'runner' : 'clerk', Math.cos(a) * 470 * r, Math.sin(a) * 235 * r)
    }
    if (scene === 'Sealed present') delivery(g, 175, 0)
    if (scene === 'Gift rush') g.xp = g.required - 2
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6
      g.drops.push({ x: Math.cos(a) * 170, y: Math.sin(a) * 145, gift: i % 3 === 0, attracted: false, age: 0 })
    }
  }
  return g
}

function flash(g: Game, kind: Cue, p: Point, label = '') {
  g.flashes.push({ x: p.x, y: p.y, age: 0, kind, label })
  g.cues.push(kind)
}

function retire(g: Game, a: Agent, gift: boolean) {
  a.life = 0
  g.cleared++
  if (gift && ++g.wrapped % 8 === 0) {
    g.health = Math.min(g.max, g.health + 1)
    g.carol = 7 * hz
    g.cues.push('carol')
  }
  g.drops.push({ x: a.x, y: a.y, gift: gift || a.role === 'boss', age: 0, attracted: gift })
}

function fire(g: Game, angle: number) {
  g.bells.push({ x: g.x, y: g.y, vx: Math.cos(angle) * 6.8, vy: Math.sin(angle) * 6.8, age: 0, hits: [] })
}

// Even-odd crossing works for concave loops, including ones pressed against a snowbank.
export function encloses(loop: Point[], p: Point) {
  let inside = false, last = loop.at(-1)!
  for (const next of loop) {
    if ((last.y > p.y) !== (next.y > p.y) && p.x < (next.x - last.x) * (p.y - last.y) / (next.y - last.y) + last.x)
      inside = !inside
    last = next
  }
  return inside
}

// Sample by distance so a stationary player can hold a loop open.
// A narrow catch radius bridges gaps between samples. A minimum area rejects U-turns.
function thread(g: Game) {
  if (distance(g.ribbon.at(-1)!, g) < 7) return
  const point = { x: g.x, y: g.y }
  g.ribbon.push(point)
  if (g.ribbon.length > 100 + 25 * g.build[0]! + 65 * g.build[7]!) g.ribbon.shift()
  for (let i = g.ribbon.length - 10; i >= 0; i--) {
    if (distance(g.ribbon[i]!, g) > 12) continue
    const loop = g.ribbon.slice(i)
    let area = 0, previous = point
    for (const p of loop) {
      area += previous.x * p.y - previous.y * p.x
      previous = p
    }
    if (Math.abs(area) < 850) continue
    g.tied = loop
    g.ribbon = [point]
    let count = 0
    const special = g.present.life > 0 && encloses(loop, g.present)
    if (special) {
      g.sealed = true
      g.present.life = 0
      reward(g)
    }
    for (const a of g.agents) if (encloses(loop, a)) {
      retire(g, a, true)
      count++
    }
    for (const d of g.drops) if (encloses(loop, d)) d.attracted = true
    g.record = Math.max(count, g.record)
    const label = special ? 'Unsealed!' : g.cues.includes('carol') ? 'Grand carol!' : count ? count + ' wrapped!' : 'Empty loop'
    flash(g, count || special ? 'wrap' : 'knot', point, label)
    if (count) {
      const n = 10 * g.build[5]!
      for (let j = 0; j < n; j++) fire(g, j * Math.PI * 2 / n)
      g.invincible = Math.max(g.invincible, g.build[10] ? 120 : 34)
    }
    return
  }
}

function delivery(g: Game, x: number, y: number) {
  g.present = { x, y, life: 22 * hz }
  for (let side = -1; side <= 1; side += 2) {
    hire(g, 'boss', x + 51 * side, y)
    hire(g, 'clerk', x, y + 45 * side)
  }
  flash(g, 'present', g.present, 'Circle me!')
}

function crowd(g: Game) {
  if (g.present.life > 0) g.present.life--
  if (!g.sealed && g.tick % (80 * hz) === 38 * hz && g.build.slice(6, 11).reduce((a, b) => a + b) < 2) {
    delivery(g, g.x < 0 ? 275 : -275, roll(g) < .5 ? -105 : 105)
  }
  const stage = g.tick / end
  if (--g.spawn <= 0) {
    const wave = Math.floor(g.tick / (hz * 30)) % 3
    g.spawn = Math.floor(67 / (1 + stage * 3)) + Math.floor(roll(g) * 10)
    const n = 1 + Math.floor(stage * 4) + (wave === 1 ? 1 : 0)
    for (let i = 0; i < n && g.agents.length < 110; i++) {
      const vertical = roll(g) < .55, side = roll(g) < .5 ? 1 : -1
      const x = vertical ? roll(g) * 960 - 480 : side * 560
      const y = vertical ? side * 280 : roll(g) * 410 - 205
      if (distance(g, { x, y }) < 160) continue
      const r = roll(g)
      hire(g, g.tick > hz * 20 && r < .11 ? 'boss' : g.tick > hz * 10 && r > .81 - wave * .07 ? 'runner' : 'clerk', x, y)
    }
  }
  for (const a of g.agents) a.boosted = false
  for (let i = 0; i < g.agents.length; i++) {
    const a = g.agents[i]!
    for (let j = i + 1; j < g.agents.length; j++) {
      const b = g.agents[j]!, dx = a.x - b.x, dy = a.y - b.y
      if (Math.abs(dx) > 93 || Math.abs(dy) > 93) continue
      const d = Math.sqrt(dx * dx + dy * dy) || .01
      if (d < 93) {
        if (a.role === 'boss') b.boosted = true
        if (b.role === 'boss') a.boosted = true
      }
      const space = a.role === 'boss' || b.role === 'boss' ? 36 : 27
      if (d >= space) continue
      const k = (space - d) * .21 / d, u = a.role === 'boss' ? .22 : 1, v = b.role === 'boss' ? .22 : 1
      a.x += dx * k * u
      a.y += dy * k * u
      b.x -= dx * k * v
      b.y -= dy * k * v
    }
  }
  for (const a of g.agents) {
    const speed = (a.role === 'runner' ? 1.64 : a.role === 'boss' ? .67 : g.build[9] ? 1.03 : .86) * (.82 + stage * .49) * (a.boosted ? 1.62 : 1)
    const d = distance(g, a) || 1
    a.x += speed * (g.x - a.x) / d + a.vx
    a.y += speed * (g.y - a.y) / d + a.vy
    a.vx *= .82; a.vy *= .82
    a.step += speed * .14
    if (a.hit) a.hit--
    if (d < (a.role === 'boss' ? 32 : 24) && !g.invincible) {
      g.health--
      g.invincible = 90
      a.vx = (a.x - g.x) * .67; a.vy = (a.y - g.y) * .67
      flash(g, 'hurt', g, '−1')
      if (!g.health) {
        g.status = 'lost'
        g.cues.push('lost')
        return
      }
    }
  }
}

function cost(level: number) {
  return Math.floor(5 + 5 * (level - 1) + .55 * (level - 1) ** 2)
}

function reward(g: Game) {
  const available = g.sealed ? [6, 7, 8, 9, 10].filter(i => !g.build[i]) :
    [0, 1, 2, 3, 4, 5].filter(i => g.build[i]! < [4, 2, 3, 4, 3, 4][i]!)
  if (available.length < 3) available.push(11, 12, 13)
  while (g.choices.length < 3 && available.length) {
    const index = Math.floor(roll(g) * available.length)
    g.choices.push(available.splice(index, 1)[0]!)
  }
  g.cues.push('level')
}

export function choose(g: Game, index: number) {
  if (g.status !== 'playing' || !g.choices.includes(index)) return
  if (!g.sealed) {
    g.xp -= g.required
    g.required = cost(++g.level)
  }
  g.sealed = false
  g.build[index] = g.build[index]! + 1
  if (index === 2) {
    g.max++
    g.health = Math.min(g.max, g.health + 2)
  }
  if (index === 6) {
    for (const a of g.agents) {
      if (a.role === 'clerk') a.life = 1
      if (a.role === 'runner') a.life = 2
    }
  }
  if (index === 8) {
    g.max -= 2
    g.health = Math.min(g.max, g.health)
  }
  if (index === 11) g.carol += 20 * hz
  if (index === 12) g.health = Math.min(g.max, g.health + 3)
  if (index === 13) g.invincible += 12 * hz
  g.choices = []
  g.cues = ['choice']
  if (!g.choices.length && g.xp >= g.required) reward(g)
}

export function step(g: Game, x: number, y: number) {
  if (g.status !== 'playing' || g.choices.length) return
  g.cues = []
  if (++g.tick >= end) {
    g.status = 'won'
    g.agents = []
    g.flashes = []
    g.bells = []
    g.present.life = 0
    g.cues.push('won')
    return
  }
  if (g.invincible) g.invincible--
  if (g.carol) g.carol--
  g.flashes = g.flashes.filter(f => ++f.age < 42)
  const length = Math.hypot(x, y)
  g.moving = length > .12
  if (g.moving) {
    g.dx = x / length
    g.dy = y / length
    if (Math.abs(x) > .1) g.face = Math.sign(x)
    const speed = (3.12 + .21 * g.build[3]!) * Math.min(1, length)
    g.x = bound(g.x + g.dx * speed, arena.x)
    g.y = bound(g.y + g.dy * speed, arena.y)
    g.pace += speed
    if (g.pace >= 37) { g.pace -= 37; flash(g, 'step', g) }
    thread(g)
  }
  if (--g.cooldown <= 0) {
    const fan = g.build[1]! + g.build[8]! + Number(g.carol > 0)
    for (let i = -fan; i <= fan; i++) fire(g, Math.atan2(g.dy, g.dx) + .24 * i)
    flash(g, 'fire', g)
    g.cooldown = Math.round((26 - 1.5 * g.build[3]!) * (g.build[7] ? 1.43 : 1))
  }
  g.bells = g.bells.filter(b => {
    b.x += b.vx; b.y += b.vy
    for (const a of g.agents) {
      if (!a.life || distance(b, a) > (a.role === 'boss' ? 29 : 23) || b.hits.includes(a.id)) continue
      b.hits.push(a.id)
      a.hit = 8
      a.vx = b.vx * .42
      a.vy = b.vy * .42
      flash(g, 'hit', a)
      if (--a.life === 0) retire(g, a, false)
      if (b.hits.length >= (g.build[10] ? 1 : 2)) return false
    }
    return ++b.age < 94 && Math.abs(b.x) < 579 && Math.abs(b.y) < 290
  })
  g.agents = g.agents.filter(a => a.life)
  crowd(g)
  if (!g.health) return
  g.drops = g.drops.filter(d => {
    const dist = distance(d, g)
    d.age++
    if (dist < 65 + g.build[4]! * 52) d.attracted = true
    if (dist < 19) {
      g.xp += d.gift || g.build[9] ? 2 : 1
      flash(g, 'collect', d)
      return false
    }
    if (d.attracted) {
      d.x += 8 * (g.x - d.x) / dist
      d.y += 8 * (g.y - d.y) / dist
    }
    return d.age < 60 * 28
  })
  if (!g.choices.length && g.xp >= g.required) reward(g)
}

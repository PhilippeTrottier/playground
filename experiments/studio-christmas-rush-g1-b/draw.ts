import { type Game, type Point, type Agent, type Cue } from './core.ts'
import coverSrc from './assets/cover.webp'
import rinkSrc from './assets/rink.webp'
import atlasSrc from './assets/sprites.webp'

export const artwork = [coverSrc, rinkSrc, atlasSrc]
export type Images = HTMLImageElement[]
type Pen = CanvasRenderingContext2D
export type Ripple = Point & { time: number }
type Weather = { reduced: boolean; now: number; start: boolean; ripples: Ripple[] }
const tau = Math.PI * 2
const ink = '#242139'
const gold = '#ffcc55'
const ivory = '#fff7df'
const scarlet = '#c6162b'

function circle(c: Pen, x: number, y: number, r: number, colour: string, h = r) {
  c.fillStyle = colour
  c.beginPath()
  c.ellipse(x, y, r, h, 0, 0, tau)
  c.fill()
}

function glint(c: Pen, x: number, y: number, r: number, colour = ivory) {
  c.fillStyle = colour
  c.beginPath()
  c.moveTo(x - r, y)
  c.lineTo(x - .18 * r, y - .21 * r)
  c.lineTo(x, y - r * 1.26)
  c.lineTo(x + .19 * r, y - .21 * r)
  c.lineTo(x + r, y)
  c.lineTo(x + .2 * r, y + .19 * r)
  c.lineTo(x, y + r * 1.26)
  c.lineTo(x - .23 * r, y + .2 * r)
  c.fill()
}

function line(c: Pen, colour: string, width: number) {
  c.strokeStyle = colour
  c.lineWidth = width
  c.stroke()
}

function icon(c: Pen, atlas: HTMLImageElement, x: number, y: number, image: number, size: number) {
  c.drawImage(atlas, image * 128, 1024, 128, 128, x - size / 2, y - size / 2, size, size)
}

function actor(c: Pen, atlas: HTMLImageElement, row: number, frame: number, size: number, face: number, tilt: number) {
  c.scale(face, 1)
  c.rotate(tilt * face)
  c.drawImage(atlas, Math.floor(frame) % 8 * 256, row * 256, 256, 256,
    -size * (row === 0 ? .592 : .5), -size * .648, size, size)
}

function official(c: Pen, atlas: HTMLImageElement, a: Agent, g: Game, reduced: boolean) {
  const boss = a.role === 'boss'
  const flying = a.role === 'runner'
  const r = boss ? 73 : flying ? 46 : 51
  const frame = reduced ? 0 : a.step
  c.save()
  c.translate(a.x, a.y)
  circle(c, 1, 10, r * .32, '#24445e50', r * .105)
  if (a.boosted) {
    const angle = Math.atan2(a.y - g.y, a.x - g.x)
    c.save()
    c.rotate(angle)
    for (let i = -1; i <= 1; i++) {
      c.beginPath()
      c.moveTo(3, i * 9 - 4)
      c.lineTo(32 + Math.cos(frame + i) * 8 - Math.abs(i) * 8, i * 10 - 4)
      line(c, '#11748cba', 3.3)
      line(c, '#c6fded', 1.5)
    }
    c.restore()
  }
  c.translate(0, flying ? -5 : 0)
  actor(c, atlas, boss ? 2 : flying ? 3 : 1, frame * 1.28, r,
    a.x > g.x ? -1 : 1, Math.sin(frame) * .07 + a.hit * .022)
  c.restore()
}

function nettle(c: Pen, atlas: HTMLImageElement, g: Game, reduced: boolean) {
  c.save()
  c.translate(g.x, g.y)
  circle(c, 0, 13, 25, '#27425d63', 7.3)
  if (g.carol) {
    for(let i = 0; i < 7; i++){
      const a = tau * i / 7 + (reduced ? 0 : g.tick * .055)
      glint(c, Math.cos(a) * 34, Math.sin(a) * 25 - 7, 6, gold)
    }
  }
  if (g.invincible) {
    c.beginPath()
    c.arc(0, -8, 35, 0, tau)
    line(c, '#23314970', 5.5)
    line(c, '#fffed4', 3.5)
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4 + (reduced ? 0 : g.tick * .095)
      glint(c, Math.cos(a) * 35, Math.sin(a) * 35 - 8, 5.5, gold)
    }
  }
  c.save()
  c.rotate(Math.atan2(g.dy, g.dx))
  c.beginPath()
  c.moveTo(35, -6)
  c.lineTo(45, 0)
  c.lineTo(35, 6)
  line(c, '#702333', 6)
  line(c, ivory, 3)
  c.restore()
  const frame = g.moving && !reduced ? g.pace * 8 / 37 : 0
  const bob = reduced || g.moving ? 0 : Math.sin(g.tick * .12) * 1.4
  c.translate(0, bob)
  actor(c, atlas, 0, frame, 75, g.face, g.dx * (g.moving ? .13 : 0))
  c.restore()
}

function trace(c: Pen, path: Point[]) {
  c.beginPath()
  for (const p of path) c.lineTo(p.x, p.y)
}

function ribbon(c: Pen, g: Game) {
  if (g.ribbon.length > 1) {
    trace(c, g.ribbon)
    c.lineTo(g.x, g.y)
    line(c, '#762333', 9)
    line(c, '#eb2431', 6.3)
    c.setLineDash([8, 6])
    line(c, '#ffd571', 1.7)
    c.setLineDash([])
    const tail = g.ribbon[0]!
    circle(c, tail.x, tail.y, 8.4, '#6b2834')
    circle(c, tail.x, tail.y, 6.5, '#f22c32')
    glint(c, tail.x, tail.y, 5, '#fff6a3')
  }
  const tied = g.flashes.findLast(f => f.kind === 'wrap' || f.kind === 'knot')
  if (tied) {
    c.save()
    c.globalAlpha = 1 - tied.age / 42
    trace(c, g.tied)
    c.closePath()
    c.fillStyle = tied.kind === 'wrap' ? '#fff2ac96' : '#d93c451f'
    c.fill()
    line(c, tied.kind === 'wrap' ? '#df9724' : '#bf253d', 6)
    line(c, ivory, 2)
    for (let i = 1; i < g.tied.length; i += 3) {
      const p = g.tied[i]!
      glint(c, p.x, p.y - tied.age * .3, 6, ivory)
    }
    c.restore()
  }
}

function world(c: Pen, atlas: HTMLImageElement, g: Game, reduced: boolean) {
  ribbon(c, g)
  for (const a of g.agents) {
    if (a.role !== 'boss') continue
    c.beginPath()
    c.arc(a.x, a.y, 93, 0, tau)
    c.fillStyle = '#21679414'
    c.fill()
    c.setLineDash([7, 9])
    line(c, '#244e7975', 1.6)
    c.setLineDash([])
  }
  for (const f of g.flashes) {
    if (f.kind === 'step') {
      c.globalAlpha = 1 - f.age / 42
      circle(c, f.x + 5, f.y + 5, 5, ivory, 2.5)
      circle(c, f.x - 4, f.y + 9, 3.2, ivory, 2.4)
    }
  }
  c.globalAlpha = 1
  for (const d of g.drops) {
    const t = reduced ? 0 : Math.sin(d.age * .09 + d.x)
    const size = d.gift ? 31 : 23
    circle(c, d.x, d.y + 5, 9, '#42546a3d', 3.1)
    icon(c, atlas, d.x, d.y - 2 * t, d.gift ? 2 : 1, size * Math.min(1, .45 + .13 * d.age))
    if (t > .4) glint(c, d.x + 7, d.y - 8, 4 * t, ivory)
  }
  for (const a of [...g.agents].sort((a, b) => a.y - b.y)) official(c, atlas, a, g, reduced)
  for (const b of g.bells) {
    for (let i = 1; i < 5; i++) {
      circle(c, b.x - b.vx * i * .74, b.y - b.vy * i * .74, 5 - i, i < 3 ? '#fff0b4df' : '#f7b427bf')
    }
    c.save()
    c.translate(b.x, b.y)
    c.rotate(reduced ? 0 : b.age * .21)
    icon(c, atlas, 0, 0, 0, 22)
    c.restore()
  }
  if (g.present.life) {
    const p = g.present
    circle(c,p.x,p.y,35,'#67322590',16)
    circle(c,p.x,p.y,31,'#ffa6108b',14)
    const bob = reduced ? 0 : 4 * Math.sin(g.tick * .08)
    icon(c,atlas,p.x,p.y - 22 + bob,2,67)
    c.font = 'bold 18px Georgia, serif'
    c.fillStyle = ink
    c.textAlign = 'center'
    const message = 'Wrap · ' + Math.ceil(p.life / 60) + 's'
    c.strokeStyle = ivory
    c.lineWidth = 4
    c.strokeText(message,p.x,p.y+16)
    c.fillText(message,p.x,p.y+16)
  }
  nettle(c, atlas, g, reduced)
  for (const f of g.flashes) {
    if (f.kind === 'step' || f.kind === 'fire') continue
    const t = f.age / 42
    c.globalAlpha = Math.min(1, 2 - t * 2)
    if (t < .52) burst(c, f.kind, f.x, f.y, t, reduced)
    if (f.label) {
      c.font = 'bold 19px Georgia,serif'
      c.textAlign = 'center'
      c.lineWidth = 4
      c.strokeStyle = ivory
      c.fillStyle = f.kind === 'wrap' ? '#0a4e42' : '#871531'
      const px = Math.min(490, Math.max(-490, f.x))
      let py = f.y < -175 ? f.y + 54 : f.y - 60 - t * 24
      if (Math.abs(px - g.x) < 90 && Math.abs(py - g.y) < 49) {
        py = g.y > -175 ? g.y - 58 : g.y + 50
      }
      c.strokeText(f.label, px, py)
      c.fillText(f.label, px, py)
    }
    c.globalAlpha = 1
  }
}

function burst(c: Pen, kind: Cue, x: number, y: number, t: number, reduced: boolean) {
  for (let i = 0; i < (reduced ? 3 : 8); i++) {
    const angle = i * 2.38
    const r = (reduced ? 19 : 6 + Math.sqrt(t) * 52) * (i % 2 ? 1 : .77)
    glint(c, x + Math.cos(angle) * r, y + Math.sin(angle) * r - 8, (1 - t * 1.85) * 7,
      i % 2 ? ivory : kind === 'hurt' ? scarlet : gold)
  }
}

export function render(c: Pen, images: Images, g: Game, weather: Weather) {
  const {now, start, reduced, ripples} = weather
  const {width, height} = c.canvas
  const scale = Math.min(width / 1140, height / 650)
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = '#102638'
  c.fillRect(0, 0, width, height)
  c.setTransform(scale, 0, 0, scale, width / 2, height / 2 + (start ? 0 : scale * 18))
  c.lineCap = c.lineJoin = 'round'
  const image = images[start ? 0 : 1]!
  const half = image.naturalWidth / 3
  c.drawImage(image, -half, -490, half * 2, 980)
  if (!start) world(c, images[2]!, g, reduced)
  const party = g.status === 'won'
  const time = reduced ? 0 : now / 1000
  const count = party ? 340 : 130
  for (let i = 0; i < count; i++) {
    const x = (i * 491.17 % 1640) - 820 + 27 * Math.sin(time * .55 + i)
    const y = ((i * 223.14 + time * (party ? 129 : 22 + i % 31)) % 980) - 490
    if (party) glint(c, x, y, 2 + i % 5, [scarlet, gold, ivory, '#176a4e'][i % 4])
    else circle(c, x, y, .6 + i % 4 * .47, '#fffcf2ca')
  }
  for (const ping of ripples) {
    const t = (now - ping.time) / 540
    if (t >= 1 || t < 0) continue
    const x = (ping.x - .5) * width / scale
    const y = (ping.y - .5) * height / scale - (start ? 0 : 18)
    c.globalAlpha = 1 - t
    c.beginPath()
    c.arc(x, y, 6 + 24 * t, 0, tau)
    line(c, ink, 3)
    line(c, ivory, 2)
    burst(c, 'hit', x, y, t * .49, reduced)
    c.globalAlpha = 1
  }
}

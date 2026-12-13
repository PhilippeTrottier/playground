import { choose, create, end, hz, step, type Scene } from './core.ts'
import { artwork, render, type Ripple } from './draw.ts'
import { Music } from './music.ts'
import { readBookmark, writeBookmark } from './bookmark.ts'
import { storageKey } from '../../src/shared/storage.ts'
import meta from './meta.json'

type Panel = 'start' | 'live' | 'pause' | 'playtest' | 'bookmark' | 'upgrade' | 'result'
const key = storageKey(meta.slug, 'sound')
const directions = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

export function clock(ticks: number) {
  const seconds = Math.ceil(ticks / hz)
  return Math.floor(seconds / 60) + ':' + (seconds % 60).toString().padStart(2, '0')
}

export function readSeed(query: string) {
  const seed = new URLSearchParams(query).get('seed')
  return seed && /^\d{1,10}$/.test(seed) && Number(seed) <= 4294967295
    ? Number(seed) : crypto.getRandomValues(new Uint32Array(1))[0]!
}

function pad() {
  let device: Gamepad | undefined
  try {
    device = navigator.getGamepads?.().find((p): p is Gamepad => Boolean(p?.connected))
  } catch {
    // Keyboard remains available if the browser restricts gamepad access.
  }
  const x = device?.axes[0] ?? 0
  const y = device?.axes[1] ?? 0
  const radius = Math.hypot(x, y)
  const scale = radius < .15 ? 0 : Math.min(1, (radius - .15) / .78) / radius
  return {
    x: x * scale, y: y * scale,
    accept: !!device?.buttons[0]?.pressed,
    menu: !!device?.buttons[9]?.pressed,
    left: !!device?.buttons[14]?.pressed || x < -.6,
    right: !!device?.buttons[15]?.pressed || x > .6
  }
}

export class Session {
  private game
  private panel: Panel = 'start'
  private readonly music = new Music()
  private readonly keys = new Set<string>()
  private readonly ripples: Ripple[] = []
  private ready = false
  private started = false
  private tooSmall = false
  private fromPause = false
  private message = ''
  private note = ''
  private listeners = new Set<() => void>()
  private serial = 0
  private selected = 0
  private redraw = true
  private view

  constructor(seed: number) {
    this.game = create(seed)
    try { this.music.muted = localStorage.getItem(key) === 'off' } catch { /* Keep this visit in memory. */ }
    this.view = this.current()
  }

  private current() {
    const g = this.game
    return {
      panel: this.panel, muted: this.music.muted, ready: this.ready, message: this.message,
      fromPause: this.fromPause, started: this.started, note: this.note, selected: this.selected, seed: g.seed, scene: g.scene,
      sealed: g.sealed, carol: Math.ceil(g.carol / hz), choices: g.choices.slice(), build: g.build.slice(), wrapped: g.wrapped, cleared: g.cleared,
      record: g.record, won: g.status === 'won', level: g.level, xp: g.xp, required: g.required,
      health: g.health, max: g.max, time: clock(end - g.tick), elapsed: clock(g.tick)
    }
  }

  snapshot = () => this.view
  subscribe = (callback: () => void) => {
    this.listeners.add(callback)
    return () => { this.listeners.delete(callback) }
  }

  private sync() {
    this.redraw = true
    this.view = this.current()
    this.listeners.forEach(f => f())
  }

  private show(panel: Panel) {
    this.panel = panel
    this.music.pause(!['live', 'result', 'upgrade'].includes(panel))
    this.message = ''
    this.selected = 0
    this.keys.clear()
    this.serial++
    this.sync()
  }

  private backPanel(): Panel {
    return !this.started ? 'start' : this.game.status !== 'playing' ? 'result' : this.game.choices.length ? 'upgrade' : 'live'
  }

  sound() {
    this.music.setMuted(!this.music.muted)
    this.music.button()
    try { localStorage.setItem(key, this.music.muted ? 'off' : 'on') } catch { /* Optional preference. */ }
    this.sync()
  }

  open(panel: 'playtest' | 'bookmark' | 'pause') {
    if (!this.ready) return
    this.music.activate()
    this.music.button()
    if (panel === this.panel) { this.resume(); return }
    if (this.panel !== 'bookmark' && this.panel !== 'playtest') this.fromPause = this.panel === 'pause'
    this.show(panel)
  }

  resume() {
    if (!this.ready || this.tooSmall) return
    if (this.fromPause && ['playtest','bookmark'].includes(this.panel)) {
      this.show('pause')
      return
    }
    this.music.activate()
    this.music.button()
    this.show(this.backPanel())
  }

  begin(scene: Scene = 'Opening', paused = false, seed = this.game.seed) {
    if (!this.ready) return
    this.music.activate()
    this.music.button()
    if (this.tooSmall) return
    this.game = create(seed, scene)
    this.started = true
    this.note = ''
    this.show(paused ? 'pause' : 'live')
  }

  home() {
    this.started = false
    this.note = ''
    this.game = create(this.game.seed)
    this.show('start')
  }

  upgrade(index: number) {
    if (this.panel !== 'upgrade') return
    const choice = this.game.choices[index]
    if (choice === undefined) return
    choose(this.game, choice)
    this.music.activate()
    this.music.play(this.game)
    this.show(this.backPanel())
  }

  bookmark(note: string) {
    this.note = note
    const blob = new Blob([writeBookmark(this.game, note)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'ribbon-run-' + this.game.seed + '-' + this.game.tick + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    this.message = 'Bookmark prepared. You can open it here later.'
    this.sync()
  }

  async restore(file: File) {
    const ticket = this.serial
    try {
      const result = readBookmark(file.size > 1_000_000 ? '' : await file.text())
      if (ticket !== this.serial) return
      this.game = result.game
      this.started = true
      this.note = result.note
      this.show('pause')
    } catch {
      if (ticket !== this.serial) return
      this.message = 'Could not read that file. Choose a bookmark from this version.'
      this.sync()
    }
  }

  ripple(x: number, y: number) {
    this.ripples.push({x, y, time: performance.now()})
    if (this.ripples.length > 8) this.ripples.shift()
    this.music.activate()
    this.music.button()
  }

  mount(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', {alpha:false})
    if (!ctx) {
      this.message = 'A 2D canvas is required. Please reload in a desktop browser.'
      this.sync()
      return
    }
    let running = true
    const images = artwork.map(src => {
      const image = new Image()
      image.src = src
      return image
    })
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const resize = () => {
      this.tooSmall = canvas.clientWidth < 750
      if (this.tooSmall && this.panel === 'live') this.show('pause')
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75)
      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      this.redraw = true
    }
    const blur = () => {
      this.keys.clear()
      if (this.panel === 'live') this.show('pause')
    }
    const visible = () => {
      if (document.hidden) blur()
      this.music.quiet(document.hidden)
      this.redraw = true
    }
    const down = (e: KeyboardEvent) => {
      if (this.tooSmall) return
      if (e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat && this.panel === 'live') this.open('pause')
        else if (!e.repeat && ['playtest', 'bookmark', 'pause'].includes(this.panel)) this.resume()
        return
      }
      if (this.panel === 'upgrade' && /^Digit[123]$/.test(e.code) && !e.repeat) {
        this.upgrade(Number(e.key) - 1)
        return
      }
      if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && !e.repeat) {
        if (this.panel === 'start') this.begin()
        else if (this.panel === 'pause') this.resume()
        return
      }
      if (!directions.includes(e.code)) return
      if (this.panel === 'start' && !e.repeat) this.begin()
      if (this.panel === 'live') {
        this.music.activate()
        e.preventDefault()
        this.keys.add(e.code)
      }
    }
    const up = (e: KeyboardEvent) => { this.keys.delete(e.code) }
    const inputs = (a: string, b: string) => Number(this.keys.has(a) || this.keys.has(b))
    let prior = pad()
    let previous = performance.now()
    let frame = 0
    let accumulated = 0
    const loop = (now: number) => {
      if (!running) return
      const elapsed = Math.min(.11, (now - previous) / 1000)
      previous = now
      frame = requestAnimationFrame(loop)
      if (!this.ready || document.hidden || this.tooSmall) return
      const held = pad()
      if (!prior.menu && held.menu) {
        if (this.panel === 'live') this.open('pause')
        else if (this.panel !== 'upgrade') this.resume()
      } else if (held.accept && !prior.accept) {
        if (this.panel === 'pause') this.resume()
        else if (this.panel === 'start' || this.panel === 'result') this.begin()
        else if (this.panel === 'upgrade') this.upgrade(this.selected)
      } else if (this.panel === 'upgrade' && ((held.right && !prior.right) || (held.left && !prior.left))) {
        const count = this.game.choices.length
        this.selected = (this.selected + count + (held.right ? 1 : -1)) % count
        this.sync()
      }
      prior = held
      const g = this.game
      if (this.panel === 'live') {
        accumulated += elapsed
        while (accumulated >= 1 / hz && this.panel === 'live') {
          const x = inputs('KeyD','ArrowRight') - inputs('KeyA','ArrowLeft')
          const y = inputs('KeyS','ArrowDown') - inputs('KeyW','ArrowUp')
          step(g, x || y ? x : held.x, x || y ? y : held.y)
          this.music.play(g)
          accumulated -= 1 / hz
          this.redraw = true
          if (g.status !== 'playing') this.show('result')
          else if (g.choices.length) this.show('upgrade')
          else if (this.view.xp !== g.xp || this.view.health !== g.health || this.view.wrapped !== g.wrapped || this.view.carol !== Math.ceil(g.carol / hz) ||
            this.view.time !== clock(end - g.tick)) this.sync()
        }
      } else accumulated = 0
      if (this.redraw || this.ripples.length || (!motion.matches && (this.panel === 'start' || g.status === 'won'))) {
        render(ctx, images, g, { now, start: !this.started, reduced: motion.matches, ripples: this.ripples })
        this.redraw = false
        while (this.ripples.length && now - this.ripples[0]!.time > 540) this.ripples.shift()
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visible)
    void Promise.all(images.map(i => i.decode())).then(() => {
      if (!running) return
      resize()
      this.ready = true
      this.sync()
      frame = requestAnimationFrame(loop)
    }).catch(() => {
      if (!running) return
      this.message = 'The illustrations could not load. Please reload to try again.'
      this.sync()
    })
    return () => {
      running = false
      this.serial++
      this.music.release()
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keyup', up)
      window.removeEventListener('keydown', down)
    }
  }
}

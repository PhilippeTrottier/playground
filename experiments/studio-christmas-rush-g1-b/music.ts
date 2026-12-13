import type { Game } from './core.ts'

// Six eighth notes per bar. The chimes and pizzicato share a moving bass.
const bass = [50, 45, 47, 43, 50, 43, 45, 45]
const tune = [
  74, 0, 76, 78, 81, 78, 76, 0, 73, 69, 0, 71,
  74, 0, 71, 78, 76, 74, 71, 0, 67, 69, 0, 71,
  69, 74, 78, 81, 0, 78, 79, 0, 76, 74, 71, 67,
  69, 73, 76, 81, 79, 76, 73, 0, 69, 73, 0, 76
]
const answer = [
  62, 0, 69, 66, 0, 69, 73, 0, 0, 69, 0, 64,
  66, 71, 74, 0, 71, 69, 67, 0, 0, 71, 0, 0,
  66, 0, 69, 74, 0, 69, 71, 74, 76, 79, 0, 0,
  76, 0, 73, 69, 0, 64, 69, 0, 0, 0, 0, 0
]
type Shape = OscillatorType
export class Music {
  private context: AudioContext | undefined
  private bus: GainNode | undefined
  private filter: BiquadFilterNode | undefined
  private frost: AudioBuffer | undefined
  private ding = 0
  private lastPickup = 0
  muted = false

  activate() {
    if (this.muted || !window.AudioContext) return
    if (!this.context) {
      const ctx = this.context = new AudioContext()
      const filter = this.filter = ctx.createBiquadFilter()
      const bus = this.bus = ctx.createGain()
      bus.gain.value = .7
      filter.type = 'lowpass'
      filter.frequency.value = 5900
      const echo = ctx.createDelay(.5)
      const wet = ctx.createGain()
      wet.gain.value = .15
      echo.delayTime.value = .3
      filter.connect(echo)
      echo.connect(wet)
      wet.connect(bus)
      const buffer = this.frost = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate)
      const samples = buffer.getChannelData(0)
      let seed = 71
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        samples[i] = seed / 2147483648 - 1
      }
      filter.connect(bus)
      bus.connect(ctx.destination)
    }
    if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined)
  }

  private note(midi: number, duration: number, gain: number, type: Shape = 'sine', delay = 0, end?: number) {
    const ctx = this.context
    const filter = this.filter
    if (!ctx || this.muted || !filter || !midi) return
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    const hz = (key: number) => 440 * Math.pow(2, (key - 69) / 12)
    osc.type = type
    osc.frequency.setValueAtTime(hz(midi), t)
    if (end) osc.frequency.exponentialRampToValueAtTime(hz(end), t + duration * .8)
    amp.gain.setValueAtTime(.0001, t)
    amp.gain.linearRampToValueAtTime(gain, t + .009)
    amp.gain.exponentialRampToValueAtTime(.0001, t + duration)
    osc.connect(amp)
    amp.connect(filter)
    osc.start(t)
    osc.stop(t + duration + .01)
  }

  private brush(frequency: number, amount: number, duration: number) {
    const ctx = this.context
    if (!ctx || !this.frost || !this.filter || this.muted) return
    const t = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = this.frost
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = frequency
    band.Q.value = .84
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(.0001, t)
    amp.gain.linearRampToValueAtTime(amount, t + .012)
    amp.gain.exponentialRampToValueAtTime(.0001, t + duration)
    source.connect(band)
    band.connect(amp)
    amp.connect(this.filter)
    source.start(t)
    source.stop(t + duration)
  }

  private chime(key: number, delay = 0, volume = .077) {
    this.note(key, .69, volume, 'sine', delay)
    this.note(key + 12.12, .31, volume * .31, 'sine', delay)
    this.note(key + 19.38, .23, volume * .23, 'sine', delay)
  }

  private arpeggio(keys: number[], delay: number) {
    keys.forEach((key, i) => this.chime(key, i * delay))
  }

  button() {
    this.note(69, .11, .065, 'triangle', 0, 74)
    this.note(81, .21, .039, 'sine', .045)
  }

  setMuted(value: boolean) {
    this.muted = value
    if (!value) this.activate()
    this.quiet(false)
  }

  quiet(hidden: boolean) {
    if (this.bus && this.context) {
      this.bus.gain.setTargetAtTime(this.muted || hidden ? 0 : .7, this.context.currentTime, .01)
    }
  }

  pause(still: boolean) {
    if (this.filter && this.context) {
      this.filter.frequency.setTargetAtTime(still ? 540 : 5900, this.context.currentTime, .07)
    }
  }

  play(g: Game) {
    if (this.muted || !this.context) return
    const danger = g.agents.length > 20 || g.health < 3
    if (g.tick === 1) this.ding = 0
    if (g.tick % 12 === 1 && !g.cues.includes('choice')) {
      const beat = Math.floor(g.tick / 12)
      const i = beat % tune.length
      const phrase = Math.floor(beat / tune.length) % 4
      const root = bass[Math.floor(i / 6)]!
      if (i % 3 === 0) {
        this.note(root - (i % 6 ? 5 : 0), .49, .098, 'triangle')
        this.note(49, .095, .075, 'sine', 0, 29)
      }
      const melody = (phrase % 2 ? answer : tune)[i]!
      if (melody && phrase === 1) this.note(melody, .65, .058, 'triangle')
      else if (melody && phrase !== 3) this.chime(melody, 0, .044)
      if (i % 6 === 0) {
        this.note(root + 7, 1.42, .05, 'sine', .05)
        this.note(root + 12, 1.68, .034, 'sine', .1)
      }
      if (phrase === 2 && i % 3 === 0 && melody) this.note(melody - 12, .39, .046, 'triangle')
      if (g.carol && melody) this.note(melody - 12, .46, .09, 'triangle')
      if (danger || i % 3 === 2) {
        this.note(root + (i % 2 ? 19 : 12), .17, .04, 'triangle')
      }
      if (danger) this.note(97, .052, .015, 'square', .07, 78)
    }
    for (const cue of new Set(g.cues)) {
      switch (cue) {
        case 'fire': this.chime(81, 0, .03); break
        case 'step': this.brush(1100, .034, .22); break
        case 'hit': this.brush(650, .11, .085); this.note(61, .105, .077, 'triangle', 0, 38); break
        case 'hurt':
          this.brush(440, .35, .24)
          this.note(54, .31, .13, 'triangle', 0, 30)
          this.note(56, .23, .055, 'sawtooth', .03, 32)
          break
        case 'collect':
          if (this.context.currentTime - this.lastPickup > .04) {
            this.chime([74, 78, 81, 83, 86][this.ding++ % 5]!, 0, .05)
            this.lastPickup = this.context.currentTime
          }
          break
        case 'wrap': this.arpeggio([62, 69, 74, 78, 81, 86], .044); break
        case 'present': this.arpeggio([50, 62, 69], .14); break
        case 'carol': this.arpeggio([57, 62, 66, 69, 74, 78, 81], .09); break
        case 'knot': this.note(62, .18, .06, 'triangle', 0, 50); break
        case 'level': this.arpeggio([74, 78, 81, 86], .115); break
        case 'choice': this.arpeggio([69, 78, 81], .075); break
        case 'lost': this.arpeggio([62, 59, 54, 49, 47], .16); break
        case 'won': this.arpeggio([62, 66, 69, 74, 78, 81, 86, 81, 83, 86, 90, 93, 98], .14); break
      }
    }
  }

  release() {
    void this.context?.close().catch(() => undefined)
    this.frost = undefined
    this.context = this.bus = this.filter = undefined
  }
}

import { course, tracks } from './course.ts';
import { clock, clamp, dt, flight, launch, order, places, rank, result, retryGoal, standings, start, steer, tick, type Cue } from './core.ts';
import { fresh, save, stageOf, type Run } from './save.ts';
import { draw, type Flash } from './scene.ts';
import { sprites, type Pictures } from './sprites.ts';
import { Sound } from './sound.ts';

const messages: Record<Cue, string> = {
  steer: '', edge: 'Edge of the track', empty: 'Collect gold pollen first', flying: 'Already in flight',
  launch: 'Wings out!', pollen: '+1 flight', full: 'Full pollen · speed up!', burr: 'Burr! Fly to recover',
  snail: 'Snail! Slowed down', leaf: 'Pad boost!', hoop: 'Hoop! +1 flight', clear: 'Clear!', land: '', skip: 'Touchdown! +1 flight',
};
type Mode = 'ready' | 'running' | 'paused' | 'finished' | 'confirm';
export type Snapshot = ReturnType<Game['inspect']>;

export class Game {
  private run: Run;
  private track;
  private mode: Mode;
  private practice = false;
  private previous: Mode = 'ready';
  private warning: string;
  private sound = new Sound();
  private flash: Flash | null = null;
  private message = '';
  private until = 0;
  private held = 0;
  private repeatAt = 0;
  private savedAt = 0;
  private last = 0;
  private carry = 0;
  private raf = 0;
  private context: CanvasRenderingContext2D | null = null;
  private pictures: Pictures | undefined;
  private reduced = false;
  private show: (s: Snapshot) => void = () => undefined;

  constructor(initial: { run: Run; warning: string }) {
    this.run = initial.run;
    this.warning = initial.warning;
    this.track = course(this.run.seed, stageOf(this.run));
    this.mode = this.me.finish ? 'finished' : this.run.race.time ? 'paused' : 'ready';
  }

  private get me() { return this.run.race.riders[0]!; }

  inspect() {
    const r = this.run.race;
    const me = this.me;
    const index = r.splits.length - 1;
    const split = r.splits[index];
    const best = this.run.best?.[index];
    const rivals = r.riders.slice(1).sort((a, b) => a.d - b.d);
    const rival = rivals.find(b => b.d > me.d) ?? rivals.at(-1)!;
    const gap = Math.round(me.d - rival.d);
    const comparison = split && r.time - split < 4 ? (best ?
      Math.abs(best - split).toFixed(2) + 's ' + (best >= split ? 'faster' : 'slower') + ' than best' :
      (index + 1) * 25 + '% · ' + clock(split)) : '';
    return {
      mode: this.mode, sound: this.run.sound, warning: this.warning, stage: this.track.stage,
      target: this.mode === 'ready' && this.run.retry ? retryGoal([...this.run.results, this.run.retry]) : '',
      training: this.practice, gap, rival: r.riders.indexOf(rival), comparison, best: this.run.best?.[3],
      seed: this.run.seed, results: this.run.results, progress: me.d / this.track.length, charges: me.charges,
      air: me.air / flight, speed: Math.round(me.speed), place: places[rank(r)]!, clock: clock(r.time),
      lane: me.lane, held: this.held, remaining: Math.max(0, Math.ceil(this.track.length - me.d)),
      positions: r.riders.map(b => Math.min(1, b.d / this.track.length)),
      message: r.time < this.until ? this.message : me.rush ? 'Speed boost' : '',
    };
  }

  private update() { this.show(this.inspect()); }
  private store() {
    if (this.practice) return;
    if (!save(this.run)) this.warning = 'Storage unavailable. Progress stays in this tab.';
    else if (this.warning) this.warning = '';
    this.savedAt = this.run.race.time;
  }

  private signal = (cue: Cue) => {
    const time = this.run.race.time;
    if (this.run.sound) this.sound.play(cue);
    if (['launch', 'burr', 'snail', 'pollen', 'full', 'hoop', 'leaf', 'skip'].includes(cue)) {
      this.flash = { time, cue, lane: this.me.x };
    }
    if (cue === 'land' && this.message === messages.flying) this.until = 0;
    if (cue === 'steer' || cue === 'land') return;
    this.message = cue === 'burr' && !this.me.charges ? 'Burr! Slowed down' : messages[cue];
    this.until = time + .95;
  };

  private paint() {
    const c = this.context;
    if (!c || !this.pictures) return;
    const { width, height } = c.canvas;
    draw(c, width, height, this.pictures, this.track, this.run.race, this.flash, this.reduced);
  }

  private frame = (now: number) => {
    if (this.mode !== 'running') return;
    const race = this.run.race;
    const tenth = Math.floor(race.time * 10);
    this.carry += this.last ? Math.min((now - this.last) / 1000, .13) : 0;
    this.last = now;
    while (this.carry >= dt && !this.me.finish) {
      if (this.held && race.time >= this.repeatAt) {
        const cue = steer(this.me, this.me.lane + this.held);
        if (cue === 'edge') this.held = 0;
        else this.signal(cue);
        this.repeatAt = race.time + .22;
      }
      tick(this.track, race, this.signal);
      this.carry -= dt;
    }
    this.paint();
    if (this.practice && race.time >= 18) {
      this.pause();
      return;
    }
    if (this.me.finish) {
      const score = result(this.track, race);
      this.run.results = [...this.run.results, score];
      this.mode = 'finished';
      this.held = 0;
      this.sound.quiet();
      if (this.run.sound) {
        const last = this.run.results.length === tracks.length;
        const winner = standings(this.run.results)[0]!.id;
        this.sound.play(last ? (winner ? 'loss' : 'cup') : (order(score.times)[0] ? 'finish' : 'win'));
      }
      this.store();
      this.update();
      return;
    }
    if (race.time - this.savedAt >= 2) this.store();
    if (Math.floor(race.time * 10) !== tenth) {
      this.update();
      if (this.run.sound) this.sound.buzz(this.me.speed, !!this.me.air);
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  train = () => {
    if (this.mode !== 'ready') return;
    this.practice = true;
    this.track = course(this.run.seed ^ 751, this.track.stage);
    this.begin();
  };

  begin = () => {
    if (this.mode !== 'paused' && this.mode !== 'ready') return;
    this.mode = 'running';
    this.last = this.carry = 0;
    if (this.run.sound) { this.sound.enable(); this.sound.play('start'); }
    this.store();
    this.update();
    this.raf = requestAnimationFrame(this.frame);
  };

  pause = () => {
    if (this.mode !== 'running') return;
    cancelAnimationFrame(this.raf);
    this.held = 0;
    this.mode = this.practice ? 'ready' : 'paused';
    if (this.practice) {
      this.practice = false;
      this.track = course(this.run.seed, this.track.stage);
      this.run.race = start();
      this.flash = null;
      this.until = 0;
      this.paint();
    }
    this.sound.quiet();
    this.store();
    this.update();
  };

  toggle = () => {
    this.run.sound = !this.run.sound;
    if (this.run.sound) { this.sound.enable(); this.sound.play('pollen'); }
    else this.sound.quiet();
    this.store();
    this.update();
  };

  confirm = () => {
    this.previous = this.mode;
    this.mode = 'confirm';
    this.update();
  };
  cancel = () => { this.mode = this.previous; this.update(); };

  reset = (action: 'retry' | 'new' | 'next') => {
    this.pause();
    this.sound.quiet();
    if (action === 'new') this.run = fresh(this.run.sound);
    if (action === 'retry') {
      if (this.me.finish && this.me.finish < (this.run.best?.[3] ?? Infinity)) {
        this.run.best = [...this.run.race.splits];
        this.run.retry = this.run.results.at(-1)!;
      }
      this.run.results = this.run.results.slice(0, this.track.stage);
    } else {
      delete this.run.best;
      delete this.run.retry;
    }
    this.run.race = start();
    this.track = course(this.run.seed, this.run.results.length);
    this.pictures = sprites(tracks[this.track.stage]!.bloom, this.track.stage);
    this.mode = 'ready';
    this.flash = null;
    this.until = 0;
    this.store();
    this.paint();
    this.update();
    if (this.run.sound) { this.sound.enable(); this.sound.play('pause'); }
  };

  move = (dir: number, hold = true) => {
    if (this.mode !== 'running') return;
    this.held = hold ? dir : 0;
    this.repeatAt = this.run.race.time + .35;
    this.signal(steer(this.me, this.me.lane + dir));
    this.update();
  };

  aim = (clientX: number) => {
    if (!this.context || this.mode !== 'running') return;
    const box = this.context.canvas.getBoundingClientRect();
    const unit = Math.min(box.width * .485, box.height * .86) * .38;
    const lane = clamp(Math.round((clientX - box.left - box.width / 2) / unit), -2, 2);
    if (lane !== this.me.lane) this.signal(steer(this.me, lane));
    else if (!this.me.air) {
      this.message = 'Holding lane ' + (lane + 3);
      this.until = this.run.race.time + .36;
    }
    this.update();
  };

  release = (dir: number) => {
    if (this.held === dir) { this.held = 0; this.update(); }
  };

  fly = () => {
    if (this.mode !== 'running') return;
    this.signal(launch(this.me));
    this.update();
  };

  private key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const dir = e.code === 'ArrowLeft' || e.code === 'KeyA' ? -1 : e.code === 'ArrowRight' || e.code === 'KeyD' ? 1 : 0;
    if (e.type === 'keyup') {
      if (dir) this.release(dir);
      return;
    }
    if (this.mode === 'running' && (dir || ['Space', 'KeyP', 'Escape'].includes(e.code))) {
      e.preventDefault();
      if (e.repeat) return;
      if (dir) this.move(dir);
      else if (e.code === 'Space') this.fly();
      else this.pause();
    } else if (this.mode === 'paused' && e.code === 'KeyP' && !e.repeat) {
      this.begin();
    } else if (this.mode === 'confirm' && e.code === 'Escape') this.cancel();
  };

  bind(canvas: HTMLCanvasElement, show: (s: Snapshot) => void) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference = () => { this.reduced = reduced.matches; this.paint(); };
    this.context = canvas.getContext('2d');
    this.show = show;
    if (!this.context) {
      this.warning = 'This race needs a 2D canvas. Enable graphics and reload.';
      this.update();
      return;
    }
    this.pictures = sprites(tracks[this.track.stage]!.bloom, this.track.stage);
    this.reduced = reduced.matches;
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio, 1500 / box.width);
      canvas.width = Math.max(1, Math.round(box.width * ratio));
      canvas.height = Math.max(1, Math.round(box.height * ratio));
      this.paint();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    const hide = () => { if (document.hidden) { this.pause(); this.sound.quiet(); } };
    window.addEventListener('keydown', this.key);
    window.addEventListener('keyup', this.key);
    window.addEventListener('blur', this.pause);
    window.addEventListener('pagehide', this.pause);
    document.addEventListener('visibilitychange', hide);
    reduced.addEventListener('change', preference);
    return () => {
      cancelAnimationFrame(this.raf);
      observer.disconnect();
      reduced.removeEventListener('change', preference);
      window.removeEventListener('keydown', this.key);
      window.removeEventListener('keyup', this.key);
      window.removeEventListener('blur', this.pause);
      window.removeEventListener('pagehide', this.pause);
      document.removeEventListener('visibilitychange', hide);
      this.sound.dispose();
      this.context = null;
      this.pictures = undefined;
    };
  }
}

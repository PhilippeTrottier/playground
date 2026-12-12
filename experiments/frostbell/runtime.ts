import { storageKey } from '../../src/shared/storage.ts';
import { clamp, center, contains, same, SIZE, type Point } from './board.ts';
import { CAST_PERIOD, IDLE, STEP, type Controls } from './battle.ts';
import { Campaign, checkpoint, restore } from './campaign.ts';
import { isPlan, type Find, type Kind } from './catalog.ts';
import { type View, wrap } from './camera.ts';
import { aim, closestStar, overlay } from './hud.ts';
import { compare, site, type Comparison } from './planning.ts';
import { Stage } from './stage.ts';
import { ARRIVAL, santaGate } from './waves.ts';
import { Sound } from './sound.ts';

const saveKey = storageKey('frostbell', 'night-v1');
const preferenceKey = storageKey('frostbell', 'sound-v1');
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;
const controlKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowRight',
  'ArrowLeft', 'KeyQ', 'KeyE', 'KeyR', 'KeyF', 'KeyC', 'Space']);

export type Action = 'pause' | 'mute' | 'music' | 'full' | 'restart' | 'fresh' | 'cancel'
  | 'inspect' | 'undo' | 'sell' | 'upgrade' | 'launch' | 'help' | 'library'
  | { seed: number } | { choose: Find } | { tool: Kind } | { compare: Comparison };
export interface Ui {
  view: View;
  full: boolean;
  expanded: boolean;
  muted: boolean;
  music: boolean;
  audioError: boolean;
  saved: boolean;
  confirm: 'restart' | 'fresh' | number | null;
  notice: string;
  panel: 'menu' | 'help' | 'library';
  result: string;
}

export class Runtime {
  private stage: Stage;
  private sound = new Sound();
  private view: View;
  private context: CanvasRenderingContext2D;
  private observer: ResizeObserver;
  private events = new AbortController();
  private node: HTMLElement;
  private surface: HTMLCanvasElement;
  private held = new Set<string>();
  private pointer: Point | null = null;
  private keyboardCursor = false;
  private drag: number | null = null;
  private firing = false;
  private focusYaw: number | null = null;
  private leap = 0;
  private ring = 0;
  private raf = 0;
  private previous = 0;
  private bank = 0;
  private update = 0;
  private delay = 0;
  private repaint = 0;
  private expanded = false;
  private confirm: Ui['confirm'] = null;
  private panel: Ui['panel'] = 'menu';
  private notice = '';
  private until = 0;
  private saved = true;
  private gone = false;
  private changed: (ui: Ui) => void;
  private fault: (error: string) => void;
  private motion = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(node: HTMLElement, surface: HTMLCanvasElement, hud: HTMLCanvasElement,
    changed: (ui: Ui) => void, fault: (error: string) => void) {
    this.node = node;
    this.surface = surface;
    this.changed = changed;
    this.fault = fault;
    const context = hud.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable.');
    this.context = context;
    let loaded: Campaign | null = null;
    try {
      const save = localStorage.getItem(saveKey);
      if (save) loaded = restore(save);
      if (save && !loaded) this.notice = 'Unreadable checkpoint. Starting a new run.';
      if (loaded) this.notice = 'Restored before wave ' + loaded.book.wave + '.';
      const prefs = localStorage.getItem(preferenceKey);
      this.sound.enabled = !prefs?.startsWith('0');
      this.sound.music = !prefs?.endsWith('0');
    } catch {
      this.saved = false;
      this.notice = 'Storage unavailable. Keep this tab open.';
    }
    this.view = this.newView(loaded ?? new Campaign(seed()));
    this.stage = new Stage(surface);
    this.observer = new ResizeObserver(this.resize);
    try {
      this.bind();
      this.observer.observe(node);
      this.resize();
      this.until = performance.now() + 4300;
      this.refresh();
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private newView(game: Campaign): View {
    return { game, cursor: null, tool: null, preview: null, selected: -1, yaw: 0, zoom: 0,
      reduced: this.motion.matches, controls: IDLE, alpha: 1, paused: false, skip: false };
  }

  private bind() {
    const options = { signal: this.events.signal };
    window.addEventListener('keydown', this.keyDown, options);
    window.addEventListener('keyup', e => this.held.delete(e.code), options);
    window.addEventListener('blur', this.away, options);
    document.addEventListener('visibilitychange', this.visibility, options);
    document.addEventListener('fullscreenchange', () => {
      this.expanded = false;
      this.refresh();
      this.repaint = .21;
    }, options);
    this.motion.addEventListener('change', () => {
      this.view.reduced = this.motion.matches;
      this.repaint = .21;
    }, options);
    this.surface.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.fail('Graphics interrupted. Retry to reopen the last planning checkpoint.');
    }, options);
    this.surface.addEventListener('pointermove', this.movePointer, options);
    this.surface.addEventListener('pointerdown', this.press, options);
    this.surface.addEventListener('pointerup', this.release, options);
    this.surface.addEventListener('pointercancel', this.resetInput, options);
    this.surface.addEventListener('lostpointercapture', this.release, options);
    this.surface.addEventListener('pointerleave', () => {
      // A changing shop can move under a stationary mouse while the player uses the arrows.
      if (this.view.game.phase === 'plan' && !this.keyboardCursor) this.point(null);
    }, options);
    this.surface.addEventListener('contextmenu', e => e.preventDefault(), options);
    this.surface.addEventListener('wheel', e => {
      if (this.view.game.phase === 'fight' && !this.view.paused && !e.ctrlKey) {
        e.preventDefault();
        this.view.zoom = clamp(this.view.zoom + Math.sign(e.deltaY) * .414, -1, 2.8);
      }
    }, { ...options, passive: false });
  }

  private resize = () => {
    const width = this.node.clientWidth;
    const height = this.node.clientHeight;
    if (!width || !height || this.gone) return;
    const dpr = Math.min(devicePixelRatio, 2);
    this.context.canvas.width = Math.round(width * dpr);
    this.context.canvas.height = Math.round(height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stage.resize(width, height);
    this.repaint = .17;
  };

  private save() {
    const { game } = this.view;
    try {
      if (game.phase === 'lost' || game.phase === 'won') localStorage.removeItem(saveKey);
      else localStorage.setItem(saveKey, checkpoint(game));
      this.saved = true;
    } catch {
      this.saved = false;
    }
  }

  private refresh() {
    if (this.gone) return;
    const f = this.view.game.fight;
    this.changed({
      view: { ...this.view }, expanded: this.expanded, full: this.expanded || document.fullscreenElement === this.node,
      confirm: this.confirm, panel: this.panel, notice: this.notice, muted: !this.sound.enabled,
      music: this.sound.music, audioError: this.sound.unavailable, saved: this.saved,
      result: f?.done ? !f.life ? 'Tree extinguished' : this.view.game.book.wave === 18 ? 'Santa defeated' : 'Wave clear' : '',
    });
  }

  private tell(text: string) {
    this.notice = text;
    this.until = performance.now() + 2300;
  }

  private denied(reason: string) {
    this.sound.ui('reject');
    this.tell(reason);
    this.refresh();
  }

  private resetInput = () => {
    this.held.clear();
    this.leap = this.ring = 0;
    this.drag = null;
    this.firing = false;
    this.focusYaw = null;
    this.view.controls = IDLE;
  };

  private pause(value: boolean) {
    this.resetInput();
    if (value && this.view.selected >= 0) this.compareTower('inspect');
    this.view.paused = value;
    this.sound.quiet(value);
    this.panel = 'menu';
    this.confirm = null;
    this.previous = 0;
    if (!value) this.surface.focus({ preventScroll: true });
  }

  private away = () => {
    this.resetInput();
    if (this.view.game.phase === 'fight' && !this.view.paused) {
      this.pause(true);
      this.refresh();
    }
  };

  private visibility = () => {
    if (document.hidden) {
      this.away();
      this.sound.quiet(true);
      cancelAnimationFrame(this.raf);
    } else {
      this.previous = 0;
      if (!this.view.paused) this.sound.restoreVisibility();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this.frame);
    }
  };

  private toggleFull() {
    if (document.fullscreenElement === this.node) {
      void document.exitFullscreen().catch(() => this.denied('Use Escape to exit fullscreen.'));
    } else if (this.expanded || !document.fullscreenEnabled) {
      this.expanded = !this.expanded;
    } else {
      void this.node.requestFullscreen().catch(() => {
        if (!this.gone) {
          this.expanded = true;
          this.refresh();
        }
      });
    }
  }

  private point(p: Point | null) {
    const v = this.view;
    if (v.cursor === p || (v.cursor && p && same(p, v.cursor))) return;
    v.cursor = p;
    if (v.tool) {
      v.preview = p ? site(v.game, v.tool, p) : null;
      this.refresh();
    }
    this.repaint = Math.max(this.repaint, .04);
  }

  private clearTool() {
    const v = this.view;
    v.selected = -1;
    v.tool = null;
    v.preview = null;
    this.point(null);
  }

  private compareTower(action: Comparison) {
    const v = this.view;
    v.preview = compare(v.game, v.selected, action);
    this.repaint = Math.max(this.repaint, .04);
  }

  private accept() {
    const { game, cursor, tool, preview } = this.view;
    if (!cursor || game.phase !== 'plan') return;
    if (tool) {
      if (!game.place(tool, cursor)) {
        this.denied(preview?.reason ?? 'Choose an open site.');
        return;
      }
      this.buildEffect('build', cursor, tool);
      this.point(null);
      this.notice = '';
    } else {
      this.view.selected = game.book.towers.findIndex(t => contains(t, cursor));
      this.compareTower('inspect');
      this.sound.ui('select');
    }
    this.refresh();
  }

  private buildEffect(type: 'build' | 'upgrade' | 'sell', p: Point, kind: Kind) {
    const event = { type, ...center(p), source: kind, size: 1.4 };
    this.sound.play(event);
    this.stage.effect(event, this.view.reduced);
    this.repaint = 1.04;
    this.save();
  }

  private plan(action: Action) {
    const v = this.view;
    const { game, selected } = v;
    const tower = game.book.towers[selected];
    if (typeof action !== 'string' && 'tool' in action) {
      const cursor = v.tool ? v.cursor : null;
      this.clearTool();
      v.tool = action.tool;
      if (cursor) this.point(cursor);
      this.sound.ui('select');
    } else if (action === 'undo') {
      if (!game.undo()) return;
      this.stage.reset();
      this.clearTool();
      this.sound.ui('undo');
      this.save();
    } else if (action === 'upgrade' && tower) {
      if (!game.upgrade(selected)) {
        this.denied(tower.level >= 3 ? 'Already at the top tier.' : 'Not enough coins.');
        return;
      }
      this.buildEffect('upgrade', tower, tower.kind);
      this.compareTower('inspect');
    } else if (action === 'sell' && tower) {
      if (!game.sell(selected)) return;
      this.buildEffect('sell', tower, tower.kind);
      this.clearTool();
    } else if (action === 'inspect') {
      this.clearTool();
      this.sound.ui('select');
    } else if (action === 'launch') {
      if (!game.launch()) return;
      this.save();
      this.clearTool();
      this.resetInput();
      this.stage.reset();
      this.notice = '';
      this.bank = this.delay = 0;
      v.skip = false;
      v.yaw = game.fight!.hero.yaw - Math.PI;
      this.sound.ui('start');
      this.surface.focus({ preventScroll: true });
    }
    this.repaint = Math.max(.286, this.repaint);
  }

  action(action: Action) {
    if (this.gone) return;
    const v = this.view;
    const { game } = v;
    if (typeof action !== 'string' && 'compare' in action) {
      if (!v.paused && v.selected >= 0 && v.preview?.action !== action.compare) {
        this.compareTower(action.compare);
        this.refresh();
      }
      return;
    }
    if (!v.paused) this.sound.unlock();
    if (action === 'full') this.toggleFull();
    else if (action === 'mute' || action === 'music') {
      if (action === 'mute') this.sound.enabled = !this.sound.enabled;
      else this.sound.music = !this.sound.music;
      this.sound.quiet(v.paused);
      this.sound.ui('resume');
      try { localStorage.setItem(preferenceKey, Number(this.sound.enabled) + String(Number(this.sound.music))); }
      catch { this.tell('Sound preferences last until refresh.'); }
    } else if (action === 'help' || action === 'library') {
      if (!v.paused) this.pause(true);
      this.panel = this.panel === action ? 'menu' : action;
    } else if (action === 'pause') {
      this.pause(!v.paused);
      this.sound.ui('resume');
    } else if (action === 'restart' || action === 'fresh' || (typeof action === 'object' && 'seed' in action)) {
      const request = typeof action === 'string' ? action : action.seed;
      if ((game.phase === 'won' || game.phase === 'lost') || this.confirm === request) {
        this.pause(false);
        this.sound.silence();
        const next = request === 'restart' ? game.book.seed : request === 'fresh' ? seed() : request;
        this.view = this.newView(new Campaign(next));
        this.stage.reset();
        this.sound.ui('reset');
        this.notice = '';
        this.repaint = 1;
        this.save();
      } else {
        this.pause(true);
        this.confirm = request;
      }
    } else if (action === 'cancel') {
      this.confirm = null;
      this.panel = 'menu';
    } else if (!v.paused) {
      if (typeof action === 'object' && 'choose' in action && game.choose(action.choose)) {
        this.clearTool();
        if (isPlan(action.choose)) v.tool = action.choose;
        this.sound.ui('pick');
        this.save();
        this.repaint = .75;
      } else if (game.phase === 'plan') this.plan(action);
    }
    if (!v.paused && game.phase === 'fight') this.surface.focus({ preventScroll: true });
    this.refresh();
  }

  private keyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey || document.hidden) return;
    if (e.target instanceof HTMLElement && e.target !== document.body && !this.node.contains(e.target)) return;
    const { game, paused, tool, selected } = this.view;
    const k = e.code;
    if (e.target instanceof HTMLInputElement && k !== 'Escape') return;
    if ((k === 'Enter' || k === 'Space') && e.target instanceof HTMLButtonElement) return;
    if (k === 'Escape' && this.expanded) this.action('full');
    else if (k === 'Escape' && !paused && game.phase === 'plan' && (tool || selected >= 0)) this.action('inspect');
    else if (k === 'KeyP' || k === 'Escape') {
      if (!e.repeat) this.action('pause');
    } else if (k === 'KeyM' && !e.repeat) this.action('mute');
    else if (k === 'KeyH' && !e.repeat) this.action('help');
    else if (paused) return;
    else if (game.phase === 'fight' && controlKeys.has(k)) {
      this.held.add(k);
      if (k !== 'KeyF') this.view.skip = true;
      this.sound.unlock();
      if (!e.repeat && k === 'Space') this.leap = .187;
      if (!e.repeat && k === 'KeyR') this.ring = .197;
      if (!e.repeat && k === 'KeyC') {
        const b = game.fight!;
        const g = b.nextSpawn?.gate;
        const waiting = game.book.wave === 18 && b.time < ARRIVAL + 1;
        const p = waiting ? game.board.gates[santaGate(game.book.seed)] :
          closestStar(b) ?? b.enemies[0] ?? (g === undefined ? null : game.board.gates[g]);
        if (p) this.focusYaw = Math.atan2(b.hero.x - p.x, b.hero.z - p.z);
      }
    } else if (game.phase === 'plan' && k.startsWith('Arrow')) {
      this.keyboardCursor = true;
      const p = this.view.cursor ?? { x: 10, z: 10 };
      const limit = SIZE - (tool ? 2 : 1);
      this.point({
        x: clamp(p.x + Number(k === 'ArrowRight') - Number(k === 'ArrowLeft'), 0, limit),
        z: clamp(p.z + Number(k === 'ArrowDown') - Number(k === 'ArrowUp'), 0, limit),
      });
      this.surface.focus({ preventScroll: true });
    } else if (!e.repeat && /^Digit[1-5]$/.test(k)) {
      const i = Number(k.slice(-1)) - 1;
      const pick = game.choices[i];
      const kind = (['cane', ...game.book.picks.filter(isPlan)] as Kind[])[i];
      if (game.phase === 'draft' && pick) this.action({ choose: pick });
      else if (game.phase === 'plan' && kind) this.action({ tool: kind });
    } else if (game.phase === 'plan' && !e.repeat) {
      this.sound.unlock();
      if (k === 'Enter') this.accept();
      else if (k === 'KeyL') this.action('launch');
      else if (k === 'KeyU') this.action('upgrade');
      else if (k === 'Delete') this.action('sell');
      else if (k === 'KeyZ') this.action('undo');
      else if (k === 'Digit0') this.action('inspect');
      else return;
    } else return;
    e.preventDefault();
  };

  private movePointer = (e: PointerEvent) => {
    if (this.view.paused) return;
    const rect = this.surface.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointer = { x, z: y };
    if (this.view.game.phase === 'plan') {
      if (this.keyboardCursor && e.type === 'pointermove' && !e.movementX && !e.movementY) return;
      this.keyboardCursor = false;
      this.point(this.stage.rig.anchor(x, y, !this.view.tool));
    } else if (this.drag === e.pointerId) {
      this.view.skip = true;
      this.focusYaw = null;
      this.view.yaw -= e.movementX * .0082;
    }
  };

  private press = (e: PointerEvent) => {
    if (this.view.paused) return;
    this.sound.unlock();
    this.surface.focus({ preventScroll: true });
    this.movePointer(e);
    if (this.view.game.phase === 'plan') {
      if (e.button === 2) this.action('inspect');
      else if (e.button === 0) this.accept();
    } else if (this.view.game.phase === 'fight') {
      this.surface.setPointerCapture(e.pointerId);
      if (e.button === 2) this.drag = e.pointerId;
      if (e.button === 0) this.firing = true;
    }
  };

  private release = (e: PointerEvent) => {
    if (e.pointerId === this.drag) this.drag = null;
    this.firing = false;
  };

  private readInput(): Controls {
    const v = this.view;
    const down = (key: string, arrow?: string) => this.held.has(key) || !!(arrow && this.held.has(arrow)) ? 1 : 0;
    const side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    const back = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp');
    const turn = down('KeyQ') - down('KeyE');
    if (turn) this.focusYaw = null;
    v.yaw += turn * STEP * 2.826;
    if (this.focusYaw !== null) {
      const delta = wrap(this.focusYaw - v.yaw);
      const step = v.reduced ? delta : clamp(delta, -.353, .353);
      v.yaw += step;
      if (step === delta) this.focusYaw = null;
    }
    const input: Controls = {
      x: side * Math.cos(v.yaw) + back * Math.sin(v.yaw),
      z: back * Math.cos(v.yaw) - side * Math.sin(v.yaw),
      fire: this.firing || this.held.has('KeyF'),
      vault: this.leap > 0, ring: this.ring > 0,
    };
    if (this.firing && this.pointer) {
      const target = aim(this.stage.rig, v.game.fight!, this.pointer.x, this.pointer.z);
      if (target !== undefined) input.target = target;
    }
    return input;
  }

  private advance(dt: number) {
    const v = this.view;
    const { game } = v;
    const b = game.fight!;
    this.bank += dt;
    while (this.bank >= STEP && !b.done) {
      v.controls = this.readInput();
      b.tick(v.controls);
      if (v.controls.vault) this.leap = b.hero.air || b.events.some(e => e.type === 'miss') ? 0 : this.leap - STEP;
      if (v.controls.ring) this.ring = !b.hero.bell ? 0 : this.ring - STEP;
      for (const e of b.events) {
        this.sound.play(e);
        this.stage.effect(e, v.reduced);
      }
      this.bank -= STEP;
      if (b.done) {
        this.delay = b.life === 0 || game.book.wave === 18 ? 2 : 1.25;
        this.refresh();
      }
    }
    v.alpha = b.done ? 1 : this.bank / STEP;
    this.sound.frame(b);
    if (b.done) {
      this.delay -= dt;
      if (this.delay <= 0) {
        game.settle();
        this.resetInput();
        this.clearTool();
        this.save();
        this.repaint = 1.1;
        if (game.fight === null) this.stage.reset();
        this.refresh();
      }
    }
    this.update += dt;
    if (this.update > CAST_PERIOD / 3) {
      this.update = 0;
      this.refresh();
    }
  }

  private frame = (now: number) => {
    if (this.gone || document.hidden) return;
    try {
      const elapsed = this.previous ? clamp((now - this.previous) / 1000, 0, .18) : 0;
      const v = this.view;
      this.previous = now;
      if (this.notice && this.until <= now) {
        this.notice = '';
        this.refresh();
      }
      const dt = v.paused ? 0 : elapsed;
      const live = v.game.phase === 'fight';
      const idle = v.game.phase === 'draft' && v.game.book.wave === 1 && !v.reduced;
      if (live && !v.paused) this.advance(dt);
      if (this.repaint > 0 || (!v.paused && (live || idle || this.stage.rig.moving))) {
        this.repaint = Math.max(0, this.repaint - elapsed);
        this.stage.frame(v, dt);
        overlay(this.context, v, this.stage.rig, this.stage.effects);
      }
      this.raf = requestAnimationFrame(this.frame);
    } catch (error) {
      console.error(error);
      this.fail('The scene stopped. Retry from your last planning checkpoint.');
    }
  };

  private fail(message: string) {
    this.dispose();
    this.fault(message);
  }

  dispose() {
    if (this.gone) return;
    this.gone = true;
    this.events.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.raf);
    this.sound.dispose();
    this.stage.dispose();
  }
}

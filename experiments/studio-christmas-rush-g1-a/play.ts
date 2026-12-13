import { castList, choose, clock, start, step, target, type Choice, type Cue, type Game, type Point } from './core.ts';
import { renderer } from './renderer.ts';
import { music } from './sound.ts';

type Panel = 'board' | 'pause' | 'bookmark' | 'playtest';
export type Scene = 'intro' | 'active' | 'choice' | 'lost' | 'won' | Exclude<Panel, 'board'>;

export function view(g: Game, scene: Scene, muted = false) {
  return {
    scene, hero: g.hero, muted, time: clock(g), hp: g.hp, max: g.max, xp: g.xp, level: g.level, target: target(g), kills: g.kills, returns: g.returns,
    seed: g.seed, demo: g.demo, choices: g.choices.slice(), history: g.history.slice(), status: g.status
  };
}
export type View = ReturnType<typeof view>;
export function readSeed() {
  const s = new URLSearchParams(location.search).get('seed');
  return s !== null && /^\d{1,10}$/.test(s) && Number(s) <= 4294967295 ? Number(s) : crypto.getRandomValues(new Uint32Array(1))[0]!;
}

export function play(canvas: HTMLCanvasElement, initial: number, refresh: (s: View) => void) {
  const drawing = renderer(canvas), sound = music();
  const keys = new Set<string>();
  const controls = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
  const container = canvas.parentElement!;
  let game = start(initial), panel: Panel = 'board', intro = true, muted = false;
  let request = 0, accumulator = 0, last = 0, signature = '';
  let padPressed: boolean[] = [];
  let pausedFromBlur = false;
  let padsSupported = true;
  function scene(): Scene {
    if (panel !== 'board') return panel;
    if (intro) return 'intro';
    if (game.status !== 'play') return game.status;
    return game.choices.length ? 'choice' : 'active';
  }
  function sync() {
    const next = [scene(), game.hero, muted, Math.floor(game.ticks / 60), game.hp, game.xp, game.level, game.seed, game.demo, game.kills, game.choices.join(',')].join('/');
    if (signature !== next) {
      signature = next;
      refresh(view(game, scene(), muted));
    }
  }
  function emit(c: Cue, p: Point) {
    sound.cue(c);
    if (c !== 'rush' && c !== 'lose' && c !== 'warn' && c !== 'seal') drawing.effect(c, p);
  }
  function showField() {
    const box = container.getBoundingClientRect();
    if (box.height <= innerHeight && (box.top < 0 || box.bottom > innerHeight)) {
      container.scrollIntoView({ block: 'end' });
    }
    canvas.focus({ preventScroll: true });
  }
  function menu(p: Panel) {
    sound.unlock();
    keys.clear();
    panel = panel === p ? 'board' : p;
    if (p === 'pause' && (intro || game.status !== 'play' || game.choices.length)) panel = 'board';
    sound.cue(panel === 'board' ? 'play' : 'pause');
    sound.quiet(panel !== 'board');
    if (scene() === 'active') showField();
    sync();
  }
  function resume() {
    panel = 'board'; intro = false; keys.clear();
    sound.unlock(); sound.quiet(false); sound.cue('play');
    showField();
    sync();
  }
  function pick(k: Choice) {
    if (scene() !== 'choice' || !game.choices.includes(k)) return;
    sound.unlock();
    choose(game, k);
    sound.cue('buy');
    drawing.effect('buy', game);
    sound.quiet(false);
    showField();
    sync();
  }
  function load(g: Game, pause = true) {
    drawing.reset();
    game = g;
    intro = false;
    keys.clear();
    accumulator = 0;
    panel = pause ? 'pause' : 'board';
    signature = '';
    if (!pause) resume();
    else { showField(); sound.quiet(true); sound.cue('tap'); sync(); }
  }
  function startOver(seconds: number, newSeed = false) {
    sound.unlock();
    load(start(newSeed ? crypto.getRandomValues(new Uint32Array(1))[0]! : game.seed, seconds, game.hero), !!seconds);
  }
  function nextHero(direction: number) {
    const i = castList.indexOf(game.hero);
    game = start(game.seed, 0, castList[(i + direction + castList.length) % castList.length]);
    intro = true; panel = 'board';
    keys.clear(); drawing.reset();
    sound.unlock(); sound.quiet(false); sound.cue('tap');
    sync();
  }
  function mute() {
    muted = !muted;
    sound.mute(muted);
    if (!muted) sound.cue('tap');
    sync();
  }
  function toggle() {
    if (panel !== 'board') menu('board');
    else if (scene() === 'active') menu('pause');
    else if (scene() === 'intro') resume();
  }
  function press(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    const code = e.code;
    if ((code === 'Space' || code === 'Enter') && e.target instanceof HTMLButtonElement) return;
    if (scene() === 'intro' && (code === 'KeyQ' || code === 'KeyE')) {
      if (!e.repeat) nextHero(code === 'KeyQ' ? -1 : 1);
      return;
    }
    if (controls.includes(code) && (scene() === 'active' || scene() === 'intro')) {
      e.preventDefault();
      if (scene() === 'intro') resume();
      keys.add(code); return;
    }
    if (e.repeat) return;
    if (['Escape', 'KeyP', 'Space'].includes(code)) { e.preventDefault(); toggle(); }
    if (code === 'KeyB') menu('bookmark');
    if (code === 'KeyM') mute();
    if (scene() === 'choice') {
      const idx = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
      const choice = game.choices[idx];
      if (choice) pick(choice);
    }
  }
  function release(e: KeyboardEvent) { keys.delete(e.code); }
  function blur() {
    keys.clear();
    pausedFromBlur = true;
    if (scene() === 'active') {
      panel = 'pause'; sound.quiet(true); sync();
    }
  }
  function focus() { pausedFromBlur = false; }
  function visibility() { if (document.hidden) blur(); else focus(); }
  function click(e: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    drawing.effect('tap', drawing.worldPoint(e.clientX - box.left, e.clientY - box.top));
    sound.unlock();
    sound.cue('tap');
    canvas.focus({ preventScroll: true });
  }
  function gamepad() {
    let pad: Gamepad | null | undefined;
    if (padsSupported) {
      try { pad = navigator.getGamepads?.().find(v => v?.connected); }
      catch { padsSupported = false; }
    }
    if (!pad || pausedFromBlur) {
      padPressed = [];
      return { x: 0, y: 0 };
    }
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    const len = Math.hypot(x, y);
    const btn = pad.buttons.map(b => b.pressed);
    const just = (i: number) => btn[i] && !padPressed[i];
    if (scene() === 'intro' && (just(4) || just(5))) nextHero(just(4) ? -1 : 1);
    else if (just(9)) toggle();
    else if (just(1) && panel !== 'board') menu('board');
    else if (scene() === 'intro' && (len > .24 || just(0))) resume();
    else if (scene() !== 'active' && scene() !== 'intro') {
      const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button:not(:disabled)'));
      const idx = items.findIndex(el => el === document.activeElement);
      if (just(0)) items[Math.max(0, idx)]?.click();
      else if (just(12) || just(13) || just(14) || just(15)) {
        items[idx < 0 ? 0 : (idx + ((just(12) || just(14)) ? -1 : 1) + items.length) % items.length]?.focus();
      }
    }
    padPressed = btn;
    const factor = len > .17 ? Math.min(1, (len - .17) / .83) / len : 0;
    return { x: x * factor, y: y * factor };
  }
  function frame(now: number) {
    const elapsed = Math.min(100, Math.max(0, now - (last || now))) * .06;
    last = now;
    const pad = gamepad();
    const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    const x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    const y = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
    if (scene() === 'active') {
      accumulator += elapsed;
      while (accumulator >= 1 && scene() === 'active') {
        step(game, x || y ? x : pad.x, x || y ? y : pad.y, emit);
        sound.tick(game); accumulator--;
      }
      if (scene() !== 'active') {
        keys.clear();
        sound.quiet(game.choices.length > 0);
      }
      sync();
    } else accumulator = 0;
    drawing.render(game, panel === 'board' && !game.choices.length ? elapsed : 0, intro);
    request = requestAnimationFrame(frame);
  }
  const observer = new ResizeObserver(() => drawing.resize());
  observer.observe(canvas);
  window.addEventListener('keydown', press);
  window.addEventListener('keyup', release);
  window.addEventListener('blur', blur);
  window.addEventListener('focus', focus);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('pointerdown', click);
  request = requestAnimationFrame(frame);
  function stop() {
    cancelAnimationFrame(request);
    observer.disconnect();
    window.removeEventListener('keydown', press);
    window.removeEventListener('keyup', release);
    window.removeEventListener('blur', blur);
    window.removeEventListener('focus', focus);
    document.removeEventListener('visibilitychange', visibility);
    canvas.removeEventListener('pointerdown', click);
    sound.close();
  }
  return { nextHero, resume, pick, menu, mute, startOver, load, stop, snapshot: () => game, back: () => menu('board') };
}

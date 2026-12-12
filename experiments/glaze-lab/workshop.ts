import { createStudio } from './ceramics.ts';
import { createCulture, encode, print } from './core.ts';
import type { Settings, Tool } from './core.ts';
import { height, stroke, width } from './field.ts';
import type { Point } from './field.ts';
import { makeSound } from './sound.ts';

type Controls = { settings: Settings; playing: boolean; spin: boolean; tile: boolean; tool: Tool; radius: number };
type Callbacks = {
  fallback: () => void;
  history: (available: boolean) => void;
  manualTurn: () => void;
  message: (text: string) => void;
};

export function workshop(host: HTMLDivElement, cursor: HTMLDivElement, ui: Callbacks) {
  const canvas = document.createElement('canvas');
  const proof = document.createElement('canvas');
  const bytes = new Uint8Array(width * height);
  const sound = makeSound();
  let studio: ReturnType<typeof createStudio> | undefined;
  let culture: ReturnType<typeof createCulture> | undefined;
  let controls: Controls | undefined;
  let dirty = true, visible = true, disposed = false;
  let turn = 0, last = 0, frame = 0;
  let sampleLength = 0, elapsed = 0, quality = 1;
  let previous: Point | undefined;
  let active: number | undefined;
  let x = .5, y = .5;
  let w = 1, h = 1;
  const urls = new Set<string>();

  function fallback() {
    studio?.dispose();
    studio = undefined;
    canvas.remove();
    cursor.style.opacity = '1';
    host.prepend(proof);
    ui.fallback();
    dirty = true;
    schedule();
  }
  try {
    host.prepend(canvas);
    studio = createStudio(canvas, bytes, fallback);
  } catch { fallback(); }

  function tileSize() { return Math.min(w / 1.07, 2 * Math.max(h - 230, 96)); }
  function qualityForMotion(dt: number, moving: boolean) {
    // Reduce fragment work on slower GPUs. Return to full resolution for stills.
    if (moving && dt) {
      elapsed += dt;
      if (++sampleLength < 24) return;
    }
    const next = !moving ? 1 : sampleLength && elapsed / sampleLength > .022 ? .8 : quality;
    elapsed = sampleLength = 0;
    if (quality !== next) {
      quality = next;
      studio?.resize(w, h, quality);
    }
  }
  function resize() {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    quality = 1;
    elapsed = sampleLength = 0;
    studio?.resize(w, h, quality);
    proof.style.transform = 'translateY(-38px)';
    proof.style.width = tileSize() + 'px';
    proof.style.height = tileSize() / 2 + 'px';
    schedule();
  }

  function rasterize(target: HTMLCanvasElement, scale: number) {
    if (!controls) return;
    const data = print(bytes, controls.settings, scale);
    target.width = width * scale;
    target.height = height * scale;
    const ctx = target.getContext('2d');
    if (!ctx) throw new Error('No 2D context.');
    ctx.putImageData(new ImageData(data, target.width, target.height), 0, 0);
  }

  function schedule() {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number) {
    frame = 0;
    if (!controls || !visible || document.hidden) return;
    const { settings, playing, spin, tile } = controls;
    culture ??= createCulture(settings);
    const dt = last ? Math.min((time - last) / 1000, .08) : 0;
    last = time;
    if (playing && culture.advance(dt)) dirty = true;
    const turning = spin && !tile && studio && active === undefined;
    if (turning) turn += dt * .26;
    if (dirty) encode(culture.field, bytes);
    if (studio) {
      qualityForMotion(dt, playing || !!turning);
      const point = cursor.hidden ? undefined : pick();
      studio.cursor(point, controls.radius);
      cursor.style.opacity = point ? '0' : '1';
      studio.render(turn, dirty);
    }
    else if (dirty) rasterize(proof, playing ? 2 : 5);
    dirty = false;
    if (playing || turning) schedule();
    else last = 0;
  }

  function pick() {
    if (studio) return studio.pick(x, y);
    const size = tileSize();
    const u = .5 + (x - .5) * w / size;
    const v = .5 + ((y - .5) * h + 38) / (size / 2);
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return { x: u * width - .5, y: v * height - .5 };
  }
  function brush(start: boolean) {
    if (!controls || !culture) return;
    const point = pick();
    if (!point) { previous = undefined; return; }
    if (start) { culture.remember(); ui.history(true); }
    const erase = controls.tool === 'Erase';
    stroke(culture.field, previous ?? point, point, controls.radius, erase, !controls.tile);
    previous = point;
    dirty = true;
    sound.tap((erase ? 220 : 440) * [1, 1.125, 1.25, 1.5, 1.67][Math.min(4, Math.floor(5 * (1 - y)))]!, true);
    schedule();
  }
  function showPointer() {
    if (!controls) return;
    cursor.hidden = false;
    if (studio) schedule();
    cursor.style.left = 100 * x + '%';
    cursor.style.top = 100 * y + '%';
    cursor.style.width = Math.max(12, tileSize() * controls.radius / width * (controls.tile ? 2 : 4)) + 'px';
  }

  function moveTo(e: PointerEvent) {
    const box = host.getBoundingClientRect();
    x = (e.clientX - box.left) / box.width;
    y = (e.clientY - box.top) / box.height;
  }
  function down(e: PointerEvent) {
    if (!controls || e.button !== 0 || active !== undefined) return;
    moveTo(e);
    if (controls.tool === 'Turn') ui.manualTurn();
    else if (!pick()) { ui.message(controls.tile ? 'Start your stroke inside the tile.' : 'Paint on the glazed wall or switch to Tile.'); return; }
    host.focus({ preventScroll: true });
    active = e.pointerId;
    host.setPointerCapture(active);
    if (controls.tool !== 'Turn') { showPointer(); brush(true); }
  }
  function move(e: PointerEvent) {
    if (!controls || (active !== undefined && e.pointerId !== active)) return;
    const old = x;
    moveTo(e);
    if (controls.tool !== 'Turn') {
      showPointer();
      if (active !== undefined) brush(false);
    } else if (active !== undefined) {
      turn += (x - old) * w / Math.min(w, h) * 5;
      sound.tap(196, true);
      schedule();
    }
  }
  function end(e?: PointerEvent | FocusEvent) {
    if (e && 'pointerId' in e && e.pointerId !== active) return;
    if (active !== undefined && host.hasPointerCapture(active)) host.releasePointerCapture(active);
    active = undefined;
    previous = undefined;
    leave();
  }
  function leave() {
    if (active === undefined && !cursor.hidden) {
      cursor.hidden = true;
      schedule();
    }
  }
  function key(e: KeyboardEvent) {
    if (!controls || active !== undefined) return;
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    const paint = e.key === ' ' || e.key === 'Enter';
    if (!dx && !dy && !paint) return;
    e.preventDefault();
    if (controls.tool === 'Turn') {
      ui.manualTurn();
      turn += (dx || dy || 1) * Math.PI / 12;
      sound.tap(196, true);
      schedule();
    } else {
      if (cursor.hidden) { x = .5; y = .5; }
      const step = e.shiftKey ? 3 : 12;
      x = Math.max(0, Math.min(1, x + step * dx / w));
      y = Math.max(0, Math.min(1, y + step * dy / h));
      showPointer();
      if (paint && !e.repeat) {
        if (pick()) brush(true);
        else ui.message('Move the circle onto the design first.');
        previous = undefined;
      }
    }
  }

  function sleep() {
    end();
    cancelAnimationFrame(frame);
    frame = last = 0;
    sound.stop();
  }
  function visibility() { if (document.hidden) sleep(); else schedule(); }
  const observer = new ResizeObserver(resize);
  const viewport = new IntersectionObserver(([entry]) => {
    visible = !!entry?.isIntersecting;
    if (visible) schedule(); else sleep();
  });
  observer.observe(host);
  viewport.observe(host);
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerup', end);
  host.addEventListener('pointercancel', end);
  host.addEventListener('lostpointercapture', end);
  host.addEventListener('pointerleave', leave);
  host.addEventListener('blur', end);
  host.addEventListener('keydown', key);
  document.addEventListener('visibilitychange', visibility);
  resize();
  return {
    sound,
    update(next: Controls) {
      if (controls?.settings.seed !== next.settings.seed || controls.settings.recipe !== next.settings.recipe) {
        culture = undefined;
        ui.history(false);
        turn = 0;
        end();
      }
      if (controls?.tool !== next.tool || controls.tile !== next.tile) end();
      if (controls?.playing !== next.playing) last = 0;
      controls = next;
      studio?.configure(next.settings, next.tile);
      dirty = true;
      schedule();
    },
    edit(action: 'Undo' | 'Clear' | 'Reset') {
      if (!culture) return;
      end();
      culture.edit(action);
      if (action === 'Reset') turn = 0;
      ui.history(culture.canUndo);
      sound.tap({ Clear: 196, Undo: 294, Reset: 392 }[action]);
      dirty = true;
      schedule();
    },
    async download() {
      if (!culture || !controls) throw new Error('Waiting for the first draw.');
      const image = document.createElement('canvas');
      const name = 'glaze-' + controls.settings.recipe + '-' + controls.settings.ink + '.png';
      encode(culture.field, bytes);
      rasterize(image, 16);
      const file = await new Promise<Blob | null>(resolve => image.toBlob(resolve));
      if (!file) throw new Error('Could not encode.');
      if (disposed) return;
      const url = URL.createObjectURL(file);
      urls.add(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      // Keep one previous link alive for browsers that start downloads later.
      if (urls.size > 2) {
        const oldest = urls.values().next().value!;
        URL.revokeObjectURL(oldest);
        urls.delete(oldest);
      }
      sound.tap(659);
    },
    dispose() {
      disposed = true;
      sleep();
      observer.disconnect();
      viewport.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', end);
      host.removeEventListener('pointercancel', end);
      host.removeEventListener('lostpointercapture', end);
      host.removeEventListener('pointerleave', leave);
      host.removeEventListener('blur', end);
      host.removeEventListener('keydown', key);
      sound.dispose();
      studio?.dispose();
      canvas.remove();
      proof.remove();
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}

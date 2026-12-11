// Focused production integration, viewport, and actual-draw diagnostics.
// Run after npm run check: node --import tsx experiments/mosslight-pack/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { act, createGame, items, snapshot } from './core.ts';
import type { Action } from './core.ts';
import { simulate } from './simulate.ts';

interface AudioProbe { analyser: AnalyserNode; context: AudioContext; starts: number; contexts: number; peak: number; state: string }
interface MotionProbe { jar: number[]; image: string | null }
async function resetAudio(page: Page) {
  await page.evaluate(() => { const probe = (window as Window & { mosslightAudio?: AudioProbe }).mosslightAudio; if (probe) probe.peak = 0; });
}
async function audioSignal(page: Page) {
  return page.evaluate(async () => {
    const probe = (window as Window & { mosslightAudio?: AudioProbe }).mosslightAudio;
    if (!probe) return { peak: 0, rms: 0, starts: 0 };
    const values = new Float32Array(probe.analyser.fftSize);
    let peak = 0; let square = 0; let samples = 0;
    const end = performance.now() + 900;
    const deadline = performance.now() + 4000;
    const audioEnd = probe.context.currentTime + .52;
    while (performance.now() < end || probe.context.currentTime < audioEnd && performance.now() < deadline) {
      probe.analyser.getFloatTimeDomainData(values);
      for (const value of values) { peak = Math.max(peak, Math.abs(value)); square += value * value; samples++; }
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    return { peak: Math.max(peak, probe.peak), rms: Math.sqrt(square / samples), starts: probe.starts, state: probe.state, audioTime: probe.context.currentTime };
  });
}

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function bounds(page: Page, label: string) {
  await page.evaluate(() => scrollTo(0, 0));
  const value = await page.locator('[data-phase]').evaluate((root) => {
    const rect = root.getBoundingClientRect();
    const outside = [...root.querySelectorAll('button, h2')].flatMap((element) => {
      const box = element.getBoundingClientRect();
      return box.width && (box.left < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1 || box.top < 0)
        ? [{ text: element.textContent, box: { top: box.top, bottom: box.bottom, left: box.left, right: box.right } }] : [];
    });
    return { top: rect.top, bottom: rect.bottom, viewport: [innerWidth, innerHeight], outside, horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  console.log(label, JSON.stringify(value));
  check(!value.outside.length && !value.horizontalOverflow && value.top >= 0 && value.bottom <= value.viewport[1]! + 1, `${label}: interface does not fit`);
}
async function clickAction(page: Page, action: Action) {
  await resetAudio(page);
  await page.evaluate(() => { const probe = (window as Window & { mosslightMotion?: MotionProbe }).mosslightMotion; if (probe) { probe.jar = []; probe.image = null; } });
  if (action.type === 'start') await page.getByRole('button', { name: 'Light the lantern' }).click();
  else if (action.type === 'strike' || action.type === 'guard') await page.getByRole('button', { name: action.type === 'strike' ? /^Strike / : /^Guard / }).click();
  else if (action.type === 'use') await page.getByRole('button', { name: action.kind === 'tonic' ? /^Tonic / : /^Spark jar / }).click();
  else if (action.type === 'skip' || action.type === 'next') await page.getByRole('button', { name: 'Leave finds & go' }).click();
  else if (action.type === 'take') {
    await page.getByRole('button', { name: new RegExp(`^${items[action.kind].name} `) }).click();
    if (action.rotated) await page.getByRole('button', { name: `Rotate ${items[action.kind].name}` }).click();
    await page.getByRole('button', { name: `Place ${items[action.kind].name} at column ${action.x + 1}, row ${action.y + 1}`, exact: true }).click();
  } else if (action.type === 'discard' || action.type === 'move') {
    const live = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    const item = live.pack.find((item) => item.id === action.id)!;
    await page.getByRole('button', { name: `${items[item.kind].name}, column ${item.x + 1}, row ${item.y + 1}`, exact: true }).click();
    if (action.type === 'discard') await page.getByRole('button', { name: 'Leave', exact: true }).click();
    else {
      if (action.rotated !== item.rotated) await page.getByRole('button', { name: `Rotate ${items[item.kind].name}` }).click();
      await page.getByRole('button', { name: `Place ${items[item.kind].name} at column ${action.x + 1}, row ${action.y + 1}`, exact: true }).click();
    }
  }
}
const output = '.visual-checks/mosslight-pack';
const server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
let browser: Browser | undefined;
const errors: string[] = [];
try {
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'No preview port');
  const url = `http://127.0.0.1:${address.port}/experiments/mosslight-pack/`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  try {
    await context.addInitScript(() => {
      const state = window as Window & { mosslightDraws?: number[] };
      state.mosslightDraws = [];
      const movement = { jar: [] as number[], image: null as string | null };
      (window as Window & { mosslightMotion?: MotionProbe }).mosslightMotion = movement;
      new MutationObserver((records) => {
        for (const record of records) {
          const host = record.target as HTMLElement;
          const value = host.getAttribute('data-jar-pose');
          if (!value || value === 'none') continue;
          const x = Number(value); movement.jar.push(x);
          if (!movement.image && x > -.5 && x < 1) movement.image = host.querySelector('canvas')?.toDataURL('image/png') ?? null;
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-jar-pose'] });
      const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
      WebGL2RenderingContext.prototype.clear = function (mask) {
        if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
          state.mosslightDraws!.push(performance.now());
          if (state.mosslightDraws!.length > 1500) state.mosslightDraws!.shift();
        }
        clear.call(this, mask);
      };
      const Base = window.AudioContext;
      window.AudioContext = class extends Base {
        constructor(options?: AudioContextOptions) {
          super(options);
          const analyser = this.createAnalyser(); analyser.fftSize = 32768;
          analyser.connect(this.destination);
          Object.defineProperty(this, 'destination', { value: analyser });
          const audioState = window as Window & { mosslightAudio?: AudioProbe };
          const probe: AudioProbe = { analyser, context: this, starts: 0, contexts: (audioState.mosslightAudio?.contexts ?? 0) + 1, peak: 0, state: this.state };
          audioState.mosslightAudio = probe;
          const values = new Float32Array(analyser.fftSize);
          const timer = setInterval(() => {
            if (this.state === 'closed') { clearInterval(timer); return; }
            probe.state = this.state; analyser.getFloatTimeDomainData(values);
            for (const value of values) probe.peak = Math.max(probe.peak, Math.abs(value));
          }, 8);
          const create = this.createOscillator.bind(this);
          this.createOscillator = () => {
            const oscillator = create(); const start = oscillator.start.bind(oscillator);
            oscillator.start = (when?: number) => { probe.starts++; start(when); };
            return oscillator;
          };
        }
      };
    });
    const page = await context.newPage(); page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    check(await page.evaluate(() => !(window as Window & { mosslightAudio?: AudioProbe }).mosslightAudio), 'Audio initialized before activation');
    await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 2);
    for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(size); await bounds(page, `${size.width} ready`);
      await page.screenshot({ path: `${output}/${size.width}-ready.png` });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    const source = await page.locator('[data-cell="3"]').boundingBox();
    const destination = await page.locator('[data-cell="7"]').boundingBox();
    check(source && destination, 'Missing drag cells');
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2); await page.mouse.down();
    await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height / 2, { steps: 8 });
    check(await page.locator('[data-dragging="true"]').count(), 'Direct packing has no moving item');
    await page.screenshot({ path: `${output}/drag-intermediate.png` });
    await resetAudio(page); await page.mouse.up();
    const dragged = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    check(dragged.pack.find((item) => item.id === 3)?.y === 1 && dragged.turns === 0, 'Drag did not reach the free packing rule');
    const packAudio = await audioSignal(page); console.log('Packing audio PCM', JSON.stringify(packAudio));
    check(packAudio.peak > .001, 'Packing produced no audio output');
    const blocked = await page.locator('[data-cell="1"]').boundingBox(); check(blocked, 'Missing occupied drag target');
    await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height / 2); await page.mouse.down();
    await page.mouse.move(blocked.x + blocked.width / 2, blocked.y + blocked.height / 2, { steps: 8 }); await page.mouse.up();
    const rejected = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    check(JSON.stringify(rejected.pack) === JSON.stringify(dragged.pack), 'Invalid drag changed packing');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await clickAction(page, { type: 'move', id: 3, x: 3, y: 0, rotated: false });
    const beforeMove = await page.locator('[data-packed="1"]').boundingBox();
    await page.getByRole('button', { name: 'Trail blade, column 1, row 1', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate Trail blade', exact: true }).click();
    await page.getByRole('button', { name: 'Place Trail blade at column 2, row 3', exact: true }).focus();
    await page.keyboard.press('Enter');
    const duringMove = await page.locator('[data-packed="1"]').boundingBox();
    await page.waitForTimeout(310);
    const afterMove = await page.locator('[data-packed="1"]').boundingBox();
    check(beforeMove && duringMove && afterMove && duringMove.y > beforeMove.y && duringMove.y < afterMove.y, 'Keyboard/tap placement snapped instead of travelling');
    console.log('Packing transfer', JSON.stringify({ beforeMove, duringMove, afterMove }));
    const rotated = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    check(rotated.pack[0]?.rotated && rotated.turns === 0, 'Rotate/move did not reach the free inventory rules');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole('button', { name: 'Trail blade, column 2, row 3', exact: true }).click();
    await bounds(page, 'small phone selected packed item');
    await page.screenshot({ path: `${output}/selected-packed-item.png` });
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await clickAction(page, { type: 'move', id: 1, x: 0, y: 0, rotated: false });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole('button', { name: 'Light the lantern' }).focus(); await page.keyboard.press('Enter');
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'combat', 'Keyboard start did not reach production rules');
    await page.waitForFunction(() => document.querySelector('[data-foe-pose]')?.getAttribute('data-foe-pose') === '1.550');
    await clickAction(page, { type: 'move', id: 3, x: 3, y: 1, rotated: false });
    const freeMove = await page.evaluate(async () => {
      const positions: number[] = []; const deadline = performance.now() + 620;
      while (performance.now() < deadline) { positions.push(Number(document.querySelector('[data-foe-pose]')?.getAttribute('data-foe-pose'))); await new Promise<void>((resolve) => requestAnimationFrame(() => resolve())); }
      return positions;
    });
    check(freeMove.every((x) => x === 1.55), 'Free packing caused an enemy attack animation');
    await resetAudio(page); await page.getByRole('button', { name: /^Strike / }).click();
    await page.waitForFunction(() => Number(document.querySelector('[data-pose]')?.getAttribute('data-pose')) > -1.3);
    await page.screenshot({ path: `${output}/strike-intermediate.png` });
    const strikeAudio = await audioSignal(page); console.log('Strike and retaliation audio PCM', JSON.stringify(strikeAudio));
    check(strikeAudio.peak > .001, 'Strike produced no audio output');
    await page.getByRole('button', { name: 'Sound on', exact: true }).click();
    await page.evaluate(async () => {
      const probe = (window as Window & { mosslightAudio?: AudioProbe }).mosslightAudio!;
      const cleared = probe.context.currentTime + .8;
      const deadline = performance.now() + 4000;
      while (probe.context.currentTime < cleared && performance.now() < deadline) await new Promise<void>((resolve) => setTimeout(resolve, 40));
    });
    await resetAudio(page); await page.getByRole('button', { name: /^Guard / }).click();
    check((await audioSignal(page)).peak < .00001, 'Mute left active sound output');
    await page.getByRole('button', { name: 'Sound off', exact: true }).click();
    await page.getByRole('button', { name: /^Strike / }).click();
    await page.getByRole('button', { name: 'Restart', exact: true }).click();
    await page.waitForTimeout(650);
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'ready', 'Restart left a stale action outcome');
    const route = simulate(731, 'careful'); check(route.game.phase === 'won', 'Reference route did not win');
    let expected = createGame(731);
    let capturedFight = false;
    let capturedLoot = false;
    let capturedSelection = false;
    let capturedCamp = false;
    let jarImage: string | null = null;
    const heard = new Set<string>();
    for (const action of route.trace) {
      await clickAction(page, action);
      expected = act(expected, action);
      const actual = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
      check(JSON.stringify(actual) === JSON.stringify(snapshot(expected)), `UI/rules differ after ${JSON.stringify(action)}`);
      const soundKind = action.type === 'use' ? action.kind : expected.phase === 'won' ? 'win' : action.type;
      if (soundKind === 'bomb' && !heard.has('bomb')) {
        await page.waitForTimeout(400);
        const travel = await page.evaluate(() => (window as Window & { mosslightMotion?: MotionProbe }).mosslightMotion!);
        check(new Set(travel.jar).size > 1 && travel.jar.some((x) => x > -1.2 && x < 1.55), `Thrown jar did not visibly travel between actors: ${JSON.stringify(travel.jar)}`);
        jarImage = travel.image;
        console.log('Jar intermediate positions', JSON.stringify(travel.jar));
      }
      if (['guard', 'tonic', 'bomb', 'win'].includes(soundKind) && !heard.has(soundKind)) {
        const signal = await audioSignal(page); check(signal.peak > .001, `${soundKind} produced no audio output`);
        console.log(`${soundKind} audio PCM`, JSON.stringify(signal)); heard.add(soundKind);
      }
      if (expected.phase === 'combat' && !capturedFight) {
        capturedFight = true; await bounds(page, 'desktop combat'); await page.screenshot({ path: `${output}/combat.png` });
        await page.waitForTimeout(600);
        const first = await page.locator('canvas').screenshot(); await page.waitForTimeout(180);
        check(!first.equals(await page.locator('canvas').screenshot()), 'Rendered animated pixels did not change');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          for (let i = 0; i < 121; i++) await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const draws = ((window as Window & { mosslightDraws?: number[] }).mosslightDraws ?? []).filter((time) => time >= start);
          const intervals = draws.slice(1).map((time, i) => time - draws[i]!).sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], sampleMs: performance.now() - start, renderedFrames: draws.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1), over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0), quality: document.querySelector('[data-quality]')?.getAttribute('data-quality') ?? 'full' };
        });
        check(metrics.renderedFrames > 80, 'Incomplete actual-draw sample'); console.log('Animation', JSON.stringify(metrics));
        await page.getByRole('button', { name: 'Pause motion' }).click();
        await page.waitForTimeout(180);
        const frozen = await page.locator('canvas').screenshot(); await page.waitForTimeout(130);
        check(frozen.equals(await page.locator('canvas').screenshot()), 'Paused room changed pixels');
        for (const size of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
          await page.setViewportSize(size); await bounds(page, `${size.width} combat`); await page.screenshot({ path: `${output}/${size.width}-combat.png` });
        }
        await page.setViewportSize({ width: 1366, height: 768 });
        await page.getByRole('button', { name: 'Resume motion' }).click();
      }
      if (expected.phase === 'loot' && !capturedLoot) {
        capturedLoot = true;
        await page.setViewportSize({ width: 390, height: 844 }); await bounds(page, 'phone loot');
        await page.screenshot({ path: `${output}/phone-loot.png` }); await page.setViewportSize({ width: 1366, height: 768 });
      }
      if (expected.phase === 'loot' && !capturedSelection) {
        capturedSelection = true;
        await page.getByRole('button', { name: /^Amber relic / }).click();
        await page.setViewportSize({ width: 360, height: 740 }); await bounds(page, 'small phone selected find');
        await page.screenshot({ path: `${output}/selected-find.png` });
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await page.setViewportSize({ width: 1366, height: 768 });
      }
      if (expected.phase === 'camp' && !capturedCamp) { capturedCamp = true; await bounds(page, 'refuge'); }
    }
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'won', 'Complete production UI run did not win');
    check(heard.has('tonic') && heard.has('bomb') && heard.has('guard') && heard.has('win'), 'Reference run missed a core audio action');
    if (jarImage) {
      const capture = await context.newPage();
      try { await capture.goto(jarImage); await capture.locator('img').screenshot({ path: `${output}/jar-intermediate.png` }); }
      finally { await capture.close(); }
    }
    await page.getByRole('button', { name: 'Full view', exact: true }).click();
    check(await page.locator('[data-phase]').evaluate((element) => element.getBoundingClientRect().top === 0), 'Full view did not expand');
    await page.getByRole('button', { name: 'Exit full view', exact: true }).click();
    for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(size); await bounds(page, `${size.width} won`); await page.screenshot({ path: `${output}/${size.width}-won.png` });
    }
    await page.getByRole('button', { name: 'Retry route', exact: true }).click();
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'ready', 'Retry did not reset');
    await page.getByRole('button', { name: 'Light the lantern' }).click();
    for (let i = 0; i < 80 && await page.locator('[data-phase]').getAttribute('data-phase') === 'combat'; i++) await page.getByRole('button', { name: /^Guard / }).click();
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'lost', 'Endless guarding did not lose');
    await bounds(page, 'small phone lost'); await page.screenshot({ path: `${output}/lost.png` });
    await page.getByRole('button', { name: 'New route', exact: false }).click();
    const next = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    check(next.seed !== 731 && next.health === 25 && next.turns === 0, 'New route did not reset seed and state');
    await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
    await page.getByRole('alert').filter({ hasText: 'graphics connection' }).waitFor();
  } finally { await context.close(); }
  const fallback = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await fallback.addInitScript(() => {
      const getContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as typeof HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
        if (kind === 'webgl2') return null;
        return getContext.call(this, kind, options);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    const page = await fallback.newPage(); await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Resume motion' }).waitFor();
    await page.getByRole('button', { name: 'Light the lantern' }).click();
    await page.getByRole('button', { name: /^Strike / }).click();
    check((JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>).turns === 1, 'Rules failed without WebGL');
    await bounds(page, 'GPU fallback combat'); await page.screenshot({ path: `${output}/fallback.png` });
  } finally { await fallback.close(); }
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  try {
    const page = await touch.newPage(); await page.goto(url, { waitUntil: 'networkidle' });
    const from = await page.locator('[data-cell="3"]').boundingBox();
    const to = await page.locator('[data-cell="7"]').boundingBox(); check(from && to, 'Touch drag cells missing');
    const session = await touch.newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x + from.width / 2, y: from.y + from.height / 2 }] });
    for (let i = 1; i <= 8; i++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + from.width / 2 + (to.x - from.x) * i / 8, y: from.y + from.height / 2 + (to.y - from.y) * i / 8 }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const state = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
    check(state.pack.find((item) => item.id === 3)?.y === 1 && state.turns === 0, 'Emulated touch drag did not move the item');
    await bounds(page, 'touch drag with reduced motion');
    await page.screenshot({ path: `${output}/touch-packing.png` });
    await page.getByRole('button', { name: 'Light the lantern' }).tap();
    check(await page.locator('[data-phase]').getAttribute('data-phase') === 'combat', 'A completed drag swallowed the following touch action');
  } finally { await touch.close(); }
  const thumbnail = await browser.newContext({ viewport: { width: 640, height: 400 } });
  try {
    const page = await thumbnail.newPage();
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    const source = await page.locator('a[href$="/mosslight-pack/"] img').getAttribute('src');
    check(source, 'Missing gallery thumbnail');
    await page.goto(new URL(source, page.url()).href, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await thumbnail.close(); }
  check(!errors.length, errors.join('\n'));
  console.log('Complete DOM-controlled win/loss, packing, consumables, keyboard start, restart/new route, viewport fit, actual draws, motion pause, and GPU fallback passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

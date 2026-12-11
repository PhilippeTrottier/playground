// Focused production integration, viewport, and actual-draw diagnostics.
// Run after npm run check: node --import tsx experiments/mosslight-pack/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { act, createGame, items, snapshot } from './core.ts';
import type { Action } from './core.ts';
import { simulate } from './simulate.ts';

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
      const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
      WebGL2RenderingContext.prototype.clear = function (mask) {
        if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
          state.mosslightDraws!.push(performance.now());
          if (state.mosslightDraws!.length > 1500) state.mosslightDraws!.shift();
        }
        clear.call(this, mask);
      };
    });
    const page = await context.newPage(); page.setDefaultTimeout(10_000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 2);
    for (const size of [{ width: 1366, height: 768 }, { width: 390, height: 844 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(size); await bounds(page, `${size.width} ready`);
      await page.screenshot({ path: `${output}/${size.width}-ready.png` });
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await clickAction(page, { type: 'move', id: 1, x: 1, y: 2, rotated: true });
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
    await page.getByRole('button', { name: /^Strike / }).click();
    await page.waitForFunction(() => Number(document.querySelector('[data-pose]')?.getAttribute('data-pose')) > -1.3);
    await page.getByRole('button', { name: 'Restart', exact: true }).click();
    const route = simulate(731, 'careful'); check(route.game.phase === 'won', 'Reference route did not win');
    let expected = createGame(731);
    let capturedFight = false;
    let capturedLoot = false;
    let capturedSelection = false;
    let capturedCamp = false;
    for (const action of route.trace) {
      await clickAction(page, action);
      expected = act(expected, action);
      const actual = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as ReturnType<typeof snapshot>;
      check(JSON.stringify(actual) === JSON.stringify(snapshot(expected)), `UI/rules differ after ${JSON.stringify(action)}`);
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

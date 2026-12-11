// Optional owned-preview integration check; never attaches to the desktop.
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { act, createGame, legalColumns } from './core.ts';
import type { Action, Game } from './core.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: interface bottom ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}
async function submit(page: Page, action: Action) {
  const name = action.type === 'draw' ? /^Draw a card/ : action.type === 'undo' ? /^↶ Undo/ : new RegExp(`^Column ${action.column + 1}:`);
  await page.getByRole('button', { name }).evaluate((button: HTMLButtonElement) => button.click());
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}
async function complete(page: Page, initial: Game) {
  let game = initial;
  for (let move = 0; move < 52 && game.status === 'playing'; move++) {
    const column = legalColumns(game)[0];
    const action: Action = column === undefined ? { type: 'draw' } : { type: 'play', column };
    game = act(game, action);
    await submit(page, action);
  }
  return game;
}

const output = '.visual-checks/sunroom-solitaire';
const server = await preview({
  configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
  build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
});
let browser: Browser | undefined;
const errors: string[] = [];
try {
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No preview port.');
  const url = `http://127.0.0.1:${address.port}/experiments/sunroom-solitaire/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1,
      hasTouch: size.touch, isMobile: size.touch, reducedMotion: 'reduce',
    });
    try {
      await context.addInitScript(`
        globalThis.__sunroomSounds = 0;
        const create = AudioContext.prototype.createOscillator;
        AudioContext.prototype.createOscillator = function() {
          globalThis.__sunroomSounds++;
          return create.call(this);
        };
      `);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await bounds(page, size.height, `${size.name} welcome`);
      await page.screenshot({ path: `${output}/${size.name}-welcome.png` });
      await page.getByRole('button', { name: 'Take a seat' }).click();
      await page.getByRole('button', { name: '✧ Hint' }).click();
      check(await page.locator('button').filter({ hasText: 'TRY' }).count() === 1, 'Hint did not mark a matching card.');
      const firstColumn = legalColumns(createGame(2))[0]!;
      await page.getByRole('button', { name: new RegExp(`^Column ${firstColumn + 1}:`) }).focus();
      await page.keyboard.press('Enter');
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('cleared 1/35'), 'Keyboard play did not reach the rules.');
      await page.getByRole('button', { name: '↶ Undo' }).click();
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('cleared 0/35'), 'Undo failed.');
      await bounds(page, size.height, `${size.name} playing`);
      await page.screenshot({ path: `${output}/${size.name}-playing.png` });
      const finished = await complete(page, createGame(2));
      check(await page.evaluate(() => (window as Window & { __sunroomSounds?: number }).__sunroomSounds) === 0, 'Muted game created sound voices.');
      check(finished.status === 'won', 'Opening deal trace was not a clear.');
      await page.getByRole('heading', { name: 'A clean table. Beautifully played.' }).waitFor();
      await bounds(page, size.height, `${size.name} won`);
      await page.screenshot({ path: `${output}/${size.name}-won.png` });
      await page.getByRole('button', { name: '↶ Undo' }).click();
      check(await page.getByRole('heading', { name: 'A clean table. Beautifully played.' }).count() === 0, 'Post-win undo did not reopen the deal.');
      await page.getByRole('button', { name: 'Replay this deal' }).click();
      let lost = createGame(2);
      while (lost.stock.length && lost.status === 'playing') {
        lost = act(lost, { type: 'draw' });
        await submit(page, { type: 'draw' });
      }
      lost = await complete(page, lost);
      check(lost.status === 'stuck', 'Draw-first trace should be stuck.');
      await page.getByRole('heading', { name: 'Every path has its ending.' }).waitFor();
      await bounds(page, size.height, `${size.name} stuck`);
      await page.screenshot({ path: `${output}/${size.name}-stuck.png` });
      if (size.name === 'short-desktop') {
        await page.getByRole('button', { name: 'Replay this deal' }).click();
        await page.getByRole('button', { name: 'Ⅱ Pause' }).click();
        const paused = await canvas.screenshot();
        await page.waitForTimeout(150);
        check(paused.equals(await canvas.screenshot()), 'Paused table changed pixels.');
        await page.getByRole('button', { name: 'Back to the table' }).click();
        await page.getByRole('button', { name: '♪ Sound off' }).click();
        await page.getByRole('button', { name: '♪ Sound on' }).waitFor();
        await submit(page, { type: 'draw' });
        check(await page.evaluate(() => (window as Window & { __sunroomSounds?: number }).__sunroomSounds) === 1, 'Enabled draw did not create one sound voice.');
        await page.getByRole('button', { name: '♪ Sound on' }).click();
      }
    } finally { await context.close(); }
  }

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  try {
    await context.addInitScript(`
      globalThis.__sunroomDraws = [];
      const clear = WebGL2RenderingContext.prototype.clear;
      WebGL2RenderingContext.prototype.clear = function(mask) {
        if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__sunroomDraws.push(performance.now());
        return clear.call(this, mask);
      };
    `);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Take a seat' }).click();
    await page.waitForTimeout(4500);
    const canvas = page.locator('canvas');
    const before = await canvas.screenshot();
    await submit(page, { type: 'play', column: legalColumns(createGame(2))[0]! });
    await page.waitForTimeout(90);
    const during = await canvas.screenshot();
    await page.waitForTimeout(400);
    check(!before.equals(during) && !during.equals(await canvas.screenshot()), 'Card flight did not change actual rendered pixels.');
    const metrics = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas')!;
      const gl = canvas.getContext('webgl2')!;
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const start = performance.now();
      const times: number[] = [];
      for (let index = 0; index < 151; index++) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
      const draws = ((window as Window & { __sunroomDraws?: number[] }).__sunroomDraws ?? []).filter((time) => time >= start);
      const intervals = draws.slice(1).map((time, index) => time - draws[index]!).sort((a, b) => a - b);
      return {
        gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
        sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length,
        medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1),
        over25ms: intervals.filter((time) => time > 25).length,
        estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
      };
    });
    console.log('Rendered animation diagnostics:', JSON.stringify(metrics));
    check(metrics.renderedFrames > 80, 'Insufficient actual WebGL frames.');
    await page.getByRole('button', { name: 'Ⅱ Pause' }).click();
    const paused = await canvas.screenshot();
    await page.waitForTimeout(150);
    check(paused.equals(await canvas.screenshot()), 'Paused motion changed rendered pixels.');
    await page.getByRole('button', { name: 'Back to the table' }).click();
    await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
    await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
    await bounds(page, 768, 'interrupted graphics');
  } finally { await context.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type === 'webgl2' ? null : get.call(this, type, ...args);
      };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    check(await page.getByRole('button', { name: 'Take a seat' }).isDisabled(), 'Unavailable graphics allowed starting.');
    await bounds(page, 844, 'unsupported graphics');
    await page.screenshot({ path: `${output}/unsupported-graphics.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Initial/play/win/loss bounds, keyboard, hint, draw, undo, replay, pause, sound toggle, rendered card flights, and GPU interruption passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

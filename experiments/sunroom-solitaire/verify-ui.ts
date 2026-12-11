// Purposeful integration checks against an owned headless production preview.
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { act, createGame, legalColumns } from './core.ts';
import type { Action, Game } from './core.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const output = '.visual-checks/sunroom-solitaire';
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('[data-snapshot]').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: interface bottom ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}
async function submit(page: Page, action: Action) {
  const name = action.type === 'draw' ? /^Draw a card/ : action.type === 'undo' ? /^↶ Undo$/ : new RegExp(`^Column ${action.column + 1}:`);
  await page.getByRole('button', { name }).click();
}
async function complete(page: Page, initial: Game, audible = false) {
  let game = initial;
  for (let move = 0; move < 52 && game.status === 'playing'; move++) {
    const column = legalColumns(game)[0];
    const action: Action = column === undefined ? { type: 'draw' } : { type: 'play', column };
    game = act(game, action);
    if (audible) await cue(page, 2 + (game.status === 'won' ? 4 : game.status === 'stuck' ? 3 : 0), `${action.type}/${game.status}`, () => submit(page, action));
    else await submit(page, action);
  }
  return game;
}
async function sounds(page: Page) {
  return page.evaluate(() => (window as Window & { __voices?: number }).__voices ?? 0);
}
async function cue(page: Page, expected: number, label: string, action: () => Promise<unknown>) {
  const before = await sounds(page);
  await action();
  if (expected) await page.waitForFunction((count) => ((window as Window & { __voices?: number }).__voices ?? 0) >= count, before + expected);
  check(await sounds(page) === before + expected, `${label}: missing or extra audio voices (${await sounds(page) - before} / ${expected})`);
}
async function dragCard(page: Page, column: number, destination: { x: number; y: number }, cancel = false) {
  const source = await page.getByRole('button', { name: new RegExp(`^Column ${column + 1}:`) }).boundingBox();
  check(source, 'No drag source');
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 10 });
  if (cancel) await page.keyboard.press('Escape');
  await page.mouse.up();
}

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
        globalThis.__voices = 0;
        globalThis.__audioPeak = 0;
        const createGain = AudioContext.prototype.createGain;
        AudioContext.prototype.createGain = function() {
          const gain = createGain.call(this);
          const analyser = this.createAnalyser();
          analyser.fftSize = 256;
          const connect = gain.connect.bind(gain);
          const context = this;
          gain.connect = function(destination, ...args) {
            if (destination === context.destination) { connect(analyser); return analyser.connect(destination); }
            return connect(destination, ...args);
          };
          const until = performance.now() + 500;
          function sample() {
            const samples = new Float32Array(256);
            analyser.getFloatTimeDomainData(samples);
            globalThis.__audioPeak = Math.max(globalThis.__audioPeak, ...samples.map(Math.abs));
            if (performance.now() < until) requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
          return gain;
        };
        const create = AudioContext.prototype.createOscillator;
        AudioContext.prototype.createOscillator = function() { globalThis.__voices++; return create.call(this); };
      `);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.locator('canvas').waitFor();
      check(await sounds(page) === 0, 'Audio played before activation');
      check(await page.getByRole('button', { name: /Hint/ }).count() === 0, 'Solution hint exposed');
      check(await page.getByRole('img', { name: 'Discard: A of spades', exact: true }).count() === 1, 'Discard rank missing from the accessibility tree');
      await bounds(page, size.height, `${size.name} welcome`);
      await page.screenshot({ path: `${output}/${size.name}-welcome.png` });
      const audible = size.name === 'short-desktop';
      await page.getByRole('button', { name: audible ? 'Play with sound' : 'Play quietly' }).click();
      if (audible) {
        await page.getByRole('button', { name: 'Sound on' }).waitFor();
        // Warm the audio graph before measuring; GPU compilation can make a
        // main-thread analyser miss the short opening cue in software Chromium.
        for (let attempt = 0; attempt < 3; attempt++) {
          await page.waitForTimeout(600);
          if (await page.evaluate(() => ((window as Window & { __audioPeak?: number }).__audioPeak ?? 0) > .0001)) break;
          await page.getByRole('button', { name: 'Sound on' }).click();
          await page.getByRole('button', { name: 'Sound off' }).click();
        }
        check(await page.evaluate(() => ((window as Window & { __audioPeak?: number }).__audioPeak ?? 0) > .0001), 'Activated audio graph produced no measurable signal');
        console.log('Activated audio signal peak:', await page.evaluate(() => (window as Window & { __audioPeak?: number }).__audioPeak));
      }
      const firstColumn = legalColumns(createGame(2))[0]!;
      await page.getByRole('button', { name: new RegExp(`^Column ${firstColumn + 1}:`) }).focus();
      await page.keyboard.press('Enter');
      check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('cleared 1/35'), 'Keyboard play did not reach the rules.');
      await submit(page, { type: 'undo' });
      if (size.touch) {
        const session = await context.newCDPSession(page);
        try {
          const card = await page.getByRole('button', { name: new RegExp(`^Column ${firstColumn + 1}:`) }).boundingBox();
          const waste = await page.getByLabel(/^Discard:/).boundingBox();
          check(card && waste, 'Missing touch targets');
          const from = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
          const to = { x: waste.x + waste.width / 2, y: waste.y + waste.height / 2 };
          await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
          for (let step = 1; step <= 8; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * step / 8, y: from.y + (to.y - from.y) * step / 8 }] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('cleared 1/35'), 'Native touch drag did not play exactly one card');
          await submit(page, { type: 'undo' });
        } finally { await session.detach(); }
      }
      await bounds(page, size.height, `${size.name} playing`);
      await page.screenshot({ path: `${output}/${size.name}-playing.png` });
      const finished = await complete(page, createGame(2), audible);
      if (!audible) check(await sounds(page) === 0, 'Muted game created sound voices.');
      check(finished.status === 'won', 'Opening deal trace was not a clear.');
      await page.getByRole('heading', { name: 'Table cleared' }).waitFor();
      await bounds(page, size.height, `${size.name} won`);
      await page.screenshot({ path: `${output}/${size.name}-won.png` });
      await submit(page, { type: 'undo' });
      check(await page.getByRole('heading', { name: 'Table cleared' }).count() === 0, 'Post-win undo did not reopen the deal.');
      await page.getByRole('button', { name: 'Replay this deal' }).click();
      let lost = createGame(2);
      while (lost.stock.length && lost.status === 'playing') {
        lost = act(lost, { type: 'draw' }); await submit(page, { type: 'draw' });
      }
      lost = await complete(page, lost, audible);
      check(lost.status === 'stuck', 'Draw-first trace should be stuck.');
      await page.getByRole('heading', { name: 'No moves left' }).waitFor();
      await bounds(page, size.height, `${size.name} stuck`);
      await page.screenshot({ path: `${output}/${size.name}-stuck.png` });
      if (audible) await page.getByRole('button', { name: 'Sound on' }).click();
      await page.getByRole('button', { name: 'Replay this deal' }).click();
      if (size.name === 'short-desktop') {
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        const frozen = await page.locator('canvas').screenshot();
        await page.waitForTimeout(180);
        check(frozen.equals(await page.locator('canvas').screenshot()), 'Paused table changed pixels.');
        await page.getByRole('button', { name: 'Resume play' }).click();
        await cue(page, 3, 'enable', () => page.getByRole('button', { name: 'Sound off' }).click());
        await page.getByRole('button', { name: 'Sound on' }).waitFor();
        const invalid = createGame(2).columns.findIndex((_, col) => !legalColumns(createGame(2)).includes(col));
        await cue(page, 2, 'rejection', () => submit(page, { type: 'play', column: invalid }));
        await cue(page, 2, 'play', () => submit(page, { type: 'play', column: firstColumn }));
        await cue(page, 2, 'undo', () => submit(page, { type: 'undo' }));
        await cue(page, 2, 'draw', () => submit(page, { type: 'draw' }));
        await cue(page, 3, 'restart', () => page.getByRole('button', { name: 'Replay this deal' }).click());
        const waste = await page.getByLabel(/^Discard:/).boundingBox();
        check(waste, 'Missing discard');
        const target = { x: waste.x + waste.width / 2, y: waste.y + waste.height / 2 };
        await cue(page, 3, 'drag pickup and play', () => dragCard(page, firstColumn, target));
        check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('cleared 1/35'), 'Drag did not play exactly one card');
        await submit(page, { type: 'undo' });
        const initial = await page.locator('[data-snapshot]').getAttribute('data-snapshot');
        await cue(page, 3, 'invalid drag', () => dragCard(page, invalid, target));
        check(await page.locator('[data-snapshot]').getAttribute('data-snapshot') === initial, 'Invalid drag changed the deal');
        await dragCard(page, firstColumn, { x: target.x + 150, y: target.y });
        check(await page.locator('[data-snapshot]').getAttribute('data-snapshot') === initial, 'Off-target drop changed the deal');
        await dragCard(page, firstColumn, target, true);
        check(await page.locator('[data-snapshot]').getAttribute('data-snapshot') === initial, 'Escape cancellation changed the deal');
        const stock = await page.getByRole('button', { name: /^Draw a card/ }).boundingBox();
        check(stock, 'Missing draggable stock');
        await cue(page, 3, 'stock pickup and draw', async () => {
          await page.mouse.move(stock.x + stock.width / 2, stock.y + stock.height / 2);
          await page.mouse.down();
          await page.mouse.move(target.x, target.y, { steps: 10 });
          await page.mouse.up();
        });
        check((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))?.includes('stock 15;'), 'Stock drag did not draw exactly one card');
        await submit(page, { type: 'undo' });
        await page.getByRole('button', { name: 'Full view' }).click();
        await bounds(page, size.height, 'immersive view');
        const fullSource = await page.getByRole('button', { name: new RegExp(`^Column ${firstColumn + 1}:`) }).boundingBox();
        check(fullSource, 'Missing fullscreen drag source');
        await page.mouse.move(fullSource.x + fullSource.width / 2, fullSource.y + fullSource.height / 2);
        await page.mouse.down();
        await page.mouse.move(fullSource.x + fullSource.width / 2 + 20, fullSource.y + fullSource.height / 2 + 30, { steps: 4 });
        await page.getByText('Drop here', { exact: true }).waitFor();
        if (await page.evaluate(() => !!document.fullscreenElement)) await page.evaluate(() => document.exitFullscreen());
        else await page.getByRole('button', { name: 'Exit view' }).evaluate((button: HTMLButtonElement) => button.click());
        await page.getByRole('button', { name: 'Full view' }).waitFor();
        await page.mouse.up();
        check(await page.getByText('Drop here', { exact: true }).count() === 0, 'Fullscreen exit left a held drag');
        check(await page.locator('[data-snapshot]').getAttribute('data-snapshot') === initial, 'Fullscreen exit changed the deal');
        await page.getByRole('button', { name: 'Sound on' }).click();
        await cue(page, 0, 'muted draw', () => submit(page, { type: 'draw' }));
      }
    } finally { await context.close(); }
  }

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  try {
    await context.addInitScript(`
      globalThis.__draws = [];
      globalThis.__capture = false;
      globalThis.__frames = [];
      const clear = WebGL2RenderingContext.prototype.clear;
      WebGL2RenderingContext.prototype.clear = function(mask) {
        if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__draws.push(performance.now());
        return clear.call(this, mask);
      };
      const raf = requestAnimationFrame;
      globalThis.requestAnimationFrame = function(callback) {
        return raf((time) => {
          const drawsBefore = globalThis.__draws.length;
          callback(time);
          if (globalThis.__draws.length > drawsBefore && globalThis.__capture && globalThis.__frames.length < 9) {
            const canvas = document.querySelector('canvas');
            if (canvas) globalThis.__frames.push({time, png:canvas.toDataURL()});
          }
        });
      };
    `);
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Play quietly' }).click();
    await page.waitForTimeout(1800);
    await page.getByRole('button', { name: new RegExp(`^Column ${legalColumns(createGame(2))[0]! + 1}:`) }).evaluate((button: HTMLButtonElement) => {
      (window as Window & { __capture?: boolean }).__capture = true;
      button.click();
    });
    await page.waitForTimeout(800);
    const frames = await page.evaluate(() => (window as Window & { __frames?: { time: number; png: string }[] }).__frames ?? []);
    check(new Set(frames.map((frame) => frame.png)).size >= 4, 'Insufficient distinct actual rendered intermediate card frames');
    for (const [index, frame] of frames.entries()) {
      const download = page.waitForEvent('download');
      await page.evaluate(({ png, index }) => {
        const link = document.createElement('a');
        link.href = png; link.download = `transfer-${index}.png`; link.click();
      }, { png: frame.png, index });
      await (await download).saveAs(`${output}/transfer-${index}.png`);
    }
    console.log('Continuous transfer:', frames.length, 'frames;', new Set(frames.map((frame) => frame.png)).size, 'distinct; times', frames.map((frame) => Math.round(frame.time - frames[0]!.time)));
    await page.evaluate(() => { (window as Window & { __capture?: boolean }).__capture = false; });
    await submit(page, { type: 'undo' });
    await page.waitForTimeout(650);
    const waste = await page.getByLabel(/^Discard:/).boundingBox();
    check(waste, 'Missing discard');
    const source = await page.getByRole('button', { name: new RegExp(`^Column ${legalColumns(createGame(2))[0]! + 1}:`) }).boundingBox();
    check(source, 'Missing moving card');
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    const before = await page.locator('canvas').screenshot();
    await page.mouse.move(waste.x + waste.width / 2, waste.y + waste.height / 2 - 70, { steps: 8 });
    await page.waitForTimeout(130);
    const held = await page.locator('canvas').screenshot();
    check(!before.equals(held), 'Held drag did not move actual canvas pixels');
    await page.screenshot({ path: `${output}/held-drag.png` });
    await page.mouse.move(waste.x + waste.width / 2, waste.y + waste.height / 2, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(650);
    await page.screenshot({ path: `${output}/after-drag.png` });
    await submit(page, { type: 'undo' });
    await page.waitForTimeout(650);
    const metrics = await page.evaluate(async (column: number) => {
      const canvas = document.querySelector('canvas')!;
      const gl = canvas.getContext('webgl2')!;
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const start = performance.now();
      const times: number[] = [];
      let lastAction = -Infinity;
      let played = false;
      for (let index = 0; index < 91; index++) {
        if (performance.now() - lastAction > 380) {
          const target = played ? Array.from(document.querySelectorAll('button')).find((item) => item.textContent === '↶ Undo') : document.querySelector<HTMLButtonElement>(`button[aria-label^="Column ${column + 1}:"]`);
          target?.click();
          played = !played;
          lastAction = performance.now();
        }
        times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
      }
      const draws = ((window as Window & { __draws?: number[] }).__draws ?? []).filter((time) => time >= start);
      const intervals = draws.slice(1).map((time, index) => time - draws[index]!).sort((a, b) => a - b);
      return {
        gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
        sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length,
        medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)], maxMs: intervals.at(-1),
        over25ms: intervals.filter((time) => time > 25).length,
        estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
      };
    }, legalColumns(createGame(2))[0]!);
    console.log('Rendered animation diagnostics:', JSON.stringify(metrics));
    await page.waitForTimeout(1000);
    const idleBefore = await page.evaluate(() => (window as Window & { __draws?: number[] }).__draws?.length);
    await page.waitForTimeout(180);
    check(await page.evaluate(() => (window as Window & { __draws?: number[] }).__draws?.length) === idleBefore, 'Still table kept redrawing');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const paused = await page.locator('canvas').screenshot();
    await page.waitForTimeout(150);
    check(paused.equals(await page.locator('canvas').screenshot()), 'Paused motion changed rendered pixels.');
    await page.getByRole('button', { name: 'Resume play' }).click();
    await page.getByRole('button', { name: 'Replay this deal' }).click();
    let prefix = createGame(2);
    let finalAction: Action | undefined;
    for (let index = 0; index < 52 && prefix.status === 'playing'; index++) {
      const column = legalColumns(prefix)[0];
      const action: Action = column === undefined ? { type: 'draw' } : { type: 'play', column };
      const next = act(prefix, action);
      if (next.status === 'won') { finalAction = action; break; }
      const name = action.type === 'draw' ? /^Draw a card/ : new RegExp(`^Column ${action.column + 1}:`);
      await page.getByRole('button', { name }).evaluate((button: HTMLButtonElement) => button.click());
      prefix = next;
    }
    check(finalAction?.type === 'play', 'Missing final winning action');
    await page.waitForTimeout(950);
    const last = page.getByRole('button', { name: new RegExp(`^Column ${finalAction.column + 1}:`) });
    await last.evaluate((button: HTMLButtonElement) => button.click());
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    check(await page.getByRole('heading', { name: 'Table cleared' }).count() === 0, 'Outcome covered the last transfer before it landed');
    await page.getByRole('heading', { name: 'Table cleared' }).waitFor();
    await page.screenshot({ path: `${output}/animated-win.png` });
    await submit(page, { type: 'undo' });
    await page.waitForTimeout(650);
    await last.evaluate((button: HTMLButtonElement) => button.click());
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    await submit(page, { type: 'undo' });
    await page.waitForTimeout(800);
    check(await page.getByRole('heading', { name: 'Table cleared' }).count() === 0, 'Canceled winning transfer left a stale outcome');
    await page.locator('canvas').evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
    await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
    await bounds(page, 768, 'interrupted graphics');
  } finally { await context.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) { return type === 'webgl2' ? null : get.call(this, type, ...args); };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await bounds(page, 844, 'unsupported graphics');
    await page.screenshot({ path: `${output}/unsupported-graphics.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Layout, keyboard, drag/drop/cancel, complete outcomes, undo, replay, pause, event audio, fullscreen, intermediate rendered motion and GPU interruption passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

// Optional: node --import tsx experiments/ember-depths/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { runCampaign } from './simulate.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: interface extends below viewport: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: bottom ${Math.round(box.y + box.height)} / ${height}`);
}
async function state(page: Page) {
  await page.locator('[data-busy="false"]').waitFor();
  const raw = await page.locator('[data-snapshot]').getAttribute('data-snapshot');
  check(raw, 'No logical snapshot');
  return JSON.parse(raw) as { phase: string; fuel: number; heat: number; credits: number; position: number[]; hull: number; paused: boolean };
}

const output = '.visual-checks/ember-depths';
const server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
let browser: Browser | undefined;
const errors: string[] = [];
try {
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address();
  check(address && typeof address !== 'string', 'No preview address');
  const url = `http://127.0.0.1:${address.port}/experiments/ember-depths/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await bounds(page, size.height, `${size.name} ready`);
      await page.screenshot({ path: `${output}/${size.name}-ready.png` });
      const still = await canvas.screenshot();
      await page.waitForTimeout(150);
      check(still.equals(await canvas.screenshot()), 'Reduced-motion scene was not still');
      await page.getByRole('button', { name: 'Begin expedition' }).click();
      await page.getByRole('button', { name: /^Drill down:/ }).click();
      check((await state(page)).position[1] === 1, 'Direction pad did not drill');
      check(await page.getByRole('button', { name: /^Dock workshop/ }).count() === 0, 'Workshop offered underground');
      await page.getByRole('button', { name: '❄ Cool' }).click();
      check((await state(page)).heat === 0, 'Cooling button not wired');
      await page.getByRole('button', { name: '↑ Return' }).click();
      check((await state(page)).credits === 8, 'Return did not bank copper');
      await page.getByRole('button', { name: /^Dock workshop/ }).click();
      await page.getByRole('region', { name: 'Dock workshop' }).waitFor();
      await bounds(page, size.height, `${size.name} workshop`);
      await page.screenshot({ path: `${output}/${size.name}-workshop.png` });
      await page.getByRole('button', { name: 'Close workshop' }).click();
      await page.getByRole('button', { name: /^Survey 427/ }).click();
      await page.locator('#ember-survey').fill('24');
      await page.waitForTimeout(80);
      await page.screenshot({ path: `${output}/${size.name}-deep-survey.png` });
      await page.getByRole('button', { name: 'Follow ship' }).click();
      await page.getByRole('button', { name: 'Pause expedition' }).click();
      check((await state(page)).paused, 'Pause did not stop controls');
      await bounds(page, size.height, `${size.name} paused`);
      await page.getByRole('button', { name: 'Resume expedition', exact: true }).last().click();
      await page.getByRole('button', { name: 'Restart mine' }).click();
      if (size.name === 'short-desktop') {
        const { trace, game } = runCampaign(427);
        check(game.phase === 'won', 'Reference route did not complete');
        for (const action of trace) {
          if (action === 'launch') await page.getByRole('button', { name: 'Begin expedition' }).click();
          else if (action === 'tank' || action === 'hold' || action === 'drill') {
            if (await page.getByRole('region', { name: 'Dock workshop' }).count() === 0) await page.getByRole('button', { name: /^Dock workshop/ }).click();
            await page.getByRole('button', { name: new RegExp(`^${action === 'tank' ? 'Fuel tank' : action === 'hold' ? 'Cargo hold' : 'Drill'} upgrade`) }).click();
          }
          else {
            const key = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', cool: 'c', return: 'r', pause: 'p' }[action];
            await page.keyboard.press(key);
          }
          await state(page);
        }
        check((await state(page)).phase === 'won', 'UI did not complete the recorded production route');
        await bounds(page, size.height, `${size.name} won`);
        await page.screenshot({ path: `${output}/${size.name}-won.png` });
        await page.getByRole('button', { name: 'Try this mine again' }).click();
      } else {
        await page.getByRole('button', { name: 'Begin expedition' }).click();
        for (let i = 0; i < 3; i++) {
          await page.getByRole('button', { name: /^Drill down:/ }).click();
          await state(page);
          await page.getByRole('button', { name: /Emergency tow/ }).click();
          await state(page);
        }
        check((await state(page)).phase === 'lost', 'Hull-loss outcome did not appear');
        await bounds(page, size.height, `${size.name} lost`);
        await page.screenshot({ path: `${output}/${size.name}-lost.png` });
        await page.getByRole('button', { name: 'Try this mine again' }).click();
      }
      check((await state(page)).phase === 'ready', 'Restart did not reset the run');
    } finally { await context.close(); }
  }

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  try {
    await context.addInitScript(() => {
      const target = window as Window & { emberFrames?: number[] };
      target.emberFrames = [];
      const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')?.value as (this: WebGL2RenderingContext, mask: number) => void;
      WebGL2RenderingContext.prototype.clear = function (mask: number) {
        if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) target.emberFrames?.push(performance.now());
        return clear.call(this, mask);
      };
      const events: { kind: string; at: number }[] = [];
      Object.assign(window, { emberAudio: events });
      const oscillator = Object.getOwnPropertyDescriptor(AudioScheduledSourceNode.prototype, 'start')?.value as (this: OscillatorNode, when?: number) => void;
      OscillatorNode.prototype.start = function (when?: number) {
        events.push({ kind: 'tone', at: performance.now() });
        oscillator.call(this, when);
      };
      const buffer = Object.getOwnPropertyDescriptor(AudioBufferSourceNode.prototype, 'start')?.value as (this: AudioBufferSourceNode, when?: number, offset?: number, duration?: number) => void;
      AudioBufferSourceNode.prototype.start = function (when?: number, offset?: number, duration?: number) {
        events.push({ kind: 'material', at: performance.now() });
        buffer.call(this, when, offset, duration);
      };
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Begin expedition' }).click();
    await state(page);
    await page.keyboard.press('ArrowDown');
    await state(page);
    await page.keyboard.press('ArrowDown');
    await state(page);
    await page.keyboard.press('ArrowLeft');
    await state(page);
    await page.keyboard.press('ArrowDown');
    await state(page);
    const beforeReturn = await state(page);
    const audioBefore = await page.evaluate(() => (window as Window & { emberAudio?: unknown[] }).emberAudio?.length ?? 0);
    await page.keyboard.press('r');
    await page.waitForFunction(() => {
      const value = document.querySelector('[data-motion]')?.getAttribute('data-motion');
      if (!value) return false;
      const point = JSON.parse(value) as { y: number; time: number; duration: number };
      return point.y > 0 && point.time > 0 && point.time < point.duration && point.y % 1 !== 0;
    });
    const inFlight = JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as { credits: number; position: number[] };
    check(inFlight.credits === beforeReturn.credits && inFlight.position[1] === beforeReturn.position[1], 'Return banked or teleported before arrival');
    await page.keyboard.press('p');
    const pausedMotion = await page.locator('[data-motion]').getAttribute('data-motion');
    const middle = JSON.parse(pausedMotion!) as { x: number; y: number; time: number; duration: number };
    check(middle.y > 0 && middle.y < beforeReturn.position[1]!, 'Did not freeze an actual intermediate return position');
    await page.waitForTimeout(150);
    check(pausedMotion === await page.locator('[data-motion]').getAttribute('data-motion'), 'Pause advanced the journey');
    const pausedFrames = await page.evaluate(() => (window as Window & { emberFrames?: number[] }).emberFrames?.length);
    await page.waitForTimeout(100);
    check(pausedFrames === await page.evaluate(() => (window as Window & { emberFrames?: number[] }).emberFrames?.length), 'Paused action kept rendering unchanged frames');
    await page.locator('canvas').screenshot({ path: `${output}/return-in-flight.png`, style: '[aria-label="Expedition paused"] { visibility: hidden; }' });
    await page.getByRole('button', { name: 'Resume expedition', exact: true }).last().click();
    await page.waitForFunction(() => (JSON.parse(document.querySelector('[data-motion]')!.getAttribute('data-motion')!) as { transfer: boolean }).transfer);
    await page.screenshot({ path: `${output}/unloading.png` });
    const banked = await state(page);
    check(banked.credits > beforeReturn.credits && banked.position[1] === 0, 'Arrival did not bank cargo');
    const audioEvents = await page.evaluate(() => (window as Window & { emberAudio?: { kind: string; at: number }[] }).emberAudio ?? []);
    check(audioEvents.some((event) => event.kind === 'material'), 'Digging never scheduled material audio');
    check(audioEvents.length >= audioBefore + 9, 'Return engines and unloading did not schedule audio');
    console.log(JSON.stringify({ intermediateReturn: middle, bankBefore: beforeReturn.credits, bankAfter: banked.credits, scheduledAudioVoices: audioEvents.length, returnVoices: audioEvents.length - audioBefore }));
    await page.getByRole('button', { name: 'Mute sound' }).click();
    const mutedCount = audioEvents.length;
    await page.keyboard.press('ArrowDown'); await state(page);
    check(await page.evaluate(() => (window as Window & { emberAudio?: unknown[] }).emberAudio?.length ?? 0) === mutedCount, 'Mute left audio enabled');
    await page.getByRole('button', { name: 'Unmute sound' }).click();
    await page.keyboard.press('r');
    await page.getByRole('button', { name: 'Restart mine' }).click();
    await page.waitForTimeout(1000);
    check((await state(page)).phase === 'ready', 'Cancelled journey committed after restart');
    await page.getByRole('button', { name: 'Begin expedition' }).click(); await state(page);
    await page.keyboard.press('ArrowDown'); await state(page);
    await page.keyboard.press('ArrowDown'); await state(page);
    await page.waitForTimeout(4500);
    await page.evaluate(() => { (window as Window & { emberFrames?: number[] }).emberFrames = []; });
    const first = await page.locator('canvas').screenshot();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(130);
    const second = await page.locator('canvas').screenshot();
    check(!first.equals(second), 'Animated interaction did not change rendered pixels');
    await page.waitForTimeout(2800);
    await state(page);
    const third = await page.locator('canvas').screenshot();
    check(!second.equals(third), 'Idle drill animation did not change rendered pixels');
    const info = await page.evaluate(() => {
      const values = (window as Window & { emberFrames?: number[] }).emberFrames ?? [];
      const intervals = values.slice(1).map((value, i) => value - values[i]!);
      const sorted = [...intervals].sort((a, b) => a - b);
      const canvas = document.querySelector('canvas')!;
      const gl = canvas.getContext('webgl2')!;
      const extension = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, drawingBuffer: [canvas.width, canvas.height],
        renderer: extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : 'not exposed',
        frames: values.length, sampleMs: values.at(-1)! - values[0]!,
        medianMs: sorted[Math.floor(sorted.length * .5)], p95Ms: sorted[Math.floor(sorted.length * .95)], maxMs: sorted.at(-1),
        over25ms: intervals.filter((value) => value > 25).length,
        estimatedMissed60HzFrames: intervals.reduce((sum, value) => sum + Math.max(0, Math.round(value / (1000 / 60)) - 1), 0),
      };
    });
    check(info.frames > 20, 'Too few actual WebGL clears to measure rendering');
    console.log(JSON.stringify(info));
    await page.getByRole('button', { name: 'Pause expedition' }).click();
    // Let the pause panel's brief CSS entrance finish before comparing the cropped scene.
    await page.waitForTimeout(350);
    const paused = await page.locator('canvas').screenshot();
    await page.waitForTimeout(140);
    check(paused.equals(await page.locator('canvas').screenshot()), 'Pause did not freeze rendered scene');
    await page.screenshot({ path: `${output}/animated-paused.png` });
    await page.getByRole('button', { name: 'Resume expedition', exact: true }).last().click();
    await page.getByRole('button', { name: 'Enter fullscreen' }).click();
    await page.getByRole('button', { name: 'Exit fullscreen' }).waitFor();
    await bounds(page, 768, 'fullscreen');
    await page.getByRole('button', { name: 'Exit fullscreen' }).click();
    const beforeLoss = await state(page);
    await page.evaluate(() => document.querySelector('canvas')?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
    await page.getByRole('region', { name: 'Graphics error' }).waitFor();
    await page.keyboard.press('ArrowDown');
    check(JSON.stringify(await state(page)) === JSON.stringify(beforeLoss), 'Keyboard input changed the run behind a graphics error');
  } finally { await context.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...args);
      };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('region', { name: 'Graphics error' }).waitFor();
    check(await page.getByRole('button', { name: /^Drill down:/ }).isDisabled(), 'GPU failure left the game active');
    check(await page.locator('canvas').count() === 0, 'Failed initialization left a canvas attached');
    await bounds(page, 844, 'unsupported GPU');
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, `Runtime errors: ${errors.join('; ')}`);
  console.log('Input, banking, cooling, upgrades, complete UI campaign, pause/restart, loss, and rendered animation verified.');
} finally {
  await browser?.close();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

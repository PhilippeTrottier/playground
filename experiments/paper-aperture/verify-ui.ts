// Optional production-scene verification: node --import tsx experiments/paper-aperture/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: primary interface extends below viewport: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}

const output = '.visual-checks/paper-aperture';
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
  const url = `http://127.0.0.1:${address.port}/experiments/paper-aperture/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch,
      reducedMotion: 'reduce', deviceScaleFactor: 1, acceptDownloads: true,
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      await context.addInitScript(`
        globalThis.__paperClears = [];
        const clear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(mask) {
          if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__paperClears.push(performance.now());
          return clear.call(this, mask);
        };
      `);
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await page.waitForTimeout(200);
      await bounds(page, size.height, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      const still = await canvas.screenshot();
      await page.waitForTimeout(120);
      check(still.equals(await canvas.screenshot()), 'Reduced motion did not start still.');
      await page.getByRole('button', { name: 'Bloom', exact: true }).click();
      await page.getByRole('button', { name: 'Windows', exact: true }).click();
      await page.goBack();
      check(await page.getByRole('button', { name: 'Slits', exact: true }).getAttribute('aria-pressed') === 'true', 'Back did not restore cut pattern.');
      await page.goForward();
      check(await page.getByRole('button', { name: 'Windows', exact: true }).getAttribute('aria-pressed') === 'true', 'Forward did not restore cut pattern.');
      await page.locator('#paper-fold').focus();
      await page.keyboard.press('End');
      check(new URL(page.url()).searchParams.get('fold') === '100', 'Keyboard fold change did not update link.');
      await bounds(page, size.height, `${size.name} edited`);
      await page.screenshot({ path: `${output}/${size.name}-bloom.png` });
      await page.getByRole('button', { name: 'Reset current study', exact: true }).click();
      check(await page.locator('#paper-fold').inputValue() === '64', 'Reset did not restore the current study.');
      await page.getByRole('button', { name: 'Crown', exact: true }).click();
      await bounds(page, size.height, `${size.name} reset`);
      if (size.name === 'short-desktop') {
        const beforeTurn = await canvas.screenshot();
        await page.locator('[aria-describedby="paper-camera-help"]').focus();
        await page.keyboard.press('ArrowRight');
        check(!beforeTurn.equals(await canvas.screenshot()), 'Keyboard camera did not change rendered pixels.');
        await page.getByRole('button', { name: 'Reset view', exact: true }).click();
        await page.getByRole('button', { name: 'Copy link', exact: true }).click();
        check(await page.evaluate(() => navigator.clipboard.readText()) === page.url(), 'Clipboard did not contain construction link.');
        await page.evaluate(() => {
          const create = URL.createObjectURL.bind(URL);
          URL.createObjectURL = (blob) => {
            if (blob instanceof Blob) (window as Window & { paperBlob?: Blob }).paperBlob = blob;
            return create(blob);
          };
        });
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Save print', exact: true }).click();
        const download = await downloadPromise;
        check(download.suggestedFilename() === 'paper-crown-72.png', 'Unexpected print filename.');
        await download.saveAs(`${output}/print.png`);
        const dimensions = await page.evaluate(async () => {
          const blob = (window as Window & { paperBlob?: Blob }).paperBlob;
          if (!blob) throw new Error('No print data.');
          const bitmap = await createImageBitmap(blob);
          const result = [bitmap.width, bitmap.height];
          bitmap.close();
          return result;
        });
        check(dimensions[0] === 1600 && dimensions[1] === 1200, 'Incorrect print dimensions.');
        await page.getByRole('button', { name: 'Turntable', exact: true }).click();
        await page.getByRole('button', { name: 'Breathe', exact: true }).click();
        await page.waitForTimeout(4500);
        const moving = await canvas.screenshot();
        await page.waitForTimeout(160);
        check(!moving.equals(await canvas.screenshot()), 'Animation did not change rendered pixels.');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now();
          const times: number[] = [];
          for (let i = 0; i < 151; i++) times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
          const draws = ((window as Window & { __paperClears?: number[] }).__paperClears ?? []).filter((time) => time >= start);
          const intervals = draws.slice(1).map((time, i) => time - draws[i]!).sort((a, b) => a - b);
          return {
            gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height],
            sampleMs: times.at(-1)! - times[0]!, renderedFrames: draws.length,
            medianMs: intervals[Math.floor(intervals.length * .5)], p95Ms: intervals[Math.floor(intervals.length * .95)],
            maxMs: intervals.at(-1), over25ms: intervals.filter((time) => time > 25).length,
            estimatedMissed60Hz: intervals.reduce((sum, time) => sum + Math.max(0, Math.round(time / (1000 / 60)) - 1), 0),
          };
        });
        console.log('Animation diagnostics:', JSON.stringify(metrics));
        check(metrics.renderedFrames > 140, 'Insufficient actual rendered WebGL frames during animation.');
        await page.getByRole('button', { name: 'Turntable', exact: true }).click();
        await page.getByRole('button', { name: 'Breathe', exact: true }).click();
        await page.waitForTimeout(800);
        const paused = await canvas.screenshot();
        await page.waitForTimeout(150);
        check(paused.equals(await canvas.screenshot()), 'Paused scene is still moving.');
        await page.getByRole('button', { name: 'Pinwheel', exact: true }).click();
        await page.screenshot({ path: `${output}/pinwheel.png` });
        await page.reload({ waitUntil: 'networkidle' });
        check(await page.getByRole('button', { name: 'Pinwheel', exact: true }).getAttribute('aria-pressed') === 'true', 'Reload lost construction.');
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
        await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
        await bounds(page, size.height, 'interrupted-GPU');
      }
    } finally { await context.close(); }
  }
  const thumbnail = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
  try {
    const page = await thumbnail.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    const studio = page.getByRole('region', { name: 'Paper sculpture studio' });
    await studio.evaluate((element: HTMLElement) => {
      Object.assign(element.style, { position: 'fixed', inset: '0', width: '640px', height: '400px', zIndex: '100' });
      for (const child of element.children) if (child instanceof HTMLElement && !child.querySelector('canvas')) child.style.display = 'none';
    });
    await page.waitForTimeout(150);
    await studio.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await thumbnail.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (kind === 'webgl2') return null;
        return getContext.call(this, kind, ...args);
      };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Save print', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'could not be saved' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Bounds, settings/history, keyboard, clipboard, PNG export, motion/pause, and GPU fallback checks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

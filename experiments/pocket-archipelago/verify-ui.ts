// Optional owner-requested headless verification after npm run check.
// node --import tsx experiments/pocket-archipelago/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: primary interface below fold: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}

const output = '.visual-checks/pocket-archipelago';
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
  const url = `http://127.0.0.1:${address.port}/experiments/pocket-archipelago/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, reducedMotion: 'reduce', deviceScaleFactor: 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    try {
      const page = await context.newPage();
      await page.addInitScript(`
        globalThis.__islandClears = [];
        const originalClear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(mask) {
          if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) {
            globalThis.__islandClears.push(performance.now());
          }
          return originalClear.call(this, mask);
        };
      `);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await page.getByRole('button', { name: 'Play motion', exact: true }).waitFor();
      await page.waitForTimeout(250);
      await bounds(page, size.height, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      const initial = await canvas.screenshot();
      await page.waitForTimeout(100);
      check(initial.equals(await canvas.screenshot()), 'Reduced motion did not start paused.');
      await page.getByRole('button', { name: 'Autumn', exact: true }).click();
      await page.getByRole('button', { name: 'Evening', exact: true }).click();
      await page.goBack();
      await page.waitForFunction(() => new URL(location.href).searchParams.get('light') === 'day');
      check(await page.getByRole('button', { name: 'Autumn', exact: true }).getAttribute('aria-pressed') === 'true', 'History did not restore the season.');
      await page.getByRole('button', { name: 'Evening', exact: true }).click();
      const beforeTurn = await canvas.screenshot();
      await page.getByRole('group', { name: /island 42/ }).focus();
      await page.keyboard.press('ArrowRight');
      check(!beforeTurn.equals(await canvas.screenshot()), 'Keyboard camera control did not change rendered pixels.');
      await page.getByRole('button', { name: 'Reset view', exact: true }).click();
      await page.locator('#island-grove').focus();
      await page.keyboard.press('End');
      check(new URL(page.url()).searchParams.get('grove') === '100', 'Keyboard landscape control did not update the URL.');
      await bounds(page, size.height, `${size.name} changed`);
      await page.screenshot({ path: `${output}/${size.name}-autumn.png` });
      if (size.name === 'short-desktop') {
        await page.getByRole('button', { name: 'Copy link', exact: true }).click();
        check(await page.evaluate(() => navigator.clipboard.readText()) === page.url(), 'Clipboard mismatch.');
        await page.evaluate(() => {
          const create = URL.createObjectURL.bind(URL);
          URL.createObjectURL = (blob) => {
            if (blob instanceof Blob) (window as Window & { postcardBlob?: Blob }).postcardBlob = blob;
            return create(blob);
          };
        });
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Save postcard', exact: true }).click();
        const download = await downloadPromise;
        check(download.suggestedFilename() === 'pocket-island-42.png', 'Wrong download name.');
        const path = `${output}/postcard.png`;
        await download.saveAs(path);
        const dimensions = await page.evaluate(async () => {
          const blob = (window as Window & { postcardBlob?: Blob }).postcardBlob;
          if (!blob) throw new Error('No postcard data.');
          const bitmap = await createImageBitmap(blob);
          const result = [bitmap.width, bitmap.height];
          bitmap.close();
          return result;
        });
        check(dimensions[0] === 1600 && dimensions[1] === 1100, 'Postcard dimensions are incorrect.');
        await page.getByRole('button', { name: 'Play motion', exact: true }).click();
        await page.waitForTimeout(6000);
        const first = await canvas.screenshot();
        await page.waitForTimeout(150);
        const second = await canvas.screenshot();
        check(!first.equals(second), 'No changed pixels in the animated WebGL scene.');
        await page.getByRole('button', { name: 'Turn view right', exact: true }).click();
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!;
          const gl = canvas.getContext('webgl2')!;
          const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu: string = extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
          const intervals: number[] = [];
          let previous = 0;
          const start = performance.now();
          for (let index = 0; index < 151; index++) {
            const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            if (previous) intervals.push(now - previous);
            previous = now;
          }
          const clears = ((window as Window & { __islandClears?: number[] }).__islandClears ?? []).filter((value) => value >= start);
          const renderedIntervals = clears.slice(1).map((value, index) => value - clears[index]!);
          renderedIntervals.sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, buffer: [canvas.width, canvas.height], rafSamples: intervals.length, renderedFrames: clears.length, duration: intervals.reduce((a, b) => a + b, 0), median: renderedIntervals[Math.floor(renderedIntervals.length * .5)], p95: renderedIntervals[Math.floor(renderedIntervals.length * .95)], max: renderedIntervals.at(-1), over25ms: renderedIntervals.filter((value) => value > 25).length, estimatedMissed60Hz: renderedIntervals.reduce((total, value) => total + Math.max(0, Math.round(value / (1000 / 60)) - 1), 0) };
        });
        console.log('Animation diagnostics:', JSON.stringify(metrics));
        check(metrics.renderedFrames >= 145, 'Animation callbacks did not correspond to rendered WebGL frames.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        const paused = await canvas.screenshot();
        await page.waitForTimeout(180);
        check(paused.equals(await canvas.screenshot()), 'Pause did not freeze rendered pixels.');
        await page.reload({ waitUntil: 'networkidle' });
        check(await page.locator('#island-grove').inputValue() === '100', 'Reload lost landscape.');
        await page.getByRole('button', { name: 'New island', exact: true }).click();
        check(new URL(page.url()).searchParams.get('seed') !== '42', 'New island did not change the seed.');
        await bounds(page, size.height, 'new-island');
        // A useful failure state remains inside the scene when WebGL is interrupted.
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
        await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
      }
    } finally { await context.close(); }
  }
  // Capture an intentional gallery image from the production scene itself.
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    const section = page.getByRole('region', { name: 'Your miniature island' });
    await section.evaluate((element: HTMLElement) => { Object.assign(element.style, { position: 'fixed', inset: '0', width: '640px', height: '400px', zIndex: '100' }); });
    await page.locator('#camera-help').evaluate((element: HTMLElement) => { element.parentElement!.style.display = 'none'; });
    await page.waitForTimeout(150);
    await section.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await context.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`
      const originalContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
        if (kind === 'webgl2') return null;
        return originalContext.call(this, kind, ...args);
      };
    `);
    const page = await unsupported.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Save postcard', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'could not be saved' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Bounds, actual pixel motion/pause, history, keyboard, clipboard, export, restart, and GPU-failure checks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

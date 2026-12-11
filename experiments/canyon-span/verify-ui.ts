// Optional focused checks after npm run check and npm run visual -- canyon-span.
// Run: node --import tsx experiments/canyon-span/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';
import { solutions } from './scenarios.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const output = '.visual-checks/canyon-span';
const reports: unknown[] = [];
async function bounds(page: Page, name: string) {
  const value = await page.locator('#experiment-root > div').evaluate((root) => {
    const box = root.getBoundingClientRect();
    return {
      viewport: [innerWidth, innerHeight], bottom: box.bottom, overflow: document.documentElement.scrollWidth > innerWidth + 1,
      outside: [...root.querySelectorAll('button, select, [role="status"]')].map((node) => {
        const rect = node.getBoundingClientRect(); return { text: node.textContent?.slice(0, 50), left: rect.left, right: rect.right, bottom: rect.bottom, width: rect.width };
      }).filter((rect) => rect.width && (rect.left < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1)),
    };
  });
  console.log(name, JSON.stringify(value)); reports.push({ name, ...value });
  check(!value.overflow && !value.outside.length && value.bottom <= value.viewport[1]! + 1, `${name}: primary interface exceeds viewport.`);
}
async function fit(page: Page, site: number) {
  await page.getByRole('combobox', { name: 'Crossing' }).selectOption(String(site));
  for (const [index, material] of solutions[site]!.entries()) if (material) {
    await page.getByRole('button', { name: new RegExp(`^Member ${index + 1},`) }).click();
    await page.getByRole('button', { name: new RegExp(`^${material === 'steel' ? 'Steel' : 'Timber'}`) }).click();
  }
}
const server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
let browser: Browser | undefined;
const errors: string[] = [];
try {
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'Missing preview port');
  const url = `http://127.0.0.1:${address.port}/experiments/canyon-span/`;
  browser = await chromium.launch({ headless: true });
  for (const size of [{ name: 'desktop', width: 1366, height: 768, touch: false }, { name: 'phone', width: 390, height: 844, touch: true }, { name: 'small-phone', width: 360, height: 740, touch: true }]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, isMobile: size.touch, hasTouch: size.touch, reducedMotion: size.touch ? 'reduce' : 'no-preference' });
    try {
      await context.addInitScript(() => {
        const state = window as Window & { bridgeDraws?: number[] }; state.bridgeDraws = [];
        const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear = function (mask) {
          state.bridgeDraws!.push(performance.now()); if (state.bridgeDraws!.length > 2000) state.bridgeDraws!.shift(); clear.call(this, mask);
        };
      });
      const page = await context.newPage(); page.setDefaultTimeout(15_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 3);
      await bounds(page, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      if (!size.touch) {
        await page.getByRole('button', { name: 'Send the truck' }).click();
        await page.getByRole('button', { name: 'Revise the bridge' }).waitFor();
        await bounds(page, 'desktop failure'); await page.screenshot({ path: `${output}/failure.png` });
        await page.getByRole('button', { name: 'Revise the bridge' }).click();
      }
      await fit(page, size.touch ? 2 : 0);
      await bounds(page, `${size.name} built`);
      await page.screenshot({ path: `${output}/${size.name}-built.png` });
      await page.getByRole('button', { name: 'Send the truck' }).click();
      if (!size.touch) {
        await page.waitForTimeout(800);
        const canvas = page.locator('canvas'); const first = await canvas.screenshot();
        await page.waitForTimeout(180); check(!first.equals(await canvas.screenshot()), 'Truck animation did not change rendered pixels');
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!; const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
          const start = performance.now(); const frames: number[] = [];
          const observer = new MutationObserver(() => frames.push(performance.now()));
          observer.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          for (let i = 0; i < 121; i++) await new Promise<number>((resolve) => requestAnimationFrame(resolve));
          observer.disconnect(); const times = frames.slice(1).map((value, i) => value - frames[i]!).sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], sampleMs: performance.now() - start, renderedFrames: frames.length, webglClears: ((window as Window & { bridgeDraws?: number[] }).bridgeDraws ?? []).filter((t) => t >= start).length, medianMs: times[Math.floor(times.length * .5)], p95Ms: times[Math.floor(times.length * .95)], maxMs: times.at(-1), over25ms: times.filter((t) => t > 25).length, estimatedMissed60Hz: times.reduce((sum, t) => sum + Math.max(0, Math.round(t / (1000 / 60)) - 1), 0) };
        });
        reports.push({ animation: metrics }); console.log('Animation diagnostics', JSON.stringify(metrics));
        check(metrics.webglClears >= metrics.renderedFrames - 2, 'Render stamps lack actual WebGL calls');
        if (await page.getByRole('button', { name: 'Pause crossing' }).count()) {
          await page.getByRole('button', { name: 'Pause crossing' }).click();
          await page.waitForTimeout(150); const paused = await canvas.screenshot(); await page.waitForTimeout(180);
          check(paused.equals(await canvas.screenshot()), 'Pause did not freeze scene motion');
          await page.getByRole('button', { name: 'Resume crossing' }).click();
        }
      }
      await page.getByRole('button', { name: size.touch ? 'Back to the creek' : 'Next crossing' }).waitFor({ timeout: 30_000 });
      await bounds(page, `${size.name} win`); await page.screenshot({ path: `${output}/${size.name}-win.png` });
      await page.getByRole('button', { name: 'Edit', exact: true }).click();
      await page.getByRole('button', { name: 'Clear', exact: true }).click();
      await page.getByRole('button', { name: /^Member 1,/ }).click();
      await page.getByRole('button', { name: /^Steel/ }).click();
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      check((await page.getByRole('button', { name: /^Member 1,/ }).getAttribute('aria-label'))?.endsWith('empty'), 'Undo did not restore the empty line');
      await page.getByRole('button', { name: 'Side', exact: true }).click();
      if (!size.touch) {
        await page.getByRole('button', { name: /^Member 7,/ }).click();
        const rect = await page.locator('canvas').boundingBox(); check(rect, 'Missing canvas bounds');
        const camera = new PerspectiveCamera(37, rect.width / rect.height, .1, 100);
        camera.position.set(0, 2.6, 11); camera.lookAt(0, -.1, 0); camera.updateMatrixWorld();
        const point = new Vector3(-2, 1, .88).project(camera);
        await page.locator('canvas').click({ position: { x: (point.x + 1) / 2 * rect.width, y: (1 - point.y) / 2 * rect.height } });
        check(await page.getByRole('button', { name: /^Member 1,/ }).getAttribute('aria-pressed') === 'true', '3D line selection did not reach the construction controls');
      }
      await page.getByRole('button', { name: '3D', exact: true }).click();
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  const unsupported = await browser.newContext();
  try {
    await unsupported.addInitScript(() => {
      const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) {
        return String(args[0]).startsWith('webgl') ? null : original.apply(this, args);
      } as typeof original;
    });
    const page = await unsupported.newPage(); await page.goto(url, { waitUntil: 'networkidle' });
    await page.getByRole('alert').filter({ hasText: 'needs WebGL' }).waitFor();
  } finally { await unsupported.close(); }
  const thumbnail = await browser.newContext({ viewport: { width: 640, height: 400 } });
  try {
    const page = await thumbnail.newPage(); await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    const src = await page.locator('a[href$="/canyon-span/"] img').getAttribute('src'); check(src, 'Missing thumbnail');
    await page.goto(new URL(src, page.url()).href, { waitUntil: 'networkidle' }); await page.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await thumbnail.close(); }
  check(!errors.length, errors.join('\n'));
  console.log('Viewport, construction, failure/revision, complete crossing, pause, undo, animation and GPU fallback checks passed.');
} finally {
  console.log('Diagnostic report:', JSON.stringify({ reports, errors }));
  await browser?.close(); if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

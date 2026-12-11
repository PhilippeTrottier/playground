// Focused production review. Run after npm run check: node --import tsx experiments/canyon-span/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';
import { PerspectiveCamera, Vector3 } from 'three';
import { joints, members, siteFor } from './core.ts';
import type { Design } from './core.ts';
import { solutions } from './scenarios.ts';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const output = '.visual-checks/canyon-span'; const reports: unknown[] = []; const errors: string[] = [];
let server: PreviewServer | undefined; let browser: Browser | undefined;
async function bounds(page: Page, name: string) {
  const result = await page.locator('#experiment-root > div').evaluate((root) => {
    const rect = root.getBoundingClientRect(); return { viewport: [innerWidth, innerHeight], bottom: rect.bottom, overflow: document.documentElement.scrollWidth > innerWidth + 1, outside: [...root.querySelectorAll('button, select, input, [role="status"]')].filter((node) => !node.closest('details')).map((node) => { const box = node.getBoundingClientRect(); return { label: node.textContent?.slice(0, 35), x: box.x, right: box.right, bottom: box.bottom, width: box.width }; }).filter((box) => box.width && (box.x < 0 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1)) };
  }); reports.push({ name, ...result }); check(!result.overflow && !result.outside.length && result.bottom <= result.viewport[1]! + 1, `${name}: viewport overflow ${JSON.stringify(result)}`);
}
async function fit(page: Page, seed: number, design: Design = solutions[seed]!) {
  const slots = members(siteFor(seed));
  for (const [index, material] of design.entries()) if (material) {
    const bar = slots[index]!;
    await page.getByRole('button', { name: material === 'timber' ? 'Timber' : 'Steel', exact: true }).click();
    await page.getByRole('combobox', { name: 'From joint' }).selectOption(String(bar.a));
    await page.getByRole('combobox', { name: 'To joint' }).selectOption(String(bar.b));
    await page.getByRole('button', { name: /^Fit bar/ }).click();
  }
}
async function clickJoint(page: Page, index: number, x: number, y: number) {
  const rect = await page.locator('canvas').boundingBox(); check(rect, 'Missing canvas');
  const length = siteFor(0).panels * 2; const distance = Math.max(11, length * 1.12, (length + 3) / Math.max(.5, rect.width / rect.height) * 1.6);
  const camera = new PerspectiveCamera(37, rect.width / rect.height, .1, 100); camera.position.set(0, 2.1, distance); camera.lookAt(0, -.65, 0); camera.updateMatrixWorld();
  const point = new Vector3(x - length / 2, y, .86).project(camera);
  await page.locator('canvas').click({ position: { x: (point.x + 1) / 2 * rect.width, y: (1 - point.y) / 2 * rect.height } });
  reports.push({ clickedJoint: index });
}
try {
  browser = await chromium.launch({ headless: true });
  server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'Missing preview port');
  const base = `http://127.0.0.1:${address.port}/experiments/canyon-span/`;
  for (const size of [{ name: 'desktop', width: 1366, height: 768, touch: false, seed: 0 }, { name: 'phone', width: 390, height: 844, touch: true, seed: 6 }, { name: 'small-phone', width: 360, height: 740, touch: true, seed: 5 }]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1, isMobile: size.touch, hasTouch: size.touch, reducedMotion: size.touch ? 'reduce' : 'no-preference' });
    try {
      await context.addInitScript(() => {
        const state = window as Window & { audioEvents?: { type: string; frequency?: number; seconds?: number; energy?: number }[]; bridgeDraws?: number[] }; state.audioEvents = []; state.bridgeDraws = [];
        const oscillator = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'createOscillator')!.value as AudioContext['createOscillator']; AudioContext.prototype.createOscillator = function () { const node = oscillator.call(this); const start = node.start.bind(node); let scheduled: number | undefined; const set = node.frequency.setValueAtTime.bind(node.frequency); node.frequency.setValueAtTime = (value, time) => { scheduled = value; return set(value, time); }; node.start = (when) => { state.audioEvents!.push({ type: node.type, frequency: scheduled ?? node.frequency.value }); start(when); }; return node; };
        const source = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'createBufferSource')!.value as AudioContext['createBufferSource']; AudioContext.prototype.createBufferSource = function () { const node = source.call(this); const start = node.start.bind(node); node.start = (when, offset, duration) => { const data = node.buffer?.getChannelData(0); state.audioEvents!.push({ type: 'noise', seconds: node.buffer?.duration ?? 0, energy: data ? data.reduce((sum, value) => sum + value * value, 0) / data.length : 0 }); start(when, offset, duration); }; return node; };
        const clear = Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype, 'clear')!.value as WebGL2RenderingContext['clear']; WebGL2RenderingContext.prototype.clear = function (mask) { state.bridgeDraws!.push(performance.now()); if (state.bridgeDraws!.length > 2000) state.bridgeDraws!.shift(); clear.call(this, mask); };
      });
      const page = await context.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (error) => errors.push(error.message)); page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(`${base}?survey=${size.seed}`, { waitUntil: 'networkidle' }); await page.waitForFunction(() => Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame')) > 3);
      await bounds(page, `${size.name} initial`); await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      if (!size.touch) {
        await clickJoint(page, 0, 0, 0); await clickJoint(page, 4, 2, 2);
        check((await page.getByRole('status').innerText()).includes('Timber fitted'), 'Direct joint building failed');
        await page.getByRole('button', { name: 'Undo', exact: true }).click();
        await page.getByRole('button', { name: 'Sound on' }).click();
        const mutedCount = await page.evaluate(() => (window as Window & { audioEvents?: unknown[] }).audioEvents!.length);
        await page.getByRole('button', { name: /^Fit bar/ }).click();
        check(await page.evaluate(() => (window as Window & { audioEvents?: unknown[] }).audioEvents!.length) === mutedCount, 'Muted construction generated audio');
        await page.getByRole('button', { name: 'Sound off' }).click(); await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await page.getByRole('combobox', { name: 'To joint' }).selectOption('0'); await page.getByRole('button', { name: /^Fit bar/ }).click();
        check((await page.getByRole('status').innerText()).includes('two different'), 'Invalid connection did not explain rejection');
        const nodes = joints(siteFor(0)); const weak = members(siteFor(0)).map((bar) => { const a = nodes[bar.a]!; const b = nodes[bar.b]!; return a.y >= 0 && b.y >= 0 && Math.abs(a.x - b.x) === 2 ? 'timber' as const : null; });
        await fit(page, 0, weak);
        await page.getByRole('button', { name: 'Send the truck' }).click(); await page.locator('[data-mode="collapsing"]').waitFor();
        check(Number(await page.locator('[data-broken]').getAttribute('data-broken')) >= 0, 'The actual failed member did not fracture');
        await page.waitForFunction(() => Number(document.querySelector('[data-collapse]')?.getAttribute('data-collapse')) > .18);
        await page.getByRole('button', { name: 'Pause crossing' }).click();
        await page.screenshot({ path: `${output}/failure-start.png` }); const first = await page.locator('canvas').screenshot();
        const firstY = await page.locator('[data-truck-y]').getAttribute('data-truck-y');
        await page.getByRole('button', { name: 'Resume crossing' }).click();
        await page.waitForFunction(() => Number(document.querySelector('[data-collapse]')?.getAttribute('data-collapse')) > .85);
        await page.getByRole('button', { name: 'Pause crossing' }).click();
        await page.screenshot({ path: `${output}/failure-falling.png` });
        check(!first.equals(await page.locator('canvas').screenshot()), 'Failure did not change rendered pixels');
        check(Number(await page.locator('[data-truck-y]').getAttribute('data-truck-y')) < Number(firstY), 'Truck did not fall during failure');
        await page.getByRole('button', { name: 'Resume crossing' }).click();
        await page.getByRole('button', { name: 'Revise the bridge' }).waitFor(); await bounds(page, 'desktop failure');
        await page.getByRole('button', { name: 'Revise the bridge' }).click();
        check(await page.getByText('5 bars fitted', { exact: true }).isVisible(), 'Revision lost the fitted design');
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
      }
      await fit(page, size.seed); await bounds(page, `${size.name} built`); await page.screenshot({ path: `${output}/${size.name}-built.png` });
      const sideImage = await page.locator('canvas').screenshot();
      await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(180);
      check(!sideImage.equals(await page.locator('canvas').screenshot()), '3D view did not change the rendered scene');
      await page.screenshot({ path: `${output}/${size.name}-built-3d.png` });
      await page.getByRole('button', { name: 'Side', exact: true }).click();
      await page.getByRole('button', { name: 'Send the truck' }).click();
      if (!size.touch) {
        await page.waitForTimeout(500); const canvas = page.locator('canvas'); const startImage = await canvas.screenshot(); await page.waitForTimeout(200); check(!startImage.equals(await canvas.screenshot()), 'Crossing pixels are static');
        await page.getByRole('button', { name: 'Pause crossing' }).click(); await page.waitForTimeout(120); const paused = await canvas.screenshot(); await page.waitForTimeout(180); check(paused.equals(await canvas.screenshot()), 'Pause did not freeze scene'); await bounds(page, 'paused'); await page.getByRole('button', { name: 'Resume crossing' }).click();
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!; const ext = gl.getExtension('WEBGL_debug_renderer_info'); const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); const start = performance.now(); const frames: number[] = [];
          const observer = new MutationObserver(() => frames.push(performance.now())); observer.observe(document.querySelector('[data-render-frame]')!, { attributes: true, attributeFilter: ['data-render-frame'] });
          for (let i = 0; i < 90; i++) await new Promise<number>((resolve) => requestAnimationFrame(resolve)); observer.disconnect(); const intervals = frames.slice(1).map((time, i) => time - frames[i]!).sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], devicePixelRatio, buffer: [canvas.width, canvas.height], sampleMs: performance.now() - start, rendered: frames.length, clears: (window as Window & { bridgeDraws?: number[] }).bridgeDraws!.filter((time) => time >= start).length, median: intervals[Math.floor(intervals.length * .5)], p95: intervals[Math.floor(intervals.length * .95)], max: intervals.at(-1) };
        }); reports.push({ metrics }); check(metrics.clears >= metrics.rendered - 2, 'Render stamps lack actual WebGL clears');
      }
      await page.getByRole('button', { name: 'Next crossing' }).waitFor({ timeout: 30000 }); await bounds(page, `${size.name} success`); await page.screenshot({ path: `${output}/${size.name}-success.png` });
      if (!size.touch) {
        const audio = await page.evaluate(() => (window as Window & { audioEvents?: { type: string; frequency?: number; seconds?: number; energy?: number }[] }).audioEvents!); reports.push({ audio });
        for (const frequency of [650, 230, 320, 150, 90, 160, 180, 65, 250, 392, 55]) check(audio.some((event) => event.frequency === frequency), `Missing scheduled sound frequency ${frequency}`);
        check(audio.some((event) => event.type === 'noise' && event.seconds! > .6 && event.energy! > .01), 'Water impact has no signal');
        await page.getByRole('button', { name: 'Full view' }).click(); await page.getByRole('button', { name: 'Exit view' }).waitFor(); await bounds(page, 'immersive'); await page.getByRole('button', { name: 'Exit view' }).click();
        await page.getByRole('button', { name: 'Sound on' }).click();
        await page.getByRole('button', { name: 'New survey' }).click();
        await page.getByRole('button', { name: 'Sound off' }).waitFor(); check(new URL(page.url()).searchParams.get('survey') === '17', 'New survey failed'); await page.goBack(); await page.getByRole('button', { name: 'Send the truck' }).waitFor(); check(new URL(page.url()).searchParams.get('survey') === '0', 'Back navigation failed');
        await page.getByText('Best 35 credits', { exact: true }).waitFor();
        await page.getByRole('spinbutton', { name: 'Survey number' }).fill('42');
        await page.getByRole('button', { name: 'Go', exact: true }).click();
        check(new URL(page.url()).searchParams.get('survey') === '41', 'Survey input did not load its contract');
        await page.goBack(); await page.getByRole('button', { name: 'Send the truck' }).waitFor();
      }
      await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()); await page.getByRole('alert').filter({ hasText: 'interrupted' }).waitFor();
    } finally { await context.close(); }
  }
  const unsupported = await browser.newContext();
  try { await unsupported.addInitScript(() => { const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')!.value as HTMLCanvasElement['getContext']; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof original>) { return String(args[0]).startsWith('webgl') ? null : original.apply(this, args); } as typeof original; }); const page = await unsupported.newPage(); await page.goto(base); await page.getByRole('alert').filter({ hasText: 'needs WebGL' }).waitFor(); } finally { await unsupported.close(); }
  check(!errors.length, errors.join('\n')); console.log('Construction, falling, complete delivery, sound signals, pause, URL, viewports and GPU fallback passed.');
} finally {
  try { await browser?.close(); }
  finally { if (server) { if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections(); await new Promise<void>((resolve, reject) => server?.httpServer.close((error) => error ? reject(error) : resolve())); } }
  console.log(JSON.stringify({ reports, errors }));
}

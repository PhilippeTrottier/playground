// Optional production experience check: node --import tsx experiments/pocket-archipelago/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
type Probe = { contexts: AudioContext[]; analysers: AnalyserNode[]; tones: number[]; clears: number[] };
declare global { interface Window { __pocketProbe: Probe; postcardBlob?: Blob; __cameraMatrices: string[] } }
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: primary interface below fold: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}
async function audioState(page: Page) {
  return page.evaluate(() => {
    const probe = window.__pocketProbe;
    const analyser = probe.analysers[0]; let rms = 0;
    if (analyser) { const data = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(data); rms = Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length); }
    return { states: probe.contexts.map((context) => context.state), tones: probe.tones.length, rms };
  });
}
const output = '.visual-checks/pocket-archipelago';
let server: PreviewServer | undefined; let browser: Browser | undefined;
const errors: string[] = [];
try {
  server = await preview({ configFile: false, root: process.cwd(), base: '/', logLevel: 'silent', build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false } });
  browser = await chromium.launch({ headless: true });
  const address = server.httpServer.address(); check(address && typeof address !== 'string', 'No preview port.');
  const url = `http://127.0.0.1:${address.port}/experiments/pocket-archipelago/`;
  for (const size of [{ name: 'short-desktop', width: 1366, height: 768, touch: false }, { name: 'phone', width: 390, height: 844, touch: true }, { name: 'small-phone', width: 360, height: 740, touch: true }]) {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, reducedMotion: 'reduce', deviceScaleFactor: 1, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    try {
      await context.addInitScript(`
        globalThis.__pocketProbe = { contexts: [], analysers: [], tones: [], clears: [] };
        const OriginalAudioContext = globalThis.AudioContext;
        globalThis.AudioContext = class extends OriginalAudioContext { constructor(...args) { super(...args); globalThis.__pocketProbe.contexts.push(this); } };
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function(destination, ...args) {
          if (destination instanceof AudioDestinationNode) {
            const analyser = this.context.createAnalyser(); analyser.fftSize = 2048;
            globalThis.__pocketProbe.analysers.push(analyser); connect.call(this, analyser); return connect.call(analyser, destination);
          }
          return connect.call(this, destination, ...args);
        };
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function(...args) { globalThis.__pocketProbe.tones.push(this.frequency.value); return start.apply(this, args); };
        const clear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(mask) { if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__pocketProbe.clears.push(performance.now()); return clear.call(this, mask); };
      `);
      const page = await context.newPage(); page.setDefaultTimeout(12_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' }); const canvas = page.locator('canvas'); await canvas.waitFor();
      await page.getByRole('button', { name: 'Play motion', exact: false }).waitFor(); await page.waitForTimeout(150);
      await bounds(page, size.height, `${size.name} initial`); await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      const initial = await canvas.screenshot(); await page.waitForTimeout(120); check(initial.equals(await canvas.screenshot()), 'Reduced motion did not start paused.');
      check((await audioState(page)).states.length === 0, 'Audio was initialized before user activation.');
      if (size.name === 'short-desktop') {
        const box = await canvas.boundingBox(); check(box, 'No canvas bounds.');
        await canvas.click({ position: { x: box.width * .25, y: box.height * .65 } }); await page.waitForTimeout(100);
        check(!initial.equals(await canvas.screenshot({ path: `${output}/sea-ripple.png` })), 'Tapping open water did not render a ripple.');
        await page.waitForTimeout(2100); check(initial.equals(await canvas.screenshot()), 'Ripple did not settle and dispose.');
        check((await audioState(page)).states.length === 0, 'Sea interaction started sound before activation.');
      }
      await page.getByRole('button', { name: 'Landscape', exact: false }).click();
      await page.getByRole('button', { name: 'Autumn', exact: true }).click(); await page.getByRole('button', { name: 'Evening', exact: true }).click();
      await page.goBack(); check(await page.getByRole('button', { name: 'Daylight', exact: true }).getAttribute('aria-pressed') === 'true', 'History lost lighting.');
      check(await page.getByRole('button', { name: 'Autumn', exact: true }).getAttribute('aria-pressed') === 'true', 'History lost season.');
      await page.getByRole('button', { name: 'Evening', exact: true }).click();
      await page.locator('#island-seed').fill('717'); await page.getByRole('button', { name: 'Load island number', exact: true }).click(); check(new URL(page.url()).searchParams.get('seed') === '717', 'Island number did not commit.'); await page.goBack();
      await page.locator('#island-grove').focus(); await page.keyboard.press('End'); check(new URL(page.url()).searchParams.get('grove') === '100', 'Grove keyboard input lost query state.');
      await bounds(page, size.height, `${size.name} editor`); await page.screenshot({ path: `${output}/${size.name}-editor.png` });
      await page.getByRole('button', { name: 'Close', exact: false }).click();
      const beforeTurn = await canvas.screenshot(); await page.getByRole('group', { name: /island 42/ }).focus(); await page.keyboard.press('ArrowRight');
      check(!beforeTurn.equals(await canvas.screenshot()), 'Keyboard camera did not change rendered pixels.'); await page.getByRole('button', { name: 'Reset view', exact: true }).click();
      const homeImage = await canvas.screenshot(); const dragBox = await canvas.boundingBox(); check(dragBox, 'No orbit target.');
      const x = dragBox.x + dragBox.width * .52; const y = dragBox.y + dragBox.height * .52;
      if (size.touch) {
        const client = await context.newCDPSession(page);
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 6, y: y - i * 2 }] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await client.detach();
      } else {
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 70, y - 25, { steps: 8 }); await page.mouse.up();
      }
      check(!homeImage.equals(await canvas.screenshot()), 'Direct orbit did not change rendered pixels.');
      await page.getByRole('button', { name: 'Reset view', exact: true }).click(); await page.waitForTimeout(300);
      check(homeImage.equals(await canvas.screenshot()), 'Reset retained orbit momentum.');
      if (size.name === 'short-desktop') {
        await page.getByRole('button', { name: 'Copy link', exact: true }).click(); check(await page.evaluate(() => navigator.clipboard.readText()) === page.url(), 'Clipboard mismatch.');
        await page.evaluate(() => { const create = URL.createObjectURL.bind(URL); URL.createObjectURL = (blob) => { if (blob instanceof Blob) (window as Window & { postcardBlob?: Blob }).postcardBlob = blob; return create(blob); }; });
        const downloadPromise = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save postcard', exact: false }).click(); const download = await downloadPromise;
        check(download.suggestedFilename() === 'pocket-island-42.png', 'Wrong download name.'); await download.saveAs(`${output}/postcard.png`);
        check(await page.evaluate(async () => { const bitmap = await createImageBitmap(window.postcardBlob!); const valid = bitmap.width === 1600 && bitmap.height === 1100; bitmap.close(); return valid; }), 'Incorrect postcard dimensions.');
        await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click();
        await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).waitFor(); check(await page.evaluate(() => !!document.fullscreenElement), 'Fullscreen did not open.'); await bounds(page, size.height, 'fullscreen'); await page.screenshot({ path: `${output}/fullscreen.png` });
        await page.getByRole('button', { name: 'Exit fullscreen', exact: true }).click();
        await page.getByRole('button', { name: 'Sound off', exact: false }).click(); await page.waitForTimeout(100);
        check((await audioState(page)).states[0] === 'suspended', 'Paused world did not keep sound suspended.');
        await page.getByRole('button', { name: 'Play motion', exact: false }).click();
        await page.waitForFunction(() => { const probe = window.__pocketProbe; const analyser = probe.analysers[0]; if (!analyser || probe.contexts[0]?.state !== 'running') return false; const data = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(data); return data.some((value) => Math.abs(value) > .0001); });
        const surf = await audioState(page); check(surf.states[0] === 'running' && surf.rms > .0001, 'Ambient audio has no actual output.');
        await page.getByRole('button', { name: 'Landscape', exact: false }).click();
        const tones = (await audioState(page)).tones; await page.getByRole('button', { name: 'Winter', exact: true }).click();
        let peak = 0; for (let i = 0; i < 8; i++) { await page.waitForTimeout(35); peak = Math.max(peak, (await audioState(page)).rms); }
        check((await audioState(page)).tones >= tones + 2 && peak > .001, 'Season change did not produce a rendered audio cue.');
        console.log('Audio output:', JSON.stringify({ surfRms: surf.rms, seasonPeakRms: peak, contexts: surf.states.length }));
        await page.evaluate("Object.defineProperty(document, 'hidden', { configurable: true, get() { return true; } }); document.dispatchEvent(new Event('visibilitychange'));");
        await page.waitForFunction(() => window.__pocketProbe.contexts[0]?.state === 'suspended');
        await page.evaluate(() => { Reflect.deleteProperty(document, 'hidden'); document.dispatchEvent(new Event('visibilitychange')); });
        await page.waitForFunction(() => window.__pocketProbe.contexts[0]?.state === 'running');
        await page.getByRole('button', { name: 'Close', exact: false }).click();
        await page.waitForTimeout(4500); const first = await canvas.screenshot(); await page.waitForTimeout(180); const second = await canvas.screenshot(); check(!first.equals(second), 'Animated scene has no changed pixels.');
        await page.getByRole('button', { name: 'Turn view right', exact: true }).click();
        const metrics = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas')!; const gl = canvas.getContext('webgl2')!; const extension = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = String(gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); const start = performance.now();
          for (let i = 0; i < 121; i++) await new Promise<number>((resolve) => requestAnimationFrame(resolve));
          const clears = window.__pocketProbe.clears.filter((value) => value >= start);
          const uniqueFrames = clears.filter((value, i) => i === 0 || value - clears[i - 1]! > 3); const intervals = uniqueFrames.slice(1).map((value, i) => value - uniqueFrames[i]!); intervals.sort((a, b) => a - b);
          return { gpu, viewport: [innerWidth, innerHeight], dpr: devicePixelRatio, buffer: [canvas.width, canvas.height], frames: uniqueFrames.length, duration: performance.now() - start, median: intervals[Math.floor(intervals.length * .5)], p95: intervals[Math.floor(intervals.length * .95)], max: intervals.at(-1), over25ms: intervals.filter((value) => value > 25).length };
        }); console.log('Motion diagnostics:', JSON.stringify(metrics)); check(metrics.frames >= 115, 'Motion did not render through the sample.');
        await page.getByRole('button', { name: 'Pause', exact: false }).click(); await page.waitForTimeout(100);
        const paused = await canvas.screenshot(); await page.waitForTimeout(180); check(paused.equals(await canvas.screenshot()), 'Pause did not freeze the rendered scene.'); check((await audioState(page)).states[0] === 'suspended', 'Pause did not suspend ambient audio.');
        await page.getByRole('button', { name: 'Play motion', exact: false }).click(); await page.getByRole('button', { name: 'Sound on', exact: false }).click(); await page.waitForTimeout(100); check((await audioState(page)).states[0] === 'suspended', 'Mute did not suspend sound.');
        await page.reload({ waitUntil: 'networkidle' }); await page.getByRole('button', { name: 'Landscape', exact: false }).click(); check(await page.locator('#island-grove').inputValue() === '100', 'Reload lost landscape.');
        await page.getByRole('button', { name: 'New island', exact: false }).click(); check(new URL(page.url()).searchParams.get('seed') !== '42', 'New island did not change seed.');
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()); await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
      } else {
        await page.locator('#experiment-root > div').evaluate((element) => { Object.defineProperty(element, 'requestFullscreen', { value: undefined }); });
        await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).click(); await bounds(page, size.height, 'expanded fallback');
        await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Enter fullscreen', exact: true }).waitFor();
      }
    } finally { await context.close(); }
  }
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    for (const [seed, season, light, relief] of [[13, 'summer', 'morning', 80], [82, 'autumn', 'evening', 80], [901, 'winter', 'day', 80], [50976, 'spring', 'day', 0]] as const) {
      await page.goto(`${url}?seed=${seed}&season=${season}&light=${light}&grove=100&relief=${relief}`, { waitUntil: 'networkidle' }); await page.locator('canvas').waitFor();
      await page.screenshot({ path: `${output}/seed-${seed}.png` });
      for (let turn = 0; turn < 4; turn++) await page.getByRole('button', { name: 'Turn view right', exact: true }).click(); await page.screenshot({ path: `${output}/seed-${seed}-side.png` });
    }
    await page.goto(url, { waitUntil: 'networkidle' });
    const section = page.getByRole('region', { name: 'Your miniature island' });
    await section.evaluate((element: HTMLElement) => { Object.assign(element.style, { position: 'fixed', inset: '0', width: '640px', height: '400px', zIndex: '100' }); for (const child of element.children) if (!(child instanceof HTMLElement && child.querySelector('canvas'))) (child as HTMLElement).style.display = 'none'; });
    await page.waitForTimeout(150); await section.screenshot({ path: `${output}/thumbnail.png` });
  } finally { await context.close(); }
  const motion = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
  try {
    await motion.addInitScript(`
      globalThis.__cameraMatrices = [];
      const names = new WeakMap(); const get = WebGL2RenderingContext.prototype.getUniformLocation;
      WebGL2RenderingContext.prototype.getUniformLocation = function(program, name) { const location = get.call(this, program, name); if (location) names.set(location, name); return location; };
      const uniform = WebGL2RenderingContext.prototype.uniformMatrix4fv;
      WebGL2RenderingContext.prototype.uniformMatrix4fv = function(location, transpose, value, ...args) { if (names.get(location) === 'viewMatrix') globalThis.__cameraMatrices.push(Array.from(value).map(v => v.toFixed(4)).join(',')); return uniform.call(this, location, transpose, value, ...args); };
    `);
    const page = await motion.newPage(); await page.goto(url, { waitUntil: 'networkidle' }); await page.getByRole('button', { name: 'Pause', exact: false }).click();
    const canvas = page.locator('canvas'); const first = await canvas.screenshot(); await page.evaluate(() => { window.__cameraMatrices = []; }); await page.getByRole('button', { name: 'Turn view right', exact: true }).click(); await page.waitForTimeout(70); const middle = await canvas.screenshot({ path: `${output}/camera-middle.png` }); await page.waitForTimeout(400); const final = await canvas.screenshot();
    const matrices = await page.evaluate(() => new Set(window.__cameraMatrices).size); check(!first.equals(final) && matrices >= 3, 'Camera transition lacks intermediate rendered camera matrices.'); console.log('Camera transition:', JSON.stringify({ distinctRenderedViewMatrices: matrices, screenshotCaughtIntermediate: !first.equals(middle) && !middle.equals(final) }));
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click(); await page.getByRole('button', { name: 'Reset view', exact: true }).click(); await page.waitForTimeout(400);
  } finally { await motion.close(); }
  const unsupported = await browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
  try {
    await unsupported.addInitScript(`const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(kind, ...args) { return kind === 'webgl2' ? null : original.call(this, kind, ...args); };`);
    const page = await unsupported.newPage(); await page.goto(url, { waitUntil: 'networkidle' }); await page.getByRole('alert').filter({ hasText: 'needs WebGL 2' }).waitFor();
    await page.getByRole('button', { name: 'Save postcard', exact: false }).click(); await page.getByRole('status').filter({ hasText: 'could not be saved' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Layout, history, keyboard, clipboard, postcard, fullscreen/fallback, actual motion/audio, pause/mute, seed variety and GPU-failure checks passed.');
} finally {
  await browser?.close();
  if (server) { if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections(); await new Promise<void>((resolve, reject) => server!.httpServer.close((error) => error ? reject(error) : resolve())); }
}

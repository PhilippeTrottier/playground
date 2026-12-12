// Optional production-scene verification: node --import tsx experiments/paper-aperture/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';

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
let server: PreviewServer | undefined;
let browser: Browser | undefined;
const errors: string[] = [];
try {
  server = await preview({
    configFile: false, root: process.cwd(), base: '/', logLevel: 'silent',
    build: { outDir: 'dist' }, preview: { host: '127.0.0.1', port: 0, open: false },
  });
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
        globalThis.__paperAudio = [];
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function(target, ...args) {
          const result = connect.call(this, target, ...args);
          if (target instanceof AudioDestinationNode) {
            const analyser = this.context.createAnalyser();
            analyser.fftSize = 2048;
            connect.call(this, analyser);
            globalThis.__paperAudio.push({ context: this.context, analyser });
          }
          return result;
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
      check(await page.evaluate(() => (window as Window & { __paperAudio?: unknown[] }).__paperAudio?.length) === 0, 'Audio initialized before activation.');
      await page.getByRole('button', { name: 'Edit paper', exact: true }).click();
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
      // Sample the artwork alone so button hover and focus rings cannot pass a camera check.
      const area = await canvas.boundingBox();
      check(area, 'Missing canvas.');
      const center = () => page.screenshot({ clip: {
        x: area.x + area.width / 4, y: area.y + area.height / 4,
        width: area.width / 2, height: area.height / 2,
      } });
      const angled = await center();
      await page.getByRole('button', { name: 'Top view', exact: true }).click();
      const overhead = await center();
      check(!angled.equals(overhead), 'Top view did not change the sculpture projection.');
      await page.screenshot({ path: `${output}/${size.name}-overhead.png` });
      await page.locator('[aria-describedby="paper-camera-help"]').press('ArrowDown');
      check(!overhead.equals(await center()), 'Keyboard tilt did not leave top view.');
      await page.getByRole('button', { name: 'Reset view', exact: true }).click();
      check(angled.equals(await center()), 'Reset view did not restore the original angle.');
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
        await page.getByRole('button', { name: 'Hide controls', exact: true }).click();
        await page.getByRole('button', { name: 'Shape', exact: true }).click();
        const sculpture = page.locator('[aria-describedby="paper-camera-help"]');
        const shapeBox = await sculpture.boundingBox();
        check(shapeBox, 'Missing sculpture bounds.');
        const x = shapeBox.x + shapeBox.width * .5;
        const y = shapeBox.y + shapeBox.height * .6;
        const beforeShape = await canvas.screenshot();
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 100, y - 60, { steps: 10 });
        const middleShape = await canvas.screenshot();
        await page.mouse.move(x + 180, y - 95, { steps: 10 });
        await page.mouse.up();
        check(!beforeShape.equals(middleShape) && !middleShape.equals(await canvas.screenshot()), 'Direct shaping did not render intermediate geometry.');
        check(Number(new URL(page.url()).searchParams.get('fold')) > 72, 'Direct shaping did not change fold.');
        await sculpture.focus();
        const foldBeforeKey = Number(new URL(page.url()).searchParams.get('fold'));
        await page.keyboard.press('ArrowDown');
        check(Number(new URL(page.url()).searchParams.get('fold')) === foldBeforeKey - 2, 'Shape keyboard alternative failed.');
        await page.screenshot({ path: `${output}/direct-shaping.png` });
        await page.getByRole('button', { name: 'Full view', exact: true }).click();
        await page.waitForFunction(() => document.fullscreenElement !== null);
        check(await page.evaluate(() => document.fullscreenElement !== null), 'Native fullscreen did not activate.');
        await bounds(page, size.height, 'fullscreen');
        await page.screenshot({ path: `${output}/fullscreen.png` });
        await page.getByRole('button', { name: 'Exit full view', exact: true }).click();
        await page.waitForFunction(() => document.fullscreenElement === null);
        check(await page.evaluate(() => document.fullscreenElement === null), 'Fullscreen did not exit.');
        await page.evaluate(() => { Element.prototype.requestFullscreen = () => Promise.reject(new Error('Unsupported')); });
        await page.getByRole('button', { name: 'Full view', exact: true }).click();
        check(await page.locator('[data-immersed="true"]').count() === 1, 'Expanded fallback did not activate.');
        await page.keyboard.press('Escape');
        check(await page.locator('[data-immersed="true"]').count() === 0, 'Escape did not exit expanded view.');
        await page.getByRole('button', { name: 'Sound off', exact: true }).click();
        await page.waitForTimeout(350);
        async function audioSample() {
          return page.evaluate(async () => {
            const audio = (window as Window & { __paperAudio?: {context: AudioContext; analyser: AnalyserNode}[] }).__paperAudio?.[0];
            if (!audio) throw new Error('No activated audio output.');
            const samples = new Float32Array(audio.analyser.fftSize);
            let square = 0;
            let peak = 0;
            for (let frame = 0; frame < 12; frame++) {
              await new Promise(requestAnimationFrame);
              audio.analyser.getFloatTimeDomainData(samples);
              for (const value of samples) { square += value * value; peak = Math.max(peak, Math.abs(value)); }
            }
            return { state: audio.context.state, rms: Math.sqrt(square / (samples.length * 12)), peak };
          });
        }
        const silent = await audioSample();
        check(silent.rms < .0001, 'Stationary sculpture should be silent.');
        const foldingSample = audioSample();
        await sculpture.focus();
        for (let step = 0; step < 6; step++) {
          await page.keyboard.press('ArrowDown');
          await page.waitForTimeout(30);
        }
        const foldingAudio = await foldingSample;
        console.log('Actual audio output:', JSON.stringify({ silent, foldingAudio }));
        check(foldingAudio.rms > .0005 && foldingAudio.peak < .15, 'Moving creases did not produce bounded audio output.');
        await page.waitForTimeout(1000);
        check((await audioSample()).rms < .0001, 'Paused sculpture did not release its audio.');
        await page.getByRole('button', { name: 'Sound on', exact: true }).click();
        check((await audioSample()).state === 'suspended', 'Mute did not suspend the audio context.');
        await page.getByRole('button', { name: 'Sound off', exact: true }).click();
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        check((await audioSample()).state === 'suspended', 'Hidden scene did not suspend audio.');
        await page.evaluate(() => {
          Reflect.deleteProperty(document, 'hidden');
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.getByRole('button', { name: 'Sound on', exact: true }).click();
        await page.getByRole('button', { name: 'Orbit', exact: true }).click();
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
        await page.getByRole('button', { name: 'Edit paper', exact: true }).click();
        await page.getByRole('button', { name: 'Pinwheel', exact: true }).click();
        await page.screenshot({ path: `${output}/pinwheel.png` });
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Edit paper', exact: true }).click();
        check(await page.getByRole('button', { name: 'Pinwheel', exact: true }).getAttribute('aria-pressed') === 'true', 'Reload lost construction.');
        await page.getByRole('button', { name: 'Sound off', exact: true }).click();
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
        await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
        check((await audioSample()).state === 'suspended', 'Graphics loss did not suspend audio.');
        await bounds(page, size.height, 'interrupted-GPU');
      } else {
        await page.getByRole('button', { name: 'Hide controls', exact: true }).click();
        await page.getByRole('button', { name: 'Shape', exact: true }).click();
        const box = await canvas.boundingBox();
        check(box, 'Missing touch canvas.');
        const touch = await context.newCDPSession(page);
        const x = box.x + box.width * .45;
        const y = box.y + box.height * .56;
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let step = 1; step <= 8; step++) {
          await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 5, y: y - step * 7 }] });
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        check(Number(new URL(page.url()).searchParams.get('fold')) > 72, 'Touch shaping did not change fold.');
        await page.screenshot({ path: `${output}/${size.name}-touch-shape.png` });
        await page.getByRole('button', { name: 'Full view', exact: true }).click();
        await page.waitForFunction(() => document.fullscreenElement !== null);
        await bounds(page, size.height, `${size.name} fullscreen`);
        await page.screenshot({ path: `${output}/${size.name}-fullscreen.png` });
        await page.getByRole('button', { name: 'Exit full view', exact: true }).click();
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
    await page.getByRole('button', { name: 'Edit paper', exact: true }).click();
    await page.getByRole('button', { name: 'Save print', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'could not be saved' }).waitFor();
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Bounds, settings/history, direct shaping, keyboard, immersion/fallback, actual audio, PNG export, motion/pause, and GPU fallback checks passed.');
} finally {
  await browser?.close();
  if (server) {
    if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
    await new Promise<void>((resolve, reject) => server?.httpServer.close((error) => error ? reject(error) : resolve()));
  }
}

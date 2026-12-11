// Optional smoke check after npm run check:
// node --import tsx experiments/tiny-weather-window/verify-ui.ts
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function verifyBounds(page: Page, name: string, height: number): Promise<void> {
  const bounds = await page.locator('#experiment-root > div').boundingBox();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(bounds && bounds.y + bounds.height <= height + 1, `${name}: primary interface bottom ${bounds ? bounds.y + bounds.height : "unknown"} is below ${height}.`);
  check(!overflow, `${name}: horizontal overflow.`);
  console.log(`${name}: primary bottom ${Math.round(bounds.y + bounds.height)} / ${height}`);
}

const output = '.visual-checks/tiny-weather-window';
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
  const url = `http://127.0.0.1:${address.port}/experiments/tiny-weather-window/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'compact-desktop', width: 1280, height: 720, touch: false },
    { name: 'tablet', width: 768, height: 768, touch: true },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      isMobile: size.touch, hasTouch: size.touch, reducedMotion: 'reduce',
      acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'],
    });
    try {
      await context.addInitScript(() => {
        const NativeAudioContext = window.AudioContext;
        window.AudioContext = class extends NativeAudioContext {
          override createGain() {
            const gain = super.createGain();
            const scope = window as Window & { weatherAudio?: { context: AudioContext; analyser: AnalyserNode } };
            if (!scope.weatherAudio) {
              const analyser = this.createAnalyser();
              analyser.fftSize = 2048;
              analyser.smoothingTimeConstant = 0;
              gain.connect(analyser);
              scope.weatherAudio = { context: this, analyser };
            }
            return gain;
          }
        };
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Play motion', exact: true }).waitFor();
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      await verifyBounds(page, `${size.name} initial`, size.height);
      const canvas = page.locator('canvas');
      const snapshot = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
      const paused = await snapshot();
      await page.waitForTimeout(150);
      check(await snapshot() === paused, 'Reduced motion must start frozen.');
      if (size.name === 'short-desktop') {
        const bounds = await canvas.boundingBox();
        check(bounds, 'No canvas hit-test bounds.');
        for (const target of [{ x: 950, y: 387, name: 'headland' }, { x: 350, y: 400, name: 'cottage' }, { x: 535, y: 400, name: 'tree' }]) {
          await canvas.click({ position: { x: bounds.width * target.x / 1000, y: bounds.height * target.y / 650 } });
          check((await page.locator('p[role="status"]').innerText()).startsWith('Gust sent'), `Visible ${target.name} was incorrectly treated as water.`);
        }
      }
      await page.getByRole('button', { name: 'Send a gust' }).click();
      await page.getByRole('button', { name: 'Pause motion', exact: true }).waitFor();
      await page.waitForTimeout(150);
      check(await snapshot() !== paused, 'Gust must animate the scene.');
      await page.getByRole('button', { name: 'Pause motion', exact: true }).click();
      const frozen = await snapshot();
      await page.waitForTimeout(150);
      check(await snapshot() === frozen, 'Pause must freeze the scene.');
      await page.getByRole('button', { name: /Sunbreak/ }).click();
      check(new URL(page.url()).searchParams.get('hour') === '7.5', 'Sunbreak settings did not apply.');
      await page.getByRole('button', { name: /Blue hour/ }).click();
      check(new URL(page.url()).searchParams.get('hour') === '20.5', 'Blue hour settings did not apply.');
      await page.goBack();
      await page.waitForFunction(() => new URL(location.href).searchParams.get('hour') === '7.5');
      check(await page.getByRole('button', { name: /Sunbreak/ }).getAttribute('aria-pressed') === 'true', 'History did not restore the preset.');
      await page.getByRole('button', { name: /Blue hour/ }).click();
      await page.locator('#weather-rain').focus();
      await page.keyboard.press('End');
      check(new URL(page.url()).searchParams.get('rain') === '100', 'Keyboard slider did not update settings.');
      await verifyBounds(page, `${size.name} changed`, size.height);
      await page.screenshot({ path: `${output}/${size.name}-night-rain.png` });
      if (size.name === 'short-desktop') {
        check(await page.evaluate(() => !(window as Window & { weatherAudio?: unknown }).weatherAudio), 'Sound must not allocate or play before activation.');
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        // A still ripple must be visible without opting into animation.
        const beforeRipple = await snapshot();
        await canvas.focus();
        await page.keyboard.press('Enter');
        check(await snapshot() !== beforeRipple, 'Keyboard water interaction did not draw rings.');
        const interactionBounds = await canvas.boundingBox();
        check(interactionBounds, 'No interaction bounds.');
        await canvas.click({ position: { x: interactionBounds.width * 0.65, y: interactionBounds.height * 400 / 650 } });
        check((await page.locator('p[role="status"]').innerText()).startsWith('Ripple added'), 'Visible water near the shore did not ripple.');
        await page.getByRole('button', { name: 'Play motion', exact: true }).click();
        await page.getByRole('button', { name: 'Enable weather sound', exact: true }).click();
        const audio = () => page.evaluate(() => {
          const audio = (window as Window & { weatherAudio?: { context: AudioContext; analyser: AnalyserNode } }).weatherAudio;
          if (!audio) throw new Error('Audio was not created.');
          const samples = new Float32Array(audio.analyser.fftSize);
          audio.analyser.getFloatTimeDomainData(samples);
          const spectrum = new Float32Array(audio.analyser.frequencyBinCount);
          audio.analyser.getFloatFrequencyData(spectrum);
          const high = spectrum.slice(Math.floor(1800 / (audio.context.sampleRate / 2) * spectrum.length));
          return { state: audio.context.state, rms: Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length), peak: Math.max(...samples.map(Math.abs)), highBand: high.reduce((sum, value) => sum + 10 ** (value / 10), 0) };
        });
        await page.waitForTimeout(900);
        const rainyAudio = await audio();
        check(rainyAudio.state === 'running' && rainyAudio.rms > 0.001, 'No actual weather PCM output after activation.');
        await page.getByRole('button', { name: /Sunbreak/ }).click();
        await page.waitForTimeout(1800);
        const dryAudio = await audio();
        console.log(JSON.stringify({ rainyAudio, dryAudio }));
        check(dryAudio.highBand < rainyAudio.highBand * 0.5, 'Rainfall did not change the actual high-frequency sound output.');
        await page.getByRole('button', { name: /Squall/ }).click();
        await page.waitForTimeout(1800);
        const stormAudio = await audio();
        check(stormAudio.rms > dryAudio.rms * 1.5 && stormAudio.peak < 0.8, 'Storm audio did not react safely to stronger wind and rain.');
        const canvasBox = await canvas.boundingBox();
        check(canvasBox, 'No scene bounds.');
        await canvas.click({ position: { x: canvasBox.width * 0.88, y: canvasBox.height * 0.82 } });
        await page.screenshot({ path: `${output}/ripple-start.png` });
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${output}/ripple-spreading.png` });
        await page.getByRole('button', { name: /Clear night/ }).click();
        await page.waitForTimeout(1500);
        const quietAudio = await audio();
        const ripplePeak = await page.evaluate(async () => {
          const analyser = (window as Window & { weatherAudio?: { analyser: AnalyserNode } }).weatherAudio?.analyser;
          const canvas = document.querySelector('canvas');
          if (!analyser || !canvas) throw new Error('No activated audio or scene.');
          canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
          let peak = 0;
          for (let index = 0; index < 8; index++) {
            await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            const samples = new Float32Array(analyser.fftSize);
            analyser.getFloatTimeDomainData(samples);
            peak = Math.max(peak, ...samples.map(Math.abs));
          }
          return peak;
        });
        check(ripplePeak > quietAudio.peak * 1.5, 'Ripple event did not produce a distinct PCM response.');
        await page.waitForTimeout(300);
        await page.getByRole('button', { name: 'Send a gust', exact: true }).click();
        await page.waitForTimeout(350);
        const gustAudio = await audio();
        check(gustAudio.rms > quietAudio.rms * 1.3 && gustAudio.peak < 0.8, 'Gust did not produce bounded PCM output.');
        await page.screenshot({ path: `${output}/gust-motion.png` });
        await page.getByRole('button', { name: /Squall/ }).click();
        await page.waitForTimeout(1500);
        const motion = await page.evaluate(async () => {
          const canvas = document.querySelector('canvas');
          const context = canvas?.getContext('2d');
          if (!canvas || !context) throw new Error('No canvas.');
          const intervals: number[] = [];
          const hashes: number[] = [];
          let previous = performance.now();
          for (let index = 0; index < 120; index++) {
            const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            intervals.push(now - previous); previous = now;
            if (index % 10 === 0) {
              const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
              let hash = 2166136261;
              for (let offset = 0; offset < pixels.length; offset += 64) hash = Math.imul(hash ^ (pixels[offset] ?? 0), 16777619);
              hashes.push(hash);
            }
          }
          const sorted = intervals.slice(1).sort((a, b) => a - b);
          const gl = document.createElement('canvas').getContext('webgl');
          const debug = gl?.getExtension('WEBGL_debug_renderer_info');
          return { viewport: [innerWidth, innerHeight], pixelRatio: devicePixelRatio, frames: intervals.length, duration: intervals.reduce((sum, value) => sum + value, 0), p50: sorted[Math.floor(sorted.length * 0.5)], p95: sorted[Math.floor(sorted.length * 0.95)], max: sorted.at(-1), over25ms: sorted.filter((value) => value > 25).length, distinctRenderedSamples: new Set(hashes).size, renderer: gl && debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : 'Canvas 2D; GPU renderer unavailable', userAgent: navigator.userAgent };
        });
        console.log(JSON.stringify({ motion }));
        check(motion.distinctRenderedSamples === 12, 'Animation callbacks did not produce changing rendered pixels.');
        await page.getByRole('button', { name: 'Pause motion', exact: true }).click();
        await page.waitForTimeout(180);
        check((await audio()).state === 'suspended', 'Pause did not suspend actual audio processing.');
        const pausedPixels = await snapshot();
        await page.waitForTimeout(180);
        check(await snapshot() === pausedPixels, 'Motion sampling left a stale animation after pause.');
        await page.getByRole('button', { name: 'Play motion', exact: true }).click();
        await page.waitForTimeout(180);
        check((await audio()).state === 'running', 'Play did not resume weather audio.');
        await page.evaluate(() => {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.waitForTimeout(180);
        check((await audio()).state === 'suspended', 'Hidden-document handler did not suspend audio.');
        const hiddenPixels = await snapshot();
        await page.waitForTimeout(150);
        check(await snapshot() === hiddenPixels, 'Hidden-document handler continued drawing.');
        await page.evaluate(() => {
          Reflect.deleteProperty(document, 'hidden');
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.waitForTimeout(180);
        check((await audio()).state === 'running', 'Visible-document handler did not resume activated audio.');
        await page.getByRole('button', { name: 'Mute weather sound', exact: true }).click();
        await page.waitForTimeout(180);
        check((await audio()).state === 'suspended', 'Mute did not suspend weather audio.');
        await page.getByRole('button', { name: /Clear night/ }).click();
        await page.waitForTimeout(1400);
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).click();
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).waitFor();
        await page.waitForFunction(() => Boolean(document.fullscreenElement), undefined, { timeout: 3000 });
        check(await page.evaluate(() => Boolean(document.fullscreenElement)), 'Native fullscreen did not activate.');
        await page.screenshot({ path: `${output}/fullscreen-night.png` });
        await page.getByRole('button', { name: 'Weather', exact: true }).click();
        await page.getByRole('button', { name: /Squall/ }).click();
        await page.screenshot({ path: `${output}/fullscreen-weather-controls.png` });
        await page.getByRole('button', { name: 'Close weather controls', exact: true }).click();
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).click();
        await page.evaluate(() => { HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Fullscreen unavailable')); });
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).click();
        check(await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).isVisible(), 'Expanded fallback is missing.');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Pause motion', exact: true }).click();
        await page.getByRole('button', { name: /Blue hour/ }).click();
        await page.locator('#weather-rain').focus(); await page.keyboard.press('End');
        console.log(JSON.stringify({ motion, audio: { rainyAudio, dryAudio, stormAudio, quietAudio, ripplePeak, gustAudio } }));
        await page.getByRole('button', { name: /Copy weather link/ }).click();
        check(await page.evaluate(() => navigator.clipboard.readText()) === page.url(), 'Clipboard link differs from the scene.');
        await page.evaluate(() => {
          const original = URL.createObjectURL.bind(URL);
          URL.createObjectURL = (object) => {
            if (object instanceof Blob) (window as Window & { postcard?: Blob }).postcard = object;
            return original(object);
          };
        });
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: /Save postcard/ }).click();
        const download = await downloadPromise;
        check(download.suggestedFilename() === 'a-little-weather.png', 'Unexpected download filename.');
        await download.saveAs(`${output}/postcard.png`);
        const image = await page.evaluate(async () => {
          const blob = (window as Window & { postcard?: Blob }).postcard;
          if (!blob) throw new Error('No exported image.');
          const bitmap = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d');
          if (!context) throw new Error('No postcard context.');
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          const points: [number, number][] = [[0, 50], [20, 100], [1790, 300], [100, 1190]];
          return {
            width: canvas.width, height: canvas.height,
            edges: points.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data)),
          };
        });
        check(image.width === 1800 && image.height === 1250, 'Wrong postcard dimensions.');
        for (const pixel of image.edges) check(JSON.stringify(pixel) === '[250,243,227,255]', 'Art spilled into the paper border.');
        await page.reload({ waitUntil: 'networkidle' });
        check(await page.locator('#weather-rain').inputValue() === '100', 'Reload lost the rainfall.');
        check(await page.locator('#weather-hour').inputValue() === '20.5', 'Reload lost the time.');
      }
      if (size.name === 'phone') {
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).click();
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).waitFor();
        await page.screenshot({ path: `${output}/phone-expanded.png` });
        await page.getByRole('button', { name: 'Weather', exact: true }).click();
        await page.getByRole('button', { name: /Clear night/ }).click();
        await page.getByRole('button', { name: 'Close weather controls', exact: true }).click();
        // This headless host cannot resize a native fullscreen OS window.
        // Verify live portrait/landscape resizing through the expanded fallback.
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).click();
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).waitFor();
        await page.evaluate(() => { HTMLElement.prototype.requestFullscreen = () => Promise.reject(new Error('Fullscreen unavailable')); });
        await page.getByRole('button', { name: 'Enter fullscreen view', exact: true }).click();
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).waitFor();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForFunction(() => innerWidth === 844 && innerHeight === 390);
        await page.screenshot({ path: `${output}/phone-landscape-expanded.png` });
        const exit = await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).boundingBox();
        const art = await canvas.boundingBox();
        check(exit && exit.y + exit.height <= 390 && art && art.y >= 0 && art.y + art.height <= 390, 'Landscape immersion clipped the artwork or exit.');
        await page.getByRole('button', { name: 'Exit fullscreen view', exact: true }).click();
      }
    } finally {
      await context.close();
    }
  }
  check(errors.length === 0, errors.join('\n'));
  console.log('Viewport, animation, history, keyboard, clipboard, postcard, and reload checks passed.');
} finally {
  await browser?.close();
  if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}

// Optional integration check: node --import tsx experiments/type-tide/verify-ui.ts
import { chromium } from 'playwright';
import type { PreviewServer } from 'vite';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';

function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function bounds(page: Page, height: number, label: string) {
  const box = await page.locator('#experiment-root > div').boundingBox();
  check(box && box.y + box.height <= height + 1, `${label}: primary interface is below the viewport: ${JSON.stringify(box)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label}: horizontal overflow`);
  for (const region of ['Kinetic typography studio', 'Typography controls']) {
    const regionLocator = page.getByRole(region === 'Typography controls' ? 'complementary' : 'region', { name: region });
    if (!await regionLocator.count()) continue;
    const child = await page.getByRole(region === 'Typography controls' ? 'complementary' : 'region', { name: region }).boundingBox();
    check(child && child.y + child.height <= height + 1, `${label}: ${region} extends below the viewport: ${JSON.stringify(child)}`);
  }
  console.log(`${label}: primary bottom ${Math.round(box.y + box.height)} / ${height}`);
}

const output = '.visual-checks/type-tide';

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
  const url = `http://127.0.0.1:${address.port}/experiments/type-tide/`;
  for (const size of [
    { name: 'short-desktop', width: 1366, height: 768, touch: false },
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'small-phone', width: 360, height: 740, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch,
      reducedMotion: 'reduce', deviceScaleFactor: 1, acceptDownloads: true,
    });
    try {
      await context.addInitScript(`
        globalThis.__typeDraws = [];
        const clear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(mask) {
          if (this.getParameter(this.FRAMEBUFFER_BINDING) === null) globalThis.__typeDraws.push(performance.now());
          return clear.call(this, mask);
        };
      `);
      await context.addInitScript(`
        const state = { contexts: [], analyser: null, starts: 0 };
        globalThis.__typeAudio = state;
        const Original = window.AudioContext;
        window.AudioContext = new Proxy(Original, {
          construct(target, args) {
            const context = Reflect.construct(target, args);
            state.contexts.push(context);
            const createGain = context.createGain.bind(context);
            context.createGain = function() {
              const gain = createGain();
              if (!state.analyser) {
                const analyser = context.createAnalyser();
                const sink = createGain(); sink.gain.value = 0;
                gain.connect(analyser); analyser.connect(sink); sink.connect(context.destination); state.analyser = analyser;
              }
              return gain;
            };
            const createOscillator = context.createOscillator.bind(context);
            context.createOscillator = function() { state.starts++; return createOscillator(); };
            return context;
          }
        });
      `);
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      await page.waitForTimeout(200);
      await bounds(page, size.height, `${size.name} initial`);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      check(await page.getByRole('button', { name: 'Play', exact: true }).count(), 'Reduced motion did not start paused.');
      const still = await canvas.screenshot();
      await page.waitForTimeout(120);
      check(still.equals(await canvas.screenshot()), 'Reduced motion scene did not remain still.');
      await page.getByRole('button', { name: 'Customize', exact: true }).click();
      await bounds(page, size.height, size.name + ' controls');
      await page.getByRole('textbox', { name: 'Your phrase' }).fill('hello 3d!');
      await page.getByRole('button', { name: 'Set', exact: true }).click();
      check(await page.getByRole('textbox', { name: 'Your phrase' }).inputValue() === 'HELLO 3D!', 'Phrase was not normalized.');
      await page.getByRole('button', { name: 'Bounce', exact: true }).click();
      await page.getByRole('button', { name: 'Pool party', exact: true }).click();
      await page.locator('#type-energy').focus();
      await page.keyboard.press('End');
      check(await page.locator('#type-energy').inputValue() === '100', 'Keyboard energy control failed.');
      check(new URL(page.url()).search === '', 'Private phrase entered the URL.');
      await bounds(page, size.height, `${size.name} edited`);
      await page.screenshot({ path: `${output}/${size.name}-edited.png` });
      await page.getByRole('textbox', { name: 'Your phrase' }).fill('hello 🌊');
      await page.getByRole('button', { name: 'Set', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: 'Use A–Z' }).waitFor();
      check(await page.getByRole('group', { name: /^3D block letters/ }).getAttribute('aria-label') === '3D block letters spelling HELLO 3D!. Bounce motion, paused.', 'Invalid phrase replaced the sculpture.');
      await bounds(page, size.height, `${size.name} error`);
      await page.getByRole('textbox', { name: 'Your phrase' }).fill('MAKE WAVES');
      await page.getByRole('button', { name: 'Set', exact: true }).click();
      if (size.name === 'short-desktop') {
        const beforeTurn = await canvas.screenshot();
        await page.getByRole('group', { name: /^3D block letters/ }).focus();
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(100);
        check(!beforeTurn.equals(await canvas.screenshot()), 'Keyboard camera did not change rendered pixels.');
        await page.getByRole('button', { name: 'Reset view', exact: true }).click();
        await page.waitForTimeout(500);
        for (let turn = 0; turn < 10; turn++) await page.getByRole('button', { name: 'Turn view right', exact: true }).click();
        await page.waitForTimeout(800);
        const settledDraws = await page.evaluate(() => (window as Window & { __typeDraws?: number[] }).__typeDraws!.length);
        await page.waitForTimeout(180);
        check(await page.evaluate((count) => (window as Window & { __typeDraws?: number[] }).__typeDraws!.length === count, settledDraws), 'Camera at its turn limit kept rendering while paused.');
        await page.getByRole('button', { name: 'Reset view', exact: true }).click();
        await page.waitForTimeout(600);
        await page.evaluate(() => {
          const create = URL.createObjectURL.bind(URL);
          URL.createObjectURL = (blob) => {
            if (blob instanceof Blob) (window as Window & { typeBlob?: Blob }).typeBlob = blob;
            return create(blob);
          };
        });
        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Save PNG', exact: true }).click();
        const download = await downloadPromise;
        check(download.suggestedFilename() === 'type-tide-make-waves.png', 'Unexpected export name.');
        await download.saveAs(`${output}/print.png`);
        const dimensions = await page.evaluate(async () => {
          const blob = (window as Window & { typeBlob?: Blob }).typeBlob;
          if (!blob) throw new Error('No image data.');
          const bitmap = await createImageBitmap(blob);
          const result = [bitmap.width, bitmap.height];
          bitmap.close();
          return result;
        });
        check(dimensions[0] === 1920 && dimensions[1] === 1200, 'Incorrect export dimensions.');
        await page.getByRole('button', { name: 'Close controls', exact: true }).click();
        await page.getByRole('button', { name: 'Immerse', exact: true }).click();
        await page.waitForTimeout(200);
        const immersed = await page.locator('#experiment-root > div').boundingBox();
        check(immersed && immersed.width === size.width && immersed.height === size.height, 'Immersion did not fill the viewport.');
        await page.screenshot({ path: output + '/immersed.png' });
        await page.getByRole('button', { name: 'Exit view', exact: true }).click();
        await page.locator('#experiment-root > div').evaluate((element: HTMLElement) => { element.requestFullscreen = () => Promise.reject(new Error('Unavailable')); });
        await page.getByRole('button', { name: 'Immerse', exact: true }).click();
        check(await page.getByRole('button', { name: 'Exit view', exact: true }).count(), 'Expanded fallback unavailable.');
        await page.keyboard.press('Escape');
        check(await page.getByRole('button', { name: 'Immerse', exact: true }).count(), 'Escape did not close expanded fallback.');
        await page.getByRole('button', { name: 'Customize', exact: true }).click();
        await page.getByRole('button', { name: 'Twist', exact: true }).click();
        await page.getByRole('button', { name: 'After hours', exact: true }).click();
        const audioBefore = await page.evaluate(() => (window as Window & { __typeAudio?: { contexts: AudioContext[] } }).__typeAudio!.contexts.length);
        check(audioBefore === 0, 'Audio context existed before opt-in.');
        await page.getByRole('button', { name: 'Sound on', exact: true }).click();
        await page.getByRole('button', { name: 'Mute', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.waitForTimeout(4000);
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
          const draws = ((window as Window & { __typeDraws?: number[] }).__typeDraws ?? []).filter((time) => time >= start);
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
        const audioMetrics = await page.evaluate(async () => {
          const state = (window as Window & { __typeAudio?: { contexts: AudioContext[]; analyser?: AnalyserNode; starts: number } }).__typeAudio!;
          const values = new Float32Array(state.analyser!.fftSize);
          let peak = 0; let square = 0; let nonzero = 0;
          for (let frame = 0; frame < 75; frame++) {
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            state.analyser!.getFloatTimeDomainData(values);
            let framePeak = 0;
            for (const value of values) { framePeak = Math.max(framePeak, Math.abs(value)); square += value * value; }
            peak = Math.max(peak, framePeak); if (framePeak > .0001) nonzero++;
          }
          return { peak, rms: Math.sqrt(square / (75 * values.length)), nonzeroFrames: nonzero, notes: state.starts, state: state.contexts[0]!.state };
        });
        console.log('Actual audio graph output:', JSON.stringify(audioMetrics));
        check(audioMetrics.peak > .001 && audioMetrics.peak < .5 && audioMetrics.nonzeroFrames > 10 && audioMetrics.notes > 2, 'Wave motion did not produce bounded nonzero audio output.');
        check(metrics.renderedFrames > 80, 'Insufficient actual rendered WebGL frames.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        const paused = await canvas.screenshot();
        await page.waitForTimeout(150);
        check(paused.equals(await canvas.screenshot()), 'Paused scene is still moving.');
        check(await page.evaluate(() => (window as Window & { __typeAudio?: { contexts: AudioContext[] } }).__typeAudio!.contexts[0]!.state) === 'suspended', 'Pause did not suspend sound.');
        await page.getByRole('button', { name: 'Rewind motion & view', exact: true }).click();
        await page.screenshot({ path: `${output}/after-hours.png` });
        await page.getByRole('button', { name: 'Nudge', exact: true }).click();
        check(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 'Nudge did not start motion.');
        await page.waitForTimeout(100);
        const nudged = await canvas.screenshot();
        await page.waitForTimeout(100);
        check(!nudged.equals(await canvas.screenshot()), 'Nudge did not produce visible motion.');
        check(await page.evaluate(() => (window as Window & { __typeAudio?: { contexts: AudioContext[] } }).__typeAudio!.contexts[0]!.state) === 'running', 'Nudge did not resume enabled sound.');
        await page.getByRole('button', { name: 'Mute', exact: true }).click();
        const startsAtMute = await page.evaluate(() => (window as Window & { __typeAudio?: { starts: number } }).__typeAudio!.starts);
        await page.waitForTimeout(200);
        check(await page.evaluate((starts) => { const state = (window as Window & { __typeAudio?: { contexts: AudioContext[]; starts: number } }).__typeAudio!; return state.contexts[0]!.state === 'suspended' && state.starts === starts; }, startsAtMute), 'Mute did not suspend audio and stop new voices.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        if (await page.getByRole('button', { name: 'Customize', exact: true }).count()) await page.getByRole('button', { name: 'Customize', exact: true }).click();
        await page.getByRole('button', { name: 'Sorbet', exact: true }).click();
        await page.locator('#type-energy').fill('0');
        await page.getByRole('button', { name: 'Close controls', exact: true }).click();
        const stillLetters = await canvas.screenshot();
        const point = await page.evaluate(async (encoded) => {
          const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const sample = document.createElement('canvas'); sample.width = image.width; sample.height = image.height;
          const context = sample.getContext('2d')!; context.drawImage(image, 0, 0); image.close();
          const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
          for (let y = 80; y < sample.height - 180; y += 4) for (let x = 80; x < sample.width - 80; x += 4) {
            const i = (y * sample.width + x) * 4;
            if (pixels[i]! > 170 && pixels[i + 1]! < 145 && pixels[i + 2]! < 140) return { x, y };
          }
          throw new Error('No rendered red letter found.');
        }, stillLetters.toString('base64'));
        await canvas.click({ position: point });
        check(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 'Tap did not start a wave.');
        await page.waitForTimeout(70);
        await canvas.screenshot({ path: output + '/tap-wave-070.png' });
        await page.waitForTimeout(100);
        const springFrame = await canvas.screenshot({ path: output + '/tap-wave-170.png' });
        check(!stillLetters.equals(springFrame), 'Tap did not move rendered letters at zero energy.');
        await page.waitForTimeout(130);
        await canvas.screenshot({ path: output + '/tap-wave-300.png' });
        await page.waitForTimeout(2200);
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        await page.getByRole('group', { name: /^3D block letters/ }).focus();
        await page.keyboard.press('Space');
        check(await page.getByRole('button', { name: 'Pause', exact: true }).count(), 'Keyboard wave did not start motion.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        await page.getByRole('button', { name: 'Customize', exact: true }).click();
        await page.getByRole('textbox', { name: 'Your phrase' }).fill('EIGHTEENCHARACTERS');
        await page.getByRole('button', { name: 'Set', exact: true }).click();
        await page.locator('#type-energy').fill('100');
        await page.getByRole('button', { name: 'Close controls', exact: true }).click();
        for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Turn view right', exact: true }).click();
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await page.waitForTimeout(700);
        const longBefore = await canvas.screenshot({ path: output + '/long-phrase-1.png' });
        await page.waitForTimeout(160);
        check(!longBefore.equals(await canvas.screenshot({ path: output + '/long-phrase-2.png' })), 'Long phrase motion did not render.');
        await page.getByRole('button', { name: 'Pause', exact: true }).click();
        await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
        await page.getByRole('alert').filter({ hasText: 'graphics context' }).waitFor();
        await bounds(page, size.height, 'interrupted-GPU');
      }
      if (size.touch) {
        await page.getByRole('button', { name: 'Close controls', exact: true }).click();
        await page.getByRole('button', { name: 'Immerse', exact: true }).click();
        await page.waitForTimeout(150);
        const immersive = await page.locator('#experiment-root > div').boundingBox();
        check(immersive && immersive.width === size.width && immersive.height === size.height, size.name + ': immersion did not fill the viewport.');
        await page.screenshot({ path: output + '/' + size.name + '-immersed.png' });
        await page.getByRole('button', { name: 'Exit view', exact: true }).click();
      }
    } finally { await context.close(); }
  }
  const thumbnail = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' });
  try {
    const page = await thumbnail.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    const studio = page.getByRole('region', { name: 'Kinetic typography studio' });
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
    check(await page.getByRole('button', { name: 'Save PNG', exact: true }).isDisabled(), 'Unavailable scene allowed export.');
    await bounds(page, 844, 'unsupported-GPU');
    await page.screenshot({ path: `${output}/unsupported-gpu.png` });
  } finally { await unsupported.close(); }
  check(errors.length === 0, errors.join('\n'));
  console.log('Bounds, phrase/error, keyboard, PNG export, rendered motion/pause, nudge, and GPU fallback checks passed.');
} finally {
  try { await browser?.close(); }
  finally {
    if (server) {
      const http = server.httpServer;
      if ('closeAllConnections' in http) http.closeAllConnections();
      await new Promise<void>((resolve, reject) => http.close((error) => error ? reject(error) : resolve()));
    }
  }
}

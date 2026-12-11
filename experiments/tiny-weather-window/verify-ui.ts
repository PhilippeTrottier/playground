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
  check(bounds && bounds.y + bounds.height <= height + 1, `${name}: primary interface is below the fold.`);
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
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Play motion', exact: true }).waitFor();
      await verifyBounds(page, `${size.name} initial`, size.height);
      await page.screenshot({ path: `${output}/${size.name}-initial.png` });
      const canvas = page.locator('canvas');
      const snapshot = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
      const paused = await snapshot();
      await page.waitForTimeout(150);
      check(await snapshot() === paused, 'Reduced motion must start frozen.');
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

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import type { Browser } from 'playwright';
import { preview } from 'vite';
import { studioRoute } from './studio/routes.ts';
import type { PreviewServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const slug = process.argv[2] ?? 'gallery';
const query = process.argv[3] ?? '';
if (process.argv.length > 4 || !/^(?:gallery|[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(slug) || (query && !query.startsWith('?'))) {
  throw new Error('Usage: npm run visual -- <slug|gallery> ["?query=settings"]');
}
const dist = path.join(root, 'dist');
const html = await readFile(path.join(dist, 'index.html'), 'utf8').catch(() => {
  throw new Error('No production build. Run npm run check first.');
});
// Inspect the built artifact, not current env settings: the last build may use a hosting path.
const canonical = /rel="canonical" href="([^"]+)"/.exec(html)?.[1];
const base = canonical ? new URL(canonical).pathname : '/';
const route = slug === 'gallery' ? '' : studioRoute(slug)?.route.slice(1) ?? `experiments/${slug}/`;
await readFile(path.join(dist, route, 'index.html'));
const output = path.join(root, '.visual-checks', slug, new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(output, { recursive: true });
const errors: string[] = [];
const reports: { name: string; url: string; screenshot: string; accessibility: string; overflow: boolean }[] = [];
let browser: Browser | undefined;
let server: PreviewServer | undefined;

try {
  browser = await chromium.launch({ headless: true, timeout: 15_000 });
  server = await preview({
    configFile: false, root, base, logLevel: 'silent',
    build: { outDir: dist },
    preview: { host: '127.0.0.1', port: 0, open: false },
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview port.');
  const url = `http://127.0.0.1:${address.port}${base}${route}${query}`;
  for (const size of [
    { name: 'desktop', width: 1440, height: 1000, touch: false },
    { name: 'mobile', width: 390, height: 844, touch: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: 1, isMobile: size.touch, hasTouch: size.touch,
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      page.on('pageerror', (error) => errors.push(`${size.name}: ${error.message}`));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(`${size.name}: ${message.text()}`);
      });
      const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 15_000 });
      if (response?.status() !== 200) throw new Error(`Page returned HTTP ${response?.status()}`);
      await page.locator('main').waitFor();
      await page.locator('#experiment-root .pg-loading').waitFor({ state: 'hidden' });
      await page.evaluate(() => document.fonts.ready);
      const screenshot = path.join(output, `${size.name}.png`);
      const accessibility = path.join(output, `${size.name}.aria.yml`);
      await page.screenshot({ path: screenshot, fullPage: true });
      await writeFile(accessibility, await page.locator('body').ariaSnapshot());
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      reports.push({ name: size.name, url: page.url(), screenshot, accessibility, overflow });
    } finally {
      await context.close();
    }
  }
} catch (error) {
  errors.push(error instanceof Error ? error.message : String(error));
} finally {
  try { await browser?.close(); }
  finally {
    if (server) {
      if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections();
      await new Promise<void>((resolve, reject) => server?.httpServer.close((error) => error ? reject(error) : resolve()));
    }
  }
}
await writeFile(path.join(output, 'report.json'), JSON.stringify({ reports, errors }, null, 2));
console.log(`Visual artifacts: ${output}`);
for (const report of reports) console.log(`${report.name}: ${report.screenshot}${report.overflow ? ' (page overflows horizontally; inspect)' : ''}`);
if (errors.length) {
  console.error(errors.join('\n'));
  console.error('If Chromium is missing, run npm run browser:install. If execution is blocked, report it; do not fall back to desktop control.');
  process.exitCode = 1;
} else {
  console.log('Headless captures completed. Inspect the images and accessibility snapshots; capture success is not a visual quality verdict.');
}

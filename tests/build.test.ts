import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { build, createServer, preview } from 'vite';
import type { ViteDevServer, PreviewServer } from 'vite';
import { afterEach, expect, it } from 'vitest';
import { playgroundConfig } from '../scripts/vite.ts';
import { cleanFixture, fixture, writeExperiment } from './helpers.ts';

let root: string | undefined;
let dev: ViteDevServer | undefined;
let serving: PreviewServer | undefined;

afterEach(async () => {
  await dev?.close();
  dev = undefined;
  if (serving)
    await new Promise<void>((resolve, reject) =>
      serving?.httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  serving = undefined;
  if (root) await cleanFixture(root);
  root = undefined;
});

it('builds independent entries and serves direct URLs without SPA fallback', async () => {
  root = await fixture();
  await writeExperiment(root, 'alpha');
  await writeExperiment(root, 'beta');
  const config = await playgroundConfig(root, 'https://example.com');
  await build({ ...config, configFile: false, logLevel: 'silent' });
  const dist = path.join(root, 'dist');
  interface Chunk {
    file: string;
    imports?: string[];
    dynamicImports?: string[];
  }
  const manifest = JSON.parse(
    await readFile(path.join(dist, '.vite/manifest.json'), 'utf8'),
  ) as Record<string, Chunk>;
  async function graph(key: string, seen = new Set<string>()): Promise<string> {
    if (seen.has(key)) return '';
    seen.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing chunk ${key}`);
    return (
      (await readFile(path.join(dist, chunk.file), 'utf8')) +
      (
        await Promise.all(
          [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])].map((entry) =>
            graph(entry, seen),
          ),
        )
      ).join('')
    );
  }
  expect(await readFile(path.join(dist, 'licenses.md'), 'utf8')).toContain('MIT License');
  const gallery = await graph('index.html');
  const alpha = await graph('experiments/alpha/index.html');
  expect(gallery).not.toContain('UNIQUE_alpha_RUNTIME');
  expect(gallery).not.toContain('UNIQUE_beta_RUNTIME');
  expect(alpha).toContain('UNIQUE_alpha_RUNTIME');
  expect(alpha).not.toContain('UNIQUE_beta_RUNTIME');
  serving = await preview({
    ...config,
    configFile: false,
    logLevel: 'silent',
    preview: { host: '127.0.0.1', port: 0 },
  });
  const address = serving.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview port.');
  const origin = `http://127.0.0.1:${address.port}`;
  const response = await fetch(`${origin}/experiments/alpha/?seed=42`);
  expect(response.status).toBe(200);
  expect(await response.text()).toContain('Title alpha');
  expect((await fetch(`${origin}/missing-experiment/`)).status).toBe(404);

  // Remove each fixture, then build the survivor and finally the empty gallery.
  for (const slug of ['alpha', 'beta']) {
    await rm(path.join(root, 'experiments', slug), { recursive: true });
    await build({ ...(await playgroundConfig(root)), configFile: false, logLevel: 'silent' });
    await expect(readFile(path.join(dist, 'experiments', slug, 'index.html'))).rejects.toThrow();
    if (slug === 'alpha') {
      expect(await readFile(path.join(dist, 'experiments/beta/index.html'), 'utf8')).toContain(
        'Title beta',
      );
    }
    expect(await readFile(path.join(dist, 'index.html'), 'utf8')).toContain('Playground');
  }
});

it('discovers added and removed experiments without restarting the dev server', async () => {
  root = await fixture();
  dev = await createServer({
    ...(await playgroundConfig(root)),
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, fs: { allow: [root] } },
  });
  await dev.listen();
  const address = dev.httpServer?.address();
  if (!address || typeof address === 'string') throw new Error('No dev port.');
  const origin = `http://127.0.0.1:${address.port}`;
  expect((await fetch(origin)).status).toBe(200);
  const css = await fetch(`${origin}/src/shared/shell.css`);
  expect(css.status).toBe(200);
  expect(await css.text()).toContain('.pg-topbar');
  const entry = await fetch(`${origin}/src/gallery/entry.tsx`);
  expect(entry.status).toBe(200);
  expect(await entry.text()).toContain('hydrateRoot');
  await writeExperiment(root, 'late-arrival');
  await expect
    .poll(async () => (await fetch(`${origin}/experiments/late-arrival/`)).status, {
      timeout: 10_000,
    })
    .toBe(200);
  await expect.poll(async () => (await fetch(origin)).text()).toContain('Title late-arrival');
  const boot = await fetch(`${origin}/experiments/late-arrival/boot.ts`);
  expect(boot.status).toBe(200);
  expect(await boot.text()).toContain('loadExperiment');
  await rm(path.join(root, 'experiments/late-arrival'), { recursive: true });
  await expect
    .poll(async () => (await fetch(`${origin}/experiments/late-arrival/`)).status, {
      timeout: 10_000,
    })
    .toBe(404);
});


it('serves project Pages routes, navigation, assets, and SEO under a hosting path', async () => {
  root = await fixture();
  await writeExperiment(root, 'alpha');
  const config = await playgroundConfig(root, 'https://example.com/playground');
  await build({ ...config, configFile: false, logLevel: 'silent' });
  serving = await preview({ ...config, configFile: false, logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 } });
  const address = serving.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview port.');
  const origin = `http://127.0.0.1:${address.port}`;
  const gallery = await (await fetch(`${origin}/playground/`)).text();
  expect(gallery).toContain('href="/playground/experiments/alpha/"');
  const response = await fetch(`${origin}/playground/experiments/alpha/?seed=42`);
  expect(response.status).toBe(200);
  const page = await response.text();
  expect(page).toContain('href="/playground/"');
  expect(page).toContain('href="https://example.com/playground/experiments/alpha/"');
  expect(page).toContain('content="https://example.com/playground/previews/');
  expect(page).not.toContain('noindex');
  for (const match of (gallery + page).matchAll(/(?:src|href)="(\/playground\/(?:assets|previews)\/[^" ]+)"/g)) {
    expect((await fetch(origin + match[1])).status).toBe(200);
  }
  expect(await (await fetch(`${origin}/playground/sitemap.xml`)).text()).toContain('https://example.com/playground/experiments/alpha/');
  expect((await fetch(`${origin}/playground/missing/`)).status).toBe(404);
});

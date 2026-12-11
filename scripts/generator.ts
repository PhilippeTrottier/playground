import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { discoverExperiments } from './catalog.ts';
import { experimentPage, galleryPage, normalizeSiteUrl, sitemap } from './pages.tsx';
import { siteBasePath } from './site-url.ts';
import type { GalleryItem } from '../src/shared/metadata.ts';

async function writeChanged(file: string, content: string | Uint8Array): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const previous = await readFile(file).catch(() => undefined);
  const next = Buffer.from(content);
  if (!previous?.equals(next)) await writeFile(file, next);
}

async function removeStale(directory: string, keep: Set<string>): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) await removeStale(target, keep);
    else if (!keep.has(target)) await rm(target);
    // Empty directories are harmless and keep dev watchers stable.
  }
}

export async function generate(root: string, rawSiteUrl?: string): Promise<string[]> {
  const siteUrl = normalizeSiteUrl(rawSiteUrl);
  const experiments = await discoverExperiments(root);
  const output = path.join(root, '.generated');
  const keep = new Set<string>();
  async function emit(relative: string, content: string | Uint8Array): Promise<void> {
    const target = path.join(output, relative);
    keep.add(target);
    await writeChanged(target, content);
  }
  const items: GalleryItem[] = [];
  for (const experiment of experiments) {
    const image = await readFile(experiment.thumbnail);
    const hash = createHash('sha256').update(image).digest('hex').slice(0, 12);
    const previewUrl = `/previews/${experiment.meta.slug}-${hash}${path.extname(experiment.thumbnail)}`;
    await emit(`public${previewUrl}`, image);
    items.push({ meta: experiment.meta, previewUrl: siteBasePath(siteUrl) + previewUrl.slice(1) });
    await emit(`experiments/${experiment.meta.slug}/index.html`, experimentPage(experiment, previewUrl, siteUrl));
    await emit(`experiments/${experiment.meta.slug}/boot.ts`, `import { loadExperiment } from '../../../src/shared/load';\nvoid loadExperiment(() => import('../../../experiments/${experiment.meta.slug}/entry.tsx'));\n`);
  }
  await emit('index.html', galleryPage(items, siteUrl));
  const routes = ['/', ...experiments.map(({ meta }) => `/experiments/${meta.slug}/`)];
  if (siteUrl) await emit('public/sitemap.xml', sitemap(routes, siteUrl));
  await emit('public/robots.txt', siteUrl ? `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  await removeStale(output, keep);
  return routes.map((route) => path.join(output, route, 'index.html'));
}

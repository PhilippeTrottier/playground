import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { discoverExperiments } from './catalog.ts';
import { experimentPage, galleryPage, normalizeSiteUrl, sitemap } from './pages.tsx';
import { siteBasePath } from './site-url.ts';
import { comparison, studioRoute } from './studio/routes.ts';
import { playtestCard } from './studio/card.ts';
import type { StudioItem } from './studio/routes.ts';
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
  const studios = new Map<string, StudioItem[]>();
  const privateRoutes: string[] = [];
  for (const experiment of experiments) {
    const image = await readFile(experiment.thumbnail);
    const hash = createHash('sha256').update(image).digest('hex').slice(0, 12);
    const previewUrl = `/previews/${experiment.meta.slug}-${hash}${path.extname(experiment.thumbnail)}`;
    await emit(`public${previewUrl}`, image);
    const item = { meta: experiment.meta, previewUrl: siteBasePath(siteUrl) + previewUrl.slice(1) };
    const studio = studioRoute(experiment.meta.slug);
    const route = studio?.route ?? `/experiments/${experiment.meta.slug}/`;
    if (studio) {
      const group = studios.get(studio.project) ?? [];
      const raw = await readFile(path.join(experiment.directory, 'studio-card.json'), 'utf8').catch((e: unknown) => {
        if (e instanceof Error && 'code' in e && e.code === 'ENOENT') return undefined;
        throw e;
      });
      group.push(raw === undefined ? item : { ...item, card: playtestCard(raw) });
      studios.set(studio.project, group);
      privateRoutes.push(route);
    } else items.push(item);
    const up = studio ? '../../../..' : '../../..';
    await emit(route.slice(1) + 'index.html', experimentPage(experiment, previewUrl, siteUrl, studio?.label));
    const compare = studio ? `const seed = new URLSearchParams(location.search).get('seed');
const link = document.querySelector('.pg-topbar nav a');
if (link && seed && /^[0-9]{1,10}$/.test(seed)) link.search = '?seed=' + seed;
` : '';
    await emit(route.slice(1) + 'boot.ts', `import { loadExperiment } from '${up}/src/shared/load';\n${compare}void loadExperiment(() => import('${up}/experiments/${experiment.meta.slug}/entry.tsx'));\n`);
  }
  for (const [project, group] of studios) {
    privateRoutes.push(`/studio/${project}/`);
    await emit(`studio/${project}/index.html`, comparison(group.sort((a, b) => a.meta.slug.localeCompare(b.meta.slug))));
  }
  await emit('index.html', galleryPage(items, siteUrl));
  const routes = ['/', ...items.map(({ meta }) => `/experiments/${meta.slug}/`)];
  if (siteUrl) await emit('public/sitemap.xml', sitemap(routes, siteUrl));
  await emit('public/robots.txt', siteUrl ? `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  await removeStale(output, keep);
  return [...routes, ...privateRoutes].map((route) => path.join(output, route, 'index.html'));
}

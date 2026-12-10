import { readdir, readFile, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { parseMetadata } from '../src/shared/metadata.ts';
import type { ExperimentMeta } from '../src/shared/metadata.ts';

export interface Experiment {
  meta: ExperimentMeta;
  directory: string;
  about: string;
  thumbnail: string;
}

export async function discoverExperiments(root: string): Promise<Experiment[]> {
  const directory = path.join(root, 'experiments');
  const entries = await readdir(directory, { withFileTypes: true }).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  });
  const experiments: Experiment[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'README.md') continue;
    if (!entry.isDirectory()) throw new Error(`experiments/${entry.name}: only experiment directories are allowed.`);
    const folder = path.join(directory, entry.name);
    try {
      const value: unknown = JSON.parse(await readFile(path.join(folder, 'meta.json'), 'utf8'));
      const meta = parseMetadata(value);
      if (meta.slug !== entry.name) throw new Error('Folder name must match metadata slug.');
      const about = await readFile(path.join(folder, 'about.md'), 'utf8');
      if (!about.trim()) throw new Error('about.md must contain useful explanatory content.');
      for (const file of ['entry.tsx', 'about.md', 'meta.json', meta.thumbnail]) {
        const target = path.join(folder, file);
        const relative = path.relative(await realpath(folder), await realpath(target));
        if (relative.startsWith('..') || path.isAbsolute(relative) || !(await stat(target)).isFile()) throw new Error(`Invalid local file: ${file}`);
      }
      const thumbnail = path.join(folder, meta.thumbnail);
      if ((await stat(thumbnail)).size > 512_000) throw new Error('Thumbnail must be at most 500 KB.');
      experiments.push({ meta, directory: folder, about, thumbnail });
    } catch (error) {
      throw new Error(`Experiment ${entry.name}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }
  return experiments.sort((a, b) => b.meta.added.localeCompare(a.meta.added) || a.meta.slug.localeCompare(b.meta.slug));
}

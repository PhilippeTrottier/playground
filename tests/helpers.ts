import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const repository = path.resolve(import.meta.dirname, '..');

export async function fixture(): Promise<string> {
  const base = path.join(repository, '.test-tmp');
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, 'fixture-'));
  await mkdir(path.join(root, 'experiments'));
  await cp(path.join(repository, 'src'), path.join(root, 'src'), { recursive: true });
  await cp(path.join(repository, 'tsconfig.json'), path.join(root, 'tsconfig.json'));
  await writeFile(path.join(root, 'package.json'), '{"type":"module"}');
  return root;
}

export async function cleanFixture(root: string): Promise<void> {
  const allowed = path.join(repository, '.test-tmp') + path.sep;
  if (!path.resolve(root).startsWith(allowed)) throw new Error('Refusing to remove a path outside fixture workspace.');
  await rm(root, { recursive: true, force: true });
}

export async function writeExperiment(root: string, slug: string, added = '2026-12-10'): Promise<void> {
  const directory = path.join(root, 'experiments', slug);
  await mkdir(path.join(directory, 'assets'), { recursive: true });
  await writeFile(path.join(directory, 'meta.json'), JSON.stringify({ slug, title: `Title ${slug}`, description: `Description for ${slug}`, added, tags: ['tools'], thumbnail: 'assets/thumbnail.svg', devices: ['desktop', 'mobile'] }));
  await writeFile(path.join(directory, 'about.md'), `## How to use ${slug}\n\nUseful **instructions** for this experiment.\n\n<script>alert('bad')</script>`);
  await writeFile(path.join(directory, 'entry.tsx'), `import { mountExperiment } from '../../src/shared/mount';\nimport { App } from './App';\nmountExperiment(<App />);\n`);
  await writeFile(path.join(directory, 'App.tsx'), `import styles from './styles.module.css';\nexport function App() { return <h1 className={styles['title']}>UNIQUE_${slug}_RUNTIME</h1>; }\n`);
  await writeFile(path.join(directory, 'styles.module.css'), '.title { color: rebeccapurple; }\n');
  await writeFile(path.join(directory, 'assets', 'thumbnail.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#b4a4e7"/></svg>');
}

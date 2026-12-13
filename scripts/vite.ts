import path from 'node:path';
import react from '@vitejs/plugin-react';
import type { UserConfig } from 'vite';
import { generate } from './generator.ts';
import { normalizeSiteUrl, siteBasePath } from './site-url.ts';

export async function playgroundConfig(root: string, siteUrl?: string): Promise<UserConfig> {
  const input = await generate(root, siteUrl);
  return {
    root: path.join(root, '.generated'),
    base: siteBasePath(normalizeSiteUrl(siteUrl)),
    envDir: root,
    appType: 'mpa',
    input,
    resolve: { alias: { '/src': path.join(root, 'src') } },
    plugins: [react(), {
      name: 'experiment-discovery',
      configureServer(server) {
        const experiments = path.join(root, 'experiments');
        server.watcher.add(experiments);
        let timer: ReturnType<typeof setTimeout> | undefined;
        let pending = Promise.resolve();
        server.watcher.on('all', (_event, file) => {
          if (!path.resolve(file).startsWith(experiments + path.sep)) return;
          if (!/(?:meta\.json|studio-card\.json|about\.md|entry\.tsx)$/.test(file) && !file.includes(`${path.sep}assets${path.sep}`)) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            pending = pending.then(async () => {
              await generate(root, siteUrl);
              server.ws.send({ type: 'full-reload' });
            }).catch((error: unknown) => {
              const message = error instanceof Error ? error.message : String(error);
              server.config.logger.error(message);
              server.ws.send({ type: 'error', err: { message, stack: '' } });
            });
          }, 120);
        });
        server.httpServer?.once('close', () => clearTimeout(timer));
      },
    }],
    server: { fs: { allow: [root] } },
    build: {
      outDir: path.join(root, 'dist'),
      emptyOutDir: true,
      manifest: true,
      license: { fileName: 'licenses.md' },
    },
  };
}

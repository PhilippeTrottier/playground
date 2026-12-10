import { defineConfig, loadEnv } from 'vite';
import { playgroundConfig } from './scripts/vite.ts';

const root = import.meta.dirname;

export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, root, 'SITE_');
  return playgroundConfig(root, env['SITE_URL']);
});

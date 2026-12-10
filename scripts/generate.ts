import { loadEnv } from 'vite';
import { generate } from './generator.ts';

const root = process.cwd();
const env = loadEnv('production', root, 'SITE_');
const pages = await generate(root, env['SITE_URL']);
console.log(`Generated ${pages.length} page(s).`);

import { discoverExperiments } from './catalog.ts';
import { validateBoundaries } from './boundaries.ts';

const root = process.cwd();
const experiments = await discoverExperiments(root);
await validateBoundaries(root);
console.log(`Validated ${experiments.length} experiment(s), metadata, assets, and import boundaries.`);

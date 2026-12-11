import { mountExperiment } from '../../src/shared/mount.tsx';
import { App } from './App.tsx';
import { updateQuery } from '../../src/shared/query-state.ts';
import { sessionSeed } from './session.ts';

const seed = sessionSeed(
  window.location.search,
  () => crypto.getRandomValues(new Uint32Array(1))[0]!,
);
updateQuery({ seed: String(seed) }, 'replace');

mountExperiment(<App />);

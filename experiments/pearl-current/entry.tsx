import { mountExperiment } from '../../src/shared/mount.tsx';
import { App } from './App.tsx';
import words from './assets/words.txt?url';

const response = await fetch(words);
if (!response.ok) throw Error('The local word list failed to load.');
const dictionary = new Set((await response.text()).trim().split(/\r?\n/));
if (!dictionary.has('pearl')) throw Error('Invalid word list.');
mountExperiment(<App dictionary={dictionary} />);

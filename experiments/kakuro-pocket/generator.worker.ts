import { generatePage } from './generator.ts';
import type { Difficulty, GeneratedPage } from './generator.ts';

export type GeneratorReply = { page: GeneratedPage } | { error: string };
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ seed: number; difficulty: Difficulty }>) => void) | null;
  postMessage: (reply: GeneratorReply) => void;
};
scope.onmessage = (event) => {
  try { scope.postMessage({ page: generatePage(event.data.seed, event.data.difficulty) }); }
  catch { scope.postMessage({ error: 'This seed did not pass the puzzle screen. Choose New page to try another.' }); }
};

import { generatePage } from './generator.ts';
import type { Difficulty, GeneratedPage, PageSize } from './generator.ts';

export type GeneratorReply = { page: GeneratedPage } | { error: string };
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ seed: number; difficulty: Difficulty; size: PageSize }>) => void) | null;
  postMessage: (reply: GeneratorReply) => void;
};
scope.onmessage = (event) => {
  try { scope.postMessage({ page: generatePage(event.data.seed, event.data.difficulty, undefined, event.data.size) }); }
  catch { scope.postMessage({ error: 'This seed did not pass the puzzle screen. Choose New page to try another.' }); }
};

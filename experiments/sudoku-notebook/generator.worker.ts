import { generate } from './puzzle.ts';
import type { Level } from './puzzle.ts';

self.onmessage = ({ data }: MessageEvent<{ seed: number; level: Level }>) => {
  const { seed, level } = data;
  try {
    self.postMessage({ clues: generate(seed, level), level });
  } catch {
    self.postMessage(null);
  }
};

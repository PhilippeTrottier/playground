import { compare } from './core.ts';
import type { CompareRequest, CompareResponse } from './core.ts';

self.onmessage = (event: MessageEvent<CompareRequest>) => {
  let response: CompareResponse;
  try {
    response = { ok: true, comparison: compare(event.data) };
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : 'Comparison failed.' };
  }
  self.postMessage(response);
};

import { useSyncExternalStore } from 'react';

const changeEvent = 'playground:query-change';

function subscribe(callback: () => void): () => void {
  window.addEventListener('popstate', callback);
  window.addEventListener(changeEvent, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(changeEvent, callback);
  };
}

export function useQueryString(): string {
  return useSyncExternalStore(subscribe, () => window.location.search, () => '');
}

/** Preserve unrelated parameters; null removes a key. Callers validate their values. */
export function patchQuery(url: URL, patch: Record<string, string | null>): URL {
  const next = new URL(url);
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) next.searchParams.delete(key);
    else next.searchParams.set(key, value);
  }
  return next;
}

export function updateQuery(patch: Record<string, string | null>, mode: 'push' | 'replace' = 'replace'): void {
  const next = patchQuery(new URL(window.location.href), patch);
  if (next.href === window.location.href) return;
  if (mode === 'push') window.history.pushState(null, '', next);
  else window.history.replaceState(null, '', next);
  window.dispatchEvent(new Event(changeEvent));
}

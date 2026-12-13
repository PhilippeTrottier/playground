/** Storage access may throw (private mode, quota); callers should handle that in their UI. */
export function storageKey(slug: string, key: string): string {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^[a-zA-Z0-9_-]+$/.test(key)) {
    throw new Error('Invalid experiment or storage key.');
  }
  const scope = typeof document === 'undefined' ? undefined : document.documentElement.dataset['studio'];
  return `playground:${scope ?? slug}:${key}`;
}

export function removeExperimentStorage(storage: Storage, slug: string): void {
  const prefix = storageKey(slug, 'marker').replace(/marker$/, '');
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) if (key?.startsWith(prefix)) storage.removeItem(key);
}

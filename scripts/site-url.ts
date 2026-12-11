export function normalizeSiteUrl(value?: string): string | undefined {
  if (!value) return undefined;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password ||
      url.pathname.includes('//') || url.pathname.split('/').filter(Boolean).some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))) {
    throw new Error('SITE_URL must be an HTTPS URL with an optional simple hosting path, without query, credentials, or fragment.');
  }
  return url.origin + url.pathname.replace(/\/$/, '');
}

export function siteBasePath(siteUrl?: string): string {
  return siteUrl ? new URL(siteUrl).pathname.replace(/\/$/, '') + '/' : '/';
}

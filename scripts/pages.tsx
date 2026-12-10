import { renderToString } from 'react-dom/server';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { Gallery } from '../src/gallery/Gallery.tsx';
import type { GalleryItem } from '../src/shared/metadata.ts';
import type { Experiment } from './catalog.ts';
import { site } from '../site.config.ts';

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

export function normalizeSiteUrl(value?: string): string | undefined {
  if (!value) return undefined;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('SITE_URL must be an HTTPS origin with no subpath, query, credentials, or fragment.');
  }
  return url.origin;
}

function topbar(): string {
  return `<a class="pg-skip pg-shell" href="#main">Skip to content</a><header class="pg-topbar pg-shell"><a class="pg-brand" href="/" aria-label="${escapeHtml(site.name)} home"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="10" height="10" rx="3" fill="#244d3a"/><circle cx="18" cy="6" r="5" fill="#b4a4e7"/><path d="M1 23V17a5 5 0 0 1 10 0v6Z" fill="#e98165"/><rect x="13" y="13" width="10" height="10" rx="3" fill="#b8d449"/></svg>${escapeHtml(site.name)}</a><nav aria-label="Main navigation"><a href="/">All experiments</a></nav></header>`;
}

function document(options: { title: string; description: string; route: string; body: string; entry: string; shellCss: string; siteUrl?: string; image?: string }): string {
  const { title, description, route, body, entry, shellCss, siteUrl, image } = options;
  const absolute = siteUrl ? `${siteUrl}${route}` : undefined;
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<meta name="color-scheme" content="light"><meta property="og:type" content="website"><meta property="og:site_name" content="${escapeHtml(site.name)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
${absolute ? `<link rel="canonical" href="${escapeHtml(absolute)}"><meta property="og:url" content="${escapeHtml(absolute)}">` : '<meta name="robots" content="noindex, nofollow">'}
${siteUrl && image ? `<meta property="og:image" content="${escapeHtml(siteUrl + image)}"><meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
<link rel="stylesheet" href="${escapeHtml(shellCss)}"></head><body style="margin:0">${topbar()}${body}<script type="module" src="${escapeHtml(entry)}"></script></body></html>`;
}

export function galleryPage(items: GalleryItem[], siteUrl?: string): string {
  const data = JSON.stringify(items).replace(/</g, '\\u003c');
  return document({ title: `${site.name} — Useful things. Delightful detours.`, description: site.description, route: '/', body: `<main id="main"><div id="gallery-root">${renderToString(<Gallery items={items} />)}</div></main><script type="application/json" id="gallery-data">${data}</script>`, entry: '/src/gallery/entry.tsx', shellCss: '/src/shared/shell.css', ...(siteUrl ? { siteUrl } : {}) });
}

export function experimentPage(experiment: Experiment, previewUrl: string, siteUrl?: string): string {
  const { meta, about } = experiment;
  const content = sanitizeHtml(marked.parse(about, { async: false }), {
    allowedTags: ['p', 'br', 'strong', 'em', 'code', 'pre', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: { a: ['href', 'title'] },
    allowedSchemes: ['https', 'http', 'mailto'],
  });
  return document({ title: `${meta.title} · ${site.name}`, description: meta.description, route: `/experiments/${meta.slug}/`, body: `<main id="main"><div id="experiment-root"><p class="pg-loading" role="status">Loading ${escapeHtml(meta.title)}…</p></div><noscript><p class="pg-loading">This experiment needs JavaScript. The instructions below are still available.</p></noscript><details class="pg-about pg-shell"><summary>About ${escapeHtml(meta.title)} &amp; how to use it</summary><div class="pg-about-content">${content}</div></details></main>`, entry: './boot.ts', shellCss: '/src/shared/shell.css', image: previewUrl, ...(siteUrl ? { siteUrl } : {}) });
}

export function sitemap(routes: string[], siteUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map((route) => `<url><loc>${escapeHtml(siteUrl + route)}</loc></url>`).join('')}</urlset>`;
}

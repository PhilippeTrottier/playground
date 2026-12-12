import type { GalleryItem } from '../shared/metadata.ts';

export function galleryTag(tag: string) {
  // Both spellings have shipped in shared gallery URLs.
  return tag === 'puzzles' ? 'puzzle' : tag;
}

export function filterGallery(items: GalleryItem[], query: string) {
  const params = new URLSearchParams(query);
  const tags = [...new Set(items.flatMap(({ meta }) => meta.tags.map(galleryTag)))].sort();
  const requested = galleryTag(params.get('tag') ?? '');
  const tag = requested !== 'games' && tags.includes(requested) ? requested : '';
  const search = (params.get('q') ?? '').slice(0, 100).replace(/[\r\n]/g, '');
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean).map(galleryTag);
  const visible = items.filter(({ meta }) => {
    if (tag && !meta.tags.some((value) => galleryTag(value) === tag)) return false;
    const text = [meta.title, meta.description, ...meta.tags].join(' ').toLowerCase().replaceAll('-', ' ');
    return terms.every((term) => text.includes(term.replaceAll('-', ' ')));
  }).sort((a, b) => a.meta.title.localeCompare(b.meta.title, 'en') || a.meta.slug.localeCompare(b.meta.slug, 'en'));

  return { tags, tag, search, visible };
}

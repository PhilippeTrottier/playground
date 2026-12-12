import { expect, it } from 'vitest';
import { filterGallery } from '../src/gallery/filter.ts';
import type { GalleryItem } from '../src/shared/metadata.ts';

function item(title: string, tags: string[]): GalleryItem {
  return {
    meta: { title, tags, slug: title.toLowerCase(), description: 'Shape a garden', added: '2026-01-01',
      thumbnail: 'assets/image.svg', devices: ['desktop'] },
    previewUrl: '/preview.svg',
  };
}

const items = [item('Zen', ['games', 'strategy']), item('Seed', ['games', 'puzzles']), item('Dawn', ['games', 'puzzle'])];

it('combines case-insensitive words across titles, descriptions and tags with the selected filter', () => {
  expect(filterGallery(items, '?tag=puzzle&q=Garden+SEED').visible).toEqual([items[1]]);
  expect(filterGallery(items, '?tag=strategy&q=seed').visible).toEqual([]);
  expect(filterGallery(items, '?q=puzzle+garden').visible).toEqual([items[2], items[1]]);
});

it('merges both puzzle tag spellings while preserving old links', () => {
  for (const tag of ['puzzle', 'puzzles']) {
    const result = filterGallery(items, '?tag=' + tag);
    expect(result.tags).toEqual(['games', 'puzzle', 'strategy']);
    expect(result.visible).toEqual([items[2], items[1]]);
  }
});

it('ignores stale tags and handles an empty gallery', () => {
  expect(filterGallery(items, '?tag=unknown&q=++').visible).toHaveLength(3);
  expect(filterGallery(items, '?tag=games').tag).toBe('');
  expect(filterGallery([], '?tag=games').tag).toBe('');
});

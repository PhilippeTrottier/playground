import { describe, expect, it } from 'vitest';
import { parseMetadata } from '../src/shared/metadata.ts';
import { normalizeSiteUrl } from '../scripts/pages.tsx';

const valid = { slug: 'tiny-world', title: 'Tiny world', description: 'An interactive world.', added: '2026-12-10', tags: ['art'], thumbnail: 'assets/preview.webp', devices: ['desktop'] };

describe('metadata contract', () => {
  it('accepts an independently owned experiment', () => { expect(parseMetadata(valid).slug).toBe('tiny-world'); });
  it.each([
    { added: '2026-02-30' }, { added: 'yesterday' }, { slug: '../escape' },
    { thumbnail: '../other/preview.webp' }, { thumbnail: 'https://example.com/image.png' },
    { tags: ['art', 'art'] }, { tags: [] }, { devices: ['watch'] }, { devices: [] },
    { title: '' }, { surprise: true },
  ])('rejects malformed metadata: %j', (patch) => { expect(() => parseMetadata({ ...valid, ...patch })).toThrow(); });
  it('permits no invented production URL', () => {
    expect(normalizeSiteUrl()).toBeUndefined();
    expect(normalizeSiteUrl('https://example.com/')).toBe('https://example.com');
    expect(normalizeSiteUrl('https://example.com/nested/')).toBe('https://example.com/nested');
    expect(() => normalizeSiteUrl('https://example.com/?token=secret')).toThrow();
    expect(() => normalizeSiteUrl('https://user:password@example.com')).toThrow();
    expect(() => normalizeSiteUrl('http://example.com')).toThrow();
  });
});

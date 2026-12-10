export interface ExperimentMeta {
  slug: string;
  title: string;
  description: string;
  added: string;
  tags: string[];
  thumbnail: string;
  devices: ('desktop' | 'mobile')[];
}

export interface GalleryItem {
  meta: ExperimentMeta;
  previewUrl: string;
}

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const keys = ['slug', 'title', 'description', 'added', 'tags', 'thumbnail', 'devices'];

export function parseMetadata(value: unknown): ExperimentMeta {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Metadata must be an object.');
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !keys.includes(key))) throw new Error('Unknown metadata field.');
  function string(key: string, max: number): string {
    const item = record[key];
    if (typeof item !== 'string' || !item.trim() || item !== item.trim() || item.length > max) {
      throw new Error(`Invalid metadata ${key}.`);
    }
    return item;
  }
  const slug = string('slug', 80);
  const added = string('added', 10);
  const thumbnail = string('thumbnail', 160);
  if (!slugPattern.test(slug)) throw new Error('Slug must be lowercase kebab-case.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(added) || Number.isNaN(Date.parse(added)) || new Date(added).toISOString().slice(0, 10) !== added) {
    throw new Error('Added must be a real YYYY-MM-DD date.');
  }
  if (!/^assets\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:webp|png|jpg|jpeg|avif|svg)$/.test(thumbnail)) {
    throw new Error('Thumbnail must be a local image inside assets/.');
  }
  const tags = record['tags'];
  if (!Array.isArray(tags) || tags.length < 1 || tags.length > 8 || !tags.every((tag): tag is string => typeof tag === 'string' && slugPattern.test(tag) && tag.length <= 40) || new Set(tags).size !== tags.length) {
    throw new Error('Provide 1-8 unique lowercase tags.');
  }
  const devices = record['devices'];
  if (!Array.isArray(devices) || devices.length < 1 || !devices.every((device): device is 'desktop' | 'mobile' => device === 'desktop' || device === 'mobile') || new Set(devices).size !== devices.length) {
    throw new Error('Devices must contain desktop and/or mobile, without duplicates.');
  }
  return { slug, title: string('title', 100), description: string('description', 240), added, thumbnail, tags, devices };
}

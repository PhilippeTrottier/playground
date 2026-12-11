import type { GalleryItem } from '../shared/metadata.ts';
import { updateQuery, useQueryString } from '../shared/query-state.ts';

export function Gallery({ items, base = '/' }: { items: GalleryItem[]; base?: string }) {
  const query = useQueryString();
  const tags = [...new Set(items.flatMap(({ meta }) => meta.tags))].sort();
  const requestedTag = new URLSearchParams(query).get('tag');
  const activeTag = requestedTag && tags.includes(requestedTag) ? requestedTag : null;
  const visible = items.filter(({ meta }) => !activeTag || meta.tags.includes(activeTag))
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title, 'en') || a.meta.slug.localeCompare(b.meta.slug, 'en'));

  return <>
    <section className="collection" aria-labelledby="collection-title">
      <div className="collection-heading"><h1 id="collection-title">Experiments</h1><span className="collection-order">A–Z by title</span></div>
      {tags.length > 0 && <label className="filters">Filter by tag<select value={activeTag ?? ''} onChange={(event) => updateQuery({ tag: event.target.value || null }, 'push')}><option value="">Everything</option>{tags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</select></label>}
      {items.length === 0 ? <div className="empty-state"><p>No experiments yet.</p></div> : <><p className="result-count" role="status">{visible.length} {visible.length === 1 ? 'experiment' : 'experiments'}</p><div className="cards">{visible.map(({ meta, previewUrl }) => <article className="card" key={meta.slug}><a href={`${base}experiments/${meta.slug}/`}><img src={previewUrl} alt="" width="640" height="400" loading="lazy" /><div className="card-copy"><div className="card-tags">{meta.tags.join(' / ')}</div><h2>{meta.title}</h2><p>{meta.description}</p><span className="device-label">{meta.devices.length === 2 ? 'Desktop + mobile' : meta.devices.includes('desktop') ? 'Desktop' : 'Mobile'}</span></div></a></article>)}</div></>}
    </section>
  </>;
}

import type { GalleryItem } from '../shared/metadata.ts';
import { updateQuery, useQueryString } from '../shared/query-state.ts';

export function Gallery({ items, base = '/' }: { items: GalleryItem[]; base?: string }) {
  const query = useQueryString();
  const tags = [...new Set(items.flatMap(({ meta }) => meta.tags))].sort();
  const requestedTag = new URLSearchParams(query).get('tag');
  const activeTag = requestedTag && tags.includes(requestedTag) ? requestedTag : null;
  const visible = items.filter(({ meta }) => !activeTag || meta.tags.includes(activeTag));

  return <>
    <section className="intro" aria-labelledby="gallery-title">
      <div className="intro-copy"><p className="eyebrow">A little room for curiosity</p><h1 id="gallery-title">Useful things.<br />Delightful detours.</h1><p className="intro-description">Tools to make something easier. Worlds to get lost in. Games for one more go.</p></div>
      <div className="play-shapes" aria-hidden="true"><span className="shape shape-disc" /><span className="shape shape-grid" /><span className="shape shape-arch" /><span className="shape shape-dot" /></div>
    </section>
    <section className="collection" aria-labelledby="collection-title">
      <div className="collection-heading"><div><p className="eyebrow">The collection</p><h2 id="collection-title">Pick your next detour</h2></div><span className="collection-order">Newest first</span></div>
      {tags.length > 0 && <div className="filters" role="group" aria-label="Filter by tag"><button aria-pressed={!activeTag} onClick={() => updateQuery({ tag: null }, 'push')}>Everything</button>{tags.map((tag) => <button key={tag} aria-pressed={tag === activeTag} onClick={() => updateQuery({ tag }, 'push')}>{tag}</button>)}</div>}
      {items.length === 0 ? <div className="empty-state"><span className="empty-mark" aria-hidden="true">✳</span><div><h3>A little space for something good.</h3><p>The first experiments are on their way.<br />Come back for something useful, playful, or unexpected.</p></div></div> : <><p className="result-count" role="status">{visible.length} {visible.length === 1 ? 'experiment' : 'experiments'}</p><div className="cards">{visible.map(({ meta, previewUrl }) => <article className="card" key={meta.slug}><a href={`${base}experiments/${meta.slug}/`}><img src={previewUrl} alt="" width="640" height="400" loading="lazy" /><div className="card-copy"><div className="card-tags">{meta.tags.join(' / ')}</div><h3>{meta.title}</h3><p>{meta.description}</p><span className="device-label">{meta.devices.length === 2 ? 'Desktop + mobile' : meta.devices.includes('desktop') ? 'Desktop' : 'Mobile'}</span></div></a></article>)}</div></>}
    </section>
    <footer className="gallery-footer"><span>Made for curiosity.</span><span>Small things, thoughtfully made.</span></footer>
  </>;
}

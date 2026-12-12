import type { GalleryItem } from '../shared/metadata.ts';
import { updateQuery, useQueryString } from '../shared/query-state.ts';
import { filterGallery, galleryTag } from './filter.ts';

const categories = ['puzzle', 'strategy', 'adventure'];

function chooseTag(tag: string) {
  updateQuery({ tag: tag || null }, 'push');
}

export function Gallery({ items, base = '/' }: { items: GalleryItem[]; base?: string }) {
  const { tags, tag, search, visible } = filterGallery(items, useQueryString());
  const shortcuts = categories.filter((value) => tags.includes(value));
  const otherTags = tags.filter((value) => value !== 'games' && !categories.includes(value));

  return <section className="collection" aria-labelledby="collection-title">
    <div className="collection-heading">
      <h1 id="collection-title">Games</h1>
      <span role="status" aria-label="Matching games" className="result-count">
        {visible.length}{tag || search ? ` of ${items.length}` : ''}
      </span>
      <span className="collection-order">A–Z by title</span>
    </div>
    {items.length > 0 && <div className="filters" role="search" aria-label="Games">
      <div className="shortcuts">
        {['', ...shortcuts].map((value) => <button key={value} data-tag={value}
          aria-pressed={tag === value} onClick={() => chooseTag(value)}>
          {value ? value.charAt(0).toUpperCase() + value.slice(1) : 'All'}
        </button>)}
      </div>
      {otherTags.length > 0 && <select aria-label="Filter by tag" value={otherTags.includes(tag) ? tag : ''}
        onChange={(event) => chooseTag(event.target.value)}>
        <option value="">More tags</option>
        {otherTags.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>}
      <input type="search" aria-label="Search games" placeholder="Search" maxLength={100}
        value={search} onChange={(event) => updateQuery({ q: event.target.value || null })} />
    </div>}
    {visible.length === 0 ? <div className="empty-state">
      {items.length === 0 ? 'No games yet.' : <>
        No matches.
        <button onClick={() => updateQuery({ tag: null, q: null }, 'push')}>Clear filters</button>
      </>}
    </div> : <div className="cards">
      {visible.map(({ meta, previewUrl }, index) => <article className="card" key={meta.slug}>
        <a href={`${base}experiments/${meta.slug}/`} aria-labelledby={`title-${meta.slug}`}>
          <img src={previewUrl} alt="" width="640" height="400" loading={index < 4 ? 'eager' : 'lazy'} />
          <div className="card-heading">
            <h2 id={`title-${meta.slug}`}>{meta.title}</h2>
            <div className="card-tags">{meta.tags.filter((value) => value !== 'games').map(galleryTag).join(' · ')}</div>
          </div>
          <p>{meta.description}</p>
          {meta.devices.length === 1 && <strong>{meta.devices.includes('desktop') ? 'Desktop' : 'Mobile'} only</strong>}
        </a>
      </article>)}
    </div>}
  </section>;
}

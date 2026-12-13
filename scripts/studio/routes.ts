import { escapeHtml } from '../pages.tsx';
import type { GalleryItem } from '../../src/shared/metadata.ts';
import type { PlaytestCard } from './card.ts';

export interface StudioItem extends GalleryItem { card?: PlaytestCard }

function notes(card: PlaytestCard) {
  return `<div class="notes"><h3>Ready to play</h3><p>${escapeHtml(card.ready)}</p>
    <h3>Try this</h3><ol>${card.try.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ol>
    <h3>Known issues</h3><p>${escapeHtml(card.issues)}</p>
    <h3>Planned for later</h3><p>${escapeHtml(card.deferred)}</p></div>`;
}

export function studioRoute(slug: string) {
  const match = /^studio-(.+)-g([1-9]\d*)-(a|b|c|champion)$/.exec(slug);
  if (!match) return;
  const [, project, generation, lane] = match;
  if (!project || !generation || !lane) throw Error('Invalid Studio route');
  return { project, generation: Number(generation), lane, route: `/studio/${project}/${lane}/`,
    label: lane === 'champion' ? 'Champion' : lane.toUpperCase() };
}

export function comparison(cards: StudioItem[]): string {
  const first = studioRoute(cards[0]!.meta.slug)!;
  const lanes = cards.map(c => studioRoute(c.meta.slug)!);
  if (lanes.some(r => r.generation !== first.generation || r.project !== first.project) ||
      lanes.map(r => r.lane).sort().join() !== (first.generation === 1 ? 'a,b,c' : 'a,b,c,champion')) {
    throw Error(`Incomplete or mixed Studio generation for ${first.project}`);
  }
  const title = escapeHtml(first.project.replaceAll('-', ' '));
  const body = cards.map(({ meta, previewUrl, card }, i) => {
    const { lane, label } = lanes[i]!;
    return `<article><a href="./${lane}/"><img width="640" height="400" alt="" src="${escapeHtml(previewUrl)}">
    <strong>${label}</strong><h2>${escapeHtml(meta.title)}</h2>${card ? '' : `<p>${escapeHtml(meta.description)}</p>`}
    <footer><small>${meta.devices.join(' · ')}</small><b>Play ${label} ↗</b></footer></a>${card ? notes(card) : ''}</article>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow"><title>${title} · Studio</title>
  <style>
  *{box-sizing:border-box}body{margin:0;background:#f7f6ee;color:#172e29;font:1rem/1.5 system-ui,sans-serif}
  main{width:min(92%,78rem);margin:3rem auto}header,footer{display:flex;justify-content:space-between;gap:1rem;align-items:center;flex-wrap:wrap}
  header{border-bottom:1px solid #b1bfb7;padding-bottom:1rem;font-weight:650}a{color:inherit}
  h1{text-transform:capitalize;letter-spacing:-.055em;font-size:clamp(2rem,5vw,4rem);margin:1.5rem 0}
  section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr));gap:1.2rem}
  @media(min-width:64rem){section:has(article:nth-child(4)){grid-template-columns:repeat(4,minmax(0,1fr))}}
  article{background:white;border:1px solid #cad4cd;border-radius:1rem;display:flex;flex-direction:column}
  article a{border-radius:1rem;overflow:hidden;position:relative;display:flex;flex-direction:column;text-decoration:none}
  article a:only-child{flex:1}
  .notes{border-top:1px solid #cad4cd;padding:1.15rem 1.25rem;font-size:.94rem;overflow-wrap:anywhere}
  .notes h3{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:#24624c;margin:0}
  .notes p,.notes ol{margin:.3rem 0 1rem}.notes ol{padding-left:1.25rem}.notes li+li{margin-top:.4rem}
  .notes li::marker{color:#24624c;font-weight:700}.notes p:last-child{margin-bottom:0}
  article b{padding:.4rem .9rem;background:#185b47;color:white;border-radius:2rem}
  article a:is(:hover,:focus-visible){outline:3px solid #24735a}img{width:100%;height:auto;object-fit:cover;aspect-ratio:8/5}
  strong{position:absolute;top:.8rem;left:.8rem;padding:.3rem .85rem;background:#162d29;color:white;border-radius:3rem}
  h2,p,footer{margin:1rem 1.25rem;overflow-wrap:anywhere}h2{font-size:1.3rem;margin-bottom:0}p{color:#475c54;flex:1}footer{margin-top:.5rem;color:#165a46}
  </style></head><body><main><header><a href="../../">Playground</a><span>Studio &nbsp; / &nbsp; Generation ${first.generation}</span></header>
  <h1>${title}</h1><section>${body}</section></main>
  <script>const seed=new URLSearchParams(location.search).get('seed');if(seed&&/^[0-9]{1,10}$/.test(seed))for(const link of document.querySelectorAll('article a'))link.search='?seed='+seed</script></body></html>`;
}

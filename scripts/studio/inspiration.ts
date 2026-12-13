import { createHash, randomBytes } from 'node:crypto';
import snapshot from './featured_articles.json' with { type: 'json' };
import questions from './questions.json' with { type: 'json' };
import art from './art.json' with { type: 'json' };

export const lanes = ['a', 'b', 'c'] as const;
export type Lane = typeof lanes[number];
export type Mode = 'blind' | 'natural' | 'inspired' | 'directed';
export interface Stimulus { method: string; ideas: string[] }

export function newSeed() { return randomBytes(24).toString('hex'); }

// Separate streams make a draw independent of the size and timing of the others.
function stream(seed: string, purpose: string) {
  let counter = 0;
  return function draw<T>(pool: T[]): T {
    if (!pool.length) throw Error('Empty inspiration pool');
    const range = 2 ** 32;
    const limit = range - range % pool.length;
    let n: number;
    do {
      n = createHash('sha256').update(JSON.stringify([seed, purpose, counter++])).digest().readUInt32BE();
    } while (n >= limit);
    return pool.splice(n % pool.length, 1)[0]!;
  };
}

export function articleTitles(seed: string): string[] {
  const draw = stream(seed, 'articles');
  const titles = [...snapshot.titles];
  return [draw(titles), draw(titles), draw(titles)];
}

function catalog(seed: string, purpose: string, topics: Record<string, string[]>) {
  const draw = stream(seed, purpose);
  const groups = Object.values(topics);
  return () => draw([...draw(groups)]);
}

export async function featured(title: string): Promise<string> {
  const encoded = encodeURIComponent(title.replaceAll(' ', '_'));
  const response = await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encoded, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'PlaygroundStudio/1.0 (https://github.com/PhilippeTrottier/playground)' },
  });
  if (!response.ok) throw Error(`Wikipedia ${response.status}`);
  const article = await response.json() as { title?: unknown; extract?: unknown; type?: unknown };
  if (article.type !== 'standard' || typeof article.title !== 'string' ||
      typeof article.extract !== 'string' || !article.extract.trim()) throw Error('Missing article introduction');
  const url = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article.title.replaceAll(' ', '_'));
  return JSON.stringify({ snapshot: snapshot.retrieved_utc, selected: title, url, title: article.title,
    excerpt: article.extract.replace(/\s+/g, ' ').slice(0, 1000) });
}

export async function assign(mode: Mode, seed: string, directions: string[] = [], lookup = featured) {
  const methods: string[] = mode === 'blind' ? ['natural', 'featured', 'provocations'] :
    mode === 'directed' ? ['direction1', 'direction2', 'direction3'] : lanes.map(() => mode);
  const methodDraw = stream(seed, 'methods');
  const question = catalog(seed, 'questions', questions);
  const inspiration = catalog(seed, 'art', art);
  const assignments = {} as Record<Lane, Stimulus>;
  const titles = articleTitles(seed);
  const articles = new Set<string>();
  for (const lane of lanes) {
    const method = methodDraw(methods);
    const ideas: string[] = [];
    if (method.startsWith('direction')) {
      const direction = directions[Number(method.at(-1)) - 1]?.trim();
      if (!direction) throw Error('Provide three nonempty directions');
      ideas.push(direction);
    }
    if (method === 'featured' || method === 'inspired') {
      for (const title of titles.splice(0, method === 'featured' ? 3 : 1)) {
        // Never replace a chosen title on transient failure. The CLI preserves the seed across restarts.
        const result = await lookup(title).catch(() => lookup(title));
        const key = (JSON.parse(result) as { url: string }).url;
        if (!key || articles.has(key)) throw Error('Missing or duplicate Wikipedia page after redirect');
        articles.add(key);
        ideas.push(result);
      }
    }
    if (method === 'provocations' || method === 'inspired') ideas.push(question(), question(), inspiration());
    assignments[lane] = { method, ideas };
  }
  return assignments;
}

import { createHash, randomBytes } from 'node:crypto';

export const lanes = ['a', 'b', 'c'] as const;
export type Lane = typeof lanes[number];
export type Mode = 'blind' | 'natural' | 'inspired' | 'directed';
export interface Stimulus { method: string; ideas: string[] }
const questions = [
  'What if succeeding creates the next problem?', 'Which apparent disadvantage could become a specialization?',
  'What if the world remembers one decision?', 'Can two weak actions become powerful together?',
  'What would a player sacrifice permanently for a temporary advantage?', 'What would replace numerical upgrades?',
  'Could the player and an opponent exploit the same rule?', 'Which reliable resource might become a liability?',
  'Could a near miss be useful?', 'What is worth leaving unfinished?', 'When would moving slowly be exciting?',
  'Which decision would change if players could see one turn ahead?', 'Could the most satisfying action be the riskiest?',
];
const arts = [
  'A cut-paper theatre with sliding scenery', 'Ceramic glazes and kiln cracks', 'A musical call and response',
  'A mechanical toy with visible springs', 'Reflections in rain after dark', 'The moving shadows of a forest canopy',
  'A woodcut printed in overlapping inks', 'An illuminated miniature inside a clock', 'Hand-painted shop signs',
  'Layered rhythms of a street market', 'The translucent colors of stained glass', 'A long-exposure photograph',
];

export function newSeed() { return randomBytes(24).toString('hex'); }

export async function featured(date: string): Promise<string> {
  const url = 'https://api.wikimedia.org/feed/v1/wikipedia/en/featured/' + date.replaceAll('-', '/');
  const response = await fetch(url, { signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'PlaygroundStudio/1.0 (https://github.com/PhilippeTrottier/playground)' } });
  if (!response.ok) throw Error(`Wikimedia ${response.status}`);
  const data = await response.json() as { tfa?: { title?: unknown; extract?: unknown } };
  const article = data.tfa;
  if (typeof article?.title !== 'string' || typeof article.extract !== 'string' || !article.extract.trim()) throw Error('Missing featured article');
  const clean = (v: string) => v.replace(/\s+/g, ' ').slice(0, 1000);
  return JSON.stringify({ date, url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(article.title),
    title: clean(article.title.replaceAll('_', ' ')), excerpt: clean(article.extract) });
}

export async function assign(mode: Mode, seed: string, directions: string[] = [], lookup = featured) {
  let counter = 0;
  function draw<T>(pool: T[]) {
    const n = createHash('sha256').update(`${seed}:${counter++}`).digest().readUInt32BE();
    return pool.splice(n % pool.length, 1)[0]!;
  }
  const prompts = [...questions], styles = [...arts];
  const methods: string[] = mode === 'blind' ? ['natural', 'featured', 'provocations'] :
    mode === 'directed' ? ['direction1', 'direction2', 'direction3'] : lanes.map(() => mode);
  const assignments = {} as Record<Lane, Stimulus>;
  const dates = Array.from({ length: 365 * 8 }, (_, i) => new Date(Date.UTC(2017, 0, i + 1)).toISOString().slice(0, 10));
  const articles = new Set<string>();
  for (const lane of lanes) {
    const method = draw(methods);
    const ideas: string[] = [];
    if (method.startsWith('direction')) {
      const direction = directions[Number(method.at(-1)) - 1]?.trim();
      if (!direction) throw Error('Provide three nonempty directions');
      ideas.push(direction);
    }
    if (method === 'featured' || method === 'inspired') {
      const count = method === 'featured' ? 3 : 1;
      let issue = '';
      for (let i = 0; i < 9 && ideas.length < count; i++) {
        try {
          const result = await lookup(draw(dates));
          const key = (JSON.parse(result) as { url: string }).url;
          if (!articles.has(key)) { articles.add(key); ideas.push(result); }
        } catch (error) { issue = String(error); }
      }
      if (ideas.length !== count) throw Error('Incomplete Wikipedia draw. Retry without changing arms. ' + issue);
    }
    if (method === 'provocations' || method === 'inspired') ideas.push(draw(prompts), draw(prompts), draw(styles));
    assignments[lane] = { method, ideas };
  }
  return assignments;
}

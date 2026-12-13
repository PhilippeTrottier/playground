import { afterEach, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { cleanFixture, fixture, writeExperiment } from './helpers.ts';
import { playgroundConfig } from '../scripts/vite.ts';
import { articleTitles, assign, lanes } from '../scripts/studio/inspiration.ts';
import snapshot from '../scripts/studio/featured_articles.json' with { type: 'json' };
import questions from '../scripts/studio/questions.json' with { type: 'json' };
import art from '../scripts/studio/art.json' with { type: 'json' };
import { current, publicationLock, record, reopen } from '../scripts/studio/process.ts';
import type { Generation } from '../scripts/studio/process.ts';
import { repository } from '../scripts/studio/git.ts';
import { playtestCard } from '../scripts/studio/card.ts';
import { generate } from '../scripts/generator.ts';

let root = '';
afterEach(async () => { if (root) await cleanFixture(root); root = ''; });
const sample = (title: string) => Promise.resolve(JSON.stringify({ url: title, excerpt: 'Example article' }));
const card = { ready: 'Start here', try: ['Turn quickly', 'Collect <three> bells'], issues: 'Small text', deferred: 'Extra maps' };

it('keeps rapid playtests separate from reviewed games and requires actionable cards', async () => {
  const g: Generation = { number: 1, mode: 'natural', base: 'base', brief: 'playtest', seed: 'seed',
    assignments: await assign('natural','seed'), records: { a: {}, b: {}, c: {} }, rapid: {} };
  for (const l of lanes) record(g,l,'concept',{sha:g.base,agent:l,evidence:'intent'});
  expect(current(g)).toBe('compare');
  g.approved = 'Compare independently';
  expect(current(g)).toBe('final');
  expect(() => playtestCard(JSON.stringify({...card,try:['one']}))).toThrow('two');
  for (const l of lanes) {
    const report = {sha:l,agent:l,evidence:'tested'};
    expect(() => record(g,l,'final',report)).toThrow('card');
    g.rapid![l] = playtestCard(JSON.stringify({...card,private:'not for release'}));
    expect(g.rapid![l]).toEqual(card);
    record(g,l,'final',report);
  }
  expect(current(g)).toBe('integrate');
  reopen(g,'b','final');
  expect(g.rapid!.b).toBeUndefined();
});

it('draws from the bundled snapshot and keeps the catalogues varied and deduplicated', () => {
  expect(snapshot.titles).toHaveLength(7044);
  expect(new Set(snapshot.titles).size).toBe(snapshot.titles.length);
  for (const collection of [questions, art]) {
    const groups = Object.values(collection);
    const entries = groups.flat();
    expect(entries.length).toBeGreaterThanOrEqual(300);
    expect(groups.every(group => group.length >= 10)).toBe(true);
    expect(new Set(entries.map(entry => entry.trim().toLowerCase())).size).toBe(entries.length);
    expect(entries.every(entry => entry.trim() === entry && entry.length > 10)).toBe(true);
  }
  expect(Object.values(questions).flat().every(q => q.endsWith('?'))).toBe(true);
});

it('keeps all four draws fixed when an article request has to be repeated', async () => {
  const pool = new Set(snapshot.titles);
  const patterns = new Set<string>();
  for (let i = 0; i < 64; i++) {
    const seed = 'network-' + i;
    const titles = articleTitles(seed);
    expect(new Set(titles).size).toBe(3);
    expect(titles.every(t => pool.has(t))).toBe(true);
    const normal = await assign('blind', seed, [], sample);
    patterns.add(Object.values(normal).map(x => x.method).join());
    const calls: string[] = [];
    const retried = await assign('blind', seed, [], title => {
      calls.push(title);
      return calls.length === 1 ? Promise.reject(Error('temporary outage')) : sample(title);
    });
    expect(calls).toEqual([titles[0], ...titles]);
    expect(retried).toEqual(normal);
  }
  expect(patterns.size).toBe(6);
});

it('varies topics across inspired lanes and rejects aliases resolving to the same article', async () => {
  const results = Object.values(await assign('inspired', 'topics', [], sample));
  const topics = (catalog: Record<string, string[]>, items: string[]) =>
    new Set(items.map(item => Object.keys(catalog).find(key => catalog[key]!.includes(item))));
  expect(topics(questions,results.flatMap(r => r.ideas.slice(1,3))).size).toBe(6);
  expect(topics(art,results.map(r => r.ideas[3]!)).size).toBe(3);
  await expect(assign('blind','alias',[],()=>sample('same-page'))).rejects.toThrow('duplicate');
});

it('draws three distinct blind arms reproducibly and fails closed on missing inspiration', async () => {
  const a = await assign('blind', 'test', [], sample);
  expect(a).toEqual(await assign('blind', 'test', [], sample));
  expect(Object.values(a).map(x => x.method).sort()).toEqual(['featured','natural','provocations']);
  expect(Object.values(a).find(x => x.method === 'natural')!.ideas).toEqual([]);
  expect(Object.values(a).find(x => x.method === 'featured')!.ideas).toHaveLength(3);
  await expect(assign('blind','test',[],() => Promise.reject(Error('offline')))).rejects.toThrow('offline');
  await expect(assign('directed','test',['only one'])).rejects.toThrow('three');
  expect(Object.values(await assign('directed','test',['one','two','three'])).flatMap(x => x.ideas).sort()).toEqual(['one','three','two']);
});

it('requires separate reviewers, frozen builds and a second development phase across all lanes', async () => {
  const g: Generation = { number: 1, mode: 'blind', base: 'base', brief: 'test', seed: 'test',
    assignments: await assign('blind','test',[],sample), records: { a: {}, b: {}, c: {} } };
  const report = (sha: string, agent: string) => ({ sha, agent, evidence: 'tested' });
  for (const l of lanes) record(g,l,'concept',report('base', l));
  expect(current(g)).toBe('compare');
  g.approved = 'Distinct';
  for (const l of lanes) record(g,l,'first',report('v1',l));
  expect(() => record(g,'a','review1', report('v1','c'))).toThrow('fresh');
  expect(() => record(g,'a','review1', report('v2','new'))).toThrow('frozen');
  for (const l of lanes) record(g,l,'review1',report('v1','one'+l));
  expect(() => record(g,'a','second',report('v1','a'))).toThrow('second');
  for (const l of lanes) record(g,l,'second',report('v2',l));
  expect(() => record(g,'a','review2',report('v2','onea'))).toThrow('fresh');
  for (const l of lanes) record(g,l,'review2',report('v2','two'+l));
  expect(current(g)).toBe('final');
  for (const l of lanes) record(g,l,'final',report('v2',l));
  expect(current(g)).toBe('integrate');
  reopen(g,'a','second');
  expect(current(g)).toBe('second');
  expect(g.records.a.review2).toBeUndefined();
  expect(g.records.b.final?.sha).toBe('v2');
  g.release = 'published';
  expect(() => reopen(g,'b','first')).toThrow('unpublished');
});

it('respects the nightly lock and leaves rotation and draft data alone', async () => {
  root = await fixture();
  const lock = publicationLock(root,path.join(root,'owner.json'));
  const rival = publicationLock(root,path.join(root,'other.json'));
  const active = path.join(root,'active.json');
  writeFileSync(active,'nightly');
  expect(() => lock.acquire()).toThrow();
  expect(readFileSync(active,'utf8')).toBe('nightly');
  const dir = path.join(root,'scheduler');
  mkdirSync(dir);
  const fresh = publicationLock(dir,path.join(dir,'owner.json'));
  fresh.acquire();
  expect(() => rival.acquire()).toThrow();
  expect(() => publicationLock(dir,path.join(dir,'rival.json')).acquire()).toThrow();
  fresh.verify();
  fresh.release();
  expect(() => fresh.verify()).toThrow();
});

it('publishes only candidate snapshots, restores the selected champion and graduates its exact code', async () => {
  root = await fixture();
  const { git, snapshot, head, scoped } = repository(root);
  git('init','-b','main');
  git('config','user.email','fixture@example.org');
  git('config','user.name','Studio fixture');
  git('config','commit.gpgsign','false');
  git('config','core.autocrlf','false');
  await writeExperiment(root,'ordinary');
  git('add','.');
  git('commit','-m','initial');
  const initial = head();
  await writeExperiment(root,'sample');
  const copies = [];
  for (const l of lanes) {
    writeFileSync(path.join(root,'experiments/sample/about.md'), 'Play ' + l);
    git('add','experiments/sample');
    git('commit','-m', 'private ' + l);
    scoped(initial,head(),'sample');
    copies.push({from:head(),source:'sample',target:'studio-sample-g1-' + l,card});
  }
  const release = snapshot(initial,'sample',copies,'Release');
  expect(git('show',release + ':experiments/studio-sample-g1-b/studio-card.json')).toContain('Small text');
  expect(git('log','--format=%s',release)).toBe('Release\ninitial');
  const winner = { from: release, source: 'studio-sample-g1-b', target: 'sample' };
  const base = snapshot(release,'sample',[winner],'Winner');
  expect(git('ls-tree','--name-only',base + ':experiments/sample')).not.toContain('studio-card.json');
  expect(git('show',base + ':experiments/sample/about.md')).toBe('Play b');
  expect(git('ls-tree','--name-only',base + ':experiments')).toBe('ordinary\nsample');
  const second = snapshot(release,'sample',[...copies.map(c => ({...c,target:c.target.replace('g1','g2')})),
    {...winner,target:'studio-sample-g2-champion'}],'Second');
  const graduated = snapshot(second,'sample',[{...winner,from:second,source:'studio-sample-g2-champion'}],'Graduate');
  expect(git('rev-parse',graduated + '^{tree}')).toBe(git('rev-parse',base + '^{tree}'));
  expect(git('status','--porcelain')).toBe('');
  expect(() => scoped(initial,release,'sample')).toThrow('scope');
});

it('builds blind direct routes on Pages without leaking candidates into the gallery or sitemap',async () => {
  root = await fixture();
  const base = 'https://example.org/playground';
  for (const lane of lanes) await writeExperiment(root,'studio-demo-g1-' + lane);
  writeFileSync(path.join(root,'experiments/studio-demo-g1-a/studio-card.json'),JSON.stringify(card));
  await writeExperiment(root,'ordinary');
  const config = await playgroundConfig(root,base);
  await build({ ...config, configFile:false, logLevel:'silent' });
  const page = (file: string) => readFileSync(path.join(root,'dist',file),'utf8');
  expect(page('index.html')).not.toContain('studio-demo');
  expect(page('sitemap.xml')).not.toContain('studio');
  const list = page('studio/demo/index.html');
  expect(list).toContain('Collect &lt;three&gt; bells');
  expect(list).toContain('Extra maps');
  expect(list).toContain('/playground/previews/');
  expect(list).toContain('noindex');
  for (const lane of lanes) {
    expect(list).toContain(`href="./${lane}/"`);
    const html = page('studio/demo/' + lane + '/index.html');
    expect(html).toContain('noindex');
    expect(html).toContain(`data-studio="studio-demo-g1-${lane}"`);
    expect(html).toContain('href="../"');
    expect(html).not.toContain('rel="canonical"');
  }
  await writeExperiment(root,'studio-demo-g2-champion');
  await expect(generate(root,base)).rejects.toThrow('mixed');
});

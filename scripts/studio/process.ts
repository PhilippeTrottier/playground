import { existsSync, linkSync, readFileSync, writeFileSync, unlinkSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Lane, Mode, Stimulus } from './inspiration.ts';
import { lanes } from './inspiration.ts';
import type { PlaytestCard } from './card.ts';

export const phases = ['concept', 'first', 'review1', 'second', 'review2', 'final'] as const;
export type Phase = typeof phases[number];
type RecordEntry = { sha: string; evidence: string; agent: string };
export interface Generation {
  number: number;
  mode: Mode;
  base: string;
  brief: string;
  seed: string;
  assignments: Record<Lane, Stimulus>;
  records: Record<Lane, Partial<Record<Phase, RecordEntry>>>;
  approved?: string;
  rapid?: Partial<Record<Lane, PlaytestCard>>;
  champion?: { from: string; source: string };
  release?: string;
  choice?: { winner: Lane | 'champion'; feedback: string };
  graduation?: string;
}

export function current(g: Generation) {
  if (g.graduation) return 'graduated';
  if (g.choice) return 'selected';
  if (g.release) return 'feedback';
  for (const phase of phases) {
    if (phase === 'first' && !g.approved) return 'compare';
    if (g.rapid && phase !== 'concept' && phase !== 'final') continue;
    if (lanes.some(l => !g.records[l][phase])) return phase;
  }
  return 'integrate';
}

export function reopen(g: Generation, lane: Lane, phase: 'first' | 'second' | 'final') {
  if (g.release || !g.records[lane][phase]) throw Error('Only reopen a recorded, unpublished phase');
  for (const key of phases.slice(phases.indexOf(phase))) delete g.records[lane][key];
  if (g.rapid) delete g.rapid[lane];
}

export function record(g: Generation, lane: Lane, phase: Phase, entry: RecordEntry) {
  const r = g.records[lane];
  if (current(g) !== phase || r[phase]) throw Error('Wrong phase or duplicate report');
  if (!entry.agent.trim() || !entry.evidence.trim()) throw Error('Missing agent or evidence');
  const review = phase === 'review1' || phase === 'review2';
  if (review) {
    const build = phase === 'review1' ? r.first : r.second;
    if (entry.sha !== build?.sha) throw Error('Review must match frozen build');
    const prior = Object.values(g.records).flatMap(o => Object.values(o));
    if (prior.some(p => p.agent === entry.agent)) throw Error('Reviewer must be fresh and independent');
  } else {
    for (const l of lanes) {
      const other = g.records[l];
      if ((l !== lane && Object.values(other).some(p => p.agent === entry.agent)) ||
          other.review1?.agent === entry.agent || other.review2?.agent === entry.agent)
        throw Error('Do not share agents across lanes or roles');
    }
    if (phase === 'concept' && entry.sha !== g.base) throw Error('Submit concepts before implementation');
    if (phase === 'first' && entry.sha === g.base) throw Error('Missing first pass');
    if (g.rapid && phase === 'final' && (!g.rapid[lane] || entry.sha === g.base)) throw Error('Missing rapid build or playtest card');
    if (phase === 'second' && entry.sha === r.first?.sha) throw Error('Missing second pass');
  }
  r[phase] = entry;
}

// Use the same exclusive file as the nightly gate, without consuming a rotation turn.
export function publicationLock(directory: string, ownerFile: string) {
  const active = path.join(directory, 'active.json');
  const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as { token: string; task: string };
  function verify() {
    const lock = read(active);
    if (!lock.token || lock.task !== 'Studio integration' || lock.token !== read(ownerFile).token) throw Error('Lost Studio lock');
  }
  function acquire() {
    if (existsSync(ownerFile)) { verify(); return; }
    writeFileSync(ownerFile, JSON.stringify({ token: randomUUID(), task: 'Studio integration', started: new Date() }), { flag: 'wx' });
    try { linkSync(ownerFile, active); }
    catch (e) { unlinkSync(ownerFile); throw e; }
  }
  function release() { verify(); unlinkSync(active); unlinkSync(ownerFile); }
  return { acquire, verify, release };
}

export function save(file: string, value: unknown) {
  const temp = file + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  renameSync(temp, file);
}

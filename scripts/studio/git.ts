import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { parseMetadata } from '../../src/shared/metadata.ts';
import { studioRoute } from './routes.ts';
import type { PlaytestCard } from './card.ts';

export interface Copy { from: string; source: string; target: string; card?: PlaytestCard }

export function repository(root: string) {
  function run(args: string[], input?: string, index?: string) {
    const env = { ...process.env };
    delete env['GIT_DIR'];
    delete env['GIT_WORK_TREE'];
    delete env['GIT_INDEX_FILE'];
    if (index) env['GIT_INDEX_FILE'] = index;
    return execFileSync('git', args, { cwd: root, env, input, encoding: 'utf8', maxBuffer: 64 * 1024 ** 2 }).trimEnd();
  }
  const git = (...args: string[]) => run(args);
  const head = () => git('rev-parse', 'HEAD');
  function cleanMain() {
    if (git('branch', '--show-current') !== 'main' || git('status', '--porcelain')) throw Error('Need clean main');
    return head();
  }
  function scoped(base: string, tip: string, slug: string) {
    git('merge-base', '--is-ancestor', base, tip);
    const files = git('diff', '--name-only', '--no-renames', '-z', base, tip).split('\0').filter(Boolean);
    if (files.some(f => !f.startsWith(`experiments/${slug}/`))) throw Error('Out-of-scope candidate edits');
  }
  // Build a detached tree from tracked blobs. Never stage private notes, branch history or dirty files.
  function snapshot(parent: string, project: string, copies: Copy[], message: string) {
    const index = path.join(git('rev-parse', '--absolute-git-dir'), 'studio-' + randomUUID());
    const stage = (...args: string[]) => run(args, undefined, index);
    try {
      stage('read-tree', parent);
      const prior = git('ls-tree', '--name-only', parent + ':experiments').split('\n')
        .filter(name => studioRoute(name)?.project === project);
      for (const slug of prior) stage('rm', '-rq', '--cached', '--', 'experiments/' + slug);
      for (const { from, source, target, card } of copies) {
        const ref = `${from}:experiments/${source}`;
        const prefix = 'experiments/' + target + '/';
        if (stage('ls-files', '--', prefix)) throw Error('Target already exists');
        const files = git('ls-tree', '-rz', ref).split('\0').filter(Boolean);
        if (files.some(f => !/^100(644|755) blob /.test(f) || /(?:\t|\/)\./.test(f))) throw Error('Only regular visible game files allowed');
        const meta = parseMetadata(JSON.parse(git('show', ref + '/meta.json')));
        if (meta.slug !== source) throw Error('Unexpected source metadata');
        stage('read-tree', '--prefix=' + prefix, ref);
        if (card) {
          const notes = run(['hash-object', '-w', '--stdin'], JSON.stringify(card, null, 2) + '\n');
          stage('update-index', '--add', '--cacheinfo', '100644', notes, prefix + 'studio-card.json');
        } else if (!studioRoute(target) && studioRoute(source)) {
          stage('update-index','--force-remove','--', prefix + 'studio-card.json');
        }
        const blob = run(['hash-object', '-w', '--stdin'], JSON.stringify({ ...meta, slug: target }, null, 2) + '\n');
        stage('update-index', '--add', '--cacheinfo', '100644', blob, prefix + 'meta.json');
      }
      const tree = stage('write-tree');
      return tree === git('rev-parse', parent + '^{tree}') ? parent : git('commit-tree', tree, '-p', parent, '-m', message);
    } finally { rmSync(index, { force: true }); }
  }
  return { git, head, cleanMain, scoped, snapshot };
}

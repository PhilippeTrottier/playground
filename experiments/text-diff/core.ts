import { diffArrays, diffWordsWithSpace } from 'diff';
import { inputError } from './settings.ts';

export interface Segment {
  text: string;
  changed: boolean;
}
export interface Line {
  number: number;
  text: string;
  newline: boolean;
  segments: Segment[];
}
export interface Row {
  left: Line | null;
  right: Line | null;
  change: number | null;
}
export interface Comparison {
  rows: Row[];
  groups: number;
  added: number;
  removed: number;
}
export interface CompareRequest {
  original: string;
  revised: string;
  words: boolean;
  ignoreSpace: boolean;
}
export type CompareResponse = { ok: true; comparison: Comparison } | { ok: false; error: string };

function lines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

function normalized(line: string): string {
  const newline = line.endsWith('\n');
  return line.trim().replace(/[ \t]+/g, ' ') + (newline ? '\n' : '');
}

function line(raw: string, number: number, changed: boolean): Line {
  const text = raw.endsWith('\n') ? raw.slice(0, -1) : raw;
  return { number, text, newline: raw.endsWith('\n'), segments: [{ text, changed }] };
}

export function compare(request: CompareRequest): Comparison {
  const error = inputError(request.original) ?? inputError(request.revised);
  if (error) throw new Error(error);
  const original = lines(request.original);
  const revised = lines(request.revised);
  const changes = diffArrays(original, revised, {
    comparator: (a, b) => (request.ignoreSpace ? normalized(a) === normalized(b) : a === b),
    timeout: 1_000,
    maxEditLength: 2_500,
  });
  if (!changes)
    throw new Error('These texts exceed the comparison work limit. Try a smaller section.');
  const result: Comparison = { rows: [], groups: 0, added: 0, removed: 0 };
  let oldIndex = 0;
  let newIndex = 0;
  let removed: Line[] = [];
  let added: Line[] = [];

  function flush(): void {
    if (removed.length === 0 && added.length === 0) return;
    const change = result.groups++;
    result.removed += removed.length;
    result.added += added.length;
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      const left = removed[i] ?? null;
      const right = added[i] ?? null;
      if (left && right && request.words && left.text.length + right.text.length < 10_000) {
        const words = diffWordsWithSpace(left.text, right.text, {
          timeout: 30,
          maxEditLength: 1_000,
        });
        if (words) {
          left.segments = words
            .filter((word) => !word.added)
            .map((word) => ({ text: word.value, changed: word.removed }));
          right.segments = words
            .filter((word) => !word.removed)
            .map((word) => ({ text: word.value, changed: word.added }));
        }
      }
      result.rows.push({ left, right, change });
    }
    removed = [];
    added = [];
  }

  for (const part of changes) {
    if (part.removed) {
      for (let i = 0; i < part.count; i++)
        removed.push(line(original[oldIndex++] ?? '', oldIndex, true));
    } else if (part.added) {
      for (let i = 0; i < part.count; i++)
        added.push(line(revised[newIndex++] ?? '', newIndex, true));
    } else {
      flush();
      for (let i = 0; i < part.count; i++) {
        const left = line(original[oldIndex++] ?? '', oldIndex, false);
        const right = line(revised[newIndex++] ?? '', newIndex, false);
        result.rows.push({ left, right, change: null });
      }
    }
  }
  flush();
  return result;
}

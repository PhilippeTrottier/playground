import { describe, expect, it } from 'vitest';
import { compare } from './core.ts';
import { exportComparison } from './format.ts';
import { inputError, readSettings } from './settings.ts';

const run = (original: string, revised: string, ignoreSpace = false) =>
  compare({ original, revised, ignoreSpace, words: true });

describe('text comparison', () => {
  it('handles both empty, insertion, deletion, and equality', () => {
    expect(run('', '').groups).toBe(0);
    expect(run('', 'hello').added).toBe(1);
    expect(run('hello', '').removed).toBe(1);
    expect(run('hello\n', 'hello\n').groups).toBe(0);
  });
  it('preserves every original and revised line, including blank lines and trailing newlines', () => {
    const originals = ['', 'one\n\ntwo\n', 'a\na\nb', '👋 café\nこんにちは'];
    for (const original of originals)
      for (const revised of originals) {
        const result = run(original, revised);
        const reconstruct = (side: 'left' | 'right') =>
          result.rows
            .flatMap((row) => (row[side] ? [row[side].text + (row[side].newline ? '\n' : '')] : []))
            .join('');
        expect(reconstruct('left')).toBe(original);
        expect(reconstruct('right')).toBe(revised);
      }
  });
  it('highlights word changes without losing punctuation or spacing', () => {
    const row = run('A small, blue world.', 'A bright, blue world.').rows[0];
    expect(
      row?.left?.segments
        .filter((segment) => segment.changed)
        .map((segment) => segment.text)
        .join(''),
    ).toBe('small');
    expect(
      row?.right?.segments
        .filter((segment) => segment.changed)
        .map((segment) => segment.text)
        .join(''),
    ).toBe('bright');
  });
  it('normalizes OS line endings and optionally ignores spacing without dropping source text', () => {
    expect(run('a\r\nb\r\n', 'a\nb\n').groups).toBe(0);
    const result = run('  a   b\n', 'a b\n', true);
    expect(result.groups).toBe(0);
    expect(result.rows[0]?.left?.text).toBe('  a   b');
    expect(run('a b', 'a b\n', true).groups).toBe(1);
  });
  it('numbers separate changes and exports a labeled report', () => {
    const result = run('a\nb\nc\nd\n', 'A\nb\nc\nD\n');
    expect(result.groups).toBe(2);
    expect(result.removed).toBe(2);
    expect(exportComparison(result)).toContain('+ A');
  });
  it('bounds large and binary inputs and handles a large near-identical document', () => {
    for (const ending of ['\n', '\r\n', '\r']) {
      const full = ('line' + ending).repeat(2_000);
      expect(inputError(full)).toBeNull();
      expect(inputError(full + 'extra')).toMatch(/2,000/);
      expect(inputError(full + ending)).toMatch(/2,000/);
    }
    expect(inputError('x'.repeat(200_001))).toMatch(/200,000/);
    expect(inputError('\n'.repeat(2_001))).toMatch(/2,000/);
    expect(inputError('a\0b')).toMatch(/binary/);
    expect(() => run('x'.repeat(200_001), '')).toThrow();
    const text = Array.from({ length: 1_500 }, (_, i) => `line ${i}\n`).join('');
    expect(run(text, text + 'one more').added).toBe(1);
  });
  it('validates settings independently of document content', () => {
    expect(readSettings('?view=bogus&space=ignore&detail=lines')).toEqual({
      view: 'split',
      ignoreSpace: true,
      words: false,
    });
  });
});

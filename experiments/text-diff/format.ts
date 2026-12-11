import type { Comparison } from './core.ts';

export function exportComparison(result: Comparison): string {
  const output = [
    'Text diff desk — readable comparison (not a patch)',
    '--- Original',
    '+++ Revised',
    '',
  ];
  for (const row of result.rows) {
    if (row.change === null) output.push(`  ${row.right?.text ?? ''}`);
    else {
      if (row.left)
        output.push(`- ${row.left.text}${row.left.newline ? '' : ' [no final newline]'}`);
      if (row.right)
        output.push(`+ ${row.right.text}${row.right.newline ? '' : ' [no final newline]'}`);
    }
  }
  return output.join('\n');
}

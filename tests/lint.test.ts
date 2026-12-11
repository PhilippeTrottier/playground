import path from 'node:path';
import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

it('keeps effect and promise safeguards active for application code', async () => {
  const eslint = new ESLint({ cwd: path.resolve(import.meta.dirname, '..') });
  const results = await eslint.lintText(
    `
    import { useEffect, useState } from 'react';
    export function Example({ value }: { value: number }) {
      const [state, setState] = useState(0);
      useEffect(() => { setState(value); }, []);
      Promise.resolve();
      return <button onClick={async () => { await Promise.resolve(); }}>{state}</button>;
    }
  `,
    { filePath: 'src/shared/mount.tsx' },
  );
  const rules = results.flatMap((result) => result.messages.map((message) => message.ruleId));
  expect(rules).toContain('react-hooks/exhaustive-deps');
  expect(rules).toContain('react-hooks/set-state-in-effect');
  expect(rules).toContain('@typescript-eslint/no-floating-promises');
  expect(rules).toContain('@typescript-eslint/no-misused-promises');
});

import { inputError } from './settings.ts';

// Each editor owns a reader. Edits, resets, later imports, and unmounting
// invalidate pending work, including errors from an obsolete file read.
export function createFileInput() {
  let revision = 0;
  return {
    invalidate() {
      revision++;
    },
    async read(file: Pick<File, 'size' | 'text'>): Promise<string | null> {
      const current = ++revision;
      try {
        if (file.size > 800_000) throw new Error('Choose a text file smaller than 800 KB.');
        const text = await file.text();
        if (current !== revision) return null;
        const error = inputError(text);
        if (error) throw new Error(error);
        return text;
      } catch (error) {
        if (current !== revision) return null;
        throw error;
      }
    },
  };
}

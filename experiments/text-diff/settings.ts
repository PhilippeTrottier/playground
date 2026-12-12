export interface Settings {
  view: 'split' | 'inline';
  words: boolean;
  ignoreSpace: boolean;
}

export function readSettings(search: string): Settings {
  const params = new URLSearchParams(search);
  return {
    view: params.get('view') === 'inline' ? 'inline' : 'split',
    words: params.get('detail') !== 'lines',
    ignoreSpace: params.get('space') === 'ignore',
  };
}

export const MAX_CHARACTERS = 200_000;
export const MAX_LINES = 2_000;

export function lines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

export function inputError(text: string): string | null {
  if (text.length > MAX_CHARACTERS)
    return 'Each text can contain at most 200,000 characters. Compare a smaller section.';
  if (lines(text).length > MAX_LINES)
    return 'Each text can contain at most 2,000 lines. Compare a smaller section.';
  if (text.includes('\0')) return 'This looks like a binary file. Please choose a UTF-8 text file.';
  return null;
}

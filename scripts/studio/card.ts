export interface PlaytestCard {
  ready: string;
  try: string[];
  issues: string;
  deferred: string;
}

export function playtestCard(raw: string): PlaytestCard {
  const data = JSON.parse(raw) as Partial<PlaytestCard> | null;
  function line(input: unknown): string {
    if (typeof input !== 'string' || !input.trim() || input.length > 600) throw Error('Expected short playtest text');
    return input.trim();
  }
  if (!data || !Array.isArray(data.try) || data.try.length < 2 || data.try.length > 3) {
    throw Error('List two or three playtest prompts');
  }
  return { ready: line(data.ready), try: data.try.map(line), issues: line(data.issues), deferred: line(data.deferred) };
}

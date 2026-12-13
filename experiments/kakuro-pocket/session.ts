import type { Difficulty, PageSize } from './generator.ts';

export const levels: readonly Difficulty[] = ['gentle', 'steady', 'tricky'];
export const levelLabel = (level: Difficulty) => level[0]!.toUpperCase() + level.slice(1);
export const levelDescription: Record<Difficulty, string> = {
  gentle: 'Sum combinations and singles.',
  steady: 'Link candidates across the crossing sums.',
  tricky: 'Several rounds of crossing-candidate deductions.',
};

export function parseRequest(query: string, fallbackSeed: number): { seed: number; difficulty: Difficulty; size: PageSize; key: string } {
  const params = new URLSearchParams(query);
  const raw = params.get('seed') ?? '';
  const seed = /^\d{1,10}$/.test(raw) && Number(raw) <= 0xffff_ffff ? Number(raw) : fallbackSeed >>> 0;
  const level = params.get('level');
  const difficulty = levels.find((item) => item === level) ?? 'gentle';
  const size = params.get('size') === 'large' ? 'large' : 'pocket';
  const key = `${difficulty}/${seed}`;
  return { seed, difficulty, size, key: size === 'large' ? `large/${key}` : key };
}

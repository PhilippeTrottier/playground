import { contractCount } from './course.ts';
export interface RecordScore { score: number; cargo: number; hull: number; time: number }
export interface Progress { version: 1; unlocked: number; records: (RecordScore | null)[] }
export function emptyProgress(): Progress { return { version: 1, unlocked: 0, records: Array.from({ length: contractCount }, () => null) }; }
export function readProgress(raw: string | null): Progress {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 || !('unlocked' in value) || !Number.isInteger(value.unlocked) || Number(value.unlocked) < 0 || Number(value.unlocked) >= contractCount || !('records' in value) || !Array.isArray(value.records) || value.records.length !== contractCount) return emptyProgress();
    const records = value.records.map((item: unknown): RecordScore | null => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Partial<RecordScore>;
      return typeof record.score === 'number' && Number.isFinite(record.score) && record.score >= 0 && typeof record.cargo === 'number' && Number.isInteger(record.cargo) && record.cargo >= 3 && record.cargo <= 7 && typeof record.hull === 'number' && Number.isInteger(record.hull) && record.hull >= 1 && record.hull <= 3 && typeof record.time === 'number' && Number.isFinite(record.time) && record.time > 0 && record.time <= 44 ? record as RecordScore : null;
    });
    return { version: 1, unlocked: Number(value.unlocked), records };
  } catch { return emptyProgress(); }
}
export function recordWin(progress: Progress, stage: number, record: RecordScore): Progress {
  const next = { ...progress, unlocked: Math.min(contractCount - 1, Math.max(progress.unlocked, stage + 1)), records: [...progress.records] };
  if (!next.records[stage] || record.score > next.records[stage].score) next.records[stage] = record;
  return next;
}

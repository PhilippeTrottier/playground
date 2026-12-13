// Optional longer balance study. See REVIEW.md for the invocation and the uncertainty limits.
import { trial, type Options, type Policy } from './playtest.ts';

export interface Cohort {
  label: string;
  policy: Policy;
  options?: Options;
}

export const mainCohorts: Cohort[] = [
  { label: 'Clockwork', policy: 'clock' },
  { label: 'Evergreen', policy: 'ice' },
  { label: 'Hearth', policy: 'fire' },
  { label: 'Choir', policy: 'choir' },
  { label: 'Candle', policy: 'candle' },
  { label: 'Adaptive', policy: 'adaptive' },
  { label: 'Expert', policy: 'expert' },
];

export const comparisons: Cohort[] = [
  { label: 'No input', policy: 'idle' },
  { label: 'Camp near tree', policy: 'camp' },
  { label: 'Skater only', policy: 'solo' },
  { label: 'Canes only', policy: 'canes' },
  { label: 'Adaptive control', policy: 'adaptive' },
  { label: 'Spend early', policy: 'adaptive', options: { saving: 0 } },
  { label: 'Save 120', policy: 'adaptive', options: { saving: 120 } },
  { label: 'Slow reactions', policy: 'adaptive', options: { reaction: 17 } },
  { label: 'Fewer placements', policy: 'adaptive', options: { search: 8 } },
  { label: 'Expert economy and layout', policy: 'expert', options: { pilot: 'good' } },
  { label: 'Expert skater', policy: 'adaptive', options: { pilot: 'expert' } },
  { label: 'Flexible ice ornaments', policy: 'ice', options: { responsiveCharms: true } },
  { label: 'Keyboard only', policy: 'adaptive', options: { keyboard: true } },
  { label: 'Nearest only', policy: 'adaptive', options: { omit: 'target' } },
  { label: 'Without vault', policy: 'adaptive', options: { omit: 'vault' } },
];

export function cohort(group: Cohort, start: number, count: number) {
  return Array.from({ length: count }, (_, i) => trial(start + i, group.policy, group.options));
}

type Results = ReturnType<typeof cohort>;
function median(values: number[]) {
  const a = [...values].sort((x, y) => x - y);
  if (!a.length) return null;
  return (a[Math.floor((a.length - 1) / 2)]! + a[Math.floor(a.length / 2)]!) / 2;
}

export function summarize(runs: Results) {
  const won = runs.filter(r => r.won);
  const n = runs.length;
  const p = won.length / n;
  const z = 1.96;
  const middle = p + z * z / (2 * n);
  const radius = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  const percent = (v: number) => Math.round(v * 1000) / 10;
  return {
    trials: n, won: won.length, percent: percent(p),
    low: percent((middle - radius) / (1 + z * z / n)),
    high: percent((middle + radius) / (1 + z * z / n)),
    reachedFinal: runs.filter(r => r.wave === 18).length,
    medianWave: median(runs.map(r => r.wave)),
    interest: median(runs.map(r => r.interest)),
    combatSeconds: median(won.map(r => r.seconds)),
    winningLife: median(won.map(r => r.life)),
  };
}

// Include losses. A whole-run average can hide toys never reaching the towers early on.
export function towerStudy(start = 321701, count = 48) {
  const groups = [...mainCohorts, ...comparisons.filter(g =>
    ['idle', 'camp', 'solo', 'canes'].includes(g.policy) || g.options?.omit === 'vault' ||
    g.options?.keyboard || g.options?.search === 8 || g.options?.saving === 0)];
  for (const group of groups) {
    const rows = cohort(group, start, count);
    console.log(group.label, summarize(rows));
    if (group.policy !== 'adaptive' || group.options) continue;
    const waves = rows.flatMap(r => r.waves);
    const bands = [[1, 1], [2, 2], [3, 5], [6, 12], [13, 17], [18, 18], [1, 18]] as const;
    console.table(bands.map(([from, to]) => {
      const band = waves.filter(w => w.wave >= from && w.wave <= to);
      const total = (key: 'towerDamage' | 'total' | 'towerKills' | 'kills') =>
        band.reduce((sum, w) => sum + w[key], 0);
      return { from, to, waves: band.length,
        damagePercent: Math.round(100 * total('towerDamage') / total('total')),
        stopsPercent: Math.round(100 * total('towerKills') / total('kills')) };
    }));
  }
}

// Strategies see the same boards. Measure the spread between boards to retain that pairing.
function paired(values: number[]) {
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1);
  const half = 1.96 * Math.sqrt(variance / n);
  const percent = (v: number) => Math.round(v * 1000) / 10;
  return { percent: percent(mean), low: percent(mean - half), high: percent(mean + half) };
}

// Separate solvability diagnostic. These post-hoc retries never count towards a win rate.
export function unresolved(seeds: number[]) {
  const alternatives = [
    { saving: 60, search: 96 }, { saving: 120, search: 54 }, { saving: 30, search: 70 },
    { saving: 90, search: 132 }, { saving: 0, search: 48 }, { saving: 75, search: 111 },
  ];
  const left = seeds.filter(seed => !alternatives.some(opts => trial(seed, 'expert', opts).won));
  console.log('After alternate reserves and layouts', left.length);
  const priorities: Policy[] = ['ice', 'candle', 'fire', 'clock', 'choir', 'adaptive'];
  return left.filter(seed => ![92, 57].some(search => priorities.some(policy => trial(seed, policy, {
    pilot: 'expert', responsiveCharms: true, saving: 85, search,
  }).won)));
}

// A stronger planner, evaluated on an additional untouched set against the original expert.
export function plannerComparison() {
  const master = cohort({ label: 'Master', policy: 'master' }, 900001, 192);
  const expert = cohort({ label: 'Expert', policy: 'expert' }, 900001, 192);
  console.log('Master', summarize(master), 'Expert', summarize(expert));
  console.log('Master gain in points', paired(master.map((r, i) => Number(r.won) - Number(expert[i]!.won))));
}

export function study() {
  const fixed: Results[] = [];
  const remaining = new Set(Array.from({ length: 256 }, (_, i) => i + 134901));
  for (const group of mainCohorts) {
    const rows = cohort(group, 134901, 256);
    for (const row of rows) if (row.won) remaining.delete(row.seed);
    console.log(group.label, summarize(rows));
    if (group.policy === 'adaptive') {
      const rates = rows.map((_, i) => fixed.filter(set => set[i]!.won).length / fixed.length);
      console.log('Fixed average', paired(rates));
      console.log('Adaptive gain in points', paired(rows.map((r, i) => Number(r.won) - rates[i]!)));
    } else if (group.policy !== 'expert') fixed.push(rows);
  }
  console.log('No winning example before retries', remaining.size, 'after', unresolved([...remaining]));
  for (const group of comparisons) console.log(group.label, summarize(cohort(group, 331201, 128)));
  plannerComparison();
}

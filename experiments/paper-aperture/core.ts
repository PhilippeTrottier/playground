export const forms = ['crown', 'bloom', 'pinwheel'] as const;
export const papers = ['festival', 'lagoon', 'saffron'] as const;
export type Form = typeof forms[number];
export type Paper = typeof papers[number];
export interface Settings { form: Form; fold: number; turn: number; cut: number; paper: Paper }
export type Vec3 = readonly [number, number, number];
export interface Facet { corners: readonly [Vec3, Vec3, Vec3, Vec3]; strip: number; segment: number; }
export interface Sculpture { facets: Facet[]; creases: readonly [Vec3, Vec3][]; strips: number; height: number; span: number; }

export const formLabels: Record<Form, string> = { crown: 'Crown', bloom: 'Bloom', pinwheel: 'Pinwheel' };
export const palettes: Record<Paper, { name: string; front: readonly string[]; back: string; accent: string }> = {
  festival: { name: 'Festival', front: ['#ed654c', '#f89c4e', '#c15b83', '#7559a5'], back: '#ffe6c2', accent: '#ce4c35' },
  lagoon: { name: 'Lagoon', front: ['#207e8d', '#46b6b1', '#7e85bd', '#3c609c'], back: '#d9f3df', accent: '#176c78' },
  saffron: { name: 'Saffron', front: ['#edac36', '#f2c86a', '#da693e', '#ac4640'], back: '#fff2c8', accent: '#8d4a16' },
};
export const presets: Record<Form, Settings> = {
  crown: { form: 'crown', fold: 72, turn: 12, cut: 2, paper: 'festival' },
  bloom: { form: 'bloom', fold: 64, turn: -20, cut: 1, paper: 'lagoon' },
  pinwheel: { form: 'pinwheel', fold: 46, turn: 58, cut: 2, paper: 'saffron' },
};
const profiles: Record<Form, readonly number[]> = {
  crown: [22, 66, 112, 154],
  bloom: [54, 24, -30, -58],
  pinwheel: [62, -24, 38, -16],
};
export const lengths = [.64, .8, .74, .58] as const;
const radians = Math.PI / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function foldProfile(form: Form): readonly number[] { return profiles[form]; }

export function normalize(settings: Settings): Settings {
  return {
    form: forms.includes(settings.form) ? settings.form : 'crown',
    fold: Math.round(clamp(Number.isFinite(settings.fold) ? settings.fold : 72, 0, 100)),
    turn: Math.round(clamp(Number.isFinite(settings.turn) ? settings.turn : 12, -70, 70)),
    cut: Math.round(clamp(Number.isFinite(settings.cut) ? settings.cut : 2, 0, 2)),
    paper: papers.includes(settings.paper) ? settings.paper : 'festival',
  };
}

export function readSettings(query: string): Settings {
  const params = new URLSearchParams(query);
  const form = forms.find((value) => value === params.get('form')) ?? 'crown';
  const base = presets[form];
  function number(key: string, fallback: number) {
    const text = params.get(key);
    return text !== null && text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : fallback;
  }
  return normalize({
    form, fold: number('fold', base.fold), turn: number('turn', base.turn), cut: number('cut', base.cut),
    paper: papers.find((value) => value === params.get('paper')) ?? base.paper,
  });
}

export function settingsQuery(settings: Settings): Record<string, string> {
  const next = normalize(settings);
  return { form: next.form, fold: String(next.fold), turn: String(next.turn), cut: String(next.cut), paper: next.paper };
}

function point(origin: Vec3, direction: Vec3, width: Vec3, along: number, across: number): Vec3 {
  return [origin[0] + direction[0] * along + width[0] * across, origin[1] + direction[1] * along + width[1] * across, origin[2] + direction[2] * along + width[2] * across];
}

/** Rigid rectangular panels share hinge edges; only hinge angles change with fold. */
export function buildSculpture(settings: Settings, fold = settings.fold, profile = foldProfile(settings.form)): Sculpture {
  const facets: Facet[] = [];
  const creases: [Vec3, Vec3][] = [];
  const strips = settings.form === 'bloom' ? 14 : 18;
  const width = settings.form === 'bloom' ? .5 : .4;
  let minimum = 0;
  let maximum = 0;
  let radius = 0;
  for (let strip = 0; strip < strips; strip++) {
    const angle = strip * Math.PI * 2 / strips;
    const heading = angle + settings.turn * radians;
    const across: Vec3 = [-Math.sin(heading), 0, Math.cos(heading)];
    let origin: Vec3 = [Math.cos(angle) * 1.05, 0, Math.sin(angle) * 1.05];
    for (let segment = 0; segment < lengths.length; segment++) {
      const pitch = profile[segment]! * clamp(fold, 0, 100) / 100 * radians;
      const direction: Vec3 = [Math.cos(heading) * Math.cos(pitch), Math.sin(pitch), Math.sin(heading) * Math.cos(pitch)];
      const length = lengths[segment]!;
      const bounds: readonly (readonly [number, number, number, number])[] = settings.cut === 0 ? [[0, length, -width / 2, width / 2]] : [
        [0, length * .15, -width / 2, width / 2],
        [length * .85, length, -width / 2, width / 2],
        [length * .15, length * .85, -width / 2, -width * (settings.cut === 1 ? .09 : .27)],
        [length * .15, length * .85, width * (settings.cut === 1 ? .09 : .27), width / 2],
      ];
      for (const [a, b, left, right] of bounds) {
        const corners = [point(origin, direction, across, a, left), point(origin, direction, across, b, left), point(origin, direction, across, b, right), point(origin, direction, across, a, right)] as const;
        for (const corner of corners) {
          minimum = Math.min(minimum, corner[1]);
          maximum = Math.max(maximum, corner[1]);
          radius = Math.max(radius, Math.hypot(corner[0], corner[2]));
        }
        facets.push({ corners, strip, segment });
      }
      if (segment > 0) creases.push([point(origin, direction, across, 0, -width / 2), point(origin, direction, across, 0, width / 2)]);
      origin = point(origin, direction, across, length, 0);
    }
  }
  const lift = .08 - minimum;
  const raised = (p: Vec3): Vec3 => [p[0], p[1] + lift, p[2]];
  return {
    facets: facets.map((facet) => ({
      ...facet,
      corners: [raised(facet.corners[0]), raised(facet.corners[1]), raised(facet.corners[2]), raised(facet.corners[3])],
    })),
    creases: creases.map(([a, b]) => [raised(a), raised(b)]),
    strips, height: maximum - minimum, span: radius * 2,
  };
}

export function paperArea(sculpture: Sculpture): number {
  return sculpture.facets.reduce((sum, { corners: [a, b, , d] }) => sum + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), 0);
}

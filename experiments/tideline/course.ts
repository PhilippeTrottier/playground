export interface Position { x: number; z: number }
export interface Obstacle extends Position { width: number; depth: number; height: number; color: string }
export interface Patrol { axis: 'x' | 'z' | 'orbit'; x: number; z: number; span: number; speed: number; phase: number }
export interface Course {
  stage: number; seed: number; name: string; brief: string; quota: number; seconds: number;
  obstacles: Obstacle[]; cores: Position[]; patrols: Patrol[]; tint: string;
}
export const contractCount = 6;
const names = ['Salt quay', 'Split yard', 'Crosswind', 'Drydock', 'Switchback', 'Outer harbor'];
const briefs = ['Recover 3 cores and return to the dock.', 'Patrols cross both sides of the yard.', 'Recover 4 cores across the container lanes.', 'Five patrols share the narrow crossings.', 'Recover 5 cores. Cargo slows your rover.', 'Fast patrols. Full cargo takes a clean run.'];
const colors = ['#ef725e', '#467bca', '#e9ad32', '#5ba6a3', '#9c71bc', '#e580a1'];
const layouts: number[][][] = [
  [[-4,1,2.6,4],[4,-1,2.8,3.6],[-2.7,-6,3.8,1.8],[7.8,6.5,2.8,1.5]],
  [[0,1,6,2],[-6,-4,2,6],[5,-5,2,5],[-7,6,2,2]],
  [[-5,3,6,1.6],[4,-1,6,1.6],[-4,-5,6,1.6],[7,6,2,2]],
  [[-5,0,2,8],[5,0,2,8],[0,-6.5,5,1.6],[0,3,3,2]],
  [[-5,4,7,1.6],[4,-1,7,1.6],[-4,-6,7,1.6],[8,6,1.8,3]],
  [[-6,1,2,7],[0,-3,2,7],[6,1,2,7],[-6,-7,5,1.6],[6,-7,5,1.6]],
];
// Candidate cargo bays deliberately sit on different sides of each crossing.
const cargo: number[][][] = [
  [[-8,5],[8,2],[-8,-7],[7,-8],[1,-9],[-9,-1],[9,-4]],
  [[-9,2],[-2,-7],[9,-7],[8,4],[0,-3],[0,5],[-9,-8]],
  [[-9,0],[8,3],[-8,-8],[8,-8],[0,-9],[0,1],[-1,7]],
  [[-9,4],[9,4],[-9,-7],[9,-7],[0,-4],[0,-9],[9,8]],
  [[-9,1],[9,-4],[-9,-9],[8,-9],[0,-4],[1,7],[10,9]],
  [[-9,-4],[9,-4],[-2,-9],[2,-9],[-3,2],[3,3],[-9,8]],
];
export function normalizeSeed(seed: number): number { return Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % 100000 : 431; }
export function createCourse(seed = 431, stage = 0): Course {
  seed = normalizeSeed(seed);
  stage = Number.isFinite(stage) ? Math.min(contractCount - 1, Math.max(0, Math.trunc(stage))) : 0;
  // Each voyage shifts the container pattern, cargo bays and patrol phases together.
  const mirror = seed % 2 ? 1 : -1;
  const variant = Math.floor(seed / 2) % 2;
  const layoutIndex = stage === 0 ? 0 : 1 + (stage - 1 + Math.floor(seed / 4) + 3) % 5;
  const layout = layouts[layoutIndex]!;
  const obstacles = layout.map(([x = 0,z = 0,width = 2,depth = 2], i) => ({
    x: x * mirror, z: z + (variant ? (i % 2 ? .65 : -.65) : 0), width, depth,
    height: 1.15 + (i % 3) * .3, color: colors[(i + stage) % colors.length]!,
  }));
  const cores = cargo[layoutIndex]!.map(([x = 0,z = 0], i) => ({ x: x * mirror, z: z + (variant && i < 2 ? .45 : 0) }));
  const rate = [.62,.74,.86,.98,1.08,1.12][stage]!;
  const count = [3,4,4,5,5,6][stage]!;
  const phase = seed % 97 * .13;
  const patrols: Patrol[] = [
    { axis: 'x', x: 0, z: 4.8, span: 9.6, speed: rate, phase },
    { axis: 'x', x: 0, z: -3, span: 9.4, speed: rate * 1.13, phase: phase + 2.3 },
    { axis: 'z', x: 8.5 * mirror, z: -2, span: 6.9, speed: rate * .9, phase: phase + 1 },
    { axis: 'z', x: -8.7 * mirror, z: -2, span: 6.8, speed: rate * 1.05, phase: phase + 3 },
    { axis: 'x', x: 0, z: -8.7, span: 9.2, speed: rate * 1.2, phase: phase + 4.5 },
    { axis: 'orbit', x: 0, z: 1, span: 2.4, speed: rate * .8, phase: phase + 1.7 },
  ].slice(0,count) as Patrol[];
  return { stage, seed, name: names[layoutIndex]!, brief: briefs[stage]!, quota: [3,3,4,4,5,5][stage]!,
    seconds: [44,42,40,38,36,34][stage]!, obstacles, cores, patrols, tint: ['#84caca','#9acbb7','#93bcd5','#a7c9c3','#a3bfdb','#b9bddb'][stage]! };
}
export function patrolPositions(time: number, course: Course): Position[] {
  return course.patrols.map((patrol) => {
    const t = time * patrol.speed + patrol.phase;
    return { x: patrol.x + (patrol.axis === 'x' ? Math.sin(t) * patrol.span : patrol.axis === 'orbit' ? Math.cos(t) * patrol.span : 0),
      z: patrol.z + (patrol.axis === 'z' ? Math.sin(t) * patrol.span : patrol.axis === 'orbit' ? Math.sin(t) * patrol.span * 1.45 : 0) };
  });
}

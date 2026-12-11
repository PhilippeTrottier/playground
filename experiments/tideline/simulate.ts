import { act, dock, initializePhysics, Run, patrolPositions, stepSeconds, createCourse } from './core.ts';
import type { Course, Position } from './core.ts';
export type Policy = 'required' | 'sweep' | 'unshielded' | 'rushed';
/** Grid routing sees only the displayed static map, not hidden state or a winning answer. */
export function pathTo(start: Position, goal: Position, course: Course, avoidDock = false): Position[] {
  const from = { x: Math.round(start.x), z: Math.round(start.z) }; const to = { x: Math.round(goal.x), z: Math.round(goal.z) };
  const key = (p: Position) => `${p.x},${p.z}`; const queue = [from]; const previous = new Map<string,Position|null>([[key(from),null]]);
  for (let index = 0; index < queue.length; index++) {
    const point = queue[index]!;
    if (point.x === to.x && point.z === to.z) {
      const path: Position[] = []; let current: Position|null = point;
      while (current) { path.unshift(current); current = previous.get(key(current)) ?? null; } return path.slice(1);
    }
    const neighbors = [{ x:point.x+1,z:point.z },{ x:point.x-1,z:point.z },{ x:point.x,z:point.z+1 },{ x:point.x,z:point.z-1 }];
    neighbors.sort((a,b) => Math.hypot(a.x-to.x,a.z-to.z)-Math.hypot(b.x-to.x,b.z-to.z));
    for (const neighbor of neighbors) {
      if (Math.abs(neighbor.x)>11 || Math.abs(neighbor.z)>10 || previous.has(key(neighbor))) continue;
      if (avoidDock && Math.hypot(from.x-dock.x,from.z-dock.z)>2 && Math.hypot(neighbor.x-dock.x,neighbor.z-dock.z)<2 && Math.hypot(to.x-dock.x,to.z-dock.z)>2) continue;
      if (course.obstacles.some((block) => Math.abs(neighbor.x-block.x)<block.width/2+.6 && Math.abs(neighbor.z-block.z)<block.depth/2+.6)) continue;
      previous.set(key(neighbor),point); queue.push(neighbor);
    }
  }
  throw new Error(`No route: stage ${course.stage} seed ${course.seed} from ${key(from)} to ${key(to)}`);
}
export function plannedRoute(course: Course, full = false): Position[] {
  const remaining = course.cores.map((core) => ({ ...core })); let point = { ...dock }; const route: Position[] = [];
  const count = full ? remaining.length : course.quota;
  for (let i=0;i<count;i++) {
    const candidates = remaining.map((core,index) => ({ index,path:pathTo(point,core,course,full) }));
    candidates.sort((a,b) => a.path.length-b.path.length);
    const selected = candidates[0]!; const goal = remaining.splice(selected.index,1)[0]!;
    route.push(...selected.path); point = { x:Math.round(goal.x),z:Math.round(goal.z) };
  }
  route.push(...pathTo(point,dock,course)); return route;
}
export function recover(seed: number, policy: Policy = 'required', stage = 0) {
  const run = new Run(seed,stage);
  try {
    const game = run.game; act(game,'start'); let steps=0;
    const route = plannedRoute(game.course,policy === 'sweep');
    const targets = policy === 'rushed' ? [...game.cores.slice(0,game.course.quota),dock] : route;
    for (const target of targets) {
      while (game.phase==='playing' && Math.hypot(target.x-game.x,target.z-game.z)>.18 && steps<4000) {
        const dx=target.x-game.x; const dz=target.z-game.z; const distance=Math.hypot(dx,dz);
        // Linear extrapolation of visible patrol velocity, rather than access to future patrol state.
        const now=patrolPositions(game.time,game.course); const before=patrolPositions(game.time-stepSeconds,game.course);
        const danger=now.some((p,i) => Math.hypot(p.x+(p.x-before[i]!.x)*9-game.x,p.z+(p.z-before[i]!.z)*9-game.z)<2.1);
        run.step({ x:dx/distance*Math.min(1,distance*3),z:dz/distance*Math.min(1,distance*3),boost:policy!=='unshielded' && policy!=='rushed' && danger }); steps++;
      }
      if (game.phase!=='playing' || steps>=4000) break;
    }
    while (game.phase==='playing' && steps*stepSeconds<46) { run.step(); steps++; }
    return { ...game,cores:game.cores.map((core) => ({ ...core })), events:[...game.events] };
  } finally { run.dispose(); }
}
if (typeof process!=='undefined' && process.argv[1]?.replaceAll('\\','/').endsWith('/simulate.ts')) {
  await initializePhysics();
  const first=Number(process.argv[2]??9100); const samples=Number(process.argv[3]??30);
  for (let stage=0;stage<6;stage++) {
    const lengths=Array.from({ length:samples },(_,i) => plannedRoute(createCourse(first+i,stage)).length);
    for (const policy of ['required','sweep','unshielded','rushed'] as const) {
      const runs=Array.from({ length:samples },(_,i) => recover(first+i,policy,stage));
      const average=(key:'hull'|'time'|'score') => +(runs.reduce((sum,g) => sum+g[key],0)/runs.length).toFixed(2);
      console.log(JSON.stringify({ stage:stage+1,policy,seeds:`${first}–${first+samples-1}`,runs:runs.length,extractions:runs.filter(g=>g.phase==='won').length,
        fullCargo:runs.filter(g=>g.phase==='won' && g.count===g.cores.length).length,meanHull:average('hull'),meanTime:average('time'),meanScore:average('score'),
        requiredRoute:[Math.min(...lengths),Math.max(...lengths)], }));
    }
  }
}

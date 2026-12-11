export type Point = [number, number];
export interface Wake { point: Point; age: number; strength: number }

export function approach(current: Point, target: Point, seconds: number): Point {
  const blend = 1 - Math.exp(-Math.max(0, Math.min(seconds, 0.05)) * 9);
  return [
    current[0] + (target[0] - current[0]) * blend,
    current[1] + (target[1] - current[1]) * blend,
  ];
}

export function advanceWakes(wakes: Wake[], seconds: number): Wake[] {
  return wakes
    .map((wake) => ({ ...wake, age: wake.age + Math.max(0, Math.min(seconds, 0.05)) }))
    .filter((wake) => wake.age < 5);
}

export function addWake(wakes: Wake[], point: Point, strength = 1): Wake[] {
  return [...wakes.slice(-2), { point, age: 0.08, strength }];
}

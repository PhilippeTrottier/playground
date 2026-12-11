import type { Room } from './core.ts';

export const rooms: readonly Room[] = [
  {
    name: 'Bank on it',
    note: 'Start with the walls. Equal angles in, equal angles out.',
    shots: 2,
    targets: [{ id: 'a', x: 120, y: 180 }, { id: 'b', x: 480, y: 180 }, { id: 'c', x: 300, y: 310 }],
    bumpers: [],
  },
  {
    name: 'Roundabout',
    note: 'A round bumper opens up a whole new set of angles.',
    shots: 2,
    targets: [{ id: 'a', x: 115, y: 130 }, { id: 'b', x: 470, y: 140 }, { id: 'c', x: 135, y: 390 }, { id: 'd', x: 465, y: 380 }],
    bumpers: [{ x: 300, y: 280, r: 49 }],
  },
  {
    name: 'Twin engines',
    note: 'Look for a chain that reaches both sides of the room.',
    shots: 2,
    targets: [{ id: 'a', x: 300, y: 100 }, { id: 'b', x: 100, y: 245 }, { id: 'c', x: 500, y: 245 }, { id: 'd', x: 300, y: 410 }],
    bumpers: [{ x: 205, y: 270, r: 38 }, { x: 395, y: 270, r: 38 }],
  },
  {
    name: 'Side pocket',
    note: 'A shallow shot can travel farther than you expect.',
    shots: 2,
    targets: [{ id: 'a', x: 100, y: 120 }, { id: 'b', x: 295, y: 110 }, { id: 'c', x: 490, y: 160 }, { id: 'd', x: 120, y: 450 }, { id: 'e', x: 490, y: 440 }],
    bumpers: [{ x: 230, y: 280, r: 47 }, { x: 430, y: 330, r: 29 }],
  },
  {
    name: 'Pinball bouquet',
    note: 'The smallest turn can turn a near miss into a long chain.',
    shots: 2,
    targets: [{ id: 'a', x: 110, y: 110 }, { id: 'b', x: 300, y: 95 }, { id: 'c', x: 490, y: 110 }, { id: 'd', x: 100, y: 390 }, { id: 'e', x: 500, y: 390 }],
    bumpers: [{ x: 190, y: 255, r: 37 }, { x: 410, y: 255, r: 37 }, { x: 300, y: 375, r: 31 }],
  },
  {
    name: 'The grand ricochet',
    note: 'Six rings, three shots. Leave yourself a good last angle.',
    shots: 3,
    targets: [{ id: 'a', x: 100, y: 120 }, { id: 'b', x: 300, y: 100 }, { id: 'c', x: 500, y: 120 }, { id: 'd', x: 100, y: 430 }, { id: 'e', x: 500, y: 430 }, { id: 'f', x: 300, y: 310 }],
    bumpers: [{ x: 195, y: 250, r: 42 }, { x: 405, y: 250, r: 42 }, { x: 210, y: 420, r: 25 }, { x: 390, y: 420, r: 25 }],
  },
];

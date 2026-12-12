import type { Form } from './core.ts';
import type { Recipe } from './field.ts';

const paths = {
  Turn: 'M5 8.5C-3 12 5 17 12 17s15-5 7-8.5 M6 5 3 9l5 2 M18 19l4-3-4-3',
  Paint: 'M9 14c-5-1-3 5-7 6 7 2 10-2 9-5L22 4l-2-2Z M9 14l2 2',
  Erase: 'M13 20H8l-6-6L14 2l8 8-10 10h10 M7 9l8 8',
  Undo: 'M8 5 2 11l6 6 M3 11h11q7 0 7 8',
  Expand: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  Exit: 'M9 3v6H3 M15 3v6h6 M21 15h-6v6 M9 21v-6H3',
  Spin: 'M21 7a10 10 0 1 0 0 10 M21 3v5h-5 M10 8v8l6-4Z',
  Silent: 'M3 9h4l6-5v16l-6-5H3Z M17 10l5 5 M17 15l5-5',
  Sound: 'M3 9h4l6-5v16l-6-5H3Z M17 9q3 3 0 6 M20 5q6 7 0 14',
  Shuffle: 'M2 6h4c6 0 6 12 12 12h4m-3-3 3 3-3 3 M2 18h4q2 0 4-3 M14 9q2-3 4-3h4m-3-3 3 3-3 3',
  Reset: 'M4 10a8 8 0 1 1 2 8 M4 4v6h6',
  Clear: 'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 m4 0v-7',
  Swap: 'M2 8h19l-4-4 M22 16H3l4 4',
  Save: 'M12 3v12l-5-5m5 5 5-5 M3 15v6h18v-6',
  Play: 'M6 3v18l14-9Z',
  Pause: 'M8 4v16M16 4v16',
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'Pause' ? 4 : 1.9} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const silhouettes = {
  jar: 'M16 3h12c-4 8 9 5 9 17q0 8-7 14H14Q7 28 7 20C7 8 20 11 16 3',
  flask: 'M18 2h8c-5 17 8 9 8 23q0 6-5 9H15q-5-3-5-9c0-14 13-6 8-23',
  cup: 'M8 7h28q-2 24-5 27H13Q10 31 8 7',
};

export function Stamp({ name }: { name: Recipe | Form }) {
  return <svg aria-hidden="true" width="44" height="36" viewBox="0 0 44 36" fill="currentColor">
    {name === 'maze' ? <path fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round"
      d="M3 12Q4 3 16 4m-6 11Q11 10 18 11T30 4M3 21q4 11 12 1T29 18Q35 24 41 15M4 32q11 2 18-8m0 8q18 1 19-7M31 11l8-5" />
      : name === 'pearl' ? <path d="M4 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M18 9a5 5 0 1 0 10 0 5 5 0 1 0-10 0M34 6a4 4 0 1 0 8 0 4 4 0 1 0-8 0M1 20a4 4 0 1 0 8 0 4 4 0 1 0-8 0M13 19a4 4 0 1 0 8 0 4 4 0 1 0-8 0M29 19a5 5 0 1 0 10 0 5 5 0 1 0-10 0M7 31a4 4 0 1 0 8 0 4 4 0 1 0-8 0M20 29a5 5 0 1 0 10 0 5 5 0 1 0-10 0M35 31a4 4 0 1 0 8 0 4 4 0 1 0-8 0" />
      : name === 'coral' ? <path stroke="currentColor" fill="none" strokeLinecap="round" strokeWidth="3.7"
        d="M19 33Q19 21 11 21T3 12M15 21Q7 11 12 4M12 14Q17 14 17 8M21 22C30 16 17 8 25 3M24 13Q32 15 34 5M23 31Q24 24 34 23T41 13M31 24Q37 25 38 31" />
      : <path d={silhouettes[name]} />}
  </svg>;
}

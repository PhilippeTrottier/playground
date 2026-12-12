import styles from './styles.module.css';

const icons = {
  pin: 'M14 3l7 7m-8-6L8 10l-4 1 9 9 1-4 6-5M8.5 15.5 3 21',
  pencil: 'M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Z M14 6l4 4',
  erase: 'M4 16q-1-1 0-2L14 4q1-1 2 0l5 5q1 1 0 2L11 21H9Z M8 10l7 7M10 21h11',
  undo: 'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 6 6v3',
  redo: 'M15 4l6 6-6 6m5-6H10a6 6 0 0 0-6 6v3',
  sound: 'M3 9h4l5-5v16l-5-5H3Z M16 8q4 4 0 8M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3Z M16 9l6 6m0-6-6 6',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
  pause: 'M6 5h3v14H6zm9 0h3v14h-3z',
  check: 'M3 12l6 6L21 5',
  plus: 'M5 12h14M12 5v14',
  clock: 'M12 6v6l4 2M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0',
  bookmark: 'M6 3h12v18l-6-5-6 5Z',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.9"><path d={icons[name]} /></svg>;
}

const strokes = [
  '', 'M8 8L14 3L13 28',
  'M5 10C6-1 24 0 18 12Q16 17 4 28L21 27',
  'M5 6Q22-2 17 9L10 15Q23 11 19 23Q15 32 4 26',
  'M14 3L3 19L21 18M16 9L15 29',
  'M20 4H7L5 15Q17 8 19 18Q20 30 5 28',
  'M17 3Q2 11 5 23C8 34 22 28 19 19Q17 12 6 17',
  'M4 4H21Q13 15 9 29M8 15H18',
  'M13 15C-9 33 32 34 16 17L8 11C-4 1 27-2 17 11Z',
  'M18 13C1 26 0 2 13 3Q26 5 11 29',
];

export function Ink({ digit }: { digit: number }) {
  return <svg aria-hidden="true" className={styles['ink']} viewBox="0 0 24 32" fill="none"
    stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
    <path pathLength="1" d={strokes[digit]} />
  </svg>;
}

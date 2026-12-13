import { chapterAt, perChapter } from './journey.ts';
import styles from './styles.module.css';

export function Cat({ coat, sleeping = false }: { coat: string; sleeping?: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 100 92" className={styles['cat']}>
    <g stroke="#392c40" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#452942" opacity=".25" d="M9 73Q48 102 91 73L86 84Q48 99 15 83Z"/>
      <path strokeWidth="4" fill={coat} d="M13 46Q9 26 14 7Q18 1 39 19Q49 16 61 19Q81 2 86 8Q92 24 87 46C102 85 66 87 50 87S-1 84 13 46Z"/>
      <path stroke="none" fill="#d76b76" d="M18 31L19 14L32 24ZM82 31L81 14L68 24Z"/>
      <path stroke="none" fill="#382d42" opacity=".32" d="M37 21Q42 18 44 20L43 30Q38 34 37 21M47 19H54Q51 41 48 31ZM58 21L64 22Q57 40 58 21"/>
      <path fill="#fff4de" stroke="none" d="M11 61Q13 81 50 84Q87 81 89 61C66 71 61 50 50 45C39 50 34 71 11 61"/>
      <g fill="#f5827b" stroke="none"><ellipse cx="24" cy="59" rx="8" ry="4"/><ellipse cx="76" cy="59" rx="8" ry="4"/></g>
      {sleeping ? <path strokeWidth="4.5" fill="none" d="M21 46Q30 57 38 46M62 46Q71 57 79 46"/> :
        <g fill="#30263b">
          <ellipse cx="31" cy="46" rx="6" ry="8"/><ellipse cx="69" cy="46" rx="6" ry="8"/>
          <path stroke="white" strokeWidth="3" d="M30 42v1M68 42v1"/>
        </g>}
      <path fill="#ba5459" strokeWidth="2" d="M45 55Q50 53 55 55L50 60Z"/>
      <path strokeWidth="3" fill="none" d="M50 60Q45 69 40 62M50 60Q55 69 60 62M18 59L4 56M18 65L6 68M82 59L96 56M82 65L94 68"/>
    </g>
  </svg>;
}

const roofs = ['#c8554d', '#295969', '#724d71', '#dd8249', '#317576'];
const walls = ['#ffdfaa', '#91bdb0', '#f7a083', '#eacf91', '#f8cb9f'];

function Landmark({ district }: { district: number }) {
  const designs = [
    <g><circle r="21" fill="#ffcc69"/><circle r="16" fill="none"/>
      <path strokeWidth="4" strokeLinecap="round" d="M-5 -5L5 5M-5 5L5 -5"/><path fill="none" d="M-16 15Q-28 25 -24 38"/></g>,
    <g><path fill="#efb35f" d="M-24 14C-36 -21 39 -40 24 -2Q13 16 -24 14Z"/>
      <path fill="none" strokeLinecap="round" stroke="#93563b" strokeWidth="4" d="M-11 -8L-6 1M-1 -13L4 -4M10 -16L15 -8"/></g>,
    <g><path fill="#fff2ce" d="M-25 -16H25V16H-25Z"/><path fill="none" d="M-25 -16L0 5L25 -16"/>
      <circle cy="3" r="6" fill="#df524e"/></g>,
    <g><path fill="#fac76b" d="M-28 20Q-17 -24 0 -26Q20 -22 28 20Z"/><path fill="none" stroke="#ba6734"
      d="M-9 -16L-17 10M1 -9L6 13M12 -11L17 5M-17 15L-11 2"/><path fill="#c7504e" d="M-14 -18H13L17 -10H-18Z"/></g>,
    <g><path fill="#fff6d6" d="M-2 -28L-24 3H-2ZM3 -21L22 3H3Z"/><path d="M0 -29V9"/>
      <path fill="#c54d43" d="M-27 8H27L16 21H-15Z"/><path fill="none" stroke="#a6edef" strokeWidth="5" d="M-34 21Q-25 17 -17 21T0 21T17 21T34 21"/></g>,
    <g><circle r="21" fill="#bba4eb"/><path fill="none" stroke="#704876" d="M-18 -9Q0 -9 18 10M-14 -14Q8 -12 20 6M-21 -2Q-9 -2 10 17M-17 12L-10 4M0 20L13 8M6 -18L2 -13M16 -11L10 -6"/>
      <path fill="none" d="M-24 -28L0 0M-6 -30L6 -8"/></g>,
    <g><path fill="#8ac5dd" d="M-26 -5L-14 -17H14L26 -5L0 24Z"/>
      <path fill="#dafaf1" d="M-26 -5H26M-14 -17L-9 -5L0 24L9 -5L14 -17M-9 -5L0 -17L9 -5"/></g>,
    <g><path fill="#fff0ca" d="M-26 -20H26L35 3Q34 20 18 9Q9 20 0 9Q-9 20 -18 9Q-34 20 -35 3Z"/>
      <path fill="#d85753" d="M-20 -20L-26 6Q-24 16 -14 9L-10 -20ZM2 -20L3 9Q11 19 19 8L13 -20Z"/></g>,
    <g><path fill="#2e5968" d="M-19 34V-9L0 -32L19 -9V34Z"/><circle r="16" fill="#ffde84"/><path fill="none" strokeWidth="3.5" d="M0 -12V0L-9 1"/></g>,
  ];
  return <g transform={`translate(${district % 2 ? 332 : 68} 91)`} stroke="#413447" strokeWidth="2.8" strokeLinejoin="round">
    {designs[district]}
  </g>;
}

export function Street({ index, won }: { index: number; won: boolean }) {
  const district = Math.floor(index / perChapter);
  const { coat, sky } = chapterAt(index);
  return <svg className={styles['street']} viewBox="0 0 400 153" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    <path fill={sky} d="M0 0H400V153H0Z"/>
    <circle fill="#fff1b1" cx={district % 2 ? 76 : 316} cy="44" r="26"/>
    {district > 6 && <circle fill={sky} cx={district % 2 ? 86 : 326} cy="38" r="23"/>}
    <path fill="#fff9e4" opacity=".8" d="M0 43Q13 21 35 35Q56 1 76 32Q97 28 102 43ZM293 64Q302 46 321 54Q339 24 362 50Q386 41 400 64Z"/>
    <path fill="#437477" d="M0 81Q80 40 150 94Q239 44 311 89Q356 64 400 64V153H0Z"/>
    {Array.from({ length: 8 }, (_, i) => {
      const style = (i + district * 3) % 5;
      const tall = (district * 31 + i * 17) % 33;
      return <g key={i} transform={`translate(${i * 56 - 23} ${90 - tall})`} stroke="#413447" strokeWidth="2.6" strokeLinejoin="round">
        <path fill={walls[style]} d="M4 8H61V117H4ZM43 1V-22H53V15Z"/>
        <path fill={roofs[style]} d={style % 2 ? 'M-2 12L33 -23L67 12Z' : 'M-2 12L6 -13H56L67 12Z'}/>
        <path fill="#ffe58d" d="M14 24h12v15H14ZM39 24h12v15H39ZM14 52h12v15H14ZM39 52h12v15H39Z"/>
        <path fill="none" strokeWidth="1.5" strokeDasharray="4 3" stroke="#fff2d2" d="M6 7H58"/>
      </g>;
    })}
    <path fill="none" stroke="#403143" strokeWidth="2" d="M0 0Q180 69 400 0"/>
    {Array.from({ length: 11 }, (_, i) => <path key={i} fill={['#e76056', '#ffda77', '#fff4d4', '#247876'][(i + district) % 4]}
      stroke="#493346" strokeWidth="1.5" d="M-11 0L0 18L11 0Z" transform={`translate(${20 + 36 * i} ${34 - Math.pow(i - 5, 2) * 1.1}) rotate(${19 - i * 3.8})`}/>)}
    <Landmark district={district}/>
    <g className={won ? styles['cheer'] : undefined}>
      <svg x="133" y="30" width="134" height="122" viewBox="0 0 100 92">
        <Cat coat={coat} sleeping={!won}/>
      </svg>
    </g>
    <path fill="#b74946" stroke="#442e42" strokeWidth="3" d="M-4 132Q100 120 200 135T404 132V156H-4Z"/>
    <path stroke="#ffe8b0" strokeWidth="2" strokeDasharray="6 5" fill="none" d="M0 139Q100 127 200 142T400 139"/>
    {[152, 248].map(x => <g key={x} transform={`translate(${x} 135)`} stroke="#432f43" strokeWidth="3" fill="#fff1d8">
      <path d="M-16 3C-24 -22 22 -22 16 3Q13 13 0 11Q-13 13 -16 3Z"/>
      <path d="M-5 9V3M5 9V3" strokeLinecap="round"/>
    </g>)}
  </svg>;
}

const icons = {
  cat: 'M3 12L3 3L9 7Q12 6 15 7L21 3V12Q24 21 12 21Q0 21 3 12ZM8 12V13M16 12V13M11 16H13',
  cross: 'M5 5L19 19M5 19L19 5',
  undo: 'M3 10H14C23 10 24 20 12 20M9 4L3 10L9 16',
  redo: 'M21 10H10C1 10 0 20 12 20M15 4L21 10L15 16',
  try: 'M5 3H19V6H5ZM5 18H19V21H5ZM7 6V18M17 6V18M7 12L17 8M7 16L17 12M17 16Q23 16 22 21',
  keep: 'M3 12L9 18L21 5',
  rewind: 'M3 4V20M12 5L4 12L12 19ZM21 5L13 12L21 19Z',
  reset: 'M4 10A8 8 0 1 1 5 17M4 4V10H10',
  album: 'M12 6Q7 2 2 5V20Q7 17 12 21Q17 17 22 20V5Q17 2 12 6V21',
  on: 'M2 9H6L12 4V20L6 15H2ZM16 9Q19 12 16 15M19 5Q25 12 19 19',
  off: 'M2 9H6L12 4V20L6 15H2ZM16 9L22 15M16 15L22 9',
  expand: 'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',
  shrink: 'M9 3V9H3M21 9H15V3M15 21V15H21M3 15H9V21',
  guide: 'M3 12A9 9 0 1 0 21 12A9 9 0 1 0 3 12M9 9A3 3 0 1 1 14 11L12 13V14M12 17V17.2',
  next: 'M3 12H21M14 5L21 12L14 19',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

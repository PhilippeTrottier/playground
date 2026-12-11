import type { Face } from './core.ts';
import styles from './styles.module.css';

export function Fruit({ face, className }: { face: Face; className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {face === 'apple' && <>
        <path d="M32 22c-20-14-31 8-21 26 5 10 13 9 21 6 8 3 16 4 21-6 10-18-1-40-21-26Z" fill="#f04440" />
        <path d="M18 28c-4 4-5 10-3 15" stroke="#ffb98e" strokeWidth="3" strokeLinecap="round" />
        <path d="m32 22 2-13" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M35 18c1-10 10-12 17-9-1 8-7 13-17 9Z" fill="#27864c" />
      </>}
      {face === 'pear' && <>
        <path d="M24 19c-1 15-14 18-14 31 0 16 44 16 44 0 0-13-13-16-14-31-1-11-15-11-16 0Z" fill="#c3d52c" />
        <path d="M21 36c-4 5-7 9-6 14" stroke="#f1f98f" strokeWidth="3" strokeLinecap="round" />
        <path d="m32 14 4-10" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M36 11c4-8 13-6 16-3-4 6-11 8-16 3Z" fill="#27864c" />
      </>}
      {face === 'plum' && <>
        <path d="M33 20c-21-9-30 11-21 27 10 19 29 17 39-1 10-19 0-33-18-26Z" fill="#9956cb" />
        <path d="M33 23c-7 9-9 22-5 31" stroke="#61308e" strokeWidth="2" />
        <path d="M19 28c-4 3-5 7-5 11" stroke="#d8b2f6" strokeWidth="3" strokeLinecap="round" />
        <path d="m33 21 3-13" stroke="#59482c" strokeWidth="4" strokeLinecap="round" />
        <path d="M36 16c1-9 10-10 16-5-3 7-9 9-16 5Z" fill="#27864c" />
      </>}
      {face === 'crow' && <>
        <path d="M12 43c-2-15 7-23 20-22 1-14 18-16 22-3l8 5-10 5c-1 15-14 24-32 21l-13 7 5-13Z" fill="#37483e" />
        <path d="M17 38c6 3 14 2 21-4-3 12-13 13-21 4Z" fill="#6b7a6d" />
        <circle cx="46" cy="19" r="2" fill="#f5eccd" />
        <path d="m29 48-2 9m12-10 2 10" stroke="#37483e" strokeWidth="3" strokeLinecap="round" />
      </>}
    </svg>
  );
}

export function Orchard({ crows }: { crows: number }) {
  return (
    <svg className={styles['orchard']} viewBox="0 0 850 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <pattern id="orchard-hatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(24)">
          <path d="M0 0v9" stroke="#768260" strokeOpacity=".14" strokeWidth="2" />
        </pattern>
      </defs>
      <circle cx="550" cy="130" r="33" fill="#ffc147" />
      <path d="M0 205Q130 135 286 197T590 179T850 190V260H0Z" fill="#a8d77b" />
      <path d="M0 238Q215 169 410 219T850 224V260H0Z" fill="#70b66a" />
      <path d="M0 240Q300 179 850 240V260H0Z" fill="url(#orchard-hatch)" />
      <path d="M325 260q60-50 145-47l55 47" fill="#f3d899" />
      {[{ x: 205, y: 177, scale: .8 }, { x: 700, y: 177, scale: .72 }, { x: 450, y: 190, scale: .48 }].map(({ x, y, scale }) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path d="M-6 86 0-20 7 86m-6-37-24-27M2 30l25-24" stroke="#7d7151" strokeWidth="8" fill="none" />
          <path d="M-67-5c-18-28 1-61 32-63 9-37 59-38 73-8 37-1 54 37 34 64 15 27-10 55-40 49-28 20-52 6-60-8-35 9-59-14-39-34Z" fill="#33884e" />
          <path d="M-63-20c-9-25 10-43 32-44 13-30 47-27 59-4-39-7-57 15-58 39-13-7-23-6-33 9Z" fill="#62b65c" />
          {[[-39, -29], [15, -51], [42, 0], [-14, 12]].map(([fx, fy], i) => <circle key={i} cx={fx} cy={fy} r="8" fill="#fa6650" />)}
        </g>
      ))}
      <path d="M491 74q12-11 24 0m15-13q9-8 18 0M242 49q13-11 26 0" stroke="#f9f3df" strokeWidth="10" strokeLinecap="round" fill="none" />
      {crows > 0 && <path d="m568 137 11-6 9 6 12-7" stroke="#37483e" strokeWidth="4" fill="none" strokeLinecap="round" />}
      {crows > 1 && <path d="m604 127 10-5 9 5 10-5" stroke="#37483e" strokeWidth="3" fill="none" strokeLinecap="round" />}
      <path d="M0 255h850" stroke="#43894f" strokeWidth="2" />
    </svg>
  );
}

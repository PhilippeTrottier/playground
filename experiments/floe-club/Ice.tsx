import { forwardRef, memo } from 'react';
import type { PointerEventHandler } from 'react';
import { distance, launch, path, radius, rings, tally, throws } from './core.ts';
import type { Match, Rink, Shot, Side } from './core.ts';
import styles from './styles.module.css';

export function Mascot({ side, happy = false }: { side: Side; happy?: boolean }) {
  return <svg className={styles['avatar']} data-happy={happy} viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="42" r="34" fill={side ? '#fe6e65' : '#ffc434'} stroke="#122947" strokeWidth="4"/>
    {side ? <>
      <path fill="#884939" stroke="#522f38" strokeWidth="3" d="M16 58Q7 48 16 32C1 12 26 8 31 19Q44 14 55 21C68 10 78 26 66 34Q74 51 63 60Q39 78 16 58Z"/>
      <ellipse cx="38" cy="50" rx="23" ry="15" fill="#ffe2bf"/>
      <path d="M32 41q6-4 12 0-1 6-6 6t-6-6" fill="#38283a"/>
      <path d="M38 46v4q-4 6-9 1m9-1q5 6 10-1M19 49l-13-4m14 9-13 2m50-7 15-4m-15 9 15 3" stroke="#38283a" strokeWidth="2" strokeLinecap="round" fill="none"/>
      <path fill="#f95652" d="M22 62q19 9 38-1l-2 8q-20 9-34 0Z"/>
    </> : <>
      <path fill="#132744" d="M11 58Q14 10 38 10Q66 10 65 64Q38 84 11 58Z"/>
      <path fill="#fff8e5" d="M16 53Q14 10 40 27Q61 14 60 52Q43 73 16 53Z"/>
      <path fill="#ff732c" d="M35 41q12-14 27 6l-16 8-12-4Z"/>
      <path fill="#ffd43e" d="M34 41q6-7 12-4l-1 17-11-3Z"/>
      <path fill="#ffd43e" d="M15 54q19 12 47 4l-4 10q-23 6-41-4Z"/>
      <path fill="#ffca31" d="M12 23Q20-2 47 9L58 20Z"/>
      <path stroke="#fe7254" strokeWidth="6" d="M12 25 60 20"/>
      <circle cx="30" cy="8" r="7" fill="#fff8e5"/>
    </>}
    {happy ? <path d="M21 36Q26 27 31 36M46 35Q51 26 56 35" stroke="#172440" strokeWidth="3" strokeLinecap="round" fill="none"/> :
      <g fill="#172440"><ellipse cx="26" cy="35" rx="3" ry="4"/><ellipse cx="51" cy="34" rx="3" ry="4"/></g>}
  </svg>;
}

const Surface = memo(function Surface({ rink }: { rink: Rink }) {
  const { house, star } = rink;
  return <>
    <defs>
      <linearGradient id="ice" x2=".3" y2="1">
        <stop stopColor="#ecffff"/><stop offset=".54" stopColor="#b6e7f0"/><stop offset="1" stopColor="#82cfdf"/>
      </linearGradient>
      <pattern id="cuts" width="72" height="67" patternUnits="userSpaceOnUse">
        <path stroke="#fff" opacity=".42" fill="none" d="M12 22 59 4M10 49l-6 9m13 3L54 17m-13 3 30 27M5 10l14 6"/>
        <path stroke="#337bac" opacity=".15" d="M8 8 35 55m17 2 18-23"/>
      </pattern>
      <pattern id="powder" width="13" height="15" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2" fill="#fff"/><circle cx="10" cy="10" r="1" fill="#728abf"/>
      </pattern>
      <radialGradient id="gold" cx=".4" cy=".25" r=".7">
        <stop stopColor="#fff77b"/><stop offset="1" stopColor="#ffb10d"/>
      </radialGradient>
      <radialGradient id="red" cx=".4" cy=".25" r=".7">
        <stop stopColor="#ff9d74"/><stop offset="1" stopColor="#fa384a"/>
      </radialGradient>
    </defs>
    <rect width="360" height="560" fill="url(#ice)"/>
    <g stroke="#2695b7" fill="none" opacity=".54">
      <path d={`M0 ${house.y}h360M${house.x} 0v250L180 527`}/>
      <path d="M0 440H360" strokeDasharray="9 5" strokeWidth="2"/>
      <path d="M8 0v560M352 0v560"/>
    </g>
    <g transform={`translate(${house.x} ${house.y})`}>
      <circle r={rings} fill="#097ea6" stroke="#fafffe" strokeWidth="4"/>
      <circle r="61" fill="#fffdf0"/><circle r="42" fill="#10bab6"/>
      <circle r="22" fill="#fffdf0"/><circle r="8" fill="#064774"/>
      <path d="M-83 0H83M0-83V83" stroke="#085582" opacity=".34"/>
      {Array.from({ length: 24 }, (_, i) => <path key={i} transform={`rotate(${15 * i})`}
        d={i % 3 === 0 ? 'M0-80v12' : 'M0-80v4'} stroke="#d3f8fd" strokeWidth="1.5"/>)}
    </g>
    <rect width="360" height="560" fill="url(#cuts)"/>
    {star && <g transform={`translate(${star.x} ${star.y})`}>
      <circle r="40" fill="#fff0be" stroke="#c68010" strokeWidth="2" strokeDasharray="6 3"/>
      <path d="M0-24 7-8 24-7 11 5 15 22 0 13-15 22-11 5-24-7-7-8Z" fill="#ffbc12" stroke="#cd750f" strokeWidth="2"/>
    </g>}
    {rink.frost.map(f => <g key={f.x}>
      <circle cx={f.x} cy={f.y} r={f.r} fill="#dbe3ff" stroke="#6777ac" strokeWidth="2" strokeDasharray="3 3"/>
      <circle cx={f.x} cy={f.y} r={f.r} fill="url(#powder)"/>
      {[0, 60, 120].map(angle => <path key={angle} transform={`translate(${f.x} ${f.y}) rotate(${angle})`}
        d="M0-19v38M-6-16l6 5 6-5M-6 16l6-5 6 5" fill="none" stroke="#6479ae" strokeWidth="2.5"/>)}
    </g>)}
    {rink.floes.map(f => <g key={f.x} transform={`translate(${f.x} ${f.y}) scale(${f.r / 24})`}>
      <circle r="24" fill="#26609b" stroke="#124577" strokeWidth="2"/>
      <path d="M-23-5-12-20 6-23 21-11 23 5 10 17-10 19-21 11Z" fill="#74bafa"/>
      <path d="M-23-5-12-20 6-23 21-11 9 6-12 9Z" fill="#fff"/>
      <path d="M-12 9-10 19 10 17 9 6Z" fill="#4991dc"/>
      <path d="M-5-16 13-11 7-5-12 2Z" fill="#bbe9ff"/>
    </g>)}
    <path d="m165 483 15-10 15 10m-30 10 15-10 15 10" stroke="#207ba2" fill="none" strokeWidth="4" opacity=".6"/>
    <rect x="152" y="543" width="56" height="7" rx="3" fill="#166b93"/>
  </>;
});

function Guide({ shot, match, rink }: { shot: Shot; match: Match; rink: Rink }) {
  const limit = shot.drive ? 1.57 : 1;
  const dots = [];
  let contact;
  for (let i = 1; i <= 157 && i <= limit * 100; i++) {
    const p = path(shot, i / 100);
    if (p.x < radius || p.x > 360 - radius || p.y < radius) break;
    if (match.stones.some(s => distance(p, s) < radius * 2) || rink.floes.some(f => distance(p, f) < radius + f.r)) {
      contact = p;
      break;
    }
    if (i % 3 === 0) dots.push(<circle key={i} cx={p.x} cy={p.y} r="2.7"/>);
  }
  return <g fill={shot.drive ? '#a72952' : '#133d68'} stroke="#fff" strokeWidth="1">
    {dots}
    {contact && <circle cx={contact.x} cy={contact.y} r="11" fill="none" stroke="#152e4d" strokeWidth="2" strokeDasharray="4 3"/>}
    <g transform={`translate(${shot.x} ${shot.y})`} fill="none">
      <circle r="17" strokeWidth="3" strokeDasharray="17 9.7" strokeDashoffset="8.5"/>
      <circle r="18" stroke="#152e4d" strokeWidth="2" strokeDasharray="16 12.27" strokeDashoffset="8"/>
      <path d="M0-25v14m0 22v14M-25 0h14m22 0h14" stroke="#152e4d" strokeWidth="3"/>
    </g>
  </g>;
}

export const Ice = forwardRef<SVGSVGElement, {
  rink: Rink; match: Match; shot: Shot | null; actor: Side; playing: boolean;
  onAim: PointerEventHandler<SVGSVGElement>; onDown: PointerEventHandler<SVGSVGElement>;
}>(function Ice({ rink, match, shot, actor, playing, onAim, onDown }, ref) {
  const { counting, bonus } = tally(rink, match.stones);
  const finished = match.turn === throws;
  const awards = bonus === undefined ? counting : [...counting, bonus];
  const stones = match.end < 10 && match.turn < 10 ? [...match.stones, { ...launch, id: match.turn, side: actor }] : match.stones;
  return <svg className={styles['ice']} ref={ref} viewBox="0 0 360 560" tabIndex={0}
    aria-label="Curling rink. Tap or drag to aim, or use arrow keys. Down for shorter, up for longer. Enter to slide." role="application"
    onPointerDown={onDown} onPointerMove={onAim}>
    <Surface rink={rink}/>
    <g data-trail="" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" opacity=".9">
      <path/><path/>
    </g>
    {shot && <Guide match={match} shot={shot} rink={rink}/>}
    <g data-coast="" visibility="hidden" strokeWidth="2">
      <circle r="12" fill="#ffcc31" fillOpacity=".4" stroke="#fff"/>
      <circle r="12" fill="none" stroke="#153055" strokeDasharray="5 3"/>
      <path d="M-4 0H4M0-4V4" stroke="#153055"/>
    </g>
    {stones.map(s => <g key={s.id} data-id={s.id} opacity={finished && !awards.includes(s.id) ? .56 : 1} transform={`translate(${s.x} ${s.y})`}>
      <ellipse cy="4" rx="13" ry="12" fill="#113e5c" opacity=".29"/>
      <circle cy="1.6" r="12" fill="#526080" stroke="#122645" strokeWidth="2"/>
      <circle cy="-1" r="11.6" fill={s.side ? 'url(#red)' : 'url(#gold)'} stroke="#142745" strokeWidth="1.6"/>
      <path data-handle="" d={s.side ? 'M-6-4 0 2 6-4' : 'M-6-1H6'} stroke="#372644" strokeLinecap="round" fill="none" strokeWidth="3"/>
      {!playing && (counting.includes(s.id) || bonus === s.id) && <circle cy="-1" r="4" stroke="#182544" strokeWidth="2" fill="white"/>}
    </g>)}
    {finished && awards.map((id, i) => {
      const s = stones.find(stone => stone.id === id)!;
      return <g key={id} transform={`translate(${s.x} ${s.y - 1})`}>
        <g className={styles['award']} style={{ animationDelay: `${i * 95}ms` }}>
          <circle r="9" fill="#102847"/>
          {bonus === id ? <path fill="#ffdf40" d="M0-9 3-3 9-3 5 2 6 8 0 5-6 8-5 2-9-3-3-3Z"/> :
            <text textAnchor="middle" y="4" fill="white" fontSize="12" fontWeight="900">+1</text>}
        </g>
        <circle r="12" className={styles['wave']} fill="none" stroke="white" strokeWidth="3"
          style={{ animationDelay: `${i * 95}ms` }}/>
      </g>;
    })}
    <g data-broom="" visibility="hidden">
      <path d="M0 0 35 28" stroke="#164267" strokeWidth="4"/>
      <rect x="-19" y="-5" width="38" height="9" rx="3" stroke="#164267" strokeWidth="2" fill="#ffc639"/>
    </g>
    <g data-effects=""/>
  </svg>;
});

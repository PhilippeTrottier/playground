import { memo } from 'react';
import css from './styles.module.css';

export const Street = memo(function Street({ day }: { day: number }) {
  return <svg aria-hidden="true" className={css['sky']} viewBox="0 0 1000 300" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="evening" x2="0" y2="1">
        <stop stopColor={['#183769', '#681c58', '#123550', '#184860', '#39255c', '#16284c', '#551e59'][day]} />
        <stop offset=".72" stopColor={['#ee7788', '#ff996f', '#5bc7cd', '#ffb678', '#d5689b', '#4897b6', '#ff8460'][day]} />
      </linearGradient>
      <radialGradient id="halo"><stop stopColor="#fff5af" /><stop offset="1" stopColor="#fbd383" stopOpacity="0" /></radialGradient>
    </defs>
    <path fill="url(#evening)" d="M0 0h1000v300H0z" />
    <circle cx={640-day*39} cy="99" r="112" fill="url(#halo)" />
    <circle cx={640-day*39} cy="99" r="46" fill="#fff2c1" />
    {Array.from({length: 50}, (_,i) => <circle key={i} cx={i*953%1000} cy={i*79%151} r={i%3===1?1.8:.8} fill="#fffacd" />)}
    {[0,1].map(layer => <g key={layer} fill={layer ? '#1c284a' : '#494068'}>
      {Array.from({length: 23}, (_,i) => {
        const h = 85 + (i * 127 + layer * 93 + day * 41) % 99 - 52*layer;
        return <g key={i} transform={`translate(${46*i-15} ${266-h})`}>
          <path d={`M0 0h49v${h}H0zM7 1v-9h21v9zM10 -5v-17h2v17z`} />
          {Array.from({length: 10}, (_,j) => <rect key={j} x={6+j%3*14} y={7+Math.floor(j/3)*16} width={8} height={10} fill={(i+j*5+layer)%4 ? '#ffb775' : '#dc596d'} opacity={(j*3+i)%5*.24} />)}
        </g>;
      })}
    </g>)}
    <path d="M0 1Q500 105 1000 1" fill="none" stroke="#251736" strokeWidth="5" />
    {Array.from({length: 10}, (_,i) => <g transform={`translate(${i*110+5} ${5+205*(i/9)*(1-i/9)})`} key={i}>
      <circle cy="31" r="53" fill="url(#halo)" opacity=".53" />
      <g className={css['lantern']}>
        <path d="M0 0v67" stroke="#ffcd71" strokeWidth="4" />
        <rect x="-12" y="7" width="24" height="47" rx="4" fill="#41203b" />
        <rect x="-19" y="12" width="38" height="37" rx="14" fill={i%2 ? '#ff5350' : '#ffad34'} />
        <ellipse cy="30" rx="11" ry="18" fill={i%2 ? '#ff9666' : '#ffe174'} />
        <path d="M-17 20h34m-37 11h40m-37 10h34" stroke="#852547" opacity=".36" strokeWidth="2" />
      </g>
    </g>)}
  </svg>;
});

export const Guest = memo(function Guest({ face, hurry }: { face: number; hurry: boolean }) {
  const coat = ['#fcaa5c','#eee5d7','#9599cf','#c78362','#fff4ce','#63b6b6'][face];
  const bunny = face===1 || face===5;
  const bear = face===3 || face===4;
  return <svg aria-hidden="true" viewBox="0 0 150 117" className={css['guest']}>
    <g fill={coat} stroke="#372039" strokeWidth="4.5" strokeLinejoin="round">
      {[-1,1].map(x => <g key={x} transform={`translate(75 0) scale(${x} 1)`}>
        {bunny ? <><ellipse cx="29" cy="36" rx="15" ry="34" transform="rotate(12 29 36)" />
          <ellipse cx="29" cy="34" rx="7" ry="22" transform="rotate(12 29 36)" fill="#f89f9b" stroke="none" /></> :
          bear ? <><circle cx="40" cy="43" r="20" /><circle cx="40" cy="43" r="12" fill="#e78179" stroke="none"/></> :
          <><path d="M14 42L47 15Q56 12 53 72Z" /><path d="M29 42L45 28L47 59Z" fill="#ff928a" stroke="none" /></>}
      </g>)}
      <path d="M20 79C19 48 39 34 75 34S131 48 130 79Q128 107 75 108T20 79Z" />
      {face===0 && <path d="M59 38l5 11 2-13m7 0 4 16 4-16m6 2 2 11 5-10" fill="#bc592f" stroke="none" />}
      {face===4 && <path d="M19 81Q73 64 130 81Q128 107 75 107T19 81" stroke="none" fill="#c29667"/>}
      <ellipse cx="75" cy="85" rx="23" ry="16" fill="#fff1d9" stroke="none" />
      {[-1,1].map(x => <g key={x}>
        <ellipse cx={75+38*x} cy="82" rx="9" ry="4" stroke="none" fill="#ed796f" />
        <g className={css['eyes']}>
          {hurry ? <path d={`M${75+30*x} 63l${-11*x} 8`} strokeLinecap="round"/> : <ellipse cx={75+25*x} cy="69" rx="2.8" ry="4.3" fill="#372039" />}
        </g>
        <ellipse cx={75+42*x} cy="107" rx="14" ry="8" />
      </g>)}
      <path d={hurry ? 'M66 90q9-11 18 0' : 'M63 82q6 10 12 0 6 10 12 0'} fill="none" strokeWidth="3.2" strokeLinecap="round"/>
      <path d="M70 76h10l-5 5z" fill="#372039" strokeWidth="2" />
    </g>
  </svg>;
});

export const Bao = memo(function Bao({ food, burnt = false }: { food: number; burnt?: boolean }) {
  const colors = ['#b0ed75','#ffab8b','#c9abff'];
  const path = [
    'M7 49Q8 27 34 13Q50 3 66 13Q93 27 93 49Q91 68 50 68T7 49',
    'M5 49Q5 25 23 25Q28 16 40 18L43 7L56 10L61 18Q73 16 78 25Q96 27 95 49Q94 66 50 66T5 49',
    'M9 53Q16 24 28 22L44 7Q50 1 56 7L72 22Q84 24 91 53Q88 67 50 67T9 53',
  ];
  return <svg aria-hidden="true" viewBox="0 0 100 76" className={css['bao']}>
    <path d={path[food]} fill={burnt ? '#493345' : colors[food]} stroke="#512831" strokeWidth="4" />
    <path d="M12 49Q48 66 88 47Q88 63 50 64T12 49" fill="#85364b" opacity=".25" />
    <path d={['M24 40Q30 28 45 23M76 40Q70 28 55 23','M26 43Q27 29 43 21M74 43Q73 29 57 21M49 39V24','M30 44L43 22M70 44L57 22'][food]} fill="none" stroke="#703040" strokeWidth="4" opacity=".4" strokeLinecap="round" />
    {food===0 && <path d="M49 19Q23 23 23 4Q50 3 49 19Q52 2 78 4Q68 25 49 19" fill="#32824b" stroke="#30502d" strokeWidth="3" />}
    <path d="M17 43Q19 36 24 33" stroke="#fff7ce" strokeWidth="5" strokeLinecap="round" fill="none" />
  </svg>;
});

export const Dip = memo(function Dip({ sauce }: { sauce: number }) {
  return <svg viewBox="0 0 80 63" className={css['dip']} aria-hidden="true">
    <path d="M6 24Q9 58 40 58Q71 58 74 24" fill="#91c8d0" stroke="#412540" strokeWidth="4"/>
    <ellipse cx="40" cy="23" rx="35" ry="17" fill="#fff9df" stroke="#412540" strokeWidth="4"/>
    <ellipse cx="40" cy="24" rx="28" ry="12" fill={['#582436','#e84221','#6caa1b'][sauce]} />
    {sauce===2 ? <path d="M37 9Q74 -4 67 28Z" fill="#caff70" stroke="#3f893b" strokeWidth="3"/> :
      <path d={sauce ? 'M22 23l4-4m9 9 8-4m9-4 4 3' : 'M19 24q8-8 19-6'} fill="none" stroke="#ffcf7a" strokeWidth="4" strokeLinecap="round"/>}
  </svg>;
});

export const Bamboo = memo(function Bamboo() {
  return <svg aria-hidden="true" className={css['bamboo']} viewBox="0 0 224 112">
    <ellipse cx="112" cy="87" rx="109" ry="25" fill="#2a132e" />
    <path d="M6 40V74C6 119 218 119 218 74V40" fill="#ce7539" stroke="#552534" strokeWidth="5" />
    <path d="M9 55C21 93 203 93 215 55M9 70C21 108 203 108 215 70" fill="none" stroke="#974229" strokeWidth="4" />
    <path d="M52 68v29m121-29v29" stroke="#ffbe62" strokeWidth="9"/>
    <ellipse cx="112" cy="40" rx="106" ry="36" fill="#fca74a" stroke="#562532" strokeWidth="5" />
    <ellipse cx="112" cy="40" rx="90" ry="25" fill="#8f3e2c" stroke="#ffde82" strokeWidth="5" />
    <path d="M34 50l61-32M60 59l82-41M102 62l73-37M153 59l40-23M54 25l69 37M86 19l81 37M133 19l59 29" stroke="#e27e37" strokeWidth="4" />
  </svg>;
});

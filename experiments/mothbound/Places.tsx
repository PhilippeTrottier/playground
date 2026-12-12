// The silhouettes use the same dusk palette as the board but change with the journey.
function Waves({ tint, chapter }: { tint: string; chapter: number }) {
  return <g>
    <path d="M0 493Q120 495 240 517T634 503T1100 501T1440 492V840H0Z" fill="#183252"/>
    {Array.from({ length: 46 }, (_,i) => <path key={i} stroke={tint} strokeWidth={2+i%3} opacity=".55"
      d={`M${(i*83)%1460-24} ${524+(i*127)%246}h${10+(i*33)%76}`}/>)}
    {chapter === 3 && [108,1330].map(x => <g key={x} transform={`translate(${x} 448)`}>
      <path d="M-101 60V-26Q-86-133 0-133T101-26V60H55V-26Q47-90 0-90T-55-26V60Z" fill="#182846" stroke={tint} strokeWidth="3"/>
      <path d="M0-90V14M-28-83V-8M28-83V-8" stroke={tint} strokeWidth="2"/>
      <ellipse cy="50" rx="92" ry="19" stroke={tint} fill="none" strokeWidth="4"/>
      <ellipse cy="50" rx="37" ry="7" fill={tint}/>
    </g>)}
    {chapter === 8 && [82,156,1236,1350].map((x,i) => <g key={x} transform={`translate(${x} ${515+i*28}) rotate(${i%2 ? 8:-7})`}>
      <ellipse rx="70" ry="12" fill="#308682"/>
      <path d="M0 0Q-42-3-54-38Q-26-37 0-13Q-23-37 0-68Q25-40 7-15Q34-40 57-33Q48-6 0 0" fill={tint}/>
    </g>)}
  </g>;
}

function Spires({ chapter, tint }: { chapter: number; tint: string }) {
  return <g>
    {Array.from({ length: 14 }, (_,i) => {
      const rise = 125+(i*57+chapter*19)%225;
      return <g key={i} transform={`translate(${i*118-55} 578)`}>
        <path d={`M-122 0 0 ${-rise} 142 0Z`} fill="#253259"/>
        <path d={`M0 ${-rise} 142 0H16L-14 -132Z`} fill="#152c49"/>
        <path d={`M-35 ${-rise*.713} 0 ${-rise} 40 ${-rise*.72} 0 ${-rise*.81} -8 ${-rise*.76} -12 ${-rise*.78}Z`} fill={tint} opacity=".62"/>
      </g>;
    })}
    {chapter===6 && <g fill="none" stroke="#302342" strokeWidth="5">
      <path d="M0 367Q120 481 290 345M0 395Q120 509 290 373M1190 342Q1320 494 1440 357M1190 370Q1320 522 1440 385"/>
      <path d="M0 396Q120 510 290 374M1190 370Q1320 522 1440 385" strokeWidth="18" strokeDasharray="7 5"/>
    </g>}
    {chapter===7 && [0,1440].map(x => <g key={x} transform={`translate(${x} 590) scale(${x ? -1 : 1} 1)`}>
      {[0,1,2,3].map(i => <g key={i} transform={`translate(${i*58} 0) rotate(${13*i-20}) scale(${1.2-i*.14})`}>
        <path d="M-40 0-40-128 0-202 40-128 40 0" fill="#ac5742"/>
        <path d="M0-202 40-128 0-102-40-128Z" fill={tint}/>
        <path d="M0-102 40-128 40 0H0Z" fill="#eb9356"/>
      </g>)}
    </g>)}
  </g>;
}

export function Place({ chapter, tint }: { chapter: number; tint: string }) {
  if ([1,3,8].includes(chapter)) return <Waves chapter={chapter} tint={tint}/>;
  if ([5,6,7].includes(chapter)) return <Spires chapter={chapter} tint={tint}/>;
  if (chapter===0) return null;
  return <g>
    {[0,1440].map(x => <g key={x} transform={`translate(${x} 0) scale(${x ? -1 : 1} 1)`}>
      {chapter===2 && <g fill="#123346">
        <path d="M0 614V0H384Q161 80 80 305Q105 400 7 520Z"/>
        {[0,1,2,3,4].map(i => <g key={i} transform={`translate(${i*76+35} ${145-i*35})`}>
          <ellipse rx="109" ry="78"/><path d="M0 0V152" stroke="#163644" strokeWidth="5"/>
          <path d="M0 160Q-44 142-30 109Q-7 118 0 160Q-4 108 31 86Q37 133 0 160" fill="#23716b"/>
        </g>)}
      </g>}
      {chapter===4 && <g transform="translate(101 350)">
        <path d="M-58 242V-62L0-176 58-62V242Z" fill="#1c2143"/>
        <path d="M-90-40 0-176 90-40Z" fill="#393358"/>
        <circle r="50" fill={tint} stroke="#1c2143" strokeWidth="9"/>
        <path d="M0-30V0L26 7" fill="none" stroke="#293156" strokeWidth="8"/>
        <path d="M-28 93V190M0 93V190M28 93V190" stroke={tint} strokeWidth="10"/>
      </g>}
      {chapter===9 && <g stroke={tint} strokeWidth="2">
        <path d="M9 254 115 332 58 391 198 467 124 212 115 332" fill="none"/>
        {[[9,254],[115,332],[58,391],[198,467],[124,212]].map(([x,y]) => <path key={x} transform={`translate(${x} ${y})`} d="M0-20 5-4 16 0 5 4 0 20-5 4-16 0-5-4Z" fill="#fff2e6"/>)}
      </g>}
      {chapter===10 && [30,105,184].map((lx,i) => <g key={lx} transform={`translate(${lx} ${290+Math.sin(i*4)*105})`}>
        <path d="M0-440V67" stroke="#281d39" strokeWidth="5"/>
        <path d="M0-56 30-25V24L0 48-30 24V-25Z" fill={tint} stroke="#402644" strokeWidth="5"/>
        <path d="M0-56 9-25V24L0 48-9 24V-25Z" fill="#fffeed"/>
        <path d="M-31-26H31M-31 24H31" stroke="#934a48" strokeWidth="6"/>
      </g>)}
      {chapter===11 && <g fill="#142441" transform="translate(94 470)">
        <path d="M0-260V0M0-226Q-64-154-96-31H-10Z" stroke="#142441" strokeWidth="9"/>
        <path d="M9-183 89-35H9Z" fill={tint}/>
        <path d="M-130-15H131L75 38H-84Z"/>
        <path d="M-128 53H35M63 53H132M-200 68H-64M4 68H101" stroke={tint} strokeWidth="4"/>
      </g>}
      {chapter===12 && <g fill="none" stroke={tint} strokeWidth="2" opacity=".7">
        <path d="M0 460 330 0M0 330 520 240M0 0 313 441M0 130 388 320M146 0 51 425"/>
        {[1,1.8,2.65,3.6].map(r => <path key={r} d="M-76-35Q-12-9-12-63Q-3-18 38-54Q10-9 70-14Q21 0 61 26Q12 12 32 49Q-6 23-14 66Q-10 16-72 24Q-31-2-76-35Z" transform={`translate(102 289) scale(${r})`}/>)}
      </g>}
      {chapter===13 && <g fill="none" stroke="#ffe7b1" opacity=".42">
        {Array.from({ length: 9 }, (_,i) => <path key={i} strokeWidth={i%2?2:6}
          d={`M0 ${256+i*24}Q150 ${575-i*42} 472 37`}/>)}
      </g>}
    </g>)}
  </g>;
}

export function Hatchlings() {
  return <svg aria-hidden="true" width="188" viewBox="0 0 250 94">
    <circle cx="125" cy="43" r="42" fill="#ffecae"/>
    {[0,1,2].map(i => <g key={i} transform={`translate(${53+i*73} ${i===1?51:65}) rotate(${(i-1)*16})`}>
      <path d="M-18 27Q-16-15 0-15T18 27" fill="#63bd83"/>
      <path d="M-8-7-16-29M8-7 16-29" stroke="#c7ee99" strokeWidth="4" strokeLinecap="round"/>
      <circle cy="-4" r="19" fill="#bce98b" stroke="#25494b" strokeWidth="2"/>
      <path d="M-8-10V-5M8-10V-5M-4 3Q0 7 4 3" stroke="#253256" strokeLinecap="round" fill="none" strokeWidth="3"/>
      <path d="M-29 6-14 18-7 10 4 19 16 8 30 14Q20 41-16 32Z" fill="#f3aa67" stroke="#482637" strokeWidth="2"/>
    </g>)}
  </svg>;
}

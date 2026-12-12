import { Place } from './Places.tsx';
import { colors, currents, shut } from './core.ts';


const shadow = ['#be4b19', '#166097', '#ab245d'];
const pale = ['#fff5bf', '#d6feff', '#ffe7ee'];
const symbols = ['M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 'M0-11 10 0 0 11-10 0Z', 'M0-10 11 8H-11Z'];

export function Moth({ who }: { who: number }) {
  return <g stroke="#1a1834" strokeWidth="2.6" strokeLinejoin="round">
    {[-1, 1].map(side => <g key={side} transform={`scale(${side} 1)`}>
      <path d="M4 1Q23-10 31 13Q35 25 22 25L17 37Q9 31 4 12Z" fill={shadow[who]}/>
      <path d="M4 5 25 12 18 24 11 17Z" stroke="none" fill={colors[who]}/>
      <path d="M3-7C14-28 35-35 44-28Q46-2 32 8C25 13 10 7 3 2Z" fill={colors[who]}/>
      <path d="M5-5Q21-30 41-28L37-17 22-17Z" stroke="none" fill={pale[who]}/>
      <path d="M7 0 16-2 28 4Q25 11 7 0" stroke="none" fill={shadow[who]}/>
      <path d="M2-8Q3-22 13-28" fill="none" stroke="#fff4b4" strokeWidth="2.5"/>
      <path d={symbols[who]} transform="translate(28 -9) scale(.83)" fill="#332142" stroke={pale[who]} strokeWidth="3"/>
    </g>)}
    <path d="M0-13C11-12 9 14 0 23C-9 14-11-12 0-13" fill="#512d4e"/>
    <path d="M-6 3H6M-5 11H5" stroke={pale[who]}/>
    <circle cy="-9" r="8" fill={pale[who]}/>
  </g>;
}

export function Flower({ who, lit }: { who: number; lit: boolean }) {
  return <g>
    {Array.from({ length: 8 }, (_, i) => <g transform={`rotate(${45 * i})`} key={i}>
      <path d="M0-4Q-17-18 0-36Q17-18 0-4" fill={lit ? pale[who] : colors[who]} stroke="#212037" strokeWidth="2.5"/>
      <path d="M0-9-4-17 0-26 4-17Z" fill={lit ? '#fff' : shadow[who]}/>
    </g>)}
    <circle r="15" fill={lit ? '#205653' : '#231d38'} stroke={pale[who]} strokeWidth="2"/>
    {lit ? <path d="M-8-1-2 6 9-6" stroke="#fff" fill="none" strokeWidth="5"/> : <path d={symbols[who]} fill={pale[who]}/>}
  </g>;
}

export function Stone({ seed }: { seed: number }) {
  return <g transform={`scale(${seed % 2 ? -1 : 1} 1)`}>
    <path d="M-40 32-32-21-11-38 25-31 40 3 35 30 10 40-24 40Z" fill="#0b1528" stroke="#0c1628" strokeWidth="3"/>
    <path d="M-40 23-31-17-8-36 22-31 39 2 30 26-9 32Z" fill="#354565"/>
    <path d="M-40 23-31-17-8-36-16-7-10 32Z" fill="#506787"/>
    <path d="M-16-7 22-31 39 2 16 13Z" fill="#465678"/>
    <path d="M-32-17-8-37 22-31 3-12-16-7Z" fill="#6d82a0"/>
    <path d="M-32-18-6-38 22-31 7-27-6-30Z" fill="#a4b7be"/>
    {seed % 3 !== 0 && <g transform="translate(-16 -22) rotate(12)">
      <path d="M-4 6Q-21 8-21-12Q-4-10-4 6M-3 6Q-9-17 11-22Q15-5-3 6M-2 7Q6-11 28-8Q17 8-2 7" fill="#3f997f"/>
      <path d="M-3 6 11-22Q15-5-3 6M-2 7 28-8Q17 8-2 7" fill="#84d8a4"/>
    </g>}
  </g>;
}

export function Feature({ tile, phase, broken }: { tile: string; phase: number; broken: boolean }) {
  if (tile === 'O') return <g fill="none" stroke="#bc9bff">
    <ellipse ry="26" rx="39" strokeWidth="5" fill="#301b58"/>
    <path d="M-34 0C-21-19 22-20 27-3C33 17-19 19-19 1C-19-9 8-10 9-2Q10 3 0 3" stroke="#f8dfff" strokeWidth="4"/>
    <path d="M-8-35-2-41 5-35-2-29ZM-7 35 0 29 7 35 0 41Z" fill="white"/>
  </g>;
  if (tile === '*') return broken ?
    <path d="M-30 21-24 7-15 22ZM12 26 21 17 29 23Z" fill="#996355"/> :
    <g strokeLinejoin="round" strokeWidth="4">
      <path d="M-36 0-19-30 17-30 36 0 17 30-19 30Z" fill="#a34528" stroke="#ffe3a6"/>
      <path d="M-32 0-17-27H13L-5-8 5-2-13 8-8 28Z" fill="#ffb851"/>
      <path d="M9-30-6-9 6-2-11 8-6 30" stroke="#341e41" fill="none"/>
    </g>;
  if (tile === '+' || tile === '-') {
    const closed = shut(tile, phase);
    return <g stroke="#89ffbb" fill={closed ? '#246659' : 'none'} strokeWidth="4" strokeLinejoin="round">
      <rect x="-35" y="-35" width="70" height="70" rx="12" strokeDasharray={closed ? undefined : '9 7'}/>
      <path d={closed ? 'M-18-24V24M0-24V24M18-24V24' : 'M-18-12-27 0-18 12M18-12 27 0 18 12'} strokeWidth="6"/>
    </g>;
  }
  if (currents.includes(tile)) return <g transform={`rotate(${currents.indexOf(tile) * 90})`}>
    <path d="M-25 9 0-22 25 9M-15 25 0 6 15 25" fill="none" stroke="#beecce" strokeLinecap="round" strokeWidth="9"/>
  </g>;
  return null;
}

export function Scene({ sky, tint, chapter = 0, home = false }: { sky: string; tint: string; chapter?: number; home?: boolean }) {
  return <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 1440 840" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="mb-dusk" x2="0" y2="1">
        <stop stopColor="#0d163b"/><stop offset=".47" stopColor={sky}/><stop offset=".75" stopColor={tint}/><stop offset="1" stopColor={sky}/>
      </linearGradient>
      <radialGradient id="mb-halo"><stop stopColor="#ffedb7" stopOpacity=".65"/><stop offset="1" stopColor={tint} stopOpacity="0"/></radialGradient>
      <g id="mb-fir"><path d="M0-145-19-91-8-95-28-53-13-56-36-9-5-15-3 4H4L6-15 38-9 14-55 28-51 8-94 19-91Z"/></g>
      <g id="mb-sprig">
        <path d="M0 0Q12-140-85-237" stroke="#0c1931" strokeWidth="8" fill="none"/>
        {Array.from({ length: 7 }, (_, i) => <g key={i} transform={`translate(${-1.6*i*i} ${-34-i*29}) rotate(${-i*7}) scale(${1-i*.08})`}>
          <path d="M0 0Q17-72 85-68Q64-8 0 0M0 0Q-66-6-74-62Q-14-66 0 0" fill="#0c1931"/>
          <path d="M0 0Q17-72 85-68Q24-39 0 0M0 0Q-66-6-74-62Q-48-23 0 0" fill="#1c3850"/>
        </g>)}
      </g>
    </defs>
    <path fill="url(#mb-dusk)" d="M0 0H1440V840H0Z"/>
    <g transform="translate(-36 -18)">
    <circle cx="181" cy="175" r="230" fill="url(#mb-halo)"/>
    <g fill="none" stroke="#fff3b6" strokeWidth="1" opacity=".4">
      <circle cx="181" cy="175" r="97"/><circle cx="181" cy="175" r="104"/>
      <path d="M181 0V81M181 269V308"/>
    </g>
    {home ? <circle cx="181" cy="175" r="74" fill="#ffefba"/> : <path d="M207 112A69 69 0 1 0 246 199A57 57 0 1 1 207 112" fill="#ffeec5"/>}
    </g>
    {Array.from({ length: 120 }, (_, i) => <path key={i}
      transform={`translate(${(i*647+78)%1440} ${((i+22)**3*11)%514}) scale(${i % 6 ? .22 : .65})`}
      d="M0-13 2-2 10 0 2 2 0 13-2 2-10 0-2-2Z" fill={i%2 ? '#fff9cd' : tint}/>)}
    <path d="M0 430 155 362 175 369 213 339 440 452 550 368 880 400 1133 338 1161 357 1229 315 1440 403V840H0Z" fill={sky} opacity=".78"/>
    <path d="M0 430Q130 399 222 488T620 431T1011 499Q1200 432 1440 380V840H0Z" fill="#23345c" opacity=".72"/>
    {[0,1].map(row => <g key={row} fill={row ? '#11203b' : '#1b2e50'}>
      {Array.from({ length: 55 }, (_, i) => <use key={i} href="#mb-fir"
        transform={`translate(${i*27} ${556+row*92+Math.sin(i*.21+row*3)*54}) scale(${.22+((i*43+row*5)%23)*.035})`}/>)}
      <path d={row ? 'M0 628Q260 540 490 652T900 618T1440 620V840H0Z' : 'M0 548Q160 637 400 554T865 546T1440 505V840H0Z'}/>
    </g>)}
    <Place chapter={chapter} tint={tint}/>
    {[-1,1].map(sign => <g key={sign} transform={`translate(${sign>0?0:1440} 840) scale(${sign} 1)`}>
      {[0,1,2,3].map(i => <use href="#mb-sprig" key={i} transform={`translate(${42+i*73} 23) rotate(${i*15}) scale(${1.7-i*.28})`}/>)}
      {[0,1,2,3,4].map(i => <g key={i} transform={`translate(${49+i*60} ${-230+(i*53)%166}) rotate(${i*19}) scale(${.86-i*.08})`}>
        <Flower who={(i+chapter+(sign>0?0:1))%3} lit={false}/>
      </g>)}
    </g>)}
  </svg>;
}

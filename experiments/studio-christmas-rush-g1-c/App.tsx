import { useEffect, useRef, useState } from 'react';
import { controller } from './controller.ts';
import type { Hud } from './controller.ts';
import { paintBadge } from './art.ts';
import { perks,scenarios, type Choice } from './core.ts';
import s from './styles.module.css';

type Driver=ReturnType<typeof controller>;
function stamp(seconds:number) {
  return [Math.floor(seconds/60),seconds%60].map(i=>String(i).padStart(2,'0')).join(':');
}
function Bookmark({game,hud}:{game:Driver;hud:Hud}) {
  const [value,setValue]=useState(hud.note);
  const [message,setMessage]=useState('');
  async function open(file:File) {
    setMessage('Unrolling the ribbon…');
    try {await game.open(file);}
    catch {setMessage('Couldn’t open this bookmark. Choose a file from this edition.');}
  }
  return <>
    <h2>Bookmark this moment</h2>
    <p>The ice is paused. Download this run with a note or open a bookmark from this edition in practice.</p>
    <label>Note
      <textarea maxLength={300} rows={3} value={value} onChange={e=>setValue(e.currentTarget.value)} />
    </label>
    <div className={s['row']}>
      <button className={s['primary']} onClick={()=>{game.download(value);setMessage('Download requested.');}}>Download</button>
      <label className={s['file']}>Open bookmark
        <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.currentTarget.files?.[0];
          e.currentTarget.value='';
          if(file)void open(file);
        }} />
      </label>
      <button onClick={()=>game.menu('book')}>Back</button>
    </div>
    <p role="status">{message}</p>
  </>;
}
function Badge({choice}:{choice:Choice}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const c=ref.current?.getContext('2d');
    if(c)paintBadge(c,choice);
  },[choice]);
  return <canvas ref={ref} width={24} height={24} className={s['badge']} aria-hidden="true"/>;
}
function Menu({game,hud}:{game:Driver;hud:Hud}) {
  const {mode,history}=hud;
  const summary=<>
    <p>{hud.kills} clerks cleared · {hud.caught} wrapped · Best bow {hud.best}</p>
    {history.length>0 && <p className={s['build']}>{history.map(p=>perks[p][0]).join(' · ')}</p>}
  </>;
  if(mode==='book')return <Bookmark game={game} hud={hud}/>;
  if(mode==='test')return <>
    <h2>Playtest</h2>
    <p>Choose a paused practice scene. Your main run stays here.</p>
    <div className={s['scenes']}>
      {scenarios.map(([name,desc],i)=>
        <button key={name} onClick={()=>game.preset(i)}><strong>{name}</strong>{desc}</button>)}
    </div>
    <div className={s['row']}>
      {hud.canReturn && <button className={s['primary']} onClick={game.restore}>Return to main run</button>}
      <button onClick={()=>game.menu('test')}>Back</button>
    </div>
  </>;
  if(mode==='choose')return <>
    <h2>{hud.trade?'A parcel with strings attached':'Choose a gift'}</h2>
    <p>{hud.trade?'Choose one offer. Each comes with a cost.':'Level '+hud.level+' · Pick one for this run.'}</p>
    <div className={s['options']}>
      {hud.choices.map((choice,i)=><button key={choice} onClick={()=>game.choose(i)}>
        <span>{i+1}</span><Badge choice={choice}/><strong>{perks[choice][0]}</strong>{perks[choice][1]}
      </button>)}
    </div>
  </>;
  if(mode==='pause')return <>
    <h2>{hud.practice?scenarios[hud.scenario]?.[0]:'Shift paused'}</h2>
    {hud.note && <p className={s['note']}>{hud.note}</p>}
    <p>Steer with WASD or the left stick. Peppermints fly where you face. Cross your ribbon to wrap clerks. Collect bells to level up. Wrap 3 or more at once to heal a heart.</p>
    {summary}
    <div className={s['row']}>
      <button className={s['primary']} onClick={game.play}>Resume</button>
      <button onClick={()=>game.restart(false)}>Restart</button>
      {hud.canReturn && <button onClick={game.restore}>Return to main run</button>}
    </div>
    <small>Seed {hud.seed}</small>
  </>;
  return <>
    <h2>{mode==='won'?'Christmas saved!':'Christmas on hold'}</h2>
    <p>{mode==='won'?'Midnight struck. Scrooge’s clerks are off the clock!':'Scrooge stamped your last heart with '+stamp(hud.seconds)+' to go.'}</p>
    {summary}
    <div className={s['row']}>
      <button className={s['primary']} onClick={()=>game.restart(false)}>Replay seed</button>
      {hud.canReturn?<button onClick={game.restore}>Return to main run</button>:<button onClick={()=>game.restart(true)}>Choose skater</button>}
    </div>
    <small>Seed {hud.seed}</small>
  </>;
}

function Overlay({hud,game,full,expand}:{hud:Hud;game:Driver;full:boolean;expand:()=>void}) {
  const {mode}=hud;
  const live=mode==='ready'||mode==='play';
  return <>
    <div className={s['meter']}>
      <div className={s['lives']} aria-label={hud.hp+' of '+hud.max+' hearts'}>
        {Array.from({length:Math.min(hud.max,9)},(_,i)=><i key={i} data-full={i<hud.hp}/>)}
        {hud.max>9 && <span>{hud.hp}/{hud.max}</span>}
      </div>
      <div className={s['xp']}>
        <span>LV {hud.level}</span>
        <div><i style={{width:Math.min(100,100*hud.xp/hud.next)+'%'}} /></div>
        <span>{hud.xp}/{hud.next}</span>
      </div>
    </div>
    <div className={s['clock']} role="timer" aria-label="Time until midnight">
      {stamp(hud.seconds)}
      {hud.practice && <small>Practice</small>}
    </div>
    <div className={s['tools']}>
      <button onClick={()=>game.menu('test')} aria-pressed={mode==='test'}>Playtest</button>
      <button onClick={()=>game.menu('book')} aria-pressed={mode==='book'}>Bookmark</button>
      <button aria-label={hud.silent?'Enable sound':'Mute sound'} title={hud.silent?'Enable sound':'Mute sound'} onClick={()=>game.mute()}><span className={hud.silent?s['muted']:s['noteIcon']}>♫</span></button>
      <button aria-label={full?'Exit fullscreen':'Fullscreen'} title={full?'Exit fullscreen':'Fullscreen'} onClick={expand}><i className={s['full']}/></button>
      {(mode==='play'||mode==='pause') && <button aria-label={mode==='pause'?'Continue':'Pause'} title="Pause (P)" onClick={game.togglePause}>{mode==='pause'?'▶':'Ⅱ'}</button>}
    </div>
    {mode==='ready' && <div className={s['start']}>
      <button className={s['swap']} onClick={game.swap} title="Switch skater" aria-label="Switch skater">
          {hud.biscuit?'Crumb':'Merry'} ⇄
          <small>{hud.biscuit?'Twin mints':'Long ribbon'}</small>
        </button>
        <div><strong>Survive Scrooge’s rush until midnight!</strong>
        <span>WASD or left stick to skate & aim · Cross your ribbon to wrap clerks</span></div>
      <button className={s['primary']} onClick={game.play}>Skate! <span>▶</span></button>
    </div>}
    {mode==='play' && !hud.gift && hud.seconds>881 && <div className={s['tip']}>
      {hud.seconds>894?'Skate across your red ribbon to tie a bow':hud.seconds>888?'Catch bells to level up · Face a clerk to fire':'Wrap 3 or more at once to heal a heart'}
    </div>}
    {mode==='play' && hud.gift && <div className={s['tip']}>Guarded parcel · Touch to choose a trade</div>}
    {!live && <div className={s['veil']} data-end={mode}><section className={s['paper']} role="dialog" aria-label="On the ice">
      <Menu hud={hud} game={game}/>
    </section></div>}
  </>;
}

export function App() {
  const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
  const [state,setState]=useState<{hud:Hud;game:Driver}>();
  const [full,setFull]=useState(false),[expanded,setExpanded]=useState(false);
  useEffect(()=>{
    const element=canvas.current!;
    const current=controller(element,hud=>setState({hud,game:current}));
    const onChange=()=>setFull(document.fullscreenElement===root.current);
    document.addEventListener('fullscreenchange',onChange);
    return ()=>{current.dispose();document.removeEventListener('fullscreenchange',onChange);};
  },[]);
  function expand() {
    if(expanded)setExpanded(false);
    else if(document.fullscreenElement)void document.exitFullscreen().catch(()=>setFull(false));
    else if(root.current?.requestFullscreen)void root.current.requestFullscreen().catch(()=>setExpanded(true));
    else setExpanded(true);
  }
  return <div className={s['root']} ref={root} data-expanded={expanded}
    onClickCapture={e=>{if(e.target!==canvas.current)state?.game.activate();}}>
    <canvas ref={canvas} aria-label="Snow-covered village ice rink" />
    {state && <Overlay {...state} full={full||expanded} expand={expand}/>}
    <div className={s['narrow']}>Use a desktop keyboard or gamepad and a wider window to skate.</div>
  </div>;
}

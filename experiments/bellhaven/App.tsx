import { useEffect, useRef, useState } from 'react';
import { districts, stops, type Departure } from './core.ts';
import { dispatch } from './dispatch.ts';
import { signs } from './paint.ts';
import css from './styles.module.css';

function DepartureBadge({job}: {job: Departure}) {
  const stop=stops[job.badge]!;
  return <svg viewBox="-24 -24 48 48" role="img" aria-label={stop.name + (job.mail ? ' mail' : '')}>
    <circle r="24" fill={stop.color}/>
    <path d={signs[job.badge]} fill={job.badge===1?'#553216':'#fffced'}/>
    {job.badge===6 && <circle r="5" fill="#ffc54d"/>}
    {job.badge===7 && <circle cy="-12" r="5" fill="none" stroke="#fffced" strokeWidth="4"/>}
    {job.mail && <path d="M0 -23H23V-9H0ZM0 -23L12 -14L23 -23" fill="#ffdc62" stroke="#182e34" strokeWidth="2"/>}
  </svg>;
}

export function App() {
  const [engine] = useState(dispatch);
  const [v,setView]=useState(engine.snapshot);
  const canvas=useRef<HTMLCanvasElement>(null), root=useRef<HTMLDivElement>(null);
  const [wide,setWide]=useState(false);
  const {act,panel,reset}=engine;
  const active=v.status==='running' || v.status==='ready';
  const running=v.status==='running';
  useEffect(()=>engine.connect(canvas.current!,()=>setView(engine.snapshot())),[engine]);
  useEffect(()=>{
    function sync(){setWide(document.fullscreenElement===root.current);}
    function escape(e: KeyboardEvent){ if(e.key==='Escape' && !document.fullscreenElement) setWide(false); }
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',escape);
    return ()=>{ document.removeEventListener('fullscreenchange',sync); document.removeEventListener('keydown',escape); };
  },[]);
  function expand(){
    if(wide) {
      if(document.fullscreenElement) void document.exitFullscreen().catch(()=>setWide(false));
      setWide(false);
    } else {
      setWide(true);
      if(root.current?.requestFullscreen) void root.current.requestFullscreen().catch(()=>setWide(true));
    }
  }
  function target(id: number){
    return id<8 ? 'switch '+id : stops[id-8]!.name;
  }
  const title=v.status==='break'?'District clear':v.status==='won'?'All lines home!':'Out of tickets';
  const goal=v.map.schedule.length;
  return <div ref={root} className={css['root']+' '+(wide?css['wide']:'')}>
    <div className={css['layout']}>
      <div className={css['board']}>
        <canvas ref={canvas} aria-label="Railway. Route trains from the tunnel to the same station symbol."/>
        {active && !v.dialog && v.map.forks.map(f=><button type="button" key={f.id}
          aria-label={'Switch '+f.id+(f.spring?', spring':'')+', to '+target(f.paths[v.right[f.id]?1:0].to)+'. Change to '+target(f.paths[v.right[f.id]?0:1].to)}
          style={{left:f.x/8+'%',top:f.y/8+'%'}}
          className={css['switch']} onClick={()=>act(f.id)}/>)}
        {v.failure && <div className={css['error']}>Railway graphics unavailable. Reload to try again.</div>}
      </div>
      <section className={css['counter']} aria-label="Dispatch desk">
        <div className={css['toolbar']}>
          <button type="button" onClick={engine.mute} aria-pressed={!v.muted}>Sound {v.muted?'off':'on'}</button>
          <button type="button" onClick={expand}>{wide?'Exit view':'Expand'}</button>
          {active && <button type="button" onClick={engine.pause}>{v.dialog?'Back':running?'Pause':'Menu'}</button>}
        </div>
        <div className={css['paper']}>
          <div className={css['caption']}>
            <span>{v.express?'Express':'Local'} · {v.shift+1} / 8</span>
            <span>{v.score.toLocaleString()} pts</span>
          </div>
          <h2 className={active && !v.dialog?css['district']:undefined}>{active?v.name:title}</h2>
          {!active ? <>
            <p role="status">{v.status==='lost'?v.note+' ':''}{v.delivered} delivered · {v.lost} missed · Best streak {v.best}</p>
            {v.status==='break'?<>
              <p><strong>{v.lives} / 6 tickets</strong> · Next stop {districts[v.shift+1]!.name}</p>
              <button className={css['primary']} type="button" onClick={()=>act('local')}>Local · {v.lives===6?'full tickets':'recover 1 ticket'}</button>
              <button type="button" onClick={()=>act('express')}>Express · 3 extra trains, shorter gaps, +50% points</button>
            </>:<>
              <p>Best score · {v.high.toLocaleString()}</p>
              <button className={css['primary']} type="button" onClick={()=>reset(false)}>Replay timetable</button>
              <button type="button" onClick={()=>reset(true)}>New route</button>
            </>}
          </>:v.dialog ? <>
            {v.dialog==='pause' && <>
              <p>Best score · {v.high.toLocaleString()}</p>
              <div className={css['options']}>
                <button type="button" onClick={()=>panel('help')}>How to play</button>
                <button type="button" onClick={()=>panel('confirm')}>Restart</button>
                <button type="button" onClick={()=>panel('clear')}>Clear save</button>
              </div>
            </>}
            {v.dialog==='help' && <p>Tap a switch or press 1–7 before a train’s centre crosses. Gold shows the route. Orange switches flip after use. A miss costs a ticket. Mail refills the slow whistle (W). P pauses.</p>}
            {v.dialog==='confirm' && <>
              <p>End this run and start over?</p>
              <div className={css['options']}>
                <button type="button" onClick={()=>reset(false)}>Replay</button>
                <button type="button" onClick={()=>reset(true)}>New route</button>
              </div>
            </>}
            {v.dialog==='clear' && <>
              <p>Erase progress and your best score?</p>
              <button type="button" onClick={()=>reset(true,true)}>Erase and restart</button>
            </>}
            <button type="button" className={css['primary']} onClick={()=>panel(null)}>{running?'Resume service':'Back to tracks'}</button>
          </>:<>
            <div className={css['stats']}>
              <span aria-label={v.lives+' tickets'} className={css['tickets']}>
                {Array.from({length:6},(_,i)=><i key={i} className={i<v.lives?css['valid']:''}/>)}
              </span>
              <span>Train {Math.max(1,v.next)} / {goal}</span>
            </div>
            <div className={css['queue']}>
              <strong>{running?'Next':'First'}</strong>
              {v.queue.map((job,i)=><DepartureBadge key={i} job={job}/>)}
              {!v.queue.length && <span>Line clear</span>}
              <span className={css['streak']}>{v.streak} streak</span>
            </div>
            <p className={css['message']} role="status">{v.note}</p>
            {running?<button className={css['primary']} type="button" onClick={()=>act('whistle')}>
              {v.slow?'Half speed · '+v.slow+'s':'Slow whistle · '+v.whistles+' left'}
            </button>:<button type="button" className={css['primary']} onClick={()=>act('start')}>Start service</button>}
          </>}
          {v.unsaved && <small>Storage unavailable. Keep this tab open.</small>}
        </div>
      </section>
    </div>
  </div>;
}

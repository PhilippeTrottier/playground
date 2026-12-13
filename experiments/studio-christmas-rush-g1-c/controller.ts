import { finish, FPS, select, start, tick } from './core.ts';
import type { Game } from './core.ts';
import { makePainter } from './paint.ts';
import { addMove, createTape, load, save } from './record.ts';
import { Carillon } from './sound.ts';

type Mode='ready'|'play'|'pause'|'choose'|'won'|'lost'|'test'|'book';
function seedForRun() {
  const value=new URLSearchParams(window.location.search).get('seed');
  return value && /^\d{1,10}$/.test(value) && Number(value)<=0xffffffff
    ? Number(value) : crypto.getRandomValues(new Uint32Array(1))[0]!;
}
function snapshot(g:Game,mode:Mode,silent:boolean,practice:boolean,canReturn:boolean,note:string) {
  return {
    mode, silent, practice, canReturn, note, biscuit:g.biscuit, seed:g.seed, scenario:g.scenario,
    hp:g.hp,max:g.max,seconds:Math.ceil((finish-g.frame)/FPS),
    history:[...g.history],xp:g.xp,next:g.next,level:g.level,kills:g.kills,
    choices:[...g.choices],trade:g.trade,wraps:g.wraps,best:g.best,caught:g.caught,
    gift:!!g.gift
  };
}
export type Hud=ReturnType<typeof snapshot>;
function held(keys:Set<string>,key:string,alternative:string) {
  return Number(keys.has(key)||keys.has(alternative));
}
const movement=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
function stick(v:number) {return Number.isFinite(v)?Math.round(Math.sign(v)*Math.max(0,Math.min(1,(Math.abs(v)-.16)/.84))*1000):0;}

export function controller(canvas:HTMLCanvasElement,display:(hud:Hud)=>void) {
  const painter=makePainter(canvas);
  const music=new Carillon();
  let g=start(seedForRun());
  let tape=createTape(g);
  let mode:Mode='ready',practice=false;
  let backup:{ game:Game; recording:typeof tape; atStart:boolean }|undefined;
  let returnMode:Mode='ready';
  let generation=0;
  const keys=new Set<string>();
  const observer=new ResizeObserver(painter.resize);
  observer.observe(canvas);
  function refresh() {
    display(snapshot(g,mode,music.silent,practice,!!backup,tape.note));
  }
  function change(next:Mode) {
    generation++;
    keys.clear();
    mode=next;
    if(mode!=='play')music.stop();
    refresh();
  }
  function menu(which:'book'|'test') {
    if(mode===which) {change(returnMode);return;}
    if(mode!=='book' && mode!=='test')returnMode=mode==='play'?'pause':mode;
    change(which);
  }
  function currentMode():Mode {
    if(g.status!=='running')return g.status;
    if(g.choices.length)return 'choose';
    return 'pause';
  }
  function play() {
    music.wake();
    if(mode==='ready' || mode==='pause')change('play');
  }
  function togglePause() {
    if(mode==='play')change('pause');
    else if(mode==='test' || mode==='book')change(returnMode);
    else if(mode==='pause' || mode==='ready')play();
  }
  function assign(next:Game,recording:typeof tape,isTest:boolean) {
    g=next;tape=recording;practice=isTest;
    painter.reset();
    change(currentMode());
  }
  function preset(index:number) {
    if(!practice)backup={game:g,recording:tape,atStart:returnMode==='ready'};
    const next=start(g.seed,index,g.biscuit);
    assign(next,createTape(next),true);
  }
  function restore() {
    if(!backup)return;
    const {game,recording,atStart}=backup;
    backup=undefined;
    assign(game,recording,false);
    if(atStart)change('ready');
  }
  function swap() {
    if(mode!=='ready')return;
    g=start(g.seed,0,!g.biscuit);
    tape=createTape(g);
    painter.reset();
    refresh();
  }
  function restart(fresh:boolean) {
    if(fresh) backup=undefined;
    const next=start(fresh?seedForRun():g.seed,fresh?0:g.scenario,g.biscuit);
    assign(next,createTape(next),fresh?false:practice);
    if(fresh)change('ready');else play();
  }
  function choose(index:number) {
    if(mode!=='choose' || !g.choices[index])return;
    tape.moves.push([0,index,0]);
    select(g,index);
    music.play('bell',g);
    change('play');
  }
  async function open(file:File) {
    const token=++generation;
    const restored=await load(file,()=>token!==generation);
    if(generation!==token)return;
    if(!practice)backup={game:g,recording:tape,atStart:returnMode==='ready'};
    assign(restored.game,restored.tape,true);
  }
  function download(text:string) {
    tape.note=text;
    save(tape,text);
  }
  function activate() {
    music.wake();
    music.play('click',g);
  }
  function pointer(event:PointerEvent) {
    if(mode!=='play' && mode!=='ready')return;
    const p=painter.pointer(event.clientX,event.clientY);
    painter.trigger({type:'click',...p});
    activate();
  }
  function keydown(e:KeyboardEvent) {
    if(narrow.matches || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement)return;
    if(movement.includes(e.code) && (mode==='play'||mode==='ready')) {
      e.preventDefault();
      if(mode==='ready')play();
      keys.add(e.code);
    } else if(!e.repeat && (e.code==='Escape'||e.code==='KeyP')) {
      if(e.code==='Escape' && document.fullscreenElement)return;
      togglePause();
    } else if(mode==='choose' && !e.repeat && /^Digit[123]$/.test(e.code)) {
      choose(Number(e.code.slice(-1))-1);
    } else if(!e.repeat && e.code==='Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();togglePause();
    }
  }
  function keyup(e:KeyboardEvent) {keys.delete(e.code);}
  function blur() {
    keys.clear();
    if(mode==='play')change('pause');
    music.stop();
  }
  function hidden() {if(document.hidden)blur();}
  window.addEventListener('keydown',keydown);
  window.addEventListener('keyup',keyup);
  window.addEventListener('blur',blur);
  document.addEventListener('visibilitychange',hidden);
  canvas.addEventListener('pointerdown',pointer);
  const narrow=matchMedia('(max-width:740px), (pointer:coarse) and (hover:none)');
  const onLayout=()=>{if(narrow.matches)blur();};
  narrow.addEventListener('change',onLayout);
  let last=performance.now(),budget=0,raf=0;
  function animate(now:number) {
    const elapsed=Math.min(.1,Math.max(0,(now-last)/1000));
    last=now;
    if(!narrow.matches && (mode==='ready'||mode==='play')) {
      const pad=navigator.getGamepads?.().find(p=>p?.connected);
      let x=held(keys,'KeyD','ArrowRight')-held(keys,'KeyA','ArrowLeft');
      let y=held(keys,'KeyS','ArrowDown')-held(keys,'KeyW','ArrowUp');
      x*=1000;y*=1000;
      if(!x && !y && pad) {
        x=stick(pad.axes[0]??0);y=stick(pad.axes[1]??0);
        if(mode==='ready' && (x||y))play();
      }
      budget+=elapsed*FPS;
      while(mode==='play' && budget>=1) {
        budget--;
        const oldSecond=Math.floor(g.frame/FPS),oldHp=g.hp,oldXp=g.xp,oldGift=!!g.gift;
        addMove(tape,x,y);
        tick(g,x/1000,y/1000);
        if(g.status!=='running' || g.choices.length)change(currentMode());
        else {
          if(oldSecond!==Math.floor(g.frame/FPS) || oldHp!==g.hp || oldXp!==g.xp || oldGift!==!!g.gift)refresh();
          music.score(g);
        }
        for(const cue of g.cues) {
          painter.trigger(cue);
          music.play(cue.type,g);
        }
      }
    }
    if(mode!=='play')budget=0;
    painter.render(g,elapsed,mode==='play',mode==='ready');
    raf=requestAnimationFrame(animate);
  }
  raf=requestAnimationFrame(now=>{refresh();animate(now);});
  return {
    activate,menu,swap,play,togglePause,choose,preset,restart,restore,open,download,
    mute(){music.mute(!music.silent);refresh();},
    dispose() {
      generation++;
      cancelAnimationFrame(raf);
      observer.disconnect();
      narrow.removeEventListener('change',onLayout);
      window.removeEventListener('keydown',keydown);
      window.removeEventListener('keyup',keyup);
      window.removeEventListener('blur',blur);
      document.removeEventListener('visibilitychange',hidden);
      canvas.removeEventListener('pointerdown',pointer);
      music.dispose();
    }
  };
}

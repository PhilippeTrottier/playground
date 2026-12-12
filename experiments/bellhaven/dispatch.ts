import { advance, districts, stops, type Command, type Game } from './core.ts';
import { position, renderer, type Effect } from './paint.ts';
import { fresh, load, move, save } from './session.ts';
import { makeAudio } from './sound.ts';

function lesson(g: Game) {
  if (g.shift === 0) return 'Match symbols. Tap arrows to set gold tracks before the train’s centre crosses.';
  if (g.shift === 1) return 'Watch for close pairs. Envelope trains pay double and refill a whistle.';
  if (g.shift === 2) return 'Orange switches flip themselves after each crossing. You can flip them too.';
  return 'Orange switches flip after crossing. Envelope trains refill a whistle.';
}

type Dialog = 'pause' | 'confirm' | 'clear' | 'help' | null;

export function dispatch() {
  let s = load();
  const sound = makeAudio();
  let effects: Effect[] = [];
  let dialog: Dialog = s.paused ? 'pause' : null;
  let note = '', noteEnd = 0;
  let saveTime = 0, failure = false;
  let invalidate = () => {};
  let redraw = () => {};
  let last = performance.now();
  let prevSlow = 0;

  function snapshot() {
    const g = s.game, map = g.map;
    const slow = Math.max(0,Math.ceil(2*(g.slowUntil-g.time)));
    return {
      map, shift: g.shift, name: districts[g.shift]!.name, express: g.express,
      status:g.status, next:g.next, queue: map.schedule.slice(g.next,g.next+3),
      score:g.score, streak:g.streak, delivered:g.delivered, best:g.best, lost:g.lost,
      high:s.high, lives:g.lives, whistles:g.whistles, slow, muted:s.muted, unsaved:s.unsaved,
      right:g.right.slice(), note: note || lesson(g), dialog, failure,
    };
  }
  function cue(kind: Parameters<typeof sound.play>[0]) {
    if (!s.muted) sound.play(kind);
  }
  function tell(message: string, length = 3) {
    note = message;
    noteEnd = s.game.time+length;
  }
  function flush() {
    save(s);
    saveTime = s.game.time;
    invalidate();
    redraw();
  }

  function tick(delta: number) {
    const g=s.game;
    if (s.paused || g.status!=='running') return;
    s.elapsed += delta;
    const events = advance(g,delta);
    effects = effects.filter(e => (e.age+=delta) < .72);
    let changed = events.length>0;
    if (note && g.time >= noteEnd) { note=''; changed=true; }
    for (const {kind,train,at} of events) {
      cue(kind);
      const job=g.map.schedule[train.id]!;
      if (kind==='miss') tell(stops[job.badge]!.name + ' took a wrong turn at ' + train.to + '. Lost one ticket.',4);
      if (kind==='mail' && !note) tell('Mail delivered! Double points · whistle refilled.');
      if (kind!=='send') {
        effects.push({kind, p:position(g.map,train,at), age:0, badge:job.badge});
      }
    }
    const slow = Math.max(0,Math.ceil(2*(g.slowUntil-g.time)));
    if (slow!==prevSlow) { prevSlow=slow; changed=true; }
    if (g.status!=='running') {
      cue(g.status);
      s.high=Math.max(s.high,g.score);
      flush();
    } else if (g.time-saveTime>=1 || events.length) {
      save(s);
      saveTime=g.time;
      changed=true;
    }
    if (changed) invalidate();
  }

  function reset(reroll: boolean, clear = false) {
    sound.stop();
    s=fresh(reroll ? Math.floor(Math.random()*1e9) : s.game.seed, s.muted, clear ? 0 : s.high);
    dialog=null;
    effects=[];
    note='';
    cue('reset');
    flush();
  }
  function panel(next: Dialog) {
    s.paused=next!==null;
    dialog=next;
    last=performance.now();
    sound.stop();
    if(next===null) {
      if(!s.muted) sound.unlock();
      cue('pause');
    }
    flush();
  }
  function pause() {
    if(dialog) panel(null);
    else if (s.game.status==='running' || s.game.status==='ready') panel('pause');
  }
  function mute() {
    s.muted=!s.muted;
    if (s.muted) sound.stop();
    else { sound.unlock(); cue('turn'); }
    flush();
  }
  function act(cmd: Command) {
    if(dialog) return;
    const g=s.game;
    if(!s.muted) sound.unlock();
    if(!move(s,cmd)){
      tell(cmd==='whistle' ? (g.whistles ? 'The whistle is already slowing traffic.' : 'No whistles. Deliver mail to refill.') :
        'That switch is off this line.');
      cue('block');
    } else if(typeof cmd==='number') {
      const f=g.map.forks.find(f=>f.id===cmd)!;
      effects=effects.filter(e=>e.kind!=='turn' || e.p!==f);
      effects.push({kind:'turn',p:f,age:0});
      cue('turn');
    } else {
      note='';
      if(cmd==='start'){
        effects=[];
        last=performance.now();
        tick(0);
      } else if(cmd==='whistle'){
        tell('Half speed · set your switches.',3);
        cue('whistle');
      } else {
        effects=[];
        cue('reset');
      }
    }
    flush();
  }

  function connect(canvas: HTMLCanvasElement, update: () => void) {
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let draw=renderer(canvas,s.game), map=s.game.map;
    let id=0;
    function frame(now: number) {
      id=0;
      const delta=Math.max(0,Math.min(.2,(now-last)/1000));
      last=now;
      tick(delta);
      if (s.game.status!=='running' && !dialog) effects=effects.filter(e => (e.age+=delta)<.72);
      paint();
    }
    function paint(){
      if (map!==s.game.map) {
        draw=renderer(canvas,s.game);
        map=s.game.map;
      }
      if (!draw) {
        failure=true;
        s.paused=true;
        invalidate();
        return;
      }
      draw(effects,!motion.matches && !dialog);
      if (!id && !dialog && (s.game.status==='running' || effects.length)) id=requestAnimationFrame(frame);
    }
    function suspend(){
      if(!s.paused && s.game.status==='running') panel('pause');
      sound.stop();
    }
    function keys(event: KeyboardEvent) {
      if(event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const k=event.key.toLowerCase();
      if(k==='p') pause();
      else if (dialog || s.game.status!=='running' && s.game.status!=='ready') return;
      else if (k==='w' && s.game.status==='running') act('whistle');
      else if (/^[1-7]$/.test(k)) act(Number(k));
      else return;
      event.preventDefault();
    }
    function restoreCanvas(){
      draw=renderer(canvas,s.game);
      failure=!draw;
      if(!failure && s.game.status==='running') panel('pause');
      invalidate();
      paint();
    }
    invalidate=update;
    redraw=paint;
    paint();
    window.addEventListener('keydown',keys);
    window.addEventListener('pagehide',suspend);
    document.addEventListener('visibilitychange',suspend);
    canvas.addEventListener('contextrestored',restoreCanvas);
    canvas.addEventListener('contextlost',suspend);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('keydown',keys);
      window.removeEventListener('pagehide',suspend);
      document.removeEventListener('visibilitychange',suspend);
      canvas.removeEventListener('contextrestored',restoreCanvas);
      canvas.removeEventListener('contextlost',suspend);
      sound.dispose();
    };
  }
  return {connect, snapshot, panel, pause, act, reset, mute};
}

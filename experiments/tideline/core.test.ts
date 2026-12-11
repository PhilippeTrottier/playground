import { beforeAll, describe, expect, it } from 'vitest';
import { act, boostRecharge, createCourse, createGame, initializePhysics, patrolPositions, Run, snapshot } from './core.ts';
import { pathTo, recover } from './simulate.ts';
import { emptyProgress, readProgress, recordWin } from './progress.ts';
import { audibleEvents, HarborAudio, soundPatterns } from './audio.ts';
beforeAll(initializePhysics);
describe('Tideline recovery through production Rapier physics',() => {
  it('starts, pauses, resumes and repeats without advancing ready or paused time',() => {
    const run=new Run();
    try {
      const ready=snapshot(run.game); run.step({ x:1,z:1 }); expect(snapshot(run.game)).toEqual(ready);
      expect(act(run.game,'start')).toBe(true); expect(act(run.game,'start')).toBe(false);
      for(let i=0;i<30;i++) run.step({ x:1,z:0 }); expect(run.game.x).toBeGreaterThan(1.8);
      act(run.game,'pause'); const paused=snapshot(run.game);
      for(let i=0;i<500;i++) run.step({ x:1,z:0,boost:true }); expect(snapshot(run.game)).toEqual(paused);
      act(run.game,'pause'); run.step(); expect(run.game.time).toBeGreaterThan(paused.time);
      expect(createGame()).toEqual(createGame(run.game.seed));
    } finally { run.dispose(); }
  });
  it('normalizes diagonal input, sanitizes invalid values and moves through intermediate positions',() => {
    const a=new Run(); const b=new Run();
    try {
      act(a.game,'start'); act(b.game,'start');
      const positions:number[]=[];
      for(let i=0;i<30;i++) { a.step({ x:1,z:0 }); b.step({ x:1,z:1 }); positions.push(a.game.x); }
      expect(Math.hypot(b.game.x,b.game.z-8)).toBeCloseTo(a.game.x,3);
      expect(positions.every((x,i) => i===0 || x>positions[i-1]!)).toBe(true);
      expect(Math.max(...positions.slice(1).map((x,i) => x-positions[i]!))).toBeLessThan(.081);
      a.step({ x:NaN,z:Infinity }); expect(Number.isFinite(a.game.x)).toBe(true);
    } finally { a.dispose(); b.dispose(); }
  });
  it('blocks visible containers and boundaries, emits rate-limited contact events',() => {
    const run=new Run();
    try {
      act(run.game,'start');
      for(let i=0;i<300;i++) run.step({ x:1,z:0 });
      expect(run.game.x).toBeGreaterThan(11.2); expect(run.game.x).toBeLessThan(11.6);
      expect(run.game.events.some(e=>e.kind==='bump')).toBe(true); expect(run.game.bumps).toBeLessThan(7);
      const container=new Run();
      try {
        act(container.game,'start');
        for(let i=0;i<50;i++) container.step({ x:-1,z:0 });
        for(let i=0;i<160;i++) container.step({ x:0,z:-1 });
        expect(container.game.x).toBeLessThan(-2.5);
        expect(container.game.z).toBeGreaterThan(2.7); expect(container.game.z).toBeLessThan(3);
        expect(container.game.bumps).toBeGreaterThan(0);
      } finally { container.dispose(); }
    } finally { run.dispose(); }
  });
  it('boosts only while moving, has a finite shield and cannot evade recharge',() => {
    const run=new Run();
    try {
      act(run.game,'start'); run.step({ x:0,z:0,boost:true }); expect(run.game.boost).toBe(0);
      run.step({ x:1,z:0,boost:true }); expect(run.game.boost).toBeCloseTo(.34); expect(run.game.recharge).toBe(boostRecharge);
      for(let i=0;i<30;i++) run.step({ x:1,z:0,boost:true });
      expect(run.game.boost).toBe(0); expect(run.game.recharge).toBeGreaterThan(2);
      expect(run.game.events.filter(e=>e.kind==='boost')).toHaveLength(1);
    } finally { run.dispose(); }
  });
  it('resolves tide and real patrol hull loss and freezes outcomes',() => {
    const idle=new Run(); const exposed=new Run();
    try {
      act(idle.game,'start'); for(let i=0;i<2800;i++) idle.step();
      expect(idle.game.phase).toBe('lost'); expect(idle.game.time).toBeCloseTo(idle.game.course.seconds,1);
      const lost=snapshot(idle.game); idle.step({ x:1,z:0 }); expect(snapshot(idle.game)).toEqual(lost);
      act(exposed.game,'start');
      while(exposed.game.z>4.9) exposed.step({ x:0,z:-1 });
      for(let i=0;i<2500;i++) exposed.step();
      expect(exposed.game.phase).toBe('lost'); expect(exposed.game.hull).toBe(0);
      expect(exposed.game.events.filter(e=>e.kind==='hit')).toHaveLength(3);
      expect(exposed.game.events.at(-1)?.kind).toBe('lost');
    } finally { idle.dispose(); exposed.dispose(); }
  });
  it('extracts required and optional cargo using actual steering and distinct outcomes',() => {
    const short=recover(431,'required'); const full=recover(431,'sweep');
    expect(short.phase).toBe('won'); expect(short.count).toBe(3);
    expect(full.phase).toBe('won'); expect(full.count).toBe(full.cores.length);
    expect(full.time).toBeGreaterThan(short.time+3); expect(full.score).toBeGreaterThan(short.score);
    expect(full.events.at(-1)?.kind).toBe('won'); expect(recover(431,'required')).toEqual(short);
  });
});
describe('Contract progression and evaluated map variation',() => {
  it('keeps all cargo bays reachable and clear across reserved layouts and variants',() => {
    for(let seed=9100;seed<9132;seed++) for(let stage=0;stage<6;stage++) {
      const course=createCourse(seed,stage);
      expect(course.cores).toHaveLength(7);
      for(const core of course.cores) {
        expect(pathTo({ x:0,z:8 },core,course).length,`stage ${stage} seed ${seed}`).toBeGreaterThan(0);
        expect(course.obstacles.some(b=>Math.abs(core.x-b.x)<b.width/2+.43 && Math.abs(core.z-b.z)<b.depth/2+.43)).toBe(false);
      }
    }
  });
  it('changes route topology beyond patrol phases and develops quotas, speed and density',() => {
    const a=Array.from({ length:6 },(_,stage)=>createCourse(431,stage));
    expect(new Set(a.map(c=>JSON.stringify(c.obstacles)))).toHaveProperty('size',6);
    expect(new Set(Array.from({ length:20 },(_,i)=>JSON.stringify(createCourse(9100+i,3).obstacles))).size).toBeGreaterThan(10);
    expect(a.map(c=>c.quota)).toEqual([3,3,4,4,5,5]);
    expect(a.map(c=>c.patrols.length)).toEqual([3,4,4,5,5,6]);
    expect(a[5]!.seconds).toBeLessThan(a[0]!.seconds);
    expect(a[5]!.patrols[0]!.speed).toBeGreaterThan(a[0]!.patrols[0]!.speed*1.8);
    expect(patrolPositions(12,a[0]!)).toEqual(patrolPositions(12,createCourse(431)));
    expect(createCourse(NaN,Infinity)).toEqual(createCourse());
  });
  it('preserves introductory reachability on fresh seeds, while advanced no-shield routes can fail',() => {
    const easy=Array.from({ length:12 },(_,i)=>recover(9200+i,'required',0));
    const skilled=Array.from({ length:12 },(_,i)=>recover(9200+i,'required',5));
    const unshielded=Array.from({ length:12 },(_,i)=>recover(9200+i,'unshielded',5));
    expect(easy.filter(g=>g.phase==='won')).toHaveLength(12);
    expect(skilled.filter(g=>g.phase==='won').length).toBeGreaterThanOrEqual(6);
    expect(unshielded.filter(g=>g.phase==='lost').length).toBeGreaterThan(0);
    expect(skilled.reduce((sum,g)=>sum+g.score,0)).toBeGreaterThan(unshielded.reduce((sum,g)=>sum+g.score,0));
  });
  it('unlocks after extraction, keeps stronger records and rejects corrupt local saves',() => {
    const first=recordWin(emptyProgress(),0,{ score:1200,cargo:3,hull:3,time:12 });
    expect(first.unlocked).toBe(1); expect(readProgress(JSON.stringify(first))).toEqual(first);
    const worse=recordWin(first,0,{ score:900,cargo:3,hull:1,time:20 }); expect(worse.records[0]?.score).toBe(1200);
    expect(recordWin(first,5,{ score:1000,cargo:5,hull:1,time:25 }).unlocked).toBe(5);
    for(const raw of ['bad','{}','{"version":1,"unlocked":99,"records":[]}']) expect(readProgress(raw)).toEqual(emptyProgress());
  });
  it('connects the engine to actual movement and has a sound vocabulary for every core action/outcome',() => {
    const audio=new HarborAudio(); const game=createGame();
    act(game,'start'); audio.update(game); expect(audio.signals.engine).toBe(0);
    game.x=.05; game.previousX=0; audio.update(game); expect(audio.signals.engine).toBeGreaterThan(.5);
    game.events=audibleEvents.map((kind,i)=>({ kind,serial:i+10 })); audio.update(game);
    for(const kind of audibleEvents) { expect(soundPatterns[kind]?.length).toBeGreaterThan(0); expect(audio.signals.events[kind]).toBeGreaterThan(0); }
    const before={ ...audio.signals.events }; audio.update(game); expect(audio.signals.events).toEqual(before);
    audio.mute(true); expect(audio.signals.muted).toBe(true);
    audio.silence(); expect(audio.signals.engine).toBe(0); audio.dispose();
  });
});

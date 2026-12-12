import { describe, expect, it } from 'vitest';
import { advance, command, create, districts, layout, onTrack, type Game } from './core.ts';
import { decode, fresh, move, serialize, type Session } from './session.ts';

function dispatchOne(s: Session) {
  const g=s.game;
  if (g.status==='ready') move(s,'start');
  const signals=advance(g,.5);
  s.elapsed+=.5;
  // Use the closest visible arrival at each switch. Never inspect future departures.
  const seen=new Set<number>();
  for(const train of [...g.trains].sort((a,b)=>a.end-b.end)){
    const f=g.map.forks.find(f=>f.id===train.to);
    if(!f || seen.has(f.id)) continue;
    seen.add(f.id);
    const target=g.map.schedule[train.id]!.badge;
    if(!g.map.routes[target]!.includes(f.paths[g.right[f.id]?1:0].to)){
      move(s,f.id);
      break;
    }
  }
  return signals;
}

function run(s: Session, status: Game['status']) {
  for(let n=0;n<400 && s.game.status!==status;n++) dispatchOne(s);
  expect(s.game.status).toBe(status);
}

describe('Bellhaven dispatch',()=>{
  it('uses unique reachable stations and physically separated departures across 80 timetables',()=>{
    for(let seed=1;seed<=10;seed++) for(let i=0;i<districts.length;i++){
      const map=layout(seed,i,true);
      const ids=map.stations.map(st=>st.badge);
      expect(new Set(ids).size).toBe(ids.length);
      expect(map.forks.filter(f=>f.spring)).toHaveLength(districts[i]!.springs);
      for(const {badge} of map.stations){
        const route=map.routes[badge]!;
        let at=map.entry;
        for(const step of route.slice(1)){
          const f=map.forks.find(f=>f.id===at.to)!;
          at=f.paths.find(p=>p.to===step)!;
          expect(onTrack(at,0)).toMatchObject({x:f.x,y:f.y});
          expect(at.length).toBeGreaterThan(105);
        }
        expect(at.to).toBe(8+badge);
      }
      for(let j=1;j<map.schedule.length;j++){
        const current=map.schedule[j]!;
        expect(ids).toContain(current.badge);
        expect((current.time-map.schedule[j-1]!.time)*map.speed).toBeGreaterThan(115);
      }
    }
  });
  it('locks a turn at the crossing, then keeps its path when the switch changes',()=>{
    const g=create(33);
    const badge=g.map.schedule[0]!.badge;
    command(g,'start');
    const first=advance(g,0)[0]!.train;
    advance(g,first.end-.01);
    if(g.map.routes[badge]!.includes(3)) command(g,1);
    expect(advance(g,.02)[0]!.kind).toBe('pass');
    command(g,1);
    expect(g.trains[0]!.to).toBe(g.map.routes[badge]![1]);
    expect(command(g,7)).toBe(false);
  });
  it('loses on six misses, stops further departures and permits a clean replay',()=>{
    const g=create(38);
    command(g,'start');
    const events=advance(g,600);
    expect(events.filter(e=>e.kind==='miss')).toHaveLength(6);
    expect(g.status).toBe('lost');
    expect(command(g,1)).toBe(false);
    expect(advance(g,600)).toEqual([]);
    const retry=create(38);
    expect(retry.map.schedule).toEqual(g.map.schedule);
    expect(retry.score).toBe(0);
    expect(retry.lives).toBe(6);
  });
  it('slows for exactly six wall seconds, rejects overlap and cannot spend a third whistle',()=>{
    const g=create(17);
    command(g,'start');
    command(g,'whistle');
    advance(g,4);
    expect(g.time).toBe(2);
    expect(command(g,'whistle')).toBe(false);
    advance(g,3);
    expect(g.time).toBe(4);
    expect(command(g,'whistle')).toBe(true);
    advance(g,6);
    expect(command(g,'whistle')).toBe(false);
    expect(g.whistles).toBe(0);
  });
  it('resumes a live express run from accepted inputs and preserves a spring crossing and mail refill',()=>{
    const s=fresh(1,true,5432);
    run(s,'break');
    move(s,'express');
    move(s,'start');
    move(s,'whistle');
    for(let i=0;i<10;i++) dispatchOne(s);
    const resumed=decode(serialize(s))!;
    expect(resumed.paused).toBe(true);
    expect(resumed.game).toEqual(s.game);
    resumed.paused=false;
    run(resumed,'break');
    expect(resumed.game.whistles).toBe(2);
    move(resumed,'local');
    const g=resumed.game;
    const id=g.map.forks.find(f=>f.spring)!.id;
    for(let i=0;i<180;i++){
      const prior=g.right[id];
      const events=dispatchOne(resumed);
      if(events.some(e=>e.kind==='spring')){
        expect(g.right[id]).toBe(!prior);
        return;
      }
    }
    throw Error('No spring event');
  });
  it('finishes all eight districts on both services and rewards the busier timetable',()=>{
    const scores=[];
    for (const choice of ['local','express'] as const) {
      const s=fresh(10);
      for(let i=0;i<8;i++){
        if(i) expect(move(s,choice)).toBe(true);
        run(s,i===7?'won':'break');
      }
      expect(s.game.delivered).toBe(choice==='local'?138:159);
      expect(s.game.lost).toBe(0);
      expect(decode(serialize(s))?.game.status).toBe('won');
      scores.push(s.game.score);
    }
    expect(scores[1]).toBeGreaterThan(scores[0]!);
  });
  it('rejects malformed saves and impossible commands',()=>{
    const s=fresh(42);
    expect(decode('{')).toBeUndefined();
    s.log.push([0,'express']);
    expect(decode(serialize(s))).toBeUndefined();
    s.log=[[1000,1]];
    expect(decode(serialize(s))).toBeUndefined();
  });
});

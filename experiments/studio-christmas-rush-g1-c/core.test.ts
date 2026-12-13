import { describe, expect, it } from 'vitest';
import { finish, select, start, tick } from './core.ts';
import { addMove, createTape, load } from './record.ts';

describe('the ice rink',()=>{
  it('keeps analog speed and shoots where the skater last faced',()=>{
    const full=start(10),half=start(10);
    tick(full,-1,0);
    tick(half,-.5,0);
    expect(full.x).toBeCloseTo(half.x*2);
    half.cooldown=0;
    tick(half,0,0);
    expect(half.mints.at(-1)?.dx).toBeLessThan(0);
    expect(start(10,0,true).length).toBeLessThan(full.length);
    expect(start(10,0,true).shots).toBe(2);
  });
  it('snaps a ribbon closed, catches only the enclosed crowd and heals a triple',()=>{
    const g=start(123);
    g.hp=2;
    g.cooldown=200;
    Object.assign(g.foes[1]!,{x:-12,y:-36});
    Object.assign(g.foes[2]!,{x:32,y:-21});
    for(let i=0;i<28;i++)tick(g,1,0);
    expect(g.wraps).toBe(1);
    expect(g.best).toBe(3);
    expect(g.foes).toHaveLength(4);
    expect(g.hp).toBe(3);
    expect(g.invincible).toBeGreaterThan(0);
    expect(g.trail.length).toBeLessThan(8);
  });
  it('does not award a loop for a retreat down a straight trail',()=>{
    const g=start(0);
    g.trail=[];
    for(let i=0;i<120;i++)tick(g,i<60?-1:1,0);
    expect(g.wraps).toBe(0);
  });
  it('pauses for three real offers, and rejects an invalid selection',()=>{
    const g=start(88);
    g.xp=g.next-1;
    g.bells.push({x:1,y:0});
    tick(g,0,0);
    expect(g.cues.map(e=>e.type)).toContain('level');
    expect(new Set(g.choices).size).toBe(3);
    select(g,-1);
    tick(g,1,1);
    expect(g.frame).toBe(1);
    const chosen=g.choices[2];
    select(g,2);
    expect(g.history).toEqual([chosen]);
    expect(g.choices).toHaveLength(0);
    tick(g,0,1);
    expect(g.frame).toBe(2);
  });
  it('gives guarded parcels binding trade-offs',()=>{
    const g=start(84,1);
    tick(g,0,0);
    expect(g.foes.filter(f=>f.post)).toHaveLength(3);
    Object.assign(g,g.gift!);
    tick(g,0,0);
    expect(g.trade).toBe(true);
    expect(g.gift).toBeNull();
    expect(new Set(g.choices).size).toBe(3);
    expect(g.choices.every(c=>['bonus','levy','coal','leave','sprint','overtime','mail'].includes(c))).toBe(true);
  });
  it('lets managers shove and speed up nearby clerks',()=>{
    const g=start(9);
    g.foes=g.foes.slice(0,2);
    const [chief,clerk]=g.foes;
    Object.assign(chief!,{kind:'chief',x:100,y:14,id:1});
    Object.assign(clerk!,{x:95,y:14});
    g.frame=160;
    tick(g,0,0);
    expect(clerk!.boost).toBeGreaterThan(50);
    expect(chief!.x-clerk!.x).toBeGreaterThan(10);
  });
  it('marks a danger zone before a stamp and gives time to skate out',()=>{
    const held=start(6),moving=start(6);
    for(const g of [held,moving]) {
      g.foes=[];g.spawn=500;g.auditIn=121;
      tick(g,0,0);
      expect(g.audit).toHaveLength(2);
      for(let i=0;i<120;i++)tick(g,g===held?0:-1,0);
      expect(g.audit).toHaveLength(0);
    }
    expect(held.hp).toBe(4);
    expect(moving.hp).toBe(5);
  });
  it('ends on final contact and clears survivors at 15 active minutes',()=>{
    const g=start(11);
    g.hp=1;g.cooldown=20;
    Object.assign(g.foes[0]!,{x:0,y:0});
    tick(g,0,0);
    expect(g.status).toBe('lost');
    tick(g,1,0);
    expect(g.frame).toBe(1);
    const last=start(11,3);
    last.frame=finish-2;
    tick(last,0,0);
    expect(last.status).toBe('running');
    tick(last,0,0);
    expect(last.status).toBe('won');
    expect(last.foes).toEqual([]);
    expect(last.cues[0]?.type).toBe('victory');
  });
});
describe('bookmarks',()=>{
  const file=(data:unknown)=>new File([JSON.stringify(data)],'run.json');
  it('replays a seed, movement and an upgrade exactly',async()=>{
    const g=start(123,0,true),tape=createTape(g);
    for(let n=0;n<460;n++) {
      if(g.choices.length) {
        tape.moves.push([0,0,0]);
        select(g,0);
      }
      const x=n<46?1:0;
      addMove(tape,x*1000,0);
      tick(g,x,0);
    }
    tape.note='Look here';
    const restored=await load(file(tape),()=>false);
    expect(restored.game).toEqual(g);
    expect(restored.tape).toEqual(tape);
  });
  it('rejects excessive inputs and a choice that never appeared',async()=>{
    const tape=createTape(start(7));
    for(const move of [[finish+1,0,0],[0,1,0],[6,1.5,0]]) {
      await expect(load(file({...tape,moves:[move]}),()=>false)).rejects.toThrow();
    }
  });
});

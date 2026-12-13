import {finish,scenarios,select,start,tick} from './core.ts';
import type { Game } from './core.ts';

type Run=[number,number,number];
export type Tape={format:string; seed:number; biscuit:boolean; scenario:number; note:string; moves:Run[]};
const format='ribbon-ice-1';
export function createTape(g:Game):Tape {
  return {format,seed:g.seed,biscuit:g.biscuit,scenario:g.scenario,note:'',moves:[]};
}
export function addMove(tape:Tape,x:number,y:number) {
  const prev=tape.moves.at(-1);
  if(prev && prev[0]>0 && prev[1]===x && prev[2]===y)prev[0]++;
  else tape.moves.push([1,x,y]);
}
export function save(tape:Tape,note:string) {
  const file=new Blob([JSON.stringify({...tape,note:note.slice(0,300)})],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download='ribbon-'+tape.seed+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function fail():never {throw new Error('Use an unedited ribbon bookmark from this edition.');}
export async function load(file:File,stale:()=>boolean) {
  if(file.size>1500000)fail();
  const data:unknown=JSON.parse(await file.text());
  if(!data || typeof data!=='object')fail();
  const {format:version,seed,biscuit,scenario,note,moves}=data as Partial<Tape>;
  if(version!==format || typeof biscuit!=='boolean' || typeof seed!=='number' || !Number.isInteger(seed) || seed<0 || seed>0xffffffff ||
    typeof scenario!=='number' || !Number.isInteger(scenario) || !scenarios[scenario] ||
    typeof note!=='string' || note.length>300 || !Array.isArray(moves) || moves.length>finish+100)fail();
  const game=start(seed,scenario,biscuit);
  const tape=createTape(game);
  tape.note=note;
  let count=0;
  for(const move of moves) {
    if(!Array.isArray(move) || move.length!==3 || !move.every(Number.isInteger))fail();
    const [n,x,y]=move;
    if(n===0) {
      if(!game.choices[x] || y!==0)fail();
      select(game,x);
    } else {
      if(n<1 || count+n>finish || Math.abs(x)>1000 || Math.abs(y)>1000)fail();
      for(let i=0;i<n;i++) {
        if(game.status!=='running' || game.choices.length)fail();
        tick(game,x/1000,y/1000);
        if(++count%600===0) {
          await new Promise<void>(resolve=>window.setTimeout(resolve,0));
          if(stale())fail();
        }
      }
    }
    tape.moves.push(move);
  }
  return {game,tape};
}

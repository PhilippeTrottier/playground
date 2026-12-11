// Focused production-browser review. Run after npm run check.
import { chromium } from 'playwright';
import type { Browser, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';
import { createCourse } from './course.ts';
import { plannedRoute } from './simulate.ts';
import { emptyProgress } from './progress.ts';
import { storageKey } from '../../src/shared/storage.ts';
function check(value:unknown,message:string):asserts value { if(!value) throw new Error(message); }
async function read(page:Page) { return JSON.parse((await page.locator('[data-snapshot]').getAttribute('data-snapshot'))!) as { x:number;z:number;time:number;count:number;hull:number;phase:string;seed:number;stage:number;boost:number;recharge:number;events:{kind:string}[] }; }
async function sound(page:Page) { return JSON.parse((await page.locator('[data-audio]').getAttribute('data-audio'))!) as {active:boolean;muted:boolean;engine:number;events:Record<string,number>}; }
async function bounds(page:Page,label:string) {
  const result=await page.locator('[data-phase]').evaluate((root,label) => {
    const outside=[...root.querySelectorAll('button,[role="status"],h2,[aria-label="Recovery status"]')].flatMap(node => {
      const r=node.getBoundingClientRect(); return r.width && (r.bottom>innerHeight+1 || r.top<0 || r.right>innerWidth+1 || r.left<0) ? [{text:node.textContent,bottom:r.bottom}] : [];
    });
    return {label,rootBottom:root.getBoundingClientRect().bottom,viewport:[innerWidth,innerHeight],outside,overflow:document.documentElement.scrollWidth>innerWidth+1};
  },label); console.log('Bounds',JSON.stringify(result));
  check(!result.outside.length && !result.overflow && result.rootBottom<=result.viewport[1]!+1,`${label}: controls outside viewport`);
}
async function start(page:Page) { await page.getByRole('button',{name:'Begin recovery',exact:true}).click(); await page.waitForFunction(() => document.querySelector('[data-phase]')?.getAttribute('data-phase')==='playing'); }
async function rms(page:Page) {
  return page.evaluate(async () => {
    const state=window as Window & {harborAnalyser?:AnalyserNode};
    const analyser=state.harborAnalyser; if(!analyser) return -1;
    const values=new Float32Array(analyser.fftSize); let peak=0;
    for(let i=0;i<12;i++) { await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve())); analyser.getFloatTimeDomainData(values); peak=Math.max(peak,Math.sqrt(values.reduce((s,v)=>s+v*v,0)/values.length)); }
    return peak;
  });
}
async function pilot(page:Page) {
  const state=await read(page); const course=createCourse(state.seed,state.stage); const path=plannedRoute(course);
  // A string keeps tsx's function-name helper out of Playwright's isolated page realm.
  await page.evaluate(`(() => {
    const path=${JSON.stringify(path)};const course=${JSON.stringify(course)};
    let index=0;let last=0;let held=new Set();
    function send(next) {
      for(const key of held) if(!next.has(key)) window.dispatchEvent(new KeyboardEvent('keyup',{key,bubbles:true}));
      for(const key of next) if(!held.has(key)) window.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
      held=next;
    }
    function frame(now) {
      const root=document.querySelector('[data-snapshot]');
      const g=JSON.parse(root.getAttribute('data-snapshot'));
      if(g.phase!=='playing') { send(new Set());return; }
      if(now-last>60) {
        last=now;
        while(index<path.length && Math.hypot(g.x-path[index].x,g.z-path[index].z)<.48) index++;
        const target=path[index];const next=new Set();
        if(target) {
          const dx=target.x-g.x;const dz=target.z-g.z;
          if(Math.abs(dx)>.2) next.add(dx>0?'ArrowRight':'ArrowLeft');
          if(Math.abs(dz)>.2) next.add(dz>0?'ArrowDown':'ArrowUp');
          const patrols=course.patrols.map(p=> {
            const t=(g.time+.15)*p.speed+p.phase;
            return {x:p.x+(p.axis==='x'?Math.sin(t)*p.span:p.axis==='orbit'?Math.cos(t)*p.span:0),z:p.z+(p.axis==='z'?Math.sin(t)*p.span:p.axis==='orbit'?Math.sin(t)*p.span*1.45:0)};
          });
          if(g.recharge<=0 && patrols.some(p=>Math.hypot(p.x-g.x,p.z-g.z)<2.1)) window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
        }
        send(next);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })()`);
}

const output='.visual-checks/tideline';
let browser:Browser|undefined;let server:PreviewServer|undefined;const errors:string[]=[];
try {
  server=await preview({configFile:false,root:process.cwd(),base:'/',logLevel:'silent',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:0,open:false}});
  const address=server.httpServer.address();check(address && typeof address!=='string','No owned preview port');
  const url=`http://127.0.0.1:${address.port}/experiments/tideline/`;
  browser=await chromium.launch({headless:true});
  for(const size of [{name:'desktop',width:1366,height:768,touch:false},{name:'phone',width:390,height:844,touch:true},{name:'small-phone',width:360,height:740,touch:true}]) {
    const context=await browser.newContext({viewport:{width:size.width,height:size.height},deviceScaleFactor:1,isMobile:size.touch,hasTouch:size.touch,reducedMotion:size.touch?'reduce':'no-preference'});
    try {
      await context.addInitScript(() => {
        const state=window as Window & {harborAnalyser?:AnalyserNode;harborClears?:number[]};
        state.harborClears=[];
        const connect=Object.getOwnPropertyDescriptor(AudioNode.prototype,'connect')!.value as (this:AudioNode,destination:AudioNode)=>AudioNode;
        AudioNode.prototype.connect=function(this:AudioNode,destination:AudioNode) {
          if(destination instanceof AudioDestinationNode) {
            const analyser=this.context.createAnalyser(); analyser.fftSize=1024;state.harborAnalyser=analyser;
            connect.call(this,analyser);connect.call(analyser,destination);return destination;
          }
          return connect.call(this,destination);
        } as AudioNode['connect'];
        const clear=Object.getOwnPropertyDescriptor(WebGL2RenderingContext.prototype,'clear')!.value as WebGL2RenderingContext['clear'];
        WebGL2RenderingContext.prototype.clear=function(mask:number) {state.harborClears!.push(performance.now());if(state.harborClears!.length>1000)state.harborClears!.shift();clear.call(this,mask);};
      });
      const page=await context.newPage();page.setDefaultTimeout(15000);
      page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      await page.goto(url,{waitUntil:'networkidle'});await page.getByRole('button',{name:'Begin recovery',exact:true}).waitFor();
      await page.waitForFunction(()=>Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame'))>0);
      await bounds(page,`${size.name} ready`);await page.screenshot({path:`${output}/${size.name}-ready.png`});
      await start(page);
      const before=await read(page);
      if(size.touch) {
        const rect=await page.getByRole('button',{name:'Move north',exact:true}).boundingBox();check(rect,'Missing touch controls');
        await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.waitForTimeout(400);await page.mouse.up();
        check((await read(page)).z<before.z-1,'Held touch input did not steer');
      } else {
        const pictures:Buffer[]=[await page.locator('canvas').screenshot()];
        await page.keyboard.down('ArrowLeft');
        const samples=await page.evaluate(async()=> {
          const positions:{x:number;z:number}[]=[];
          for(let i=0;i<5;i++) {const until=performance.now()+80;while(performance.now()<until)await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));positions.push(JSON.parse(document.querySelector('[data-rover]')!.getAttribute('data-rover')!) as {x:number;z:number});}
          return positions;
        });
        await page.keyboard.up('ArrowLeft');pictures.push(await page.locator('canvas').screenshot());
        console.log('Intermediate poses',JSON.stringify(samples));
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowUp');await page.keyboard.press('Space');await page.waitForTimeout(80);
        check((await read(page)).recharge>2,'Boost did not reach production rules');
        const activeAudio=await sound(page);const audible=await rms(page);
        check(activeAudio.active && activeAudio.events['boost']===1 && activeAudio.engine>0,'Engine/boost sound signals missing');
        check(audible>.001,'Activated driving audio generated no measurable waveform');
        await page.keyboard.up('ArrowUp');await page.keyboard.up('ArrowLeft');
        check(samples.every((p,i)=>i===0 || p.x<samples[i-1]!.x),'Rendered rover did not move through intermediate positions');
        check(pictures.every((p,i)=>i===0 || !p.equals(pictures[i-1]!)),'Moving canvas pixels stayed unchanged');
        await page.screenshot({path:`${output}/intermediate-driving.png`});
        console.log('Movement/audio',JSON.stringify({samples,rms:audible,signals:activeAudio}));
      }
      await page.getByRole('button',{name:'Pause recovery',exact:true}).click();await page.getByRole('heading',{name:'Paused',exact:true}).waitFor();await bounds(page,`${size.name} paused`);
      await page.waitForTimeout(300);const paused=await read(page);const frozen=await page.locator('canvas').screenshot();await page.waitForTimeout(180);
      check((await read(page)).time===paused.time && frozen.equals(await page.locator('canvas').screenshot()),'Pause changed physics or pixels');
      check((await sound(page)).engine===0,'Paused engine stayed active');
      if(!size.touch) check(await rms(page)<.0005,'Paused sound did not settle to silence');
      await page.getByRole('button',{name:'Restart contract',exact:true}).click();await start(page);await bounds(page,`${size.name} playing`);
      await page.screenshot({path:output+'/'+size.name+'-playing.png'});
      if(!size.touch) {
        await page.waitForFunction(()=>Number(document.querySelector('[data-render-frame]')?.getAttribute('data-render-frame'))>=130);
        await pilot(page);
        const metrics=await page.evaluate(async()=> {
          const start=performance.now();const poses:string[]=[];
          for(let i=0;i<100;i++) {await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));poses.push(document.querySelector('[data-rover]')!.getAttribute('data-rover')!);}
          const canvas=document.querySelector('canvas')!;const gl=canvas.getContext('webgl2')!;const ext=gl.getExtension('WEBGL_debug_renderer_info');
          const times=((window as Window & {harborClears?:number[]}).harborClears??[]).filter(t=>t>=start);
          const intervals=times.slice(1).map((t,i)=>t-times[i]!).sort((a,b)=>a-b);
          return {gpu:String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)),viewport:[innerWidth,innerHeight],devicePixelRatio,buffer:[canvas.width,canvas.height],sampleMs:performance.now()-start,
            renderedFrames:times.length,uniqueRoverPoses:new Set(poses).size,medianMs:intervals[Math.floor(intervals.length*.5)],p95Ms:intervals[Math.floor(intervals.length*.95)],maxMs:intervals.at(-1),
            over25ms:intervals.filter(t=>t>25).length,estimatedMissed60Hz:intervals.reduce((sum,t)=>sum+Math.max(0,Math.round(t/(1000/60))-1),0)};
        });
        check(metrics.renderedFrames>20 && metrics.uniqueRoverPoses>15,'Incomplete rendered motion sample');console.log('Animation',JSON.stringify(metrics));
        await page.getByRole('heading',{name:'Extracted',exact:true}).waitFor({timeout:60000});
        console.log('DOM extraction',JSON.stringify(await read(page)),JSON.stringify(await sound(page)));
        check((await sound(page)).events['core']===3 && (await sound(page)).events['won']===1,'Pickup/extraction audio event sequence missing');
        await bounds(page,'desktop won');await page.screenshot({path:`${output}/desktop-won.png`});
        await page.setViewportSize({width:390,height:844});await bounds(page,'phone won');await page.screenshot({path:`${output}/phone-won.png`});
        await page.getByRole('button',{name:'Next contract',exact:true}).click();await page.getByRole('button',{name:'Begin recovery',exact:true}).waitFor();
        check((await read(page)).stage===1,'Next contract did not advance');
        await page.reload({waitUntil:'networkidle'});await page.getByRole('button',{name:'Begin recovery',exact:true}).waitFor();
        check(await page.getByRole('button',{name:/Contract 2:/}).isEnabled(),'Unlocked contract did not persist');
        await page.getByRole('button',{name:/Contract 2:/}).click();await page.getByRole('button',{name:'Begin recovery',exact:true}).waitFor();
        await start(page);await page.getByRole('button',{name:'Mute sound',exact:true}).click();await page.waitForTimeout(180);
        check((await sound(page)).muted,'Mute state did not reach audio');check(await rms(page)<.0005,'Mute left audible waveform');
        await page.getByRole('button',{name:'Enter full view',exact:true}).click();await page.getByRole('button',{name:'Exit full view',exact:true}).waitFor();await bounds(page,'fullscreen');await page.screenshot({path:`${output}/fullscreen.png`});
        await page.getByRole('button',{name:'Exit full view',exact:true}).click();await page.setViewportSize({width:1366,height:768});
        await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.getByRole('heading',{name:'Paused',exact:true}).waitFor();
      }
      await page.locator('canvas').evaluate((canvas:HTMLCanvasElement)=>canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext());
      await page.getByRole('alert').filter({hasText:'interrupted'}).waitFor();
    } finally {await context.close();}
  }
  const advanced=await browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  try {
    const fixture=emptyProgress();fixture.unlocked=5;
    await advanced.addInitScript(({key,value})=>localStorage.setItem(key,value),{key:storageKey('tideline','progress-v1'),value:JSON.stringify(fixture)});
    const page=await advanced.newPage();await page.goto(url,{waitUntil:'networkidle'});await page.getByRole('button',{name:/Contract 6:/}).click();
    await page.getByRole('button',{name:'Begin recovery',exact:true}).waitFor();await page.screenshot({path:`${output}/advanced-ready.png`});await start(page);
    await page.keyboard.down('ArrowUp');await page.waitForFunction(()=>(JSON.parse(document.querySelector('[data-snapshot]')!.getAttribute('data-snapshot')!) as {z:number}).z<4.95);await page.keyboard.up('ArrowUp');
    await page.getByRole('heading',{name:'Hull lost',exact:true}).waitFor({timeout:45000});await bounds(page,'advanced loss');await page.screenshot({path:`${output}/loss.png`});
    const losingAudio=await sound(page);check(losingAudio.events['hit']===3 && losingAudio.events['lost']===1,'Hit/loss sound event sequence missing');
    const lost=await read(page);check(lost.hull===0 && lost.events.some(e=>e.kind==='hit'),'Actual patrol collision did not cause loss');
    await page.getByRole('button',{name:'Retry contract',exact:true}).click();check((await read(page)).time===0 && (await read(page)).hull===3,'Retry did not reset');
  } finally {await advanced.close();}
  const unsupported=await browser.newContext({viewport:{width:390,height:844}});
  try {
    await unsupported.addInitScript(()=> {
      const original=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,'getContext')!.value as HTMLCanvasElement['getContext'];
      HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:Parameters<typeof original>) {if(String(args[0]).startsWith('webgl'))return null;return original.apply(this,args);} as typeof original;
    });
    const page=await unsupported.newPage();await page.goto(url,{waitUntil:'networkidle'});await page.getByRole('alert').filter({hasText:'needs WebGL 2'}).waitFor();await bounds(page,'unsupported phone');
  } finally {await unsupported.close();}
  check(errors.length===0,errors.join('\n'));console.log('Input, intermediate rendered movement, audio waveform/events/mute/pause, extraction, progression/persistence, fullscreen, loss, retries and graphics fallback passed.');
} finally {
  try {await browser?.close();} finally {
    if(server) {if('closeAllConnections' in server.httpServer)server.httpServer.closeAllConnections();await new Promise<void>((resolve,reject)=>server!.httpServer.close(error=>error?reject(error):resolve()));}
  }
}

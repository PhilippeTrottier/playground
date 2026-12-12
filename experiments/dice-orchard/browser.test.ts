import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import type { Browser, BrowserContext, Locator, Page } from 'playwright';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';
import { expect, it } from 'vitest';

const enabled = process.env['DICE_ORCHARD_BROWSER'] === '1';
it.skipIf(!enabled)('reviews real dice motion, holds, transfers, sound, season outcomes and viewport fit', async () => {
  const output = path.resolve('.visual-checks/dice-orchard-review');
  await mkdir(output, { recursive: true });
  let server: PreviewServer | undefined; let browser: Browser | undefined;
  const errors: string[] = []; const reports: unknown[] = [];
  async function context(seed: number, width: number, height: number, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
    const ctx = await browser!.newContext({ viewport:{width,height},deviceScaleFactor:1,isMobile:width<650,hasTouch:width<650,reducedMotion });
    await ctx.addInitScript((seedValue: number) => {
      Object.defineProperty(crypto,'getRandomValues',{ value:(array: Uint32Array) => { array[0]=seedValue; return array; } });
      const diagnostics = window as unknown as { orchardNotes:number[] };
      diagnostics.orchardNotes=[];
      const Native=window.AudioContext;
      window.AudioContext=class extends Native {
        override createOscillator() {
          const oscillator=super.createOscillator(); const start=oscillator.start.bind(oscillator); let hz=0; const set=oscillator.frequency.setValueAtTime.bind(oscillator.frequency); oscillator.frequency.setValueAtTime=(value,time)=>{hz=value;return set(value,time);};
          oscillator.start=(when=0) => { diagnostics.orchardNotes.push(hz); start(when); };
          return oscillator;
        }
      };
    },seed);
    return ctx;
  }
  async function open(ctx: BrowserContext) {
    const page=await ctx.newPage(); page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error') errors.push(message.text());});
    const address=server!.httpServer.address(); if(!address || typeof address==='string') throw new Error('No server address');
    await page.goto(`http://127.0.0.1:${address.port}/experiments/dice-orchard/`,{waitUntil:'networkidle'});
    await page.getByRole('button',{name:'Roll five dice'}).waitFor(); return page;
  }
  async function visibleClick(page:Page,locator:Locator) {
    // Use real pointer/touch input at an asserted visible target. Locator.click
    // can automatically center this page during rapid CSS control transitions.
    const box=await locator.boundingBox(); if(!box) throw new Error('Missing interaction target');
    const viewport=page.viewportSize()!;
    expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(viewport.height);
    const x=box.x+box.width/2,y=box.y+box.height/2;
    if(viewport.width<650) await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  }
  async function idle(page:Page) { await expect.poll(async()=>page.locator('[data-phase]').getAttribute('data-phase')).toBe('idle'); }
  async function fit(page:Page,label:string) {
    const bounds=await page.evaluate(()=>{
      const board=document.querySelector('[aria-label="Orchard game"]')!.getBoundingClientRect();
      const actions=[...document.querySelectorAll('button')].filter(button=>/Roll five|Reroll|Bank hand|New season →|Day [2-6] →|Replay season/.test(button.textContent ?? '')).map(button=>({label:button.textContent,bottom:button.getBoundingClientRect().bottom}));
      return {width:innerWidth,height:innerHeight,board:{top:board.top,bottom:board.bottom},actions,overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    expect(bounds.overflow).toBe(false); expect(bounds.board.top).toBeGreaterThanOrEqual(0); expect(bounds.actions.every(action=>action.bottom<=bounds.height)).toBe(true);
    reports.push({label,...bounds}); await page.screenshot({path:path.join(output,`${label}.png`)});
  }
  try {
    server=await preview({ configFile:false,root:process.cwd(),base:'/',logLevel:'silent',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:0,open:false} });
    browser=await chromium.launch({headless:true});
    const ctx=await context(1,1366,768);
    try {
      const page=await open(ctx); await fit(page,'desktop-initial');
      expect(await page.evaluate(()=>(window as unknown as {orchardNotes:number[]}).orchardNotes.length)).toBe(0);
      await visibleClick(page,page.getByRole('button',{name:'Roll five dice'}));
      const sampling=page.evaluate(async()=>{
        const samples:{t:number;transforms:string[]}[]=[]; const started=performance.now();
        await new Promise<void>(resolve=>{
          function sample(now:number) {
            samples.push({t:now,transforms:[...document.querySelectorAll('[data-index]')].map(el=>getComputedStyle(el).transform)});
            if(now-started<1000) requestAnimationFrame(sample); else resolve();
          }
          requestAnimationFrame(sample);
        });
        const intervals=samples.slice(1).map((s,i)=>s.t-samples[i]!.t).sort((a,b)=>a-b);
        return {samples,frames:samples.length,intervalMedian:intervals[Math.floor(intervals.length*.5)],intervalP95:intervals[Math.floor(intervals.length*.95)],missedEstimate:intervals.reduce((n,dt)=>n+Math.max(0,Math.round(dt/(1000/60))-1),0),renderer:'Chromium CSS/SVG; headless',dpr:devicePixelRatio};
      });
      await page.waitForTimeout(140); await page.screenshot({path:path.join(output,'desktop-roll-mid.png')});
      const motion=await sampling; expect(new Set(motion.samples.map(s=>s.transforms.join('|'))).size).toBeGreaterThan(8); reports.push({motion});
      await idle(page);
      expect(await page.getByText('1 / 2',{exact:true}).isVisible()).toBe(true);
      expect(await page.getByRole('button',{name:'Die 5: Crow, locked crow'}).isDisabled()).toBe(true);
      await visibleClick(page,page.getByRole('button',{name:'Die 2: Pear, will reroll'}));
      const heldPear=page.getByRole('button',{name:'Die 2: Pear, held'});
      await expect.poll(async()=>heldPear.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m42)).toBe(-15);
      await page.getByRole('button',{name:'Die 4: Pear, will reroll'}).press('Space');
      expect(await page.getByRole('button',{name:'Die 2: Pear, held'}).getAttribute('aria-pressed')).toBe('true');
      // Click the measured visible control without locator.click's automatic scroll.
      // The rapid hold transition made that automation step center the page;
      // a real pointer click at these same coordinates leaves the viewport still.
      const rerollBox=await page.getByRole('button',{name:'Reroll 2 dice'}).boundingBox();
      expect(rerollBox).not.toBeNull();
      await page.mouse.click(rerollBox!.x+rerollBox!.width/2,rerollBox!.y+rerollBox!.height/2);
      const warmedMotion=await page.evaluate(async()=>{
        const frames:{t:number;transform:string}[]=[]; const start=performance.now();
        await new Promise<void>(resolve=>{function sample(t:number){frames.push({t,transform:getComputedStyle(document.querySelector('[data-index="0"]')!).transform});if(t-start<1000)requestAnimationFrame(sample);else resolve();}requestAnimationFrame(sample);});
        const intervals=frames.slice(1).map((frame,i)=>frame.t-frames[i]!.t).sort((a,b)=>a-b);
        return {frames:frames.length,distinctTransforms:new Set(frames.map(frame=>frame.transform)).size,median:intervals[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)],missedEstimate:intervals.reduce((sum,dt)=>sum+Math.max(0,Math.round(dt/(1000/60))-1),0),viewport:[innerWidth,innerHeight],dpr:devicePixelRatio};
      });
      expect(warmedMotion.distinctTransforms).toBeGreaterThan(8);reports.push({warmedMotion});await idle(page);
      expect(await page.getByRole('button',{name:'Die 2: Pear, held'}).getAttribute('aria-pressed')).toBe('true');
      expect(await page.getByRole('button',{name:'Die 4: Pear, held'}).getAttribute('aria-pressed')).toBe('true');
      expect(await page.getByRole('button',{name:'Die 5: Crow, locked crow'}).isDisabled()).toBe(true);
      await fit(page,'desktop-held');
      await visibleClick(page,page.getByRole('button',{name:/Bank hand/}));
      await page.waitForTimeout(180); const transfer=await page.locator('[class*="transfer"] svg').first().evaluate(el=>getComputedStyle(el).transform);
      expect(transfer).not.toBe('none'); await page.screenshot({path:path.join(output,'desktop-bank-mid.png')});
      await idle(page); await fit(page,'desktop-delivered');
      const notes=await page.evaluate(()=>(window as unknown as {orchardNotes:number[]}).orchardNotes);
      expect(notes).toContain(115); expect(notes).toContain(620); expect(notes).toContain(392); expect(notes).toContain(190); reports.push({notes,transfer});
      await visibleClick(page,page.getByRole('button',{name:'Mute sound'})); const mutedAt=await page.evaluate(()=>(window as unknown as {orchardNotes:number[]}).orchardNotes.length);
      for(let day=2;day<=6;day++) {
        await visibleClick(page,page.getByRole('button',{name:new RegExp(`Day ${day} →`)}));
        await visibleClick(page,page.getByRole('button',{name:'Roll five dice'})); await idle(page);
        const bank=page.getByRole('button',{name:/Bank hand/}); if(await bank.count()) { await visibleClick(page,bank); await idle(page); }
      }
      expect(await page.getByRole('button',{name:/New season →/}).isVisible()).toBe(true);
      expect(await page.evaluate(()=>(window as unknown as {orchardNotes:number[]}).orchardNotes.length)).toBe(mutedAt);
      await fit(page,'desktop-season-end');
      await visibleClick(page,page.getByRole('button',{name:'Replay season'}));
      await page.getByRole('button',{name:'Roll five dice'}).press('Enter');
      await page.keyboard.press('Enter'); await idle(page);
      const reroll=page.getByRole('button',{name:'Reroll 4 dice'});
      expect(await reroll.evaluate(el=>el===document.activeElement)).toBe(true);
      expect(await reroll.textContent()).toContain('3 left');
      expect(await page.getByRole('button',{name:'Die 5: Crow, locked crow'}).isDisabled()).toBe(true);
      await visibleClick(page,page.getByRole('button',{name:'Expand game'})); expect(await page.getByRole('button',{name:'Exit expanded view'}).isVisible()).toBe(true); await fit(page,'desktop-expanded');
      await visibleClick(page,page.getByRole('button',{name:'Exit expanded view'}));
      // Cancellation clears pending outcomes and motion, including a restart during a roll.
      await visibleClick(page,page.getByRole('button',{name:/Reroll 4 dice/}));
      await visibleClick(page,page.getByRole('button',{name:'New season ↻'})); await visibleClick(page,page.getByRole('button',{name:'Start fresh'}));
      await page.waitForTimeout(800); expect(await page.getByRole('button',{name:'Roll five dice'}).isEnabled()).toBe(true); await idle(page);
    } finally {await ctx.close();}
    for(const [width,height] of [[390,844],[360,740],[1366,650]]) {
      const ctx=await context(6,width!,height!,'reduce');
      try {
        const page=await open(ctx); await fit(page,`viewport-${width}-initial`);
        await visibleClick(page,page.getByRole('button',{name:'Roll five dice'})); await idle(page); await fit(page,`viewport-${width}-active`);
        await visibleClick(page,page.getByRole('button',{name:/Bank hand/})); await idle(page); await fit(page,`viewport-${width}-end`);
        await visibleClick(page,page.getByRole('button',{name:'Payouts +'})); expect(await page.getByText('Five of a kind',{exact:true}).isVisible()).toBe(true);
      } finally {await ctx.close();}
    }
    const lossContext=await context(6,390,844);
    try {
      const page=await open(lossContext); await visibleClick(page,page.getByRole('button',{name:'Roll five dice'})); await idle(page);
      await visibleClick(page,page.getByRole('button',{name:'Reroll 3 dice'}));
      await expect.poll(async()=>page.locator('[data-phase]').getAttribute('data-phase'),{interval:20}).toBe('scattering');
      const transforms=[];
      for(let i=0;i<3;i++) {await page.waitForTimeout(80);transforms.push(await page.locator('[class*="transfer"] svg').first().evaluate(el=>getComputedStyle(el).transform));}
      expect(new Set(transforms).size).toBe(3); await page.screenshot({path:path.join(output,'phone-crow-scatter-mid.png')}); await idle(page);
      expect(await page.getByText('Three crows · 3 points lost today',{exact:true}).isVisible()).toBe(true); await fit(page,'phone-crow-loss');
      const notes=await page.evaluate(()=>(window as unknown as {orchardNotes:number[]}).orchardNotes); expect(notes).toContain(190);expect(notes).toContain(135); reports.push({crowScatter:transforms,notes});
    } finally {await lossContext.close();}
    const winContext=await context(0,390,844,'reduce');
    try {
      const page=await open(winContext);
      for(let day=1;day<=6;day++) {
        if(day>1) await visibleClick(page,page.getByRole('button',{name:new RegExp(`Day ${day} →`)}));
        await visibleClick(page,page.getByRole('button',{name:'Roll five dice'}));await idle(page);
        if(day===1) {
          expect(await page.getByText('✓ Met',{exact:true}).isVisible()).toBe(true);
          for(let die=1;die<=5;die++) await visibleClick(page,page.getByRole('button',{name:`Die ${die}: Pear, will reroll`}));
          expect(await page.getByRole('button',{name:/All held/}).isDisabled()).toBe(true);
          await fit(page,'phone-order-met');
        }
        await visibleClick(page,page.getByRole('button',{name:/Bank hand/}));await idle(page);
      }
      expect(await page.getByText('Market filled · 178 points',{exact:true}).isVisible()).toBe(true);await fit(page,'phone-winning-season');
    } finally {await winContext.close();}
    expect(errors).toEqual([]);
  } finally {
    await writeFile(path.join(output,'report.json'),JSON.stringify({reports,errors},null,2));
    await browser?.close();
    if(server) {if ('closeAllConnections' in server.httpServer) server.httpServer.closeAllConnections(); await new Promise<void>((resolve,reject)=>server!.httpServer.close(error=>error ? reject(error):resolve()));}
  }
},60000);

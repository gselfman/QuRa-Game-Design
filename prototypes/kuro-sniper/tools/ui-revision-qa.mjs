import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.QURA_UI_QA_OUT || '/private/tmp/qura-v051-ui-qa';
fs.mkdirSync(out,{recursive:true});
const report={startedAt:new Date().toISOString(),errors:[],checks:[],screenshots:[],limitations:['Chrome desktop plus emulated touch viewport; not physical-device certification.']};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',deviceScaleFactor:1});
await ctx.addInitScript(()=>{
  localStorage.setItem('ks-settings',JSON.stringify({sound:false,low:false}));
  localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:false,bulletCam:false}));
  localStorage.setItem('ks-language','ru');
});
const p=await ctx.newPage();
p.on('pageerror',e=>report.errors.push(String(e)));
p.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`)});
const snap=async(name)=>{const file=`${out}/${name}.png`;await p.screenshot({path:file});report.screenshots.push(file)};
async function assertReticleCenter(name) {
  const center=await p.evaluate(()=>{
    const q=window.__KS_QA__;
    const selector=q.core.level.id===1?'#reticle.red-dot i':'#scope-housing .crosshair em';
    const e=document.querySelector(selector),r=e.getBoundingClientRect();
    const lens=document.querySelector('#scope-housing').getBoundingClientRect();
    const point=[r.left+r.width/2,r.top+r.height/2],expected=[innerWidth/2,innerHeight/2];
    return{selector,point,expected,delta:point.map((v,i)=>v-expected[i]),lensCenter:q.core.level.id===1?null:[lens.left+lens.width/2,lens.top+lens.height/2]};
  });
  assert(center.delta.every(v=>Math.abs(v)<0.1),`${name} misaligned ${JSON.stringify(center)}`);
  if(center.lensCenter) assert(center.point.every((v,i)=>Math.abs(v-center.lensCenter[i])<0.1),`${name} not lens center`);
  report.checks.push({name,passed:true,...center});
}
async function metrics(name,coarse=false){
  const state=await p.evaluate(()=>{
    const vis=e=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility!=='hidden';
    const ids=['breath','fire','aim','pause','cover-action','reload-action','lure-action','zoom-in','zoom-out','scope-eye-toggle'];
    const controls=ids.map(id=>document.getElementById(id)).filter(vis).map(e=>{const r=e.getBoundingClientRect();return{id:e.id,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}});
    const overlaps=[];
    for(const [a,b] of [['.vitals','#duel-controls'],['.vitals','#timing-window'],['.run-clock','#duel-status'],['.ammo','#duel-controls']]){
      const x=document.querySelector(a),y=document.querySelector(b);
      if(!vis(x)||!vis(y))continue;
      const r=x.getBoundingClientRect(),s=y.getBoundingClientRect();
      if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1 && Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1) overlaps.push([a,b]);
    }
    return{viewport:[innerWidth,innerHeight],controls,overlaps,bodyOverflow:document.body.scrollWidth>innerWidth+2,missing:window.__KS_QA__.i18n.getMissingTranslations(),hint:document.querySelector('.desktop-hint').textContent};
  });
  assert(!state.bodyOverflow,`${name} overflow`);
  assert.equal(state.overlaps.length,0,`${name} overlapping instruments/actions ${JSON.stringify(state.overlaps)}`);
  for(const c of state.controls){assert(c.x>=-1&&c.y>=-1&&c.right<=state.viewport[0]+1&&c.bottom<=state.viewport[1]+1,`${name} offscreen ${JSON.stringify(c)}`);if(coarse)assert(c.w>=43.5&&c.h>=43.5,`${name} touch target ${JSON.stringify(c)}`)}
  assert.equal(state.missing.length,0,`${name} missing ${state.missing}`);
  report.checks.push({name,passed:true,...state});
}
try{
  await p.goto(process.env.KS_QA_URL ||'http://127.0.0.1:5192/?qa=1',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>!!window.__KS_QA__,undefined,{timeout:120000});
  await p.locator('#loading.hidden').waitFor({state:'attached'});
  await snap('home-ru');
  await p.locator('#start').click();
  await p.evaluate(()=>window.__KS_QA__.freeze(true));
  await p.keyboard.down('Shift');
  assert(await p.evaluate(()=>window.__KS_QA__.core.holding));
  await p.keyboard.up('Shift');
  assert.equal(await p.evaluate(()=>window.__KS_QA__.core.holding),false);
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(()=>window.__KS_QA__.core.holding),false);
  await metrics('desktop-breath-shortcut');
  await p.keyboard.press('q');
  const dot=await p.locator('#reticle i').evaluate(e=>{const s=getComputedStyle(e);return{w:s.width,color:s.backgroundColor,shadow:s.boxShadow}});
  assert(parseFloat(dot.w)>=5);assert(dot.shadow!=='none');
  report.checks.push({name:'bright-reflex-dot',passed:true,...dot});
  await assertReticleCenter('desktop1440-reflex-ray-center');
  await snap('level1-dot');
  for(const level of [2,3,5,9,10,11]){
    await p.evaluate(level=>{const q=window.__KS_QA__;q.start(level);q.freeze(true);q.ads(true);if(level===11){q.core.equipment.lure=true;q.core.lureUsed=false}},level);
    await p.waitForTimeout(100);
    const entry=await p.evaluate(()=>{const w=window.__KS_QA__.world;return{min:w.minZoom,max:w.maxZoom,mag:w.magnification,display:w.displayMagnification}});
    assert.equal(entry.mag,entry.min,`L${level} starts min`);
    if(level===10){
      for(const value of [2,10,30,100]){
        const button=p.locator(`[data-zoom="${value}"]`);
        if(await button.count()) {await button.click();assert.equal(await p.evaluate(()=>window.__KS_QA__.world.magnification),value)}
      }
      await p.evaluate(()=>{const q=window.__KS_QA__;q.ads(false);q.ads(true)});
      assert.equal(await p.evaluate(()=>window.__KS_QA__.world.magnification),entry.min);
    }
    await metrics(`level-${level}-minimum-zoom`);
    await assertReticleCenter(`desktop1440-L${level}-optical-ray-center`);
    report.checks.push({name:`level${level}-zoom-range`,passed:true,...entry});
    if(level===11){await p.locator('#scope-eye-toggle').click();assert.equal(await p.locator('#scope-eye-toggle').getAttribute('aria-pressed'),'true');await snap('paintball-icons-closed-eye');}
    if(level===9)await snap('level9-minimum-zoom-presets');
  }
  for(const locale of ['ru','en','de','es','pt','fr','zh']){
    await p.evaluate(code=>window.__KS_QA__.i18n.setLocale(code),locale);
    await p.waitForTimeout(100);
    await metrics('locale-'+locale);
  }
  await p.setViewportSize({width:1280,height:720});
  for(const level of [1,2]){await p.evaluate(level=>{const q=window.__KS_QA__;q.start(level);q.freeze(true);q.ads(true)},level);await assertReticleCenter(`desktop1280-L${level}-ray-center`)}
  for(const [w,h] of [[776,342],[844,390],[390,844],[768,1024],[1024,768]]){
    await p.setViewportSize({width:w,height:h});
    const cd=await ctx.newCDPSession(p);await cd.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await p.evaluate(()=>{const q=window.__KS_QA__;q.i18n.setLocale('en');q.start(11);q.freeze(true);q.ads(true);q.core.equipment.lure=true;q.core.lureUsed=false});
    await p.waitForTimeout(200);
    await metrics(`touch-${w}x${h}`,true);
    await assertReticleCenter(`touch-${w}x${h}-optical-ray-center`);
    await snap(`touch-${w}x${h}`);
    await p.evaluate(()=>{const q=window.__KS_QA__;q.start(1);q.freeze(true);q.ads(true)});
    await assertReticleCenter(`touch-${w}x${h}-reflex-ray-center`);
    await cd.detach();
  }
  assert.equal(report.errors.length,0,report.errors.join('\n'));
  report.passed=true;
}catch(e){report.passed=false;report.failure=String(e);await snap('failure').catch(()=>{});}
finally{report.finishedAt=new Date().toISOString();fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close()}
console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,errors:report.errors,failure:report.failure,out}));
if(!report.passed)process.exitCode=1;

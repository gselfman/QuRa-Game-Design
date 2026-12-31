import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const base=process.env.QURA_LIVE_URL||'https://gselfman.github.io/QuRa-Game-Design/sniper/';
const out=process.env.QURA_LIVE_REPORT||'qa/v051/live-final';fs.mkdirSync(out,{recursive:true});
const expectedBuild=process.env.QURA_EXPECTED_BUILD_DIR||'/private/tmp/qura-v051-pages-ci/site/sniper';
const expectedHTML=fs.readFileSync(expectedBuild+'/index.html','utf8');
const expectedEntry=expectedHTML.match(/src="[^"]*\/sniper\/([^"]+\.js)"/)[1];
const r={base,expectedEntry,expectedBuild,ciRun:52923719977,sourceCommit:'6006a0ef68baa4c66975a0f4391e9f8af4f2fbd4',errors:[],screenshots:[],scopes:[]};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},locale:'ru-RU'});const p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(String(e)));p.on('response',x=>{if(x.status()>=400)r.errors.push(`${x.status()} ${x.url()}`)});
 await p.goto(base+'?build=0.5.1',{waitUntil:'domcontentloaded'});await p.locator('#loading.hidden').waitFor({state:'attached',timeout:120000});
 assert.equal(await p.evaluate(()=>typeof window.__KS_QA__),'undefined');assert.match(await p.locator('.mode-tag').innerText(),/0\.5\.1/);
 const entry=await p.locator('script[type=module]').getAttribute('src');assert(entry.endsWith(r.expectedEntry));
 const bytes=await (await p.request.get(new URL(entry,base).href)).body();r.jsSha256=crypto.createHash('sha256').update(bytes).digest('hex');
 const local=fs.readFileSync(expectedBuild+'/'+r.expectedEntry);assert.equal(r.jsSha256,crypto.createHash('sha256').update(local).digest('hex'));
 await p.locator('#start').click();await p.keyboard.down('Shift');assert(await p.locator('#breath').evaluate(e=>e.classList.contains('active')));await p.keyboard.press('q');
 await p.keyboard.press('Space');await p.locator('#bullet-cinematic:not(.hidden)').waitFor();await p.keyboard.up('Shift');
 await p.waitForFunction(()=>document.querySelector('#ammo').textContent==='17');
 await p.locator('#bullet-cinematic.hidden').waitFor({state:'attached',timeout:30000});r.normalShot={ammo:await p.locator('#ammo').innerText(),score:await p.locator('#score').innerText()};
 assert(+r.normalShot.score>0);await p.screenshot({path:out+'/normal-shot.png'});r.screenshots.push('normal-shot.png');
 await p.goto(base+'?qa=1&build=0.5.1',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});
 for(const level of [2,9,10,11]){
  await p.evaluate(level=>{const q=window.__KS_QA__;q.start(level);q.freeze(true);q.ads(true);},level);
  assert.equal(await p.evaluate(()=>window.__KS_QA__.world.magnification),2);
  await p.evaluate(()=>{const q=window.__KS_QA__;q.world.setZoom(Math.min(100,q.world.maxZoom));});await p.waitForTimeout(500);
  const state=await p.evaluate(async()=>{const q=window.__KS_QA__,w=q.world,s=w.scope.getSize(),a=await w.scope.readPixels(0,0,null,true,false,s.width/2-48,s.height/2-48,96,96);let sum=0,sq=0;for(let i=0;i<a.length;i+=4){sum+=a[i];sq+=a[i]*a[i]}let n=a.length/4;return{level:q.core.level.id,sd:Math.sqrt(Math.max(0,sq/n-(sum/n)**2)),frames:w.scopeStatus.frames,min:w.minZoom,zoom:w.magnification,version:document.querySelector('.mode-tag').textContent}});
  assert(state.sd>8,JSON.stringify(state));r.scopes.push(state);
  await p.screenshot({path:out+`/level${level}-scope.png`});r.screenshots.push(`level${level}-scope.png`);
 }
 assert.deepEqual(r.errors,[]);r.passed=true;
}catch(e){r.passed=false;r.failure=String(e);process.exitCode=1;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));await b.close();console.log(JSON.stringify({passed:r.passed,scopes:r.scopes,errors:r.errors,failure:r.failure,out}));}

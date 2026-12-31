import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
// Input-flow pilot: read-only game telemetry supplies positions/wind, but all
// control/state changes go through real pointer/keyboard/UI input. Not a
// human balance/fun certification, and never an account/player browser profile.
const url=process.env.KS_QA_URL||'http://127.0.0.1:5195/?qa=1';
const out=process.env.QURA_DUEL_INPUT_OUT||'qa/v052/duel-input';
fs.mkdirSync(out,{recursive:true});
const report={url,errors:[],shots:[],zoomChecks:[],focalChecks:[],reloadChecks:[],warningChecks:[],screenshots:[],limits:['Fresh synthetic browser profile. Read-only QA telemetry supplies aim positions and wind, so this is not a human discovery/fun test.','No quiet/freeze/resolve/start/aim QA writes, no altered target positions/health/clock/ammunition, ordinary game time.','All changes use actual UI buttons, pointer drags, Shift/C/Q/Space/R.','Development candidate validates controls and physical completion; its current hen art is not approved release artwork.']};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
let p;
const wait=ms=>p.waitForTimeout(ms);
async function snapshot(name){await p.screenshot({path:path.join(out,name+'.png')});report.screenshots.push(name+'.png');}
async function state(){return p.evaluate(()=>{const q=window.__KS_QA__,g=q.core,w=q.world;return{level:g.level.id,state:g.state,time:g.time,covered:g.covered,ads:w.ads,mag:w.magnification,health:g.playerHealth,ammo:g.ammo,reserve:g.magazines,training:g.training,quiet:g.quiet,equipment:g.equipment,shots:g.shots,hits:g.hits,reloading:g.reloadRemaining,shot:!!g.shot,last:g.lastShot?.result,threat:g.paintThreat?{...g.paintThreat}:null,warning:document.getElementById('incoming-warning').textContent,targets:g.targets.map(t=>({id:t.id,baseX:t.baseX,x:t.x,y:t.y,hidden:t.hidden,solved:t.solved,glint:t.glint})),incoming:g.incoming.map(s=>({remaining:s.remaining,willHit:s.willHit})),width:w.canvas.clientWidth,height:w.canvas.clientHeight,eye:{x:w.camera.position.x,y:w.camera.position.y,z:w.camera.position.z},yaw:w.yaw,pitch:w.pitch,fov:w.camera.fov,distance:g.level.distanceM,ballistics:g.ballistics()}});}
function focalPoint(s){const z=s.distance-s.eye.z;return{x:s.eye.x+z*Math.tan(s.yaw),y:s.eye.y+z*Math.tan(s.pitch)/Math.cos(s.yaw)};}
async function checkFocus(name,before){const s=await state(),point=focalPoint(s),drift=Math.hypot(point.x-before.x,point.y-before.y);report.focalChecks.push({name,point,driftM:drift,ads:s.ads,covered:s.covered,mag:s.mag});assert(drift<.001,`${name} moved base aim ${drift} m across the target plane`);return s;}
async function ready(){await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});await p.locator('#loading.hidden').waitFor({state:'attached'});}
async function openDuel(){await p.locator('#duel-open').click();await p.waitForFunction(()=>window.__KS_QA__.core.level.id===11&&window.__KS_QA__.core.state==='playing');}
async function aim(id){
 const original=await state();if(original.ads)await p.keyboard.press('q');
 for(let pass=0;pass<8;pass++){
  const s=await state(),index=s.targets.findIndex(t=>t.id===id),t=s.targets[index];
  const arrival=s.time+.30+s.ballistics.flightTimeS;
  const targetX=t.baseX+Math.sin(arrival*.45+index)*.28,targetY=.8+Math.sin(arrival*1.1+index)*.025;
  const dx=targetX-s.eye.x-s.ballistics.driftM,dz=s.distance-s.eye.z,dy=targetY-s.eye.y+s.ballistics.dropM;
  const yaw=Math.atan2(dx,dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));
  const factor=2*Math.tan(s.fov/2)/s.height*Math.min(1,35/s.distance);
  const px=(yaw-s.yaw)/factor,py=-(pitch-s.pitch)/factor;
  if(Math.abs(px)<.6&&Math.abs(py)<.6)break;
  const mx=Math.max(-260,Math.min(260,px)),my=Math.max(-160,Math.min(160,py)),x=s.width*.5,y=s.height*.45;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+6,y);await p.mouse.move(x+mx,y+my,{steps:5});await p.mouse.up();
 }
 await p.keyboard.press('q');await wait(100);
 const s=await state();assert.equal(s.ads,1);assert.equal(s.mag,10);assert.equal(s.covered,true);return s;
}
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'ru-RU',deviceScaleFactor:1});
 await ctx.addInitScript(()=>{
  // Preferences only; no economy/progress fixtures and no game/AI state writes.
  localStorage.setItem('ks-expedition-prefs',JSON.stringify({bulletCam:false,music:false,difficulty:'standard',position:'balanced'}));
  localStorage.setItem('ks-settings',JSON.stringify({sound:false,low:false,sensitivity:100,volume:0,calm:false}));
 });
 p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(String(e)));p.on('response',x=>{if(x.status()>=400)report.errors.push(`${x.status()} ${x.url()}`)});p.setDefaultTimeout(20000);
 await p.goto(url,{waitUntil:'domcontentloaded'});await ready();await openDuel();
 const fresh=await state();assert.equal(fresh.training,false);assert.equal(fresh.quiet,false);assert.equal(Object.values(fresh.equipment).filter(Boolean).length,0);
 await p.keyboard.down('c');await p.keyboard.press('q');await p.locator('[data-zoom="10"]').click();await wait(150);
 let s=await state();assert(s.covered&&s.ads);assert.equal(s.mag,10);report.zoomChecks.push({name:'covered observation',mag:s.mag,ads:s.ads,covered:s.covered});
 await wait(350);const focus=focalPoint(await state());
 await p.keyboard.press('q');await wait(250);await checkFocus('covered ADS to panorama',focus);
 await p.keyboard.press('q');await wait(250);s=await checkFocus('covered panorama to ADS',focus);assert.equal(s.mag,10);report.zoomChecks.push({name:'optic re-entry under cover',mag:s.mag,ads:s.ads,covered:s.covered});
 await p.keyboard.up('c');await wait(350);await checkFocus('covered to standing ADS',focus);
 await p.keyboard.down('c');await wait(350);await checkFocus('standing to covered ADS',focus);await snapshot('cover-10x');
 await p.keyboard.press('Space');await wait(100);s=await state();assert.equal(s.ammo,12);assert.equal(s.shots,0);assert.equal(s.shot,false);
 const deadline=Date.now()+150000;
 for(let trigger=0;trigger<12&&Date.now()<deadline;){
  s=await state();if(s.state!=='playing')break;
  const arrival=s.time+.6+s.ballistics.flightTimeS;
  const candidate=s.targets.find((t,index)=>{const a=(arrival+index*2.45)%13.2;return !t.solved&&!t.hidden&&a>6&&a<12.1});
  if(!candidate){await wait(120);continue;}
  await aim(candidate.id);s=await state();if(s.targets.find(t=>t.id===candidate.id).hidden){await wait(100);continue;}
  await p.keyboard.up('c');await p.keyboard.down('Shift');await wait(250);
  const before=await state();await p.keyboard.press('Space');trigger++;await p.keyboard.up('Shift');await wait(350);await p.keyboard.down('c');
  await p.waitForFunction(()=>!window.__KS_QA__.core.shot,undefined,{timeout:15000});
  const after=await state();report.shots.push({before:{time:before.time,ammo:before.ammo,health:before.health,mag:before.mag,covered:before.covered},after:{time:after.time,ammo:after.ammo,health:after.health,mag:after.mag,hits:after.hits,last:after.last,state:after.state}});
  assert.equal(after.ammo,before.ammo-1);assert.equal(after.mag,10);if(after.hits>0&&report.screenshots.length===1)await snapshot('first-tag');if(after.health<1)break;
  if(trigger===1&&after.state==='playing'){
   await p.keyboard.press('r');await p.waitForFunction(()=>window.__KS_QA__.core.reloadRemaining>0);await p.waitForFunction(()=>window.__KS_QA__.core.reloadRemaining===0);
   const reloaded=await state();assert.equal(reloaded.ammo,12);assert.equal(reloaded.reserve,23);assert.equal(reloaded.mag,10);assert(reloaded.ads&&reloaded.covered);
   report.reloadChecks.push({name:'weapon reload while observing under cover',ammo:reloaded.ammo,reserve:reloaded.reserve,mag:reloaded.mag,ads:reloaded.ads,covered:reloaded.covered});
  }
 }
 await p.keyboard.up('c');await p.keyboard.up('Shift');report.final=await state();
 assert.equal(report.final.state,'won',`duel incomplete: ${JSON.stringify({hits:report.final.hits,health:report.final.health,ammo:report.final.ammo,time:report.final.time})}`);
 assert.equal(report.final.hits,5);assert(report.final.health>0);assert.equal(report.final.reserve,23);assert.equal(report.final.training,false);assert.equal(report.final.quiet,false);
 await snapshot('completed-duel');
 await p.locator('#next').waitFor({state:'visible'});await p.locator('#next').click();await p.waitForFunction(()=>window.__KS_QA__.core.level.id===11&&window.__KS_QA__.core.state==='playing');
 await p.keyboard.down('c');await p.keyboard.press('q');await wait(250);const retry=await state();assert.equal(retry.mag,10);assert(retry.ads&&retry.covered);report.zoomChecks.push({name:'ordinary retry retains saved zoom',mag:retry.mag,ads:retry.ads,covered:retry.covered});
 await p.keyboard.up('c');await p.reload({waitUntil:'domcontentloaded'});await ready();await openDuel();await p.keyboard.down('c');await p.keyboard.press('q');await wait(250);
 const persisted=await state();assert.equal(persisted.mag,10);assert(persisted.ads&&persisted.covered);report.zoomChecks.push({name:'page reload and new duel retain saved zoom',mag:persisted.mag,ads:persisted.ads,covered:persisted.covered});await snapshot('persisted-10x');
 await p.waitForFunction(()=>window.__KS_QA__.core.time>=8.25);await p.keyboard.up('c');
 await p.waitForFunction(()=>!!window.__KS_QA__.core.paintThreat,undefined,{timeout:15000});const warning=await state();assert.equal(warning.health,3);assert.equal(warning.incoming.length,0);assert(warning.threat.remaining>1.3);assert(warning.warning.includes('ПРОТИВНИК ЦЕЛИТСЯ'));assert(warning.targets.some(t=>t.id===warning.threat.targetId&&!t.hidden));
 const side=Math.atan2(warning.threat.sourceX,warning.threat.sourceZ)-warning.yaw,sideWord=Math.abs(side)<.018?'впереди':side<0?'слева':'справа';assert(warning.warning.includes(sideWord));
 report.warningChecks.push({name:'natural enemy acquisition after emerging',time:warning.time,health:warning.health,remainingS:warning.threat.remaining,warning:warning.warning,expectedDirection:sideWord,targetId:warning.threat.targetId});await snapshot('natural-warning');
 await p.keyboard.down('c');await wait(300);const protectedState=await state();assert.equal(protectedState.health,3);assert.equal(protectedState.threat,null);assert.equal(protectedState.incoming.length,0);report.warningChecks.push({name:'actual C input cancels acquisition before launch',health:protectedState.health,covered:protectedState.covered,incoming:protectedState.incoming.length});
 await p.keyboard.up('c');assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.passed=false;report.failure=String(e);process.exitCode=1;try{report.atFailure=await state();await snapshot('failure')}catch{}}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify({passed:report.passed,shots:report.shots.length,final:report.final&&{state:report.final.state,hits:report.final.hits,health:report.final.health,ammo:report.final.ammo},errors:report.errors,failure:report.failure,out}));}

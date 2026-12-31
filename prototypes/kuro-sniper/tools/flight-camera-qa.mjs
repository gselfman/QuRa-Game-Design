import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const base=process.env.KS_QA_URL || 'http://127.0.0.1:5192/?qa=1';
const output=process.env.KS_QA_REPORT || 'qa/v051/flight-camera-report.json';
fs.mkdirSync(path.dirname(output),{recursive:true});
const report={base,startedAt:new Date().toISOString(),steps:[],errors:[],screenshots:[],limits:['Headless Chrome on this Mac, not human playtesting or physical-device performance certification.','Synthetic quiet targets disable wind and sway only in the gated QA fixture; firing/skip use the actual keyboard/button paths.','Mid-flight pause uses the core pause state as a synthetic fixture because the cinematic intentionally hides normal HUD controls.']};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
let p;
async function step(name,fn){const t=Date.now();try{const data=await fn();report.steps.push({name,passed:true,ms:Date.now()-t,data});}catch(e){report.steps.push({name,passed:false,ms:Date.now()-t,error:String(e)});throw e;}}
async function snap(name){const file=output.replace('.json',`-${name}.png`);await p.screenshot({path:file});report.screenshots.push(file);return file;}
async function start(level,offset=0){
 await p.evaluate(({level,offset})=>{const q=window.__KS_QA__;q.freeze(false);q.start(level);q.core.quiet=true;q.world.bulletFollowEnabled=true;q.ads(true);q.aim(q.core.targets[0].id);q.world.yaw+=Math.atan2(offset,q.core.level.distanceM);window.__flightQA.samples=[];window.__flightQA.launch=null;}, {level,offset});
 await p.waitForTimeout(100);
}
async function fire(){await p.keyboard.press('Space');await p.waitForFunction(()=>window.__flightQA.launch,undefined,{timeout:10000});}
async function resolved(){await p.waitForFunction(()=>window.__KS_QA__.core.lastShot?.resolved,undefined,{timeout:15000});}
async function cameraDone(){await p.waitForFunction(()=>!window.__KS_QA__.world.cinematic,undefined,{timeout:15000});}
async function captured(){return p.evaluate(()=>({launch:window.__flightQA.launch,samples:window.__flightQA.samples,last:window.__KS_QA__.core.lastShot,ammo:window.__KS_QA__.core.ammo,solved:window.__KS_QA__.core.targets.filter(t=>t.solved).length,activeCamera:window.__KS_QA__.world.scene.activeCamera.name}));}
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'ru-RU'});
 await ctx.addInitScript(()=>{localStorage.setItem('ks-language','ru');localStorage.setItem('ks-settings',JSON.stringify({sound:false,volume:0,low:false}));localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:false,musicVolume:0,bulletCam:true,difficulty:'standard',position:'balanced',closedEye:false}));});
 p=await ctx.newPage();p.setDefaultTimeout(15000);
 p.on('pageerror',e=>report.errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
 p.on('response',x=>{if(x.status()>=400)report.errors.push(`${x.status()} ${x.url()}`);});
 await p.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});
 await p.evaluate(()=>{
  const q=window.__KS_QA__;
  window.__flightQA={samples:[],launch:null};
  addEventListener('keydown',e=>{if(e.code==='Space'&&q.core.shot&&q.world.cinematic){const s=q.core.shot;window.__flightQA.launch={time:s.time,origin:{...s.origin},point:{...s.point},solved:q.core.targets.filter(t=>t.solved).length,cinematic:q.world.cinematic,telemetry:q.world.flightTelemetry};if(window.__flightQA.pauseAtMuzzle){q.world.render(0);q.core.paused=true;window.__flightQA.pauseAtMuzzle=false;}}});
  function collect(){const t=q.world.flightTelemetry;if(t){const s=q.core.shot||q.core.lastShot;const c=q.world.cinematicCamera;window.__flightQA.samples.push({at:performance.now(),...t,point:{...s.point},fraction:s.time/s.duration,origin:{...s.origin},direction:{...s.direction},travel:s.travel,wind:s.wind,field:s.field,zeroDrop:s.zeroDrop,drop:s.drop,camera:{x:c.position.x,y:c.position.y,z:c.position.z},cameraName:q.world.scene.activeCamera.name,bulletVisible:q.world.bullet.isEnabled(),bulletPoint:{x:q.world.bullet.position.x,y:q.world.bullet.position.y,z:q.world.bullet.position.z},spin:q.world.bullet.rotationQuaternion?.asArray(),markerNames:q.world.scene.meshes.filter(m=>m.name==='actual-projectile-crossing'||m.name==='miss-offset-measure').map(m=>m.name)});}requestAnimationFrame(collect);}requestAnimationFrame(collect);
 });
 await step('Live muzzle exit, spin, exact shared trajectory and real target impact',async()=>{
  await start(1);await p.evaluate(()=>window.__flightQA.pauseAtMuzzle=true);await fire();
  const launch=await p.evaluate(()=>window.__flightQA.launch);assert.equal(launch.time,0);assert.deepEqual(launch.origin,launch.point);assert.equal(launch.solved,0);assert.equal(launch.cinematic,true);
  await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.phase==='muzzle');await snap('muzzle');
  await p.evaluate(()=>window.__KS_QA__.core.paused=false);
  await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.phase==='flight');await snap('flight');
  await resolved();await snap('impact');
  const data=await captured();assert.equal(data.last.result.kind,'target');assert.equal(data.solved,1);assert.equal(data.ammo,17);
  const flight=data.samples.filter(x=>['muzzle','flight'].includes(x.phase));assert(flight.length>10);
  const uniqueFlightPositions=new Set(flight.map(x=>[x.point.x,x.point.y,x.point.z].map(v=>v.toFixed(7)).join(','))).size;assert(uniqueFlightPositions>=20,'stretched flight must advance smoothly through more than 12 fixed core positions');
  assert(flight.some(x=>x.distanceM<1));assert(flight.some(x=>x.progress>.8));
  assert(flight.every(x=>Number.isFinite(x.camera.x)&&Number.isFinite(x.camera.y)&&Number.isFinite(x.camera.z)));
  const spins=flight.filter(x=>x.spin).map(x=>x.spin.map(v=>v.toFixed(3)).join(','));assert(new Set(spins).size>10);
  let maxError=0;for(const x of flight){const f=x.fraction;const expected={x:x.origin.x+x.direction.x*x.travel*f+(x.wind+x.field)*f*f,y:x.origin.y+x.direction.y*x.travel*f+x.zeroDrop*f-x.drop*f*f,z:x.origin.z+x.direction.z*x.travel*f};maxError=Math.max(maxError,Math.hypot(expected.x-x.point.x,expected.y-x.point.y,expected.z-x.point.z));}assert(maxError<1e-8);
  assert(data.samples.some(x=>x.markerNames.includes('actual-projectile-crossing')));
  await cameraDone();assert.equal(await p.evaluate(()=>window.__KS_QA__.world.scene.activeCamera.name),'world-camera');
  return {...data,maxBallisticError:maxError,uniqueFlightPositions,flightFrameSamples:flight.length};
 });
 await step('Miss continues past target plane and gives measured correction',async()=>{
  await start(1,1.15);await fire();await resolved();
  await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.phase==='miss');await p.waitForTimeout(650);await snap('miss-debrief');
  const data=await captured();assert.equal(data.last.result.kind,'miss');assert(data.last.debrief.offsetX>1);assert(data.last.debrief.correctionX<-1);
  const beyond=data.samples.find(x=>x.phase==='miss'&&x.bulletPoint.z>x.point.z+.2);assert(beyond,'miss bullet should visibly continue beyond the target plane');
  assert(data.samples.some(x=>x.markerNames.includes('miss-offset-measure')));
  const text=await p.locator('#flight-correction').innerText();assert(text.includes('←'));assert(text.includes('Поправка'));
  await cameraDone();return {...data,correctionLabel:text};
 });
 await step('Paused flight holds core time, camera and projectile; resumes once',async()=>{
  await start(2);await fire();await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.progress>.2);
  const frozen=await p.evaluate(()=>{const q=window.__KS_QA__;q.core.paused=true;return {time:q.core.shot.time,point:{...q.core.shot.point},camera:q.world.cinematicCamera.position.asArray(),ammo:q.core.ammo};});
  await p.waitForTimeout(350);
  const held=await p.evaluate(()=>{const q=window.__KS_QA__;return {time:q.core.shot.time,point:{...q.core.shot.point},camera:q.world.cinematicCamera.position.asArray(),ammo:q.core.ammo};});assert.deepEqual(frozen,held);await snap('paused');
  await p.evaluate(()=>window.__KS_QA__.core.paused=false);await resolved();const data=await captured();assert.equal(data.last.result.kind,'target');assert.equal(data.ammo,17);await cameraDone();return {frozen,held,result:data.last.result,ammo:data.ammo};
 });
 await step('Skipping cinematic with its button preserves one physical shot and impact',async()=>{
  await start(3);await fire();await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.progress>.1);await p.locator('#skip-bullet').click();
  assert.equal(await p.evaluate(()=>window.__KS_QA__.world.cinematic),false);await resolved();const data=await captured();assert.equal(data.ammo,17);assert.equal(data.last.result.kind,'target');assert.equal(data.solved,1);return {ammo:data.ammo,last:data.last.result,camera:data.activeCamera};
 });
 await step('Space during flight skips camera without firing a second round',async()=>{
  await start(1);await fire();await p.waitForFunction(()=>window.__KS_QA__.world.flightTelemetry?.progress>.1);await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>window.__KS_QA__.world.cinematic),false);await resolved();const data=await captured();assert.equal(data.ammo,17);assert.equal(data.last.result.kind,'target');return {ammo:data.ammo,last:data.last.result};
 });
 assert.equal(report.errors.length,0);report.passed=true;
}catch(e){report.passed=false;report.error=String(e);if(p)try{await snap('failure');}catch{}process.exitCode=1;}
finally{report.finishedAt=new Date().toISOString();fs.writeFileSync(output,JSON.stringify(report,null,2));await b.close();console.log(JSON.stringify({passed:report.passed,error:report.error,errors:report.errors,steps:report.steps.map(s=>({name:s.name,passed:s.passed,error:s.error})),output}));}

import {chromium} from '@playwright/test';
import fs from 'node:fs';
const out=process.env.KS_QA_REPORT || 'qa/v051/muzzle-exit-probe.json';
const r={base:process.env.KS_QA_URL||'http://127.0.0.1:5192/?qa=1',errors:[],probes:[]};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const ctx=await b.newContext({viewport:{width:1440,height:900},locale:'ru-RU'});
 await ctx.addInitScript(()=>{localStorage.setItem('ks-language','ru');localStorage.setItem('ks-settings',JSON.stringify({sound:false,volume:0,low:false}));localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:false,musicVolume:0,bulletCam:true,difficulty:'standard',position:'balanced',closedEye:false}));});
 const p=await ctx.newPage();p.on('pageerror',e=>r.errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text());});
 await p.goto(r.base,{waitUntil:'domcontentloaded',timeout:90000});await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});
 await p.evaluate(()=>{window.__muzzleCapture=false;addEventListener('keydown',e=>{const q=window.__KS_QA__;if(e.code==='Space'&&window.__muzzleCapture&&q.core.shot){q.world.render(0);q.core.paused=true;}});});
 for(const level of [1,2,11]){
  await p.evaluate(level=>{const q=window.__KS_QA__;q.freeze(false);q.start(level);q.core.quiet=true;q.ads(true);q.aim(q.core.targets[0].id);window.__muzzleCapture=true;},level);await p.waitForTimeout(100);await p.keyboard.press('Space');await p.waitForTimeout(100);
  const probe=await p.evaluate(()=>{const q=window.__KS_QA__,w=q.world,s=q.core.shot||q.core.lastShot,V=w.camera.position.constructor,inv=w.gun.getWorldMatrix().clone().invert();
   const src=w.gun.getChildMeshes().filter(m=>m.geometry).map(m=>{m.computeWorldMatrix(true);const bb=m.getBoundingInfo().boundingBox;const v=bb.vectorsWorld.map(v=>V.TransformCoordinates(v,inv));return {name:m.name,minimum:[Math.min(...v.map(p=>p.x)),Math.min(...v.map(p=>p.y)),Math.min(...v.map(p=>p.z))],maximum:[Math.max(...v.map(p=>p.x)),Math.max(...v.map(p=>p.y)),Math.max(...v.map(p=>p.z))]};});
   const clone=w.scene.getTransformNodeByName('muzzle-camera-real-weapon');clone.computeWorldMatrix(true);const meshes=clone.getChildMeshes();for(const m of meshes)m.computeWorldMatrix(true);
   return {level:q.core.level.id,shotTime:s.time,origin:s.origin,point:s.point,telemetry:w.flightTelemetry,bullet:{position:w.bullet.position.asArray(),visible:w.bullet.isEnabled(),mesh:w.bullet.name},camera:w.cinematicCamera.position.asArray(),cameraTarget:w.cinematicCamera.getTarget().asArray(),gunProxy:{position:clone.position.asArray(),rotation:clone.rotationQuaternion.asArray(),bounds:meshes.map(m=>({name:m.name,min:m.getBoundingInfo().boundingBox.minimumWorld.asArray(),max:m.getBoundingInfo().boundingBox.maximumWorld.asArray()}))},sourceBounds:src};
  });
  const file=out.replace('.json',`-L${level}-time0.png`);await p.screenshot({path:file});probe.screenshot=file;r.probes.push(probe);
  await p.evaluate(()=>{window.__muzzleCapture=false;window.__KS_QA__.core.paused=false;window.__KS_QA__.world.cancelBulletCam();});
 }
 r.passed=r.errors.length===0;
}catch(e){r.passed=false;r.error=String(e);process.exitCode=1;}
finally{fs.writeFileSync(out,JSON.stringify(r,null,2));await b.close();console.log(JSON.stringify({passed:r.passed,error:r.error,errors:r.errors,probes:r.probes.map(p=>({level:p.level,time:p.shotTime,screenshot:p.screenshot})),out}));}

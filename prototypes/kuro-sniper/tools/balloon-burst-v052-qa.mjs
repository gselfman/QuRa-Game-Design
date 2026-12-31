import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out='qa/v052/balloon-burst';fs.mkdirSync(out,{recursive:true});
const report={errors:[],limits:['Effect isolated in the real level scene; this verifies burst geometry and appearance, not the rejected hen artwork.']};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const p=await browser.newPage({viewport:{width:1200,height:800}});
 await p.addInitScript(()=>{localStorage.setItem('ks-settings',JSON.stringify({sound:false,low:false}));localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:false,bulletCam:false}));});
 p.on('pageerror',e=>report.errors.push(String(e)));
 await p.goto(process.env.KS_QA_URL||'http://127.0.0.1:5195/?qa=1');
 await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});
 await p.evaluate(()=>{const q=window.__KS_QA__;q.start(10);q.freeze(true);q.world.engine.stopRenderLoop();document.querySelector('#app').style.visibility='hidden';document.querySelector('canvas').style.visibility='visible';});
 report.geometry=await p.evaluate(async()=>{
  const{world:w,core:c}=window.__KS_QA__,t=c.targets[0],V=w.camera.position.constructor;
  for(const a of w.actors){a.root.setEnabled(false);a.targetRoot.setEnabled(false);a.station.setEnabled(false);a.halo.setEnabled(false)}
  w.impactBurst(t.id);w.camera.position.set(t.x,t.y,w.level.distanceM-2.1);w.camera.minZ=.01;w.camera.maxZ=5000;w.camera.fov=.65;w.camera.setTarget(new V(t.x,t.y,w.level.distanceM));w.scene.activeCamera=w.camera;
  await w.scene.whenReadyAsync();w.scene.render();
  const strips=w.particles.filter(p=>p.mesh.metadata?.effect==='elastic-latex-recoil').map(({mesh:m})=>{
   const indices=m.getIndices(),edges=new Map();for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){const a=indices[i+k],b=indices[i+(k+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(key,(edges.get(key)||0)+1)}
   m.computeWorldMatrix(true);const box=m.getBoundingInfo().boundingBox;return{vertices:m.getTotalVertices(),triangles:indices.length/3,closed:[...edges.values()].every(n=>n===2),depth:box.maximum.z-box.minimum.z};
  });return{strips,neck:w.particles.filter(p=>p.mesh.metadata?.effect==='torn-balloon-neck').length,pressureRings:w.scene.meshes.filter(m=>m.name==='balloon-pressure-wave').length};
 });
 assert.equal(report.geometry.strips.length,16);assert.equal(report.geometry.neck,1);assert.equal(report.geometry.pressureRings,0);assert(report.geometry.strips.every(x=>x.closed&&x.depth>.005));
 report.captures=[];
 for(const dt of [0,.08,.2]){
  await p.evaluate(dt=>{const w=window.__KS_QA__.world;for(const p of w.particles){p.age+=dt;p.velocity.y-=dt*2.4;p.mesh.position.addInPlace(p.velocity.scale(dt));p.mesh.rotation.z+=dt*p.spin;p.mesh.visibility=Math.max(0,1-p.age/p.life)}w.scene.render();},dt);
  const file=`${out}/burst-${Math.round(dt*1000)}ms.png`;await p.screenshot({path:file});report.captures.push(file);
 }
 assert.equal(report.errors.length,0);report.passed=true;
}catch(error){report.passed=false;report.error=String(error);process.exitCode=1;}
finally{fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report));}

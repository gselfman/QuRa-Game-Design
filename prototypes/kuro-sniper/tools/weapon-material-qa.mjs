import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const base=process.env.KS_QA_URL || 'http://127.0.0.1:5201/?qa=1';
const out=process.env.KS_QA_REPORT || 'qa/v051/weapon-material-report.json';
fs.mkdirSync(path.dirname(out),{recursive:true});
const r={base,startedAt:new Date().toISOString(),errors:[],families:[],limits:['Original decorative 3D game props, not factory CAD or a firearms simulation.','Browser render/compile/texture and geometry checks; visual acceptance remains subjective.']};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try {
 const ctx=await b.newContext({viewport:{width:1600,height:900},deviceScaleFactor:1,locale:'ru-RU'});
 await ctx.addInitScript(()=>{localStorage.setItem('ks-language','ru');localStorage.setItem('ks-settings',JSON.stringify({sound:false,volume:0,low:false}));localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:false,musicVolume:0,bulletCam:false,difficulty:'standard',position:'balanced',closedEye:false}));});
 const p=await ctx.newPage();
 p.on('pageerror',e=>r.errors.push(String(e)));
 p.on('console',m=>{if(m.type()==='error')r.errors.push(m.text());});
 p.on('response',x=>{if(x.status()>=400)r.errors.push(`${x.status()} ${x.url()}`);});
 await p.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});
 await p.evaluate(()=>{const q=window.__KS_QA__;q.start(1);q.freeze(true);q.ads(false);});
 await p.waitForTimeout(300);
 await p.screenshot({path:out.replace('.json','-before.png')});
 const apply=await p.evaluate(async()=>{
  const q=window.__KS_QA__,w=q.world;
  const before={meshes:w.weaponScene.meshes.length,vertices:w.weaponScene.meshes.reduce((n,m)=>n+m.getTotalVertices(),0),textures:w.weaponScene.textures.length};
  const mod=await import('/src/weapon-finish.ts');
  const first=mod.applyWeaponFinish(w.weaponScene,w.guns);
  await Promise.all(w.weaponScene.materials.filter(m=>m.getClassName()==='PBRMaterial').map(m=>m.forceCompilationAsync(w.weaponScene.meshes.find(x=>x.material===m))));
  const after={meshes:w.weaponScene.meshes.length,vertices:w.weaponScene.meshes.reduce((n,m)=>n+m.getTotalVertices(),0),textures:w.weaponScene.textures.length};
  const second=mod.applyWeaponFinish(w.weaponScene,w.guns);
  const again=w.weaponScene.textures.length;
  return {before,after,first,second,idempotent:again===after.textures};
 });
 assert.equal(apply.before.meshes,apply.after.meshes);assert.equal(apply.before.vertices,apply.after.vertices);assert.equal(apply.idempotent,true);assert.equal(apply.first.families,6);assert.equal(apply.first.extraMeshes,0);assert.equal(apply.first.textures,9);r.apply=apply;
 for(const level of [1,3,5,7,9,11]){
  await p.evaluate(level=>{const q=window.__KS_QA__;q.start(level);q.freeze(true);q.ads(false);},level);
  await p.waitForTimeout(250);
  const stats=await p.evaluate(()=>{
   const w=window.__KS_QA__.world;
   const mats=[...new Set(w.gun.getChildMeshes().map(m=>m.material).filter(Boolean))];
   return {level:window.__KS_QA__.core.level.id,family:window.__KS_QA__.core.loadout.family,meshes:w.gun.getChildMeshes().length,materials:mats.map(m=>({name:m.name,kind:m.metadata?.quraWeaponSurface,roughness:m.roughness,metallic:m.metallic,bumpReady:m.bumpTexture?.isReady()??true,ormReady:m.metallicTexture?.isReady()??true,anisotropy:m.anisotropy?.intensity,clearCoat:m.clearCoat?.isEnabled?m.clearCoat.intensity:0})),finish:w.weaponScene.metadata.quraWeaponFinish};
  });
  assert(stats.materials.every(m=>m.kind&&m.bumpReady&&m.ormReady));
  assert(stats.materials.filter(m=>m.kind==='rubber').every(m=>m.metallic===0&&m.roughness>.9));
  assert(stats.materials.filter(m=>m.kind==='walnut').every(m=>m.metallic===0&&m.clearCoat<.1));
  r.families.push(stats);
  await p.screenshot({path:out.replace('.json',`-${stats.family}.png`)});
 }
 assert.equal(new Set(r.families.map(x=>x.family)).size,6);
 assert.equal(r.errors.length,0);
 r.passed=true;
} catch(e){r.passed=false;r.error=String(e);process.exitCode=1;}
finally{r.finishedAt=new Date().toISOString();fs.writeFileSync(out,JSON.stringify(r,null,2));await b.close();console.log(JSON.stringify({passed:r.passed,error:r.error,errors:r.errors,families:r.families.map(x=>x.family),out}));}

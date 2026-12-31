import {chromium} from '@playwright/test';
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const base=process.env.QURA_AUDIO_QA_URL||'http://127.0.0.1:5195/';
const out=process.env.QURA_AUDIO_QA_REPORT||'qa/v052/audio-runtime.json';
fs.mkdirSync(path.dirname(out),{recursive:true});
// Historical code is only an offline acoustic comparison; never replaces live code.
const previous=execFileSync('git',['show','ad6ed37:prototypes/kuro-sniper/src/audio.ts'],{encoding:'utf8'});
const previousJS=ts.transpileModule(previous,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace(/import\s*\{\s*assetUrl\s*\}\s*from\s*["']\.\/asset-url["'];?/, 'const assetUrl=p=>new URL(p,location.origin).href;');
const report={base,checks:[],errors:[],failedRequests:[],subjectiveListening:'unverified: Sound audition explicitly reports that this model cannot receive audio input',syntheticContext:true};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const p=await browser.newPage();p.on('pageerror',e=>report.errors.push(String(e)));p.on('response',x=>{if(x.status()>=400)report.failedRequests.push(`${x.status()} ${x.url()}`)});
 await p.goto(new URL('kuro-prototype-info.json',base).href);await p.locator('body').click();
 const loaded=await p.evaluate(async previousJS=>{
  const {AudioDirector}=await import('/src/audio.ts');window.AudioV052=AudioDirector;
  const url=URL.createObjectURL(new Blob([previousJS],{type:'text/javascript'}));window.AudioV051=(await import(url)).AudioDirector;URL.revokeObjectURL(url);
  const a=new AudioDirector();window.audioFixture=a;a.start();a.setLevelTheme(1);
  const until=Date.now()+30000;while((!a.samples['hen-complaint-3']||!a.samples['hen-idle']||!a.samples['theme-01'])&&Date.now()<until)await new Promise(r=>setTimeout(r,30));
  return {state:a.ctx.state,files:Object.keys(a.samples).filter(x=>x.startsWith('hen-')),physiologyBus:!!a.physiologyBus,physiologyVolume:a.physiologyVolume,failures:a.loadFailures,durations:[1,2,3].map(i=>a.samples['hen-complaint-'+i]?.duration)};
 },previousJS);
 assert.equal(loaded.state,'running');assert.equal(loaded.failures.length,0);assert(loaded.physiologyBus&&loaded.durations.every(x=>x>=2.6));assert(loaded.files.includes('hen-idle'));report.checks.push({name:'new hen reactions and physiology bus unlock and decode',passed:true,result:loaded});
 const dynamics=await p.evaluate(async()=>{
  async function render(Class,pulse,holding,phone=false,mute=false){
   const ctx=new OfflineAudioContext(1,44100*12,44100),a=new Class();a.ctx=ctx;a.master=ctx.createGain();a.output=ctx.createGain();a.output.gain.value=.38;a.master.connect(a.output);
   if('physiologyVolume' in a){a.physiologyBus=ctx.createGain();a.physiologyBus.gain.value=a.physiologyVolume;a.physiologyBus.connect(a.output);if(mute)a.setPhysiologyVolume(0)}
   if(phone){const hp=ctx.createBiquadFilter(),lp=ctx.createBiquadFilter();hp.type='highpass';hp.frequency.value=100;lp.type='lowpass';lp.frequency.value=3200;a.output.connect(hp);hp.connect(lp);lp.connect(ctx.destination);}else a.output.connect(ctx.destination);
   a.running=true;a.aiming=true;a.noise=()=>{};const tasks=[];for(let t=.02;t<11.9;t+=.1)tasks.push(ctx.suspend(t).then(()=>{a.updatePhysiology(pulse,holding,100,true);a.tick(ctx.currentTime,pulse,true);return ctx.resume()}));
   const rendering=ctx.startRendering();await Promise.all(tasks);const data=(await rendering).getChannelData(0);let sum=0,tail=0,peak=0;for(let i=0;i<data.length;i++){sum+=data[i]*data[i];peak=Math.max(peak,Math.abs(data[i]));if(i>22050)tail+=data[i]*data[i]}
   return{rms:Math.sqrt(sum/data.length),tailRMS:Math.sqrt(tail/(data.length-22051)),peak,breaths:a.physiologyEvents.breaths,heartbeats:a.physiologyEvents.heartbeats};
  }
  return{oldCalm:await render(window.AudioV051,72,false),newCalm:await render(window.AudioV052,72,false),oldHeld:await render(window.AudioV051,72,true),newHeld:await render(window.AudioV052,72,true),newStress:await render(window.AudioV052,120,false),newPhoneHeld:await render(window.AudioV052,72,true,true),newPhoneBreath:await render(window.AudioV052,72,false,true),newMuted:await render(window.AudioV052,72,false,false,true)};
 });
 report.offlineMeasurements=dynamics;
 assert(dynamics.newCalm.rms>dynamics.oldCalm.rms*3);assert(dynamics.newHeld.rms>dynamics.oldHeld.rms*3);assert(dynamics.newStress.rms>dynamics.newCalm.rms);assert(dynamics.newStress.breaths>dynamics.newCalm.breaths);assert.equal(dynamics.newHeld.breaths,0);assert(dynamics.newHeld.heartbeats>0);assert(dynamics.newPhoneHeld.rms>.0005);assert(dynamics.newPhoneBreath.rms>dynamics.newPhoneHeld.rms);assert(dynamics.newMuted.tailRMS<.00001);assert(Object.values(dynamics).every(x=>x.peak<.95));report.checks.push({name:'measurably audible breath and heartbeat, including 100Hz speaker proxy; hold and independent mute work',passed:true,result:dynamics});
 const hen=await p.evaluate(async()=>{const a=window.audioFixture,samples=[];const sample=a.sample.bind(a);a.sample=(name,...args)=>{samples.push(name);return sample(name,...args)};const before=a.henEvents.complaints;a.play('hit');const hitAlone=a.henEvents.complaints;a.play('hen-complaint','ryaba');a.play('hen-complaint','ryaba');const immediate=a.henEvents.complaints;await new Promise(r=>setTimeout(r,220));a.play('hen-complaint','fighter');await new Promise(r=>setTimeout(r,220));a.play('hen-complaint','glamour');return{before,hitAlone,immediate,after:a.henEvents.complaints,samples,active:a.active.size};});
 assert.equal(hen.hitAlone,hen.before);assert.equal(hen.immediate-hen.before,1);assert.equal(hen.after-hen.before,3);assert.deepEqual(hen.samples,['hen-complaint-1','hen-complaint-2','hen-complaint-3']);report.checks.push({name:'one natural complaint per explicit impact, three variations and no double hit cluck',passed:true,result:hen});
 const mixing=await p.evaluate(async()=>{const a=window.audioFixture;a.setMusicEnabled(true);a.setMusicVolume(.3);a.updatePhysiology(72,false,100,true);a.tick(4,72,true);a.updatePhysiology(72,false,100,true);await new Promise(r=>setTimeout(r,900));const aimed={music:a.musicBus.gain.value,physiology:a.physiologyBus.gain.value,breathNodes:a.breathNodes.size};a.updatePhysiology(72,true,100,true);await new Promise(r=>setTimeout(r,100));const heldNodes=a.breathNodes.size;a.setPhysiologyVolume(0);a.updatePhysiology(72,false,100,true);a.tick(5,72,true);await new Promise(r=>setTimeout(r,450));const muted=a.physiologyBus.gain.value;const musicAfter=a.musicBus.gain.value;a.set(false);const stopped={active:a.active.size,running:a.running};a.set(true);a.setPhysiologyVolume(.85);a.start();await new Promise(r=>setTimeout(r,100));const resumed={running:a.running,context:a.ctx.state,physiologyVolume:a.physiologyVolume,music:!!a.bedStem};a.stop();return{aimed,heldNodes,muted,musicAfter,stopped,resumed,failures:a.loadFailures}});
 report.realtimeMeasurements=mixing;
 assert(Math.abs(mixing.aimed.music-.114)<.002);assert.equal(mixing.heldNodes,0);assert(mixing.muted<.0001);assert(mixing.musicAfter>.1);assert.equal(mixing.stopped.active,0);assert(!mixing.stopped.running);assert(mixing.resumed.running&&mixing.resumed.music);assert.equal(mixing.failures.length,0);report.checks.push({name:'music yields to aimed physiology; breath fades on hold; separate slider does not mute music; master pause resumes cleanly',passed:true,result:mixing});
 assert.equal(report.errors.length,0);assert.equal(report.failedRequests.length,0);report.passed=true;
}catch(e){report.passed=false;report.failure=String(e);process.exitCode=1;}
finally{fs.writeFileSync(out,JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,errors:report.errors,failedRequests:report.failedRequests,failure:report.failure,out}));}

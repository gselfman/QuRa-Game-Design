import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const out=process.env.QURA_AUDIO_REPORT||'qa/v051/production-audio.json';
const report={url:process.env.KS_QA_URL||'http://127.0.0.1:5193/?qa=1',levels:[],errors:[],subjectiveListening:false,syntheticProfile:true};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--ignore-gpu-blocklist']});
try{
 const ctx=await b.newContext({viewport:{width:1280,height:800},locale:'ru-RU'});
 await ctx.addInitScript(()=>{localStorage.setItem('ks-settings',JSON.stringify({sound:true,volume:38,low:false}));localStorage.setItem('ks-expedition-prefs',JSON.stringify({music:true,musicVolume:30,bulletCam:false}));});
 const p=await ctx.newPage();p.on('pageerror',e=>report.errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`)});
 await p.goto(report.url,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__KS_QA__?.world?.ready,undefined,{timeout:120000});await p.locator('#start').click();
 for(let level=1;level<=11;level++){
  await p.evaluate(level=>{const q=window.__KS_QA__;q.start(level);q.core.quiet=true;q.world.bulletFollowEnabled=false;q.audio.set(true,.38);q.audio.setMusicEnabled(true);q.audio.setMusicVolume(.3);q.audio.start();},level);
  await p.waitForFunction(()=>{const a=window.__KS_QA__.audio;return a.samples[a.themeKey]&&a.bedStem&&a.bedStem.source.buffer===a.samples[a.themeKey]},undefined,{timeout:20000});
  const a=await p.evaluate(()=>{const q=window.__KS_QA__,a=q.audio;return{level:q.core.level.id,theme:a.themeKey,seconds:a.samples[a.themeKey].duration,loop:a.bedStem.source.loop,playing:a.running,context:a.ctx.state,physiology:a.physiology,failures:a.loadFailures,decodedThemes:Object.keys(a.samples).filter(x=>x.startsWith('theme-')).length,nature:!!a.samples.nature};});
  assert.equal(a.context,'running');assert(a.loop&&a.playing);assert(a.physiology.active);assert(a.seconds>15);assert.equal(a.failures.length,0);assert(a.decodedThemes<=3);report.levels.push(a);
 }
 assert.equal(new Set(report.levels.map(l=>l.theme)).size,11);
 await p.keyboard.down('Shift');await p.waitForTimeout(70);assert(await p.evaluate(()=>window.__KS_QA__.audio.physiology.holding));await p.keyboard.up('Shift');
 await p.keyboard.press('Escape');await p.waitForTimeout(70);report.pause=await p.evaluate(()=>({running:window.__KS_QA__.audio.running,active:window.__KS_QA__.audio.active.size,physiology:window.__KS_QA__.audio.physiology.active}));assert.equal(report.pause.running,false);assert.equal(report.pause.active,0);assert.equal(report.pause.physiology,false);
 assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.passed=false;report.failure=String(e);process.exitCode=1;}
finally{fs.writeFileSync(out,JSON.stringify(report,null,2));await b.close();console.log(JSON.stringify({passed:report.passed,levels:report.levels.length,errors:report.errors,failure:report.failure,out}));}

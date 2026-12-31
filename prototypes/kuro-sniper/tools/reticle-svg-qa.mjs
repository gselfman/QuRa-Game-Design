import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from '@playwright/test';
import {fieldReticle} from '../src/reticle-v052.mjs';

// Parses and renders generated reticles in a fresh browser document. Pure
// module output only: this never loads the game or changes gameplay state.
const out=process.env.QURA_RETICLE_QA_OUT||'qa/v052/reticle-validation';
fs.mkdirSync(out,{recursive:true});
const cases=[];
for(const diameter of [180,280,400,768])for(const fov of [.0007,.003,.02,.1,.4,.8])for(const distanceM of [10,25,120,350,1000,1300]){
 const input={diameter,fov,distanceM,flightTimeS:1.35,windCoupling:.35,unit:'м',assist:true,driftM:.2,dropM:.1};
 cases.push({input,svg:fieldReticle(input).svg});
}
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const report={cases:cases.length,errors:[],limits:['Synthetic isolated SVG document, no game state or player profile.','Checks XML validity, browser SVG geometry finiteness, and renders representative scales. Physical label semantics are covered by reticle-advice.test.mjs.']};
try{
 const p=await browser.newPage({viewport:{width:1280,height:960},deviceScaleFactor:1});
 p.on('pageerror',e=>report.errors.push(String(e)));
 await p.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#11201d;color:#eef6e6;font:12px system-ui}#probes{position:absolute;left:-2000px;top:0}#preview{display:grid;grid-template-columns:repeat(4,300px);gap:12px;padding:12px}figure{margin:0}svg{display:block;width:300px;height:260px;background:radial-gradient(ellipse at 50% 40%,#a2b197,#45583e);color:#15231b}svg path{fill:none;stroke:currentColor;stroke-width:1}svg text{fill:currentColor;font:9px system-ui}svg .impact-ghost{fill:none;stroke:#f3dd80}figcaption{padding:4px}</style><div id="probes"></div><main id="preview"></main>');
 report.validation=await p.evaluate(cases=>{
  const result={parsed:0,rendered:0,finiteBoxes:0,invalid:[]};
  for(const [index,c] of cases.entries()){
   const xml=`<svg xmlns="http://www.w3.org/2000/svg" width="${c.input.diameter}" height="${c.input.diameter}" viewBox="0 0 ${c.input.diameter} ${c.input.diameter}">${c.svg}</svg>`;
   const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
   if(doc.querySelector('parsererror')){result.invalid.push({index,input:c.input,error:doc.querySelector('parsererror').textContent});continue;}
   result.parsed++;
   const svg=document.importNode(doc.documentElement,true);document.querySelector('#probes').append(svg);
   for(const element of svg.querySelectorAll('path,text,circle')){
    const box=element.getBBox();
    if(![box.x,box.y,box.width,box.height].every(Number.isFinite)){result.invalid.push({index,input:c.input,error:'Non-finite browser bounding box'});break;}
    result.finiteBoxes++;
   }
   result.rendered++;svg.remove();
  }
  const previews=[0,12,24,36,48,60,72,84,96,108,120,143];
  for(const index of previews){
   const c=cases[index],figure=document.createElement('figure');
   figure.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${c.input.diameter} ${c.input.diameter}">${c.svg}</svg><figcaption>Ø ${c.input.diameter}px · FOV ${c.input.fov} · ${c.input.distanceM} m</figcaption>`;
   document.querySelector('#preview').append(figure);
  }
  return result;
 },cases);
 assert.deepEqual(report.validation.invalid,[]);assert.equal(report.validation.parsed,cases.length);assert.equal(report.validation.rendered,cases.length);assert(report.validation.finiteBoxes>cases.length);
 assert.deepEqual(report.errors,[]);
 await p.screenshot({path:path.join(out,'reticle-grid.png'),fullPage:true});report.passed=true;
}catch(error){report.passed=false;report.failure=String(error);process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify(report));}

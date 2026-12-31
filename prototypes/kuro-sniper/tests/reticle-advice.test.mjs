import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldReticle} from '../src/reticle-v052.mjs';
import {shotAdvice} from '../src/shot-advice.mjs';
import {shotDebrief} from '../src/bullet-flight.mjs';
const near=(actual,expected,tolerance=1e-8)=>assert(Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const exactFov=2*Math.atan(.03);
const base={diameter:600,fov:exactFov,distanceM:100,flightTimeS:2,windCoupling:.23};
function textMarks(svg,group){
 const inner=svg.match(new RegExp(`<g class="${group}">([\\s\\S]*?)<\\/g>`))?.[1]||'';
 return [...inner.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)].map(m=>({x:Number(m[1]),y:Number(m[2]),text:m[3]}));
}

test('MIL and metre ruler correspond to known target-plane geometry, not viewport percent decorations',()=>{
 const r=fieldReticle(base);
 // At 100 m the whole 600px field spans 6 m, so one metre is 100px,
 // and one milliradian spans 0.1m / 10px on this target plane.
 near(r.pxPerMetre,100);near(r.pxPerMil,10);
 const at200=fieldReticle({...base,distanceM:200});near(at200.pxPerMetre,50);near(at200.pxPerMil,10);
 const at1000=fieldReticle({...base,distanceM:1000});near(at1000.pxPerMetre,10);near(at1000.pxPerMil,10);
});

test('changing FOV and lens diameter scales the physical projection without changing a metre into an angular label',()=>{
 const r=fieldReticle(base),zoomed=fieldReticle({...base,fov:2*Math.atan(.015)}),larger=fieldReticle({...base,diameter:900});
 near(zoomed.pxPerMil/r.pxPerMil,2);near(zoomed.pxPerMetre/r.pxPerMetre,2);
 near(larger.pxPerMil/r.pxPerMil,1.5);near(larger.pxPerMetre/r.pxPerMetre,1.5);
 const oneMilMetres=r.pxPerMil/r.pxPerMetre;near(oneMilMetres,.1);
});

test('wind speed marks follow frozen flight time squared and the matching ammunition coupling',()=>{
 const r=fieldReticle(base);
 // In the game model a 1m/s crosswind with coupling .23 over 2s
 // moves the projectile .46m, equal to 46px in the known field above.
 near(r.windMetersPerSecondToPixels,46);
 const faster=fieldReticle({...base,flightTimeS:1});near(faster.windMetersPerSecondToPixels,11.5);
 const match=fieldReticle({...base,windCoupling:.23*.75});near(match.windMetersPerSecondToPixels,34.5);
 const far=fieldReticle({...base,distanceM:200});near(far.windMetersPerSecondToPixels,23);
});

test('actual supported FOV/range/lens combinations produce only finite SVG coordinates and bounded marks',()=>{
 for(const diameter of [180,280,400,768])for(const fov of [.0007,.003,.02,.1,.4,.8])for(const distanceM of [10,25,120,350,1000,1300]){
  const r=fieldReticle({diameter,fov,distanceM,flightTimeS:1.35,windCoupling:.35,unit:'м'});
  for(const key of ['pxPerMil','pxPerMetre','metreStep','windStep','windMetersPerSecondToPixels'])assert(Number.isFinite(r[key])&&r[key]>0,`${key} at ${diameter}/${fov}/${distanceM}`);
  assert(!/NaN|Infinity|undefined|null/.test(r.svg));
  assert(!/<script|onload=|onerror=|javascript:/i.test(r.svg));
  const paths=[...r.svg.matchAll(/<path[^>]* d="([^"]*)"/g)];assert(paths.length>0);
  for(const match of paths){const tokens=match[1].match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi)||[];assert(tokens.length>=2);assert(tokens.every(n=>Number.isFinite(Number(n))));}
  for(const mark of [...r.svg.matchAll(/\b(?:x|y|cx|cy)="([^"]+)"/g)]){const p=Number(mark[1]);assert(Number.isFinite(p));assert(p>=0&&p<=diameter,`${mark[0]} outside ${diameter}`);}
 }
});

test('high-zoom angular labels state the actual MIL distance of each tick without rounding distinct marks together',()=>{
 for(const fov of [2*Math.atan(.0003),.001,.003,.02]){
  const r=fieldReticle({...base,fov,distanceM:1000});
  const angular=textMarks(r.svg,'field-angular-marks');
  const horizontal=angular.filter(t=>t.y===288);
  assert(horizontal.length>0);
  for(const mark of horizontal){const actual=Math.abs(mark.x-300)/r.pxPerMil;near(Number(mark.text),actual,1e-6);}
  for(const mark of angular.filter(t=>t.x===312)){const actual=(mark.y-303)/r.pxPerMil;near(Number(mark.text),actual,1e-6);}
 }
});

test('high-zoom metre labels describe each physical tick with correct sign and sufficient precision',()=>{
 for(const fov of [2*Math.atan(.0003),.001,.003,.02,.4]){
  const r=fieldReticle({...base,fov,distanceM:1000});
  const marks=textMarks(r.svg,'field-metre-marks').filter(t=>t.y===449&&/^[+−]/.test(t.text));
  assert(marks.length>=2);
  for(const mark of marks){const actual=(mark.x-300)/r.pxPerMetre;near(Number(mark.text.replace('−','-')),actual,1e-6);}
 }
});

test('predicted impact ghost has physical drift/drop signs and never appears without assistance or outside the lens',()=>{
 const options={...base,driftM:.4,dropM:.25};
 assert(!fieldReticle(options).svg.includes('impact-ghost'));
 const withHelp=fieldReticle({...options,assist:true});
 const ghost=withHelp.svg.match(/<circle class="impact-ghost" cx="([^"]+)" cy="([^"]+)"/);assert(ghost);near(Number(ghost[1]),340);near(Number(ghost[2]),325);
 const opposite=fieldReticle({...options,assist:true,driftM:-.4,dropM:-.25}).svg.match(/<circle class="impact-ghost" cx="([^"]+)" cy="([^"]+)"/);near(Number(opposite[1]),260);near(Number(opposite[2]),275);
 assert(!fieldReticle({...base,assist:true,driftM:10}).svg.includes('impact-ghost'));
});

test('wind marks state the lateral speed that produces their physical offset at the current range and zoom',()=>{
 for(const diameter of [280,600,900])for(const fov of [.001,.003,.02,.1])for(const flightTimeS of [.3,1,2.4]){
  const r=fieldReticle({...base,diameter,fov,flightTimeS});
  const marks=textMarks(r.svg,'field-wind-marks').filter(t=>/^\d/.test(t.text));
  if(diameter<280||r.windStep>10){assert.equal(marks.length,0);continue;}
  assert(marks.length>=2);
  for(const mark of marks){const speed=Math.abs(mark.x-diameter/2)/r.windMetersPerSecondToPixels;near(Number(mark.text),speed,1e-6);}
 }
});

const localeWords={ru:['Левее','Правее','Выше','Ниже','см','м'],en:['Left','Right','Higher','Lower','cm','m'],es:['Izquierda','Derecha','Más alto','Más bajo','cm','m'],pt:['Esquerda','Direita','Mais alto','Mais baixo','cm','m'],de:['Links','Rechts','Höher','Tiefer','cm','m'],fr:['À gauche','À droite','Plus haut','Plus bas','cm','m'],zh:['向左','向右','向上','向下','厘米','米']};
const record=(x,y)=>({result:{kind:'miss'},debrief:{correctionX:x,correctionY:y}});

test('all seven locales express left/right and higher/lower corrections with the same signed meaning',()=>{
 for(const [locale,words] of Object.entries(localeWords)){
  const leftUp=shotAdvice(record(-.35,.62),locale);assert(leftUp.includes(words[0]));assert(leftUp.includes(words[2]));assert(leftUp.includes('35'));assert(leftUp.includes('62'));assert(leftUp.includes(words[4]));
  const rightDown=shotAdvice(record(1.25,-2.5),locale);assert(rightDown.includes(words[1]));assert(rightDown.includes(words[3]));assert(rightDown.includes('1.3'));assert(rightDown.includes('2.5'));assert(rightDown.includes(words[5]));
  assert(!/undefined|NaN|Infinity/.test(leftUp+rightDown));
 }
});

test('friendly-hen warning and a real bullseye take priority over numeric feedback',()=>{
 for(const locale of Object.keys(localeWords)){
  const miss=shotAdvice(record(-.35,.62),locale);
  const hen=shotAdvice({...record(-.35,.62),result:{kind:'hen',center:true}},locale);
  const bullseye=shotAdvice({...record(-.35,.62),result:{kind:'target',center:true}},locale);
  assert(hen.length>5&&bullseye.length>5);assert.notEqual(hen,miss);assert.notEqual(bullseye,miss);assert.notEqual(hen,bullseye);
  assert(!hen.includes('35'));assert(!bullseye.includes('35'));
 }
});

test('missing records stay silent, missing references advise searching, and tiny errors stay inside the feedback deadband',()=>{
 for(const locale of Object.keys(localeWords)){
  assert.equal(shotAdvice(null,locale),'');
  const search=shotAdvice({result:{kind:'miss'},debrief:null},locale);assert(search.length>5);assert(!/\d/.test(search));
  const within=shotAdvice(record(.01,-.01),locale);const center=shotAdvice({result:{kind:'target',center:true}},locale);assert.equal(within,center);
  assert.notEqual(shotAdvice(record(.011,0),locale),center);
 }
 assert.equal(shotAdvice(record(-.35,.62),'unknown'),shotAdvice(record(-.35,.62),'en'));
});

test('a hidden unsolved paintball opponent cannot become the reference for a miss even when nearest',()=>{
 const targets=[{id:'secret',x:1.41,y:.6,paintball:true,hidden:true,solved:false},{id:'visible',x:3,y:.8,paintball:true,hidden:false,solved:false}];
 const before=structuredClone(targets);const d=shotDebrief({x:1.4,y:.6},targets,{kind:'miss'});
 assert.equal(d.targetId,'visible');assert.equal(d.targetX,3);near(d.correctionX,1.6);assert.deepEqual(targets,before);
});

test('if every unsolved opponent is hidden, the debrief gives no coordinates and every locale asks the player to search',()=>{
 const hidden=[{id:'secret-left',x:-1,y:.8,paintball:true,hidden:true,solved:false},{id:'secret-right',x:2,y:.8,paintball:true,hidden:true,solved:false}];
 for(const point of [{x:-1,y:.8},{x:2,y:.8},{x:0,y:.8}]){
  const debrief=shotDebrief(point,hidden,{kind:'miss'});assert.equal(debrief,null);
  for(const locale of Object.keys(localeWords)){const advice=shotAdvice({result:{kind:'miss'},debrief},locale);assert(!advice.includes('secret'));assert(!/\d/.test(advice));}
 }
});

test('an actual hit may retain its own reference after hiding, but cannot reveal a different closer hidden opponent',()=>{
 const targets=[{id:'other-secret',x:.01,y:.8,paintball:true,hidden:true,solved:false},{id:'known-hit',x:.2,y:.8,paintball:true,hidden:true,solved:true}];
 const d=shotDebrief({x:0,y:.8},targets,{kind:'target',targetId:'known-hit'});assert.equal(d.targetId,'known-hit');near(d.correctionX,.2);
 const snapshot=structuredClone(d);targets[1].x=100;targets[1].y=30;assert.deepEqual(d,snapshot,'numeric feedback freezes the arrival reference rather than tracking an opponent afterward');
});

test('already solved unrelated targets are ignored while ordinary campaign disks remain valid references',()=>{
 const targets=[{id:'cleared',x:0,y:.8,solved:true},{id:'disk',x:1,y:.8,solved:false}];
 const d=shotDebrief({x:.01,y:.8},targets,{kind:'miss'});assert.equal(d.targetId,'disk');near(d.correctionX,.99);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameCore} from '../src/game.mjs';
const balance=JSON.parse(fs.readFileSync(new URL('../src/balance.json',import.meta.url)));
const dt=1/120;
function make(level=11,options={}){
 const events=[];let g;
 g=new GameCore(balance,e=>events.push({...e,at:g.time}));
 g.configure({seed:'duel-reaction-0',...options});g.start(level);g.counter=null;
 return {g,events};
}
function advance(g,seconds,inspect=()=>{}){for(let left=seconds;left>1e-8;left-=dt){g.update(Math.min(dt,left));inspect(g);}}

test('prevailing wind never reverses during a full stage, while seeded gusts remain observable',()=>{
 for(const level of [3,5,9,10,11])for(let seed=0;seed<12;seed++){
  const {g}=make(level,{seed:'weather-'+seed});const speeds=[];
  for(let t=0;t<=210;t+=.25){g.time=t;speeds.push(g.windMps);}
  assert(speeds.every(x=>Number.isFinite(x)&&Math.sign(x)===Math.sign(speeds[0])));
  assert(Math.max(...speeds.map(Math.abs))-Math.min(...speeds.map(Math.abs))>.06);
  assert([90,270].includes(g.windBearingDeg));
 }
 const a=make(9,{seed:'same-weather'}).g,b=make(9,{seed:'same-weather'}).g;
 for(const time of [0,5,11,45,120,200]){a.time=b.time=time;assert.equal(a.windMps,b.windMps);assert.equal(a.windBearingDeg,b.windBearingDeg);}
});

test('a normal forest launch is telegraphed, is singular, and permits at least 2.9s until a new capsule reaches the player',()=>{
 const {g,events}=make();g.setCover(true);advance(g,8.3);g.setCover(false);const exposed=g.time;
 advance(g,1.64);assert.equal(g.incoming.length,0);assert.equal(g.playerHealth,3);assert(g.paintThreat);
 advance(g,1.2);assert.equal(g.playerHealth,3);
 advance(g,.25);
 const warning=events.find(e=>e.type==='paint-warning'),fire=events.find(e=>e.type==='paint-fire');
 assert(warning&&fire);assert(fire.at-warning.at>=1.64);
 assert(fire.at-exposed>=1.64);
 assert.equal(fire.flightS,1.35);
 assert(fire.at+fire.flightS-exposed>=2.98);
 assert(events.filter(e=>e.type==='paint-fire').length<=1);
});

test('cover observation still shows glints and exposed hens, without acquiring the protected player',()=>{
 const {g,events}=make();g.setCover(true);let glints=0,exposures=0;
 advance(g,35,()=>{glints+=g.targets.filter(t=>t.glint>0).length;exposures+=g.targets.filter(t=>!t.hidden).length;assert.equal(g.incoming.length,0);assert.equal(g.paintThreat,null);});
 assert(glints>0&&exposures>0);assert.equal(g.playerHealth,3);
 assert(!events.some(e=>e.type==='paint-fire'));
 assert.equal(g.fire({x:0,y:1.5,z:0},{x:0,y:0,z:1}),false);
});

test('cover cancels acquisition, not an already airborne physical capsule or health damage after unsafe re-exposure',()=>{
 const {g,events}=make();g.time=8.3;g.update(0);assert(g.paintThreat);
 g.setCover(true);assert.equal(g.paintThreat,null);assert(events.some(e=>e.type==='paint-lost'&&e.reason==='cover'));
 g.setCover(false);g.update(0);assert(g.paintThreat);assert(g.paintThreat.remaining>=1.65);
 g.incoming=[{id:'airborne-before-cover',targetId:'C01',remaining:.025,flightS:1.35,willHit:true,from:{x:1,y:1,z:120},to:{x:0,y:1.45,z:0}}];
 g.setCover(true);g.setCover(false);assert(g.peekGraceRemaining>0);
 advance(g,.03);assert.equal(g.playerHealth,2,'peek grace delays NEW acquisition; it is not an invincibility toggle');
});

test('an attacker that hides or is solved abandons its pending shot rather than firing through cover',()=>{
 for(const reason of ['concealed','solved']){
  const {g,events}=make();g.time=8.6;g.update(0);const t=g.target(g.paintThreat.targetId);
  if(reason==='solved')t.solved=true;else g.time=13.3;
  g.updatePaintballThreat(3);
  assert.equal(g.paintThreat,null);assert.equal(g.incoming.length,0);
  assert(events.some(e=>e.type==='paint-lost'&&e.reason===reason));
 }
});

test('ordinary enemy accuracy produces real lateral near misses, not a cosmetic coin flip on lens opacity',()=>{
 let hits=0,misses=0;
 for(let seed=0;seed<2000;seed++){
  const {g}=make(11,{seed:'body-accuracy-'+seed});g.time=8.6;g.update(0);const duration=g.paintThreat.remaining;g.time+=duration;g.updatePaintballThreat(duration);
  assert.equal(g.incoming.length,1);const s=g.incoming[0];
  if(s.willHit){hits++;assert.equal(s.to.x,0)}else{misses++;assert(Math.abs(s.to.x)>=1.25);g.updateTactics(s.flightS);assert.equal(g.playerHealth,3);}
 }
 assert(hits>900&&hits<1100,`${hits}/2000 body hits`);assert.equal(hits+misses,2000);
});

test('normal natural volleys never overlap, use readable warnings and leave clean recovery gaps',()=>{
 const {g,events}=make();let maxIncoming=0;
 advance(g,70,()=>{maxIncoming=Math.max(maxIncoming,g.incoming.length);if(g.incoming.some(s=>s.remaining<.7))g.setCover(true);else if(g.covered&&!g.incoming.length)g.setCover(false);});
 assert(maxIncoming<=1);const shots=events.filter(e=>e.type==='paint-fire');assert(shots.length>=3);
 for(let i=1;i<shots.length;i++)assert(shots[i].at-shots[i-1].at>=4.79);
 assert.equal(g.playerHealth,3);
});

test('a player can finish the no-gear moving forest duel with finite physical projectiles and human-sized peek timings',()=>{
 for(const difficulty of ['standard','expert']){
  const {g,events}=make(11,{difficulty,seed:'physical-cover-route'});
  g.setCover(true);let phase='observe',age=0,targetId=null,guard=0,maxIncoming=0;
  while(g.state==='playing'&&guard++<120*180){
   if(phase==='observe'&&!g.shot&&g.cooldown<=0){
    const arrival=g.time+.55+g.level.flightTimeS;
    const candidate=g.targets.find((t,index)=>{const a=(arrival+index*2.45)%13.2;return !t.solved&&!t.hidden&&a>6&&a<12.5});
    if(candidate){targetId=candidate.id;phase='prepare';age=0;g.setCover(false);g.hold(true);}
   }else if(phase==='prepare'&&age>=.55){
    const t=g.target(targetId),index=g.targets.indexOf(t);
    if(!t||t.solved||t.hidden){phase='observe';g.setCover(true);continue;}
    const b=g.ballistics(),arrival=g.time+b.flightTimeS;
    const x=t.baseX+Math.sin(arrival*.45+index)*.28;
    const y=.8+Math.sin(arrival*1.1+index)*.025;
    const d={x:x-b.driftM,y:y-1.5+b.dropM,z:g.level.distanceM};const n=Math.hypot(d.x,d.y,d.z);
    assert(g.fire({x:0,y:1.5,z:0},{x:d.x/n,y:d.y/n,z:d.z/n}));
    phase='return';age=0;
   }else if(phase==='return'&&age>=.4){g.setCover(true);phase='observe';age=0;}
   g.update(dt);age+=dt;maxIncoming=Math.max(maxIncoming,g.incoming.length);
  }
  assert.equal(g.quiet,false);assert.equal(g.training,false);assert.equal(g.state,'won',`${difficulty}: ${g.hits}hits,${g.shots}shots,${g.failReason}`);
  assert.equal(g.hits,5);assert.equal(g.shots,5);assert.equal(g.ammo,7);assert.equal(g.magazines,24);assert.equal(g.playerHealth,3);assert(g.elapsedS<80);
  assert.equal(events.filter(e=>e.type==='hit').length,5);
  assert(maxIncoming<=(difficulty==='standard'?1:2));
 }
});

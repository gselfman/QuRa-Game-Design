import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameCore} from '../src/game.mjs';
import {shotPointAt,shotDebrief,flightPresentationSeconds} from '../src/bullet-flight.mjs';
const balance=JSON.parse(fs.readFileSync(new URL('../src/balance.json',import.meta.url)));
function start(level=1,expert=false,seed='flight-case') {
  const events=[],g=new GameCore(balance,e=>events.push(e));
  g.configure({seed,difficulty:expert?'expert':'standard'});g.start(level);g.counter=null;
  return {g,events};
}
test('flight sampler is identical to integrated physics at every step including Expert wind/drop',()=>{
  const {g}=start(9,true);g.time=2;
  g.fire({x:0,y:1.5,z:0},{x:0,y:0,z:1});
  const s=g.shot;
  assert.deepEqual(shotPointAt(s,0),s.origin);
  while(g.shot){g.update(1/120);assert.deepEqual(s.point,shotPointAt(s,s.time/s.duration));}
  assert.equal(g.lastShot,s);assert.equal(s.resolved,true);
  assert.deepEqual(s.debrief,shotDebrief(s.point,g.targets,s.result));
});
test('miss debrief uses actual target position at crossing and reverses the signed error',()=>{
  const d=shotDebrief({x:1.4,y:0.6},[{id:'near',x:1,y:0.8},{id:'far',x:4,y:2}],{kind:'miss'});
  assert.equal(d.targetId,'near');assert(Math.abs(d.offsetX-0.4)<1e-10);
  assert(Math.abs(d.offsetY+0.2)<1e-10);assert(Math.abs(d.correctionX+0.4)<1e-10);
  assert(Math.abs(d.correctionY-0.2)<1e-10);
});
test('a hit freezes its exact reference for the camera before hens fall or next round starts',()=>{
  const {g}=start();g.quiet=true;const t=g.targets[0];
  g.fire({x:t.x,y:t.y,z:0},{x:0,y:0,z:1});
  while(g.shot)g.update(1/120);
  const s=g.lastShot;assert.equal(s.result.kind,'target');
  assert.equal(s.debrief.targetId,t.id);assert.equal(s.debrief.gapM,0);
  for(let i=0;i<200;i++)g.update(1/120);
  assert.equal(s.debrief.targetX,t.baseX);assert.equal(s.debrief.targetY,0.88);
});
test('flight camera pacing is observable at 10m and bounded at long distance',()=>{
  assert(flightPresentationSeconds(10)>1.8);
  assert(flightPresentationSeconds(1000)>flightPresentationSeconds(10));
  assert(flightPresentationSeconds(1300)<=4.2);
});
test('normal forest encounter never launches an opening volley before eight seconds',()=>{
  const {g}=start(11);
  for(let i=0;i<950;i++)g.update(1/120);
  assert.equal(g.incoming.length,0);assert.equal(g.playerHealth,3);assert.equal(g.water,0);
  const hard=start(11,true).g;
  for(let i=0;i<240;i++)hard.update(1/120);
  assert(hard.playerHealth<3 || hard.incoming.length>0);
});
test('normal lens hits are sampled once at fifty percent, Expert splashes every unprotected hit',()=>{
  let splashes=0;
  for(let i=0;i<2000;i++){
    const {g,events}=start(11,false,'lens-'+i);g.time=10;
    g.incoming=[{id:'one',targetId:'C01',remaining:0,flightS:1.15,from:{x:0,y:1,z:120}}];
    g.updateTactics(0);
    assert.equal(g.playerHealth,2);
    splashes+=Number(events.find(e=>e.type==='player-hit')?.lensHit);
    assert(g.water<=0.42);
  }
  assert(splashes>900&&splashes<1100,`observed ${splashes}/2000`);
  const {g}=start(11,true);g.time=10;
  g.incoming=[{id:'hard',remaining:0,flightS:1.15,from:{x:0,y:1,z:120}}];g.updateTactics(0);
  assert.equal(g.water,0.5);
});
test('normal paintball lens gets a five second clean recovery window without hiding health damage',()=>{
  let g;
  for(let i=0;i<100;i++){
    g=start(11,false,'lens-'+i).g;g.time=10;
    g.incoming=[{id:'one',remaining:0,flightS:1.15,from:{x:0,y:1,z:120}}];g.updateTactics(0);
    if(g.water>0)break;
  }
  assert(g.water>0);const wet=g.water;
  g.incoming=[{id:'two',remaining:0,flightS:1.15,from:{x:0,y:1,z:120}}];g.updateTactics(0);
  assert.equal(g.water,wet);assert.equal(g.playerHealth,1);
  assert(g.lensShieldUntil>0);
  g.start(11);
  assert.equal(g.lensShieldUntil,0,'retry starts a new protection window instead of inheriting old clock');
});

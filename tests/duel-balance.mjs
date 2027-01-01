import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,HZ,STAGES,DURATION} from '../dist/duel-engine.js';
import {W,R} from '../dist/game.js';

// Estimate the next catch from the balls on screen, without looking ahead at collisions.
function interception(g,lead,error){
 let left=Infinity,x;
 for(const b of g.balls){
  if(b.dy<=0||b.y>g.py-R)continue;
  const speed=g.speed*(g.fire>0?1.19:b.pierce>0?1.15:1);
  const dt=(g.py-R-b.y)/(b.dy*speed);
  if(dt>=left)continue;
  left=dt;
  x=b.x+Math.min(dt,lead)*b.dx*speed;
  if(x<R)x=2*R-x;
  if(x>W-R)x=2*(W-R)-x
 }
 if(x!==undefined)return {x:x+error}
}

function play(seed,controls){
 const race=new Race(seed),pending=[];
 seed^=0x56789abc;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 let aimTicks=0;
 for(let i=0;i<HZ*DURATION;i++){
  const g=race.game;
  aimTicks=g.canAim?aimTicks+1:0;
  if(controls?.manual&&aimTicks===Math.round(HZ*.52)){
   const target=g.boss??g.boxes.find(b=>b.c===5)??g.boxes[0];
   const angle=Math.atan2(target.x-g.px+(rand()-.5)*40,g.launchY-target.y);
   pending.push({at:i+controls.delay,move:{launch:true,angle}})
  }
  if(controls&&i%controls.period===0&&g.phase==='live'){
   const move=interception(g,controls.lead,(2*rand()-1)*controls.error);
   if(move)pending.push({at:i+controls.delay,move})
  }
  race.step(pending[0]?.at===i?pending.shift().move:undefined);
  if(i%HZ===0){
   for(const b of race.game.balls)assert.ok([b.x,b.y,b.dx,b.dy].every(Number.isFinite));
   assert.ok(Number.isFinite(race.game.px));
   assert.ok(race.game.balls.length<=4)
  }
  if(race.done||!race.game.lives)break
 }
 const s=race.summary();
 assert.ok(Number.isSafeInteger(s.score)&&s.score>=0);
 assert.ok(s.stage>=1&&s.stage<=STAGES);
 assert.ok(s.lives>=0&&s.lives<=5);
 assert.ok(race.tick>0&&race.tick<=HZ*DURATION);
 if(s.done){
  assert.equal(s.stage,STAGES);
  assert.equal(race.game.kills,STAGES/3);
  assert.ok(s.lives>0&&s.score>0)
 }
 return {...s,seconds:race.tick/HZ}
}

test('seeded score courses support full clears and punish unattended play',t=>{
 // These are standalone practice runs with delayed, imprecise controls.
 const tiers={
  idle:null,
  novice:{delay:39,period:28,lead:.11,error:42},
  practiced:{delay:24,period:16,lead:.19,error:22,manual:true}
 };
 const count=20,results={};
 for(const [name,controls] of Object.entries(tiers)){
  const runs=Array.from({length:count},(_,i)=>play(91+i,controls));
  const avg=(key)=>Math.round(runs.reduce((sum,r)=>sum+r[key],0)/count);
  const stats=results[name]={
   clears:runs.filter(r=>r.done).length,
   lost:runs.filter(r=>!r.lives).length,
   middle:runs.filter(r=>r.stage>=4).length,boss:runs.filter(r=>r.stage===STAGES).length,
   broken:avg('broken'),score:avg('score'),seconds:avg('seconds')
  };
  t.diagnostic(name+' ('+count+' runs): '+JSON.stringify(stats))
 }
 assert.ok(results.idle.lost>0);
 assert.ok(results.novice.lost>0);
 assert.ok(results.practiced.clears>0);
 assert.ok(results.practiced.score>results.idle.score)
});

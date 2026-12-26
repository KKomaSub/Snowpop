import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createMatch,step,input,WIDTH,HEIGHT,PADDLE_Y,PADDLE_W,PADDLE_SPEED,BOSS_Y,BOSS_R,BOSS_SPEED,
 BALL_R,MAX_HP,MAX_LIVES,DURATION,MAX_ANGLE,BOOST_TIME,BOSS_CD,SLED_CD,SPIKE_DELAY,SPIKE_RADIUS
} from '../dist/duel-engine.js';

const dt=1/120;

const advance=(s,seconds)=>{
 for(let k=0;k<Math.round(seconds/dt);k++)step(s,dt)
};

test('duel authority accepts bounded controls only for each role',()=>{
 const s=createMatch();
 for(const role of ['boss','sled','invalid']){
  input(s,role,{x:Infinity,angle:NaN,skill:true,launch:1,hp:0,lives:0,winner:role});
  input(s,role,null)
 }
 assert.deepEqual(s,createMatch());
 input(s,'boss',{x:-99,angle:1,launch:true});
 assert.equal(s.bt,BOSS_R);assert.equal(s.ball,null);assert.equal(s.angle,0);
 input(s,'sled',{x:1e9,angle:-10});
 assert.equal(s.pt,WIDTH-PADDLE_W/2);assert.equal(s.angle,-MAX_ANGLE);
 const {bx,px}=s;step(s,dt);
 assert.ok(bx-s.bx>0&&bx-s.bx<BOSS_SPEED*dt);
 assert.ok(s.px-px>0&&s.px-px<=PADDLE_SPEED*dt);
 input(s,'sled',{launch:true});
 const b=structuredClone(s.ball);
 assert.ok(Math.abs(Math.atan2(b.dx,-b.dy)+MAX_ANGLE)<1e-6);
 input(s,'sled',{launch:true,angle:1});
 assert.deepEqual(s.ball,b)
});

test('ice warning marks the original position; dodging avoids damage, missing costs one heart',()=>{
 const s=createMatch();
 advance(s,2.5);assert.ok(s.ball);
 input(s,'boss',{skill:true});
 assert.equal(s.spike.x,s.px);
 assert.equal(s.bossCD,BOSS_CD);
 const dodged=structuredClone(s);
 input(dodged,'sled',{x:50});
 advance(dodged,SPIKE_DELAY);
 assert.equal(dodged.lives,MAX_LIVES);
 assert.equal(dodged.spike,null);
 assert.ok(dodged.events.some(e=>e.type==='strike'));
 advance(s,SPIKE_DELAY-dt);assert.equal(s.lives,MAX_LIVES);
 step(s,dt);
 assert.equal(s.lives,MAX_LIVES-1);
 assert.equal(s.ball,null);
 advance(s,1.6);assert.ok(s.ball);
 input(s,'boss',{skill:true});assert.equal(s.spike,null);
 s.ball.y=HEIGHT+BALL_R;s.ball.dy=420;step(s,dt);
 assert.equal(s.lives,MAX_LIVES-2);
 assert.equal(s.ball,null)
});

test('guided shots pierce gifts and gain one second of cooldown per gift',()=>{
 const s=createMatch();
 input(s,'sled',{launch:true,skill:true});
 assert.equal(s.boost,BOOST_TIME);assert.equal(s.sledCD,SLED_CD);
 advance(s,.9);input(s,'sled',{skill:true});
 assert.equal(s.boxes.length,createMatch().boxes.length-1);
 assert.ok(s.ball.dy<0);assert.ok(Math.abs(s.sledCD-(SLED_CD-1.9))<1e-6);
 advance(s,.2);
 assert.equal(s.hp,MAX_HP-1);assert.ok(s.ball.dy>0);
 const plain=createMatch();
 input(plain,'sled',{launch:true});
 advance(plain,.9);
 assert.ok(plain.ball.dy>0);
 advance(plain,.9);
 assert.ok(plain.perfect&&plain.ball.dy<0)
});

test('knockout, final life and timeout are decisive and cannot be undone',()=>{
 for(const [reason,winner] of [['ko','sled'],['time','boss'],['lives','boss']]){
  const s=createMatch();
  if(reason==='ko'){
   s.hp=1;s.ball={x:s.bx,y:BOSS_Y-BOSS_R-BALL_R,dx:0,dy:420}
  }else if(reason==='lives'){
   s.lives=1;s.ball={x:40,y:HEIGHT+BALL_R,dx:0,dy:420}
  }else s.t=DURATION-dt;
  step(s,dt);
  assert.equal(s.reason,reason);assert.equal(s.winner,winner);
  const result=structuredClone(s);
  input(s,'sled',{x:30,launch:true,skill:true});
  input(s,'boss',{x:30,skill:true});
  advance(s,1);
  assert.deepEqual(s,result)
 }
});

// Benchmark two opponents at similar reaction delays. No real client data.
// Vary only the sled's timing and precision, against the same evasive boss.
function duel(tier,seed){
 const s=createMatch(),queued=[];
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const [delay,period,error,lead,evade]=[
  [28,20,35,.07,.67],[20,13,25,.11,.85],[15,10,17,.14,.95]
 ][tier];
 let nextS=0,nextB=0,dodge;
 for(let k=0;k<DURATION*120&&!s.winner;k++){
  const b=s.ball;
  if(k>=nextS){
   let x,skill=false,angle,launch=false;
   if(!b){
    angle=Math.atan2(s.bx-s.px+(rand()-.5)*130,PADDLE_Y-BOSS_Y);
    launch=s.serve<1.1-rand()*.6;
   }else{
    skill=!s.sledCD&&rand()<[.16,.45,.9][tier]&&(tier<2||b.dy<0&&b.y>225);
    if(b.dy>0){
     const remaining=(PADDLE_Y-BALL_R-b.y)/b.dy;
     x=b.x+b.dx*Math.max(0,Math.min(remaining,lead))+(rand()*2-1)*error;
     if(x<BALL_R)x=2*BALL_R-x;
     if(x>WIDTH-BALL_R)x=2*(WIDTH-BALL_R)-x
    }
    if(s.spike){
     dodge??=rand()<evade;
     const mark=s.spike.x;
     if(dodge&&s.spike.wait<.74&&Math.abs((x??s.px)-mark)<SPIKE_RADIUS+12){
      const sign=mark<150?1:mark>WIDTH-150?-1:(x??s.px)>mark?1:-1;
      x=mark+sign*(SPIKE_RADIUS+14)
     }
    }else dodge=undefined
   }
   queued.push([k+delay,'sled',{x,skill,angle,launch}]);
   nextS=k+Math.round(period*(rand()*.5+.75))
  }
  if(k>=nextB){
   let x=s.bt,skill=false;
   if(b){
    if(b.dy<0&&rand()<.93){
     const aim=b.x+b.dx*.32;
     x=aim<s.bx-18?WIDTH:aim>s.bx+18?0:s.bv<0?0:WIDTH
    }else x=rand()*(WIDTH-2*BOSS_R)+BOSS_R;
    skill=!s.bossCD&&rand()<.35
   }
   queued.push([k+19,'boss',{x,skill}]);
   nextB=k+Math.round(22*(rand()*.5+.75))
  }
  for(let i=queued.length-1;i>=0;i--)if(queued[i][0]===k){
   const [,role,command]=queued.splice(i,1)[0];
   input(s,role,command)
  }
  step(s,dt)
 }
 return s
}

test('300 delayed-input duels produce wins on both sides and reward precision',()=>{
 const wins=[];
 for(let tier=0;tier<3;tier++){
  let count=0;
  for(let seed=91;seed<191;seed++){
   const s=duel(tier,seed);
   assert.ok(['sled','boss'].includes(s.winner));
   assert.ok(s.t>0&&s.t<=DURATION&&s.events.length<=16);
   assert.ok(s.hp>=0&&s.lives>=0);
   if(s.winner==='sled')count++
  }
  wins.push(count)
 }
 assert.ok(wins[0]<wins[1]&&wins[1]<wins[2],wins.join(','));
 assert.ok(wins[1]>=30&&wins[1]<=70,wins.join(','))
});

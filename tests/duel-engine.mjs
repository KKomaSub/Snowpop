import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createMatch,step,input,WIDTH,HEIGHT,PADDLE_Y,PADDLE_W,PADDLE_SPEED,BOSS_Y,BOSS_R,BOSS_SPEED,
 BALL_R,MAX_HP,MAX_LIVES,DURATION,MAX_ANGLE,BOOST_TIME,SPIKE_DELAY,SPIKE_RADIUS,
 GIFT_CD,GIFT_LIMIT,giftSpot,BOX_W,BOX_H,BOSS_NEED,SLED_NEED,movePlayers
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

test('movement prediction follows the server without advancing the rally or meters',()=>{
 const state=createMatch();
 const prediction={bx:state.bx,bt:state.bt,bv:state.bv,px:state.px,pt:state.pt};
 for(const x of [0,WIDTH,150,141,400,225]){
  input(state,'boss',{x});
  input(state,'sled',{x});
  prediction.bt=state.bt;prediction.pt=state.pt;
  for(let i=0;i<35;i++){
   movePlayers(prediction,dt);step(state,dt);
   for(const key of Object.keys(prediction))assert.equal(prediction[key],state[key])
  }
 }
 assert.equal(prediction.sledCharge,undefined);
 assert.equal(prediction.t,undefined)
});

test('a gift appears at the actual boss position, costs a cooldown, and cannot spawn on the ball',()=>{
 const s=createMatch(),before=structuredClone(s);
 const pos=giftSpot(s);
 assert.deepEqual(s,before);
 assert.equal(s.boxes.length,0);
 assert.equal(pos.x,s.bx);
 input(s,'sled',{gift:true});
 input(s,'boss',{gift:1});
 assert.equal(s.boxes.length,0);
 input(s,'boss',{gift:true,x:WIDTH,y:PADDLE_Y});
 assert.deepEqual(s.boxes,[{id:0,...pos,c:0}]);
 assert.deepEqual(s.events,[{type:'place',...pos,c:0}]);
 assert.equal(s.giftCD,GIFT_CD);
 assert.equal(giftSpot(s),null);
 input(s,'boss',{gift:true});assert.equal(s.boxes.length,1);
 s.serve=10;
 advance(s,GIFT_CD-dt);assert.equal(giftSpot(s),null);
 step(s,dt);
 const target=giftSpot(s);
 assert.equal(target.x,WIDTH-BOSS_R);
 s.ball={...target,dx:0,dy:-420};
 input(s,'boss',{gift:true});
 const placed=s.boxes.at(-1);
 assert.ok(Math.abs(placed.y-target.y)>BALL_R+BOX_H/2);
 assert.equal(s.bossCharge,0)
});

test('gifts never overlap and rotation grants no charge',()=>{
 const s=createMatch();
 s.serve=30;
 for(let i=0;i<GIFT_LIMIT;i++){
  input(s,'boss',{gift:true});
  advance(s,GIFT_CD)
 }
 assert.equal(s.boxes.length,GIFT_LIMIT);
 for(const g of s.boxes)for(const h of s.boxes){
  assert.ok(g===h||Math.abs(g.y-h.y)>=BOX_H||Math.abs(g.x-h.x)>=BOX_W)
 }
 assert.equal(giftSpot(s),null);
 input(s,'boss',{gift:true,x:0});
 assert.equal(s.giftCD,0);
 advance(s,1);
 input(s,'boss',{gift:true});
 assert.equal(s.boxes.length,GIFT_LIMIT);
 assert.equal(s.boxes[0].id,1);
 assert.equal(s.boxes.at(-1).id,GIFT_LIMIT);
 assert.equal(s.bossCharge,0);
 assert.equal(s.sledCharge,0)
});

test('three destroyed gifts earn one ice strike, never an automatic cast or a second stock',()=>{
 const s=createMatch();
 input(s,'sled',{launch:true,skill:true,sledCharge:SLED_NEED});
 input(s,'boss',{skill:true,bossCharge:BOSS_NEED});
 assert.equal(s.spike,null);assert.equal(s.boost,0);
 for(let i=1;i<=BOSS_NEED+1;i++){
  s.ball=null;s.serve=8;
  advance(s,GIFT_CD);
  input(s,'boss',{gift:true,skill:i<BOSS_NEED});
  assert.equal(s.spike,null);
  input(s,'sled',{launch:true});
  advance(s,.9);
  assert.equal(s.boxes.length,0);
  assert.equal(s.bossCharge,Math.min(i,BOSS_NEED));
  assert.equal(s.sledCharge,i*10)
 }
 input(s,'boss',{skill:true});
 assert.ok(s.spike);
 assert.equal(s.bossCharge,0);
 advance(s,.5);
 s.bossCharge=BOSS_NEED;
 input(s,'boss',{skill:true});
 assert.equal(s.bossCharge,BOSS_NEED);
 assert.ok(s.spike.wait<SPIKE_DELAY)
});

test('ice warning marks the original position; dodging avoids damage, missing costs one heart',()=>{
 const s=createMatch();
 s.bossCharge=BOSS_NEED;
 input(s,'boss',{skill:true});
 assert.equal(s.spike,null);
 advance(s,2.5);assert.ok(s.ball);
 input(s,'boss',{skill:true});
 assert.equal(s.spike.x,s.px);
 assert.equal(s.bossCharge,0);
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

test('returns, center hits and boss damage fill the sled meter; activation spends it once',()=>{
 const s=createMatch();
 const receive=offset=>{
  s.ball={x:s.px+offset,y:PADDLE_Y-BALL_R-1,dx:0,dy:420};
  step(s,dt)
 };
 receive(42);assert.equal(s.sledCharge,10);
 receive(0);assert.equal(s.sledCharge,30);
 advance(s,1.1);
 assert.equal(s.hp,MAX_HP-1);assert.equal(s.sledCharge,40);
 for(let i=0;i<5;i++)receive(0);
 assert.equal(s.sledCharge,SLED_NEED);assert.equal(s.boost,0);
 input(s,'sled',{skill:true});assert.equal(s.sledCharge,0);
 assert.equal(s.boost,BOOST_TIME);
 advance(s,.25);
 s.sledCharge=SLED_NEED;
 input(s,'sled',{skill:true});assert.equal(s.sledCharge,SLED_NEED);
 assert.ok(s.boost<BOOST_TIME);
 advance(s,BOOST_TIME-.25);
 assert.equal(s.boost,0)
});

test('guided shots pierce gifts, normal shots rebound',()=>{
 const s=createMatch();
 input(s,'boss',{gift:true});
 s.sledCharge=SLED_NEED;
 input(s,'sled',{skill:true});
 assert.equal(s.boost,0);
 input(s,'sled',{launch:true,skill:true});
 assert.equal(s.boost,BOOST_TIME);assert.equal(s.sledCharge,0);
 advance(s,.9);input(s,'sled',{skill:true});
 assert.equal(s.boxes.length,0);
 assert.ok(s.ball.dy<0);assert.equal(s.sledCharge,10);
 advance(s,.2);
 assert.equal(s.hp,MAX_HP-1);assert.ok(s.ball.dy>0);
 const plain=createMatch();
 input(plain,'boss',{gift:true});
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
  input(s,'boss',{x:30,skill:true,gift:true});
  advance(s,1);
  assert.deepEqual(s,result)
 }
});

// Benchmark two opponents at similar reaction delays. No real client data.
// Vary only the sled's timing and precision, against the same evasive boss.
function duel(tier,seed,stats){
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
    skill=s.sledCharge===SLED_NEED&&!s.boost&&rand()<[.16,.45,.9][tier]&&(tier<2||b.dy<0&&b.y>225);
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
   let x=s.bt,skill=false,gift=!b&&!s.giftCD;
   if(b){
    if(b.dy<0&&rand()<.93){
     const aim=b.x+b.dx*.32;
     x=aim<s.bx-18?WIDTH:aim>s.bx+18?0:s.bv<0?0:WIDTH
    }else x=rand()*(WIDTH-2*BOSS_R)+BOSS_R;
    // Prefer placing in the path of a rising ball, and cast before a difficult return.
    const incoming=b.dy<0&&b.y>330&&Math.abs(b.x+b.dx*.42-s.bx)<80;
    gift=!s.giftCD&&(incoming||rand()<.22);
    skill=s.bossCharge===BOSS_NEED&&!s.spike&&((b.dy>0&&b.y<235)||rand()<.12)
   }
   queued.push([k+19,'boss',{x,skill,gift}]);
   nextB=k+Math.round(22*(rand()*.5+.75))
  }
  for(let i=queued.length-1;i>=0;i--)if(queued[i][0]===k){
   const [,role,command]=queued.splice(i,1)[0];
   const {boost,spike}=s;
   input(s,role,command);
   if(!spike&&s.spike)stats.ice++;
   if(!boost&&s.boost)stats.stars++
  }
  step(s,dt)
 }
 stats.gifts+=s.giftSeq;
 return s
}

test('300 delayed-input duels produce wins on both sides and reward precision',t=>{
 const wins=[];
 for(let tier=0;tier<3;tier++){
  let count=0;
  const stats={gifts:0,ice:0,stars:0};
  for(let seed=91;seed<191;seed++){
   const s=duel(tier,seed,stats);
   assert.ok(['sled','boss'].includes(s.winner));
   assert.ok(s.t>0&&s.t<=DURATION&&s.events.length<=16);
   assert.ok(s.hp>=0&&s.lives>=0&&s.boxes.length<=GIFT_LIMIT);
   if(s.winner==='sled')count++
  }
  assert.ok(stats.gifts>0&&stats.ice>0&&stats.stars>0);
  assert.ok(stats.ice*BOSS_NEED<=stats.gifts);
  if(tier===1)t.diagnostic('Per medium round: '+stats.gifts/100+' gifts, '+stats.ice/100+' ice spikes, '+stats.stars/100+' boosts');
  wins.push(count)
 }
 t.diagnostic('Sled wins per 100 simulated rounds, increasing precision: '+wins.join(', '));
 assert.ok(wins[0]<wins[1]&&wins[1]<wins[2],wins.join(','));
 assert.ok(wins[1]>=40&&wins[1]<=60,wins.join(','))
});

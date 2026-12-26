import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createMatch,step,input,WIDTH,HEIGHT,PADDLE_Y,PADDLE_W,PADDLE_SPEED,BOSS_Y,BOSS_R,BOSS_SPEED,
 BALL_R,MAX_HP,MAX_LIVES,DURATION,MAX_ANGLE,BOOST_TIME,VOLLEY_DELAY,DROP_SPEED,DROP_RADIUS,
 GIFT_CD,GIFT_LIMIT,GIFT_BATCH,CHAIN_LIMIT,giftSpots,BOX_W,BOX_H,BOSS_NEED,SLED_NEED,movePlayers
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

test('tree opens with nine presents and two bombs, and each preview matches a three-pack',()=>{
 const s=createMatch(),before=structuredClone(s),spots=giftSpots(s);
 assert.deepEqual(s,before);
 assert.equal(s.boxes.length,9);
 assert.equal(s.boxes.filter(g=>g.c===5).length,2);
 assert.equal(spots.length,3);
 input(s,'sled',{gift:true});
 input(s,'boss',{gift:1});
 assert.deepEqual(s,before);
 input(s,'boss',{gift:true,x:WIDTH,y:PADDLE_Y});
 assert.deepEqual(s.boxes.slice(-3),spots.map((g,i)=>({id:i+9,...g})));
 assert.equal(s.giftCD,GIFT_CD);
 assert.deepEqual(giftSpots(s),[]);
 input(s,'boss',{gift:true});assert.equal(s.boxes.length,12);
 advance(s,GIFT_CD-dt);assert.deepEqual(giftSpots(s),[]);
 step(s,dt);
 const target=giftSpots(s)[0];s.ball={...target,dx:0,dy:-420};
 input(s,'boss',{gift:true});
 for(const g of s.boxes.slice(-3))assert.ok(Math.abs(g.x-target.x)>BALL_R+BOX_W/2||Math.abs(g.y-target.y)>BALL_R+BOX_H/2)
});

test('rotating at the cap never overlaps or charges meters, low stocks refill without a button',()=>{
 const s=createMatch();s.serve=40;
 for(let i=0;i<12;i++){
  input(s,'boss',{gift:true,x:i%2?0:WIDTH});
  assert.equal(s.boxes.length,Math.min(9+GIFT_BATCH*(i+1),GIFT_LIMIT));
  advance(s,GIFT_CD)
 }
 assert.equal(s.boxes.length,18);
 assert.equal(s.boxes[0].id,s.giftSeq-GIFT_LIMIT);
 for(const g of s.boxes)for(const h of s.boxes)assert.ok(g===h||Math.abs(g.y-h.y)>=BOX_H||Math.abs(g.x-h.x)>=BOX_W);
 s.boxes.length=0;advance(s,3.7);
 assert.equal(s.boxes.length,9);
 assert.equal(s.bossCharge,0);assert.equal(s.sledCharge,0);
 assert.equal(s.giftCD,0)
});

test('a volley converts three exposed boxes in distinct lanes, costs full charge and has a safe path',()=>{
 const s=createMatch();
 input(s,'sled',{launch:true,skill:true,sledCharge:100});
 input(s,'boss',{skill:true,bossCharge:BOSS_NEED});
 assert.equal(s.volley,null);assert.equal(s.boost,0);
 const old=s.boxes.slice();s.bossCharge=BOSS_NEED;
 input(s,'boss',{skill:true});
 assert.equal(s.bossCharge,0);
 assert.equal(s.boxes.length,old.length-3);
 const {drops}=s.volley;
 assert.equal(new Set(drops.map(d=>d.x)).size,3);
 for(const d of drops)assert.ok(old.some(g=>g.x===d.x&&g.y===d.y&&!s.boxes.includes(g)));
 const safe=Array.from({length:WIDTH},(_,i)=>i).some(x=>x>=PADDLE_W/2&&x<=WIDTH-PADDLE_W/2&&drops.every(d=>Math.abs(x-d.x)>DROP_RADIUS));
 assert.ok(safe);
 s.bossCharge=BOSS_NEED;input(s,'boss',{skill:true});
 assert.equal(s.bossCharge,BOSS_NEED);assert.equal(s.volley.wait,VOLLEY_DELAY);
 const empty=createMatch();empty.bossCharge=BOSS_NEED;empty.boxes=[];
 input(empty,'sled',{launch:true});input(empty,'boss',{skill:true});
 assert.equal(empty.bossCharge,BOSS_NEED);assert.equal(empty.volley,null)
});

test('bombs wait visibly, can be shot down or dodged, and only cost one heart per volley',()=>{
 const s=createMatch();s.bossCharge=BOSS_NEED;
 s.ball={x:14,y:470,dx:0,dy:0};
 input(s,'boss',{skill:true});
 const drops=structuredClone(s.volley.drops);
 advance(s,VOLLEY_DELAY-dt);assert.deepEqual(s.volley.drops,drops);
 const defused=structuredClone(s),dodged=structuredClone(s);
 defused.ball={...drops[0],dx:0,dy:-400};step(defused,dt);
 assert.equal(defused.volley.drops.length,2);
 assert.ok(defused.events.some(e=>e.type==='defuse'));
 input(dodged,'sled',{x:0});advance(dodged,2);
 assert.equal(dodged.volley,null);assert.equal(dodged.lives,MAX_LIVES);
 advance(s,(PADDLE_Y-drops[0].y)/DROP_SPEED+.04);
 assert.equal(s.volley,null);assert.equal(s.lives,MAX_LIVES-1);assert.equal(s.ball,null);
 assert.equal(s.events.filter(e=>e.type==='strike').length,1);
 advance(s,1.6);assert.ok(s.ball)
});

test('ordinary boxes rebound, bombs burst nearby gifts and can damage the nearby boss once',()=>{
 const s=createMatch();input(s,'sled',{launch:true});
 advance(s,.62);assert.ok(s.ball.dy>0);
 assert.equal(s.bossCharge,1);assert.equal(s.sledCharge,12);
 const bomb=createMatch();
 bomb.boxes[0].c=5;
 bomb.ball={x:216,y:176,dx:0,dy:420};step(bomb,dt);
 assert.equal(bomb.hp,MAX_HP-1);
 assert.equal(bomb.bossCharge,2);
 assert.equal(bomb.sledCharge,16);
 assert.ok(bomb.events.some(e=>e.type==='burst'&&e.c===2));
 assert.equal(bomb.boxes.length,7)
});

test('charged sled bursts at most six connected boxes per blast, pierces and cannot recharge itself',()=>{
 const s=createMatch();s.sledCharge=SLED_NEED;
 input(s,'sled',{skill:true});assert.equal(s.boost,0);
 input(s,'sled',{launch:true,skill:true});
 assert.equal(s.boost,BOOST_TIME);assert.equal(s.sledCharge,0);
 advance(s,.6);
 assert.ok(s.ball.dy<0);assert.equal(s.sledCharge,0);
 assert.equal(s.boxes.length,9-CHAIN_LIMIT);
 assert.equal(s.bossCharge,CHAIN_LIMIT);
 assert.equal(s.events.find(e=>e.type==='burst').c,CHAIN_LIMIT);
 s.sledCharge=SLED_NEED;input(s,'sled',{skill:true});assert.ok(s.boost<BOOST_TIME);
 advance(s,BOOST_TIME-.6);assert.equal(s.boost,0)
});

test('a full boss meter is earned from breaks only and never auto-casts',()=>{
 const s=createMatch();
 for(let i=0;i<BOSS_NEED+2;i++){
  s.boxes=[{id:i,x:216,y:332,c:0}];s.ball={x:216,y:364,dx:0,dy:-420};
  step(s,dt);assert.equal(s.bossCharge,Math.min(i+1,BOSS_NEED));assert.equal(s.volley,null)
 }
 assert.equal(s.sledCharge,SLED_NEED)
});

test('center catches charge more and the return from the boss cannot farm repeated hits',()=>{
 const s=createMatch();
 for(const offset of [42,0]){
  s.ball={x:s.px+offset,y:PADDLE_Y-BALL_R-1,dx:0,dy:420};
  step(s,dt);assert.equal(s.sledCharge,offset?6:20)
 }
 assert.ok(s.perfect);
 s.boxes=[{id:0,x:216,y:208,c:0}];
 s.ball={x:216,y:BOSS_Y+BOSS_R+BALL_R,dx:0,dy:-420};
 step(s,dt);assert.equal(s.hp,MAX_HP-1);
 advance(s,.55);assert.ok(s.ball.dy>0);assert.equal(s.hp,MAX_HP-1);
 assert.equal(s.boxes.length,0)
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

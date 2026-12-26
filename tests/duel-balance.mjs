import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createMatch,step,input,WIDTH,PADDLE_Y,PADDLE_W,BOSS_Y,BOSS_R,BALL_R,DURATION,
 DROP_SPEED,DROP_RADIUS,BOSS_NEED,SLED_NEED,GIFT_LIMIT,GIFT_CD,GIFT_BATCH
} from '../dist/duel-engine.js';

const dt=1/120;
const clampX=x=>Math.max(PADDLE_W/2,Math.min(WIDTH-PADDLE_W/2,x));

// Try the nearest safe opening without giving up the return unnecessarily.
// A missed warning is a missed warning for the entire volley, not one frame.
function avoidGifts(x,volley){
 const danger=volley.drops.filter(d=>volley.wait+(PADDLE_Y-d.y)/DROP_SPEED<.68);
 if(!danger.length)return x;
 let best,dist=Infinity;
 for(const gap of [9,2]){
  for(const drop of danger)for(const dir of [-1,1]){
   const next=clampX(drop.x+dir*(DROP_RADIUS+gap));
   if(Math.abs(next-x)>=dist||danger.some(d=>Math.abs(next-d.x)<=DROP_RADIUS+1))continue;
   best=next;dist=Math.abs(next-x)
  }
  if(best!==undefined)break
 }
 return dist<Infinity&&danger.some(d=>Math.abs(x-d.x)<=DROP_RADIUS+4)?best:x
}

// These are delayed, noisy bot inputs, not estimates of actual player win rates.
// Each tier faces the same mix of bosses who hold placement or time it for a block.
function duel(tier,seed,hold,stats){
 const s=createMatch(),queued=[];
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const [delay,period,error,lead,evade]=[
  [28,20,35,.07,.67],[20,13,25,.11,.85],[15,10,17,.14,.95]
 ][tier];
 let nextS=0,nextB=0,dodge;
 const initial=s.giftSeq;
 let previousPlacement=-Infinity,placed=0;
 for(let k=0;k<DURATION*120&&!s.winner;k++){
  const b=s.ball;
  if(k>=nextS){
   let x,skill=false,angle,launch=false;
   if(!b){
    angle=Math.atan2(s.bx-s.px+(rand()-.5)*130,PADDLE_Y-BOSS_Y);
    launch=s.serve<1.1-rand()*.6;
   }else{
    skill=s.sledCharge===SLED_NEED&&!s.boost&&s.boxes.length>0&&rand()<[.16,.45,.9][tier]&&(tier<2||b.dy<0&&b.y>225);
    if(b.dy>0){
     const remaining=(PADDLE_Y-BALL_R-b.y)/b.dy;
     x=b.x+b.dx*Math.max(0,Math.min(remaining,lead))+(rand()*2-1)*error;
     if(x<BALL_R)x=2*BALL_R-x;
     if(x>WIDTH-BALL_R)x=2*(WIDTH-BALL_R)-x
    }
    if(s.volley){
     dodge??=rand()<evade;
     if(dodge)x=avoidGifts(clampX(x??s.px),s.volley)
    }else dodge=undefined
   }
   queued.push([k+delay,'sled',{x,skill,angle,launch}]);
   nextS=k+Math.round(period*(rand()*.5+.75))
  }
  // Holding the button makes a new request on the first ready snapshot.
  if(hold&&k%5===0&&!s.giftCD)queued.push([k+19,'boss',{gift:true}]);
  if(k>=nextB){
   let x=s.bt,skill=false,gift=!hold&&!b&&!s.giftCD;
   if(b){
    if(b.dy<0&&rand()<.93){
     const aim=b.x+b.dx*.32;
     x=aim<s.bx-18?WIDTH:aim>s.bx+18?0:s.bv<0?0:WIDTH
    }else x=rand()*(WIDTH-2*BOSS_R)+BOSS_R;
    const incoming=b.dy<0&&b.y>330&&Math.abs(b.x+b.dx*.42-s.bx)<80;
    gift=!hold&&!s.giftCD&&(incoming||rand()<.22);
    skill=s.bossCharge===BOSS_NEED&&!s.volley&&((b.dy>0&&b.y<235)||rand()<.12)
   }
   queued.push([k+19,'boss',{x,skill,gift}]);
   nextB=k+Math.round(22*(rand()*.5+.75))
  }
  for(let i=queued.length-1;i>=0;i--)if(queued[i][0]===k){
   const [,role,command]=queued.splice(i,1)[0];
   const {boost,volley,giftSeq}=s;
   input(s,role,command);
   if(s.giftSeq!==giftSeq){
    assert.ok(s.t-previousPlacement+1e-6>=GIFT_CD);
    assert.ok(s.giftSeq-giftSeq<=GIFT_BATCH&&s.boxes.length<=GIFT_LIMIT);
    placed+=s.giftSeq-giftSeq;previousPlacement=s.t
   }
   if(!volley&&s.volley)stats.volleys++;
   if(!boost&&s.boost)stats.skills++
  }
  step(s,dt);
  if(k%120===0){stats.onField+=s.boxes.length;stats.samples++}
  // Match the server's event buffer drain every ~40 ms.
  if(k%5===4||s.winner){
   assert.ok(s.events.length<=24);
   for(const event of s.events){
    if(event.type==='burst')stats.chains++;
    if(event.type==='defuse')stats.defused++
   }
   s.events.length=0
  }
 }
 stats.refills+=s.giftSeq-initial-placed;
 stats.gifts+=placed;
 stats.duration+=s.t;
 return s
}

test('300 delayed-input gift duels reward precision and stay competitive',t=>{
 const wins=[];
 for(let tier=0;tier<3;tier++){
  const byStyle=[0,0];
  const stats={gifts:0,refills:0,volleys:0,samples:0,onField:0,skills:0,chains:0,defused:0,duration:0};
  for(let seed=91;seed<191;seed++){
   const hold=seed%2;
   const s=duel(tier,seed,hold,stats);
   assert.ok(['sled','boss'].includes(s.winner));
   assert.ok(s.t>0&&s.t<=DURATION);
   assert.ok(s.hp>=0&&s.lives>=0&&s.boxes.length<=GIFT_LIMIT);
   if(s.winner==='sled')byStyle[hold]++
  }
  // The old one-box, four-second cooldown capped placement at 15 gifts per minute.
  // Starting gifts are excluded, so decorative opening rows cannot satisfy this check.
  assert.ok(stats.gifts*60/stats.duration>=30,'at least double the old placement rate');
  assert.ok(stats.volleys>0&&stats.skills>0&&stats.chains>0);
  assert.ok(stats.volleys*BOSS_NEED<=stats.gifts+stats.refills+100*createMatch().boxes.length);
  wins.push(byStyle[0]+byStyle[1]);
  t.diagnostic('Tier '+(tier+1)+' sled wins vs timed/held placement: '+byStyle.join('/50, ')+'/50. Per round: '+
   Object.entries(stats).filter(([k])=>k!=='samples').map(([k,v])=>k+' '+(v/(k==='onField'?stats.samples:100)).toFixed(2)).join(', '))
 }
 t.diagnostic('Sled wins per 100 simulated rounds, increasing precision: '+wins.join(', '));
 assert.ok(wins[0]<wins[1]&&wins[1]<wins[2],wins.join(','));
 assert.ok(wins[1]>=40&&wins[1]<=60,wins.join(','))
});

// Shared by the authoritative match server, the renderer and the replay tests.
// All rates are in playfield pixels/second, angles in radians from straight up.
export const WIDTH=432, HEIGHT=680, PADDLE_Y=607, PADDLE_W=146, PADDLE_SPEED=1080;
export const BOSS_Y=102, BOSS_R=49, BOSS_SPEED=216, BALL_R=11, BOX_W=48, BOX_H=43;
export const MAX_HP=17, MAX_LIVES=6, DURATION=60, MAX_ANGLE=Math.PI/3, PERFECT_RADIUS=19;
export const GIFT_CD=1.5, GIFT_LIMIT=18, BOSS_NEED=12, SLED_NEED=100;
export const BOOST_TIME=3, VOLLEY_DELAY=.65, DROP_RADIUS=39, DROP_SPEED=355;
export const GIFT_BATCH=3, CHAIN_LIMIT=6;
const GIFT_ROWS=[208,270,332,394], COLUMNS=[36,96,156,216,276,336,396];
const BOSS_ACCEL=900, MID=WIDTH/2, LAUNCH_Y=PADDLE_Y-BALL_R;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const approach=(from,to,delta)=>from+clamp(to-from,-delta,delta);
const countdown=(remaining,dt)=>remaining-dt<1e-7?0:remaining-dt;

export function createMatch(){
 const boxes=opening();
 return {
  t:0,time:DURATION,px:MID,pt:MID,bx:MID,bt:MID,bv:0,
  hp:MAX_HP,lives:MAX_LIVES,angle:0,serve:2.5,ball:null,perfect:false,
  boxes,giftSeq:boxes.length,giftCD:0,refill:0,bossCharge:0,sledCharge:0,
  volley:null,boost:0,winner:null,reason:'',events:[]
 }
}
function cue(s,type,x,y,c){
 if(s.events.length>=24)s.events.shift();
 s.events.push(c===undefined?{type,x,y}:{type,x,y,c})
}
function finish(s,winner,reason){
 s.winner=winner;s.reason=reason
}
function speed(s){return 420+1.2*s.t}
function heading(b,angle,v){
 b.dx=v*Math.sin(angle);
 b.dy=-v*Math.cos(angle)
}
function launch(s){
 s.serve=0;
 s.ball={x:s.px,y:LAUNCH_Y};
 heading(s.ball,s.angle,speed(s));
 cue(s,'serve',s.px,LAUNCH_Y)
}

// Seven columns match the solo arena. The first formation is a decorated tree.
function opening(){
 const boxes=[];
 for(const [row,pattern] of ['...4...','..101..','.25053.'].entries()){
  for(let col=0;col<pattern.length;col++){
   if(pattern[col]!=='.')boxes.push({id:boxes.length,x:COLUMNS[col],y:GIFT_ROWS[row],c:Number(pattern[col])})
  }
 }
 return boxes
}
const slots=GIFT_ROWS.flatMap(y=>COLUMNS.map(x=>({x,y})));
// Precompute the nearest free squares per lane so touch previews need no sorting per frame.
const lanes=COLUMNS.map(cx=>slots.slice().sort((a,b)=>
 (Math.abs(a.x-cx)-Math.abs(b.x-cx))*1.2+a.y-b.y));
function available(s){
 const b=s.ball,spots=[];
 const lane=lanes[clamp(Math.round((s.bx-COLUMNS[0])/60),0,COLUMNS.length-1)];
 for(const {x,y} of lane){
  if(s.boxes.some(g=>g.y===y&&g.x===x)||s.volley?.drops.some(g=>g.x===x))continue;
  if(b&&Math.abs(b.x-x)<BOX_W/2+2*BALL_R&&Math.abs(b.y-y)<BOX_H/2+2*BALL_R)continue;
  const id=s.giftSeq+spots.length;
  spots.push({x,y,c:(id+1)%8===0?5:id%5});
  if(spots.length===GIFT_BATCH)break
 }
 return spots
}
export function giftSpots(s){
 return s.giftCD>0||s.winner?[]:available(s)
}
function placeGifts(s,refill=false){
 const spots=refill?available(s):giftSpots(s);
 if(!spots.length)return;
 for(const spot of spots){
  if(s.boxes.length>=GIFT_LIMIT)s.boxes.shift();
  s.boxes.push({id:s.giftSeq++,...spot});
  cue(s,'place',spot.x,spot.y,spot.c)
 }
 if(!refill)s.giftCD=GIFT_CD
}
function chargeSled(s,amount){
 if(!s.boost)s.sledCharge=Math.min(SLED_NEED,s.sledCharge+amount)
}
function volley(s){
 // Convert actual presents from different columns. The player can read and intercept each one.
 const drops=[];
 const candidates=s.boxes.slice().sort((a,b)=>Math.abs(a.x-s.px)-Math.abs(b.x-s.px)||b.y-a.y);
 for(const g of candidates){
  if(drops.some(d=>d.x===g.x))continue;
  drops.push({x:g.x,y:g.y});
  s.boxes.splice(s.boxes.indexOf(g),1);
  if(drops.length===3)break
 }
 if(!drops.length)return;
 s.volley={wait:VOLLEY_DELAY,drops};s.bossCharge=0;
 cue(s,'cast',s.bx,BOSS_Y)
}
function moveDrops(s,dt){
 const v=s.volley;
 v.wait=countdown(v.wait,dt);
 for(let i=v.drops.length-1;i>=0;i--){
  const d=v.drops[i],b=s.ball;
  if(!v.wait)d.y+=DROP_SPEED*dt;
  if(b&&Math.hypot(b.x-d.x,b.y-d.y)<=BALL_R+20){
   v.drops.splice(i,1);cue(s,'defuse',d.x,d.y);chargeSled(s,12);continue
  }
  if(d.y<PADDLE_Y-16)continue;
  if(Math.abs(s.px-d.x)<=DROP_RADIUS){
   cue(s,'strike',d.x,PADDLE_Y);
   loseHeart(s);return
  }
  v.drops.splice(i,1)
 }
 if(!v.drops.length)s.volley=null
}
function popGifts(s,box){
 // Natural bombs reach their neighbours. While powered, each opened gift relays the blast.
 const chain=[box];
 for(let j=0;j<chain.length;j++){
  const origin=chain[j];
  if(!s.boost&&origin.c!==5)continue;
  for(const g of s.boxes){
   if(chain.length>=CHAIN_LIMIT)break;
   if(!chain.includes(g)&&Math.hypot(g.x-origin.x,g.y-origin.y)<84)chain.push(g)
  }
 }
 for(const g of chain){
  s.boxes.splice(s.boxes.indexOf(g),1);
  cue(s,'gift',g.x,g.y,g.c)
 }
 s.bossCharge=Math.min(BOSS_NEED,s.bossCharge+chain.length);
 chargeSled(s,12+4*(chain.length-1));
 if(chain.length>1)cue(s,'burst',box.x,box.y,chain.length);
 // A blast close enough to the boss can land a single extra hit, just like in solo.
 if(chain.some(g=>g.c===5&&Math.hypot(g.x-s.bx,g.y-BOSS_Y)<132))damageBoss(s)
}

// Only targets and triggers cross the trust boundary. Meters and collisions stay here.
export function input(s,role,action){
 if(s.winner||!action||typeof action!=='object')return;
 const {x,angle,launch:fire,skill}=action;
 if(role==='boss'){
  if(Number.isFinite(x))s.bt=clamp(x,BOSS_R,WIDTH-BOSS_R);
  if(action.gift===true)placeGifts(s);
  if(skill===true&&s.bossCharge>=BOSS_NEED&&s.ball&&!s.volley)volley(s)
 }else if(role==='sled'){
  if(Number.isFinite(x))s.pt=clamp(x,PADDLE_W/2,WIDTH-PADDLE_W/2);
  if(!s.ball){
   if(Number.isFinite(angle))s.angle=clamp(angle,-MAX_ANGLE,MAX_ANGLE);
   if(fire===true)launch(s)
  }
  if(skill===true&&s.sledCharge>=SLED_NEED&&s.ball&&s.boxes.length&&!s.boost){
   s.sledCharge=0;s.boost=BOOST_TIME;
   cue(s,'skill',s.px,PADDLE_Y)
  }
 }
}

function loseHeart(s){
 s.lives--;s.perfect=false;s.ball=null;s.volley=null;
 cue(s,'lost',s.px,PADDLE_Y);
 if(!s.lives){finish(s,'boss','lives');return}
 s.serve=1.6;
 s.angle=Math.atan2(s.bx-s.px,LAUNCH_Y-BOSS_Y)
}

export function movePlayers(s,dt){
 s.px=approach(s.px,s.pt,PADDLE_SPEED*dt);
 // Limit acceleration and brake before the requested point, even on instant pointer jumps.
 const gap=s.bt-s.bx;
 const target=Math.sign(gap)*Math.min(BOSS_SPEED,Math.sqrt(2*BOSS_ACCEL*Math.abs(gap)));
 s.bv=approach(s.bv,target,BOSS_ACCEL*dt);
 const next=s.bx+s.bv*dt;
 if(next<BOSS_R||next>WIDTH-BOSS_R){
  s.bx=clamp(next,BOSS_R,WIDTH-BOSS_R);s.bv=0
 }else if(Math.abs(gap)<.15&&Math.abs(s.bv)<BOSS_ACCEL*dt){
  s.bx=s.bt;s.bv=0
 }else s.bx=next
}

function returnBall(s,b){
 const offset=b.x-s.px;
 s.perfect=Math.abs(offset)<=PERFECT_RADIUS;
 chargeSled(s,s.perfect?14:6);
 const aim=s.perfect||s.boost>0?Math.atan2(s.bx-b.x,LAUNCH_Y-BOSS_Y):clamp(offset/(PADDLE_W/2),-1,1)*.97;
 b.y=LAUNCH_Y;b.hit=false;heading(b,aim,speed(s));
 cue(s,s.perfect?'perfect':'bounce',b.x,PADDLE_Y)
}

function damageBoss(s){
 s.hp--;cue(s,'hit',s.bx,BOSS_Y);
 if(!s.hp)finish(s,'sled','ko')
}
function hitBoss(s,b){
 b.hit=true;s.perfect=false;
 chargeSled(s,6);damageBoss(s);
 if(s.winner)return;
 // Deflect down once. Glancing hits travel diagonally and a central hit avoids a static loop.
 const offset=(b.x-s.bx)/(BOSS_R+BALL_R);
 let angle=clamp(offset*.84+s.bv*.0012,-.94,.94);
 if(Math.abs(angle)<.2)angle=(s.hp%2?1:-1)*.2;
 heading(b,angle,speed(s));b.dy*=-1
}

function moveBall(s,dt){
 const b=s.ball;
 if(b.dy<0&&b.y>BOSS_Y&&(s.perfect||s.boost>0)){
  const current=Math.atan2(b.dx,-b.dy);
  const desired=Math.atan2(s.bx-b.x,b.y-BOSS_Y);
  const aim=approach(current,clamp(desired,-MAX_ANGLE,MAX_ANGLE),(s.boost>0?1.2:.18)*dt);
  heading(b,aim,speed(s))
 }
 b.x+=dt*b.dx;b.y+=dt*b.dy;
 if(b.x<BALL_R||b.x>WIDTH-BALL_R){
  const wall=clamp(b.x,BALL_R,WIDTH-BALL_R);
  b.x=2*wall-b.x;b.dx*=-1;
  cue(s,'wall',wall,b.y)
 }
 if(b.y<BALL_R){
  b.y=2*BALL_R-b.y;b.dy*=-1;s.perfect=false;
  cue(s,'wall',b.x,BALL_R)
 }
 // A bank off the ceiling can still hit. Do not count every frame of contact.
 if(!b.hit&&Math.hypot(b.x-s.bx,b.y-BOSS_Y)<=BOSS_R+BALL_R){hitBoss(s,b);return}
 for(let i=s.boxes.length-1;i>=0;i--){
  const box=s.boxes[i];
  const gapX=Math.abs(b.x-box.x)-BOX_W/2,gapY=Math.abs(b.y-box.y)-BOX_H/2;
  if(Math.hypot(Math.max(0,gapX),Math.max(0,gapY))>BALL_R)continue;
  popGifts(s,box);
  if(s.winner)return;
  // After hitting the boss, pierce on the way back: no free loop above the gift wall.
  if(!s.boost&&!s.perfect&&!b.hit){
   if(gapX>gapY)b.dx*=-1;
   else b.dy*=-1
  }
  // One contact response, even at a corner shared by two boxes.
  break
 }
 if(b.dy>0&&b.y>=LAUNCH_Y&&b.y<=PADDLE_Y+8&&Math.abs(b.x-s.px)<=PADDLE_W/2+BALL_R*.7)returnBall(s,b);
 if(b.y>HEIGHT+BALL_R)loseHeart(s)
}

export function step(s,dt){
 if(s.winner)return;
 s.t=Math.min(DURATION,s.t+dt);s.time=DURATION-s.t;
 if(s.time<1e-7){s.t=DURATION;s.time=0;finish(s,'boss','time');return}
 s.giftCD=countdown(s.giftCD,dt);s.boost=countdown(s.boost,dt);
 movePlayers(s,dt);
 if(s.volley){
  moveDrops(s,dt);
  if(!s.ball)return
 }
 // Keep a few targets in play even if the boss chooses to focus exclusively on dodging.
 if(s.boxes.length<=7){
  s.refill+=dt;
  if(s.refill>=1.2){placeGifts(s,true);s.refill=0}
 }else s.refill=0;
 if(!s.ball){
  s.serve=countdown(s.serve,dt);
  if(!s.serve)launch(s)
 }else moveBall(s,dt)
}

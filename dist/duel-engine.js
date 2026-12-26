// Shared by the authoritative match server, the renderer and the replay tests.
// All rates are in playfield pixels/second, angles in radians from straight up.
export const WIDTH=432, HEIGHT=680, PADDLE_Y=607, PADDLE_W=126, PADDLE_SPEED=1080;
export const BOSS_Y=102, BOSS_R=49, BOSS_SPEED=216, BALL_R=11, BOX_W=48, BOX_H=43;
export const MAX_HP=14, MAX_LIVES=6, DURATION=60, MAX_ANGLE=Math.PI/3, PERFECT_RADIUS=19;
export const BOSS_CD=6, SLED_CD=13, BOOST_TIME=3, SPIKE_DELAY=1, SPIKE_RADIUS=68;
const BOSS_ACCEL=900, MID=WIDTH/2, LAUNCH_Y=PADDLE_Y-BALL_R;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const approach=(from,to,delta)=>from+clamp(to-from,-delta,delta);
const countdown=(remaining,dt)=>remaining-dt<1e-7?0:remaining-dt;

export function createMatch(){
 return {
  t:0,time:DURATION,px:MID,pt:MID,bx:MID,bt:MID,bv:0,
  hp:MAX_HP,lives:MAX_LIVES,angle:0,serve:2.5,ball:null,perfect:false,
  boxes:[[-2,0,1],[0,0,4],[2,0,2],[-1,1,0],[1,1,3]].map(([i,j,c],id)=>({id,x:MID+i*74,y:220+j*65,c})),
  spike:null,bossCD:0,sledCD:0,boost:0,winner:null,reason:'',events:[]
 }
}
function cue(s,type,x,y,c){
 if(s.events.length>=16)s.events.shift();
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

// Only targets and triggers cross the trust boundary. Cooldowns and collisions stay here.
export function input(s,role,action){
 if(s.winner||!action||typeof action!=='object')return;
 const {x,angle,launch:fire,skill}=action;
 if(role==='boss'){
  if(Number.isFinite(x))s.bt=clamp(x,BOSS_R,WIDTH-BOSS_R);
  if(skill===true&&!s.bossCD&&s.ball){
   s.spike={x:s.px,wait:SPIKE_DELAY};s.bossCD=BOSS_CD;
   cue(s,'cast',s.bx,BOSS_Y)
  }
 }else if(role==='sled'){
  if(Number.isFinite(x))s.pt=clamp(x,PADDLE_W/2,WIDTH-PADDLE_W/2);
  if(!s.ball){
   if(Number.isFinite(angle))s.angle=clamp(angle,-MAX_ANGLE,MAX_ANGLE);
   if(fire===true)launch(s)
  }
  if(skill===true&&!s.sledCD&&s.ball){
   s.sledCD=SLED_CD;s.boost=BOOST_TIME;
   cue(s,'skill',s.px,PADDLE_Y)
  }
 }
}

function loseHeart(s){
 s.lives--;s.perfect=false;s.ball=null;s.spike=null;
 cue(s,'lost',s.px,PADDLE_Y);
 if(!s.lives){finish(s,'boss','lives');return}
 s.serve=1.6;
 s.angle=Math.atan2(s.bx-s.px,LAUNCH_Y-BOSS_Y)
}

function movePlayers(s,dt){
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
 const aim=s.perfect||s.boost>0?Math.atan2(s.bx-b.x,LAUNCH_Y-BOSS_Y):clamp(offset/(PADDLE_W/2),-1,1)*.97;
 b.y=LAUNCH_Y;b.hit=false;heading(b,aim,speed(s));
 cue(s,s.perfect?'perfect':'bounce',b.x,PADDLE_Y)
}

function hitBoss(s,b){
 b.hit=true;s.hp--;s.perfect=false;
 cue(s,'hit',s.bx,BOSS_Y);
 if(!s.hp){finish(s,'sled','ko');return}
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
  s.boxes.splice(i,1);cue(s,'gift',box.x,box.y,box.c);
  s.sledCD=countdown(s.sledCD,1);
  if(!s.boost&&!s.perfect){
   if(gapX>gapY)b.dx*=-1;
   else {b.dy*=-1;b.hit=false}
  }
 }
 if(b.dy>0&&b.y>=LAUNCH_Y&&b.y<=PADDLE_Y+8&&Math.abs(b.x-s.px)<=PADDLE_W/2+BALL_R*.7)returnBall(s,b);
 if(b.y>HEIGHT+BALL_R)loseHeart(s)
}

export function step(s,dt){
 if(s.winner)return;
 s.t=Math.min(DURATION,s.t+dt);s.time=DURATION-s.t;
 if(s.time<1e-7){s.t=DURATION;s.time=0;finish(s,'boss','time');return}
 s.bossCD=countdown(s.bossCD,dt);s.sledCD=countdown(s.sledCD,dt);s.boost=countdown(s.boost,dt);
 movePlayers(s,dt);
 if(s.spike){
  s.spike.wait=countdown(s.spike.wait,dt);
  if(!s.spike.wait){
   const {x}=s.spike;s.spike=null;
   cue(s,'strike',x,PADDLE_Y);
   if(Math.abs(s.px-x)<=SPIKE_RADIUS){loseHeart(s);return}
  }
 }
 if(!s.ball){
  s.serve=countdown(s.serve,dt);
  if(!s.serve)launch(s)
 }else moveBall(s,dt)
}

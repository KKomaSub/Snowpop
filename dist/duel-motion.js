import {WIDTH,HEIGHT,BALL_R,BOSS_R,DROP_SPEED,PADDLE_W,PADDLE_Y,movePlayers} from './duel-engine.js?v=duel3';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

// A visual clock independent of packet intervals. A late packet will not rewind the ball.
// Never predict a hit or update the actual match here.
export class DuelMotion {
 constructor(role){
  this.boss=role==='boss';
  this.current=null;this.offset=null;
 }
 receive(s,now){
  const prev=this.current;
  this.previous=prev;this.current=s;
  if(!prev||s.t===0||s.t-prev.t>.25){
   this.local={...s};this.offset=null
  }
  if(!s.ball||!prev?.ball)this.local.px=s.px;
  if(s.t>0){
   const sample=now-s.t*1000;
   // Drift toward the fastest recent delivery, ignoring individual network stalls.
   this.offset=this.offset===null||Math.abs(sample-this.offset)>250?sample:
    this.offset+clamp(sample-this.offset,-3,.55)
  }
 }
 render(now,dt,target,angle){
  const s=this.current,p=this.previous,a=this.local;
  const frame={...s};
  const delta=this.offset===null?0:clamp((now-this.offset-12)/1000-s.t,-.04,.05);
  if(delta<0&&p&&s.t>p.t){
   const mix=(x,y)=>y+(y-x)*Math.max(-1,delta/(s.t-p.t));
   frame.bx=mix(p.bx,s.bx);
   frame.px=mix(p.px,s.px);
   if(s.ball&&p.ball)frame.ball={...s.ball,x:mix(p.ball.x,s.ball.x),y:mix(p.ball.y,s.ball.y)}
  }else if(delta>0){
   movePlayers(frame,delta);
   if(s.ball){
    const b=s.ball;
    const x=clamp(b.x+b.dx*delta,BALL_R,WIDTH-BALL_R);
    const y=clamp(b.y+b.dy*delta,BALL_R,b.y<=PADDLE_Y-BALL_R?PADDLE_Y-BALL_R:HEIGHT+BALL_R);
    frame.ball={...b,x,y}
   }
  }
  if(s.volley&&!s.volley.wait){
   frame.volley={wait:0,drops:s.volley.drops.map(d=>({x:d.x,y:Math.min(PADDLE_Y,d.y+delta*DROP_SPEED)}))}
  }
  // Touch and keyboard move our character immediately with the same speed/acceleration caps.
  a.pt=this.boss||!s.ball?s.pt:clamp(target??s.pt,PADDLE_W/2,WIDTH-PADDLE_W/2);
  a.bt=this.boss?clamp(target??s.bt,BOSS_R,WIDTH-BOSS_R):s.bt;
  const n=Math.ceil(dt*120);
  for(let i=0;i<n;i++)movePlayers(a,dt/n);
  if(this.boss){frame.bx=a.bx;frame.bv=a.bv}
  else{
   frame.px=s.ball?a.px:s.px;
   if(!s.ball&&angle!==null)frame.angle=angle
  }
  return frame
 }
}

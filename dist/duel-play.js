import {DuelArt} from './duel-art.js?v=duel1';
import {WIDTH,HEIGHT,PADDLE_Y,PADDLE_W,PADDLE_SPEED,BOSS_SPEED,MAX_ANGLE,
 BALL_R,BOSS_R,MAX_HP,MAX_LIVES,DURATION,BOSS_CD,SLED_CD} from './duel-engine.js?v=duel1';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const slide=(x,target,d)=>x+clamp(target-x,-d,d);
const audio={hit:'boom',lost:'fall',gift:'pop',cast:'swish',strike:'boom',skill:'reward',perfect:'reward',serve:'swish',bounce:'bounce'};

export function playDuel(root,{role,gear,fx,vibrate,quit,control}){
 const boss=role==='boss',ability=boss?'얼음 기둥':'별빛 유도';
 const $=id=>root.querySelector('#'+id);
 root.innerHTML=`<div class="dGame">
  <div class="dBoard">
   <div class="dTop">
    <div class="dHP ${boss?'mine':''}"><img src="art/boss.webp" alt=""><span>보스 <b id="dHP">${MAX_HP}</b></span><div><i id="dBar"></i></div></div>
    <strong id="dTimer">${DURATION}</strong>
    <div class="dHP dHearts ${boss?'':'mine'}"><img src="art/heart.webp" alt=""><span>썰매 <b id="dLives">${MAX_LIVES}</b></span><div><i id="dLifeBar"></i></div></div>
    <button class="glass circle" data-d="back" aria-label="대결 나가기"><svg><use href="#close"/></svg></button>
   </div>
   <canvas id="dField" tabindex="0" aria-label="${boss?'보스 좌우 이동':'조준하고 놓아 발사, 좌우로 받아치기'}"></canvas>
   <div class="dBottom">
    <div><b>${boss?'눈사람 보스':'썰매'}</b><span id="dTip"></span></div>
    <button id="dPower" disabled><img src="art/${boss?'sky':'star'}.webp" alt=""><span>${ability}<small id="dCool"></small></span></button>
   </div>
   <div id="dCount" role="status">3</div>
   <div id="dLost" hidden>연결 확인 중…</div>
   <div id="dQuit" hidden><b>대결을 나갈까요?</b><p>나가면 기권패로 처리돼요.</p><div class="dPairActions"><button class="dSecondary" id="dOut">나가기</button><button class="dQuick" id="dStay">계속하기</button></div></div>
  </div></div>`;
 const field=$('dField'),power=$('dPower'),prompt=$('dQuit'),count=$('dCount'),tip=$('dTip'),cool=$('dCool');
 const art=new DuelArt(field),keys=new Set(),abort=new AbortController();
 const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:abort.signal});
 let raf,last=performance.now(),received=last,previous=null,state=null,wait=3;
 let pointer=null,aim=false,angle=null,target=null,px=WIDTH/2,dirty=false,sent=0;
 const aiming=()=>!boss&&!state?.ball;
 const active=()=>state&&!wait&&!state.winner&&prompt.hidden;
 function flush(now,extras){
  if(!active()||(!extras&&(!dirty||now-sent<32)))return;
  const action=aiming()?{angle:angle??state.angle}:{x:target??(boss?state.bt:state.pt)};
  control({...action,...extras});dirty=false;sent=now
 }
 function move(x){
  const radius=boss?BOSS_R:PADDLE_W/2;
  target=clamp(x,radius,WIDTH-radius);dirty=true
 }
 function setAngle(a){angle=clamp(a,-MAX_ANGLE,MAX_ANGLE);dirty=true}
 function point(e){
  const r=field.getBoundingClientRect(),x=(e.clientX-r.left)*WIDTH/r.width;
  if(aim&&aiming()){
   const y=(e.clientY-r.top)*HEIGHT/r.height;
   setAngle(Math.atan2(x-state.px,Math.max(65,PADDLE_Y-BALL_R-y)))
  }else if(!aiming())move(x)
 }
 function clear(){pointer=null;aim=false;keys.clear();dirty=false}
 function confirmExit(){
  clear();prompt.hidden=!prompt.hidden;
  if(prompt.hidden)field.focus({preventScroll:true});
  else $('dStay').focus({preventScroll:true})
 }
 $('dOut').onclick=quit;$('dStay').onclick=confirmExit;
 function skill(){
  if(!active()||power.disabled)return;
  flush(performance.now(),{skill:true});field.focus({preventScroll:true})
 }
 power.onclick=skill;
 listen(field,'pointerdown',e=>{
  if(!active()||pointer!==null||e.button!==0)return;
  e.preventDefault();field.focus({preventScroll:true});pointer=e.pointerId;
  field.setPointerCapture(pointer);aim=aiming();point(e)
 });
 listen(field,'pointermove',e=>{
  if(!active())return;
  if(e.pointerId===pointer||(!aiming()&&pointer===null&&e.pointerType==='mouse'))point(e)
 });
 listen(field,'pointerup',e=>{
  if(e.pointerId!==pointer)return;
  if(active()){
   point(e);
   if(aim&&aiming())flush(performance.now(),{launch:true})
  }
  pointer=null;aim=false
 });
 for(const event of ['pointercancel','lostpointercapture'])listen(field,event,e=>{if(e.pointerId===pointer)clear()});
 listen(window,'blur',clear);
 listen(window,'keydown',e=>{
  if(!active()||!['ArrowLeft','ArrowRight','KeyA','KeyD','KeyX','Space','Enter'].includes(e.code))return;
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='KeyX'||e.code==='Space'||e.code==='Enter'){
   if(aiming()&&e.code!=='KeyX')flush(performance.now(),{launch:true});
   else skill()
  }else keys.add(e.code)
 });
 listen(window,'keyup',e=>keys.delete(e.code));
 const resize=new ResizeObserver(()=>art.resize());
 resize.observe(field);art.resize();field.focus({preventScroll:true});
 function receive(m){
  previous=state;state=m.s;received=performance.now();
  if(!!previous?.ball!==!!state.ball&&!boss){
   angle=null;aim=false;target=state.pt;dirty=false;keys.clear()
  }
  if(Math.ceil(m.wait)!==Math.ceil(wait)){
   count.hidden=!m.wait;count.textContent=Math.ceil(m.wait);
   fx('pop',.42,m.wait?1.2:1.68)
  }
  wait=m.wait;
  for(const e of state.events){
   art.effect(e);
   if(audio[e.type])fx(audio[e.type],.47,e.type==='perfect'?1.4:1);
   if(e.type==='perfect'||e.type==='hit'||e.type==='lost')vibrate(18)
  }
  if(state.hp!==previous?.hp){$('dHP').textContent=state.hp;$('dBar').style.width=100*state.hp/MAX_HP+'%'}
  if(state.lives!==previous?.lives){$('dLives').textContent=state.lives;$('dLifeBar').style.width=100*state.lives/MAX_LIVES+'%'}
  if(Math.ceil(state.time)!==Math.ceil(previous?.time)){
   $('dTimer').textContent=Math.ceil(state.time);$('dTimer').classList.toggle('urgent',state.time<=10)
  }
  const cd=boss?state.bossCD:state.sledCD;
  power.disabled=!!wait||!state.ball||cd>0;
  const caption=cd>0?Math.ceil(cd)+'초':state.ball?'준비 완료':'발사 대기';
  if(cool.textContent!==caption)cool.textContent=caption;
  power.style.setProperty('--ready',(100*(1-cd/(boss?BOSS_CD:SLED_CD)))+'%');
  const text=boss?(state.spike?'얼음 기둥 발동!':'좌우로 움직여 피하세요'):
   state.spike?'빨간 구역 탈출!':aiming()?'조준하고 놓으면 발사':'별로 받아쳐서 추적';
  if(tip.textContent!==text)tip.textContent=text;
  tip.classList.toggle('urgent',!!state.spike&&!boss)
 }
 function animate(now){
  const dt=clamp((now-last)/1000,0,.05);last=now;
  raf=requestAnimationFrame(animate);
  $('dLost').hidden=now-received<2000;
  if(!state)return;
  if(active()){
   const dir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
   if(dir){
    if(aiming())setAngle((angle??state.angle)+dir*dt*1.8);
    else move((target??(boss?state.bx:state.px))+dir*dt*(boss?BOSS_SPEED*1.5:535))
   }
   flush(now)
  }
  // Smooth server snapshots without extrapolating score or collisions.
  const f=clamp((now-received)/40,0,1);
  const blend=(a,b)=>a+(b-a)*f;
  const frame={...state,...gear};
  if(previous){
   frame.bx=blend(previous.bx,state.bx);
   if(state.ball&&previous.ball)frame.ball={...state.ball,x:blend(previous.ball.x,state.ball.x),y:blend(previous.ball.y,state.ball.y)};
   if(boss)frame.px=blend(previous.px,state.px)
  }
  if(!boss){
   px=slide(px,aiming()?state.px:target??state.px,PADDLE_SPEED*dt);
   frame.px=px;
   if(angle!==null&&aiming())frame.angle=angle
  }
  art.draw(frame,role,dt)
 }
 raf=requestAnimationFrame(animate);
 return {receive,confirmExit,stop(){
  cancelAnimationFrame(raf);resize.disconnect();abort.abort();clear()
 }}
}

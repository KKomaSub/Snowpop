import {DuelArt} from './duel-art.js?v=duel3';
import {DuelMotion} from './duel-motion.js?v=duel3';
import {WIDTH,HEIGHT,PADDLE_Y,PADDLE_W,BOSS_SPEED,MAX_ANGLE,
 BALL_R,BOSS_R,MAX_HP,MAX_LIVES,DURATION,BOSS_NEED,SLED_NEED,GIFT_BATCH,GIFT_CD,giftSpots} from './duel-engine.js?v=duel3';

const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const audio={hit:'boom',lost:'fall',gift:'pop',burst:'boom',defuse:'reward',place:'pop',cast:'swish',strike:'boom',skill:'reward',perfect:'reward',serve:'swish',bounce:'bounce'};
const setText=(element,value)=>{if(element.textContent!==String(value))element.textContent=value};
const disable=(button,off)=>{if(button.disabled!==off)button.disabled=off};

export function playDuel(root,{role,gear,fx,vibrate,quit,control}){
 const boss=role==='boss',ability=boss?'선물 폭격':'연쇄 폭발';
 const $=id=>root.querySelector('#'+id);
 const status=(snowman)=>{
  const mine=snowman===boss;
  return `<div class="dHP ${snowman?'':'dHearts'} ${mine?'mine':''}">
   <img src="art/${snowman?'boss':'heart'}.webp" alt=""><span>${mine?(snowman?'나 (보스)':'내 썰매'):(snowman?'보스':'썰매')} <b id="${snowman?'dHP':'dLives'}">${snowman?MAX_HP:MAX_LIVES}</b></span>
   <div><i id="${snowman?'dBar':'dLifeBar'}"></i></div></div>`
 };
 root.innerHTML=`<div class="dGame ${role}">
  <div class="dBoard">
   <div class="dTop">
    ${status(boss)}
    <strong id="dTimer">${DURATION}</strong>
    ${status(!boss)}
    <button class="glass circle" data-d="back" aria-label="대결 나가기"><svg><use href="#close"/></svg></button>
   </div>
   <canvas id="dField" tabindex="0" aria-label="${boss?'내 눈사람 보스, 좌우로 피하기':'내 썰매, 조준하고 놓아 발사, 좌우로 받아치기'}"></canvas>
   <div class="dBottom">
    ${boss?`<button id="dGift" class="dMove" disabled><img src="art/berry.webp" alt=""><span id="dGiftLabel">선물 ×${GIFT_BATCH}</span><i id="dReload"></i></button>`:'<span id="dTip">조준 후 놓기</span>'}
    <button id="dPower" class="dMove" disabled>
     <img src="art/${boss?'bomb':'star'}.webp" alt="">
     <span class="dAbility"><span>${ability} <small id="dCharge"></small></span><span class="dGauge"><i id="dFill"></i></span></span>
    </button>
   </div>
   <div id="dCount" role="status">3</div>
   <div id="dLost" hidden>연결 확인 중…</div>
   <div id="dQuit" hidden><b>대결을 나갈까요?</b><p>나가면 기권패로 처리돼요.</p><div class="dPairActions"><button class="dSecondary" id="dOut">나가기</button><button class="dQuick" id="dStay">계속하기</button></div></div>
  </div></div>`;
 const field=$('dField'),power=$('dPower'),prompt=$('dQuit'),count=$('dCount'),tip=$('dTip'),charge=$('dCharge'),fill=$('dFill');
 const gift=$('dGift'),giftLabel=$('dGiftLabel'),reload=$('dReload'),lost=$('dLost');
 const motion=new DuelMotion(role),art=new DuelArt(field),keys=new Set(),abort=new AbortController();
 const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:abort.signal});
 let raf,last=performance.now(),received=last,state=null,wait=3;
 let giftPointer=null,placedAt=-Infinity;
 let pointer=null,aim=false,angle=null,target=null,dirty=false,sent=0;
 const aiming=()=>!boss&&!state?.ball;
 const active=()=>state&&!wait&&!state.winner&&prompt.hidden;
 function flush(now,extras){
  if(!active()||(!extras&&(!dirty||now-sent<28)))return;
  const action=aiming()?{angle:angle??state.angle}:{x:target??(boss?state.bt:state.pt)};
  control({...action,...extras});dirty=false;sent=now
 }
 function move(x){
  const radius=boss?BOSS_R:PADDLE_W/2;
  const next=clamp(x,radius,WIDTH-radius);
  if(next!==target){target=next;dirty=true}
 }
 function setAngle(a){angle=clamp(a,-MAX_ANGLE,MAX_ANGLE);dirty=true}
 function point(e){
  const r=field.getBoundingClientRect(),x=(e.clientX-r.left)*WIDTH/r.width;
  if(aim&&aiming()){
   const y=(e.clientY-r.top)*HEIGHT/r.height;
   setAngle(Math.atan2(x-state.px,Math.max(65,PADDLE_Y-BALL_R-y)))
  }else if(!aiming())move(x)
 }
 function clear(){pointer=null;giftPointer=null;aim=false;keys.clear();dirty=false;target=null}
 function confirmExit(){
  clear();prompt.hidden=!prompt.hidden;
  if(prompt.hidden)field.focus({preventScroll:true});
  else $('dStay').focus({preventScroll:true})
 }
 $('dOut').onclick=quit;$('dStay').onclick=confirmExit;
 function trigger(button,action){
  if(!active()||button.disabled)return;
  flush(performance.now(),action);
  field.focus({preventScroll:true})
 }
 const skill=()=>trigger(power,{skill:true});
 function place(){
  if(!active()||!boss||state.giftCD||!giftSpots(state).length)return;
  const now=performance.now();
  if(now-placedAt<350)return;
  placedAt=now;trigger(gift,{gift:true})
 }
 // A second finger can fire while the first keeps dragging the character.
 function bindMove(button,fire){
  listen(button,'pointerdown',e=>{
   if(e.button!==0)return;
   e.preventDefault();fire()
  });
  listen(button,'click',e=>{if(e.detail===0)fire()})
 }
 bindMove(power,skill);
 if(gift){
  // Keep pointer capture during reload so holding works alongside a drag.
  listen(gift,'pointerdown',e=>{
   if(!active()||giftPointer!==null||e.button!==0)return;
   e.preventDefault();giftPointer=e.pointerId;gift.setPointerCapture(giftPointer);place()
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(gift,type,e=>{
   if(e.pointerId===giftPointer)giftPointer=null
  });
  listen(gift,'click',e=>{if(e.detail===0)place()})
 }
 listen(field,'pointerdown',e=>{
  if(!active()||pointer!==null||e.button!==0)return;
  e.preventDefault();field.focus({preventScroll:true});pointer=e.pointerId;
  field.setPointerCapture(pointer);aim=aiming();point(e);
  if(!aim)flush(performance.now())
 });
 listen(field,'pointermove',e=>{
  if(!active())return;
  if(e.pointerId===pointer||(!boss&&!aiming()&&pointer===null&&e.pointerType==='mouse'))point(e)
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
  if(boss&&e.code==='Space'){keys.add(e.code);place()}
  else if(e.code==='KeyX'||e.code==='Space'||e.code==='Enter'){
   if(aiming()&&e.code!=='KeyX')flush(performance.now(),{launch:true});
   else skill()
  }else keys.add(e.code)
 });
 listen(window,'keyup',e=>keys.delete(e.code));
 const resize=new ResizeObserver(()=>art.resize());
 resize.observe(field);field.focus({preventScroll:true});
 function meters(prev){
  const n=boss?state.bossCharge:state.sledCharge,max=boss?BOSS_NEED:SLED_NEED;
  const casting=boss?!!state.volley:state.boost>0;
  const ready=n>=max&&!!state.ball&&state.boxes.length>0&&!casting&&!wait;
  disable(power,!ready);
  const caption=casting?'발동 중':ready?'사용':n>=max?(state.ball?'상자 대기':'발사 대기'):boss?n+'/'+max:n+'%';
  setText(charge,caption);
  if(!prev||n!==(boss?prev.bossCharge:prev.sledCharge)){
   fill.style.transform='scaleX('+n/max+')';
   if(n>=max){vibrate(16);fx('reward',.38,1.5)}
  }
  if(boss){
   const spots=giftSpots(state);
   disable(gift,!!wait);
   gift.classList.toggle('charging',!spots.length);
   const held=giftPointer!==null||keys.has('Space');
   setText(giftLabel,state.giftCD>0?(held?'연속 배치':'충전 중'):spots.length?'선물 ×'+spots.length:'자리 대기');
   if(state.giftCD!==prev?.giftCD)reload.style.transform='scaleX('+(1-state.giftCD/GIFT_CD)+')';
   if(held&&spots.length)place()
  }else{
   setText(tip,state.volley?'피하거나 요격!':aiming()?'조준 후 놓기':casting?'선물 관통!':ready?'스킬 준비 완료':'선물로 충전');
   tip.classList.toggle('urgent',!!state.volley)
  }
 }
 function receive(m){
  const previous=state;
  state=m.s;received=performance.now();
  state.boxes??=previous?.boxes??[];
  motion.receive(state,received);
  if(!!previous?.ball!==!!state.ball&&!boss){
   angle=null;aim=false;target=state.pt;dirty=false;keys.clear()
  }
  if(Math.ceil(m.wait)!==Math.ceil(wait)){
   count.hidden=!m.wait;count.textContent=Math.ceil(m.wait);
   fx('pop',.42,m.wait?1.2:1.68)
  }
  wait=m.wait;
  let popped=0;
  for(const e of state.events){
   art.effect(e);
   if(e.type==='gift')popped++;
   if(audio[e.type])fx(audio[e.type],e.type==='burst'?.56:.47,e.type==='perfect'?1.4:e.type==='burst'?.95+e.c*.08:1);
   if(e.type==='burst'&&popped>2)vibrate(22);
   if(e.type==='perfect'||e.type==='hit'||e.type==='lost')vibrate(18)
  }
  if(state.hp!==previous?.hp){$('dHP').textContent=state.hp;$('dBar').style.width=100*state.hp/MAX_HP+'%'}
  if(state.lives!==previous?.lives){$('dLives').textContent=state.lives;$('dLifeBar').style.width=100*state.lives/MAX_LIVES+'%'}
  if(Math.ceil(state.time)!==Math.ceil(previous?.time)){
   $('dTimer').textContent=Math.ceil(state.time);$('dTimer').classList.toggle('urgent',state.time<=10)
  }
  meters(previous)
 }
 function animate(now){
  const dt=clamp((now-last)/1000,0,.06);last=now;
  raf=requestAnimationFrame(animate);
  if(lost.hidden!==(now-received<2000))lost.hidden=now-received<2000;
  if(!state)return;
  if(active()){
   const dir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
   if(dir){
    if(aiming())setAngle((angle??state.angle)+dir*dt*1.8);
    else move((target??(boss?state.bx:state.px))+dir*dt*(boss?BOSS_SPEED*1.5:535))
   }
   flush(now)
  }
  const frame=motion.render(now,dt,target,angle);
  frame.skin=gear.skin;frame.pet=gear.pet;
  art.draw(frame,role,dt)
 }
 raf=requestAnimationFrame(animate);
 return {receive,confirmExit,stop(){
  cancelAnimationFrame(raf);resize.disconnect();abort.abort();clear()
 }}
}

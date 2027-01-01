import {W,clamp} from './game.js';
import {DuelMotion} from './duel-motion.js?v=race5';
import {DuelArt,scoreCard} from './duel-art.js?v=race5';

const frameHTML=mode=>`<div class="dGame ${mode==='boxes'?'boxRace':'scoreRace'}"><div class="dBoard">
 <div class="raceHUD">
  ${scoreCard('dMine','나')}
  <div class="raceClock"><span id="dStatus"></span><strong id="dTimer"></strong></div>
  ${scoreCard('dOther','상대')}
  <div class="raceTools">
   <div id="dFever"><span>FEVER</span><div class="track"><div id="dFill"></div></div></div>
   <div class="racePet" aria-label="모찌 자동 스킬"><img src="art/pet-bunny.webp" alt=""><span>자동</span><b id="dPet">0%</b></div>
   <button class="glass circle" data-d="back" aria-label="대결 나가기"><svg><use href="#close"/></svg></button>
  </div>
 </div>
 <div class="raceArena">
  <canvas id="dField" tabindex="0" aria-label="방향을 조준하고 손을 떼서 발사한 뒤 썰매를 좌우로 움직이세요"></canvas>
  <div id="dCount" role="status">3</div>
  <div id="dTip" hidden>조준하고 손을 떼세요!</div>
  <div id="dLost" hidden>연결 확인 중…</div>
 </div>
 <div id="dQuit" role="alertdialog" aria-label="대결 나가기" hidden>
  <b>대결을 나갈까요?</b><p>지금 나가면 상대가 승리해요.</p>
  <div class="dPairActions"><button class="dSecondary" id="dOut">나가기</button><button class="dQuick" id="dStay">계속하기</button></div>
 </div>
</div></div>`;

export function playDuel(root,{seed,mode='score',fx,vibrate,quit,control}){
 root.innerHTML=frameHTML(mode);
 const $=id=>root.querySelector('#'+id);
 const field=$('dField'),prompt=$('dQuit'),count=$('dCount'),lost=$('dLost');
 const motion=new DuelMotion(seed,effect),game=motion.race.game;
 const art=new DuelArt(root,game,mode);
 const abort=new AbortController(),keys=new Set();
 const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal});
 let last=performance.now(),received=last,raf,wait=3,finished=false;
 let pointer=null,gesture=null,angle=null,target=null,sent=-Infinity;
 const active=()=>!wait&&!finished&&!motion.race.done&&game.lives>0&&prompt.hidden&&lost.hidden;
 function clear(){
  pointer=null;gesture=angle=target=null;keys.clear()
 }
 function effect(type,e){
  art.effect(type,e);
  switch(type){
   case 'serve':gesture=angle=null;keys.clear();fx('swish',.43,1.2);break;
   case 'bounce':fx('bounce',e.perfect?.58:.4,e.perfect?1.26:1);if(e.perfect)vibrate(14);break;
   case 'pop':case 'ice':fx('pop',.5,Math.min(1.65,.89+(e.combo||1)*.036),.038);break;
   case 'bossHit':fx('boom',.55,1.38);vibrate(18);break;
   case 'burst':case 'defeat':fx('boom',.58);vibrate(24);break;
   case 'clear':clear();fx('reward',.73);break;
   case 'pet':fx('reward',.54,1.2);vibrate(20);break;
   case 'catch':case 'fever':fx('reward',.73);break;
   case 'save':fx('pop',.77,.75);break;
   case 'lost':clear();fx('fall',.52);vibrate(40);break;
   case 'next':clear();break
  }
 }
 function confirmExit(){
  clear();prompt.hidden=!prompt.hidden;
  (prompt.hidden?field:$('dStay')).focus({preventScroll:true})
 }
 $('dOut').onclick=quit;$('dStay').onclick=confirmExit;
 function submit(action){
  const cmd=motion.input(action);
  if(cmd)control(cmd)
 }
 function launch(){
  if(!active()||!game.canAim)return;
  submit({launch:true,angle:angle??game.launchAngle()});
  gesture=angle=null
 }
 function aim(a){angle=clamp(a,-Math.PI/3,Math.PI/3)}
 function point(e){
  const r=field.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width;
  if(game.canAim&&pointer===e.pointerId){
   const y=(e.clientY-r.top)*game.H/r.height,dy=game.launchY-y;
   if(!gesture)gesture={x,angle:angle??game.launchAngle(),low:dy<32};
   if(dy>55)gesture.low=false;
   aim(gesture.low?gesture.angle+(x-gesture.x)*Math.PI/W:Math.atan2(x-game.px,Math.max(32,dy)))
  }else if(game.phase==='live')target=clamp(x,0,W)
 }
 listen(field,'pointerdown',e=>{
  if(!active()||pointer!==null||e.button!==0)return;
  e.preventDefault();pointer=e.pointerId;field.focus({preventScroll:true});
  field.setPointerCapture(pointer);point(e)
 });
 listen(field,'pointermove',e=>{
  if(!active())return;
  if(e.pointerId===pointer||(pointer===null&&e.pointerType==='mouse'&&game.phase==='live'))point(e)
 });
 listen(field,'pointerup',e=>{
  if(e.pointerId!==pointer)return;
  if(active()){point(e);if(gesture)launch()}
  pointer=gesture=null
 });
 for(const type of ['pointercancel','lostpointercapture'])listen(field,type,e=>{
  if(e.pointerId===pointer)clear()
 });
 listen(window,'blur',clear);
 listen(window,'keydown',e=>{
  if(!active()||e.target.tagName==='BUTTON'||!['ArrowLeft','KeyA','ArrowRight','KeyD','Space','Enter'].includes(e.code))return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='Space'||e.code==='Enter')launch();
  else keys.add(e.code)
 });
 listen(window,'keyup',e=>keys.delete(e.code));
 field.focus({preventScroll:true});
 function receive(m){
  const now=performance.now();received=now;
  if(Math.ceil(m.wait)!==Math.ceil(wait)){
   count.hidden=!m.wait;count.textContent=Math.ceil(m.wait);
   fx('pop',.42,m.wait?1.2:1.68)
  }
  wait=m.wait;finished=m.me.done;
  const phase=game.phase;
  motion.receive(m,now);
  if(phase!==game.phase||finished)clear();
  art.hud(m.me,m.other,m.time)
 }
 function animate(now){
  const dt=clamp((now-last)/1000,0,.06);last=now;
  raf=requestAnimationFrame(animate);
  if(lost.hidden!==(now-received<1800)){lost.hidden=now-received<1800;clear()}
  if(active()){
   const dir=Number(keys.has('ArrowRight')||keys.has('KeyD'))-Number(keys.has('ArrowLeft')||keys.has('KeyA'));
   if(dir&&game.canAim)aim((angle??game.launchAngle())+dir*dt*1.3);
   if(dir&&game.phase==='live')target=clamp((target??game.goal)+dir*dt*515,game.pw/2,W-game.pw/2);
   if(target!==null&&game.phase==='live'&&now-sent>=24){
    submit({x:target});sent=now;
    if(!dir)target=null
   }
  }
  motion.render(now);
  art.render(dt,angle,!!wait,motion.watching)
 }
 raf=requestAnimationFrame(animate);
 return {receive,confirmExit,stop(){
  cancelAnimationFrame(raf);art.stop();abort.abort();clear()
 }}
}

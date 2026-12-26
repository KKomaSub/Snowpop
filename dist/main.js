import {createAudio} from './audio.js';
import {W,SnowGame,perks} from './game.js?v=aim2';
import {preload,Painter,snowGlobe} from './paint.js?v=duel2';
import {profile,progress,fmt,loadout,startMeter,settle,slot} from './growth.js';
import {resultsHTML,roundRewards} from './results.js';
import {workshop,levelPanel} from './shop.js?v=aim2';
const $=id=>document.getElementById(id);
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const pic=name=>'<img src="art/'+(name==='sled'?data.skin+'.svg':name+'.webp')+'" alt="">';
const main=$('home'),play=$('playfield'),field=$('field'),hud=$('hud'),panel=$('panel'),sheet=$('sheet');
const snow=snowGlobe($('snow'));
// Keep the instructions with the controls even when an older page shell is cached.
field.setAttribute('aria-label','드래그로 조준하고 놓으면 발사합니다. 키보드는 좌우 방향키로 조준하고 스페이스로 발사하세요.');
$('hint').innerHTML='<b>조준하고 손을 떼면 발사!</b><span>누른 채로 방향을 맞춰요</span><span class="desktop">← → 조준　스페이스 발사</span>';
let data,storageOK=true;
try{data=profile(JSON.parse(localStorage.getItem(slot)))}catch{data=profile()}
function persist(){
 try{
  localStorage.setItem(slot,JSON.stringify(data));
  if(!storageOK){$('toast').hidden=true;storageOK=true}
 }catch{
  if(storageOK){
   $('toast').textContent='브라우저 저장이 차단돼서 게임을 닫으면 기록이 사라져요.';
   $('toast').hidden=false;storageOK=false;
  }
 }
}
function best(){
 const p=progress(data);
 $('badgeLevel').textContent='Lv. '+p.level;
 $('balance').textContent=fmt(data.coins);
 $('fillXP').style.width=p.percent+'%';
 $('progress').setAttribute('aria-label','레벨 '+p.level+' 보상 보기, 코인 '+fmt(data.coins)+'개');
 $('dockSled').src='art/'+data.skin+'.svg';$('dockPet').src='art/pet-'+data.pet+'.webp';
 const garage=document.querySelector('[data-shop=sleds]');
 garage.classList.toggle('new',data.fresh);
 document.querySelector('[data-shop=pets]').classList.toggle('new',data.freshPet);
}
persist();best();
let online=false,fighting=false;
let game=null,draw=null,modal='',pointer=null,acc=0,last=0,marks,scoreKey,lifeKey,stageKey,skillKey,saveClock=0;
const audio=createAudio({
 menu:$('menuLoop'),
 enabled:()=>data.sound,
 track:()=>document.hidden||modal==='pause'?null:(fighting||game&&modal!=='over')?'music':'home',
 refresh:audioUI
});
const {fx,sync:music,start:initSound}=audio;
function audioUI(){
 const pending=audio.waiting();
 for(const btn of document.querySelectorAll('.audio')){
  const label=pending?'배경음악 재생':data.sound?'소리 끄기':'소리 켜기';
  if(btn.getAttribute('aria-label')===label)continue;
  btn.innerHTML=icon(pending?'note':data.sound?'on':'off');
  btn.setAttribute('aria-label',label);
  btn.classList.toggle('waiting',pending)
 }
}
function toggleSound(){
 data.sound=audio.waiting()||!data.sound;persist();initSound()
}
function unlockSound(e){
 if(!e.target.closest?.('.audio,[data-action="sound"]'))audio.unlock()
}
for(const t of ['pointerdown','pointerup','touchend','keydown','click'])window.addEventListener(t,unlockSound,{capture:true,passive:true});
for(const b of document.querySelectorAll('.audio'))b.onclick=toggleSound;
function resumeSound(){if(!document.hidden)initSound()}
window.addEventListener('pageshow',resumeSound);
window.addEventListener('focus',resumeSound);
window.addEventListener('online',resumeSound);
resumeSound();
const keys=new Set(),tick=1/180;
let gesture=null;
function cancelAim(){
 if(gesture&&game?.canAim)game.manualAngle=gesture.prior;
 gesture=null
}
function resetControl(){cancelAim();pointer=null;keys.clear();acc=0}
function metrics(){
 const a=play.clientWidth,b=Math.max(120,play.clientHeight-hud.offsetHeight);
 const w=Math.min(a,b*.85);
 return {w,h:Math.min(b,w*1.91)}
}
function size(){
 if(!game)return;
 const m=metrics(),scale=Math.min(m.w/W,m.h/game.H);
 const w=W*scale,h=game.H*scale;
 hud.style.width=Math.min(play.clientWidth,Math.max(316,w))+'px';
 $('arena').style.width=w+'px';$('arena').style.height=h+'px';
 draw.resize(w,h);draw.draw(0)
}
window.addEventListener('resize',size);
const row=(name,n,image)=>'<div class="line"><span>'+(image?pic(image):'')+name+'</span><strong>'+n+'</strong></div>';
const action=(id,txt,symbol,cls='small glass')=>'<button class="'+cls+'" data-action="'+id+'">'+(symbol?icon(symbol):'')+txt+'</button>';
const closeBtn='<button data-action="close" aria-label="닫기" class="circle glass close">'+icon('close')+'</button>';
const tip=(img,ttl,content)=>'<div class="tip">'+pic(img)+'<div><b>'+ttl+'</b>'+content+'</div></div>';
function modalOpen(name,title,contents,closable=false){
 resetControl();modal=name;
 sheet.className=name;sheet.innerHTML='<h2 id="heading">'+title+'</h2>'+contents+(closable?closeBtn:'');
 if(!panel.open)panel.showModal();
 sheet.scrollTop=0;
 if(name==='upgrade'||name==='over'){
  sheet.inert=true;setTimeout(()=>{if(modal===name){sheet.inert=false;sheet.querySelector('button')?.focus({preventScroll:true})}},280);
 }else sheet.inert=false;
 music()
}
function close(){
 if(modal==='levels'&&fromWorkshop){shop.back();return}
 panel.close();sheet.inert=false;modal='';resetControl();last=performance.now();
 if(game)field.focus({preventScroll:true});music();
}
function help(){
 modalOpen('help','게임 방법',
  tip('sled','조준하고 받아치기','누른 채로 방향을 정하고 손을 떼면 발사돼요. 발사 후에는 좌우로 밀어 썰매를 움직여요.')+
  tip('star','가운데 별에 맞히기','별로 받아치면 선물을 관통해요. 별을 먹으면 눈덩이가 2개 늘어나요. 최대 4개까지 쓸 수 있어요.')+
  tip('bomb','폭탄으로 연쇄 폭발','선물을 연속으로 터뜨려요. 피버 때는 점수가 두 배예요.')+
  tip('pet-'+data.pet,'펫과 함께하기','선물을 터뜨리면 친밀도가 올라요. 스킬을 쓰면 잠시 후 다시 충전돼요. 펫 메뉴에서 자동 사용을 끌 수 있어요.')+
  tip('boss','3스테이지마다 보스 등장','눈사람을 물리치고 강화 효과를 골라요.')+
  '<p class="note">60초 러시에서 공을 모두 놓치면 3초 차감</p>'+
  '<p class="note desktop">방향키로 조준하고 스페이스로 발사해요. 발사 후엔 방향키로 이동하고 X로 펫 스킬을 써요.</p>'+action('close','알겠어요',null,'cta'),true)
}
let fromWorkshop=false;
function levels(){
 fromWorkshop=modal==='shop';
 modalOpen('levels','레벨 보상',levelPanel(data),true)
}
function records(){
 modalOpen('records','내 기록','<div class="summary">'+
   row('최고 점수',fmt(data.arcade),'cup')+row('60초 러시',fmt(data.rush),'star')+
   row('최고 스테이지',fmt(data.stage),'pine')+row('최대 콤보',fmt(data.combo),'bomb')+
   row('터뜨린 선물',fmt(data.presents),'berry')+row('보스 격파',fmt(data.boss),'boss')+
   row('보유 썰매',data.sleds.length+' / 24','sled')+row('보유 펫',data.pets.length+' / 9','pet-'+data.pet)+
   '</div>'+action('levels','레벨 보상',null,'cta'),true)
}
let noticeTimer;
function notice(txt){
 const n=$('notice');clearTimeout(noticeTimer);
 n.textContent=txt;n.hidden=false;
 noticeTimer=setTimeout(()=>n.hidden=true,1850);
}
function updateRecord(){
 if(!game||!marks)return;
 // Checkpoints protect earned currency. Keep the HUD and gear stable until the next run.
 if(!settle(data,game,marks))return;
 persist();saveClock=game.clock;
}
function pause(){
 if(!game||panel.open||game.phase==='over'||game.phase==='upgrade')return;
 updateRecord();
 modalOpen('pause','잠깐 쉬기','<div class="summary">'+row(game.rush?'남은 시간':'스테이지',game.rush?Math.ceil(game.time)+'초':game.stage)+
 row('점수',fmt(game.score))+row('최대 콤보',game.longest)+'</div>'+
 action('close','계속하기','play','cta')+'<div class="lower">'+action('again','다시 시작','retry')+action('home','처음으로','house')+'</div>'+
 '<button class="pauseAudio" data-action="sound"></button>',true);
 pauseAudio()
}
function pauseAudio(){
 const button=sheet.querySelector('.pauseAudio');
 if(button)button.innerHTML=icon(data.sound?'on':'off')+(data.sound?'소리 끄기':'소리 켜기')
}
function finish(){
 updateRecord();
 const reward=roundRewards(data,marks);
 $('notice').hidden=true;
 modalOpen('over',game.rush?'러시 종료!':'게임 종료',
  resultsHTML(data,game,marks,reward)+'<div class="resultActions">'+
  action('again','한 판 더','retry','cta')+'<div class="lower">'+action('garage','성장 메뉴',null)+action('home','처음으로','house')+'</div></div>');
 if(reward.levelUp||reward.gained.length){fx('reward',.72,1.12);vibrate(24)}
}
function upgrade(){
 updateRecord();
 modalOpen('upgrade','강화 효과 선택',game.offers.map(k=>{
  const [title,body,image]=perks[k];
  return '<button class="glass option" data-action="'+k+'">'+pic(image)+'<span><b>'+title+'</b>'+body+'</span></button>'
 }).join('')+'<p class="note">이번 도전이 끝날 때까지 유지돼요.</p>')
}
function goHome(){
 updateRecord();game=null;draw=null;close();play.hidden=true;main.hidden=false;document.body.classList.remove('playing');best();
}
function start(mode){
 if(game)updateRecord();initSound();
 main.hidden=true;play.hidden=false;document.body.classList.add('playing');
 const m=metrics();game=new SnowGame(W*m.h/m.w,mode,event,Math.random,loadout(data));
 marks=startMeter(data,mode);saveClock=0;
 $('skillIcon').src=game.pet.src;$('notice').hidden=true;
 draw=new Painter(field,game);lifeKey=scoreKey=stageKey=skillKey=null;
 close();size();updateHUD();fx('pop',.46);
}
const shop=workshop(data,{open:modalOpen,persist,fx,refresh:best});
$('progress').onclick=levels;
for(const btn of document.querySelectorAll('[data-shop]'))btn.onclick=()=>shop.show(btn.dataset.shop);
$('best').onclick=records;$('help').onclick=help;$('start').onclick=()=>start('arcade');$('rush').onclick=()=>start('rush');
$('pauseBtn').onclick=pause;
function skill(){
 if(!game||panel.open)return;
 if(!game.skillOpen){notice('Lv. '+game.pet.unlock+'에 '+game.pet.skill+' 해금');return}
 if(game.rest>0)notice(Math.ceil(game.rest)+'초 후 충전 시작');
 else if(!game.usePet())notice(game.pet.skill+'　'+Math.floor(game.energy)+'%'+(game.auto?'　자동':''));
 field.focus({preventScroll:true});
}
$('petBtn').onclick=skill;
sheet.addEventListener('click',e=>{
 const a=e.target.closest('[data-action]')?.dataset.action;
 if(!a)return;
 if(a==='close'){close();return}
 if(a==='levels'){levels();return}
 if(a==='sound'){toggleSound();pauseAudio();return}
 if(modal==='shop'){shop.handle(a);return}
 if(a==='garage'){goHome();shop.show(data.freshPet?'pets':data.fresh?'sleds':'upgrades');return}
 if(a==='again')start(game.mode);
 else if(a==='home')goHome();
 else if(modal==='upgrade'&&game.offers.includes(a)){close();game.choose(a);fx('reward',.68)}
});
function dismiss(){
 if(['pause','help','records','shop','levels'].includes(modal))close();
 else if(modal==='over')goHome()
}
panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
panel.addEventListener('click',e=>{if(e.target===panel&&modal!=='over')dismiss()});
function vibrate(t){
 if(navigator.vibrate&&matchMedia('(pointer:coarse)').matches&&navigator.userActivation?.hasBeenActive){
  try{navigator.vibrate(t)}catch{}
 }
}
function event(type,e){
 draw.effect(type,e);
 switch(type){
 case 'pet':fx('reward',.54,1.2);vibrate(20);break;
 case 'strike':fx('boom',.33,1.24);break;
 case 'serve':gesture=null;keys.clear();fx('swish',.43,1.2);break;
 case 'bounce':fx('bounce',e.perfect?.58:.4,e.perfect?1.26:1);if(e.perfect)vibrate(14);break;
 case 'pop':case 'ice':fx('pop',.5,Math.min(1.65,.89+(e.combo||1)*.036),.038);break;
 case 'bossHit':fx('boom',.55,1.38);vibrate(18);break;
 case 'burst':case 'defeat':fx('boom',.58);vibrate(24);break;
 case 'clear':updateRecord();fx('reward',.73);break;
 case 'catch':case 'fever':fx('reward',.73);break;
 case 'save':fx('pop',.77,.75);break;
 case 'lost':keys.clear();fx('fall',.52);vibrate(40);break;
 case 'next':keys.clear();updateRecord();break;
 case 'upgrade':upgrade();break;
 case 'over':finish();break;
 }
}
function updateHUD(){
 const g=game;
 $('hint').hidden=g.phase!=='ready'||g.manualAngle!==null;
 field.classList.toggle('aimable',g.canAim);
 const val=!g.skillOpen?'Lv. '+g.pet.unlock:g.rest>0?Math.ceil(g.rest)+'초':g.energy>=100?'준비':Math.floor(g.energy)+'%';
 if(val!==skillKey){
  skillKey=val;$('skillCharge').textContent=val;
  $('petBtn').classList.toggle('ready',g.energy>=100);
  $('petBtn').classList.toggle('resting',g.rest>0);
  $('petBtn').style.setProperty('--e',g.energy+'%');
  $('petBtn').setAttribute('aria-label',g.pet.name+' '+g.pet.skill+' '+val)
 }
 if(scoreKey!==g.score){
  scoreKey=g.score;$('score').textContent=fmt(g.score);
  if(g.score&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&$('score').animate)
   $('score').animate([{color:'#ffde57',transform:'scale(1.09)'},{color:'#fff',transform:'scale(1)'}],{duration:155});
 }
 if(stageKey!==g.stage){
  stageKey=g.stage;$('level').textContent=g.rush?'60초 러시':g.boss?'BOSS '+g.stage:'STAGE '+g.stage;
 }
 const n=g.rush?Math.ceil(g.time):g.lives;
 if(lifeKey!==n){
  lifeKey=n;$('lives').classList.toggle('low',g.rush&&n<=10);
  $('lives').innerHTML=g.rush?icon('watch')+n+'초':pic('heart').repeat(n);
  $('lives').setAttribute('aria-label',g.rush?'남은 시간 '+n+'초':'하트 '+n+'개')
 }
 $('fire').classList.toggle('hot',g.fire>0);
 $('bar').style.transform='scaleX('+(g.fire>0?g.fire/g.duration:g.gauge/100)+')';
}
function boardX(e){const r=field.getBoundingClientRect();return (e.clientX-r.left)*W/r.width}
function aimPointer(e){
 const r=field.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*game.H/r.height;
 // A drag on the sled works like a dial. Above it, point directly at a target.
 if(!gesture)gesture={prior:game.manualAngle,angle:game.launchAngle(),x,low:y>game.launchY-32};
 const dy=game.launchY-y;
 if(dy>55)gesture.low=false;
 game.setLaunchAngle(gesture.low?gesture.angle+(x-gesture.x)*Math.PI/W:Math.atan2(x-game.px,Math.max(32,dy)));
}
play.addEventListener('pointerdown',e=>{
 if(!game||panel.open||e.target.closest('button')||pointer!==null||!e.isPrimary||e.button!==0)return;
 e.preventDefault();initSound();pointer=e.pointerId;
 try{play.setPointerCapture(pointer)}catch{}
 if(game.canAim){keys.clear();aimPointer(e)}
 else{game.move(boardX(e));}
});
play.addEventListener('pointermove',e=>{
 if(!game||panel.open||e.target.closest('button'))return;
 if(pointer!==e.pointerId && (e.pointerType!=='mouse'||game.phase!=='live'))return;
 if(gesture&&pointer===e.pointerId)aimPointer(e);
 else if(!game.canAim)game.move(boardX(e));
});
function endTouch(e){
 if(e.pointerId!==pointer)return;
 pointer=null;
 if(!gesture)return;
 if(e.type==='pointerup'&&game?.canAim&&!panel.open){
  aimPointer(e);gesture=null;game.serve()
 }else cancelAim()
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])play.addEventListener(event,endTouch);
window.addEventListener('keydown',e=>{
 if(panel.open||online)return;
 if(!game){
  if(['Space','Enter'].includes(e.code)&&!e.repeat&&document.activeElement.tagName!=='BUTTON'){
   e.preventDefault();start('arcade');
  }return
 }
 if(e.code==='KeyX'&&!e.repeat){e.preventDefault();skill();return}
 if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();pause();return}
 if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;
 if(['ArrowLeft','ArrowRight','KeyA','KeyD','Space','Enter'].includes(e.code)){
  e.preventDefault();
  if(gesture||e.repeat)return;
  if(e.code==='Space'||e.code==='Enter'){initSound();game.serve();return}
  keys.add(e.code);
  if(game.canAim){
   field.focus({preventScroll:true});
   const dir=e.code==='ArrowLeft'||e.code==='KeyA'?-1:1;
   game.setLaunchAngle(game.launchAngle()+dir*Math.PI/180)
  }
 }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();music()}else resumeSound()});
window.addEventListener('pagehide',updateRecord);
function frame(now){
 const realTime=Math.max(0,(now-last)/1000),elapsed=Math.min(realTime,.095);last=now;
 if(!fighting)snow(now/1000,!game);
 if(game&&!panel.open){
  if(game.rush&&game.phase!=='ready'&&realTime>elapsed)game.time=Math.max(0,game.time-realTime+elapsed);
  acc+=elapsed;
  while(acc>=tick&&!panel.open){
   // A loss or a new stage can clear held keys partway through this frame.
   const dir=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0);
   if(dir&&game.canAim)game.setLaunchAngle(game.launchAngle()+tick*dir*1.3);
   else if(dir)game.move(game.px+tick*515*dir);
   acc-=tick;game.tick(tick);
  }
  if(game.clock-saveClock>=1.5&&(game.broken!==marks.broken||game.kills!==(marks.boss||0)||game.perfects!==(marks.perfects||0))){
   updateRecord();marks.perfects=game.perfects
  }
  updateHUD();draw.draw(elapsed);
 }
 requestAnimationFrame(frame);
}
preload.then(()=>{if(draw)draw.draw(0)});
requestAnimationFrame(frame);

// Keep matchmaking independent from local saves and solo play.
let duel;
async function enterDuel(code=''){
 if(online||game||panel.open)return;
 online=true;
 const button=$('versus');
 main.inert=true;
 try{
  if(!duel){
   const {createDuel}=await import('./duel.js?v=duel3');
   duel=createDuel($('duel'),{
    gear:()=>({skin:data.skin,pet:data.pet}),fx,vibrate,
    battle:active=>{
     fighting=active;$('snow').hidden=active;
     document.body.classList.toggle('playing',active);music()
    },
    exit:()=>{online=false;main.hidden=false;button.focus({preventScroll:true})}
   })
  }
  main.hidden=true;duel.open(code)
 }catch{
  online=false;main.hidden=false;$('duel').hidden=true;
  const toast=$('toast');toast.textContent='대결을 불러오지 못했어요. 새로고침해 주세요.';toast.hidden=false;
  setTimeout(()=>toast.hidden=true,3200)
 }finally{main.inert=false}
}
$('versus').onclick=()=>enterDuel();
const invite=new URLSearchParams(location.search).get('duel');
if(/^\d{4}$/.test(invite)){
 history.replaceState(null,'',location.pathname);
 enterDuel(invite)
}

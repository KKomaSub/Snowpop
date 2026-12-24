import {W,SnowGame,perks,clamp} from './game.js';
import {preload,Painter,snowGlobe} from './paint.js';
const $=id=>document.getElementById(id), fmt=n=>n.toLocaleString('ko-KR');
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const skins=['sled','glacier','tree','aurora'];
const pic=name=>'<img src="art/'+name+(skins.includes(name)?'.svg':'.webp')+'" alt="">';
const main=$('home'), play=$('playfield'), field=$('field'), hud=$('hud'), panel=$('panel'),sheet=$('sheet');
const snow=snowGlobe($('snow')),slot='snowpop.profile.1';
const data={arcade:0,rush:0,stage:0,combo:0,presents:0,boss:0,sound:true,skin:'sled',fresh:false};
try{const v=JSON.parse(localStorage.getItem(slot));if(v)for(const k of Object.keys(data))if(typeof v[k]===typeof data[k])data[k]=v[k]}catch{}
function persist(){try{localStorage.setItem(slot,JSON.stringify(data))}catch{}}
function best(){
 $('bestNum').textContent=fmt(data.arcade);
 $('best').classList.toggle('new',data.fresh);
 $('best').setAttribute('aria-label',data.fresh?'새 썰매와 기록 보기':'기록 보기')
}
const available=()=>[true,data.presents>=50,data.boss>=1,data.presents>=500];
function garage(){
 const names=['캔디','빙하','트리','오로라'],locked=['','선물 50개','보스 1회','선물 500개'];
 const opens=available();
 return '<h3>내 썰매</h3><div class="garage">'+skins.map((id,i)=>
  '<button data-action="'+id+'" aria-pressed="'+(id===data.skin)+'" '+(opens[i]?'':'disabled')+'>'+pic(id)+'<span>'+(opens[i]?names[i]:locked[i])+'</span></button>'
 ).join('')+'</div>'
}
best();
// Short effects are played from decoded buffers to keep the impact in sync with the collision.
let ctx,bgm,fetching=false,offset=0,bgmAt=0;
const buffers={},latest={};
async function initSound(){
 try{
  if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  if(fetching||buffers.music){music();return}
  fetching=true;
  await Promise.all(['pop','bounce','reward','boom','fall','swish','music'].map(async name=>{
   try{
    let buf=await fetch('fx/'+name+'.mp3').then(r=>r.arrayBuffer());
    buffers[name]=await ctx.decodeAudioData(buf);
    if(name==='music')music();
   }catch{}
  }));
  fetching=false;
 }catch{}
}
function fx(name,gain=.48,pitch=1,gap=.045){
 if(!data.sound||!ctx||!buffers[name]||document.hidden)return;
 if(ctx.currentTime-(latest[name]??-10)<gap)return;
 latest[name]=ctx.currentTime;
 const src=ctx.createBufferSource(),vol=ctx.createGain();
 src.buffer=buffers[name];src.playbackRate.value=pitch;vol.gain.value=gain;src.connect(vol).connect(ctx.destination);src.start()
}
function music(){
 if(!ctx||!buffers.music)return;
 const playing=data.sound&&game&&!panel.open&&!document.hidden;
 if(playing&&!bgm){
  const src=ctx.createBufferSource(),vol=ctx.createGain();src.buffer=buffers.music;src.loop=true;
  vol.gain.value=.28;src.connect(vol).connect(ctx.destination);src.start(0,offset);bgmAt=ctx.currentTime;bgm=src;
 }else if(!playing&&bgm){offset=game?(offset+(ctx.currentTime-bgmAt))%buffers.music.duration:0;bgm.stop();bgm=null}
}
function soundUI(){
 for(const btn of document.querySelectorAll('.audio')){
  btn.innerHTML=icon(data.sound?'on':'off');
  btn.setAttribute('aria-label',data.sound?'소리 끄기':'소리 켜기')
 }
}
soundUI();
document.querySelectorAll('.audio').forEach(btn=>btn.onclick=()=>{
 data.sound=!data.sound;soundUI();persist();if(data.sound){initSound();fx('pop')}music()
});
let game=null,draw=null,modal='',pointer=null,acc=0,last=0,marks,scoreKey,lifeKey,stageKey;
const keys=new Set(),tick=1/180;
function resetControl(){pointer=null;keys.clear();acc=0}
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
 panel.close();sheet.inert=false;modal='';resetControl();last=performance.now();
 if(game)field.focus({preventScroll:true});music();
}
function help(){
 modalOpen('help','게임 방법',
  tip('sled','좌우로 받아치기','화면을 눌러 발사하고 좌우로 밀어 썰매를 움직여요.')+
  tip('star','가운데 별에 맞히기','별로 받아치면 선물을 관통해요. 떨어지는 별은 눈덩이 2개를 더 줘요.')+
  tip('bomb','폭탄으로 연쇄 폭발','선물을 연속으로 터뜨려요. 피버 때는 점수가 두 배예요.')+
  tip('boss','3스테이지마다 보스 등장','눈사람을 물리치고 강화 효과를 골라요.')+
  '<p class="note">60초 러시에서 공을 모두 놓치면 3초 차감</p>'+
  '<p class="note desktop">방향키로 이동하고 스페이스로 발사해요.</p>'+action('close','알겠어요',null,'cta'),true)
}
function records(){
 data.fresh=false;persist();best();
 modalOpen('records','내 기록','<div class="summary">'+
   row('최고 점수',fmt(data.arcade),'cup')+row('60초 러시',fmt(data.rush),'star')+
   row('최고 스테이지',fmt(data.stage),'pine')+row('최대 콤보',fmt(data.combo),'bomb')+
   row('터뜨린 선물',fmt(data.presents),'berry')+row('보스 격파',fmt(data.boss),'boss')+
   '</div>'+garage()+action('close','확인',null,'cta'),true)
}
function updateRecord(){
 if(!game)return;
 data[game.mode]=Math.max(data[game.mode],game.score);
 data.combo=Math.max(data.combo,game.longest);
 if(!game.rush)data.stage=Math.max(data.stage,game.stage);
 const before=available();
 data.presents+=game.broken-marks.broken;data.boss+=game.kills-marks.kills;
 if(available().some((x,i)=>x&&!before[i]))data.fresh=true;
 marks.broken=game.broken;marks.kills=game.kills;persist();best();
}
function pause(){
 if(!game||panel.open||game.phase==='over'||game.phase==='upgrade')return;
 updateRecord();
 modalOpen('pause','잠깐 쉬기','<div class="summary">'+row(game.rush?'남은 시간':'스테이지',game.rush?Math.ceil(game.time)+'초':game.stage)+
 row('점수',fmt(game.score))+row('최대 콤보',game.longest)+'</div>'+
 action('close','계속하기','play','cta')+'<div class="lower">'+action('again','다시 시작','retry')+action('home','처음으로','house')+'</div>',true)
}
function finish(){
 updateRecord();const g=game;
 modalOpen('over',g.rush?'러시 종료!':'게임 종료',
  '<div class="award">'+(g.score>marks.initial?'새로운 최고 기록!':'최고 기록 '+fmt(data[g.mode]))+'</div>'+
  '<div class="final">'+pic('cup')+fmt(g.score)+'</div><div class="summary">'+
  row(g.rush?'터뜨린 선물':'스테이지',g.rush?g.broken:g.stage)+row('최대 콤보',g.longest)+row('퍼펙트 샷',g.perfects)+'</div>'+(data.fresh?'<p class="reward">새 썰매가 도착했어요!</p>':'')+
  action('again','한 판 더','retry','cta')+'<div class="lower">'+(data.fresh?action('garage','썰매 선택',null):'')+action('home','처음으로','house')+'</div>')
}
function upgrade(){
 updateRecord();
 modalOpen('upgrade','강화 효과 선택',game.offers.map(k=>{
  const [title,body,image]=perks[k];
  return '<button class="glass option" data-action="'+k+'">'+pic(image)+'<span><b>'+title+'</b>'+body+'</span></button>'
 }).join('')+'<p class="note">이번 도전이 끝날 때까지 유지돼요.</p>')
}
function goHome(){
 updateRecord();game=null;draw=null;close();play.hidden=true;main.hidden=false;document.body.classList.remove('playing');
}
function start(mode){
 if(game)updateRecord();initSound();
 main.hidden=true;play.hidden=false;document.body.classList.add('playing');
 const m=metrics();game=new SnowGame(W*m.h/m.w,mode,event);
 marks={initial:data[mode],broken:0,kills:0};
 game.skin=available()[skins.indexOf(data.skin)]?data.skin:'sled';
 draw=new Painter(field,game);lifeKey=scoreKey=stageKey=null;close();size();updateHUD();fx('pop',.46);
}
$('best').onclick=records;$('help').onclick=help;$('start').onclick=()=>start('arcade');$('rush').onclick=()=>start('rush');
$('pauseBtn').onclick=pause;
sheet.addEventListener('click',e=>{
 let a=e.target.closest('[data-action]')?.dataset.action;
 if(!a)return;
 if(a==='garage'){goHome();records();return}
 if(skins.includes(a)&&available()[skins.indexOf(a)]&&modal==='records'){
  data.skin=a;persist();fx('pop',.55);
  for(const btn of sheet.querySelectorAll('.garage button'))btn.setAttribute('aria-pressed',String(btn.dataset.action===a));
  return;
 }
 if(a==='again')start(game.mode);
 else if(a==='close')close();
 else if(a==='home')goHome();
 else if(modal==='upgrade'&&game.offers.includes(a)){close();game.choose(a);fx('reward',.68)}
});
function dismiss(){
 if(['pause','help','records'].includes(modal))close();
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
 case 'serve':fx('swish',.43,1.2);break;
 case 'bounce':fx('bounce',e.perfect?.58:.4,e.perfect?1.26:1);if(e.perfect)vibrate(14);break;
 case 'pop':case 'ice':fx('pop',.5,Math.min(1.65,.89+(e.combo||1)*.036),.038);break;
 case 'bossHit':fx('boom',.55,1.38);vibrate(18);break;
 case 'burst':case 'defeat':fx('boom',.58);vibrate(24);break;
 case 'clear':case 'catch':case 'fever':fx('reward',.73);break;
 case 'save':fx('pop',.77,.75);break;
 case 'lost':fx('fall',.52);vibrate(40);break;
 case 'next':updateRecord();break;
 case 'upgrade':upgrade();break;
 case 'over':finish();break;
 }
}
function updateHUD(){
 const g=game;
 $('hint').hidden=g.phase!=='ready';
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
play.addEventListener('pointerdown',e=>{
 if(!game||panel.open||e.target.closest('button')||pointer!==null||!e.isPrimary||e.button!==0)return;
 e.preventDefault();initSound();pointer=e.pointerId;
 try{play.setPointerCapture(pointer)}catch{}
 if(game.phase==='ready'||game.phase==='serve'){game.serve();}
 else{game.move(boardX(e));}
});
play.addEventListener('pointermove',e=>{
 if(!game||panel.open||e.target.closest('button'))return;
 if(pointer!==e.pointerId && (e.pointerType!=='mouse'||game.phase!=='live'))return;
 game.move(boardX(e));
});
function endTouch(e){if(e.pointerId===pointer){pointer=null;}}
for(const event of ['pointerup','pointercancel','lostpointercapture'])play.addEventListener(event,endTouch);
window.addEventListener('keydown',e=>{
 if(panel.open)return;
 if(!game){
  if(['Space','Enter'].includes(e.code)&&!e.repeat&&document.activeElement.tagName!=='BUTTON'){
   e.preventDefault();start('arcade');
  }return
 }
 if(e.code==='KeyP'||e.code==='Escape'){e.preventDefault();pause();return}
 if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return;
 if(['ArrowLeft','ArrowRight','KeyA','KeyD','Space','Enter'].includes(e.code)){
  e.preventDefault();keys.add(e.code);
  if(!e.repeat&&(e.code==='Space'||e.code==='Enter')){initSound();game.serve()}
 }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();music()});
window.addEventListener('pagehide',updateRecord);
function frame(now){
 const realTime=Math.max(0,(now-last)/1000),elapsed=Math.min(realTime,.095);last=now;
 snow(now/1000,!game);
 if(game&&!panel.open){
  if(game.rush&&game.phase!=='ready'&&realTime>elapsed)game.time=Math.max(0,game.time-realTime+elapsed);
  acc+=elapsed;
  const dir=(keys.has('ArrowRight')||keys.has('KeyD')?1:0)-(keys.has('ArrowLeft')||keys.has('KeyA')?1:0);
  while(acc>=tick&&!panel.open){
   if(dir)game.move(game.px+tick*515*dir);
   acc-=tick;game.tick(tick);
  }
  updateHUD();draw.draw(elapsed);
 }
 requestAnimationFrame(frame);
}
preload.then(()=>{if(draw)draw.draw(0)});
requestAnimationFrame(frame);

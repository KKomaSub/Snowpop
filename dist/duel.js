import {celebrate,finaleTitle} from './duel-finale.js?v=race5';
import {fmt} from './growth.js';
import {DURATION,STAGES} from './duel-engine.js?v=race5';
import {playDuel} from './duel-play.js?v=race5';

const endpoint='wss://snowpop-duel.ijunu3343-4e8.workers.dev/';
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const picture=(src,alt='')=>'<img src="art/'+src+'" alt="'+alt+'">';
const errors={full:'이미 두 명이 있는 방이에요.',missing:'방을 찾지 못했어요. 코드를 확인해 주세요.',expired:'기다리는 시간이 지나 방이 닫혔어요.',gone:'상대가 방을 나갔어요.',taken:'방을 만들지 못했어요. 다시 시도해 주세요.',offline:'연결이 끊겼어요. 네트워크를 확인해 주세요.',version:'새 버전이 있어요. 새로고침해 주세요.'};
const sled='<span class="dSled">'+picture('pet-bunny.webp')+picture('sled.svg')+'</span>';
const button=(id,text,cls='dSecondary')=>'<button class="'+cls+'" data-d="'+id+'">'+text+'</button>';
const closeButton='<button class="dClose glass circle" aria-label="닫기" data-d="back">'+icon('close')+'</button>';
const modes={
 score:{name:'점수전',art:'cup.webp',goal:'총점이 높은 쪽이 승리!',hint:'콤보와 피버로 점수를 올려요.'},
 boxes:{name:'상자전',art:'berry.webp',goal:'상자를 더 많이 터뜨리면 승리!',hint:'폭탄과 연쇄 파괴 포함, 보스 타격 제외'}
};
function modeLabel(mode){
 const {name,art}=modes[mode];
 return '<span class="dModeLabel">'+picture(art)+name+'</span>'
}
function selector(mode){
 return '<div class="dModes" role="group" aria-label="대결 방식">'+
  Object.keys(modes).map(id=>'<button data-d="'+id+'" aria-pressed="'+(mode===id)+'">'+modeLabel(id)+icon('checked')+'</button>').join('')+'</div>'
}
function rules(mode){
 return '<p><span>'+icon('watch')+'둘 다 완주하거나 '+DURATION+'초가 지나면</span>'+
  '<strong>'+modes[mode].goal+'</strong><small>'+modes[mode].hint+'</small></p>'+
  '<p><span class="dHearts3" role="img" aria-label="하트 3개">'+picture('heart.webp').repeat(3)+'</span>하트를 다 잃으면 즉시 패배</p>'
}
const course='<div class="dCourse" role="img" aria-label="3, 6스테이지에 눈사람 보스 등장">'+
 ['berry','sky','boss','honey','plum','boss'].map(id=>picture(id+'.webp')).join('<i></i>')+'</div>'+
 '<p class="dSubtitle">랜덤 '+STAGES+'스테이지를 같은 순서로!</p>';
function pair(left,right){
 return '<div class="dPair"><div>'+sled+'<b>나</b>'+left+'</div><i class="dVS">VS</i><div>'+sled+'<b>상대</b>'+right+'</div></div>'
}
function readyTag(ready){
 return ready?'<span class="dReady">'+icon('checked')+'준비 완료</span>':'<span>준비 중</span>'
}
function scoreTag(p,won,mode){
 const value=mode==='boxes'?fmt(p.broken)+'개':fmt(p.score)+'점';
 return '<strong'+(won?' class="dWinner"':'')+'>'+value+'</strong>'+
  '<span>'+picture('heart.webp','하트')+p.lives+' <small>'+(p.done?'완주':p.stage+'/'+STAGES+' 스테이지')+'</small></span>'
}

export function createDuel(root,{fx,vibrate,battle,exit}){
 let view='',ws=null,keepalive,deadline,code='',round=0,match=null,again=false;
 let lastSeen=0,attempts=0,mode='score';
 const $=id=>root.querySelector('#'+id);
 const send=m=>{if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m))};
 function stopGame(){
  if(match){match.stop();match=null;battle(false)}
 }
 function disconnect(){
  clearInterval(keepalive);clearTimeout(deadline);
  if(ws){send({type:'leave'});ws.close();ws=null}
  stopGame()
 }
 function page(name,title,body){
  view=name;
  root.innerHTML='<div class="dPanel d-'+name+'">'+closeButton+'<h2>'+title+'</h2>'+body+'</div>'
 }
 function home(message=''){
  disconnect();root.hidden=false;code='';
  page('menu','1:1 대결',selector(mode)+course+
   '<div class="dRules" id="dRules" aria-live="polite">'+rules(mode)+'</div>'+
   button('host','방 만들기','dPrimary')+
   '<form id="dJoin"><input id="dCode" type="text" inputmode="numeric" maxlength="4" autocomplete="off" enterkeyhint="go" placeholder="방 코드 4자리" aria-label="방 코드 4자리"><button class="dSecondary">입장</button></form>'+
   '<p role="status" class="dError" id="dError">'+message+'</p>'+
   '<div class="dDivider"></div>'+button('quick',icon('play')+' 빠른 대전','dQuick'))
 }
 function open(invite){
  root.hidden=false;
  if(invite)connect('join',invite);
  else home()
 }
 function leave(){
  disconnect();root.hidden=true;root.innerHTML='';view='';exit()
 }
 function back(){
  if(view==='game')match?.confirmExit();
  else if(view==='menu')leave();
  else home()
 }
 function offline(reason){
  if(view==='result'){
   disconnect();
   $('dAgain').textContent=reason==='gone'?'상대가 나갔어요':reason==='expired'?'대기 시간 종료':'연결이 끊겼어요';
   $('dAgain').disabled=true;return
  }
  home(errors[reason]||errors.offline)
 }
 function connect(route,join='',retry=false){
  disconnect();if(!retry)attempts=0;
  page('connect',route==='quick'?'빠른 대전':'1:1 대결','<div class="dSearch">'+sled+'</div><p class="dStatus">대결 서버 연결 중…</p>'+button('back','취소'));
  const q=new URLSearchParams({mode,code:join,v:5});
  let socket;
  try{socket=new WebSocket(endpoint+route+'?'+q)}catch{return offline('offline')}
  ws=socket;lastSeen=Date.now();
  deadline=setTimeout(()=>offline('offline'),11000);
  socket.onmessage=e=>{
   if(socket!==ws)return;
   let m;try{m=JSON.parse(e.data)}catch{return}
   clearTimeout(deadline);lastSeen=Date.now();
   switch(m.type){
    case 'room':room(m);break;
    case 'start':start(m);break;
    case 'frame':match?.receive(m);break;
    case 'result':result(m);break;
    case 'again':
     if(view==='result'){
      $('dAgain').textContent=m.self?'상대를 기다리는 중…':'재대결 수락';
      $('dAgain').disabled=m.self
     }
     break;
    case 'error':
     if(m.why==='taken'&&attempts++<2)connect(route,join,true);
     else offline(m.why);
     break;
    case 'gone':case 'expired':offline(m.type);break
   }
  };
  socket.onclose=()=>{if(ws===socket)offline('offline')};
  keepalive=setInterval(()=>{
   if(Date.now()-lastSeen>15500)offline('offline');
   else send({type:'ping'})
  },5000)
 }
 function room(m){
  // A participant joining by code or invitation always follows the host.
  code=m.code;mode=m.mode;
  if(!m.peer){
   if(!code){
    page('wait','빠른 대전',modeLabel(mode)+'<div class="dSearch">'+sled+'</div><p class="dStatus">상대를 찾고 있어요…</p>'+button('back','매칭 취소'));
    return
   }
   page('wait','친구 초대',modeLabel(mode)+
    '<div class="dSearch">'+sled+'</div>'+
    '<div class="dInvite"><span>방 코드</span><strong>'+code+'</strong></div>'+
    button('copy','초대 링크 복사','dPrimary')+'<p role="status" id="dCopy" class="dStatus">친구의 입장을 기다리는 중…</p>');
   return
  }
  if(view!=='room'){vibrate(26);fx('reward',.52)}
  page('room','대결 준비',modeLabel(mode)+pair(readyTag(m.ready),readyTag(m.otherReady))+
   '<p class="dSubtitle">랜덤 '+STAGES+'스테이지를 같은 순서로!</p>'+
   '<p class="dGear">캔디 썰매 / 모찌 자동 스킬 / 개인 강화 없음</p>'+
   '<div class="dRules">'+rules(mode)+'</div><button class="dPrimary" data-d="ready" '+(m.ready?'disabled':'')+'>'+
   (m.ready?'상대를 기다리는 중…':m.otherReady?'준비하고 시작':'준비 완료')+'</button>')
 }
 function start(m){
  stopGame();mode=m.mode;round=m.round;view='game';battle(true);again=false;
  match=playDuel(root,{seed:m.seed,mode,fx,vibrate,quit:()=>home(),control:action=>send({type:'input',round,...action})})
 }
 function result(m){
  stopGame();mode=m.mode;
  const won=m.outcome==='win',draw=m.outcome==='draw';
  const reason={lives:m.me.lives===m.other.lives?'동시에 하트 소진':won?'상대 하트 소진':'내 하트 소진',
   clear:'두 명 모두 완주',time:'시간 종료',left:'상대 기권'}[m.reason];
  page('result',finaleTitle(m.outcome),
   '<p class="dReason">'+modeLabel(mode)+reason+'</p>'+pair(scoreTag(m.me,won,mode),scoreTag(m.other,!won&&!draw,mode))+
   '<p class="dSeries">'+picture('cup.webp')+'이번 대결 전적 <strong>'+m.wins+' : '+m.otherWins+'</strong></p>'+
   '<button id="dAgain" class="dPrimary" data-d="again">'+icon('retry')+'새 맵으로 재대결</button>'+
   '<div class="dPairActions">'+button('back','다른 대결')+button('exit','처음으로')+'</div>');
  celebrate(root,m.outcome);
  fx(draw?'pop':won?'reward':'fall',.65);
  vibrate(draw?15:won?[25,55,25,55,42]:[35,80,20])
 }
 async function copy(){
  const link=location.origin+location.pathname+'?duel='+code,el=$('dCopy');
  try{await navigator.clipboard.writeText(link);el.textContent='링크를 복사했어요. 친구에게 보내세요!'}
  catch{
   const input=document.createElement('input');input.className='dLink';
   input.readOnly=true;input.setAttribute('aria-label','초대 링크');input.value=link;
   el.replaceChildren(input);input.select()
  }
 }
 root.addEventListener('submit',e=>{
  e.preventDefault();const value=$('dCode').value.trim();
  if(/^\d{4}$/.test(value))connect('join',value);
  else{$('dError').textContent='숫자 4자리를 입력해 주세요.';$('dCode').focus()}
 });
 root.addEventListener('input',e=>{
  if(e.target.id==='dCode'){e.target.value=e.target.value.replace(/\D/g,'');$('dError').textContent=''}
 });
 root.addEventListener('click',e=>{
  const id=e.target.closest('[data-d]')?.dataset.d;
  if(!id)return;
  fx('pop',.23,1.22);
  if(id==='score'||id==='boxes'){
   mode=id;
   for(const btn of root.querySelectorAll('.dModes button'))btn.setAttribute('aria-pressed',String(btn.dataset.d===mode));
   $('dRules').innerHTML=rules(mode)
  }
  if(id==='back')back();
  if(id==='exit')leave();
  if(id==='host'||id==='quick')connect(id);
  if(id==='copy')copy();
  if(id==='ready')send({type:'ready'});
  if(id==='again'&&!again){again=true;send({type:'again',round})}
 });
 window.addEventListener('keydown',e=>{
  if(!root.hidden&&e.code==='Escape'&&!e.repeat){e.preventDefault();back()}
 });
 window.addEventListener('pagehide',()=>{if(!root.hidden)leave()});
 return {open}
}

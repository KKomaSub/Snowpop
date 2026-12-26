import {sleds,pets} from './growth.js';
import {DURATION,MAX_HP,MAX_LIVES,BOOST_TIME} from './duel-engine.js?v=duel1';
import {playDuel} from './duel-play.js?v=duel1';

const endpoint='wss://snowpop-duel.ijunu3343-4e8.workers.dev/';
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const roleName={sled:'썰매',boss:'눈사람 보스'};
const goal={sled:'보스 체력 '+MAX_HP+'칸을 깎아요',boss:DURATION+'초 동안 버텨요'};
const tips={
 sled:'가운데 별로 받아치면 눈덩이가 보스를 추적해요. 별빛 유도를 쓰면 '+BOOST_TIME+'초간 선물을 관통해요.',
 boss:'좌우로 움직여 눈덩이를 피해요. 얼음 기둥으로 썰매를 맞혀 하트 '+MAX_LIVES+'개를 모두 없애도 이겨요.'
};
const errors={full:'이미 두 명이 있는 방이에요.',missing:'방을 찾지 못했어요. 코드를 확인해 주세요.',expired:'기다리는 시간이 지나 방이 닫혔어요.',gone:'상대가 방을 나갔어요.',taken:'방을 만들지 못했어요. 다시 시도해 주세요.',offline:'연결이 끊겼어요. 네트워크를 확인해 주세요.'};
const art=(role,gear)=>role==='boss'?'<img class="snowman" src="art/boss.webp" alt="">':
 '<img class="mascot" src="art/pet-'+gear.pet+'.webp" alt=""><img class="runner" src="art/'+gear.skin+'.svg" alt="">';
const button=(id,text,cls='dSecondary')=>'<button class="'+cls+'" data-d="'+id+'">'+text+'</button>';
const closeButton='<button class="dClose glass circle" aria-label="닫기" data-d="back">'+icon('close')+'</button>';
const safeGear=m=>({skin:sleds.find(i=>i.id===m.skin)?.id||'sled',pet:pets.find(i=>i.id===m.pet)?.id||'bunny'});

export function createDuel(root,{gear,fx,vibrate,battle,exit}){
 let view='',selected='sled',ws=null,keepalive,deadline,role,code='',round=0,match=null,again=false;
 let lastSeen=0,attempts=0,pairGear;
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
  root.innerHTML='<div class="dPanel d-'+name+'">'+closeButton+'<h2>'+title+'</h2>'+body+'</div>';
 }
 function portraits(info){
  return '<div class="dPair">'+['sled','boss'].map(r=>{
   const me=r===selected,tag=info?(r===role?'나':'상대'):'';
   return '<button class="dRole '+r+(info&&r===role?' isMe':'')+'" '+(info?'disabled':'data-d="'+r+'" aria-pressed="'+me+'"')+'>'+
    '<span class="dArt">'+art(r,info?safeGear(info):gear())+'</span><b>'+roleName[r]+'</b><small>'+goal[r]+'</small>'+
    (info?'<span class="dBadge '+((r===role?info.ready:info.otherReady)?'set':'')+'">'+tag+((r===role?info.ready:info.otherReady)?' 준비 완료':'')+'</span>':'')+'</button>'
  }).join('')+'<i class="dVS">VS</i></div>'
 }
 function home(message=''){
  disconnect();root.hidden=false;code='';
  page('menu','보스 대결',
   '<p class="dMeta">온라인 1:1 <i></i> 장비 능력치 동일</p>'+
   portraits()+
   button('host','선택한 역할로 방 만들기','dPrimary')+
   '<form id="dJoin"><input id="dCode" type="text" inputmode="numeric" maxlength="6" autocomplete="off" enterkeyhint="go" placeholder="방 코드 6자리" aria-label="방 코드 6자리"><button class="dSecondary">입장</button></form>'+
   '<p role="status" class="dError" id="dError">'+message+'</p>'+
   '<div class="dDivider">또는</div>'+button('quick',icon('play')+' 빠른 대전 <small>역할 랜덤</small>','dQuick'));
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
   disconnect();$('dAgain').textContent='상대가 나갔어요';$('dAgain').disabled=true;return
  }
  home(errors[reason]||errors.offline)
 }
 function connect(mode,join='',retry=false){
  disconnect();if(!retry)attempts=0;
  page('connect',mode==='quick'?'빠른 대전':'보스 대결','<div class="dSearch"><img src="art/boss.webp" alt=""></div><p class="dStatus">대결 서버 연결 중…</p>'+button('back','취소'));
  const q=new URLSearchParams({...gear(),role:selected,code:join});
  let socket;
  try{socket=new WebSocket(endpoint+mode+'?'+q)}catch{return offline('offline')}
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
      $('dAgain').textContent=m.self?'상대를 기다리는 중…':(role==='boss'?'썰매':'보스')+'로 재대결 수락';
      $('dAgain').disabled=m.self
     }
     break;
    case 'error':
     if(m.why==='taken'&&attempts++<2)connect(mode,join,true);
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
  code=m.code;role=m.role;
  if(!m.peer){
   if(!code){
    page('wait','빠른 대전','<div class="dSearch"><img src="art/boss.webp" alt=""></div><p class="dStatus">상대를 찾고 있어요…</p>'+button('back','매칭 취소'));
    return
   }
   page('wait','친구 초대',
    '<div class="dSolo">'+art(role,gear())+'</div><p class="dMine">내 역할　'+roleName[role]+'</p>'+
    '<div class="dInvite"><span>방 코드</span><strong>'+code+'</strong></div>'+
    button('copy','초대 링크 복사','dPrimary')+'<p role="status" id="dCopy" class="dStatus">친구의 입장을 기다리는 중…</p>');
   return
  }
  if(view!=='room'){vibrate(26);fx('reward',.52)}
  page('room','대결 준비',portraits(m)+'<div class="dRules"><b>'+roleName[role]+'</b>'+tips[role]+
   '<small class="desktop">← → 이동　'+(role==='sled'?'스페이스 발사　':'')+'X 스킬</small></div>'+
   '<p class="dMeta">'+(m.otherReady?'상대가 준비됐어요':'두 명 모두 준비하면 시작해요')+'</p>'+
   '<button class="dPrimary" data-d="ready" '+(m.ready?'disabled':'')+'>'+(m.ready?'상대를 기다리는 중…':'준비 완료')+'</button>')
 }
 function start(m){
  stopGame();role=m.role;round=m.round;view='game';battle(true);again=false;
  pairGear=safeGear(m);
  match=playDuel(root,{role,gear:pairGear,fx,vibrate,quit:()=>home(),control:action=>send({type:'input',round,...action})})
 }
 function result(m){
  stopGame();
  const won=role===m.winner,reason={ko:'보스 체력 소진',lives:'썰매 하트 소진',time:'시간 종료',left:'상대 기권'}[m.reason];
  const next=role==='boss'?'썰매':'보스';
  page('result',won?'승리!':'패배',
   '<div class="dSolo">'+art(m.winner,pairGear)+'</div><p class="dMine">'+reason+'</p>'+
   '<div class="dScore"><span>나</span><b>'+m.wins+' : '+m.otherWins+'</b><span>상대</span></div>'+
   '<button id="dAgain" class="dPrimary" data-d="again">'+next+'로 다시 대결</button>'+
   '<div class="dPairActions">'+button('back','다른 대결')+button('exit','처음으로')+'</div>');
  fx(won?'reward':'fall',.65);vibrate(won?36:15)
 }
 async function copy(){
  const link=location.origin+location.pathname+'?duel='+code,el=$('dCopy');
  try{await navigator.clipboard.writeText(link);el.textContent='링크를 복사했어요. 친구에게 보내세요!'}
  catch{el.innerHTML='<input class="dLink" readonly aria-label="초대 링크" value="'+link+'">';el.firstChild.select()}
 }
 root.addEventListener('submit',e=>{
  e.preventDefault();const value=$('dCode').value.trim();
  if(/^\d{6}$/.test(value))connect('join',value);
  else{$('dError').textContent='숫자 6자리를 입력해 주세요.';$('dCode').focus()}
 });
 root.addEventListener('input',e=>{
  if(e.target.id==='dCode'){e.target.value=e.target.value.replace(/\D/g,'');$('dError').textContent=''}
 });
 root.addEventListener('click',e=>{
  const id=e.target.closest('[data-d]')?.dataset.d;
  if(!id)return;
  fx('pop',.23,1.22);
  if(id==='back')back();
  if(id==='exit')leave();
  if(id==='boss'||id==='sled'){
   selected=id;
   for(const btn of root.querySelectorAll('.dRole'))btn.setAttribute('aria-pressed',btn.dataset.d===id)
  }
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

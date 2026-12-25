import {fmt,progress,describe,acquire,status,catalog,skillLevel,bond,bondSteps,reward} from './growth.js';
import {unlocks,cardsHTML} from './results.js';
const $=id=>document.getElementById(id);
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
export const gold=n=>'<span class="money"><i class="coin"></i>'+fmt(n)+'</span>';
const labels={upgrades:'업그레이드',sleds:'썰매 상점',pets:'펫'};
const equipment=['sleds','pets'];
const equipped=(d,kind)=>kind==='sleds'?d.skin:d.pet;
export function ownedItems(d,kind){
 const current=equipped(d,kind);
 return catalog[kind].filter(i=>d[kind].includes(i.id))
  .sort((a,b)=>Number(b.id===current)-Number(a.id===current));
}
export function loadoutHTML(d,kind){
 return equipment.map(key=>{
  const items=ownedItems(d,key),item=items[0],label=key==='sleds'?'내 썰매':'내 펫';
  return '<button class="gearPick '+key+'" data-action="owned-'+key+'" aria-controls="inventory" aria-expanded="'+(kind===key)+'">'+
   '<img src="'+item.src+'" alt=""><span><small>'+label+' '+items.length+'</small><b>'+item.name+'</b></span><i></i></button>'
 }).join('')
}
export function upgradeArt(d,item){
 if(item.id==='width')return catalog.sleds.find(s=>s.id===d.skin).src;
 if(item.id==='friend')return catalog.pets.find(p=>p.id===d.pet).src;
 return item.src
}
function remaining(item){
 if(item.id==='glacier')return '선물 50개';
 if(item.id==='tree')return '보스 1회 격파';
 if(item.id==='aurora')return '선물 500개';
 return '';
}
export function levelPanel(d){
 const p=progress(d),level=p.level;
 let html='<div class="statusCard"><div><b>Lv. '+level+'</b>'+gold(d.coins)+'</div><div class="exp"><i style="width:'+p.percent+'%"></i></div><p>'+fmt(p.now)+' / '+fmt(p.need)+' XP</p></div>';
 html+='<p class="note">선물 하나에 3 XP와 코인 1개를 받아요.<br>레벨 보상은 자동으로 지급돼요.</p><div class="road">';
 for(let i=level;i<=Math.max(25,level+4);i++){
  const next=i===level+1;
  const items=unlocks(d,i-1,i,true);
  html+='<div class="milestone '+(next?'next':'')+'"><div class="milestoneHead"><b>Lv. '+i+'</b>'+gold(reward(i))+(i===level?'<em>지급 완료</em>':next?'<em>다음 보상</em>':'')+'</div>'+(items.length?cardsHTML(items):'')+'</div>'
 }
 return html+'</div>';
}
export function workshop(d,{open,persist,fx,refresh}){
 let tab='upgrades',kind=tab,id='width',notifyTimer=0;
 const selectDefault=()=>kind==='pets'?d.pet:kind==='sleds'?d.skin:catalog.upgrades.find(i=>status(d,kind,i).can)?.id||'width';
 function show(page,selected=null,section=page){
  tab=page;kind=section;id=selected||selectDefault();
  const flag=kind==='pets'?'freshPet':kind==='sleds'?'fresh':null;
  if(flag&&d[flag]){d[flag]=false;persist();refresh()}
  const tabs=Object.keys(labels).map(t=>'<button aria-pressed="'+(t===tab)+'" data-action="tab-'+t+'">'+labels[t]+'</button>').join('');
  const gear=tab==='upgrades'?'<div id="loadout"></div>':'';
  open('shop',labels[tab],'<div id="wallet"></div><div class="tabs">'+tabs+'</div>'+gear+'<div id="inventory" class="'+kind+'" tabindex="0"></div><div id="detail"></div><div id="receipt" role="status" hidden></div>',true);
  render();
  const item=document.querySelector('#inventory .picked');
  if(item&&item.offsetTop+item.offsetHeight>$('inventory').clientHeight)$('inventory').scrollTop=item.offsetTop-6;
 }
 function render(){
  const lvl=progress(d).level,up=kind==='upgrades',collection=tab==='upgrades'&&!up;
  if(tab==='upgrades')$('loadout').innerHTML=loadoutHTML(d,kind);
  $('wallet').innerHTML='<button data-action="levels">Lv. '+lvl+'<span>레벨 보상</span></button>'+gold(d.coins);
  const grid=$('inventory'),y=grid.scrollTop;
  const items=collection?ownedItems(d,kind):catalog[kind];
  grid.innerHTML=items.map(i=>{
   const s=status(d,kind,i);
   let tag=s.selected?icon('checked')+'장착 중':s.owned?'보유':s.full?'최대 강화':s.locked?icon('lock')+'Lv. '+s.needed:gold(s.cost);
   let pips=up?'<i class="dots">'+Array.from({length:i.max},(_,j)=>'<i class="'+(j<s.rank?'lit':'')+'"></i>').join('')+'</i>':'';
   const src=up?upgradeArt(d,i):i.src;
   return '<button class="tile '+(id===i.id?'picked ':'')+(s.locked&&!s.full?'locked ':'')+(s.selected?'equipped':'')+'" data-action="view-'+i.id+'" aria-pressed="'+(id===i.id)+'"><span class="sample"><img src="'+src+'" alt=""></span><b>'+i.name+'</b>'+pips+'<small>'+tag+'</small></button>'
  }).join('');
  grid.scrollTop=collection?0:y;
  detail();
 }
 function detail(){
  const i=catalog[kind].find(e=>e.id===id),s=status(d,kind,i),lvl=progress(d).level;
  const up=kind==='upgrades',pet=kind==='pets',alt=remaining(i);
  let caption=s.selected?'장착 중':s.owned?'장착하기':s.full?'최대 강화':s.locked?'Lv. '+s.needed+'에 해금':s.cost>d.coins?gold(s.cost-d.coins)+' 부족':(up?'강화':'구매 후 장착')+' '+gold(s.cost);
  let title=i.name,body='',small='';
  if(up){
   const v=n=>describe({[i.id]:i.amount*n});
   title+=' <em>'+s.rank+' / '+i.max+'</em>';
   body='<p>'+v(s.rank)+'</p><p class="bonus">'+(s.full?'최대 단계에 도달했어요':'다음 단계　'+v(s.rank+1))+'</p>';
  }else{
   body='<p>'+describe(i.base)+'</p>';
   let extra=pet?i.skill+'　'+i.detail+' (재충전 대기 '+i.rest+'초)':describe(i.extra);
   const unlock=pet?skillLevel(d,i):i.unlock,active=lvl>=unlock;
   body+='<p class="'+(active?'bonus':'future')+'">'+(active?icon('checked'):icon('lock')+'Lv. '+unlock+' ')+extra+'</p>';
   if(alt&&s.locked)small='<p class="bonus">Lv. '+i.level+' 또는 '+alt+' 달성 시 지급</p>';
   if(pet){
    const b=bond(d,id),num=d.bonds[id]||0;
    title+=' <em>친밀도 '+b+'</em>';
    const hint=b===5?'MAX':(num-bondSteps[b-1])+' / '+(bondSteps[b]-bondSteps[b-1]);
    small='<div class="petrow"><span>선물 '+hint+'　충전 +'+((b-1)*10)+'%</span><button data-action="auto" aria-pressed="'+d.auto+'">스킬 '+(d.auto?'자동':'수동')+'</button></div>'
   }
  }
  $('detail').innerHTML='<div class="desc"><div><h3>'+title+'</h3>'+body+small+'</div></div><button class="buy" data-action="buy" '+(s.can?'':'disabled')+'>'+caption+'</button>';
 }
 function receipt(text){
  const el=$('receipt');
  el.hidden=false;el.textContent=text;clearTimeout(notifyTimer);
  notifyTimer=setTimeout(()=>el.hidden=true,1400)
 }
 function handle(key){
  if(key.startsWith('tab-')){show(key.slice(4));return}
  if(key.startsWith('owned-')){
   const section=key.slice(6);
   if(equipment.includes(section))show('upgrades',null,kind===section?'upgrades':section);
   return
  }
  if(key.startsWith('view-')){
   id=key.slice(5);
   for(const b of $('inventory').querySelectorAll('.tile')){
    const selected=b.dataset.action===key;
    b.classList.toggle('picked',selected);b.setAttribute('aria-pressed',selected)
   }
   fx('pop',.23,1.4);detail();return;
  }
  if(key==='auto'){
   d.auto=!d.auto;persist();detail();
   receipt(d.auto?'충전되면 자동으로 사용해요':'충전되면 펫 버튼을 누르세요');return
  }
  if(key==='buy'&&acquire(d,kind,id)){
   persist();refresh();render();fx('reward',.6);
   const item=catalog[kind].find(i=>i.id===id);
   receipt(item.name+(kind==='upgrades'?' 강화 완료':' 장착 완료'));
   const buy=document.querySelector('#detail .buy');
   if(!buy.disabled){buy.disabled=true;setTimeout(()=>{if(buy.isConnected)buy.disabled=false},360)}
  }
 }
 return {show,handle,back:()=>show(tab,id,kind)}
}

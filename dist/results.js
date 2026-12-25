import {fmt,progress,sleds,pets,upgrades,skillLevel,bond} from './growth.js';

const equipment=[...pets,...sleds];
const card=(item,type,label,name=item.name)=>({item,type,label,name});
const owns=(d,item)=>d.pets.includes(item.id)||d.sleds.includes(item.id);
function gift(item){
 return card(item,'gift',pets.includes(item)?'펫 획득':'썰매 획득')
}

// The roadmap previews all options. A run only celebrates skills the player can use.
export function unlocks(d,from,to,preview=false){
 const within=n=>from<n&&n<=to;
 const cards=[];
 if(preview)for(const i of equipment){
  if(!i.cost&&within(i.level))cards.push(gift(i))
 }
 for(const i of pets){
  if(within(skillLevel(d,i))&&(preview||owns(d,i)))cards.push(card(i,'skill','펫 스킬',i.skill))
 }
 for(const i of sleds){
  if(within(i.unlock)&&(preview||owns(d,i)))cards.push(card(i,'skill','추가 능력'))
 }
 for(const i of upgrades)if(within(i.level))cards.push(card(i,'boost','강화 해금'));
 for(const i of equipment){
  if(i.cost&&within(i.level)&&(preview||!owns(d,i)))cards.push(card(i,'shopItem',pets.includes(i)?'펫 상점':'썰매 상점'))
 }
 return cards
}
export function roundRewards(d,m){
 const p=progress(d),pet=pets.find(i=>i.id===d.pet);
 const gained=equipment.filter(i=>m.newItems.includes(i.name)).map(gift);
 const rank=bond(d,d.pet);
 if(rank>m.startBond)gained.push(card(pet,'friend','친밀도 '+rank));
 const opened=unlocks(d,m.start,p.level);
 return {p,gained,opened,levelUp:p.level>m.start}
}
export function cardsHTML(cards){
 return '<div class="lootGrid">'+cards.map(({item,type,label,name})=>
  '<div class="loot '+type+'"><div><img src="'+item.src+'" alt=""></div><b>'+name+'</b><small>'+label+'</small></div>'
 ).join('')+'</div>'
}
export function resultsHTML(d,g,m,summary=roundRewards(d,m)){
 const {p,gained,opened,levelUp}=summary;
 const pet=pets.find(i=>i.id===d.pet);
 const meter='<div class="roundLevel'+(levelUp?' levelUp':'')+'">'+
  '<img class="levelArt" src="'+(levelUp?'art/star.webp':pet.src)+'" alt="">'+
  '<div class="levelInfo"><div><b>'+(levelUp?'레벨 업! ':'')+'Lv. '+p.level+'</b><strong>+'+fmt(m.xp)+' XP</strong></div>'+
  '<div class="exp"><i style="width:'+p.percent+'%"></i></div>'+
  '<div><span>'+fmt(p.now)+' / '+fmt(p.need)+' XP</span><span class="money"><i class="coin"></i>+'+fmt(m.coins)+'</span></div></div></div>';
 const stats=[[g.rush?'터뜨린 선물':'스테이지',g.rush?g.broken:g.stage],['최대 콤보',g.longest],['퍼펙트 샷',g.perfects]];
 const score='<div class="roundScore"><img src="art/cup.webp" alt=""><div><b>'+fmt(g.score)+'</b><span>'+
  (g.score>m.initial?'새로운 최고 기록!':'최고 기록 '+fmt(d[g.mode]))+'</span></div></div>';
 const strip='<div class="roundStats">'+stats.map(([k,v])=>'<div><span>'+k+'</span><b>'+fmt(v)+'</b></div>').join('')+'</div>';
 const tiles=gained.length?cardsHTML(gained):'';
 const reveal=opened.length?'<details class="unlocks"'+(!gained.length&&opened.length<=4?' open':'')+'><summary>'+
  '<span>새로 열린 항목 <b>'+opened.length+'개</b></span><span class="peek">'+
  opened.slice(0,3).map(c=>'<img src="'+c.item.src+'" alt="">').join('')+
  '</span></summary>'+cardsHTML(opened)+'</details>':'';
 return '<div class="resultBody">'+score+strip+meter+tiles+reveal+'</div>'
}

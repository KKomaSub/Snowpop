// Persistent collection. Purchases use only coins earned in this browser.
export const slot='snowpop.profile.1';
export const fmt=n=>n.toLocaleString('ko-KR');
const number=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1e9):0;
export const stats={
 width:n=>'썰매 너비 +'+n+'%', zone:n=>'퍼펙트 범위 +'+n+'%', magnet:n=>'아이템 획득 범위 +'+n,
 chain:n=>'콤보 유지 +'+n+'초', charge:n=>'피버 충전 +'+n+'%', fire:n=>'피버 지속 +'+n+'초',
 points:n=>'점수 +'+n+'%', gold:n=>'코인 획득 +'+n+'%', learn:n=>'경험치 +'+n+'%',
 blast:n=>'폭발 반경 +'+n+'%', armor:n=>'시작 방패 +'+n+'개', pierce:n=>'퍼펙트 관통 +'+n+'회',
 fuel:n=>'시작 피버 +'+n+'%', twin:n=>'매 스테이지 첫 발사 +'+n+'구',
 slay:n=>'보스 타격 점수 +'+n+'%', friend:n=>'펫 스킬 충전 +'+n+'%', recover:n=>'목숨을 잃으면 피버 +'+n+'%',
 bounce:n=>'퍼펙트 추가 점수 +'+n, first:n=>'매 '+n+'스테이지마다 방패 1개'
};
export const describe=bonus=>Object.entries(bonus).map(([k,v])=>stats[k](+v.toFixed(2))).join(' / ');
export const sleds=[
 // id, title, level, price, base stats, mastery level, mastery stats
 ['sled','캔디',1,0,{bounce:40},3,{width:5}],
 ['cocoa','핫초코',1,160,{chain:.4},4,{learn:12}],
 ['mint','민트 소다',1,200,{width:8},5,{magnet:14}],
 ['glacier','빙하',2,0,{zone:20},5,{fire:1}],
 ['honey','꿀단지',2,260,{gold:15},6,{bounce:80}],
 ['polar','북극 탐험',3,350,{armor:1},7,{width:8}],
 ['ribbon','빨간 리본',3,400,{charge:15},7,{fire:1.5}],
 ['tree','트리',4,0,{magnet:22},8,{first:3}],
 ['prism','프리즘',4,460,{points:15},8,{pierce:1}],
 ['belle','은방울',5,600,{friend:25},9,{chain:.6}],
 ['comet','혜성',5,760,{pierce:1},10,{fuel:35}],
 ['cookie','진저 쿠키',6,870,{learn:22},10,{gold:15}],
 ['lantern','별빛 등불',7,1000,{fuel:45},11,{charge:15}],
 ['crystal','수정 궁전',8,1200,{width:15},12,{zone:22}],
 ['ember','불꽃 축제',9,1320,{blast:25},13,{points:18}],
 ['aurora','오로라',10,0,{fire:1.8},14,{charge:20}],
 ['pirate','황금 해적',10,1500,{gold:30},14,{slay:80}],
 ['bloom','눈꽃 정원',11,1680,{friend:30,magnet:12},15,{learn:18}],
 ['royal','황금 왕관',12,2000,{points:28},16,{bounce:220}],
 ['moon','달빛 수호자',13,2250,{first:2},17,{recover:65}],
 ['meteor','유성우',14,2600,{twin:1},18,{blast:25}],
 ['dragon','화룡',16,3000,{pierce:2,slay:100},20,{fire:2}],
 ['nova','초신성',18,3500,{blast:35,fuel:50},22,{friend:45}],
 ['solstice','겨울의 별',20,4200,{twin:1,zone:30},25,{first:2,points:25}]
].map(([id,name,level,cost,base,unlock,extra])=>({id,name,level,cost,base,unlock,extra,src:'art/'+id+'.svg'}));
export const pets=[
 ['bunny','모찌',1,0,{magnet:12},3,'눈송이 분열','눈덩이 2개 발사',27],
 ['cub','폴라',3,240,{width:6},5,'얼음 성벽','방패 1개 생성',31],
 ['fox','단풍',4,350,{charge:12},6,'불꽃 꼬리','피버 4초 발동',31],
 ['deer','루루',5,500,{chain:.4},7,'루돌프의 질주','15초간 썰매 확장',26],
 ['owl','부엉이 박사',6,660,{learn:18},8,'정밀 사격','선물 3개 또는 보스 2회 공격',28],
 ['cat','치즈',7,0,{gold:18},9,'황금 발톱','점수 2,000점과 코인 15개',31],
 ['seal','포동',10,960,{zone:18},12,'빙하 자석','14초간 아이템 자동 수집',26],
 ['panda','바오',12,1300,{points:15},14,'대나무 간식','하트 1개 회복. 하트가 가득 차거나 러시일 때는 방패 1개',40],
 ['wyrm','용용이',16,2000,{blast:20},18,'용의 숨결','선물 6개 또는 보스 3회 공격',35]
].map(([id,name,level,cost,base,unlock,skill,detail,need])=>({id,name,level,cost,base,unlock,skill,detail,need,rest:({bunny:6,panda:12,cub:9,fox:6,deer:9,seal:9})[id]||5,src:'art/pet-'+id+'.webp'}));
export const upgrades=[
 ['width','넓은 썰매',1,60,3,5,'sled.svg'],
 ['points','별빛 점수',1,70,4,6,'star.webp'],
 ['chain','콤보 시계',2,80,.16,5,'plum.webp'],
 ['magnet','선물 자석',3,95,5,5,'pine.webp'],
 ['charge','피버 엔진',4,105,5,5,'ember.svg'],
 ['learn','눈꽃 공부',5,140,5,4,'sky.webp'],
 ['blast','불꽃 탄약',6,160,5,5,'bomb.webp'],
 ['gold','황금 주머니',7,170,5,5,'cup.webp'],
 ['zone','정밀 조준',8,190,6,5,'glacier.svg'],
 ['friend','환상의 짝꿍',9,200,6,5,'pet-bunny.webp'],
 ['fire','불꽃 연장',10,230,.4,5,'meteor.svg'],
 ['fuel','빠른 출발',12,270,10,4,'honey.webp']
].map(([id,name,level,cost,amount,max,art])=>({id,name,level,cost,amount,max,src:'art/'+art}));
export const catalog={sleds,pets,upgrades};
export const bondSteps=[0,60,180,400,800];
export const bond=(d,id)=>bondSteps.filter(v=>(d.bonds[id]||0)>=v).length;
const threshold=level=>(level-1)*(80+12*(level-2));
export function progress(d){
 const level=Math.floor((Math.sqrt(68*68+48*d.xp)-68)/24)+1;
 const need=threshold(level+1)-threshold(level),now=d.xp-threshold(level);
 return {level,now,need,percent:now*100/need};
}
export const reward=level=>level===1?200:50+Math.min(200,10*level)+(level%5===0?150:0);
function gifts(d,level){
 const added=[];
 for(const key of ['sleds','pets'])for(const e of catalog[key]){
  if(e.cost===0&&e.level<=level&&!d[key].includes(e.id)){
   d[key].push(e.id);added.push(e.name);
   d[key==='pets'?'freshPet':'fresh']=true;
  }
 }
 return added
}
function legacyAwards(d){
 const added=[];
 for(const [ok,id] of [[d.presents>=50,'glacier'],[d.boss>=1,'tree'],[d.presents>=500,'aurora']]){
  if(ok&&!d.sleds.includes(id)){
   d.sleds.push(id);added.push(sleds.find(x=>x.id===id).name);
  }
 }
 if(added.length)d.fresh=true;
 return added
}
// Keep previously earned skills usable after the level gates change.
const previousSkillLevels={cub:4,fox:5,deer:6,owl:7,cat:8,seal:10,panda:12,wyrm:16};
export function skillLevel(d,item){
 return d?.earlySkills?.includes(item.id)?previousSkillLevels[item.id]:item.unlock;
}
export function profile(raw){
 const old=raw&&typeof raw==='object'?raw:{};
 const d={version:3,earlySkills:[],skin:'sled',pet:'bunny',sleds:['sled'],pets:['bunny'],ranks:{},bonds:{},fresh:old.fresh===true,freshPet:old.freshPet===true,sound:old.sound!==false,auto:old.auto!==false};
 for(const k of ['arcade','rush','stage','combo','presents','boss'])d[k]=number(old[k]);
 if(old.version===2||old.version===3){
  d.xp=number(old.xp);d.coins=number(old.coins);
  for(const k of ['sleds','pets'])for(const item of catalog[k]){
   if(Array.isArray(old[k])&&old[k].includes(item.id)&&!d[k].includes(item.id))d[k].push(item.id);
  }
  for(const item of upgrades)d.ranks[item.id]=Math.min(item.max,number(old.ranks?.[item.id]));
  const level=progress(d).level;
  for(const item of pets){
   d.bonds[item.id]=number(old.bonds?.[item.id]);
   const earned=old.version===2||(Array.isArray(old.earlySkills)&&old.earlySkills.includes(item.id));
   if(earned&&d.pets.includes(item.id)&&level>=previousSkillLevels[item.id]&&level<item.unlock)d.earlySkills.push(item.id);
  }
 }else{
  d.xp=Math.min(1e9,d.presents*3+d.boss*60);d.coins=200+d.presents+d.boss*45;
  for(let l=2;l<=progress(d).level;l++)d.coins+=reward(l);
 }
 legacyAwards(d);gifts(d,progress(d).level);
 if(d.sleds.includes(old.skin))d.skin=old.skin;
 if(d.pets.includes(old.pet))d.pet=old.pet;
 return d
}
export function status(d,kind,item){
 const level=progress(d).level,rank=d.ranks[item.id]||0,up=kind==='upgrades';
 const owned=!up&&d[kind].includes(item.id),selected=owned&&d[kind==='sleds'?'skin':'pet']===item.id;
 const needed=item.level+(up?rank:0),cost=up?Math.round(item.cost*(1+rank*.65)):owned?0:item.cost;
 const locked=!owned&&level<needed,full=up&&rank>=item.max;
 return {rank,owned,selected,needed,cost,locked,full,can:!full&&!locked&&!selected&&cost<=d.coins};
}
export function acquire(d,kind,id){
 const item=Object.hasOwn(catalog,kind)&&catalog[kind].find(x=>x.id===id);
 if(!item)return false;
 const s=status(d,kind,item);
 if(!s.can)return false;
 d.coins-=s.cost;
 if(kind==='upgrades')d.ranks[id]=s.rank+1;
 else{
  if(!s.owned)d[kind].push(id);
  d[kind==='sleds'?'skin':'pet']=id;
 }
 return true
}
export function loadout(d){
 const sled=sleds.find(i=>i.id===d.skin)||sleds[0],pet=pets.find(i=>i.id===d.pet)||pets[0];
 const level=progress(d).level;
 const mods=Object.fromEntries(Object.keys(stats).map(key=>[key,0]));
 const add=obj=>{for(const [k,v] of Object.entries(obj))mods[k]+=v};
 add(sled.base);add(pet.base);
 if(level>=sled.unlock)add(sled.extra);
 for(const e of upgrades)mods[e.id]+=e.amount*(d.ranks[e.id]||0);
 return {mods,skin:sled.id,pet:{...pet,unlock:skillLevel(d,pet)},level,auto:d.auto,bond:bond(d,pet.id)};
}
export function startMeter(d,mode){
 return {mode,initial:d[mode],xp:0,coins:0,paid:0,earned:0,broken:0,start:progress(d).level,awards:[],newItems:[],startBond:bond(d,d.pet)}
}
// Settle differences from the last checkpoint, even when pause and pagehide fire together.
export function settle(d,g,m){
 const b=g.permanent,level=progress(d).level;
 const cleared=g.cleared;
 const xpRaw=g.broken*3+g.perfects*4+g.kills*60+cleared*24;
 const coinRaw=g.broken+g.perfects+g.kills*45+cleared*12;
 // Preserve fractional rewards without applying newly unlocked bonuses to old hits.
 const xpScaled=(m.xpScaled||0)+(xpRaw-(m.xpRaw||0))*(100+b.learn);
 const coinScaled=(m.coinScaled||0)+(coinRaw-(m.coinRaw||0))*(100+b.gold);
 const allXP=Math.floor(xpScaled/100);
 const allCoins=Math.floor(coinScaled/100)+g.petCoins;
 const earned=allCoins-m.earned,exp=allXP-m.paid;
 if(exp<0||earned<0||g.broken<m.broken)return null;
 Object.assign(m,{xpScaled,coinScaled,xpRaw,coinRaw});
 d[g.mode]=Math.max(d[g.mode],g.score);
 d.combo=Math.max(d.combo,g.longest);
 if(!g.rush)d.stage=Math.max(d.stage,g.stage);
 const extra=g.broken-m.broken;
 d.presents+=extra;d.boss+=g.kills-(m.boss||0);
 d.bonds[g.pet.id]=(d.bonds[g.pet.id]||0)+extra;
 d.coins+=earned;d.xp+=exp;
 m.broken=g.broken;m.boss=g.kills;m.paid=allXP;m.earned=allCoins;m.xp+=exp;m.coins+=earned;
 const next=progress(d).level;
 let bonus=0;
 for(let l=level+1;l<=next;l++){bonus+=reward(l);m.awards.push(l)}
 d.coins+=bonus;m.coins+=bonus;
 const added=[...legacyAwards(d),...gifts(d,next)];m.newItems.push(...added);
 return {level:next,changed:level!==next,bonus,added,exp,earned}
}

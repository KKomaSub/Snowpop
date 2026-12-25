/** Run with Node 24: node --test tests/progression.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {unlocks} from "../dist/results.js";
import {SnowGame} from '../dist/game.js';
import {ownedItems,loadoutHTML,upgradeArt} from '../dist/shop.js';
import {
  profile, progress, reward, acquire, status, loadout, settle, startMeter, bond,
  sleds, pets, upgrades, catalog, describe, bondSteps
} from '../dist/growth.js';

const xpAt = l => (l-1)*(80+12*(l-2));
const user = (level, opts={}) => profile({version:3, xp:xpAt(level), coins:100000, auto:false, ...opts});
const withPet = (p, l=p.unlock, extra={}) => user(l, {pets:[p.id], pet:p.id, ...extra});
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, 'expected '+a+' ≈ '+b);
const game = (d, mode='arcade') => new SnowGame(760,mode,()=>{},()=>.3,loadout(d));
const dt=1/180;

test('migrate v1 inventory, preferences, records and lifetime earnings exactly once', () => {
  const v1={skin:'aurora', presents:500, boss:2, sound:false, arcade:3989, rush:200, stage:5, combo:9};
  const migrated=profile(v1);
  assert.equal(migrated.version,3);
  for(const k of Object.keys(v1))assert.equal(migrated[k],v1[k]);
  assert.equal(migrated.xp,1620);
  assert.equal(migrated.pet,'bunny');
  for(const id of ['sled','glacier','tree','aurora'])assert.ok(migrated.sleds.includes(id));
  let coins=200+500+90;
  for(let l=2;l<=progress(migrated).level;l++)coins+=reward(l);
  assert.equal(migrated.coins,coins);
  const reloaded=profile(JSON.parse(JSON.stringify(migrated)));
  assert.equal(reloaded.coins,coins);
  assert.equal(reloaded.xp,migrated.xp);
  assert.equal(reloaded.skin,'aurora');
  assert.equal(profile({presents:50,skin:'glacier'}).skin,'glacier');
  assert.equal(profile({boss:1,skin:'tree'}).skin,'tree');
  const clean=profile({version:2,skin:'fake',pet:'fake',xp:-1,coins:-10,sleds:['fake'],ranks:{width:999}});
  assert.equal(clean.xp,0);
  assert.equal(clean.coins,0);
  assert.equal(clean.skin,'sled');
  assert.equal(clean.pet,'bunny');
  assert.equal(clean.ranks.width,upgrades.find(u=>u.id==='width').max);
});

test('XP boundaries, automatic gifts and locks',()=>{
  const d=profile();
  assert.equal(d.coins,reward(1));
  assert.deepEqual(progress(d),{level:1,now:0,need:80,percent:0});
  for(let l=2;l<=75;l++){
    const at=progress(user(l));
    assert.equal(at.level,l);
    assert.equal(at.now,0);
    assert.equal(at.need,xpAt(l+1)-xpAt(l));
    const prev=progress(user(l,{xp:xpAt(l)-1}));
    assert.equal(prev.level,l-1);
    assert.equal(prev.now,prev.need-1);
  }
  for(const kind of ['sleds','pets'])for(const item of catalog[kind]){
    if(item.level>1){
      const early=user(item.level-1);
      assert.ok(status(early,kind,item).locked);
      assert.equal(acquire(early,kind,item.id),false);
      assert.equal(early.coins,100000);
    }
    const at=user(item.level);
    assert.equal(at[kind].includes(item.id),item.cost===0);
    assert.ok(unlocks(at,item.level-1,item.level,true).some(c=>c.item===item));
  }
});

test('shop, equipment, prices and mastery for all 24 sleds and 9 pets',()=>{
  assert.equal(new Set(sleds.map(s=>s.id)).size,24);
  assert.equal(new Set(pets.map(p=>p.id)).size,9);
  assert.equal(acquire(user(30),'pets','missing'),false);
  for(const kind of ['sleds','pets']){
    const items=catalog[kind], slot=kind==='sleds'?'skin':'pet';
    for(const item of items){
      assert.ok(existsSync(new URL('../dist/'+item.src,import.meta.url)),item.src);
      const d=user(item.level);
      if(item.cost){
        d.coins=item.cost-1;
        assert.equal(acquire(d,kind,item.id),false);
        assert.equal(d.coins,item.cost-1);
        d.coins=item.cost;
      }
      const before=d.coins;
      if(d[slot]!==item.id)assert.ok(acquire(d,kind,item.id));
      assert.equal(d[slot],item.id);
      assert.equal(d.coins,before-item.cost);
      assert.equal(acquire(d,kind,item.id),false);
      const equipped=profile(d);
      assert.equal(equipped[slot],item.id);
      if(item!==items[0]){
        assert.ok(acquire(equipped,kind,items[0].id));
        assert.ok(acquire(equipped,kind,item.id));
        assert.equal(equipped.coins,d.coins);
        assert.equal(equipped[kind].filter(id=>id===item.id).length,1);
      }
      assert.ok(describe(item.base).length>0);
      if(kind==='sleds'){
        equipped.xp=xpAt(item.unlock-1);
        const beforeMastery=loadout(equipped);
        equipped.xp=xpAt(item.unlock);
        const mastered=loadout(equipped);
        for(const key of Object.keys(mastered.mods))
          near(mastered.mods[key]-beforeMastery.mods[key],item.extra[key]||0);
        assert.ok(describe(item.extra).length>0);
      }
    }
  }
});

test('upgrades show the equipped pair and only owned items, including gifts and purchases',()=>{
  const d=user(7);
  assert.ok(acquire(d,'sleds','mint'));
  assert.ok(acquire(d,'pets','fox'));
  const saved=profile(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(ownedItems(saved,'sleds').map(s=>s.id),['mint','sled','glacier','tree']);
  assert.deepEqual(ownedItems(saved,'pets').map(p=>p.id),['fox','bunny','cat']);
  assert.match(loadoutHTML(saved,'upgrades'),/내 썰매 4.*민트 소다.*내 펫 3.*단풍/);
  const coins=saved.coins;
  for(const [kind,id] of [['sleds','tree'],['pets','cat']])assert.ok(acquire(saved,kind,id));
  assert.equal(saved.coins,coins);
  assert.match(loadoutHTML(saved,'pets'),/art\/tree.svg.*트리.*art\/pet-cat.webp.*치즈/);
  const art=id=>upgradeArt(saved,upgrades.find(i=>i.id===id));
  assert.equal(art('width'),'art/tree.svg');
  assert.equal(art('friend'),'art/pet-cat.webp');
  assert.equal(art('charge'),'art/ember.svg');
});

test('all upgrade prices, rank level gates, stat effects and hard caps',()=>{
  assert.equal(upgrades.length,12);
  const d=user(30,{coins:1000000});
  for(const item of upgrades){
    assert.ok(existsSync(new URL('../dist/'+item.src,import.meta.url)),item.src);
    const base=loadout(d).mods[item.id];
    const early=user(item.level);
    assert.ok(acquire(early,'upgrades',item.id));
    assert.equal(acquire(early,'upgrades',item.id),false);
    for(let rank=0;rank<item.max;rank++){
      const s=status(d,'upgrades',item);
      assert.equal(s.rank,rank);
      assert.equal(s.cost,Math.round(item.cost*(1+rank*.65)));
      const coins=d.coins;
      assert.ok(acquire(d,'upgrades',item.id));
      assert.equal(d.coins,coins-s.cost);
      near(loadout(d).mods[item.id],base+item.amount*(rank+1));
    }
    const coins=d.coins;
    assert.ok(status(d,'upgrades',item).full);
    assert.equal(acquire(d,'upgrades',item.id),false);
    assert.equal(d.coins,coins);
  }
  const gear=loadout(profile(d)),g=game(d);
  near(g.pw,112*(1+gear.mods.width/100));
  near(g.perfectArea,.19*(1+gear.mods.zone/100));
  near(g.duration,4+gear.mods.fire);
  near(g.gauge,gear.mods.fuel);
  g.charge(10); near(g.gauge,gear.mods.fuel+10*(1+gear.mods.charge/100));
  g.markHit(); near(g.chain,2.35+gear.mods.chain);
  assert.equal(g.add(100),100+gear.mods.points);
  g.gainPet(1); near(g.energy,(100+gear.mods.friend)/g.pet.need);
});

test('pause, background, stage transition and finish pay only positive deltas',()=>{
  const d=profile(),m=startMeter(d,'arcade'),g=game(d);
  Object.assign(g,{broken:30,kills:0,perfects:2,cleared:1,longest:12,stage:2,score:4500});
  const first=settle(d,g,m);
  assert.equal(first.exp,122);
  assert.equal(first.earned,44);
  assert.equal(first.bonus,reward(2));
  assert.equal(d.coins,200+44+reward(2));
  assert.ok(d.sleds.includes('glacier'));
  const snapshot=structuredClone({d,m});
  settle(d,g,m);
  assert.deepEqual({d,m},snapshot);
  Object.assign(g,{broken:76,kills:1,perfects:3,cleared:3,longest:27,stage:4,score:17001,petCoins:15});
  g.end();
  settle(d,g,m);
  const one=profile(),single=startMeter(one,'arcade');
  settle(one,g,single);
  assert.deepEqual({...d,sleds:[...d.sleds].sort()},{...one,sleds:[...one.sleds].sort()});
  assert.deepEqual(m.awards,single.awards);
  assert.equal(m.coins,d.coins-200);
  assert.equal(m.xp,76*3+3*4+60+3*24);
  assert.equal(m.earned,76+3+45+3*12+15);
  assert.equal(d.bonds.bunny,76);
  assert.equal(d.boss,1);
  assert.equal(d.arcade,17001);
  assert.equal(d.stage,4);
  assert.equal(d.combo,27);
  assert.ok(d.sleds.includes('tree'));
  const finished=structuredClone({d,m});
  settle(d,g,m);
  assert.deepEqual({d,m},finished);
  g.broken=0;
  assert.equal(settle(d,g,m),null);
  assert.deepEqual({d,m},finished);
});

for(const p of pets)test(p.id+' skill unlock, bond charge, trigger, and effect',()=>{
  const locked=game(withPet(p,p.unlock-1));
  locked.serve();locked.gainPet(p.need);
  assert.equal(locked.skillOpen,false);
  assert.equal(locked.energy,0);
  assert.equal(locked.usePet(),false);
  for(const [i,threshold] of bondSteps.entries()){
    const prof=withPet(p,p.unlock,{bonds:{[p.id]:threshold}});
    assert.equal(bond(prof,p.id),i+1);
    const b=game(prof);b.gainPet(1);
    near(b.energy,(100+10*i)/p.need);
  }
  const d=withPet(p),g=game(d);
  assert.ok(g.skillOpen);
  g.boxes=g.boxes.filter(x=>x.c!==5);
  g.serve();
  for(let i=0;i<p.need-1;i++)g.gainPet(1);
  assert.equal(g.usePet(),false);
  g.gainPet(1);
  assert.equal(g.energy,100);
  const start=g.shield;
  assert.ok(g.usePet());
  assert.equal(g.usePet(),false);
  assert.equal(g.rest,p.rest);
  g.gainPet(p.need);
  assert.equal(g.energy,0);
  if(p.id==='bunny')assert.equal(g.balls.length,3);
  if(p.id==='cub')assert.equal(g.shield,start+1);
  if(p.id==='fox')assert.equal(g.fire,4);
  if(p.id==='deer')assert.equal(g.wide,15);
  if(p.id==='seal'){
    assert.equal(g.collect,14);
    g.items.push({x:0,y:g.py,kind:'shield',t:0});
    g.tick(dt);
    assert.equal(g.shield,start+1);
  }
  if(p.id==='cat'){
    assert.equal(g.score,2000);
    assert.equal(g.petCoins,15);
  }
  if(p.id==='panda'){
    assert.equal(g.lives,4);
    for(const mode of ['rush','arcade']){
      const r=game(d,mode);r.serve();r.lives=mode==='arcade'?5:3;
      const sh=r.shield;r.gainPet(p.need);assert.ok(r.usePet());
      assert.equal(r.shield,sh+1);
    }
  }
  if(p.id==='owl'||p.id==='wyrm'){
    assert.equal(g.broken,p.id==='owl'?3:6);
    const b=game(d);b.stage=3;b.build();b.serve();
    const hp=b.boss.hp;b.gainPet(p.need);assert.ok(b.usePet());
    assert.equal(hp-b.boss.hp,p.id==='owl'?2:3);
    b.boss.hp=1;b.rest=0;b.energy=100;assert.ok(b.usePet());
    assert.equal(b.kills,1);assert.equal(b.cleared,1);assert.equal(b.phase,'clear');
  }
  const auto=game({...d,auto:true});
  auto.serve();auto.gainPet(p.need);auto.tick(dt);
  assert.ok(auto.petFlash>0);
});

test('simulated arcade and rush with all pets at both screen heights',()=>{
  let wins=0,bossKills=0,activations=0;
  for(const mode of ['arcade','rush'])for(const h of [508,816])for(const [i,p] of pets.entries()){
    const sled=sleds[(i*5+1)%sleds.length];
    const d=withPet(p,26,{auto:true,sleds:[sled.id],skin:sled.id});
    const m=startMeter(d,mode);
    let seed=29+i,penalty=0,end=0;
    const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const g=new SnowGame(h,mode,type=>{
      if(type==='pet')activations++;
      if(type==='lost')penalty+=3;
      if(type==='over')end++;
    },rng,loadout(d));
    g.serve();
    for(let j=0;j<180*90&&g.phase!=='over';j++){
      if(g.phase==='upgrade')g.choose(g.offers[0]);
      if(j%12===0){
        const target=g.balls.filter(b=>b.dy>0&&b.y<g.py).sort((a,b)=>b.y-a.y)[0];
        if(target)g.move(target.x);
      }
      g.tick(dt);
      if(j%450===0){settle(d,g,m);settle(d,g,m)}
      assert.ok(g.lives>=0&&g.lives<=5&&g.balls.length<=4);
      for(const b of g.balls)assert.ok(Number.isFinite(b.x+b.y+b.dx+b.dy));
    }
    if(mode==='rush'){
      assert.equal(g.time,0);assert.equal(end,1);assert.equal(d.stage,0);
      assert.ok(g.clock+penalty>=60-dt);
    }
    settle(d,g,m);
    assert.equal(d[mode],g.score);
    assert.equal(d.bonds[p.id],g.broken);
    assert.equal(d.presents,g.broken);
    assert.equal(d.boss,g.kills);
    assert.equal(d.xp,xpAt(26)+m.xp);
    assert.equal(d.coins,100000+m.coins);
    wins+=g.cleared;bossKills+=g.kills;
  }
  assert.ok(wins>0&&bossKills>0&&activations>0);
});

test('only new hits get level bonuses and fractional earnings survive repeated checkpoints',()=>{
  for(const [skin,unlock,key,pct] of [['cocoa',4,'learn',12],['cookie',10,'gold',15]]){
    const d=user(unlock-1,{xp:xpAt(unlock)-60,skin,sleds:[skin]});
    const g=game(d),m=startMeter(d,'arcade');
    assert.equal(g.permanent[key],0);
    g.broken=20;
    const before=settle(d,g,m);
    assert.equal(before.level,unlock);
    g.equip(loadout(d));
    assert.equal(g.permanent[key],pct);
    const after=settle(d,g,m);
    assert.equal(after.exp,0);
    assert.equal(after.earned,0);
    for(let i=0;i<20;i++){g.broken++;settle(d,g,m)}
    assert.equal(m.earned,40+(key==='gold'?3:0));
    assert.equal(m.xp,Math.floor(60*(100+g.permanent.learn)/100)+before.exp);
  }
});

test('a pet reward marks the pet collection and is not paid again on reload',()=>{
  const d=user(6,{xp:xpAt(7)-2});
  d.fresh=false;
  const g=game(d),m=startMeter(d,'arcade');
  g.broken=1;
  assert.deepEqual(settle(d,g,m).added,['치즈']);
  assert.equal(d.fresh,false);
  assert.equal(d.freshPet,true);
  d.freshPet=false;
  const saved=profile(d);
  assert.equal(saved.freshPet,false);
  assert.equal(saved.coins,d.coins);
  assert.equal(saved.pets.filter(id=>id==='cat').length,1);
});

test('opening shot requires the player to move at both playfield heights',()=>{
 for(const height of [508,816])for(const r of [.2,.8]){
  const g=new SnowGame(height,'arcade',()=>{},()=>r);
  g.serve();
  assert.ok(Math.abs(g.balls[0].dx)>.08);
  for(let i=0;i<180*30&&g.phase!=='over';i++)g.tick(dt);
  assert.equal(g.cleared,0);
  assert.equal(g.phase,'over');
  assert.ok(g.broken>0)
 }
});

test('stacked perks respect limits and holding a charged skill does not waste it',()=>{
 const g=game(withPet(pets[0],26,{skin:'solstice',sleds:['solstice'],ranks:{width:5}}));
 g.mods.broad=2;g.mods.split=2;g.serve();
 g.catchItem({kind:'wide'});
 assert.ok(g.pw<=169);
 g.catchItem({kind:'star'});
 assert.equal(g.balls.length,4);
 for(let i=0;i<5;i++)g.catchItem({kind:'shield'});
 assert.equal(g.shield,2);
 g.gainPet(50);
 assert.equal(g.usePet(),false);
 assert.equal(g.energy,100);
 g.balls.length=2;
 assert.equal(g.usePet(),true);
 assert.equal(g.balls.length,4);
 assert.equal(g.rest,6);
 g.rest=dt;
 g.tick(dt);g.gainPet(1);
 assert.ok(g.energy>0)
});

test('boss HP and speed rise with stage but stay bounded',()=>{
 const g=game(profile());
 const rows=[3,6,9,15,30,90].map(stage=>{
  g.stage=stage;g.build();
  return [g.boss.hp,g.boss.pace,g.speed,g.pw]
 });
 assert.equal(rows[0][0],9);
 assert.equal(rows.at(-1)[0],24);
 assert.ok(rows[0][1]<rows[1][1]&&rows[0][2]<rows[1][2]&&rows[0][3]>rows[1][3]);
 assert.deepEqual(rows.at(-1),rows.at(-2))
});

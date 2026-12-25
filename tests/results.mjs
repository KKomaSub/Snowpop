import test from 'node:test';
import assert from 'node:assert/strict';
import {SnowGame} from '../dist/game.js';
import {profile,progress,pets,startMeter,loadout,settle,acquire,reward,skillLevel} from '../dist/growth.js';
import {roundRewards,resultsHTML} from '../dist/results.js';
import {levelPanel} from '../dist/shop.js';

const xp=l=>(l-1)*(80+12*(l-2));
const run=(d,mode='arcade')=>new SnowGame(760,mode,()=>{},()=>.4,loadout(d));

test('a multi-level run shows the final level once, all earned gear and all coin payouts',()=>{
 const d=profile(),m=startMeter(d,'arcade'),g=run(d);
 for(const broken of [30,55,190,330]){
  Object.assign(g,{broken,kills:broken>=190?3:0,cleared:broken>=190?9:1,perfects:2});
  settle(d,g,m);
  settle(d,g,m);
  assert.equal(g.level,1);
  assert.equal(g.skillOpen,false)
 }
 const result=roundRewards(d,m),html=resultsHTML(d,g,m);
 assert.equal(result.p.level,9);
 assert.equal(result.levelUp,true);
 assert.deepEqual(html.match(/Lv\. [0-9]+/g),['Lv. 9']);
 assert.equal((html.match(/레벨 업!/g)||[]).length,1);
 assert.deepEqual(result.gained.filter(r=>r.type==='gift').map(r=>r.item.id).sort(),['cat','glacier','tree']);
 assert.equal(result.gained.filter(r=>r.type==='friend').length,1);
 assert.ok(result.opened.some(r=>r.item.id==='cub'&&r.type==='shopItem'));
 assert.equal(result.gained.some(r=>r.item.id==='cub'),false);
 assert.equal(result.opened.some(r=>r.item.id==='cub'&&r.type==='skill'),false);
 for(const c of result.gained)assert.ok(html.includes(c.item.src));
 assert.equal(m.coins,m.earned+Array.from({length:8},(_,i)=>reward(i+2)).reduce((s,n)=>s+n,0));
 assert.equal(d.coins,200+m.coins);
 assert.equal(run(d).skillOpen,true);
 const reloaded=profile(d),meter=startMeter(reloaded,'arcade');
 assert.deepEqual(roundRewards(reloaded,meter).gained,[]);
 assert.deepEqual(roundRewards(reloaded,meter).opened,[])
});

test('rush can award a sled and friendship without a level change',()=>{
 const d=profile({version:3,xp:xp(8),presents:499,bonds:{bunny:59}});
 const m=startMeter(d,'rush'),g=run(d,'rush');
 g.broken=1;
 settle(d,g,m);
 const r=roundRewards(d,m);
 assert.equal(r.levelUp,false);
 assert.deepEqual(r.gained.map(c=>c.name),['오로라','모찌']);
 assert.equal(r.gained[1].label,'친밀도 2');
 const html=resultsHTML(d,g,m);
 assert.ok(!html.includes('레벨 업!'));
 assert.ok(html.includes('터뜨린 선물'));
 assert.ok(html.includes('art/aurora.svg'));
 assert.equal(m.coins,1)
});

test('an already unlocked skill and a purchased pet survive the higher gates and reloads',()=>{
 const old={cub:4,fox:5,deer:6,owl:7,cat:8,seal:10,panda:12,wyrm:16};
 for(const [id,level] of Object.entries(old)){
  const pet=pets.find(p=>p.id===id);
  const v2={version:2,xp:xp(level),pet:id,pets:[id],coins:735,bonds:{[id]:245}};
  const d=profile(v2);
  assert.equal(d.version,3);assert.equal(d.coins,735);
  assert.equal(run(d).skillOpen,true);
  assert.equal(skillLevel(d,pet),level);
  assert.ok(run(profile(d)).skillOpen);
  assert.equal(d.bonds[id],245);
  const earlier=profile({...v2,xp:xp(level-2)});
  assert.equal(earlier.pet,id);assert.equal(run(earlier).skillOpen,false);
  const current=profile({...v2,version:3});
  assert.equal(run(current).skillOpen,false);
  const m=startMeter(d,'arcade'),g=run(d);
  g.broken=300;
  settle(d,g,m);
  assert.equal(roundRewards(d,m).opened.some(c=>c.item.id===id&&c.type==='skill'),false)
 }
});

test('new pet prices and level requirements allow saving for a pet by its unlock level',()=>{
 const prior={cub:[2,180],fox:[3,270],deer:[4,390],owl:[5,520],seal:[8,750],panda:[10,1000],wyrm:[14,1600]};
 const d=profile();
 assert.equal(d.pet,'bunny');assert.equal(d.coins,200);
 for(const [id,[gate,price]] of Object.entries(prior)){
  const pet=pets.find(i=>i.id===id);
  assert.ok(pet.level>gate&&pet.level<=gate+2);
  assert.ok(pet.cost>price&&pet.cost<=price*1.35);
  const player=profile({presents:Math.ceil(xp(pet.level)/3)});
  assert.equal(progress(player).level,pet.level);
  assert.ok(acquire(player,'pets',id));
  assert.equal(player.pet,id)
 }
 assert.ok(levelPanel(d).includes('art/pet-cub.webp'));
 assert.equal(profile({version:3,xp:xp(6)}).pets.includes('cat'),false);
 assert.equal(profile({version:3,xp:xp(7)}).pets.includes('cat'),true)
});

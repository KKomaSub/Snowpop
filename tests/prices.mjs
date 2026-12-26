import test from 'node:test';
import assert from 'node:assert/strict';
import {acquire,loadout,profile,progress,settle,sleds,startMeter,status} from '../dist/growth.js';

test('saving gift and level rewards covers any one sled when it unlocks',()=>{
 const d=profile(),meter=startMeter(d,'arcade'),gear=loadout(d);
 const game={...gear,mode:'arcade',stage:1,permanent:gear.mods,broken:0,kills:0,perfects:0,cleared:0,
  petCoins:0,score:0,longest:0};
 assert.deepEqual(sleds.filter(s=>!s.cost).map(s=>s.id),['sled','glacier','tree','aurora']);
 const paid=sleds.filter(s=>s.cost);
 assert.equal(paid.length,20);
 assert.deepEqual(paid.filter(s=>s.level===1).map(s=>s.cost),[160,200]);
 let previous=0;
 for(const item of paid){
  assert.ok(item.cost>previous,item.id);
  previous=item.cost;
  for(let level=progress(d).level;level<item.level;level++){
   const {now,need}=progress(d);
   game.broken+=Math.ceil((need-now)/3);
   settle(d,game,meter);
  }
  assert.equal(progress(d).level,item.level);
  const buyer=profile(d);
  assert.ok(acquire(buyer,'sleds',item.id),item.id);
  assert.equal(buyer.coins,d.coins-item.cost);
 }
});

test('previously purchased sleds still equip for free with an empty wallet',()=>{
 const d=profile({version:3,xp:6000,coins:0,sleds:sleds.map(s=>s.id),skin:'solstice'});
 assert.equal(d.skin,'solstice');
 for(const item of sleds){
  assert.equal(status(d,'sleds',item).cost,0);
  assert.ok(acquire(d,'sleds',item.id),item.id);
  assert.equal(d.coins,0);
 }
});

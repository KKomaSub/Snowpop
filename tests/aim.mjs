import test from 'node:test';
import assert from 'node:assert/strict';
import {SnowGame} from '../dist/game.js';
import {loadout,profile} from '../dist/growth.js';

const game=(mode='arcade',gear)=>new SnowGame(760,mode,()=>{},()=>.3,gear);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, `expected ${a} ≈ ${b}`);
const direction=b=>Math.atan2(b.dx,-b.dy);

test('first shot follows the preview, including straight up and both angle limits',()=>{
 for(const [input,expected] of [[-.4,-.4],[0,0],[.6,.6],[-2,-Math.PI/3],[2,Math.PI/3]]){
  const g=game();
  assert.equal(g.canAim,true);
  g.setLaunchAngle(input);
  near(g.launchAngle(),expected);
  g.serve();
  assert.equal(g.canAim,false);
  near(direction(g.balls[0]),expected);
  g.setLaunchAngle(.1);
  g.serve();
  assert.equal(g.balls.length,1);
  near(direction(g.balls[0]),expected);
 }
});

test('untouched serves follow the default preview and a manual angle lasts one shot',()=>{
 const a=game(),b=game();
 const initial=a.launchAngle();
 a.serve();
 near(direction(a.balls[0]),initial);
 b.setLaunchAngle(-.8);
 b.serve();
 for(const g of [a,b])g.nextStage();
 const fallback=a.launchAngle();
 near(b.launchAngle(),fallback);
 for(const g of [a,b]){
  for(let i=0;i<240;i++)g.tick(1/180);
  assert.equal(g.phase,'live');
  near(direction(g.balls[0]),fallback);
 }
});

test('aiming holds the serve, but only the opening shot holds the rush clock',()=>{
 const g=game('rush');
 for(const stage of [1,2]){
  if(stage===2)g.nextStage();
  assert.equal(g.canAim,true);
  g.setLaunchAngle(.45);
  for(let i=0;i<360;i++)g.tick(1/180);
  near(g.time,stage===1?60:58);
  assert.equal(g.balls.length,0);
  g.serve();
  near(direction(g.balls[0]),.45);
 }
});

test('a lost ball allows a new aim only while a life remains',()=>{
 const g=game();
 g.serve();
 const miss=()=>{
  g.shield=0;
  Object.assign(g.balls[0],{dy:1,y:g.H+20});
  g.tick(1/180);
 };
 miss();
 g.setLaunchAngle(-.25);
 for(let n=0;n<180;n++)g.tick(1/180);
 assert.equal(g.balls.length,0);
 g.serve();
 near(direction(g.balls[0]),-.25);
 miss();
 for(let n=0;n<180;n++)g.tick(1/180);
 assert.equal(g.phase,'live');
 miss();
 assert.equal(g.canAim,false);
 g.serve();
 for(let n=0;n<180;n++)g.tick(1/180);
 assert.equal(g.phase,'over');
});

test('a manually aimed twin sled with two split upgrades launches four balls',()=>{
 const g=game('arcade',loadout(profile({version:3,xp:9000,sleds:['solstice'],skin:'solstice'})));
 g.mods.split=2;
 g.setLaunchAngle(Math.PI/3);
 const preview=g.launchAngles();
 g.serve();
 assert.equal(g.balls.length,4);
 assert.equal(new Set(preview).size,4);
 near(direction(g.balls[0]),Math.PI/3);
 for(const [i,b] of g.balls.entries()){
  assert.ok(b.dy<0);
  near(direction(b),preview[i]);
 }
});

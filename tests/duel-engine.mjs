import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,courseFor,STAGES,HZ,HEIGHT,DURATION} from '../dist/duel-engine.js';
import {SnowGame,patterns} from '../dist/game.js';

test('four distinct gift maps and two different bosses, with reproducible, varied maps',()=>{
 const openers=new Set(),endings=new Set();
 for(let seed=1;seed<=150;seed++){
  const maps=courseFor(seed);
  assert.deepEqual(maps,courseFor(seed));
  assert.equal(maps.length,6);
  assert.equal(new Set(maps.map(m=>m.layout.join(""))).size,STAGES);
  assert.notDeepEqual(maps[0].layout,maps[1].layout);
  openers.add(maps[0].layout.join(''));endings.add(maps[2].layout.join(''));
  for(const [i,m] of maps.entries()){
   for(const row of m.layout)assert.match(row,/^[0-4!.]{7}$/);
   assert.ok(m.layout.some(r=>r.includes('!')));
   const g=new Race(seed).game;
   g.stage=i+1;g.build();
   assert.equal(!!g.boss,(i+1)%3===0);
   for(const b of g.boxes){
    assert.ok(b.x>b.w/2&&b.x<432-b.w/2&&b.y>b.h/2&&b.y<g.py-150);
    if(g.boss)assert.ok(Math.abs(b.x-216)>155||b.y>190)
   }
  }
 }
 assert.ok(openers.size>100);
 assert.equal(endings.size,4)
});

test('gear is fixed, the same arcade rules and abilities apply, and boards are independent',()=>{
 const a=new Race(51),b=new Race(51),g=a.game;
 assert.deepEqual(a.snapshot(),b.snapshot());
 assert.equal(g.skin,'sled');assert.equal(g.pet.id,'bunny');assert.ok(g.skillOpen&&g.auto);
 assert.equal(g.bond,1);assert.equal(g.permanent.points,0);
 assert.equal(g.lives,3);assert.equal(g.shield,1);
 assert.equal(g.H,HEIGHT);assert.equal(g.rush,false);
 assert.equal(g.permanent.width,5);
 g.mods.rich++;g.permanent.points+=50;g.energy=100;
 a.step({launch:true,angle:10});
 assert.equal(g.balls.length,3);assert.ok(g.rest>0);
 assert.ok(Math.abs(g.balls[0].dx-Math.sin(Math.PI/3))<1e-8);
 assert.equal(b.game.balls.length,0);
 assert.equal(b.game.mods.rich,0);assert.equal(b.game.permanent.points,0);
 a.step({x:-500});assert.equal(g.goal,g.pw/2)
});

test('missing a star or making a different shot cannot reroll the next map or its items',()=>{
 const a=new Race(100).game,b=new Race(100).game;
 a.serve();b.serve();
 for(const g of [a,b])g.drop(g.boxes[0],'star');
 a.catchItem(a.items[0]);
 assert.notEqual(a.balls.length,b.balls.length);
 for(const g of [a,b]){
  g.nextStage();g.serve();
  g.hits=9;g.damage(g.boxes.find(box=>box.c!==5));
  g.hits=22;g.drop(g.boxes.at(-1),'star');g.catchItem(g.items.at(-1))
 }
 assert.deepEqual(a.boxes,b.boxes);
 assert.deepEqual(a.balls,b.balls);
 assert.deepEqual(a.items,b.items)
});

test('no waiting out a match, no respawn after a last miss, no points after elimination',()=>{
 const a=new Race(32);
 for(let i=0;i<3*HZ;i++)a.step();
 assert.ok(!a.game.canAim);
 for(let i=0;i<DURATION*HZ&&a.game.lives;i++)a.step();
 assert.equal(a.game.lives,0);
 const result=a.summary();a.step({x:90,launch:true,angle:.8});assert.deepEqual(a.summary(),result)
});

test('arcade combo, fever and stage awards are shared, no upgrade dialog in an online run',()=>{
 const a=new Race(431),g=a.game;
 for(let i=1;i<=STAGES;i++){
  assert.equal(g.stage,i);
  a.step({launch:true,angle:.25});
  if(!g.boss){
   while(g.boxes.length)g.damage(g.boxes[0]);
   assert.ok(g.combo>=10)
  }else while(g.boss)g.damage(g.boss);
  const before=g.score;
  a.step();assert.equal(g.score,before+500*i);
  assert.equal(a.done,i===STAGES);
  for(let n=0;n<1.5*HZ;n++)a.step()
 }
 const s=a.summary();assert.equal(s.done,true);assert.equal(g.phase,'clear');
 assert.equal(g.kills,2);
 for(let i=0;i<2*HZ;i++)a.step({launch:true,x:100,angle:0});
 assert.deepEqual(a.summary(),s);
 assert.equal(g.offers,undefined)
});

test('both players get the same automatic width perk and shield entering stage four',()=>{
 const a=new Race(431),b=new Race(431);
 b.game.lives=1;
 for(const race of [a,b]){
  const g=race.game;
  g.stage=3;g.cleared=2;g.build();g.serve();
  assert.equal(g.mods.broad,0);
  while(g.boss)g.damage(g.boss);
  for(let i=0;i<2*HZ&&g.stage===3;i++)race.step();
  assert.equal(g.stage,4);assert.equal(g.phase,'serve');
  assert.equal(g.mods.broad,1);assert.equal(g.shield,1);
  assert.equal(g.offers,undefined)
 }
 assert.equal(a.game.pw,b.game.pw);
 assert.deepEqual(a.game.mods,b.game.mods);
 assert.deepEqual(a.game.boxes,b.game.boxes);
 b.game.shield=0;
 a.restore(JSON.parse(JSON.stringify(b.snapshot())));
 assert.equal(a.game.pw,b.game.pw);
 assert.equal(a.game.shield,0)
});

test('a cracked ice gift survives JSON restore with its contact lock and counts just once',()=>{
 const a=new Race(431),g=a.game;
 g.stage=4;g.build();g.serve();
 const [ice,intact]=g.boxes.filter(box=>box.hp===2),ball=g.balls[0];
 Object.assign(ball,{x:ice.x,y:ice.y+ice.h/2,dx:0,dy:-1});
 assert.equal(g.hitTest(ball,ice),true);
 assert.equal(ice.hp,1);assert.equal(a.summary().broken,0);
 assert.ok(ball.lock>0);
 const b=new Race(431);
 b.restore(JSON.parse(JSON.stringify(a.snapshot())));
 const other=b.game,restored=other.boxes.find(box=>box.slot===ice.slot),shot=other.balls[0];
 assert.equal(restored.hp,1);
 assert.equal(other.boxes.find(box=>box.slot===intact.slot).hp,2);
 assert.equal(shot.last,restored);assert.equal(shot.lock,ball.lock);
 assert.equal(other.hitTest(shot,restored),false);
 assert.equal(b.summary().broken,0);
 shot.lock=0;
 assert.equal(other.hitTest(shot,restored),true);
 assert.equal(b.summary().broken,1);
 a.restore(JSON.parse(JSON.stringify(b.snapshot())));
 assert.equal(a.summary().broken,1);
 assert.ok(!g.boxes.some(box=>box.slot===ice.slot))
});

test('JSON checkpoints resume the same trajectory all the way to boss defeat',()=>{
 for(const seed of [0,145,779,0xffffffff]){
  const a=new Race(seed),b=new Race(seed);
  for(let i=0;i<HZ*DURATION&&!a.done&&a.game.lives;i++){
   const g=a.game;
   const down=g.balls.filter(b=>b.dy>0).sort((a,b)=>b.y-a.y)[0];
   const cmd=g.canAim?{launch:true,angle:g.aim()}:down?{x:down.x}:undefined;
   a.step(cmd);b.step(cmd);
   if(i%36===0){
    assert.deepEqual(a.snapshot(),b.snapshot());
    b.restore(JSON.parse(JSON.stringify(a.snapshot())))
   }
  }
  assert.deepEqual(a.summary(),b.summary());assert.ok(a.done)
 }
});

test('solo opening, first serve and player-selected upgrades are unaffected',()=>{
 const g=new SnowGame(HEIGHT,'arcade',()=>{},()=>.4);
 assert.equal(g.course,null);
 assert.equal(g.boxes.length,patterns[0].join('').replaceAll('.','').length);
 for(let i=0;i<HZ*3;i++)g.tick(1/HZ);
 assert.equal(g.phase,'ready');
 g.stage=3;g.win();g.tick(2);
 assert.equal(g.phase,'upgrade');assert.equal(g.offers.length,3)
});

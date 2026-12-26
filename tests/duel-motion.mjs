import test from 'node:test';
import assert from 'node:assert/strict';
import {DuelMotion} from '../dist/duel-motion.js';
import {createMatch,step,input,WIDTH,BOSS_R,PADDLE_W} from '../dist/duel-engine.js';

test('local touch shows motion before a network reply and leaves game authority intact',()=>{
 for(const role of ['boss','sled']){
  const m=new DuelMotion(role),s=createMatch();
  input(s,'sled',{launch:true});
  const copy=structuredClone(s);
  m.receive(s,0);
  const pos=role==='boss'?'bx':'px';
  const first=m.render(16,1/60,WIDTH,null);
  assert.ok(first[pos]>s[pos]);
  let frame;
  for(let i=1;i<130;i++)frame=m.render(i*16,1/60,WIDTH,null);
  assert.equal(frame[pos],WIDTH-(role==='boss'?BOSS_R:PADDLE_W/2));
  assert.deepEqual(s,copy)
 }
});

test('between packets the ball keeps moving, stops at a bounded lead and never changes a score',()=>{
 const m=new DuelMotion('sled'),s=createMatch();
 m.receive(structuredClone(s),500);
 assert.equal(m.render(500,.016,null,.4).angle,.4);
 input(s,'sled',{launch:true});
 for(let i=0;i<5;i++)step(s,1/120);
 m.receive(structuredClone(s),542);
 const frames=[542,558,574,590,606,622,880].map(t=>m.render(t,.016,null,null));
 for(let i=1;i<5;i++)assert.ok(frames[i].ball.y<frames[i-1].ball.y);
 assert.equal(frames.at(-1).ball.y,frames.at(-2).ball.y);
 assert.ok(s.ball.y-frames.at(-1).ball.y<22);
 assert.ok(frames.every(f=>f.hp===s.hp&&f.lives===s.lives));
});

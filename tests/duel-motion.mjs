import test from 'node:test';
import assert from 'node:assert/strict';
import {DuelMotion} from '../dist/duel-motion.js';
import {Race,HZ,INPUT_BUFFER,STAGES} from '../dist/duel-engine.js';

const packet=(r,ack=0)=>({
 wait:0,snap:JSON.parse(JSON.stringify(r.snapshot())),me:r.summary(),tick:r.tick,ack
});

test('local serve and motion are responsive, then reconcile without repeating particle events',()=>{
 const events=[],m=new DuelMotion(8,t=>events.push(t)),r=new Race(8);
 const start=packet(r);
 m.receive({...start,wait:1},500);m.render(900);
 assert.equal(m.input({launch:true,angle:0}),undefined);
 m.receive(start,1000);
 const a=m.input({launch:true,angle:.45});
 const b=m.input({x:374});
 m.render(1070);
 assert.equal(m.race.game.balls.length,1);assert.ok(m.race.game.px>216);
 assert.deepEqual(events,['serve']);assert.equal(r.game.balls.length,0);
 m.receive(start,1080);
 assert.equal(m.pending.length,2);
 assert.deepEqual(events,['serve']);
 for(let i=0;i<m.race.tick;i++)r.step(i===0?{...a,...b}:undefined);
 assert.deepEqual(m.race.snapshot(),r.snapshot());
 m.receive(packet(r,b.seq),1140+1000*r.tick/HZ);
 assert.equal(m.pending.length,0);assert.deepEqual(events,['serve'])
});

test('a dropped frame cannot run ahead forever, a subsequent checkpoint repairs a wrong prediction',()=>{
 const m=new DuelMotion(90,()=>{}),r=new Race(90);
 m.receive(packet(r),0);
 m.input({launch:true,angle:-.62});
 m.render(4000);
 assert.equal(m.race.tick,Math.floor(.34*HZ));
 for(let i=0;i<HZ;i++)r.step(i===0?{launch:true,angle:.2}:undefined);
 m.receive(packet(r,1),1000+1000*INPUT_BUFFER);
 assert.deepEqual(m.race.snapshot(),r.snapshot());
 assert.equal(m.pending.length,0)
});

test('the mirrored scores come from the server and only a finisher switches to observation',()=>{
 const m=new DuelMotion(1,()=>{}),r=new Race(1),peer=new Race(1);
 m.receive(packet(r),0);m.input({x:222});
 r.done=true;r.game.cleared=STAGES;r.game.stage=STAGES;r.game.score=37000;
 for(let i=0;i<25;i++){r.step();peer.step(i===0?{launch:true,angle:.1}:undefined)}
 const msg={...packet(r),other:peer.summary(),watch:peer.snapshot()};
 m.receive(msg,285);
 assert.equal(m.watching,true);assert.deepEqual(m.race.snapshot(),peer.snapshot());
 assert.equal(m.input({x:55}),undefined);assert.deepEqual(m.pending,[]);
 assert.equal(msg.me.score,37000);
 assert.equal(msg.other.score,0)
});

test('delayed checkpoint replays the same controls as two identical games on different refresh rates',()=>{
 const r=new Race(332);
 const views=[new DuelMotion(332,()=>{}),new DuelMotion(332,()=>{})];
 for(const m of views)m.receive(packet(r),0);
 let ack=0;
 for(let i=0;i<400;i++){
  const action=i===0?{launch:true,angle:.21}:i%18===0?{x:225+Math.sin(i)*25}:null;
  if(action){
   for(const m of views){m.advance(i);ack=m.input(action).seq}
  }
  r.step(action);
  if(i%6===0)views[0].advance(i+1);
  if(i%3===0)views[1].advance(i+1);
  if(i%36===0)for(const m of views)m.receive(packet(r,ack),1000*r.tick/HZ+140)
 }
 for(const m of views){
  m.advance(400);assert.deepEqual(m.race.snapshot(),r.snapshot())
 }
});

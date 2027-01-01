import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{Arena,Table} from '../server/worker.js';
import {HZ,DURATION,STAGES,INPUT_BUFFER} from '../dist/duel-engine.js';

class Socket extends EventTarget{
 messages=[];
 accept(){}
 send(raw){this.messages.push(JSON.parse(raw))}
 close(){this.closed=true}
 receive(data){
  this.dispatchEvent(new MessageEvent('message',{data:typeof data==='string'?data:JSON.stringify(data)}))
 }
 last(type){return this.messages.findLast(m=>m.type===type)}
}

function pair(t,mode='score'){
 const a=new Socket(),b=new Socket(),release=t.mock.fn();
 const table=new Table('1432',release,mode);
 t.after(()=>{if(table.players.length)table.destroy('expired')});
 table.add(a);
 a.receive({type:'ready'});
 assert.equal(table.players[0].ready,false);
 table.add(b);
 a.receive({type:'ready'});
 assert.deepEqual(b.last('room'),{type:'room',mode,code:'1432',ready:false,peer:true,otherReady:true});
 assert.equal(table.phase,'room');
 return {a,b,table,release}
}
function start(t,mode){
 const lobby=pair(t,mode);
 lobby.b.receive({type:'ready'});
 lobby.table.tick(lobby.table.started+3000);
 return {...lobby,advance:ms=>lobby.table.tick(lobby.table.started+3000+INPUT_BUFFER*1000+ms),
  first:lobby.table.players[0].race,second:lobby.table.players[1].race}
}
function lastMiss({game:g}){
 g.lives=1;g.shield=0;g.serve();
 Object.assign(g.balls[0],{y:g.H+9,dy:1,dx:0})
}
const shoot={type:'input',round:1,seq:1,tick:1,launch:true,angle:.4};

test('both ready, same course and gear, three countdown digits, no early launch',t=>{
 const {a,b,table}=pair(t);
 b.receive({type:'ready'});
 const {seed}=a.last('start');
 assert.equal(seed,seed>>>0);
 assert.deepEqual(a.last('start'),{type:'start',mode:'score',round:1,seed});
 assert.deepEqual(a.messages.slice(-2),b.messages.slice(-2));
 const [p,q]=table.players;
 assert.notEqual(p.race.game,q.race.game);
 assert.notEqual(p.race.game.boxes,q.race.game.boxes);
 assert.deepEqual(p.race.game.boxes,q.race.game.boxes);
 const first=a.last('frame');
 assert.ok(first.snap);
 assert.deepEqual(first.me,{score:0,broken:0,lives:3,stage:1,done:false});
 assert.deepEqual(first.me,first.other);
 for(const ms of [50,975,1000,1210,2000,2999])table.tick(table.started+ms);
 b.receive(shoot);
 table.tick(table.started+3000);
 assert.deepEqual(a.messages.filter(m=>m.type==='frame').map(m=>m.wait),[3,2,1,0]);
 assert.deepEqual(a.last('frame').snap,first.snap);
 table.tick(table.started+3100);
 assert.equal(a.last('frame').tick,0);
 assert.equal(a.last('frame').time,DURATION);
 assert.ok(!('snap' in a.last('frame')));
 table.tick(table.started+3200);
 assert.equal(a.last('frame').tick,Math.floor(.06*HZ));
 assert.equal(b.last('frame').ack,0);
 assert.deepEqual(a.last('frame').snap,b.last('frame').snap)
});

test('only sequenced controls change a board and reconciliation is private to each seat',t=>{
 const {table,a,b,advance,first,second}=start(t);
 for(const raw of ['{','null','x'.repeat(241),{...shoot,round:0},{...shoot,tick:-1},{...shoot,seq:0},
  {...shoot,type:'result',outcome:'win'},{...shoot,angle:'0'},{...shoot,launch:false}])a.receive(raw);
 assert.equal(table.players[0].queue.size,0);
 a.receive({...shoot,mode:'boxes',broken:999,pet:'fox',score:88888,lives:42,stage:3,done:true});
 a.receive({...shoot,angle:-.4});
 a.receive({type:'input',round:1,seq:2,tick:1,x:130});
 assert.equal(table.players[0].queue.size,1);
 assert.deepEqual(table.players[0].queue.get(1),{launch:true,angle:.4,x:130,seq:2});
 advance(60);
 const mine=a.last('frame'),theirs=b.last('frame');
 assert.equal(mine.ack,2);
 assert.equal(theirs.ack,0);
 assert.equal(first.tick,second.tick);
 assert.equal(first.game.balls.length,1);
 assert.equal(second.game.balls.length,0);
 assert.equal(first.game.pet.id,'bunny');
 assert.equal(first.game.score,0);
 assert.equal(first.game.broken,0);
 assert.equal(mine.mode,'score');
 assert.deepEqual(mine.me,theirs.other);
 assert.deepEqual(theirs.me,mine.other);
 assert.notDeepEqual(mine.snap,theirs.snap);
 assert.ok(!('watch' in mine)&&!('watch' in theirs));
 assert.deepEqual(mine.snap,JSON.parse(JSON.stringify(first.snapshot())));
 assert.deepEqual(theirs.snap,JSON.parse(JSON.stringify(second.snapshot())))
});

test('identical controls arriving within the buffer produce the same board across both connections',t=>{
 const {a,b,table}=start(t);
 a.receive(shoot);
 table.tick(table.started+3100);
 b.receive(shoot);
 for(let i=0;i<16;i++){
  const ms=200+i*100;
  const move={type:'input',round:1,x:150+i*5,tick:Math.round(ms*HZ/1000),seq:i+2};
  a.receive(move);
  table.tick(table.started+3000+ms+85);
  b.receive(move)
 }
 table.tick(table.started+5000);
 assert.equal(a.last('frame').ack,17);
 assert.equal(b.last('frame').ack,17);
 assert.ok(a.last('frame').snap);
 assert.deepEqual(a.last('frame'),b.last('frame'))
});

test('bound early and late inputs, acknowledge in order, send mirrored current scores and hearts',t=>{
 const {table,a,b,advance,first,second}=start(t);
 advance(100);
 const now=first.tick;
 const move={type:'input',round:1,x:135};
 a.receive({...move,seq:1,tick:1});
 a.receive({...move,seq:2,tick:999999});
 a.receive({...move,seq:3,tick:2,x:170});
 const cap=now+Math.ceil(HZ*.35);
 assert.deepEqual([...table.players[0].queue.keys()],[now+1,cap]);
 advance(200);
 assert.equal(a.last('frame').ack,1);
 first.game.score=876;first.game.broken=7;
 second.game.lives=2;
 advance(500);
 assert.equal(a.last('frame').ack,3);
 assert.equal(table.players[0].queue.size,0);
 assert.equal(a.last('frame').other.lives,2);
 assert.equal(b.last('frame').other.score,876);
 assert.equal(b.last('frame').other.broken,7);
 assert.deepEqual(a.last('frame').me,b.last('frame').other);
 assert.deepEqual(a.last('frame').other,b.last('frame').me);
 assert.equal(table.phase,'game')
});

test('the first player out of hearts loses regardless of score, even just before timeout',t=>{
 const {table,a,b,advance,first,second}=start(t);
 first.game.score=9000;
 first.tick=second.tick=DURATION*HZ-1;
 lastMiss(first);
 advance(DURATION*1000);
 assert.equal(a.last('result').reason,'lives');
 assert.equal(a.last('result').outcome,'loss');
 assert.equal(b.last('result').outcome,'win');
 assert.equal(b.last('result').wins,1);
 assert.equal(a.last('result').otherWins,1);
 assert.deepEqual(a.last('result').me,b.last('result').other);
 advance(DURATION*1000+100);
 assert.equal(table.phase,'result');
 assert.equal(a.messages.filter(m=>m.type==='result').length,1)
});

test('simultaneous heart exhaustion draws regardless of seat order',t=>{
 const {a,b,advance,first,second}=start(t);
 first.game.score=4000;
 lastMiss(first);lastMiss(second);
 advance(150);
 assert.equal(a.last('result').reason,'lives');
 assert.equal(a.last('result').outcome,'draw');
 assert.equal(b.last('result').outcome,'draw');
 assert.equal(a.last('result').wins,0)
});

test('finishing first freezes that score, both clears settle on total points',t=>{
 const {table,a,b,advance,first,second}=start(t);
 first.done=true;first.game.cleared=first.game.stage=STAGES;first.game.score=12000;
 a.receive(shoot);
 advance(1100);
 assert.equal(table.phase,'game');
 assert.equal(a.last('frame').ack,0);
 assert.equal(a.last('frame').me.done,true);
 assert.ok(a.last('frame').watch);
 assert.deepEqual(a.last('frame').watch,b.last('frame').snap);
 assert.ok(!('watch' in b.last('frame')));
 assert.equal(first.tick,second.tick);
 assert.equal(first.game.score,12000);
 second.done=true;second.game.cleared=second.game.stage=STAGES;second.game.score=12300;
 advance(1300);
 assert.equal(a.last('result').reason,'clear');
 assert.equal(a.last('result').outcome,'loss');
 assert.equal(b.last('result').outcome,'win')
});

test('time limit compares only score, with exact ties drawn',t=>{
 for(const margin of [0,100,-100]){
  const {a,b,advance,first,second}=start(t);
  first.game.lives=1;
  first.game.score=500+margin;second.game.score=500;
  first.tick=second.tick=DURATION*HZ-2;
  advance(DURATION*1000);
  assert.equal(a.last('result').reason,'time');
  assert.equal(a.last('result').outcome,margin===0?'draw':margin>0?'win':'loss');
  assert.equal(b.last('result').outcome,margin===0?'draw':margin>0?'loss':'win')
 }
});

test('same totals give opposite winners in score and box modes, both on clears and on time',t=>{
 for(const mode of ['score','boxes']){
  for(const finish of ['clear','time']){
   const {a,b,advance,first,second}=start(t,mode);
   Object.assign(first.game,{score:33000,broken:105});
   Object.assign(second.game,{score:29000,broken:117});
   if(finish==='clear')first.done=second.done=true;
   else first.tick=second.tick=DURATION*HZ-1;
   advance(DURATION*1000);
   const mine=a.last('result'),theirs=b.last('result');
   assert.equal(mine.reason,finish);
   assert.equal(mine.mode,mode);
   assert.equal(theirs.mode,mode);
   assert.equal(mine.me.broken,105);
   assert.equal(mine.other.broken,117);
   assert.equal(mine.outcome,mode==='boxes'?'loss':'win');
   assert.equal(theirs.outcome,mode==='boxes'?'win':'loss');
   assert.deepEqual(mine.me,theirs.other)
  }
 }
});

test('box mode sends the actual destroyed gift count for a bomb, not its point bonus',t=>{
 const {a,b,advance,first,second}=start(t,'boxes');
 const g=first.game,bomb=g.boxes.find(box=>box.c===5);
 const before=g.boxes.length;
 g.damage(bomb);
 advance(120);
 const popped=before-g.boxes.length;
 assert.ok(popped>0&&popped<g.score);
 assert.equal(a.last('frame').me.broken,popped);
 assert.equal(b.last('frame').other.broken,popped);
 second.game.score=g.score+1000;
 first.tick=second.tick=DURATION*HZ-1;
 advance(DURATION*1000);
 assert.equal(a.last('result').outcome,'win');
 assert.equal(a.last('result').me.broken,popped)
});

test('equal box counts are a draw even if score and remaining hearts differ',t=>{
 const {a,b,advance,first,second}=start(t,'boxes');
 Object.assign(first.game,{score:3000,lives:3,broken:19});
 Object.assign(second.game,{score:4000,lives:1,broken:19});
 first.tick=second.tick=DURATION*HZ-1;
 advance(DURATION*1000);
 assert.equal(a.last('result').outcome,'draw');
 assert.equal(b.last('result').outcome,'draw')
});

test('last heart or departure overrides a box lead',t=>{
 for(const reason of ['lives','left']){
  const {a,b,advance,first}=start(t,'boxes');
  first.game.broken=36;
  if(reason==='left')a.receive({type:'leave'});
  else{lastMiss(first);advance(100)}
  assert.equal(b.last('result').reason,reason);
  assert.equal(b.last('result').mode,'boxes');
  assert.equal(b.last('result').outcome,'win')
 }
});

test('mutual rematch refreshes seed, counters and inputs but keeps mode and wins',t=>{
 const {table,a,b,advance,first}=start(t,'boxes');
 first.game.broken=12;
 const seed=a.last('start').seed;
 a.receive({...shoot,tick:40});
 lastMiss(first);
 advance(100);
 for(let i=0;i<2;i++)a.receive({type:'again',round:1});
 b.receive({type:'again',round:0});
 assert.equal(table.phase,'result');
 assert.equal(b.last('again').self,false);
 b.receive({type:'again',round:1,mode:'score'});
 assert.equal(a.last('start').mode,'boxes');
 assert.equal(b.last('frame').mode,'boxes');
 assert.equal(b.last('frame').other.broken,0);
 assert.notEqual(a.last('start').seed,seed);
 assert.notDeepEqual(table.players[0].race.game.course[0].layout,first.game.course[0].layout);
 assert.deepEqual(a.last('start'),b.last('start'));
 assert.equal(a.last('start').round,2);
 assert.equal(table.wait,3);
 assert.equal(a.last('frame').time,DURATION);
 assert.equal(a.last('frame').me.lives,3);
 assert.equal(table.players[1].wins,1);
 table.tick(table.started+3000);
 a.receive(shoot);
 table.tick(table.started+3500);
 assert.equal(a.last('frame').ack,0);
 assert.equal(table.players[0].race.game.balls.length,0)
});

test('private seat reopens while waiting, then disconnect awards one win and cleans up',t=>{
 const {table,a,b,release}=pair(t);
 b.dispatchEvent(new Event('close'));
 assert.equal(a.last('room').peer,false);
 assert.equal(a.last('room').ready,false);
 const c=new Socket();
 table.add(c);
 c.receive({type:'ready'});
 a.receive({type:'ready'});
 c.dispatchEvent(new Event('error'));
 c.dispatchEvent(new Event('close'));
 assert.equal(a.last('result').outcome,'win');
 assert.equal(a.last('result').reason,'left');
 assert.equal(a.messages.filter(m=>m.type==='result').length,1);
 assert.ok(a.closed&&b.closed&&c.closed);
 assert.equal(table.players.length,0);
 assert.equal(release.mock.callCount(),1);
});

test('heartbeat and lobby expiry discard stale players and release rooms',t=>{
 const {a,b,table,release}=pair(t);
 table.players[0].last-=20000;
 table.check();
 assert.ok(a.closed);
 b.receive({type:'ping'});
 assert.ok(b.last('pong'));
 table.changed-=301000;
 table.check();
 assert.ok(b.last('expired'));
 assert.ok(b.closed);
 assert.equal(release.mock.callCount(),1);
});

test('routing rejects old versions, preserves four-digit rooms, isolates quick pairs',async t=>{
 // Node has no WebSocketPair and its Response does not support status 101 upgrades.
 const OriginalResponse=globalThis.Response,originalPair=globalThis.WebSocketPair;
 const rooms=new Map(),sockets=[];
 t.after(()=>{
  for(const s of sockets)s.dispatchEvent(new Event('close'));
  globalThis.Response=OriginalResponse;
  if(originalPair)globalThis.WebSocketPair=originalPair;
  else delete globalThis.WebSocketPair
 });
 globalThis.WebSocketPair=class{constructor(){const s=new Socket();sockets.push(s);return [s,s]}};
 globalThis.Response=class{constructor(_,init){Object.assign(this,init)}};
 const ROOMS={idFromName:code=>code,get(code){
  if(!rooms.has(code))rooms.set(code,new Arena());
  return rooms.get(code)
 }};
 const open=async path=>(await worker.fetch(new Request('https://example.com/'+path,{
  headers:{Origin:'https://snowpop.pages.dev',Upgrade:'websocket'}
 }),{ROOMS})).webSocket;
 for(const invalid of ['123','012345','abcd','','12345']){
  const req=new Request('https://example.com/join?code='+invalid,{headers:{Origin:'https://snowpop.pages.dev',Upgrade:'websocket'}});
  assert.equal((await worker.fetch(req,{ROOMS})).status,400);
 }
 const host=await open('host?v=5&mode=boxes&skin=dragon&pet=fox'),code=host.last('room').code;
 assert.match(code,/^\d{4}$/);
 const join='join?code='+code+'&v=5&mode=score';
 assert.equal((await open('join?code='+code+'&v=4')).last('error').why,'version');
 const guest=await open(join);
 assert.deepEqual(guest.last('room'),host.last('room'));
 assert.equal(guest.last('room').mode,'boxes');
 host.receive({type:'ready'});guest.receive({type:'ready',mode:'score'});
 assert.equal(guest.last('start').mode,'boxes');
 assert.deepEqual(guest.last('start'),host.last('start'));
 assert.equal((await open(join)).last('error').why,'full');
 host.receive({type:'leave'});
 assert.equal((await open(join)).last('error').why,'missing');
 assert.equal((await open('quick')).last('error').why,'version');
 const first=await open('quick?v=5'),boxesA=await open('quick?v=5&mode=boxes');
 assert.equal(first.last('room').peer,false);
 assert.equal(first.last('room').mode,'score');
 assert.equal(boxesA.last('room').peer,false);
 const second=await open('quick?v=5&mode=score'),third=await open('quick?v=5&mode=unknown');
 assert.equal(boxesA.last('room').peer,false);
 assert.equal(third.last('room').mode,'score');
 const boxesB=await open('quick?v=5&mode=boxes');
 assert.equal(boxesA.last('room').peer,true);
 assert.equal(boxesB.last('room').mode,'boxes');
 assert.equal(boxesB.last('room').peer,true);
 assert.equal(first.last('room').peer,true);
 assert.equal(second.last('room').peer,true);
 assert.equal(third.last('room').peer,false);
 first.receive({type:'leave'});
 assert.ok(second.closed);
 assert.equal(third.closed,undefined);
});

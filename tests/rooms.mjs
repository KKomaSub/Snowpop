import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{Arena,Table} from '../server/worker.js';
import {MAX_HP,MAX_ANGLE,DURATION,BOSS_NEED} from '../dist/duel-engine.js';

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

function pair(t){
 const a=new Socket(),b=new Socket(),release=t.mock.fn();
 const table=new Table('1432',release);
 t.after(()=>{if(table.players.length)table.destroy('expired')});
 table.add(a,'boss','mint','fox');
 a.receive({type:'ready'});
 assert.equal(table.players[0].ready,false);
 table.add(b,'sled','tree','cat');
 a.receive({type:'ready'});
 assert.equal(b.last('room').otherReady,true);
 assert.equal(table.phase,'room');
 return {a,b,table,release}
}

test('both ready, three second countdown, authoritative actions and identical event frames',t=>{
 const {a,b,table}=pair(t);
 b.receive({type:'ready'});
 assert.equal(a.last('start').role,'boss');
 assert.equal(b.last('start').role,'sled');
 assert.equal(a.last('start').skin,'tree');
 const shot={type:'input',round:1,launch:true,angle:10};
 const frames=()=>a.messages.filter(m=>m.type==='frame').length;
 table.tick(table.started+40);
 assert.equal(frames(),1);
 table.tick(table.started+2999);
 b.receive(shot);
 const s=table.state;
 assert.equal(s.ball,null);
 assert.equal(s.time,DURATION);
 table.tick(table.started+3000);
 for(const raw of ['{','null','x'.repeat(241),{...shot,round:0},{type:'result',winner:'sled'}])b.receive(raw);
 a.receive({...shot,role:'sled',hp:0,px:0,winner:'boss'});
 assert.equal(s.ball,null);
 assert.equal(s.hp,MAX_HP);
 assert.equal(s.winner,null);
 b.receive(shot);
 assert.equal(s.angle,MAX_ANGLE);
 assert.ok(s.ball);
 a.receive({type:'input',round:1,skill:true});
 assert.equal(s.volley,null);
 b.receive({type:'input',round:1,gift:true,skill:true,sledCharge:100});
 assert.equal(s.boost,0);
 assert.equal(s.boxes.length,9);
 a.receive({type:'input',round:1,gift:true,bossCharge:BOSS_NEED});
 assert.equal(s.boxes.length,12);
 assert.equal(s.bossCharge,0);
 s.bossCharge=BOSS_NEED;
 a.receive({type:'input',round:1,skill:true});
 assert.equal(s.volley.drops.length,3);
 table.tick(table.started+3040);
 assert.deepEqual(a.last('frame'),b.last('frame'));
 assert.equal(b.last('frame').s.boxes.length,9);
 assert.equal(b.last('frame').s.bossCharge,0);
 assert.ok(a.last('frame').s.events.some(e=>e.type==='cast'));
 assert.equal(s.events.length,0);
});

test('finished rounds swap both roles and their cosmetic gear only on mutual rematch',t=>{
 const {a,b,table}=pair(t);
 b.receive({type:'ready'});
 table.state.t=DURATION-.01;
 table.tick(table.started+3040+DURATION*1000);
 assert.equal(a.last('result').reason,'time');
 assert.equal(a.last('result').wins,1);
 assert.equal(b.last('result').otherWins,1);
 for(let i=0;i<2;i++)a.receive({type:'again',round:1});
 b.receive({type:'again',round:0});
 assert.equal(table.phase,'result');
 assert.equal(b.last('again').self,false);
 b.receive({type:'again',round:1});
 assert.equal(a.last('start').role,'sled');
 assert.equal(b.last('start').role,'boss');
 assert.equal(b.last('start').skin,'mint');
 assert.equal(b.last('start').pet,'fox');
 assert.equal(table.wait,3);
 assert.equal(table.state.time,DURATION);
 table.tick(table.started+3000);
 a.receive({type:'input',round:1,launch:true});
 assert.equal(table.state.ball,null);
});

test('private seat reopens while waiting, then a mid-game disconnect awards one win and cleans up',t=>{
 const {table,a,b,release}=pair(t);
 b.dispatchEvent(new Event('close'));
 assert.equal(a.last('room').peer,false);
 assert.equal(a.last('room').ready,false);
 const c=new Socket();
 table.add(c,'sled','sled','bunny');
 c.receive({type:'ready'});
 a.receive({type:'ready'});
 c.dispatchEvent(new Event('error'));
 c.dispatchEvent(new Event('close'));
 assert.equal(a.last('result').winner,'boss');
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

test('room code routing, full rooms, late joins and independent quick matches',async t=>{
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
 const host=await open('host?role=boss'),code=host.last('room').code;
 assert.match(code,/^\d{4}$/);
 const join='join?code='+code+'&role=boss';
 const guest=await open(join);
 assert.equal(guest.last('room').role,'sled');
 host.receive({type:'ready'});guest.receive({type:'ready'});
 assert.equal((await open(join)).last('error').why,'full');
 host.receive({type:'leave'});
 assert.equal((await open(join)).last('error').why,'missing');
 const first=await open('quick'),second=await open('quick'),third=await open('quick');
 assert.equal(first.last('room').peer,true);
 assert.notEqual(first.last('room').role,second.last('room').role);
 assert.equal(third.last('room').peer,false);
 first.receive({type:'leave'});
 assert.ok(second.closed);
 assert.equal(third.closed,undefined);
});

test('both clients can reuse unchanged gift layouts, with a full grid on rotation and rematch',t=>{
 const {a,b,table}=pair(t);
 for(const p of table.players)p.delta=true;
 b.receive({type:'ready'});
 assert.equal(a.last('frame').s.boxes.length,9);
 table.tick(table.started+3000);
 assert.ok(!('boxes' in b.last('frame').s));
 for(let k=0;k<5;k++){
  table.state.giftCD=0;
  a.receive({type:'input',round:1,gift:true});
  table.tick(table.started+3040+k*40);
  assert.equal(b.last('frame').s.boxes.at(-1).id,11+k*3);
  assert.deepEqual(a.last('frame'),b.last('frame'))
 }
 table.finish('boss','time');
 for(const user of [a,b])user.receive({type:'again',round:1});
 assert.equal(a.last('frame').s.boxes.length,9);
 assert.equal(a.last('frame').s.volley,null)
});

// Public spectators never get a seat. Each private code maps to one Durable Object.
// Quick pairs share a queue object, with a separate Table per pair.
import {createMatch,input,step} from '../dist/duel-engine.js';

const origins=new Set(['https://snowpop.pages.dev','http://127.0.0.1:4173','http://localhost:4173']);
const other=role=>role==='boss'?'sled':'boss';
const send=(p,msg)=>{try{p.socket.send(JSON.stringify(msg))}catch{/* close / heartbeat handles it */}};
const close=p=>{try{p.socket.close(1000,'done')}catch{}};
const reject=(socket,why)=>{send({socket},{type:'error',why});close({socket})};
const cosmetic=(s,fallback)=>/^[a-z]{1,16}$/.test(s||'')?s:fallback;

export default {
 async fetch(request,env){
  const url=new URL(request.url),mode=url.pathname.slice(1);
  if(mode==='health')return Response.json({service:'snowpop-duel',version:3});
  if(!origins.has(request.headers.get('Origin')))return new Response('Forbidden',{status:403});
  if(!['host','join','quick'].includes(mode))return new Response('Not found',{status:404});
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
  let code='';
  if(mode==='join'){
   code=url.searchParams.get('code');
   if(!/^[0-9]{4}$/.test(code))return new Response('Bad code',{status:400});
  }else if(mode==='host')code=String(1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000);
  url.searchParams.set('code',code);
  const id=env.ROOMS.idFromName(code||'quick');
  return env.ROOMS.get(id).fetch(new Request(url,request));
 }
};

export class Arena {
 constructor(){this.waiting=null}
 async fetch(request){
  const url=new URL(request.url),mode=url.pathname.slice(1),q=url.searchParams;
  const [client,server]=Object.values(new WebSocketPair());
  server.accept();
  const reply=new Response(null,{status:101,webSocket:client});
  let table=this.waiting;
  const quick=mode==='quick';
  if(mode==='host'&&table){reject(server,'taken');return reply}
  if(mode==='join'&&(!table||table.players.length===2)){
   reject(server,table?'full':'missing');return reply
  }
  if(!table){
   table=new Table(q.get('code'),()=>{if(this.waiting===table)this.waiting=null});
   this.waiting=table;
  }
  const role=table.players.length?other(table.players[0].role):
   quick?(Math.random()<.5?'sled':'boss'):(q.get('role')==='boss'?'boss':'sled');
  table.add(server,role,cosmetic(q.get('skin'),'sled'),cosmetic(q.get('pet'),'bunny'),q.get('v')==='3');
  if(quick&&table.players.length===2)this.waiting=null;
  return reply
 }
}

export class Table {
 constructor(code,release){
  this.code=code;this.release=release;this.players=[];this.round=0;
  this.phase='room';this.changed=Date.now();
  this.heartbeat=setInterval(()=>this.check(),5000);
 }
 add(socket,role,skin,pet,delta=false){
  const p={socket,role,skin,pet,delta,ready:false,again:false,wins:0,last:Date.now(),bucket:0,count:0};
  this.players.push(p);
  socket.addEventListener('message',e=>this.message(p,e.data));
  for(const event of ['close','error'])socket.addEventListener(event,()=>this.leave(p));
  this.changed=Date.now();this.lobby();
 }
 lobby(){
  const sled=this.players.find(o=>o.role==='sled');
  for(const p of this.players){
   const peer=this.players.find(o=>o!==p);
   send(p,{type:'room',code:this.code,role:p.role,ready:p.ready,peer:!!peer,otherReady:!!peer?.ready,skin:sled?.skin,pet:sled?.pet})
  }
 }
 message(p,raw){
  if(!this.players.includes(p)||typeof raw!=='string'||raw.length>240)return;
  const now=Date.now(),bucket=Math.floor(now/1000);
  if(p.bucket!==bucket){p.bucket=bucket;p.count=0}
  if(++p.count>85){this.leave(p);return}
  let m;try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m.type!=='string')return;
  p.last=now;
  if(m.type==='ping'){send(p,{type:'pong'});return}
  if(m.type==='leave'){this.leave(p);return}
  if(this.players.length!==2)return;
  if(this.phase==='room'&&m.type==='ready'&&!p.ready){
   p.ready=true;
   if(this.players.every(o=>o.ready))this.start();
   else this.lobby()
  }else if(this.phase==='game'&&m.type==='input'&&this.wait<=0&&m.round===this.round){
   input(this.state,p.role,m);
  }else if(this.phase==='result'&&m.type==='again'&&!p.again&&m.round===this.round){
   p.again=true;
   if(this.players.every(o=>o.again)){
    for(const o of this.players)o.role=other(o.role);
    this.start()
   }else for(const o of this.players)send(o,{type:'again',self:o.again});
  }
 }
 start(){
  this.phase='game';this.round++;
  this.state=createMatch();this.wait=3;
  this.boardSeq=-1;this.delta=this.players.every(p=>p.delta);
  const {skin,pet}=this.players.find(o=>o.role==='sled');
  for(const p of this.players){
   p.again=false;
   send(p,{type:'start',round:this.round,role:p.role,skin,pet})
  }
  this.started=Date.now();this.frame();
  this.loop=setInterval(()=>this.tick(Date.now()),40)
 }
 tick(now){
  if(this.phase!=='game')return;
  const elapsed=(now-this.started)/1000-3;
  const oldWait=this.wait;
  this.wait=Math.max(0,-elapsed);
  // During the countdown nothing on the field moves. Send only the digit changes.
  if(this.wait>0&&Math.ceil(oldWait)===Math.ceil(this.wait))return;
  const s=this.state;
  // Fixed physics substeps. A delayed timer catches up without tunnelling.
  const end=Math.min(elapsed,s.t+.5);
  while(s.t+1/120<=end&&!s.winner)step(s,1/120);
  this.frame();
  if(s.winner)this.finish(s.winner,s.reason)
 }
 frame(){
  const s=this.state;
  // The ordered socket already has the previous static grid. An insertion always
  // advances giftSeq, and a removal without an insertion changes the count.
  const unchanged=this.delta&&s.giftSeq===this.boardSeq&&s.boxes.length===this.boardCount;
  this.boardSeq=s.giftSeq;this.boardCount=s.boxes.length;
  const frame=unchanged?{...s,boxes:undefined}:s;
  const data=JSON.stringify({type:'frame',wait:this.wait,s:frame},(k,v)=>typeof v==='number'?Math.round(v*1000)/1000:v);
  for(const p of this.players)try{p.socket.send(data)}catch{}
  s.events.length=0
 }
 finish(winner,reason){
  this.phase='result';clearInterval(this.loop);this.changed=Date.now();
  for(const p of this.players)if(p.role===winner)p.wins++;
  for(const p of this.players)send(p,{type:'result',winner,reason,wins:p.wins,otherWins:this.players.find(o=>o!==p).wins})
 }
 leave(p){
  if(!this.players.includes(p))return;
  if(this.phase==='game')this.finish(other(p.role),'left');
  this.players=this.players.filter(o=>o!==p);close(p);
  if(this.phase==='room'&&this.code&&this.players.length){
   this.players[0].ready=false;this.changed=Date.now();this.lobby();return
  }
  this.destroy('gone')
 }
 destroy(type){
  clearInterval(this.loop);clearInterval(this.heartbeat);
  const remaining=this.players;
  this.players=[];this.release();
  for(const p of remaining){send(p,{type});close(p)}
 }
 check(){
  const now=Date.now();
  if(this.phase!=='game'&&now-this.changed>300000){this.destroy('expired');return}
  for(const p of [...this.players])if(now-p.last>18000)this.leave(p)
 }
}

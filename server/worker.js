// Each private code maps to one Durable Object. Quick pairs share a per-mode queue
// object, with an independent Table and clock per pair.
import {Race,HZ,DURATION,STAGES,INPUT_BUFFER,courseFor} from '../dist/duel-engine.js';

const origins=new Set(['https://snowpop.pages.dev','http://127.0.0.1:4173','http://localhost:4173']);
const VERSION=5,COUNTDOWN=3,BUFFER_MS=INPUT_BUFFER*1000,MAX_AHEAD=Math.ceil(HZ*.35);
const matchMode=value=>value==='boxes'?'boxes':'score';
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const send=(p,msg)=>{try{p.socket.send(JSON.stringify(msg))}catch{/* close / heartbeat handles it */}};
const close=p=>{try{p.socket.close(1000,'done')}catch{}};
const reject=(socket,why)=>{send({socket},{type:'error',why});close({socket})};

export default {
 async fetch(request,env){
  const url=new URL(request.url),route=url.pathname.slice(1);
  if(route==='health')return Response.json({service:'snowpop-duel',version:VERSION,stages:STAGES,duration:DURATION});
  if(!origins.has(request.headers.get('Origin')))return new Response('Forbidden',{status:403});
  if(!['host','join','quick'].includes(route))return new Response('Not found',{status:404});
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
  let code='';
  if(route==='join'){
   code=url.searchParams.get('code');
   if(!/^[0-9]{4}$/.test(code))return new Response('Bad code',{status:400});
  }else if(route==='host')code=String(1000+randomSeed()%9000);
  url.searchParams.set('code',code);
  // Private rooms inherit their host's setting. Quick matching has one queue per ruleset.
  const id=env.ROOMS.idFromName(code||'quick:'+matchMode(url.searchParams.get('mode')));
  return env.ROOMS.get(id).fetch(new Request(url,request));
 }
};

export class Arena {
 constructor(){this.waiting=null}
 async fetch(request){
  const url=new URL(request.url),route=url.pathname.slice(1),q=url.searchParams;
  const [client,server]=Object.values(new WebSocketPair());
  server.accept();
  const reply=new Response(null,{status:101,webSocket:client});
  if(q.get('v')!==String(VERSION)){reject(server,'version');return reply}
  let table=this.waiting;
  const quick=route==='quick';
  if(route==='host'&&table){reject(server,'taken');return reply}
  if(route==='join'&&(!table||table.players.length===2)){
   reject(server,table?'full':'missing');return reply
  }
  if(!table){
   table=new Table(q.get('code'),()=>{if(this.waiting===table)this.waiting=null},q.get('mode'));
   this.waiting=table;
  }
  table.add(server);
  if(quick&&table.players.length===2)this.waiting=null;
  return reply
 }
}

// Only launch angles and paddle targets cross the trust boundary. The ordered
// socket lets one acknowledgement cover all earlier controls from that seat.
function enqueue(p,m){
 if(p.race.done||!Number.isSafeInteger(m.seq)||m.seq<=p.seq||!Number.isSafeInteger(m.tick)||m.tick<1)return;
 const launch=m.launch===true&&Number.isFinite(m.angle),move=Number.isFinite(m.x);
 if(!launch&&!move)return;
 const current=p.race.tick;
 const tick=Math.max(current+1,p.lastTick,Math.min(m.tick,current+MAX_AHEAD));
 const action=p.queue.get(tick)||{};
 if(launch){action.launch=true;action.angle=m.angle}
 if(move)action.x=m.x;
 p.lastTick=tick;p.seq=action.seq=m.seq;
 p.queue.set(tick,action)
}

export class Table {
 constructor(code,release,mode){
  this.mode=matchMode(mode);
  this.code=code;this.release=release;this.players=[];this.round=0;
  this.phase='room';this.changed=Date.now();
  this.heartbeat=setInterval(()=>this.check(),5000);
 }
 add(socket){
  const p={socket,ready:false,again:false,wins:0,last:Date.now(),bucket:0,count:0};
  this.players.push(p);
  socket.addEventListener('message',e=>this.message(p,e.data));
  for(const event of ['close','error'])socket.addEventListener(event,()=>this.leave(p));
  this.changed=Date.now();this.lobby();
 }
 lobby(){
  for(const p of this.players){
   const peer=this.players.find(o=>o!==p);
   send(p,{type:'room',mode:this.mode,code:this.code,ready:p.ready,peer:!!peer,otherReady:!!peer?.ready})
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
  }else if(this.phase==='game'&&m.type==='input'&&!this.wait&&m.round===this.round){
   enqueue(p,m)
  }else if(this.phase==='result'&&m.type==='again'&&!p.again&&m.round===this.round){
   p.again=true;
   if(this.players.every(o=>o.again))this.start();
   else for(const o of this.players)send(o,{type:'again',self:o.again});
  }
 }
 start(){
  this.phase='game';this.round++;this.wait=COUNTDOWN;
  // A fresh seed alone can still draw the same opening board on a rematch.
  const previous=this.players[0].race?.game.course[0].layout.join('');
  this.seed=randomSeed();
  while(previous&&courseFor(this.seed)[0].layout.join('')===previous)this.seed=(this.seed+1)>>>0;
  for(const p of this.players){
   Object.assign(p,{again:false,race:new Race(this.seed),queue:new Map(),lastTick:0,seq:0,ack:0});
   send(p,{type:'start',mode:this.mode,round:this.round,seed:this.seed})
  }
  this.started=Date.now();this.frame(true);
  this.loop=setInterval(()=>this.tick(Date.now()),50)
 }
 tick(now){
  if(this.phase!=='game')return;
  const elapsed=now-this.started-COUNTDOWN*1000;
  const oldWait=this.wait;
  this.wait=Math.max(0,-elapsed/1000);
  if(this.wait){
   if(Math.ceil(oldWait)!==Math.ceil(this.wait))this.frame(false);
   return
  }
  // Run both boards the same distance behind real time, allowing controls in
  // flight to reach their requested tick. Never skip collisions on a late timer.
  const end=Math.min(DURATION*HZ,Math.floor((elapsed-BUFFER_MS)*HZ/1000));
  const [a,b]=this.players;
  while(a.race.tick<end){
   const next=a.race.tick+1;
   for(const p of this.players){
    const action=p.queue.get(next);
    if(action){p.ack=action.seq;p.queue.delete(next)}
    p.race.step(action)
   }
   // Finish only after both seats have had the same tick. A last-heart loss
   // always takes precedence, including on the last tick of the round.
   const outA=a.race.game.lives<=0,outB=b.race.game.lives<=0;
   if(outA||outB)return this.finish('lives',outA&&outB?null:outA?b:a);
   const clear=a.race.done&&b.race.done;
   if(clear||next===DURATION*HZ){
    const metric=this.mode==='boxes'?'broken':'score';
    const diff=a.race.game[metric]-b.race.game[metric];
    return this.finish(clear?'clear':'time',diff===0?null:diff>0?a:b)
   }
  }
  // Ten score updates per second, with private reconciliation every other frame.
  const slot=Math.floor(elapsed/100);
  if(oldWait||slot!==this.slot){
   this.slot=slot;this.frame(!!oldWait||slot%2===0)
  }
 }
 frame(sync){
  const summaries=this.players.map(p=>p.race.summary());
  const snapshots=sync?this.players.map(p=>p.race.snapshot()):[];
  this.players.forEach((p,i)=>{
   const tick=p.race.tick;
   send(p,{type:'frame',mode:this.mode,round:this.round,tick,ack:p.ack,wait:this.wait,time:DURATION-tick/HZ,
    me:summaries[i],other:summaries[1-i],snap:snapshots[i],
    watch:p.race.done?snapshots[1-i]:undefined})
  })
 }
 finish(reason,winner){
  this.phase='result';clearInterval(this.loop);this.changed=Date.now();
  if(winner)winner.wins++;
  this.players.forEach((p,i)=>{
   const peer=this.players[1-i];
   send(p,{type:'result',mode:this.mode,reason,outcome:!winner?'draw':winner===p?'win':'loss',
    me:p.race.summary(),other:peer.race.summary(),wins:p.wins,otherWins:peer.wins})
  })
 }
 leave(p){
  if(!this.players.includes(p))return;
  if(this.phase==='game')this.finish('left',this.players.find(o=>o!==p));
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

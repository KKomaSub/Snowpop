import {Race,HZ,DURATION,INPUT_BUFFER} from './duel-engine.js?v=race4';

// Predict our board immediately. Every server checkpoint replaces the physics state,
// then only controls the Worker hasn't applied yet are replayed, without repeated FX.
export class DuelMotion{
 constructor(seed,emit){
  this.live=false;this.watching=false;this.replaying=false;
  this.race=new Race(seed,(type,data)=>{if(!this.replaying)emit(type,data)});
  this.pending=[];this.seq=0;this.serverTick=0;
 }
 receive(m,now){
  if(m.wait>0)return;
  const sample=now-m.tick*1000/HZ-(m.tick?INPUT_BUFFER*1000:0);
  if(!this.live)this.epoch=sample;
  else if(m.tick)this.epoch=Math.min(this.epoch+1,sample);
  this.live=true;this.serverTick=m.tick;
  const snap=m.me.done?m.watch:m.snap;
  if(!snap)return;
  const old=this.race.tick;
  this.watching=m.me.done;
  this.pending=this.watching?[]:this.pending.filter(a=>a.seq>m.ack);
  for(const action of this.pending)action.tick=Math.max(snap.tick+1,action.tick);
  this.race.restore(snap);
  this.replaying=true;
  this.advance(old);
  this.replaying=false
 }
 input(action){
  if(!this.live||this.watching||this.race.done||this.pending.length>=64)return;
  const cmd={...action,seq:++this.seq,tick:this.race.tick+1};
  this.pending.push(cmd);
  return cmd
 }
 advance(target){
  const race=this.race;
  let i=0;
  while(i<this.pending.length&&this.pending[i].tick<=race.tick)i++;
  while(race.tick<target){
   let command;
   while(i<this.pending.length&&this.pending[i].tick===race.tick+1){
    command=Object.assign(command||{},this.pending[i++])
   }
   race.step(command)
  }
 }
 render(now){
  if(!this.live)return;
  // Stop predicting during a connection stall. A fresh checkpoint catches up.
  const target=Math.floor((now-this.epoch)*HZ/1000);
  this.advance(Math.min(target,this.serverTick+Math.floor(HZ*.34),HZ*DURATION))
 }
}

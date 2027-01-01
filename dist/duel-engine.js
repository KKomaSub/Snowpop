// The Worker and the browser run the same arcade engine on the same size field.
import {SnowGame,patterns,R} from './game.js';
import {loadout,profile} from './growth.js';

export const HZ=180, HEIGHT=680, DURATION=120, STAGES=3, INPUT_BUFFER=.14;
const bossMaps=[
 ['1.....1','0.....0','3.....3','.2.!.2.','..121..'],
 ['4.....4','2.....2','0.....0','.!...!.','..313..'],
 ['0.....0','4.....4','1.....1','..323..','.1.!.1.'],
 ['3.....3','0.....0','2.....2','.1.4.1.','.!2.2!.']
];

// Resolve the entire course up front. Play on stage one cannot change stage two.
export function courseFor(seed){
 let state=seed>>>0;
 function roll(){
  state=(state+0x6d2b79f5)>>>0;
  let z=Math.imul(state^(state>>>15),state|1);
  z^=z+Math.imul(z^(z>>>7),z|61);
  return ((z^(z>>>14))>>>0)/4294967296
 }
 const index=n=>Math.floor(roll()*n),pool=patterns.slice();
 const drop=()=>roll()<.24?'shield':'wide';
 const fan=()=>.27+roll()*.48;
 return Array.from({length:STAGES},(_,i)=>{
  const boss=i===STAGES-1;
  const layout=(boss?bossMaps[index(bossMaps.length)]:pool.splice(index(pool.length),1)[0]).slice();
  if(!boss){
   // Keep the silhouette and the bomb count, but vary the holes and explosion routes.
   const cells=layout.map(row=>[...row]);
   const row=cells[1+index(cells.length-2)];
   const gaps=[],presents=[];
   row.forEach((v,j)=>(v==='.'?gaps:presents).push(j));
   if(gaps.length&&presents.length){
    const a=gaps[index(gaps.length)],b=presents[index(presents.length)];
    [row[a],row[b]]=[row[b],row[a]]
   }
   const occupied=[];
   cells.forEach((r,y)=>r.forEach((v,x)=>{if(v!=='.')occupied.push([y,x])}));
   const bombs=occupied.filter(([y,x])=>cells[y][x]==='!');
   const gifts=occupied.filter(([y,x])=>cells[y][x]!=='!');
   for(const [y,x] of bombs){
    const [r,c]=gifts.splice(index(gifts.length),1)[0];
    [cells[y][x],cells[r][c]]=[cells[r][c],cells[y][x]]
   }
   cells.forEach((r,y)=>layout[y]=r.join(''))
  }
  return {layout,shift:index(5),tilt:(roll()<.5?1:-1)*(.21+roll()*.11),
   drops:{10:drop(),19:drop()},fans:Array.from({length:3},()=>[fan(),fan()])}
 })
}

function standardGear(){
 // Level 3 Candy + Mochi, no purchased ranks or bonds. Never read the local save.
 return loadout(profile({version:3,xp:184,auto:true}))
}
const fields='score lives gauge fire combo chain longest broken kills perfects clock cleared energy petFlash rest collect age wide firstServe shield px goal kick tilt phase delay hits'.split(' ');

export class Race{
 constructor(seed,emit=()=>{}){
  this.tick=0;this.done=false;
  this.game=new SnowGame(HEIGHT,'duel',emit,()=>.5,standardGear(),courseFor(seed));
  this.game.phase='serve';this.game.delay=2.5
 }
 step(action){
  this.tick++;
  const g=this.game;
  if(this.done||!g.lives)return;
  if(g.canAim&&action?.launch===true){
   g.setLaunchAngle(action.angle);
   g.serve()
  }
  if(g.phase==='live'&&Number.isFinite(action?.x))g.move(action.x);
  const before=g.phase;
  g.tick(1/HZ);
  if(g.phase==='serve'&&before!=='serve')g.delay=1.65;
  // Stop on the final bonus, before the single-player upgrade picker can open.
  if(g.cleared===STAGES)this.done=true
 }
 summary(){
  const {score,lives,stage}=this.game;
  return {score,lives,stage,done:this.done}
 }
 // Transmit only mutable state. box positions at rest are rebuilt from the shared course.
 snapshot(){
  const g=this.game;
  const boxes=g.boxes.map(b=>b.row*7+(b.base-45)/57);
  const balls=g.balls.map(b=>[b.x,b.y,b.dx,b.dy,b.pierce,b.lock,b.empty,!!g.boss&&b.last===g.boss]);
  return {tick:this.tick,stage:g.stage,values:fields.map(k=>g[k]),boxes,balls,
   boss:g.boss&&{...g.boss},items:g.items.map(i=>({...i}))}
 }
 restore(s){
  const g=this.game;
  this.tick=s.tick;g.stage=s.stage;g.build(g.stage===1);
  fields.forEach((k,i)=>g[k]=s.values[i]);
  this.done=g.cleared===STAGES;
  // The first three stages have no ice. Every surviving gift is still at full HP.
  const keep=new Set(s.boxes);
  g.boxes=g.boxes.filter(b=>keep.has(b.row*7+(b.base-45)/57));
  for(const b of g.boxes)if(b.moving&&g.age>0)b.x=b.base+Math.sin(2.1*g.age+b.row)*13;
  g.boss=s.boss&&{...s.boss};
  g.items=s.items.map(i=>({...i}));
  g.balls=s.balls.map(([x,y,dx,dy,pierce,lock,empty,hitBoss])=>({
   x,y,dx,dy,r:R,pierce,lock,empty,last:hitBoss?g.boss:null,trail:[]
  }))
 }
}

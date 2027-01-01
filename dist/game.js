// The playfield is 432 units wide. All timings, including the combo window, use seconds.
import {loadout,profile} from './growth.js';
export const W=432, R=10, clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const BALL_LIMIT=4, SHIELD_LIMIT=2, MAX_AIM=Math.PI/3;
export const patterns=[
 ['...4...','..101..','.02020.','130!031','..1.1..'],
 ['.3.4.3.','0.121.0','10!2!01','.10201.','..131..','...4...'],
 ['01...10','20.4.02','1!020!1','0001000','.31013.','..232..'],
 ['.20402.','2100012','!12.21!','221.122','012.210','.0...0.'],
 ['4..3..4','02.1.20','1!202!1','.13131.','..020..','...4...'],
 ['..313..','.1.4.1.','2.0!0.2','1!323!1','2.010.2','.23.32.','..0.0..'],
 ['0.121.0','301!103','.2.4.2.','1!1.1!1','30.2.03','..121..'],
 ['..232..','.3!1!3.','2403042','3.121.3','2.0!0.2','.10.01.','..212..']
];
const rushLayouts=[
 ['0123210','1!404!1','2301032','30!2!03','4211124'],
 ['012!210','2.340.2','!30103!','4102014','30!4!03','.41.14.'],
 ['1204021','04!3!40','.10!01.','32.4.23','!42024!','30.1.03'],
 ['34!0!43','1234321','!0...0!','420!024','1232321','.2.4.2.']
];
export const perks={
 broad:['와이드 썰매','썰매 너비가 12% 늘어나요','sled'],
 split:['눈덩이 쌍둥이','발사할 때 눈덩이 1개 추가','sky'],
 fever:['불꽃 축제','피버가 1초 더 지속돼요','bomb'],
 star:['별의 힘','퍼펙트 판정 범위가 넓어져요','star'],
 life:['따뜻한 코코아','지금 하트 1개를 채워요','heart'],
 rich:['황금 리본','모든 점수가 25% 올라요','honey']
};
function shot(x,y,angle){return {x,y,dx:Math.sin(angle),dy:-Math.cos(angle),r:R,trail:[],pierce:0,last:null,lock:0,empty:0}}
export class SnowGame {
 constructor(h,mode,emit,rand=Math.random,gear=loadout(profile()),course=null) {
  this.course=course;
  this.H=h;this.py=h-68;this.mode=mode;this.rush=mode==='rush';this.emit=emit;this.random=rand;
  this.time=60;this.score=0;this.stage=1;this.lives=3;this.gauge=0;this.fire=0;this.combo=0;this.chain=0;
  this.longest=0;this.broken=0;this.kills=0;this.perfects=0;this.clock=0;
  this.mods=Object.fromEntries(Object.keys(perks).map(k=>[k,0]));
  this.cleared=0;this.petCoins=0;this.energy=0;this.petFlash=0;this.rest=0;this.collect=0;
  this.equip(gear);
  this.gauge=this.permanent.fuel;
  this.build(true);
 }
 equip(gear){
  this.skin=gear.skin;this.pet=gear.pet;this.auto=gear.auto;this.permanent=gear.mods;
  this.level=gear.level;this.bond=gear.bond;
 }
 get skillOpen(){return this.level>=this.pet.unlock}
 gainPet(n){
  if(this.skillOpen&&this.rest<=0)this.energy=Math.min(100,this.energy+n*(100+this.permanent.friend+(this.bond-1)*10)/this.pet.need);
  if(this.energy>99.99999999)this.energy=100;
 }
 usePet(){
  if(!this.skillOpen||this.rest>0||this.energy<100||this.phase!=='live'||!this.balls.length)return false;
  const id=this.pet.id;
  if(id==='bunny'&&this.balls.length>=BALL_LIMIT)return false;
  if(id==='fox'&&this.fire>0)return false;
  if((id==='cub'||(id==='panda'&&(this.rush||this.lives>=5)))&&this.shield>=SHIELD_LIMIT)return false;
  this.energy=0;this.petFlash=1.15;
  // Skills cannot refill their own gauge through a burst or an immediate extra ball.
  this.rest=this.pet.rest;
  let label=this.pet.skill;
  if(id==='bunny'){
   for(const a of [-.36,.36])if(this.balls.length<BALL_LIMIT)this.balls.push(shot(this.px,this.py-R-2,a+this.aim(this.px)*.5));
  }else if(id==='cub')this.shield++;
  else if(id==='fox')this.fire=4;
  else if(id==='deer')this.wide=Math.max(15,this.wide);
  else if(id==='cat'){this.add(2000);this.petCoins+=15;}
  else if(id==='seal')this.collect=Math.max(14,this.collect);
  else if(id==='panda'){
   if(this.rush||this.lives>=5){this.shield++;label='대나무 방패'}
   else{this.lives++;label='하트 +1'}
  }else if(id==='owl'||id==='wyrm'){
   const n=this.boss?(id==='owl'?2:3):(id==='owl'?3:6);
   const boss=this.boss;
   const targets=boss?Array(n).fill(boss):this.boxes.slice().sort((a,b)=>b.y-a.y).slice(0,n);
   for(const obj of targets){
    if(obj.hp<=0)continue;
    this.emit('strike',{x:obj.x,y:obj.y,fire:id==='wyrm'});
    this.damage(obj)
   }
  }
  this.emit('pet',{x:this.px,y:this.py,label});
  if((!this.rush&&this.stage%3===0&&!this.boss)||!this.targets)this.win();
  return true;
 }
 get pw(){return Math.min(169,(this.rush?106:Math.max(74,112-4*(this.stage-1)))*(1+.12*this.mods.broad+this.permanent.width/100)*(this.wide>0?1.24:1))}
 get speed(){return (this.H*.55+149)*Math.min(1.53,1+(this.stage-1)*.055+(this.rush?.14:0)+Math.min(this.age*.003,.13))}
 get duration(){return 4+this.mods.fever+this.permanent.fire}
 get perfectArea(){return .19*(1+this.permanent.zone/100)+.055*this.mods.star}
 get targets(){return this.boxes.length+(this.boss?1:0)}
 build(first=false){
  const lvl=this.stage,map=this.course?.[lvl-1]; this.age=0;this.balls=[];this.boxes=[];this.items=[];this.boss=null;
  this.wide=0;this.collect=0;this.firstServe=true;this.manualAngle=null;
  this.shield=first?(this.rush?0:1)+this.permanent.armor:(this.permanent.first&&lvl%this.permanent.first===0?1:0);
  this.combo=0;this.chain=0;this.px=this.goal=W/2;this.fire=0;this.kick=0;this.tilt=map?.tilt??(this.random()<.5?1:-1)*(.21+this.random()*.11);
  this.phase=first?'ready':'serve';this.delay=first?0:1.15;this.hits=0;
  const isBoss=!this.rush && lvl%3===0;
  const layout=map?.layout??(isBoss?['1.....1','0.....0','3.....3','.2.!.2.','..121..']:
   this.rush?rushLayouts[(lvl-1)%rushLayouts.length]:patterns[(lvl-1-Math.floor(lvl/3))%patterns.length]);
  const stride=57,gap=Math.min(55,(this.py*.51-12)/layout.length);
  const shift=map?.shift??(lvl>1?Math.floor(this.random()*5):0);
  layout.forEach((line,i)=>[...line].forEach((v,j)=>{
   if(v==='.')return;
   const x=W/2+(j-3)*stride,y=(isBoss?45:39)+i*gap;
   const ice=!isBoss && !this.rush && lvl>=4 && v!=='!' && (i+j+lvl)%5===0;
   this.boxes.push({slot:i*7+j,x,y,base:x,w:51,h:gap*.91,c:v==='!'?5:(Number(v)+shift)%5,row:i,
    hp:ice?2:1,flash:0,moving:!isBoss&&lvl>=2&&i%2===1});
  }));
  if(isBoss){
   const hp=Math.min(24,6+Math.floor(lvl/3)*3);
   this.boss={x:W/2,y:94,w:100,h:105,r:51,hp,total:hp,c:6,flash:0,angle:0,pace:1.65+Math.min(.82,(lvl-3)*.07)};
  }
 }
 move(x){this.goal=clamp(x,this.pw/2,W-this.pw/2)}
 aim(x=this.px,hard=false){
  let best=Infinity,tx=W/2,ty=100;
  for(const box of (this.boss?[this.boss]:this.boxes)){
   const value=Math.abs(x-box.x)-box.y*.43-(box.c===5?76:0);
   if(value<best){best=value;tx=box.x;ty=box.y;}
  }
  if(hard&&this.boss)tx=W/2+Math.sin(this.boss.angle+this.boss.pace*(this.py-this.boss.y-48)/(this.speed*1.12))*73;
  return clamp(Math.atan2(tx-x,this.py-R-ty),-1.09,1.09);
 }
 get canAim(){return this.phase==='ready'||this.phase==='serve'}
 get launchY(){return this.py-R-1}
 setLaunchAngle(angle){
  if(this.canAim&&Number.isFinite(angle))this.manualAngle=clamp(angle,-MAX_AIM,MAX_AIM)
 }
 launchAngle(){
  if(this.manualAngle!==null)return this.manualAngle;
  // Avoid a straight serve into the opening bomb and a vertical return loop.
  if(this.stage===1&&!this.rush&&this.firstServe){
   const side=this.boxes.at(-1);
   const reach=this.py-R-side.y-side.h/2;
   return Math.atan2(W/2+Math.sign(this.tilt)*67-this.px,reach);
  }
  const a=this.aim();
  return Math.abs(a)<.13?this.tilt:a
 }
 launchAngles(){
  const a=this.launchAngle(),angles=[a];
  const extra=Math.min(BALL_LIMIT-1,this.mods.split+(this.firstServe?this.permanent.twin:0));
  // Fan extra snowballs back into the field instead of stacking them at the angle limit.
  for(const tilt of [.39,-.39,.76,-.76,1.13,-1.13]){
   if(angles.length>extra)break;
   if(Math.abs(a+tilt)<=1.1)angles.push(a+tilt);
  }
  return angles
 }
 serve(){
  if(!this.canAim)return;
  for(const a of this.launchAngles())this.balls.push(shot(this.px,this.launchY,a));
  this.phase='live';this.delay=0;this.manualAngle=null;
  this.firstServe=false;this.tilt=-this.tilt;
  this.emit('serve',{x:this.px,y:this.py});
 }
 add(points){const n=Math.round(points*(1+this.mods.rich*.25+this.permanent.points/100));this.score+=n;return n}
 charge(n){
  if(this.fire>0)return;
  this.gauge+=n*(1+this.permanent.charge/100);
  if(this.gauge>=100){this.gauge=0;this.fire=this.duration;this.emit('fever',{});}
 }
 markHit(){
  this.combo=this.chain>0?this.combo+1:1;
  this.chain=2.35+this.permanent.chain;this.longest=Math.max(this.combo,this.longest);
 }
 damage(box,explosion=false){
  if(box.hp<=0)return;
  const boss=box.c===6;
  box.hp--;box.flash=.145;
  const at={x:box.x,y:box.y,c:box.c};
  if(box.hp>0&&!boss){this.emit('ice',at);this.charge(4);return;}
  this.gainPet(boss?1.5:explosion?.4:1);this.markHit();this.charge(boss?10:explosion?3:5.5);
  const pts=this.add((boss?250*(1+this.permanent.slay/100):100)*(1+.1*Math.min(20,this.combo-1))*(this.fire>0?2:1));
  this.emit(boss?'bossHit':box.c===5?'burst':'pop',{...at,pts,combo:this.combo});
  if(boss){
   if(!box.hp){this.kills++;this.boss=null;this.emit('defeat',at);this.add(2000);}
   else if(box.hp===Math.floor(box.total/2))this.drop(box,'star');
   return;
  }
  this.boxes.splice(this.boxes.indexOf(box),1);this.broken++;this.hits++;
  if(this.hits===(this.stage<=2?3:8)||this.hits===22)this.drop(box,'star');
  else if(this.hits===14&&!this.rush&&this.lives===1&&this.stage%3===2)this.drop(box,'heart');
  else if(this.hits===10||this.hits===19){
   const reward=this.course?.[this.stage-1].drops[this.hits];
   this.drop(box,reward??(!this.shield&&this.random()<.24?'shield':'wide'));
  }
  if(box.c===5){
   const radius=84*(1+this.permanent.blast/100);
   for(const other of this.boxes.slice()){
    if(Math.hypot(other.x-box.x,other.y-box.y)<radius)this.damage(other,true);
   }
   if(this.boss&&Math.hypot(this.boss.x-box.x,this.boss.y-box.y)<radius+36)this.damage(this.boss,true);
  }
 }
 drop(box,kind){
  const item={x:box.x,y:box.y,kind,t:0};
  // Each star has its own two angles, even when one racer missed a previous star.
  if(this.course&&kind==='star')item.fan=this.course[this.stage-1].fans[box.c===6?2:this.hits===22?1:0];
  this.items.push(item)
 }
 catchItem(it){
  let label='';
  if(it.kind==='star'){
   const base=this.balls.slice().sort((a,b)=>b.y-a.y)[0];
   let n=0;
   if(base)for(const side of [-1,1]){
    if(this.balls.length>=BALL_LIMIT)break;
    this.balls.push(shot(base.x,Math.min(base.y,this.py-15),side*(it.fan?.[n]??(.27+this.random()*.48))));n++;
   }
   if(n===0){this.add(500);label='+500'}else label='눈덩이 +'+n;
  }else if(it.kind==='heart'){this.lives=Math.min(5,this.lives+1);label='하트 +1'}
  else if(it.kind==='shield'){this.shield=Math.min(this.shield+1,SHIELD_LIMIT);label='얼음 방패'}
  else {this.wide=Math.max(6,this.wide);label='와이드 썰매'}
  this.emit('catch',{...it,label});
 }
 bounce(ball){
  const rel=clamp((ball.x-this.px)/(this.pw/2),-1,1);
  const perfect=Math.abs(rel)<this.perfectArea;
  let a=rel*1.13;
  ball.empty+=1;
  if(perfect||this.targets<=2||ball.empty>=3){
   a=this.aim(ball.x,perfect);
  }
  ball.dx=Math.sin(a);ball.dy=-Math.cos(a);ball.y=this.py-R-.4;
  if(perfect){
   this.perfects++;this.add(75+this.permanent.bounce);this.charge(10);ball.pierce=1+this.permanent.pierce;this.gainPet(.75)
  }else this.charge(2);
  this.kick=.16;this.emit('bounce',{x:ball.x,y:this.py,perfect});
 }
 hitTest(ball,box){
  if(box.hp<=0 || (ball.last===box && ball.lock>0))return false;
  const dx=ball.x-box.x,dy=ball.y-box.y;
  let nx,ny;
  if(box.c===6){
   const d=Math.hypot(dx,dy);if(d>R+box.r)return false;
   nx=dx/(d||1);ny=dy/(d||1);
  }else{
   const qx=dx-clamp(dx,-box.w/2+3,box.w/2-3),qy=dy-clamp(dy,-box.h/2+3,box.h/2-3);
   const d=Math.hypot(qx,qy);if(d>=R+3)return false;
   nx=qx/(d||1);ny=qy/(d||1);
  }
  ball.last=box;ball.lock=.23;ball.empty=0;
  const pass=this.fire>0||ball.pierce>0;
  if(!pass){
   const dot=ball.dx*nx+ball.dy*ny;
   if(dot<0){ball.dx-=2*dot*nx;ball.dy-=2*dot*ny;}
   if(Math.abs(ball.dy)<.42){
    ball.dy=ball.dy<0?-.42:.42;ball.dx=Math.sign(ball.dx)*Math.sqrt(1-.42*.42);
   }
  }else if(ball.pierce>0)ball.pierce--;
  this.damage(box);
  return true;
 }
 advance(b,dt){
  if(this.clock-(b.stamp||0)>=1/120){
   b.trail.push([b.x,b.y]);if(b.trail.length>11)b.trail.shift();b.stamp=this.clock
  }
  const v=this.speed*(this.fire>0?1.19:b.pierce>0?1.15:1);
  b.lock-=dt;b.x+=b.dx*v*dt;b.y+=b.dy*v*dt;
  if(b.x<R||b.x>W-R){
   b.x=clamp(b.x,R,W-R);b.dx=b.x===R?Math.abs(b.dx):-Math.abs(b.dx);
   this.emit('wall',{x:b.x,y:b.y});
  }
  if(b.y<=R && b.dy<0){b.dy*=-1;b.y=R;this.emit('wall',{x:b.x,y:b.y});}
  if(b.dy>0 && b.y>=this.py-R && b.y<this.py+10 && Math.abs(b.x-this.px)<=this.pw/2+R*.7)this.bounce(b);
  if(this.shield&&b.y>=this.py+36&&b.dy>0){
   this.shield--;b.dy=-Math.abs(b.dy);b.y=this.py+35;
   this.emit('save',{x:b.x,y:b.y});
  }
  if(this.boss)this.hitTest(b,this.boss);
  for(const box of this.boxes)if(this.hitTest(b,box))break;
 }
 win(){
  this.cleared++;this.phase='clear';this.delay=this.rush?.84:1.32;
  this.items=[];this.balls=[];this.fire=0;
  const bonus=this.add(500*this.stage);this.emit('clear',{bonus});
 }
 nextStage(){
  this.stage++;this.build();this.emit('next',{});
 }
 choose(k){
  if(this.phase!=='upgrade'||!this.offers.includes(k))return;
  if(k==='life')this.lives=Math.min(this.lives+1,5);
  else this.mods[k]++;
  this.nextStage();
 }
 end(){
  if(this.phase==='over')return;
  this.phase='over';this.emit('over',{});
 }
 tick(dt){
  if(['over','upgrade'].includes(this.phase))return;
  this.clock+=dt;
  this.kick=Math.max(0,this.kick-dt);
  const delta=this.goal-this.px;
  this.px=clamp(this.px+clamp(delta,-dt*2600,dt*2600),this.pw/2,W-this.pw/2);
  if(this.phase==='ready')return;
  if(this.rush){this.time=Math.max(0,this.time-dt);if(this.time<=0){this.end();return}}
  if(this.phase!=='live'){
   if(this.phase==='serve'&&this.manualAngle!==null)return;
   this.delay-=dt;
   if(this.delay>0)return;
   if(this.phase==='clear'){
    if(!this.rush && !this.course && this.stage%3===0){
     const pool=Object.keys(perks).filter(k=>k==='life'?this.lives<5:k==='rich'||this.mods[k]<2);
     this.offers=[];
     while(pool.length&&this.offers.length<3)this.offers.push(pool.splice(Math.floor(this.random()*pool.length),1)[0]);
     this.phase='upgrade';this.emit('upgrade',{});
    }else this.nextStage();
   }else if(this.phase==='lost'&&!this.rush&&this.lives<=0)this.end();
   else{this.phase='serve';this.serve()}
   return;
  }
  this.age+=dt;
  this.rest=Math.max(0,this.rest-dt);
  this.petFlash=Math.max(0,this.petFlash-dt);this.collect=Math.max(0,this.collect-dt);
  if(this.auto&&this.energy>=100&&this.petFlash<=0)this.usePet();
  if(this.phase!=='live')return;
  this.wide=Math.max(0,this.wide-dt);this.fire=Math.max(0,this.fire-dt);
  this.chain-=dt;if(this.chain<=0)this.combo=0;
  if(this.boss){
   this.boss.angle+=this.boss.pace*dt*(this.boss.hp*2<=this.boss.total?1.25:1);
   this.boss.x=W/2+Math.sin(this.boss.angle)*79;
   this.boss.y=100+Math.sin(2.8*this.age)*11;
   this.boss.flash=Math.max(0,this.boss.flash-dt);
  }
  for(const box of this.boxes){
   if(box.moving)box.x=box.base+Math.sin(2.1*this.age+box.row)*13;
   box.flash=Math.max(0,box.flash-dt);
  }
  for(let i=this.items.length-1;i>=0;i--){
   const it=this.items[i];it.t+=dt;it.y+=dt*(.29*this.H+45);
   if(this.collect>0)it.x+=(this.px-it.x)*Math.min(1,dt*12);
   if(it.y>=this.py-13&&it.y<=this.py+17&&(this.collect>0||Math.abs(it.x-this.px)<this.pw/2+11+this.permanent.magnet)){
    this.items.splice(i,1);this.catchItem(it);
   }else if(it.y>this.H+15)this.items.splice(i,1);
  }
  for(let i=this.balls.length-1;i>=0;i--){
   const b=this.balls[i];this.advance(b,dt);
   if(b.y>this.H+R)this.balls.splice(i,1);
   if((!this.rush&&this.stage%3===0&&!this.boss)||!this.targets){this.win();return}
  }
  if(this.balls.length===0){
   this.fire=0;this.combo=0;this.chain=0;this.items=[];
   if(this.permanent.recover)this.gauge=Math.min(99,this.gauge+this.permanent.recover);
   if(!this.rush)this.lives--;else this.time=Math.max(0,this.time-3);
   this.phase=this.rush||this.lives>0?'serve':'lost';this.delay=.86;this.emit('lost',{});
  }
 }
}

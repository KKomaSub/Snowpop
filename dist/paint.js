import {W,R,clamp} from './game.js?v=aim2';
import {sleds,pets} from './growth.js';
const names=['berry','pine','sky','plum','honey','bomb','boss','star','heart'];
const sources=Object.fromEntries(names.map(n=>[n,'art/'+n+'.webp']));
for(const s of sleds)sources['sled-'+s.id]=s.src;
for(const p of pets)sources['pet-'+p.id]=p.src;
const sprites={};
export const preload=Promise.all(Object.keys(sources).map(name=>new Promise(resolve=>{
 const i=new Image();sprites[name]=i;i.onload=resolve;i.onerror=resolve;
 i.src=sources[name]
})));
const paint=['#ff4151','#38eba1','#24e6ff','#dc85ff','#ffdf47','#ffad28','#bfeaff'];
const TAU=Math.PI*2,rand=Math.random,reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const compact=matchMedia('(pointer:coarse), (max-width:600px)').matches;
function disc(c,x,y,r,fill){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill()
}
function round(c,x,y,w,h,r,fill){
 c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
 c.fillStyle=fill;c.fill()
}
function twinkle(c,x,y,r,fill){
 c.beginPath();c.moveTo(x,y-r);c.quadraticCurveTo(x+r*.08,y-r*.08,x+r*.73,y);
 c.quadraticCurveTo(x+r*.08,y+r*.08,x,y+r);c.quadraticCurveTo(x-r*.08,y+r*.08,x-r*.73,y);
 c.quadraticCurveTo(x-r*.08,y-r*.08,x,y-r);c.fillStyle=fill;c.fill()
}
function img(c,name,x,y,w,h=w){
 let s=sprites[name];
 if(!s||(s instanceof Image&&(!s.naturalWidth||!s.complete)))return;
 // A moving SVG would otherwise need to be rasterized again on every squash.
 if(compact&&s instanceof Image&&name.startsWith('sled-')){
  const tile=document.createElement('canvas');
  tile.width=384;tile.height=96;
  tile.getContext('2d').drawImage(s,0,0,tile.width,tile.height);
  sprites[name]=s=tile
 }
 c.drawImage(s,x-w/2,y-h/2,w,h);
}
function label(c,msg,x,y,sz,color='#fff',stroke='#102668',weight=800){
 c.save();c.font=weight+' '+sz+'px Pop, "Noto Sans KR", sans-serif';c.textAlign='center';c.textBaseline='middle';
 c.lineJoin='round';c.lineWidth=Math.max(3,sz*.18);c.strokeStyle=stroke;c.strokeText(msg,x,y+1);c.fillStyle=color;c.fillText(msg,x,y);
 c.restore()
}
function orb(hot=false){
 const a=document.createElement('canvas');a.width=a.height=120;const c=a.getContext('2d');
 const g=c.createRadialGradient(60,60,20,60,60,60);
 g.addColorStop(0,hot?'#ffb100fe':'#57f9ffcb');g.addColorStop(1,hot?'#ff750000':'#338bff00');
 disc(c,60,60,60,g);
 const b=c.createRadialGradient(52,44,4,60,60,28);b.addColorStop(0,'white');b.addColorStop(.52,hot?'#ffffda':'#faffff');b.addColorStop(.88,hot?'#ffe442':'#b5eaff');b.addColorStop(1,hot?'#ff8100':'#71aeff');
 disc(c,60,60,28,b);c.lineWidth=3;c.strokeStyle='white';c.stroke();
 for(let i=0;i<25;i++){let a=rand()*TAU,r=rand()*25;disc(c,60+Math.sin(a)*r,60+Math.cos(a)*r,rand()*2.2,'#ffffffb9')}
 return a
}
const iceball=orb(),hotball=orb(true);
export function snowGlobe(canvas){
 const c=canvas.getContext('2d');let w,h,flakes,sparks,t0=-1000,lastHome;
 const reset=()=>{
  w=innerWidth;h=innerHeight;lastHome=undefined;
  const d=compact?1:Math.min(devicePixelRatio,1.75);
  canvas.width=w*d;canvas.height=h*d;c.setTransform(d,0,0,d,0,0);
  flakes=Array.from({length:clamp(Math.floor(w*h/6200),55,210)},()=>{
    const z=rand()**2;return{x:rand()*w,y:rand()*h,r:.65+z*2.75,v:.24+z*.86,p:rand()*TAU,o:.28+rand()*.65}
  });
  sparks=Array.from({length:clamp(Math.floor(w/36),12,34)},()=>({x:rand()*w,y:rand()*h*.79,r:rand()*6+3,p:rand()*TAU}));
 };
 reset();window.addEventListener('resize',reset);
 return (t,home)=>{
  const fps=compact?(home?30:20):(home?45:30);
  if(home===lastHome&&(reduce||t-t0<1/fps-.001))return;
  lastHome=home;
  let dt=Math.min(.1,t-t0);t0=t;
  c.clearRect(0,0,w,h);c.globalAlpha=1;
  let num=home?flakes.length:flakes.length*.5;
  for(let i=0;i<num;i++){
   const f=flakes[i];if(!reduce){f.y+=dt*52*f.v;f.x+=dt*(9+22*Math.sin(f.p+t*.95))*f.v;}
   if(f.y>h+4){f.y=-5;f.x=rand()*w}
   if(f.x>w+5)f.x=-4;
   c.globalAlpha=f.o*(home?1:.65);
   if(f.r>2.2)disc(c,f.x,f.y,f.r*1.75,'#e4f9ff33');
   disc(c,f.x,f.y,f.r,'#fff')
  }
  if(home)for(const s of sparks){
   const f=reduce?.55:Math.sin(s.p+t*1.75)*.5+.5;c.globalAlpha=f*.88;
   twinkle(c,s.x,s.y,s.r*(.5+f),'#ffe398');
   twinkle(c,s.x,s.y,s.r*.77,'white');
  }
 };
}
export class Painter {
 constructor(canvas,game){
  this.el=canvas;this.c=canvas.getContext('2d');this.g=game;this.H=game.H;
  this.beams=[];this.particles=[];this.rings=[];this.labels=[];this.shake=0;this.flash=0;
  this.notice=null;this.nextPop=0;this.comboPulse=0;
 }
 resize(width,height){
  // Cap the backing store, keeping collision coordinates and CSS size unchanged.
  const cap=compact?clamp(Math.sqrt(720000/Math.max(1,width*height)),1,1.75):2.5;
  const d=Math.min(cap,window.devicePixelRatio||1);
  this.el.width=Math.round(width*d);this.el.height=Math.round(height*d);
  this.c.setTransform(this.el.width/W,0,0,this.el.height/this.H,0,0);
  const color=this.c.createLinearGradient(0,0,W,0);
  color.addColorStop(0,'#ffaa1c8a');color.addColorStop(.07,'#ffc43a08');color.addColorStop(.93,'#ffc43a08');color.addColorStop(1,'#ffaa1c8a');
  this.fireGlow=color;
 }
 ring(x,y,color,max=38){this.rings.push({x,y,color,max,t:0,life:.29})}
 spray(x,y,color,n=12,v=150){
  if(reduce)n=Math.ceil(n*.35);
  else if(compact)n=Math.ceil(n*.72);
  let a=this.particles;
  const limit=compact?96:250;
  for(let i=0;i<n&&a.length<limit;i++){
   const speed=v*(.23+rand()),ang=TAU*rand();
   a.push({x,y,dx:speed*Math.cos(ang),dy:speed*Math.sin(ang)-v*.3,color:i%4===0?'#fff':i%4===1?'#ffdd53':color,
    type:i%4,r:2+rand()*4,t:0,angle:ang,life:.3+rand()*.42})
  }
 }
 text(msg,x,y,color='#fff',sz=20,life=.77){
  this.labels.push({x,y,color,sz,msg,life,t:0});if(this.labels.length>14)this.labels.shift()
 }
 shout(msg,color='#ffe56e',life=1){this.notice={msg,color,life,t:0}}
 effect(type,e){
  let {x,y,c}=e;const g=this.g;
  switch(type){
   case 'strike':
    this.beams.push({x,y,px:g.px,t:0,color:e.fire?'#ff883a':'#5ef5ff'});break;
   case 'pet':
    this.spray(x,y,'#87ffc4',21,150);
    this.text(e.label,W/2,g.py-100,'#b4ffea',21,.88);break;
   case 'next':this.shout(g.boss?'눈사람 보스!':'STAGE '+g.stage,'#fff1a6',1.14);break;
   case 'serve':this.spray(x,y,'#a8eeff',9,90);break;
   case 'wall':this.spray(x,y,'#ddfbff',4,70);break;
   case 'bounce':
    this.ring(x,y,e.perfect?'#ffda35':'#b7ecff',e.perfect?60:30);
    this.spray(x,y,e.perfect?'#ffca37':'#89dfff',e.perfect?20:8);
    if(e.perfect){this.text('PERFECT!',clamp(x,74,W-74),y-55,'#ffde4e',22,.55);this.shake=Math.max(this.shake,2.3)}
    break;
   case 'bossHit':case 'burst':case 'ice':case 'pop':{
    const bomb=type==='burst';const col=type==='ice'?'#7adcff':paint[c];
    this.spray(x,y,col,bomb?35:14,bomb?280:155);this.ring(x,y,col,bomb?87:39);
    this.shake=Math.max(this.shake,bomb?5:type==='bossHit'?3.8:1.4);
    this.comboPulse=.23;
    if(e.pts&&g.clock>=this.nextPop){
     this.text('+'+e.pts,clamp(x,34,W-34),Math.max(52,y-11),'#fff2a7',18,.61);this.nextPop=g.clock+.065
    }
    break;
   }
   case 'defeat':this.spray(x,y,'#c9f4ff',68,320);this.shake=6;this.ring(x,y,'white',148);break;
   case 'save':this.shout('세이브!','#baf6ff',.61);this.spray(x,y,'#92efff',35,230);break;
   case 'catch':this.spray(x,y,'#ffde39',18);this.text(e.label,clamp(x,76,W-76),y-24,'#ffec74',19);break;
   case 'lost':this.flash=.38;this.shake=5;this.shout(g.rush?'−3초':g.lives>0?'하트 −1':'마지막 하트!', '#ff8d90',.82);break;
   case 'fever':this.shout('FEVER!','#ffe832',1.05);this.ring(W/2,g.py*.55,'#ffb72e',240);break;
   case 'clear':
    this.shout((g.stage%3===0&&!g.rush?'보스 격파!':'스테이지 클리어!'),'#ffdf5b',1.28);
    this.text('+'+e.bonus,W/2,this.H*.56+46,'#fff',26,1.23);
    for(let i=0;i<6;i++)this.spray(50+rand()*(W-100),this.H*(.18+rand()*.35),paint[i],25,230);
    break;
  }
 }
 board(c){
  const g=this.g,t=g.clock;
  for(const b of g.boxes){
   const k=b.flash>0?1+Math.sin(b.flash*22)*.15:1;
   const y=b.y+1.65*Math.sin(t*2.4+b.base*.022+b.row);
   const bomb=b.c===5,w=b.w*k*(bomb?.95:1),h=b.h*k;
   if(bomb){
    const heat=.56+.44*Math.sin(t*6);
    disc(c,b.x,y,w*.55,'rgba(255,161,30,'+(.25*heat)+')');
    img(c,'bomb',b.x,y-2,Math.min(w,h+5),h+5);
    twinkle(c,b.x+Math.min(w,h+5)*.26,y-h*.42,5+heat*9,'#fff5ad');
   }else{
    img(c,names[b.c],b.x,y,w,h);
    if(b.hp>1){
     round(c,b.x-w/2-1,y-h/2,w+2,h+1,7,'#97eaff68');c.strokeStyle='#bef8ff';c.lineWidth=2;c.stroke();
     c.beginPath();c.moveTo(b.x-5,y+h*.4);c.lineTo(b.x+16,y-h*.4);c.strokeStyle='#eaffff8a';c.lineWidth=4;c.stroke();
    }
   }
  }
  if(g.boss){
   const b=g.boss;
   c.save();c.translate(b.x,b.y);c.rotate(Math.sin(t*4)*.09);
   let s=1+Math.sin(b.flash*21)*.19;c.scale(s,s);
   img(c,'boss',0,0,111,117);c.restore();
   round(c,b.x-54,b.y-71,108,10,6,'#210f40');
   round(c,b.x-52,b.y-69,104*b.hp/b.total,6,4,'#ff4163')
  }
 }
 items(c){
  for(const i of this.g.items){
   const {x,y,kind}=i;
   const col=kind==='star'?'#ffd62c':kind==='heart'?'#ff638a':kind==='wide'?'#72ffad':'#8adaff';
   const a=Math.sin(i.t*9)*1.5;
   disc(c,x,y,20+a,col+'4a');disc(c,x,y,16,'#193c88cc');c.lineWidth=1.5;c.strokeStyle=col;c.stroke();
   if(kind==='wide')img(c,'sled-'+this.g.skin,x,y,34,13);
   else if(kind==='shield')label(c,'◆',x,y+1,22,'#86edff');
   else img(c,kind,x,y,27,26);
   twinkle(c,x-11,y-11,4+a,'#fff');
  }
 }
 projectile(c,b){
  const hot=this.g.fire>0||b.pierce>0;

  for(let j=0;j<b.trail.length;j++){
   c.globalAlpha=(j+1)*.055;disc(c,b.trail[j][0],b.trail[j][1],(j+1)*.88,hot?'#ffae25':'#7feaff')
  }
  c.globalAlpha=1;const size=hot?52:46;
  c.drawImage(hot?hotball:iceball,b.x-size/2,b.y-size/2,size,size);
 }
 guide(c){
  const g=this.g,manual=g.manualAngle!==null,angles=g.launchAngles();
  const y0=g.launchY;
  c.save();
  for(const [index,a] of angles.entries()){
   const primary=index===0,dx=Math.sin(a),dy=-Math.cos(a);
   const length=manual?(primary?g.H*1.5:126):g.phase==='ready'?Math.min(116,g.H*.14):94;
   const color=primary?'#ffed83':'#81f6ff';
   // Stop at the first present, allowing a single bank off either side.
   for(let d=19+(reduce?0:(g.clock*30)%13);d<length;d+=13){
    let x=g.px+d*dx,y=y0+d*dy;
    if(x<R)x=2*R-x;
    else if(x>W-R)x=2*(W-R)-x;
    if(y<R||x<R||x>W-R)break;
    if(g.boss&&Math.hypot(x-g.boss.x,y-g.boss.y)<g.boss.r+R)break;
    if(g.boxes.some(b=>Math.abs(x-b.x)<b.w/2+R&&Math.abs(y-b.y)<b.h/2+R))break;
    const r=primary?3.3:2.3;
    disc(c,x,y,r+2,'#0d418590');disc(c,x,y,r,primary&&d<110?'#fff':color)
   }
  }
  if(manual){
   const a=angles[0],degrees=Math.round(a*180/Math.PI);
   const x=clamp(g.px+(a>0?-58:58),35,W-35);
   round(c,x-30,y0-52,60,30,15,'#08215acc');
   label(c,(degrees>0?'+':'')+degrees+'°',x,y0-36,18,'#ffef8d');
  }
  c.restore()
 }
 player(c){
  const g=this.g;
  if(g.shield){
   const y=g.py+46;
   c.lineWidth=5;c.strokeStyle='#4cb3ff88';c.beginPath();c.moveTo(5,y);c.lineTo(W-5,y);c.stroke();
   c.lineWidth=2;c.strokeStyle='#a2f5ff';c.stroke();
   for(let i=0;i<9;i++)twinkle(c,24+i*48,y,4+Math.sin(g.clock*4+i)*3,'#dcffff')
  }
  const squash=Math.sin(g.kick/.16*Math.PI);
  c.save();c.translate(g.px,g.py+squash*4);c.scale(1+squash*.06,1-squash*.17);
  if(g.fire>0||g.wide>0){
   round(c,-g.pw*.525,-1,g.pw*1.05,21,10,g.fire>0?'#ffb91d75':'#49ffe575')
  }
  img(c,'sled-'+g.skin,0,14,g.pw,28);c.restore();
  if(g.shield>1)label(c,'×'+g.shield,23,g.py+46,15);
  const petX=g.px-g.pw*.27+Math.sin(g.clock*2.3)*5,petY=g.py+40+Math.sin(g.clock*4)*1.8;
  let size=35;
  if(g.petFlash>0||g.energy>=100||g.collect>0){
   size+=5+Math.sin(g.clock*9)*2;
   disc(c,petX,petY,22,'#8ffadd82');
   twinkle(c,petX+22,petY-8,7,'#fff689');twinkle(c,petX-19,petY-12,6,'#bafff3');
  }
  img(c,'pet-'+g.pet.id,petX,petY,size,size);
  if(g.canAim){
   this.guide(c);
   this.projectile(c,{x:g.px,y:g.launchY,pierce:0,trail:[]})
  }
  for(const b of g.balls)this.projectile(c,b);
 }
 effects(c,dt){
  for(let i=this.beams.length-1;i>=0;i--){
   const b=this.beams[i];b.t+=dt;
   if(b.t>.34){this.beams.splice(i,1);continue}
   c.save();c.globalAlpha=1-b.t/.34;c.lineCap='round';c.lineWidth=8;c.strokeStyle=b.color;
   c.beginPath();c.moveTo(b.px,this.g.py+5);c.lineTo(b.x,b.y);c.stroke();c.lineWidth=3;c.strokeStyle='white';c.stroke();c.restore()
  }
  for(let j=this.rings.length-1;j>=0;j--){
   const p=this.rings[j];p.t+=dt;let a=p.t/p.life;
   if(a>=1){this.rings.splice(j,1);continue}
   c.beginPath();c.arc(p.x,p.y,p.max*(1-(1-a)**3),0,TAU);c.strokeStyle=p.color;c.lineWidth=4*(1-a);c.globalAlpha=1-a;c.stroke()
  }
  for(let j=this.particles.length-1;j>=0;j--){
   const p=this.particles[j];p.t+=dt;
   if(p.t>=p.life){this.particles.splice(j,1);continue}
   p.x+=p.dx*dt;p.y+=p.dy*dt;p.dy+=dt*400;p.angle+=8*dt;
   const f=1-p.t/p.life;c.globalAlpha=Math.min(f*3,1);
   if(p.type===0)twinkle(c,p.x,p.y,p.r*f*2.3,p.color);
   else if(p.type===1)disc(c,p.x,p.y,p.r*f,p.color);
   else{c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.fillStyle=p.color;c.fillRect(-p.r*.5,-p.r,p.r,p.r*1.65);c.restore()}
  }
  c.globalAlpha=1;
  const g=this.g;
  if(g.combo>=3 && g.phase==='live' && !this.notice){
   const s=Math.sin(this.comboPulse/.23*Math.PI);
   c.globalAlpha=clamp(g.chain*3,0,.98);
   label(c,g.combo+' COMBO',W/2,this.H*.594,24+4*s,g.combo>=10?'#ffcf35':'#fff3af')
  }
  for(let j=this.labels.length-1;j>=0;j--){
   const p=this.labels[j];p.t+=dt;
   const a=p.t/p.life;
   if(a>=1){this.labels.splice(j,1);continue}
   c.globalAlpha=Math.min(1,(1-a)*3);
   label(c,p.msg,p.x,p.y-39*a,p.sz*(1+Math.sin(Math.min(1,a*3)*Math.PI)*.18),p.color);
  }
  const n=this.notice;
  if(n){
   n.t+=dt;
   let f=n.t/n.life;
   if(f>=1)this.notice=null;
   else{
    c.globalAlpha=Math.min(1,5*(1-f));let size=n.msg==='FEVER!'?52:32;
    label(c,n.msg,W/2,this.H*.5,size*(1+.17*Math.sin(Math.min(1,f*4)*Math.PI)),n.color,'#102561',900)
   }
  }
  c.globalAlpha=1
 }
 draw(dt){
  const c=this.c,g=this.g,H=this.H;
  c.clearRect(0,0,W,H);c.save();
  this.shake=Math.max(0,this.shake-dt*26);
  this.flash=Math.max(0,this.flash-dt);
  this.comboPulse=Math.max(0,this.comboPulse-dt);
  if(!reduce&&this.shake>0)c.translate((rand()*2-1)*this.shake,(rand()*2-1)*this.shake);
  if(this.flash>0){c.globalAlpha=this.flash*.68;c.fillStyle='#ff1734';c.fillRect(0,0,W,H);c.globalAlpha=1}
  if(g.fire>0){
   c.fillStyle=this.fireGlow;c.fillRect(0,0,W,H)
  }

  if(g.phase!=='clear')this.board(c);
  this.items(c);this.effects(c,dt);this.player(c);c.restore()
 }
}

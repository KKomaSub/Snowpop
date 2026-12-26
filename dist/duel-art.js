import {
 WIDTH as W, HEIGHT as H, PADDLE_Y as PY, PADDLE_W as PW,
 BOSS_Y as BY, BOSS_R as BR, BALL_R as R, BOX_W, BOX_H, MAX_HP,
 VOLLEY_DELAY, DROP_RADIUS, PERFECT_RADIUS, giftSpots
} from './duel-engine.js?v=duel3';

const TAU=2*Math.PI;
const gifts=['berry','pine','sky','plum','honey','bomb'];
const colors=['#ff698a','#5effbd','#55dfff','#dc8aff','#ffdb4d','#ff9047'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const images=new Map(),tiles=new Map();
// Only the vertical axis changes. The touch direction and artwork stay upright.
const screenY=(y,boss)=>boss?H-y:y;
function bitmap(width,height){
 const tile=document.createElement('canvas');
 tile.width=width;tile.height=height;return tile
}
function tile(key,w,h,paint){
 const img=bitmap(w*2,h*2),c=img.getContext('2d');
 c.scale(2,2);c.translate(w/2,h/2);c.lineCap='round';c.lineJoin='round';
 paint(c);tiles.set(key,img);return img
}
function sprite(c,file,x,y,w,h=w){
 let img=images.get(file);
 if(!img){
  img=new Image();img.src='art/'+file;
  images.set(file,img)
 }
 if(img.naturalWidth===0)return;
 // Rasterize the sled's SVG once, instead of re-evaluating it on each bounce.
 if(img.naturalWidth&&file.endsWith('.svg')){
  const sled=bitmap(2*w,Math.ceil(2*h));
  sled.getContext('2d').drawImage(img,0,0,sled.width,sled.height);
  images.set(file,sled);img=sled
 }
 c.drawImage(img,x-w/2,y-h/2,w,h)
}
function circle(c,x,y,r,fill){
 c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill()
}
function stroke(c,color,width){
 c.lineWidth=width;c.strokeStyle=color;c.stroke()
}
function line(c,x,y,u,v,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(c,color,width)
}
function gradient(c,x,y,r,color){
 const light=c.createRadialGradient(x,y,0,x,y,r);
 light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+'00');
 c.fillStyle=light;c.fillRect(x-r,y-r,2*r,2*r)
}
function glow(c,x,y,r,color){
 const img=tiles.get(color)||tile(color,64,64,ctx=>gradient(ctx,0,0,32,color));
 c.drawImage(img,x-r,y-r,r*2,r*2)
}
function sparkle(c,x,y,r,color){
 c.beginPath();c.moveTo(x,y-r);
 for(const sign of [-1,1]){
  c.quadraticCurveTo(x+sign*r*.1,y+sign*r*.1,x+sign*r*.8,y);
  c.quadraticCurveTo(x+sign*r*.1,y-sign*r*.1,x,y-sign*r)
 }
 c.fillStyle=color;c.fill()
}
function label(c,str,x,y,size,fill){
 c.font='900 '+size+'px Pop, "Noto Sans KR", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 c.lineWidth=4;c.strokeStyle='#0a1651';c.strokeText(str,x,y+1);
 c.fillStyle=fill;c.fillText(str,x,y)
}

// Rink markings stay behind the ball. Only the ice rails mark actual side walls.
function rink(c){
 const blue=c.createLinearGradient(0,0,0,H);
 blue.addColorStop(0,'#482083bd');blue.addColorStop(.32,'#1839889e');
 blue.addColorStop(.65,'#17469277');blue.addColorStop(1,'#052768b0');
 c.fillStyle=blue;c.fillRect(0,0,W,H);
 c.save();c.translate(W/2,H*.52);
 const ink='#b9e7ff29';
 for(const side of [-1,1])line(c,side*61,0,side*W/2,0,ink,1.5);
 for(const radius of [56,61]){
  c.beginPath();c.arc(0,0,radius,0,TAU);stroke(c,ink,1.5)
 }
 for(let i=0;i<6;i++){
  c.rotate(TAU/6);c.beginPath();c.moveTo(0,0);c.lineTo(0,-40);
  c.moveTo(-9,-31);c.lineTo(0,-22);c.lineTo(9,-31);
  stroke(c,ink,3.5)
 }
 c.restore();
 for(const x of [0,W]){
  line(c,x,0,x,H,'#59b8ff30',10);
  line(c,x,0,x,H,'#bdefff9c',3)
 }
 // Warm lights at the corners leave the boss's flight path clear.
 for(const side of [-1,1]){
  c.save();c.translate(side===1?0:W,0);c.scale(side,1);
  c.beginPath();c.moveTo(-8,1);c.quadraticCurveTo(48,29,106,-3);stroke(c,'#101d5a',3);
  for(let i=0;i<5;i++){
   const x=i*19+9,y=11+6*Math.sin(i*.85);
   const col=['#ff637b','#fff59b','#4fffb9','#ffc644','#9aeaff'][i];
   gradient(c,x,y,14,col+'86');circle(c,x,y,3.6,col);circle(c,x-1,y-1,1.5,'#fff')
  }
  c.restore()
 }
}
function me(c,x){
 const badge=tiles.get('me')||tile('me',44,38,ctx=>{
  line(ctx,-5,0,5,0,'#21205a',29);
  line(ctx,-5,0,5,0,'#ffdf57',25);
  ctx.beginPath();ctx.moveTo(-7,-11);ctx.lineTo(0,-18);ctx.lineTo(7,-11);
  ctx.fillStyle='#ffdf57';ctx.fill();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#482563';
  ctx.font='800 17px Pop, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  ctx.fillText('나',0,1)
 });
 c.drawImage(badge,x-22,H-41,44,38)
}
function preview(c,s){
 if(s.giftCD||s.winner)return;
 const spots=giftSpots(s);
 if(!spots.length)return;
 const outline=tiles.get('preview')||tile('preview',60,56,ctx=>{
  ctx.fillStyle='#87d9ff24';ctx.fillRect(-BOX_W/2,-BOX_H/2,BOX_W,BOX_H);
  ctx.setLineDash([5,5]);ctx.strokeStyle='#d4fff2bb';ctx.lineWidth=2;
  ctx.strokeRect(-BOX_W/2,-BOX_H/2,BOX_W,BOX_H)
 });
 for(const {x,y,c:color} of spots){
  c.drawImage(outline,x-30,H-y-28,60,56);
  c.globalAlpha=.5;sprite(c,gifts[color]+'.webp',x,H-y,BOX_W*.72,BOX_H*.72);c.globalAlpha=1
 }
}
function arrows(c,x,y,span,t){
 const d=span+10+Math.sin(t*4)*2;
 for(const sign of [-1,1]){
  const left=x+sign*d;
  c.beginPath();c.moveTo(left,y-6);c.lineTo(left+sign*6,y);c.lineTo(left,y+6);
  stroke(c,'#081954',6);stroke(c,'#ffe88d',3)
 }
}
function orb(c,x,y,power){
 const key=power?'star':'snow',r=R*3;
 const img=tiles.get(key)||tile(key,2*r,2*r,ctx=>{
  const col=power?'#ffaf18':'#6edfff';
  gradient(ctx,0,0,r,col+'dc');
  const g=ctx.createRadialGradient(-R*.35,-R*.45,1,0,0,R);
  g.addColorStop(0,'white');g.addColorStop(.56,power?'#fffabb':'#e6fcff');g.addColorStop(1,col);
  circle(ctx,0,0,R,g);stroke(ctx,'white',1.4);
  sparkle(ctx,-R*.42,-R*.42,R*.49,'white')
 });
 c.drawImage(img,x-r,y-r,2*r,2*r)
}
// The red strip ends just past the sled. The bracket shows the unsafe range
// of sled *centres*, not how much space the falling package takes up.
function lanes(c,s,t,boss){
 const r=DROP_RADIUS;
 const strip=tiles.get('strip')||tile('strip',r*2+6,246,ctx=>{
  const red=ctx.createLinearGradient(0,-123,0,123);
  red.addColorStop(0,'#ff324800');red.addColorStop(.85,'#ff233d87');red.addColorStop(1,'#ff233d46');
  ctx.fillStyle=red;ctx.fillRect(-r,-123,2*r,246);
  ctx.setLineDash([5,8]);
  for(const side of [-1,1])line(ctx,side*r,-96,side*r,97,'#ffa69bd6',2);
  ctx.setLineDash([]);
  line(ctx,-r,118,r,118,'#ffecae',3);
  for(const side of [-1,1])line(ctx,side*r,108,side*r,118,'#ffecae',3);
  for(const y of [22,37]){
   ctx.beginPath();ctx.moveTo(-10,y);ctx.lineTo(0,y+7);ctx.lineTo(10,y);
   stroke(ctx,'#9e163a',6);stroke(ctx,'#ffe9a7',3)
  }
 });
 c.save();
 if(boss){c.translate(0,H);c.scale(1,-1)}
 c.setLineDash([6,10]);c.lineDashOffset=-t*85;
 for(const {x,y} of s.volley.drops){
  if(y<PY-98)line(c,x,y+25,x,PY-75,'#ffabb5b5',2.5);
  c.drawImage(strip,x-r-3,PY-207,2*r+6,246)
 }
 c.restore()
}
function incoming(c,volley,boss){
 // Transform only positions so the bombs and warning glyphs are upright on both phones.
 const shell=tiles.get('shell')||tile('shell',68,68,ctx=>{
  gradient(ctx,0,0,34,'#ff1f38df');
  circle(ctx,0,0,24,'#be0e32');stroke(ctx,'#fff1c4',3);stroke(ctx,'#ff5849',1);
  circle(ctx,-16,-17,10,'#ec224c');stroke(ctx,'#ffedac',2);
  line(ctx,-16,-22,-16,-17,'white',3);
  circle(ctx,-16,-12,1.6,'white')
 });
 for(const drop of volley.drops){
  const x=drop.x,y=screenY(drop.y,boss);
  if(volley.wait>0){
   const p=clamp(1-volley.wait/VOLLEY_DELAY,0,1);
   c.beginPath();c.arc(x,y,28,-TAU/4,TAU*(p-.25));stroke(c,'#ffdd68',3)
  }else{
   const d=boss?1:-1;
   for(const dx of [-10,0,10])line(c,x+dx,y+d*18,x+dx,y+d*(dx?34:42),'#ff8a4ac0',5)
  }
  c.drawImage(shell,x-34,y-34,68,68);
  sprite(c,'bomb.webp',x,y-2,37,39)
 }
}
function chargedRails(c,t){
 const rail=tiles.get('charge')||tile('charge',20,4,ctx=>{
  const g=ctx.createLinearGradient(-10,0,10,0);
  g.addColorStop(0,'#ffda77');g.addColorStop(.18,'#ff952578');g.addColorStop(1,'#ffac4e00');
  ctx.fillStyle=g;ctx.fillRect(-10,-2,20,4)
 });
 c.save();
 for(let i=0;i<2;i++){
  c.drawImage(rail,0,0,20,H);
  for(let j=0;j<4;j++)sparkle(c,5,H-((t*116+j*H/4)%H),6,'#ffefa1');
  c.translate(W,0);c.scale(-1,1)
 }
 c.restore()
}

export class DuelArt{
 constructor(canvas){
  this.canvas=canvas;this.c=canvas.getContext('2d');
  // An independent layer lets the compositor keep the rink between frames.
  const wrap=document.createElement('div');
  wrap.style.cssText='position:relative;width:100%';
  this.ice=bitmap(1,1);this.ice.setAttribute('aria-hidden','true');
  this.ice.style.cssText='position:absolute;inset:0;width:100%;height:100%;border-radius:17px;pointer-events:none';
  canvas.style.position='relative';canvas.before(wrap);wrap.append(this.ice,canvas);
  this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.mobile=matchMedia('(pointer: coarse)').matches;
  this.light=navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4;
  this.slow=0;
  this.particles=[];this.labels=[];this.rings=[];this.trail=[];
  this.pops=[];this.links=[];
  this.bossHit=this.kick=this.flash=0;
  this.resize()
 }
 resize(){
  const el=this.canvas,scale=this.light?1.25:this.mobile?1.5:2;
  const w=Math.round(Math.min(W*scale,(el.clientWidth||W)*Math.min(scale,window.devicePixelRatio||1)));
  if(this.ice.width===w)return;
  const h=Math.round(w*H/W);
  el.width=this.ice.width=w;el.height=this.ice.height=h;
  this.c.setTransform(w/W,0,0,h/H,0,0);
  const ice=this.ice.getContext('2d');
  ice.setTransform(w/W,0,0,h/H,0,0);ice.lineJoin=ice.lineCap='round';rink(ice)
 }
 effect({type,x,y,c}){
  const burst=(color,n,r)=>{
   if(r&&this.rings.length<16)this.rings.push({x,y,r,color,age:0});
   const count=Math.ceil(n*(this.reduce?.18:this.light?.4:this.mobile?.6:1));
   for(let i=0;i<count&&this.particles.length<(this.light?28:this.mobile?40:80);i++){
    const a=TAU*Math.random(),v=(70+Math.random()*155)*(r>44?1:.62);
    this.particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-45,
     size:2+5*Math.random(),age:0,life:.23+.33*Math.random(),color:i%3?color:'#fff',star:i%4===0})
   }
  };
  const text=(msg,yPos,color)=>{
   if(this.labels.length>=4)this.labels.shift();
   this.labels.push({type,msg,x:clamp(x,65,W-65),y:yPos,color,age:0})
  };
  switch(type){
   case 'place':burst('#9affda',4,27);break;
   case 'cast':burst('#ff727e',8,28);break;
   case 'strike':burst('#ff645d',16,DROP_RADIUS);break;
   case 'defuse':burst('#67fff1',12,36);text('요격!',y,'#8bffda');break;
   case 'hit':
    this.bossHit=.22;burst('#ffcc54',24,60);text('HIT!',BY+BR+28,'#ffde61');break;
   case 'bounce':this.kick=.15;burst('#81efff',10,27);break;
   case 'perfect':
    this.kick=.15;burst('#ffe058',22,55);text('PERFECT!',PY-55,'#ffe864');break;
   case 'gift':
    this.pops.push({x,y});
    burst(colors[c]||'#7cfbce',c===5?15:9,c===5?62:31);
    break;
   case 'burst':
    this.linkChain(c);
    burst('#ffe375',12,67);
    // Keep just one chain label on a busy field.
    this.labels=this.labels.filter(label=>label.type!=='burst');
    text(c+' 연쇄!',y,'#ffed7a');break;
   case 'lost':this.flash=.3;burst('#ff768e',14,45);text('하트 −1',PY-78,'#ff92a8');break;
   case 'wall':burst('#bdedff',4,0);break;
   case 'skill':burst('#ffee65',20,64);text('연쇄 폭발',PY-107,'#ffed8a');break;
   case 'serve':this.trail.length=0;burst('#a4f6ff',8,0);break;
  }
 }
 linkChain(count){
  // The matching gift events precede this burst in the same server frame.
  // Join each pop to its closest earlier neighbour instead of crossing the board.
  const pops=this.pops,start=Math.max(0,pops.length-count);
  for(let i=start+1;i<pops.length&&this.links.length<14;i++){
   const end=pops[i];
   let best=Infinity,from;
   for(let j=start;j<i;j++){
    const p=pops[j],d=(end.x-p.x)**2+(end.y-p.y)**2;
    if(d<best){best=d;from=p}
   }
   this.links.push({from,end,age:0})
  }
  this.pops.length=0
 }
 actors(c,s,boss,t){
  const bx=s.bx,px=s.px;
  const by=screenY(BY,boss),py=screenY(PY,boss),side=boss?-1:1;
  const hit=this.reduce?0:Math.sin(this.bossHit/.22*Math.PI);
  const k=this.reduce?0:Math.sin(this.kick/.15*Math.PI);
  glow(c,bx,by,BR*1.94,this.bossHit?'#fff489dc':s.volley?'#ff426bde':'#aa6aff99');
  c.save();c.translate(bx,by-3+Math.sin(t*3)*1.8);
  c.rotate(this.reduce?0:Math.sin(t*3.5)*.05+clamp((s.bv||0)/2000,-.12,.12));
  c.scale(1+.1*hit,1-.09*hit);
  sprite(c,'boss.webp',0,0,BR*2.51);c.restore();
  if(!boss){
   const barY=by-BR*1.32-7;
   line(c,bx-40,barY,bx+40,barY,'#091e62',9);
   if(s.hp>0)line(c,bx-39,barY,bx-39+78*s.hp/MAX_HP,barY,'#ff5171',5)
  }
  if(s.boost>0)glow(c,px,py+side*14,85,'#ffb71dba');
  c.save();c.translate(px,py+side*k*4);c.scale(1+k*.04,1-k*.18);
  sprite(c,(s.skin||'sled')+'.svg',0,side*PW/8,PW,PW/4);
  line(c,-PERFECT_RADIUS,0,PERFECT_RADIUS,0,'#fff1a5',3);
  if(s.volley){
   const danger=s.volley.drops.some(d=>Math.abs(d.x-px)<=DROP_RADIUS);
   circle(c,0,0,7,danger?'#ff2447':'#13dcac');stroke(c,'#fff',2)
  }
  c.restore();
  sprite(c,'pet-'+(s.pet||'bunny')+'.webp',px-PW*.34,py+side*48+Math.sin(t*4)*2,36);
  const local=boss?bx:px;
  arrows(c,local,boss?by:py+10,boss?BR:PW/2,t);
  me(c,local)
 }
 serve(c,s,t,boss){
  const x=s.px,y=PY-R,dx=Math.sin(s.angle),dy=-Math.cos(s.angle);
  // Trace the initial line only. The boss can still dodge after launch.
  for(let d=20+(t*37)%15;d<(s.boost>0?156:520);d+=15){
   let u=x+dx*d,v=y+dy*d;
   if(u<R)u=2*R-u;
   else if(u>W-R)u=2*(W-R)-u;
   if(u<R||u>W-R||v<R||Math.hypot(u-s.bx,v-BY)<BR+R)break;
   if(!s.boost&&s.boxes.some(b=>Math.abs(u-b.x)<BOX_W/2+R&&Math.abs(v-b.y)<BOX_H/2+R))break;
   const cy=screenY(v,boss);
   circle(c,u,cy,4.4,'#0e2556aa');circle(c,u,cy,3,d<125?'#fff':'#ffe573')
  }
  if(s.t>0){
   const cx=clamp(x+(dx>0?-46:46),24,W-24),cy=screenY(y-47,boss);
   const seconds=Math.ceil(s.serve),remaining=1+s.serve-seconds;
   circle(c,cx,cy,18,'#0c2367e6');stroke(c,'#6489c5',2);
   c.beginPath();c.arc(cx,cy,18,-Math.PI/2,TAU*remaining-Math.PI/2);stroke(c,'#ffdc5c',3);
   label(c,seconds,cx,cy+1,19,'#fff391')
  }
 }
 ball(c,s,dt,boss){
  const x=s.ball.x,y=screenY(s.ball.y,boss),power=s.boost>0||s.perfect;
  const life=this.reduce?.045:s.boost>0?.155:.105;
  for(const p of this.trail){
   p.age+=dt;
   const a=Math.max(0,1-p.age/life);
   c.globalAlpha=a*.75;circle(c,p.x,p.y,R*a,s.boost>0?'#ff8822':power?'#ffd946':'#82eeff')
  }
  c.globalAlpha=1;
  while(this.trail.length&&(this.trail[0].age>=life||this.trail.length>=15))this.trail.shift();
  this.trail.push({x,y,age:0});
  orb(c,x,y,power);
  if(s.boost>0){
   const a=this.reduce?0:s.t*8,dx=16*Math.cos(a),dy=16*Math.sin(a);
   circle(c,x,y,R+3,'#ffd43c0d');stroke(c,'#ffe26d',2);
   sparkle(c,x+dx,y+dy,8,'#fff7bf');sparkle(c,x-dx,y-dy,6,'#fff7bf')
  }
 }
 particlesAndText(c,dt,boss){
  this.pops.length=0;
  for(let i=this.links.length-1;i>=0;i--){
   const p=this.links[i],f=(p.age+=dt)/.27;
   if(f>=1){this.links.splice(i,1);continue}
   const x=p.from.x,y=screenY(p.from.y,boss),u=p.end.x,v=screenY(p.end.y,boss);
   c.globalAlpha=1-f;
   line(c,x,y,u,v,'#ff871f',7);line(c,x,y,u,v,'#fff9ae',3);
   sparkle(c,u,v,11*(1-f),'white')
  }
  for(let i=this.rings.length-1;i>=0;i--){
   const p=this.rings[i],f=(p.age+=dt)/.3;
   if(f>=1){this.rings.splice(i,1);continue}
   c.globalAlpha=1-f;
   c.beginPath();c.arc(p.x,screenY(p.y,boss),p.r*(1-(1-f)**3),0,TAU);stroke(c,p.color,4*(1-f))
  }
  for(let i=this.particles.length-1;i>=0;i--){
   const p=this.particles[i],f=1-(p.age+=dt)/p.life;
   if(f<=0){this.particles.splice(i,1);continue}
   p.x+=p.vx*dt;p.vy+=dt*390;p.y+=p.vy*dt;c.globalAlpha=Math.min(1,f*3);
   const y=screenY(p.y,boss);
   if(p.star)sparkle(c,p.x,y,p.size*f*2,p.color);
   else circle(c,p.x,y,p.size*f*.65,p.color)
  }
  for(let i=this.labels.length-1;i>=0;i--){
   const p=this.labels[i],f=(p.age+=dt)/.67;
   if(f>=1){this.labels.splice(i,1);continue}
   c.globalAlpha=Math.min(1,(1-f)*4);
   label(c,p.msg,p.x,screenY(p.y,boss)-(this.reduce?0:28*f),22,p.color)
  }
  c.globalAlpha=1
 }
 draw(s,role,dt=0){
  // Lower the budget once on sustained slow frames, ignoring isolated hitches.
  if(!this.light&&s.t>0){
   this.slow=Math.max(0,this.slow+(dt>.029?1:-1));
   if(this.slow>=30){this.light=true;this.resize()}
  }
  const c=this.c,t=this.reduce?0:s.t,boss=role==='boss';
  c.clearRect(0,0,W,H);
  c.save();c.lineCap='round';c.lineJoin='round';
  if(this.flash&&!this.reduce){
   c.globalAlpha=this.flash*.68;c.fillStyle='#ff335f';c.fillRect(0,0,W,H);c.globalAlpha=1
  }
  if(s.boost>0)chargedRails(c,t);
  if(s.volley)lanes(c,s,t,boss);
  if(boss)preview(c,s);
  for(const b of s.boxes){
   const y=screenY(b.y,boss)+Math.sin(t*2+b.x)*1.2;
   if(b.c===5)glow(c,b.x,y,37,'#ffb61ba8');
   sprite(c,gifts[b.c]+'.webp',b.x,y,BOX_W,BOX_H);
   if(b.c===5)sparkle(c,b.x+10,y-BOX_H*.44,9+Math.sin(t*8)*3,'#fff586')
  }
  if(s.volley)incoming(c,s.volley,boss);
  const preparing=!s.ball&&s.serve>0&&!s.winner;
  if(preparing)this.serve(c,s,t,boss);
  this.actors(c,s,boss,t);
  this.particlesAndText(c,dt,boss);
  if(s.ball)this.ball(c,s,dt,boss);
  else{
   this.trail.length=0;
   if(preparing)orb(c,s.px,screenY(PY-R,boss),s.boost>0)
  }
  for(const key of ['bossHit','kick','flash'])this[key]=Math.max(0,this[key]-dt);
  c.restore()
 }
}

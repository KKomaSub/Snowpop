// Short, non-interactive effects. The card, result and rematch controls are real DOM.
const TAU=Math.PI*2;
const colors=['#fff594','#ffcd42','#ff7698','#8efff0','#ebc0ff','#fff'];
const ice=['#8fedff','#c7dfff','#8aaeff','#fff'];
const range=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.floor(Math.random()*a.length)];

export function finaleTitle(outcome){
 const win=outcome==='win',loss=outcome==='loss';
 const art=loss?'<img src="art/heart.webp" class="leftHalf" alt=""><img src="art/heart.webp" class="rightHalf" alt="">':
  '<img src="art/'+(win?'cup':'star')+'.webp" alt="">';
 return '<span class="dCrest" aria-hidden="true"><i></i><i></i><span class="dMedal">'+art+'</span><i></i><i></i></span>'+
  '<span class="dVerdict">'+(win?'승리!':loss?'패배':'무승부')+'</span>'
}

function sparkle(ctx,r){
 ctx.beginPath();
 for(let i=0;i<8;i++){
  const a=i*TAU/8,d=i%2?r*.24:r;
  ctx.lineTo(Math.cos(a)*d,Math.sin(a)*d*1.22)
 }
 ctx.closePath();ctx.fill()
}

function flake(ctx,r){
 ctx.lineWidth=1.4;ctx.beginPath();
 for(let j=0;j<6;j++){
  ctx.rotate(TAU/6);
  ctx.moveTo(0,0);ctx.lineTo(r,0);
  ctx.moveTo(r*.67,0);ctx.lineTo(r*.81,r*.22);
  ctx.moveTo(r*.67,0);ctx.lineTo(r*.81,-r*.22)
 }
 ctx.stroke()
}

export function celebrate(root,outcome){
 const panel=root.querySelector('.d-result');
 panel.classList.add('is-'+outcome);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const canvas=document.createElement('canvas');
 canvas.className='dFinale';canvas.setAttribute('aria-hidden','true');root.append(canvas);
 const ctx=canvas.getContext('2d');
 if(!ctx){canvas.remove();return}
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const scale=Math.min(1.6,devicePixelRatio||1,Math.sqrt(870000/(w*h)));
 canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);ctx.scale(scale,scale);
 const bounds=panel.querySelector('h2').getBoundingClientRect(),cx=w*.5,cy=bounds.top+bounds.height*.35;
 const win=outcome==='win',loss=outcome==='loss',compact=w<570;
 const span=Math.min(w*.34,188),particles=[],rings=[];
 function burst(x,y,start,size,n){
  rings.push({x,y,start,size});
  for(let i=0;i<n;i++){
   const a=i*TAU/n+range(-.11,.11),v=size*range(1.1,2.3);
   particles.push({kind:loss?'shard':i%3?'flare':'star',x,y,start,life:range(.52,.97),
    vx:Math.cos(a)*v,vy:Math.sin(a)*v-28,g:loss?310:94,r:range(2,6),
    color:pick(loss?ice:colors),spin:range(-6,6),angle:a})
  }
 }
 if(win){
  burst(cx,cy,.2,span*.85,compact?24:36);
  for(const side of [-1,1]){
   burst(cx+side*span,cy+5,side<0?.48:.70,span*.67,18);
   burst(cx+side*span*.8,cy-24,side<0?1.16:1.38,span*.47,12);
   for(let i=0;i<(compact?22:42);i++){
    particles.push({kind:'paper',x:cx+side*span*1.22,y:cy+h*.32,start:range(.15,.84),
     life:range(1.1,2.2),vx:-side*range(-.3,1.2)*span,vy:-range(.58,.97)*h,g:h*1.1,
     r:range(2.5,5),color:pick(colors),spin:range(-9,9),angle:range(0,TAU)})
   }
  }
 }else if(loss){
  burst(cx,cy,.34,span*.95,32);
  for(let i=0;i<(compact?48:74);i++){
   particles.push({kind:'flake',x:range(-40,w),y:range(-.35*h,.13*h),start:range(.12,1.34),
    life:range(1,2.1),vx:range(-18,42),vy:range(.18,.45)*h,g:18,r:range(3,10),
    color:pick(ice),spin:range(-2,2),angle:range(0,TAU)})
  }
 }else burst(cx,cy,.23,span*.82,24);
 const begin=performance.now();
 function draw(now){
  const elapsed=(now-begin)/1000;
  if(!canvas.isConnected)return;
  if(elapsed>3.5||canvas.clientWidth!==w||canvas.clientHeight!==h){canvas.remove();return}
  ctx.clearRect(0,0,w,h);
  for(const ring of rings){
   const t=(elapsed-ring.start)*1.75;if(t<0||t>=1)continue;
   ctx.globalAlpha=.72*(1-t)**2;ctx.lineWidth=4*(1-t);
   ctx.strokeStyle=loss?'#a8f5ff':'#ffe781';ctx.beginPath();
   ctx.arc(ring.x,ring.y,ring.size*(.24+1.1*t),0,TAU);ctx.stroke()
  }
  for(const p of particles){
   const t=elapsed-p.start,u=t/p.life;
   if(u<0||u>=1)continue;
   const snow=p.kind==='flake',paper=p.kind==='paper';
   const drift=snow?Math.sin(p.angle+4*t)*22:paper?Math.sin(p.angle+11*t)*10:0;
   const x=p.x+p.vx*t+drift,y=p.y+p.vy*t+.5*p.g*t*t;
   const alpha=(y>bounds.bottom&&Math.abs(x-cx)<span*.95)?.23:1;
   ctx.globalAlpha=alpha*Math.min(1,t*22,(1-u)*2.5)*(snow?.8:1);
   ctx.save();ctx.translate(x,y);ctx.rotate(p.angle+p.spin*t);
   ctx.fillStyle=ctx.strokeStyle=p.color;
   const r=p.r*(1-.45*u);
   if(snow)flake(ctx,r);
   else if(paper)ctx.fillRect(-r,-r*.6,r*2.6,r*1.5*Math.cos(13*t+p.angle));
   else if(p.kind==='star')sparkle(ctx,r*1.45);
   else if(p.kind==='shard'){
    ctx.beginPath();ctx.moveTo(0,-r*1.9);ctx.lineTo(-r,r);ctx.lineTo(r*.6,0);ctx.fill()
   }else ctx.fillRect(-r*.6,-1,r*1.9,2.5);
   ctx.restore()
  }
  requestAnimationFrame(draw)
 }
 requestAnimationFrame(draw)
}

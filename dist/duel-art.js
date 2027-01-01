import {Painter} from './paint.js?v=race4';
import {fmt} from './growth.js';
import {STAGES} from './duel-engine.js?v=race4';

const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
export function scoreCard(id,name){
 return '<div class="raceCard" id="'+id+'"><div><b>'+name+'</b><span class="raceHearts" role="img"></span></div>'+
  '<strong>0</strong><small></small></div>'
}

function card(container){
 const points=container.querySelector('strong'),hearts=container.querySelector('.raceHearts');
 const stage=container.querySelector('small');
 let lastScore=-1,lastLives=-1;
 return s=>{
  if(lastScore!==s.score){
   lastScore=s.score;text(points,fmt(s.score));
   points.setAttribute('aria-label',fmt(s.score)+'점')
  }
  if(lastLives!==s.lives){
   lastLives=s.lives;hearts.innerHTML='<img src="art/heart.webp" alt="">'.repeat(s.lives);
   hearts.setAttribute('aria-label','하트 '+s.lives+'개')
  }
  text(stage,s.done?'완주':s.stage+'/'+STAGES);
  container.classList.toggle('finished',s.done)
 }
}

// Share the solo renderer, particles and sprite cache. The second board only needs a HUD.
export class DuelArt extends Painter{
 constructor(root,game){
  const $=id=>root.querySelector('#'+id);
  super($('dField'),game);
  this.mine=card($('dMine'));this.other=card($('dOther'));
  this.timer=$('dTimer');this.fire=$('dFever');this.fill=$('dFill');this.pet=$('dPet');
  this.tip=$('dTip');this.status=$('dStatus');
  this.size=()=>this.resize(this.el.clientWidth,this.el.clientHeight);
  this.observer=new ResizeObserver(this.size);this.observer.observe(this.el);this.size()
 }
 hud(me,other,remaining){
  this.mine(me);this.other(other);
  const sec=Math.max(0,Math.ceil(remaining));
  text(this.timer,Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'));
  this.timer.classList.toggle('urgent',sec<=10)
 }
 render(dt,angle,waiting,watching){
  const g=this.g;
  this.fire.classList.toggle('active',g.fire>0);
  this.fill.style.transform='scaleX('+(g.fire>0?g.fire/g.duration:g.gauge/100)+')';
  text(this.pet,g.rest>0?Math.ceil(g.rest)+'초':Math.floor(g.energy)+'%');
  text(this.status,watching?'상대 관전 중':g.boss?'눈사람 보스':'STAGE '+g.stage);
  this.status.classList.toggle('watch',watching);
  this.tip.hidden=waiting||watching||!g.canAim||angle!==null;
  // The aim guide is just a preview. It cannot block the server's automatic serve.
  if(g.canAim&&!watching)g.manualAngle=angle;
  this.draw(dt);
  g.manualAngle=null
 }
 stop(){this.observer.disconnect()}
}

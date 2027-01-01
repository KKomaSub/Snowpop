import {Painter} from './paint.js?v=race5';
import {W} from './game.js';
import {fmt} from './growth.js';
import {STAGES} from './duel-engine.js?v=race5';

const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
export function scoreCard(id,name){
 return '<div class="raceCard" id="'+id+'"><div><b>'+name+'</b><span class="raceHearts" role="img"></span></div>'+
  '<div class="raceNumbers"><strong>0</strong><span></span></div><small></small></div>'
}

function card(container,boxes){
 const points=container.querySelector('strong'),hearts=container.querySelector('.raceHearts');
 const stage=container.querySelector('small'),score=container.querySelector('.raceNumbers span');
 score.hidden=!boxes;
 let lastScore=-1,lastBroken=-1,lastLives=-1;
 return s=>{
  if(boxes&&lastBroken!==s.broken){
   lastBroken=s.broken;text(points,fmt(s.broken)+'개');
   points.setAttribute('aria-label','상자 '+s.broken+'개')
  }
  if(lastScore!==s.score){
   lastScore=s.score;
   if(boxes)text(score,fmt(s.score)+'점');
   else{
    text(points,fmt(s.score));
    points.setAttribute('aria-label',fmt(s.score)+'점')
   }
  }
  if(lastLives!==s.lives){
   lastLives=s.lives;hearts.innerHTML='<img src="art/heart.webp" alt="">'.repeat(s.lives);
   hearts.setAttribute('aria-label','하트 '+s.lives+'개')
  }
  text(stage,s.done?'완주':s.stage+'/'+STAGES);
  stage.setAttribute('aria-label',s.done?'완주':s.stage+' 스테이지');
  container.classList.toggle('finished',s.done)
 }
}

// Share the solo renderer, particles and sprite cache. The second board only needs a HUD.
export class DuelArt extends Painter{
 constructor(root,game,mode){
  const $=id=>root.querySelector('#'+id);
  super($('dField'),game);
  this.boxes=mode==='boxes';
  this.mine=card($('dMine'),this.boxes);this.other=card($('dOther'),this.boxes);
  this.timer=$('dTimer');this.fire=$('dFever');this.fill=$('dFill');this.pet=$('dPet');
  this.tip=$('dTip');this.status=$('dStatus');
  this.size=()=>this.resize(this.el.clientWidth,this.el.clientHeight);
  this.observer=new ResizeObserver(this.size);this.observer.observe(this.el);this.size()
 }
 effect(type,e){
  if(this.boxes){
   if(type==='pop'||type==='burst'){
    this.pops=(this.pops||0)+1;
    e={...e,pts:0}
   }else if(type==='bossHit')e={...e,pts:0};
   else if(type==='clear')e={...e,bonus:fmt(e.bonus)+'점'}
  }
  super.effect(type,e)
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
  text(this.status,watching?'상대 관전 중':this.boxes?'상자전':'점수전');
  this.status.classList.toggle('watch',watching);
  this.tip.hidden=waiting||watching||!g.canAim||angle!==null;
  // The aim guide is just a preview. It cannot block the server's automatic serve.
  if(g.canAim&&!watching)g.manualAngle=angle;
  if(this.pops){
   this.text('+'+this.pops+'개',W/2,g.py*.765,'#fff3aa',this.pops>1?26:19,.59);
   this.pops=0
  }
  this.draw(dt);
  g.manualAngle=null
 }
 stop(){this.observer.disconnect()}
}

// Stream the menu as soon as the browser permits. Only one player owns the
// menu track, even when a play() promise settles after the user starts a game.
export function createAudio({enabled,track,refresh,menu=null}){
 let ctx,bgm,stream=!!menu,phase='idle',attempt=0,watchdog;
 const buffers={},last={},offsets={home:0,music:0},loading=new Set();
 const running=()=>ctx?.state==='running';
 const desired=()=>enabled()?track():null;
 const onMenu=()=>stream&&desired()==='home';
 function waiting(){
  if(!enabled()||!track())return false;
  if(onMenu())return phase==='blocked'||phase==='idle'||menu.paused;
  return !running()||(!bgm&&!loading.has(track()))
 }
 function stopMenu(){
  if(!menu)return;
  ++attempt;clearTimeout(watchdog);
  phase='idle';menu.autoplay=false;
  menu.pause()
 }
 function playing(){
  if(!onMenu()){stopMenu();return}
  if(menu.paused)return;
  clearTimeout(watchdog);
  phase='playing';refresh()
 }
 function blocked(){
  if(!onMenu())return;
  clearTimeout(watchdog);
  phase='blocked';
  sync()
 }
 function playMenu(){
  const id=++attempt;clearTimeout(watchdog);
  phase='starting';
  try{
   menu.loop=true;menu.autoplay=true;
   try{menu.volume=.42}catch{ /* Some mobile browsers use device volume only. */ }
   if(!menu.src)menu.src='fx/home.mp3';
   else if(menu.error)menu.load();
   // Call in this stack, including on gesture retries, before any async work.
   const result=menu.play();
   result?.then(()=>{if(id===attempt||!onMenu())playing()},()=>{
    if(id===attempt)blocked()
   });
   // A stalled native request may never settle. Avoid replacing a working
   // stream if the browser just delivered the playing event late.
   if(phase==='starting')watchdog=setTimeout(()=>{
    if(id!==attempt||phase!=='starting')return;
    if(!menu.paused&&menu.currentTime>0)playing();
    else blocked()
   },4500)
  }catch{blocked()}
 }
 if(menu){
  menu.addEventListener('playing',playing);
  menu.addEventListener('error',blocked);
  menu.addEventListener('pause',()=>{
   if(onMenu()&&menu.paused&&phase==='playing'){phase='idle';refresh()}
  })
 }
 function sync(){
  const name=desired();
  if(stream){
   if(name!=='home'){
    if(phase!=='idle'||!menu.paused)stopMenu()
   }else if(phase==='blocked'&&running()){
    // Only fetch/decode a second copy if native playback actually failed.
    stream=false;stopMenu();load('home')
   }else if(phase==='idle')playMenu()
  }
  setLoop(running()&&!onMenu()?name:null);
  refresh()
 }
 function setLoop(name){
  if(!ctx||bgm?.name===name)return;
  const now=ctx.currentTime;
  if(bgm){
   const {src,vol,at,name:prev}=bgm;
   offsets[prev]=(offsets[prev]+now-at)%src.buffer.duration;
   vol.gain.cancelScheduledValues(now);
   vol.gain.setValueAtTime(vol.gain.value,now);
   const end=now+(name?.24:.045);
   vol.gain.linearRampToValueAtTime(0,end);
   src.stop(end+.005);
   bgm=null
  }
  if(!name||!buffers[name])return;
  const src=ctx.createBufferSource(),vol=ctx.createGain();
  src.buffer=buffers[name];src.loop=true;
  vol.gain.setValueAtTime(0,now);
  vol.gain.linearRampToValueAtTime(name==='home'?.42:.28,now+.23);
  src.connect(vol).connect(ctx.destination);
  src.start(0,offsets[name]);
  bgm={name,src,vol,at:now}
 }
 async function load(name){
  if(buffers[name]||loading.has(name))return;
  loading.add(name);
  try{
   const r=await fetch('fx/'+name+'.mp3',{priority:name==='home'?'high':'auto'});
   if(!r.ok)return;
   buffers[name]=await ctx.decodeAudioData(await r.arrayBuffer());
   if(name==='home'||name==='music')sync()
  }catch{
   // A later interaction or online event retries only missing files.
  }finally{loading.delete(name);if(name===desired())refresh()}
 }
 function start(){
  if(!enabled()){sync();return}
  if(menu&&desired()==='home'){
   if(!buffers.home&&!loading.has('home'))stream=true;
   if(stream&&waiting())playMenu()
  }
  try{
   if(!ctx||ctx.state==='closed'){
    ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    ctx.onstatechange=sync
   }
   // A blocked boot request can remain pending. Resume again inside the gesture.
   if(!running())ctx.resume().then(sync).catch(refresh);
   if(!stream)load('home');
   for(const name of ['pop','reward','bounce','boom','fall','swish','music'])load(name)
  }catch{ /* Browsers without Web Audio can still play the menu. */ }
  sync()
 }
 function unlock(){
  const name=desired();
  if(!name)return;
  if(!running()||(onMenu()?waiting():!buffers[name]&&!loading.has(name)))start()
 }
 function fx(name,gain=.48,pitch=1,gap=.045){
  if(!enabled()||!buffers[name]||!running()||document.hidden)return;
  if(ctx.currentTime-(last[name]??-10)<gap)return;
  last[name]=ctx.currentTime;
  const src=ctx.createBufferSource(),vol=ctx.createGain();
  src.buffer=buffers[name];src.playbackRate.value=pitch;vol.gain.value=gain;
  src.connect(vol).connect(ctx.destination);src.start()
 }
 return {start,sync,fx,waiting,unlock}
}

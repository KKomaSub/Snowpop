// One context and one active loop for the menu, game and pause screens.
export function createAudio({enabled,track,refresh}){
 let ctx,bgm;
 const buffers={},last={},offsets={home:0,music:0},loading=new Set();
 const running=()=>ctx?.state==='running';
 const waiting=()=>enabled()&&!running();
 function sync(){
  if(!ctx)return;
  const desired=enabled()&&running()?track():null;
  const now=ctx.currentTime;
  if(bgm?.name===desired)return;
  if(bgm){
   const {src,vol,at,name}=bgm;
   offsets[name]=(offsets[name]+now-at)%src.buffer.duration;
   vol.gain.cancelScheduledValues(now);
   vol.gain.setValueAtTime(vol.gain.value,now);
   const end=now+(desired?.24:.045);
   vol.gain.linearRampToValueAtTime(0,end);
   src.stop(end+.005);
   bgm=null
  }
  if(!desired||!buffers[desired])return;
  const src=ctx.createBufferSource(),vol=ctx.createGain();
  src.buffer=buffers[desired];src.loop=true;
  vol.gain.setValueAtTime(0,now);
  vol.gain.linearRampToValueAtTime(desired==='home'?.42:.28,now+.23);
  src.connect(vol).connect(ctx.destination);
  src.start(0,offsets[desired]);
  bgm={name:desired,src,vol,at:now}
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
  }finally{loading.delete(name)}
 }
 function changed(){sync();refresh()}
 function start(){
  if(!enabled()){changed();return}
  try{
   if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    ctx.onstatechange=changed
   }
   // A blocked boot request can remain pending. Resume again inside the gesture.
   if(!running())ctx.resume().then(changed).catch(refresh);
   for(const name of ['home','pop','reward','bounce','boom','fall','swish','music'])load(name);
   changed()
  }catch{refresh()}
 }
 function unlock(){
  const name=track();
  if(enabled()&&(!running()||(name&&!buffers[name]&&!loading.has(name))))start()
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

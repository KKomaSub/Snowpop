import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {createAudio} from '../dist/audio.js';

function setup(t,{blocked=false,muted=false,offline=false,menu=null,webAudio=true}={}){
 const state={track:'home',muted,blocked,offline,resumes:0,played:[],loaded:[],stopped:[]};
 class AudioContext{
  state='suspended';
  currentTime=0;
  resume(){
   state.resumes++;
   if(state.blocked)return new Promise(()=>{});
   this.state='running';
   return Promise.resolve()
  }
  async decodeAudioData(id){return {duration:54,id}}
  createBufferSource(){
   return {
    connect:x=>x,
    start(){assert.ok(this.loop);state.played.push(this.buffer.id)},
    stop(){state.stopped.push(this.buffer.id)}
   }
  }
  createGain(){
   return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}}}
  }
 }
 const saved=globalThis.window;
 globalThis.window=webAudio?{AudioContext}:{};
 t.after(()=>{if(saved===undefined)delete globalThis.window;else globalThis.window=saved});
 t.mock.method(globalThis,'fetch',async path=>{
  state.loaded.push(path);
  return {ok:!state.offline,arrayBuffer:async()=>path}
 });
 const audio=createAudio({menu,enabled:()=>!state.muted,track:()=>state.track,refresh(){}});
 audio.start();
 return {state,audio}
}
test('autoplay starts the home loop once, switches tracks and suspends when hidden',async t=>{
 const {state,audio}=setup(t);
 await flush();
 assert.equal(state.resumes,1);
 assert.equal(state.loaded[0],'fx/home.mp3');
 assert.deepEqual(state.played,['fx/home.mp3']);
 audio.start();audio.unlock();audio.sync();
 state.track='music';audio.sync();
 state.track=null;audio.sync();
 assert.deepEqual(state.stopped,['fx/home.mp3','fx/music.mp3']);
 state.track='home';audio.start();
 await flush();
 assert.deepEqual(state.played,['fx/home.mp3','fx/music.mp3','fx/home.mp3'])
});
test('a gesture resumes a blocked boot attempt without a duplicate loop',async t=>{
 const {state,audio}=setup(t,{blocked:true});
 await flush();
 assert.ok(audio.waiting());
 assert.equal(state.played.length,0);
 state.blocked=false;audio.unlock();audio.unlock();
 await flush();
 assert.equal(state.resumes,2);
 assert.equal(audio.waiting(),false);
 assert.deepEqual(state.played,['fx/home.mp3'])
});
test('stored mute survives gestures and turning sound off stops the loop',async t=>{
 const {state,audio}=setup(t,{muted:true});
 audio.unlock();await flush();
 assert.equal(state.resumes,0);
 assert.equal(state.played.length,0);
 state.muted=false;audio.start();await flush();
 state.muted=true;audio.start();audio.unlock();
 assert.deepEqual(state.stopped,['fx/home.mp3']);
 assert.deepEqual(state.played,['fx/home.mp3'])
});
test('interrupted menu downloads retry on interaction',async t=>{
 const {state,audio}=setup(t,{offline:true});
 await flush();assert.equal(state.played.length,0);
 state.offline=false;audio.unlock();await flush();
 assert.deepEqual(state.played,['fx/home.mp3'])
});

class Menu extends EventTarget{
 src='';paused=true;plays=0;fail=false;
 play(){
  this.plays++;
  if(this.fail)return Promise.reject(new DOMException('Blocked','NotAllowedError'));
  this.paused=false;
  if(this.deferred){
   this.job=Promise.withResolvers();
   return this.job.promise
  }
  return Promise.resolve()
 }
 pause(){
  this.paused=true;
  this.dispatchEvent(new Event('pause'))
 }
}
test('no-touch menu starts synchronously, even with Web Audio suspended, without fetching a duplicate',async t=>{
 const menu=new Menu();
 const {state,audio}=setup(t,{menu,blocked:true});
 assert.equal(menu.src,'fx/home.mp3');
 assert.equal(menu.autoplay,true);
 assert.equal(menu.loop,true);
 assert.equal(menu.plays,1);
 await flush();
 assert.equal(audio.waiting(),false);
 state.blocked=false;audio.unlock();audio.start();audio.sync();
 await flush();
 assert.equal(menu.plays,1);
 assert.ok(!state.loaded.includes('fx/home.mp3'));
 assert.equal(state.played.length,0);
 state.track='music';audio.sync();
 assert.ok(menu.paused);
 assert.equal(menu.autoplay,false);
 assert.deepEqual(state.played,['fx/music.mp3']);
 state.track='home';audio.sync();await flush();
 assert.deepEqual(state.stopped,['fx/music.mp3']);
 assert.equal(menu.plays,2);
 assert.equal(menu.paused,false)
});
test('a stored mute never loads the native source; hide, resume and mute stop and restart once',async t=>{
 const menu=new Menu();
 const {state,audio}=setup(t,{menu,muted:true});
 assert.equal(menu.src,'');
 assert.equal(menu.plays,0);
 state.muted=false;audio.start();await flush();
 state.track=null;audio.sync();
 assert.ok(menu.paused);
 state.track='home';audio.start();await flush();
 assert.equal(menu.plays,2);
 state.muted=true;audio.start();audio.unlock();
 assert.ok(menu.paused);
 assert.equal(menu.autoplay,false);
 assert.equal(audio.waiting(),false)
});
test('native autoplay denied and Web Audio suspended retry on first input',async t=>{
 const menu=new Menu();menu.fail=true;
 const {state,audio}=setup(t,{menu,blocked:true});
 await flush();
 assert.ok(audio.waiting());
 assert.ok(!state.loaded.includes('fx/home.mp3'));
 menu.fail=false;state.blocked=false;
 audio.unlock();await flush();
 assert.equal(menu.plays,2);
 assert.equal(menu.paused,false);
 assert.equal(audio.waiting(),false);
 assert.equal(state.played.length,0)
});
test('native failure falls back to one buffer loop when Web Audio is permitted',async t=>{
 const menu=new Menu();menu.fail=true;
 const {state,audio}=setup(t,{menu});
 await flush();
 assert.equal(menu.paused,true);
 assert.equal(menu.autoplay,false);
 assert.equal(audio.waiting(),false);
 assert.deepEqual(state.played,['fx/home.mp3']);
 menu.paused=false;menu.dispatchEvent(new Event('playing'));
 audio.start();audio.unlock();await flush();
 assert.equal(menu.paused,true);
 assert.equal(menu.plays,1);
 assert.equal(state.loaded.filter(f=>f==='fx/home.mp3').length,1);
 assert.equal(state.played.length,1)
});
test('late promises cannot mute a newer menu or restart over gameplay',async t=>{
 const menu=new Menu();menu.deferred=true;
 const {state,audio}=setup(t,{menu});
 const first=menu.job;
 state.track='music';audio.sync();
 state.track='home';audio.sync();
 first.reject(new Error('stale'));
 await flush();
 assert.equal(menu.paused,false);
 assert.ok(!state.loaded.includes('fx/home.mp3'));
 state.track='music';audio.sync();
 menu.paused=false;menu.job.resolve();await flush();
 assert.ok(menu.paused);
 assert.equal(state.played.at(-1),'fx/music.mp3')
});
test('native pause and late online recovery are retryable',async t=>{
 const menu=new Menu();menu.fail=true;
 const {state,audio}=setup(t,{menu,offline:true});
 await flush();
 assert.ok(audio.waiting());
 state.offline=false;menu.fail=false;audio.start();await flush();
 assert.equal(menu.paused,false);
 assert.equal(audio.waiting(),false);
 menu.pause();
 assert.ok(audio.waiting());
 audio.unlock();await flush();
 assert.equal(menu.paused,false);
 assert.equal(audio.waiting(),false);
 assert.equal(state.played.length,0)
});
test('a device without Web Audio can stream the menu and return to it',async t=>{
 const menu=new Menu();
 const {state,audio}=setup(t,{menu,webAudio:false});
 await flush();
 assert.equal(menu.paused,false);
 assert.equal(audio.waiting(),false);
 state.track='music';audio.sync();
 assert.ok(menu.paused);
 state.track='home';audio.sync();await flush();
 assert.equal(menu.paused,false);
 assert.equal(menu.plays,2);
 assert.equal(state.loaded.length,0)
});
test('pending playback has a bounded wait and cannot duplicate its fallback',async t=>{
 const menu=new Menu();menu.deferred=true;
 const pending=new Set();
 t.mock.method(globalThis,'setTimeout',fn=>{pending.add(fn);return fn});
 t.mock.method(globalThis,'clearTimeout',fn=>pending.delete(fn));
 const {state}=setup(t,{menu});
 await flush();
 assert.equal(pending.size,1);
 for(const f of [...pending])f();
 await flush();
 assert.ok(menu.paused);
 assert.deepEqual(state.played,['fx/home.mp3']);
 assert.equal(pending.size,0);
 menu.job.resolve();await flush();
 assert.ok(menu.paused);
 assert.equal(state.played.length,1)
});

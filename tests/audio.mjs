import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {createAudio} from '../dist/audio.js';

function setup(t,{blocked=false,muted=false,offline=false}={}){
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
 globalThis.window={AudioContext};
 t.after(()=>{if(saved===undefined)delete globalThis.window;else globalThis.window=saved});
 t.mock.method(globalThis,'fetch',async path=>{
  state.loaded.push(path);
  return {ok:!state.offline,arrayBuffer:async()=>path}
 });
 const audio=createAudio({enabled:()=>!state.muted,track:()=>state.track,refresh(){}});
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

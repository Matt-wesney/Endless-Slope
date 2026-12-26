import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {MUSIC,PLAYLISTS,SCENES,LOOPS,SHOTS,audioFiles,Soundscape,fillFire,FIRE_RATE} from '../src/audio.js';
import {createDevServer} from '../tools/serve.mjs';

const ROOT=resolve(import.meta.dirname,'..');
async function walk(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else out.push(p)}return out}

test('every score and sound effect the engine requests ships, and nothing ships unused',async()=>{
 const files=audioFiles();
 assert.equal(new Set(files).size,files.length);
 for(const file of files){const info=await stat(join(ROOT,'assets','audio',file));assert.ok(info.size>2000,file+' is unexpectedly small')}
 const shipped=(await walk(join(ROOT,'assets','audio'))).map(p=>p.slice(join(ROOT,'assets','audio').length+1).replaceAll('\\','/')).sort();
 assert.deepEqual(shipped,[...files].sort());
 const worker=await readFile(join(ROOT,'sw.js'),'utf8');
 for(const file of files)assert.ok(worker.includes("'./assets/audio/"+file+"'"),'offline shell is missing '+file);
});

test('each descent mode and menu has music, loops cover every snow surface',()=>{
 for(const list of Object.values(PLAYLISTS)){assert.ok(list.length);for(const track of list)assert.ok(MUSIC[track],track)}
 for(const scene of ['home','results','endless','daily','zen'])assert.ok(PLAYLISTS[SCENES[scene]],scene);
 for(const loop of ['wind','carve','powder','ice','rush'])assert.ok(LOOPS.includes(loop));
 for(const event of ['jump','land','collect','near','stumble','crash','recovered','brake','spin'])assert.ok(SHOTS[event]>0,event);
});

test('fire has a shared low bed and separate stereo transients with mixing headroom',()=>{
 let seed=71;
 const left=new Float32Array(3*FIRE_RATE),right=left.slice();
 fillFire(left,right,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296));
 assert.notDeepEqual(left,right);
 for(const channel of [left,right]){
  const rms=Math.sqrt(channel.reduce((total,x)=>total+x*x,0)/channel.length);
  const peak=channel.reduce((max,x)=>Math.max(max,Math.abs(x)),0);
  assert.ok(rms>.01&&rms<.08&&peak>rms*3&&peak<1);
 }
});

test('sound stays optional before a gesture creates an audio context',()=>{
 const sound=new Soundscape();
 assert.doesNotThrow(()=>{sound.cue('crash');sound.ui('best');sound.update(null,false);sound.setScene('endless');sound.setScene('paused');sound.setMix(2,-1);sound.setEnabled(false);sound.setHidden(true)});
 assert.equal(sound.list,'endless');assert.equal(sound.music,1);assert.equal(sound.sfx,0);
});

test('development server streams audio with byte ranges like a static host',async()=>{
 const server=await createDevServer(ROOT);await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const url='http://127.0.0.1:'+server.address().port+'/assets/audio/sfx/jump-1.mp3';
  const full=await fetch(url);assert.equal(full.status,200);assert.equal(full.headers.get('content-type'),'audio/mpeg');const size=(await full.arrayBuffer()).byteLength;
  const part=await fetch(url,{headers:{Range:'bytes=10-19'}});assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 10-19/'+size);assert.equal((await part.arrayBuffer()).byteLength,10);
  assert.equal((await fetch(url,{headers:{Range:'bytes='+(size+5)+'-'}})).status,416);
  for(const path of ['/assets/audio/../../package.json','/assets/audio/sfx/missing.mp3','/assets/audio/raw/take.wav'])assert.equal((await fetch('http://127.0.0.1:'+server.address().port+path)).status,404,path);
 }finally{await new Promise(r=>server.close(r))}
});

// A soundscape with its Web Audio nodes stubbed out, recording the one-shots it would play.
function listener(){
 const sound=new Soundscape(),heard=[],param={setTargetAtTime(){}};let now=1;
 sound.ready=()=>true;sound.ctx={get currentTime(){return now}};sound.musicBus={gain:param};
 sound.loops=Object.fromEntries([...LOOPS,'hearth'].map(name=>[name,{g:{gain:param},f:{frequency:param},buffer:null}]));
 sound.shot=(name,gain)=>heard.push({name,gain});
 return {sound,heard,wait:s=>{now+=s},names:()=>heard.splice(0).map(h=>h.name)};
}
const rider=(mode,extra={})=>({mode,park:mode==='park',gear:'board',speed:22,air:0,turn:0,edge:0,tuck:0,heading:0,x:0,z:0,spin:0,flip:0,grab:0,recovery:0,load:0,skid:0,chain:1,combo:1,lastTrick:0,...extra});

test('spins, flips, grabs and big landings are heard in every mode',()=>{
 for(const mode of ['endless','daily','zen','park']){
  const {sound,heard,names,wait}=listener(),r=rider(mode,{air:2});
  sound.update(r,true,{});names();
  for(const [field,value,name] of [['flip',1,'flip'],['grab',.4,'grab'],['spin',3.3,'spin']]){
   r[field]=value;wait(.1);sound.update(r,true,{});assert.ok(names().includes(name),mode+' '+name);
   sound.update(r,true,{});assert.ok(!names().includes(name),mode+' '+name+' sounds once');
  }
  Object.assign(r,{air:0,lastTrick:400,lastTrickDetail:{quality:'stomped'}});
  sound.cue('trick',r);const landed=names();
  assert.ok(landed.includes('stomp')&&landed.includes('collect'),mode+' landing');
  assert.ok(!landed.includes('cheer'),'an everyday trick is not a big one');
  r.lastTrick=1600;wait(3);sound.cue('trick',r);const big=names();
  assert.ok(big.includes('cheer')&&big.includes('cowbell'),mode+' big trick');
  assert.equal(heard.length,0);
 }
});

test('snap and full flow sit under the score; losing flow or a line adds no sound of its own',()=>{
 const {sound,heard,names,wait}=listener(),r=rider('endless',{edge:.8,lastSnap:1,combo:4});
 for(const [event,name] of [['snap','slice'],['flow','region']]){
  wait(1);sound.cue(event,r);
  assert.deepEqual(heard.map(h=>h.name),[name]);assert.ok(heard[0].gain<=.32,name+' stays quiet');names();
 }
 for(const event of ['flowlost','linebreak']){wait(1);sound.cue(event,r);assert.deepEqual(names(),[])}
 // An edge that breaks loose sounds like the brake, without the brake being touched.
 r.skid=1;wait(1);sound.update(r,true,{});assert.ok(names().includes('brake'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

// The real worker, in a browser reduced to the few things it asks for. Time runs a hundred times faster.
const source=await readFile(new URL('../sw.js',import.meta.url),'utf8');
const scope='https://example.test/Endless-Slope/',CURRENT=source.match(/const CACHE='([^']+)'/)[1];
function world({old=[],clients=[],active='activated'}={}){
 const stores=new Map(),on={},log=[],state={clients,fail:false};
 const cache=name=>{if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);return {match:async k=>m.get(String(k))?.clone(),addAll:async list=>{if(state.fail)throw Error('offline');for(const r of list)m.set(r.url,new Response(name+' '+r.url))}}};
 const caches={open:async n=>cache(n),keys:async()=>[...stores.keys()],delete:async n=>stores.delete(n)};
 for(const n of old){cache(n);stores.get(n).set(scope+'index.html',new Response(n));stores.get(n).set(scope+'assets/gone.txt',new Response(n+' only'))}
 const registration={scope,active:old.length?{state:active}:null,waiting:null};
 const self={registration,location:new URL(scope+'sw.js'),addEventListener:(k,f)=>on[k]=f,skipWaiting:async()=>{log.push('take over')},clients:{matchAll:async()=>state.clients.map(id=>({id})),claim:async()=>{log.push('claim')}}};
 class Asked extends Request{constructor(u,o={}){super(u,{});this.fresh=o.cache==='reload'}}
 vm.runInNewContext(source,{self,caches,URL,Set,Promise,Response,Request:Asked,Number,Math,String,setTimeout:(f,ms)=>setTimeout(f,ms/100),fetch:async r=>new Response('network '+r.url)});
 const fire=async(kind,event={})=>{let work;on[kind]({...event,waitUntil:p=>{work=p},respondWith:p=>{work=p}});return work};
 const get=async(path,mode='cors')=>{const r=await fire('fetch',{request:{method:'GET',url:scope+path,mode,headers:new Headers()}});return r?.text()};
 return {fire,get,log,stores,state,registration};
}
test('a complete new release takes over without waiting for the game to be closed',async()=>{
 const w=world({old:['endless-slope-0.16.0'],clients:['a']});await w.fire('install');assert.deepEqual(w.log,['take over']);
 await w.fire('activate');assert.equal(w.log.at(-1),'claim');
 assert.equal(await w.get('','navigate'),`${CURRENT} ${scope}index.html`);assert.equal(await w.get('?seed=7','navigate'),`${CURRENT} ${scope}index.html`);
});
test('a release that did not arrive whole never takes over',async()=>{
 const w=world({old:['endless-slope-0.16.0'],clients:['a']});w.state.fail=true;await assert.rejects(w.fire('install'));assert.deepEqual(w.log,[]);
});
test('it waits for a page that has just opened, but not for ever',async()=>{
 const w=world({old:['endless-slope-0.16.0'],clients:['a']}),done=w.fire('install');
 await new Promise(r=>setTimeout(r,15));w.state.clients=['b'];await new Promise(r=>setTimeout(r,25));assert.deepEqual(w.log,[],'b may still be loading');
 await done;assert.deepEqual(w.log,['take over']);
 const busy=world({old:['endless-slope-0.16.0'],clients:['0']});let n=0;const timer=setInterval(()=>{busy.state.clients=[String(++n)]},8);await busy.fire('install');clearInterval(timer);assert.deepEqual(busy.log,['take over']);
});
test('a page still open on the last release keeps its files, and older releases go',async()=>{
 const w=world({old:['endless-slope-0.15.0','endless-slope-0.16.0'],clients:['a']});await w.fire('install');await w.fire('activate');
 assert.deepEqual([...w.stores.keys()],['endless-slope-0.16.0',CURRENT]);
 assert.equal(await w.get('assets/gone.txt'),'endless-slope-0.16.0 only');assert.match(await w.get('release.json'),/^network/);
});
test('the update button of earlier releases still brings the new one in',async()=>{
 const w=world({old:['endless-slope-0.17.1'],clients:['a']});let went='';
 await w.fire('message',{data:'activate',source:{url:scope,navigate:async u=>{went=u}}});assert.equal(went,scope);
 w.registration.waiting={};await w.fire('message',{data:'activate',source:null});assert.deepEqual(w.log,['take over']);
});

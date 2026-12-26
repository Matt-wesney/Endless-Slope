// Temporary: the old picture against the new one, in turn, in one browser. LAB_OLD
// is a checkout of main; times are software WebGL, so only their ratio means anything.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createDevServer} from './serve.mjs';

const basePath='/',roots={old:resolve(process.env.LAB_OLD||'old'),new:resolve('.')},qualities=(process.env.LAB_QUALITY||'low,medium,high,ultra').split(','),servers={};
for(const [k,root] of Object.entries(roots)){const server=await createDevServer(root,{basePath});await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});servers[k]={server,url:'http://127.0.0.1:'+server.address().port+basePath}}
const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}canvas{display:block;width:100%;height:100%}</style><canvas id="scene"></canvas>';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle='+(process.env.ANGLE||'swiftshader'),'--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const rows=[];
for(const quality of qualities)for(const camera of (process.env.LAB_CAMERAS||'classic,alpine').split(',')){
 const pages={};
 for(const k of ['old','new']){
  const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(600000);
  await page.route(servers[k].url,route=>route.fulfill({contentType:'text/html',body:fixture}));await page.goto(servers[k].url,{waitUntil:'load'});
  pages[k]=page;
  await page.evaluate(async({quality,camera})=>{
   const [{Renderer},{Run,STEP,route}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js')]);
   const seed=1234,run=new Run(seed,'board','zen');run.z=40;run.x=route(run.z,seed);run.distance=run.z;run.time=37;run.speed=17;run.world.ensure(run.z);
   const began=performance.now(),renderer=new Renderer(document.querySelector('#scene'),{quality,camera,timeOfDay:'day',weather:'clear',fx:true,lens:.7}),compile=Math.round(performance.now()-began);renderer.govern=()=>{};renderer.lastSeed=seed;renderer.software=false;renderer.resize(true);
   const g=renderer.gl;
   window.frame=()=>{const steer=Math.max(-1,Math.min(1,(route(run.z+10,seed)-run.x)*.2+Math.sin(run.time*2)*.6));run.tick(STEP,{steer});run.tick(STEP,{steer});const at=performance.now();renderer.render(run,STEP*2,true,run.drain());g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));return performance.now()-at};
   const info=g.getExtension('WEBGL_debug_renderer_info');window.shape=()=>({internal:[renderer.w,renderer.h],samples:renderer.samples,compile,gpu:info?g.getParameter(info.UNMASKED_RENDERER_WEBGL):''});
   window.frame();
  },{quality,camera});
 }
 const cost={old:[],new:[]};
 for(let i=0;i<Number(process.env.LAB_FRAMES||5);i++)for(const k of i%2?['new','old']:['old','new'])cost[k].push(await pages[k].evaluate(()=>window.frame()));
 const middle=a=>Math.round([...a].sort((p,q)=>p-q)[a.length>>1]*10)/10,row={quality,camera,old:middle(cost.old),new:middle(cost.new),shapes:{old:await pages.old.evaluate(()=>window.shape()),new:await pages.new.evaluate(()=>window.shape())}};
 rows.push(row);console.log(JSON.stringify(row));
 for(const page of Object.values(pages))await page.context().close();
}
await mkdir('artifacts/picture-lab',{recursive:true});await writeFile('artifacts/picture-lab/bench-'+qualities.join('-')+'.json',JSON.stringify(rows,null,1));
await browser.close();for(const {server} of Object.values(servers))await new Promise(done=>server.close(done));

// Temporary: what single parts of a frame cost. The same frames are drawn with one
// part switched on and off in turn, in one page; "nothing" shows the noise.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createDevServer} from './serve.mjs';

const basePath='/',camera=process.env.LAB_CAMERA||'classic',pairs=Number(process.env.LAB_PAIRS||7);
const server=await createDevServer(resolve('.'),{basePath});await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const url='http://127.0.0.1:'+server.address().port+basePath,fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}canvas{display:block;width:100%;height:100%}</style><canvas id="scene"></canvas>';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle='+(process.env.ANGLE||'swiftshader'),'--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const rows=[];
for(const [quality,timeOfDay,parts] of [['high','day',['nothing','shadow copies','spray']],['high','night',['headlamp']],['medium','day',['nothing','shadow copies','upscale']],['low','day',['nothing','upscale']]]){
 const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(900000);
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));await page.goto(url,{waitUntil:'load'});
 const result=await page.evaluate(async({quality,camera,timeOfDay,parts,pairs})=>{
  const [{Renderer},{Run,STEP,route}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js')]);
  const seed=1234,run=new Run(seed,'board','zen');run.z=40;run.x=route(run.z,seed);run.distance=run.z;run.time=37;run.speed=17;run.world.ensure(run.z);
  const renderer=new Renderer(document.querySelector('#scene'),{quality,camera,timeOfDay,weather:'clear',fx:true,lens:.7});renderer.govern=()=>{};renderer.lastSeed=seed;renderer.software=false;renderer.resize(true);
  const g=renderer.gl,use=g.useProgram.bind(g),draw=g.drawArrays.bind(g);let current=null,skipped=null;
  g.useProgram=p=>{current=p;use(p)};g.drawArrays=(...a)=>{if(skipped&&current===skipped)return;draw(...a)};
  const frame=steps=>{const steer=Math.max(-1,Math.min(1,(route(run.z+10,seed)-run.x)*.2+Math.sin(run.time*2)*.6));for(let i=0;i<steps;i++)run.tick(STEP,{steer});const at=performance.now();renderer.render(run,STEP*steps,true,run.drain());if(skipped&&skipped===renderer.post.enlarge.p)g.bindFramebuffer(g.FRAMEBUFFER,renderer.post.film.fb);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));return performance.now()-at};
  // Metal only finishes what the read pixel depends on: without the last pass, read the film before it.
  // A plume and a trail need a second or so to build up.
  for(let i=0;i<10;i++)frame(6);
  let plume=null;
  const switches={
   nothing:[()=>{},()=>{}],
   'shadow copies':[()=>{skipped=renderer.shade.p},()=>{skipped=null}],
   upscale:[()=>{skipped=renderer.post.enlarge.p},()=>{skipped=null}],
   spray:[()=>{plume=renderer.particles;renderer.particles=[];renderer.particlesStep=()=>{}},()=>{renderer.particles=plume;delete renderer.particlesStep}],
   headlamp:[()=>{renderer.headlamp=()=>({at:[0,0,0],power:0,glow:0,toward:[0,1],posts:[]})},()=>{delete renderer.headlamp}]
  },middle=a=>[...a].sort((p,q)=>p-q)[a.length>>1],out=[];
  for(const part of parts){
   const cost={with:[],without:[]};let grains=0;
   for(let i=0;i<pairs;i++)for(const k of i%2?['without','with']:['with','without']){if(k==='without')switches[part][0]();cost[k].push(frame(2));if(k==='without')switches[part][1]();else grains=Math.max(grains,renderer.particles.length)}
   // The middle of the paired differences is steadier than the difference of the middles.
   out.push({part,with:+middle(cost.with).toFixed(2),without:+middle(cost.without).toFixed(2),paired:+middle(cost.with.map((v,i)=>v-cost.without[i])).toFixed(2),grains});
  }
  const info=g.getExtension('WEBGL_debug_renderer_info');
  return {out,internal:[renderer.w,renderer.h],samples:renderer.samples,error:g.getError(),gpu:info?g.getParameter(info.UNMASKED_RENDERER_WEBGL):''};
 },{quality,camera,timeOfDay,parts,pairs});
 for(const o of result.out){const row={quality,camera,timeOfDay,...o,share:+(o.paired/o.without*100).toFixed(2),internal:result.internal,samples:result.samples,error:result.error,gpu:result.gpu};rows.push(row);console.log('PART',JSON.stringify(row))}
 await context.close();
}
await mkdir('artifacts/picture-lab',{recursive:true});await writeFile('artifacts/picture-lab/parts-'+camera+'.json',JSON.stringify(rows,null,1));
await browser.close();await new Promise(done=>server.close(done));

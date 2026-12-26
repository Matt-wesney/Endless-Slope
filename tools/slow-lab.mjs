// Temporary: how long the slowest machines wait. Rides from the start button into the
// first tree through software WebGL, the old game and the new one side by side, and
// times the parts of a low-quality frame at the browser test's own window size.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDevServer} from './serve.mjs';

const root=resolve(process.env.LAB_ROOT||'.'),name=process.env.LAB_NAME||'new',server=await createDevServer(root,{basePath:'/'});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const url='http://127.0.0.1:'+server.address().port+'/',out={name};
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
await mkdir('artifacts/picture-lab',{recursive:true});
{
 const context=await browser.newContext({viewport:{width:1000,height:650},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(()=>{
  localStorage.setItem('endless-slope.settings',JSON.stringify({quality:'low',audio:false,fx:true,reduced:false,gear:'ski',camera:'alpine'}));
  const log=window.__log=[],request=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>request(time=>{const at=performance.now();callback(time);log.push(['f',Math.round(at),Math.round(performance.now()-at)])});
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...a){const g=get.apply(this,a);if(g?.renderbufferStorageMultisample&&!g.__seen){g.__seen=true;const store=g.renderbufferStorageMultisample.bind(g);g.renderbufferStorageMultisample=(t,s,f,w,h)=>{log.push(['size',Math.round(performance.now()),s,w,h]);return store(t,s,f,w,h)}}return g};
 });
 const page=await context.newPage();page.setDefaultTimeout(300000);
 await page.goto(url+'?seed=1234',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>['true','error'].includes(document.body.dataset.ready));
 await page.locator('#start').click();const began=await page.evaluate(()=>performance.now());await page.keyboard.down('KeyD');
 let crashed=true;try{await page.waitForFunction(()=>Number(document.querySelector('#world').dataset.crashes)>=1)}catch{crashed=false}
 const end=await page.evaluate(()=>({at:performance.now(),z:document.querySelector('#world').dataset.z,x:document.querySelector('#world').dataset.x,log:window.__log}));
 const frames=end.log.filter(e=>e[0]==='f'&&e[1]>=began);
 out.ride={crashed,seconds:Math.round((end.at-began)/100)/10,frames:frames.length,x:end.x,z:end.z,first:frames.slice(0,14).map((f,i)=>i?f[1]-frames[i-1][1]:0),last:frames.slice(-8).map((f,i,a)=>i?f[1]-a[i-1][1]:0),sizes:end.log.filter(e=>e[0]==='size').map(e=>[Math.round(e[1]-began),...e.slice(2)])};
 await page.screenshot({path:'artifacts/picture-lab/slow-'+name+'.png',animations:'disabled',timeout:120000}).catch(()=>{});
 console.log(JSON.stringify(out.ride));await context.close();
}
{
 const context=await browser.newContext({viewport:{width:1000,height:650},deviceScaleFactor:1,serviceWorkers:'block'}),page=await context.newPage();page.setDefaultTimeout(600000);
 const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}canvas{display:block;width:100%;height:100%}</style><canvas id="scene"></canvas>';
 await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));await page.goto(url,{waitUntil:'load'});
 out.parts=await page.evaluate(async()=>{
  const [{Renderer},{Run,STEP,route}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js')]),rows=[];
  for(const camera of ['alpine','classic']){
   const canvas=document.createElement('canvas');document.body.replaceChildren(canvas);
   const seed=1234,run=new Run(seed,'board','zen');run.z=40;run.x=route(run.z,seed);run.distance=run.z;run.time=37;run.speed=17;run.world.ensure(run.z);
   const renderer=new Renderer(canvas,{quality:'low',camera,timeOfDay:'auto',weather:'auto',fx:true,lens:.7}),g=renderer.gl,ask=g.getParameter.bind(g);let cap=99;
   g.getParameter=k=>k===g.MAX_SAMPLES?Math.min(cap,ask(k)):ask(k);renderer.govern=()=>{};
   const post=renderer.post.render.bind(renderer.post),scene=renderer.draw.bind(renderer),pixel=new Uint8Array(4),wait=()=>g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);
   let before=0;renderer.post.render=f=>{g.bindFramebuffer(g.FRAMEBUFFER,null);g.finish();before=performance.now();post(f)};
   const time=n=>{const a=[],b=[];for(let i=0;i<n;i++){run.tick(STEP,{steer:0});const at=performance.now();renderer.render(run,STEP,true,run.drain());wait();const end=performance.now();a.push(end-at);b.push(end-before)}const mid=v=>Math.round(v.sort((p,q)=>p-q)[v.length>>1]);return [mid(a),mid(b)]};
   for(const [label,scale,edges] of [['full',1,99],['full, one sample',1,1],['floor',.43,99],['floor, one sample',.43,1]]){
    if(renderer.samples===undefined&&label!=='full')break;
    cap=edges;renderer.scale=scale;renderer.resize(true);time(1);const [all,after]=time(5);rows.push([camera,label,renderer.w,renderer.h,renderer.multisample?renderer.samples:1,all,after]);
   }
   if(renderer.samples!==undefined){cap=1;renderer.scale=.43;renderer.resize(true);renderer.w=2;renderer.h=2;rows.push([camera,'two pixels',2,2,1,...time(3)])}
  }
  return rows;
 });
 for(const r of out.parts)console.log(r.join(' | '));
}
await writeFile('artifacts/picture-lab/slow-'+name+'.json',JSON.stringify(out,null,1));
await browser.close();await new Promise(done=>server.close(done));

// Temporary: render fixed gameplay moments with the real renderer on GitHub.
// tools/picture-lab.json picks the shots; SHARD/SHARDS spread them over jobs.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import {createDevServer} from './serve.mjs';

const plan=JSON.parse(await readFile(process.env.LAB_PLAN||'tools/picture-lab.json','utf8'));
const shard=Number(process.env.SHARD||0),shards=Number(process.env.SHARDS||1),out='artifacts/picture-lab';
const angle=process.env.ANGLE||'swiftshader',only=process.env.LAB_ONLY?new RegExp(process.env.LAB_ONLY):null;
const Z={pines:80,meadow:860,basin:1560,granite:2220,outskirts:2840};
const D={width:1280,height:800},M={width:390,height:844};
const S=[];
const add=(name,spec)=>S.push({name,...spec});
for(const camera of ['classic','alpine']){
 for(const region of Object.keys(Z))add(camera+'-'+region+'-day',{camera,z:Z[region],timeOfDay:'day'});
 for(const timeOfDay of ['golden','blue','night'])add(camera+'-pines-'+timeOfDay,{camera,z:Z.pines,timeOfDay});
 for(const timeOfDay of ['golden','blue','night'])add(camera+'-meadow-'+timeOfDay,{camera,z:Z.meadow,timeOfDay});
 for(const timeOfDay of ['golden','night'])add(camera+'-basin-'+timeOfDay,{camera,z:Z.basin,timeOfDay});
 for(const timeOfDay of ['golden','night'])add(camera+'-outskirts-'+timeOfDay,{camera,z:Z.outskirts,timeOfDay});
 add(camera+'-granite-golden',{camera,z:Z.granite,timeOfDay:'golden'});
 add(camera+'-snow-day',{camera,z:Z.granite,timeOfDay:'day',weather:'snow'});
 add(camera+'-snow-night',{camera,z:Z.pines,timeOfDay:'night',weather:'snow'});
 add(camera+'-snow-golden',{camera,z:Z.meadow,timeOfDay:'golden',weather:'snow'});
 add(camera+'-flurries-blue',{camera,z:Z.meadow,timeOfDay:'blue',weather:'flurries'});
 // The descent as a new player meets it: automatic light and weather.
 for(const [k,z] of [['dusk',110],['moon',760],['aurora',1420],['rose',2100],['first',2760],['morning',3400],['clear',4040],['glacial',4700],['flurry',5330],['amber',5990]])add(camera+'-auto-'+k,{camera,z,timeOfDay:'auto',weather:'auto',posts:true});
 add(camera+'-pines-day-2x',{camera,z:Z.pines,timeOfDay:'day',dsf:2});
 add(camera+'-pines-golden-2x',{camera,z:Z.pines,timeOfDay:'golden',dsf:2});
 for(const region of ['meadow','basin','granite'])add(camera+'-'+region+'-day-2x',{camera,z:Z[region],timeOfDay:'day',dsf:2});
 add(camera+'-granite-golden-2x',{camera,z:Z.granite,timeOfDay:'golden',dsf:2});
 for(const quality of ['low','medium'])add(camera+'-granite-day-'+quality,{camera,z:Z.granite,timeOfDay:'day',quality});
 add(camera+'-seq-granite',{camera,z:Z.granite,timeOfDay:'day',frames:6});
 add(camera+'-meadow-1080-day',{camera,z:Z.meadow,timeOfDay:'day',viewport:{width:1920,height:1080}});
 // Spray as it is really seen, at the zoom of the ride.
 for(const [kind,extra] of Object.entries({carve:{style:'carve',hold:true},skid:{style:'brake'},land:{style:'land'},powder:{style:'carve',surface:'powder',hold:true},straight:{style:'tuck'},snap:{style:'snap',hold:true}})){
  add(camera+'-ride-'+kind,{camera,z:Z.meadow,timeOfDay:'day',...extra});
  add(camera+'-ride-'+kind+'-night',{camera,z:Z.meadow,timeOfDay:'night',...extra});
 }
 add(camera+'-meadow-night-2x',{camera,z:Z.meadow,timeOfDay:'night',dsf:2});
 add(camera+'-mobile-day',{camera,z:Z.pines,timeOfDay:'day',viewport:M,dsf:2,quality:'medium'});
 add(camera+'-mobile-night',{camera,z:Z.pines,timeOfDay:'night',viewport:M,dsf:2,quality:'medium'});
 for(const quality of ['low','medium','ultra'])add(camera+'-pines-day-'+quality,{camera,z:Z.pines,timeOfDay:'day',quality,...(quality==='ultra'?{dsf:2}:{})});
 add(camera+'-pines-golden-low',{camera,z:Z.pines,timeOfDay:'golden',quality:'low'});
 add(camera+'-pines-day-soft',{camera,z:Z.pines,timeOfDay:'day',quality:'low',soft:true});
 add(camera+'-seq-day',{camera,z:Z.pines,timeOfDay:'day',frames:7});
 add(camera+'-seq-night',{camera,z:Z.meadow,timeOfDay:'night',frames:7});
 add(camera+'-seq-golden',{camera,z:Z.pines,timeOfDay:'golden',frames:7});
 add(camera+'-lane-dusk',{camera,z:Z.pines,timeOfDay:'auto',weather:'auto',posts:true});
 add(camera+'-lane-night',{camera,z:Z.meadow,timeOfDay:'night',posts:true});
 add(camera+'-lane-aurora',{camera,z:Z.basin,timeOfDay:'auto',weather:'auto',posts:true});
 add(camera+'-bench-lamp',{camera,z:Z.meadow,timeOfDay:'night',bench:8,toggle:'lamp'});
 add(camera+'-bench-spray',{camera,z:Z.meadow,timeOfDay:'day',bench:8,toggle:'spray',hold:true});
 add(camera+'-bench-day',{camera,z:Z.pines,timeOfDay:'day',bench:6});
 add(camera+'-seq-snow',{camera,z:Z.meadow,timeOfDay:'day',weather:'snow',frames:5});
 add(camera+'-pixel-day',{camera,z:Z.pines,timeOfDay:'day',picture:'pixel'});
 add(camera+'-pixel-night',{camera,z:Z.pines,timeOfDay:'night',picture:'pixel'});
 add(camera+'-reduced-day',{camera,z:Z.pines,timeOfDay:'day',reduced:true});
 add(camera+'-tuck-day',{camera,z:Z.meadow,timeOfDay:'day',style:'tuck',flow:1});
 add(camera+'-tuck-golden',{camera,z:Z.meadow,timeOfDay:'golden',style:'tuck',flow:1});
 // Moments: the rider close, on every kind of snow.
 for(const [kind,extra] of Object.entries({carve:{style:'carve'},skid:{style:'brake'},land:{style:'land'},snap:{style:'snap'},powder:{style:'carve',surface:'powder'},ice:{style:'carve',surface:'ice'}})){
  add(camera+'-close-'+kind,{camera,z:Z.meadow,timeOfDay:'day',photo:{zoom:1.65},...extra});
 }
 add(camera+'-close-carve-golden',{camera,z:Z.meadow,timeOfDay:'golden',photo:{zoom:1.65},style:'carve'});
 add(camera+'-close-carve-night',{camera,z:Z.meadow,timeOfDay:'night',photo:{zoom:1.65},style:'carve'});
 add(camera+'-close-ski-carve',{camera,z:Z.meadow,timeOfDay:'golden',photo:{zoom:1.65},style:'carve',gear:'ski'});
}
add('alpine-translated',{camera:'alpine',z:Z.pines,timeOfDay:'day',translate:true});
add('classic-ultrawide-day',{camera:'classic',z:Z.pines,timeOfDay:'day',viewport:{width:1720,height:720}});
add('classic-nofloat-golden',{camera:'classic',z:Z.pines,timeOfDay:'golden',noFloat:true});
add('alpine-nofloat-night',{camera:'alpine',z:Z.pines,timeOfDay:'night',noFloat:true});
add('alpine-ultrawide-golden',{camera:'alpine',z:Z.meadow,timeOfDay:'golden',viewport:{width:1720,height:720}});
add('classic-1080-day',{camera:'classic',z:Z.pines,timeOfDay:'day',viewport:{width:1920,height:1080}});
add('alpine-1080-day',{camera:'alpine',z:Z.pines,timeOfDay:'day',viewport:{width:1920,height:1080}});
add('alpine-1080-golden',{camera:'alpine',z:Z.meadow,timeOfDay:'golden',viewport:{width:1920,height:1080}});
add('alpine-1080-night',{camera:'alpine',z:Z.basin,timeOfDay:'night',viewport:{width:1920,height:1080}});
add('classic-1080-golden',{camera:'classic',z:Z.pines,timeOfDay:'golden',viewport:{width:1920,height:1080}});

// Variants render the same shots with a few lines of the source changed.
const variants=plan.variants?.length?plan.variants:[null];
const picks=(plan.scenes||['.']).map(p=>new RegExp('^(?:'+p+')$'));
const chosen=S.filter(s=>picks.some(p=>p.test(s.name))&&(!only||only.test(s.name))).flatMap(s=>{const own=variants.filter(v=>!v?.only||new RegExp('^(?:'+v.only+')$').test(s.name));return own.length?own.map(v=>v?{...s,name:s.name+'-'+v.name,edits:v.edits}:s):[s]});
const cost=s=>((s.viewport||D).width*(s.viewport||D).height*(s.dsf||1)**2/1e6+.6)*(s.frames||1)+1.5;
const bins=Array.from({length:shards},()=>({load:0,list:[]}));
for(const s of [...chosen].sort((a,b)=>cost(b)-cost(a))){const bin=bins.reduce((a,b)=>b.load<a.load?b:a);bin.load+=cost(s);bin.list.push(s)}
const mine=bins[shard].list;
console.log('Shots in this job:',mine.map(s=>s.name).join(', ')||'none');
await mkdir(out,{recursive:true});
if(!mine.length)process.exit(0);

const basePath='/',server=await createDevServer(resolve('.'),{basePath});
await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
const url='http://127.0.0.1:'+server.address().port+basePath;
const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#283b48}canvas{display:block;width:100%;height:100%}</style><canvas id="scene"></canvas>';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle='+angle,'--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let failed=0;const reports=[];
for(const spec of mine){
 const started=Date.now(),context=await browser.newContext({viewport:spec.viewport||D,deviceScaleFactor:spec.dsf||1,serviceWorkers:'block'});
 const page=await context.newPage(),notes=[];page.setDefaultTimeout(400000);
 page.on('pageerror',e=>notes.push('pageerror '+e));page.on('console',m=>{if(['error','warning'].includes(m.type()))notes.push(m.type()+' '+m.text())});
 try{
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:fixture}));
  for(const file of new Set((spec.edits||[]).map(e=>e[0])))await page.route(url+file,async route=>{
   let text=(await readFile(file,'utf8')).replace(/\r\n/g,'\n');
   for(const [f,from,to] of spec.edits)if(f===file){if(text.split(from).length!==2)throw Error('variant text found '+(text.split(from).length-1)+' times: '+from);text=text.replace(from,()=>to)}
   await route.fulfill({contentType:'text/javascript; charset=utf-8',body:text});
  });
  await page.goto(url,{waitUntil:'load'});
  const result=await page.evaluate(async({spec,defaults})=>{
   const [{Renderer},{Run,STEP,route,height,surfaceWeights,clamp},{planCamera},{weatherAt}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js'),import('./src/camera.js'),import('./src/weather.js')]);
   const seed=spec.seed??1234;let random=seed;
   Math.random=()=>((random=Math.imul(random,1664525)+1013904223)>>>0)/4294967296;
   const canvas=document.querySelector('#scene'),run=new Run(seed,spec.gear||'board','zen'),proto=WebGL2RenderingContext.prototype;
   if(spec.translate)proto.deleteShader=()=>{};
   if(spec.noFloat){const real=proto.getExtension;proto.getExtension=function(name){return /color_buffer/.test(name)?null:real.call(this,name)}}
   // Find a stretch of the asked-for snow near the asked-for place.
   let z=spec.z;
   if(spec.surface)for(let k=0;k<900;k++){const m=surfaceWeights(route(z+k,seed),z+k,seed);if(m[spec.surface]>.85){z+=k;break}}
   const back=spec.surface?52:58;
   run.z=z-back;run.x=route(run.z,seed);run.distance=run.z;run.time=spec.runTime??37;run.speed=17;run.world.ensure(run.z);
   const opts={quality:'high',camera:spec.camera,timeOfDay:spec.timeOfDay||'auto',weather:spec.weather||(spec.timeOfDay&&spec.timeOfDay!=='auto'?'clear':'auto'),fx:true,lens:.7,reduced:!!spec.reduced,...defaults,...(spec.quality?{quality:spec.quality}:{}),...(spec.picture?{picture:spec.picture}:{})};
   const t0=performance.now(),renderer=new Renderer(canvas,opts),compile=performance.now()-t0;
   renderer.govern=()=>{};renderer.lastSeed=seed;if(!spec.soft){renderer.software=false;renderer.resize(true)}
   const g=renderer.gl,dt=STEP*2,style=spec.style||'carve';let camera=null,ev=[],step=0;
   const drive=()=>{
    const t=step*dt,left=z-run.z,settle=style==='carve'?1:clamp(left/9,0,1);
    const swing=style==='tuck'?.6:4.3,goal=route(run.z+run.speed*.62,seed)+swing*settle*Math.sin(t*2.05+(spec.phase??.4));
    const want=Math.atan2(goal-run.x,run.speed*.62);
    let steer=clamp(want*(spec.photo||spec.hold?3.2:1.35),-1,1),brake=false,jump=false,tuck=style==='tuck';
    if(style==='brake'&&left<7){brake=true;steer=.75}
    if(style==='land'&&left<16.5&&left>12&&!run.air&&!run.jumped){jump=true;run.jumped=true}
    return {steer,brake,jump,tuck};
   };
   const advance=draw=>{
    const c=drive();run.tick(STEP,c);run.tick(STEP,{...c,jump:false});step++;
    // Stand in for the riding agent's fields when asked, to see their effect.
    if(spec.flow!==undefined)run.flow=spec.flow;
    const events=run.drain();
    if(draw){renderer.render(run,dt,true,events);return}
    camera=planCamera(camera,run,dt,canvas.clientWidth/canvas.clientHeight,null,{view:spec.camera,reduced:!!spec.reduced});
    renderer.cameraState=camera;
    if(run.z>z-46)renderer.particlesStep(run,dt,true,events,weatherAt(run.z,seed,null,opts));
   };
   // Stand a few firs, a boulder and a marker in the lane, as the course does.
   const stand=z=>{
    const put=(type,dz,dx,scale,variant,radius)=>{const pz=z+dz,px=route(pz,seed)+dx,chunk=run.world.chunks.get(Math.floor(pz/48));run.world.ensure(z);const c=run.world.chunks.get(Math.floor(pz/48));c?.items.push({id:'lab:'+dz,type,x:px,z:pz,y:height(px,pz,seed),scale,variant,rot:dz,radius:0})};
    run.world.ensure(z-10);put('tree',9,1.9,.6,1);put('tree',15,-2.4,.72,3);put('rock',12.5,-.6,1.1,1);put('tree',26,.8,.6,2);if(spec.camera==='alpine')put('tree',40,-1.2,.6,4);put('marker',7,-2.2,1,0);
   };
   // A landing is caught a moment after touching down, an edge change just after the flick.
   if(style==='land'){let down=-1;const drain=run.drain.bind(run);run.drain=()=>{const e=drain();if(e.includes('land')||e.includes('trick'))down=0;return e};for(let k=0;k<2600&&down<(spec.after??7)&&!run.crashed;k++){if(down>=0)down++;advance(false)}}
   else if(style==='snap'){
    let was=0,since=-1,hard=0;const drain=run.drain.bind(run);
    run.drain=()=>{const e=drain(),side=Math.sign(run.edge);if(Math.abs(run.edge)>.6)hard=Math.sign(run.edge);if(hard&&side===-hard&&Math.abs(run.edge)>.22&&since<0&&run.z>z-20){run.side=side;run.lastSnap=.9;since=0;e.push('snap')}return e};
    for(let k=0;k<2600&&since<(spec.after??6)&&!run.crashed;k++){if(since>=0)since++;advance(false)}
   }
   else for(let k=0;k<2400&&run.z<z&&!run.crashed;k++)advance(false);
   // Moments are judged on a loaded edge.
   if(style==='carve'&&(spec.photo||spec.posts||spec.hold))for(let k=0,held=0;k<400&&held<16;k++){advance(false);held=Math.abs(run.edge)>.66?held+1:0}
   if(spec.posts)stand(run.z);
   const images=[],times=[],frames=spec.frames||1;
   if(spec.photo)renderer.photo={zoom:1,panX:run.x-(camera?.x??run.x),panZ:spec.camera==='alpine'?-10:-8.8,...spec.photo};
   for(let i=0;i<frames;i++){
    const at=performance.now();
    if(i||spec.frames)advance(true);else renderer.render(run,0,false);
    g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));
    images.push(canvas.toDataURL('image/png').split(',')[1]);times.push(Math.round(performance.now()-at));
   }
   const info=g.getExtension('WEBGL_debug_renderer_info');
   let steady=null;
   // The same frames with one part switched on and off in turn, in one page.
   if(spec.bench){
    const parts={lamp:['headlamp',()=>({at:[0,0,0],power:0,glow:0,toward:[0,1],posts:[]})],spray:['particlesStep',()=>{renderer.particles.length=0}]},[name,stub]=parts[spec.toggle]||['govern',()=>{}],real=renderer[name].bind(renderer),cost=[[],[]];
    advance(true);
    for(let i=0;i<spec.bench*2;i++){renderer[name]=i%2?stub:real;const at=performance.now();advance(true);g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));cost[i%2].push(performance.now()-at)}
    renderer[name]=real;const middle=a=>Math.round(a.sort((p,q)=>p-q)[a.length>>1]);steady={with:middle(cost[0]),without:middle(cost[1])};
   }
   // What Direct3D or Metal is given: are the branches around the shadow reads still branches?
   let translated=null;const debug=g.getExtension('WEBGL_debug_shaders');
   if(spec.translate&&debug)translated=g.getAttachedShaders(renderer.scene.p).map(s=>debug.getTranslatedShaderSource(s));
   return {images,times,steady,translated,compile:Math.round(compile),error:g.getError(),lost:g.isContextLost(),internal:[renderer.w,renderer.h],canvas:[canvas.width,canvas.height],samples:renderer.samples,hdr:renderer.hdr,gpu:info?g.getParameter(info.UNMASKED_RENDERER_WEBGL):'',
    x:run.x,z:run.z,speed:run.speed,edge:run.edge,particles:renderer.particles.length,lib:renderer.stats||null};
  },{spec,defaults:plan.options||{}});
  const {images,translated,...report}=result;
  if(translated)for(const [i,source] of translated.entries())await writeFile(out+'/'+spec.name+'-'+angle+'-'+i+'.txt',source);
  for(const [i,png] of images.entries())await writeFile(out+'/'+spec.name+(images.length>1?'-f'+i:'')+'.png',Buffer.from(png,'base64'));
  reports.push({name:spec.name,...report,notes,seconds:(Date.now()-started)/1000});
  console.log(spec.name,JSON.stringify({...report,seconds:(Date.now()-started)/1000}),notes.slice(0,6).join(' | '));
  if(report.error||report.lost||notes.some(n=>n.startsWith('pageerror')||n.startsWith('error')))failed++;
 }catch(error){failed++;reports.push({name:spec.name,failure:String(error),notes});console.error(spec.name,'FAILED',String(error).slice(0,3000),notes.slice(0,6).join(' | ').slice(0,3000))}
 finally{await context.close()}
}
await writeFile(out+'/report-'+shard+'.json',JSON.stringify(reports,null,1));
await browser.close();await new Promise(done=>server.close(done));
if(failed){console.error(failed+' shots reported problems');process.exitCode=1}

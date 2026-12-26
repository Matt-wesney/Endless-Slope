// Temporary: turnarounds and gameplay frames for the model work, rendered on
// GitHub by the real renderer. tools/models-lab.json picks the shots;
// SHARD/SHARDS spread them over jobs. Removed before the branch is merged.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createDevServer} from './serve.mjs';

const out='artifacts/models-lab',plan=JSON.parse(await readFile('tools/models-lab.json','utf8'));
await mkdir(out,{recursive:true});

if(process.env.MODE==='time'){
 // How long the sculpting takes while the game loads, and what it produces.
 const root=process.env.ROOT||'.',at=p=>import(pathToFileURL(resolve(root,p)).href);
 const {createModels}=await at('src/assets.js'),{createRiderParts}=await at('src/rider.js'),{addResortModels}=await at('src/resort.js'),{distantPine}=await at('src/landscape.js');
 const time=(name,make,n=7)=>{const all=[];let v;for(let i=0;i<n;i++){const a=performance.now();v=make();all.push(performance.now()-a)}console.log(root,name,'first',all[0].toFixed(0)+'ms','best',Math.min(...all).toFixed(0)+'ms');return v};
 const map=time('createModels',createModels);time('riders',()=>[createRiderParts(),createRiderParts({rider:'female'})]);time('resort',()=>addResortModels(new Map()));
 console.log(root,[...map].map(([k,v])=>k+' '+v.length/27).join(', '));
 for(let v=0;v<6;v++)if(!map.has('treeVista'+v))console.log(root,'vista'+v,distantPine(v).length/27);
 for(const rider of ['male','female'])console.log(root,rider,[...createRiderParts({rider})].map(([k,v])=>k+' '+v.length/27).join(', '));
 process.exit(0);
}

const {chromium}=await import('playwright-core');
const shard=Number(process.env.SHARD||0),shards=Number(process.env.SHARDS||1);
const Z={pines:80,meadow:860,basin:1560,granite:2220,outskirts:2840};
const S=[],add=(name,spec)=>S.push({name,...spec});
const six=k=>[0,1,2,3,4,5].map(v=>k+v);
// Turnarounds: one row of models, seen as the game sees them from above, then from three quarters and from the side.
const sheet=(name,keys,o={})=>{
 for(const [suffix,extra] of [['',{}],['-golden',{timeOfDay:'golden'}],['-night',{timeOfDay:'night'}]])add('sheet-'+name+suffix,{kind:'sheet',keys,...extra,...o});
};
sheet('trees',six('tree'));sheet('trees-mid',six('treeMid'));sheet('trees-lod',six('treeLOD'));sheet('trees-vista',six('treeVista'));
sheet('trees-b',[6,7,8,9,10,11].map(v=>'tree'+v));
sheet('trees-close',['tree0','tree1','tree2'],{metres:9.5,spacing:3.3});sheet('trees-close-b',['tree3','tree4','tree5'],{metres:9.5,spacing:3.3});
sheet('rocks',['rock0','rock1','rock2','rock3'],{metres:9.5,spacing:2.4,tall:1.5,yaw:0});
sheet('rocks-b',['rock0m','rock1m','rock2m','rock3m'],{metres:9.5,spacing:2.4,tall:1.5,yaw:.7});
sheet('rocks-far',['rockLOD0','rockLOD1','rockLOD2','rockLOD3'],{metres:9.5,spacing:2.4,tall:1.5,yaw:0});
sheet('deadfall',['log0','log1','stump0','stump1'],{metres:13,spacing:3.2,tall:2.4,yaw:1.1});
sheet('wild',['branch0','snag0','sapling0','rootplate0'],{metres:15,spacing:3.8,tall:3.6,yaw:1});
sheet('props',['marker0','lantern0','sign0','cairn0','tuft0','snowman0'],{metres:11,spacing:1.8,tall:2.6});
sheet('flags',['marker0','marker1','marker2','marker0'],{metres:9,spacing:2.2,tall:3,spin:1.5708});
sheet('lips',['lip0g3','lip1g3','lip2g3'],{metres:26,spacing:9,tall:3.4});
sheet('slide',['logslide0g3','rail0g3'],{metres:26,spacing:8,tall:3});
sheet('kicker',['kicker0g3','kicker1g3'],{metres:26,spacing:10,tall:4.4});
sheet('cabins',['cabin0','rest0','rest1','wayboard0'],{metres:30,spacing:7.4,tall:6});
sheet('resort',['liftTower0','chalet0','chalet1','bellTower0'],{metres:46,spacing:11.5,tall:15});
sheet('peaks',['serac0','buttress0'],{metres:33,spacing:13,tall:10,yaw:.3,flag:-2});
// The same tree at every level of detail, at the size it is seen.
for(const v of [0,1,2,3,4,5])add('handover-'+v,{kind:'sheet',keys:['tree'+v,'treeMid'+v,'treeLOD'+v,'treeVista'+v]});
for(const camera of ['classic','alpine']){
 for(const region of Object.keys(Z))for(const timeOfDay of ['day','golden','blue','night'])add(camera+'-'+region+'-'+timeOfDay,{kind:'game',camera,z:Z[region],timeOfDay});
 for(const region of Object.keys(Z))add(camera+'-'+region+'-snow',{kind:'game',camera,z:Z[region],timeOfDay:'day',weather:'snow'});
 for(const region of ['pines','meadow','outskirts'])add(camera+'-'+region+'-close',{kind:'game',camera,z:Z[region],timeOfDay:'day',photo:{zoom:1.65}});
 for(const quality of ['low','medium','ultra'])add(camera+'-pines-day-'+quality,{kind:'game',camera,z:Z.pines,timeOfDay:'day',quality});
 for(const [k,z] of [['a',330],['b',480],['c',3020],['d',3180]])add(camera+'-forest-'+k,{kind:'game',camera,z,timeOfDay:'day'});
 add(camera+'-pines-dsf1',{kind:'game',camera,z:Z.pines,timeOfDay:'day',dsf:1});
 add(camera+'-mobile-day',{kind:'game',camera,z:Z.pines,timeOfDay:'day',viewport:{width:390,height:844},quality:'medium'});
}
for(const rider of ['male','female'])for(const gear of ['board','ski'])for(const timeOfDay of ['day','night'])add('rider-'+rider+'-'+gear+'-'+timeOfDay,{kind:'rider',rider,gear,timeOfDay});
add('stats',{kind:'stats'});
// Places on the merged trail, for seed 1234: short approaches to lips, logs and flag rows.
for(const camera of ['classic','alpine'])for(const [place,z] of Object.entries({lip0:115,lip2:1365,lip2b:2537,log:225,logb:1091,'flags-a':428,'flags-b':1585,'flags-c':3215}))for(const timeOfDay of ['day','golden','blue','night'])add(camera+'-'+place+'-'+timeOfDay,{kind:'game',camera,z,timeOfDay,back:20});
// With what stands in the lane outside Zen: boulders in the forest, the basin and the pass.
for(const [place,z] of Object.entries({rocks:334,rocksb:1476,rocksc:2126,trees:512,logs:2224}))for(const timeOfDay of ['day','golden','night']){
 for(const camera of ['classic','alpine'])add(camera+'-'+place+'-'+timeOfDay,{kind:'game',camera,z,timeOfDay,back:16,mode:'endless'});
 add('classic-mobile-'+place+'-'+timeOfDay,{kind:'game',camera:'classic',z,timeOfDay,back:16,mode:'endless',viewport:{width:390,height:844},quality:'medium'});
}
for(const [place,z] of Object.entries({lip0:115,log:225,'flags-a':428}))for(const timeOfDay of ['day','night'])add('classic-mobile-'+place+'-'+timeOfDay,{kind:'game',camera:'classic',z,timeOfDay,back:20,viewport:{width:390,height:844},quality:'medium'});
const all=[...S,...S.map(s=>({...s,name:'before-'+s.name,from:'before'})),...S.map(s=>({...s,name:'merged-'+s.name,from:'merged'}))];
const picks=(plan.shots||[]).map(p=>new RegExp('^(?:'+p+')$'));
const chosen=all.filter(s=>picks.some(p=>p.test(s.name)));
const area=s=>(s.viewport||{width:1280,height:800}).width*(s.viewport||{width:1280,height:800}).height*(s.dsf||2)**2/1e6;
const cost=s=>s.kind==='sheet'?16:s.kind==='rider'?26:s.kind==='stats'?30:area(s)*(s.camera==='alpine'?7:4.5)+3;
const bins=Array.from({length:shards},()=>({load:0,list:[]}));
for(const s of [...chosen].sort((a,b)=>cost(b)-cost(a))){const bin=bins.reduce((a,b)=>b.load<a.load?b:a);bin.load+=cost(s);bin.list.push(s)}
const mine=bins[shard].list;
console.log('Shots in this job:',mine.map(s=>s.name).join(', ')||'none');
if(!mine.length)process.exit(0);

const servers={};
const serve=async root=>{
 const server=await createDevServer(resolve(root),{basePath:'/'});
 await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done)});
 return {server,url:'http://127.0.0.1:'+server.address().port+'/',root};
};
servers.now=await serve('.');for(const other of ['before','merged'])if(existsSync(other))servers[other]=await serve(other);
const fixture='<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#283b48}canvas{display:block;width:100%;height:100%}</style><canvas id="scene"></canvas>';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
let failed=0;
for(const spec of mine){
 const from=servers[spec.from||'now'],started=Date.now(),notes=[];
 const viewport=spec.kind==='sheet'?{width:1500,height:500}:spec.kind==='stats'?{width:320,height:200}:spec.kind==='rider'?{width:500,height:500}:spec.viewport||{width:1280,height:800};
 const context=await browser.newContext({viewport,deviceScaleFactor:spec.kind!=='game'?1:spec.dsf||2,serviceWorkers:'block'});
 const page=await context.newPage();page.setDefaultTimeout(400000);
 page.on('pageerror',e=>notes.push('pageerror '+e));page.on('console',m=>{if(['error','warning'].includes(m.type()))notes.push(m.type()+' '+m.text())});
 try{
  await page.route(from.url,route=>route.fulfill({contentType:'text/html',body:fixture}));
  // Judge the models at the resolution the picture is moving to: no pixel grid, no dither ladder.
  await page.route('**/src/renderer.js',async route=>route.fulfill({contentType:'text/javascript',body:(await readFile(resolve(from.root,'src/renderer.js'),'utf8')).replace('const LINES=380','const LINES=1e6').replace('f.levels||44','f.levels||255')}));
  await page.goto(from.url,{waitUntil:'load'});
  const result=await page.evaluate(async spec=>{
   const [{Renderer},{Run,STEP,route,height,clamp},{planCamera},{lookAt,perspective,ortho,mul},{weatherAt}]=await Promise.all([import('./src/renderer.js'),import('./src/world.js'),import('./src/camera.js'),import('./src/math.js'),import('./src/weather.js')]);
   const seed=spec.seed??1234,canvas=document.querySelector('#scene');
   let random=seed;Math.random=()=>((random=Math.imul(random,1664525)+1013904223)>>>0)/4294967296;
   const options={quality:spec.quality||'high',camera:spec.camera||'classic',timeOfDay:spec.timeOfDay||'day',weather:spec.weather||'clear',rider:spec.rider,fx:true,lens:.45};
   const renderer=new Renderer(canvas,options),g=renderer.gl;renderer.govern=()=>{};
   const drawn=renderer.draw.bind(renderer);let frame=null;
   renderer.draw=f=>{frame=f;if(!renderer.hold)drawn(f)};
   // Count what the GPU is asked to draw, by pass.
   let program=null,tally=null;
   const use=g.useProgram.bind(g);g.useProgram=p=>{program=p;use(p)};
   for(const name of ['drawArrays','drawArraysInstanced']){const fn=g[name].bind(g);g[name]=(...a)=>{if(tally&&a[0]===g.TRIANGLES&&a[2]>3){const n=a[2]/3*(a[3]??1);if(program===renderer.depth.p)tally.shadow+=n;else if(program===renderer.scene.p)tally.scene+=n}fn(...a)}}
   const count=fn=>{tally={shadow:0,scene:0};fn();const t=tally;tally=null;return t};
   // Drive to the place like a player, so the rider is caught mid-turn.
   const ride=(to,{gear='board',back=58,style='carve',mode='zen'}={})=>{
    const run=new Run(seed,gear,mode);run.z=to-back;run.x=route(run.z,seed);run.distance=run.z;run.time=37;run.speed=17;run.world.ensure(run.z);
    const dt=STEP*2;let camera=null,step=0;
    for(let k=0;k<2400&&run.z<to&&!run.crashed;k++){
     const left=to-run.z,swing=style==='tuck'?.6:4.3,goal=route(run.z+run.speed*.62,seed)+swing*Math.sin(step*dt*2.05+.4);
     let steer=clamp(Math.atan2(goal-run.x,run.speed*.62)*1.35,-1,1),brake=false,jump=false;
     if(style==='brake'&&left<7){brake=true;steer=.75}
     if(style==='air'&&left<9&&left>7.4&&!run.air)jump=true;
     run.tick(STEP,{steer,brake,jump,tuck:style==='tuck'||style==='air'});run.tick(STEP,{steer,brake,tuck:style==='tuck'||style==='air'});step++;
     const events=run.drain();camera=planCamera(camera,run,dt,canvas.clientWidth/canvas.clientHeight,null,{view:options.camera});
     renderer.cameraState=camera;if(run.z>to-40)renderer.particlesStep(run,dt,true,events,weatherAt(run.z,seed,null,options));
    }
    // Obstacles stand in the lane of the merged trail: if one got in the way, just stand there.
    if(run.crashed||run.z<to-1){const still=new Run(seed,gear,mode);still.z=to;still.x=route(to,seed);still.distance=to;still.time=37;still.speed=17;still.world.ensure(to);renderer.cameraState=null;return {run:still,camera:null}}
    return {run,camera};
   };
   const png=()=>canvas.toDataURL('image/png').split(',')[1];
   const report={images:{},triangles:{}};
   if(spec.kind==='game'){
    const {run,camera}=ride(spec.z,{back:spec.back,mode:spec.mode});
    if(spec.photo)renderer.photo={zoom:1,panX:run.x-(camera?.x??run.x),panZ:spec.camera==='alpine'?-10:-6,...spec.photo};
    report.triangles[spec.name]=count(()=>renderer.render(run,0,false));
    report.images['']=png();
   }else if(spec.kind==='rider'){
    // The rider as played, cut from a full frame at its true size, then a slow walk around it.
    const board=document.createElement('canvas');board.width=1500;board.height=1500;const ctx=board.getContext('2d');ctx.fillStyle='#223';ctx.fillRect(0,0,1500,1500);ctx.imageSmoothingEnabled=false;
    const setup=(view,run)=>{options.camera=view;renderer.settings({camera:view});renderer.cameraState=null;renderer.hold=true;renderer.render(run,0,false);renderer.hold=false};
    const window_=(run,rows)=>{
     const vp=frame.camera.vp,p=[run.x,height(run.x,run.z,seed)+run.air+1.2,run.z,1],c=r=>p.reduce((s,v,i)=>s+v*vp[4*i+r],0),x=c(0)/c(3),y=c(1)/c(3),s=rows/canvas.height,m=new Float32Array(vp);
     for(let i=0;i<4;i++){m[4*i]=s*(vp[4*i]-x*vp[4*i+3]);m[4*i+1]=s*(vp[4*i+1]-y*vp[4*i+3])}
     drawn({...frame,camera:{...frame.camera,vp:m,lensScale:frame.camera.lensScale*s},post:{...frame.post,dof:0}});
    };
    const sharp=on=>{renderer.scale=on?.5:1;renderer.resize(true)},half=canvas.width/2;
    let col=0;
    for(const style of ['carve','tuck','brake','air']){
     options.camera='classic';renderer.settings({camera:'classic'});const {run}=ride(860,{gear:spec.gear,style});
     setup('classic',run);sharp(true);window_(run,1600);ctx.drawImage(canvas,half-62,half-62,125,125,col*375,0,375,375);
     sharp(false);window_(run,800);ctx.drawImage(canvas,half-93,half-62,187,125,col*375,375,187,125);
     setup('alpine',run);sharp(true);window_(run,1600);ctx.drawImage(canvas,half-93,half-62,187,125,col*375+188,375,187,125);sharp(false);
     const aim=[run.x,height(run.x,run.z,seed)+run.air+1.15,run.z];let row=0;
     for(const [angle,up] of [[.35,1.1],[2.6,1.3]]){
      const eye=[aim[0]+Math.sin(run.heading+angle)*6.4,aim[1]+up,aim[2]+Math.cos(run.heading+angle)*6.4],p=perspective(Math.PI/6,1,.1,1400);
      drawn({...frame,camera:{...frame.camera,eye,aim,up:[0,1,0],vp:mul(p,lookAt(eye,aim,[0,1,0])),lensScale:p[5]},post:{...frame.post,dof:0}});
      ctx.imageSmoothingEnabled=true;ctx.drawImage(canvas,62,0,375,500,col*375,500+row*500,375,500);ctx.imageSmoothingEnabled=false;row++;
     }
     col++;
    }
    report.images['']=board.toDataURL('image/png').split(',')[1];
   }else if(spec.kind==='stats'){
    for(const camera of ['classic','alpine'])for(const quality of ['low','medium','high','ultra'])for(const [name,z] of [['pines',80],['meadow',860],['basin',1560],['granite',2220],['outskirts',2840]]){
     renderer.settings({camera,quality});options.camera=camera;const run=new Run(seed,'board','zen');run.z=z;run.x=route(z,seed);run.speed=17;run.time=37;run.world.ensure(z);renderer.cameraState=null;
     const t=count(()=>renderer.render(run,0,false));const by={};
     for(const [key,m] of renderer.modelMeshes){const k=key.replace(/\d.*$/,'');by[k]??=[0,0];by[k][0]+=m.n;by[k][1]+=m.n*m.count/3}
     report.triangles[camera+' '+quality+' '+name]={...t,models:Object.fromEntries(Object.entries(by).sort((a,b)=>b[1][1]-a[1][1]).slice(0,7)),forest:renderer.forestMesh&&camera==='alpine'?[renderer.forestMesh.n,renderer.forestMesh.n*renderer.forestMesh.count/3]:null};
    }
   }else{
    // Turnaround on a real slope with everything else cleared away.
    const keys=spec.keys.filter(k=>{try{return !!renderer.modelData.get(k)}catch{return false}}),n=keys.length,missing=spec.keys.filter(k=>!keys.includes(k));
    const run=new Run(seed,'board','zen');run.z=860;run.x=route(860,seed);run.time=37;run.speed=0;run.world.ensure(run.z);
    for(const c of run.world.chunks.values())c.items=[];
    for(const m of [...renderer.riders.male.values(),...renderer.riders.female.values()])m.draw=()=>{};
    const spacing=spec.spacing??4.1,tall=spec.tall??5.6,metres=spec.metres??spacing*6+.6,at=k=>[run.x+(k-(n-1)/2)*spacing,run.z+9];
    keys.forEach((key,k)=>{const [x,z]=at(k);run.world.chunks.get(Math.floor(z/48)).items.push({id:'lab'+k,type:/^tree/.test(key)?'tree':/^(fox|hare)/.test(key)?'fox':/^sapling/.test(key)?'sapling':'lab',model:key,variant:0,x,z,y:height(x,z,seed),scale:spec.scale??1,rot:(spec.yaw??.55)+(spec.spin||0)*k,radius:0})});
    const [cx,cz]=[run.x,run.z+9],cy=height(cx,cz,seed),aspect=canvas.width/canvas.height;
    const rows=[],shoot=(view,eye,aim,up,projection)=>{
     renderer.settings({camera:view});renderer.cameraState=null;renderer.hold=true;renderer.render(run,0,false);renderer.hold=false;
     drawn({...frame,camera:{...frame.camera,eye,aim,up,vp:mul(projection,lookAt(eye,aim,up)),lensScale:projection[5]},post:{...frame.post,dof:0}});
     const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;c.getContext('2d').drawImage(canvas,0,0);rows.push(c);
    };
    const mid=[cx,cy+tall*.42,cz],h=metres/aspect;
    shoot('classic',[mid[0],mid[1]+62,mid[2]+29],mid,[0,0,-1],ortho(metres,h,.1,180));
    // Long lenses, as an art review would use: little perspective, true proportions.
    const fov=.22,far=h/2/Math.tan(fov/2),lens=perspective(fov,aspect,1,1400);
    shoot('alpine',[mid[0]+far*.10,mid[1]+far*.50,mid[2]+far*.86],mid,[0,1,0],lens);
    shoot('alpine',[mid[0],mid[1]+far*.10,mid[2]+far*.995],mid,[0,1,0],lens);
    const board=document.createElement('canvas');board.width=canvas.width;board.height=canvas.height*rows.length;rows.forEach((c,i)=>board.getContext('2d').drawImage(c,0,i*canvas.height));
    report.images['']=board.toDataURL('image/png').split(',')[1];report.missing=missing;
    for(const key of keys)report.triangles[key]=renderer.modelData.get(key).length/27;
   }
   report.error=g.getError();report.lost=g.isContextLost();report.size=[renderer.w,renderer.h,renderer.samples];
   return report;
  },spec);
  const {images,...report}=result;
  for(const [suffix,data] of Object.entries(images))await writeFile(out+'/'+spec.name+suffix+'.png',Buffer.from(data,'base64'));
  console.log(spec.name,((Date.now()-started)/1000).toFixed(1)+'s',spec.kind==='stats'?'':JSON.stringify(report),notes.slice(0,5).join(' | ').slice(0,1800));
  if(spec.kind==='stats')for(const [k,v] of Object.entries(report.triangles))console.log(spec.name,k,JSON.stringify(v));
  if(report.error||report.lost||notes.some(n=>/^(pageerror|error)/.test(n)))failed++;
 }catch(error){failed++;console.error(spec.name,'FAILED',String(error).slice(0,3000),notes.slice(0,6).join(' | ').slice(0,3000))}
 finally{await context.close()}
}
await browser.close();for(const s of Object.values(servers))await new Promise(done=>s.server.close(done));
if(failed){console.error(failed+' shots reported problems');process.exitCode=1}

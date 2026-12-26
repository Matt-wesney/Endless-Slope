// Temporary: the whole game as shipped (app, riding, renderer), ridden by a bot, one drawn frame per picture.
import http from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.'),out='artifacts/play-lab',MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.ico':'image/x-icon','.mp3':'audio/mpeg'};
await mkdir(out,{recursive:true});
const HOOK=`
window.__lab={
 get run(){return run},get renderer(){return renderer},get state(){return state},get mode(){return mode},get base(){return base},walk(on){walkMode(base,on)},enter(){enterLodge({id:1,x:run.x,z:run.z,y:0,rot:0,scale:1})},
 // The same ticks, events and figures as a real frame, without drawing it.
 ride(goal,warm=1.6,limit=400){
  const bot=window.__bot(run),seen=[];let n=0,left=Infinity,camera=null;
  while(state==='playing'&&n<limit*60&&left>0){
   if(left===Infinity&&goal(run,n/60))left=Math.round(warm*60);
   const c=bot(run);run.tick(STEP,c);const ev=run.drain();window.__clock+=STEP*1000;events(ev);seen.push(...ev);trail.sample(run);n++;
   if(left<Infinity){left--;camera=window.__plan(camera,run,STEP,renderer.w/renderer.h,null,{view:renderer.cameraMode,reduced:renderer.reduced});if(renderer.particlesStep)renderer.particlesStep(run,STEP,true,ev,renderer.currentWeather||undefined)}
   if(run.crashed||run.finished)break;
   if(n%6===0){if(toastUntil&&window.__clock>toastUntil){$('toast').classList.remove('visible');toastUntil=0}if(regionUntil&&window.__clock>regionUntil){$('region-sign').classList.remove('visible');regionUntil=0}updateHUD();tellNews();const b=biome(run.z);if(b!==lastRegion&&!run.park&&!toastUntil){announceRegion(REGIONS[b]);lastRegion=b}}
  }
  updateHUD();lastTime=window.__clock;renderer.cameraState=camera;const count={};for(const e of seen)count[e]=(count[e]||0)+1;
  return {metres:Math.round(run.distance),seconds:Math.round(run.time),score:Math.round(run.score),speed:+run.speed.toFixed(1),lives:run.lives,crashed:run.crashed,air:+run.air.toFixed(2),flow:run.flow,line:run.line,trick:run.trickPreview?.name,events:count};
 }
};
requestAnimationFrame(boot);`;
const server=http.createServer(async(q,s)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';
 try{let data=await readFile(join(root,p));if(p==='/src/app.js'){const text=data.toString();if(!text.includes('\nrequestAnimationFrame(boot);'))throw Error('hook');data=text.replace('\nrequestAnimationFrame(boot);',HOOK)}
  s.writeHead(200,{'Content-Type':MIME[extname(p)]||'application/octet-stream'});s.end(data)}catch(e){s.writeHead(e.message==='hook'?500:404);s.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const report=[];
const VIEW={desktop:{width:1280,height:800},sharp:{width:1280,height:800,scale:2},phone:{width:390,height:844,touch:true},landscape:{width:844,height:390,touch:true},mini:{width:320,height:568,touch:true},compact:{width:1000,height:650},small:{width:375,height:667,touch:true},side:{width:667,height:375,touch:true},low:{width:1280,height:560},figure:{width:720,height:720,scale:1.5}};
async function open(view,settings={}){
 const v=VIEW[view],context=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:v.scale||(v.touch?2:1),hasTouch:!!v.touch,isMobile:!!v.touch,serviceWorkers:'block'}),page=await context.newPage();
 page.setDefaultTimeout(300000);page.on('pageerror',e=>report.push(view+' PAGE ERROR '+(e.stack||e.message).slice(0,900)));page.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall|swiftshader/i.test(m.text()))report.push(view+' '+m.type()+' '+m.text().slice(0,900))});
 await context.addInitScript(settings=>{
  localStorage.setItem('endless-slope.settings',JSON.stringify({audio:false,cameraRevision:1,camera:'classic',quality:'high',display:true,...settings}));
  localStorage.setItem('endless-slope.best',String(settings.best||4310));
  window.__clock=1000;performance.now=()=>window.__clock;const queue=[];window.requestAnimationFrame=f=>queue.push(f);window.cancelAnimationFrame=()=>{};
  window.__pump=ms=>{window.__clock+=ms;for(const f of queue.splice(0))f(window.__clock)};
  // A tidy rider: swings down the trail, looks thirty metres ahead and steers round what is there.
  window.__bot=run=>{let hold=0,plan=0,t=0;
   return r=>{t+=1/60;const w=window.__world,x0=w.route(r.z+r.speed*.7,r.seed),swing=window.__style?.swing??4.2,want=swing*Math.sin(t*1.9);
    if(hold<=0){hold=6;let best=1e9;const near=r.world.nearby(r.x,r.z+22,44),items=near.filter(o=>w.solid(o)&&o.z>r.z+1&&o.z<r.z+34);
     // The next flag, or the lip or log it was told to look for, taken along its own line.
     const seek=window.__style?.seek,ride=seek&&near.filter(o=>o.type===seek&&o.z>r.z-1&&o.z<r.z+44).sort((a,b)=>a.z-b.z)[0],flag=near.filter(o=>o.type==='marker'&&!r.collected?.has(o.id)&&o.z>r.z+3&&o.z<r.z+26).sort((a,b)=>a.z-b.z)[0];
     const aim=ride?ride.x-Math.sin(ride.rot)*Math.max(0,ride.z-r.z-r.speed*.5):flag?flag.x:null;
     for(let k=-12;k<=12;k+=1){const x=x0+k;let cost=(aim===null?Math.abs(k-want)*.5:Math.min(9,Math.abs(x-aim))*(ride?2.4:1.1))+Math.abs(x-r.x)*.12;for(const o of items){const f=Math.min(1,(o.z-r.z)/(r.speed*.9)),px=r.x+(x-r.x)*f,gap=Math.abs(px-o.x)-(w.reach(o)+.9);if(gap<0)cost+=60*(1-(o.z-r.z)/40)-gap*6}if(cost<best){best=cost;plan=x}}}hold--;
    const error=plan-r.x,steer=Math.max(-1,Math.min(1,error*.55-(r.vx||0)*.12));let jump=false,tuck=!!window.__style?.tuck,brake=false;
    if(window.__style?.act)({jump=jump,tuck=tuck,brake=brake}=window.__style.act(r,t)||{});
    return {steer,jump,tuck,brake}}};
 },settings);
 await page.goto(url+'?seed='+(settings.seed||1234));
 await page.evaluate(async()=>{const w=await import('/src/world.js');window.__plan=(await import('/src/camera.js')).planCamera;window.__world={route:w.route,solid:o=>o.radius>0,reach:o=>o.radius}});
 for(let i=0;i<4000&&!(await page.evaluate(()=>['true','error'].includes(document.body.dataset.ready)));i++){await page.evaluate(()=>window.__pump(16));await new Promise(r=>setTimeout(r,50))}
 page.view=view;page.pump=(ms=33)=>page.evaluate(ms=>window.__pump(ms),ms);
 page.shot=async(name,note='',wait=650,lossless=view==='sharp'&&name.startsWith('studio'))=>{await new Promise(r=>setTimeout(r,wait));await page.screenshot({path:out+'/'+view+'-'+name+(lossless?'.png':'.jpg'),...(lossless?{}:{type:'jpeg',quality:92})});report.push(view+' '+name+' '+(typeof note==='string'?note:JSON.stringify(note)))};
 // Ride until a test on the run is met, then draw one frame.
 page.ride=async(name,goal,{warm=1.6,style='null'}={})=>{const info=await page.evaluate(([goal,warm,style])=>{window.__style=eval('('+style+')');return window.__lab.ride(eval('('+goal+')'),warm)},[goal,warm,style]);for(let i=0;i<3;i++)await page.pump();await page.shot(name,info);return info};
 // However the ride ended: a rider still up is paused first and then ends the run, a crash leads to the results by itself.
 page.finish=async()=>{
  if(await page.evaluate(()=>window.__lab.state==='playing'&&!window.__lab.run.crashed)){await page.keyboard.press('Escape');await page.pump(200);await page.shot('pause');await page.click('#end-run')}
  for(let i=0;i<240&&await page.evaluate(()=>window.__lab.state!=='results');i++)await page.pump(33);
  await page.pump();await new Promise(r=>setTimeout(r,3200));await page.shot('results');
 };
 page.done=()=>context.close();return page;
}
// Draws the rider or a thing alone, from any side, on a plain ground.
async function still(p){
  await p.evaluate(async()=>{document.querySelector('.ui').style.visibility='hidden';const {ortho,lookAt,mul}=await import('/src/math.js'),r=window.__lab.renderer,draw=r.draw.bind(r),none=new Float32Array();
   r.draw=f=>{const s=window.__studio;if(!s)return draw(f);const aim=s.aim||[f.riderLine[0],f.riderLine[1]+(s.dy||0),f.riderLine[2]],D=30,a=s.yaw*Math.PI/180,b=s.pitch*Math.PI/180,eyeOffset=[Math.sin(a)*Math.cos(b)*D,Math.sin(b)*D,Math.cos(a)*Math.cos(b)*D],eye=aim.map((v,i)=>v+eyeOffset[i]),ratio=r.w/r.h,near=D-(s.deep||4),far=D+(s.deep||4),projection=ortho(s.vh*ratio,s.vh,near,far),vp=mul(projection,lookAt(eye,aim,[0,1,0]));
    const keep=[r.chunkMeshes,r.modelMeshes,r.guestMeshes,r.landscapeMesh,r.forestMesh];r.chunkMeshes=r.guestMeshes=new Map();r.landscapeMesh=r.forestMesh=null;if(!s.models)r.modelMeshes=new Map();
    draw({...f,clear:s.clear||[0,.10,0],recovery:0,sky:null,sprites:{soft:none,glow:none},camera:{...f.camera,eye,aim,eyeOffset,vp,vh:s.vh,halfWidth:s.vh*ratio/2,near,far,lensScale:projection[5],projectionKind:'orthographic',up:[0,1,0]},post:{...f.post,mist:0,lens:0,dof:0,flare:0}});
    [r.chunkMeshes,r.modelMeshes,r.guestMeshes,r.landscapeMesh,r.forestMesh]=keep};
   window.__pose=(controls,seconds)=>{const run=window.__lab.run;for(let i=0;i<Math.round(seconds*60);i++){run.tick(1/60,controls(run,i/60));window.__lab.trail?.sample?.(run)}run.drain();return {air:+run.air.toFixed(2),edge:+(run.edge||0).toFixed(2),speed:+run.speed.toFixed(1),down:!!(run.recovery>0||run.fall)}};
   window.__still=s=>{window.__studio=s;r.render(window.__lab.run,0,false)}});
}
// Riders set in a pose by hand: [name, rider, fields of the run, yaw, pitch, height in view, lift of the aim].
async function figures(view,list,clear=[.10,.09,.16]){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:42,fx:false,quality:'ultra'});await p.click('#zen');await p.pump();await still(p);
 await p.evaluate(()=>window.__lab.ride(r=>r.distance>130&&!r.air&&!(r.recovery>0)&&r.world.nearby(r.x,r.z+4,12).filter(o=>o.radius>0&&Math.abs(o.x-r.x)<6).length===0,0));
 for(const [name,rider,fields,yaw,pitch,vh=3.3,dy=.05] of list){await p.evaluate(([rider,fields,s])=>{const r=window.__lab.renderer,run=window.__lab.run;r.rider=rider;Object.assign(run,{gear:'board',edge:0,flex:0,tuck:0,land:0,rise:0,air:0,vy:0,speed:20,time:.55,flip:0,spin:0,grind:null,brakeBlend:0,brakeSide:1,grabBlend:0,grabCurrent:'',grabStyle:'',switchRiding:false,railBalance:0,recovery:0},fields);window.__still(s)},[rider,fields,{yaw,pitch,vh,dy,clear}]);await p.shot(name,'',60)}
 await p.done()}
const GRAB=(grabCurrent,gear='board')=>({gear,air:2,grabBlend:1,grabCurrent}),M='male',F='female';
const at=m=>`r=>r.distance>${m}`,HOP='{act:(r,t)=>({jump:!r.air&&r.speed>11&&Math.sin(t*1.3)>.995,tuck:r.air>.4&&!(r.vy<-2)})}';
const FLOWS={
 // Both riders in the lodge: at the door, on the sofa, walking, by the fire and with the cat.
 async lodge(view){const p=await open(view,{timeOfDay:'day',weather:'clear'});await p.pump();await p.evaluate(()=>{const r=window.__lab.renderer;for(const k of ['render','renderRoom']){const f=r[k].bind(r);r[k]=(...a)=>window.__skip?undefined:f(...a)}});const run=async(n,ms=33)=>{await p.evaluate(([n,ms])=>{window.__skip=true;for(let i=1;i<n;i++)window.__pump(ms);window.__skip=false},[n,ms]);await p.pump(ms)};
  await p.evaluate(()=>{document.querySelector('.ui').style.opacity='0'});await p.shot('lodge-home','',900);
  await p.evaluate(()=>window.__lab.walk(true));await run(6);for(const [name,key,n] of [['away','KeyW',16],['side','KeyD',14],['back','KeyS',20]]){await p.keyboard.down(key);await run(n);await p.shot('lodge-walk-'+name,'',120);await p.keyboard.up(key)}
  await p.evaluate(()=>document.querySelector('#walk-view').click());await run(40);await p.shot('lodge-cutaway','',300);await p.evaluate(()=>document.querySelector('#walk-view').click());
  await p.evaluate(()=>{window.__lab.walk(false);document.querySelector('#zen').click()});await run(3);await p.evaluate(()=>window.__lab.enter());await run(12);await p.shot('lodge-visit','',200);
  for(const id of ['cat','cocoa','warm']){await p.evaluate(id=>document.querySelector('#lodge-'+id).click(),id);await run(26);await p.shot('lodge-'+id,'',120);await run(50)}
  await p.done()},
 // The grounds of the lodge, through its windows and from above, by day and in the light it opens with.
 async yard(view){for(const time of ['auto','day']){const p=await open(view,{timeOfDay:time,weather:time==='day'?'clear':'auto'});await p.pump();
  await p.evaluate(()=>{document.querySelector('.ui').style.opacity='0';const r=window.__lab.renderer,f=r.renderRoom.bind(r);r.renderRoom=(...a)=>window.__skip?undefined:f(...a)});await p.shot('yard-'+time+'-home','',300);
  await p.evaluate(()=>window.__lab.walk(true));const step=async()=>{await p.evaluate(()=>{window.__skip=true;for(let i=0;i<40;i++)window.__pump(33);window.__skip=false});await p.pump()};await step();await p.shot('yard-'+time+'-walk','',200);
  await p.evaluate(()=>document.querySelector('#walk-view').click());await step();await p.shot('yard-'+time+'-above','',300);await p.done()}},
 async jumps(view){const s={switchRiding:true};await figures(view,[['Melon',-120],['Melon',-140],['Melon',-100],['Tail grab',-100],['Tail grab',-120],['Tail grab',-80],['Indy',-140],['Indy',-120]].map(([g,yaw])=>['studio-'+g.split(' ')[0].toLowerCase()+yaw,M,{...GRAB(g),...s},yaw,18,3.3]),[0,.10,0])},
 async board(view){await figures(view,[
  ['b-indy-a',M,GRAB('Indy'),-28,34],['b-indy-b',M,GRAB('Indy'),40,20],['b-indy-c',M,GRAB('Indy'),170,30],['b-indy-d',M,GRAB('Indy'),-90,12],
  ['b-melon-a',M,GRAB('Melon'),-28,34],['b-melon-b',M,GRAB('Melon'),60,16],['b-melon-c',M,GRAB('Melon'),200,30],['b-tail-a',M,GRAB('Tail grab'),-28,30],['b-tail-b',M,GRAB('Tail grab'),80,14],['b-tail-c',M,GRAB('Tail grab'),190,30],
  ['b-straight-a',M,{},-28,20],['b-straight-b',M,{},150,24],['b-tuck-a',M,{tuck:1,speed:26},-28,30],['b-tuck-b',M,{tuck:1,speed:26},70,14],['b-left',M,{edge:-1,flex:1,speed:24},-20,30],['b-right',M,{edge:1,flex:1,speed:24},20,30],['b-brake',M,{brakeBlend:1},0,30],['b-air',M,{air:1.4,vy:3},-28,26]])},
 async skis(view){const s={gear:'ski'};await figures(view,[
  ['s-safety-a',F,GRAB('Safety','ski'),-28,34],['s-safety-b',F,GRAB('Safety','ski'),60,14],['s-safety-c',F,GRAB('Safety','ski'),170,30],['s-japan-a',F,GRAB('Japan','ski'),-28,34],['s-japan-b',F,GRAB('Japan','ski'),-80,14],['s-japan-c',F,GRAB('Japan','ski'),200,30],
  ['s-tail-a',F,GRAB('Tail grab','ski'),-28,30],['s-tail-b',F,GRAB('Tail grab','ski'),80,12],['s-tail-c',F,GRAB('Tail grab','ski'),160,30],
  ['s-straight-a',F,s,-28,20],['s-straight-b',F,s,160,24],['s-tuck-a',F,{...s,tuck:1,speed:26},-28,28],['s-tuck-b',F,{...s,tuck:1,speed:26},85,12],['s-left',F,{...s,edge:-1,flex:1,speed:24},-20,30],['s-right',F,{...s,edge:1,flex:1,speed:24},20,30],['s-brake',F,{...s,brakeBlend:1},0,30],['s-air',F,{...s,air:1.4,vy:3},-28,26],['s-land',F,{...s,land:1},40,20]])},
 async legs(view){const s={gear:'ski'};await figures(view,[
  ['l-stand-a',M,{},-30,16,1.75,-.62],['l-stand-b',M,{},60,14,1.75,-.62],['l-stand-c',M,{},180,20,1.75,-.62],['l-tuck-a',M,{tuck:1,speed:26},-30,20,1.75,-.6],['l-tuck-b',M,{tuck:1,speed:26},90,8,1.75,-.6],['l-tuck-c',M,{tuck:1,speed:26},-120,16,1.75,-.6],
  ['l-indy-a',M,GRAB('Indy'),-28,34,1.9,-.35],['l-indy-b',M,GRAB('Indy'),30,10,1.9,-.35],['l-indy-c',M,GRAB('Indy'),-120,20,1.9,-.35],['l-left',M,{edge:-1,flex:1,speed:24},-30,24,1.75,-.6],['l-right',M,{edge:1,flex:1,speed:24},30,24,1.75,-.6],
  ['l-ski-a',F,s,-30,16,1.75,-.62],['l-ski-b',F,s,90,10,1.75,-.62],['l-ski-c',F,s,170,20,1.75,-.62],['l-ski-tuck',F,{...s,tuck:1,speed:26},70,12,1.75,-.6],['l-ski-edge',F,{...s,edge:1,flex:1,speed:24},-30,20,1.75,-.6]])},
 async endless(view){const p=await open(view,{best:900});await p.pump();await p.shot('home');await p.click('#start');await p.pump();for(const m of [60,420,860,1500,2300,3000])if((await p.ride('endless-'+m,at(m))).crashed)break;await p.finish();await p.done()},
 // The keys, a notice and the cabin door, together with the rider they must not cover.
 async hints(view){const p=await open(view,{seed:1234,quality:'medium'}),$=f=>p.evaluate(f);await p.click('#start');await p.pump();await p.ride('hint-keys',at(60));
  await $(()=>{const t=document.querySelector('#toast');t.textContent='Goal done: Snap from turn to turn 5 times';t.classList.add('visible')});await p.shot('hint-notice');
  await $(()=>{document.querySelector('#toast').classList.remove('visible');document.querySelector('#lodge-prompt').hidden=false});await p.shot('hint-door');
  await $(()=>{document.querySelector('#lodge-prompt').hidden=true;document.body.dataset.hands='touch';document.querySelector('#play-hint').hidden=false});await p.shot('hint-touch');await p.done()},
 async day(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:77});await p.click('#daily');await p.pump();for(const m of [90,300,640,1100,1700])if((await p.ride('day-'+m,at(m))).crashed)break;await p.ride('air','(r,t)=>r.air>1.1&&t>2',{warm:.25,style:HOP});await p.done()},
 async golden(view){const p=await open(view,{timeOfDay:'golden',weather:'clear',seed:42});await p.click('#zen');await p.pump();for(const m of [120,900,1600,2300])await p.ride('golden-'+m,at(m),{style:m>1000?'{tuck:true,swing:2}':'null'});await p.done()},
 async panorama(view){const p=await open(view,{camera:'alpine',seed:1234});await p.click('#start');await p.pump();for(const m of [80,760,1420,2100])if((await p.ride('panorama-'+m,at(m))).crashed)break;await p.done()},
 async tricks(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:1234}),ahead=(type,m)=>`r=>r.world.nearby(r.x,r.z+20,50).some(o=>o.natural&&o.type==='${type}'&&o.z-r.z>4&&o.z-r.z<${m})`;await p.click('#start');await p.pump();
  await p.ride('lip-ahead',ahead('kicker',24),{warm:.05,style:'{seek:"kicker"}'});await p.ride('lip-air','r=>r.feats.lips>0&&r.air>1',{warm:.12,style:'{seek:"kicker",act:r=>({tuck:r.air>.5&&r.vy>1})}'});
  await p.ride('log-ahead',ahead('rail',24),{warm:.05,style:'{seek:"rail"}'});await p.ride('log-slide','r=>!!r.grind',{warm:.3,style:'{seek:"rail"}'});await p.ride('course','r=>r.distance>1200',{warm:.1});await p.done()},
// Consecutive frames of a real ride. The overhead camera only slides over the snow, so whatever is left after lining
 // the frames up is shimmer.
 async steady(view){for(const light of ['day','golden','night']){const p=await open(view,{timeOfDay:light,weather:'clear',seed:42,fx:false});await p.click('#zen');await p.pump();await p.ride(light+'-steady-0',at(260),{warm:.4});
  for(let i=1;i<5;i++){await p.pump(1000/60);await p.shot(light+'-steady-'+i)}await p.done()}},
 // As a screen with fine pixels shows it: for the release pictures, and for faults that only show there.
 async evening(view){const p=await open(view,{seed:1234,best:2100});await p.pump();await p.shot('home');await p.click('#start');await p.pump();for(const m of [170,520,1150,1900,2600])if((await p.ride('evening-'+m,at(m))).crashed)break;await p.finish();await p.done()},
 async daylight(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:77});await p.click('#daily');await p.pump();for(const m of [240,560,980,1500,2100])if((await p.ride('daylight-'+m,at(m))).crashed)break;await p.done()},
 async vista(view){const p=await open(view,{camera:'alpine',timeOfDay:'day',weather:'clear',seed:1234});await p.click('#zen');await p.pump();for(const m of [140,760,1420,2100])await p.ride('vista-'+m,at(m));await p.done()},
 // For the ski-school poster: daylight from above, the interface out of the way, linked turns behind the rider.
 async poster(view){for(const [seed,places] of [[77,[240,460,760,1180]],[42,[180,420,980,1500]],[7,[260,620,1120]]]){const p=await open(view,{timeOfDay:'day',weather:'clear',seed});await p.click('#zen');await p.pump();
  await p.evaluate(()=>{document.querySelector('.ui').style.visibility='hidden';window.__lab.renderer.photo={camera:'classic',zoom:1.55,panX:0,panZ:-3,exposure:.05,atmosphere:null,timeOfDay:'day',weather:'clear',lens:.2}});
  for(const m of places)if((await p.ride('poster-'+seed+'-'+m,at(m),{style:'{swing:6.4}'})).crashed)break;await p.done()}},
 // The real rider, trees and flags on a plain ground, to be cut out and painted for the poster and the icon.
 async studio(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:42,fx:false,quality:'ultra'});await p.click('#zen');await p.pump();
  await still(p);
  const POSES={left:['r=>({steer:-1})',.62],right:['r=>({steer:1})',.62],tuck:['r=>({steer:0,tuck:true})',.9],brake:['r=>({steer:.35,brake:true})',.5],jump:['(r,t)=>({steer:0,jump:t<.05})',.42],grab:['(r,t)=>({steer:0,jump:t<.05,tuck:t>.16})',.52],swing:['(r,t)=>({steer:t<.5?-1:1})',.72]};
  let m=60;for(const [name,[controls,seconds]] of Object.entries(POSES)){m+=70;await p.evaluate(()=>{window.__studio=null});await p.evaluate(m=>window.__lab.ride(r=>r.distance>m&&!r.air&&!(r.recovery>0)&&r.world.nearby(r.x,r.z+14,15).filter(o=>o.radius>0&&Math.abs(o.x-r.x)<6).length===0,0),m);
   const info=await p.evaluate(([c,s])=>window.__pose(eval('('+c+')'),s),[controls,seconds]);
   for(const [yaw,pitch] of ({left:[[-28,34],[-24,14]],right:[[28,34],[24,14]],tuck:[[-28,34]],grab:[[-28,34],[-24,14]],brake:[[0,34]]})[name]||[]){await p.evaluate(s=>window.__still(s),{yaw,pitch,vh:3.9,dy:.05,clear:[0,.10,0]});await p.shot('studio-'+name+'-'+yaw+'-'+pitch,info)}}
  // Single trees, a flag and a snow lip.
  const things=await p.evaluate(()=>{const run=window.__lab.run,all=run.world.nearby(run.x,run.z+10,46),alone=o=>all.every(q=>q===o||Math.hypot(q.x-o.x,q.z-o.z)>4.2),pick=(t,n)=>all.filter(o=>o.type===t).sort((a,b)=>alone(b)-alone(a)).slice(0,n).map(o=>({type:t,x:o.x,y:o.y,z:o.z,scale:o.scale||1}));return [...pick('tree',4),...pick('marker',1),...pick('kicker',1)]});
  for(const [i,o] of things.entries())for(const pitch of [34]){const tall=o.type==='tree'?7.4*o.scale:o.type==='marker'?3.2:7;await p.evaluate(s=>window.__still(s),{yaw:0,pitch,vh:tall*1.25,aim:[o.x,o.y+tall*.45*(o.type==='kicker'?0:1),o.z],models:true,deep:3.2,clear:o.type==='marker'?[0,.10,0]:[.10,0,.10]});await p.shot('studio-'+o.type+i+'-'+pitch,o)}
  await p.done()},
 // The tricks course on small screens: is the rider in sight behind his banners?
 async course(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:7});await p.click('#park');await p.pump();await p.ride('course-start',at(14),{warm:.05});
  await p.ride('course-kick','r=>r.air>1.4',{warm:.12,style:'{seek:"kicker",act:r=>({tuck:r.air>.5&&r.vy>1})}'});await p.ride('course-landed','(r,t)=>t>.3&&!(r.air>0)',{warm:.35,style:'{seek:"kicker"}'});
  await p.ride('course-log','r=>!!r.grind',{warm:.45,style:'{seek:"rail",act:r=>({tuck:!!r.grind})}'});await p.done()},
 async park(view){const p=await open(view,{timeOfDay:'day',weather:'clear',seed:7});await p.click('#park');await p.pump();await p.ride('park-start',at(60));await p.ride('park-air','(r,t)=>r.air>2&&t>1',{warm:.2,style:HOP});await p.ride('park-later',at(700),{style:HOP});await p.done()}
};
const only=(process.env.ONLY||'').split(',').filter(Boolean),jobs=[];for(const view of Object.keys(VIEW))for(const flow of Object.keys(FLOWS))if(!only.length||only.includes(view+'/'+flow))jobs.push([view,flow]);
await Promise.all(Array.from({length:2},async()=>{while(jobs.length){const [view,flow]=jobs.shift(),t=Date.now();try{await FLOWS[flow](view)}catch(e){report.push('FLOW '+view+'/'+flow+' '+String(e.message).slice(0,900))}report.push(view+'/'+flow+' took '+Math.round((Date.now()-t)/1000)+' s')}}));
await writeFile(out+'/report.txt',report.join('\n')+'\n');console.log(report.join('\n'));await browser.close();server.close();

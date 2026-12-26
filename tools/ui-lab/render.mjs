import http from 'node:http';
import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.'),MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.webmanifest':'application/manifest+json','.ico':'image/x-icon'};
const out='artifacts/ui-lab';await mkdir(out+'/assets',{recursive:true});await mkdir('assets/ui',{recursive:true});
const stage=await readFile('tools/ui-lab/stage.js');
const server=http.createServer(async(q,s)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/')p='/index.html';
 if(p==='/src/renderer.js'){s.writeHead(200,{'Content-Type':MIME['.js']});s.end(stage);return}
 try{const data=await readFile(join(root,p));s.writeHead(200,{'Content-Type':MIME[extname(p)]||'application/octet-stream'});s.end(data)}catch{s.writeHead(404);s.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({channel:'chrome'}),only=(process.env.ONLY||'').split(',').filter(Boolean),report=[],shots=[];
// Shipped assets made here: the typeface, its licence and the two portraits.
const font='node_modules/@fontsource-variable/signika/';
await copyFile(font+'files/signika-latin-wght-normal.woff2','assets/ui/signika.woff2');await copyFile(font+'LICENSE','assets/ui/signika-license.txt');
{const page=await browser.newPage();await page.goto(url+'docs/readme/rider.png');
 for(const [name,file,x,y,size] of [['finn','rider',556,222,180],['mira','female-rider',556,222,180]]){
  const data=await page.evaluate(async([src,x,y,size])=>{const i=new Image();i.src=src;await i.decode();const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(i,x,y,size,size,0,0,128,128);return c.toDataURL('image/webp',.88)},['/docs/readme/'+file+'.png',x,y,size]);
  await writeFile('assets/ui/'+name+'.webp',Buffer.from(data.split(',')[1],'base64'));
 }
 await page.close();for(const f of ['signika.woff2','signika-license.txt','finn.webp','mira.webp'])await copyFile('assets/ui/'+f,out+'/assets/'+f)}

const VIEWS=[['desktop',1280,800],['compact',1000,650],['wide',1920,1080],['tablet',600,800,1],['phone',390,844,1],['mini',320,568,1],['landscape',844,390,1],['small',761,600],['tiny',640,480],['low',1280,560],['se',667,375,1]];
// Layout faults a glance can miss: things off the screen, clipped words, controls too small or on top of each other.
const audit=()=>{
 const faults=[],W=innerWidth,H=innerHeight,name=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+(e.className&&e.className.baseVal===undefined?'.'+String(e.className).trim().split(/\s+/).join('.'):'')+' "'+(e.textContent||'').trim().slice(0,24)+'"';
 const seen=e=>{if(!e.getClientRects().length||e.closest('.visually-hidden,[hidden]'))return false;for(let n=e;n&&n.id!=='ui';n=n.parentElement){const s=getComputedStyle(n);if(s.visibility==='hidden'||Number(s.opacity)<.05)return false}return true};
 const box=e=>e.getBoundingClientRect(),scroller=e=>e.closest('.scroll,.pause-board,.result-board'),items=[...document.querySelectorAll('#ui *')].filter(seen);
 for(const e of items){
  const b=box(e),own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()),inner=scroller(e);
  if((own||e.matches('button,select,input,kbd'))&&(b.left<-1||b.right>W+1||(!inner&&(b.top<-1||b.bottom>H+1))))faults.push('off screen: '+name(e)+' '+[b.left,b.top,b.right,b.bottom].map(Math.round));
  if(own&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&e.clientWidth)faults.push('clipped: '+name(e)+' '+e.scrollWidth+'>'+e.clientWidth);
  if(e.matches('button,select,summary')&&(b.height<39.5||b.width<39.5))faults.push('small: '+name(e)+' '+Math.round(b.width)+'x'+Math.round(b.height));
  if(e.matches('.sign')){const n=e.querySelector('.name'),t=e.querySelector('.note'),last=t&&t.getClientRects().length&&t.textContent.trim()?t:n;if(last&&n){const lb=box(last),nb=box(n);if(lb.right>b.right-b.height*.5-6&&!e.matches('.back'))faults.push('runs into the point: '+name(e)+' by '+Math.round(lb.right-(b.right-b.height*.5-6)));if(last===t&&lb.left<nb.right+6)faults.push('name meets note: '+name(e))}}
 }
 const parts=items.filter(e=>e.matches('button,select,.distance-value,.hud-line,.figures>div,.hud-centre>*,.board,.logotype,.walk-bottom>*,.colophon'));
 for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){const a=parts[i],b=parts[j];if(a.contains(b)||b.contains(a)||a.closest('.board')!==b.closest('.board'))continue;const p=box(a),q=box(b),w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>3&&h>3)faults.push('overlap: '+name(a)+' and '+name(b)+' '+Math.round(w)+'x'+Math.round(h))}
 if(document.documentElement.scrollWidth>innerWidth)faults.push('page scrolls sideways');
 return faults;
};
async function open([view,width,height,touch],store={},settings={}){
 const context=await browser.newContext({viewport:{width,height},hasTouch:!!touch,isMobile:!!touch,serviceWorkers:'block'}),page=await context.newPage();
 page.on('pageerror',e=>report.push(view+' PAGE ERROR '+e.message));page.on('console',m=>{if(m.type()==='error'&&!/404|Staged/.test(m.text()))report.push(view+' CONSOLE '+m.text())});
 await context.addInitScript(([store,settings])=>{if(sessionStorage.lab)return;sessionStorage.lab=1;localStorage.setItem('endless-slope.settings',JSON.stringify({audio:false,cameraRevision:1,...settings}));for(const [k,v] of Object.entries(store))localStorage.setItem(k,JSON.stringify(v))},[store,settings]);
 await page.clock.install({time:new Date('2026-12-26T10:00:00Z')});
 page.touch=!!touch;page.view=view;
 page.shot=async(name,wait=420)=>{await page.waitForTimeout(wait);const faults=await page.evaluate(audit);for(const f of faults)report.push(view+' '+name+': '+f);const path=out+'/'+view+'-'+name+'.jpg';await page.screenshot({path,type:'jpeg',quality:90});shots.push([view,name,width,height])};
 page.ready=async()=>{await page.goto(url+'?seed=1234');await page.waitForFunction(()=>document.body.dataset.ready==='true',null,{timeout:30000})};
 page.pass=ms=>page.clock.runFor(ms);
 // Hold the run still in a chosen moment, or carry it a long way down in a few seconds.
 page.pose=async(fields,events=[])=>{await page.evaluate(([f,ev])=>{const r=window.__run;r.tick=()=>{};Object.assign(r,f);r.events.push(...ev)},[fields,events]);await page.pass(180)};
 page.ride=async metres=>{await page.evaluate(async()=>{const {route}=await import('/src/world.js'),r=window.__run;r.tick=dt=>{r.distance+=dt*430;r.z=r.distance*.94;r.x=route(r.z,r.seed)+Math.sin(r.distance*.041)*7+Math.sin(r.distance*.013)*4;r.time+=dt*24}});await page.pass(metres/430*1000)};
 page.done=()=>context.close();return page;
}
const best={'endless-slope.best':4310,'endless-slope.park':9240,'endless-slope.goals':{version:1,done:['ride-500','flags-10','snap-5','lip','line-5','clean-1','spin-180','near-5','slide','spin-360']},'endless-slope.daily':{'2026-12-26':{distance:1204,score:5210,gear:'board'}}};
const flows={
 async home(v){const p=await open(v);await p.ready();await p.shot('home-first',2300);await p.keyboard.press('Tab');await p.keyboard.press('Tab');await p.shot('focus',300);await p.hover('#daily');await p.shot('hover',300);await p.click('#settings');await p.shot('settings');await p.locator('#settings-panel .scroll').evaluate(e=>e.scrollTop=9999);await p.shot('settings-end');await p.click('#done-settings');await p.click('#help');await p.shot('help');await p.locator('#help-panel .scroll').evaluate(e=>e.scrollTop=430);await p.shot('help-more');await p.click('#done-help');await p.click('#camp-view');await p.shot('walk');await p.done()},
 async loading(v){const p=await open(v);await p.addInitScript(()=>{window.__hold=true;window.__fail=true});await p.goto(url);await p.shot('loading',900);await p.evaluate(()=>{window.__hold=false});await p.pass(400);await p.waitForFunction(()=>document.body.dataset.ready==='error');await p.shot('error');await p.done()},
 async endless(v){const p=await open(v,best);await p.ready();await p.shot('home',2300);await p.click('#start');await p.pass(1500);await p.shot('start',900);
  await p.pose({time:20,z:700,distance:742,speed:21,score:3120,combo:2.2,flow:.4,line:4,lastFlag:100},['collect']);await p.pass(3600);await p.pose({lives:2,cleanDistance:120,flow:.62,combo:2.9,line:6,lastFlag:140},['collect']);await p.shot('ride',120);
  await p.pose({air:2,time:21,flow:1,combo:4,trickPreview:{name:'Frontside 540 · Indy',points:1480,landing:'clean'}});await p.shot('trick');
  await p.pose({air:0,trickPreview:null,time:22,lastTrick:1480,lastTrickName:'Frontside 540 · Indy',lastTrickDetail:{name:'Frontside 540 · Indy',points:1480,quality:'stomped',variety:1.1,takeoff:'perfect'}},['trick']);await p.shot('landed');
  await p.pose({time:40,recovery:2,lives:1,cleanDistance:0,flow:0,combo:1},['stumble']);await p.shot('stumble');
  await p.pose({recovery:0,time:60});await p.keyboard.press('Escape');await p.pass(200);await p.shot('pause');await p.done()},
 async results(v){const p=await open(v,best);await p.ready();await p.click('#start');await p.pass(300);await p.ride(900);await p.pose({},['stumble']);await p.ride(1900);await p.pose({lastTrick:900,bestTrick:900,bestTrickName:'Frontside 360 · Indy'},['trick']);await p.ride(4720);await p.pose({topSpeed:27.4,score:18240,crashes:2,lives:0});await p.keyboard.press('Escape');await p.pass(200);await p.click('#end-run');await p.pass(300);await p.shot('results',2400);
  await p.locator('#results').evaluate(e=>e.scrollTop=9999);await p.shot('results-end');await p.click('#result-home');await p.click('#zen');await p.pass(300);await p.ride(310);await p.keyboard.press('Escape');await p.pass(200);await p.click('#end-run');await p.pass(300);await p.shot('results-short',2400);await p.done()},
 async park(v){const p=await open(v,best,{timeOfDay:'day'});await p.ready();await p.click('#park');await p.pass(1500);await p.shot('park',700);
  await p.pose({time:22,z:640,score:5200,chain:2.5,chainTime:7,speed:19,grind:{type:'rail',x:0,z:640,rot:0,grade:.16},railBalance:.4,railStyle:'Boardslide',trickPreview:{name:'Switch 180 on · Boardslide',points:930,landing:'clean'}});await p.shot('park-rail');
  await p.pose({grind:null,trickPreview:null});await p.ride(1500);await p.pose({score:9400,bestTrick:2310,bestTrickName:'Switch frontside 720 · Backflip · Melon',tricks:11,bails:1,bestChain:3,topSpeed:24});await p.keyboard.press('Escape');await p.pass(200);await p.click('#end-run');await p.pass(300);await p.shot('park-results',2400);await p.locator('#results').evaluate(e=>e.scrollTop=9999);await p.shot('park-results-end');await p.done()},
 async daily(v){const p=await open(v,{},{timeOfDay:'day'});await p.ready();await p.click('#daily');await p.pass(1200);await p.pose({time:30,z:900,distance:930,speed:24,score:4100,combo:3.1,flow:.7,lives:1,cleanDistance:200});await p.pass(4000);await p.pose({lastFlag:200,line:9},['collect']);await p.shot('ride-day',120);
  await p.evaluate(async()=>{const {doorOf}=await import('/src/lodge.js'),r=window.__run;r.world.ensure(20);const c=[...r.world.chunks.values()].flatMap(c=>c.items).find(o=>o.type==='cabin'),d=doorOf(c);r.x=d.x;r.z=d.z+1.2;r.speed=12});await p.pass(150);await p.shot('door');
  await p.click('#lodge-prompt');await p.pass(3000);await p.shot('refuge-walk');await p.click('#walk-menu');await p.shot('refuge');await p.click('#lodge-leave');await p.pass(200);
  await p.keyboard.press('p');await p.pass(100);await p.shot('photo');await p.done()},
 async touch(v){if(!v[3])return;const p=await open(v,best,{buttons:true,display:true});await p.ready();await p.click('#start');await p.pass(1200);await p.shot('buttons',900);await p.done()}
};
async function icons(){
 const page=await browser.newPage({viewport:{width:1180,height:400},deviceScaleFactor:1});await page.goto(url);
 await page.evaluate(async()=>{await document.fonts.load('600 16px Signika');const ids=[...document.querySelectorAll('.sprite symbol')].map(s=>s.id);document.body.innerHTML=document.querySelector('.sprite').outerHTML+'<div style="display:grid;grid-template-columns:repeat(9,1fr);gap:10px 6px;padding:16px;background:#0f292c;height:400px;align-content:start">'+ids.map(id=>'<div style="display:flex;align-items:end;gap:8px;font-size:12px"><svg class="'+(/^[tm]-/.test(id)?'trail':'')+'" style="width:72px;height:72px"><use href="#'+id+'"/></svg><svg class="'+(/^[tm]-/.test(id)?'trail':'')+'"><use href="#'+id+'"/></svg></div>').join('')+'</div>'});
 await page.screenshot({path:out+'/icons.png'});await page.close();
}
const jobs=[];if(!only.length||only.includes('desktop'))jobs.push(['icons',icons]);for(const v of VIEWS)if(!only.length||only.includes(v[0]))for(const [name,flow] of Object.entries(flows))jobs.push([v[0]+'/'+name,()=>flow(v)]);
const workers=Array.from({length:6},async()=>{while(jobs.length){const [name,run]=jobs.shift();try{await run()}catch(e){report.push('FLOW '+name+': '+String(e.message).split('\n').slice(0,6).join(' | '))}}});await Promise.all(workers);
// Phones side by side, so one picture shows a whole flow.
const sheet=await browser.newPage();
for(const [view,width,height,touch] of VIEWS.filter(v=>v[3])){const names=shots.filter(s=>s[0]===view).map(s=>s[1]).sort(),per=Math.max(1,Math.floor(1560/width));
 for(let i=0;i<names.length;i+=per){const group=names.slice(i,i+per);await sheet.setViewportSize({width:group.length*(width+8),height:height+22});await sheet.setContent('<body style="margin:0;display:flex;gap:8px;background:#fff;font:13px sans-serif">'+group.map(n=>'<figure style="margin:0"><figcaption style="height:22px">'+n+'</figcaption><img width="'+width+'" height="'+height+'" src="'+url+out+'/'+view+'-'+n+'.jpg"></figure>').join('')+'</body>',{waitUntil:'load'});await sheet.screenshot({path:out+'/sheet-'+view+'-'+(i/per+1)+'.png'})}}
await writeFile(out+'/report.txt',[...new Set(report)].sort().join('\n')+'\n');console.log([...new Set(report)].sort().join('\n')||'No layout faults');console.log(shots.length+' shots');
await browser.close();server.close();

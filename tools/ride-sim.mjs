// Headless rides for tuning the game: riders of different skill, a search for a way through the
// course, the time a dodge takes and the cost of a tick. No browser, no pictures.
//   node tools/ride-sim.mjs bots   --seeds 1-60 [--gear ski|board|both] [--km 12]
//   node tools/ride-sim.mjs search --seeds 1-40 --km 10
//   node tools/ride-sim.mjs dodge | rhythm | cost | same
// --src <folder> rides another checkout, to compare a change with the game before it.
// --out <file> also writes the figures as JSON.
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {existsSync,writeFileSync} from 'node:fs';

const load=(root,name)=>import(pathToFileURL(resolve(root,'src',name)));
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
// How far down the slope the rider can see in the default view on a desktop screen.
export const VIEW=26;

export async function loadGame(root){
 const world=await load(root,'world.js'),park=await load(root,'park.js');
 const features=existsSync(resolve(root,'src/features.js'))?await load(root,'features.js'):null;
 return {...world,...park,features};
}

// --- what a rider knows ---------------------------------------------------------------------------------
// The heading a rider expects from the keys, by the game's own steering law where it exports one.
const edgeOf=r=>({heading:r.heading,yaw:r.yaw||0,load:r.load||0,skid:r.skid||0,side:r.side||0,rest:r.rest??1,strain:r.strain||0,rebound:r.rebound||0});
function turn(game,e,steer,dt,speed,gear,brake){
 if(game.carve)return game.carve(e,steer,dt,speed,gear,'packed',brake);
 const ski=gear==='ski';e.heading+=(steer*(ski?1.03:1.15)-e.heading)*(1-Math.exp(-dt*(ski?1.2:1)*3.1));return 0;
}
// What stands in or right beside the lane of a chunk, sorted once.
const lanes=new WeakMap();
function lane(game,seed,chunk){
 let list=lanes.get(chunk);
 if(!list){
  const near=chunk.items.filter(o=>Math.abs(o.x-game.route(o.z,seed))-o.radius<11);
  lanes.set(chunk,list={solid:near.filter(o=>o.radius),flag:near.filter(o=>o.type==='marker'),ride:near.filter(o=>o.type==='kicker'||o.type==='rail')});
 }
 return list;
}
function ahead(game,run,from,to,what='solid'){
 const found=[];
 for(let k=Math.floor(from/game.CHUNK);k<=Math.floor(to/game.CHUNK);k++){const c=run.world.chunks.get(k);if(c)for(const o of lane(game,run.seed,c)[what])if(o.z>=from&&o.z<=to)found.push(o)}
 return found;
}
// Room between a point and something solid. Only a log is not simply round.
const room=(game,o,x,z)=>o.type==='log'||o.type==='cabin'||o.type==='branch'||o.type==='rootplate'?game.obstacleContact(o,x,z).distance:Math.hypot(o.x-x,o.z-z)-o.radius;

// Keys go down a reaction time after what prompted them. The rider knows which keys are already on
// their way and expects the turn they will make.
class Rider{
 constructor(game,run,delay){this.game=game;this.run=run;this.delay=delay;this.queue=[];this.keys={};this.think=0}
 input(){
  const r=this.run;
  while(this.queue.length&&this.queue[0].at<=r.time)this.keys=this.queue.shift().keys;
  if(this.reflex){const now=this.reflex();if(now)return now}
  if(r.time>=this.think){this.think=r.time+1/30;const keys=this.plan(this.expect());this.queue.push({at:r.time+this.delay,keys})}
  return this.keys;
 }
 expect(){
  const r=this.run,e=edgeOf(r),dt=1/30;let x=r.x,z=r.z,t=r.time,i=0,keys=this.keys;
  const end=r.time+this.delay;
  while(t<end-1e-6){while(i<this.queue.length&&this.queue[i].at<=t)keys=this.queue[i++].keys;turn(this.game,e,keys.steer||0,dt,r.speed,r.gear,keys.brake);x+=Math.sin(e.heading)*r.speed*dt;z+=Math.cos(e.heading)*r.speed*dt;t+=dt}
  return {x,z,e,keys,speed:r.speed};
 }
}

// Aims at the widest gap ahead and keeps out of trouble. Never tucks, jumps or takes a risk.
class Cautious extends Rider{
 constructor(game,run){super(game,run,.25);this.u=0}
 plan(at){
  const {game,run}=this,seed=run.seed,see=run.z+VIEW,now=at.x-game.route(at.z,seed);
  const things=ahead(game,run,at.z-1,see);let best=null;
  for(let u=-7;u<=7;u+=.5){
   const across=u-now,need=Math.max(9,Math.abs(across)*1.7+4);let clear=3,free=see-at.z;
   for(const o of things){
    const d=o.z-at.z,line=now+across*smooth(d/need);
    const gap=room(game,o,game.route(o.z,seed)+line,o.z);
    if(gap<.95)free=Math.min(free,Math.max(0,d));else clear=Math.min(clear,gap);
   }
   const score=10*free/VIEW+1.1*Math.min(clear,2.6)-.22*Math.abs(across)-.02*u*u-.25*Math.min(2,Math.abs(u-this.u));
   if(!best||score>best.score)best={score,u,free,need,across};
  }
  this.u=best.u;
  const reach=clamp(run.speed*.5,7,13),x=game.route(at.z+reach,seed)+now+best.across*smooth(reach/best.need);
  const off=Math.atan2(x-at.x,reach)-at.e.heading,was=at.keys.steer||0;
  return {steer:Math.abs(off)>(was&&Math.sign(off)===was?.03:.10)?Math.sign(off):0,brake:best.free<run.speed*.85&&run.speed>11};
 }
}

// Links turns while the edge is loaded, follows the flags and takes every lip and log it can, with a
// trick that fits the air. Tries out short plans on the steering law and rides the best one.
class Rhythmic extends Rider{
 constructor(game,run){super(game,run,.2);this.trick=0;this.jumped=false}
 plan(at){
  const {game,run}=this,see=run.z+VIEW,now=at.keys.steer||at.e.side||1;
  const things=ahead(game,run,at.z-2,see+2),flags=ahead(game,run,at.z-1,see,'flag').filter(o=>!run.collected.has(o.id)),rides=ahead(game,run,at.z-2,see+14,'ride');
  let best=null;
  const consider=(first,t1,second,t2)=>{
   const value=this.worth(at,things,flags,rides,first,t1,second,t2);
   if(!best||value>best.value)best={value,steer:t1>0?first:second};
  };
  for(const side of [now,-now])for(const t1 of [0,.07,.14,.21,.28,.35,.45,.55,.7])for(const t2 of [.25,.45,.7])if(side===now||t1)consider(side,t1,-side,t2);
  for(const t1 of [.1,.25,.5])for(const side of [-1,1])consider(0,t1,side,.3);
  consider(0,2,0,0);
  return {steer:best.steer};
 }
 worth(at,things,flags,rides,first,t1,second,t2){
  const {game,run}=this,seed=run.seed,e={...at.e},dt=1/24,speed=at.speed,left=new Set(flags);let x=at.x,z=at.z,value=0,was=at.keys.steer||0;
  for(let t=0;t<1.3&&z<run.z+VIEW;t+=dt){
   const steer=t<t1?first:t<t1+t2?second:-second,pay=1-t*.35;
   if(steer!==was){value-=.06;was=steer}
   const snap=turn(game,e,steer,dt,speed,run.gear);
   if(snap)value+=1.3*snap*pay;
   if(e.skid>.5)value-=.35;
   x+=Math.sin(e.heading)*speed*dt;z+=Math.cos(e.heading)*speed*dt;
   const u=x-game.route(z,seed);if(Math.abs(u)>6.2)value-=.25*(Math.abs(u)-6.2);
   for(const o of things){
    if(Math.abs(o.z-z)>2.6+(o.type==='log'?1:0)||Math.abs(o.x-x)>4)continue;
    const gap=room(game,o,x,z);
    if(gap<.62)return value-60+t*20;
    if(gap<1.25)value+=.12*pay;
   }
   for(const o of left)if(z>o.z-1){if(Math.hypot(o.x-x,o.z-z)<1.45){left.delete(o);value+=(1.4+.12*Math.min(run.line,8))*pay}else if(z>o.z+1.5){left.delete(o);value-=.8*pay}}
   for(const o of rides){
    const [lx,lz]=game.local(o,x,z),lip=o.type==='kicker',from=lip?-game.KICKERS[o.variant].length:-game.RAIL.length/2-game.RAIL.ramp;
    if(lz<from-14||lz>from+3)continue;
    const near=Math.max(0,Math.abs(lx)-(lip?1.4:.5)),line=Math.abs(e.heading-o.rot);
    value+=dt*(7-near*2.4-line*(lip?1.5:5))*(lz>from-6?1.6:.8);
   }
  }
  return value-.05*Math.abs(x-game.route(z,seed));
 }
 // Tricks, balance and the press at the lip are practised: they need no fresh look at the slope.
 reflex(){
  const r=this.run;
  if(r.grind)return {tuck:true,steer:Math.abs(r.railBalance)>.45?-Math.sign(r.railBalance):0};
  if(r.air>0){
   if(!this.trickPlan){
    const time=(r.vy+Math.sqrt(r.vy*r.vy+23*r.air))/11.5,kind=this.trick++%4;
    this.trickPlan={end:r.time+time,spin:(time>1.55&&kind===3?4:time>1.12?2:1)*Math.PI*(kind%2?-1:1),flip:time>1.25&&kind===2,grab:time>1.0&&kind!==0};
   }
   const p=this.trickPlan,left=p.end-r.time;
   if(p.flip)return {brake:r.flip<Math.PI*2-.05,tuck:left>.3&&p.grab};
   const togo=Math.abs(p.spin)-Math.sign(p.spin)*r.spin;
   return {steer:togo>.42&&left>.1?Math.sign(p.spin):0,tuck:p.grab&&left>.3&&r.airTime>.12};
  }
  if(this.trickPlan){this.trickPlan=null;this.jumped=false}
  if(r.lift>0&&r.feature?.type==='kicker'&&!this.jumped&&-r.featureZ/r.speed<.09){this.jumped=true;return {...this.keys,jump:true}}
  return null;
 }
}
class Idle{input(){return {}}}
export const RIDERS={idle:Idle,cautious:Cautious,rhythmic:Rhythmic};

export function ride(game,kind,seed,{gear='board',mode='endless',km=12,watch=null}={}){
 const run=new game.Run(seed,gear,mode),bot=new RIDERS[kind](game,run),count={};let speed=0,ticks=0,flow=0,load=0;
 while(!run.crashed&&!run.finished&&run.distance<km*1000&&ticks<120*60*30){
  run.tick(game.STEP,bot.input());ticks++;speed+=run.speed;flow+=run.flow||0;load+=run.load||0;
  for(const e of run.events.splice(0)){count[e]=(count[e]||0)+1;watch?.(e,run)}
 }
 return {seed,gear,kind,distance:Math.round(run.distance),score:Math.round(run.score),perKm:Math.round(run.score/run.distance*1000),time:+run.time.toFixed(1),speed:+(speed/ticks).toFixed(1),down:+(run.z/run.time).toFixed(1),flow:+(flow/ticks).toFixed(2),load:+(load/ticks).toFixed(2),crashed:run.crashed,crashes:run.crashes,bails:run.bails,tricks:run.tricks,bestLine:run.feats?.line,count,state:[run.x,run.z,run.score,run.heading]};
}

// --- is there always a way through? ---------------------------------------------------------------------
// Spreads out from the start over everything a rider at top speed can do with the keys, layer by layer
// down the slope, keeping a circle `half` metres round the rider clear of anything solid.
export function search(game,seed,{gear='board',km=10,speed=31,half=2.2,from=60,step=1.5,wide=260}={}){
 const run=new game.Run(seed,gear),{route}=game;let layer=[{x:route(from,seed),e:edgeOf(run)}];
 let narrowest=wide;
 for(let z=from;z<km*1000;z+=step){
  run.world.ensure(z);const near=ahead(game,run,z-3,z+step+3),next=new Map();
  for(const s of layer)for(const steer of [-1,0,1]){
   const e={...s.e};let x=s.x,q=z,ok=true;
   while(q<z+step&&ok){
    const dt=Math.min(1/60,(z+step-q)/(speed*Math.cos(e.heading))+1e-6);turn(game,e,steer,dt,speed,gear);
    x+=Math.sin(e.heading)*speed*dt;q+=Math.cos(e.heading)*speed*dt;
    if(Math.abs(x-route(q,seed))>game.features.LANE+1)ok=false;
    for(const o of near)if(Math.abs(o.x-x)<half+o.radius&&Math.abs(o.z-q)<half+o.radius&&room(game,o,x,q)<half){ok=false;break}
   }
   if(!ok)continue;
   const u=x-route(q,seed),key=Math.round(u*2.5)*64+Math.round(e.heading*8)*4+(e.side+1);
   if(!next.has(key))next.set(key,{x,e,cost:Math.abs(u)+Math.abs(e.heading)*2});
  }
  if(!next.size)return {seed,gear,ok:false,stuck:Math.round(z)};
  layer=[...next.values()];
  // Keep an even spread when there are more states than needed.
  if(layer.length>wide){layer.sort((a,b)=>a.x-b.x);const every=layer.length/wide;layer=Array.from({length:wide},(_,i)=>layer[Math.floor(i*every)])}
  narrowest=Math.min(narrowest,layer.length);
 }
 return {seed,gear,ok:true,narrowest};
}

// Seconds to move `metres` sideways from a straight run on packed snow, at a held speed.
export function dodge(game,gear,speed,metres){
 let sum=0,n=0;
 for(let seed=1;n<8&&seed<60;seed++){
  const run=new game.Run(seed,gear,'zen');run.world.nearby=()=>[];run.z=300;run.x=game.route(300,seed);run.world.ensure(300);run.lastX=run.x;run.lastZ=run.z;
  for(let i=0;i<60;i++){run.speed=speed;run.tick(game.STEP,{})}
  if(game.surface(run.x,run.z,seed)!=='packed')continue;
  const x=run.x,t=run.time;let before=0;
  while(Math.abs(run.x-x)<metres&&run.time<t+4){before=Math.abs(run.x-x);run.speed=speed;run.tick(game.STEP,{steer:1})}
  const after=Math.abs(run.x-x);sum+=run.time-t-game.STEP*(after-metres)/(after-before);n++;
 }
 return +(sum/n).toFixed(3);
}

const median=list=>list.slice().sort((a,b)=>a-b)[Math.floor(list.length/2)];
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length;
export function summary(rides){
 const d=rides.map(r=>r.distance);
 return {rides:rides.length,median:median(d),shortest:Math.min(...d),longest:Math.max(...d),perKm:Math.round(rides.reduce((a,r)=>a+r.score,0)/rides.reduce((a,r)=>a+r.distance,0)*1000),speed:+mean(rides.map(r=>r.speed)).toFixed(1),down:+mean(rides.map(r=>r.down)).toFixed(1),flow:+mean(rides.map(r=>r.flow)).toFixed(2),under800:d.filter(v=>v<800).length,over1500:d.filter(v=>v>=1500).length,crashes:+(rides.reduce((a,r)=>a+r.crashes,0)/rides.reduce((a,r)=>a+r.distance,0)*1000).toFixed(2)};
}

async function main(argv){
 const job=argv[0]||'bots',flag=(name,other)=>{const i=argv.indexOf('--'+name);return i<0?other:argv[i+1]};
 const root=resolve(flag('src',resolve(fileURLToPath(import.meta.url),'../..'))),game=await loadGame(root);
 const [a,b=a]=flag('seeds','1-12').split('-').map(Number),seeds=Array.from({length:b-a+1},(_,i)=>(a+i)*7919),km=Number(flag('km',job==='search'?10:12));
 const gears=flag('gear','both')==='both'?['ski','board']:[flag('gear')],figures={job,root,seeds:[a,b]};
 if(job==='bots')for(const kind of flag('kind','idle,cautious,rhythmic').split(',')){
  const rides=seeds.flatMap(seed=>gears.map(gear=>ride(game,kind,seed,{gear,km,mode:flag('mode','endless')})));
  figures[kind]={summary:summary(rides),rides};const total={};for(const r of rides)for(const [e,n] of Object.entries(r.count))total[e]=(total[e]||0)+n;
  console.log(kind,JSON.stringify(figures[kind].summary));console.log('  per km',Object.entries(total).map(([e,n])=>e+' '+(n/rides.reduce((q,r)=>q+r.distance,0)*1000).toFixed(2)).join(', '));
 }else if(job==='search'){
  figures.found=seeds.flatMap(seed=>gears.map(gear=>search(game,seed,{gear,km})));
  for(const f of figures.found)console.log(JSON.stringify(f));
  if(figures.found.some(f=>!f.ok)){console.error('no way through');process.exitCode=1}
 }else if(job==='dodge')for(const gear of ['ski','board'])for(const speed of [14,20,28]){const row=[1,2,3,4,6].map(m=>dodge(game,gear,speed,m));figures[gear+speed]=row;console.log(gear,speed+' m/s',row.join(' '))}
 else if(job==='cost'){
  const runs=seeds.slice(0,6).map(seed=>new game.Run(seed,'board'));let ticks=0,worst=0;const start=performance.now();
  for(const run of runs)for(let i=0;i<120*90;i++){const t=performance.now(),u=run.x-game.route(run.z+14,run.seed)-(game.features?.wayOffset(run.z+14,run.seed)||0);run.lives=3;run.tick(game.STEP,{steer:Math.abs(u)>.8?-Math.sign(u):0,jump:i%500===0});run.events.length=0;worst=Math.max(worst,performance.now()-t);ticks++}
  figures.tick=(performance.now()-start)/ticks;figures.worst=worst;console.log('tick',figures.tick.toFixed(4)+' ms, slowest',worst.toFixed(2)+' ms');
 }else if(job==='same'){
  figures.same=seeds.every(seed=>['cautious','rhythmic'].every(kind=>JSON.stringify(ride(game,kind,seed,{km:2}))===JSON.stringify(ride(game,kind,seed,{km:2}))));
  console.log('same seed, same keys, same run:',figures.same);if(!figures.same)process.exitCode=1;
 }
 if(flag('out'))writeFileSync(flag('out'),JSON.stringify(figures));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv.slice(2));

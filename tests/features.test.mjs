import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Run,World,STEP,CHUNK,route,biome,lakeAt,height,obstacleContact,generateChunk} from '../src/world.js';
import {KICKERS,RAIL,GRADES,local,featureName} from '../src/park.js';
import {STRETCH,LANE,WAY,FREE,FLIGHT,flightRange,landingHalf,refugeSide,wayOffset,laneItems} from '../src/features.js';
import {trail,sight,search,dodge,tap,beginner,loadGame} from '../tools/ride-sim.mjs';

const game=await loadGame(fileURLToPath(new URL('..',import.meta.url)));
const seeds=n=>Array.from({length:n},(_,i)=>(i+1)*7919);
// Everything the course adds between two distances.
const laid=(seed,from,to,solid=true)=>{const items=[];for(let i=Math.floor(from/CHUNK);i<Math.ceil(to/CHUNK);i++)items.push(...laneItems(i,seed,solid));return items};
const rides=items=>items.filter(o=>o.natural);

test('the course is a pure function of the seed, laid over an untouched mountain',()=>{
 const before=JSON.stringify(generateChunk(9,42)),ids=new Set();
 for(const seed of [1,42,2147483646])for(let i=0;i<60;i++){
  const items=laneItems(i,seed);assert.deepEqual(items,laneItems(i,seed));
  for(const o of items){
   assert.equal(Math.floor(o.z/CHUNK),i,'an item belongs to the chunk it stands in');assert.ok(o.id.startsWith(i+':'));
   assert.ok(!ids.has(seed+'/'+o.id),'no item appears twice');ids.add(seed+'/'+o.id);
   assert.ok([o.x,o.y,o.z,o.rot,o.scale].every(Number.isFinite));
  }
 }
 assert.equal(JSON.stringify(generateChunk(9,42)),before);
 // Asking out of order, as after a jump back to a cabin, gives the same course.
 const far=laneItems(50,7);for(let i=0;i<50;i++)laneItems(i,8);assert.deepEqual(laneItems(50,7),far);
});

test('a way through is always free, and a rider at top speed can stay on it',()=>{
 for(const seed of seeds(24)){
  const world=new World(seed);let last=null;
  for(let z=0;z<9000;z+=2){
   if(z%CHUNK===0)world.ensure(z);
   const x=route(z,seed)+wayOffset(z,seed);
   for(const o of world.nearby(x,z,8))if(o.radius)assert.ok(obstacleContact(o,x,z).distance>=WAY-.02,`${o.type} in the way: seed ${seed} at ${z} m`);
   if(last!==null)assert.ok(Math.abs(wayOffset(z,seed)-last)<1.0,`the way jumps aside: seed ${seed} at ${z} m`);
   last=wayOffset(z,seed);
  }
 }
 // A rider 4.4 m wide, at top speed, with nothing but the keys: the course can be ridden end to end.
 for(const seed of [7919,31676])for(const gear of ['ski','board'])assert.ok(search(game,seed,{gear,km:1.6,wide:90}).ok,'no way through for '+gear+' on seed '+seed);
});

test('whatever comes into view can still be avoided, from any line and at top speed',()=>{
 for(const [i,seed] of seeds(6).entries())for(const speed of [22,31]){
  const {met,caught}=sight(game,seed,{gear:i%2?'ski':'board',km:3,speed});
  assert.ok(met>90,'met '+met);assert.deepEqual(caught,[],'seed '+seed+' at '+speed+' m/s');
 }
});

test('the trail always holds something to ride round or take',()=>{
 for(const seed of seeds(24)){
  assert.ok(!laid(seed,0,FREE).some(o=>o.radius&&o.z<FREE),'a rider finds their feet first');
  for(const r of trail(game,seed)){
   assert.ok(r.empty<=150,`${r.empty} m of nothing on seed ${seed} at ${r.at} m`);
   assert.ok(r.share>=.5,`only ${Math.round(r.share*100)}% of screens hold something on seed ${seed}, ${r.from}-${r.to} m`);
  }
 }
 const all=seeds(24).map(seed=>trail(game,seed));
 for(const i of [0,1,2,3])assert.ok(all.reduce((a,r)=>a+r[i].share,0)/all.length>=(i?.7:.6),'range '+i);
});

test('lips and logs stand where they make sense, and differ by region',()=>{
 const lips=[0,1,2,3,4].map(()=>[0,0,0]),logs=[0,0,0,0,0];
 for(const seed of seeds(30))for(const o of rides(laid(seed,0,9000))){
  assert.equal(o.radius,0);assert.ok(Math.abs(o.x-route(o.z,seed))<3,'on the trail, within an easy turn');
  const [,shape,bucket]=/^(logslide0|lip\d)g(\d)$/.exec(o.model);assert.equal(o.grade,GRADES[bucket]);assert.equal(shape,o.type==='rail'?'logslide0':'lip'+o.variant);
  for(let d=-20;d<=20;d+=4)assert.ok(lakeAt(o.x,o.z+d,seed)<.35,'not out on a lake');
  const refuge=[-1,0,1].map(n=>generateChunk(Math.floor(o.z/CHUNK)+n,seed).items.find(q=>q.type==='cabin')).find(Boolean);
  if(refuge)assert.ok(Math.abs(refuge.z-o.z)>13,'clear of the cabin door');
  if(o.type==='rail')logs[biome(o.z)]++;else lips[biome(o.z)][o.variant]++;
 }
 assert.equal(lips[1][1]+lips[1][2],0,'the meadows roll');assert.ok(lips[3][2]>lips[3][1],'Granite Pass has the big ones');assert.ok(lips[0][2]===0);
 assert.ok(logs.every(n=>n>0)&&lips.every(l=>l.some(n=>n>0)),'every region has both');
 assert.equal(featureName({type:'rail',variant:0,natural:true}),'Fallen log');
});

test('the course knows where the refuge cabins stand',()=>{
 for(const seed of [3,77])for(let i=0;i<70;i++){
  const cabin=generateChunk(i,seed).items.find(o=>o.type==='cabin'),side=refugeSide(i);
  assert.equal(!!cabin,side!==0,'chunk '+i);if(cabin)assert.equal(Math.sign(cabin.x-route(cabin.z,seed)),side);
 }
});

test('every landing is clear for take-offs from 14 to 31 m/s',()=>{
 let lips=0;
 for(const seed of seeds(24)){
  const world=new World(seed);
  for(const o of rides(laid(seed,0,8000)))if(o.type==='kicker'){
   lips++;world.ensure(o.z);world.ensure(o.z+CHUNK);
   for(const q of [...world.chunks.values()].flatMap(c=>c.items))if(q.radius){
    const [lx,lz]=local(o,q.x,q.z);if(lz<-8||lz>flightRange(o.variant))continue;
    assert.ok(Math.abs(lx)-q.radius>=landingHalf(o.variant,Math.max(0,lz))-1e-6,`${q.type} ${lz.toFixed(0)} m past a lip on seed ${seed}`);
   }
  }
 }
 assert.ok(lips>300,lips+' lips');
});

test('riders of every speed take a lip and ride away from it',()=>{
 let flown=0;
 for(const seed of [7919,15838,23757])for(const o of rides(laid(seed,0,5200)))if(o.type==='kicker')for(const speed of [FLIGHT.slow,22,FLIGHT.fast])for(const jump of [false,true]){
  const r=new Run(seed,'board'),back=-KICKERS[o.variant].length-4;r.world.ensure(o.z);
  r.x=o.x+Math.sin(o.rot)*back;r.z=o.z+Math.cos(o.rot)*back;r.heading=o.rot;r.speed=speed;let air=false,down=0;const events=[];
  for(let i=0;i<120*6&&down<.35;i++){
   r.tick(STEP,{jump:jump&&r.feature?.id===o.id&&r.featureZ>-1.6&&!r.air});events.push(...r.drain());
   if(r.air)air=true;else if(air)down+=STEP;
  }
  assert.ok(events.includes(jump?'pop':'launch')&&air);assert.equal(r.crashes+r.bails,0,`hit something after a lip at ${speed} m/s on seed ${seed}, ${o.z.toFixed(0)} m`);flown++;
 }
 assert.ok(flown>150);
});

test('a fallen log takes a rider who lines up with it, and only bumps one who cuts across',()=>{
 for(const seed of seeds(8)){
  const o=rides(laid(seed,0,3000)).find(o=>o.type==='rail'),start=RAIL.length/2+RAIL.ramp+12;
  const at=(side,turn)=>{const r=new Run(seed,'ski');r.world.ensure(o.z);r.x=o.x-Math.sin(o.rot)*start+Math.cos(o.rot)*side;r.z=o.z-Math.cos(o.rot)*start-Math.sin(o.rot)*side;r.heading=o.rot+turn;r.speed=20;return r};
  for(const side of [-1,0,1]){const r=at(side,0),events=[];for(let i=0;i<120*3.2;i++){r.tick(STEP,{});events.push(...r.drain())}assert.ok(events.includes('grind'),side+' m beside the log');assert.ok(events.includes('trick'));assert.match(r.lastLanded,/^Log slide/);assert.equal(r.feats.slides,1)}
  const across=at(0,0);across.x=o.x-Math.cos(o.rot)*3;across.z=o.z+Math.sin(o.rot)*3;across.heading=o.rot+1.1;for(let i=0;i<60;i++){across.tick(STEP,{steer:1});assert.equal(across.grind,null)}
 }
});

test('Zen keeps the rides and the flags without the obstacles, and the park keeps its own course',()=>{
 const zen=new Run(42,'ski','zen').world,park=new Run(42,'ski','park').world,endless=new Run(42,'ski','endless').world;
 const all=w=>{w.ensure(600);w.ensure(700);return [...w.chunks.values()].flatMap(c=>c.items)},lane=o=>o.radius&&o.type!=='cabin'&&Math.abs(o.x-route(o.z,42))-o.radius<LANE;
 assert.ok(all(zen).some(o=>o.type==='marker'));assert.ok(laid(42,0,3000,false).some(o=>o.natural));assert.ok(!all(zen).some(lane));assert.ok(all(endless).some(lane));
 assert.ok(!all(park).some(o=>o.natural||lane(o)));
 assert.equal(STRETCH%CHUNK,0);assert.ok(height(0,0,42)<1e6);
});

test('dodging three metres takes under half a second',()=>{
 // Seconds from a straight run at 20 m/s. Quicker than this and a touch throws the rider across the trail.
 for(const [gear,before] of [['ski',.45],['board',.45]])assert.ok(dodge(game,gear,20,3)<=before,gear+' got slower');
});

// Steering that lags is quick on paper and still impossible to aim. These two hold what the riders with
// foresight never show: a tap is a small, finished correction, and pressing toward a thing gets you there.
test('a quick tap moves the rider less than it used to, and a long carve still carries',()=>{
 for(const [gear,before] of [['ski',1.74],['board',1.95]]){
  assert.ok(tap(game,gear,.08)<before-.7,gear+' drifts '+tap(game,gear,.08)+' m after a tap');
  assert.ok(tap(game,gear,.7)>8,gear+' stops dead after a carve');
 }
});

test('someone who only presses toward the next jump takes it straight and lands it',()=>{
 const rides=[1,2,3,4,5,6,7,8,9,10,11,12].flatMap(seed=>['ski','board'].flatMap(gear=>[.08,.15].map(poll=>beginner(game,seed,{gear,poll,first:true}))));
 const crooked=rides.flatMap(r=>r.crooked).sort((a,b)=>a-b);
 assert.ok(rides.filter(r=>r.landed).length>=rides.length*.9,rides.filter(r=>r.landed).length+' of '+rides.length+' landed');
 assert.ok(crooked[Math.floor(crooked.length/2)]<12,'take-offs '+crooked[Math.floor(crooked.length/2)].toFixed(0)+'° off line');
});

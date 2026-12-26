import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Run,STEP,CHUNK,SNAP_LOAD,TOP_SPEED,carve,flagPoints,route,surface,height,RECOVERY_SECONDS} from '../src/world.js';
import {loadGame,ride as bot} from '../tools/ride-sim.mjs';

const edge=()=>({heading:0,yaw:0,load:0,skid:0,side:0,rest:1,strain:0,rebound:0});
// Hold turns of `hold` seconds, left and right, and report what the edge did.
function rhythm(gear,hold,{speed=23,ground='packed',seconds=8}={}){
 const e=edge();let steer=1,at=0,turns=0,snaps=0,skid=0,most=0;
 for(let t=0;t<seconds;t+=STEP){
  if(t-at>=hold){at=t;steer=-steer;turns++}
  if(carve(e,steer,STEP,speed,gear,ground))snaps++;
  skid=Math.max(skid,e.skid);most=Math.max(most,e.load);
 }
 return {turns,snaps,skid,load:most,e};
}
// A rider alone on packed snow, clear of everything.
function alone(mode='endless',gear='board',speed=22){
 for(let seed=1;;seed++){
  const r=new Run(seed,gear,mode);r.world.nearby=()=>[];r.world.ensure(700);r.z=700;r.x=route(700,seed);r.lastZ=700;r.lastX=r.x;r.flagZ=1e9;r.speed=speed;
  if([0,40,80,120,160].every(d=>surface(route(700+d,seed),700+d,seed)==='packed'))return r;
 }
}
function go(r,seconds,input=()=>({}),until=()=>false){
 const events=[];for(let i=0;i<Math.round(seconds/STEP);i++){r.tick(STEP,input(r));events.push(...r.drain());if(until(r,events))break}
 return events;
}
const solid=(r,type='tree',side=0,ahead=.06,scale=1)=>{const x=r.x+side,z=r.z+ahead;return {id:type+side+ahead,type,x,z,y:height(x,z,r.seed),scale,variant:0,rot:0,radius:scale*(type==='log'?2.16:type==='rock'?.79:.68)}};

test('a held edge stores the turn and gives it back when it changes',()=>{
 for(const gear of ['ski','board']){
  const e=edge();let last=0;
  for(let t=0;t<.75;t+=STEP){assert.equal(carve(e,1,STEP,22,gear),0);assert.ok(e.load>=last);last=e.load}
  assert.ok(e.load>.5&&e.load<1&&e.skid===0);const stored=e.load,snap=carve(e,-1,STEP,22,gear);
  assert.equal(snap,stored,'the whole load comes back');assert.ok(e.load<.02);assert.ok(e.rebound>0);
  // More load, a tighter arc.
  const early=edge(),late=edge();for(let t=0;t<.35;t+=STEP)carve(early,1,STEP,22,gear);for(let t=0;t<.9;t+=STEP)carve(late,1,STEP,22,gear);
  assert.ok(late.heading>early.heading);
 }
 const e=edge();for(let t=0;t<.12;t+=STEP)carve(e,1,STEP,22,'board');assert.ok(e.load<SNAP_LOAD);assert.equal(carve(e,-1,STEP,22,'board'),0,'a tap stores too little to snap');
});

test('turns of about half a second to a good second link by themselves',()=>{
 for(const gear of ['ski','board']){
  for(const hold of [.45,.7,1,1.2]){const r=rhythm(gear,hold);assert.equal(r.snaps,r.turns,gear+' snaps out of every '+hold+' s turn');assert.equal(r.skid,0)}
  assert.equal(rhythm(gear,.15).snaps,0,'wiggling the keys is no carve');
  assert.ok(rhythm(gear,2.4).skid>.9,'held too long at speed the edge breaks');
  assert.ok(rhythm(gear,2.4,{speed:12}).skid===0,'slow turns may be as long as they like');
  assert.ok(rhythm(gear,.7,{ground:'ice'}).skid>.5,'thrown over on ice it slides');
 }
 const ski=rhythm('ski',.5),board=rhythm('board',.5);assert.ok(ski.load>board.load,'skis load quicker');
});

test('a clean carve keeps its speed, a skid scrubs it',()=>{
 for(const gear of ['ski','board']){
  const speeds=input=>{let sum=0,n=0;const r=alone('zen',gear,22);go(r,7,r=>{sum+=r.speed;n++;return input(r)});return sum/n};
  const straight=speeds(()=>({})),linked=speeds(r=>({steer:Math.floor(r.time/.7)%2?1:-1})),held=speeds(()=>({steer:1}));
  assert.ok(linked>straight-1.6,`${gear}: linked turns ride at ${linked.toFixed(1)}, straight ${straight.toFixed(1)}`);
  assert.ok(held<linked-3,`${gear}: one long turn drags at ${held.toFixed(1)}`);
 }
 const r=alone();go(r,.6,()=>({steer:1}));assert.ok(r.load>.3);go(r,.35,()=>({steer:1,brake:true}));assert.ok(r.skid>.9&&r.load<.05,'the brake lets the edge go');
});

test('a loaded edge pops higher, a board most of all, and speed stays bounded',()=>{
 const pop=(gear,hold)=>{const r=alone('endless',gear);go(r,hold,()=>({steer:1}));r.tick(STEP,{steer:1,jump:true});return r.vy};
 assert.ok(pop('board',.8)>pop('board',0)+.6);assert.ok(pop('ski',.8)>pop('ski',0)+.3);assert.ok(pop('board',.8)>pop('ski',.8));
 const r=alone();r.flow=1;go(r,12,r=>({tuck:true,steer:Math.floor(r.time/.8)%2?1:-1}));assert.ok(r.topSpeed>28&&r.topSpeed<=TOP_SPEED);
});

test('rhythm carries flow two thirds of the way, the rest takes different moves',()=>{
 const r=alone('endless','board'),turning=r=>({steer:Math.floor(r.time/.7)%2?1:-1});
 let events=go(r,30,turning);const steady=r.flow;
 assert.ok(steady>.3&&steady<.7,'turns alone settle at '+steady.toFixed(2));assert.ok(events.includes('snap')&&!events.includes('flow'));
 assert.equal(r.combo,1+3*r.flow);assert.equal(r.feats.snaps,events.filter(e=>e==='snap').length);
 const gain=move=>{const before=r.flow;r.liftFlow(move,.2);return r.flow-before};
 r.flow=.5;const fresh=gain('lip');r.flow=.5;const again=gain('lip');r.flow=.5;const other=gain('pass');
 assert.ok(Math.abs(again-fresh/2)<1e-9,'the same move twice brings half');assert.ok(Math.abs(other-fresh)<1e-9);
 r.drain();for(const move of ['a','b','c','d','e','f'])r.liftFlow(move,.2);
 assert.equal(r.flow,1);assert.deepEqual(r.drain(),['flow'],'announced once');assert.equal(r.inFlow,true);
 // Earned, it lasts while the rider just rides.
 const start=r.time;events=go(r,30,()=>({}),(_,e)=>e.includes('flowlost'));
 assert.ok(events.includes('flowlost'));assert.ok(r.time-start>8,'full flow lasts '+(r.time-start).toFixed(1)+' s');assert.ok(r.feats.flowTime>8);assert.ok(r.flow>.65);
 // The longer a rider has been up, the more a move is worth; a fall starts that over.
 const lift=warm=>{r.warm=warm;r.flow=.3;r.lastMove='';r.liftFlow('lip',.2);return r.flow-.3};
 assert.ok(lift(1)>lift(0)*2.2&&lift(0)>.05);r.warm=1;r.dropFlow(.5);assert.equal(r.warm,.5);r.dropFlow(1);assert.equal(r.warm,0);assert.equal(r.flow,0);
 const slow=alone(),quick=alone();slow.flow=quick.flow=.6;go(slow,1);go(quick,1,()=>({brake:true}));assert.ok(quick.flow<slow.flow-.1,'braking lets it run out');
});

test('flags in a row are worth more up to a cap, and one left behind ends the line',()=>{
 const r=new Run(7919,'ski'),flags=[];for(let z=0;z<900;z+=CHUNK){r.world.ensure(z);for(const c of r.world.chunks.values())for(const f of c.flags)if(!flags.some(q=>q.id===f.id))flags.push(f)}
 flags.sort((a,b)=>a.z-b.z);const solids=r.world.nearby.bind(r.world);r.world.nearby=(...at)=>solids(...at).filter(o=>!o.radius&&!o.natural);
 const take=f=>{r.x=f.x;r.z=f.z-.1;r.speed=15;r.world.ensure(r.z);const before=r.score,flow=r.combo;r.tick(STEP,{});return r.score-before-15*STEP*flow*.6};
 for(let i=0;i<12;i++){
  const paid=take(flags[i]);assert.equal(r.line,i+1);assert.equal(r.lastFlag,flagPoints(i+1));assert.ok(Math.abs(paid-r.lastFlag)<.2,'the flag paid what it says');
 }
 assert.equal(flagPoints(1),40);assert.equal(flagPoints(9),200);assert.equal(r.lastFlag,200);assert.equal(r.feats.line,12);r.drain();
 take(flags[13]);const events=r.drain();assert.ok(events.includes('linebreak'));assert.ok(events.includes('collect'));assert.equal(r.line,1);assert.equal(r.lastFlag,40);
 take(flags[15]);assert.ok(!r.drain().includes('linebreak'),'a line of one is no loss to announce');
});

test('close passes pay for nerve and speed once the obstacle is behind, and hits never do',()=>{
 const pass=(gap,speed)=>{const r=alone('endless','ski',speed),o=solid(r,'tree',.68+gap,4);r.world.nearby=()=>[o];const events=go(r,1,()=>({}));return {r,events,o}};
 const near=pass(.5,24),wide=pass(1.2,24),slow=pass(.5,15);
 for(const p of [near,wide,slow])assert.equal(p.events.filter(e=>e==='near').length,1);
 assert.ok(near.r.lastNear>wide.r.lastNear+15);assert.ok(near.r.lastNear>slow.r.lastNear+10);assert.ok(near.r.flow>wide.r.flow&&near.r.flow>slow.r.flow);
 assert.equal(near.r.feats.nears,1);assert.ok(!pass(1.9,24).events.includes('near'),'two metres is not close');
 const hit=alone();const tree=solid(hit,'tree',0,3);hit.world.nearby=()=>[tree];const events=go(hit,1);assert.ok(events.includes('stumble')&&!events.includes('near'));assert.equal(hit.lastNear,0);
 // Hopping a trunk counts too.
 const hop=alone('endless','board',20),log=solid(hop,'log',0,7.5);log.rot=Math.PI/2;hop.world.nearby=()=>[log];const hopped=go(hop,1.2,r=>({jump:r.time<STEP*2}));assert.ok(hopped.includes('near'));assert.equal(hop.crashes,0);
});

test('tricks work in every mode, and each mode shows one multiplier',()=>{
 for(const mode of ['endless','daily','zen','park'])for(const flow of [0,.8]){
  const r=alone(mode);r.flow=flow;r.world.nearby=()=>[];r.air=.05;r.vy=8;r.launched=true;r.airTime=.05;let card=null,before=0;
  const events=go(r,3,r=>{card=r.trickPreview;before=r.score;return {steer:Math.abs(r.spin)<Math.PI*1.72?1:0,tuck:r.airTime>.1&&r.airTime<.7}},(_,e)=>e.includes('trick')||e.includes('bail'));
  assert.ok(events.includes('trick'),mode);assert.match(r.lastTrickName,/360/);assert.equal(r.landingQuality,'stomped');
  assert.ok(Math.abs(card.points-r.lastTrickDetail.points)<=r.lastTrick*.004+1,`${mode}: the card said ${card.points}, the landing paid ${r.lastTrickDetail.points}`);
  assert.ok(Math.abs(r.score-before-r.lastTrick)<1,'the number on the card is the number banked');
  assert.equal(r.bestTrick,r.lastTrick);assert.equal(r.tricks,1);assert.equal(r.feats.spin,360);assert.equal(r.feats.styled,360);
  if(mode==='park'){assert.equal(r.combo,1,'flow pays nothing in the park');assert.equal(r.lastTrickDetail.multiplier,1);assert.equal(r.chain,1.5);assert.ok(r.chainTime>0)}
  else{assert.equal(r.chain,1,'no chain outside the park');assert.equal(r.chainTime,0);assert.ok(Math.abs(r.lastTrickDetail.multiplier-(1+3*flow))<.12)}
 }
 const flat=alone(),lip=alone();for(const r of [flat,lip]){r.beginTrick();r.launched=r===lip;r.spin=Math.PI*2;r.airTime=1;r.touchDown()}
 assert.ok(Math.abs(flat.lastTrick-lip.lastTrick/2)<=1,'a hop off flat snow pays half');
});

test('an unfinished flip costs flow and speed, never a chance, and the fall is protected',()=>{
 for(const mode of ['endless','daily','zen']){
  const r=alone(mode);r.flow=.9;r.speed=24;r.air=.4;r.vy=0;r.airTime=.4;r.flip=2.5;
  const events=go(r,1,()=>({}),(_,e)=>e.includes('bail'));
  assert.ok(events.includes('bail')&&!events.includes('trick'));assert.equal(r.bails,1);assert.equal(r.lives,3);assert.equal(r.crashes,0);assert.equal(r.crashed,false);
  assert.ok(r.flow>.35&&r.flow<.42);assert.ok(r.speed<14);assert.ok(r.recovery>1.4);assert.equal(r.lastTrickDetail.points,0);
  const tree=solid(r);r.world.nearby=()=>[tree];assert.ok(!go(r,.5).includes('stumble'),'no crash straight out of a fall');assert.equal(r.lives,3);
 }
});

test('one fall at a time: nobody bails again while still getting up',()=>{
 // Pushed along by a tree in the park, tick after tick.
 const r=alone('park');r.flow=1;let tree=solid(r);r.world.nearby=()=>[tree];r.tick(STEP,{});assert.deepEqual(r.drain().filter(e=>e==='bail'),['bail']);
 const flow=r.flow,speed=r.speed;
 for(let i=0;i<120;i++){
  // Now and then the contact is a new one, as it is along a row of trunks.
  if(i%3===0){tree={...solid(r),id:'t'+i}}r.tick(STEP,{});
 }
 assert.ok(!r.drain().includes('bail'));assert.equal(r.bails,1);assert.ok(r.flow>flow-.05,'flow falls once');assert.ok(r.speed>=speed*.9,'and so does speed');
 // Landing upside down or against a tree in that time is no second fall, on either course.
 for(const mode of ['park','endless'])for(const into of [false,true]){
  const q=alone(mode);q.recovery=1;q.air=.02;q.vy=-1;q.airTime=.6;q.flip=2.4;const o=solid(q);q.world.nearby=()=>into?[o]:[];go(q,.1);
  assert.equal(q.bails,0);assert.equal(q.air,0);assert.equal(q.flip,0,'the unfinished flip is over');assert.equal(q.tricks+q.lastTrick,0);
 }
 // Up again, the next one counts.
 r.world.nearby=()=>[];go(r,1.2);assert.equal(r.recovery,0);const o=solid(r);r.world.nearby=()=>[o];r.tick(STEP,{});assert.ok(r.drain().includes('bail'));assert.equal(r.bails,2);
});

test('nobody stays caught, however the trunks stand',()=>{
 // In the released game a rider who let go of the keys could hang between two trees for good.
 for(const mode of ['zen','park'])for(const seed of [1,2,9,10,11].map(n=>n*7919).concat(42)){
  const r=new Run(seed,'board',mode);let mark=0,at=0;
  while(r.z<900){r.tick(STEP,{});r.drain();if(r.z>mark+3){mark=r.z;at=r.time}assert.ok(r.time-at<3.5,`${mode} seed ${seed}: no way on from ${mark.toFixed(0)} m`)}
  assert.equal(r.lives,3);
 }
 const wedged=alone('zen');const pair=[solid(wedged,'tree',-.8,.6),solid(wedged,'tree',.85,.5)];wedged.world.nearby=()=>pair;const from=wedged.z;go(wedged,4);assert.ok(wedged.z>from+6);
});

test('a stumble takes all flow and ends the clean ride, but not the best of it',()=>{
 const r=alone();go(r,6);r.flow=1;const clean=r.feats.clean;assert.ok(clean>100);
 const tree=solid(r);r.world.nearby=()=>[tree];r.tick(STEP,{});assert.ok(r.drain().includes('stumble'));assert.equal(r.flow,0);assert.equal(r.combo,1);assert.equal(r.recovery,RECOVERY_SECONDS);
 r.world.nearby=()=>[];go(r,1);assert.equal(r.feats.clean>=clean&&r.feats.clean<clean+1,true);
});

test('the same seed and the same keys give the same run, on skis and board',async()=>{
 const game=await loadGame(fileURLToPath(new URL('..',import.meta.url))),keys=t=>({steer:[1,0,-1,-1,0,1][Math.floor(t*2.3)%6],tuck:t%5>4,brake:t%7>6.8,jump:t%3<.02});
 for(const gear of ['ski','board'])for(const mode of ['endless','zen','park']){
  const run=()=>{const r=new Run(99,gear,mode),events=go(r,25,r=>keys(r.time));return JSON.stringify([r.x,r.z,r.heading,r.score,r.flow,r.feats,r.lives,events])};
  assert.equal(run(),run());
 }
 const a=bot(game,'cautious',7919,{km:.6}),b=bot(game,'cautious',7919,{km:.6});assert.deepEqual(a,b);
});

test('hands off the keys is out soon, a careful rider gets well down the mountain',async()=>{
 const game=await loadGame(fileURLToPath(new URL('..',import.meta.url)));let out=0;
 for(let i=1;i<=20;i++)if(bot(game,'idle',i*7919,{km:1.5}).crashed)out++;
 assert.ok(out>=18,out+' of 20 riders who never steer were out within 1.5 km');
 for(let i=1;i<=6;i++){const r=bot(game,'cautious',i*7919,{km:.8,gear:i%2?'ski':'board'});assert.ok(!r.crashed,'a careful rider was out after '+r.distance+' m on seed '+i)}
});

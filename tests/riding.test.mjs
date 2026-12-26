import assert from 'node:assert/strict';
import test from 'node:test';
import {createRiderParts,poseRider,poseWalking,LEG} from '../src/rider.js';
import {slopeFrame,placeOnSlope,pressure,RIDER_SCALE} from '../src/riding.js';
import {trackVertices} from '../src/tracks.js';
import {scenicGround} from '../src/world.js';

function point(p,x,y,z){
 return p.offset.map((v,i)=>v+x*p.matrix[i]+y*p.matrix[i+3]+z*p.matrix[i+6]);
}
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
// Where the sole of a boot belongs: on its own ski, or on its side of the board.
const binding=(rig,gear,i,side)=>gear==='ski'?point(rig.filter(p=>p.key==='skis')[i],.20*side,LEG.sole.ski,0):point(rig.find(p=>p.key==='board'),0,LEG.sole.board,-.32*side);

test('both boot soles stay seated as the skis and board roll, spin and flip',()=>{
 for(const gear of ['board','ski'])for(const edge of [-1,0,1])for(const air of [0,1.6])for(const switchRiding of [false,true]){
  const rig=poseRider({gear,edge,air,flip:air,grabBlend:air?1:0,switchRiding,grabCurrent:'Tail grab',speed:24});
  const boots=rig.filter(p=>p.key==='boot'),skis=rig.filter(p=>p.key==='skis');
  assert.equal(skis.length,gear==='ski'?2:0);
  for(const [i,side] of [-1,1].entries()){
   assert.ok(distance(boots[i].offset,binding(rig,gear,i,side))<1e-6);
   if(!air&&gear==='ski'){
    assert.ok(Math.abs(point(skis[i],side*.20+edge*(switchRiding?-1:1)*.074,0,0)[1])<1e-6);
   }
  }
  assert.ok(rig.every(part=>[...part.offset,...part.matrix].every(Number.isFinite)));
 }
});

test('ski draw ranges split between the two independent bindings',()=>{
 for(const rider of ['male','female']){
  const skis=createRiderParts({rider}).get('skis');
  assert.equal(skis.length%54,0);
  for(let i=0;i<skis.length;i+=9)assert.equal(Math.sign(skis[i]),i<skis.length/2?-1:1);
 }
});

test('board follows the rendered snow plane and drops its goggles on the descent',()=>{
 const run={seed:29,x:.45,z:11.51,heading:0,gear:'board',air:0,edge:0};
 const slope=slopeFrame(run),pose=placeOnSlope(poseRider(run),slope);
 const board=pose.find(p=>p.key==='board');
 for(const z of [-.60,.60]){
  const [dx,dy,dz]=point(board,0,0,z).map(v=>v*RIDER_SCALE);
  assert.ok(Math.abs(slope.y+dy-scenicGround(run.x+dx,run.z+dz,run.seed))<.024);
 }
 assert.ok(pose.find(p=>p.key==='goggles').offset[1]<pose.find(p=>p.key==='head').offset[1]-.07);
 const indoor=poseWalking({phase:0,speed:0},0);
 assert.deepEqual(indoor.find(p=>p.key==='goggles').offset,indoor.find(p=>p.key==='head').offset);
});

test('ski pressure changes grooves and a board braking skid fans out without changing travel',()=>{
 const mark={x:0,z:0,h:0,turn:1,edge:1,surface:'packed'};
 const tracks=(gear,p)=>trackVertices([p,{...p,z:1}],gear,[-5,-5]);
 const pair=tracks('ski',mark);
 assert.ok(pair[3]>pair[27],'outside ski loads up');
 const glide=tracks('board',mark),skid=tracks('board',{...mark,brakeBlend:1,brakeSide:1});
 assert.ok(skid[4]-skid[0]>glide[4]-glide[0]);
 assert.equal(tracks('ski',{...mark,air:true}).length,0);
 assert.equal(pressure({...mark,grind:{},brakeBlend:1}).bank,0);
});

// The pose of one part, and where the hands end up.
const part=(rig,key)=>rig.find(p=>p.key===key),hands=rig=>rig.filter(p=>p.key==='forearm').map(p=>point(p,0,.325,0));
const pose=(gear,state={})=>poseRider({gear,speed:23,edge:0,air:0,land:0,tuck:0,time:0,...state},{reduced:true});
const lip={type:'kicker',variant:1};

test('the body follows the load: hips in, shoulders out and the inside hand low',()=>{
 for(const gear of ['ski','board'])for(const edge of [-1,1]){
  const light=pose(gear,{edge,flex:0}),loaded=pose(gear,{edge,flex:1}),hip=rig=>part(rig,'torso').offset,neck=rig=>point(part(rig,'torso'),0,.6,0);
  assert.ok(edge*hip(loaded)[0]>edge*hip(light)[0]+.12,'hips drop to the inside');assert.ok(hip(loaded)[1]<hip(light)[1]-.05,'and lower');
  const tilt=rig=>edge*(neck(rig)[0]-hip(rig)[0]);assert.ok(tilt(loaded)<tilt(light)-.1,'shoulders stay over the outside edge');
  const lowest=rig=>Math.min(...hands(rig).map(h=>h[1]));assert.ok(lowest(loaded)<lowest(light)-.1,'a hand reaches for the snow');
  assert.ok(pressure({gear,edge,speed:23,flex:1}).bank*edge>pressure({gear,edge,speed:23}).bank*edge+.1,'more load, more edge');
  if(gear==='ski'){const [left,right]=hands(loaded),inside=edge<0?left:right,outside=edge<0?right:left;assert.ok(inside[1]<outside[1]-.1,'it is the inside one')}
 }
});

test('the legs stretch as the edge changes, fold before a lip and spring off it',()=>{
 for(const gear of ['ski','board']){
  const height=state=>part(pose(gear,state),'torso').offset[1],glide=height();
  assert.ok(height({rise:1})>glide+.05);assert.ok(height({lift:1,feature:lip,featureZ:-.3})<glide-.08,'a crouch builds towards the lip');
  assert.ok(Math.abs(height({lift:.2,feature:lip,featureZ:-6})-glide)<.02,'not at the foot of it');assert.ok(height({air:.4,vy:7})>glide-.02);
  const arms=rig=>Math.max(...hands(rig).map(h=>h[1]))-part(rig,'torso').offset[1];
  assert.ok(arms(pose(gear,{edge:-1,brakeBlend:.9,brakeSide:-1}))>arms(pose(gear,{edge:-1}))+.05,'arms come up in a skid');
 }
});

test('no pose tears the rider off the gear or pulls a limb out of its joint',()=>{
 const rest={shin:LEG.shin,thigh:LEG.thigh,'upper-arm':.31,forearm:.325};
 for(const gear of ['ski','board'])for(const edge of [-1,-.4,0,1])for(const flex of [0,1])for(const rise of [0,1])for(const brakeBlend of [0,.8])for(const switchRiding of [false,true])for(const more of [{},{lift:1,feature:lip,featureZ:-.2},{air:.3,vy:7}]){
  const rig=pose(gear,{edge,flex,rise,brakeBlend,brakeSide:edge||1,switchRiding,...more});
  const boots=rig.filter(p=>p.key==='boot'),skis=rig.filter(p=>p.key==='skis');
  for(const [i,side] of [-1,1].entries())assert.ok(distance(boots[i].offset,binding(rig,gear,i,side))<1e-6,'boots stay in the bindings');
  for(const p of rig)if(rest[p.key])assert.ok(distance(p.offset,point(p,0,rest[p.key],0))<rest[p.key]*1.012,p.key+' overstretched');
 }
 // A run from before these fields existed, or a parked rider, poses as ever.
 assert.ok(poseRider({gear:'board',speed:20,edge:.5}).every(p=>[...p.offset,...p.matrix].every(Number.isFinite)));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createRiderParts,poseRider,poseWalking,poseSeated,GRABS,LEG} from '../src/rider.js';

const col=(m,i)=>[m[3*i],m[3*i+1],m[3*i+2]],size=v=>Math.hypot(...v),unit=v=>v.map(x=>x/size(v)),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),degrees=x=>x*180/Math.PI,parts=(pose,key)=>pose.filter(p=>p.key===key);
// What a pose asks of each leg: the ankle forwards and sideways, the knee, and the length of the bones.
function legs(pose){
 return parts(pose,'boot').map((boot,i)=>{
  const shin=parts(pose,'shin')[i],thigh=parts(pose,'thigh')[i],up=unit(col(boot.matrix,1)),toe=unit(col(boot.matrix,2)),side=unit(col(boot.matrix,0));
  const bone=unit(col(shin.matrix,1)),knee=add(shin.offset,col(shin.matrix,1),LEG.shin),ankle=LEG.ankle.reduce((p,v,k)=>add(p,col(boot.matrix,k),v),boot.offset);
  return {flex:degrees(Math.atan2(dot(bone,toe),dot(bone,up))),tilt:degrees(Math.asin(dot(bone,side))),knee:degrees(Math.acos(Math.max(-1,-dot(bone,unit(col(thigh.matrix,1)))))),
   stretch:Math.max(Math.abs(size(col(shin.matrix,1))-1),Math.abs(size(col(thigh.matrix,1))-1)),apart:Math.max(size(add(ankle,shin.offset,-1)),size(add(knee,thigh.offset,-1)))};
 });
}
const ride=(gear,more={})=>({gear,edge:0,air:0,speed:20,time:.55,...more});
function*rides(){
 for(const gear of ['board','ski'])for(const switchRiding of [false,true]){
  for(const edge of [-1,-.5,0,.5,1])for(const flex of [0,1])for(const tuck of [0,.5,1])yield [`${gear} edge ${edge} flex ${flex} tuck ${tuck}`,ride(gear,{edge,flex,tuck,switchRiding,speed:10+16*tuck})];
  for(const brakeSide of [-1,1])for(const brakeBlend of [.5,1])yield [gear+' brake',ride(gear,{brakeBlend,brakeSide,switchRiding})];
  for(const land of [.5,1])for(const edge of [-.8,0,.8])yield [gear+' land',ride(gear,{land,edge,flex:.6,switchRiding})];
  for(const vy of [-6,0,6])for(const air of [.2,.6,2])yield [gear+' air',ride(gear,{air,vy,switchRiding})];
  for(const railBalance of [-1,0,1])yield [gear+' rail',ride(gear,{grind:{type:'rail'},railBalance,switchRiding})];
 }
}
test('no pose bends a leg further than a body can',()=>{
 const check=(name,pose,ankle,knee,back=0)=>{for(const l of legs(pose)){
  assert.ok(l.flex>=back&&l.flex<ankle,name+': ankle at '+l.flex.toFixed()+' degrees');assert.ok(Math.abs(l.tilt)<24,name+': ankle '+l.tilt.toFixed()+' degrees sideways');
  assert.ok(l.knee>knee,name+': knee at '+l.knee.toFixed()+' degrees');assert.ok(l.stretch<.03&&l.apart<.004,name+': the leg stays in one piece');
 }};
 for(const [name,run] of rides())check(name,poseRider(run),56,52);
 for(const [gear,grabs] of Object.entries(GRABS))for(const grabCurrent of Object.keys(grabs))for(const grabBlend of [.2,.4,.6,.8,1])for(const switchRiding of [false,true])
  check(gear+' '+grabCurrent+' at '+grabBlend,poseRider(ride(gear,{air:2,grabBlend,grabCurrent,switchRiding})),56,48);
 for(let phase=0;phase<6.3;phase+=.3)check('walk '+phase.toFixed(1),poseWalking({speed:1,phase},1),62,70,-34);
 for(const at of ['cat','fire','mug'])check(at,poseWalking({speed:0,phase:0},1,false,{at,amount:1}),62,62);
 for(const time of [0,1,2])check('sofa',poseSeated(time),62,62,-24);
});
test('a grab holds the edge of the deck, and arms keep their length',()=>{
 for(const [gear,grabs] of Object.entries(GRABS))for(const [grabCurrent,held] of Object.entries(grabs)){
  const pose=poseRider(ride(gear,{air:2,grabBlend:1,grabCurrent})),arm=parts(pose,'forearm')[held.side<0?0:1],palm=add(arm.offset,col(arm.matrix,1),.325),deck=parts(pose,gear==='ski'?'skis':'board')[0];
  const edge=held.grip.reduce((p,v,k)=>add(p,col(deck.matrix,k),v),deck.offset);
  assert.ok(size(add(palm,edge,-1))<.03,`${gear} ${grabCurrent}: the hand is ${size(add(palm,edge,-1)).toFixed(2)} away`);
  assert.ok(gear==='ski'?Math.abs(Math.abs(held.grip[0])-.23)<.05:Math.abs(held.grip[0])>.2||held.grip[2]<-.75,grabCurrent+' takes an edge');
  for(const key of ['upper-arm','forearm'])for(const p of parts(pose,key))assert.ok(size(col(p.matrix,1))<1.06,grabCurrent+' arms');
 }
 for(let phase=0;phase<6.3;phase+=.3)for(const key of ['upper-arm','forearm'])for(const p of parts(poseWalking({speed:1,phase},1),key))assert.ok(Math.abs(size(col(p.matrix,1))-1)<.02,'arms swing without stretching');
});
test('riders stay within the cost of a frame',()=>{
 for(const rider of ['male','female']){const model=createRiderParts({rider});for(const gear of ['board','ski']){
  const drawn=poseRider(ride(gear)).reduce((n,p)=>n+model.get(p.key).length/27*(p.half===undefined?1:.5),0);assert.ok(drawn<41000,`${rider} on a ${gear}: ${drawn} triangles`);
 }}
});

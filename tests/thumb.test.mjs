import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Run,STEP} from '../src/world.js';
import {Thumb,airLeft} from '../src/thumb.js';

const REACH=78;
// Rides with the thumb alone, as the game does: `plan` puts fingers down and lifts them by the clock.
function go(run,thumb,seconds,plan=()=>{},events=[]){
 for(let i=0;i<seconds/STEP;i++){
  plan(run.time);const jump=thumb.jump;thumb.jump=false;
  run.tick(STEP,{...thumb.ride(run,STEP,run.time*1000),jump});events.push(...run.drain());
 }
 return events;
}
const alone=(gear='board',mode='zen')=>{const r=new Run(5,gear,mode);r.world.nearby=()=>[];return r};
const tap=(thumb,run,id=1)=>{thumb.press(id,200,500,run,run.time*1000);thumb.release(id,run,run.time*1000+80)};

test('dragging up or down does nothing at all, wherever the thumb goes',()=>{
 for(const dy of [-300,-60,60,300]){
  const a=alone(),b=alone(),up=new Thumb(),still=new Thumb();
  up.press(1,200,500,a,0);still.press(1,200,500,b,0);up.move(1,200,500+dy,REACH);
  go(a,up,4);go(b,still,4);
  assert.deepEqual([a.x,a.z,a.speed,a.tuck],[b.x,b.z,b.speed,b.tuck]);
 }
});
test('the line sets the speed: straight runs fast, a held turn slows down',()=>{
 for(const gear of ['ski','board']){
  const fast=alone(gear);go(fast,new Thumb(),14);assert.ok(fast.topSpeed*3.6>=100,`${gear}: ${fast.topSpeed*3.6} km/h`);
  const slow=alone(gear),thumb=new Thumb();go(slow,thumb,6);const before=slow.speed;
  thumb.press(1,200,500,slow,slow.time*1000);thumb.move(1,200+REACH,500,REACH);go(slow,thumb,4);
  assert.ok(slow.speed<before*.65,`${gear}: ${before} to ${slow.speed}`);
 }
});
test('no tuck while steering, on a log, getting up or on the tricks course',()=>{
 const thumb=new Thumb(),run={air:0,vy:0,flip:0,grind:null,recovery:0,park:false},after=extra=>{thumb.clear();for(let i=0;i<30;i++)thumb.ride({...run,...extra},.1,i*100);return thumb.ride({...run,...extra},.1,3000).tuck};
 assert.equal(after({}),true);
 for(const extra of [{grind:{}},{recovery:1},{park:true}])assert.equal(after(extra),false,JSON.stringify(extra));
 thumb.clear();thumb.press(1,0,0,run,0);thumb.move(1,REACH/2,0,REACH);for(let i=0;i<30;i++)thumb.ride(run,.1,i*100);assert.equal(thumb.ride(run,.1,3000).tuck,false);
});
test('a tap jumps, a drag does not, and a second finger jumps at once',()=>{
 const run=alone(),thumb=new Thumb();
 thumb.press(1,200,500,run,0);thumb.move(1,260,500,REACH);thumb.release(1,run,90);assert.equal(thumb.jump,false);
 thumb.press(1,200,500,run,0);thumb.release(1,run,900);assert.equal(thumb.jump,false,'a long press is no tap');
 thumb.press(1,200,500,run,0);thumb.release(1,run,90,false);assert.equal(thumb.jump,false,'an interrupted touch is no tap');
 thumb.press(1,200,500,run,0);thumb.release(1,run,90);assert.equal(thumb.jump,true);thumb.jump=false;
 thumb.press(1,200,500,run,0);thumb.move(1,240,500,REACH);thumb.press(2,50,500,run,500);assert.equal(thumb.jump,true);assert.ok(thumb.steer>.4);
});
test('a tap in the air flips and lands, and never starts a flip there is no time for',()=>{
 for(const vy of [3,4.5,5.4,6,6.5,7,8,9.5,11.5])for(const wait of [0,.1,.3,.6])for(const taps of [1,2]){
  const run=alone(),thumb=new Thumb();go(run,thumb,1);
  run.vy=vy;run.air=.05;run.launchAt=-9;let flipped=0,done=0;const from=run.time;
  const events=go(run,thumb,3.5,now=>{if(done<taps&&run.air>0&&now-from>=wait+done*.25){done++;tap(thumb,run);if(thumb.flipTo)flipped++;thumb.jump=false}});
  assert.ok(!events.includes('bail')&&!events.includes('stumble'),`vy ${vy}, tap at ${wait}, ${taps}`);
  if(vy>=8&&!wait)assert.ok(run.feats.flips>=1,`vy ${vy} has room for a flip`);
  if(vy<=5.4)assert.equal(flipped,0,`vy ${vy} has not`);
 }
});
test('a finger held in the air grabs and lets go in time, at any moment',()=>{
 for(const vy of [5.4,7,9,11])for(const wait of [.02,.2,.5,.8]){
  const run=alone(),thumb=new Thumb();go(run,thumb,1);
  run.vy=vy;run.air=.05;run.launchAt=-9;let down=false;const from=run.time;
  const events=go(run,thumb,3,now=>{if(!down&&now-from>=wait){down=true;thumb.press(1,200,500,run,now*1000)}if(thumb.grabbing)assert.ok(airLeft(run)>.2)});
  assert.ok(!events.includes('bail'),`vy ${vy}, held from ${wait}`);
  if(vy>=9&&wait<.3)assert.ok(run.feats.grab>=.3,`vy ${vy}: ${run.feats.grab}`);
 }
});
test('nothing is drawn over the snow to explain or hold the controls',async()=>{
 const page=await readFile(new URL('../index.html',import.meta.url),'utf8'),hud=page.slice(page.indexOf('<section id="hud"'),page.indexOf('<section id="pause-panel"'));
 assert.ok(hud.length>500);
 assert.doesNotMatch(hud,/data-touch|touch-stick|play-hint|class="keys/);
 assert.doesNotMatch(page,/push up|pull down/i);
});

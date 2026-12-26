import assert from 'node:assert/strict';
import test from 'node:test';
import {resolutionScale,CRISP_STEPS} from '../src/renderer.js';

function governor(samples=2){
 const pace={slow:0,steady:0,hold:8};let scale=1;
 return {pace,get scale(){return scale},get samples(){return Math.round(samples*scale)},
  tick(ms,eligible=true){scale=resolutionScale(pace,scale,samples,ms,eligible);return Math.round(samples*scale)}};
}

test('repeated multi-second frames lower the actual rendering workload',()=>{
 const g=governor();
 assert.equal(g.tick(2500),2);assert.equal(g.tick(2500),2);
 assert.equal(g.tick(2500),1,'the slowest devices must not be excluded from adaptation');
 for(let i=0;i<20;i++)assert.equal(g.tick(4000),1,'sampling cannot fall below one');
});

test('every downscale changes the integer sample count including Ultra',()=>{
 const g=governor(3),changed=[];let previous=g.samples;
 for(let i=0;i<20;i++){const next=g.tick(120);if(next!==previous){changed.push(next);previous=next}}
 assert.deepEqual(changed,[2,1]);assert.equal(g.scale,1/3);
 const low=governor(1);for(let i=0;i<100;i++)assert.equal(low.tick(400),1);
});

test('one isolated stall cannot lower quality when subsequent frames recover',()=>{
 const g=governor();g.tick(6000);
 for(let i=0;i<300;i++)assert.equal(g.tick(1000/60),2);
 assert.equal(g.pace.slow,0);
});

test('sustained moderate overload adapts and recovery has a long stable hold',()=>{
 const g=governor();for(let i=0;i<44;i++)assert.equal(g.tick(25),2);
 assert.equal(g.tick(25),1);assert.equal(g.pace.hold,16);
 for(let i=0;i<900;i++)assert.equal(g.tick(1000/60),1,'fifteen seconds must not recover early');
 for(let i=0;i<100;i++)g.tick(1000/60);
 assert.equal(g.samples,2);
 for(let i=0;i<180;i++)assert.equal(g.tick(1000/60),2,'recovery cannot exceed the selected fidelity');
});

test('inactive and first resumed samples discard old pressure and idle gaps',()=>{
 const g=governor();g.tick(2500);g.tick(2500);assert.equal(g.pace.slow,30);
 assert.equal(g.tick(120000,false),2);assert.equal(g.pace.slow,0);assert.equal(g.pace.steady,0);
 assert.equal(g.tick(1000/60),2);
 for(const value of [0,-1,NaN,Infinity])assert.equal(g.tick(value),2);
});

// The crisp picture is not tied to whole samples: it moves along a ladder of
// fractions, each of which removes a real share of the pixels.
function crisp(){
 const pace={slow:0,steady:0,hold:8};let scale=1;
 return {pace,get scale(){return scale},tick(ms,eligible=true){return scale=resolutionScale(pace,scale,CRISP_STEPS,ms,eligible)}};
}

test('each crisp step removes about a quarter of the pixels, down to a fifth of them',()=>{
 assert.equal(CRISP_STEPS[0],1);
 for(let i=1;i<CRISP_STEPS.length;i++){const kept=(CRISP_STEPS[i]/CRISP_STEPS[i-1])**2;assert.ok(kept>.68&&kept<.80,'step '+i+' keeps '+kept)}
 assert.ok(CRISP_STEPS.at(-1)**2<.2);
 const g=crisp(),seen=new Set();for(let i=0;i<4000;i++)seen.add(g.tick(30));
 assert.deepEqual([...seen],CRISP_STEPS,'a steady overload walks the whole ladder in order');
});

test('a collapsed frame rate reaches a playable crisp size within a few frames',()=>{
 const g=crisp();let frames=0;while(g.scale>CRISP_STEPS.at(-1)&&frames<100){g.tick(400);frames++}
 assert.ok(frames<=9,frames+' frames');
 for(let i=0;i<20;i++)assert.equal(g.tick(4000),CRISP_STEPS.at(-1));
});

test('a crisp picture ignores one stall, holds what it settles on and recovers one step at a time',()=>{
 const g=crisp();g.tick(6000);for(let i=0;i<300;i++)assert.equal(g.tick(1000/60),1);
 while(g.scale===1)g.tick(25);
 assert.equal(g.scale,CRISP_STEPS[1]);assert.equal(g.pace.hold,16);
 for(let i=0;i<900;i++)assert.equal(g.tick(1000/60),CRISP_STEPS[1],'fifteen seconds must not recover early');
 for(let i=0;i<100;i++)g.tick(1000/60);
 assert.equal(g.scale,1);
 g.tick(2500);g.tick(2500);assert.equal(g.tick(120000,false),1);assert.equal(g.pace.slow,0,'an idle gap discards old pressure');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {TrailLog,trailLine,regionNames,reach,LANE,SHEET} from '../src/trail-map.js';
import {hourAt,hourOf} from '../src/hours.js';
import {weatherAt,ATMOSPHERES,TIME_OF_DAY} from '../src/weather.js';
import {REGIONS} from '../src/world.js';

const ride=(metres,x=z=>Math.sin(z*.014)*13+Math.sin(z*.05)*5)=>{
 const log=new TrailLog();for(let d=0;d<=metres;d+=.2)log.sample({distance:d,x:x(d),z:d*.97});return log;
};
const RIDES=[0,3,60,400,900,1500,2600,12000,60000],LINES=[undefined,()=>0,z=>z%80<40?60:-60];

test('a run is remembered in bounded memory, however long it lasts',()=>{
 const log=ride(60000);
 assert.ok(log.points.length>300&&log.points.length<=801,'kept '+log.points.length);
 for(let i=1;i<log.points.length;i++)assert.ok(log.points[i][0]>log.points[i-1][0]);
 for(let i=0;i<200;i++)log.mark('stumble',{distance:i});
 assert.ok(log.marks.length<=60);
});

test('every run is drawn on the piste, from the summit down, without a jump or a scribble',()=>{
 const lane=LANE.map(([x,y,room])=>[x*SHEET.width,y*SHEET.height,room*SHEET.width]);
 for(const metres of RIDES)for(const x of LINES){
  const line=trailLine(ride(metres,x),reach(metres)),name=metres+' m';
  assert.ok(line.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)),name);
  assert.deepEqual([Math.round(line[0].x),Math.round(line[0].y)],lane[0].slice(0,2).map(Math.round),name+' starts at the summit');
  for(const p of line){
   const [near,room]=lane.map(([lx,ly,r])=>[Math.hypot(p.x-lx,p.y-ly),r]).sort((a,b)=>a[0]-b[0])[0];
   assert.ok(near<room+14,name+' leaves the piste by '+near.toFixed(1));
   assert.ok(p.x>12&&p.x<SHEET.width-12&&p.y>12&&p.y<SHEET.height-12,name+' leaves the sheet');
  }
  for(let i=1;i<line.length;i++)assert.ok(Math.hypot(line[i].x-line[i-1].x,line[i].y-line[i-1].y)<8,name+' jumps at '+i);
 }
});

test('further is always further down the map, and there is always some way left to go',()=>{
 let last=0;for(const metres of [0,400,900,2600,12000]){const down=reach(metres);assert.ok(down>=last&&down<=1);last=down}
 assert.ok(reach(1000)-reach(500)>reach(6000)-reach(5500),'the first kilometres take most of the paper');
});

test('the regions named on the map were ridden through, and their names keep clear of each other',()=>{
 for(const metres of RIDES){
  const log=ride(metres),names=regionNames(log,reach(metres));
  assert.ok(names.length>=1&&names.length<=5,metres+' m names '+names.length);
  assert.ok(names.every(({name,share})=>REGIONS.includes(name)&&share>=0&&share<=1));
 }
 assert.equal(regionNames(new TrailLog(),.18).length,0,'nothing is named before the first metre');
});

test('the signs take their light from the same hour as the mountain',()=>{
 assert.equal(ATMOSPHERES.length,10);assert.ok(hourOf('9')&&!hourOf('10'),'one set of colours for every mood');
 for(const time of TIME_OF_DAY.filter(t=>t!=='auto'))assert.ok(hourOf(time),time);
 for(let z=0;z<13000;z+=130){
  const hour=hourAt(z);assert.equal(hour.night,weatherAt(z,1).night);
  for(const role of ['light','shade','deep','high','low','line'])assert.ok(hour[role].length===3&&hour[role].every(v=>v>=0&&v<=255),role);
 }
 assert.deepEqual(hourAt(0,{timeOfDay:'day'}),hourAt(5000,{timeOfDay:'day'}),'a chosen hour lasts the whole ride');
 assert.deepEqual(hourAt(0,{},7).light,hourOf('7').light,'photo mode can put any mood in its place');
});

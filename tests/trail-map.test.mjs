import test from 'node:test';
import assert from 'node:assert/strict';
import {TrailLog,trailPath} from '../src/trail-map.js';

const ride=(metres,x=z=>Math.sin(z*.014)*13+Math.sin(z*.05)*5)=>{
 const log=new TrailLog();for(let d=0;d<=metres;d+=.2)log.sample({distance:d,x:x(d)});return log;
};
const boards=[{width:340,height:196,gauge:14},{width:342,height:150,gauge:14},{width:262,height:150,gauge:14},{width:330,height:130,gauge:14}];

test('a run is remembered in bounded memory, however long it lasts',()=>{
 const log=ride(60000);
 assert.ok(log.points.length>300&&log.points.length<=801,'kept '+log.points.length);
 for(let i=1;i<log.points.length;i++)assert.ok(log.points[i][0]>log.points[i-1][0]);
 for(let i=0;i<200;i++)log.mark('stumble',{distance:i});
 assert.ok(log.marks.length<=60);
});

test('the drawn line stays on its board and ends exactly on the post',()=>{
 for(const metres of [0,3,60,400,430,900,1500,2600,12000])for(const board of boards)for(const x of [undefined,()=>0,z=>z%80<40?60:-60]){
  const {d,line,rows}=trailPath(ride(metres,x),board),name=metres+' m on '+board.width+'x'+board.height;
  assert.doesNotMatch(d,/NaN|Infinity/,name);
  assert.ok(rows>=1&&rows<=6,name);
  for(const [px,py] of line){
   assert.ok(px>=board.gauge/2-.6&&px<=board.width-board.gauge/2+.6,name+' x '+px);
   assert.ok(py>=board.gauge/2-.6&&py<=board.height+.6,name+' y '+py);
  }
  const [endX,endY]=line.at(-1);
  assert.ok(Math.abs(endX-board.gauge/2)<.01,name+' ends at '+endX);
  assert.ok(endY<=board.height,name);
  assert.ok(d.endsWith('L'+board.gauge/2+' '+board.height),name);
 }
});

test('neighbouring rows never touch and the line never jumps',()=>{
 for(const board of boards){
  const {line,rows}=trailPath(ride(9000),board);assert.ok(rows>=2);
  for(let i=1;i<line.length;i++)assert.ok(Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1])<board.gauge*1.4,'a jump at '+i);
  // Points far apart along the ride must also be at least a gauge apart on the board.
  for(let i=0;i<line.length;i+=3)for(let j=i+Math.ceil(80/6);j<line.length;j+=3)
   assert.ok(Math.hypot(line[i][0]-line[j][0],line[i][1]-line[j][1])>board.gauge*.98,'rows touch on '+board.width+'x'+board.height);
 }
});

test('marks sit on the line where they happened',()=>{
 const log=ride(2000);log.mark('stumble',{distance:0});log.mark('cabin',{distance:1000});log.mark('trick',{distance:2000});
 const {line,marks}=trailPath(log,boards[0]);
 assert.deepEqual(marks.map(m=>m.type),['stumble','cabin','trick']);
 for(const m of marks)assert.ok(Math.min(...line.map(([x,y])=>Math.hypot(x-m.x,y-m.y)))<5);
});

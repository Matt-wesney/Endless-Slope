import test from 'node:test';
import assert from 'node:assert/strict';
import {GOAL_SETS,loadGoals,currentGoals,settleGoals,goalRating} from '../src/goals.js';
import {Run} from '../src/world.js';

const feats={snaps:0,flags:0,line:0,nears:0,lips:0,slides:0,pops:0,spin:0,flips:0,grab:0,styled:0,flowTime:0,clean:0};
const rode=(mode,run={},did={})=>({mode,distance:0,score:0,topSpeed:0,bestTrick:0,...run,feats:{...feats,...did}});
// A run that finishes everything at once.
const legend=mode=>rode(mode,{distance:1e5,score:1e6,topSpeed:31,bestTrick:9000},{snaps:99,flags:200,line:60,nears:90,lips:20,slides:20,pops:20,spin:1080,flips:3,grab:2,styled:720,flowTime:90,clean:1e5});

test('ten rated sets of three short, plain goals',()=>{
 assert.equal(GOAL_SETS.length,10);
 assert.deepEqual(GOAL_SETS.map(s=>s.rating),['green','green','green','blue','blue','blue','black','black','black','double']);
 const goals=GOAL_SETS.flatMap(s=>s.goals);assert.equal(goals.length,30);
 assert.equal(new Set(goals.map(g=>g.id)).size,30);assert.equal(new Set(goals.map(g=>g.text)).size,30);
 for(const g of goals){
  assert.ok(g.text.length<34,g.text+' must fit one line of the board');assert.ok(!/marker/i.test(g.text),'the interface says flags');
  assert.ok(g.need>0&&Number.isInteger(g.need));
 }
});

test('goals read a real run while it is being ridden',()=>{
 for(const mode of ['endless','daily','zen','park'])for(const {goals} of GOAL_SETS)for(const g of goals)assert.ok(Number.isFinite(g.read(new Run(5,'ski',mode))),g.id+' '+mode);
 const run=new Run(5,'ski','endless'),book=loadGoals(null);
 assert.deepEqual(currentGoals(book,run).map(g=>g.have),[0,0,0]);
 run.distance=312.6;run.feats.flags=10;
 assert.deepEqual(currentGoals(book,run),[
  {id:'ride-500',text:'Ride 500 m',have:312,need:500,done:false},
  {id:'flags-10',text:'Collect 10 flags',have:10,need:10,done:true},
  {id:'snap-5',text:'Snap from turn to turn 5 times',have:0,need:5,done:false}]);
 assert.deepEqual(currentGoals(book).map(g=>g.have),[0,0,0],'the home screen has no run to read');
});

test('a finished goal stays finished, and the third opens the next set for the next run',()=>{
 let book=loadGoals(undefined);
 let result=settleGoals(book,rode('endless',{distance:640},{flags:12}));
 assert.deepEqual(result.completed.map(g=>g.id),['ride-500','flags-10']);assert.equal(result.promoted,false);
 book=result.book;assert.deepEqual(currentGoals(book,rode('endless')).map(g=>g.done),[true,true,false]);
 assert.deepEqual(settleGoals(book,rode('endless',{distance:900})).completed,[],'nothing is announced twice');
 result=settleGoals(book,legend('daily'));
 assert.deepEqual(result.completed.map(g=>g.id),['snap-5']);assert.equal(result.promoted,true);
 assert.deepEqual(goalRating(result.book),{set:2,rating:'green'});
 assert.deepEqual(currentGoals(result.book,rode('endless')).map(g=>g.have),[0,0,0]);
 assert.equal(goalRating(book).set,1,'the book passed in is not changed');
});

test('ten great runs climb from green to double black and then stay there',()=>{
 let book=loadGoals(null);const ratings=[];
 for(let i=0;i<10;i++){ratings.push(goalRating(book).rating);const r=settleGoals(book,legend('endless'));assert.equal(r.completed.length,3);assert.equal(r.promoted,i<9);book=r.book}
 assert.deepEqual(ratings,GOAL_SETS.map(s=>s.rating));
 assert.deepEqual(goalRating(book),{set:10,rating:'double'});assert.ok(currentGoals(book).every(g=>g.done));
 assert.deepEqual(settleGoals(book,legend('endless')),{book,completed:[],promoted:false});
 assert.deepEqual(loadGoals(JSON.parse(JSON.stringify(book))),book);
});

test('Zen never counts, and the park counts only what it can offer',()=>{
 const book=loadGoals(null);
 assert.deepEqual(settleGoals(book,legend('zen')).completed,[]);assert.deepEqual(settleGoals(book,legend('park')).completed,[]);
 const second=loadGoals({done:['ride-500','flags-10','snap-5']});
 assert.deepEqual(settleGoals(second,legend('park')).completed.map(g=>g.id),['lip']);
});

test('damaged saves cost only what cannot be read',()=>{
 const fresh={version:1,set:1,done:[]};
 for(const bad of [null,undefined,0,NaN,'','{',[],{},{done:null},{done:'ride-500'},{done:[1,null,{},'nonsense']},{set:99},true])assert.deepEqual(loadGoals(bad),fresh);
 assert.deepEqual(loadGoals({set:-4,done:['flags-10','flags-10',7,'gone']}),{version:1,set:1,done:['flags-10']});
 assert.deepEqual(loadGoals('{"done":["ride-500"]}').done,['ride-500']);
 for(const run of [null,undefined,{},{mode:'endless'},{mode:'endless',feats:{}},rode('endless',{distance:NaN,score:Infinity})]){
  assert.ok(currentGoals(null,run).every(g=>Number.isInteger(g.have)&&g.have>=0));assert.doesNotThrow(()=>settleGoals({done:3},run));
 }
});

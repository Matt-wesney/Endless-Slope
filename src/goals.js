// Goals that carry from run to run: ten sets of three, from a first descent to the hardest line on
// the mountain. A finished goal stays finished, and finishing a set opens the next. Everything here
// is a plain function of a saved book and a run, and a damaged save only costs what cannot be read.

// Every goal reads one figure of a run. Those marked `park` count on the tricks course as well.
const goal=(id,text,need,read,park=false)=>Object.freeze({id,text,need,read,park});
export const GOAL_SETS=Object.freeze([
 ['green',
  goal('ride-500','Ride 500 m',500,r=>r.distance),
  goal('flags-10','Collect 10 flags',10,r=>r.feats.flags),
  goal('snap-5','Snap from turn to turn 5 times',5,r=>r.feats.snaps)],
 ['green',
  goal('lip','Launch off a lip',1,r=>r.feats.lips,true),
  goal('line-5','Collect 5 flags in a row',5,r=>r.feats.line),
  goal('clean-1','Ride 1 km without a stumble',1000,r=>r.feats.clean)],
 ['green',
  goal('spin-180','Land a 180',180,r=>r.feats.spin,true),
  goal('near-3','Make 3 close passes',3,r=>r.feats.nears),
  goal('slide','Slide along a log',1,r=>r.feats.slides,true)],
 ['blue',
  goal('spin-360','Land a 360',360,r=>r.feats.spin,true),
  goal('line-8','Collect 8 flags in a row',8,r=>r.feats.line),
  goal('clean-2','Ride 2 km without a stumble',2000,r=>r.feats.clean)],
 ['blue',
  goal('flow','Reach full flow',1,r=>r.feats.flowTime>0?1:0),
  goal('grab','Hold a grab and land it',1,r=>r.feats.grab>=.3?1:0,true),
  goal('speed-100','Reach 100 km/h',100,r=>r.topSpeed*3.6,true)],
 ['blue',
  goal('flip','Land a backflip',1,r=>r.feats.flips,true),
  goal('ride-3','Ride 3 km in one run',3000,r=>r.distance),
  goal('near-12','Make 12 close passes in a run',12,r=>r.feats.nears)],
 ['black',
  goal('style-360','Stomp a 360 with a grab',360,r=>r.feats.styled,true),
  goal('flow-20','Hold full flow for 20 seconds',20,r=>r.feats.flowTime),
  goal('line-15','Collect 15 flags in a row',15,r=>r.feats.line)],
 ['black',
  goal('spin-540','Land a 540',540,r=>r.feats.spin,true),
  goal('clean-4','Ride 4 km without a stumble',4000,r=>r.feats.clean),
  goal('pops-3','Time 3 perfect pops in a run',3,r=>r.feats.pops,true)],
 ['black',
  goal('trick-4000','Land a trick worth 4,000',4000,r=>r.bestTrick,true),
  goal('score-50','Score 50,000 in one run',50000,r=>r.score),
  goal('slide-5','Slide 5 logs in one run',5,r=>r.feats.slides)],
 ['double',
  goal('flip-2','Land a double backflip',2,r=>r.feats.flips,true),
  goal('ride-8','Ride 8 km in one run',8000,r=>r.distance),
  goal('line-25','Collect 25 flags in a row',25,r=>r.feats.line)]
].map(([rating,...goals])=>Object.freeze({rating,goals:Object.freeze(goals)})));
const KNOWN=new Set(GOAL_SETS.flatMap(s=>s.goals.map(g=>g.id)));

// The open set is the first with something left to do, so it never has to be trusted from a save.
function bookOf(done){
 const open=GOAL_SETS.findIndex(s=>s.goals.some(g=>!done.has(g.id)));
 return {version:1,set:open<0?GOAL_SETS.length:open+1,done:[...KNOWN].filter(id=>done.has(id))};
}
export function loadGoals(saved){
 let raw=saved;if(typeof raw==='string')try{raw=JSON.parse(raw)}catch{raw=null}
 const done=Array.isArray(raw?.done)?raw.done:[];
 return bookOf(new Set(done.filter(id=>KNOWN.has(id))));
}
function reached(g,run){
 if(!run?.feats||!(run.mode==='endless'||run.mode==='daily'||(run.mode==='park'&&g.park)))return 0;
 const value=g.read(run);return Number.isFinite(value)?Math.max(0,value):0;
}
// The three open goals, with how far this run has come. `have` is a whole number, never above `need`.
export function currentGoals(book,run=null){
 const {set,done}=loadGoals(book);
 return GOAL_SETS[set-1].goals.map(g=>{
  const have=done.includes(g.id)?g.need:Math.min(g.need,Math.floor(reached(g,run)+1e-6));
  return {id:g.id,text:g.text,have,need:g.need,done:have>=g.need};
 });
}
// After a run: what it finished, and whether that opened the next set. The next set starts from the
// next run, so one long ride never skips past goals unseen.
export function settleGoals(book,run){
 const before=loadGoals(book),completed=currentGoals(before,run).filter(g=>g.done&&!before.done.includes(g.id));
 const after=bookOf(new Set([...before.done,...completed.map(g=>g.id)]));
 return {book:after,completed,promoted:after.set>before.set};
}
export function goalRating(book){const {set}=loadGoals(book);return {set,rating:GOAL_SETS[set-1].rating}}

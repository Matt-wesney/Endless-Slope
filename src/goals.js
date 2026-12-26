// Placeholder for the interface lab; the riding branch brings the real one with the same shape.
const SETS=[['Land a 360',1],['Collect 8 flags in a row',8],['Ride 2 km without a stumble',2000]];
export function loadGoals(saved){return {set:Number(saved?.set)||1,done:Array.isArray(saved?.done)?saved.done:[]}}
export function currentGoals(book,run){return SETS.map(([text,need],i)=>{const done=book.done.includes(i),have=done?need:i===2?Math.min(need,Math.round(run?.distance||0)):i===1?Math.min(need,run?.line||0):0;return {id:'g'+i,text,have,need,done:done||have>=need}})}
export function settleGoals(book,run){const now=currentGoals(book,run),completed=now.filter((g,i)=>g.done&&!book.done.includes(i));return {book:{...book,done:now.flatMap((g,i)=>g.done?[i]:[])},completed,promoted:false}}
export function goalRating(book){return {set:book.set,rating:book.set<4?'green':book.set<7?'blue':book.set<10?'black':'double'}}

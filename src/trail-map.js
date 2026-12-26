// The line of a finished run. The results board draws it as it was ridden, with the same pair of
// tracks the logotype is made of: folded into switchbacks, and running down into the signs' post.
const MOST=800,PER_ROW=420,HALF_TURN=Math.PI;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// Where the rider was, every few metres. A long run keeps every second point and doubles its stride.
export class TrailLog{
 constructor(stride=4){this.stride=stride;this.points=[];this.marks=[];this.next=0}
 sample(run){
  if(!(run.distance>=this.next))return;
  this.points.push([run.distance,run.x]);this.next=run.distance+this.stride;
  if(this.points.length>MOST){this.points=this.points.filter((_,i)=>i%2===0);this.stride*=2}
 }
 mark(type,run){if(this.marks.length<60)this.marks.push([type,run.distance])}
}

// How far to one side the rider was at a distance down the run: -1..1 over the width of the whole line.
function sidestep(points){
 const across=points.map(p=>p[1]),low=Math.min(...across),high=Math.max(...across),middle=(low+high)/2,reach=Math.max(14,(high-low)/2);
 return distance=>{
  let a=0,b=points.length-1;
  while(b-a>1){const m=(a+b)>>1;if(points[m][0]<=distance)a=m;else b=m}
  const [d0,x0]=points[a],[d1,x1]=points[b],t=d1>d0?clamp((distance-d0)/(d1-d0),0,1):0;
  return (x0+(x1-x0)*t-middle)/reach;
 };
}

export function trailPath(log,{width,height,gauge=14}){
 const points=log.points.length?log.points:[[0,0]],from=points[0][0],total=Math.max(1,points.at(-1)[0]-from),side=sidestep(points),half=gauge/2;
 // Enough rows to give the line room, never so many that two of them touch.
 const rows=clamp(Math.ceil(total/PER_ROW),1,Math.max(1,Math.floor(height/(gauge*2.6))));
 const pitch=(height-gauge)/rows,bend=pitch/2,sway=rows>1?clamp(bend-half-2,0,11):height*.13;
 // Turns swing out by as much as the rider did, so the rows leave room for that at both ends.
 const post=half+bend,room=rows>1?sway:0,left=post+room,right=width-half-1-bend-room,top=rows>1?sway+half+1:height*.40;
 // The centre line as a turtle walks it, [length, turn]: along a row, round, back, and at last down the post.
 let leftward=rows%2===1;const start=[leftward?right+bend:left-bend,top,leftward?HALF_TURN:0],walk=[];
 for(let i=0;i<rows;i++){
  walk.push([right-(i===rows-1&&leftward?post:left)+(i?0:bend),0]);
  if(i<rows-1)walk.push([HALF_TURN*bend,leftward?-HALF_TURN:HALF_TURN]);
  leftward=!leftward;
 }
 walk.push([HALF_TURN/2*bend,-HALF_TURN/2]);
 const length=walk.reduce((n,[l])=>n+l,0),calm=Math.max(80,HALF_TURN*.7*bend);
 const place=share=>{
  let [x,y,heading]=start,left=share*length;
  for(const [l,turn] of walk){
   const d=Math.min(left,l),next=heading+turn*d/l,r=turn?l/turn:0;
   x+=turn?(Math.sin(next)-Math.sin(heading))*r:Math.cos(heading)*d;y+=turn?(Math.cos(heading)-Math.cos(next))*r:Math.sin(heading)*d;
   heading=next;left-=d;if(left<=0)break;
  }
  // The ride eases onto the post at the end, so the two lines meet exactly.
  const settle=clamp((1-share)*length/calm,0,1),off=side(from+share*total)*sway*settle*settle*(3-2*settle);
  return [x-Math.sin(heading)*off,y+Math.cos(heading)*off];
 };
 const n=v=>Math.round(v*10)/10,count=Math.max(12,Math.round(length/6)),line=Array.from({length:count+1},(_,i)=>place(i/count));
 // Curves through the midpoints take the corners off without inventing any turns.
 let d='M'+n(line[0][0])+' '+n(line[0][1]);
 for(let i=1;i<count;i++){const [x,y]=line[i],[u,v]=line[i+1];d+='Q'+n(x)+' '+n(y)+' '+n((x+u)/2)+' '+n((y+v)/2)}
 d+='L'+n(line[count][0])+' '+n(line[count][1])+'L'+half+' '+n(height);
 return {d,line,rows,marks:log.marks.map(([type,distance])=>{const [x,y]=place(clamp((distance-from)/total,0,1));return {type,x:n(x),y:n(y)}})};
}

const make=(name,attributes)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,String(v));return e};
// A light stroke with a board-coloured one inside it leaves two parallel tracks at any curvature.
export function drawTrail(svg,log,gauge=14){
 const width=svg.clientWidth,height=svg.clientHeight;if(!width||!height)return;
 const {d,marks}=trailPath(log,{width,height,gauge});
 svg.setAttribute('viewBox','0 0 '+width+' '+height);
 svg.replaceChildren(make('path',{class:'snow',d,pathLength:1,'stroke-width':gauge}),make('path',{class:'gap',d,pathLength:1,'stroke-width':gauge*.346}),
  ...marks.map(({type,x,y})=>{const g=make('g',{class:'mark '+type,transform:'translate('+x+' '+y+')'});g.append(make('circle',{r:9}),make('use',{href:'#k-'+type,x:-6,y:-6,width:12,height:12}));return g}));
}

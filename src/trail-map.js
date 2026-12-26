// The piste map on the notice board, with a finished run drawn on it. The painting is baked by tools/workshop
// and shows one piste from the summit to the valley. LANE is that piste as the painting has it, printed by
// tools/workshop/panorama.py: x, y and the room to turn on either side, in shares of the sheet.
import {REGIONS,biome} from './world.js';
import {hourAt,css} from './hours.js';
export const LANE=[[.525,.101,.018],[.524,.154,.019],[.527,.193,.02],[.536,.251,.021],[.546,.31,.022],[.553,.366,.023],[.557,.424,.024],[.557,.465,.025],[.552,.492,.026],[.542,.513,.027],[.527,.534,.028],[.509,.56,.029],[.488,.588,.03],[.468,.612,.032],[.448,.632,.033],[.429,.651,.034],[.413,.672,.035],[.4,.692,.037],[.39,.713,.038],[.385,.737,.039],[.384,.761,.041],[.388,.781,.042],[.397,.8,.043],[.41,.818,.045],[.427,.84,.046],[.447,.862,.048],[.47,.881,.049],[.493,.904,.051],[.517,.928,.052]];
export const SHEET={width:320,height:384};
const MOST=800,STEP=4.5,SCALE=1800,LEAST=.18;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;

// Where the rider was, every few metres. A long run keeps every second point and doubles its stride.
export class TrailLog{
 constructor(stride=4){this.stride=stride;this.points=[];this.marks=[];this.next=0;this.best=null}
 sample(run){
  if(!(run.distance>=this.next))return;
  this.points.push([run.distance,run.x,run.z??run.distance]);this.next=run.distance+this.stride;
  if(this.points.length>MOST){this.points=this.points.filter((_,i)=>i%2===0);this.stride*=2}
 }
 mark(type,run){if(this.marks.length<60)this.marks.push([type,run.distance])}
}

// The piste as a line that can be walked: a point `share` of the way down, the room there, and the way across it.
const lane=LANE.map(([x,y,room])=>[x*SHEET.width,y*SHEET.height,room*SHEET.width]),ways=[0];
for(let i=1;i<lane.length;i++)ways.push(ways[i-1]+Math.hypot(lane[i][0]-lane[i-1][0],lane[i][1]-lane[i-1][1]));
const LENGTH=ways.at(-1);
function piste(share){
 const way=clamp(share,0,1)*LENGTH;let i=1;while(i<lane.length-1&&ways[i]<way)i++;
 const [a,b]=[lane[i-1],lane[i]],t=clamp((way-ways[i-1])/(ways[i]-ways[i-1]),0,1),l=ways[i]-ways[i-1];
 return {x:mix(a[0],b[0],t),y:mix(a[1],b[1],t),room:mix(a[2],b[2],t),across:[(b[1]-a[1])/l,(a[0]-b[0])/l]};
}
// How far down the map a ride gets. The mountain has no foot, so every further kilometre takes less of the paper.
export const reach=distance=>clamp(1-Math.exp(-distance/SCALE),LEAST,1);

// The run as a line of short strokes: the rider's own turns, laid on the piste.
export function trailLine(log,down){
 const points=log.points.length>1?log.points:[[0,0,0],[1,0,1]],total=points.at(-1)[0]||1,count=Math.max(6,Math.round(down*LENGTH/STEP)),sums=Array.from({length:count+1},()=>[0,0]);
 // Averaged stroke by stroke, and measured from the way the mountain itself was going.
 for(const [d,x] of points){const s=sums[Math.round(d/total*count)];s[0]+=x;s[1]++}
 let last=points[0][1];const across=calm(calm(sums.map(([sum,n])=>last=n?sum/n:last))),drift=calm(calm(calm(across,3),3),3),turns=across.map((x,i)=>x-drift[i]);
 // As wide as the piste allows, but never so sharp that a long ride turns into a scribble.
 const most=Math.max(1,...turns.map(Math.abs)),swing=turns.map((turn,i)=>turn/most*piste(i/count*down).room*Math.min(1,i/3)),sharp=Math.max(...swing.slice(1).map((side,i)=>Math.abs(side-swing[i]))),ease=Math.min(1,STEP*.95/sharp||1);
 return swing.map((side,i)=>{
  const share=i/count,{x,y,across:[ax,ay]}=piste(share*down);
  return {x:x+ax*side*ease,y:y+ay*side*ease,share};
 });
}
const calm=(values,near=1)=>values.map((_,i)=>{let sum=0,weight=0;for(let k=-near;k<=near;k++){const v=values[i+k];if(v!==undefined){const w=near+1-Math.abs(k);sum+=v*w;weight+=w}}return sum/weight});
function pointOn(line,share){
 const f=clamp(share,0,1)*(line.length-1),i=Math.min(line.length-2,Math.floor(f));
 return {x:mix(line[i].x,line[i+1].x,f-i),y:mix(line[i].y,line[i+1].y,f-i)};
}
// Names of the regions ridden through, each beside its own stretch. There is room for a few: the last one
// reached always gets its place, then the first, then whatever still fits between.
export function regionNames(log,down){
 const stretches=[];
 for(const [d,,z] of log.points){const region=biome(z),open=stretches.at(-1);if(open?.region===region)open.to=d;else stretches.push({region,from:d,to:d})}
 const total=log.points.at(-1)?.[0]||1,placed=[],order=[...new Set([stretches.at(-1),stretches[0],...stretches])].filter(Boolean);
 for(const s of order){const share=(s.from+s.to)/2/total;if(placed.length<5&&placed.every(p=>Math.abs(p.share-share)*down*LENGTH>40))placed.push({name:REGIONS[s.region],share})}
 return placed.sort((a,b)=>a.share-b.share);
}

const n=v=>Math.round(v*10)/10;
const make=(name,attributes={},...inside)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,String(v));e.append(...inside);return e};
const MARKS={
 stumble:()=>[make('path',{class:'halo',d:'M-4-4 4 4M4-4-4 4'}),make('path',{class:'pencil',d:'M-4-4 4 4M4-4-4 4'})],
 cabin:()=>[make('path',{class:'hut',d:'M0-8 8-1 6 0v7H-6V0l-2-1Z'}),make('path',{class:'lit',d:'M-3 1h6v4h-6z'})],
 trick:()=>[make('path',{class:'star',d:'M0-8.6 2.4-3 8.4-2.5 3.9 1.5 5.2 7.4 0 4.3-5.2 7.4-3.9 1.5-8.4-2.5-2.4-3Z'})]
};
// `down` is how far down the sheet the ride got, `best` the distance that stood before it, `rider` a portrait
// for the place where it ended.
export function drawTrail(svg,log,{prefs={},down=reach(log.points.at(-1)?.[0]||0),best=0,rider=''}={}){
 const line=trailLine(log,down),total=log.points.at(-1)?.[0]||1,points=log.points,strokes=[],spot=p=>n(p.x)+' '+n(p.y);let from=line[0],d='M'+spot(from),k=0;
 for(let i=1;i<line.length-1;i++){
  // Curves through the midpoints take the corners off without inventing any turns.
  const p=line[i],q=line[i+1],to=i===line.length-2?q:{x:(p.x+q.x)/2,y:(p.y+q.y)/2},bend='Q'+spot(p)+' '+spot(to);
  while(k<points.length-1&&points[k][0]<p.share*total)k++;
  strokes.push(make('path',{d:'M'+spot(from)+bend,stroke:css(hourAt(points[k]?.[2]||0,prefs).line)}));d+=bend;from=to;
 }
 const at=({x,y},name,...inside)=>make('g',{class:name,transform:'translate('+n(x)+' '+n(y)+')'},...inside),end=line.at(-1),labels=regionNames(log,down),parts=[];
 labels.forEach(({name,share},i)=>{const p=pointOn(line,share),right=i%2===labels.length%2;parts.push(make('text',{x:n(p.x+(right?15:-15)),y:n(p.y+4),'text-anchor':right?'start':'end'},name))});
 for(const [type,distance] of log.marks)if(MARKS[type])parts.push(at(pointOn(line,distance/total),'mark '+type,...MARKS[type]()));
 if(best>0){
  // The flag stands where the longest ride so far had ended: on the line, or further down the piste.
  const p=best<=total?pointOn(line,best/total):piste(down+(1-down)*reach(best-total)*.97);
  parts.push(at(p,'mark flag',make('path',{class:'pole',d:'M0 1V-21'}),make('path',{class:'cloth',d:'M0-21.5C6-23 9-18.5 16-20.5L12.5-15.5 16-10.5C9-9 6-13 0-11.5Z'}),make('text',{x:19,y:-11},'Best')));
 }
 parts.push(at(end,'mark end',...(rider?[make('image',{href:rider,x:-16,y:-16,width:32,height:32})]:[make('circle',{class:'cloth',r:5})])));
 svg.setAttribute('viewBox','0 0 '+SHEET.width+' '+SHEET.height);
 // The line is uncovered from the top, the way it was ridden.
 svg.replaceChildren(make('mask',{id:'ridden',maskUnits:'userSpaceOnUse',x:0,y:0,width:SHEET.width,height:SHEET.height},make('path',{class:'reveal',d,pathLength:1})),
  make('g',{class:'line',mask:'url(#ridden)'},make('path',{class:'edge',d}),make('path',{class:'snow',d}),make('g',{class:'hours'},...strokes)),make('g',{class:'notes'},...parts));
}

// The logotype is one skier's line: ENDLESS falls away into a long traverse that
// becomes the first S of SLOPE, then runs on down as the post the signs hang on.
// Every letter is a centreline of straights and arcs, and the two tracks are exact
// parallel offsets of it. `node tools/logotype.mjs` prints the markup in index.html;
// `node tools/logotype.mjs docs/readme/logo.svg` writes it as a picture of its own.
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const rad=a=>a*Math.PI/180,round=n=>Number(n.toFixed(2));
export class Line{
 constructor(x,y,heading){this.start=[x,y,heading];this.x=x;this.y=y;this.a=heading;this.ops=[]}
 f(length){this.ops.push(['f',length]);this.x+=Math.cos(rad(this.a))*length;this.y+=Math.sin(rad(this.a))*length;return this}
 turn(side,r,deg){this.ops.push(['t',side,r,deg]);
  const n=a=>[-Math.sin(rad(a)),Math.cos(rad(a))],a=n(this.a),cx=this.x+side*r*a[0],cy=this.y+side*r*a[1];
  this.a+=side*deg;const b=n(this.a);this.x=cx-side*r*b[0];this.y=cy-side*r*b[1];return this}
 r(radius,deg=90){return this.turn(1,radius,deg)}
 l(radius,deg=90){return this.turn(-1,radius,deg)}
 close(){this.closed=true;return this}
 // The same line, `o` units to the rider's right.
 path(o=0,dx=0,dy=0){
  let [x,y,a]=this.start;const n=a=>[-Math.sin(rad(a)),Math.cos(rad(a))];
  const at=()=>{const m=n(a);return [round(x+m[0]*o+dx),round(y+m[1]*o+dy)].join(' ')};
  let d='M'+at();
  for(const op of this.ops){
   if(op[0]==='f'){x+=Math.cos(rad(a))*op[1];y+=Math.sin(rad(a))*op[1];d+='L'+at()}
   else{const [,side,r,deg]=op,m=n(a),cx=x+side*r*m[0],cy=y+side*r*m[1],q=round(r-side*o);
    // Half turns are split so the arc flags stay unambiguous.
    const steps=deg>90?2:1;for(let i=0;i<steps;i++){a+=side*deg/steps;const b=n(a);x=cx-side*r*b[0];y=cy-side*r*b[1];d+='A'+q+' '+q+' 0 0 '+(side>0?1:0)+' '+at()}}
  }
  return d+(this.closed?'Z':'');
 }
}
const H=13,LO=H,HI=100-H,MID=50,IN=8.75;
const W=(w,...lines)=>({w,lines});
const L=(x,y,a)=>new Line(x,y,a);
export const letters={
 E:(w=60,r=24)=>W(w,L(w,LO,180).f(w-LO-r).l(r).f(HI-LO-2*r).l(r).f(w-LO-r),L(LO+IN,MID,0).f(w-6-LO-IN)),
 N:(w=68)=>{const r=(w-2*LO)/2;return W(w,L(LO,100,270).f(100-LO-r).r(r,180).f(100-LO-r))},
 D:(w=68,r=24,c=13)=>W(w,L(LO,MID,270).f(MID-LO-c).r(c).f(w-2*LO-c-r).r(r).f(HI-LO-2*r).r(r).f(w-2*LO-c-r).r(c).f(HI-MID-c).close()),
 L:(w=54,r=24)=>W(w,L(LO,0,90).f(HI-r).l(r).f(w-LO-r)),
 S:(w=62)=>{const r=(HI-LO)/4;return W(w,L(w-4,LO,180).f(w-4-LO-r).l(r,180).f(w-2*LO-2*r).r(r,180).f(w-LO-r-4))},
 O:(w=74,r=24)=>W(w,L(w/2,LO,0).f(w/2-LO-r).r(r).f(HI-LO-2*r).r(r).f(w-2*LO-2*r).r(r).f(HI-LO-2*r).r(r).f(w/2-LO-r).close()),
 P:(w=66,c=13,r=21)=>W(w,L(LO,100,270).f(100-LO-c).r(c).f(w-2*LO-c-r).r(r,180).f(w-2*LO-r-IN))
};
// Letters keep their own centrelines so the page can lay them down in order.
export function logotype({gap=12,row=14}={}){
 const lines=[];let x=0,order=0;
 const place=(letter,dx,dy)=>{for(const line of letter.lines)lines.push({line,dx,dy,order});order++};
 for(const [ch,after] of [['E',gap],['N',gap],['D',gap],['L',gap-5],['E',gap],['S',gap]]){const l=letters[ch]();place(l,x,0);x+=l.w+after}
 // The run: S, traverse, S. Its bowls are larger because it drops a line as it turns.
 const top=LO,cross=100+row+H,r=(cross-top)/4,right=x+88,low=cross+(cross-top);
 const run=L(right-4,top,180).f(right-4-(x+LO+r)).l(r,180).f(88-2*LO-2*r).r(r,180);
 run.f(right-LO-r-(LO+r)).l(r,180).f(88-2*LO-2*r).r(r,180).f(88-2*LO-2*r);
 lines.push({line:run,dx:0,dy:0,order,name:'run'});order+=3;
 const y=low+H-100,second=[['L',84],['O',104],['P',98],['E',right-(88+gap)-84-104-98-3*gap+4]];let x2=88+gap;
 for(const [ch,w] of second){const l=letters[ch](w);place(l,x2,y);x2+=l.w+(ch==='L'?gap-4:gap)}
 // Two ways to end: square with the letters, or turning down to become the post.
 lines.push({line:L(LO+r,low,180).f(LO+r-4),dx:0,dy:0,order:9,name:'stop'});
 lines.push({line:L(LO+r,low,180).l(r),dx:0,dy:0,order:9,name:'turn'});
 lines.push({line:L(LO,low+r,90).f(1400),dx:0,dy:0,order:10,name:'post'});
 return {width:round(right),height:round(low+H),foot:round(low+r),lines};
}
export const TRACK=8.5,GAUGE=(9+TRACK)/2;
export function markup(logo=logotype(),indent='  '){
 return logo.lines.map(({line,dx,dy,order,name})=>[-GAUGE,GAUGE].map(o=>`${indent}<path pathLength="1"${name?` class="${name}"`:''} style="--i:${order}" d="${line.path(o,dx,dy)}"/>`).join('\n')).join('\n');
}
// On its own there is no post to run on into, and the ink follows the reader's light or dark page.
export function picture(logo=logotype()){
 const paths=logo.lines.filter(l=>!['turn','post'].includes(l.name)).flatMap(({line,dx,dy})=>[-GAUGE,GAUGE].map(o=>` <path d="${line.path(o,dx,dy)}"/>`));
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${logo.width} ${logo.height}" fill="none" stroke="#0e2326" stroke-width="${TRACK}">\n <title>Endless Slope</title>\n <style>@media(prefers-color-scheme:dark){svg{stroke:#f5f8fa}}</style>\n${paths.join('\n')}\n</svg>\n`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const logo=logotype();
 if(process.argv[2])await writeFile(process.argv[2],picture(logo));
 else console.log(`<svg class="logotype" viewBox="0 0 ${logo.width} ${logo.height}" aria-hidden="true">\n${markup(logo,' ')}\n</svg>`);
}

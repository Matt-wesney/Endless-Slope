// Lab stand-in for src/renderer.js: the real app over still pictures of the real scenes.
import {weatherAt} from './weather.js';
import {planCamera} from './camera.js';
import {height} from './world.js';
const LODGE=[['lodge-desktop',1280,800],['lodge-phone',390,844],['lodge-small',320,568],['lodge-landscape',844,390],['lodge-tablet',600,800]];
const pictures=new Map();
const load=name=>new Promise((done,fail)=>{const i=new Image();i.onload=()=>{pictures.set(name,i);done()};i.onerror=fail;i.src='/tools/ui-lab/scenes/'+name+'.png'});
export class Renderer{
 constructor(canvas,prefs){this.canvas=canvas;this.prefs={...prefs};this.lifts=[];this.pixel=1;this.photo=null;this.atmosphere=null;this.lodge={hit(){return null}};this.currentWeather=weatherAt(0,1)}
 settings(o){Object.assign(this.prefs,o);this.key=''}
 reset(){}
 async prepareLodge(){await Promise.all([...LODGE.map(l=>l[0]),'slope-day','slope-alpine','slope-dusk','slope-night','slope-snow'].map(load));while(window.__hold)await new Promise(r=>setTimeout(r,30));if(window.__fail)throw Error('Staged failure')}
 paint(name){
  const c=this.canvas,w=c.clientWidth,h=c.clientHeight,key=[name,w,h].join();if(key===this.key)return;this.key=key;
  c.width=w;c.height=h;const i=pictures.get(name),s=Math.max(w/i.width,h/i.height);c.getContext('2d').drawImage(i,(w-i.width*s)/2,(h-i.height*s)/2,i.width*s,i.height*s);
 }
 renderRoom(){const a=this.canvas.clientWidth/this.canvas.clientHeight;this.paint(LODGE.map(([n,w,h])=>[Math.abs(Math.log(a/(w/h)))+(Math.abs(w-this.canvas.clientWidth)>200?.02:0),n]).sort((p,q)=>p[0]-q[0])[0][1])}
 render(run){
  // Where the game's own camera shows the rider. It trails a moving rider by a fifth of a second.
  const W=this.canvas.clientWidth,H=this.canvas.clientHeight,m=planCamera({x:run.x,z:run.z-run.speed/5},run,0,W/H,null,{view:this.prefs.camera}).vp,g=height(run.x,run.z,run.seed)+(run.air||0);
  const at=(x,y)=>{const w=m[3]*x+m[7]*y+m[11]*run.z+m[15];return [((m[0]*x+m[4]*y+m[8]*run.z+m[12])/w+1)/2*W,(1-(m[1]*x+m[5]*y+m[9]*run.z+m[13])/w)/2*H]},p=at(run.x-.7,g+2),q=at(run.x+.7,g);
  window.__rider=[Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1])];
  window.__run=run;const w=this.currentWeather=weatherAt(run.z,run.seed,this.atmosphere,this.prefs);
  this.paint(window.__scene||(w.snow>2?'slope-snow':w.night>.9?'slope-night':w.night>.2?'slope-dusk':(this.photo?.camera==='alpine'||this.prefs.camera==='alpine')?'slope-alpine':'slope-day'));
 }
}

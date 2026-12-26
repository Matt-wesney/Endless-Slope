// Riding with a thumb. There is one movement to learn, sideways, and nothing is drawn on the glass.
// On the snow a drag steers and a tap jumps. Speed comes from the line: pointed straight down the hill
// the rider drops into a tuck by themselves, and a turn that is held scrubs the speed off again.
// In the air a drag spins, a tap flips and a finger held still grabs. A flip starts only when there is
// time to finish it, and the hand lets go of the board before the snow, so a touch never costs a fall.
const TURN=Math.PI*2,FLIP_RATE=6.3;
const TAP=260,HOLD=200,DRIFT=12;             // ms, ms, px
const STRAIGHT=1,LEVEL=.15;                  // seconds without steering before the tuck
const GRAB_ROOM=.5,LET_GO=.25,LATE_POP=.11;  // seconds
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const flying=run=>run.air>0&&!run.grind;
// Seconds until the snow, by the game's own gravity.
export const airLeft=run=>flying(run)?(run.vy+Math.sqrt(run.vy*run.vy+23*Math.max(0,run.air)))/11.5:0;
const flipTime=angle=>angle/FLIP_RATE+.12;

export class Thumb{
 constructor(){this.clear()}
 clear(){this.main=null;this.other=null;this.steer=0;this.jump=false;this.straight=0;this.flipTo=0;this.grabbing=false}
 press(id,x,y,run,now){
  const air=flying(run),finger={id,x,y,at:now,air,moved:false,used:false};
  // A press just after the lip still counts as the pop; a second finger on the snow jumps at once.
  if(air?run.latePop&&run.time-run.launchAt<=LATE_POP:this.main){this.jump=true;finger.used=true}
  if(this.main)this.other=finger;else{this.main=finger;this.steer=0}
 }
 move(id,x,y,reach){
  const f=this.main?.id===id?this.main:this.other?.id===id?this.other:null;if(!f)return;
  if(Math.hypot(x-f.x,y-f.y)>DRIFT)f.moved=true;
  if(f!==this.main)return;
  // The anchor trails a thumb that wanders past full lock, so turning back always answers at once.
  const over=x-f.x-clamp(x-f.x,-reach,reach);f.x+=over;
  this.steer=clamp((x-f.x)/reach,-1,1);
 }
 release(id,run,now,lifted=true){
  const main=this.main?.id===id,f=main?this.main:this.other?.id===id?this.other:null;if(!f)return;
  if(main){this.main=null;this.steer=0}else this.other=null;
  if(!lifted||f.used||f.moved||now-f.at>(f.air?HOLD:TAP))return;
  const need=flying(run)?flipTime(this.flipTo+TURN-run.flip):Infinity;
  if(airLeft(run)>need)this.flipTo+=TURN;else this.jump=true;
 }
 // What the rider does this frame.
 ride(run,dt,now){
  const air=flying(run),fingers=[this.main,this.other].filter(Boolean);
  if(!air){this.flipTo=0;this.grabbing=false;for(const f of fingers)f.air=false}
  this.straight=air||run.grind||run.recovery>0||run.park||Math.abs(this.steer)>LEVEL?0:this.straight+dt;
  const left=airLeft(run),held=fingers.some(f=>f.air&&!f.used&&now-f.at>HOLD&&(this.grabbing||!f.moved));
  this.grabbing=held&&left>(this.grabbing?LET_GO:GRAB_ROOM);
  // The last part of a flip is left to the rider, who comes round by themselves.
  return {steer:Math.abs(this.steer)>.03?this.steer:0,brake:run.flip<this.flipTo-.35,tuck:this.grabbing||this.straight>STRAIGHT};
 }
}

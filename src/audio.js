// Studio soundscape. An original score (composed with Suno) streams through two
// crossfading decks; ElevenLabs and Sound foley plays as crossfaded ambience loops and
// varied one-shots. Everything is mixed through Web Audio buses and stays optional.
const AUDIO_ROOT='../assets/audio/';
export const MUSIC={basecamp:'music/basecamp.mp3','descent-1':'music/descent-1.mp3','descent-2':'music/descent-2.mp3',zen:'music/zen.mp3','park-1':'music/park-1.mp3','park-2':'music/park-2.mp3'};
export const PLAYLISTS={home:['basecamp'],endless:['descent-1','descent-2'],daily:['descent-2','descent-1'],zen:['zen'],park:['park-1','park-2']};
const LAYERS=["summit","pines","blizzard","flakes","stove","cable","runners","boardrumble","flutter","soar","chatter","spectators"];
const DETAILS={"step":4,"cat":1,"cocoa":1,"fire":1,"enter":1,"exit":1,"ski":1,"board":1,"unfold":1,"fold":1,"focus":1,"bell":1,"slice":3,"frost":2,"spray":1,"tips":1,"flex":1,"strain":1,"cloth":2,"weight":1,"knock":1,"slide":1,"slip":1,"branch":2,"stone":1,"post":1,"dive":1,"shake":1,"pole":1,"gate":1,"cowbell":1,"raven":1,"songbird":1,"glacier":1};
export const LOOPS=['wind','carve','powder','ice','rush','grind',...LAYERS];
export const SHOTS={jump:3,land:3,spin:2,collect:1,near:3,brake:2,stumble:2,crash:2,recovered:1,region:1,click:1,start:1,shutter:1,best:1,results:1,launch:2,stomp:2,grab:2,flip:2,railon:2,bail:1,cheer:2,medal:1,...DETAILS};
export const SCENES={home:'home',results:'home',endless:'endless',daily:'daily',zen:'zen',park:'park'};
export function audioFiles(){return [...Object.values(MUSIC),...LOOPS.map(n=>'sfx/'+n+'-loop.mp3'),...Object.entries(SHOTS).flatMap(([n,count])=>Array.from({length:count},(_,i)=>'sfx/'+n+'-'+(i+1)+'.mp3'))]}
const assetURL=path=>new URL(AUDIO_ROOT+path,import.meta.url).href;
const clamp01=v=>Math.max(0,Math.min(1,v));
// Collecting markers in quick succession climbs a pentatonic ladder.
const LADDER=[0,2,4,7,9,12];
const MUSIC_FADE=2.4,TRACK_TAIL=4.5;

// Make the fire locally, once per audio context. The draught is a low band
// of noise, with short bursts as the wood splits and quieter after-crackles.
// The two channels share the draught, but the embers move across the grate.
export const FIRE_RATE=24000;
export function fillFire(left,right,random=Math.random){
 let low=0,sub=0,air=0,gust=.5;
 for(let i=0;i<left.length;i++){
  const sample=random()*2-1;
  if(i%6000===0)gust=random();
  air+=.0003*(gust-air);
  low+=.044*(sample-low);
  sub+=.017*(low-sub);
  left[i]=right[i]=(low-sub)*(.40+.34*air)+.005*sample;
 }
 for(let i=0;i<left.length;){
  const loud=random()<.16;
  const peak=loud?.22+.24*random():.024+.11*random();
  const pan=.22+.56*random(),decay=loud?.989+random()*.008:.94+random()*.045;
  let wood=0,edge=0;
  for(let j=i,a=peak;j<left.length&&a>.0005;j++,a*=decay){
   const w=random()*2-1;
   edge+=.78*(w-edge);
   wood+=.14*(edge-wood);
   const crack=a*(.94*edge+.6*wood);
   left[j]+=crack*(1.18-pan);
   right[j]+=crack*(.18+pan);
  }
  i+=Math.floor(FIRE_RATE*(.004+Math.pow(random(),2)*.19));
 }
}

export class Soundscape{
 constructor(){this.ctx=null;this.enabled=true;this.music=.7;this.sfx=.85;this.list='home';this.index=0;this.muffled=false;this.hidden=false;this.decks=[];this.active=null;this.loops={};this.buffers=new Map();this.loading=null;this.cooldowns=new Map();this.recent={};this.duckUntil=0;this.braking=false;this.brakeAt=0;this.turns=0;this.collectAt=-9;this.collectStep=0;this.flipping=false;this.grabbing=false}
 // Must run inside a user gesture: it creates the context and blesses the music decks.
 async unlock(){if(!this.enabled)return;try{
  if(!this.ctx||this.ctx.state==='closed')this.build();
  this.prime();
  if(this.ctx.state==='suspended'&&!this.hidden)await this.ctx.resume();
  this.load();this.playList(.8);
 }catch{/* Audio is optional. */}}
 build(){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio is unavailable');
  const c=this.ctx=new C({latencyHint:'interactive'});this.decks=[];this.active=null;this.primed=false;
  const glue=c.createDynamicsCompressor();glue.threshold.value=-12;glue.knee.value=10;glue.ratio.value=3;glue.attack.value=.004;glue.release.value=.22;glue.connect(c.destination);
  this.master=c.createGain();this.master.gain.value=this.enabled?1:0;this.master.connect(glue);
  this.tone=c.createBiquadFilter();this.tone.type='lowpass';this.tone.frequency.value=18000;this.tone.Q.value=.4;
  this.musicBus=c.createGain();this.musicBus.gain.value=this.musicLevel();this.tone.connect(this.musicBus);this.musicBus.connect(this.master);
  this.sfxBus=c.createGain();this.sfxBus.gain.value=this.sfx;this.sfxBus.connect(this.master);
  for(let i=0;i<2;i++){
   const el=new Audio();el.preload='auto';el.setAttribute('playsinline','');
   const g=c.createGain();g.gain.value=0;c.createMediaElementSource(el).connect(g);g.connect(this.tone);
   const deck={el,g,track:null,stopTimer:0};el.addEventListener('ended',()=>{if(deck===this.active)this.advance(.6)});this.decks.push(deck);
  }
  const fade=n=>Float32Array.from({length:n},(_,i)=>Math.sin(i/(n-1)*Math.PI/2));
  this.fadeIn=fade(64);this.fadeOut=this.fadeIn.slice().reverse();
  const hearth=c.createBuffer(2,FIRE_RATE*19,FIRE_RATE);
  fillFire(hearth.getChannelData(0),hearth.getChannelData(1));
  for(const name of [...LOOPS,'hearth']){const f=c.createBiquadFilter(),g=c.createGain();f.type=name==='rush'?'bandpass':'lowpass';f.frequency.value=name==='rush'?2200:3000;f.Q.value=name==='rush'?.7:.5;g.gain.value=0;f.connect(g);g.connect(this.sfxBus);this.loops[name]={f,g,next:0,buffer:name==='hearth'?hearth:null}}
 }
 // iOS only lets a media element start inside a gesture; start both decks silently once.
 prime(){if(this.primed)return;this.primed=true;for(const d of this.decks){if(!d.track){d.track=this.trackFor(0);d.el.src=assetURL(MUSIC[d.track])}const p=d.el.play();if(p)p.then(()=>{if(d!==this.active)d.el.pause()},()=>{})}}
 load(){
  if(this.loading||!this.ctx)return this.loading;const c=this.ctx;
  const decode=data=>new Promise((resolve,reject)=>{const p=c.decodeAudioData(data,resolve,reject);if(p&&p.catch)p.catch(reject)});
  const fetchBuffer=path=>fetch(assetURL(path)).then(r=>{if(!r.ok)throw Error(path);return r.arrayBuffer()}).then(decode);
  // Decode environmental beds on first approach. Keep the startup queue
  // bounded so music and the initial scene can stream on mobile connections.
  for(const name of LAYERS){
   const loop=this.loops[name];
   loop.load=()=>{loop.load=null;fetchBuffer('sfx/'+name+'-loop.mp3').then(b=>{loop.buffer=b}).catch(()=>{})};
  }
  const jobs=[...LOOPS.filter(n=>!LAYERS.includes(n)).map(name=>()=>fetchBuffer('sfx/'+name+'-loop.mp3').then(b=>{this.loops[name].buffer=b})),
   ...Object.entries(SHOTS).flatMap(([name,count])=>Array.from({length:count},(_,i)=>()=>fetchBuffer('sfx/'+name+'-'+(i+1)+'.mp3').then(b=>{const list=this.buffers.get(name)||[];list[i]=b;this.buffers.set(name,list)})))];
  const worker=async()=>{while(jobs.length){try{await jobs.shift()()}catch{/* Other cues can still play. */}}};
  return this.loading=Promise.all(Array.from({length:6},worker));
 }
 musicLevel(){return .62*this.music*this.music}
 setMix(music,sfx){this.music=clamp01(music);this.sfx=clamp01(sfx);if(!this.ctx)return;const t=this.ctx.currentTime;this.musicBus.gain.setTargetAtTime(this.musicLevel(),t,.08);this.sfxBus.gain.setTargetAtTime(this.sfx,t,.08);if(this.music>0)this.playList(1.2);else for(const d of this.decks)this.stopDeck(d,.3)}
 setEnabled(value){
  this.enabled=!!value;if(!this.ctx||this.ctx.state==='closed')return;
  this.master.gain.setTargetAtTime(this.enabled?1:0,this.ctx.currentTime,.08);
  if(this.enabled){this.load();this.playList(1.2)}else for(const d of this.decks)this.stopDeck(d,.35);
 }
 setHidden(hidden){
  this.hidden=!!hidden;if(!this.ctx||this.ctx.state==='closed')return;
  if(this.hidden){for(const d of this.decks)d.el.pause();this.ctx.suspend().catch(()=>{})}
  else if(this.enabled){this.ctx.resume().then(()=>{if(this.active&&this.music>0)this.active.el.play().catch(()=>{})},()=>{})}
 }
 // Scenes: home, results, endless, daily, zen, or paused (keeps the current piece, muffled).
 setScene(scene){
  this.muffled=scene==='paused';const list=SCENES[scene];
  if(list&&list!==this.list){this.list=list;this.index=list==='endless'||list==='park'?Math.floor(Math.random()*PLAYLISTS[list].length):0;this.playList(MUSIC_FADE,true)}
  if(this.ctx)this.tone.frequency.setTargetAtTime(this.muffled?720:18000,this.ctx.currentTime,.12);
 }
 trackFor(index){const list=PLAYLISTS[this.list];return list[index%list.length]}
 playList(fade,restart=false){
  if(!this.ctx||!this.enabled||this.hidden||this.music<=0||this.ctx.state==='closed')return;
  const track=this.trackFor(this.index);
  if(!restart&&this.active?.track===track&&!this.active.el.ended){this.rampDeck(this.active,1,fade);if(this.active.el.paused)this.active.el.play().catch(()=>{});return}
  this.crossfade(track,fade);
 }
 advance(fade=TRACK_TAIL){this.index=(this.index+1)%PLAYLISTS[this.list].length;this.crossfade(this.trackFor(this.index),fade)}
 crossfade(track,fade){
  const next=this.decks.find(d=>d!==this.active)||this.decks[0],previous=this.active;if(!next)return;
  clearTimeout(next.stopTimer);
  if(next.track!==track||!next.el.src){next.track=track;next.el.src=assetURL(MUSIC[track])}
  try{next.el.currentTime=0}catch{}
  next.el.play().catch(()=>{});this.active=next;this.rampDeck(next,1,fade,true);
  if(previous&&previous!==next)this.stopDeck(previous,fade);
 }
 rampDeck(d,value,fade,fromSilence=false){const t=this.ctx.currentTime,g=d.g.gain;g.cancelScheduledValues(t);g.setValueAtTime(fromSilence?0:g.value,t);g.linearRampToValueAtTime(value,t+Math.max(.05,fade))}
 stopDeck(d,fade){if(!this.ctx)return;this.rampDeck(d,0,fade);clearTimeout(d.stopTimer);d.stopTimer=setTimeout(()=>{if(d!==this.active||!this.enabled||this.music<=0)d.el.pause()},fade*1000+120)}
 duck(seconds){if(this.ctx)this.duckUntil=Math.max(this.duckUntil,this.ctx.currentTime+seconds)}
 ready(){return !!(this.enabled&&this.ctx&&this.ctx.state==='running')}
 pump(loop){
  const b=loop.buffer;if(!b)return;const c=this.ctx,now=c.currentTime;
  // Skip codec padding at both ends and overlap each pass with an equal-power crossfade.
  const trim=Math.min(.06,b.duration*.05),span=b.duration-trim*2,xf=Math.min(.45,span*.15);
  if(loop.next<now+.02)loop.next=now+.03;
  while(loop.next<now+.6){
   const at=loop.next,s=c.createBufferSource(),g=c.createGain();s.buffer=b;g.gain.value=0;
   g.gain.setValueCurveAtTime(this.fadeIn,at,xf);g.gain.setValueCurveAtTime(this.fadeOut,at+span-xf,xf);
   s.connect(g);g.connect(loop.f);s.start(at,trim,span);s.onended=()=>{s.disconnect();g.disconnect()};loop.next=at+span-xf;
  }
 }
 update(run,active,info={}){
  if(!this.ready())return;const c=this.ctx,t=c.currentTime,L=this.loops;
  for(const name of LOOPS)if(!LAYERS.includes(name))this.pump(L[name]);
  const d=this.active;if(d&&!d.el.paused&&Number.isFinite(d.el.duration)&&d.el.duration-d.el.currentTime<TRACK_TAIL&&d.el.duration>TRACK_TAIL*2)this.advance();
  this.musicBus.gain.setTargetAtTime(this.musicLevel()*(t<this.duckUntil?.42:1),t,t<this.duckUntil?.06:.6);
  const riding=!!(active&&run),s=riding?clamp01(run.speed/29):0,ground=riding&&run.air===0&&!run.grind,turn=riding?Math.abs(run.turn):0,tuck=riding?run.tuck:0,surface=info.surface||'packed';
  const set=(param,value,tc)=>param.setTargetAtTime(value,t,tc);
  const fire=info.hearth||0;
  if(fire)this.pump(L.hearth);
  set(L.hearth.g.gain,fire*.33,.17);
  set(L.hearth.f.frequency,1900+fire*4800,.22);
  set(L.wind.g.gain,riding?.12+s*.31:fire?.11*(1-.82*fire):this.list==='home'?.11:.05,.4);
  set(L.wind.f.frequency,riding?650+s*4800:fire?470:850,.3);
  set(L.rush.g.gain,riding?Math.pow(s,2.1)*(.22+tuck*.42):0,.25);set(L.rush.f.frequency,1300+s*2900,.3);
  // A loaded edge bites deeper into the snow; a broken one hisses like a brake.
  const load=ground?run.load||0:0,skidding=ground&&(info.brake||run.skid>.5);
  const carve=ground?(.11+s*.37+turn*.28+load*.09)*(run.recovery>0?.55:1)*(skidding?1.2:1):0;
  for(const [name,match] of [['carve','packed'],['powder','powder'],['ice','ice']]){set(L[name].g.gain,surface===match?carve:0,ground?.09:.025);set(L[name].f.frequency,ground?1800+s*8000+turn*3500+load*1400:900,.12)}
  // A whoosh for each half rotation while airborne.
  if(riding&&run.air>0){const turns=Math.floor(Math.abs(run.spin)/Math.PI+.15);if(turns>this.turns)this.shot('spin',.55+Math.min(.25,turns*.08),{rate:1+turns*.03});this.turns=turns}else this.turns=0;
  // A log under the board, a whoosh as a flip begins, a slap as a grab is taken.
  const railStress=riding&&run.grind?Math.min(1,Math.abs(run.railBalance||0)):0;
  set(L.grind.g.gain,riding&&run.grind?.20+s*.50+railStress*.08:0,.04);set(L.grind.f.frequency,2600+s*5200+railStress*1600,.1);
  if(riding&&run.air>0){const flipping=run.flip>.15,grabbing=run.grab>.28;if(flipping&&!this.flipping)this.shot('flip',.62);if(grabbing&&!this.grabbing)this.shot('grab',.7);this.flipping=flipping;this.grabbing=grabbing}else{this.flipping=false;this.grabbing=false}
  const braking=!!(riding&&skidding);
  if(braking&&!this.braking&&s>.3&&t-this.brakeAt>.75){this.brakeAt=t;this.shot('brake',.45+s*.35)}
  this.braking=braking;
  this.details(riding?run:null,info,s,ground,railStress);
 }
 // Keep transients tied to physical changes, with a cooldown for noisy input.
 accent(name,level,interval,options={}){
  const t=this.ctx.currentTime;
  if(t<(this.cooldowns.get(name)||0))return;
  this.cooldowns.set(name,t+interval);
  this.shot(name,level,options);
 }
 details(run,info,s,ground,stress){
  const t=this.ctx.currentTime,fire=info.hearth||0,region=info.region;
  const bed=(name,level,hz,fade=.35)=>{
   const loop=this.loops[name];
   if(level>0){loop.load?.();this.pump(loop)}
   if(!level&&!loop.audible)return;
   loop.audible=level>0;
   loop.g.gain.setTargetAtTime(level,t,fade);
   loop.f.frequency.setTargetAtTime(hz,t,.13);
  };
  const p=info.walker,step=p?Math.floor(p.phase/Math.PI):null;
  if(p&&this.walker===p&&step!==this.step&&p.speed>.1)
   this.accent('step',.15+.14*p.speed,.19,{pan:step%2?.14:-.14,jitter:.18});
  this.walker=p;this.step=step;
  bed('stove',fire*.27,850+fire*5200);
  const snow=info.weather?.snow||0,wind=info.weather?.wind||0;
  const storm=clamp01((snow-.8)/1.7),forest=region===0?1:region===4?.52:.08;
  const outside=run?(run.mode==='zen'?1.1:.9):0;
  bed('summit',outside*(1-forest)*(.09+.07*wind),2300+wind*950,1);
  bed('pines',outside*forest*(.13+.05*wind),3500,1);
  bed('blizzard',outside*storm*.23,2900+wind*900,.75);
  bed('flakes',outside*clamp01(snow)*.105,6500);
  let cable=0;
  if(run&&!run.park)for(const line of info.lifts||[]){
   const x=run.x-line.x,z=run.z-line.z;
   const along=x*line.dx+z*line.dz;
   const beyond=Math.max(0,line.nodes[0].d-along,along-line.nodes.at(-1).d);
   cable=Math.max(cable,1-Math.hypot(beyond,z*line.dx-x*line.dz)/36);
  }
  bed('cable',.27*cable*cable,900+cable*4500,.14);
  const ski=run?.gear==='ski',air=run?.air||0,edge=run?.edge||0;
  const pressure=ground?s*(.52+.48*Math.abs(edge))*(info.surface==='powder'?.46:1):0;
  bed('runners',ski?pressure*.32:0,2800+s*7000,.055);
  bed('boardrumble',ski?0:pressure*.3,460+s*1200,.055);
  bed('flutter',s*s*(.13+.06*(run?.tuck||0)),1600+4200*s,.18);
  bed('soar',air ? .12+.18*clamp01(air/3):0,4200,.1);
  bed('chatter',stress*stress*.46,2800+stress*5000,.045);
  bed('spectators',run?.park ? .04+.26*clamp01(1-(run.featureHint?.type==='gate'?run.featureHint.distance:80)/80):0,2700);
  if(!run){this.edgeSide=0;this.airPeak=0;return}
  if(run!==this.rider){this.rider=run;this.wildAt=t+5;this.tucked=false;this.airPeak=0}
  if(t>=this.wildAt&&!run.park){
   this.wildAt=t+12+Math.random()*18;
   const call=region===2||region===3?'glacier':region===4?'bell':info.weather?.night>.4?'raven':'songbird';
   if(storm<.6)this.shot(call,.13,{pan:Math.random()*1.4-.7});
  }
  if(!ground||Math.abs(edge)<.28)this.edgeSide=0;
  if(ground&&s>.33&&Math.abs(edge)>.64&&Math.sign(edge)!==this.edgeSide){
   this.edgeSide=Math.sign(edge);
   const cut=info.surface==='ice'?'frost':info.surface==='powder'?'spray':'slice';
   this.accent(cut,.13+s*.19,.55,{pan:-edge*.48,rate:.83+s*.31,jitter:.21});
   this.accent(ski?'tips':'strain',.12,2.6,{pan:edge*.24});
  }
  if(run.tuck>.75&&!this.tucked){this.tucked=true;this.accent('cloth',.2,.9)}
  if(run.tuck<.3)this.tucked=false;
  if(air){
   this.airPeak=Math.max(this.airPeak||0,air);
   if(run.vy< -4&&this.airPeak>1.4)this.accent('dive',.24,1.6);
  }else this.airPeak=0;
 }
 cue(event,run){
  if(!this.ready())return;const t=this.ctx.currentTime,park=!!run?.park;
  const ski=run?.gear==='ski';
  if(['jump','pop','launch'].includes(event))this.accent(ski?'pole':'flex',.28,.24);
  if(event==='land'||event==='trick'){
   const weight=clamp01((this.airPeak||0)/3);
   this.accent('weight',.12+.36*weight,.2,{rate:1.13-.29*weight});
   if(ski)this.accent('tips',.23,.25,{delay:.045});
   if(run?.tracks?.at(-1)?.surface==='powder')this.accent('spray',.34,.3);
  }
  if(event==='railoff')this.shot('knock',.39);
  if(event==='railstyle')this.shot('slide',.33);
  if(event==='railslip')this.shot('slip',.49,{pan:Math.sign(run.railBalance)*.5});
  if(event==='finish'||(event==='trick'&&run.lastTrick>=1400))this.accent('cowbell',.32,2,{delay:.18,pan:.42});
  if(event==='crash'||event==='bail'||event==='stumble'){
   this.shot('weight',.49,{rate:.77});
   this.shot('shake',.31,{delay:.22});
  }
  if(event==='jump')this.shot('jump',.7);
  else if(event==='launch')this.shot('launch',.78);
  else if(event==='pop'){const perfect=run.takeoffQuality==='perfect';this.shot('launch',perfect?.92:.80,{rate:perfect?1.14:1.04});this.shot('jump',perfect?.48:.35)}
  else if(event==='grind')this.shot('railon',.85);
  else if(event==='railoff')this.shot('jump',.38,{rate:1.12});
  else if(event==='railstyle')this.shot('grab',.35,{rate:1.08});
  else if(event==='railslip')this.shot('brake',.4,{rate:.88});
  else if(event==='bail'){this.shot('bail',.8);this.shot('stumble',.55);this.duck(1.1)}
  else if(event==='finish')this.shot('cheer',.7);
  else if(event==='land')this.shot(park?'stomp':'land',park?.62:.75);
  // A trick lands with a stomp and a chime that climbs with the multiplier (the park's chain, or
  // flow anywhere else); a big one draws cowbells.
  else if(event==='trick'){const quality=run.lastTrickDetail?.quality||'clean',stomped=quality==='stomped';this.shot('stomp',stomped?.95:quality==='sketchy'?.5:.75,{rate:stomped?.94:1.06});this.shot('collect',quality==='sketchy'?.19:.34,{rate:Math.pow(2,LADDER[Math.min(LADDER.length-1,Math.round(((park?run.chain:run.combo)-1)*2))]/12),delay:.07,jitter:0});if(run.lastTrick>=1400&&quality!=='sketchy'){this.shot('cheer',.5,{delay:.16});this.duck(1.3)}}
  // A loaded edge let go is a crisp slice, under the score because it comes with every good turn.
  else if(event==='snap')this.accent('slice',.15+.15*(run.lastSnap||0),.3,{pan:-(run.edge||0)*.4,rate:1.08+.14*(run.lastSnap||0)});
  // Full flow opens like a new region. Losing it, or a line of flags, is left to the skid or the fall.
  else if(event==='flow')this.shot('region',.26,{rate:1.12,jitter:0});
  else if(event==='collect'){this.collectStep=t-this.collectAt<2.4?Math.min(this.collectStep+1,LADDER.length-1):0;this.collectAt=t;this.shot('collect',.62,{rate:Math.pow(2,LADDER[this.collectStep]/12),jitter:0})}
  else if(event==='near'){
   const o=run?.nearObject,pan=o?Math.sign((o.x-run.x)*Math.cos(run.heading)-(o.z-run.z)*Math.sin(run.heading))*.76:0;
   const material=o?.type==='rock'?'stone':o?.type==='tree'||o?.type==='branch'?'branch':'post';
   this.accent('near',.46,.22,{pan,rate:.86+run.speed*.012});
   this.accent(material,.36,.32,{pan,delay:.035});
  }
  else if(event==='stumble'){this.shot('stumble',.85);this.duck(1.4)}
  else if(event==='crash'){this.shot('crash',.95);this.duck(3)}
  else if(event==='recovered'){this.shot('recovered',.7,{jitter:0});this.duck(1.2)}
 }
 // Interface and moment sounds: click, start, shutter, region, best, results.
 ui(name,{delay=0}={}){
  if(!this.ready())return;
  if(name==='start')this.shot('gate',.32);
  if(name in DETAILS){this.accent(name,name==='cat'?.48:.31,name==='cat'?1.8:.22,{delay});return}
  const gain={click:.32,start:.6,shutter:.6,region:.5,best:.75,results:.62,medal:.8}[name]??.5;
  if(name==='best'||name==='results'||name==='medal')this.duck(3.4+delay);
  this.shot(name,gain,{delay,jitter:name==='click'?.08:0});
 }
 shot(name,gain=1,o={}){
  const c=this.ctx,list=this.buffers.get(name)?.filter(Boolean);
  if(!list?.length){this.synth(name,o.delay||0);return}
  let i=Math.floor(Math.random()*list.length);if(list.length>1&&i===this.recent[name])i=(i+1)%list.length;this.recent[name]=i;
  const s=c.createBufferSource(),g=c.createGain(),jitter=o.jitter??.07;
  s.buffer=list[i];s.playbackRate.value=(o.rate||1)*(1+(Math.random()-.5)*jitter);g.gain.value=gain*(1+(Math.random()-.5)*jitter);
  let out=g;if(o.pan&&c.createStereoPanner){out=c.createStereoPanner();out.pan.value=o.pan;g.connect(out)}
  s.connect(g);out.connect(this.sfxBus);s.onended=()=>{s.disconnect();g.disconnect();out.disconnect()};s.start(c.currentTime+(o.delay||0));
 }
 // Small synthesized stand-ins while recorded sounds are still loading.
 synth(name,delay=0){
  const pairs={collect:[660,880],jump:[280,440],land:[160,90],crash:[120,55],stumble:[185,95],recovered:[523.25,987.77],best:[523.25,1046.5],results:[392,523.25]};
  const pair=pairs[name];if(!pair||!this.ctx)return;
  const c=this.ctx,t=c.currentTime+delay,o=c.createOscillator(),g=c.createGain();o.type='sine';
  o.frequency.setValueAtTime(pair[0],t);o.frequency.exponentialRampToValueAtTime(pair[1],t+.18);
  g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(name==='crash'?.21:.08,t+.02);g.gain.exponentialRampToValueAtTime(.001,t+.29);
  o.connect(g);g.connect(this.sfxBus);o.onended=()=>{o.disconnect();g.disconnect()};o.start(t);o.stop(t+.3);
 }
}

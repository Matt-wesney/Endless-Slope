import {Run,STEP,clamp,biome,surface,REGIONS} from './world.js';
import {Renderer} from './renderer.js';
import {Soundscape} from './audio.js';
import {weatherAt,TIME_OF_DAY,WEATHER} from './weather.js';
import {ChunkStream} from './chunk-stream.js';
import {dailyKey,seedForDay,challengeRecord,parseSharedSeed,normalizeRecords} from './challenge.js';
import {nearestCabin,invited,doorOf,walker,targets,nearTarget,approach,stepWalker} from './lodge.js';
import {PARK,MEDALS,medalFor} from './park.js';
import {ParkUI} from './park-ui.js';
import {normalizeParkJournal,recordParkSession} from './park-progress.js';
import {loadGoals,currentGoals,settleGoals,goalRating} from './goals.js';
import {TrailLog,drawTrail,reach} from './trail-map.js';
import {Dress,choices,figures} from './dress.js';
const $=id=>document.getElementById(id);
const el={canvas:$('world'),loading:$('loading'),home:$('home'),hud:$('hud'),pause:$('pause'),paused:$('pause-panel'),results:$('results'),settings:$('settings-panel'),photo:$('photo-panel'),help:$('help-panel'),lodge:$('lodge-panel')};
const read=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const parkUI=new ParkUI($);let parkJournal=normalizeParkJournal(null);
const saved=read('endless-slope.settings',{}),stored=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{};
const coarse=matchMedia('(pointer: coarse)').matches,steady=matchMedia('(prefers-reduced-motion: reduce)');
const prefs={rider:stored.rider==='female'?'female':'male',cameraRevision:1,camera:stored.cameraRevision===1&&['alpine','classic'].includes(stored.camera)?stored.camera:'classic',quality:['low','medium','high','ultra'].includes(stored.quality)?stored.quality:coarse?'medium':'high',picture:stored.picture==='pixel'?'pixel':'crisp',fx:typeof stored.fx==='boolean'?stored.fx:true,audio:typeof stored.audio==='boolean'?stored.audio:true,reduced:typeof stored.reduced==='boolean'?stored.reduced:steady.matches,gear:['ski','board'].includes(stored.gear)?stored.gear:'board',buttons:stored.buttons===true,rumble:stored.rumble!==false,display:stored.display===true,timeOfDay:TIME_OF_DAY.includes(stored.timeOfDay)?stored.timeOfDay:'auto',weather:WEATHER.includes(stored.weather)?stored.weather:'auto',lens:typeof stored.lens==='number'&&Number.isFinite(stored.lens)?clamp(stored.lens,0,1):.7,musicVolume:typeof stored.musicVolume==='number'&&Number.isFinite(stored.musicVolume)?clamp(stored.musicVolume,0,1):.7,sfxVolume:typeof stored.sfxVolume==='number'&&Number.isFinite(stored.sfxVolume)?clamp(stored.sfxVolume,0,1):.85};
// The system's own choice of less motion holds until the player makes one here.
let motionChosen=typeof stored.reduced==='boolean';
const keepPrefs=()=>write('endless-slope.settings',{...prefs,reduced:motionChosen?prefs.reduced:undefined});
const figure=value=>{const v=typeof value==='number'||typeof value==='string'?Number(value):0;return Number.isFinite(v)&&v<=Number.MAX_SAFE_INTEGER?Math.max(0,Math.round(v)):0};
let record=0,parkBest=0,gear=prefs.gear,mode='endless',state='loading',previousState='home',renderer,run,seed=1234,markerCount=0,lastTime=0,acc=0,hudClock=0,toastUntil=0,shownError=false,settingsReturnFocus=null,helpReturn='home',helpReturnFocus=null;
const stream=new ChunkStream();
const audio=new Soundscape();audio.setEnabled(prefs.audio);audio.setMix(prefs.musicVolume,prefs.sfxVolume);
const keys=new Set(),touch={steer:0,left:false,right:false,brake:false,tuck:false},input={jump:false},touchPointers=new Map(),touchKeyboard=new Set();
let pointer=null,shownAt=0,padJump=false,padPause=false,lastIdleRender=0,lastControls={brake:false};
// A visit to a refuge cabin: the descent waits outside while the rider warms up.
let visit=null,lodgeNear=null,lodgeDwell=0,padLodge=false,pictured='base';const rested=new Set();
// Base camp: the menus are laid over the lodge itself, by lantern light unless
// the player has chosen an hour and a sky of their own.
// Goals carry over from run to run; the trail log remembers this run's line for the results board.
let goals=loadGoals(null),goalsMet=new Set(),trail=new TrailLog();
const base={id:'base',player:walker(),walking:false,overhead:false,time:0,gear,weather:null,hearts:[]};
const baseWeather=()=>weatherAt(0,seed,null,{timeOfDay:prefs.timeOfDay==='auto'?'night':prefs.timeOfDay,weather:prefs.weather});
const indoors=()=>state==='home'||(state==='settings'&&previousState==='home')||(state==='help'&&helpReturn==='home');
const format=n=>Math.round(n).toLocaleString('en-US'),
// A running score has one small panel to live in: past a million it is written short (12.34M).
compact=n=>(n=Math.round(n))<1e6?format(n):n<1e9?(Math.floor(n/1e4)/100).toFixed(2)+'M':(Math.floor(n/1e7)/100).toFixed(2)+'B';
const sharedSeed=parseSharedSeed(new URLSearchParams(location.search).get('seed'));
const newSeed=()=>sharedSeed||Math.floor(Math.random()*2147483646)+1;
// Text is only written when it says something new. On a plank the words have a place of their own.
const put=(id,text)=>{const e=$(id);if(e.textContent!==text)e.textContent=text},label=(id,text)=>{const e=$(id).querySelector('.name');if(e.textContent!==text)e.textContent=text};
const freshPhoto=()=>({camera:'inherit',zoom:1,panX:0,panZ:0,exposure:0,atmosphere:null,timeOfDay:'inherit',weather:'inherit',lens:prefs.lens});
const TRAILS={endless:'Endless',daily:'Daily',zen:'Zen',park:'Tricks course'};
let dailyDay=dailyKey(),dailyRecords={},shownDay='',photoReturn='paused',photoReturnFocus=null,photoDrag=null,photoDirty=false,photoOpts=freshPhoto(),lastRegion=-1;
// What has been won so far. It is read again before anything is added to it, so that two open copies of the
// game never undo each other's progress; a record only ever grows.
function recall(){
 record=Math.max(record,figure(read('endless-slope.best',0)));parkBest=Math.max(parkBest,figure(read('endless-slope.park',0)));
 dailyRecords=normalizeRecords(read('endless-slope.daily',{}));parkJournal=normalizeParkJournal(read('endless-slope.park-journal',{}));
 goals=loadGoals({done:[...goals.done,...loadGoals(read('endless-slope.goals',null)).done]});
}
recall();
addEventListener('storage',e=>{if(e.key===null||e.key?.startsWith('endless-slope.')&&e.key!=='endless-slope.settings')if(state==='home'){recall();updateHome()}});
// The signs at the lodge: today's date, or the best so far once there is one to beat.
function updateHome(){
 const day=shownDay=dailyKey(),best=dailyRecords[day];
 $('daily-date').textContent=new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});$('daily-date').hidden=!!best;
 $('daily-best').textContent=best?'Best '+format(best.distance)+' m':'';
 $('home-best').textContent=record?format(record)+' m':'—';$('start').toggleAttribute('data-best',!!record);
 $('park-best').textContent=format(parkBest);$('park').toggleAttribute('data-best',!!parkBest);
}
// Sliders draw their own track, so each one is told how full it is.
function level(id,value,shown){const e=$(id),low=Number(e.min),high=Number(e.max);e.value=String(value);e.style.setProperty('--fill',clamp((value-low)/(high-low),0,1)*100+'%');put(id+'-value',shown)}
const shown=[...document.querySelectorAll('.row.pick')].map(choices),dress=new Dress();
function applyPrefs(){
 const body=document.body,percent=v=>Math.round(v*100);
 body.classList.toggle('reduced',!!prefs.reduced);body.classList.toggle('buttons',!!prefs.buttons);body.classList.toggle('steady-display',!!prefs.display);
 for(const id of ['buttons','display','rumble','fx','audio','reduced'])$(id).checked=!!prefs[id];
 for(const id of ['quality','picture','camera','weather'])$(id).value=prefs[id];$('time-of-day').value=prefs.timeOfDay;
 level('lens',percent(prefs.lens),percent(prefs.lens)+'%');$('lens').disabled=!prefs.fx;
 for(const [id,key] of [['music-volume','musicVolume'],['sfx-volume','sfxVolume']]){level(id,percent(prefs[key]),percent(prefs[key])+'%');$(id).disabled=!prefs.audio}
 for(const id of ['sound','pause-sound']){$(id).setAttribute('aria-label',prefs.audio?'Mute sound':'Unmute sound');$(id).querySelector('use').setAttribute('href',prefs.audio?'#i-sound':'#i-mute')}
 for(const show of shown)show();
 audio.setEnabled(prefs.audio);audio.setMix(prefs.musicVolume,prefs.sfxVolume);renderer?.settings(prefs);photoDirty=true;
 body.dataset.timeOfDay=prefs.timeOfDay;body.dataset.weather=prefs.weather;body.dataset.camera=prefs.camera;base.weather=baseWeather();
 keepPrefs();if(run)updateHUD();
}
const riderButtons=document.querySelectorAll('[data-rider]');
function selectRider(rider){
 prefs.rider=rider;
 for(const button of riderButtons)button.setAttribute('aria-pressed',String(button.dataset.rider===rider));
 renderer.settings({rider});
 keepPrefs();
}
function selectGear(value){if(gear!==value)audio.ui(value);gear=value;prefs.gear=value;for(const b of document.querySelectorAll('[data-gear]')){let active=b.dataset.gear===gear;b.setAttribute('aria-pressed',String(active))}if((state==='home'||state==='lodge')&&run)run.gear=gear;if(visit)visit.gear=gear;base.gear=gear;keepPrefs()}
function clearInput(){keys.clear();touchPointers.clear();touchKeyboard.clear();photoDrag=null;touch.steer=0;touch.left=false;touch.right=false;touch.brake=false;touch.tuck=false;input.jump=false;$('touch-stick').hidden=true;pointer=null;padJump=!!gamepad()?.buttons[0]?.pressed;document.querySelectorAll('[data-touch]').forEach(b=>b.classList.remove('held'))}
function show(next,focus=false){
 if(next==='lodge')audio.ui('enter');
 else if(state==='lodge'&&next==='playing')audio.ui('exit');
 else if(next==='photo')audio.ui('focus');
 else if(['paused','help','settings'].includes(next))audio.ui('unfold');
 else if(['paused','help','settings'].includes(state))audio.ui('fold');
 document.body.dataset.from=state;state=next;shownAt=performance.now();
 if(next==='paused')fillPause();
 const room=next==='lodge'?visit:indoors()?base:null;
 el.canvas.setAttribute('aria-label',room?'Inside the ski lodge':'Alpine ski slope');
 walkUI();stopWalkInput();
 el.canvas.style.cursor='';
 document.body.dataset.state=next;el.loading.hidden=next!=='loading';el.lodge.hidden=next!=='lodge';$('lodge-prompt').hidden=true;el.home.hidden=next!=='home';el.hud.hidden=next!=='playing';el.paused.hidden=next!=='paused';el.results.hidden=next!=='results';el.settings.hidden=next!=='settings';el.photo.hidden=next!=='photo';el.pause.hidden=next!=='playing';
 // While riding only sound and pause stay up; settings and photo mode are on the pause board. Settings lead
 // back to the lodge or to that board, so they are not offered inside a cabin.
 $('settings').hidden=next==='playing'||next==='lodge';clearInput();
 el.help.hidden=next!=='help';document.querySelector('.topbar').inert=['paused','results','settings','help','loading','photo'].includes(next);el.canvas.tabIndex=next==='playing'?0:-1;
 // Stepping through a door: when the picture changes place, let it arrive.
 const picture={home:'base',lodge:'room',playing:'slope',paused:'slope',results:'slope',photo:'slope'}[next];
 if(picture&&picture!==pictured){pictured=picture;el.canvas.classList.remove('swap');void el.canvas.offsetWidth;el.canvas.classList.add('swap')}
 audio.setScene(sceneFor(next));light(shownAt,true);
 $('recovery-banner').hidden=next!=='playing'||!(run?.recovery>0);
 if(next==='playing')el.canvas.focus({preventScroll:true});
 if(focus){const id={home:'start',paused:'resume',results:'result-title',settings:'quality',photo:'photo-exit',help:'close-help',lodge:'lodge-warm'}[next];if(id)$(id).focus({preventScroll:true})}
}
// The score follows the ride; menus opened during a descent keep its music, softened.
function sceneFor(next){if(next==='playing')return mode;if(next==='results')return 'results';if(next==='paused'||(next==='photo'&&photoReturn!=='home')||(next==='settings'&&['playing','paused'].includes(previousState))||(next==='help'&&helpReturn==='paused'))return 'paused';return next==='loading'?'none':'home'}
function resetRun(newMode,newWorld=true){if(run&&['playing','paused'].includes(state))bank();mode=newMode;document.body.dataset.mode=newMode;parkUI.reset();rested.clear();lodgeNear=null;lodgeDwell=0;visit=null;if(newWorld)seed=newMode==='daily'?seedForDay(dailyDay):newSeed();lastRegion=-1;stream.reset(seed);run=new Run(seed,gear,mode,stream);recall();held={goals,record,parkBest,daily:dailyRecords[dailyDay],journal:null};renderer.reset();markerCount=0;acc=0;hudClock=0;toastUntil=0;news.length=0;$('toast').classList.remove('visible');$('region-sign').classList.remove('visible');
 trail=new TrailLog();goalsMet=new Set(goalList().filter(g=>g.done).map(g=>g.id));setBest();for(const pip of pips)pip.classList.remove('spent','swing','kindled');dress.rest();
 // Boards that lead back to the snow are painted as the trail they lead to.
 for(const id of ['resume','retry','lodge-leave','result-title'])$(id).dataset.trail=mode;
 $('result-title').querySelector('use').setAttribute('href','#t-'+mode);
 mark();updateHUD()}
// Where the rider is, written on the canvas from the first moment of a run.
function mark(){Object.assign(el.canvas.dataset,{x:run.x.toFixed(3),z:run.z.toFixed(2),air:run.air.toFixed(3),seed:run.seed})}
function start(newMode=mode,keepDaily=false){if(newMode==='daily'&&!keepDaily)dailyDay=dailyKey();audio.unlock();audio.ui('start');
 // Riding the park again keeps the same course, so a line can be learned.
 resetRun(newMode,!(newMode==='park'&&keepDaily&&mode==='park'));peekInfo=peekAll=0;peek(true,4200);el.hud.classList.remove('settled');
 // Keyboards get the key guide instead; this line is for hands on glass.
 $('play-hint').textContent=prefs.buttons?'Hold an arrow to carve':newMode==='park'?'In the air: drag to spin, pull down to flip, push up to grab':'Drag to carve, push up to tuck, pull down to brake, tap to jump';show('playing')}
function toHome(){base.walking=false;base.overhead=false;base.player=walker();resetRun('zen');run.gear=gear;updateHome();show('home',true)}
function pause(){
 if(state==='paused'){show('playing');return}
 if(state!=='playing')return;
 peek(true);show('paused',true);audio.update(run,false);
}
function fillPause(){
 $('pause-note').textContent=run.park?format(Math.max(0,PARK.finish-run.z))+' m to the finish':REGIONS[biome(run.z)]+', '+format(run.distance)+' m';
 $('restart-label').textContent=run.park?'Start the course again':'Start a new run';showGoals('pause-goals',run.park?[]:goalList());
}
// The same three goals on the pause and results boards, with whatever this run has done for them. They are
// written on paper: a finished one is ticked in red pencil, an open one shows how far along it is.
function goalList(){return mode==='zen'?[]:currentGoals(goals,run)}
const RATINGS={green:['zen','zen'],blue:['daily','daily'],black:['endless','endless'],double:['endless','double']};
function showGoals(id,list=goalList(),fresh=[],book=goals){
 const panel=$(id);panel.hidden=!list.length;if(panel.hidden)return;
 const make=(tag,name,text='')=>{const e=document.createElement(tag);if(name)e.className=name;e.textContent=text;return e},icon=(name,kind='')=>{const e=document.createElement('span');e.innerHTML='<svg class="'+kind+'" aria-hidden="true"><use href="#'+name+'"/></svg>';return e.firstChild};
 const {set,rating}=goalRating(book),[trailName,symbol]=RATINGS[rating]||RATINGS.green,head=make('h3','','Goals'),badge=make('span','badge'),rows=make('ul');
 badge.dataset.trail=trailName;badge.append(icon('t-'+symbol));head.prepend(badge);head.append(make('small','','Set '+set+' of 10'));
 for(const g of list){
  const row=make('li',g.done?'done':''),part=clamp(g.have/g.need,0,1);
  row.append(make('span','',g.text),fresh.includes(g.id)?make('b','','Done!'):g.done?make('span','visually-hidden','Done'):make('small','',g.need>1?format(Math.floor(g.have))+' of '+format(g.need):''));
  if(g.done)row.append(icon('i-done','tick'));
  else if(part>0){const bar=make('div','graphite'),fill=make('i');fill.style.width=part*100+'%';bar.append(fill);row.append(bar)}
  rows.append(row);
 }
 panel.replaceChildren(head,rows);
}
const RESULT_LABELS={distance:['Distance','Score'],score:['Score','Best trick'],time:['Time','Time'],speed:['Top speed','Top speed'],markers:['Flags','Tricks'],crashes:['Stumbles','Bails']};
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
// What a run has earned is kept however it ends: at a finish, at a crash, on the pause board or with the tab.
// It is always reckoned from what was held when the run began, so doing it twice changes nothing.
// The park's journal counts rides: one given up before its first trick is not a ride.
let held={goals,record,parkBest,daily:null,journal:null};
function bank(ended=false){
 const won={best:false,learned:[],completed:[],promoted:false};if(!(run.distance>0))return won;
 const distance=Math.round(run.distance),score=Math.round(run.score);recall();
 if(mode==='endless'){won.best=distance>held.record;if(distance>record){record=distance;write('endless-slope.best',record)}}
 else if(mode==='daily'){
  const result={distance,score:run.score,gear};won.best=challengeRecord(held.daily?{[dailyDay]:held.daily}:{},dailyDay,result).best;
  dailyRecords=challengeRecord(dailyRecords,dailyDay,result).records;write('endless-slope.daily',dailyRecords);
 }else if(mode==='park'){
  won.best=score>held.parkBest;if(score>parkBest){parkBest=score;write('endless-slope.park',parkBest)}
  if(ended||score>0){held.journal??=parkJournal;const session=recordParkSession(held.journal,run);won.learned=session.newGoals;parkJournal=session.journal;write('endless-slope.park-journal',parkJournal)}
 }
 if(mode!=='zen'){const settled=settleGoals(held.goals,run);won.completed=settled.completed;won.promoted=settled.promoted;goals=loadGoals({done:[...goals.done,...settled.book.done]});write('endless-slope.goals',goals)}
 return won;
}
addEventListener('pagehide',()=>{if(run&&['playing','paused'].includes(state))bank()});
function finish(){
 if(!['playing','paused'].includes(state))return;
 // The readouts are brought up to date first, with the goals as this run leaves them: a finished set makes
 // way for the next as soon as the run is settled.
 readouts();
 const distance=Math.round(run.distance),score=Math.round(run.score),park=mode==='park',medal=park?medalFor(run.score):null,list=goalList(),won=bank(true),isRecord=won.best;
 let note='';
 if(mode==='endless')note=!held.record?'That is the distance to beat.':isRecord?format(distance-held.record)+' m further than ever before.':format(held.record-distance)+' m short of your best, '+format(held.record)+' m.';
 else if(mode==='daily')note=isRecord?'Your best on this mountain. A new one opens at midnight UTC.':'Your best today is '+format(held.daily?.distance||0)+' m.';
 else if(park){
  const next=[...MEDALS].reverse().find(([,need])=>run.score<need);
  note=(medal?medal[0].toUpperCase()+medal.slice(1)+' medal. ':'')+(next?format(next[1]-score)+' more for '+next[0]+'.':'There is nothing higher.');
 }else note='You rode as far as '+REGIONS[biome(run.z)]+'.';
 if(won.promoted)note+=' All three goals done: a new set is waiting.';
 parkUI.report(run,parkJournal,won.learned);
 showGoals('result-goals',mode==='zen'||park&&!won.completed.length?[]:list,won.completed.map(g=>g.id),held.goals);
 for(const [id,[plain,parked]] of Object.entries(RESULT_LABELS))$('result-'+id).previousElementSibling.textContent=park?parked:plain;
 $('result-mode').textContent=mode==='daily'?'Daily, '+new Date(dailyDay+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):TRAILS[mode];
 $('record-label').textContent=isRecord?'New best':'';$('result-note').textContent=note;
 const trick=!park&&run.bestTrick>0?run.bestTrickName:'';$('result-trick').hidden=!trick;$('result-trick').lastElementChild.textContent=trick?'Best trick: '+trick+', '+format(run.bestTrick)+' points.':'';
 $('result-medal').toggleAttribute('hidden',!medal);if(medal)$('result-medal').dataset.medal=medal;
 $('result-distance').textContent=park?format(score):format(distance)+' m';$('result-score').textContent=park?(run.bestTrick?format(run.bestTrick):'—'):format(score);
 $('result-time').textContent=clock(run.time);$('result-speed').textContent=format((run.topSpeed??run.speed)*3.6)+' km/h';
 $('result-markers').textContent=String(park?run.tricks:markerCount);$('result-crashes').textContent=String(park?run.bails:run.crashes);
 $('retry-note').textContent=park?'Same course':mode==='daily'?'Same mountain':'';$('share-status').textContent='';
 audio.ui(medal?'medal':isRecord?'best':'results',{delay:run.crashed?.65:park?.5:.12});
 if(trail.best)trail.marks.push(trail.best);
 const before=mode==='endless'?held.record:mode==='daily'?held.daily?.distance||0:0;
 drawTrail($('result-map'),trail,{prefs,best:before>=BEST_LEAST?before:0,rider:'./assets/ui/'+(prefs.rider==='female'?'mira':'finn')+'.webp',...(park?{down:clamp(run.z/PARK.finish,.18,1)}:{down:reach(run.distance)})});
 show('results',true);el.results.scrollTop=0;audio.update(run,false)
}
function openSettings(){if(state==='loading'||state==='settings')return;previousState=state;settingsReturnFocus=document.activeElement;show('settings',true);audio.update(run,false)}
function closeSettings(){const next=previousState==='playing'?'paused':previousState;show(next,true);const panel=next==='home'?el.home:el.paused;if(settingsReturnFocus instanceof HTMLElement&&(next==='home'||panel.contains(settingsReturnFocus)))settingsReturnFocus.focus({preventScroll:true})}
function openHelp(){if(!['home','playing','paused'].includes(state))return;helpReturn=state==='playing'?'paused':state;helpReturnFocus=document.activeElement;show('help',true);audio.update(run,false)}
function closeHelp(){show(helpReturn,true);const panel=helpReturn==='home'?el.home:el.paused;if(helpReturnFocus instanceof HTMLElement&&panel.contains(helpReturnFocus)&&helpReturnFocus.offsetParent!==null)helpReturnFocus.focus({preventScroll:true})}
// Stepping inside: the run is held exactly where it is, and the room takes its
// light from the weather outside.
function heart(at='cat'){
 const room=state==='lodge'&&visit?visit:base;
 room.hearts.push({time:room.time,at,seed:Math.random()});
 if(room.hearts.length>14)room.hearts.shift();
}
function lodgeLabels(){
 $('lodge-gear').querySelector('strong').textContent=gear==='ski'?'Take board':'Take skis';
 $('lodge-gear').querySelector('use').setAttribute('href',gear==='ski'?'#i-board':'#i-ski');
}
function roomHere(){
 return state==='lodge'?visit:state==='home'?base:null;
}
const walkingPointers=new Map();
let stickX=0,stickZ=0,wasInteracting=false;
function stopWalkInput(){
 walkingPointers.clear();stickX=stickZ=0;
 $('walk-stick').hidden=true;
}
function walkUI(){
 const room=roomHere(),on=!!room?.walking;
 $('walk-hud').hidden=!on;document.body.classList.toggle('walking',on);
 if(!room)return;
 label('walk-view',room.overhead?'Inside view':'Cutaway');
 label('walk-menu',room===base?'Lodge menu':'Refuge menu');
 el.canvas.setAttribute('aria-label',on?'Walking through the ski lodge':'Inside the ski lodge');
}
function walkMode(room,on){
 if(!room)return;
 clearInput();stopWalkInput();
 room.walking=on;room.overhead=false;
 room.player.route=[];room.player.goal=null;
 room.player.speed=0;
 room.messageUntil=0;$('walk-status').textContent='';
 walkUI();
 if(on)el.canvas.focus({preventScroll:true});
 else $(room===base?'camp-view':'refuge-view').focus({preventScroll:true});
}
function swapAngle(room){
 room.overhead=!room.overhead;
 walkUI();
}
function tell(room,text){
 $('walk-status').textContent=text;room.messageUntil=room.time+2.58;
}
function interact(room,key){
 if(!key)return;
 if(key==='door'){
  if(room===base)walkMode(room,false);else leaveLodge();
  return;
 }
 if(room===base){
  if(key==='gear'){
   selectGear(gear==='ski'?'board':'ski');
   tell(room,gear==='ski'?'Skis ready.':'Board ready.');
  }else{
   if(key==='fire')room.warmed=true;
   if(key==='cocoa')room.cocoa=true;
   audio.ui(key);heart(key);if(key==='cat')heart(key);
   tell(room,({cat:'Purrrr.',fire:'Toasty, right through to your toes.',cocoa:'Cocoa with marshmallows.'})[key]);
  }
 }else{
  if(key==='fire'&&visit.warmed||key==='cocoa'&&visit.cocoa)return;
  $('lodge-'+(key==='fire'?'warm':key)).click();
  tell(room,$('lodge-status').textContent);
 }
}
function walkTo(room,goal){
 if(!goal)return;
 if(!room.walking)walkMode(room,true);
 if(typeof goal==='string'&&nearTarget(room.player)===goal)interact(room,goal);
 else if(!approach(room.player,goal))tell(room,'Choose a clear spot on the floor.');
}
$('camp-view').onclick=()=>walkMode(base,true);
$('refuge-view').onclick=()=>walkMode(visit,true);
$('walk-menu').onclick=()=>walkMode(roomHere(),false);
$('walk-view').onclick=()=>swapAngle(roomHere());
$('walk-action').onclick=()=>{const room=roomHere();interact(room,nearTarget(room.player))};
function touchRoom(e){
 if(e.pointerType==='mouse'&&e.button!==0)return;
 const room=roomHere(),box=el.canvas.getBoundingClientRect();
 const u=(e.clientX-box.left)/box.width,v=(e.clientY-box.top)/box.height;
 const goal=renderer.lodge.hit(u,v);
 const stick=e.pointerType!=='mouse'&&u<.5;
 walkingPointers.set(e.pointerId,{x:e.clientX,y:e.clientY,goal,stick,drag:false,orbit:room.player.orbit,pitch:room.player.pitch});
 el.canvas.setPointerCapture(e.pointerId);
}
el.canvas.addEventListener('pointermove',e=>{
 const room=roomHere(),input=walkingPointers.get(e.pointerId);if(!room||!input)return;
 const dx=e.clientX-input.x,dy=e.clientY-input.y,d=Math.hypot(dx,dy);
 if(!input.drag&&d<6)return;
 if(!room.walking){
  walkMode(room,true);walkingPointers.set(e.pointerId,input);
 }
 input.drag=true;
 if(input.stick){
  const stick=$('walk-stick');stick.hidden=false;
  stick.style.left=input.x/uiZoom+'px';stick.style.top=input.y/uiZoom+'px';
  stickX=dx/Math.max(39,d);stickZ=dy/Math.max(39,d);
  stick.firstElementChild.style.transform='translate('+stickX*32+'px,'+stickZ*32+'px)';
 }else{
  room.player.orbit=input.orbit-dx*.007;
  room.player.pitch=clamp(input.pitch+dy*.004,.075,.752);
 }
});
function releaseWalk(e){
 const input=walkingPointers.get(e.pointerId),room=roomHere();
 if(!input)return;
 walkingPointers.delete(e.pointerId);
 if(input.stick){stickX=stickZ=0;$('walk-stick').hidden=true}
 if(room&&!input.drag&&e.type==='pointerup')walkTo(room,input.goal);
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])el.canvas.addEventListener(event,releaseWalk);
el.canvas.addEventListener('wheel',e=>{
 const room=roomHere();
 if(!room?.walking||room.overhead)return;
 e.preventDefault();room.player.zoom=clamp(room.player.zoom+e.deltaY*.003,1.22,4.91);
},{passive:false});
const walkKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
function roomKey(e){
 const room=roomHere();if(!room||e.altKey||e.ctrlKey||e.metaKey)return false;
 const k=e.code;
 if(walkKeys.has(k)){
  if(!room.walking)walkMode(room,true);
  keys.add(k);
 }else if(k==='KeyQ'){
  if(!e.repeat){if(!room.walking)walkMode(room,true);swapAngle(room)}
 }else if(k==='Escape'&&room.walking){
  if(!e.repeat)walkMode(room,false);
 }else if(k==='KeyE'&&room.walking){
  if(!e.repeat)interact(room,nearTarget(room.player));
 }else return false;
 e.preventDefault();return true;
}
function walkFrame(room,dt){
 const p=room.player,pad=gamepad(),axis=i=>Math.abs(pad?.axes[i]||0)>.19?pad.axes[i]:0;
 const held=(a,b)=>Number(keys.has(a)||keys.has(b));
 const x=held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+stickX+axis(0);
 const z=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')+stickZ+axis(1);
 if(!room.overhead)p.orbit+=axis(2)*dt*2.6;
 const arrived=stepWalker(p,x,z,dt,room.overhead);
 const near=nearTarget(p),action=!!pad?.buttons[0]?.pressed;
 if(arrived||action&&!wasInteracting)interact(room,arrived||near);
 wasInteracting=action;
 if(room!==roomHere()||!room.walking)return;
 const control=$('walk-action');
 control.hidden=!near||room!==base&&(near==='fire'&&room.warmed||near==='cocoa'&&room.cocoa);
 if(!control.hidden){
  const text=near==='door'&&room===base?'Choose a trail':near==='gear'?gear==='ski'?'Take board':'Take skis':targets[near].label;
  label('walk-action',text);
 }
 if(room.time>room.messageUntil&&$('walk-status').textContent)$('walk-status').textContent='';
}
function enterLodge(cabin){
 if(state!=='playing'||!cabin)return;
 const weather=weatherAt(run.z,run.seed,null,prefs),whole=run.mode==='zen'||run.lives>=run.maxLives;
 visit={id:cabin.id,cabin,time:0,player:walker(),walking:true,overhead:false,gear,weather,hearts:[],warmed:false,cocoa:false,pets:0};lodgeNear=null;lodgeDwell=0;
 $('lodge-place').textContent=REGIONS[biome(run.z)];
 $('lodge-warm').querySelector('small').textContent=whole?'Thaw your toes':'One chance back';
 $('lodge-cocoa').querySelector('small').textContent='+60 points';
 $('lodge-warm').disabled=false;$('lodge-cocoa').disabled=false;$('lodge-status').textContent='';lodgeLabels();
 show('lodge');walkMode(visit,true);audio.update(run,false);
 tell(visit,whole?'Come in from the cold.':'Warm up by the fire to win a chance back.');trail.mark('cabin',run);
}
function leaveLodge(){
 if(state!=='lodge'||!visit)return;
 // Back on the porch, pointed downhill at a gentle pace. One visit per cabin.
 const door=doorOf(visit.cabin);rested.add(visit.cabin.id);visit=null;
 run.x=clamp(door.x,-90,90);run.z=door.z+.8;run.heading=0;run.turn=0;run.edge=0;run.speed=7;run.air=0;run.vy=0;run.spin=0;run.grind=null;run.contacts=new Set();run.world.ensure(run.z);
 show('playing');updateHUD();
}
$('lodge-prompt').onclick=()=>{if(lodgeNear)enterLodge(lodgeNear.cabin)};$('lodge-leave').onclick=leaveLodge;
$('lodge-warm').onclick=()=>{
 if(!visit||visit.warmed)return;audio.ui('fire');visit.warmed=true;visit.warmTime=visit.time;$('lodge-warm').disabled=true;
 const mend=run.mode!=='zen'&&run.lives<run.maxLives;if(mend){run.lives++;run.cleanDistance=0;updateHUD()}
 $('lodge-warm').querySelector('small').textContent='Nice and warm';
 $('lodge-status').textContent=mend?'Toasty. One chance back.':'Toasty, right through to your toes.';heart('fire');$('lodge-leave').focus({preventScroll:true});
};
$('lodge-cocoa').onclick=()=>{
 if(!visit||visit.cocoa)return;audio.ui('cocoa');visit.cocoa=true;heart('mug');$('lodge-cocoa').disabled=true;run.score+=60;
 $('lodge-cocoa').querySelector('small').textContent='All gone';
 $('lodge-status').textContent='Cocoa with marshmallows. +60 points.';$('lodge-leave').focus({preventScroll:true});
};
$('lodge-cat').onclick=()=>{if(!visit)return;audio.ui('cat');visit.pets++;heart();heart();$('lodge-status').textContent=['Purrrr.','A slow, sleepy blink.','The cat leans into your hand.','Purrrrrr. You have a friend now.'][Math.min(visit.pets-1,3)]};
$('lodge-gear').onclick=()=>{if(!visit)return;selectGear(gear==='ski'?'board':'ski');lodgeLabels();$('lodge-status').textContent=gear==='ski'?'Skis by the door, ready when you are.':'Snowboard by the door, ready when you are.'};
$('help').onclick=openHelp;$('pause-help').onclick=openHelp;$('close-help').onclick=closeHelp;$('done-help').onclick=closeHelp;
$('share-run').onclick=async()=>{const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('seed',String(run.seed));try{await navigator.clipboard.writeText(url.href);$('share-status').textContent='Link copied. It opens this same mountain.'}catch{$('share-status').textContent='Copy this link: '+url.href}};
const pips=document.querySelectorAll('.resolve-pip');
function updateHUD(){if(!run)return;readouts();callouts()}
function readouts(){
 const w=weatherAt(run.z,run.seed,null,prefs),zen=mode==='zen',park=run.park,missing=run.lives<run.maxLives,recovering=run.recovery>0;
 const metres=format(park?Math.max(0,Math.ceil(PARK.finish-run.z)):run.distance);
 figures($('distance'),metres);$('distance').parentElement.classList.toggle('long',metres.length>7);$('distance').dataset.meters=String(run.distance);
 figures($('speed'),format(run.speed*3.6));put('surface-label',{ice:'Ice',powder:'Powder',packed:'Packed snow'}[surface(run.x,run.z,run.seed)]);
 figures($('score'),compact(run.score));put('combo','×'+(park?String(run.chain):run.combo.toFixed(1)));
 const togo=toBest();
 put('mode-label',TRAILS[mode]);put('region',park?'to the finish':REGIONS[biome(run.z)]);put('ahead',togo>0&&togo<=BEST_CALL?togo+' m to your best':'');put('weather-label',w.label);
 $('resolve-meter').hidden=zen||park;pips.forEach((pip,i)=>{
  // A lantern that is blown out swings on its hook, and one that is lit again flares up.
  const out=i>=run.lives;if(out!==pip.classList.contains('spent')){pip.classList.toggle('spent',out);pip.classList.toggle('swing',out);pip.classList.toggle('kindled',!out)}
  pip.style.setProperty('--back',(i<run.lives?100:i===run.lives?clamp(run.cleanDistance/run.recoveryTarget,0,1)*100:0)+'%')});
 const left=Math.max(0,Math.ceil(run.recoveryTarget-run.cleanDistance));
 put('resolve-count',zen||park?'':run.lives+(run.lives===1?' chance left':' chances left'));$('resolve-next').hidden=zen||park||!missing;put('resolve-left',left+' m');
 $('resolve-progress').parentElement.hidden=!park;$('resolve-progress').style.width=park?clamp(run.z/PARK.finish,0,1)*100+'%':'0%';
 $('recovery-banner').hidden=!recovering||state!=='playing';
 if(recovering){put('recovery-banner',park||run.lastTrickDetail?.quality==='bail'&&run.time-bailedAt<2?(run.lastTrickDetail?.reason==='impact'?'Look for clear snow to land on':'Finish the flip before you land'):zen?'Shake it off':missing?run.lives+(run.lives===1?' chance left':' chances left'):'Back on your feet');$('toast').classList.remove('visible')}
 parkUI.update(run,state);
 Object.assign(el.canvas.dataset,{lives:String(run.lives),recovery:run.recovery.toFixed(3),crashes:String(run.crashes),cleanDistance:run.cleanDistance.toFixed(1)});
}
// What is worth calling out while it happens.
function callouts(){
 const togo=toBest();
 // The last stretch before your best distance is counted down, and passing it is news.
 if(state==='playing'&&bestAhead){
  if(togo<=BEST_CALL&&!bestCalled){bestCalled=true;peek()}
  if(togo<=0){bestAhead=0;news.unshift('New best distance');audio.ui('best');peek()}
 }
 // A goal is called out the moment it is met; it is settled when the run ends.
 if(state==='playing')for(const g of goalList())if(g.done&&!goalsMet.has(g.id)){goalsMet.add(g.id);news.push('Goal done: '+g.text);audio.ui('best');peek()}
}
let bailedAt=-9,regionUntil=0;
// The distance to beat on this run. The first few hundred metres are not worth a fuss.
const BEST_CALL=200,BEST_LEAST=400;
let bestAhead=0,bestCalled=false;
const toBest=()=>bestAhead?Math.ceil(bestAhead-run.distance):0;
function setBest(){const best=mode==='endless'?record:mode==='daily'?dailyRecords[dailyDay]?.distance||0:0;bestAhead=best>=BEST_LEAST?best:0;bestCalled=false}
// One board at a time over the rider. Finished goals wait their turn, and a region's name gives way to them.
const news=[];
function tellNews(){
 if(!news.length||toastUntil||state!=='playing'||run.recovery>0)return;
 $('region-sign').classList.remove('visible');regionUntil=0;toast(news.shift(),2600);
}
// Each new region is announced the way a piste is: its name on a board let down overhead, and the weather under it.
function announceRegion(name){put('region-name',name);$('region-sign').classList.add('visible');regionUntil=performance.now()+3400}
// On a touchscreen the slope is left clear while riding. The figures come back for a moment when
// one of them changes; the buttons come back when the top edge of the screen is touched.
let peekInfo=0,peekAll=0;
function peek(all=false,hold=all?3600:2400){const until=performance.now()+hold;peekInfo=Math.max(peekInfo,until);if(all)peekAll=Math.max(peekAll,until)}
function syncPeek(now){document.body.classList.toggle('peek-info',now<peekInfo);document.body.classList.toggle('peek-all',now<peekAll)}
function toast(text,hold=1450){$('toast').textContent=text;$('toast').classList.add('visible');toastUntil=performance.now()+hold}
// Completed tricks announce once; the visual card shows the unbanked trick
// separately while airborne, so its changing name does not flood screen readers.
// Small rewards rise from the rider, where the eyes already are. The board at the top is for news.
function bonus(points,label=''){
 const e=$('bonus'),still=prefs.reduced||steady.matches;
 e.firstElementChild.textContent=points?'+'+format(points):'';e.lastElementChild.textContent=label;
 for(const a of e.getAnimations())a.cancel();
 e.animate(still?[{opacity:1},{opacity:1,offset:.8},{opacity:0}]:[{opacity:0,transform:'translateY(20px) scale(.7)'},{opacity:1,transform:'translateY(-3px) scale(1.06)',offset:.13},{opacity:1,transform:'none',offset:.22},{opacity:1,transform:'translateY(-6px)',offset:.68},{opacity:0,transform:'translateY(-20px)'}],{duration:1050,easing:'ease-out'});
}
// What the hands feel: a knock for a landing, a longer one for a fall. A phone only knows how long;
// a gamepad knows how hard as well, so it also gets the light ticks a phone would turn into a buzz.
const KNOCKS={pop:[.30,.10,14],trick:[.55,.30,24],flow:[.12,.45,30],stumble:[.85,.45,80],bail:[.85,.45,80],crash:[1,.70,160]},TICKS={snap:[0,.18,24],near:[.05,.32,28],launch:[.25,.10,36],land:[.32,.12,40]};
// And what the boards on their ropes make of it, in degrees a second.
const JOLTS={land:1.6,trick:3,stumble:9,bail:9,crash:12};
let padUsed=-Infinity;
function knock(e){
 if(!prefs.rumble)return;
 const pad=performance.now()-padUsed<4000?gamepad():null,feel=KNOCKS[e]||(pad?TICKS[e]:null);if(!feel)return;
 const [strongMagnitude,weakMagnitude,duration]=feel;
 if(pad)pad.vibrationActuator?.playEffect?.('dual-rumble',{duration:duration*2,strongMagnitude,weakMagnitude}).catch(()=>{});
 else if(coarse)navigator.vibrate?.(duration);
}
function events(ev){for(const e of ev){
 audio.cue(e,run);parkUI.event(e,run);knock(e);dress.knock(JOLTS[e]||0);
 if(['stumble','recovered','bail','finish','crash','trick','pop','flow'].includes(e))peek();
 if(e==='collect'){markerCount++;bonus(run.lastFlag??125,run.line>1?run.line+' in a row':'')}
 else if(e==='trick'){$('toast').classList.remove('visible');if(run.lastTrick>0&&run.lastTrick>=run.bestTrick)trail.best=['trick',run.distance]}
 else if(e==='pop')bonus(0,run.takeoffQuality==='perfect'?'Perfect pop':'Pop');
 else if(e==='near')bonus(run.lastNear??45,'Close');
 else if(e==='flow')bonus(0,'Full flow');
 else if(e==='recovered')toast('One chance back',2200);
 else if(e==='bail'||e==='stumble'||e==='crash'){if(e==='bail')bailedAt=run.time;else trail.mark('stumble',run);toastUntil=0;updateHUD()}
}}
function openPhoto(){
 if(!['playing','paused','home'].includes(state))return;
 photoReturn=state==='home'?'home':'paused';photoReturnFocus=document.activeElement;photoOpts=freshPhoto();renderer.photo=photoOpts;renderer.atmosphere=null;photoDirty=true;
 el.photo.classList.remove('preview');label('photo-preview','Hide panel');$('photo-preview').setAttribute('aria-pressed','false');
 $('photo-location').textContent=REGIONS[biome(run.z)]+', '+format(run.distance)+' m';$('photo-status').textContent=PHOTO_HINT;syncPhotoControls();show('photo',true);audio.update(run,false);
}
const PHOTO_HINT='Drag the picture to frame it';
function syncPhotoControls(){
 const o=photoOpts,ev=o.exposure;$('photo-camera').value=o.camera;$('photo-atmosphere').value=o.atmosphere===null?'auto':String(o.atmosphere);$('photo-time-of-day').value=o.timeOfDay;$('photo-weather').value=o.weather;
 level('photo-zoom',o.zoom,o.zoom.toFixed(2)+'×');level('photo-exposure',ev,(ev>0?'+':ev<0?'−':'')+Math.abs(ev).toFixed(2));level('photo-lens',Math.round(o.lens*100),Math.round(o.lens*100)+'%');$('photo-lens').disabled=!prefs.fx;for(const show of shown)show();
}
function editPhoto(changes){Object.assign(photoOpts,changes);renderer.photo=photoOpts;renderer.atmosphere=photoOpts.atmosphere;syncPhotoControls();photoDirty=true}
function closePhoto(){renderer.photo=null;renderer.atmosphere=null;photoDrag=null;show(photoReturn,true);photoDirty=true;if(photoReturnFocus instanceof HTMLElement&&(photoReturn==='home'?el.home:el.paused).contains(photoReturnFocus))photoReturnFocus.focus({preventScroll:true})}
function savePhoto(){
 if(state!=='photo')return;$('photo-save').disabled=true;$('photo-status').textContent='Developing…';
 try{renderer.render(run,0,false);el.canvas.toBlob(blob=>{
  $('photo-save').disabled=false;if(!blob){$('photo-status').textContent='That one did not come out. Try again.';return}
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='endless-slope-'+run.seed+'-'+Math.round(run.distance)+'m.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  $('photo-status').textContent='Photo saved.';audio.ui('shutter');document.body.dataset.photoCaptured='true';
 },'image/png')}catch(e){$('photo-save').disabled=false;$('photo-status').textContent='That one did not come out. Try again.'}
}
$('pause-photo').onclick=openPhoto;$('photo-exit').onclick=closePhoto;$('photo-save').onclick=savePhoto;
$('photo-preview').onclick=()=>{const hidden=el.photo.classList.toggle('preview');label('photo-preview',hidden?'Show panel':'Hide panel');$('photo-preview').setAttribute('aria-pressed',String(hidden))};
$('photo-camera').onchange=e=>editPhoto({camera:e.target.value});
$('photo-zoom').oninput=e=>editPhoto({zoom:Number(e.target.value)});$('photo-exposure').oninput=e=>editPhoto({exposure:Number(e.target.value)});$('photo-atmosphere').onchange=e=>editPhoto({atmosphere:e.target.value==='auto'?null:Number(e.target.value)});
$('photo-time-of-day').onchange=e=>editPhoto({timeOfDay:e.target.value});$('photo-weather').onchange=e=>editPhoto({weather:e.target.value});$('photo-lens').oninput=e=>editPhoto({lens:clamp(Number(e.target.value)/100,0,1)});
$('photo-reset').onclick=()=>editPhoto(freshPhoto());
const keyActions=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space']);
window.addEventListener('keydown',e=>{
 if(roomKey(e))return;
 // The browser's own shortcuts stay the browser's.
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(keyActions.has(e.code)||e.code==='KeyE')useHands('keys');
 if(e.code==='Tab'&&['paused','settings','results','help','photo','lodge'].includes(state)){const panel=state==='lodge'?(visit.walking?$('walk-hud'):el.lodge):state==='paused'?el.paused:state==='settings'?el.settings:state==='help'?el.help:state==='photo'?el.photo:el.results,focusable=[...panel.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),summary,a[href],[tabindex="0"]')].filter(n=>n.tabIndex>=0&&n.getClientRects().length&&!n.closest('[hidden]'));if(focusable.length){const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){e.preventDefault();first.focus()}}}
 if(e.code==='KeyH'&&!e.repeat&&['home','playing','paused'].includes(state)){e.preventDefault();openHelp();return}
 if(e.code==='KeyP'&&!e.repeat&&['playing','paused','home'].includes(state)){e.preventDefault();openPhoto();return}
 if(e.code==='KeyE'&&!e.repeat&&state==='playing'&&lodgeNear){e.preventDefault();enterLodge(lodgeNear.cabin);return}
 // Held down, it leaves one board and no more.
 if(e.code==='Escape'){if(e.repeat)return;if(state==='lodge'){e.preventDefault();leaveLodge()}else if(state==='photo'){e.preventDefault();closePhoto()}else if(state==='help'){e.preventDefault();closeHelp()}else if(state==='settings'){e.preventDefault();closeSettings()}else if(state==='playing'||state==='paused'){e.preventDefault();pause()}return}
 if(state==='results'&&['Space','Enter'].includes(e.code)){againKey(e);return}
 if(state!=='playing'||!keyActions.has(e.code))return;
 // A button in focus keeps the keys that press it. All the others go on steering.
 if(e.target instanceof Element&&(e.target.closest('input,select,textarea,[contenteditable="true"]')||e.code==='Space'&&e.target.closest('button,a')))return;e.preventDefault();if(e.code==='Space'&&!e.repeat)input.jump=true;keys.add(e.code)
});
// The run can end while a key is still down, so the board waits for a fresh press. From its heading that press
// rides again, once there was time to see the board; on a button it does what the button says.
function againKey(e){
 const button=e.target instanceof Element&&e.target.closest('button,a,summary'),early=e.repeat||!button&&performance.now()-shownAt<600;
 if(early||!button)e.preventDefault();
 if(!early&&!button)start(mode,true);
}
window.addEventListener('keyup',e=>keys.delete(e.code));
// The slope is ringed only when Tab brings the focus to it. In play the rider shows who has the keys.
window.addEventListener('keydown',e=>document.body.classList.toggle('tabbing',e.code==='Tab'),true);
// Instructions speak to the hands that were used last: a finger on the glass, or keys, mouse and pad.
let hands='';
function useHands(kind){if(kind!==hands){hands=kind;document.body.dataset.hands=kind}}
useHands(coarse?'touch':'keys');
addEventListener('pointerdown',e=>useHands(e.pointerType==='mouse'?'keys':'touch'),true);
window.addEventListener('blur',()=>{clearInput();stopWalkInput();if(state==='playing')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause();audio.setHidden(document.hidden)});
window.addEventListener('resize',()=>{photoDirty=true});
el.canvas.addEventListener('pointerdown',e=>{if(state==='home'||state==='lodge'){touchRoom(e);return}if(state==='photo'){photoDrag={id:e.pointerId,x:e.clientX,y:e.clientY,panX:photoOpts.panX,panZ:photoOpts.panZ};el.canvas.setPointerCapture(e.pointerId);return}if(state!=='playing')return;if(e.pointerType==='mouse'&&e.button!==0)return;
 // A touch on the top edge of the screen brings the signs and buttons back; it is not a ride input, not even
 // from a second finger while the first is steering.
 if(e.pointerType!=='mouse'&&!prefs.display&&e.clientY<TOP_EDGE*uiZoom){peek(true);return}
 // A finger on the snow is the whole controller: sideways carves, up tucks, down brakes, a tap jumps.
 // With one thumb already steering, a touch from the other jumps at once.
 const gesture=e.pointerType!=='mouse'&&!prefs.buttons;
 if(gesture&&pointer?.gesture){input.jump=true;return}
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),moved:false,gesture};el.canvas.setPointerCapture(e.pointerId);touch.steer=0;if(gesture)showStick()});
// The little compass under the thumb: it appears where the finger lands and shows what a push or a pull will do.
function showStick(){const s=$('touch-stick'),z=uiZoom;s.style.left=pointer.x/z+'px';s.style.top=pointer.y/z+'px';s.dataset.act=touch.tuck?'tuck':touch.brake?'brake':'';s.hidden=false}
el.canvas.addEventListener('pointermove',e=>{if(state==='photo'&&photoDrag?.id===e.pointerId){const scale=43/(innerHeight*photoOpts.zoom);editPhoto({panX:clamp(photoDrag.panX-(e.clientX-photoDrag.x)*scale,-12,12),panZ:clamp(photoDrag.panZ-(e.clientY-photoDrag.y)*scale,-12,12)});return}if(pointer?.id===e.pointerId){const reach=Math.min(100,innerWidth*.20);let dx=e.clientX-pointer.x;
  if(pointer.gesture){let dy=e.clientY-pointer.y;
   // The anchor trails a thumb that wanders past full lock, so turning back always answers at once.
   if(Math.abs(dx)>reach){pointer.x+=dx-Math.sign(dx)*reach;dx=Math.sign(dx)*reach}
   if(Math.abs(dy)>STICK_REACH){pointer.y+=dy-Math.sign(dy)*STICK_REACH;dy=Math.sign(dy)*STICK_REACH}
   if(Math.hypot(dx,dy)>12)pointer.moved=true;
   touch.tuck=dy<-STICK_PUSH;touch.brake=dy>STICK_PUSH;showStick()}
  touch.steer=clamp(dx/reach,-1,1)}});
const TOP_EDGE=64,STICK_PUSH=30,STICK_REACH=64,TAP_MS=260;
function stopPointer(e){if(photoDrag?.id===e.pointerId)photoDrag=null;if(pointer?.id===e.pointerId){if(pointer.gesture){if(e.type==='pointerup'&&!pointer.moved&&performance.now()-pointer.t<TAP_MS&&state==='playing')input.jump=true;touch.brake=false;touch.tuck=false;$('touch-stick').hidden=true}pointer=null;touch.steer=0}}el.canvas.addEventListener('pointerup',stopPointer);el.canvas.addEventListener('pointercancel',stopPointer);el.canvas.addEventListener('lostpointercapture',stopPointer);
for(const b of document.querySelectorAll('[data-touch]')){const action=b.dataset.touch;
 const updateHeld=()=>{const held=touchKeyboard.has(action)||[...touchPointers.values()].includes(action);b.classList.toggle('held',held);if(action!=='jump')touch[action]=held};
 b.addEventListener('pointerdown',e=>{e.preventDefault();if(state!=='playing'||(e.pointerType==='mouse'&&e.button!==0))return;b.setPointerCapture(e.pointerId);touchPointers.set(e.pointerId,action);b.classList.add('held');if(action==='jump')input.jump=true;else touch[action]=true});
 const up=e=>{touchPointers.delete(e.pointerId);updateHeld()};
 b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
 b.addEventListener('keydown',e=>{if(state!=='playing'||!['Space','Enter'].includes(e.code))return;e.preventDefault();if(e.repeat)return;touchKeyboard.add(action);if(action==='jump')input.jump=true;updateHeld()});
 b.addEventListener('keyup',e=>{if(!['Space','Enter'].includes(e.code))return;e.preventDefault();touchKeyboard.delete(action);updateHeld()});
 b.addEventListener('blur',()=>{touchKeyboard.delete(action);updateHeld()});
 b.addEventListener('click',e=>{if(state==='playing'&&e.detail===0&&action==='jump')input.jump=true});
}
function gamepad(){try{return [...navigator.getGamepads()].find(x=>x?.connected)}catch{return null}}
// Away from the snow the bottom button does what the biggest board says.
let padDown=false;
function padPress(){
 const down=!!gamepad()?.buttons[0]?.pressed,fresh=down&&!padDown&&performance.now()-shownAt>600;padDown=down;if(!fresh)return;
 if(state==='home'&&!base.walking)start('endless');else if(state==='paused')pause();else if(state==='results')start(mode,true);
}
function controls(){const left=keys.has('KeyA')||keys.has('ArrowLeft'),right=keys.has('KeyD')||keys.has('ArrowRight');let steer=Number(right)-Number(left),brake=keys.has('KeyS')||keys.has('ArrowDown')||touch.brake,tuck=keys.has('KeyW')||keys.has('ArrowUp')||touch.tuck;
 const p=gamepad();if(p){let axis=p.axes[0]||0;if(Math.abs(axis)>.12)steer=axis;if(Math.abs(axis)>.12||p.buttons.some(b=>b.pressed))padUsed=performance.now();brake||=!!p.buttons[6]?.pressed;tuck||=!!p.buttons[7]?.pressed;const j=!!p.buttons[0]?.pressed;if(j&&!padJump)input.jump=true;padJump=j}else padJump=false;
 if(touch.left||touch.right)steer=Number(touch.right)-Number(touch.left);
 return {steer:Math.abs(touch.steer)>.03?touch.steer:steer,brake,tuck,jump:input.jump}
}
for(const b of riderButtons)b.addEventListener('click',()=>selectRider(b.dataset.rider));
for(const b of document.querySelectorAll('[data-gear]'))b.addEventListener('click',()=>selectGear(b.dataset.gear));
$('start').onclick=()=>start('endless');$('zen').onclick=()=>start('zen');$('park').onclick=()=>start('park');$('daily').onclick=()=>start('daily');$('end-run').onclick=finish;$('pause').onclick=pause;$('resume').onclick=pause;$('restart').onclick=()=>start(mode,true);$('retry').onclick=()=>start(mode,true);$('quit').onclick=toHome;$('result-home').onclick=toHome;$('settings').onclick=openSettings;$('pause-settings').onclick=openSettings;$('close-settings').onclick=closeSettings;$('done-settings').onclick=closeSettings;
$('sound').onclick=$('pause-sound').onclick=()=>{prefs.audio=!prefs.audio;applyPrefs();if(prefs.audio)audio.unlock()};
// Browsers start sound only after a gesture; the first one at base camp starts the score.
const firstGesture=()=>{if(state==='loading')return;removeEventListener('pointerdown',firstGesture,true);removeEventListener('keydown',firstGesture,true);audio.unlock()};
addEventListener('pointerdown',firstGesture,true);addEventListener('keydown',firstGesture,true);
const startsDescent=new Set(['start','zen','park','daily','retry','restart']);
document.addEventListener('click',e=>{const b=e.target instanceof Element&&e.target.closest('button');if(b&&!b.dataset.touch&&!startsDescent.has(b.id))audio.ui('click');
 // After a click the keys belong to the ride again. A button reached by keyboard keeps its focus.
 if(b&&e.detail>0&&state==='playing')el.canvas.focus({preventScroll:true})});
for(const [id,key] of [['music-volume','musicVolume'],['sfx-volume','sfxVolume']])$(id).oninput=e=>{prefs[key]=clamp(Number(e.target.value)/100,0,1);applyPrefs()};
for(const id of ['camera','picture'])$(id).onchange=e=>{prefs[id]=e.target.value;applyPrefs()};
$('quality').onchange=e=>{prefs.quality=e.target.value;applyPrefs()};for(const id of ['fx','audio','reduced','buttons','display','rumble'])$(id).onchange=e=>{prefs[id]=e.target.checked;if(id==='reduced')motionChosen=true;applyPrefs();if(id==='audio'&&prefs.audio)audio.unlock()};
steady.addEventListener?.('change',()=>{if(!motionChosen){prefs.reduced=steady.matches;applyPrefs()}});
$('time-of-day').onchange=e=>{prefs.timeOfDay=e.target.value;applyPrefs()};$('weather').onchange=e=>{prefs.weather=e.target.value;applyPrefs()};$('lens').oninput=e=>{prefs.lens=clamp(Number(e.target.value)/100,0,1);applyPrefs()};
// The interface is laid out for a 1280 by 720 window and grows with a larger one, so it keeps
// its place beside the riders in the lodge. It never shrinks: small screens have their own layout.
let fitted='',uiZoom=1;
function fitInterface(){
 const width=el.canvas.clientWidth,height=el.canvas.clientHeight,key=width+','+height;
 if(key===fitted||!width||!height)return;fitted=key;
 uiZoom=Math.round(clamp(Math.min(width/1280,height/720),1,2.5)*1000)/1000;document.documentElement.style.setProperty('--zoom',String(uiZoom));
}
// The light on the signs: the fire's indoors and at the start, the hour's on the mountain.
function light(now,atOnce=false){
 const inside=!run||state==='loading'||state==='lodge'||indoors(),photo=state==='photo';
 dress.wear(inside?null:{z:run.z,prefs:photo&&photoOpts.timeOfDay!=='inherit'?{timeOfDay:photoOpts.timeOfDay}:prefs,mood:photo?photoOpts.atmosphere:null},now,atOnce||photo);
}
function fail(err){if(shownError)return;shownError=true;audio.update(run,false);console.error(err);show('loading');el.loading.classList.add('error');el.loading.querySelector('h1').textContent='The picture stopped.';$('load-message').textContent='The graphics card let go of the game. Low graphics usually brings it back. If not, try a current browser with hardware acceleration turned on.';$('reload-game').querySelector('strong').textContent='Try low graphics';$('reload-game').hidden=false;document.body.dataset.ready='error'}
$('reload-game').onclick=()=>{prefs.quality='low';prefs.fx=false;keepPrefs();location.reload()};
el.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('Graphics context lost; refresh to restart.'))});
function frame(now){if(shownError)return;try{
 const dt=lastTime?Math.min(.10,(now-lastTime)/1000):0;lastTime=now;const pressed=!!gamepad()?.buttons[9]?.pressed;if(pressed&&!padPause&&['playing','paused'].includes(state))pause();padPause=pressed;padPress();
 const north=!!gamepad()?.buttons[3]?.pressed;if(north&&!padLodge){if(state==='lodge')leaveLodge();else if(state==='playing'&&lodgeNear)enterLodge(lodgeNear.cabin)}padLodge=north;const active=state==='playing',ev=[];
 if(active){acc=Math.min(acc+dt,.20);const c=controls();lastControls=c;let first=true;
 while(acc>=STEP){run.tick(STEP,{...c,jump:first&&c.jump});if(first&&state==='playing')input.jump=false;first=false;ev.push(...run.drain());acc-=STEP;if(run.crashed||run.finished)break}
 if(state==='playing')events(ev);if((run.crashed||run.finished)&&state==='playing'){renderer.render(run,dt,true,ev);finish();requestAnimationFrame(frame);return}
 }else acc=0;
 const room=state==='lodge'?visit:indoors()?base:null;
 if(room){
  room.time+=dt;
  if(room.walking&&room===roomHere())walkFrame(room,dt);
  if(state!=='playing')renderer.renderRoom(room,dt);
  lastIdleRender=now;
 }
 else if(active||photoDirty||(state!=='photo'&&now-lastIdleRender>150)){renderer.render(run,active?dt:0,active,ev);lastIdleRender=now;photoDirty=false}
 if(state==='home'||state==='playing'){hudClock+=dt;if(hudClock>.075){if(state==='home'&&shownDay!==dailyKey())updateHome();if(state==='playing'){const b=biome(run.z);updateHUD();tellNews();if(b!==lastRegion&&!run.park&&!toastUntil){announceRegion(REGIONS[b]);if(lastRegion>=0){audio.ui('region');peek()}lastRegion=b}el.hud.classList.toggle('settled',run.time>12)}hudClock=0;const stats=stream.snapshot();document.body.dataset.worker=String(stats.worker);document.body.dataset.streamReady=String(stats.ready);document.body.dataset.streamHits=String(stats.hits)}}
 if(state==='playing'){
  // A cabin within reach offers its door; gliding gently onto the porch walks in.
  const found=nearestCabin(run.world,run.x,run.z),open=found&&!rested.has(found.cabin.id)&&!run.crashed&&mode!=='park'?found:null;
  lodgeNear=open;$('lodge-prompt').hidden=!open;lodgeDwell=open&&invited(open,run.speed)?lodgeDwell+dt:0;
  if(lodgeDwell>.3)enterLodge(open.cabin);
 }
 if(state==='playing'){trail.sample(run);$('play-hint').hidden=run.time>8||toastUntil>now||run.recovery>0||!!lodgeNear;mark();if(run.recovery>0)$('toast').classList.remove('visible')}
 if(toastUntil&&now>toastUntil){$('toast').classList.remove('visible');toastUntil=0}
 if(regionUntil&&(now>regionUntil||run.recovery>0||!$('trick-card').hidden)){$('region-sign').classList.remove('visible');regionUntil=0}
 fitInterface();syncPeek(now);light(now);
 if(state==='playing')dress.sway(dt,run.air>0||run.recovery>0?0:run.edge*Math.min(1,run.speed/20)*1.7,prefs.reduced||steady.matches);
 audio.update(run,state==='playing',{
  weather:renderer.currentWeather,lifts:renderer.lifts,region:biome(run.z),
  walker:room?.walking&&room===roomHere()?room.player:null,
  hearth:room ? clamp(1.27-.142*Math.hypot(room.player.x,room.player.z+3.91),.19,1) : 0,surface:run.tracks.at(-1)?.surface,brake:state==='playing'&&lastControls.brake});requestAnimationFrame(frame)
 }catch(e){fail(e)}}
async function boot(){try{renderer=new Renderer(el.canvas,prefs);if(sharedSeed)seed=sharedSeed;await Promise.all([stream.prime(seed),renderer.prepareLodge()]);
 run=new Run(seed,gear,'zen',stream);fitInterface();applyPrefs();selectRider(prefs.rider);selectGear(gear);
 renderer.renderRoom(base);document.body.dataset.ready='true';updateHome();show('home');requestAnimationFrame(frame)}catch(e){fail(e)}}
requestAnimationFrame(boot);

if('serviceWorker' in navigator&&isSecureContext){
 // A new release installs in the background and then waits for every copy of the game to close.
 // An installed app can stay open for days, so base camp offers the waiting build instead.
 const sw=navigator.serviceWorker;let pending=null,reloading=false;
 const offer=worker=>{if(!worker||!sw.controller)return;pending=worker;$('update').hidden=false};
 const watch=reg=>{offer(reg.waiting);reg.addEventListener('updatefound',()=>{const next=reg.installing;next?.addEventListener('statechange',()=>{if(next.state==='installed')offer(next)})});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{})})};
 $('update').onclick=()=>{if(!pending)return;reloading=true;$('update').disabled=true;pending.postMessage('activate')};
 sw.addEventListener('controllerchange',()=>{if(reloading)location.reload()});
 const register=()=>sw.register('./sw.js').then(watch).catch(()=>{});
 // The recoverable bootstrap imports this module asynchronously. It can arrive
 // after window.load, so registration must handle an already loaded document.
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
}

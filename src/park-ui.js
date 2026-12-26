import {PARK,CHAIN_WINDOW,parkChapter} from './park.js';
import {nextMedal,parkGoals,goalProgress,PARK_GOALS,parkAdvice} from './park-progress.js';

const number=n=>Math.round(n||0).toLocaleString('en-US');
const title=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):'';
// A long name breaks between its tricks, not inside one, and the dot stays with the trick before it.
const whole=name=>name.split(' · ').map(part=>part.length<15?part.replaceAll(' ','\u00a0'):part).join('\u00a0· ');
const GRADES={stomped:'Stomped it',clean:'Clean landing',sketchy:'Sketchy landing'};
// Text changes only when its value changes. In particular, the rapidly changing
// airborne preview is not a live region; only the completed landing is announced.
export class ParkUI{
 constructor(find){this.$=find;this.reset()}
 reset(){this.until=0;this.result=null}
 text(id,value){const e=this.$(id),text=String(value);if(e.textContent!==text)e.textContent=text}
 event(event,run){
  if(event==='trick'&&run.lastTrickDetail){
   const d=run.lastTrickDetail,notes=[];
   if(d.takeoff==='perfect')notes.push('Perfect pop');
   if(d.switch)notes.push('Riding switch');
   if(d.repeat)notes.push('Seen before, so it pays less');else if(d.variety>1)notes.push('Something new pays extra');
   this.result={name:run.lastTrickName||d.name,points:'+'+number(run.lastTrick),detail:notes.join('. '),quality:d.quality||'clean',phase:GRADES[d.quality]||'Landed'};
   this.until=run.time+1.8;
   this.text('trick-announcer',[this.result.name,this.result.phase,number(run.lastTrick)+' points'].join('. '));
  }else if(event==='railslip'){
   this.result={name:'Lost the balance',points:'',detail:'Small turns keep you centred.',quality:'bail',phase:'Off the log'};
   this.until=run.time+2.2;this.text('trick-announcer',this.result.name+'. '+this.result.detail);
  }
 }
 update(run,state){
  const park=!!run.park,playing=state==='playing',ski=run.gear==='ski',guide=this.$('park-guide');
  if(park){
   const chapter=parkChapter(run.z),next=run.featureHint,medal=nextMedal(run.score);
   this.text('park-chapter',chapter.name);
   this.text('park-feature',next?next.name:'Finish arch');
   this.text('park-feature-distance',number(Math.max(0,next?next.distance:PARK.finish-run.z))+' m');
   guide.classList.toggle('feature-near',!!next&&next.distance<45);
   this.text('park-feature-hint',next?.type==='rail'?'Line up with the log':next?.type==='kicker'?'Jump at the lip':'Bring it home');
   this.text('park-medal',medal.remaining?number(medal.remaining)+' to '+medal.name:'Gold');
   this.$('park-medal-progress').style.width=medal.progress*100+'%';
  }
  // One multiplier at a time: the chain on the tricks course, flow everywhere else.
  const flow=Math.max(0,Math.min(1,park?(run.chainTime||0)/CHAIN_WINDOW:run.flow||0)),panel=this.$('score-panel');
  this.$('chain-fill').style.width=flow*100+'%';panel.classList.toggle('full',park?run.chain>=3:flow>=.98);
  this.text('chain-caption',park?run.chain>1?'Land another':'Chain':flow>=.98?'Full flow':run.line>1?run.line+' flags in a row':'Flow');
  const preview=run.trickPreview,air=!!preview&&(run.air>0||!!run.grind),landed=!!this.result&&run.time<this.until,card=this.$('trick-card');
  // A plain hop is not a trick: the card waits until there is something to name. A flip counts from
  // the start, though it is worth nothing until it has come all the way round.
  const building=air&&(park||!!run.grind||preview.points>=60||preview.landing==='bail');
  card.hidden=!playing||!(building||landed&&!air)||run.recovery>0;
  // The guide and the card share one place, so they never stack up over the rider.
  guide.hidden=!park||!card.hidden||run.recovery>0;
  if(card.hidden)return;
  card.dataset.quality=air?'building':this.result.quality;
  this.text('trick-phase',air?run.grind?'On the log':'In the air':this.result.phase);
  const name=whole(air?preview.name:this.result.name);this.text('trick-name',name);card.toggleAttribute('data-long',name.length>22);
  this.text('trick-points',air?preview.points?number(preview.points)+' pending':'':this.result.points);
  this.text('trick-detail',!air?this.result.detail:run.grind?Math.abs(run.railBalance)>.65?'Ease back to the middle':run.railStyle?'Hold it there':ski?'Tuck to turn the skis across':'Tuck to turn the board across':preview.landing==='bail'?'Finish the flip':run.grabActive?'Let go before you land':'Straighten up to land clean');
  const balance=this.$('rail-balance');balance.hidden=!air||!run.grind;
  if(!balance.hidden){const value=Math.max(-1,Math.min(1,run.railBalance||0));balance.setAttribute('aria-valuenow',String(Math.round(value*100)));this.$('rail-balance-mark').style.left=(value+1)*50+'%';balance.dataset.danger=String(Math.abs(value)>.65)}
 }
 report(run,journal,newGoals=[]){
  const panel=this.$('park-report');panel.hidden=!run.park;
  if(!run.park)return;
  const stats=run.parkStats||{},goals=parkGoals(run);
  this.text('park-report-name',run.bestTrickName||'No trick landed yet');
  this.text('park-report-chain','×'+(run.bestChain||1));
  this.text('park-report-landings',number((stats.stomped||0)+(stats.clean||0)));
  this.text('park-report-variety',number(stats.unique));
  this.text('park-report-advice',parkAdvice(run));
  this.text('park-report-goals',journal.goals.length+' of '+PARK_GOALS.length+' skills learned'+(newGoals.length?', '+newGoals.length+' new':''));
  this.text('park-report-records','Board best '+(journal.bestByGear?.board?number(journal.bestByGear.board):'—')+', ski best '+(journal.bestByGear?.ski?number(journal.bestByGear.ski):'—'));
  this.$('park-goals').replaceChildren(...goals.map(goal=>{
   const li=document.createElement('li'),earned=journal.goals.includes(goal.id);li.className=earned?'earned':'';
   const name=document.createElement('strong');name.textContent=goal.name;
   const detail=document.createElement('span');detail.textContent=goal.done?'This run':earned?'Learned':goalProgress(goal);
   const hint=document.createElement('small');hint.textContent=goal.hint;
   li.append(name,detail,hint);return li;
  }));
  this.$('park-report-details').open=false;
 }
}

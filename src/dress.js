// What the interface is dressed in. Its wood, rope, felt and paper are baked in plain white light, and this
// module puts them in the light they hang in: the fire's in the lodge, and the hour's out on the mountain.
import {hourAt,hourOf,css,blend} from './hours.js';

// By the fire pale things turn to honey and dark timber goes red: a white pillow in the lodge is #ccaa86, a lit
// stone #bf8048, a log #632108. One factor a channel cannot do both, so each has a curve as well.
const FIRE={tint:[.881,.77,.714],curve:[.8,1,1.25],paint:[255,233,196],fall:[23,2,0],lift:1};
// Wood takes the colour of the lit snow, paint the same light a good deal paler, and the shade is the hour's
// deepest. Pine and paper are lifted a little at night, so that dark letters on them can still be read.
const outside=hour=>({tint:hour.light.map(v=>v/255*1.06),curve:[1,1,1],paint:blend(hour.light,[255,255,255],.45),fall:hour.deep,lift:1+.4*hour.night});
const apart=(a,b)=>Math.max(...a.tint.map((v,i)=>(Math.abs(v-b.tint[i])+Math.abs(a.curve[i]-b.curve[i]))*255),...a.fall.map((v,i)=>Math.abs(v-b.fall[i])));

export class Dress{
 constructor(){
  this.lights=['a','b'].map(name=>[...document.querySelectorAll('#hour-'+name+' feComponentTransfer>*')]);
  this.turn=0;this.worn=FIRE;this.next=0;
  this.hung=[...document.querySelectorAll('.distance-panel,.score-panel')].map((board,i)=>({board,lean:0,speed:0,pull:27+i*8,shown:0}));
  for(const {board} of this.hung)board.addEventListener('animationend',e=>{if(e.animationName==='shed')board.classList.remove('bare')});
 }
 // `place` is null by the fire, or {z, prefs, mood} on the mountain. The light only changes at the end of a
 // region, so this looks four times a second and touches the page when there is something to see.
 wear(place,now,atOnce=false){
  if(!atOnce&&now<this.next)return;
  this.next=now+240;
  const look=place?outside(hourAt(place.z,place.prefs,place.mood)):FIRE,change=apart(look,this.worn);
  if(change<(atOnce?.01:1.6))return;
  // Two filters take turns: a browser that keeps the picture of a filtered board then knows to draw it again.
  this.worn=look;this.turn^=1;
  const style=document.documentElement.style;
  this.lights[this.turn].forEach((channel,i)=>{channel.setAttribute('amplitude',look.tint[i].toFixed(3));channel.setAttribute('exponent',look.curve[i])});
  style.setProperty('--hour','url(#hour-'+'ab'[this.turn]+')');style.setProperty('--lift',look.lift.toFixed(3));
  style.setProperty('--paint',css(look.paint));style.setProperty('--fall',look.fall.map(Math.round).join(' '));
 }
 // The boards over the ride hang on ropes, so they swing out in a turn, each in its own time.
 sway(dt,push,still=false){
  for(const h of this.hung){
   if(still)h.lean=h.speed=0;
   else for(let left=Math.min(dt,.1);left>0;left-=1/60){const step=Math.min(left,1/60);h.speed+=((push-h.lean)*h.pull-h.speed*2.3)*step;h.lean+=h.speed*step}
   if(Math.abs(h.lean-h.shown)>.015||(still&&h.shown)){h.shown=h.lean;h.board.style.transform='rotate('+h.lean.toFixed(3)+'deg)'}
  }
 }
 // A hard landing or a fall knocks them. A bad fall brings the snow down off them too; it settles again.
 knock(force){for(const h of this.hung){h.speed+=force*(h.speed<0?-1:1);if(force>8)h.board.classList.add('bare')}}
 // For a new run they hang still, with fresh snow on them.
 rest(){for(const h of this.hung){h.lean=h.speed=0;h.board.classList.remove('bare')}}
}

// Painted figures are not all of one width. A running number stands in boxes that are, so it does not shiver.
export function figures(e,text){
 if(e.textContent===text&&e.children.length===text.length)return;
 while(e.childNodes.length>e.children.length)e.lastChild.remove();
 while(e.children.length>text.length)e.lastElementChild.remove();
 while(e.children.length<text.length)e.append(document.createElement('b'));
 for(let i=0;i<text.length;i++){const box=e.children[i];if(box.textContent!==text[i]){box.textContent=text[i];box.className=text[i]>='0'&&text[i]<='9'?'':'thin'}}
}

const SVG='http://www.w3.org/2000/svg';
function icon(name,style=''){
 const svg=document.createElementNS(SVG,'svg'),use=document.createElementNS(SVG,'use');
 use.setAttribute('href','#'+name);svg.append(use);if(style){svg.setAttribute('class',name);svg.setAttribute('style',style)}
 return svg;
}
// A list of a few choices, laid out so all of them can be seen: hours and moods as small views of the
// mountain, weathers by their sign, the rest as words. The list itself stays for the keyboard and for screen
// readers, and it alone holds the value. The function returned shows what it holds now.
export function choices(row){
 const list=row.querySelector('select'),words=document.createElement('div'),views=row.classList.contains('views'),named=row.classList.contains('named')?document.createElement('span'):null;
 words.className='words';words.setAttribute('aria-hidden','true');
 for(const option of list.options){
  const button=document.createElement('button');button.type='button';button.tabIndex=-1;button.title=option.text;button.dataset.value=option.value;
  if(views||option.dataset.icon){
   const round=document.createElement('span'),hour=views?hourOf(option.value):null;round.className='round';
   round.append(hour?icon('view',['high','low','shade','light','deep'].map(role=>'--'+role+':'+css(hour[role])).join(';')):icon(option.dataset.icon||(option.value==='inherit'?'i-camera':'i-flow')));button.append(round);
  }
  if(!named)button.append(option.dataset.short||option.text);
  words.append(button);
 }
 // A click on a word must not take the focus: it belongs to the list.
 words.addEventListener('mousedown',e=>e.preventDefault());
 words.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button||list.value===button.dataset.value)return;
  list.value=button.dataset.value;list.dispatchEvent(new Event('change',{bubbles:true}));
 });
 if(named){named.className='picked';named.setAttribute('aria-hidden','true');row.append(named)}
 row.append(words);
 const show=()=>{
  for(const button of words.children)button.classList.toggle('chosen',button.dataset.value===list.value);
  if(named&&named.textContent!==list.selectedOptions[0]?.text)named.textContent=list.selectedOptions[0]?.text||'';
 };
 list.addEventListener('change',show);show();
 return show;
}

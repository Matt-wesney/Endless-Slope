import {weatherAt} from './weather.js';

// The mountain's own colours, hour by hour, sampled from pictures of the game: snow in the light, snow
// in the shade, the deepest shade under the firs, and the sky from its top down to the ridge. The signs,
// the lettering and the picture of a finished run all take their colours from here, so they turn rose at
// dusk and blue under the moon together with the snow. The order is that of the moods in weather.js.
const HOURS=[
 {light:'#fdf8ef',shade:'#6c86a8',deep:'#33475e',sky:['#80a2d0','#eadccd']}, // Golden morning
 {light:'#f2f1f1',shade:'#6f8db8',deep:'#36506f',sky:['#6297db','#d1ddec']}, // Clear alpine light
 {light:'#dcf4fd',shade:'#79aad7',deep:'#3f6684',sky:['#72a8d7','#c5e5f5']}, // Glacial blue
 {light:'#cbdef1',shade:'#899cb1',deep:'#4a5868',sky:['#a5b8ce','#d0e0ee']}, // Highland flurries
 {light:'#fdeee0',shade:'#7b8db3',deep:'#41536a',sky:['#8895b8','#f1cdb6']}, // Amber timberline
 {light:'#f6c7c0',shade:'#4f6090',deep:'#2e3654',sky:['#6c6492','#e1a4a3']}, // Dusk in the pines
 {light:'#86a0d0',shade:'#3a5881',deep:'#1b2b47',sky:['#233967','#6596ab']}, // Moonlit meadows
 {light:'#86aebf',shade:'#28556c',deep:'#152d3b',sky:['#1d3c53','#5dbfa7']}, // Aurora basin
 {light:'#efd0c9',shade:'#7c8fb9',deep:'#474b63',sky:['#737a9e','#e0bcc8']}, // Rose dawn
 {light:'#fbf2e9',shade:'#768cb4',deep:'#434e63',sky:['#829cc6','#f3dbc2']}  // First light
].map(h=>({light:rgb(h.light),shade:rgb(h.shade),deep:rgb(h.deep),high:rgb(h.sky[0]),low:rgb(h.sky[1])}));
// An hour the player has chosen for the whole ride.
const CHOSEN={day:HOURS[1],golden:HOURS[4],blue:HOURS[5],night:HOURS[6]};
const ROLES=['light','shade','deep','high','low'],REGION=650,DUSK=5;
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
export const css=c=>'rgb('+c.map(Math.round).join(' ')+')';
export const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// The colours `z` metres down, blended over the end of each region exactly as the light itself is.
export function hourAt(z,prefs={}){
 const chosen=CHOSEN[prefs.timeOfDay],f=Math.max(z,0)/REGION,i=Math.floor(f),x=Math.min(1,Math.max(0,(f-i-.77)/.23)),t=x*x*(3-2*x);
 const a=chosen||HOURS[(i+DUSK)%HOURS.length],b=chosen||HOURS[(i+DUSK+1)%HOURS.length],hour={};
 for(const role of ROLES)hour[role]=blend(a[role],b[role],t);
 hour.night=weatherAt(z,1,null,{timeOfDay:prefs.timeOfDay}).night;
 return hour;
}

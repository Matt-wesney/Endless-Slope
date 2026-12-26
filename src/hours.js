import {weatherAt} from './weather.js';

// The mountain's own colours, hour by hour, sampled from pictures of the game: snow in the light, snow
// in the shade, the deepest shade under the firs, and the sky from its top down to the ridge. The signs,
// the lettering and the line of a finished run all take their colours from here, so they turn rose at
// dusk and blue under the moon together with the snow. `line` is the same hour as a pencil would draw it
// on a white map. The order is that of the moods in weather.js.
const HOURS=[
 {light:'#fdf8ef',shade:'#6c86a8',deep:'#33475e',high:'#80a2d0',low:'#eadccd',line:'#dd8f26'}, // Golden morning
 {light:'#f2f1f1',shade:'#6f8db8',deep:'#36506f',high:'#6297db',low:'#d1ddec',line:'#2f78c8'}, // Clear alpine light
 {light:'#dcf4fd',shade:'#79aad7',deep:'#3f6684',high:'#72a8d7',low:'#c5e5f5',line:'#1f9bc6'}, // Glacial blue
 {light:'#cbdef1',shade:'#899cb1',deep:'#4a5868',high:'#a5b8ce',low:'#d0e0ee',line:'#7089ad'}, // Highland flurries
 {light:'#fdeee0',shade:'#7b8db3',deep:'#41536a',high:'#8895b8',low:'#f1cdb6',line:'#d4601f'}, // Amber timberline
 {light:'#f6c7c0',shade:'#4f6090',deep:'#2e3654',high:'#6c6492',low:'#e1a4a3',line:'#cc4c6c'}, // Dusk in the pines
 {light:'#86a0d0',shade:'#3a5881',deep:'#1b2b47',high:'#233967',low:'#6596ab',line:'#3a55a6'}, // Moonlit meadows
 {light:'#86aebf',shade:'#28556c',deep:'#152d3b',high:'#1d3c53',low:'#5dbfa7',line:'#12907a'}, // Aurora basin
 {light:'#efd0c9',shade:'#7c8fb9',deep:'#474b63',high:'#737a9e',low:'#e0bcc8',line:'#c2648f'}, // Rose dawn
 {light:'#fbf2e9',shade:'#768cb4',deep:'#434e63',high:'#829cc6',low:'#f3dbc2',line:'#e6a51f'}  // First light
].map(hour=>Object.fromEntries(Object.entries(hour).map(([role,hex])=>[role,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))])));
const ROLES=Object.keys(HOURS[0]),REGION=650,DUSK=5;
// The hours a player can choose for the whole ride.
const CHOSEN={day:HOURS[1],golden:HOURS[4],blue:HOURS[5],night:HOURS[6]};
export const css=c=>'rgb('+c.map(Math.round).join(' ')+')';
export const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// One hour by itself: by the name it has in the settings, or by its number in photo mode.
export const hourOf=value=>CHOSEN[value]||HOURS[Number(value)]||null;

// The colours `z` metres down, blended over the end of each region exactly as the light itself is. A mood
// chosen in photo mode stands in for the region's own; an hour chosen for the whole ride goes before both.
export function hourAt(z,prefs={},mood=null){
 const still=CHOSEN[prefs.timeOfDay]||(mood===null?null:HOURS[mood]),f=Math.max(z,0)/REGION,i=Math.floor(f),x=Math.min(1,Math.max(0,(f-i-.77)/.23)),t=x*x*(3-2*x);
 const a=still||HOURS[(i+DUSK)%HOURS.length],b=still||HOURS[(i+DUSK+1)%HOURS.length],hour={};
 for(const role of ROLES)hour[role]=blend(a[role],b[role],t);
 hour.night=weatherAt(z,1,mood,{timeOfDay:prefs.timeOfDay}).night;
 return hour;
}

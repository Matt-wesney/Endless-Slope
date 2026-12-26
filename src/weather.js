import {mix,clamp,smooth} from './world.js';

// The mountain keeps its own rhythm. A descent begins at dusk, under the
// lanterns, rides through the night to first light, and then through a day. Explicit controls compose on top of the same
// continuous blend, so changing the light never changes the mountain.
//
// `key` is the sun or moon and `sky` the ambient dome; their ratio sets how deep
// the shadows fall. `mist` (horizon and fog), `zenith` and `glow` are written as
// they should reach the film, relative to sunlit snow at about 1.1. `exposure`
// trims each mood. The sun stays low, as it does in an alpine winter.
const PROFILES=[
 {label:'Golden morning',sun:[-.82,.40,-.42],key:[1.10,.80,.44],sky:[.31,.50,.86],mist:[1.02,.90,.72],zenith:[.11,.35,.78],glow:[1.0,.72,.40],light:.80,fog:.80,snow:.18,wind:.70,night:0,lamps:.10,stars:0,aurora:0,flare:.90,grade:[1.02,1.005,.98],saturation:1.06,exposure:.96},
 {label:'Clear alpine light',sun:[-.70,.57,-.43],key:[1.17,.96,.64],sky:[.40,.72,1.34],mist:[.82,.96,1.06],zenith:[.030,.27,.80],glow:[1.0,.95,.82],light:.84,fog:.34,snow:.12,wind:1.15,night:0,lamps:.03,stars:0,aurora:0,flare:.70,grade:[1.0,1.0,1.0],saturation:1.08,exposure:.95},
 {label:'Glacial blue',sun:[-.72,.48,-.50],key:[.98,.95,.90],sky:[.25,.58,1.0],mist:[.66,.88,.98],zenith:[.11,.38,.74],glow:[.84,.96,1.0],light:.60,fog:.95,snow:1.0,wind:.85,night:0,lamps:.08,stars:0,aurora:0,flare:.45,grade:[.985,1.005,1.02],saturation:1.05,exposure:.93},
 {label:'Highland flurries',sun:[-.62,.62,-.44],key:[1.12,.96,.74],sky:[.31,.53,.88],mist:[.72,.80,.88],zenith:[.40,.50,.63],glow:[.94,.96,1.0],light:.62,fog:1.10,snow:2.4,wind:2.35,night:0,lamps:.30,stars:0,aurora:0,flare:.25,grade:[.995,1.0,1.01],saturation:1.0,exposure:1.0},
 {label:'Amber timberline',sun:[-.88,.30,-.36],key:[1.0,.62,.27],sky:[.24,.37,.68],mist:[1.05,.70,.46],zenith:[.15,.31,.62],glow:[1.0,.50,.22],light:.88,fog:.95,snow:.50,wind:.60,night:.06,lamps:.50,stars:0,aurora:0,flare:1.0,grade:[1.02,1.0,.975],saturation:1.08,exposure:.90},
 {label:'Dusk in the pines',sun:[-.82,.34,-.46],key:[1.18,.55,.26],sky:[.105,.23,.52],mist:[.78,.42,.40],zenith:[.060,.105,.31],glow:[1.0,.48,.32],light:.96,fog:.72,snow:.30,wind:.60,night:.42,lamps:1,stars:.30,aurora:0,flare:.55,grade:[1.01,.99,1.03],saturation:1.10,exposure:.98},
 {label:'Moonlit meadows',sun:[-.60,.52,-.60],key:[.52,.66,1.04],sky:[.070,.202,.45],mist:[.044,.092,.225],zenith:[.007,.024,.095],glow:[.46,.66,1.0],light:.92,fog:.46,snow:0,wind:.90,night:1,lamps:1,stars:1,aurora:.25,flare:.20,grade:[.985,1.0,1.045],saturation:1.06,exposure:1.26},
 {label:'Aurora basin',sun:[-.62,.46,-.62],key:[.52,.76,.90],sky:[.07,.235,.36],mist:[.034,.092,.155],zenith:[.007,.026,.066],glow:[.42,.86,.80],light:.74,fog:.72,snow:.40,wind:.75,night:1,lamps:1,stars:.9,aurora:1,flare:.16,grade:[.975,1.01,1.03],saturation:1.06,exposure:1.2},
 {label:'Rose dawn',sun:[-.50,.45,-.74],key:[1.18,.66,.44],sky:[.21,.36,.72],mist:[.98,.70,.64],zenith:[.20,.29,.60],glow:[1.0,.54,.50],light:.84,fog:.62,snow:1.2,wind:1.40,night:.30,lamps:.85,stars:.22,aurora:0,flare:.35,grade:[1.015,1.0,1.005],saturation:1.06,exposure:1.02},
 {label:'First light',sun:[-.85,.32,-.46],key:[1.10,.70,.33],sky:[.21,.38,.78],mist:[1.05,.82,.56],zenith:[.12,.33,.72],glow:[1.0,.62,.28],light:1.0,fog:.70,snow:.20,wind:.55,night:.08,lamps:.35,stars:.04,aurora:0,flare:1.0,grade:[1.02,1.0,.98],saturation:1.07,exposure:.97}
];
const LIGHTS={
 day:{label:'Alpine daylight',sun:[-.70,.57,-.43],key:[1.17,.96,.64],sky:[.40,.72,1.34],mist:[.82,.96,1.06],zenith:[.030,.27,.80],glow:[1.0,.95,.82],light:.84,night:0,lamps:.03,stars:0,aurora:0,flare:.70,grade:[1.0,1.0,1.0],saturation:1.08,exposure:.95},
 golden:{label:'Golden hour',sun:[-.87,.32,-.37],key:[1.0,.66,.32],sky:[.25,.38,.68],mist:[1.06,.74,.48],zenith:[.14,.33,.66],glow:[1.0,.54,.24],light:.90,night:.04,lamps:.40,stars:0,aurora:0,flare:1.0,grade:[1.02,1.0,.975],saturation:1.08,exposure:.93},
 blue:{label:'Blue hour',sun:[-.74,.40,-.55],key:[.55,.68,1.0],sky:[.11,.27,.62],mist:[.52,.40,.50],zenith:[.028,.080,.28],glow:[1.0,.50,.46],light:.46,night:.42,lamps:1,stars:.38,aurora:0,flare:.22,grade:[.995,1.0,1.03],saturation:1.06,exposure:.70},
 night:{label:'Moonlit mountain',sun:[-.60,.54,-.58],key:[.52,.66,1.04],sky:[.070,.202,.45],mist:[.044,.092,.225],zenith:[.007,.024,.095],glow:[.44,.70,.96],light:.92,night:1,lamps:1,stars:1,aurora:.7,flare:.18,grade:[.985,1.0,1.045],saturation:1.06,exposure:1.26}
};
const VECTORS=['sun','key','sky','mist','zenith','glow','grade'];
const SCALARS=['light','fog','snow','wind','night','lamps','stars','aurora','flare','saturation','exposure'];
const REGION=650,DUSK=5;
export const ATMOSPHERES=PROFILES.map(p=>p.label);
export const TIME_OF_DAY=['auto','day','golden','blue','night'];
export const WEATHER=['auto','clear','flurries','snow'];

export function weatherAt(z,seed,override=null,conditions={}){
 const f=Math.max(z,0)/REGION,i=Math.floor(f),manual=Number.isInteger(override)&&override>=0&&override<PROFILES.length;
 // The same late-region blend as the terrain, across the ten moods of a full day.
 const a=PROFILES[manual?override:(i+DUSK)%PROFILES.length],b=PROFILES[manual?override:(i+DUSK+1)%PROFILES.length],t=manual?0:smooth(.77,1,f-i);
 const timeOfDay=TIME_OF_DAY.includes(conditions?.timeOfDay)?conditions.timeOfDay:'auto';
 const weather=WEATHER.includes(conditions?.weather)?conditions.weather:'auto';
 const result={label:t>.5?b.label:a.label,timeOfDay,weather};
 for(const k of VECTORS)result[k]=a[k].map((v,n)=>mix(v,b[k][n],t));
 for(const k of SCALARS)result[k]=mix(a[k],b[k],t);
 if(timeOfDay!=='auto'){
  const preset=LIGHTS[timeOfDay];
  // Return fresh arrays: callers may prepare uniforms without mutating presets.
  Object.assign(result,preset);for(const k of VECTORS)result[k]=[...preset[k]];
 }
 if(weather==='clear'){result.snow=0;result.fog*=.42;result.wind*=.65}
 if(weather==='flurries'){result.snow=.82;result.fog=Math.max(.68,result.fog*.85);result.wind=Math.max(.72,result.wind*.75)}
 if(weather==='snow'){result.snow=2.65;result.fog=Math.max(1.45,result.fog);result.wind=Math.max(1.75,result.wind)}
 result.cloud=weather==='clear'?0:weather==='snow'?.82:weather==='flurries'?.30:clamp((result.snow-.3)/2.65,0,.72);
 result.light*=1-result.cloud*.29;
 result.flare*=1-result.cloud*.83;
 result.shadow=.86-result.cloud*.39;
 // Under heavy snowfall the blue overhead closes to the pale grey of the horizon.
 if(weather==='snow')result.zenith=result.zenith.map((v,n)=>mix(v,result.mist[n]*.80,.60));
 // Cloud hides the stars and the aurora before it dims the lanterns.
 result.stars*=1-result.cloud;result.aurora*=1-result.cloud*.9;
 result.wind*=.90+.14*Math.sin(z*.014+seed%21);
 result.snowTint=[.94,.97,1.0].map((v,n)=>mix(v,[.59,.76,.98][n],clamp(result.night*1.25,0,1)));
 if(weather!=='auto'){
  const adjective=result.night>.65?'Moonlit':timeOfDay==='blue'?'Blue hour':timeOfDay==='golden'?'Golden':timeOfDay==='day'?'Alpine':'Mountain';
  result.label=weather==='snow'?adjective+' snowfall':weather==='flurries'?adjective+' flurries':timeOfDay==='auto'?'Clear mountain':result.label;
 }
 return result;
}

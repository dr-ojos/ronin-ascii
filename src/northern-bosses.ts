import type { Move } from './enemy-moves';

// The last stretch beyond three northern trails. Keep the chest away from
// the approach and put it behind the boss, outside the initial melee.
export const northernSites = [
  { kind:'veyrak', name:'Aguja del Trueno', x:463, z:-6441, facing:.48 },
  { kind:'neruma', name:'Concha de las Mareas', x:1650, z:-2786, facing:2.1 },
  { kind:'sarghel', name:'Sepulcro de las Hoces', x:-1841, z:-2433, facing:2.81 }
] as const;
export type NorthernBoss = typeof northernSites[number]['kind'];
export const isNorthernBoss = (kind:string):kind is NorthernBoss => northernSites.some(s=>s.kind===kind);

const storm=0xff8b24, tide=0x54eaca, blood=0xef1335;
export const northernPalette = {
  veyrak: {cold:true, metal:0x302939, cloth:0x641624, aura:storm},
  neruma: {cold:true, metal:0x174044, cloth:0x16413c, aura:tide},
  sarghel: {cold:false, metal:0x2c2030, cloth:0x800820, aura:blood}
} satisfies Record<NorthernBoss,unknown>;

const swoop = {shape:'charge',motion:'vault',length:10.8,width:1.32,duration:.61,range:10,windup:1.2,minWindup:.84,recovery:1.5,power:1.06,color:storm} satisfies Move;
const thunder = {shape:'zones',layout:'line',effect:'thunder',radius:1.85,range:13,windup:1.29,minWindup:.89,recovery:1.65,power:1.05,color:storm} satisfies Move;
const wave = {shape:'wave',length:16,width:.62,fan:5,spread:.39,range:14,windup:1.11,minWindup:.77,recovery:1.44,power:.96,color:tide} satisfies Move;
const vortex = {shape:'arc',radius:9.5,innerRadius:3.2,angle:Math.PI,range:9,windup:1.61,minWindup:1.15,recovery:1.9,power:1.22,color:tide} satisfies Move;
const reap = {shape:'arc',radius:5.4,angle:1.82,range:4.85,windup:.96,minWindup:.69,recovery:1.35,power:1.09,color:blood} satisfies Move;
const sickles = {...reap,spokes:4,angle:.39,radius:8.6,range:8,windup:1.28,minWindup:.94} satisfies Move;

export const northernMoves = {
  skyDive:{...swoop,title:'Picado del trueno'},
  skyBolt:{...thunder,title:'Espina de relámpagos'},
  skyJaw:{...reap,color:storm,angle:1.26,radius:5,title:'Mordida celeste'},
  skyBreak:{...swoop,title:'Cielo partido',windup:1.48,minWindup:1.04,next:{...thunder,layout:'cross',next:{...wave,color:storm,fan:3}}},
  deepFan:{...wave,title:'Canto de las mareas'},
  deepEye:{...vortex,title:'Ojo de la marea'},
  deepPool:{shape:'zones',layout:'ring',effect:'curse',radius:1.68,range:13,windup:1.42,minWindup:1,recovery:1.68,power:1.04,color:tide,title:'Pozos de sal'},
  deepSink:{shape:'arc',angle:Math.PI,pull:4.2,radius:10,range:9,windup:1.32,minWindup:.92,recovery:1.6,power:.66,color:tide,title:'Resaca abisal',
    next:{...vortex,next:{...wave,fan:7,spread:.47}}},
  redReap:{...reap,title:'Siega de sangre'},
  redCross:{...sickles,title:'Las cuatro hoces'},
  redHunt:{...swoop,color:blood,motion:'flank',title:'Paso del verdugo',next:reap},
  redClock:{...sickles,title:'Reloj de los caídos',windup:1.64,minWindup:1.11,
    next:{...sickles,turn:Math.PI/4,next:{...reap,angle:Math.PI,windup:1.29,minWindup:.91}}}
} satisfies Record<string,Move>;

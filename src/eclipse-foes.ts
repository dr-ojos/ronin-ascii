import type { Move } from './enemy-moves';

const veil=0x43ffda, pyre=0xff5117, sun=0xffae43;
export const eclipseAura={
  velaria:veil, polillaSepulcral:veil, ormun:pyre, canPira:pyre, saurel:sun, penitente:0xff3444
};
export type EclipseKind = keyof typeof eclipseAura;
export function isEclipseFoe(k:string):k is EclipseKind { return Object.hasOwn(eclipseAura,k); }

// Same colours on the creatures, their tells and the ground warnings.
export const eclipseMoves={
  graveDust: {shape:'zones',radius:1.48,layout:'single',effect:'curse',range:10,windup:1.15,recovery:1.9,power:.89,color:veil},
  mothDive: {shape:'charge',length:4.4,width:.64,duration:.42,range:4,windup:.75,recovery:1.46,power:.81,color:veil},
  veilHymn: {shape:'wave',fan:3,spread:.32,length:15,width:.67,range:13,windup:1.06,recovery:1.44,power:.94,color:veil,title:'Himno de los ausentes'},
  veilWake: {shape:'zones',radius:1.76,layout:'line',effect:'curse',range:14,windup:1.32,recovery:1.6,power:1.07,color:veil,title:'Cortejo fúnebre'},
  veilCircle: {shape:'zones',radius:1.85,layout:'ring',effect:'curse',range:14,windup:1.42,recovery:1.7,power:1.1,color:veil,title:'Vigilia de las almas'},
  veilHarvest: {shape:'arc',radius:5.4,angle:Math.PI,range:4.6,windup:1.15,recovery:1.56,power:1.16,color:veil,title:'Último aliento'},
  pyreBite: {shape:'arc',radius:2.55,angle:1.12,range:2.1,windup:.55,recovery:1.06,power:.89,color:pyre},
  pyreLeap: {shape:'charge',length:5.8,width:.74,duration:.38,range:5.4,windup:.76,recovery:1.42,power:1,color:pyre},
  kilnHorns: {shape:'charge',length:9.6,width:1.57,duration:.68,range:9,windup:1.15,recovery:1.64,power:1.18,color:pyre,title:'Testuz de hierro'},
  kilnFist: {shape:'arc',radius:4.6,angle:1.44,range:3.95,windup:.89,recovery:1.32,power:1.1,color:pyre,title:'Puño del horno'},
  kilnRift: {shape:'zones',radius:1.9,layout:'cross',effect:'fire',range:10,windup:1.43,recovery:1.65,power:1.12,color:pyre,title:'Fosa ardiente'},
  kilnBurst: {shape:'arc',radius:6.1,angle:Math.PI,range:5.3,windup:1.34,recovery:1.9,power:1.25,color:pyre,title:'Hoguera de sacrificio'},
  redMarch: {shape:'charge',length:5.4,width:1.02,duration:.56,range:4.8,windup:.91,recovery:1.48,power:1.04,color:eclipseAura.penitente},
  redVow: {shape:'arc',radius:3.03,angle:1.36,range:2.55,windup:.78,recovery:1.23,power:1,color:eclipseAura.penitente},
  sunFall: {shape:'charge',length:9,width:1.44,duration:.52,range:8.6,windup:1.1,recovery:1.53,power:1.15,color:sun,title:'Caída del serafín'},
  sunFeathers: {shape:'wave',fan:5,spread:.31,length:15,width:.63,range:13,windup:1.24,recovery:1.6,power:1,color:sun,title:'Plumas de juicio'},
  sunClaw: {shape:'arc',radius:5.2,angle:1.61,range:4.5,windup:.98,recovery:1.27,power:1.08,color:sun,title:'Garra del ocaso'},
  sunCorona: {shape:'arc',radius:7.9,innerRadius:2.75,angle:Math.PI,range:7.4,windup:1.58,recovery:1.9,power:1.33,color:sun,title:'Corona del eclipse'},
  sunPsalm: {shape:'zones',radius:1.93,layout:'ring',effect:'fire',range:14,windup:1.43,recovery:1.65,power:1.15,color:sun,title:'Salmo de ceniza'}
} satisfies Record<string,Move>;

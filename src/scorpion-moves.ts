import type { Move } from './enemy-moves';
import type { XZ } from './types';

const ash=0xff5721, venom=0x46ffdf;
// Two rows of punctures flank the locked target. There is a walkable
// channel between them until the second tail takes a fresh aim.
export function pincerRows(target:XZ,yaw:number,radius:number) {
  const fx=Math.sin(yaw),fz=Math.cos(yaw);
  return [-1,1].flatMap(side=>[-1,0,1].map(row=>{
    const across=side*radius*1.91, forward=row*radius*1.78;
    return {x:target.x+across*fz+forward*fx,z:target.z-across*fx+forward*fz};
  }));
}

const clamp={
  title:'Tenaza de hierro',shape:'arc',range:4.4,radius:4.97,angle:1.13,pull:1.15,
  windup:.91,minWindup:.68,recovery:1.6,power:.9,color:ash
} as const;
const ram={
  title:'Embestida del escorpión',shape:'charge',range:9,length:9.5,width:1.34,duration:.55,
  windup:1.06,minWindup:.78,recovery:1.58,power:.94,color:ash
} as const;
const pierce={
  title:'Aguijón de magma',shape:'zones',layout:'single',effect:'fire',range:11,radius:2.17,
  windup:1.11,minWindup:.85,recovery:1.76,power:.88,color:ash
} as const;
const split={
  title:'Colmillos de la grieta',shape:'wave',range:12,length:13,width:.78,fan:5,spread:.42,
  windup:1.16,minWindup:.82,recovery:1.8,power:.92,color:ash
} as const;
const twins={
  title:'Doble aguijón',shape:'zones',layout:'pincers',effect:'curse',range:13,radius:1.36,
  windup:1.26,minWindup:.93,recovery:1.5,power:.93,color:venom
} as const;
const fang={
  title:'Beso de la reina',shape:'zones',layout:'single',effect:'curse',range:14,radius:2.24,
  windup:.97,minWindup:.76,recovery:1.77,power:1.05,color:venom
} as const;
const needle={
  title:'Espinas del velo',shape:'wave',range:13,length:14,width:.66,fan:3,spread:.32,
  windup:.99,minWindup:.74,recovery:1.38,power:.81,color:venom
} as const;
const sidestep={
  title:'Danza de la colmena',shape:'charge',motion:'flank',range:12,length:7,width:.9,duration:.47,
  windup:.9,minWindup:.66,recovery:1.6,power:.73,color:venom
} as const;
export const scorpionMoves={
  ironPincer:clamp, cinderSting:pierce, faultTeeth:split, carapaceRush:ram,
  burningClasp:{...clamp,next:pierce},
  calderaMaul:{...ram,next:{...clamp,next:{
    title:'Sepulcro ardiente',shape:'arc',motion:'crush',range:5,radius:5.2,angle:Math.PI,
    windup:1.24,minWindup:.98,recovery:2.25,power:1.21,color:ash
  }}},
  jadeSpines:needle, queenKiss:fang,
  twinStings:{...twins,next:fang},
  broodDance:{...sidestep,next:needle},
  queenScissors:{...clamp,title:'Tijeras de nácar',color:venom,angle:1.42,pull:0},
  hiveSentence:{...sidestep,next:{...twins,next:{
    ...fang,title:'Corazón de la colmena',layout:'cross',radius:1.77,windup:1.32,minWindup:1.02,recovery:2.22,power:1.12
  }}}
} satisfies Record<string,Move>;

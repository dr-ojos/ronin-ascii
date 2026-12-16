import type { Move } from './enemy-moves';
import type { XZ } from './types';

// A central knot and two staggered triads. Leave lanes between the spokes,
// wide enough to walk out of the middle even at minimum warning time.
export function silkKnots(at:XZ,yaw:number,radius:number) {
  const zones=[{x:at.x,z:at.z}];
  for(let i=0;i<6;i++) {
    const a=yaw+i*Math.PI/3, r=radius*(i%2?3.8:2.9);
    zones.push({x:at.x+Math.sin(a)*r,z:at.z+Math.cos(a)*r});
  }
  return zones;
}

const red=0xff3448, violet=0xbb81ff;
const ambush={
  title:'Salto de la viuda',shape:'charge',motion:'vault',range:10.7,length:11,width:1.15,duration:.62,
  windup:1.08,minWindup:.81,recovery:1.63,power:.91,color:red
} as const;
const bite={
  title:'Bocado del osario',shape:'arc',range:4.1,radius:4.78,angle:1.04,pull:1.32,
  windup:.9,minWindup:.68,recovery:1.53,power:.92,color:red
} as const;
const cocoon={
  title:'Sudario de sangre',shape:'zones',layout:'single',effect:'web',range:12,radius:2.17,
  windup:1.18,minWindup:.89,recovery:1.8,power:.69,color:red
} as const;
const step={
  title:'Paso de la hilandera',shape:'charge',motion:'flank',range:13,length:7.1,width:.92,duration:.49,
  windup:.95,minWindup:.73,recovery:1.52,power:.73,color:violet
} as const;
const threads={
  title:'Hilos cortantes',shape:'wave',range:14,length:15,width:.59,fan:5,spread:.31,
  windup:1.07,minWindup:.81,recovery:1.67,power:.87,color:violet
} as const;
const snare={
  ...cocoon,title:'Capullo del vacío',range:14,radius:2.36,color:violet
} as const;
const loom={
  title:'Nudos del abismo',shape:'zones',layout:'silk',effect:'curse',range:15,radius:1.27,
  windup:1.29,minWindup:1,recovery:1.87,power:.97,color:violet
} as const;
export const spiderMoves={
  widowLeap:ambush, widowBite:bite, bloodShroud:cocoon,
  widowHunt:{...ambush,next:bite},
  widowFeast:{...ambush,next:{...bite,next:{
    title:'Festín de la viuda',shape:'arc',motion:'crush',range:5.4,radius:5.4,angle:Math.PI,
    windup:1.34,minWindup:1.04,recovery:2.31,power:1.19,color:red
  }}},
  silkStep:step, silkFan:threads, voidCocoon:snare, abyssKnots:loom,
  silkDance:{...step,next:threads},
  voidLoom:{...step,next:{...loom,next:{
    ...threads,title:'Telar del vacío',fan:7,spread:.36,windup:1.32,minWindup:1.02,recovery:2.29,power:1.07
  }}}
} satisfies Record<string,Move>;

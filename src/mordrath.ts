import type { Move } from './enemy-moves';

// Both banks of the rift lock to the player's position. A pair of steps
// to either side of the spine, or a roll beyond an end, avoids the lava.
export function forgeRift(target:{x:number;z:number},yaw:number,r:number) {
  const fx=Math.sin(yaw),fz=Math.cos(yaw);
  return [-1,1].flatMap(side=>[-1,0,1].map(i=>{
    const along=i*r*1.72, across=side*r*(2.34+.32*i);
    return {x:target.x+along*fx+across*fz,z:target.z+along*fz-across*fx};
  }));
}

const magma=0xff5214, soul=0x38ffcf;
const hook={
  title:'Garra del diezmo',shape:'arc',range:6.1,radius:6.7,angle:1.23,pull:2.85,
  windup:1.14,minWindup:.82,recovery:1.86,power:.83,color:soul
} as const;
const cleave={
  title:'Yunque de los condenados',shape:'arc',motion:'crush',range:5.6,radius:6.42,angle:1.02,
  windup:1.29,minWindup:.94,recovery:2.1,power:1.13,color:magma
} as const;
const splinters={
  title:'Coro de los cautivos',shape:'wave',fan:7,spread:.348,width:.57,length:16,range:14,
  windup:1.41,minWindup:1.02,recovery:2.05,power:.78,color:soul
} as const;
const march={
  title:'Marcha del titán',shape:'charge',range:11,length:11.7,width:1.68,duration:.74,
  windup:1.32,minWindup:.93,recovery:1.88,power:.86,color:magma
} as const;
const nova={
  title:'Eclipse de ánimas',shape:'arc',angle:Math.PI,range:9.5,radius:10.5,innerRadius:3.85,
  windup:1.94,minWindup:1.51,recovery:2.36,power:1.06,color:soul
} as const;
const heart={
  title:'Colapso del núcleo',shape:'arc',angle:Math.PI,motion:'crush',range:4.2,radius:4.62,
  windup:1.66,minWindup:1.32,recovery:3.31,power:1.17,color:magma
} as const;

export const titanMoves={
  titanHook:hook, titanCleave:cleave, titanMarch:march, titanSplinters:splinters,
  titanCrucible:{title:'Fauces de la fragua',shape:'zones',layout:'rift',effect:'fire',range:14,radius:1.32,
    windup:1.68,minWindup:1.22,recovery:2.16,power:.74,color:magma,next:{...splinters,fan:5}},
  titanHarvest:{...hook,next:cleave},
  // A leap to the locked point, a safe pocket by his feet, then the
  // inverse footprint. Each beat gets a separate telegraph and damage test.
  titanEclipse:{...march,title:'Caída del abismo',motion:'vault',width:1.45,power:.68,
    next:{...nova,next:heart}}
} satisfies Record<string,Move>;

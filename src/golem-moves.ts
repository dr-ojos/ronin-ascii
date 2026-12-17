import type { Move } from './enemy-moves';

export const golems={
  mordrath:{name:'Mórdrath, el Devorador de Ánimas',aura:0xff5214,elite:true,wraith:false},
  dargoth:{name:'Dárgoth, el Horno Encadenado',aura:0xff5414,elite:true,wraith:false},
  ossyra:{name:'Ossyra, la Custodia Hueca',aura:0x38ffcf,elite:true,wraith:true},
  golemBrasa:{name:'Gólem de escoria',aura:0xff7626,elite:false,wraith:false},
  golemAnima:{name:'Gólem de ánimas',aura:0x65ffdf,elite:false,wraith:true}
} as const;
export type GolemKind=keyof typeof golems;
export const isGolem=(kind:string):kind is GolemKind=>Object.hasOwn(golems,kind);

const fire=golems.dargoth.aura, soul=golems.ossyra.aura;
const fist={
  title:'Martillo de escoria',shape:'arc',motion:'crush',range:4.14,radius:4.8,angle:1.06,
  windup:1.05,minWindup:.74,recovery:1.55,power:1.09,color:fire
} as const;
const leap={
  title:'Salto de la fragua',shape:'charge',motion:'vault',range:10,length:10.64,width:1.19,duration:.68,
  windup:1.14,minWindup:.84,recovery:1.66,power:.86,color:fire
} as const;
const furnace={
  title:'Fallas de magma',shape:'zones',layout:'line',effect:'fire',range:12,radius:1.48,
  windup:1.42,minWindup:1.09,recovery:1.76,power:.74,color:fire
} as const;
const collapse={
  title:'Hundimiento',shape:'arc',angle:Math.PI,motion:'crush',range:4.8,radius:5.6,
  windup:1.33,minWindup:1.02,recovery:2.22,power:1.18,color:fire
} as const;
const reap={
  title:'Mano del sepulcro',shape:'arc',range:4.71,radius:5.1,angle:1.28,pull:1.62,
  windup:.92,minWindup:.71,recovery:1.54,power:.84,color:soul
} as const;
const wheel={
  title:'Órbita de las almas',shape:'arc',angle:Math.PI,innerRadius:2.68,radius:7.51,range:7,
  windup:1.53,minWindup:1.15,recovery:1.79,power:.99,color:soul
} as const;
const drift={
  title:'Deriva espectral',shape:'charge',motion:'flank',range:12,length:6.85,width:.94,duration:.58,
  windup:1.04,minWindup:.77,recovery:1.5,power:.78,color:soul
} as const;
const teeth={
  title:'Astillas del réquiem',shape:'wave',range:13,length:14,width:.62,fan:5,spread:.34,
  windup:1.12,minWindup:.82,recovery:1.54,power:.88,color:soul
} as const;
export const golemMoves={
  furnaceFist:fist, furnaceVault:leap, furnaceFault:furnace,
  furnaceRuin:{...leap,next:collapse},
  moltenKnell:{...fist,next:furnace},
  soulReap:reap,soulOrbit:wheel, soulDrift:drift, soulShards:teeth,
  soulTempest:{...drift,next:{...teeth,fan:7,spread:.32,recovery:2}},
  soulJudgment:{...reap,next:wheel},
  // Smaller bodies, shorter lanes and a simple recovery after each blow.
  slagPunch:{...fist,title:'Puño de ceniza',range:2.6,radius:3.06,angle:.91,windup:.86,minWindup:.63,power:.98},
  slagRush:{title:'Carga de escoria',shape:'charge',range:6.7,length:6.88,width:.79,duration:.47,
    windup:.91,minWindup:.69,recovery:1.62,power:.83,color:fire},
  soulSplinter:{...teeth,title:'Astilla errante',range:9,length:9.8,width:.56,fan:2,spread:.46,power:.72,windup:.99,minWindup:.72},
  soulClaw:{...reap,title:'Garra de piedra',range:2.84,radius:3.19,pull:.55,power:.94,angle:1.06}
} satisfies Record<string,Move>;

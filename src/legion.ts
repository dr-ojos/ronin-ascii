import type { Move } from './enemy-moves';

// The same emissive pigment is used in the eyes, weapons and telegraphs.
export const legion = {
  segadorAscua: { aura:0xff531e, metal:0x502c25, cloth:0x983324, cold:false },
  lanceroFosa:  { aura:0xff2347, metal:0x493139, cloth:0xa00d26, cold:false },
  lamiaLuto:    { aura:0x40ffb3, metal:0x264d4b, cloth:0x125562, cold:true },
  arpiaHumo:    { aura:0xc774ff, metal:0x51455e, cloth:0x78315f, cold:true },
  kharven:      { aura:0xff781b, metal:0x624033, cloth:0x8c0f1c, cold:false },
  naevira:      { aura:0x7deaff, metal:0x344268, cloth:0x532275, cold:true }
} as const;
export type LegionKind=keyof typeof legion;
export function isLegion(k:string):k is LegionKind{return Object.hasOwn(legion,k);}

const bronze=legion.kharven.aura, thorn=legion.naevira.aura;
const chop:Move={shape:'arc',title:'Corte de la fragua',radius:4.9,angle:1.62,range:4.3,windup:.97,minWindup:.59,recovery:1.55,power:1.07,color:bronze};
const anvils:Move={shape:'zones',layout:'cross',effect:'fire',title:'Cuatro yunques',range:13,radius:1.85,windup:1.43,minWindup:.98,recovery:2.32,power:1.14,color:bronze};
const storm:Move={shape:'wave',title:'Corona de espinas',fan:7,spread:.41,length:15,width:.55,range:13,windup:1.26,minWindup:.83,recovery:2.24,power:1.02,color:thorn};
const sanctuary:Move={shape:'arc',title:'Jardín prohibido',radius:8.6,angle:Math.PI,innerRadius:2.9,range:8,windup:1.47,minWindup:1.06,recovery:1.82,power:1.18,color:thorn};
export const legionMoves={
  coalScythes:{shape:'arc',radius:2.55,angle:1.24,range:2.17,windup:.64,recovery:1.06,power:.99,color:legion.segadorAscua.aura},
  coalFlank:{shape:'charge',motion:'flank',length:5.8,width:.65,duration:.37,range:5.15,windup:.84,recovery:1.18,power:.93,color:legion.segadorAscua.aura},
  pitThrust:{shape:'arc',radius:3.95,angle:.44,range:3.4,windup:.82,recovery:1.24,power:1.03,color:legion.lanceroFosa.aura},
  pitMarch:{shape:'charge',length:6.45,width:.76,duration:.53,range:6,windup:.96,recovery:1.44,power:1.06,color:legion.lanceroFosa.aura},
  dirge:{shape:'zones',layout:'single',effect:'curse',radius:1.63,range:11,windup:1.23,recovery:1.81,power:1,color:legion.lamiaLuto.aura},
  lament:{shape:'wave',fan:2,spread:.36,length:12,width:.55,range:10,windup:1.02,recovery:1.69,power:.92,color:legion.lamiaLuto.aura},
  duskDive:{shape:'charge',motion:'vault',length:7.1,width:.78,duration:.54,range:6.75,windup:1.04,recovery:1.54,power:1.04,color:legion.arpiaHumo.aura},
  duskTalon:{shape:'arc',radius:2.42,angle:1.15,range:2,windup:.62,recovery:1.2,power:.94,color:legion.arpiaHumo.aura},
  bronzeChop:chop, bronzeAnvils:anvils,
  bronzeRush:{shape:'charge',title:'Marcha del verdugo',length:9.1,width:1.24,duration:.57,range:8.25,windup:1.12,minWindup:.73,recovery:1.51,power:1.09,color:bronze,next:chop},
  bronzeWhirl:{shape:'arc',title:'Rueda del suplicio',angle:Math.PI,radius:5.86,range:5.16,windup:1.22,minWindup:.87,recovery:1.75,power:1.14,color:bronze},
  bronzeTribute:{shape:'charge',motion:'vault',title:'Diezmo de sangre',length:11,width:1.21,duration:.62,range:10,
    windup:1.34,minWindup:.87,recovery:1.55,power:1.05,color:bronze,next:{...chop,angle:Math.PI,windup:1.08,minWindup:.74,next:anvils}},
  thornBloom:{shape:'zones',layout:'ring',effect:'curse',range:14,radius:1.69,title:'Floración de cristal',windup:1.36,minWindup:.91,recovery:1.71,power:1.08,color:thorn},
  thornGale:{...storm,fan:3,title:'Agujas de escarcha',spread:.28,recovery:1.45},
  thornStep:{shape:'charge',motion:'flank',title:'Vuelo rasante',length:8,width:.91,duration:.46,range:7.5,windup:1.1,minWindup:.71,recovery:1.54,power:1,color:thorn,next:sanctuary},
  thornRing:sanctuary,thornStorm:storm,
  thornWinter:{shape:'zones',layout:'line',effect:'curse',range:14,radius:1.52,title:'Invierno sin fin',windup:1.38,minWindup:.89,
    recovery:1.58,power:.98,color:thorn,next:{...sanctuary,next:storm}}
} satisfies Record<string,Move>;

// Temple prizes are independent of the calamity guarantee and its forge unlocks.
import { templeArms, type TempleElement } from './temple-trials';
import type { Weapon } from './weapons';

type Relic = Pick<Weapon, 'name'|'desc'|'dmg'|'speed'|'reach'|'form'|'heal'|'charge'|'daze'> & {
  steel:number; base:number; tip:number; width:number; hot:number; cool:number;
};

// Distances along the original guardian's handle, measured from the centre of the grip.
export const relicScale = .82;
function relic(temple:TempleElement, specs:Relic):Weapon {
  const { id, neon:glow } = templeArms[temple];
  const { base, tip, width, hot, cool, ...stats } = specs;
  const length = (tip-base)*relicScale;
  return {
    ...stats, id, temple, bossDrop:true, tier:3, price:0, glow,
    len:length/.72, profile:{base:base*relicScale, length, width:width*relicScale, curve:0, taper:0, belly:0},
    fx:{glow, hot, cool, gravity:temple==='fuego' ? -2 : 2, halo:.9, trail:2.2, sparks:[glow,hot,cool]}
  };
}

export const TEMPLE_RELICS = [
  relic('viento', {
    name:'Espadón de Fūjin', desc:'El viento de Fūjin envuelve cada barrido. Recupera 2 de vida por golpe.',
    form:'broad', dmg:4.1, reach:1.42, speed:.98, heal:2,
    base:.29, tip:1.78, width:.23, steel:0x586960, hot:0xd6ffb0, cool:0x00ad82
  }),
  relic('fuego', {
    name:'Maza de Homura', desc:'La maza del crisol abre grietas ardientes y carga la técnica al golpear.',
    form:'cleaver', dmg:4.56, reach:.93, speed:1.07, charge:.032,
    base:.58, tip:1.394, width:.24, steel:0x764536, hot:0xffdc87, cool:0xc82208
  }),
  relic('agua', {
    name:'Cadenas de Suijin', desc:'Dos luceros de acero surcan la marea. Recupera 2 de vida por golpe.',
    form:'broad', dmg:3.86, reach:1.87, speed:.96, heal:2,
    base:.62, tip:1.73, width:.12, steel:0x425377, hot:0xbcfaff, cool:0x2451d8
  }),
  relic('rayo', {
    name:'Martillo de Ikazuchi', desc:'El yunque del trueno libera descargas violetas y carga la técnica al golpear.',
    form:'cleaver', dmg:4.78, reach:.88, speed:1.13, charge:.045,
    base:.68, tip:1.263, width:.26, steel:0x61506f, hot:0xf5d7ff, cool:0x8535f6
  }),
  relic('hielo', {
    name:'Lanza de Yuki', desc:'La punta glacial de Yuki atraviesa la ventisca. Sus estocadas cargan la técnica.',
    form:'spear', dmg:3.78, reach:2.32, speed:.92, charge:.028,
    base:1.06, tip:1.865, width:.16, steel:0x5a7081, hot:0xf1ffff, cool:0x3a9bfc
  })
];

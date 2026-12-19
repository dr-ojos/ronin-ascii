import type { Armor } from './armor';
import type { Weapon } from './weapons';
import type { PartId } from './forge-parts';

// These indices are part of the vault IDs. Append new houses rather than reordering them.
const houses = [
  ['Kael', 'Aguja', 'Égida', 0x63caff, 0x122a4c],
  ['Mira', 'Garras', 'Cota', 0xff627b, 0x42172d],
  ['Ren', 'Filo', 'Coraza', 0x60ffc6, 0x103937],
  ['Aldo', 'Espina', 'Baluarte', 0xffc04d, 0x48261e],
  ['Lía', 'Alas', 'Velo', 0xcaa1ff, 0x2a1b4d],
  ['Soren', 'Sable', 'Manto', 0xb2f8ff, 0x1d394f],
  ['Orin', 'Lucero', 'Guardia', 0x70f1ff, 0x143052],
  ['Nara', 'Fauces', 'Sombra', 0xff8748, 0x411d1e],
  ['Akio', 'Colmillo', 'Arnés', 0xff8de4, 0x401a3c],
  ['Borin', 'Estoque', 'Muralla', 0xffee91, 0x31273d],
  ['Vera', 'Gemelas', 'Escamas', 0x90ff68, 0x203529],
  ['Rin', 'Canto', 'Custodia', 0x9980ff, 0x221951]
] as const;
const titles = ['del Alba', 'de la Bruma', 'del Vendaval', 'del Cometa', 'del Abismo', 'del Ocaso',
  'de las Dunas', 'del Sol Rojo', 'del Invierno', 'de la Marea', 'del Trueno', 'del Bosque',
  'del Velo', 'del Cenit', 'de la Ceniza', 'del Silencio'];
const prices: Record<PartId, number> = {
  hierro:650, resina:700, colmillo:800, seda:900, cuerno:1300,
  aguijon:1500, caparazon:1800, obsidiana:2400, alma:7500
};
const supplies = Object.keys(prices) as PartId[];
// Distinct assortments even for traders using the same weapon.
const assortments: PartId[][] = [];
for (const a of supplies) for (const b of supplies) {
  if (prices[b]<=prices[a]) continue;
  for (const c of supplies) {
    if (prices[c]<=prices[b]) continue;
    assortments.push([a,b,c]);
    for (const d of supplies) if (prices[d]>prices[c]) assortments.push([a,b,c,d]);
  }
}

// Each route tints the family's enamel and the blade's luminous edge.
function tint(color:number, accent:number, weight:number) {
  const channel=(shift:number)=>Math.round(((color>>shift)&255)*(1-weight)+((accent>>shift)&255)*weight);
  return (channel(16)<<16) | (channel(8)<<8) | channel(0);
}

export function travelerStock(index: number) {
  const cycle = Math.floor(index / houses.length), style = index % 3;
  const [name, blade, plate, edge, enamel] = houses[index % houses.length];
  const dye = houses[(index+cycle*5+Math.floor(cycle/houses.length))%houses.length];
  const glow = tint(edge,dye[3], .2 + cycle%5*.07);
  const base = tint(enamel,dye[4], .26 + cycle%4*.12);
  const title = titles[cycle] ?? 'del Paso ' + (cycle+1);
  const traveler = name + ' ' + title;
  const goods = assortments[(index*73+19)%assortments.length].map(id=>({id,price:prices[id]}));
  const form = (['rapier','dual','katana'] as const)[style];
  const family = Math.floor(index%houses.length/3);
  const rank = (cycle*7 + family*3)%16;
  const gift = (cycle + family)%3;
  const metal = [0xffd489,0xcbe8ff,0xe49772,0xffeed1][cycle%4];
  const extra = (['stars','flames','bolts','feathers'] as const)[(cycle+style)%4];
  const weapon: Weapon = {
    id:'ruta-filo-'+index, traveler, name:blade+' '+title, tier:3, form,
    desc:['restaura 2 de vida por golpe','carga la técnica con cada impacto','cura 1 de vida y carga la técnica'][gift],
    price: [38000,36000,41000][style] + rank*500,
    dmg: [3.12,2.58,3.34][style]+rank*.02, reach: [1.18,.25,.82][style] - rank*.01 + family*.05,
    speed:[.86,.72,.92][style]+rank*.004, len:[1.44,.96,1.36][style]-rank*.008, width:1.2+gift*.08,
    ...[{heal:2},{charge:.045},{heal:1,charge:.025}][gift], glow, steel:base,
    fx:{glow, hot:0xfff6eb, cool:base, gravity:extra==='flames'?-2:1, halo:1.42, trail:2.15, sparks:[metal,glow,0xffffff], extra}
  };
  const armor: Armor = {
    id:'ruta-coraza-'+index, traveler, name:plate+' '+title, tier:3,
    desc:['regenera 1,6 de vida/s','−32 % de espera entre esquivas','+18 % de velocidad al correr'][gift],
    price: 34000 + style*1500 + rank*500, hp:[106,90,98][style]+rank*2, guard:[.41,.36,.38][style]-rank*.003+family*.005,
    ...[{regen:1.6},{dash:.68},{run:1.18}][gift],
    look:{lame:base, lace:glow, metal, neon:cycle%2 ? glow : undefined, sode:[1.7,1.22,1.52][style], shins:true,
      helmet:(['kuwagata','crescent','sun','jingasa'] as const)[(style+cycle)%4], glow:.35},
    hero:{base, trim:glow, metal, glow, shine:1.15, arm:'both', belt:true,
      chest:(['plate','tactical','dragon'] as const)[style], arms:style===1?'neon':'gauntlet',
      surface:(['scale','circuit','obsidian','gilded'] as const)[cycle%4],
      pauldrons:(['knight','shadow','wing'] as const)[style], boots:style===1?'neon':'sabaton'}
  };
  return {traveler, goods, weapon, armor};
}

// One draw per class vault. Keep each offer at a different merchant and skip
// equipment acquired before these offers existed. Never refill a purchased slot.
export function drawMaxGear(routes:readonly {stock:ReturnType<typeof travelerStock>}[],
    owned:readonly string[], random=Math.random):string[] {
  const taken=new Set(owned);
  const sellers=routes.map(r=>r.stock);
  const selected:string[]=[];
  for (let i=0;i<4;i++) {
    for (const kind of ['weapon','armor'] as const) {
      const other=kind==='weapon'?'armor':'weapon';
      const available=sellers.filter(s=>!taken.has(s[kind].id));
      if (!available.length) continue;
      // Use sellers with only this item left first, leaving choices for the other kind.
      const single=available.filter(s=>taken.has(s[other].id));
      const pool=single.length ? single : available;
      const seller=pool[Math.floor(random()*pool.length)];
      selected.push(seller[kind].id);
      sellers.splice(sellers.indexOf(seller),1);
    }
  }
  return selected;
}

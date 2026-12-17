// Order follows the coast clockwise from the western arm of the abbey.
import type { Move } from './enemy-moves';

export const realms = [
  {temple:'Basílica del glaciar',ids:['hrim','vigiaRime','aguilaNival'],names:['Hrim, Fauces del Invierno','Vigía de escarcha','Harpía nival'],bodies:['canPira','lanceroFosa','arpiaHumo'],aura:0x70ebff,metal:0x63899e,cloth:0x13476b,leaf:0xc0e3ee,stone:0x8fa9c5,cold:true,element:'hielo'},
  {temple:'Orrería del alba',ids:['aurion','custodioSol','oraculoAlba'],names:['Aurion, Sol Cautivo','Custodio del sol','Oráculo del alba'],bodies:['saurel','penitente','velaria'],aura:0xffda65,metal:0xad732b,cloth:0x9a321b,leaf:0xffc658,stone:0xe1bc89,cold:false,element:'rayo'},
  {temple:'Catedral de las raíces',ids:['cerniel','colmilloAmbar','polillaResina'],names:['Cerniel, Señor de las Astas','Colmillo de ámbar','Polilla de resina'],bodies:['velaria','canPira','polillaSepulcral'],aura:0xff9427,metal:0x744526,cloth:0x5a771e,leaf:0xe46a0b,stone:0x845337,cold:false,element:'viento'},
  {temple:'Faro del Leviatán',ids:['thalassa','corsarioSal','sirenaAbisal'],names:['Thalassa, Reina del Abismo','Corsario de sal','Sirena abisal'],bodies:['lamiaLuto','segadorAscua','arpiaHumo'],aura:0x25ffda,metal:0x34898a,cloth:0x1e406a,leaf:0x37bba2,stone:0x81afaa,cold:true,element:'agua'},
  {temple:'Fragua de los mil soles',ids:['varkun','rompeYunques','lenguaMagma'],names:['Varkun, Fundidor de Reyes','Rompeyunques','Lengua de magma'],bodies:['kharven','ormun','lamiaLuto'],aura:0xff4411,metal:0x542826,cloth:0xab1c0a,leaf:0xf4390a,stone:0x64433e,cold:false,element:'fuego'},
  {temple:'Jardín de las campanas',ids:['silene','hozJunco','damaLoto'],names:['Silene, Tejedora del Río','Hoz de junco','Dama del loto'],bodies:['polillaSepulcral','segadorAscua','velaria'],aura:0xabff79,metal:0x559c72,cloth:0x33744c,leaf:0x91cf59,stone:0x769582,cold:true,element:'viento'},
  {temple:'Bastión del abismo',ids:['gorath','falangeRota','dracoPedernal'],names:['Gorath, Pilar del Ocaso','Falange rota','Draco de pedernal'],bodies:['ormun','penitente','arpiaHumo'],aura:0xff396b,metal:0x493446,cloth:0x741731,leaf:0xc5143e,stone:0x56415a,cold:false,element:'fuego'},
  {temple:'Observatorio de la luna hueca',ids:['nymera','lanzaVelo','brujaAstral'],names:['Nymera, Luna Vacía','Lanza del velo','Bruja astral'],bodies:['naevira','lanceroFosa','lamiaLuto'],aura:0xc080ff,metal:0x443b86,cloth:0x612477,leaf:0x9355fa,stone:0x645889,cold:true,element:'hielo'}
] as const;
export type RealmKind=typeof realms[number]['ids'][number];
const looks=new Map<string,{i:number;slot:number}>();
realms.forEach((r,i)=>r.ids.forEach((k,slot)=>looks.set(k,{i,slot})));
export function isRegional(k:string):k is RealmKind{return looks.has(k);}
export function lookOf(k:RealmKind){
  const {i,slot}=looks.get(k)!;
  return {i,slot,realm:realms[i],body:realms[i].bodies[slot]};
}
export function retinue(i:number,n:number){
  return Array.from({length:n},(_,j)=>realms[i].ids[j%3===1?2:1]);
}

// Each guardian uses a different signature combo. The final phase links its
// approach to an area denial beat. Common attacks share the local pigment.
type Beat='fang'|'rush'|'field'|'rays'|'signature'|'blade'|'spell';
export type RealmMove=`${RealmKind}_${Beat}`;
export const realmMoves={} as Record<RealmMove,Move>;
const names=['Avalancha','Sol de mediodía','Círculo de espinas','Marea inversa','Ruptura del horno','Danza del polen','Sepultura','Órbita muerta'];
for(const [i,{aura:color,ids}] of realms.entries()){
  const base={windup:1.16,minWindup:.76,recovery:1.61,power:1.08,color,range:11};
  const fang:Move={...base,shape:'arc',radius:4.6+i*.14,range:4,angle:[1.3,2,1.6,2.4,Math.PI,2,1.75,2.7][i],windup:.96};
  const rush:Move={...base,shape:'charge',motion:i%3===0?'vault':i%3===1?'flank':undefined,length:10,width:1.03,duration:.46+i*.045,range:9};
  const field:Move={...base,shape:'zones',layout:(['line','cross','ring','line','cross','ring','line','ring'] as const)[i],
    effect:(['blades','thunder','wind','wind','fire','wind','curse','curse'] as const)[i],radius:1.7+(i%3)*.13,windup:1.48,minWindup:1};
  const rays:Move={...base,shape:'wave',length:15,fan:3+i%4,width:.57,spread:.29+.025*i,range:13};
  const special:Move[]=[
    {...rush,motion:'vault',next:{...fang,next:rays}},
    {...rays,fan:9,spread:.44,next:field},
    {...field,next:{...fang,radius:8,innerRadius:2.7,angle:Math.PI}},
    {...fang,pull:3.8,radius:9,angle:Math.PI,range:8,next:rays},
    {...rush,motion:'crush',next:{...fang,angle:Math.PI,next:field}},
    {...rays,fan:4,spread:.6,next:{...rush,motion:'flank',next:field}},
    {...field,next:{...fang,radius:7,spokes:4,angle:.44,turn:.35}},
    {...fang,radius:10,innerRadius:3.2,angle:Math.PI,range:9,next:{...rays,fan:7}}
  ];
  const [boss,guard,seer]=ids;
  Object.assign(realmMoves,{
    [boss+'_fang']:fang,[boss+'_rush']:rush,[boss+'_field']:field,[boss+'_rays']:rays,
    [boss+'_signature']:{...special[i],title:names[i],windup:1.55,minWindup:1.09},
    [guard+'_blade']:{...fang,radius:i===0||i===7?3.8:2.85,angle:i===0||i===7?.58:1.28,range:2.5,windup:.83,minWindup:.54,power:.95},
    [guard+'_rush']:{...rush,width:.68,length:6,range:5.4,power:.87},
    [seer+'_spell']:{...field,layout:'single',radius:1.45,power:.92},
    [seer+'_rays']:{...rays,fan:2+i%2,power:.78,width:.46}
  });
}

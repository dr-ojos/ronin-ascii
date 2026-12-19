// The attacks in each chain belong to the original boss's phases. Use their real moves
// for reach, silhouette and elemental effects, but keep damage and timing on the ally.
import type { EnemyMove } from './enemy-moves';
import type { EnemyKind } from './types';

export interface ShadowSequence { title: string; moves: EnemyMove[] }
export interface ShadowSchool {
  desc: string;
  basic: ShadowSequence;
  duel: ShadowSequence;
  group: ShadowSequence;
  finisher: ShadowSequence;
}
const chain = (title: string, ...moves: EnemyMove[]): ShadowSequence => ({ title, moves });
const school = (desc: string, basic: EnemyMove, duel: ShadowSequence, group: ShadowSequence,
  finisher: ShadowSequence): ShadowSchool => ({ desc, basic: chain('', basic), duel, group, finisher });

export const shadowSchools: Partial<Record<EnemyKind, ShadowSchool>> = {
  lycaon: school('Se lanza a la caza, desgarra con las garras y aúlla para lanzar una ráfaga de hielo.', 'lycaonFang',
    chain('Caza bajo la luna', 'lycaonHunt', 'lycaonClaw', 'lycaonFang'),
    chain('Aullido de la manada', 'lycaonHowl', 'lycaonEclipse'),
    chain('Último colmillo', 'lycaonHunt', 'lycaonFang', 'lycaonHowl')),
  jefe: school('Hunde la maza en el suelo y encadena temblores cada vez más amplios.', 'crush',
    chain('Losa sepulcral', 'crush', 'slam'), chain('Tumba abierta', 'slam', 'quake'),
    chain('Campana fúnebre', 'quake', 'crush', 'slam')),
  kuro: school('Cruza la línea enemiga con la espada, gira y cubre el campo de fuego carmesí.', 'blade',
    chain('Carga del shōgun', 'bladeRush', 'eclipseSlash'), chain('Corona carmesí', 'whirlwind', 'fire', 'whirlwind'),
    chain('Caída del castillo', 'bladeRush', 'blade', 'cataclysm')),
  kuroCapitan: school('Bloquea con la lanza, responde con una estocada y abre paso con una onda.', 'riposte',
    chain('Punta de la guardia', 'bladeRush', 'riposte'), chain('Cerco de Kagemaru', 'whirlwind', 'shockwave'),
    chain('Última línea', 'riposte', 'bladeRush', 'whirlwind')),
  kuroOnmyoji: school('Marca a su presa con un sello de sangre y combina fuego, vendavales y rayos.', 'crescent',
    chain('Ofrenda de sangre', 'curse', 'fire'), chain('Cielo escarlata', 'gust', 'storm'),
    chain('Rito de Kurama', 'curse', 'crescent', 'storm')),
  kuroJuggernaut: school('Rompe la guardia con golpes de hierro y hace estallar el suelo a su alrededor.', 'crush',
    chain('Yunque de Tetsujin', 'crush', 'quake'), chain('Falla de hierro', 'shockwave', 'slam'),
    chain('Peso de la fortaleza', 'slam', 'crush', 'cataclysm')),
  kuroSombra: school('Engancha a un enemigo y lo atraviesa antes de cortar desde el otro lado.', 'shadowCut',
    chain('Aguja de Kage', 'bladeRush', 'shadowCut'), chain('Danza de la dama', 'hook', 'whirlwind'),
    chain('Luna sin rostro', 'crescent', 'bladeRush', 'eclipseSlash')),
  tenguMayor: school('Dispara abanicos de flechas. El viento empuja al grupo hacia la siguiente descarga.', 'arrows',
    chain('Pluma certera', 'arrows', 'gust'), chain('Cinco vientos', 'gust', 'arrowStorm'),
    chain('Cielo de saetas', 'arrowStorm', 'storm', 'arrows')),
  raijinMayor: school('Atrae rayos con la maza y hace temblar la cima bajo los enemigos.', 'crush',
    chain('Martillo de la cumbre', 'crush', 'thunder'), chain('Truenos gemelos', 'thunder', 'storm'),
    chain('Estrépito celeste', 'slam', 'storm', 'shockwave')),
  guardianViento: school('Atraviesa a sus enemigos, gira con el viento y levanta ráfagas en línea.', 'shadowCut',
    chain('Paso de Fūjin', 'bladeRush', 'gust'), chain('Ojo del tifón', 'whirlwind', 'gust', 'eclipseSlash'),
    chain('Vendaval del templo', 'gust', 'bladeRush', 'cataclysm')),
  guardianFuego: school('Atrae con la guadaña y prende el suelo bajo sus presas antes del barrido.', 'hook',
    chain('Ascua cautiva', 'hook', 'fire', 'eclipseSlash'), chain('Rueda de brasas', 'whirlwind', 'quake'),
    chain('Horno de Homura', 'fire', 'whirlwind', 'cataclysm')),
  guardianAgua: school('Dispara olas cortantes, para el golpe rival y devuelve una marea expansiva.', 'crescent',
    chain('Resaca de Suijin', 'bladeRush', 'riposte', 'crescent'), chain('Marea lunar', 'shockwave', 'crescent'),
    chain('Fosa abisal', 'curse', 'bladeRush', 'cataclysm')),
  guardianRayo: school('Se abre paso como un relámpago y descarga una tormenta en cruz.', 'eclipseSlash',
    chain('Filo de Ikazuchi', 'bladeRush', 'thunder'), chain('Red de centellas', 'storm', 'bladeRush', 'whirlwind'),
    chain('Juicio del cielo', 'thunder', 'eclipseSlash', 'storm')),
  shuten: school('El rey oni aplasta a su presa y encadena dos terremotos con su garrote.', 'slam',
    chain('Colmillo del rey', 'slam', 'crush'), chain('Pisada del rey oni', 'quake', 'shockwave'),
    chain('Furia de Shuten', 'quake', 'crush', 'quake')),
  enma: school('El juez atraviesa a los condenados y enciende hogueras con la espada.', 'blade',
    chain('Veredicto de Enma', 'bladeRush', 'fire'), chain('Tribunal ardiente', 'whirlwind', 'fire'),
    chain('Pira de los condenados', 'fire', 'bladeRush', 'fire')),
  senorBosque: school('Las raíces inmovilizan. Su guadaña arrastra al rival hasta una onda de espinas.', 'staffStrike',
    chain('Raíz del verdugo', 'web', 'hook', 'staffStrike'), chain('Zarzal sombrío', 'hook', 'shockwave'),
    chain('Bosque cautivo', 'curse', 'web', 'shockwave')),
  yukiOnna: school('Lanza lunas de hielo, frena al enemigo con escarcha y desata ventiscas.', 'crescent',
    chain('Luna de nieve', 'curse', 'crescent'), chain('Ventisca blanca', 'crescent', 'gust'),
    chain('Noche polar', 'gust', 'storm', 'crescent')),
  kagutsuchi: school('Arrastra a los rivales al fuego y los aplasta en una nube de ceniza.', 'hook',
    chain('Cadena de escoria', 'hook', 'fire', 'slam'), chain('Molino de ceniza', 'fire', 'whirlwind'),
    chain('Cráter de Kagutsuchi', 'hook', 'quake', 'fire')),
  daimyoHueso: school('Alterna estocadas y medias lunas. Su lanza protege la guardia antes de cargar.', 'riposte',
    chain('Aguijón de marfil', 'crescent', 'bladeRush', 'riposte'), chain('Costillas del abismo', 'bladeRush', 'shockwave'),
    chain('Lanza del osario', 'riposte', 'crescent', 'bladeRush')),
  taikoDemonio: school('El tambor cura a los compañeros cercanos y cada redoble arroja una onda o un rayo.', 'slam',
    chain('Pulso de guerra', 'rally', 'slam'), chain('Tambor de tormenta', 'shockwave', 'storm'),
    chain('Marcha carmesí', 'rally', 'quake', 'storm')),
  senorCripta: school('Carga desde las sombras. Su espada abre grietas y convoca fuego sepulcral.', 'eclipseSlash',
    chain('Llave de la cripta', 'bladeRush', 'quake'), chain('Réquiem violeta', 'whirlwind', 'storm'),
    chain('Trono de ultratumba', 'fire', 'bladeRush', 'eclipseSlash')),
  iron: school('Avanza tras el escudo, amortigua golpes en guardia y remata con el hacha.', 'ironChop',
    chain('Embestida del baluarte', 'ironCharge', 'ironChop'), chain('Muralla del abismo', 'ironGuard', 'ironSweep'),
    chain('Verdugo de hierro', 'ironCharge', 'ironSweep', 'ironChop')),
  ironMaldito: school('Bloquea con el escudo ardiente y abre un surco de brasas con el hacha.', 'cursedSweep',
    chain('Carga de ceniza', 'cursedCharge', 'cursedSweep'), chain('Guardia de la fragua', 'cursedGuard', 'cursedChop', 'cursedSweep'),
    chain('Hacha incandescente', 'cursedCharge', 'cursedChop', 'cursedChop')),
  hannya: school('Atrae con su hoz, maldice a su presa y encadena tajos con ambas hojas.', 'shadowCut',
    chain('Uña de los celos', 'hook', 'shadowCut'), chain('Máscara rota', 'whirlwind', 'curse'),
    chain('Rencor de Hannya', 'curse', 'hook', 'eclipseSlash')),
  yamauba: school('La bruja alterna fuego y hielo. Sus maldiciones preceden a la tormenta.', 'curse',
    chain('Fiebre de montaña', 'fire', 'crescent'), chain('Aquelarre', 'curse', 'gust', 'thunder'),
    chain('Invierno de fuego', 'crescent', 'storm', 'fire')),
  goriki: school('Rompe la montaña a mazazos y expande anillos de roca desde el impacto.', 'crush',
    chain('Martillo de roca', 'crush', 'crush'), chain('Anillos de Gōriki', 'slam', 'shockwave', 'quake'),
    chain('Cumbre partida', 'quake', 'cataclysm')),
  shidenNeon: school('Combina su paso doble y abanicos eléctricos con Ocho lunas, Lluvia de filos y Eclipse hueco.', 'shadowCut',
    chain('Paso doble de neón', 'twinStep', 'twinStep'), chain('Abanico de plasma', 'neonFan', 'flashStep'),
    chain('Horizonte eléctrico', 'flashStep', 'neonFan', 'storm')),
  shidenCarmesi: school('Añade tajos de fuego y tormentas de brasas a sus lunas, filos y contraataques.', 'shadowCut',
    chain('Cicatriz carmesí', 'bladeRush', 'crescent'), chain('Eclipse de fuego', 'fire', 'neonFan'),
    chain('Sol ensangrentado', 'twinStep', 'twinStep', 'fire'))
};

// The third technique finishes wounded prey and also comes up in sustained fights.
export function chooseSequence(book: ShadowSchool, group: boolean, wounded: boolean, last: ShadowSequence | undefined,
  before: ShadowSequence | undefined, canOpen: (seq: ShadowSequence) => boolean) {
  const { duel, group: crowd, finisher } = book;
  const first = group ? crowd : duel, other = group ? duel : crowd;
  const order = wounded || (last && before && last !== finisher && before !== finisher)
    ? [finisher, first, other] : [first, other, finisher];
  return order.find(seq => seq !== last && canOpen(seq)) ?? order.find(canOpen);
}

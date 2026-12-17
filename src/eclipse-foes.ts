import type { Move } from './enemy-moves';

const veil=0x43ffda, pyre=0xff5117;
export const eclipseAura={
  polillaSepulcral:veil, canPira:pyre
};
export type EclipseKind = keyof typeof eclipseAura;
export function isEclipseFoe(k:string):k is EclipseKind { return Object.hasOwn(eclipseAura,k); }

// Same colours on the creatures, their tells and the ground warnings.
export const eclipseMoves={
  graveDust: {shape:'zones',radius:1.48,layout:'single',effect:'curse',range:10,windup:1.15,recovery:1.9,power:.89,color:veil},
  mothDive: {shape:'charge',length:4.4,width:.64,duration:.42,range:4,windup:.75,recovery:1.46,power:.81,color:veil},
  pyreBite: {shape:'arc',radius:2.55,angle:1.12,range:2.1,windup:.55,recovery:1.06,power:.89,color:pyre},
  pyreLeap: {shape:'charge',length:5.8,width:.74,duration:.38,range:5.4,windup:.76,recovery:1.42,power:1,color:pyre},
} satisfies Record<string,Move>;

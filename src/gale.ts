// A surge has two mirrored fronts. Rendering and collision use the same
// expanding half-width and swept-back tips, including between simulation steps.
export const GALE_RANGE = 24;
export const GALE_TIME = 1.1;
export const galeSurges = [
  { delay: 0, power: .8, scale: 1 },
  { delay: .55, power: .55, scale: 1.18 },
  { delay: 1.1, power: .8, scale: 1.42 }
];

export function galeWidth(radius: number, scale: number) {
  return 4.45 * (.85 + .35 * Math.min(1, radius / GALE_RANGE)) * scale;
}

export function galeFront(radius: number, index: number, across: number) {
  return radius - (2.35 + .55 * index) * across * across;
}

export function galeContact(ahead: number, side: number, pad: number, before: number,
  radius: number, index: number, scale: number) {
  if (ahead < 0 || Math.abs(side) > galeWidth(radius, scale) + pad) return false;
  const offset = Math.max(0, Math.abs(side) - pad);
  return ahead - pad <= galeFront(radius, index, offset / galeWidth(radius, scale))
    && ahead + pad >= galeFront(before, index, offset / galeWidth(before, scale));
}

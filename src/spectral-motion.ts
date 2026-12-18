// Four opposing pairs spread out around the caster before picking targets.
export const spectralTints = [0x29c6ff, 0x43ffda, 0x9c87ff, 0x50ebff,
  0x6a94ff, 0x5effc2, 0xb49bff, 0x4aaaff] as const;
export const spectralCount = spectralTints.length;
export const spectralDuration = 8;
export const spectralAngle = (slot: number) => (slot + .5) * Math.PI * 2 / spectralCount;
export const spectralDelay = (slot: number) => (slot % (spectralCount / 2)) * .055;

// Timings are in seconds. One three-cut phrase lasts 1.98 s, including recovery.
export const spectralMoves = {
  diagonal: { combo: 0, duration: .42, rest: .12, contact: .45, step: .8, side: .46, slope: -.86 },
  rising:   { combo: 1, duration: .42, rest: .14, contact: .43, step: .72, side: -.52, slope: .85 },
  turn:     { combo: 2, duration: .58, rest: .30, contact: .50, step: .86, side: .70, slope: .06 },
  drop:     { combo: 3, duration: .62, rest: .26, contact: .61, step: 1.12, side: 0, slope: -3.8 },
  draw:     { combo: 3, duration: .50, rest: .38, contact: .45, step: 1.3, side: -.72, slope: -.1 }
} as const;

export type SpectralCut = keyof typeof spectralMoves;
const accents = ['draw', 'turn', 'drop'] as const;

export function spectralCut(slot: number, beat: number): SpectralCut {
  const index = (slot + beat) % 3;
  if (index === 0) return 'diagonal';
  if (index === 1) return 'rising';
  return accents[(slot + Math.floor(beat / 3)) % 3];
}

function ease(t: number, from: number, to: number) {
  const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

// Sample absolute displacement so the strike and landing line up even at uneven frame rates.
export function spectralPose(cut: SpectralCut, progress: number) {
  const move = spectralMoves[cut], contact = move.contact;
  const p = Math.min(1, Math.max(0, progress));
  const plant = ease(p, .04, .22), drive = ease(p, .21, contact + .055);
  const recover = ease(p, contact + .13, 1);
  const airTime = (contact - .12) * move.duration;
  const t = Math.min(1, Math.max(0, (p - .12) / (contact - .12)));
  const jumping = cut === 'drop';
  return {
    forward: -.14 * plant + 1.14 * drive - .32 * recover,
    side: move.side * (ease(p, .11, contact + .18) - .24 * recover),
    height: jumping ? 4 * .93 * t * (1 - t) : 0,
    vy: jumping && t > 0 && t < 1 ? 4 * .93 * (1 - 2 * t) / airTime : 0,
    land: jumping && p >= contact ? 1 - ease(p, contact, .96) : 0,
    sweep: p >= (cut === 'turn' ? .2 : contact - .22) && p <= (cut === 'turn' ? .84 : contact + .27),
    pulse: ease(p, contact - .22, contact) * (1 - ease(p, contact, contact + .26))
  };
}

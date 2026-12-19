// Seconds from release. A short hang, gravity, then a damped recoil about the point.
export const LANDING = .72;
export function weaponFall(t: number) {
  const f = Math.min(1, t / LANDING);
  const impact = Math.max(0, t - LANDING);
  return {
    height: 4.6 * (1 - f * f),
    twist: 3.4 * (1 - f) ** 2,
    tilt: .64 * (1 - f) + .12 * Math.sin(impact * 44) * Math.exp(-impact * 10),
    landed: t >= LANDING,
  };
}

// Development-only seams in the frame loop (main.ts). dev-capture.ts fills them in; the production build
// never calls them because every call site sits behind `import.meta.env.DEV`.
export const devHooks = {
  /** may replace the frame's dt (freeze, fixed-step playback) */
  dt: (dt: number) => dt,
  /** runs right after the frame has been drawn: captures and per-frame statistics */
  after: () => {}
};

// A repeatable world: `?seed=N` replaces Math.random before the world and the cast are built.
if (import.meta.env.DEV) {
  const seed = Number(new URLSearchParams(location.search).get('seed'));
  if (Number.isFinite(seed) && seed > 0) {
    let a = seed >>> 0;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
}

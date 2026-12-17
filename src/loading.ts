// Give input and painting a turn between expensive stages of world creation.
// Unlike requestAnimationFrame, this also completes in a background tab.
export function yieldToMenu(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  return scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
}

/** Use one budget per loop, keeping the generation order and seeded random sequence. */
export function menuSlice() {
  let deadline = performance.now() + 16;
  return () => {
    if (performance.now() < deadline) return;
    return yieldToMenu().then(() => { deadline = performance.now() + 16; });
  };
}

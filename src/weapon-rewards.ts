// A reward is earned on pickup. Present it once the last escort and victory cinematic are over.
// The clock only advances while the card is visible. Two drops must never replace each other.
export function createWeaponNotices() {
  const queue: string[] = [];
  let remaining = 0;
  return {
    enqueue(id: string) {
      if (!queue.includes(id)) queue.push(id);
    },
    reset() {
      queue.length = 0;
      remaining = 0;
    },
    dismissViewed(viewed: Set<string>) {
      // Never discard a reward that is still waiting for the fight to end.
      if (remaining > 0 && viewed.has(queue[0])) {
        queue.shift();
        remaining = 0;
      }
    },
    update(dt: number, blocked: boolean) {
      if (blocked || !queue.length) return;
      if (remaining > 0 && (remaining -= dt) <= 0) queue.shift();
      if (!queue.length) return;
      if (remaining <= 0) remaining = 5;
      return queue[0];
    }
  };
}

export const weaponNotices = createWeaponNotices();

// Old saves treat their existing collection as seen. On sync, a read on either device wins,
// but a device which never owned this weapon cannot mark it as read.
type Collection = { weapons: string[]; newWeapons?: string[] };
export function mergeNewWeapons(a: Collection, b: Collection) {
  const seen = (v: Collection, id: string) => v.weapons.includes(id) && !v.newWeapons?.includes(id);
  return [...new Set([...(b.newWeapons ?? []), ...(a.newWeapons ?? [])])]
    .filter(id => (a.weapons.includes(id) || b.weapons.includes(id)) && !seen(a, id) && !seen(b, id));
}

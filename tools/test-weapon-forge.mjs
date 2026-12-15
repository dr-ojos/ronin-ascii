// Run with node --experimental-strip-types --test tools/test-weapon-forge.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ExtrudeGeometry, Shape } from 'three';
import { forgeBlade, forgeCoordinates } from '../src/weapon-forge.ts';

// a katana-like outline: edge below, spine above, a point that rises to the spine
function katanaOutline(L = 0.72, w = 0.031) {
  const sh = new Shape();
  sh.moveTo(0, -w / 2);
  for (let i = 1; i <= 24; i++) { const s = i / 24 * (L - 0.05); sh.lineTo(s, 0.022 * (s / L) ** 2 - w / 2); }
  sh.quadraticCurveTo(L - 0.012, 0.022 - w * 0.2, L, 0.022 + w * 0.3);
  for (let i = 24; i >= 0; i--) { const s = i / 24 * (L - 0.04); sh.lineTo(s, 0.022 * (s / L) ** 2 + w / 2); }
  return sh;
}

for (const section of ['shinogi', 'hira', 'diamond']) {
  test(`${section} blade: closed, finite, as thick and as long as asked, facing outwards`, () => {
    const base = 0.162, L = 0.72, half = 0.0042;
    const g = forgeBlade(katanaOutline(L), { section, half, base, length: L, hi: section === 'shinogi' });
    const p = g.attributes.position, n = g.attributes.normal, f = g.attributes.forge;
    assert.equal(f.itemSize, 4);
    let zMin = Infinity, zMax = -Infinity, xMax = 0;
    for (let i = 0; i < p.count; i++) {
      for (const v of [p.getX(i), p.getY(i), p.getZ(i)]) assert.ok(Number.isFinite(v));
      zMin = Math.min(zMin, p.getZ(i)); zMax = Math.max(zMax, p.getZ(i)); xMax = Math.max(xMax, Math.abs(p.getX(i)));
      assert.ok(f.getY(i) >= -1e-6 && f.getY(i) <= 1 + 1e-6, 'across stays on the blade');
      assert.ok(f.getZ(i) > 0.5, 'every vertex is marked forged');
    }
    assert.ok(Math.abs(zMin - base) < 1e-4, 'starts at the blade base');
    assert.ok(Math.abs(zMax - (base + L)) < 1e-4, 'reaches the point');
    assert.ok(xMax <= half + 1e-6 && xMax > half * 0.9, 'thickest at the asked half-thickness');
    // the flat faces look out of the blade on either side
    let out = 0, total = 0;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getX(i)) < 0.7) continue;
      total++;
      if (Math.sign(n.getX(i)) === Math.sign(p.getX(i))) out++;
    }
    assert.ok(total > 0 && out / total > 0.97, `faces outward (${out}/${total})`);
  });
}

test('extruded manga slab gets blade-space coordinates', () => {
  const sh = katanaOutline();
  const g = new ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);
  g.translate(0.006, 0, 0.162);
  forgeCoordinates(g, sh, 0.162, 0.72);
  const f = g.attributes.forge, p = g.attributes.position;
  for (let i = 0; i < f.count; i++) {
    assert.ok(Math.abs(f.getX(i) - (p.getZ(i) - 0.162) / 0.72) < 1e-6);
    assert.ok(f.getY(i) >= 0 && f.getY(i) <= 1);
  }
});

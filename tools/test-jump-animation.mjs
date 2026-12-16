import test from 'node:test';
import assert from 'node:assert/strict';
import { JumpAnimation } from '../src/jump-animation.ts';

for (const fps of [24, 60, 120]) {
  test(`stride pauses through a double jump and fades back after landing at ${fps} fps`, () => {
    const jump = new JumpAnimation(), dt = 1 / fps;
    jump.update(dt, {});
    assert.equal(jump.weight, 0);
    jump.update(dt, { jumpY: .01, vy: 9.8 });
    assert.ok(jump.airborne && jump.weight > 0 && jump.weight < 1);
    for (let i = 0; i < Math.ceil(.1 * fps); i++) jump.update(dt, { jumpY: .8, vy: 7 });
    // Second impulse, apex, air dash, then a roof just below the feet.
    for (const [jumpY, vy] of [[1.2, 11], [3.69, 0], [2, 0], [.01, -8]]) {
      jump.update(dt, { jumpY, vy, moving: 1, walk: 10 });
      assert.equal(jump.airborne, true);
      assert.equal(jump.weight, 1);
    }
    jump.update(dt, { jumpY: 0, vy: 0, land: 1 });
    assert.equal(jump.airborne, false);
    assert.ok(jump.weight > 0 && jump.weight < 1);
    for (let i = 0; i < Math.ceil(.1 * fps); i++) jump.update(dt, { moving: 1 });
    assert.equal(jump.weight, 0);
  });
}

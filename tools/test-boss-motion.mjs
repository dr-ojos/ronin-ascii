import test from 'node:test';
import assert from 'node:assert/strict';
import { bossContact, shapeBossPose } from '../src/boss-motion.ts';
import { emptyPose, sampleOniAttack, ONI_ATTACKS } from '../src/oni-motion.ts';

test('Boss strikes reach contact exactly as the warning ends, then settle', () => {
  assert.equal(bossContact('idle', 0), 0);
  assert.equal(bossContact('windup', 0.7), 0);
  assert.equal(bossContact('windup', 1), 1);
  assert.equal(bossContact('strike', 0), 1);
  assert.equal(bossContact('strike', 1), 0);
  for (let i = 0; i < 100; i++) {
    assert.ok(bossContact('windup', i / 100) <= bossContact('windup', (i + 1) / 100));
    assert.ok(bossContact('strike', i / 100) >= bossContact('strike', (i + 1) / 100));
  }
});

test('Each weapon returns to its own moving guard without a discontinuity at the loop', () => {
  const guards = new Set();
  for (const weapon of ['bigclub', 'club', 'staff', 'sword', 'spear', 'scythe', 'bow', 'drum']) {
    for (const style of Object.keys(ONI_ATTACKS)) {
      const pose = (u, t = 0) => {
        const p = sampleOniAttack(style, u, emptyPose());
        shapeBossPose(p, weapon, style, u, t, 2);
        return p;
      };
      const initial = pose(0),
        end = pose(1);
      for (const field in initial) assert.ok(Math.abs(initial[field] - end[field]) < 1e-6, field);
      guards.add([initial.rx, initial.ry, initial.rz].join());
      assert.notEqual(initial.ry, pose(0, 0.8).ry);
      const coil = pose(0.38),
        drive = pose(0.65);
      assert.ok(coil.hip > drive.hip);
      assert.ok(drive.drop < 0);
      for (let i = 0; i <= 100; i++) {
        const p = pose(i / 100);
        assert.ok(Object.values(p).every(Number.isFinite));
        assert.ok(Math.hypot(p.bx, p.by, p.bz) > 0.01);
      }
    }
  }
  assert.equal(guards.size, 8);
});

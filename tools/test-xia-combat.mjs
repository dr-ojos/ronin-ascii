import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Quaternion, Vector3 } from 'three';
import { runnerImport } from 'vite';
import { attackMove } from '../src/combat-moves.ts';
import { attackPose } from '../src/attack-timing.ts';
import { sampleKeys, sampleScalar } from '../src/weapon-poses.ts';

const { module: { xiaMove } } = await runnerImport('./src/xia-combat.ts');
const { module: { KatanaAnimation } } = await runnerImport('./src/katana-animation.ts');

for (const weaponForm of ['katana', 'dual', 'odachi', 'broad']) {
  for (const kind of ['sweep', 'heavy']) {
    test(`Xiákè · ${weaponForm} · ${kind} uses two independent swords on every contact`, () => {
      const sweep = kind === 'sweep', combo = sweep ? 2 : 3;
      const draw = weaponForm !== 'dual';
      const input = { style: 'xia', weaponForm, attack: { combo, sweep, draw, p: 0 } };
      const move = attackMove(weaponForm, kind, combo);
      const right = xiaMove(input), left = xiaMove(input, true);
      const arm = new KatanaAnimation(), main = new Group(), second = new Group();
      second.userData.xiaSidearm = draw;
      assert.notEqual(right, left);
      assert.deepEqual(right.spin, left.spin);
      assert.deepEqual(right.rise, left.rise);
      for (const a of [right, left]) {
        assert.equal(a.keys[0][0], 0);
        assert.equal(a.keys.at(-1)[0], 1);
        for (let i = 1; i < a.keys.length; i++) assert.ok(a.keys[i][0] > a.keys[i-1][0]);
      }
      if (sweep) assert.equal(sampleScalar(right.spin, 1), 2 * Math.PI);
      for (const { at } of move.strikes) {
        input.attack.p = attackPose(at, move);
        arm.update(1/60, input, right, main, second);
        assert.ok(second.visible);
        sampleKeys(right.keys, at, main.position, main.quaternion);
        sampleKeys(left.keys, at, second.position, second.quaternion);
        assert.ok(main.position.distanceTo(second.position) > .2);
        assert.ok(main.quaternion.angleTo(second.quaternion) > .5);
      }
      arm.update(1/60, { ...input, attack: null }, undefined, main, second);
      assert.equal(second.visible, !draw);
    });
  }
  test(`Xiákè · ${weaponForm} · K follows the three hit clocks`, () => {
    const pos = new Vector3(), q = new Quaternion();
    for (const combo of [0,1,2]) {
      const input = { style: 'xia', weaponForm, attack: { combo } };
      const move = attackMove(weaponForm, 'light', combo);
      const arms = [xiaMove(input), xiaMove(input, true)].filter(Boolean);
      assert.equal(arms.length, weaponForm === 'dual' ? 2 : 1);
      for (const { at } of move.strikes) {
        assert.ok(arms.some(a => a.keys.some(([t]) => Math.abs(t - at) < 1e-6)));
      }
      for (const a of arms) for (let i = 0; i <= 120; ++i) {
        sampleKeys(a.keys, i/120, pos, q);
        assert.ok(Number.isFinite(pos.length()) && Math.abs(q.length() - 1) < 1e-6);
      }
    }
  });
}

test('Other heroes, spear, orb, preview and combined strike retain their own motion', () => {
  const s = { style: 'xia', weaponForm: 'dual', attack: { combo: 3 } };
  for (const change of [{ style: 'ronin' }, { style: 'jinwoo' }, { weaponForm: 'spear' },
    { attack: { plunge: true } }, { attack: { orb: 'drop' } }, { showWeapon: true }, { attack: null }]) {
    assert.equal(xiaMove({ ...s, ...change }), undefined);
  }
});

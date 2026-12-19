import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseRoninArt, hasShadowArts, IAI_RANGE, inJudgment, isShidenShadow, SHADOW_ARTS
} from '../src/shadow-shiden-arts.ts';

const duel = { reach: 3, dist: 2, near: 1, cluster: 1, ready: true, chain: 0 };

test('el Rōnin tiene técnicas propias sin heredar los privilegios de Shiden', () => {
  assert.ok(hasShadowArts('roninMaldito'));
  assert.ok(!isShidenShadow('roninMaldito'));
  assert.ok(hasShadowArts('shidenCarmesi') && hasShadowArts('shidenNeon'));
  for (const kind of [undefined, 'hannya', 'ironMaldito', 'shidenHielo']) assert.ok(!hasShadowArts(kind));
});

test('elige según distancia y grupo, alterna técnicas y respeta el enfriamiento', () => {
  assert.equal(chooseRoninArt(duel), 'luna');
  assert.equal(chooseRoninArt({ ...duel, dist: IAI_RANGE }), 'iai');
  assert.equal(chooseRoninArt({ ...duel, dist: 6, cluster: 3 }), 'juicio');
  assert.equal(chooseRoninArt({ ...duel, dist: IAI_RANGE + .1, cluster: 3 }), null);
  assert.equal(chooseRoninArt({ ...duel, ready: false }), 'corte');
  assert.equal(chooseRoninArt({ ...duel, ready: false, dist: 5 }), null);
  for (const last of ['luna', 'iai', 'juicio']) {
    for (const dist of [2, 7]) for (const cluster of [1, 3])
      assert.notEqual(chooseRoninArt({ ...duel, last, dist, cluster }), last);
  }
});

test('cada técnica se anuncia una vez, encadena golpes y termina en recuperación', () => {
  for (const sequence of [['iai', 'retorno'], ['luna', 'reves', 'mediaLuna'], ['juicio', 'sentencia']]) {
    sequence.forEach((id, index) => {
      const a = SHADOW_ARTS[id];
      assert.equal(a.special, index === 0);
      assert.equal(a.next, sequence[index + 1]);
      assert.ok(a.power > 0 && a.windup > 0 && a.strike > 0);
      if (!a.next) assert.ok(a.recovery > a.strike);
    });
  }
});

test('el juicio alcanza los dos brazos y respeta huecos y tamaño del blanco', () => {
  for (const [x,z] of [[0,0], [3,0], [0,3], [-3,0], [0,-3]]) assert.ok(inJudgment(x,z,0));
  assert.ok(!inJudgment(2,2,.4));
  assert.ok(!inJudgment(4,0,0));
  assert.ok(inJudgment(4,0,.5));
});

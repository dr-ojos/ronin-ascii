import test from 'node:test';
import assert from 'node:assert/strict';
import { techniqueDamage } from '../src/technique-damage.ts';
import { specialGeometry } from '../src/special-geometry.ts';

const foe = (big = false) => ({ hp: 20, maxHp: 20, big });
function hit(target, id, raw, time) {
  const damage = techniqueDamage(target, id, raw, time);
  target.hp -= damage;
  return damage;
}

test('each iai crossing hurts, even past the heavy enemy limit', () => {
  const enemy = foe(true);
  const damage = [3,3,3,11].map((raw, i) => hit(enemy, 'iai', raw, i*.3));
  assert.equal(damage[0], 3);
  assert.ok(damage.every(value => value > 0));
  assert.ok(enemy.hp > 0 && enemy.hp < 15);
});

test('independent damage for overlapping techniques, enemies and later casts', () => {
  const first = foe(), second = foe();
  assert.equal(hit(first,'meteoro',50,0),11);
  assert.equal(hit(first,'hielo',4,.1),4);
  assert.equal(hit(first,'meteoro',1,.6),.2);
  assert.equal(hit(second,'meteoro',1,.6),1);
  assert.equal(hit(first,'meteoro',1,4),1);
});

test('a burn can finish a weakened target without overkill or post-mortem hits', () => {
  const enemy = foe();
  enemy.hp = 11.125;
  hit(enemy,'cuatroLlamas',12,0);
  assert.equal(hit(enemy,'cuatroLlamas',1,.6),.125);
  assert.equal(enemy.hp,0);
  assert.equal(hit(enemy,'cuatroLlamas',1,1.2),0);
});

test('damage is bounded per hit and can reset when the simulation restarts', () => {
  const enemy = foe(true);
  assert.equal(hit(enemy,'tajos',100,60),5);
  assert.equal(hit(enemy,'tajos',100,61),.5);
  assert.equal(hit(enemy,'tajos',100,0),5);
  assert.equal(hit(enemy,'tajos',-5,0),0);
});

test('all fourteen silhouettes reuse finite indexed geometry with distinct contours', () => {
  const shapes = new Set();
  for (const id of ['fuego','agua','campana','petalos','palma','rueda','tornado','cuatroLlamas',
    'flechas','rayo','tajos','meteoro','hielo','tierra']) {
    const g = specialGeometry(id);
    assert.equal(g, specialGeometry(id));
    const { position, uv, phase } = g.attributes;
    assert.equal(position.count,uv.count);
    assert.equal(position.count,phase.count);
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(g.index.count > 0 && g.index.array.every(i => i < position.count));
    assert.ok(g.boundingSphere.radius > 0);
    shapes.add(g.boundingSphere.radius);
  }
  assert.equal(shapes.size,14);
});

test('fusion boosts repeated damage without lifting the single-hit limit', () => {
  const boss = foe(true);
  assert.equal(techniqueDamage(boss,'solNegro',100,0,true),5);
  const extra = [1,2,3].map(time => techniqueDamage(boss,'solNegro',100,time,true));
  assert.ok(extra[0] > .5);
  assert.ok(Math.abs(extra.reduce((a,b)=>a+b) - (1.5+.09*boss.maxHp)) < 1e-8);
  assert.equal(techniqueDamage(boss,'solNegro',100,4,true),5);
});

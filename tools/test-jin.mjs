import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { handFrame, transferTwist } from '../src/hand-frame.ts';
import { BATTALION, CAPES, MAX_SOLDIERS, SOLDIER_PRICES, capeById, soldierCount } from '../src/jin-gear.ts';
import { guardPoint, formationPoint, SHADOW_SLOTS } from '../src/companion-movement.ts';

test('Jin starts in black, has one white cape and a portrait for each choice', () => {
  assert.deepEqual(CAPES.map(c => c.id).sort(), ['blanca','marron','negra','oro','sangre','vino']);
  assert.equal(capeById('unknown').id, 'negra');
  assert.equal(capeById().price, 0);
  for (const c of CAPES) assert.ok(existsSync(new URL('../public/inventory/capas/' + c.id + '.webp', import.meta.url)));
});

test('The six permanent recruits have escalating prices and a hard save limit', () => {
  assert.equal(MAX_SOLDIERS, 6);
  assert.deepEqual([undefined, Infinity, '6', -2, 0, 2.6, 6, 99].map(soldierCount), [0,0,0,0,0,2,6,6]);
  SOLDIER_PRICES.forEach((price, i) => assert.ok(price > (SOLDIER_PRICES[i-1] ?? 0)));
});

test('All six members have separate places with or without a second companion', () => {
  const hero = { x: 14, z: -24 };
  for (const yaw of [0, .41, -2, Math.PI]) {
    for (const slot of [null, 0, 1]) {
      const places = [formationPoint(hero, yaw, 2, 0, .6)];
      for (let i=0; i<6; i++) {
        const p = slot === null ? guardPoint(hero, yaw, i) : formationPoint(hero, yaw, slot, i, .49);
        assert.ok(Math.hypot(hero.x-p.x,hero.z-p.z) > 3.1);
        for (const q of places) assert.ok(Math.hypot(q.x-p.x,q.z-p.z)>1.8);
        places.push(p);
      }
    }
  }
});

test('Jin can field a full battalion alongside his guard and all five boss shadows', () => {
  assert.equal(BATTALION.minLevel, 30);
  assert.equal(BATTALION.size, 10);
  assert.ok(existsSync(new URL('../public/inventory/companeros/batallon.webp', import.meta.url)));
  const hero = { x: -7, z: 12 };
  for (const yaw of [0, .73, -2, Math.PI]) {
    for (const slot of [null, 0, 1]) {
      const places = SHADOW_SLOTS.map(s => formationPoint(hero, yaw, s, 0, .55));
      if (slot !== null) for (let i=0; i<MAX_SOLDIERS; i++) places.push(formationPoint(hero, yaw, 1-slot, i, .49));
      for (let i=0; i<BATTALION.size; i++) {
        const p = slot === null ? guardPoint(hero, yaw, i) : formationPoint(hero, yaw, slot, i, .49);
        assert.ok(Math.hypot(p.x-hero.x, p.z-hero.z) > 3.1);
        for (const q of places) assert.ok(Math.hypot(p.x-q.x, p.z-q.z) > 1.8);
        places.push(p);
      }
    }
  }
});

test('The thumb stays on the elbow side of the hand even for the old inverted portraits', () => {
  const solve = handFrame();
  const pole = new Vector3(-.24, -.82, -.55).normalize();
  const upper = new Vector3(0, -1, -.2).normalize();
  const fore = new Vector3(-.28, -.62, .73).normalize();
  const neutral = upper.clone().negate().projectOnPlane(fore).normalize();
  for (const aim of [[-.52,-.83,.22],[-.42,-.79,.55],[-.36,-.31,.89], [0,1,0],fore.toArray()]) {
    const { palm, across, normal } = solve(upper, fore, new Vector3(...aim).normalize(), pole);
    assert.ok(across.dot(neutral) > .2);
    assert.ok(palm.dot(fore) > .83);
    assert.ok(new Vector3().crossVectors(palm, across).distanceTo(normal) < 1e-6);
  }
  const straight = solve(fore, fore, fore, fore);
  assert.ok(Math.abs(straight.across.length()-1) < 1e-6);
});

test('Forearm twist leaves wrist location and world pose unchanged', () => {
  const axis = new Vector3(.06, 1, .03).normalize();
  const rest = new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.32);
  for (const a of [-2.8,-1,0,.3,2.9]) {
    const local = new Quaternion().setFromAxisAngle(axis, a).multiply(rest);
    const original = local.clone(), twist = new Quaternion();
    transferTwist(local, rest, axis, twist);
    assert.ok(axis.clone().applyQuaternion(twist).distanceTo(axis)<1e-6);
    assert.ok(local.angleTo(rest)<1e-6);
    assert.ok(twist.multiply(local).angleTo(original)<1e-6);
  }
});

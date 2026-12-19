import test from 'node:test';
import assert from 'node:assert/strict';
import { planVisits, updateVisit, visitSpeed } from '../src/villager-life.ts';

const person = (x, z, lane = 'outer') => ({
  pos: {x, z}, lane, role: lane ? 'walker' : 'seller', phase: 1,
  pace: 1, cooldown: 0, parcel: 0, heading: 0, yaw: 0, facing: 0,
});
const free = () => true;
function tick(locals, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) for (const v of locals) {
    updateVisit(v, 1/60, false);
    visitSpeed(v, 1/60);
  }
}

test('Two walkers stop, face each other, then resume without immediately repeating', () => {
  const a = person(0, 0), b = person(1.5, 0, 'inner'), locals = [a,b];
  planVisits(locals, free);
  tick(locals, 2);
  assert.ok(a.meeting && !a.meeting.shopping && b.meeting === a.meeting);
  assert.equal(a.yaw, Math.PI / 2);
  assert.equal(b.yaw, -Math.PI / 2);
  tick(locals, 5);
  planVisits(locals, free);
  assert.equal(a.meeting, undefined);
  assert.equal(b.meeting, undefined);
  assert.equal(visitSpeed(a, 1/60), undefined);
});

test('One buyer per seller, parcel after the exchange, exact return and another stall next', () => {
  const shop = person(0,0,''), a = person(0,5), b = person(1,5);
  const origin = {...a.pos}, locals = [shop,a,b];
  planVisits(locals, free);
  assert.ok(a.meeting?.shopping && shop.meeting === a.meeting);
  assert.equal(b.meeting, undefined);
  tick(locals, 2);
  assert.equal(a.pos.z, 3.26);
  assert.equal(a.parcel, 0);
  tick(locals, 8);
  assert.ok(a.parcel > 0);
  assert.deepEqual(a.pos, origin);
  assert.equal(a.home, undefined);
  assert.equal(shop.meeting, undefined);
  tick(locals, 20);
  planVisits([shop,a], free);
  assert.equal(a.meeting, undefined);
  planVisits([person(1,0,''),a], free);
  assert.ok(a.meeting?.shopping);
});

test('A barrier, a closed stall or an alarm prevents purchases', () => {
  const shop = person(0,0,''), a = person(0,5), locals = [shop,a];
  planVisits(locals, () => false);
  assert.equal(a.meeting, undefined);
  shop.refuge = {};
  planVisits(locals, free);
  assert.equal(a.meeting, undefined);
  shop.refuge = undefined;
  planVisits(locals, free);
  tick(locals, 1);
  assert.ok(a.pos.z < 5);
  updateVisit(shop, 1/60, true);
  assert.equal(a.meeting, undefined);
  assert.equal(shop.meeting, undefined);
  tick(locals, 3);
  assert.equal(a.parcel, 0);
  assert.deepEqual(a.pos, {x:0,z:5});
});

test('Opposite sides of an avenue meet halfway, leave room and return to their own sides', () => {
  const a = person(-1.54,0,'street0'), b = person(1.54,0,'street0');
  b.heading = b.yaw = Math.PI;
  planVisits([a,b], free);
  tick([a,b], 2);
  assert.ok(Math.abs(b.pos.x-a.pos.x-1.55) < .001);
  tick([a,b], 8);
  assert.equal(a.pos.x, -1.54);
  assert.equal(b.pos.x, 1.54);
});

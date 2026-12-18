import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { galeContact, galeFront, galeWidth, galeSurges, GALE_RANGE, GALE_TIME } from '../src/gale.ts';
import { jadeFlight, jadeRibbon, JADE_ORBIT, JADE_TAIL } from '../src/jade-flight.ts';

test('Gale crescents widen on each beat and a target must be on the outgoing side', () => {
  assert.equal(GALE_RANGE, 24);
  assert.ok(galeSurges.at(-1).delay + GALE_TIME > 2);
  let previous = 0;
  for (const [index, {scale}] of galeSurges.entries()) {
    const width = galeWidth(12, scale);
    assert.ok(width > previous);
    previous = width;
    for (const sign of [-1, 1]) {
      const side = sign * width * .87;
      const ahead = galeFront(12, index, .87);
      assert.ok(galeContact(ahead, side, .1, 11, 12.5, index, scale));
      assert.ok(!galeContact(-ahead, side, .1, 11, 12.5, index, scale));
      assert.ok(!galeContact(ahead, side, .1, 0, 9, index, scale));
      assert.ok(!galeContact(ahead, side, .1, 13, 15, index, scale));
    }
    assert.ok(!galeContact(4, width + 1, .1, 0, 12, index, scale));
    assert.ok(galeContact(24, 0, 0, 23, 24, index, scale));
  }
});

test('Jade blades lift in three pairs and finish on the moving target', () => {
  const start = new Vector3(1,1,0), end = new Vector3(4,1,0);
  const flights = Array.from({length:6}, (_,i) => jadeFlight(start,end,i,i*Math.PI/3));
  assert.ok(JADE_ORBIT > 1.2);
  assert.equal(new Set(flights.map(f => f.delay)).size,3);
  for (let i=0;i<3;i++) assert.equal(flights[i].delay, flights[i+3].delay);
  for (const {curve, duration} of flights) {
    assert.ok(duration > .4);
    assert.ok(curve.getPoint(.5).y > 2.5);
    curve.v2.x += 1;
    assert.ok(curve.getPoint(1).equals(new Vector3(5,1,0)));
    assert.ok(curve.getPoint(0).equals(start));
  }
  assert.equal(end.x,4);
});

test('Jade trail contracts onto the contact point without allocating new buffers', () => {
  const {curve,duration} = jadeFlight(new Vector3(0,1,2), new Vector3(8,1,2), 0, 0);
  const ribbon = jadeRibbon(), pos = ribbon.geometry.attributes.position;
  for (const t of [0,duration*.5,duration,duration+JADE_TAIL]) {
    ribbon.draw(curve,t,duration,0);
    assert.equal(pos,ribbon.geometry.attributes.position);
    assert.ok(pos.array.every(Number.isFinite));
    if (t === duration) {
      const head = new Vector3().fromBufferAttribute(pos,1);
      const tail = new Vector3().fromBufferAttribute(pos,97);
      assert.ok(head.distanceTo(tail) > 3);
    }
  }
  for (let i=0;i<pos.count;i++) assert.ok(new Vector3().fromBufferAttribute(pos,i).distanceTo(curve.v2)<1e-5);
});

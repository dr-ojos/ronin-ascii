import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { iaiContact, iaiPass, advanceIai, IAI_DURATION } from '../src/iai-motion.ts';

function trace(dt, floorAt) {
  const from = new Vector3(0,0,0), to = new Vector3(0,0,12);
  const pos = from.clone(), start = from.clone(), sample = new Vector3();
  const stops = [];
  let pass = -1, stopped = false;
  for (let t = dt; t < IAI_DURATION + dt; t += dt) {
    const {index,travel,returning,arrived} = iaiPass(t);
    if (index !== pass) {
      start.copy(pos);
      pass = index;
      stopped = false;
    }
    if (!stopped) {
      const clear = advanceIai(pos,start,returning ? from : to,travel,sample,floorAt);
      if (arrived || !clear) {
        stopped = true;
        stops.push(pos.clone());
        if (!index) to.copy(pos);
      }
    }
  }
  return stops;
}

test('Iaijutsu vuelve al origen y repite el avance sin sumar distancia', () => {
  assert.equal(iaiPass(IAI_DURATION).arrived,true);
  for (const dt of [.05, 1/30, 1/60, 1/144]) {
    const stops = trace(dt, p => p.z / 4);
    assert.deepEqual(stops.map(p=>p.z), [12,0,12]);
    assert.deepEqual(stops.map(p=>p.y), [3,0,3]);
  }
});

test('Iaijutsu usa el final libre de la primera pasada cuando hay un muro', () => {
  const stops = trace(.05, p => {
    if (p.z > 3.4 && p.z < 4.3) p.z = 3.4;
    return 0;
  });
  assert.equal(stops.length,3);
  assert.ok(stops[0].z <= 3.4 && stops[0].z > 3.15);
  assert.equal(stops[1].z, 0);
  assert.ok(stops[0].equals(stops[2]));
});

test('un corte por pasada, incluida la vuelta, con una sola víctima para el remate', () => {
  for (const frames of [1, 4, 17, 60]) {
    const hits = new Map(), enemy = {}, outside = {}, at = new Vector3(0, 0, 6);
    const strikes = [];
    for (let pass = 0; pass < 3; pass++) {
      const start = pass === 1 ? 12 : 0, step = (pass === 1 ? -12 : 12)/frames;
      const a = new Vector3(0,0,start);
      for (let i=1; i<=frames; i++) {
        const b = new Vector3(0,0,start + i*step);
        if (iaiContact(hits,enemy,pass,a,b,at,2.4)) strikes.push(pass);
        assert.equal(iaiContact(hits,outside,pass,a,b,new Vector3(3,0,6),2.4),false);
        a.copy(b);
      }
    }
    assert.deepEqual(strikes,[0,1,2]);
    assert.deepEqual([...hits.keys()],[enemy]);
  }
});

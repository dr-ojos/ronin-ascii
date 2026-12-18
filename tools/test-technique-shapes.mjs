import test from 'node:test';
import assert from 'node:assert/strict';
import { thunderMark, thunderSeam, jadeBlade, corolla, cutWake, cyclone, faultRocks, orbitWake, quills } from '../src/technique-shapes.ts';

const shapes = {
  rueda: corolla(8, 0x7e220b, 0xe56a0b, 0xffe499),
  petalos: corolla(5, 0x9a0750, 0xff67aa, 0xffebf1),
  tornado: cyclone(), tierra: faultRocks(), flechas: quills(),
  tajos: cutWake(false), iai: cutWake(true),
  blade: jadeBlade(), seam: thunderSeam(), glint: thunderMark(),
  feijian: orbitWake(1.86, 1.32, 0x006864, 0x39ffaa)
};

test('los trazos de cada técnica comparten una malla con colores y opacidad válidos', () => {
  for (const [id, geo] of Object.entries(shapes)) {
    const { position, color } = geo.attributes;
    assert.ok(position.count > 0 && position.array.every(Number.isFinite), id);
    assert.equal(color.count, position.count, id);
    assert.equal(color.itemSize, 4, id);
    assert.ok(color.array.every(n => n >= 0 && n <= 1), id);
    assert.equal(geo.index.count % 3, 0, id);
    assert.ok(geo.index.array.every(i => i < position.count), id);
  }
});

test('las dos estelas de desplazamiento terminan en los extremos del trayecto', () => {
  for (const shape of [shapes.iai, shapes.tajos, shapes.seam]) {
    shape.computeBoundingBox();
    assert.equal(shape.boundingBox.min.z, -.5);
    assert.equal(shape.boundingBox.max.z, .5);
    const {position, color} = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getZ(i)) === .5) assert.ok(color.getW(i) < 1e-6);
    }
  }
  assert.notDeepEqual(shapes.iai.attributes.position.array, shapes.tajos.attributes.position.array);
});

test('la estela de jade queda detrás del filo y sigue el radio de su órbita', () => {
  const {position} = shapes.feijian.attributes;
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getZ(i) <= 0);
    assert.ok(Math.abs(Math.hypot(1.86-position.getX(i),position.getZ(i)) - 1.86) < 1e-6);
  }
});

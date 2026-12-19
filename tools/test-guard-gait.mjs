import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { guardStride, captureGait } from '../src/guard-gait.ts';

test('Guards sample opposite foot contacts in the real Walk and Run clips', async () => {
  const file = await readFile(new URL('../public/models/Soldier.glb', import.meta.url));
  // Keep the GLB's actual hierarchy, animations and buffers. Omit textured
  // meshes so this test also works in Node without a WebGL context.
  const size = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + size));
  for (const node of json.nodes) { delete node.mesh; delete node.skin; }
  const bytes = Buffer.from(JSON.stringify(json));
  assert.ok(bytes.length <= size);
  file.fill(32, 20, 20 + size);
  bytes.copy(file, 20);
  const asset = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), '');
  const sample = captureGait(asset);
  assert.ok(sample);
  const points = Array.from({ length: 7 }, () => new Vector3());
  for (const run of [0, .5, 1]) {
    sample(0, run, points);
    const start = points.map(p => p.clone());
    assert.ok(points[2].z > points[1].z + .55);
    sample(.5, run, points);
    assert.ok(points[1].z > points[2].z + .55);
    for (let i=1;i<=120;i++) {
      sample(i/120, run, points);
      assert.ok(points.every(p => Number.isFinite(p.length())));
      assert.ok(points[0].y > .86 && points[0].y < 1.12);
    }
    assert.deepEqual(points,start);
  }
});

test('Distance drives gait, pauses preserve pose, and stationary turns step in place', () => {
  for (const fps of [30, 60, 120]) {
    const gait = guardStride(.1);
    for (let i=0;i<fps;i++) gait.step(1/fps, 1.45, 0);
    assert.ok(Math.abs(gait.phase-.1)<1e-6);
    const phase = gait.phase;
    gait.step(0, 0, 0);
    assert.equal(gait.phase,phase);
    for (let i=0;i<fps;i++) gait.step(1/fps, 0, 0);
    assert.equal(gait.move,0);
    for (let i=0;i<fps/2;i++) gait.step(1/fps, 0, 6);
    assert.ok(gait.move > .5 && gait.phase !== phase);
    for (let i=0;i<fps;i++) gait.step(1/fps, 7, 4);
    assert.equal(gait.run,1);
    assert.ok(gait.bank < -.1);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { HALF, SIZE, inland, constrainFrontier, provinces } from '../src/frontier.ts';
import { encodeFog, decodeFog, mergeFogs } from '../src/map-memory.ts';

test('every mainland region connects to the starting clearing on the exploration grid', () => {
  const n = SIZE / 4;
  const grid = new Uint8Array(n*n);
  const index = (x,z) => Math.floor((z+HALF)/4)*n + Math.floor((x+HALF)/4);
  for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
    if (inland(4*i+2-HALF,4*j+2-HALF) >= 0) grid[j*n+i] = 1;
  }
  const stack = [index(0,0)];
  while (stack.length) {
    const p = stack.pop();
    if (grid[p] !== 1) continue;
    grid[p] = 2;
    stack.push(p-n,p+n,p-1,p+1);
  }
  for (const [id,,x,z] of provinces) assert.equal(grid[index(x,z)],2,id);
  assert.equal(grid.includes(1),false,'isolated explorable cells');
});

test('crossing an irregular edge slides locally, even around concave headlands', () => {
  for (let x=-HALF; x<HALF; x+=2) for (let z=-HALF; z<HALF; z+=2) {
    const d = inland(x,z);
    if (d < -10 || d >= 0) continue;
    const p = {x,z};
    constrainFrontier(p);
    assert.ok(inland(p.x,p.z) >= 0 && Math.hypot(x-p.x,z-p.z)<20, [x,z].join(','));
  }
});

test('old fog stays at its original world coordinates when merged with frontier discoveries', () => {
  const old = new Uint8Array(700*700), n = SIZE/4, offset = (n-700)/2;
  old[0] = 255; old[350*700+370] = 170; old[old.length-1] = 85;
  const fresh = new Uint8Array(n*n);
  fresh[19*n+10] = 255;
  const result = new Uint8Array(n*n);
  assert.ok(decodeFog(mergeFogs(encodeFog(old),encodeFog(fresh),result.length),result));
  assert.equal(result[offset*n+offset],255);
  assert.equal(result[(350+offset)*n+370+offset],170);
  assert.equal(result[(699+offset)*n+699+offset],85);
  assert.equal(result[19*n+10],255);
  assert.equal(result[0],0);
});

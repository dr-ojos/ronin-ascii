import test from 'node:test';
import assert from 'node:assert/strict';
import { planHorde, nextWave } from '../src/hordes.ts';
import { hordeMoves, lunarRing, specialLane } from '../src/horde-moves.ts';
import { attackLanes } from '../src/shiden-techniques.ts';
import { MeshStandardMaterial } from 'three';
import { Sculpt } from '../src/horde-skin.ts';

test('Hordes reserve one boss and keep the total and ranged pressure bounded', () => {
  for (const boss of ['vorag', 'noctiluma']) for (let rank=0;rank<=3;rank++) for (const tier of [.12,.42,.76,1]) {
    const h = planHorde(tier,rank,boss);
    assert.equal(h.waves.length,3);
    assert.equal(h.reserves,h.waves.flat().length);
    assert.equal(h.waves[2][0],boss);
    assert.deepEqual(h.waves.flat().filter(k => ['vorag','noctiluma'].includes(k)),[boss]);
    assert.ok(h.waves.every(w => w.filter(k => k==='acolitoVelo').length<=2));
    let left = h.reserves;
    const first = nextWave(h,left,0);
    assert.ok(first.length>=7);
    assert.equal(nextWave(h,left,35),undefined);
    left -= first.length - 2;
    const second = nextWave(h,left,0);
    assert.ok(second.length + 2 <= 16);
    assert.equal(nextWave(h,h.reserves+3,60),undefined);
    assert.equal(nextWave(h,h.reserves+2,0)[0],boss);
    assert.equal(h.reserves,0);
    assert.equal(nextWave(h,0,60),undefined);
  }
});

test('A fast clear leaves reserves alive until a short breather, with one release per wave', () => {
  const h=planHorde(.3,1,'vorag');
  let survivors=h.reserves;
  for (let i=0;i<3;i++) {
    if(i) assert.equal(nextWave(h,survivors,3.9),undefined);
    survivors-=nextWave(h,survivors,.11).length;
    assert.equal(survivors,h.reserves);
    assert.equal(!survivors,i===2);
  }
});

test('Every radial projectile has its own lane and the eclipse leaves safe ground inside', () => {
  for (const id of ['tripleHowl','wingGale','moonHalo']) {
    const move=hordeMoves[id];
    const lanes=attackLanes(move,.3,()=>false);
    assert.equal(lanes.length,move.fan);
    assert.equal(new Set(lanes.map(l=>l.yaw.toFixed(3))).size,move.fan);
    assert.ok(lanes.some(l=>Math.abs(l.yaw-.3)<.001));
    assert.ok(lanes.every(l=>l.length===move.length));
  }
  assert.ok(hordeMoves.moonEclipse.innerRadius>2);
  assert.ok(hordeMoves.moonEclipse.next.minWindup>1);
});

test('The vault lands at the lock and both special dashes obey the first obstruction', () => {
  const clip = blocked => (yaw, length) => attackLanes({...hordeMoves.calderaVault, length}, yaw, blocked)[0];
  const open = clip(() => false);
  assert.deepEqual(specialLane('vault', 0, 5.1, 10, 0, open), {yaw:0,length:5.25});
  assert.equal(specialLane('vault', 0, 9, 10, 0, clip((x,z) => z>=3)).length,2.75);
  const blocked = clip(x => x>1);
  assert.ok(specialLane('flank', 0, 7, 8.5, 1, open).yaw>0);
  assert.ok(specialLane('flank', 0, 7, 8.5, 1, blocked).yaw<0);
  assert.equal(specialLane('flank', 0, 7, 8.5, 1, clip(()=>true)).length,0);
});

test('Third-phase combos give each hit a warning, with a safe centre before lunar collapse', () => {
  for (const first of [hordeMoves.veilPrison,hordeMoves.calderaRupture]) {
    assert.ok(first.minWindup>=.65 && first.next.minWindup>=.8 && first.next.next.minWindup>=.9);
    assert.ok(first.next.next.recovery>=2 && !first.next.next.next);
  }
  const {radius,next} = hordeMoves.veilPrison.next;
  const points = lunarRing({x:4,z:-3}, .9, radius);
  assert.equal(points.length,6);
  for (const [i,p] of points.entries()) {
    const q=points[(i+1)%points.length];
    assert.ok(Math.hypot(p.x-4,p.z+3)>radius);
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>radius*2);
  }
  assert.equal(next.layout,'single');
  assert.ok(next.radius>radius);
  assert.equal(attackLanes(hordeMoves.calderaRupture.next.next,0,()=>false).length,6);
});

test('Rest-pose geometry is shared but bones and materials are isolated', () => {
  const m=new Sculpt(), hip=m.joint('hip',-1,0,660,0);
  const knee=m.joint('knee',hip,120,920,32);
  m.loft(y=>[hip,knee,(y-660)/480],[[90,660,0,70,74],[120,920,32,56,53],[180,1140,-7,33,42]]);
  const make=m.bake(), a=make(new MeshStandardMaterial()), b=make(new MeshStandardMaterial());
  assert.equal(a.mesh.geometry,b.mesh.geometry);
  assert.notEqual(a.mesh.skeleton,b.mesh.skeleton);
  assert.notEqual(a.mesh.material,b.mesh.material);
  for (const attr of Object.values(a.mesh.geometry.attributes)) assert.ok(attr.array.every(Number.isFinite));
  a.rig.knee.rotation.y=.8;
  assert.equal(b.rig.knee.rotation.y,0);
});

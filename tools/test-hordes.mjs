import test from 'node:test';
import assert from 'node:assert/strict';
import { legionCall, planHorde, planVillageHorde, nextWave, bossCall, pickHordeBoss, HORDE_BOSSES, HORDE_LORDS, HORDE_CAP, CALL_LIMIT } from '../src/hordes.ts';
import { hordeMoves, lordMoves, lunarRing, specialLane } from '../src/horde-moves.ts';
import { attackLanes } from '../src/shiden-techniques.ts';
import { minionMoves, EMBER_DEATH, BANNER } from '../src/horde-minions.ts';
import { MeshStandardMaterial } from 'three';
import { Sculpt } from '../src/horde-skin.ts';

test('Hordes reserve one boss for the last of five waves and keep the field under the cap', () => {
  for (const boss of HORDE_BOSSES) for (let rank=0;rank<=3;rank++) for (const tier of [.12,.42,.76,1]) {
    const h = planHorde(tier,rank,boss);
    assert.equal(h.waves.length,5);
    assert.equal(h.reserves,h.waves.flat().length);
    assert.ok(h.reserves >= 79);
    const last = h.waves.length-1;
    assert.equal(h.waves[last][0],boss);
    assert.deepEqual(h.waves.flat().filter(k => HORDE_BOSSES.includes(k)),[boss]);
    assert.ok(h.waves.every(w => w.filter(k => k==='acolitoVelo').length<=2 && w.length<=HORDE_CAP));
    let left = h.reserves;
    const first = nextWave(h,left,0);
    assert.ok(first.length>=15);
    assert.equal(nextWave(h,left,35),undefined);
    for (let i=1;i<last;i++) {
      left = h.reserves + 3;
      const wave = nextWave(h,left,15);
      assert.ok(wave.length + 3 <= HORDE_CAP);
    }
    assert.equal(nextWave(h,h.reserves+4,60),undefined);
    assert.equal(nextWave(h,h.reserves+3,0)[0],boss);
    assert.equal(h.reserves,0);
    assert.equal(nextWave(h,0,60),undefined);
  }
});

test('A fast clear leaves reserves alive until a short breather, with one release per wave', () => {
  const h=planHorde(.3,1,'vorag');
  let survivors=h.reserves;
  for (let i=0;i<h.waves.length;i++) {
    if(i) assert.equal(nextWave(h,survivors,3.4),undefined);
    survivors-=nextWave(h,survivors,.11).length;
    assert.equal(survivors,h.reserves);
    assert.equal(!survivors,i===h.waves.length-1);
  }
});

test('The boss calls bigger packs faster each phase, bounded by escort room and a total limit', () => {
  const h=planHorde(.5,1,'noctiluma');
  assert.equal(bossCall(h,0,3,60),undefined);   // not before the boss wave
  while (h.reserves) nextWave(h,h.reserves,60);
  assert.equal(bossCall(h,0,1,12),undefined);
  assert.deepEqual(bossCall(h,0,1,1),['desollado','brasero','desollado','desollado']);
  assert.equal(bossCall(h,8,1,60),undefined);    // its escort is already thick
  assert.deepEqual(bossCall(h,0,2,10),['desollado','brasero','tejedorGrieta','desollado','acolitoVelo']);
  const p3=bossCall(h,0,3,8);
  assert.equal(p3.length,6);
  assert.equal(p3.at(-1),'acolitoVelo');
  let total=h.called;
  for (let i=0;i<40;i++) total += bossCall(h,0,3,8)?.length ?? 0;
  assert.equal(total,CALL_LIMIT);
  assert.equal(bossCall(h,0,3,99),undefined);
});

test('Horde foes chain their techniques', () => {
  for (const id of ['packPounce','faultBreach','hellPounce']) {
    const move=hordeMoves[id];
    assert.ok(move.next && move.next.shape==='arc' && move.next.minWindup>=.4);
  }
});

test('Demon hosts still mix castes, while arachnids never recruit demons', () => {
  const castes = ['brasero','heraldo','tejedorGrieta','verdugoInfernal'];
  for (const boss of HORDE_BOSSES) for (const [tier,rank] of [[.1,0],[.6,1],[1,3]]) {
    const {waves} = planHorde(tier,rank,boss);
    const own = HORDE_LORDS[boss].own;
    if (own==='golemBrasa') {
      assert.ok(waves.every(w=>w.includes('golemBrasa') && w.includes('golemAnima')));
      continue;
    }
    if (own === 'arana' || own === 'escorpion') {
      assert.ok(waves.every(w => w.every(k => k === own || k === boss)));
      continue;
    }
    assert.ok(waves.every(w => new Set(w).size >= 4));
    for (const c of castes) assert.ok(waves.flat().includes(c), boss+' lacks '+c);
  }
  assert.ok(minionMoves.hellGuard.parry);
  assert.equal(minionMoves.riftPools.effect,'fire');
  assert.ok(minionMoves.executionCleave.next && minionMoves.bannerSlam.next);
  assert.ok(EMBER_DEATH.delay >= .6 && BANNER.tempo < 1);
  const h = planHorde(.5,1,'vorag');
  while (h.reserves) nextWave(h,h.reserves,60);
  assert.deepEqual(bossCall(h,0,3,8),['desollado','brasero','verdugoInfernal','heraldo','desollado','arieteBasalto']);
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

test('Fourteen lords lead hordes: later ones only far from the shrine, never the same twice in a row', () => {
  assert.equal(HORDE_BOSSES.length,14);
  assert.deepEqual(new Set(HORDE_BOSSES.map(b => HORDE_LORDS[b].host)).size,14);
  for (const roll of [0,.3,.6,.99]) {
    assert.ok(['vorag','noctiluma'].includes(pickHordeBoss(.1,undefined,roll)));
    assert.equal(pickHordeBoss(.1,'vorag',roll),'noctiluma');
  }
  const seen=new Set();
  let last;
  for (let i=0;i<60;i++) {
    const b=pickHordeBoss(1,last,(i*.618)%1);
    assert.notEqual(b,last);
    seen.add(last=b);
  }
  assert.equal(seen.size,14);
  for (const b of HORDE_BOSSES) assert.ok(pickHordeBoss(HORDE_LORDS[b].tier,undefined,.999) && HORDE_LORDS[b].tier<=.5);
});

test('Brood lords appear earlier, are equally frequent by species and never repeat', () => {
  const count = (tier, last) => {
    const counts = { arana: 0, escorpion: 0 };
    for (let i = 0; i < 3200; i++) {
      const boss = pickHordeBoss(tier, last, (i+.5)/3200);
      assert.notEqual(boss, last);
      assert.ok(HORDE_LORDS[boss].tier <= tier);
      const {own} = HORDE_LORDS[boss];
      if (own in counts) counts[own]++;
    }
    return counts;
  };
  assert.deepEqual(count(.1), { arana: 0, escorpion: 0 });
  assert.ok(count(.16).arana > 0 && count(.16).escorpion > 0);
  assert.deepEqual(count(1), { arana: 1000, escorpion: 1000 });
  for (const last of HORDE_BOSSES) {
    const { arana, escorpion } = count(1, last);
    assert.ok(arana + escorpion > 1600);
  }
});

test('Each later lord escorts with its own caste and calls it from the second phase', () => {
  for (const b of ['ulkra','grathul','hielmora','azhrak','karvax','selyth','morveth','nayra']) {
    const h=planHorde(.6,1,b);
    while (h.reserves) nextWave(h,h.reserves,60);
    assert.equal(bossCall(h,0,2,60).at(-1),HORDE_LORDS[b].own);
    assert.ok(h.waves.at(-1).includes(HORDE_LORDS[b].own));
  }
});

test('The later lords chain with a warning on every beat and leave safe ground in their rings', () => {
  const walk=(m,depth=0)=>{
    assert.ok(m.windup>=.55 && m.recovery>=.5 && m.power>0 && m.power<=1.3, m.title);
    if (m.minWindup) assert.ok(m.minWindup>=.48 && m.minWindup<m.windup, m.title);
    if (m.motion==='vault'||m.motion==='flank') assert.equal(m.shape,'charge');
    if (m.shape==='wave' && m.fan) {
      const lanes=attackLanes(m,0,()=>false);
      assert.equal(new Set(lanes.map(l=>l.yaw.toFixed(3))).size,m.fan);
    }
    if (m.layout==='ring') {
      const pts=lunarRing({x:0,z:0},0,m.radius);
      assert.ok(pts.every(p=>Math.hypot(p.x,p.z)>m.radius));
    }
    if (m.next) return walk(m.next,depth+1);
    // the last hit of a long chain leaves a long breath to punish it
    if (depth>=2) assert.ok(m.recovery>=2, m.title);
    return depth;
  };
  for (const [id,m] of Object.entries(lordMoves)) assert.ok(walk(m)<=2, id);
  for (const id of ['mountainFall','whiteCage','heavenSplit','broodFeast','rendFrenzy']) assert.equal(walk(lordMoves[id]),2,id);
  assert.ok(lordMoves.cinderNova.innerRadius>2 && lordMoves.frozenEye.innerRadius>2);
});


test('Iron arrives with six guards and shares one reserve across phases, calls and affixes', () => {
  const rolls = tier => Array.from({ length: 1000 }, (_, i) => pickHordeBoss(tier, undefined, i / 1000));
  assert.ok(!rolls(.399).includes('iron'));
  assert.ok(rolls(.4).includes('iron'));
  for (let i=0; i<1000; i++) assert.notEqual(pickHordeBoss(1, 'iron', i/1000), 'iron');
  const h = planHorde(.65, 2, 'iron');
  const escort = k => k === 'guardiaSombra' || k === 'lanceroSombra';
  assert.deepEqual(h.waves.map(w => w.filter(escort).length), [2, 1, 1, 2, 6]);
  assert.equal(h.waves.at(-1).filter(k => k === 'lanceroSombra').length, 3);
  assert.deepEqual(legionCall(h,0,3), []);
  while(h.reserves) nextWave(h,h.reserves,30);
  assert.equal(legionCall(h,9,4).length, 1);
  assert.equal(bossCall(h,10,3,30), undefined);
  for (let i=0;i<12;i++) {
    const pack = i%2 ? legionCall(h,0,4) : bossCall(h,0,3,30) ?? [];
    assert.ok(pack.every(escort));
  }
  assert.equal(h.called,24);
  assert.deepEqual(legionCall(h,0,1), []);
});

test('Village defenses send two different bosses together after four growing waves', () => {
  for (let rank=0;rank<=3;rank++) for (let i=0;i<60;i++) {
    const {horde:h,second} = planVillageHorde(rank,i/60);
    assert.notEqual(h.boss,second);
    assert.deepEqual(h.waves.map(w=>w.length), [16+rank,17+rank,18+rank,19+rank,8]);
    assert.deepEqual(h.waves.flat().filter(k=>HORDE_BOSSES.includes(k)),[h.boss,second]);
    assert.deepEqual(h.waves.at(-1).slice(0,2),[h.boss,second]);
    assert.equal(h.reserves,h.waves.flat().length);
    for (const wave of h.waves) {
      assert.ok(wave.length<=HORDE_CAP);
      assert.equal(nextWave(h,h.reserves,4),wave);
    }
    assert.equal(h.reserves,0);
    assert.equal(nextWave(h,0,100),undefined);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { shadowGuard, advanceDungeonHorde, BREATHER, hordeRooms, planDungeonHorde, reinforcementSpots, releaseDungeonWave } from '../src/dungeon-waves.ts';

const room = (lz,kinds=['oni']) => ({ id:String(lz), r:13, kinds, lz });

test('The forge keeps the throne sealed across both golem waves and waits for the last survivor', () => {
  const guard = ['mordrath','golemBrasa','golemAnima','golemBrasa','golemBrasa'];
  const h = planDungeonHorde({...room(-358),bossRoom:true},guard,3,false);
  assert.deepEqual(h.waves.map(w=>w.length),[9,12,5]);
  for (const wave of h.waves.slice(0,2)) {
    assert.deepEqual(new Set(wave), new Set(['golemBrasa','golemAnima']));
  }
  assert.equal(h.reserves,17);
  assert.equal(advanceDungeonHorde(h,17,true,.1),'warning');
  assert.equal(advanceDungeonHorde(h,17,true,BREATHER),'ready');
  releaseDungeonWave(h);
  assert.equal(h.reserves,5);
  assert.equal(advanceDungeonHorde(h,6,true,60),undefined);
  assert.equal(advanceDungeonHorde(h,5,true,.1),'warning');
  assert.equal(advanceDungeonHorde(h,5,false,60),undefined);
  assert.equal(advanceDungeonHorde(h,5,true,.1),'warning');
  assert.equal(advanceDungeonHorde(h,5,true,BREATHER),'ready');
  assert.deepEqual(releaseDungeonWave(h),guard);
  assert.equal(h.reserves,0);
  assert.equal(advanceDungeonHorde(h,0,true,60),undefined);
});

test('Mórdrath has a clear landing and his guards flank him even if the player holds the centre', () => {
  const home = {x:0,z:0,r:20};
  const clear = (x,z,margin) => Math.abs(x)+margin<19 && Math.abs(z)+margin<16 && Math.hypot(x,z+7)>margin+1;
  for (const d of [0,4,7.9,8,15]) for (let i=0;i<32;i++) {
    const a = i*Math.PI/16, hero = {x:d*Math.cos(a),z:d*Math.sin(a)};
    const [boss,...guards] = reinforcementSpots(home,hero,[],5,a+.35,clear,true);
    assert.ok(clear(boss.x,boss.z,3.8));
    assert.ok(Math.hypot(boss.x-hero.x,boss.z-hero.z)>=8);
    assert.equal(guards.length,4);
    assert.ok(guards.every(p=>Math.hypot(p.x-boss.x,p.z-boss.z)>=4.5 && Math.hypot(p.x-hero.x,p.z-hero.z)>=5));
  }
  assert.equal(reinforcementSpots(home,home,[],5,0,()=>false,true),undefined);
});

test('Dungeon hordes cover the approach and deep hall without displacing bosses or chest guardians', () => {
  const rooms = [room(-30),room(-140),room(-84),room(-216),room(-240),room(-267),room(-120),room(-65),
    {...room(-21),bossKind:'karvax'},{...room(-330),bossRoom:true}];
  const guardians = new Map([['-140','hannya'],['-216','goriki']]);
  for (const roll of [0,.3,.9,.999]) {
    const chosen = hordeRooms(rooms,guardians,()=>roll);
    assert.equal(chosen.size,5);
    assert.equal(chosen.get('-30'),2);
    assert.equal(chosen.get('-267'),3);
    for (const id of ['-21','-330',...guardians.keys()]) assert.ok(!chosen.has(id));
  }
  assert.equal(hordeRooms(rooms.slice(0,5),guardians).size,3);
  assert.equal(hordeRooms([],guardians).size,0);
});

test('The garrison keeps its elite, each reinforcement pack matches its room and red portals add two', () => {
  const initial = ['raijin','oni','duelista'];
  for (const [seed,lead] of [['oni','escudero'],['espectro','acolitoVelo'],['arana','arana'],['escorpion','arana']]) {
    for (const count of [2,3]) for (const hard of [false,true]) {
      const h = planDungeonHorde(room(-200,[seed]),initial,count,hard,()=>.1);
      assert.deepEqual(h.waves[0],initial);
      assert.equal(h.waves.length,count);
      assert.equal(h.waves.flat().filter(k=>k==='raijin').length,1);
      assert.equal(h.reserves,h.waves.flat().length-initial.length);
      assert.ok(h.waves.at(-1).includes('heraldo'));
      assert.equal(h.waves.at(-1).length,hard ? 10 : 8);
      for (const wave of h.waves.slice(1)) assert.equal(wave[0],lead);
    }
  }
});

test('A dungeon brood stays one species through the last wave, including red portals', () => {
  for (const kind of ['arana','escorpion']) for (const hard of [false,true]) {
    const h = planDungeonHorde(room(-150,[kind,'sombra']),Array(9).fill(kind),3,hard);
    assert.ok(h.waves.flat().every(k=>k===kind));
    assert.deepEqual(h.waves.map(w=>w.length),hard ? [9,9,10] : [9,7,8]);
    assert.equal(h.reserves,hard ? 19 : 15);
  }
});

test('A sweep keeps the room occupied, retreat resets the warning, and no pack is paid twice', () => {
  const h = planDungeonHorde(room(-90),['oni','oni','oni'],3,false,()=>.2);
  assert.equal(advanceDungeonHorde(h,h.reserves+3,true,10),undefined);
  assert.equal(h.countdown,null);
  for (let i=1;i<3;i++) {
    const left=h.reserves;
    assert.equal(advanceDungeonHorde(h,left+2,true,.1),'warning');
    assert.equal(advanceDungeonHorde(h,left,true,1),undefined);
    assert.equal(advanceDungeonHorde(h,left,false,10),undefined);
    assert.equal(advanceDungeonHorde(h,left,true,.1),'warning');
    assert.equal(advanceDungeonHorde(h,left,true,BREATHER-.01),undefined);
    assert.equal(advanceDungeonHorde(h,left,true,.01),'ready');
    assert.equal(h.reserves,left);
    const wave=releaseDungeonWave(h);
    assert.equal(h.reserves,left-wave.length);
    assert.equal(h.released,i+1);
  }
  assert.equal(h.reserves,0);
  assert.equal(advanceDungeonHorde(h,0,true,30),undefined);
});

test('Flanks avoid the player, obstacles and survivors even at the smallest room radius', () => {
  const base = {x:3000,z:-42,r:11}, occupied = [{x:3000,z:-35}];
  for (let i=0;i<36;i++) {
    const angle=i*Math.PI/18;
    const player = {x:3000+7*Math.cos(angle),z:-42+7*Math.sin(angle)};
    const legal = (x,z) => x>2994 && z<-36;
    const spots = reinforcementSpots(base,player,occupied,10,angle,legal);
    assert.equal(spots.length,10);
    for (const p of spots) {
      assert.ok(legal(p.x,p.z));
      assert.ok(Math.hypot(p.x-player.x,p.z-player.z)>=5);
      for (const other of [...occupied,...spots]) if (p!==other) assert.ok(Math.hypot(p.x-other.x,p.z-other.z)>=1.4);
    }
  }
  assert.equal(reinforcementSpots(base,base,[],8,0,()=>false),undefined);
});

test('The crimson army guards the throne until Shiden and his last eight soldiers enter together', () => {
  const h = planDungeonHorde({...room(-342),bossRoom:true}, ['shidenCarmesi', ...shadowGuard(8)], 3, true);
  assert.deepEqual(h.waves.map(w => w.length),[10,12,9]);
  const kinds = h.waves.flat();
  assert.equal(kinds.filter(k=>k==='guardiaSombra').length,15);
  assert.equal(kinds.filter(k=>k==='lanceroSombra').length,15);
  assert.equal(h.reserves,21);
  assert.equal(advanceDungeonHorde(h,23,true,.1),'warning');
  assert.equal(advanceDungeonHorde(h,21,true,BREATHER),'ready');
  assert.deepEqual(releaseDungeonWave(h), shadowGuard(12));
  assert.equal(advanceDungeonHorde(h,10,true,60),undefined);
  assert.equal(advanceDungeonHorde(h,9,true,.1),'warning');
  assert.equal(advanceDungeonHorde(h,9,true,BREATHER),'ready');
  assert.deepEqual(releaseDungeonWave(h), ['shidenCarmesi',...shadowGuard(8)]);
  assert.equal(h.reserves,0);
  assert.equal(advanceDungeonHorde(h,0,true,60),undefined);
});

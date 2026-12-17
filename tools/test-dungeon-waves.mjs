import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDungeonHorde, BREATHER, hordeRooms, planDungeonHorde, reinforcementSpots, releaseDungeonWave } from '../src/dungeon-waves.ts';

const room = (lz,kinds=['oni']) => ({ id:String(lz), r:13, kinds, lz });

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

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { templePrize, advanceTrial, templeArms, templeFights, templeRoster, templeWaves } from '../src/temple-trials.ts';

const guardians = {
  viento:'guardianViento', fuego:'guardianFuego', agua:'guardianAgua', rayo:'guardianRayo', hielo:'yukiOnna'
};

test('The last defender in each wave releases the next rank, even after a retreat', () => {
  for (const [technique, guardian] of Object.entries(guardians)) {
    const place = { technique, guardian };
    const waves = templeWaves(place);
    const camp = { roster:waves.flat(), trial:{ place, wave:0, reserves:10 } };
    for (const [wave, rank] of waves.entries()) {
      const survivors = [...rank];
      assert.equal(camp.trial.wave,wave);
      assert.equal(survivors.length,[7,9,1][wave]);
      while (survivors.length) {
        camp.active = true;
        assert.deepEqual(templeRoster(camp).sort(),[...survivors].sort());
        assert.equal(survivors.includes(guardian),wave===2);
        const fallen = survivors.splice(Math.floor(survivors.length/2),1)[0];
        camp.roster.splice(camp.roster.indexOf(fallen),1);
        const release = !survivors.length && wave<2;
        assert.equal(advanceTrial(camp),release);
        assert.equal(camp.active,!release);
      }
    }
    assert.equal(camp.roster.length,0);
    assert.equal(camp.trial.reserves,0);
  }
});

test('The five weapons have individual colours, readable tells and a fifth attack in the final combo', () => {
  const arms=Object.values(templeArms);
  assert.equal(new Set(arms.map(a=>a.neon)).size,5);
  assert.equal(new Set(arms.map(a=>a.weapon)).size,5);
  const names=new Set();
  for (const [element,phases] of Object.entries(templeFights)) {
    assert.equal(phases.length,3);
    assert.ok(phases[2][0].next);
    const repertoire=new Set();
    for (const move of phases.flat()) {
      for (let beat=move;beat;beat=beat.next) {
        assert.equal(beat.color,templeArms[element].neon);
        assert.ok(beat.title && beat.windup>=beat.minWindup && beat.minWindup>=.7);
        repertoire.add(beat.title);
        names.add(beat.title);
      }
    }
    assert.equal(repertoire.size,5);
  }
  assert.equal(names.size,25);
});

test('The five temple weapons drop independently at 5% and have their own portraits', () => {
  const ids = new Set();
  for (const [technique, guardian] of Object.entries(guardians)) {
    const trial = {place:{technique,guardian},wave:2};
    const arm = templeArms[technique];
    ids.add(arm.id);
    for (const roll of [0,.049999,.05,.999999]) {
      let calls = 0;
      const drop = templePrize(trial,guardian,()=>false,()=>{calls++;return roll;});
      assert.equal(drop,roll < .05 ? arm : undefined);
      assert.equal(calls,1);
    }
    const image = readFileSync(new URL('../public/inventory/armas/'+arm.id+'.webp',import.meta.url));
    assert.equal(image.toString('ascii',8,12),'WEBP');
  }
  assert.equal(ids.size,5);
});

test('Guards, roaming bosses, owned relics and pending pickups do not consume a roll', () => {
  const noRoll = () => assert.fail('unexpected draw');
  for (const [technique,guardian] of Object.entries(guardians)) {
    const place = {technique,guardian};
    const duel = {place,wave:2};
    assert.equal(templePrize(undefined,guardian,()=>false,noRoll),undefined);
    assert.equal(templePrize(duel,'sombra',()=>false,noRoll),undefined);
    for (const wave of [0,1]) {
      assert.equal(templePrize({place,wave},guardian,()=>false,noRoll),undefined);
    }
    assert.equal(templePrize(duel,guardian,id=>id===templeArms[technique].id,noRoll),undefined);
  }
});

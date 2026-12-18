// node --experimental-strip-types --test tools/test-dawn.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { fistMount, orientFist } from '../src/weapon-poses.ts';
import { CORES, FAMILIES, RUNES, commission, quoteDesign } from '../src/dawn-catalogue.ts';
import { createResonance } from '../src/dawn-effects.ts';

test('120 distinct craftable weapons with 480 inscriptions, independent art and stable progress keys', () => {
  const ids = new Set(), names = new Set(), icons = new Set();
  for (const f of FAMILIES) for (const c of CORES) {
    const base = commission(f,c,0);
    names.add(base.name);
    ids.add(base.id);
    const file = readFileSync(new URL('../public/inventory/armas/' + base.id + '.webp', import.meta.url));
    assert.equal(file.toString('ascii',8,12),'WEBP');
    icons.add(file.toString('base64'));
    RUNES.forEach((r,i) => {
      const w = commission(f,c,i);
      assert.equal(w.id,base.id);
      const q = quoteDesign(w.design,false,false);
      assert.equal(q.cost,f.cost+c.cost+r.cost);
      assert.equal(q.level,Math.max(f.level,c.level,r.level));
      assert.equal(q.parts.hierro,f.iron);
      for(const [id,n] of Object.entries(c.parts)) assert.equal(q.parts[id],n+(r.parts[id]??0));
      assert.deepEqual(quoteDesign(w.design,true,false).parts,r.parts);
      assert.equal(quoteDesign(w.design,true,false).cost,r.cost);
      assert.deepEqual(quoteDesign(w.design,true,true),{parts:{},cost:0,level:0});
    });
  }
  assert.deepEqual([ids.size,names.size,icons.size,ids.size*RUNES.length],[120,120,120,480]);
});

test('every core triggers once per cooldown, switching weapons cannot retrigger', () => {
  for(const [i,c] of CORES.entries()) {
    const fx=createResonance(), en={};
    const d=commission(FAMILIES[2],c,1).design;
    assert.equal(fx.trigger(d,en,10,0,'light',0,100),undefined);
    if (i===1) fx.dodge(9);
    assert.equal(fx.trigger(d,en,10,9,['light','light','heavy','light','combined'][i],2,100),1);
    const next=commission(FAMILIES[0],CORES[0],0).design;
    assert.equal(fx.trigger(next,{},15.99,-99,'light',2,100),undefined);
    assert.equal(fx.trigger(next,{},16,-99,'light',2,100),0);
  }
});

test('barriers and personal marks respect caps, expiry and run reset',()=>{
  const fx=createResonance(), en={};
  const cast=(r,t)=>fx.trigger(commission(FAMILIES[1],CORES[0],r).design,en,t,-99,'light',2,200);
  cast(2,0);
  assert.equal(fx.absorb(1,5),0);
  assert.equal(fx.absorb(2,8),5);
  cast(2,6);
  assert.equal(fx.absorb(9,8),8);
  cast(3,12);
  assert.equal(fx.bonus(13,en),1.08);
  assert.equal(fx.bonus(13,{}),1);
  assert.equal(fx.bonus(16,en),1);
  fx.reset();
  assert.equal(fx.bonus(13,en),1);
});

test('claws follow the forearm and ring blades clear both wrists', () => {
  const weapon = { userData: {} };
  for (const family of FAMILIES) {
    weapon.userData.dawnFamily = family.id;
    const input = { weaponForm: family.form, showWeapon: true };
    assert.equal(fistMount(weapon, input), family.id === 'guantes' ? 'guantes' : undefined);
    input.showWeapon = false;
    const mount = fistMount(weapon, input);
    assert.equal(mount, ['guantes','aros'].includes(family.id) ? family.id : undefined);
    if (!mount) continue;
    for (const side of [-1, 1]) {
      const forearm = new Vector3(side*.28, .48, .85).normalize();
      const knuckles = new Vector3(-side*.28, 1, -.15).normalize();
      const rotation = new Quaternion();
      orientFist(rotation, mount, forearm, knuckles);
      const z = new Vector3(0,0,1).applyQuaternion(rotation);
      assert.ok(Math.abs(rotation.length() - 1) < 1e-6);
      if (mount === 'guantes') assert.ok(z.dot(forearm) > .999);
      else {
        assert.ok(z.dot(knuckles.projectOnPlane(forearm).normalize()) > .999);
        assert.ok(new Vector3(1,0,0).applyQuaternion(rotation).dot(forearm) > .999);
      }
    }
  }
});

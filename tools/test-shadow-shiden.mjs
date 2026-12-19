// node --experimental-strip-types --test tools/test-shadow-shiden.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseArt, isShidenShadow, SHADOW_ARTS, PASO_RANGE, CHAIN } from '../src/shadow-shiden-arts.ts';
import { shadowSchools } from '../src/boss-shadow-arts.ts';
import { SHADOW_BLADE, SHADOW_FINISHER, shidenShadowInk } from '../src/shadow-shiden-palette.ts';
import { SHADOW_CYAN } from '../src/shadow-bonds.ts';

test('both Shiden shadows keep cyan through their sword arts and every linked move', () => {
  const cyan = c => (c >> 16) < ((c >> 8) & 255) && (c >> 16) < (c & 255);
  for (const tone of [SHADOW_BLADE, SHADOW_FINISHER]) {
    assert.ok([tone.core, tone.mid, tone.edge, tone.accent].every(cyan));
  }
  for (const kind of ['shidenNeon', 'shidenCarmesi']) {
    for (const part of ['basic', 'duel', 'group', 'finisher']) {
      for (const move of shadowSchools[kind][part].moves) {
        const ink = shidenShadowInk(kind, move);
        assert.equal(ink.glow, SHADOW_CYAN);
        assert.ok(cyan(ink.edge));
        assert.equal(ink.id, kind === 'shidenNeon' ? 'rayo' : move === 'crescent' ? 'hielo' : 'fuego');
        if (ink.id === 'fuego') assert.ok(cyan(ink.smoke));
      }
    }
  }
  assert.equal(shidenShadowInk('yamauba', 'fire'), undefined);
  assert.equal(shidenShadowInk('roninMaldito', 'shadowCut'), undefined);
});

const base = { dist: 2, reach: 3, near: 1, cluster: 1, ready: false, chain: 0 };

test('only the two Shiden forms raise a shadow with these arts', () => {
  assert.ok(isShidenShadow('shidenNeon'));
  assert.ok(isShidenShadow('shidenCarmesi'));
  assert.ok(!isShidenShadow('hannya'));
  assert.ok(!isShidenShadow('shidenHielo'));
  assert.ok(!isShidenShadow(undefined));
});

test('a plain chain: two cuts, then the kesa, and nothing out of reach', () => {
  const arts = Array.from({ length: CHAIN * 2 }, (_, chain) => chooseArt({ ...base, chain }));
  assert.deepEqual(arts, ['corte', 'corte', 'kesa', 'corte', 'corte', 'kesa']);
  assert.equal(chooseArt({ ...base, dist: 5 }), null);
});

test('the field decides the special', () => {
  const ready = { ...base, ready: true };
  assert.equal(chooseArt({ ...ready, near: 4 }), 'eclipse');
  assert.equal(chooseArt({ ...ready, dist: 6 }), 'paso');
  assert.equal(chooseArt({ ...ready, dist: PASO_RANGE + 1 }), null);
  assert.equal(chooseArt({ ...ready, cluster: 3 }), 'filos');
  assert.equal(chooseArt({ ...ready, near: 2 }), 'lunas');
});

test('a special never follows itself', () => {
  const ready = { ...base, ready: true };
  assert.notEqual(chooseArt({ ...ready, near: 4, last: 'eclipse' }), 'eclipse');
  assert.notEqual(chooseArt({ ...ready, dist: 6, last: 'paso' }), 'paso');
  // a lone foe in reach: the specials come in turn
  let last, seen = new Set();
  for (let i = 0; i < 4; i++) {
    const art = chooseArt({ ...ready, last });
    assert.notEqual(art, last);
    seen.add(art);
    last = art;
  }
  assert.deepEqual([...seen].sort(), ['eclipse', 'filos', 'lunas', 'paso']);
});

test('every art gathers before it lands and leaves an opening after', () => {
  for (const [name, a] of Object.entries(SHADOW_ARTS)) {
    assert.ok(a.windup > 0 && a.strike > 0 && a.recovery > 0, name);
    if (a.special) {
      assert.ok(a.title, name);
      assert.ok(a.windup >= .35 && a.recovery >= .8, name);
    }
  }
});

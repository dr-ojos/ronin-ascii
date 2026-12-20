import test from 'node:test';
import assert from 'node:assert/strict';
import { frozenJaws, isAmbush, lycaonMoves } from '../src/lycaon-moves.ts';
import { inArc } from '../src/dungeon-bosses.ts';
import { eclipseHit } from '../src/eclipse-duel.ts';
import { eventPower, refreshEventPower } from '../src/event-balance.ts';
import { thunderReprisal } from '../src/wezaemon-moves.ts';

const links = move => {
  const chain = [];
  while (move) {
    assert.ok(!chain.includes(move), 'cyclic attack');
    chain.push(move);
    move = move.next;
  }
  return chain;
};

test('ice teeth lock two rows around a traversable lane at any heading', () => {
  const target = {x: 23, z: -30}, {radius} = lycaonMoves.supremoJaws;
  for (const yaw of [0, .47, Math.PI, -1.8]) {
    const sites = frozenJaws(target, yaw, radius);
    assert.equal(sites.length, 8);
    const offset = p => (p.x-target.x)*Math.cos(yaw) - (p.z-target.z)*Math.sin(yaw);
    for (let i = 0; i < sites.length; i+=2) {
      assert.ok(offset(sites[i]) < -radius && offset(sites[i+1]) > radius);
      assert.ok(Math.abs(offset(sites[i]) + offset(sites[i+1])) < 1e-9);
      if (i) {
        assert.ok(offset(sites[i+1]) < offset(sites[i-1]));
        assert.ok(Math.hypot(sites[i].x-sites[i-2].x, sites[i].z-sites[i-2].z) < 2*radius);
      }
    }
  }
});

test('the final hunt changes safe zones and leaves a punish window after six tells', () => {
  const chain = links(lycaonMoves.supremoFinale);
  assert.deepEqual(chain.map(m=>m.shape), ['zones','charge','arc','wave','arc','arc']);
  assert.equal(chain[1].motion, 'vault');
  assert.ok(chain[2].parry && chain[3].fan === 7);
  for (const move of chain) assert.ok(move.title && move.minWindup >= .6);
  const [slam, ring] = chain.slice(-2);
  for (const [d,inside] of [[2,true],[7,false]]) {
    assert.equal(inArc(slam,0,0,d), inside);
    assert.equal(inArc(ring,0,0,d), !inside);
  }
  assert.ok(ring.exhaustion >= 1 && !chain.slice(0,-1).some(m=>m.exhaustion));
  assert.equal(lycaonMoves.supremoFlank.motion, 'flank');
  assert.equal(links(lycaonMoves.supremoPack).length, 4);
});

test('each veil keeps the original warning and adds one link per supreme phase', () => {
  const moves = [lycaonMoves.supremoAmbush, lycaonMoves.supremoVeilHunt, lycaonMoves.supremoVeilEclipse];
  for (const [phase, move] of moves.entries()) {
    assert.ok(isAmbush(move));
    assert.equal(move.windup, lycaonMoves.lycaonAmbush.windup);
    assert.equal(links(move).length, phase+1);
  }
  assert.equal(links(lycaonMoves.lycaonAmbush).length, 1);
  assert.equal(eclipseHit({kind:'lycaonSupremo'},500,500),130);
  assert.equal(eclipseHit({kind:'lycaon'},500,500),500);
});

test('the white guardian gains life once above 70, independently of shared duel scaling', () => {
  const power = (kind,lv) => eventPower('wezaemon',lv,7,kind);
  for (const lv of [70,71,105]) {
    const base = power('wezaemonOscuro',lv);
    assert.deepEqual(power('xiakeMaldito',lv),base);
    assert.equal(power('wezaemon',lv).hp,base.hp*(lv > 70 ? 1.25 : 1));
  }
  const en = {kind:'wezaemon', eventPower:power('wezaemon',70), state:'chase',
    hp:500, maxHp:1000, speed:6, dmg:90, stagger:50, staggerNeed:100};
  refreshEventPower(en,71,7);
  const max = en.maxHp;
  assert.ok(max > 1250);
  refreshEventPower(en,71,7);
  assert.equal(en.maxHp,max);
  assert.equal(en.hp/en.maxHp,.5);
  assert.equal(en.stagger/en.staggerNeed,.5);
});

test('white bonus scales to 105, caps the added damage, and reprisal cannot loop', () => {
  const hit = (lv,dmg) => eclipseHit({kind:'wezaemon',eventPower:{lv}},dmg,500);
  assert.equal(hit(70,20),20);
  assert.equal(hit(71,20),25);
  assert.equal(hit(105,20),31);
  assert.equal(hit(130,20),31);
  assert.equal(hit(105,200),230);
  assert.deepEqual(links(thunderReprisal).map(m=>m.shape), ['arc','zones']);
  assert.ok(links(thunderReprisal).every(m=>!m.parry && m.minWindup>=.6));
});

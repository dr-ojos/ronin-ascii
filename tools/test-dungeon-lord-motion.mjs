import test from 'node:test';
import assert from 'node:assert/strict';
import { LordMotion } from '../src/dungeon-lord-motion.ts';

test('A phase jump opens the crest once and settles at the same speed across frame rates',()=>{
  for(const fps of [30,60,120]){
    const m=new LordMotion();
    for(let i=0;i<fps/3;i++)m.update(1/fps,4,'idle',0,false);
    assert.ok(Math.abs(m.rage-3*(1-Math.exp(-2)))<1e-6);
    assert.ok(m.rise>.95);
    for(let i=0;i<fps;i++)m.update(1/fps,4,'idle',0,false);
    assert.equal(m.flash,0);
    assert.ok(m.rage>2.99);
    m.update(1/fps,1,'idle',0,false);
    assert.equal(m.rage,0);
    assert.equal(m.rise,0);
  }
});

test('Charge, strike and interruption have different recoil and light cues',()=>{
  const m=new LordMotion();
  for(let i=0;i<30;i++)m.update(1/60,2,'windup',1,false);
  assert.ok(m.load>.99);
  m.update(1/60,2,'strike',0,false);
  assert.equal(m.release,1);
  assert.equal(m.rise,0);
  m.update(1/60,2,'strike',.5,false);
  assert.equal(m.release,.5);
  for(let i=0;i<30;i++)m.update(1/60,2,'windup',1,true);
  assert.ok(m.load<.001 && m.stun>.95);
  assert.equal(m.release,0);
  assert.equal(m.rise,0);
});

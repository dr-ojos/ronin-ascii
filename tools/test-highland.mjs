import test from 'node:test';
import assert from 'node:assert/strict';
import { START,RUN,ascent,ridgePoint,localPoint,passAt,mountain } from '../src/highland.ts';
import { realms,realmMoves } from '../src/realms.ts';
test('all eight guardians have exclusive guards and combos',()=>{
  const ids=realms.flatMap(r=>r.ids);
  assert.equal(new Set(ids).size,24);
  assert.equal(new Set(realms.map(r=>r.bodies[0])).size,8);
  for(const {ids:[b,g,s]} of realms){
    assert.ok(realmMoves[b+'_signature'].next);
    assert.ok(realmMoves[g+'_blade']&&realmMoves[s+'_spell']);
  }
});
test('the path passes through every alternating cut and climbs continuously',()=>{
  for(let levels=2;levels<=5;levels++)for(const sign of [-1,1]){
    const s={x:110,z:-3124,ry:levels*.732,i:levels,levels,width:39,sign,foot:START+RUN*levels,rise:12};
    const height=levels*s.rise;
    const path=ascent(s);
    let y=0;
    for(const [x,z] of path){
      const [u,v]=localPoint(s,x,z),h=mountain(s,u,v,0,height);
      assert.ok(h>=y-1e-4 && h-y<1.3);
      y=h;
    }
    assert.equal(y,height);
    for(let j=0;j<levels;j++){
      const [x,z]=ridgePoint(s,passAt(s,j),START+RUN*(j+.5));
      assert.ok(path.some(([u,v])=>Math.hypot(u-x,v-z)<.01));
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Group, Vector3 } from 'three';
import { mordrathMotion, TITAN_LEAP_HEIGHT } from '../src/mordrath-motion.ts';
import { titanMoves } from '../src/mordrath.ts';

// Bind offsets from the titan's lower body. The upper body only needs
// the named joints to exercise the attack timeline without a renderer.
function rigForTest(){
  const root=new Group(), mesh=new Group(), rig={};
  root.add(mesh); root.scale.setScalar(2.85);
  function joint(name,parent=mesh,x=0,y=0,z=0){
    const bone=rig[name]=new Bone();
    bone.position.set(x,y,z);
    parent.add(bone);
    return bone;
  }
  const pelvis=joint('root',mesh,0,.95);
  for(const side of [-1,1]){
    const thigh=joint('hip'+side,pelvis,.24*side);
    const knee=joint('shin'+side,thigh,.054*side,-.4275,.049);
    joint('foot'+side,knee,.018*side,-.3645,-.043);
    for(const key of ['clav','arm','elbow','fist','fingers','gate','captive'])joint(key+side);
  }
  for(const key of ['waist','chest','neck','mask','jaw','heart','tabard','claw0','claw1','claw2','claw3'])joint(key);
  const update=mordrathMotion(root,rig);
  function frame(dt,o){
    const {air}=update(dt,{moving:0,speed:0,state:'idle',...o});
    mesh.position.y=air;
    root.updateMatrixWorld(true);
    return air;
  }
  return {root,rig,frame};
}

test('Mórdrath plants one boot through each walking stride and alternates the load',()=>{
  for(const fps of [30,60,120]){
    const {root,rig,frame}=rigForTest();
    const feet=[rig.foot1,rig['foot-1']];
    const last=feet.map(()=>new Vector3()),contacts=[];
    for(let i=0;i<fps*4;i++){
      root.position.z=3.8*i/fps;
      frame(1/fps,{moving:1,speed:3.8});
      const travel=feet.map((foot,j)=>{
        const p=foot.getWorldPosition(new Vector3());
        const distance=p.distanceTo(last[j]);
        last[j].copy(p);
        if(foot.userData.contact){
          contacts.push(j);
          foot.userData.contact=0;
        }
        return distance;
      });
      if(i>0)assert.ok(Math.min(...travel)<.001,'both boots slid at '+fps+' fps on frame '+i);
    }
    assert.ok(contacts.length>=8 && contacts.every((s,i)=>s!==contacts[i-1]));
  }
});

test('Only the vault takes both feet off the ground, with compression on landing',()=>{
  for(const move of [...Object.values(titanMoves),titanMoves.titanEclipse.next,titanMoves.titanEclipse.next.next]){
    const {frame,rig}=rigForTest();
    const sample=(state,progress)=>frame(1/60,{state,progress,move,motion:move.motion});
    for(let i=0;i<60;i++)assert.equal(sample('windup',i/60),0);
    let peak=0;
    for(let i=0;i<=36;i++)peak=Math.max(peak,sample('strike',i/36));
    assert.equal(peak,move.motion==='vault'?TITAN_LEAP_HEIGHT:0);
    frame(1/60,{});
    if(move.motion==='vault')assert.ok(rig.root.position.y<.83);
    for(let i=0;i<90;i++)frame(1/60,{});
    assert.ok(rig.root.position.y>.85);
    assert.ok(Object.values(rig).every(b=>b.matrixWorld.elements.every(Number.isFinite)));
  }
});

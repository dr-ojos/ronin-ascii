import * as T from 'three';
import { dressTempleKnight } from './temple-knight';
import { forgeTempleWeapon } from './temple-weapons';
import type { TempleArm } from './temple-trials';
import { ironCut, ironStep, ironStride } from './iron-motion';
import { forgeIron, socket } from './iron-forge';
import type { EnemyModel, EnemyKind } from './types';
import { warningDisc } from './ground-warning';
import { NOISE_GLSL } from './vfx-art';

const V = T.Vector3, {smoothstep, damp, clamp} = T.MathUtils;

// Aim rigid upper and lower plates independently. Pole fixes the plane of
// the elbow/knee; the grip and the boot stay at the requested contact.
function limb(parent:T.Group, length:number, plateLength=length) {
  const upper=socket(parent), lower=socket(parent), tip=socket(parent);
  const axis=new V(), bend=new V(), v=new V();
  function point(segment:T.Group, a:T.Vector3, b:T.Vector3) {
    v.subVectors(b,a);
    const d=Math.max(.001,v.length());
    segment.position.copy(a);
    segment.rotation.set(Math.atan2(-v.z,-v.y),0,Math.asin(clamp(v.x/d,-1,1)));
    segment.scale.y=d/plateLength;
  }
  const mid=new V();
  function solve(start:T.Vector3, target:T.Vector3, pole:T.Vector3) {
    axis.subVectors(target,start);
    const d=axis.length();
    axis.normalize();
    bend.copy(pole).addScaledVector(axis,-axis.dot(pole)).normalize();
    mid.lerpVectors(start,target,.5).addScaledVector(bend,Math.sqrt(Math.max(.0004,length*length-d*d*.25)));
    point(upper,start,mid);
    point(lower,mid,target);
    tip.position.copy(target);
  }
  return {upper,lower,tip,solve};
}

export type IronKind = 'iron' | 'ironMaldito';
export const isIron = (kind: EnemyKind): kind is IronKind => kind === 'iron' || kind === 'ironMaldito';

export function createIron(kind: IronKind = 'iron', armament?: TempleArm):EnemyModel {
  const cursed = kind === 'ironMaldito';
  const root=new T.Group(), hips=socket(root), chest=socket(hips), head=socket(chest,0,.771,.018);
  root.name=cursed ? 'Iron Maldito' : 'Iron';
  root.userData.solidHunter=true;
  const neon=armament?.neon;
  const ring=warningDisc(neon ?? (cursed ? 0xff4812 : 0x28eaff));ring.position.y=.05;root.add(ring);
  const art=forgeIron(cursed,neon);
  const {shell,plate,seam,black,steel,bevel,deep,joint,trim,mesh}=art;
  // The helmet fits the new neck independently of the crown of fire.
  head.scale.set(.78,.815,.79);
  chest.scale.set(.94,1.068,.98);
  art.helmet(head);
  art.cuirass(chest);
  shell(hips,black,[[-.145,.143,.118],[-.078,.24,.189],[.05,.238,.176],[.08,.187,.151]]);
  shell(hips,steel,[[.009,.241,.189],[.025,.249,.194],[.072,.231,.186]]);
  plate(hips,black,[[0,.116],[.129,.048],[0,-.125],[-.129,.048]],.188,.022);
  seam(hips,trim,[[-.106,.051,.218],[0,-.066,.224],[.106,.051,.218]],.005);
  const apron=socket(hips,0,-.066,.158);
  apron.scale.y=1.2;
  plate(apron,joint,[[-.1,0],[.1,0],[.093,-.328],[.052,-.298],[0,-.46],[-.044,-.367],[-.103,-.398]],0,.013);
  seam(apron,steel,[[-.07,-.007,.022],[-.063,-.209,.022],[0,-.415,.022]],.005);

  const fire=mesh(head,new T.PlaneGeometry(.9,.98),new T.ShaderMaterial({
    defines: neon ? { TEMPLE: 1 } : cursed ? { CURSED: 1 } : {},
    uniforms:{time:art.clock,power:art.charge,hue:{value:new T.Color(neon)}},depthWrite:false,transparent:true,side:T.DoubleSide,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
        c.xy+=position.xy*length(modelViewMatrix[0].xyz);
        c.z-=.048;
        gl_Position=projectionMatrix*c;
      }`,
    fragmentShader:`
      ${NOISE_GLSL}
      uniform float time,power; uniform vec3 hue;
      varying vec2 p;
      void main(){
        vec2 uv=p-vec2(.5,.37);
        float n=vnoise(p*vec2(11.,5.)-vec2(0.,time*3.3));
        float f=vnoise(vec2(uv.x*18.+n*2.,uv.y*8.-time*5.));
        float d=length(uv*vec2(1.,.93));
        float edge=.317+.028*power+.09*(n-.5)+.09*(f-.5)
            +max(0.,uv.y)*(.13+f*.49)-.54*abs(uv.x)*max(0.,uv.y);
        edge-=.11*smoothstep(.64,.97,p.y);
        float a=(1.-smoothstep(edge-.066,edge+.01,d))*(1.-smoothstep(.7,.97,p.y));
        a*=smoothstep(.015,.18,p.y)*smoothstep(.0,.06,min(p.x,1.-p.x));
        #ifdef TEMPLE
        vec3 rgb=hue*(.48+.72*smoothstep(0.,.15,edge-d))+vec3(.58)*smoothstep(.09,.26,edge-d);
        #elif defined(CURSED)
        vec3 rgb=mix(vec3(.84,.004,.007),vec3(1.,.20,.005),smoothstep(0.,.13,edge-d));
        rgb+=vec3(.03,.36,.08)*smoothstep(.09,.24,edge-d);
        #else
        vec3 rgb=mix(vec3(.05,.18,.97),vec3(.05,1.,1.),smoothstep(0.,.11,edge-d));
        rgb+=vec3(.61,.22,.08)*smoothstep(.07,.25,edge-d);
        #endif
        gl_FragColor=vec4(rgb,a*.92);
      }`
  }),0,.02,-.033);
  fire.name='iron-soul-fire';fire.removeFromParent(); // Attach after registering the armour for shadows.
  fire.frustumCulled=false;
  const axe=new T.Group(), shield=new T.Group();
  const animateChain=armament && forgeTempleWeapon(art,axe,armament.weapon);
  if (!armament) art.axe(axe);
  art.shield(shield);
  // Compress only the depth of the layered rim. Keep the back against the fist.
  shield.scale.set(.875,1.035,.34);
  shield.position.y=-.064;

  const limbs=[-1,1].map(s=>{
    const leg=limb(root,.613,.466), arm=limb(chest,.355,.342);
    const {upper:thigh,lower:shin,tip:boot}=leg;
    // Leave the feet and poleyn at their original width as the leg extends.
    thigh.scale.x=.9;
    shin.scale.x=.91;
    shell(thigh,black,[[-.48,.082,.093],[-.395,.12,.122],[-.19,.16,.166],[-.08,.16,.156],[.052,.114,.1]]);
    for(let i=0;i<2;i++){
      const cap=art.mirror(thigh,s,0,-.123*i,0);
      plate(cap,i?black:steel,[[-.086,.002],[.063,.1],[.176,.116],[.185,-.113],[.079,-.222],[-.097,-.142]],.114,.021);
      seam(cap,i?bevel:deep,[[-.077,-.123,.146],[.05,-.175,.146],[.163,-.091,.146]],.006);
    }
    shell(shin,joint,[[-.46,.062,.067],[-.184,.089,.101],[0,.086,.087]]);
    shell(shin,steel,[[-.392,.075,.083],[-.29,.094,.096],[-.12,.124,.133],[-.03,.106,.115]]);
    for(let i=0;i<3;i++){
      const piece=socket(shin,0,-.103*i,.114-i*.013);
      piece.scale.x=1-.12*i;
      plate(piece,black,[[-.115,.038],[0,.099],[.115,.038],[.091,-.084],[0,-.18],[-.091,-.084]],0,.025,.009);
      seam(piece,i===0?trim:deep,[[-.083,-.072,.039],[0,-.141,.039],[.083,-.072,.039]],.004);
    }
    shell(boot,black,[[-.095,0,0],[-.092,.098,.192,.061],[-.052,.104,.201,.06],[.026,.091,.13,.015],[.097,.067,.083],[.1,0,0]]);
    const toe=art.mirror(boot,s);
    art.horn(toe,[[.04,-.044,.124],[.071,-.057,.224],[.114,-.084,.307]],.043,steel);
    seam(toe,deep,[[.099,-.061,.017],[.097,-.023,.093],[.079,-.032,.202]],.004);
    for(let i=0;i<3;i++)seam(boot,i?steel:bevel,[[-.086,-.062,.182-i*.045],[0,-.018+i*.026,.205-i*.051],[.086,-.062,.182-i*.045]],.009);
    const armStart=new V(.341*s,.528,0), elbowPole=new V(.55*s,-1,-.58);
    shell(arm.upper,black,[[-.38,.07,.078],[-.3,.105,.098],[-.16,.132,.122],[.03,.117,.098]]);
    art.pauldron(art.mirror(arm.upper,s));
    shell(arm.lower,joint,[[-.36,.064,.059],[-.12,.103,.11],[.06,.08,.075]]);
    for(let j=0;j<3;j++){
      const y=-.304+.09*j, w=.081+.017*j;
      shell(arm.lower,j===1?steel:black,[[y,w-.014,w-.014],[y+.109,w+.021,w+.021],[y+.125,w,w]]);
      shell(arm.lower,deep,[[y+.093,w+.025,w+.025],[y+.101,w+.024,w+.024]]);
    }
    shell(arm.tip,black,[[-.093,.034,.049],[-.071,.077,.081],[.056,.071,.082],[.084,.045,.05]]);
    if(s<0){
      arm.tip.add(axe);
      for(let i=0;i<4;i++){
        mesh(arm.tip,new T.CapsuleGeometry(.018,.047,4,9),trim,-.019,.049-i*.035,.083).rotation.z=Math.PI/2;
      }
      mesh(arm.tip,new T.CapsuleGeometry(.021,.041,4,9),deep,.032,.027,.051).rotation.z=-.56;
    }else{
      arm.tip.add(shield);
      shield.position.z=.111;
    }
    return {s,arm,leg,armStart,elbowPole,anchor:new V(),pinned:false,legStart:new V(),foot:new V(),hand:new V(),kneePole:new V(.29*s,0,1)};
  });

  const regalia=armament && dressTempleKnight(art,armament,head,chest,hips,shield,limbs.map(l=>l.arm.upper));

  // Measure travel after collisions. AI speed alone includes blocked charges and
  // smoothing after a stop, and misses lateral footwork around the target.
  const previous=new V(), contact=new V(), up=new V(0,1,0);
  const torso=new T.Quaternion(), counterTurn=new T.Quaternion();
  let sampled=false, cycle=0, stride=2, run=0, lateral=0, forward=1;
  let elapsed=0, stagger=0, guard=false, rush=false, sweep=false, vault=false;
  let thrust=false;
  let lift=0, chop=0, arc=0, brace=0, bash=0, drive=0, follow=0, stance=0;
  function update(dt:number,o:Parameters<EnemyModel['update']>[1]) {
    if (dt>0 && !fire.parent) head.add(fire);
    elapsed+=dt;
    const dx=root.position.x-previous.x, dz=root.position.z-previous.z;
    previous.copy(root.position);
    const distance=Math.hypot(dx,dz), travel=distance/root.scale.x;
    const moving=sampled && dt>0 && travel>.001 && travel<Math.min(1.6,dt*28) && o.moving>.001;
    sampled=dt>0;
    const speed=moving ? travel/dt : 0;
    if(moving) {
      stride=ironStride(speed);
      cycle=(cycle+travel/stride)%1;
      const yaw=root.rotation.y, co=Math.cos(yaw), si=Math.sin(yaw);
      lateral=(dx*co-dz*si)/distance;
      forward=(dz*co+dx*si)/distance;
    }
    run=damp(run,moving?1:0,moving?35:15,dt);
    const sprint=smoothstep(stride,2.5,4.6);
    const rhythm=cycle*2*Math.PI, gait=Math.cos(rhythm+.32)*run;
    const bounce=Math.sin(2*rhythm-.56)*run;

    // Select on windup only: at contact the next warning may already exist.
    const wind=o.state==='windup', hit=o.state==='strike', p=clamp(o.progress??0,0,1);
    if(wind) {
      rush=o.style==='charge'||o.move?.shape==='charge';
      thrust=armament?.weapon==='spear' && (rush || (o.move?.shape==='arc' && (o.move.angle??1)<.7));
      vault=rush && o.motion==='vault';
      guard=(rush&&!thrust)||!!o.move?.parry;
      sweep=!guard && (o.move?.shape==='wave' || ((o.move?.angle??0)>1.8 && (!!armament || !o.move?.innerRadius) && o.motion!=='crush'));
    }
    const jump=vault && hit ? 4*p*(1-p) : 0;
    const load=wind?smoothstep(p,0,.62):0;
    // Accelerate before the hit frame. Carry the axe past the impact point,
    // then let the shoulders and shield settle before the next windup.
    const release=wind?smoothstep(p,.66,.99):hit?1:0;
    const ready=load*(1-release), swing=release*(hit&&guard?1-.25*smoothstep(p,.55,1):1);
    const rate=wind||hit?39:8;
    lift=damp(lift,!guard&&!sweep?ready:0,rate,dt);
    chop=damp(chop,!guard&&!sweep?swing:0,rate,dt);
    arc=damp(arc,sweep?swing:0,rate,dt);
    stance=damp(stance,sweep?ready:0,rate,dt);
    brace=damp(brace,guard?ready:0,rate,dt);
    bash=damp(bash,guard&&!rush?swing:0,rate,dt);
    drive=damp(drive,rush?swing:0,rate,dt);
    follow=damp(follow,hit&&!guard?smoothstep(p,0,.48):0,hit?28:9,dt);
    stagger=damp(stagger,o.dazed?1:0,11,dt);
    const breath=Math.sin(elapsed*2.25), readyAxe=lift+stance, attack=chop+arc;
    const block=brace+bash+drive, weight=readyAxe+attack+block;
    const impact=(o.hit?.weight??0);
    art.clock.value=elapsed;
    art.charge.value=clamp(.12*((o.phase??1)-1)+weight*.87+follow*.22,0,1);

    hips.position.set(.046*gait-.073*readyAxe+.058*attack+.047*block,
      1.306-.102*run-.058*bounce-.112*weight-.07*chop-.045*follow-.19*stagger+1.47*jump,
      -.097*readyAxe+.135*attack+.116*bash+.04*drive);
    hips.rotation.y=-.16*gait-.28*readyAxe+.34*chop+.57*arc-.27*block;
    chest.rotation.set(.046+.012*breath+.18*run+.29*chop+.1*arc-.21*lift+.16*block+.1*follow+.49*stagger+(o.hit?.z??0)*impact*.15,
      .29*gait-.36*lift-.65*stance+.35*chop+.27*arc+.29*arc*follow-.23*brace-.46*bash-.15*drive,
      -.056*gait+.15*lift-.16*chop-.12*arc+.08*block-(o.hit?.x??0)*impact*.26);
    head.rotation.set(-.055-.17*run-.18*chop+.11*lift+stagger*.3,clamp(o.look??0,-.5,.5)-(hips.rotation.y+chest.rotation.y)*.62,-.068*lift);
    apron.rotation.x=-.17-.38*run-.16*bounce-.22*weight;
    for(const limb of limbs) {
      const {s,arm,leg,armStart,elbowPole,legStart,foot,hand,kneePole,anchor}=limb;
      const step=ironStep((cycle+(s<0?.5:0))%1,stride);
      const walk=run*(1-jump), reach=step.reach*walk;
      const plant=moving && step.planted && !jump;
      // Keep the rear sole down. Only the leading foot steps into a blow.
      const lead=clamp(s<0 ? readyAxe+attack : block,0,1);
      const footLift=.109*Math.sin(Math.PI*lead)*(1-walk);
      foot.set(s*(.281+.085*lead-.088*walk)+lateral*reach,
        .096+step.lift*walk+.26*jump+footLift, forward*reach+(s*.094+(s<0?.49:.28)*lead)*(1-walk)+s*.3*jump);
      if(plant) {
        // Lock in world space through turns; discard a stale pin on a teleport.
        if(limb.pinned) {
          contact.copy(anchor).sub(root.position).applyAxisAngle(up,-root.rotation.y).divideScalar(root.scale.x);
          if(Math.hypot(foot.x-contact.x,foot.z-contact.z)<.48) {
            foot.x=contact.x; foot.z=contact.z;
          }
        }
        anchor.copy(foot).multiplyScalar(root.scale.x).applyAxisAngle(up,root.rotation.y).add(root.position);
      }
      limb.pinned=plant;
      legStart.set(s*.147,0,0).applyQuaternion(hips.quaternion).add(hips.position);
      leg.solve(legStart,foot,kneePole);
      leg.tip.rotation.set(step.pitch*walk+.48*jump,s*(.23-.16*walk)+.28*lateral*walk,0,'YXZ');
      if(s<0){
        // A high backswing cuts down through the centre. A sweep instead
        // carries the edge across the body in a broad, waist-high arc.
        const swingArm=gait*(1-.72*weight);
        hand.set(-.66+.025*breath+.24*lift+.18*chop-.12*stance+.21*arc,
          .083+.018*breath+(.17+.08*sprint)*run+.82*lift+.27*chop+.28*stance+.28*arc-.16*chop*follow,
          .268+.28*swingArm-.38*lift+.35*chop-.1*stance+.39*arc-.32*block);
        const cutting=clamp(readyAxe+attack,0,1);
        const releaseT=attack/Math.max(cutting,.001);
        const cut=ironCut(sweep,releaseT,follow);
        if (thrust) {
          hand.x+=.16*lift;
          hand.y-=.63*lift+.19*chop;
          hand.z+=.18*chop;
          cut.pitch=1.42+.18*releaseT+.08*follow;
          cut.yaw=.34-.29*releaseT;
        }
        // Cancel the trunk rotation in the grip, leaving the shoulders free
        // to drive the blow without turning the flat of the axe into it.
        torso.multiplyQuaternions(hips.quaternion,chest.quaternion).invert();
        counterTurn.identity().slerp(torso,cutting);
        arm.tip.rotation.set(
          (-.055+.46*swingArm+.36*block)*(1-cutting)+cut.pitch*cutting,
          cut.yaw*cutting, (.157+.13*run-.29*block)*(1-cutting),'YXZ');
        arm.tip.rotateY(.18*(1-cutting)+cut.roll*cutting);
        arm.tip.quaternion.premultiply(counterTurn);
        // Slide down the wrapped grip to clear the trailing end past the ribs.
        axe.position.y=armament ? (thrust ? .35 : .17)*cutting : .44*cutting;
        animateChain?.(elapsed,cutting,releaseT,follow);
      }else{
        const blocking=(o.fighting ? .13 : 0)*(1-weight);
        hand.set(.685-blocking-.31*block+.044*attack,.039+.016*breath+.206*block+.135*run-.077*lift,
          .306-.163*gait+.103*brace+.404*bash+.241*drive-.27*attack-.17*readyAxe);
        arm.tip.rotation.set(-.052-.09*gait-.215*bash-.17*drive,.23+.21*block+.38*attack,-.077+.11*block-.06*gait);
      }
      arm.solve(armStart,hand,elbowPole);
    }
    regalia?.update(dt,run,root.position.y);
  }
  update(0,{state:'idle',moving:0,speed:0});
  return {root,ring,shield,update,
    setFlash(v){
      for(const mat of [black,steel,bevel]) {
        mat.emissive.setHex(mat===bevel ? art.edgeGlow : art.plateGlow).lerp(white,v);
      }
    },
    dispose(){ regalia?.dispose(); art.dispose(); fire.material.dispose(); ring.material.dispose(); }
  };
}
const white = new T.Color(0xfff0df);

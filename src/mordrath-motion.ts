import { Bone, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { EnemyModel } from './types';

type Input = Parameters<EnemyModel['update']>[1];
type Action = 'claw' | 'hammer' | 'rift' | 'chorus' | 'rush' | 'leap' | 'nova' | 'collapse';
const { clamp, damp, smoothstep: ease, lerp } = MathUtils;
const { sin, cos, abs, min, max, sqrt, PI } = Math;
const up = new Vector3(0,1,0);
const wrap = (a:number) => Math.atan2(sin(a),cos(a));

function technique(o:Input):Action {
  if (o.motion==='vault') return 'leap';
  if (o.style==='charge' || o.move?.shape==='charge') return 'rush';
  if (o.move?.shape==='zones') return 'rift';
  if (o.move?.shape==='wave') return 'chorus';
  if (o.move?.innerRadius) return 'nova';
  if (o.move?.angle===PI) return 'collapse';
  return o.move?.pull ? 'claw' : 'hammer';
}

// A planted foot stays fixed in the world as the body translates and turns.
// Work in unscaled actor space so the same solver works in the bestiary.
function leg(rig:Record<string,Bone>,side:number) {
  const hip=rig['hip'+side], shin=rig['shin'+side], foot=rig['foot'+side];
  const thigh=shin.position.clone().normalize(), calf=foot.position.clone().normalize();
  const a=shin.position.length(), b=foot.position.length();
  const ankle=new Vector3(), socket=new Vector3(), dir=new Vector3(), pole=new Vector3();
  const upper=new Vector3(), lower=new Vector3(), inv=new Quaternion(), local=new Quaternion();
  const rest=new Vector3(.354*side,.163,.074*side);
  const plant=rest.clone(), takeoff=rest.clone(), goal=rest.clone();
  let yaw=.12*side, initialYaw=yaw;
  return {
    side, rest, plant, ankle, goal, lift:0, toe:0,
    reset() {
      plant.copy(rest); yaw=.12*side; this.toe=this.lift=0;
    },
    carry(dx:number,dz:number,turn:number) {
      for (const p of [plant,takeoff,goal]) {
        p.x-=dx; p.z-=dz; p.applyAxisAngle(up,-turn);
      }
      yaw-=turn; initialYaw-=turn;
    },
    begin() { takeoff.copy(plant); initialYaw=yaw; },
    swing(p:number,run:number) {
      const u=ease(p,0,1);
      plant.lerpVectors(takeoff,goal,u);
      yaw=lerp(initialYaw,side*.12,u);
      const lift=sin(PI*p);
      this.lift=(.165+.094*run)*lift*lift;
      this.toe=lift*(.26*cos(PI*p)+.082);
    },
    // Find the highest possible pelvis position before a locked ankle
    // would require stretching the thigh or shin.
    reach(hips:Bone,air:number) {
      ankle.copy(plant);
      ankle.y+=this.lift+.34*max(0,this.toe)+.12*max(0,-this.toe);
      if (air) {
        ankle.z=lerp(ankle.z,side*.237,air);
        ankle.y+=air*(side===1?.292:.137);
      }
      socket.copy(hip.position).applyQuaternion(hips.quaternion);
      socket.x+=hips.position.x; socket.z+=hips.position.z;
      const dx=ankle.x-socket.x,dz=ankle.z-socket.z;
      return ankle.y-socket.y+sqrt(max(.18,(a+b-.004)**2-dx*dx-dz*dz));
    },
    solve(hips:Bone,air:number) {
      socket.y+=hips.position.y;
      dir.subVectors(ankle,socket);
      const d=clamp(dir.length(),.08,a+b-.00001);
      dir.normalize();
      // Bend toward the toes, slightly outwards, even in deep compression.
      pole.set(.39*side,0,1);
      pole.addScaledVector(dir,-pole.dot(dir)).normalize();
      const along=(d*d+a*a-b*b)/(2*d);
      upper.copy(dir).multiplyScalar(along).addScaledVector(pole,sqrt(max(0,a*a-along*along)));
      lower.copy(dir).multiplyScalar(d).sub(upper).normalize();
      inv.copy(hips.quaternion).invert();
      hip.quaternion.setFromUnitVectors(thigh,upper.normalize().applyQuaternion(inv));
      inv.premultiply(local.copy(hip.quaternion).invert());
      shin.quaternion.setFromUnitVectors(calf,lower.applyQuaternion(inv));
      inv.premultiply(local.copy(shin.quaternion).invert());
      const footYaw=clamp(yaw,-.64,.64);
      foot.rotation.set(this.toe+.37*air,footYaw,.06*side*air);
      foot.quaternion.premultiply(inv);
    }
  };
}

export const TITAN_LEAP_HEIGHT=.81;

export function mordrathMotion(root:Object3D,rig:Record<string,Bone>) {
  const {root:hips,waist,chest,neck,mask:head,jaw}=rig;
  const legs=[leg(rig,1),leg(rig,-1)];
  const arms=legs.map(({side:s})=>{
    const clav=rig['clav'+s];
    return {s,clav,y:clav.position.y,upper:rig['arm'+s],fore:rig['elbow'+s],
      wrist:rig['fist'+s],digits:rig['fingers'+s],captive:rig['captive'+s],gate:rig['gate'+s]};
  });
  const claws=[rig.claw0,rig.claw1,rig.claw2,rig.claw3];
  const last=new Vector3(), delta=new Vector3();
  let first=true, heading=0, time=0, stride=0, lead=0, walking=0, run=0;
  let movingLeg=-1, nextLeg=0, stepTime=0, stepDuration=.38, footfall=1;
  let action:Action='hammer', previous:Input['state']='idle', release=2;
  let landing=2, hit=0, daze=0, balance=0, look=0;

  let vertical=.887, lean=0, twist=0, pitch=.112, plateVelocity=0, power=0;
  return (dt:number,o:Input)=>{
    time+=dt;
    const p=clamp(o.progress??0,0,1), wind=o.state==='windup', strike=o.state==='strike';
    const endedFlight=previous==='strike' && action==='leap' && !strike;
    if(endedFlight) landing=0;
    if(wind) action=technique(o);
    const vault=action==='leap', airborne=vault && strike, rush=action==='rush' && strike;
    const arc=airborne?4*p*(1-p):0;
    const touchdown=1-ease(landing,.055,.54);
    landing+=dt;
    if(wind)release=2;
    if(strike && previous!=='strike')release=0;
    previous=o.state;
    const recovery=1-ease(release,.1,action==='collapse'?.98:.72);
    release+=dt;
    const charging=wind && (vault || action==='rush');
    // The pelvis leads. The fist finishes on the damage frame, with
    // continued shoulder travel after contact instead of a hard pose swap.
    const drive=(delay:number)=>wind ? (charging?0:ease(p,.63+delay,.98+delay*.2))
      : vault || action==='rush'?0:recovery;
    const windLevel=wind?ease(p,0,.63):0;
    const bodyDrive=drive(-.095);
    const coil=windLevel*(1-bodyDrive);
    power=damp(power,windLevel+(!wind?recovery*.49:0),wind?13:8,dt);
    const brace=action==='rush'?(rush?1:charging?windLevel:recovery):0;
    const windJump=vault && wind?windLevel*(1-ease(p,.84,1)):0;
    const impact=vault||rush?0:sin(PI*clamp(release/.28,0,1));
    const slam=action==='collapse'||action==='rift';
    const open=action==='nova', cast=action==='chorus';
    const swing=action==='hammer'?-1:action==='claw'?1:0;
    const breath=sin(time*1.56)+.21*sin(time*3.03+.7);

    const yaw=root.rotation.y;
    delta.subVectors(root.position,last).applyAxisAngle(up,-heading).divideScalar(root.scale.x);
    delta.y=0;
    const turn=wrap(yaw-heading);
    const reset=first || delta.length()>1.6 || endedFlight;
    last.copy(root.position); heading=yaw; first=false;
    if(reset || airborne){
      delta.setScalar(0); movingLeg=-1;
      for(const l of legs)l.reset();
    }
    const speed=dt>0?min(6,delta.length()/dt):0;
    const onMove=speed>.045 || (!reset && abs(turn)>.002);
    run=damp(run,rush?1:0,14,dt);
    walking=damp(walking,onMove?1:0,onMove?10:6,dt);
    footfall+=dt;
    if(!reset && !airborne){
      for(const l of legs)l.carry(delta.x,delta.z,turn);
      if(movingLeg<0){
        const a=legs[0].plant.distanceTo(legs[0].rest), b=legs[1].plant.distanceTo(legs[1].rest);
        if(max(a,b)>(onMove?.078:.154)){
          movingLeg=abs(a-b)>.09?(a>b?0:1):nextLeg;
          nextLeg=1-movingLeg;
          stepDuration=clamp(.52/max(speed,1.1),.162,.48);
          if(!onMove || abs(turn)>.039)stepDuration=.275;
          stepTime=0;
          legs[movingLeg].begin();
        }
      }
      if(movingLeg>=0){
        const l=legs[movingLeg];
        stepTime+=dt;
        const u=min(1,stepTime/stepDuration);
        const predict=min(.44,stepDuration*speed*.52);
        // Aim the foot ahead of the hips early, then lock its landing.
        if(u<.68 || stepTime===dt){
          const advance=(1-u)*stepDuration*speed+predict;
          const k=delta.length()>.0001?advance/delta.length():0;
          l.goal.copy(l.rest);
          l.goal.x+=clamp(delta.x*k,-.18,.18);
          l.goal.z+=delta.z*k;
          l.goal.applyAxisAngle(up,clamp(turn*(1-u)*stepDuration/max(dt,.001),-.33,.33));
        }
        l.swing(u,run);
        lead=lerp(-l.side,l.side,ease(u,0,1));
        balance=-l.side*sin(PI*u);
        if(u===1){
          movingLeg=-1; footfall=0;
          rig['foot'+l.side].userData.contact=time;
        }
      }else balance=damp(balance,0,12,dt);
    }
    stride=damp(stride,lead*walking,12,dt);
    hit=damp(hit,o.hit?.weight??0,20,dt);
    daze=damp(daze,o.dazed?1:0,8,dt);
    look=damp(look,clamp(o.look??0,-.86,.86),11,dt);

    const compression=(1-ease(footfall,.036,.21))*walking;
    const crouch=.11*coil+.19*windJump+.122*brace+.212*touchdown
      +(slam?.21:open?.068:action==='hammer'?.169:.106)*bodyDrive+.024*impact+.095*daze;
    // Carry the previous pose through the first frames of a chained windup.
    // A new tell must not snap the hips upright while the fists are still low.
    const rate=wind && p<.39?8:22;
    twist=damp(twist,swing*(.49*coil-.59*bodyDrive),rate,dt);
    lean=damp(lean,-.088*coil+.127*bodyDrive+.062*brace,rate,dt);
    vertical=damp(vertical,.887+.012*breath-crouch-.057*compression-.094*run,
      endedFlight?28:rate,dt);
    hips.position.set(damp(hips.position.x,.075*balance+.071*swing*(coil-bodyDrive),rate,dt),
      vertical,lean);
    hips.rotation.set(.04+.092*walking+.067*brace,.16*twist-.106*stride,-.051*balance+.054*twist);
    for(const l of legs)hips.position.y=min(hips.position.y,l.reach(hips,arc));
    for(const l of legs)l.solve(hips,arc);
    pitch=damp(pitch,.112+.054*walking+.26*brace+.26*touchdown+.33*daze-.12*hit
      +(slam?-.33:cast?.21:open?.28:-.115)*coil
      +(slam?.72:open?-.34:cast?-.2:.34)*bodyDrive+.048*impact+.21*windJump+.14*arc,rate,dt);
    const spine=twist+.153*stride+.04*sin(time*1.19)+.095*look;
    const bodyRate=wind?21:13;
    waist.rotation.set(.38*pitch,.42*spine,.052*twist);
    chest.rotation.set(damp(chest.rotation.x,.62*pitch+.019*breath,bodyRate,dt),
      damp(chest.rotation.y,.68*spine,bodyRate,dt),-.115*twist+.035*balance+.14*(o.hit?.x??0)*hit);
    const gaze=look-(hips.rotation.y+waist.rotation.y+chest.rotation.y);
    neck.rotation.y=damp(neck.rotation.y,.37*gaze,10,dt);
    head.rotation.y=damp(head.rotation.y,.51*gaze+.024*sin(time*1.46),14,dt);
    head.rotation.x=damp(head.rotation.x,-.64*pitch+.11+.21*daze+.134*touchdown+.04*breath,10,dt);
    head.rotation.z=damp(head.rotation.z,-chest.rotation.z*.56,8,dt);
    jaw.rotation.x=damp(jaw.rotation.x,.025+.016*breath+.25*power+.14*impact,11,dt);

    // Heavy armour trails the leading knee. Integrate a damped hinge with
    // bounded substeps so a long rendering frame cannot throw the plate.
    const plate=rig.tabard;
    const target=-.17*walking-.26*abs(stride)-.35*arc-.17*impact;
    for(let remaining=min(dt,.12);remaining>0;remaining-=1/90){
      const h=min(remaining,1/90);
      plateVelocity+=((target-plate.rotation.x)*135-plateVelocity*13)*h;
      plate.rotation.x+=plateVelocity*h;
    }
    plate.rotation.z=damp(plate.rotation.z,-.17*stride-.18*twist,9,dt);
    for(let i=0;i<claws.length;i++){
      const spread=(i-1.5)*(.037+.115*power);
      const curl=(action==='claw' ? .29*coil-.32*drive(.03) : .063*power);
      claws[i].rotation.z=damp(claws[i].rotation.z,spread,11+i,dt);
      claws[i].rotation.x=damp(claws[i].rotation.x,curl+.049*sin(time*2.14+i),17-i*2,dt);
    }
    const unlock=.16*((o.phase??1)-1)+power*.39;
    for(const {s,clav,y,upper,fore,wrist,digits,captive,gate} of arms){
      const active=!swing||swing===s;
      const fire=drive(s>0 && !swing?.049:.021);
      const lift=windLevel*(1-fire);
      const walk=s*stride;
      let x=-.058+.389*walk-.12*walking, spread=.088+.054*walking;
      let across=-.085, bend=-.237-.121*walking+.12*walk, wristX=-.086;
      if(vault){
        x+=.71*windJump-(.82+1.09*arc)*(airborne?1:0)-.39*touchdown;
        spread+=.34*windJump+.28*arc+.25*touchdown;
        bend-=.47*windJump+.35*arc;
      }else if(action==='rush'){
        x+=brace*(s>0?.31:-.74); spread+=.18*brace; bend-=.64*brace;
      }else if(slam){
        x-=(action==='rift'?1.94:2.52)*lift+(s>0?1.174:1.02)*fire;
        spread+=.47*lift+.09*fire;
        across+=.15*lift-.18*fire;
        bend+=-.74*lift+.61*fire;
        wristX+=.29*lift-.165*fire;
      }else if(open||cast){
        x-=(open?1.12:.84)*lift+(open?.91:1.63)*fire;
        spread+=(open?.14:.84)*lift+(open?1.19:.1)*fire;
        across+=(open?-.54:.37)*lift+.29*fire;
        bend+=-.78*lift+.41*fire;
        wristX+=.38*fire;
      }else if(active){
        x+=(s>0?-.36:-2.08)*lift-(s>0?1.42:1.12)*fire;
        spread+=(s>0?1.19:.51)*lift-.22*fire;
        across+=.39*lift-.39*fire;
        bend+=-.68*lift+.5*fire;
        wristX+=.25*lift-.18*fire;
      }else{
        x+=-.56*lift+.56*fire; spread+=.16*lift+.27*fire;
        bend-=.53*lift;
      }
      const armRate=wind?(p<.36?8:30):airborne?14:12;
      clav.position.y=damp(clav.position.y,y+.021*breath+.053*power-.087*touchdown-.051*impact,13,dt);
      clav.rotation.z=damp(clav.rotation.z,s*(spread*.192-.041*compression),12,dt);
      clav.rotation.y=damp(clav.rotation.y,-s*(.132*fire+.044*walk),13,dt);
      upper.rotation.set(damp(upper.rotation.x,x,armRate,dt),damp(upper.rotation.y,s*across,armRate,dt),
        damp(upper.rotation.z,s*spread,armRate,dt));
      fore.rotation.x=damp(fore.rotation.x,bend,wind?20:10,dt);
      wrist.rotation.x=damp(wrist.rotation.x,wristX+.057*walk,11,dt);
      wrist.rotation.z=damp(wrist.rotation.z,s*(.057*breath+.139*fire),9,dt);
      digits.rotation.x=damp(digits.rotation.x,s>0?-.22+.28*lift-.52*fire:-.48-.55*power,13,dt);
      captive.rotation.y=damp(captive.rotation.y,s*(.026*sin(time*2+s)+.32*unlock)-.15*spine,7,dt);
      captive.rotation.x=damp(captive.rotation.x,-.11-.24*pitch+.17*compression,7,dt);
      gate.rotation.y=damp(gate.rotation.y,s*(unlock+.024*breath),8,dt);
    }
    const heat=1+.052*breath+power*.31;
    rig.heart.scale.setScalar(heat*(1+.068*sin(time*4.7)));
    rig.heart.rotation.y=.21*sin(time*2.1);
    return {heat,power,air:arc*TITAN_LEAP_HEIGHT};
  };
}

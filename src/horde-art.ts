import { createLegion } from './legion-model';
import { isLegion } from './legion';
import { createGolem } from './golems';
import { bossContact } from './boss-motion';
import * as THREE from 'three';
import { createSpider } from './spider-lords';
import { createScorpion } from './scorpion-lords';
import { handFire } from './demon-fire';
import { demonSculpt } from './demon-sculpt';
import type { EnemyModel, HordeKind } from './types';
import { HORDE_LORDS, hordeForm, isHordeBoss } from './hordes';

/** later lords repaint the shared sheets: a skin wash, how much of the veining takes their fire and how hot it burns */
const LOOKS: Partial<Record<HordeKind, { tint: number; recolor: number; wash: number; washAmount: number; gain: number; scale?: [number, number, number] }>> = {
  ulkra:    { tint: 0xb8b09c, recolor: 1, wash: 0x56603a, washAmount: .55, gain: 1.7, scale: [1.1, .95, 1.2] },
  grathul:  { tint: 0xb4bccc, recolor: 1, wash: 0x3a3c46, washAmount: 0, gain: 2.1, scale: [1.38, .98, 1.34] },
  hielmora: { tint: 0xffffff, recolor: 1, wash: 0xd2ecff, washAmount: .78, gain: 1.3 },
  azhrak:   { tint: 0xa8a4cc, recolor: 1, wash: 0x3a3560, washAmount: .62, gain: 1.8 }
};

const skins = new Map<HordeKind, ReturnType<typeof demonSculpt>>();
const eyeGeo=new THREE.SphereGeometry(.006,7,5).scale(1.65,.72,1.5);
const ringGeo = new THREE.RingGeometry(.85,1.05,28);
const maps = new Map<string, THREE.Texture>();
function paint(name:string) {
  let t=maps.get(name);
  if(!t) {
    t=new THREE.TextureLoader().load('./textures/hordes/'+name+'.jpg');
    t.colorSpace=THREE.SRGBColorSpace;
    t.anisotropy=4;
    maps.set(name,t);
  }
  return t;
}

// Start HTTP transfers during the title screen and share the decoded maps.
if (typeof document !== 'undefined') for (const name of ['spine','furnace','flayed','veil']) paint(name);

export function createYoungScorpion(twin:boolean) {
  return createScorpion(twin,paint(twin?'veil':'furnace'),paint('spine'),twin?0x46e9ff:0xff7128,true);
}

export function createSpiderBrood(weaver:boolean,young:boolean) {
  const boss=weaver?'nayra':'morveth';
  return createSpider(weaver,paint(weaver?'veil':'furnace'),paint(weaver?'veil':'flayed'),HORDE_LORDS[boss].aura,young);
}

export function createHordeFoe(kind:HordeKind): EnemyModel {
  if(isLegion(kind))return createLegion(kind);
  if(kind==='mordrath')return createGolem(kind);
  const form=hordeForm(kind), lord=form==='lord', oracle=form==='oracle', brute=form==='brute';
  const spirit=oracle||form==='acolyte', feral=form==='feral', boss=isHordeBoss(kind);
  const look=LOOKS[kind], aura=boss?HORDE_LORDS[kind as keyof typeof HORDE_LORDS].aura:0xffffff;
  if(form==='spider') return createSpiderBrood(kind==='nayra',false);
  if(form==='scorpion') return createScorpion(kind==='selyth',paint(kind==='selyth'?'veil':'furnace'),paint('spine'),aura);
  const map=paint(spirit?'veil':feral?'flayed':'furnace');
  const basalt={value:brute?1:0};
  const ash={value:0}, pulse={value:1}, ice={value:spirit?1:0};
  const hue={value:new THREE.Color(aura)}, recolor={value:look?.recolor??0}, gain={value:look?.gain??1};
  const wash={value:new THREE.Color(look?.wash??0)}, washAmount={value:look?.washAmount??0};
  const material=new THREE.MeshStandardMaterial({
    map,bumpMap:map,bumpScale:.005,roughness:.69,metalness:.09,side:THREE.DoubleSide
  });
  const reverse={value:paint('spine')};
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{ash,pulse,ice,basalt,hue,recolor,gain,wash,washAmount,reversePaint:reverse});
    shader.vertexShader='attribute float backPaint; varying vec2 anatomy;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nanatomy=vec2(backPaint,position.y);');
    shader.fragmentShader='uniform float ash,pulse,ice,basalt,recolor,gain,washAmount; uniform vec3 hue,wash; uniform sampler2D reversePaint; varying vec2 anatomy;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 albedo=mix(texture2D(map,vMapUv).rgb,texture2D(reversePaint,vMapUv).rgb,anatomy.x);
        float luma=dot(albedo,vec3(.3,.59,.11));
        // Suppress neutral gaps between the fingers and torn hems in the atlas.
        float gap=smoothstep(.14,.19,luma)*(1.-smoothstep(.20,.25,luma))*(1.-smoothstep(.01,.04,length(albedo-vec3(luma))));
        albedo*=1.-.87*gap;
        float fire=smoothstep(.29,.79,albedo.r)*smoothstep(.21,.59,albedo.r-albedo.b);
        float soul=smoothstep(.28,.83,albedo.g)*smoothstep(.12,.55,albedo.g-albedo.r);
        float molten=smoothstep(.2,.58,albedo.r-albedo.g);
        vec3 stone=vec3(.58,.61,.74)*luma + mix(vec3(.97,.22,.015),hue,recolor)*molten;
        // A lord's own fire takes over the veins the paint sheet drew in ember or soul light.
        float vein=max(mix(molten,smoothstep(.12,.55,albedo.g-albedo.r),ice),mix(fire,soul,ice));
        albedo=mix(albedo,hue*(.3+1.5*luma),recolor*vein);
        albedo=mix(albedo,wash*(.22+1.6*luma),washAmount*(1.-vein));
        diffuseColor.rgb*=mix(albedo,stone,basalt)*1.23;
      `)
      .replace('#include <emissivemap_fragment>',`
        vec3 glow=mix(mix(vec3(1.,.116,.016),vec3(.02,.94,.82),ice),hue,recolor);
        totalEmissiveRadiance+=diffuseColor.rgb*.19+glow*(mix(fire,soul,ice)*pulse*gain);
        if(ash>0.){
          float edge=anatomy.y + luma*.7 - mix(-.35,2.9,ash);
          if(edge<0.)discard;
          totalEmissiveRadiance+=glow*(1.-smoothstep(0.,.15,edge))*3.;
        }
      `);
  };
  material.customProgramCacheKey=()=>'hellhost';
  let skin=skins.get(kind);
  if(!skin) {skin=demonSculpt(kind);skins.set(kind,skin);}
  const {mesh,rig}=skin(material),root=new THREE.Group();
  const ring=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
  ring.visible=false;root.add(mesh,ring);
  const {pelvis,spine,chest,neck,head,jaw,cloth}=rig, home=pelvis.position.y;
  // Different builds, not uniform scale changes. The feral caste hunts low
  // with its weight forward; the oracle trails its feet above the ground.
  head.scale.setScalar(feral?1.16:1.09);
  if(lord) {mesh.scale.set(1.12,.97,1.18);chest.scale.set(1.12,1,1.12);}
  if(brute) { mesh.scale.set(1.34,.91,1.32); material.color.setHex(0xbcc8dc); }
  if(feral) {mesh.scale.set(1.04,.93,1.14);chest.scale.set(1.13,1,1.09);}
  if(spirit) {mesh.scale.set(oracle?.93:.79,1,.92); if(!oracle) material.color.setHex(0x8fa8c2);}
  if(look) {material.color.setHex(look.tint); if(look.scale) mesh.scale.set(...look.scale);}
  // Recessed pin lights at the sockets are part of the face even in shadow.
  if(!spirit || oracle) {
    const eyes=look?new THREE.Color(aura).lerp(new THREE.Color(0xffffff),.35).getHex():spirit?0x76fff6:0xff9026;
    const lights=new THREE.MeshBasicMaterial({color:eyes, toneMapped:false});
    for(const s of [-1,1]){
      const eye=new THREE.Mesh(eyeGeo,lights);
      const z=feral?129:141;
      eye.position.set(s*(feral?33:20)/800,(158-(feral?104:spirit?148:137))/800,(z-40)/800);
      eye.rotation.z=s*.4;
      rig.head.add(eye);
    }
  }
  const fire=boss||spirit ? handFire(rig,spirit,boss,look?aura:undefined) : null;
  let t=Math.random()*6, stride=t, energy=0, side=1, oldWind=false, stagger=0;
  let style:Parameters<EnemyModel['update']>[1]['style'];
  let motion:Parameters<EnemyModel['update']>[1]['motion'];
  const {sin,cos,PI}=Math;
  return {
    root,ring,
    update(dt,o){
      t+=dt;
      const winding=o.state==='windup';
      if(winding&&!oldWind){side*=-1;style=o.style;motion=o.motion;}
      oldWind=winding;
      const p=THREE.MathUtils.clamp(o.progress??0,0,1);
      const rush=style==='charge', cast=style==='cast';
      const strike=o.state==='strike'?sin(PI*Math.sqrt(p)):0;
      const leap=rush&&o.state==='strike'?sin(PI*p):0;
      const vault=motion==='vault'?4*p*(1-p)*Number(o.state==='strike'):0;
      const drift=motion==='flank'?leap:0;
      const move=o.moving*(1-Math.max(vault,drift));
      const wind=winding?THREE.MathUtils.smoothstep(p,.03,.95):0;
      energy+=(wind-energy)*(1-Math.exp(-dt*(winding?16:23)));
      stagger+=((o.dazed?1:0)-stagger)*(1-Math.exp(-dt*12));
      const hit=o.hit?.weight??0, recoil=hit*(o.hit?.z??0);
      const release=boss&&!rush?bossContact(o.state,p):0;
      const load=energy*(1-release), attack=boss&&!rush?release:strike*(1-load);
      const smash=motion==='crush'?attack:0;
      const brace=motion==='crush'?load:0;
      const coil=motion==='vault'?load:0;
      // Keep ground markers and collision on the terrain while the body lifts.
      mesh.position.y=1.47*vault+.56*drift;
      mesh.rotation.y=drift>0 ? side*PI*2*p*p*(3-2*p) : 0;
      const bend=feral?.72:brute?.38:spirit?.01:.21;
      const twist=side*(cast||motion==='crush'||motion==='vault'?0:.62)*(load-attack);
      stride+=dt*THREE.MathUtils.clamp(o.speed*2.85,4,17);
      const walk=sin(stride)*move, breath=sin(t*2.65), bob=move*(.5+.5*cos(2*stride));
      const lift=spirit?.22+.068*sin(2*t)+load*.28:leap*(brute?.055:.29);
      const crouch=(feral?.133:brute?.067:.025)+.128*stagger+.108*load+.13*coil+.18*smash;
      pelvis.position.set(.031*walk,home-crouch+lift+.046*bob+.007*breath,.072*recoil+.105*attack);
      pelvis.rotation.set(.09*move,-walk*.17,-walk*.05-.22*hit*(o.hit?.x??0));
      spine.rotation.set(bend+.057*move+.22*stagger+.084*recoil+(cast?-.27:.17)*load+.16*attack,twist*.57+.23*walk,.036*breath);
      chest.rotation.set(.026*breath+.14*stagger-.12*recoil,twist*.43+.21*walk,side*.09*(load-attack));
      spine.rotation.x+=.36*coil+.43*smash-.32*brace-.22*vault;
      chest.rotation.z+=side*.36*drift;
      const rest=boss?(1-move)*(1-load)*(1-attack)*(1-stagger):0;
      const sway=rest*sin(t*(spirit?1.62:1.27));
      if(boss){
        const weight=side*(attack-load);
        pelvis.position.x+=.072*sway+.087*weight;
        pelvis.position.y-=.018*rest*(1+breath)+.052*attack;
        pelvis.position.z+=.104*attack-.075*load;
        pelvis.rotation.y+=.19*sway-.27*weight;
        spine.rotation.z+=.114*sway+.18*weight;
        spine.rotation.x+=.085*rest+.17*attack-.13*brace;
        chest.rotation.y-=.26*sway+.3*weight;
        neck.rotation.y=.11*sway+.38*weight;
        neck.rotation.z=-.094*sway-.12*weight;
      }
      neck.rotation.x=-bend*.66+.18*stagger;
      head.rotation.set(.046-bend*.25+.046*sin(t*3)+(cast?.11:-.18)*load+.16*attack,-twist*.78-walk*.21+.6*(o.look??0),-.038*breath);
      jaw.rotation.x=.025+.055*(1+breath)+.51*load+.31*attack;
      pulse.value=1.3+.21*breath+3.1*load+1.3*attack+.55*((o.phase??1)-1);
      fire?.update(t,load,attack,stagger,o.phase??1);
      cloth.rotation.set(.11*move+.065*sin(3*t)+.18*leap,.114*walk,.07*walk);
      for(const s of [-1,1]){
        const lead=s===side, windArm=cast||lead;
        const arm=rig['arm'+s],elbow=rig['elbow'+s],hand=rig['hand'+s];
        const thigh=rig['thigh'+s],shin=rig['shin'+s],foot=rig['foot'+s];
        const slash=windArm?attack:0;
        arm.rotation.set(-bend*.84-.22+.52*s*walk+(windArm?(cast?-.46:.83):-.38)*load-1.09*slash+.39*stagger,
          s*(.07+.09*breath+slash*.49),s*((oracle?.16:spirit?-.21:-.39)+.026*breath+(windArm?1.33:.33)*load+.38*leap),'XYZ');
        elbow.rotation.set((spirit?-.91:-.48)-.28*Math.max(0,-s*walk)-.48*load+.27*slash,-s*(.19+.18*load),-.04*s);
        const overhead=brace+.8*vault;
        arm.rotation.x=THREE.MathUtils.lerp(arm.rotation.x,-2.47,overhead);
        arm.rotation.z=THREE.MathUtils.lerp(arm.rotation.z,s*.12,overhead);
        arm.rotation.x=THREE.MathUtils.lerp(arm.rotation.x,-.78,smash);
        arm.rotation.z+=s*(.73*drift-.24*smash);
        elbow.rotation.x-=.41*overhead;
        hand.rotation.set(.18+.14*sin(t*3+s)-.39*slash,s*.17,s*(.19+.11*breath));
        if(boss){
          const curl=sin(t*2.4-.79*s);
          arm.rotation.x+=rest*(.17*s-.24+.118*curl)+(windArm?-.21:.65)*attack;
          arm.rotation.z+=s*(rest*(.24+.12*curl)+.22*attack);
          elbow.rotation.x-=rest*(.29+.149*sin(t*2.4-.79*s-.65))+.23*load;
          hand.rotation.y+=.2*rest*sin(t*2.4-s-1.12)-s*.42*slash;
        }
        if(!thigh) continue;
        const gait=s*walk, swing=Math.max(0,cos(stride)*s)*move;
        const flex=(feral?.49:brute?.36:.21)+.24*load+.28*stagger;
        thigh.rotation.set(-flex-.51*gait-.36*swing+.24*leap+(spirit?.33+.11*sin(t+s):0),s*.075,-s*.09);
        shin.rotation.x=flex*1.78+.56*swing+.63*leap+(spirit?.29:0);
        thigh.rotation.x-=(lead?1.26:.72)*vault+.47*coil+.35*smash;
        if(boss){
          thigh.rotation.x-=.07*s*sway+(lead?.39:-.23)*attack;
          shin.rotation.x+=.12*attack;
          thigh.rotation.z-=s*.093*rest;
        }
        shin.rotation.x+=.6*vault+.64*coil+.57*smash;
        foot.rotation.x=spirit?.42:-.78*flex+.27*gait-.26*swing;
      }
    },
    setFlash(v){material.emissive.setScalar(v);},
    dissolve(p){
      ash.value=p; mesh.castShadow=p<.3;
      for(const eye of head.children) if(eye instanceof THREE.Mesh) eye.visible=p<.65;
      fire?.hide();
    },
    dispose(){
      fire?.dispose();
      const eye=head.children.find(o=>o instanceof THREE.Mesh);
      if(eye instanceof THREE.Mesh) eye.material.dispose();
      mesh.skeleton.dispose(); material.dispose(); ring.material.dispose();
    }
  };
}

import * as T from 'three';
import { aerieTextures } from './aerie-textures';
import { player } from './state';
import { sculptGriffin } from './griffin-art';
import type { EnemyModel } from './types';

export function createGriffin(): EnemyModel {
  const {atlas,face,detail}=aerieTextures();
  const {root,body,neck,skull,jaw,tail,sides,fur,keratin,materials}=sculptGriffin(atlas,face,detail);
  // Keep the hero legible beneath a wing when the camera looks over the
  // griffin's back. A shared screen-space mask also works in the actor pass.
  for(const mat of materials){
    mat.customProgramCacheKey=()=> 'griffin-sightline';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.hero={value:player.pos};
      shader.fragmentShader='uniform vec3 hero;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec3 focus=(viewMatrix*vec4(hero+vec3(0.,.94,0.),1.)).xyz;
        vec3 ray=normalize(-vViewPosition);
        float ahead=dot(focus,ray);
        if(ahead>length(vViewPosition)){
          float radius=length(focus-ray*ahead);
          float grain=fract(dot(floor(gl_FragCoord.xy),vec2(.75488,.56984)));
          if(grain>smoothstep(.82,1.65,radius))discard;
        }
      `);
    };
  }
  const ring=new T.Mesh(new T.RingGeometry(.61,.66,64).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,color:0xffab42}));
  ring.position.y=.04;
  root.add(ring);
  const {sin,cos,PI}=Math;
  let spread=0, crouch=0;
  let time=0, stride=0, attack='', fold=.88, lift=0, gaze=0, call=0;
  const update:EnemyModel['update']=(dt,o)=>{
    time+=dt;
    const walking=Math.min(1,o.moving), rage=(o.phase??1)>1;
    stride+=dt*(4+o.speed*1.7)*walking;
    if(o.state==='windup'||o.style)attack=o.style??'';
    const p=T.MathUtils.clamp(o.progress??0,0,1);
    const wind=o.state==='windup'?T.MathUtils.smoothstep(p,0,1):0;
    const hit=o.state==='strike', release=hit?1-p:0;
    const flight=attack==='charge', gale=attack==='cast';
    const swipe=!flight&&!gale, rake=swipe&&hit?sin(PI*p):0;
    const soar=flight?(wind*.54+(hit?(.54+.33*sin(PI*p))*(1-T.MathUtils.smoothstep(p,.54,1)):0)):0;
    const breath=sin(time*2.57), recoil=o.hit?.weight??0, daze=o.dazed?1:0;
    const damp=(a:number,b:number,k=12)=>T.MathUtils.damp(a,b,k,dt);
    gaze=damp(gaze,o.fighting?T.MathUtils.clamp(o.look??0,-.52,.52):.37*sin(time*.84),6);
    fold=damp(fold,daze?.93:Math.max(.02,(rage?.47:.89)-wind*.7-release*.64),9);
    lift=damp(lift,soar,23);
    call=damp(call,(gale?wind*.79:wind*.33)+release*.81,18);
    spread=damp(spread,wind*.55-(hit&&gale?.76*sin(PI*p):0)-soar*.31,18);
    crouch=damp(crouch,wind,17);
    body.position.y=.023*breath+.04*walking*sin(2*stride)+lift-.18*daze-.084*crouch;
    body.rotation.x=.055*walking*cos(2*stride)+.17*daze-.135*crouch+.16*rake;
    body.rotation.z=.061*walking*sin(stride)+.12*recoil-.14*rake;
    neck.rotation.set(.083+.043*breath+.29*daze-.21*crouch+.43*rake+.29*soar-.19*recoil,gaze*.54,.08*sin(time));
    skull.rotation.set(.14+.061*cos(time*2.1)+.25*rake-.14*call,gaze*.73,-.063*sin(time*1.65));
    jaw.rotation.x=.004+.45*call;

    for(const {wing,wrist,leg,paw,haunch,heel,s} of sides){
      const beat=sin(time*2.3+s*.12);
      wing.rotation.set(.042+.16*fold,.06+.71*fold,.158+.116*fold+beat*.064+spread,'YZX');
      wrist.rotation.set(-.15*fold,.09+.79*fold,.09*beat-1.045*fold+.38*spread,'YZX');
      const step=s*sin(stride)*walking, up=s*cos(stride)*walking;
      const rest=1-walking;
      const plant=.11*s*rest*(1-lift);
      const ground=body.position.y-lift;
      const claw=s===1&&swipe?wind+.9*release+.39*rake:0;
      leg.rotation.x=.43*step+lift*.7-claw*1.07+plant;
      leg.rotation.z=claw*.39;
      leg.position.y=1.0+.17*Math.max(0,up)+.27*claw-ground+.54*body.rotation.x;
      paw.rotation.x=-leg.rotation.x*.74+lift*.21;
      haunch.rotation.x=-.43*step+.52*lift-plant;
      haunch.position.y=.976+.14*Math.max(0,-up)-ground-.87*body.rotation.x;
      heel.rotation.x=-haunch.rotation.x*.8;
    }
    tail.forEach((g,i)=>{
      g.rotation.y=.23*sin(time*2.22-i*.46);
      g.rotation.x=i===0?-.74+.61*lift:.184+.079*cos(time*2-i*.51);
    });
  };
  update(0,{state:'idle',moving:0,speed:0});
  return {root,ring,update,setFlash(v){
    for(const m of materials){if(m.emissiveMap){
        m.emissiveIntensity=.17+v*.39;
      }else{
        m.emissive.setHex(0xff7145);m.emissiveIntensity=v*.31;
      }}
  },dispose(){
    root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
    fur.dispose();keratin.dispose();materials.forEach(m=>m.dispose());ring.material.dispose();
  }};
}

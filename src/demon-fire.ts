import * as THREE from 'three';
import { markCombatFx } from './materials';

const shell=new THREE.SphereGeometry(1,18,14);

// Turbulent flames follow both wrists through the actual casting pose. Keep
// the centre white-hot and let the fine edge trail drift upwards on release.
export function handFire(rig:Record<string,THREE.Bone>,cold:boolean,boss:boolean,color?:number) {
  const uniforms={
    clock:{value:0}, power:{value:0},
    hue:{value:new THREE.Color(color??(cold?0x1df5e3:0xff4812))}
  };
  const mat=new THREE.ShaderMaterial({
    uniforms, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false,
    vertexShader:`
      varying vec3 p;
      uniform float clock;
      void main(){
        p=position;
        vec3 q=p;
        float flicker=sin(clock*11.+p.x*8.)*sin(clock*6.+p.z*12.);
        q.y+=max(0.,q.y)*(.48+.31*flicker);
        q.x+=.11*sin(q.y*4.-clock*7.)*q.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec3 p;
      uniform float clock, power;
      uniform vec3 hue;
      void main(){
        vec3 a=p*5.-vec3(0.,clock*7.,0.);
        vec3 swirl=sin(a+sin(a.zxy*1.4)+.47*sin(a.yzx*3.4));
        float density=.48+.21*(swirl.x+swirl.y+swirl.z)-p.y*.34;
        float hot=smoothstep(.42,1.19,density);
        gl_FragColor=vec4(hue*(1.2+hot)+vec3(hot*hot),smoothstep(.05,.76,density)*power);
      }`
  });
  const hands=[-1,1].map(s=>{
    const fire=markCombatFx(new THREE.Mesh(shell,mat));
    fire.position.set(s*.027,-.123,.083);
    rig['hand'+s].add(fire);
    return fire;
  });
  // These sit below a skinned mesh. The general spawn pass enables shadows
  // on meshes, so disable shadow casting after placement.
  return {
    update(t:number,wind:number,release:number,daze:number,phase:number) {
      uniforms.clock.value=t;
      uniforms.power.value=(.64+wind*.36)*(1-daze);
      const radius=(boss?.054:.034)+.009*Math.sin(t*5)+.016*(phase-1)+wind*.113+release*.064;
      for(const flame of hands) {
        flame.castShadow=false;
        flame.scale.setScalar(radius);
        flame.rotation.y=t*1.6;
      }
    },
    hide(){for(const flame of hands) flame.visible=false;},
    dispose(){mat.dispose();}
  };
}

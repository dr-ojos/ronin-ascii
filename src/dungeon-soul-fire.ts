import * as T from 'three';
import { markCombatFx } from './materials';
import { finishes, type Lord } from './dungeon-metal';

// One translucent annulus, in the same local space as the revolving metal.
// The centre is cut out so attack poses and facial details stay legible.
export function soulFire(kind:Lord) {
  const web=kind==='nayra'||kind==='morveth', frost=kind==='yukiOnna'||kind==='selyth';
  const flame=kind==='mordrath'||kind==='karvax'||kind==='kagutsuchi';
  const material=new T.ShaderMaterial({
    uniforms:{
      tint:{value:new T.Color(finishes[kind][3])},
      pattern:{value:web?1:frost?2:flame?3:0},
      t:{value:0},rage:{value:0},energy:{value:0}
    },
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
    vertexShader:`
      varying vec2 disc;
      void main(){
        disc=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 disc;
      uniform vec3 tint;
      uniform float pattern,t,rage,energy;
      void main(){
        float r=length(disc), a=atan(disc.x,disc.y);
        float third=smoothstep(1.,1.95,rage), last=smoothstep(2.,2.93,rage);
        float lobes=pattern==1.?8.:pattern==2.?6.:5.;
        float facet=abs(fract(a*lobes/6.283185+.5)-.5)*2.;
        float flow=sin(13.*a+t+sin(6.*a-t))+sin(21.*a-t*.82)*.52+sin(39.*a+t*1.5)*.21;
        float path=pattern==1.?-.15*facet*(2.-facet):
                   pattern==2.?-.09*facet:
                   pattern==3.?.048*flow:.023*flow;
        float d=abs(r-.99-path);
        float pulse=.5+.5*sin(3.*a+.65*t);
        float halo=exp(-d*13.)*(.24+.53*pulse+.23*last);
        float sparks=pow(max(0.,cos(a*lobes)),14.)*exp(-abs(r-1.065)*10.);
        float curl=abs(r-1.13-.06*flow-.08*sin(a*lobes-t*.48));
        float outer=last*exp(-28.*curl)*(.25+.57*pulse);
        float line=(1.-smoothstep(.002,.024,d))*third;
        float fade=smoothstep(0.,.9,rage)*(.42+.58*third);
        vec3 plasma=tint*(halo+sparks+outer+line)+vec3(.7,.61,.52)*(line+sparks)*third;
        gl_FragColor=vec4(plasma,energy*fade);
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const mesh=markCombatFx(new T.Mesh(new T.RingGeometry(.63,1.47,80),material));
  mesh.name='lord-soul-fire';
  mesh.visible=false;
  return mesh;
}

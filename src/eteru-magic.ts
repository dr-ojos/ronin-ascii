// Spell choreography for the adapted Spirit ribbon material. All coordinates
// are local to the caster or projectile, including the pitch of an aerial shot.
import * as THREE from 'three';
import type { ElementInk } from './melee-elements';
import { spiritThreads } from './eteru-combat';
import { addVfxProp } from './vfx-art';
import { state } from './state';

const patterns = ['gather','comet','blast','plume','cross','spire','bloom','spiral'] as const;
export type CastPattern = Exclude<typeof patterns[number],'gather'|'comet'>;

const pathShader = /* glsl */`
  uniform float age, clock, theme, distanceTravelled;
  uniform int pattern;
  varying vec4 px,ink;
  const float TAU=6.283185;
  vec3 polar(float a,float r,float h){return vec3(r*cos(a),h,r*sin(a));}
  vec3 curve(float f,float lane){
    float seed=2.39996*lane;
    float phase=seed+clock*5.;
    float side=mod(lane,2.)<.5 ? -1. : 1.;
    float u=f*2.-1.;
    float bow=sin(f*3.14159);
    float wave=sin(phase+f*7.);
    float bolt=sin(61.*f+seed+floor(clock*17.))+.45*cos(107.*f+phase);
    if(pattern==0){
      // An open spiral tightens onto the orb. Leave a clear hole for its core.
      float a=phase+f*(theme==4.?6.3:3.9);
      float r=.59+(1.-f)*(1.32-.75*age)+.11*wave;
      if(theme==2.) r+=.16*bolt;
      if(theme==4.) return polar(a,r,.98-u*1.3-.64*age);
      return vec3(cos(a)*r,sin(a)*r+wave*.18,(-.7+.18*lane)*(1.-f)+.24*wave);
    }
    if(pattern==1){
      // Open at the nose, twist around the wake, then peel away near the tail.
      float a=seed+clock*8.+f*(theme==4.?4.5+lane*.81:5.)+.48*wave;
      float r=.57+.29*bow-.31*f;
      float z=-distanceTravelled*f;
      if(theme==2.) return vec3(cos(seed)*r+.22*bolt,sin(seed)*r+.22*wave,z);
      if(theme==3.) return vec3(r*cos(a),r*sin(a)+.35*wave,z);
      if(theme==4.){
        float sweep=(.84+.35*wave+.24*bow)*(1.-.65*f*f);
        return vec3(sweep*cos(a),sweep*sin(a)+.25*f,z*(.72+.23*cos(seed)));
      }
      return vec3(r*cos(a)+.12*wave,r*sin(a)+f*f*1.03+.085*bolt,z);
    }
    float travel=1.-pow(1.-age,3.);
    if(pattern==2){
      float a=lane*TAU/5.+side*f*.49+.15*sin(seed);
      float r=(.16+.8*f)*travel;
      float h=.02+bow*(.39+.16*sin(seed))*(1.-age*.53);
      if(theme==2.) return polar(a+.11*bolt,r,h+.085*bolt);
      if(theme==4.) return polar(a+2.8*f+age*3.,r,.03+f*1.16*travel);
      if(theme==3.){
        float crest=smoothstep(.06,.86,f);
        return polar(a+f*1.97+age,r*(1.-.26*crest),.06+.17*bow+crest*(.26+.18*wave));
      }
      return polar(a+.38*f,r,.06+bow*bow*(h+.11*wave+.06*bolt));
    }
    if(pattern==3) return polar(seed+f*1.41+age,.28+.6*f*travel,.1+f*f*1.26*travel+.16*wave*bow);
    if(pattern==4) return vec3(side*u*(.5+travel*.56),.55+.46*u+.16*wave,.21+.62*bow*travel+.05*lane);
    if(pattern==5) return polar(seed+age*.91+f*.65,.37+.51*bow*travel,.01+1.35*f*travel+.05*bolt);
    if(pattern==6) return polar(lane*TAU/5.+.52*u+age,.2+bow*travel,.12+.57*bow+u*.12);
    return polar(phase+4.42*f,.87-.45*f+.09*wave,.06+f*travel);
  }
  void main(){
    float f=position.x, lane=position.z;
    bool sustain=pattern<=1;
    float p=sustain ? .14+.08*sin(f*13.-clock*14.+lane) : age-.19*f-.035*lane;
    float fade=sustain ? 1. : smoothstep(0.,.09,p)*(1.-smoothstep(.31,.66,p));
    if(pattern==1) fade*=smoothstep(0.,.78,distanceTravelled);
    vec4 mv=modelViewMatrix*vec4(curve(f,lane),1.);
    vec3 tangent=curve(min(1.,f+.004),lane)-curve(max(0.,f-.004),lane);
    vec2 dir=(mat3(modelViewMatrix)*tangent).xy;
    dir/=max(.00001,length(dir));
    float w=lane<2.?.103:lane==2.?.061:.024;
    if(pattern==2){
      w*=.64+.26*sin(f*8.+lane+clock*3.);
      fade*=1.-smoothstep(.35,.78,age+lane*.023+f*.08);
    }
    if(pattern==1 && theme==4.) fade*=.58+.38*sin(f*6.+lane+clock*6.);
    if(theme==2.) w*=.66;
    float taper=pow(max(.0,4.*f*(1.-f)),.65);
    mv.xy+=vec2(-dir.y,dir.x)*position.y*w*taper*length(modelViewMatrix[0].xyz);
    px=vec4(f,position.y*1.28,max(0.,p),fade);
    ink=vec4(lane<3.?0.:1.,.217*lane,1.,w);
    gl_Position=projectionMatrix*mv;
  }`;

function weave(ink: ElementInk) {
  return spiritThreads(ink,pathShader,{
    pattern:{value:0},clock:{value:0},distanceTravelled:{value:0}
  });
}

// The orb owns this mesh from gathering to collision. Distance is capped by
// actual travel so the tail never appears behind the caster at launch.
export function orbThreads(ink: ElementInk) {
  const mesh=weave(ink), u=mesh.material.uniforms;
  mesh.name='eteru-orb-'+ink.id;
  return {mesh, update(clock: number, charge: number, distance?: number) {
    u.pattern.value=distance===undefined ? 0 : 1;
    u.distanceTravelled.value=Math.min(5.6,distance ?? 0);
    u.age.value=charge;
    u.clock.value=clock;
    u.gain.value=state.viewMode==='hybrid' ? .31 : .93;
  }};
}

export function castThreads(at: THREE.Vector3, yaw: number, ink: ElementInk, pattern: CastPattern, size: number) {
  const mesh=weave(ink), u=mesh.material.uniforms;
  mesh.name='eteru-'+pattern+'-'+ink.id;
  mesh.position.copy(at);
  mesh.rotation.y=yaw;
  mesh.scale.setScalar(size);
  u.pattern.value=patterns.indexOf(pattern);
  addVfxProp(mesh,[mesh.material],pattern==='cross' ? .39 : .68,p=>{
    u.age.value=p.t/p.life;
    u.clock.value=p.t;
    u.gain.value=state.viewMode==='hybrid' ? .34 : 1;
  });
}

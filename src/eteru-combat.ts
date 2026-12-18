// Modified Spirit stroke and particle shaders from Eteru-ThreeJS-VFX by SunneV.
// https://github.com/SunneV/Eteru-ThreeJS-VFX/blob/main/src/packs/spirit/index.js
// Apache-2.0 (public/licenses/eteru). Changes: procedural melee sectors,
// five elemental finishes, distance/quality limits and the Mixto render pass.
import * as THREE from 'three';
import { burstGeometry, strokeGeometry } from './eteru-geometry';
import { CLS, markCombatFx, tagMat } from './materials';
import type { ElementInk } from './melee-elements';
import { styles } from './melee-fx';
import { quality } from './quality';
import { player, state } from './state';
import { strikeMaterials } from './strike-materials';
import { surfaceNoise } from './surfaces';
import { addVfxProp } from './vfx-art';

const arcs = [strokeGeometry(40,3),strokeGeometry(96,5)];
const sparks = [burstGeometry(22),burstGeometry(56)];
const ribbonPool = strikeMaterials(8), burstPool = strikeMaterials(8);
let activeArcs = 0, activeBursts = 0;

const vertex = /* glsl */`
  uniform float age, radius, span, tilt, width, inner, theme;
  uniform bool circle, thrust, echo;
  varying vec4 px, ink;
  vec3 path(float f, float lane){
    float a = (2.*f-1.)*span;
    float lag = lane*.035;
    float h = max(0.,age-lag);
    float side = mod(lane,2.)<.5 ? -1. : 1.;
    float layer = ceil(lane*.5)*side;
    float t = f*6.283185+age*4.;
    float sway = sin(t*1.5+lane)*.12*layer;
    float lift = tilt*sin(a) + sway;
    float r = radius*(.94-.033*lane+.052*smoothstep(0.,.27,h));
    if(circle){
      lift = .24*sin(t*3.)+h*(1.+abs(layer)*.27)+.14*layer;
    } else if(thrust){
      // A spear pushes forward. Its filaments twist about the point.
      a = span*.38*(1.-f)*sin(t+lane*2.5);
      r *= .1+.9*f;
      lift = .14*sin(t+lane*2.)*(1.-f);
    } else {
      float ends = smoothstep(0.,.29,min(f,1.-f));
      r *= .41+.59*ends;
      lift += .12*layer + h*.22;
    }
    if(theme==2.) lift += .057*sin(f*61.+floor(age*12.))+.036*sin(123.*f);
    if(theme==3. || theme==4.) lift += .09*sin(13.*f+age*6.+lane);
    return vec3(sin(a)*max(inner,r),lift,cos(a)*max(inner,r));
  }
  void main(){
    float f=position.x, lane=position.z;
    float p=age+.12-lane*.035-f*.34;
    float rise=smoothstep(0.,.093,p), fade=1.-smoothstep(.24,.64,p);
    vec4 mv=modelViewMatrix*vec4(path(f,lane),1.);
    vec3 tangent=path(min(f+.004,1.),lane)-path(max(f-.004,0.),lane);
    vec2 dir=(mat3(modelViewMatrix)*tangent).xy;
    dir/=max(.00001,length(dir));
    float taper=pow(max(.0,4.*f*(1.-f)),lane==0.?.7:.43);
    float w=width*(lane==0.?1.:lane<3.?.17:.067);
    float side=w*position.y*taper*(.65+.55*rise)*(.55+.45*fade);
    mv.xy+=vec2(-dir.y,dir.x)*side*1.28;
    px=vec4(f,position.y*1.28,max(p,0.),rise*fade*(1.-smoothstep(.84,1.,age)));
    ink=vec4(lane==0.?0.:1.,lane*.27,echo?.84:1.,w);
    gl_Position=projectionMatrix*mv;
  }`;

const fragment = /* glsl */`
  uniform vec3 lo,mid,hi;
  uniform float theme,age,gain;
  uniform sampler2D tile;
  varying vec4 px,ink;
  float fog(vec2 uv){ return texture2D(tile,uv*.074).r; }
  void main(){
      if(px.w<.004)discard;
      float time=age*.56, power=1.;
      float x=px.x,y=px.y,p=px.z;
      vec2 coord=vec2(5.4*x-time*1.71+ink.y*56.,y*4.3);
      float n=.59*fog(coord)+.28*fog(coord*2.72-p*3.12);
      n+=.13*fog(coord*6.35);
      float tip=1.-smoothstep(.01,.21,p);
      float footprint=clamp(fwidth(y),.006,.6);
      float fine=sin(y*61.+3.7*n-8.*x)*(1.-smoothstep(.03,.24,footprint));
      float turn=theme==3.?.18*sin(x*17.+p*11.):0.;
      float bound=y+turn+.37*(n-.5)*power;
      float rim=abs(bound);
      float cut=smoothstep(.38,.67,p);
      float coverage=1.-smoothstep(.77,1.24,rim+cut*.71);
      float blade=1.-smoothstep(.0,.21,abs(bound-.57));
      float strand=exp(-19.*abs(bound-.37+.09*fine));
      float life=clamp(1.47-.95*rim+.53*(n-.5),0.,1.);
      float intensity=.77+.39*n+.34*tip;
      vec3 color;
      if(ink.x<.5){
        float band=smoothstep(.08,.72,bound+.21*(n-.5));
        color=lo*(.12+1.62*band)+mid*(.072+.96*band+strand)*intensity;
        color+=hi*blade*blade*(1.15+1.75*tip)+mid*.12*max(0.,fine);
        coverage*=.88+.12*n;
      }else{
        color=mix(mid,hi,pow(life,4.)*.83)*(.68+2.12*life+tip);
        coverage*=life;
      }
      float flow=x*11.-time*2.65+ink.y*24.;
      float wake=bound+.167*sin(flow*.52)+.08*(n-.5);
      float fiber=.5+.5*cos(wake*22.+2.8*n+flow*.71);
      float thin=.065/(.065+footprint);
      float threads=smoothstep(.66,.93,fiber)*smoothstep(.16,.71,n)*thin;
      if(ink.w>.12){
        float line=abs(wake+.47-.06*fine);
        float etch=(1.-smoothstep(.014,.043+footprint,line))*thin;
        float erode=smoothstep(.36,.88,cut+.42*(1.-n)+.13*fiber);
        color+=mid*.44*threads+hi*etch*(.32+.67*tip);
        color*=.81+.28*n+.11*threads;
        coverage*=1.-.72*erode;
      }
      if(theme==2.){
        float field=bound+.52+.21*sin(x*49.+n*7.);
        float lightning=(1.-smoothstep(.0,.035+footprint,abs(field)))*thin;
        color=mix(lo*.15,color,smoothstep(-.83,.41,bound))+hi*lightning*2.25;
        color+=mid*(exp(-6.*abs(field))*.56+threads*.33);
      }
      if(theme==3.){
        float foam=smoothstep(.48,.74,n)*smoothstep(.11,.8,bound);
        float film=abs(wake-.39+.075*sin(flow*1.9));
        float glint=(1.-smoothstep(.01,.06+footprint,film))*thin;
        color+=hi*(foam*1.28+glint*1.52)+mid*(.28*threads+.24*pow(.5+.5*fine,4.));
      }
      if(theme==0.){
        float flame=smoothstep(.42,.75,n-.2*bound);
        color+=mid*flame*(.5+tip)+hi*threads;
        coverage*=smoothstep(.05,.43,n+.22+.26*bound);
      }else if(theme==1.){
        float facet=fract(13.*x+.33*bound+2.*n);
        color+=hi*(.24*step(.69,facet)+.54*pow(facet,14.));
      }else if(theme==4.){
        color+=hi*.74*threads;
        coverage*=.62+.38*smoothstep(.15,.71,n+.36*fine);
      }
      gl_FragColor=vec4(color*ink.z,clamp(coverage*px.w*gain,0.,1.));
      #include <colorspace_fragment>
  }`;

function palette(ink: ElementInk) {
  return {
    age:{value:0}, gain:{value:1}, theme:{value:styles[ink.id]},
    lo:{value:new THREE.Color(ink.glow).multiplyScalar(.09)},
    mid:{value:new THREE.Color(ink.glow)}, hi:{value:new THREE.Color(ink.edge)}
  };
}

export function spiritThreads(ink: ElementInk, vertexShader: string, parameters: Record<string,THREE.IUniform>) {
  const uniforms={...palette(ink),tile:{value:surfaceNoise()},...parameters};
  const mat=tagMat(new THREE.ShaderMaterial({
    uniforms,vertexShader,fragmentShader:fragment,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  }),CLS.fx);
  const mesh=markCombatFx(new THREE.Mesh(arcs[quality==='baja' ? 0 : 1],mat));
  mesh.frustumCulled=false;
  mesh.renderOrder=3;
  return mesh;
}

interface Cut {
  // Signed half-angle gives the travel direction. Origin is at blade height.
  span: number; radius: number; tilt: number; inner?: number;
  echo?: boolean; compact?: boolean; thrust?: boolean;
}

export function spiritCut(at: THREE.Vector3, yaw: number, ink: ElementInk, cut: Cut) {
  const compact = cut.compact || quality==='baja';
  if (activeArcs >= (compact ? 8 : 18) || at.distanceToSquared(player.pos) > (38+cut.radius)**2) return;
  const circle = Math.abs(cut.span)===Math.PI;
  const width = THREE.MathUtils.clamp(cut.radius*.092,.19,.46)*(cut.echo ? .57 : 1);
  const uniforms = {
    ...palette(ink), span:{value:cut.span}, radius:{value:cut.radius}, tilt:{value:cut.tilt},
    width:{value:width}, inner:{value:cut.inner ?? 0}, circle:{value:circle}, echo:{value:!!cut.echo},
    thrust:{value:!!cut.thrust}, tile:{value:surfaceNoise()}
  };
  const mat = ribbonPool.take(uniforms,()=>tagMat(new THREE.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  }),CLS.fx));
  const mesh = markCombatFx(new THREE.Mesh(arcs[compact ? 0 : 1],mat));
  mesh.position.copy(at);
  mesh.rotation.y=yaw;
  mesh.frustumCulled=false;
  mesh.name='eteru-stroke-'+ink.id;
  mesh.renderOrder=3;
  activeArcs++;
  addVfxProp(mesh,[],circle ? .54 : cut.echo ? .35 : .43,p=>{
    uniforms.age.value=p.t/p.life;
    uniforms.gain.value=(cut.echo ? .78 : 1)*(state.viewMode==='hybrid' ? .37 : 1);
  }).cleanup=()=>{ activeArcs--; ribbonPool.release(mat); };
}

const sparkVertex = /* glsl */`
  uniform float age,theme;
  attribute vec4 flight;
  attribute vec3 parcel;
  varying vec4 px;
  varying float tint;
  void main(){
    float p=clamp((age-flight.w)/parcel.x,0.,1.);
    bool shard=position.z>.5;
    float loft=shard ? 1.95 : .62;
    if(theme==0.) loft*=.3;
    vec3 at=flight.xyz*(1.-pow(1.-p,1.69));
    at.y-=loft*p*p;
    vec4 mv=modelViewMatrix*vec4(at,1.);
    float size=parcel.y*length(modelViewMatrix[0].xyz)*(1.-.57*p);
    vec2 uv=position.xy;
    if(!shard){
      vec2 line=(mat3(modelViewMatrix)*(flight.xyz-vec3(0.,loft*p,0.))).xy;
      vec2 dir=line/max(.0001,length(line));
      uv=dir*uv.x*(2.8+parcel.z*4.3)+vec2(-dir.y,dir.x)*uv.y;
    }else{
      float a=6.283185*(p*1.3+parcel.z);
      uv=mat2(cos(a),sin(a),-sin(a),cos(a))*vec2(uv.x*1.8,uv.y*.76);
    }
    mv.xy+=size*uv;
    px=vec4(position,smoothstep(.0,.09,p)*(1.-smoothstep(.28,1.,p)));
    tint=parcel.z;
    gl_Position=projectionMatrix*mv;
  }`;
const sparkFragment = /* glsl */`
  uniform vec3 lo,mid,hi;
  uniform float gain,theme;
  varying vec4 px;
  varying float tint;
  void main(){
    if(px.w<.004) discard;
    vec3 col=mix(mid,hi,tint*.62);
    float a;
    if(px.z<.5){
      float streak=length(vec2(px.x-clamp(px.x,-.41,.4),px.y*.96))-.27;
      float core=1.-smoothstep(.0,.18+fwidth(streak),streak);
      a=.84*core+.71*pow(max(0.,1.-length(px.xy)),2.);
      col=mix(col,hi*2.1,.67*core);
    }else if(theme==3.){
      float tear=length(px.xy-vec2(clamp(px.x,-.46,.21),0.))-.51-.23*px.x;
      a=1.-smoothstep(.0,.11+fwidth(tear),tear);
      col+=hi*.69*exp(-7.*abs(tear+.13));
    }else{
      float facet=abs(px.y)+px.x*.34;
      a=1.-smoothstep(.33,.44,facet);
      col=mix(lo,col,smoothstep(.05,.64,facet+.4*tint));
    }
    gl_FragColor=vec4(col,min(1.,a)*px.w*gain);
    #include <colorspace_fragment>
  }`;

export function spiritImpact(at: THREE.Vector3, yaw: number, ink: ElementInk, size: number) {
  const compact = quality==='baja' || size<.8;
  if (activeBursts >= (compact ? 8 : 16) || at.distanceToSquared(player.pos)>38**2) return;
  const uniforms=palette(ink);
  const mat=burstPool.take(uniforms,()=>tagMat(new THREE.ShaderMaterial({
    uniforms,vertexShader:sparkVertex,fragmentShader:sparkFragment,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false
  }),CLS.fx));
  const mesh=markCombatFx(new THREE.Mesh(sparks[compact ? 0 : 1],mat));
  mesh.position.copy(at);
  mesh.rotation.set(0,yaw,Math.sin(at.x*7+at.z*13)*.24,'YXZ');
  mesh.scale.setScalar(size);
  mesh.frustumCulled=false;
  mesh.name='eteru-impact-'+ink.id;
  mesh.renderOrder=4;
  activeBursts++;
  addVfxProp(mesh,[],.48+size*.24,p=>{
    uniforms.age.value=p.t/p.life;
    uniforms.gain.value=state.viewMode==='hybrid' ? .48 : 1;
  }).cleanup=()=>{ activeBursts--; burstPool.release(mat); };
}

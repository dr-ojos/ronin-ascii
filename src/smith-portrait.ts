import * as T from 'three';
import { mesh } from './samurai';
import { headAsset } from './assets';
import { realHead, SCAN } from './real-head';
import { taperTube } from './beast-art';
import { bronze, brass, iron, shadow, ember, steel } from './smith-materials';

export type Point = [number,number,number];
export function stroke(parent:T.Group, mat:T.Material, path:Point[], width:number, tip=width) {
  return mesh(taperTube(path,width,tip,7,Math.min(40,Math.max(5,path.length*3))).deleteAttribute('color'),mat,parent);
}

// A curved plate or panel with its own UVs. Coordinates go left to right and hem to neck.
export function panel(parent:T.Group, mat:T.Material, cols:number, rows:number, at:(x:number,t:number)=>Point) {
  const g=new T.PlaneGeometry(2,1,cols,rows), p=g.attributes.position;
  for(let i=0;i<p.count;i++) p.setXYZ(i,...at(p.getX(i),p.getY(i)+.5));
  g.computeVertexNormals();
  return mesh(g,mat,parent);
}

// Shape the hair on Masa's private copy of the scan. Keep the original coordinates
// for growth direction and colour so no separate shell can drift off the jaw.
function cropHair(face:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>,eyes:T.Texture) {
  const {geometry,material}=face, {position:p,normal:n}=geometry.attributes;
  geometry.setAttribute('aFace',p.clone());
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+.1, y=p.getY(i), z=p.getZ(i);
    const crown=smooth(y,2.55,3.48);
    const comb=x+.24*z+.07*Math.sin(2*z+1.8*x);
    const wave=.038*Math.cos(15*comb)+.025*Math.cos(26*comb)+.012*Math.sin(35*comb);
    const chin=(1-smooth(y,-.36,.13))*smooth(z,1.06,1.92);
    const cheek=smooth(Math.abs(x),.48,.97)*smooth(z,.41,.98)*(1-smooth(y,.2,.67));
    const depth=crown*(.204+wave)+.052*cheek+.128*chin;
    p.setXYZ(i,p.getX(i)+depth*n.getX(i),y+depth*n.getY(i)-.135*chin,z+depth*n.getZ(i));
  }
  material.userData.titanSurface=true;
  material.onBeforeCompile=sh=>{
    sh.vertexShader='attribute vec3 aFace; varying vec3 vFace;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vFace=aFace;');
    sh.uniforms.uSmithEye={value:eyes};
    sh.fragmentShader='uniform sampler2D uSmithEye; varying vec3 vFace;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=vFace+vec3(.10,0.,0.);
      float ax=abs(q.x), y=q.y, z=q.z;
      float cheek=smoothstep(.53,1.34,ax);
      float grain=sin(125.*q.x+39.*y)*sin(63.*z-119.*y);
      float line=2.5-1.78*(1.-smoothstep(-1.37,.12,z))+.066*sin(q.x*8.);
      line-=.51*smoothstep(.92,1.4,ax);
      float fringe=.046*sin(27.*q.x+z)+.03*sin(40.*z);
      float scalp=smoothstep(line-.15,line+.04,y+.055*grain+fringe);
      float temple=(1.-smoothstep(.10,.32,abs(z-.66-.08*(1.5-y))+.032*grain))
        *smoothstep(.91,1.24,ax)*smoothstep(.41,.86,y);
      float jawline=.11+.69*smoothstep(.27,1.12,ax)+.13*(1.-smoothstep(.02,.27,ax));
      float jaw=smoothstep(-.078,.09,jawline-y+.042*grain+.026*sin(ax*31.))
        *smoothstep(.78,1.48,z+.7*cheek)*smoothstep(-.87,-.50,y);
      float lipY=y+.37*ax*ax+.095*ax;
      float lip=smoothstep(.465,.545,lipY+.027*grain)*(1.-smoothstep(.675,.80,lipY+.045*grain))
        *(1.-smoothstep(.58,.77,ax))*smoothstep(1.81,2.01,z)*(1.-.35*exp(-abs(q.x)*31.));
      float browY=1.99+.128*smoothstep(.2,.79,ax)-.12*smoothstep(.77,1.21,ax);
      float brow=(1.-smoothstep(.045,.112,abs(y-browY)+.02*grain))*
        smoothstep(.11,.28,ax)*(1.-smoothstep(.86,1.16,ax))*smoothstep(1.3,1.81,z);
      float beard=max(jaw,lip);
      float hair=max(max(scalp,temple),max(beard,brow));
      float comb=q.x+.24*z+.07*sin(2.*z+1.8*q.x);
      // Follow the temples towards the nape. Break up the highlights along
      // the grain and filter the finest strands when the camera pulls away.
      float sides=smoothstep(.6,1.55,ax)*(1.-smoothstep(2.45,3.54,y));
      float beardFlow=atan(q.x,z)*1.68+.12*q.x*y+.016*sin(5.*y+q.x*4.);
      float sweep=mix(comb,sign(q.x)*(.37*z+.69*y),sides);
      float u=mix(sweep,beardFlow,max(beard,temple));
      u=mix(u,y+ax*.78,lip);
      u=mix(u,y-ax*.34,brow);
      float phase=218.*u+sin(u*62.)*2.+sin(y*11.+z*7.);
      float detail=1.-smoothstep(1.,3.14,fwidth(phase));
      float fibre=sin(phase)+.7*sin(phase*.66+7.*sin(43.*u));
      float stria=sin(u*91.+1.7*cos(48.*u)+sin(11.*z+2.*y));
      float streak=.70+.21*cos(15.*u)+.14*sin(36.*u+sin(z*6.))
        +detail*(.19*fibre+.13*stria+.13*grain);
      vec3 silver=mix(vec3(.112,.098,.091),vec3(.24,.217,.201),smoothstep(.49,1.17,ax));
      silver*=.72+.47*smoothstep(2.56,3.96,y)+.39*beard-.39*brow;
      diffuseColor.rgb=mix(diffuseColor.rgb,silver*max(.11,streak),hair);
      // Conform both eyes to the lids, including at grazing angles.
      vec2 eyeUv=vec2((ax-.622)/.594,(y-1.715-.036*(ax-.622))/.312)+.5;
      vec4 eye=texture2D(uSmithEye,clamp(eyeUv,0.,1.));
      diffuseColor.rgb=mix(diffuseColor.rgb,eye.rgb,eye.a*smoothstep(1.49,1.78,z));
    `);
  };
  material.customProgramCacheKey=()=>'masa-crop';
}

// Two horizontal sections of the actual skull, sampled once at construction.
// The band follows the asymmetric forehead from the brow to the nape.
function headband(group:T.Group,face:T.Mesh,cloth:T.Material) {
  const count=36, ray=new T.Raycaster(), dir=new T.Vector3();
  const rings=[2.33,2.84].map(height=>Array.from({length:count},(_,i)=>{
    const a=(i*2/count-1)*Math.PI;
    dir.set(Math.sin(a),0,Math.cos(a));
    ray.set(dir.clone().multiplyScalar(4).setY(height),dir.clone().negate());
    const hit=ray.intersectObject(face,false)[0];
    const contact=hit?.point ?? new T.Vector3(dir.x*1.58,height,dir.z*2.16);
    return contact.addScaledVector(dir,.084);
  }));
  function at(u:number,v:number):Point {
    const j=(u+1)*count/2, i=Math.floor(j), t=j-i;
    const [lo,hi]=rings.map(r=>r[i%count].clone().lerp(r[(i+1)%count],t));
    const p=lo.lerp(hi,v), a=u*Math.PI, fold=.029*Math.sin(v*12+2*a);
    return [p.x+fold*Math.sin(a),p.y+.045*Math.sin(2*a),p.z+fold*Math.cos(a)];
  }
  panel(group,cloth,count*2,10,at);
  for(const v of [.13,.87]){
    const path=Array.from({length:count+1},(_,i)=>at(i*2/count-1,v));
    stroke(group,bronze,path,.026);
  }
  const [x,y,z]=at(-.015,.5);
  mesh(new T.OctahedronGeometry(.205),brass,group,x,y,z+.034).scale.set(.76,1,.39);
  for(const s of [-1,1]) stroke(group,cloth,[at(1,.48),[s*.54,1.82,-2.22],[s*.77,.64,-1.76]],.22,.095);
}

function veteran(head:T.Group, cloth:T.Material) {
  const {group}=realHead({tint:0xf6c8a8,hair:0xf6c8a8,eyeStyle:'vagabond'});
  const [face,left,right]=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
  group.remove(left,right);
  cropHair(face,left.material.map!);
  headband(group,face,cloth);
  const k=.056;
  group.scale.setScalar(k); group.position.set(.1*k,.135-SCAN.crown*k,-.01); head.add(group);
}

function dawnMask(head:T.Group,cloth:T.Material) {
  // Russet-lined folded hood. The brow and cheek plates meet along a raised central keel.
  panel(head,cloth,56,24,(u,v)=>{
    const a=u*Math.PI,r=(.145-.024*v+.009*Math.cos(11*a+v*5))*Math.sqrt(1-v**5);
    return [r*Math.sin(a),-.17+.352*v+.011*Math.sin(a*3),-.044+r*Math.cos(a)];
  });
  const plate = (u:number,v:number):Point=>{
    const w=Math.abs(u), width=.061+.049*Math.sin(v*2.52);
    return [u*width,-.143+v*.297+w*(.055-.09*v),
      .122+.038*Math.sin(v*3.1)-.063*w*w-.021*Math.min(1,w*5)+.009*Math.cos(w*12)];
  };
  panel(head,iron,48,30,plate);
  function seam(m:T.Material,coords:[number,number][],r:number,tip=r){
    return stroke(head,m,coords.map(([u,v])=>plate(u,v)),r,tip);
  }
  for(const s of [-1,1]){
    const b=(u:number,v:number)=>plate(s*u,v);
    seam(bronze,[[0,0],[s*.88,.09],[s,.35],[s,.8],[0,1]],.009,.006);
    seam(brass,[[0,.56],[s*.42,.68],[s*.86,.76],[s,.79]],.008,.004);
    seam(bronze,[[0,.6],[s*.35,.76],[s*.58,.93]],.012,.003);
    seam(shadow,[[s*.14,.516],[s*.45,.565],[s*.88,.623]],.016,.009);
    const eye=seam(ember,[[s*.18,.523],[s*.45,.565],[s*.82,.616]],.007,.002);
    eye.position.z=.015;
    seam(bronze,[[s*.98,.54],[s*.57,.42],[s*.31,.14],[0,0]],.008,.003);
    for(let j=0;j<3;j++){
      const v=.22+.067*j;
      seam(shadow,[[s*.11,v],[s*.27,v+.034],[s*.42,v+.08]],.005,.003);
      mesh(new T.SphereGeometry(.0048,8,6),brass,head,...b(.86,.25+.089*j));
    }
    // Flared crests swept back over the temples, with chased inner edges.
    stroke(head,bronze,[b(.9,.66),[s*.131,.098,.057],[s*.146,.174,-.008],[s*.128,.242,-.051]],.037,.001);
    stroke(head,brass,[b(.89,.73),[s*.118,.13,.061],[s*.132,.19,.001],[s*.128,.241,-.049]],.009,.001);
    for(let i=0;i<3;i++){
      stroke(head,steel,[[s*.098,.052-i*.039,.068],[s*.128,.019-i*.042,.009],
        [s*.145,-.051-i*.049,-.042]],.019,.002);
    }
  }
  seam(brass,[[0,.02],[0,.4],[0,.58],[0,.95]],.005);
  mesh(new T.OctahedronGeometry(.034),bronze,head,0,.089,.152).scale.set(.73,1.54,.52);
  mesh(new T.OctahedronGeometry(.021),ember,head,0,.089,.168).scale.set(.55,1.56,.4);
}

export function smithPortrait(head:T.Group,workshop:boolean,cloth:T.Material) {
  if(workshop || !headAsset) dawnMask(head,cloth);
  else veteran(head,cloth);
}

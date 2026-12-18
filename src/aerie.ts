// The cirque is streamed independently of the forest tiles. Its snow line
// and fissures follow the rock surfaces, including the broken summit edges.
import * as T from 'three';
import { aerieTextures } from './aerie-textures';
import { place, seeded, fbm } from './map';
import { groundY, HCELL } from './terrain';
import { addCollider, removeColliders } from './physics';

export const aerie = place('aerie');
const {sin,cos,PI}=Math;
const tau=PI*2;
const floor=(x:number,z:number)=>groundY(x+aerie.x,z+aerie.z);
const nestX=-9,nestZ=-19;

class Batch {
  pos:number[]=[];
  colors:number[]=[];
  index:number[]=[];
  point(x:number,y:number,z:number,col:T.Color){
    this.pos.push(x,y,z);
    this.colors.push(col.r,col.g,col.b);
  }
  strip(i:number,n:number){
    this.index.push(i-n-1,i-1,i,i-n-1,i,i-n);
  }
  get count(){return this.pos.length/3;}
  mesh(m:T.Material){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,m);
    mesh.receiveShadow=true;
    return mesh;
  }
}

// Two scales of stone with projection on the steep walls as well as the
// shelves. The packed roughness/occlusion map shares the same projections.
function cliffMaterial(){
  const load=(suffix:string)=>{
    const tex=new T.TextureLoader().load(import.meta.env.BASE_URL+'textures/dungeon/rock_01_'+suffix+'.jpg');
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;
    return tex;
  };
  const {atlas}=aerieTextures();
  const relief=load('nor_gl'), ore=load('arm');
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide,flatShading:false});
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{stone:{value:atlas},relief:{value:relief},ore:{value:ore}});
    s.vertexShader='varying vec3 ridge;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nridge=position;');
    s.fragmentShader=`
      varying vec3 ridge;
      uniform sampler2D stone,relief,ore;
      vec3 wall(vec2 coord){
        vec2 uv=.012+.473*abs(fract(coord*.5)*2.-1.);
        return texture2D(stone,uv).rgb;
      }
      vec3 outcrop(vec3 p,vec3 w){
        return wall(p.zy)*w.x+wall(p.xz)*w.y+wall(p.xy)*w.z;
      }
      vec3 strata(sampler2D m,vec3 p,vec3 w){
        return texture2D(m,p.yz).rgb*w.x+texture2D(m,p.xz).rgb*w.y+texture2D(m,p.xy).rgb*w.z;
      }
    `+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 face=normalize(cross(dFdx(ridge),dFdy(ridge)));
      vec3 w=pow(abs(face),vec3(5.)); w/=max(.001,w.x+w.y+w.z);
      vec3 p=ridge*.162;
      p.y+=.13*p.x-.072*p.z;
      vec3 blocks=outcrop(p*.41,w);
      vec3 fine=outcrop(p+blocks*.068,w);
      vec2 pack=strata(ore,p,w).rg;
      float snow=smoothstep(.29,.79,face.y + .066*(ridge.y-61.) + (blocks.g-.28)*1.9);
      float moss=smoothstep(.25,.88,face.y+1.1*(fine.g-.34))*(1.-smoothstep(34.,52.,ridge.y));
      vec3 bed=(.42+.58*pack.r)*mix(fine,blocks,.24)*(.24+2.15*blocks);
      bed*=(vec3(.37)+1.88*diffuseColor.rgb);
      bed=mix(bed,vec3(.128,.154,.056)*(.35+fine.g*2.34),moss*.84);
      diffuseColor.rgb=mix(bed,vec3(.6,.67,.71)*(.64+fine.g),snow);
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.49,.99,pack.g);')
      .replace('#include <normal_fragment_maps>',`
      vec2 dx=strata(relief,p,w).rg*2.-1.;
      vec3 grad=normalize(cross(dFdx(ridge+face*fine.g*.072),dFdy(ridge+face*fine.g*.072)));
      normal=normalize(normal+.84*mat3(viewMatrix)*(grad-face));
      vec3 detail=w.x*vec3(0.,dx)+w.y*vec3(dx.x,0.,dx.y)+w.z*vec3(dx,0.);
      normal=normalize(normal+mat3(viewMatrix)*detail*.76);
    `);
  };
  mat.addEventListener('dispose',()=>{relief.dispose();ore.dispose();});
  return mat;
}

function alpineTrack(detail:T.Texture){
  // Sample the same triangle diagonals as buildTerrainMesh. A road decal on a
  // bilinear surface would sink into the coarse ground on the steep approach.
  const material=new T.MeshStandardMaterial({
    map:detail,roughness:.94,bumpMap:detail,bumpScale:.032,vertexColors:true,
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  const geo=new T.PlaneGeometry(100,125,160,200).rotateX(-PI/2);
  const p=geo.getAttribute('position'), uv=geo.getAttribute('uv'), colors=[];
  const sm=T.MathUtils.smoothstep;
  const tile=(a:number)=>.512+.473*Math.abs(2*(a-Math.floor(a))-1);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)+12.5;
    const X=Math.floor(x/HCELL)*HCELL,Z=Math.floor(z/HCELL)*HCELL;
    const u=(x-X)/HCELL,v=(z-Z)/HCELL;
    const y=u+v<=1?floor(X,Z)*(1-u-v)+floor(X+HCELL,Z)*u+floor(X,Z+HCELL)*v:
      floor(X+HCELL,Z+HCELL)*(u+v-1)+floor(X+HCELL,Z)*(1-v)+floor(X,Z+HCELL)*(1-u);
    const grain=fbm(x*.49,z*.49,3),d=Math.hypot(x,z);
    const line=Math.abs(x-2*sin(z*.2))+(grain-.5)*2.7;
    const path=(1-sm(line,.81,2.6)) * sm(z,-25,-18);
    const clearing=sm(d,20,41)*(1-sm(d,41,49));
    const cover=Math.max(path,.83*clearing,.37*(1-sm(d,24,41)));
    p.setXYZ(i,x,y-.14,z);
    // Repeat inside the top-right atlas region, with matching UV edges.
    uv.setXY(i,tile(x/6.25),tile(z/6.25));
    const value=.88+.48*grain;
    colors.push(value,value,value*.9,cover*(1-sm(z,57,74)));
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geo.computeVertexNormals();
  const path=new T.Mesh(geo,material);
  path.receiveShadow=true;
  path.renderOrder=-5;
  return path;
}

function build(){
  const group=new T.Group();
  group.position.set(aerie.x,0,aerie.z);
  const R=seeded(47353), rock=new Batch(), field=new Batch(), branches=new Batch();
  const barrier=(x:number,z:number,r:number)=>addCollider({x:aerie.x+x,z:aerie.z+z,r},group);
  function crag(x:number,z:number,r:number,h:number,peak=false){
    const y=floor(x,z)-(r<1?.146:0),n=peak?32:r>1?15:7,rows=peak?21:r>1?8:4;
    const lean=R()*.53-.24, skew=R()*.51-.23, phase=R()*tau, color=new T.Color().setHSL(.07+.055*R(),.135,.41+.24*R());
    const rib=Array.from({length:n},()=>.59+.61*R());
    for(let j=0;j<=rows;j++){
      const t=j/rows, lip=(j%4===2?.078:0), shape=peak?(1-.34*t-.25*t**6):(1-.76*t*t);
      for(let i=0;i<=n;i++){
        const a=tau*i/n+phase;
        const split=fbm(x+cos(a)*3+t,z+sin(a)*3-t*2,3);
        const ridge=(.68+split*.58)*rib[i%n];
        const rad=r*(shape+lip)*ridge*(j===rows?0:1);
        const corner=peak?.55:.73;
        const px=x+rad*Math.sign(cos(a))*Math.abs(cos(a))**corner+r*t*lean;
        const pz=z+rad*Math.sign(sin(a))*Math.abs(sin(a))**corner*.82+r*t*skew;
        const rise=t+h**-.12*.37*(split-.54)+.14*cos(a+phase)*t;
        const py=y+h*(j===rows?1:rise)- (j===0?Math.max(.08,r*.87):0);
        const col=color.clone().multiplyScalar((.23+.81*ridge)*(.49+.55*t)*(j%4===1?.48:1));
        rock.point(px,py,pz,col);
        if(i&&j)rock.strip(rock.count-1,n+1);
      }
    }
    if(r>1)barrier(x,z,r*.93);
  }
  // A broken horseshoe with a wide opening at the southern end. Satellite
  // slabs pick up the same tilt and cast shadows over the talus.
  for(const [x,z,r,h] of [[-52,-24,17,26],[-48,-51,22,47],[-30,-62,17,39],[-13,-72,23,56],[6,-55,13,26],[23,-65,21,42],[41,-56,14,53],[52,-34,21,32],[59,-5,16,28],[54,20,15,24],[-57,12,18,31],[-44,34,13,21]]){
    crag(x,z,r*1.11,h*.67,true);
    for(let i=0;i<8;i++){
      const a=tau*i/8+R()*.4;
      crag(x+r*.71*cos(a),z+r*.63*sin(a),r*(.26+.32*R()),h*(.23+.42*R()),true);
    }
  }
  for(let k=0;k<42;k++){
    const a=R()*tau,d=29+R()*17,x=sin(a)*d,z=cos(a)*d;
    if(z>0&&Math.abs(x)<20)continue;
    crag(x,z,2+R()*4,2+R()*8);
    for(let i=0;i<7;i++)crag(x+R()*9-4,z+R()*8-4,.25+R()*1.6,.3+R()*1.8);
  }
  for(let k=0;k<134;k++){
    const x=R()*54-27,z=R()*54-27;
    for(let i=0;i<7;i++){
      const r=.043+R()**3*.29;
      crag(x+R()*3,z+R()*2,r,r*(.24+.35*R()));
    }
  }
  for(let i=0;i<58;i++){
    const a=R()*tau,d=15+R()*12,x=sin(a)*d,z=cos(a)*d;
    if(Math.abs(x)<6 || Math.hypot(x-nestX,z-nestZ)<5)continue;
    for(let j=0;j<5;j++){
      const r=.26+R()**2*1.84;
      crag(x+R()*3,z+R()*2,r,r*(.55+.38*R()));
    }
  }
  // Flat shelves under the turf and an uneven scree line across the pass.
  const shelves=seeded(316047);
  for(let i=0;i<126;i++){
    const x=shelves()*39-19,z=shelves()*44-22;
    if(Math.hypot(x,z)<5||Math.abs(x)<2.1)continue;
    const r=.51+shelves()*.47;
    crag(x,z,r,r*(.07+.236*shelves()));
  }
  const cliffs=rock.mesh(cliffMaterial());
  const {detail}=aerieTextures();
  group.add(cliffs,alpineTrack(detail));
  // Tapered branches and clustered, drooping pine sprays.
  function bough(x:number,y:number,z:number,X:number,Y:number,Z:number,r:number,col:number){
    const f=new T.Vector3(X-x,Y-y,Z-z).normalize();
    const u=new T.Vector3(-f.z,0,f.x).normalize(),v=f.clone().cross(u);
    for(let j=0;j<2;j++)for(let i=0;i<=5;i++){
      const a=tau*i/5,s=r*(j?.24:1),off=u.clone().multiplyScalar(s*cos(a)).addScaledVector(v,s*sin(a));
      branches.point((j?X:x)+off.x,(j?Y:y)+off.y,(j?Z:z)+off.z,new T.Color(col).multiplyScalar(.67+.33*j));
      if(i&&j)branches.strip(branches.count-1,6);
    }
  }
  function spray(x:number,y:number,z:number,a:number,w:number,l:number,rise:number,c:number){
    const id=field.count,dx=cos(a),dz=sin(a),tint=new T.Color(c);
    field.point(x,y,z,tint.clone().multiplyScalar(.48));
    field.point(x+dx*l*.55+dz*w,y+.63*rise,z+dz*l*.55-dx*w,tint);
    field.point(x+dx*l,y+rise,z+dz*l,tint.clone().multiplyScalar(1.3));
    field.point(x+dx*l*.55-dz*w,y+.54*rise,z+dz*l*.55+dx*w,tint);
    field.index.push(id,id+1,id+2,id,id+2,id+3);
  }
  // Curved, alpha-tested sprays surround the trunk at different heights.
  // The textures contain individual branches. Every tree has a solid trunk
  // and a different silhouette when viewed from another side.
  const needles=new Batch(),uv:number[]=[];
  const needleMat=new T.MeshLambertMaterial({map:detail,side:T.DoubleSide,vertexColors:true});
  needleMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 sprig=texture2D(map,vMapUv).rgb;
      if(max(sprig.g,sprig.r)<.016) discard;
      diffuseColor.rgb*=sprig;
    `);
  };
  for(let i=0;i<135;i++){
    const a=tau*R(),d=26+R()*29,x=d*sin(a),z=d*cos(a),y=floor(x,z);
    if(z>0&&Math.abs(x)<21)continue;
    const h=3.6+R()**2*12;
    bough(x,y-1.2,z,x+.12,y+h,z,.018*h,0x483523);
    barrier(x,z,.029*h);
    for(let j=0;j<78;j++){
      const t=j/78,b=j*2.4+R()*.44,l=h*(.239-.201*t)*(.71+.61*R());
      const py=y+h*(.18+.815*t),fall=l*(.24+R()*.48-.64*t);
      const cell=R()>.5?.5:0,w=l*(.49+.24*R());
      const tint=new T.Color(.49+t*.47,.79+t*.64,.85+t*.47);
      for(let k=0;k<3;k++)for(let left=0;left<=1;left++){
        const v=k/2,offset=(left*2-1)*w;
        needles.point(x+cos(b)*l*v-sin(b)*offset,py-v*fall-.094*l*k*(2-k)+offset*sin(j)*.41,z+sin(b)*l*v+cos(b)*offset,tint);
        uv.push(cell+.009+left*.482,.009+v*.482);
        if(k&&left)needles.strip(needles.count-1,2);
      }
    }
  }
  const pines=needles.mesh(needleMat);
  pines.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  pines.receiveShadow=true;
  group.add(pines);
  // Interwoven sticks on a low shelf. Three eggs in the hollow.
  const ny=floor(nestX,nestZ);
  barrier(nestX,nestZ,3.46);
  for(let i=0;i<510;i++){
    const a=tau*R(),r=1.9+R()*1.66,b=a+.42+R()*.76;
    const y=ny+.1+R()*.92;
    bough(nestX+r*sin(a),y,nestZ+r*cos(a),nestX+r*sin(b),y+R()*.73-.3,nestZ+r*cos(b),.073+.093*R(),[0x513321,0xa97f4c,0x76553e,0xceb07c][i%4]);
  }
  const shell=new T.SphereGeometry(1,60,42);
  const shellPos=shell.getAttribute('position'), colors=[];
  for(let i=0;i<shellPos.count;i++){
    const x=shellPos.getX(i),y=shellPos.getY(i),z=shellPos.getZ(i);
    const taper=1-.18*y;
    shellPos.setXYZ(i,x*taper,y,z*taper);
    const fleck=fbm(x*14+z*9,y*19-z*12,3);
    const pigment=new T.Color(0xfff1cc).lerp(new T.Color(0x6c361f),T.MathUtils.smoothstep(fleck,.54+.07*y,.76));
    colors.push(...pigment.multiplyScalar(.79+.21*y).toArray());
  }
  shell.computeVertexNormals();
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const eggs=new T.InstancedMesh(shell,new T.MeshStandardMaterial({vertexColors:true,roughness:.84}),3);
  for(let i=0;i<3;i++){
    const a=i*tau/3;
    eggs.setMatrixAt(i,new T.Matrix4().compose(new T.Vector3(nestX+.88*cos(a),ny+.81,nestZ+.88*sin(a)),new T.Quaternion().setFromEuler(new T.Euler(.27,0,a*.16)),new T.Vector3(.67,1.04,.67)));
  }
  eggs.castShadow=true;
  group.add(eggs);
  // Drifts of alpine daisies, buttercups and purple spires.
  for(let i=0;i<270;i++){
    const x=R()*53-26,z=R()*55-27,col=[0xffefc8,0xefae2d,0x9169eb][i%3];
    for(let k=0;k<10;k++){
      const px=x+R()*3.6,pz=z+R()*3.6,y=floor(px,pz)-.13;
      const h=.23+R()*.29;
      if(Math.abs(px-2*sin(pz*.2))<2.4)continue;
      for(let j=0;j<4;j++)spray(px,y,pz,j*2.4,.014,.116,h*(.42+R()*.58),0x778337);
      for(let j=0;j<5;j++)spray(px,y+h,pz,tau*j/5,.024,.058,.016+R()*.052,col);
      if(i%3===2)for(let j=0;j<7;j++)spray(px,y+h+j*.021,pz,j*2.4,.023,.039,.05,col);
    }
  }
  const twigs=branches.mesh(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.98}));
  twigs.castShadow=true;
  const green=field.mesh(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  const normal=green.geometry.getAttribute('normal');
  for(let i=0;i<normal.count;i++)normal.setXYZ(i,0,1,0);
  group.add(twigs,green);
  return group;
}

let landscape:T.Group|undefined;
export function streamAerie(scene:T.Scene,x:number,z:number){
  const d=Math.hypot(x-aerie.x,z-aerie.z);
  if(!landscape&&d<170){
    landscape=build();
    scene.add(landscape);
  }else if(landscape&&d>205){
    scene.remove(landscape);
    removeColliders(landscape);
    landscape.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose();
      if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();}
    });
    landscape=undefined;
  }
}

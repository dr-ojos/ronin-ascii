// The abbey of ash. All the masonry, wrought metal, thorn trees and scree
// are built once, in spatial batches. Only the fires and drifting ash move.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { addFlames } from './campfire';
import { bronzeTrim, dressedStone, dungeonFinishes } from './dungeon-finishes';
import { altarDistance, eclipseAltar, GATE_Z, northRoad, northWidth, sideRoad, trackDistance } from './eclipse-valley';
import { glow, mist, updateMist } from './eclipse-mist';
import { loadTrail } from './eclipse-materials';
import { nearVerge, scatterVerge, sentinels, type Plinth } from './eclipse-relics';
import { contactMap } from './eclipse-shadows';
import { addLight } from './lights';
import { lineDist,northTrails,seeded } from './map';
import { CLS, M, tagMat } from './materials';
import { addCollider } from './physics';
import { surfaceMaterial } from './surfaces';
import { groundY } from './terrain';

const V = T.Vector3, pi = Math.PI, tau = 2*pi;
const root = new T.Group(), gate = new T.Group(), grille = new T.Group();
const eclipseSeal = new T.Group();
const high: { group: T.Group; x: number; z: number; radius: number }[] = [];
const fires: T.Group[] = [];
const eyeDistance = {value:0};
const ash = new T.Points<T.BufferGeometry,T.PointsMaterial>();
const rand = seeded(341731);
const range = (a: number, b: number) => a+(b-a)*rand();
const signs = [-1,1];

// A coplanar corona avoids a camera-facing sprite cutting through the tilted disc.
function eclipseCorona() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d')!, rand=seeded(752);
  c.translate(256,256);
  const g=c.createRadialGradient(0,0,0,0,0,256);
  for(const [at,color] of [[0,'#070419'],[.27,'#190d36'],[.35,'#46125e'],[.384,'#a237e5'],
    [.396,'#fffaff'],[.41,'#d56cff'],[.51,'#9124f273'],[.78,'#763aff20'],[1,'#46009e00']] as const)
    g.addColorStop(at,color);
  c.fillStyle=g; c.fillRect(-256,-256,512,512);
  c.globalCompositeOperation='lighter';
  for(let i=0;i<560;i++) {
    c.rotate(tau*rand());
    c.strokeStyle=i%2?'#dd91ff39':'#9938ff45';
    c.beginPath(); c.moveTo(98,0);
    c.quadraticCurveTo(108,rand()*16,110+65*rand()**4,rand()*28);
    c.stroke();
    c.fillStyle='#edcbffac';
    c.fillRect(rand()*90,0,1.3,1.3);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return tagMat(new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false}),CLS.light);
}

function pennant() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 640;
  const c = canvas.getContext('2d')!;
  const dye = c.createLinearGradient(0,0,0,640);
  dye.addColorStop(0,'#47131f'); dye.addColorStop(.48,'#a41a1a'); dye.addColorStop(1,'#300e19');
  c.fillStyle = dye; c.fillRect(0,0,256,640);
  c.translate(128,232);
  c.strokeStyle = c.fillStyle = '#dfa35b';
  for (const s of signs) for (const x of [95,103,115]) c.fillRect(s*x,-232,x === 103 ? 4 : 1,640);
  for (const r of [45,53,79]) { c.beginPath(); c.arc(0,0,r,0,tau); c.lineWidth = r===53?5:2; c.stroke(); }
  c.fill(new Path2D('M0 -174 L18 -81 L0 -48 L-18 -81 Z M0 250 L-14 88 L0 48 L14 88 Z M0 -34 L10 0 L0 36 L-10 0Z'));
  for(let i=0;i<32;i++) {
    c.rotate(pi/16);
    c.fill(new Path2D('M-4 -61 L0 -76 L4 -61 Z'));
  }
  for(let i=0;i<18000;i++) {
    c.fillStyle = rand()>.5 ? '#140c13a0' : '#f7cb771b';
    c.fillRect(range(-128,128),range(-232,408),range(.4,2.4),range(.5,8));
  }
  for(let i=0;i<75;i++) c.clearRect(range(-128,128),range(265,410),range(1,7),range(8,124));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const cloth = tagMat(M(0xffffff,{ map, bumpMap:map, bumpScale:.012, side:T.DoubleSide, alphaTest:.5,
    roughness:.94, emissiveMap:map, emissive:0xdb8a68, emissiveIntensity:.39 }), CLS.building);
  const geo = new T.PlaneGeometry(1,1,24,28), p = geo.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), f=.5-y;
    p.setXYZ(i,x+.055*f*f*Math.sin(f*5),y+f**8*(.41*Math.abs(x)+rand()*.07),
      .035*Math.sin(x*22+f*4)+f*.07*Math.sin(f*7+x*5));
  }
  geo.computeVertexNormals();
  return new T.Mesh(geo,cloth);
}

function build() {
  mist(root);
  void loadTrail();
  void scatterVerge(root,true);
  void scatterVerge(root,false);
  const shade=contactMap();
  root.name = 'Paso del Eclipse';
  const slate = dressedStone('slate',0xb1ada9), rock = dressedStone('rock_01',0xa69c97);
  const outcrop = dressedStone('rock_01',0xa69c97,CLS.ground);
  const trim = bronzeTrim().clone(), glass = dungeonFinishes('fortaleza').glass.clone();
  const iron = tagMat(surfaceMaterial(M(0x342c2b,{metalness:.58,roughness:.48}), 'ruinStone'),CLS.building);
  const gold = tagMat(M(0xd69955,{metalness:.66,roughness:.43,emissive:0x391905}),CLS.building);
  const fire = tagMat(M(0xffae55,{emissive:0xff6313,emissiveIntensity:3.4}),CLS.light);
  const soul = tagMat(M(0x9efade,{emissive:0x38ffd7,emissiveIntensity:2.1}),CLS.light);
  const bark = tagMat(surfaceMaterial(M(0x3a2824),'wood'),CLS.bark);
  const cloth = pennant();
  // Dither foreground scenery in a cone around the camera ray. This also
  // works when the player turns around under a tower, without hiding enemies.
  function cutaway(mat:T.MeshStandardMaterial) {
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey();
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer);
      shader.uniforms.eyeDistance=eyeDistance;
      shader.fragmentShader='uniform float eyeDistance;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        float gap = eyeDistance-vViewPosition.z;
        if(gap>.42) {
          float d=length(vViewPosition.xy+vec2(0.,-.41));
          float coverage=smoothstep(.94,2.5,d)*smoothstep(.35,2.25,vViewPosition.z);
          float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(threshold>coverage) discard;
        }`);
    };
    mat.customProgramCacheKey=()=>key+'|eclipse';
  }
  for(const mat of [slate,rock,outcrop,iron,gold,trim,glass,bark,cloth.material,fire]) cutaway(mat);
  const block = new RoundedBoxGeometry(1,1,1,1,.052);
  const square = new T.BoxGeometry(), shaft = new T.CylinderGeometry(1,1,1,10);
  const point = new T.ConeGeometry(1,1,8), wedge = new T.CylinderGeometry(.54,1,1,6);
  const band = new T.TorusGeometry(1,.055,6,48), wheel = new T.CircleGeometry(1,48);
  const pebble = new T.DodecahedronGeometry(1);
  const crags = Array.from({length:5},(_,i)=>{
    const geo = new T.IcosahedronGeometry(1,2), p=geo.attributes.position;
    for(let k=0;k<p.count;k++){
      const x=p.getX(k), y=p.getY(k), z=p.getZ(k);
      const r=1+.13*Math.sin(7*x+4*z+i)*Math.cos(y*6+i)+.08*Math.sin(14*z+7*x+y*3);
      p.setXYZ(k, x*r+y*.24, Math.min(.79,y*r)+.14*x+.08*z, z*r);
    }
    const uv=geo.attributes.uv;
    for(let k=0;k<uv.count;k++) uv.setXY(k,uv.getX(k)*4,uv.getY(k)*2.4);
    geo.computeVertexNormals();
    return geo;
  });
  // Scanned limestone uses the stone colour underneath instance tint.
  for (const geo of [block,shaft,pebble,...crags]) {
    const p = geo.attributes.position, colors = new Float32Array(p.count*3);
    for (let k=0;k<p.count;k++) {
      const v = .81 + .22*p.getY(k);
      colors.set([v,v,v],3*k);
    }
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  type Batch = {mat:T.Material; geo:T.BufferGeometry; matrices:T.Matrix4[]; tint:T.Color[]; parent:T.Group};
  const batches = new Map<string,Batch>(), temp = new T.Object3D();
  let parent = root;
  const add = (geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,
      angle=0,yaw=0,tint=1,orient?:T.Quaternion) => {
    const key = [parent.id,geo.id,mat.id,Math.floor((x+20)/40),Math.floor((z+20)/40)].join('.');
    let b=batches.get(key);
    if(!b) { b={geo,mat,matrices:[],tint:[],parent}; batches.set(key,b); }
    temp.position.set(x,y,z); temp.scale.set(w,h,d);
    if(orient) temp.quaternion.copy(orient); else temp.rotation.set(0,yaw,angle,'YXZ');
    temp.updateMatrix(); b.matrices.push(temp.matrix.clone()); b.tint.push(new T.Color(tint,tint,tint));
  };
  const up = new V(0,1,0);
  function line(a:T.Vector3,b:T.Vector3,r:number,mat:T.Material,taper=false) {
    const delta=b.clone().sub(a), len=delta.length();
    add(taper?wedge:shaft,mat,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,r,len*1.04,r,0,0,1,
      new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
  }
  function highPart(x:number,z:number,radius:number,fn:()=>void) {
    const prev=parent, group=new T.Group();
    root.add(group); high.push({group,x,z,radius}); parent=group; fn(); parent=prev;
  }
  function light(x:number,z:number,k=1) {
    const y=groundY(x,z)-.15;
    add(shaft,slate,x,y+.53*k,z,.41*k,1.47*k,.41*k);
    for(const j of [0,.24,1,1.23]) add(shaft,trim,x,y+j*k,z,.51*k,.14*k,.51*k);
    add(wedge,iron,x,y+1.48*k,z,.72*k,.55*k,.72*k,pi);
    add(shaft,fire,x,y+1.73*k,z,.59*k,.09*k,.59*k);
    for(let i=0;i<8;i++) {
      const a=i*pi/4;
      add(point,iron,x+.65*k*Math.sin(a),y+1.88*k,z+.65*k*Math.cos(a),.096*k,.64*k,.096*k);
    }
    const f=new T.Group(); root.add(f); fires.push(f);
    f.position.set(x,y+1.64*k,z); f.scale.setScalar(k*.87); addFlames(f,Math.floor(rand()*1e5));
    addLight({x,y:y+2.37*k,z,color:0xff671e,intensity:58*k,distance:12*k,decay:1.57,flicker:1});
    glow(root,x,y+2.35*k,z,5.6*k,0xff5a18,.31);
    shade(x,z,1.42*k);
    addCollider({x,z,r:.49*k});
  }
  function banner(x:number,y:number,z:number,k:number) {
    add(shaft,gold,x,y,z,.043*k,2*k,.043*k,pi/2);
    add(cloth.geometry,cloth.material,x,y-1.97*k,z,1.59*k,3.94*k,1.6*k);
  }
  function pinnacle(x:number,y:number,z:number,h:number,r:number) {
    add(shaft,slate,x,y+.18*h,z,r,.36*h,r);
    for(const u of [.05,.29,.36]) add(shaft,trim,x,y+u*h,z,r*1.15,.042*h,r*1.15);
    add(point,slate,x,y+.67*h,z,r*1.18,.65*h,r*1.18);
    add(point,gold,x,y+.98*h,z,r*.21,.21*h,r*.21);
    for(const s of signs) add(point,rock,x+s*r,y+.41*h,z,r*.29,.37*h,r*.29);
  }
  function pier(x:number,y:number,z:number,h:number,r:number,broken=false) {
    const n=Math.ceil(h/.88);
    for(let i=0;i<n;i++) {
      const w=r*range(1.68,1.81);
      add(block,slate,x,y+(i+.5)*h/n-.3,z,w,h/n+.01,w,0,range(-.035,.035),range(.68,1.12));
    }
    for(const s of signs) for(const q of signs) {
      const a=x+s*.79*r,b=z+q*.79*r;
      add(shaft,rock,a,y+h*.5-.28,b,.21*r,h,.21*r);
      if(!broken) pinnacle(a,y+h-.06,b,r*2,.2*r);
    }
    for(const j of [0,.38,h-.56,h-.22]) {
      add(block,rock,x,y+j,z,r*2.21,.33,r*2.21);
      add(block,trim,x,y+j+.17,z,r*2.24,.068,r*2.24);
    }
    if(!broken) pinnacle(x,y+h,z,r*4.7,r*.89);
    shade(x,z,r*2.7,.96);
    addCollider({x,z,r:r*1.11});
  }
  // Two centred arcs meeting at a cusp, each voussoir cut to its tangent.
  function arch(x:number,y:number,z:number,r:number,depth:number,complete=true) {
    for(const s of signs) {
      const n=12, limit=complete?n:Math.floor(range(2,9));
      const at = (i:number) => {
        const a=i/n*Math.acos(.37);
        return new V(x+s*r*(Math.cos(a)-.37)/.63,y+r*1.52*Math.sin(a),z);
      };
      for(let i=0;i<limit;i++) {
        const a=at(i), b=at(i+1), len=a.distanceTo(b), rot=Math.atan2(a.x-b.x,b.y-a.y);
        const px=(a.x+b.x)/2, py=(a.y+b.y)/2;
        add(block,rock,px,py,z,r*.21,len*1.14,depth,rot,0,range(.79,1.28));
        for(const dir of signs) {
          add(block,slate,px,py,z+dir*depth*.5,r*.134,len*1.07,.19,rot);
          add(square,trim,px,py,z+dir*(depth*.5+.108),r*.062,len*1.05,.045,rot);
        }
      }
    }
  }
  function rose(x:number,y:number,z:number,r:number,lit=true) {
    if(lit) {
      add(wheel,glass,x,y,z,r,r,1);
      glow(parent,x,y,z+.27,r*5.2,0xf83918,.24);
      addLight({x,y,z:z+1.4,color:0xff4920,intensity:23,distance:8,decay:1.42});
    }
    for(const k of [.32,.91,1,1.14]) add(band,k===1?gold:iron,x,y,z+.05,r*k,r*k,r*1.32);
    for(let i=0;i<16;i++) {
      const a=i*pi/8,c=Math.cos(a),s=Math.sin(a);
      add(point,i%2?trim:gold,x+s*r*1.22,y+c*r*1.22,z+.025,.091*r,r*(i%2?.41:.84),.08*r,-a);
      add(band,iron,x+s*r*.62,y+c*r*.62,z+.08,.125*r,.342*r,r*.7,-a);
    }
    add(wheel,iron,x,y,z+.11,r*.31,r*.31,1);
    add(band,fire,x,y,z+.13,r*.27,r*.27,r*.29);
  }

  const gy=groundY(0,GATE_Z);
  root.add(gate,grille);
  high.push({group:gate,x:0,z:GATE_Z,radius:4.8});
  for(const s of signs) {
    pier(5*s,gy,GATE_Z,9.6,1.52);
    pier(8.22*s,gy,GATE_Z+1,7.6,1.05);
    for(let j=0;j<6;j++) add(block,slate,s*11,gy+j*1.14,GATE_Z-1,9,1.17,3);
    banner(s*5,gy+7.4,GATE_Z+1.89,1.26);
    light(3.84*s,GATE_Z+3.52,1.12);
    light(4.1*s,GATE_Z-5,.82);
  }
  parent=gate;
  arch(0,gy+4.72,GATE_Z,4,2.07);
  rose(0,gy+8.37,GATE_Z+1.42,1.61);
  parent=grille;
  for(let i=-9;i<=9;i++) {
    const h=8.84-i*i*.038;
    add(shaft,iron,i*.4,gy+h/2,GATE_Z,.091,h,.091);
    add(point,gold,i*.4,gy+.31,GATE_Z,.18,.84,.18,pi);
    for(const j of [1.14,3.84]) add(pebble,gold,i*.4,gy+j,GATE_Z+.17,.093,.093,.093);
  }
  for(const h of [1.14,3.84,4.18,5.52]) add(square,iron,0,gy+h,GATE_Z,7.65,.21,.31);
  rose(0,gy+2.61,GATE_Z+.24,1.28,false);
  parent=root;

  // On the east shoulder of the road. The eclipse floats between two bronze horns.
  {
    const { x, z } = eclipseAltar, y = groundY(x,z);
    addCollider({x,z,r:.94});
    for (const [h,r,depth,mat] of [[.03,1.14,.39,slate],[.26,.94,.11,gold],[.5,.78,.39,slate],
      [.73,.91,.12,gold],[.83,1,.13,iron],[.92,.81,.06,iron]] as const)
      add(shaft,mat,x,y+h,z,r,depth,r);
    for (let i=0;i<10;i++) {
      const a=(i+.5)*tau/10;
      add(pebble,gold,x+.77*Math.sin(a),y+.5,z+.77*Math.cos(a),.084,.19,.084);
    }
    for (const s of signs) {
      const a=new V(x+s*.55,y+.9,z), b=new V(x+s*.99,y+1.54,z), c=new V(x+s*1.04,y+2.17,z);
      line(a,b,.13,iron); line(b,c,.093,gold,true);
      line(c,new V(x+s*.82,y+2.62,z),.071,gold,true);
      add(pebble,iron,b.x,b.y,z,.157,.21,.157);
    }
    eclipseSeal.name='Altar del Eclipse';
    root.add(eclipseSeal);
    eclipseSeal.position.set(x,y+1.79,z);
    parent=eclipseSeal;
    const violet=tagMat(new T.MeshBasicMaterial({color:0xd08aff,toneMapped:false}),CLS.light);
    add(wheel,eclipseCorona(),0,0,0,1.38,1.38,1);
    add(band,violet,0,0,0,.55,.55,.23);
    add(band,gold,0,0,0,.67,.67,.37);
    for(let i=0;i<24;i++) {
      const a=i*tau/24;
      add(point,i%3?gold:violet,.72*Math.sin(a),.72*Math.cos(a),0,.04,i%3?.1:.24,.044,-a);
    }
    parent=root;
  }

  // Nave open to the sky. Fractured side arches lead to the rose window.
  const ay=groundY(0,-1364);
  for(const s of signs) {
    for(let i=0;i<5;i++) {
      const z=-1322-i*10;
      const h=i===4?12:range(4.6,9.3);
      pier(s*10,groundY(s*10,z)-.23,z,h,i===4?1.94:1.16,h<6.2);
      if(i%2===0) { banner(s*10,ay+h-.9,z+2.08,1.36); light(s*(i===0?10:7.5),z+2); }
      else light(s*11.5,z+1.4,.72);
    }
    pier(s*5.15,ay,-1365,11.5,1.64);
    pier(s*15,ay,-1366,9.4,1.38);
    for(let j=0;j<10;j++) for(let i=0;i<4;i++) {
      add(block,slate,s*(6.6+i*2.66),ay+j*1.13,-1366,2.7,1.16,2.67,0,0,range(.64,1.15));
    }
    banner(s*5.15,ay+9,-1362.91,1.55);
    light(s*3.95,-1361,1.21);
    for(let j=0;j<4;j++) pinnacle(s*(6.5+3*j),ay+10.4,-1366,range(4.3,10),.89);
    for(let i=0;i<3;i++) {
      const x=s*(23+i*9);
      pier(x,groundY(x,-1360),-1360,range(5.4,10.6),1.14,i===1);
      arch(x-s*4.5,ay+4.2,-1360,4.49,1.24,false);
    }
  }
  highPart(0,-1365,5,()=>{
    arch(0,ay+6.77,-1365,4.65,2.37);
    rose(0,ay+9.31,-1363.37,2.63);
    pinnacle(0,ay+13.3,-1365,7.9,1.01);
  });
  for(const s of signs) {
    const x=85*s;
    if(s<0) {
      for(const side of signs) {
        for(let j=0;j<4;j++) {
          const bx=x+side*(3.68+j*3.2),bz=-1335+j*3.23,by=groundY(bx,bz);
          add(shaft,iron,bx,by+.68,bz,.092,1.77,.092);
          add(wedge,slate,bx,by+.21,bz,.27,.71,.27);
          for(const h of [.53,1.32,1.51,2.66]) add(shaft,trim,bx,by+h,bz,.157,.087,.157);
          for(const k of signs) {
            add(point,soul,bx,by+2.07+k*.155,bz,.139,.33,.139,k<0?pi:0);
            add(point,gold,bx+k*.405,by+2.17,bz,.073,.51,.073,k*.23);
          }
          add(point,iron,bx,by+2.81,bz,.117,.34,.117);
          add(band,iron,bx,by+2.07,bz,.34,.46,1.08);
          shade(bx,bz,.93);
          add(band,trim,bx,by+2.07,bz,.42,.59,1.37);
          glow(root,bx,by+2.04,bz,3.9,0x58ffe2,.67);
          addLight({x:bx,y:by+2,z:bz,color:0x55ffde,intensity:16,distance:9,decay:1.46,flicker:.47});
        }
      }
    }
    for(let i=-2;i<=2;i++) {
      const a=x+8*i, z=-1350+1.14*i*i;
      pier(a,groundY(a,z),z,range(4.5,9),1.18,i===-2 || i===1);
      if(i!==2) arch(a+4,groundY(a,z)+3.27,z,4,1.1,i===0);
      if(i%2===0) light(a,z+3,s>0?1.5:.72);
    }
  }
  // A field of tilted headstones, bronze votives, and burned pyres.
  const onExit=(x:number,z:number,pad:number)=>z< -1300&&lineDist(x,z,northTrails[x<0?0:1])<pad;
  function grave(x:number,z:number,k:number) {
    if(onExit(x,z,4))return;
    const y=groundY(x,z)-.19, tilt=range(-.21,.21);
    add(block,rock,x,y+.54*k,z,.85*k,1.32*k,.34*k,tilt);
    add(block,slate,x,y+.12*k,z,1.17*k,.42*k,.67*k);
    add(block,rock,x-Math.sin(tilt)*k*1.12,y+1.14*k,z,.63*k,.63*k,.29*k,tilt+pi/4);
    add(band,trim,x-.86*tilt*k,y+.86*k,z+.19*k,.226*k,.226*k,.48*k,tilt);
    add(square,gold,x-.73*tilt*k,y+.72*k,z+.215*k,.05*k,.67*k,.048*k,tilt);
    shade(x,z,k*1.14);
    if(k>1.1) addCollider({x,z,r:.39*k,top:y+1.6*k});
  }
  for(let i=0;i<135;i++) {
    const x=range(-95,-28), z=range(-1357,-1303);
    if(trackDistance(x,GATE_Z-z)>5 && Math.hypot(x+85,z+1335)>13) grave(x,z,range(.54,1.4));
  }
  for(let i=0;i<11;i++) {
    const x=range(28,95), z=range(-1357,-1310);
    if(onExit(x,z,5)||trackDistance(x,GATE_Z-z)<6 || Math.hypot(x-85,z+1335)<14) continue;
    const y=groundY(x,z);
    for(let j=0;j<9;j++) for(const s of signs) {
      const a=j%2?0:pi/2;
      add(shaft,bark,x+s*Math.cos(a)*.78,y+.25*j,z+s*Math.sin(a)*.78,.18,range(2.4,3.4),.18,pi/2,a+pi/2);
    }
    light(x,z,1.46);
    addCollider({x,z,r:1.45});
  }

  function snag(x:number,z:number,k:number) {
    if(onExit(x,z,5))return;
    const a=new V(x,groundY(x,z)-.52,z);
    function bough(base:T.Vector3,angle:number,length:number,spread:number,r:number,n:number) {
      const tip=base.clone().add(new V(Math.sin(angle)*spread,1,Math.cos(angle)*spread).multiplyScalar(length));
      line(base,tip,r,bark,true);
      if(!n) return;
      bough(tip,angle+range(-1.5,1.5),length*.78,spread*.84+.17,r*.64,n-1);
      if(n>1 || rand()>.47) bough(tip,angle+range(1.75,4.55),length*.68,range(.4,1.54),r*.42,n-1);
    }
    bough(a,rand()*tau,1.84*k,.18,.46*k,5);
    for(let j=0;j<7;j++) {
      const b=a.clone().add(new V(Math.sin(j)*1.62*k,0,Math.cos(j)*1.62*k));
      b.y=groundY(b.x,b.z)-.44;
      line(a.clone().add(new V(0,1.19*k,0)),b,.23*k,bark,true);
    }
    shade(x,z,k*1.98);
    addCollider({x,z,r:.38*k});
  }
  function crag(x:number,z:number,r:number,h:number) {
    if(onExit(x,z,5+r))return;
    const y=groundY(x,z);
    add(crags[Math.floor(rand()*5)],outcrop,x,y+h*.12,z,r,h,r*range(.61,1.3),range(-.34,.34),rand()*tau,range(.46,1.05));
    shade(x,z,r*1.92,.96);
    if(r>1.3 && h>1.4) addCollider({x,z,r:r*.82});
  }
  for(const s of signs) {
    for(let t=-83;t<125;t+=range(2,4.8)) {
      const z=GATE_Z-t, u=t<0 ? northRoad(t) + s*(9-t*.112) : s*(northWidth(t)+4);
      crag(u+s*range(2.82,6.52),z,range(3,6.26),range(6,13.3));
      if(Math.abs(t)>15) crag(u+s*range(-1,2),z,range(1,3.4),range(1.5,6.4));
    }
    for(let t=-118;t<75;t+=range(7,13)) {
      if(Math.abs(t)<11) continue;
      const x=northRoad(t)+s*range(6.8,9.3),z=GATE_Z-t;
      if(trackDistance(x,t)<4) continue;
      snag(x,z,range(.68,1.62)*(t>61?.46:1));
      for(let i=0;i<3;i++) grave(x+s*rand()*1.9,z+range(-3,3),range(.52,1.16));
    }
    for(const t of [-96,-61,-28,24,47]) {
      const x=northRoad(t)+s*4.63,z=GATE_Z-t;
      light(x,z,range(.71,1.04));
      if(t===-28 || t===24) {
        const px=x+s*1.85;
        pier(px,groundY(px,z),z,5.7, .84);
        banner(px,groundY(px,z)+4.96,z+1.07,.89);
      }
    }
    for(let i=0;i<37;i++) {
      const x=range(16,98)*s,z=range(-1370,-1304);
      if(trackDistance(x,GATE_Z-z)<5.4 || Math.hypot(x-85*s,z+1335)<12) continue;
      if(i%2) snag(x,z,range(.8,1.85)); else crag(x,z,range(1.1,4),range(1.41,5.73));
    }
    for(let i=20;i<=68;i+=16) light(s*i,GATE_Z-sideRoad(s*i)+4.2,.9);
  }
  for(let x=-102;x<=102;x+=range(2,5)) crag(x,-1381+rand()*4,range(3.6,9),range(6,19));

  for(let i=0;i<4900;i++) {
    const t=range(-145,121), side=rand()<.5?-1:1, fork=rand()<.39;
    const off=side*(rand()<.075 ? range(0,2.4) : 2.53+rand()**2*6);
    const x=fork?range(-91,91):northRoad(t)+off,z=GATE_Z-(fork?sideRoad(x)+off*.8:t);
    const d=trackDistance(x,GATE_Z-z), r=d<2.45?range(.022,.113):range(.056,.41);
    const y=groundY(x,z)-.15*T.MathUtils.smoothstep(d,3,6);
    shade(x,z,r*2.1+.096);
    add(pebble,outcrop,x,y-.015,z,r,r*range(.3,.86),r*range(.58,1.41),rand()*.43,rand()*pi,range(.38,1.59));
    if(i%3===0 && d>3.2) {
      for(let j=0;j<5;j++) {
        const h=range(.17,.77);
        add(point,bark,x+rand()*.38,y+h*.35,z+rand()*.38,.026,h,.022,range(-1.29,1.29),rand()*pi,range(1.41,3.59));
      }
    }
  }
  // Partly buried radial paving and votive candles flank the three shrines.
  for (const cx of [0,-85,85]) {
    const cz=cx===0?-1350:-1333;
    for (const radius of [5.9,6.84,7.85,10.2]) {
      const n=Math.round(tau*radius/1.42);
      for (let i=0;i<n;i++) {
        const a=tau*i/n,x=cx+Math.sin(a)*radius,z=cz+Math.cos(a)*radius;
        if(trackDistance(x,GATE_Z-z)<3.57 || rand()<.22) continue;
        shade(x,z,1.32,.71);
        const y=groundY(x,z)-range(.22,.335);
        add(block,slate,x,y,z,range(1.21,1.36),.42,.92,range(-.085,.085),a,range(.72,1.37));
        if(i%3===0) add(block,trim,x,y+.21,z,.54,.036,.51,0,a+pi/4);
      }
    }
  }
  for (const s of signs) for(const [xx,zz] of [[4.62,-1247],[5.7,-1271],[9,-1320],[9,-1340],[4.99,-1362],[85,-1348],[73,-1346]]) {
    for(let j=0;j<19;j++){
      const x=s*(xx+rand()*1.6), z=zz+rand()*1.31;
      const y=groundY(x,z)-.17,h=range(.18,.69),r=range(.042,.096);
      shade(x,z,.28);
      add(shaft,rock,x,y+h*.5,z,r,h,r,0,0,2.3);
      add(pebble,fire,x,y+h+.06,z,.037,.1,.037,range(-.21,.21));
    }
    addLight({x:s*(xx+.78),z:zz+.61,y:groundY(xx*s,zz)+.58,color:0xff6927,intensity:6,distance:4,decay:1.61,flicker:1});
  }
  for(const s of signs) for(let j=0;j<3;j++) {
    const z=-1322-j*10;
    const at=(u:number)=>new V(10*s,ay+3.84-1.8*Math.sin(pi*u),z-u*10);
    for(let i=0;i<28;i++) line(at(i/28),at((i+1)/28),.043,iron);
    for(let i=1;i<28;i+=2) {
      const p=at(i/28);
      add(band,trim,p.x,p.y-.093,p.z,.092,.146,.41,0,pi/2);
    }
  }
  // Stone custodians share their pedestals with small reliquaries and votives.
  const shrines:Plinth[]=[];
  for(const s of signs) {
    for(const [x,z,size,yaw] of [[s*6.96,-1244.3,4.3,-s*.51],[s*6.44,-1358,5.2,-s*.39],
      [-85+s*5.5,-1345.4,3.76,-s*.65],[s*6.3+northRoad(37),-1287,3.7,-s*.91]]) {
      const y=groundY(x,z)-.23,w=size*.76;
      for(const [rise,width,h,mat] of [[.23,1.14,.64,slate],[.67,1,.38,rock],[.93,1.035,.09,trim],
        [1.08,1.09,.22,slate],[1.26,1.12,.16,rock]] as const) {
        add(block,mat,x,y+rise,z,w*width,h,w*width,0,yaw);
      }
      for(let j=-3;j<=3;j++){
        const u=j*w*.13,v=w*.51;
        add(point,gold,x+u*Math.cos(yaw)+v*Math.sin(yaw),y+.66,z-u*Math.sin(yaw)+v*Math.cos(yaw),.06,.39,.06,Math.PI);
      }
      shade(x,z,w*1.38,.96);
      addCollider({x,z,r:w*.58});
      shrines.push({x,y:y+1.32,z,size,yaw});
    }
  }
  void sentinels(root,shrines,cutaway);
  for(const b of batches.values()) {
    const mesh=new T.InstancedMesh(b.geo,b.mat,b.matrices.length);
    b.matrices.forEach((m,i)=>{ mesh.setMatrixAt(i,m); mesh.setColorAt(i,b.tint[i]); });
    mesh.castShadow=b.geo!==pebble; mesh.receiveShadow=true;
    b.parent.add(mesh);
  }
  // Break up the bare expanses between the paths with windblown ash.
  const p=new Float32Array(1300*3);
  ash.frustumCulled=false;
  ash.geometry.setAttribute('position',new T.BufferAttribute(p,3));
  ash.material=tagMat(new T.PointsMaterial({ color:0xffbc79, size:.055,transparent:true,opacity:.71,
    depthWrite:false,blending:T.AdditiveBlending }),CLS.light);
  const compileAsh=ash.material.onBeforeCompile;
  ash.material.onBeforeCompile=(shader,renderer)=>{
    compileAsh.call(ash.material,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      if (mvPosition.z > -3.) gl_Position=vec4(2.,2.,2.,1.);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a *= 1.-smoothstep(.15,.5,length(gl_PointCoord-.5));`);
  };
  root.add(ash);
}

export function updateEclipse(scene:T.Scene, player:T.Vector3, t:number, open:boolean, outside:boolean) {
  root.visible=outside && player.z < -1000 && player.z> -1600 && Math.abs(player.x)<233;
  if(!root.visible) return;
  if(!root.parent) { build(); scene.add(root); }
  grille.visible=!open;
  eclipseSeal.visible=open && altarDistance(player)<72;
  if (eclipseSeal.visible) {
    eclipseSeal.position.y=groundY(eclipseAltar.x,eclipseAltar.z)+1.79+.065*Math.sin(t*2);
    eclipseSeal.rotation.y=-.48+.18*Math.sin(t*.9);
    eclipseSeal.rotation.z=t*.23;
    eclipseSeal.scale.setScalar(1 + .13*(1-T.MathUtils.smoothstep(altarDistance(player),3,9)));
  }
  nearVerge(player.x,player.z);
  updateMist(t,player);
  for(const f of fires) f.visible=Math.hypot(player.x-f.position.x,player.z-f.position.z)<42;
  ash.visible=player.z < -1181 && Math.abs(player.x)<northWidth(GATE_Z-player.z)+20;
  if(ash.visible) {
    ash.position.copy(player);
    const a=ash.geometry.attributes.position;
    for(let i=0;i<a.count;i++) {
      a.setXYZ(i, (i*17.023+t*.92+Math.sin(i+t*.72))%54-27, (i*7.713+t*.48)%20-3, (i*22.439+t*.27)%54-27);
    }
    a.needsUpdate=true;
  }
}

// Cut away only the overhead parts between the lens and the player.
export function eclipseView(camera:T.Vector3,target:T.Vector3) {
  if(!root.visible) return;
  eyeDistance.value=camera.distanceTo(target);
  for(const {group,x,z,radius} of high) {
    const t=(z-target.z)/(camera.z-target.z);
    group.visible=!(t>=-.04 && t<=1 && Math.abs(target.x+(camera.x-target.x)*t-x)<radius);
  }
}

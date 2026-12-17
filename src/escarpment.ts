import * as T from 'three';
import {edge,passAt,ridgePoint,START,RUN,type Ridge} from './highland';
import {groundY} from './terrain';
import {addCollider} from './physics';
import {FOOTPRINTS,seeded} from './map';
import {site} from './structures';
import {Carving} from './realm-craft';
import {realms} from './realms';

// Shared fractured stone. Flatten bedding planes and shear the cap, then
// project UVs on the dominant face so the strata carry continuous grain.
const outcrops=Array.from({length:4},(_,k)=>{
  const g=new T.IcosahedronGeometry(1,2);
  const {position:p,uv}=g.attributes;
  const shade=[];
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const step=.08*Math.sin(y*15+k*4+.8*z)+.073*Math.sin(5*x-2*z+7*y);
    const h=Math.min(y,.68+.12*x+.14*z-.046*k+step*.51);
    const width=1.21-.19*h+step;
    p.setXYZ(i,T.MathUtils.clamp(x*width,-.88,.86)+.19*h+.08*z,h,
      T.MathUtils.clamp(z*width,-.84,.88)-.06*x-.13*h);
    const light=.79+.31*h+step*.7;
    shade.push(light,light,light);
  }
  g.computeVertexNormals();
  for(let i=0;i<p.count;i++){
    const normal=g.attributes.normal;
    const x=Math.abs(normal.getX(i)),y=Math.abs(normal.getY(i)),z=Math.abs(normal.getZ(i));
    uv.setXY(i,(x>z?p.getZ(i):p.getX(i))*1.47,y>.72?(x>z?p.getX(i):p.getZ(i))*1.47:p.getY(i)*2.6);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(shade,3));
  return g;
});

// Separate rock batches let the renderer cull the far end of a long ascent.
export function escarpment(s:Ridge,stone:T.Material){
  const rng=seeded(3779+s.i),h=groundY(s.x,s.z),r=realms[s.i];
  const g=new T.Group();g.position.set(s.x,h,s.z);g.rotation.y=s.ry;
  const glow=new T.MeshBasicMaterial({vertexColors:true});
  const height=(u:number,v:number)=>groundY(...ridgePoint(s,u,v))-h;
  type P=[number,number];
  for(let j=-1;j<s.levels;j++){
    const cut=new Carving(),fire=new Carving();
    const rocks=outcrops.map(()=>[] as {m:T.Matrix4;c:T.Color}[]);
    const place=(x:number,y:number,z:number,w:number,h:number,col:T.Color)=>{
      const m=new T.Matrix4().compose(new T.Vector3(x,y,z),
        new T.Quaternion().setFromEuler(new T.Euler((rng()-.5)*.12,rng()*6.28,(rng()-.5)*.16)),
        new T.Vector3(w,h,w*(.74+.43*rng())));
      rocks[Math.floor(rng()*rocks.length)].push({m,c:col});
    };
    const low=j<0?-53:START+j*RUN,high=j<0?START:low+RUN;
    const fence=(a:P,b:P)=>{
      const A=ridgePoint(s,...a),B=ridgePoint(s,...b);
      addCollider({seg:[...A,...B],r:2.25});
      const length=Math.hypot(a[0]-b[0],a[1]-b[1]),count=Math.ceil(length/3.9);
      for(let k=0;k<count;k++){
        const t=(k+.5)/count,u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
        const y=height(u,v),scale=2.1+rng()*1.2;
        const rise=Math.max(3,...[[0,-7],[0,7],[8,0],[-8,0]].map(([m,n])=>Math.abs(height(u+m,v+n)-y)));
        const depth=rise+1.2+rng()*2;
        const rock=new T.Color(r.stone).multiplyScalar(.81+rng()*.49);
        const steps=Math.ceil(depth/5);
        for(let m=0;m<steps;m++){
          const t=(m+.5)/steps;
          place(u+.44*Math.sin(m),y+depth*(2*t-1),v+.27*Math.cos(m),
            scale*(1.63-t*.42),depth/steps*1.54,rock);
        }
        for(let m=0;m<5;m++){
          const dx=(rng()-.5)*7,dz=(rng()-.5)*7,scale2=.36+rng()*1.36;
          place(u+dx,height(u+dx,v+dz),v+dz,scale2,(.75+1.45*rng())*scale2,
            rock.clone().multiplyScalar(.67+rng()*.73));
        }
        const [x,z]=ridgePoint(s,u,v);
        FOOTPRINTS.clearings.push([x,z,5.6]);
      }
    };
    for(const side of [-1,1]){
      for(let v=low;v<high;v+=6){
        const to=Math.min(v+6,high);
        fence([side*edge(s,v),v],[side*edge(s,to),to]);
      }
    }
    if(j<0)fence([-edge(s,low),low],[edge(s,low),low]);
    else{
      const v=low+RUN/2,gap=passAt(s,j),w=edge(s,v);
      fence([-w,v],[gap-10,v]);fence([gap+10,v],[w,v]);
      for(const side of [-1,1]){
        const u=gap+side*6.3,y=height(u,v);
        const [x,z]=ridgePoint(s,u,v);
        addCollider({x,z,r:.78});FOOTPRINTS.clearings.push([x,z,2.1]);
        cut.rod(r.stone,[u,y-1,v],[u,y+2.9,v],.92,.54,7);
        for(const a of [.28,2.3,2.86])cut.rod(0xe9ad64,[u,y+a,v],[u,y+a+.16,v],.78,.78);
        fire.jewel(r.aura,[u,y+3.63,v],[.39,.95,.39]);
        cut.ring(0xf6bf71,[u,y+3.7,v],.87,.083);
        for(let k=0;k<j+1;k++)fire.block(r.aura,[u,y+.66+k*.3,v+.79],[.29,.067,.12]);
      }
    }
    rocks.forEach((instances,k)=>{
      const mesh=new T.InstancedMesh(outcrops[k],stone,instances.length);
      instances.forEach(({m,c},i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      g.add(mesh);
    });
    if(j<0)continue;
    const stoneMesh=new T.Mesh(cut.finish(),stone);
    g.add(stoneMesh);
    g.add(new T.Mesh(fire.finish(),glow));
  }
  site(g,...ridgePoint(s,0,s.foot*.4),s.foot*.68,false);
}

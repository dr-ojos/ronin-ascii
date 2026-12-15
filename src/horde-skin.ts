// The paint sheets use a shared anatomical layout. Cross sections are in
// sculpt units (800 per metre), x measured from the sternum, y down, z forward.
// Skin weights and the UVs are baked once in the rest pose, never camera facing.
import * as THREE from 'three';
import type { Vec3 } from './types';

export type Section = [x:number, y:number, z:number, width:number, depth:number, uRadius?:number, u?:number, v?:number];
type Joint = { name: string; parent: number; origin: THREE.Vector3 };
type Binding = number | ((y: number) => [number, number, number]);
type Surface = { sides?:number; reverse?:boolean; bend?:boolean; back?:boolean; relief?: (x:number,y:number,z:number)=>number };
const V = THREE.Vector3;
const point = (x:number,y:number,z:number) => new V(x,1518-y,z).multiplyScalar(1/800);

// Smooth the contours between anatomical landmarks, retaining hard edges
// where consecutive rings are close (brow, armour rims, ridges on horns).
function smooth(rows: Section[]) {
  const out: number[][] = [];
  const data = rows.map(([x,y,z,w,d,r=w*.93,u=x,v=y]) => [x,y,z,w,d,r,u,v]);
  for(let i=0;i<data.length-1;i++) {
    const a=data[Math.max(0,i-1)], b=data[i], c=data[i+1], d=data[Math.min(i+2,data.length-1)];
    out.push(b, b.map((n,j)=>(9*(n+c[j])-a[j]-d[j])/16));
  }
  out.push(data[data.length-1]);
  return out;
}

export class Sculpt {
  private joints: Joint[] = [];
  private pos:number[]=[];
  private uvs:number[]=[];
  private back:number[]=[];
  private skin:number[]=[];
  private weight:number[]=[];
  private index:number[]=[];

  joint(name: string, parent: number, ...pos: Vec3) {
    return this.joints.push({name,parent,origin:point(...pos)})-1;
  }
  loft(bind: Binding, rows: Section[], side=1, opts:Surface={}) {
    const path=smooth(rows), count=opts.sides??16;
    const flip=(side<0)!==!!opts.reverse;
    path.forEach(([x,y,z,w,d,r,u,v],k)=>{
      const a=path[Math.max(k-1,0)], b=path[Math.min(k+1,path.length-1)];
      const angle=opts.bend ? Math.atan2(a[0]-b[0],b[1]-a[1]) : 0;
      const dx=Math.cos(angle), dy=Math.sin(angle);
      const [joint,other,blend]=typeof bind==='number'?[bind,0,0]:bind(y);
      for(let i=0;i<count;i++){
        const t=i*Math.PI*2/count, c=Math.cos(t), s=Math.sin(t);
        const px=x+c*w*dx, py=y+c*w*dy, pz=z+d*s;
        const p=point(side*px,py,pz+(opts.relief?.(px,py,s)??0));
        this.pos.push(p.x,p.y,p.z);
        this.skin.push(joint,other,0,0); this.weight.push(1-blend,blend,0,0);
        this.uvs.push((512+side*(u+c*r*dx))/1024,1-(v+c*r*dy)/1536);
        this.back.push(opts.back ? THREE.MathUtils.smoothstep(-s,-.23,.25) : 0);
        if (!k) continue;
        const hi=this.pos.length/3-1, next=i===count-1?hi-i:hi+1;
        const l=flip?next:hi, h=flip?hi:next;
        this.index.push(l-count,h-count,l,l,h-count,h);
      }
    });
  }
  bake() {
    const g=new THREE.BufferGeometry(), joints=this.joints;
    g.setIndex(this.index);
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uvs,2));
    g.setAttribute('backPaint',new THREE.Float32BufferAttribute(this.back,1));
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(this.skin,4));
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(this.weight,4));
    g.computeVertexNormals();
    return function instantiate(material:THREE.MeshStandardMaterial) {
      const bones: THREE.Bone[]=[], rig:Record<string,THREE.Bone>={};
      const mesh=new THREE.SkinnedMesh(g,material);
      for(const {name,parent,origin} of joints) {
        const b=rig[name]=new THREE.Bone();
        b.name=name; b.position.copy(origin);
        if(parent>=0) b.position.sub(joints[parent].origin);
        (parent<0?mesh:bones[parent]).add(b);
        bones.push(b);
      }
      mesh.bind(new THREE.Skeleton(bones));
      mesh.boundingSphere=new THREE.Sphere(new V(0,1,0),2.2);
      return {mesh,rig};
    };
  }
}

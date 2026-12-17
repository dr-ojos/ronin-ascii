import * as T from 'three';
export type Point=[number,number,number];
const box=new T.BoxGeometry(),gem=new T.OctahedronGeometry(),leaf=new T.IcosahedronGeometry(1,0);
const sides=new Map<string,T.CylinderGeometry>();
const v=(p:Point)=>new T.Vector3(...p);
const up=new T.Vector3(0,1,0);
// Bake carved pieces into one indexed surface per finish. Metric UVs keep
// blocks, capstones and narrow courses of masonry on the same texture scale.
export class Carving {
  private pts:number[]=[];private ns:number[]=[];private rgb:number[]=[];private uv:number[]=[];private ids:number[]=[];
  private mat=new T.Matrix4();private nmat=new T.Matrix3();private vec=new T.Vector3();
  private c=new T.Color();
  add(g:T.BufferGeometry,color:number,p:Point,size:Point,q=new T.Quaternion(),tile=1){
    this.mat.compose(v(p),q,v(size));this.nmat.getNormalMatrix(this.mat);this.c.setHex(color);
    const {position,normal,uv}=g.attributes,o=this.pts.length/3,w=this.vec;
    for(let k=0;k<position.count;k++){
      w.fromBufferAttribute(position,k).applyMatrix4(this.mat);this.pts.push(w.x,w.y,w.z);
      w.fromBufferAttribute(normal,k).applyNormalMatrix(this.nmat);this.ns.push(w.x,w.y,w.z);
      this.rgb.push(this.c.r,this.c.g,this.c.b);
      if(g===box){
        const a=Math.abs(normal.getX(k))>.5?size[2]:size[0],b=Math.abs(normal.getY(k))>.5?size[2]:size[1];
        this.uv.push(uv.getX(k)*a/tile,uv.getY(k)*b/tile);
      }else this.uv.push(uv.getX(k)*Math.max(.2,size[0]*5/tile),uv.getY(k)*Math.max(.2,size[1]/tile));
    }
    for(let k=0;k<(g.index?.count??position.count);k++)this.ids.push(o+(g.index?.getX(k)??k));
  }
  block(c:number,p:Point,size:Point,tilt=0,turn=0,lean=0){
    this.add(box,c,p,size,new T.Quaternion().setFromEuler(new T.Euler(lean,turn,tilt,'YXZ')),3.4);
  }
  jewel(c:number,p:Point,size:Point,tilt=0,turn=0,soft=false){
    this.add(soft?leaf:gem,c,p,size,new T.Quaternion().setFromEuler(new T.Euler(0,turn,tilt)));
  }
  rod(c:number,a:Point,b:Point,r:number,end=r,n=8){
    const delta=v(b).sub(v(a)),d=delta.length();
    if(d<.0001)return;
    const taper=Math.round(40*end/r)/40,key=n+':'+taper;
    let g=sides.get(key);
    if(!g){g=new T.CylinderGeometry(taper,1,1,n);sides.set(key,g);}
    this.add(g,c,v(a).lerp(v(b),.5).toArray(),[r,d,r],new T.Quaternion().setFromUnitVectors(up,delta.normalize()),3.2);
  }
  sweep(c:number,points:Point[],r:number,end=r,steps=10,n=7){
    const curve=new T.CatmullRomCurve3(points.map(v));
    const g=new T.TubeGeometry(curve,steps,r,n,false);
    const pos=g.attributes.position;
    for(let k=0;k<=steps;k++){
      const at=curve.getPointAt(k/steps);
      for(let j=k*(n+1);j<(k+1)*(n+1);j++){
        const p=this.vec.fromBufferAttribute(pos,j).sub(at).multiplyScalar(1+(end/r-1)*k/steps).add(at);
        pos.setXYZ(j,p.x,p.y,p.z);
      }
    }
    this.add(g,c,[0,0,0],[1,1,1]);g.dispose();
  }
  ring(c:number,p:Point,r:number,w:number,flat=false,arc=Math.PI*2,turn=0){
    const g=new T.TorusGeometry(r,w,6,48,arc);
    this.add(g,c,p,[1,1,1],new T.Quaternion().setFromEuler(new T.Euler(flat?Math.PI/2:0,0,turn)));g.dispose();
  }
  finish(){
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',this.pts,3],['normal',this.ns,3],['color',this.rgb,3],['uv',this.uv,2]] as const)
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    g.setIndex(this.ids);return g;
  }
}

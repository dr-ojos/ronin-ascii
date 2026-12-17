import * as T from 'three';

type Point = [number,number];
const pi=Math.PI;

// Build in blade space, with origin at the hand. All fittings end up in the
// same three batches as the blade, independent of the number of ornaments.
export function relicWorkshop(base:number, span:number) {
  const z=(t:number)=>base+t*span;
  const metal:T.BufferGeometry[]=[],lit:T.BufferGeometry[]=[],orbit:T.BufferGeometry[]=[];
  // inlay.xy holds panel UVs. Its third channel distinguishes unpainted
  // fittings (0), hide (-1), engraved faces (1) and raised leaves (2).
  function add(geo:T.BufferGeometry, tint:number, batch=metal, hide=false) {
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');
    const count=g.attributes.position.count, rgb=new Float32Array(count*3);
    const color=new T.Color(tint);
    for(let i=0;i<count;i++) color.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(batch===metal && !g.attributes.inlay) {
      const surface=new Float32Array(count*3);
      if(hide) for(let i=2;i<surface.length;i+=3) surface[i]=-1;
      g.setAttribute('inlay',new T.BufferAttribute(surface,3));
    }
    batch.push(g);
  }
  function wire(tint:number, points:Point[], radius:number) {
    const path=new T.CatmullRomCurve3(points.map(([a,b])=>new T.Vector3(0,b,z(a))));
    add(new T.TubeGeometry(path,Math.max(10,points.length*3),radius,5),tint,lit);
  }
  function stone(t:number,y:number,x:number,r:number,c:number,jewel=true) {
    add(new T.OctahedronGeometry(1).scale(r*.72,r,r*1.45).translate(x,y,z(t)),c,jewel?lit:metal);
  }
  function hoop(t:number,y:number,r:number,thick:number,c:number,litUp=false) {
    add(new T.TorusGeometry(r,thick,7,40).rotateY(pi/2).translate(0,y,z(t)),c,litUp?lit:metal);
  }

  // A swept, faceted leaf with a raised central ridge. Outline and spine follow
  // the same curve on both faces so each motif reads from either camera side.
  function plume(a:Point,b:Point,c:Point,size:number,tint:number,edge:number,fire=false) {
    const pos:number[]=[], idx:number[]=[], uv:number[]=[], n=16;
    const ribs:number[][]=[[],[]],faces:number[]=[];

    for(let j=0;j<=n;j++){
      const u=j/n,v=1-u;
      const t=a[0]*v*v+2*b[0]*u*v+c[0]*u*u, y=a[1]*v*v+2*b[1]*u*v+c[1]*u*u;
      const dz=span*((b[0]-a[0])*v+(c[0]-b[0])*u),dy=(b[1]-a[1])*v+(c[1]-b[1])*u;
      const r=size*(1-u**1.4)*(.66+.64*Math.sin(pi*u));
      const k=r/Math.max(.00001,Math.hypot(dz,dy));
      const h=.003*(1-u)+r*.48;
      pos.push(0,y+dz*k,z(t)-dy*k,h,y,z(t),0,y-dz*k,z(t)+dy*k,-h,y,z(t));
      for(let s=0;s<4&&j<n;s++){
        const p=j*4+s,q=j*4+(s+1)%4;
        idx.push(p,q,p+4,p+4,q,q+4);
      }
      for (const q of [1,0,1,0]) uv.push(u,q,2);
      // Taper the bright ridge to the same point as its supporting leaf.
      const stripe=.10*k;
      for(const [face,side] of [-1,1].entries()) for(const f of [-stripe,stripe])
        ribs[face].push(side*(h+.0005*v),y+dz*f,z(t)-dy*f);
      const i=2*j;
      if(j<n) faces.push(i,i+1,i+2,i+1,i+3,i+2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setIndex(idx);
    g.setAttribute('inlay',new T.Float32BufferAttribute(uv,3));
    const facets=g.toNonIndexed(); facets.computeVertexNormals();
    add(facets,tint);
    for(const spine of ribs) {
      const ridge=new T.BufferGeometry();
      ridge.setAttribute('position',new T.Float32BufferAttribute(spine,3));
      ridge.setIndex(faces); ridge.computeVertexNormals();
      add(ridge,edge,fire?lit:metal);
    }
  }

  return {metal,lit,orbit,add,wire,stone,hoop,plume,z};
}

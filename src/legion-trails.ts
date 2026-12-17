import * as T from 'three';
import { markCombatFx } from './materials';
import type { sculptLegion } from './legion-sculpt';

const samples=14, life=.184, stride=samples*3+4;
const corners=[[-1,-1],[1,-1],[-1,1],[1,1]];

// One strip per weapon, batched with its glint. Sample in world space so
// the tail stays behind on lunges, even when the whole rig pivots.
export function edgeTrails(skeleton:T.Skeleton, edges:ReturnType<typeof sculptLegion>['edges'], aura:number, magic:boolean){
  const geo=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(edges.length*stride*3),3).setUsage(T.DynamicDrawUsage);
  const data=new T.BufferAttribute(new Float32Array(edges.length*stride*4),4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);
  geo.setAttribute('film',data);
  const indices:number[]=[];
  const tracks=edges.map(({bone,points},i)=>{
    const offset=i*stride, f=offset+3*samples;
    for(let j=offset;j<f-3;j++){
      if((j-offset)%3!==2)indices.push(j,j+1,j+3,j+1,j+4,j+3);
    }
    indices.push(f,f+1,f+2,f+2,f+1,f+3);
    return {
      offset,bone:skeleton.bones[bone],
      anchors:points.map(([x,y,z])=>new T.Vector3(x,y,z).applyMatrix4(skeleton.boneInverses[bone])),
      rows:Array.from({length:samples},()=>({age:life,points:points.map(()=>new T.Vector3())}))
    };
  });
  geo.setIndex(indices);
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{pigment:{value:new T.Color(aura)},flare:{value:magic?.41:.269}},
    vertexShader:`
      attribute vec4 film;
      varying vec4 v;
      uniform float flare;
      void main(){
        v=film;
        vec4 p=modelViewMatrix*vec4(position,1.);
        if(v.w>.5) p.xy+=v.xy*flare*length(modelMatrix[0].xyz)*(.57+.43*v.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec4 v;
      uniform vec3 pigment;
      void main(){
        float a,core;
        if(v.w>.5){
          float d=length(v.xy);
          float star=exp(-45.*abs(v.x*v.y))*(1.-smoothstep(.08,.92,d));
          a=v.z*(.62*star+.73*exp(-5.*d));
          core=1.-smoothstep(.025,.205,d);
        }else{
          float t=v.x,u=v.y;
          float band=abs(u-.90+.033*sin(13.*t));
          float hair=abs(u-.21-.08*sin(t*6.));
          core=exp(-65.*band)+.37*exp(-85.*hair);
          float striae=.5+.5*cos(66.*u+5.*sin(12.*u-6.*t));
          a=v.z*pow(max(0.,1.-t),1.43)*(.13+.21*striae+core+.33*exp(-9.*band));
        }
        gl_FragColor=vec4(mix(pigment,vec3(1.),.74*core),min(a,1.));
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const mesh=markCombatFx(new T.Mesh(geo,mat));
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=4;
  const inv=new T.Matrix4(),tmp=new T.Vector3();
  let tail=0;
  return {mesh,dispose(){geo.dispose();mat.dispose();},
    step(dt:number,charge:number,strike:boolean,interrupted:boolean){
      if(dt<=0)return;
      if(interrupted||dt>life)tail=0;
      if(!tail&&!strike&&(charge<.025||interrupted)){mesh.visible=false;return;}
      const fresh=!mesh.visible||interrupted||dt>life;
      tail=strike?life:Math.max(0,tail-dt);
      mesh.visible=true;
      mesh.updateWorldMatrix(true,false);
      inv.copy(mesh.matrixWorld).invert();
      const strength=strike?1:Math.max(charge,tail/life);
      for(const {bone,anchors,rows,offset} of tracks){
        bone.updateWorldMatrix(true,false);
        // Freeze the last sampled blade at release. Advancing the pose during
        // recovery would paint a second, misleading backwards attack.
        if(strike||fresh||!tail){
          const row=rows.pop()!;
          rows.unshift(row);
          row.age=0;
          for(let k=0;k<3;k++)row.points[k].copy(anchors[k]).applyMatrix4(bone.matrixWorld);
        }
        const head=rows[0];
        const reset=fresh||head.points[1].distanceToSquared(rows[1].points[1])>16;
        for(let j=0;j<samples;j++){
          const row=rows[j];
          if(j||!strike)row.age+=dt;
          if(j&&(reset||!tail||row.age>=life)){
            row.age=life;
            for(let k=0;k<3;k++)row.points[k].copy(rows[j-1].points[k]);
          }
          for(let k=0;k<3;k++){
            const i=offset+j*3+k;
            tmp.copy(row.points[k]).applyMatrix4(inv);
            pos.setXYZ(i,tmp.x,tmp.y,tmp.z);
            data.setXYZW(i,Math.min(1,row.age/life),k*.5,tail?1:0,0);
          }
        }
        tmp.copy(head.points[1]).applyMatrix4(inv);
        for(let k=0;k<4;k++){
          const i=offset+3*samples+k;
          pos.setXYZ(i,tmp.x,tmp.y,tmp.z);
          data.setXYZW(i,corners[k][0],corners[k][1],strength,1);
        }
      }
      pos.needsUpdate=data.needsUpdate=true;
    }
  };
}

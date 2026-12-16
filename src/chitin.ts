import * as T from 'three';
import type { Shell } from './scorpion-sculpt';

const ringGeo=new T.RingGeometry(.85,1.05,32);

// Chitin is glazed at the edges and rough in the grooves. The emissive
// channels are part of the skin so the warning follows the moving joints.
export function chitin(spawn:ReturnType<Shell['bake']>, lunar:boolean, map:T.Texture, back:T.Texture, color:number, scale:number) {
  const pulse={value:.7},ash={value:0},hue={value:new T.Color(color)};
  const mat=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.007,metalness:.27,roughness:.51,side:T.DoubleSide});
  mat.customProgramCacheKey=()=>'brood-chitin';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{pulse,ash,hue,reversePaint:{value:back},lunar:{value:Number(lunar)}});
    shader.vertexShader='attribute vec3 plating; varying vec4 plate;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nplate=vec4(plating,position.y);');
    shader.fragmentShader='uniform float pulse,ash,lunar; uniform vec3 hue; uniform sampler2D reversePaint; varying vec4 plate;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec3 pigment=mix(texture2D(reversePaint,vMapUv).rgb,texture2D(map,vMapUv).rgb,plate.y);
        float value=dot(pigment,vec3(.27,.61,.12));
        float vein=mix(smoothstep(.23,.69,pigment.r-pigment.g),smoothstep(.14,.45,pigment.g-pigment.r),lunar);
        vec3 chitin=mix(pigment*1.04, mix(pigment,vec3(value),.47)*vec3(.56,.82,1.08),lunar);
        chitin*=.76+.24*smoothstep(0.,.28,value);
        diffuseColor.rgb*=chitin*(.5+.63*plate.y)+vec3(.009,.005,.006);
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(.57-value*.49,.26,.58);')
      .replace('#include <emissivemap_fragment>',`
        float glow=plate.x*(.53+.63*value)+vein*.28;
        totalEmissiveRadiance+=diffuseColor.rgb*.19+(hue+vec3(.14)*max(0.,plate.x-1.))*pulse*glow;
        if(ash>0.){
          float edge=plate.w+value*.41-mix(-.21,3.,ash);
          if(edge<0.)discard;
          totalEmissiveRadiance+=hue*(1.-smoothstep(0.,.12,edge))*3.;
        }
      `);
  };
  const {mesh,rig}=spawn(mat);
  mesh.scale.setScalar(scale);
  const root=new T.Group(),ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
  ring.visible=false;
  root.add(mesh,ring);
  const model={
    root,ring,
    setFlash(v:number){mat.emissive.setScalar(v);},
    dissolve(p:number){ash.value=p;mesh.castShadow=p<.32;},
    dispose(){mesh.skeleton.dispose();mat.dispose();ring.material.dispose();}
  };
  return {model,rig,pulse};
}

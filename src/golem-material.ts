import * as T from 'three';

const maps=new Map<string,T.Texture>();
function paint(file:string,color=true){
  let map=maps.get(file);
  if(!map){
    map=new T.TextureLoader().load(import.meta.env.BASE_URL+'textures/'+file+'.jpg');
    if(color)map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    maps.set(file,map);
  }
  return map;
}

export function golemMaterial(wraith:boolean,titan=false) {
  const pulse={value:1},ash={value:0},time={value:0},rage={value:0};
  const map=paint(wraith?'golems/ossyra':'golems/dargoth');
  const rock=paint('dungeon/rock_01_diff'), nor=paint('dungeon/rock_01_nor_gl',false), arm=paint('dungeon/rock_01_arm',false);
  const mat=new T.MeshStandardMaterial({map,roughness:.73,metalness:.12,side:T.DoubleSide});
  // The titan wears pieces from both families on the same skeleton.
  // Only this variant needs a second sampler.
  const relic=titan?paint('golems/ossyra'):null;
  mat.customProgramCacheKey=()=>titan?'golem-forge':'golem-basalt';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{pulse,ash,time,rage,rock:{value:rock},nor:{value:nor},arm:{value:arm},spirit:{value:Number(wraith)},relic:{value:relic}});
    shader.vertexShader='attribute vec3 plating; varying vec3 rest, face, strata;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrest=position;face=normal;strata=plating;');
    shader.fragmentShader=`
      uniform float pulse,ash,time,rage,spirit;
      uniform sampler2D relic;
      uniform sampler2D rock,nor,arm;
      varying vec3 rest,face,strata;
      vec3 tri(sampler2D imageMap,vec3 p,vec3 w) {
        return texture2D(imageMap,p.zy).rgb*w.x + texture2D(imageMap,p.xz).rgb*w.y + texture2D(imageMap,p.xy).rgb*w.z;
      }
      `+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float ghost=strata.y<0.?1.:spirit;
        vec3 w=pow(abs(face),vec3(6.));
        w/=max(.0001,w.x+w.y+w.z);
        // Bind-space triplanar stone on the back and limbs. Mirror the
        // isolated swatch at its edge so neighbouring atlas cells never bleed.
        vec3 coord=rest*.91;
        vec3 cut=.513+.474*abs(fract(coord*.53)*2.-1.);

        vec3 slate=texture2D(map,vec2(cut.x,1.-cut.z)).rgb;
        vec3 vein=texture2D(map,vec2(cut.z,1.-cut.y)).rgb*w.x+slate*w.y+texture2D(map,vec2(cut.x,1.-cut.y)).rgb*w.z;
        vec3 albedo=tri(rock,coord,w);
        vec3 grain=tri(nor,coord,w)*2.-1.;
        vec3 rough=tri(arm,coord,w);
        float carved=step(strata.x,-3.5)*smoothstep(-.17,.32,strata.z);
        vec3 pigment=texture2D(map,vMapUv).rgb;
        ${titan?`if(strata.y<0.) {
          pigment=texture2D(relic,vMapUv).rgb;
          vein=texture2D(relic,vec2(cut.z,1.-cut.y)).rgb*w.x
            +texture2D(relic,vec2(cut.x,1.-cut.z)).rgb*w.y
            +texture2D(relic,vec2(cut.x,1.-cut.y)).rgb*w.z;
        }`:''}
        float shade=dot(albedo,vec3(.3));
        float metal=1.-step(.4,abs(strata.x+1.));
        float horn=1.-step(.4,abs(strata.x+2.));
        vec3 body=vein*(.94+shade*1.9)+albedo*.036;
        body=mix(body,(.076+1.62*pigment+.12*shade)*mix(vec3(.9,.46,.17),vec3(.77,.65,.48),ghost),metal);
        body=mix(body,(.043+1.73*pigment+.21*vein)*mix(vec3(.91,.73,.57),vec3(1.18,1.09,.91),ghost),horn);
        body=mix(body,pigment*(1.34+.47*shade),carved);
        diffuseColor.rgb*=body*abs(strata.y)*mix(.61,1.,rough.r);
        vec3 channel=mix(vein,pigment,carved);
        float molten=smoothstep(.103,.72,channel.r-channel.g*1.92);
        float soul=smoothstep(.015,.16,channel.g-channel.r*1.35);
        float wave=.72+.28*sin(rest.y*9.-time*3.+rest.x*5.);
        float light=mix(molten,soul,ghost)*(1.-max(horn,metal));
        float heat=max(0.,strata.x);
        vec3 flame=mix(vec3(1.,.13,.003),vec3(.001,1.,.71),ghost);
        float eye=1.-smoothstep(.001,.014,length(vec2(abs(vMapUv.x-.25)-.1,vMapUv.y-mix(.859,.89,ghost))));
        light+=carved*eye*4.2;
      `)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(titan
        ? 'roughnessFactor=clamp(.67+.22*rough.g-.32*metal-.095*horn,.39,.95);'
        : 'roughnessFactor=clamp(rough.g*.78-.14*metal-.08*horn,.26,.83);'))
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=.17+.42*metal;')
      .replace('#include <normal_fragment_maps>',`
        normal=normalize(normal+(.51-.32*carved)*vec3(grain.xy,0.));
      `)
      .replace('#include <emissivemap_fragment>',`
        totalEmissiveRadiance+=body*.135+flame*pulse*(light*(.8+wave+rage*.67)+heat*wave);
        if(ash>0.){
          float edge=rest.y+shade*.53-${titan?'3.88':'3.33'}*ash;
          if(edge<0.)discard;
          totalEmissiveRadiance+=flame*3.*(1.-smoothstep(0.,.14,edge));
        }
      `);
  };
  return {mat,time,ash,pulse,rage};
}

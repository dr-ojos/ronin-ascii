import * as T from 'three';
import { getFurTextures } from './beast-art';
import { eclipseAura, type EclipseKind } from './eclipse-foes';

const textures=new Map<string,T.Texture>();
function sample(file:string,srgb=false,folder='vestments') {
  if(!textures.has(file)){
    const tex=new T.TextureLoader().load(import.meta.env.BASE_URL+'textures/'+folder+'/'+file+(folder==='vestments'?'_1k':'')+'.jpg');
    if(srgb) tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;
    textures.set(file,tex);
  }
  return {value:textures.get(file)!};
}

// Project in rest space so the patina stays attached to each moving plate.
// Each family shares one shader. The three scanned surfaces are reused by
// the Eclipse and horde rigs, including patinated and gilded variants.
export function vestments(k:EclipseKind) {
  const cold=k==='velaria'||k==='polillaSepulcral', ember=k==='ormun'||k==='canPira';
  return armourMaterial({cold, aura:eclipseAura[k], metal:cold?0x376164:ember?0x562e29:0x40374e,
    cloth:cold?0x0c595d:ember?0x73261e:0xac1227},ember);
}

export function armourMaterial(palette:{cold:boolean;aura:number;metal:number;cloth:number},ember=false,finish='') {
  const heat={value:1}, ash={value:0};
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide});
  mat.customProgramCacheKey=()=>'eclipse-vestments-2';
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      heat,ash, coat:{value:ember?getFurTextures('wolf').map:null}, relief:sample(palette.cold?'ossyra':'dargoth',true,'golems'), soul:{value:new T.Color(palette.aura)},
      enamel:{value:new T.Color(palette.metal)},
      silk:{value:new T.Color(palette.cloth)},
      iron:sample('metal_plate_02_diff',true), pits:sample('metal_plate_02_nor_gl'), wear:sample('metal_plate_02_arm'),
      skin:sample('brown_leather_albedo',true), hideN:sample('brown_leather_nor_gl'), hideR:sample('brown_leather_rough'),
      ivory:sample('sandstone_cracks_diff',true), boneN:sample('sandstone_cracks_nor_gl'), boneR:sample('sandstone_cracks_rough')
    });
    shader.vertexShader='attribute vec3 plating; varying vec3 rest,face,strata; varying vec2 cut;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nrest=position; face=normal; strata=plating;cut=uv;');
    shader.fragmentShader=`
      varying vec3 rest,face,strata; varying vec2 cut;
      uniform float heat,ash;
      uniform vec3 enamel,silk,soul;
      uniform sampler2D coat,relief,iron,pits,wear,skin,hideN,hideR,ivory,boneN,boneR;
      vec3 patina(sampler2D m, vec3 p, vec3 w){
        return texture2D(m,p.zy).rgb*w.x + texture2D(m,p.xz).rgb*w.y + texture2D(m,p.xy).rgb*w.z;
      }
    `+shader.fragmentShader
    .replace('#include <color_fragment>',`
      float id=floor(strata.x+.5);
      vec3 w=pow(abs(face),vec3(5.));
      w/=max(.0001,w.x+w.y+w.z);
      vec3 p=rest*(id==2.?1.2:.88);
      vec2 st=w.x>max(w.y,w.z)?p.zy:w.z>w.y?p.xy:p.xz;
      vec3 paint=vec3(.01), grain=vec3(0.,0.,1.), light=vec3(0.);
      // Repurpose the game's carved arch and fissured stone swatches.
      // Each plate has its own wrap, independent of world-space weathering.
      vec3 tracery=texture2D(relief,vec2(.045+.403*cut.x,.026+.443*cut.y)).rgb;
      vec3 fracture=texture2D(relief,.75+.46*(abs(fract(rest.xy*1.43)*2.-1.)-.5)).rgb;
      float pores=clamp(dot(fracture,vec3(3.3)),.05,1.);
      float reliefAO=clamp(dot(tracery,vec3(3.45)),.08,1.);
      float fissure=max(fracture.r-fracture.g*1.79,fracture.g-fracture.r*1.66);
      float gloss=.72, alloy=.04;
      if(id==0. || id==1.) {
        vec3 ox=patina(iron,p,w);
        vec3 arm=texture2D(wear,st).rgb;
        float edge=.19+2.75*dot(ox,vec3(.36,.48,.16));
        paint=(id==1.?vec3(.87,.439,.123):enamel)*min(edge,1.55)*arm.r;
        paint*=.32+reliefAO;
        paint+=tracery*(id==1.?vec3(1.15,.76,.4):vec3(.78,.78,.82));
        gloss=clamp(.19+arm.g*.46,.29,.72);
        alloy=.31+.39*arm.b;
        grain=texture2D(pits,st).rgb*2.-1.;
      } else if(id==2.) {
        paint=patina(ivory,p,w)*vec3(1.04,.94,.85);
        paint*=.236+.63*pores+.35*reliefAO;
        paint+=fracture*.29;
        grain=texture2D(boneN,st).rgb*2.-1.;
        gloss=texture2D(boneR,st).r;
      } else if(id==5. || id==6. || id==9.) {
        light=(id==9.?vec3(1.,.42,.064):id==6.?mix(soul,vec3(1.),.48)*2.4:soul)*heat;
        if(id!=6.)light*=.48+1.47*pores;
        paint=light*.35;
      } else {
        vec3 leather=patina(skin,p,w);
        vec3 dye=id==4.?silk:id==7.?vec3(.009,.006,.011):id==8.?enamel:vec3(.175,.056,.038);
        paint=dye*clamp(.29+leather.r*5.3,.31,1.58);
        if(id==8.) paint=(paint+tracery*.43)*(.36+1.1*strata.z);
        if(id==3.||id==7.){
          paint=paint*(.32+pores)+fracture*.42;
          light+=soul*heat*smoothstep(.044,.25,fissure);
        }
        if(id==11.){
          // Thinner membranes transmit more light between the wing bones.
          float web=pow(max(0.,sin(cut.x*3.14159)),.62);
          paint=silk*(.29+.88*pores)*(.39+.64*web);
          light=soul*heat*(.03+.14*web*pores+.26*smoothstep(.064,.18,fissure));
        }
        if(id==12.){
          paint=enamel*(.34+pores)+tracery*.43;
          light=soul*heat*(.08+.52*pow(strata.z,3.)+.61*smoothstep(.03,.2,fissure));
          gloss=.28; alloy=.38;
        }
        if(id==10.){
          vec2 hair=vec2(rest.x*1.76+rest.y*1.65,rest.z*.84+rest.y*.22);
          vec3 fibre=texture2D(coat,hair).rgb;
          paint=(vec3(.051,.032,.033)+.088*fracture)*(.22+1.3*fibre.r)*(.71+.54*strata.z);
          gloss=.76;
        }
        if(id==4.)paint=paint*(.27+reliefAO)+silk*tracery*1.32;
        grain=texture2D(hideN,st).rgb*2.-1.;
        gloss=.18+.72*texture2D(hideR,st).r;
      }
      ${finish}
      diffuseColor.rgb=paint*(.77+.27*strata.y);
      if(ash>0.){
        float fade=rest.y*.21+.18*fract(sin(dot(floor(rest*29.),vec3(7.1,23.4,74.3)))*738.45);
        if(fade<ash) discard;
        light+=soul*(1.-smoothstep(ash,ash+.042,fade))*2.;
      }
    `)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=gloss;')
    .replace('#include <metalnessmap_fragment>','float metalnessFactor=alloy;')
    .replace('#include <normal_fragment_maps>',`
      vec3 u=cross(normal,abs(normal.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.));
      normal=normalize(normal+.56*(u*grain.x+cross(normal,u)*grain.y));
      totalEmissiveRadiance+=light+paint*.185;
    `);
  };
  return {mat,heat,ash};
}

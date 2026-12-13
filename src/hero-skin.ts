// Retarget the skin at bind time. Keep both the artist's original weights and the
// live motion-capture skeleton, including its procedural shoulder and hand IK.
import * as T from 'three';
import { hunterModel, plateModel } from './assets';
import { brocade, leather, hide, metal, wear, pits } from './warrior-materials';

const joints: Record<string,string> = {
  pelvis:'Hips', spine1:'Spine', spine2:'Spine1', chest:'Spine2', neck:'Neck', head:'Head',
  clavicle:'Shoulder', upperarm:'Arm', forearm:'ForeArm', hand:'Hand',
  thigh:'UpLeg', shin:'Leg', foot:'Foot', toe:'ToeBase',
  Hips:'Hips', Spine:'Spine', Chest:'Spine1', UpperChest:'Spine2', Neck:'Neck', Head:'Head',
  Shoulder:'Shoulder', UpperArm:'Arm', LowerArm:'ForeArm', Hand:'Hand',
  UpperLeg:'UpLeg', LowerLeg:'Leg', Foot:'Foot', ToeBase:'ToeBase'
};
function jointName(name: string) {
  const match = /^J_Bip_([CLR])_(\w+)$/.exec(name);
  const [part, side] = match ? [match[2], match[1]] : name.split('_');
  if (!joints[part]) return name.startsWith('Coat') ? 'Hips' : 'Spine2';
  return (side === 'L' ? 'Left' : side === 'R' ? 'Right' : '') + joints[part];
}
const chain: Record<string,string> = {Shoulder:'Arm', Arm:'ForeArm', ForeArm:'Hand', UpLeg:'Leg', Leg:'Foot'};
const V = T.Vector3, M = T.Matrix4;
type Rig = Record<string,T.Object3D>;
type Source = T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>;

function dye(m: T.MeshStandardMaterial, elf: boolean) {
  m.userData.titanSurface = true;
  m.metalness = elf ? .69 : .84;
  m.roughness = .91;
  m.onBeforeCompile = shader => {
    shader.uniforms.uLeather={value:hide};
    shader.uniforms.uGrain={value:elf?leather:metal};
    shader.uniforms.uWear={value:wear};
    shader.uniforms.uPits={value:pits};
    // Work from undisturbed rest coordinates so the leather panels follow the UVs.
    shader.vertexShader = 'varying vec3 vSteel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSteel=position;');
    shader.fragmentShader = 'uniform sampler2D uLeather,uGrain,uWear,uPits; varying vec3 vSteel;\n'+shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float l = dot(diffuseColor.rgb, vec3(.299,.587,.114));
      float warmth = max(0.,diffuseColor.r-diffuseColor.b)/max(.004,l);
      float hide = smoothstep(.36,.98,warmth);
      float edge = smoothstep(.08,.48,l);
      vec3 pigment = ${elf ? `mix(vec3(.063,.112,.179),vec3(.026,.134,.078),
        smoothstep(1.06,1.13,vSteel.y)*(1.-smoothstep(.15,.24,abs(vSteel.x))))` : 'vec3(.99,.006,.016)'};
      pigment = mix(pigment, vec3(.34,.11,.036), hide);
      pigment = mix(pigment, vec3(1.45,.71,.24),edge);
      vec2 grainUV = vSteel.xy * 2.6 + vSteel.z*.38;
      float mail=(1.-smoothstep(.77,.82,vSteel.y))*smoothstep(.63,.71,vSteel.y);
      float dark = (1.-smoothstep(.91,.98,vSteel.y))*smoothstep(.52,.63,vSteel.y);
      float scuff = texture2D(uWear,grainUV).r;
      float pits = texture2D(uPits,grainUV).r;
      pigment=mix(pigment,vec3(.106,.08,.10),max(mail,dark*.74));
      float strap=0.;
      ${elf?`
      // Oak-tanned cross belt and inset stitching, projected before the pose changes.
      float chest = smoothstep(1.015,1.05,vSteel.y)*(1.-smoothstep(1.40,1.48,vSteel.y))*
        (1.-smoothstep(.15,.185,abs(vSteel.x)))*smoothstep(.02,.07,vSteel.z);
      float d = abs(vSteel.x*.8 + (vSteel.y-1.235)*.6);
      strap = (1.-smoothstep(.031,.034,d))*chest;
      float thread=(1.-smoothstep(.001,.0025,abs(d-.026)))*step(.29,fract(vSteel.y*88.));
      vec3 belt = vec3(.39,.13,.042)*texture2D(uLeather,grainUV).r+thread*vec3(.75,.48,.12);
      pigment=mix(pigment,belt,strap);
      pigment*=1.-.43*dark;
      ` : '' }
      diffuseColor.rgb = (pigment * pow(l,.64) * 1.45 + diffuseColor.rgb * .1) * pits;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal+(texture2D(uGrain,grainUV).rgb-.5)*(.078+strap*.27));
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor *= (1.-.86*strap)*(1.-.63*hide);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor + .1*(scuff-.5) + .35*strap,.23,.93);
    `).replace('#include <tonemapping_fragment>',`
      float gloss=smoothstep(.35,1.2,max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)));
      vec3 dyeTone = ${elf?'vec3(.34,.43,.51)':'vec3(.86,.086,.123)'};
      dyeTone=mix(dyeTone,vec3(.26,.25,.28),max(mail,dark));
      gl_FragColor.rgb *= mix(dyeTone,vec3(.93,.69,.54),max(edge,gloss*.58));
      #include <tonemapping_fragment>
    `);
  };
  m.customProgramCacheKey=()=>elf?'forest-steel':'carmine-steel';
}

function trim(mesh: Source, elf: boolean, hunter: boolean) {
  const g = mesh.geometry, p = g.attributes.position;
  const keep: number[] = [];
  const pt = new V();
  const omit = new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) {
    pt.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    const x=Math.abs(pt.x), y=pt.y;
    // Leave the mocap fingers in place. Trim across the wrist, perpendicular to the arm.
    if (hunter ? x>.41 || y>1.536 : (elf && y>1.524 && x<.128) || (x>.44 && x*.62-y*.76 > -.493)) omit[i]=1;
  }
  for(let i=0;i<(g.index?.count ?? p.count);i+=3){
    const a=g.index?.getX(i)??i,b=g.index?.getX(i+1)??i+1,c=g.index?.getX(i+2)??i+2;
    if(hunter ? !(omit[a] || omit[b] || omit[c]) : !(omit[a] && omit[b] && omit[c])) keep.push(a,b,c);
  }
  const geo=g.clone();
  geo.setIndex(keep);
  return geo;
}

export function heroSkin(id:'lumen'|'igris'|'jinwoo', bones:Rig, P:(n:string)=>T.Vector3) {
  const elf=id==='lumen', hunter=id==='jinwoo';
  const source=hunter?hunterModel:plateModel;
  if(!source) return null;
  const group=new T.Group();
  group.userData.part='body-'+id;
  group.visible=false;
  source.updateMatrixWorld(true);
  const tails: T.BufferGeometry[]=[];
  const bindings=new Map<T.Skeleton,T.Skeleton>();
  function retarget(mesh:Source) {
    const sourceBones=mesh.skeleton.bones;
    const names=sourceBones.map(b=>jointName(b.name));
    const targets=names.map(n=>bones[n] as T.Bone);
    const bind=sourceBones.map((bone,i)=>{
      const name=names[i], start=bone.getWorldPosition(new V());
      const dest=P(name);
      const side=/^(Left|Right)/.exec(name)?.[0]??'';
      const part=name.slice(side.length), end=chain[part];
      let width=elf?.84:hunter?1.04:1;
      const scale = new V(width,width,width), q=new T.Quaternion();
      if(end){
        const next=names.indexOf(side+end);
        const axis=sourceBones[next].getWorldPosition(new V()).sub(start);
        const dir=P(side+end).sub(dest);
        const ratio=dir.length()/axis.length();
        q.setFromUnitVectors(axis.normalize(),dir.normalize());
        // Stretch along the limb, leaving the cross section of the armour intact.
        const a=axis.x,b=axis.y,c=axis.z,d=ratio-width;
        const stretch=new M().set(width+d*a*a,d*a*b,d*a*c,0,d*b*a,width+d*b*b,d*b*c,0,
          d*c*a,d*c*b,width+d*c*c,0,0,0,0,1);
        return targets[i].matrixWorld.clone().invert()
          .multiply(new M().compose(dest,q,new V(1,1,1))).multiply(stretch)
          .multiply(new M().makeTranslation(-start.x,-start.y,-start.z)).multiply(mesh.matrixWorld);
      }
      if(!side){
        start.set(0,hunter?1.008:.95,0);
        dest.copy(P('Hips'));
        dest.z=P('Spine1').z;
        scale.y=(P('Neck').y-dest.y)/(hunter?.448:.6);
        if(name==='Head'||name==='Neck'){
          start.y=hunter?1.456:1.55;
          dest.copy(P('Neck'));
          scale.setScalar(hunter?1:.94);
        }
      }else if(part==='Foot'||part==='ToeBase'){
        scale.set(width,1.12,1.02);
      }
      return targets[i].matrixWorld.clone().invert()
        .multiply(new M().compose(dest,q,scale)).multiply(new M().makeTranslation(-start.x,-start.y,-start.z))
        .multiply(mesh.matrixWorld);
    });
    return new T.Skeleton(targets,bind);
  }
  source.traverse(node=>{
    const mesh=node as Source;
    if(!mesh.isSkinnedMesh || (hunter && !/^(Body_|Split_coat)/.test(node.name))) return;
    const coat=node.name.startsWith('Split_coat');
    const geometry=!hunter||node.name==='Body_1'?trim(mesh,elf,hunter):mesh.geometry.clone();
    const material=mesh.material.clone();
    if(!hunter) dye(material,elf);
    else if(node.name!=='Body_1'){
      material.normalMap=brocade;
      material.normalScale.setScalar(.32);
      material.roughness=.86;
      material.userData.titanSurface=true;
      material.userData.inkCloth=1;
      if(node.name==='Body_2'){
        material.onBeforeCompile=sh=>{
          sh.vertexShader='varying vec3 vCoat;\n'+sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n vCoat=position;');
          sh.fragmentShader='varying vec3 vCoat;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float opening=abs(vCoat.x)-.064-.022*cos(11.*vCoat.y)-.012*sin(7.*vCoat.y+vCoat.x*13.);
            float front=1.-smoothstep(-.064,-.025,vCoat.z);
            float piping=1.-smoothstep(.002,.005,abs(opening-.008));
            float lapel=1.-smoothstep(.024,.028,abs(opening));
            float shirt=front*(1.-smoothstep(-.002,.002,opening));
            vec3 cloth=vec3(.012,.019,.054)*(.61+min(.79,diffuseColor.r*3.));
            cloth+=front*(lapel*vec3(.018,.029,.05)+piping*vec3(.12,.14,.19));
            diffuseColor.rgb = mix(cloth,vec3(.48,.54,.62)*(.71+.25*diffuseColor.r),shirt);
          `).replace('#include <tonemapping_fragment>',`
            gl_FragColor.rgb*=mix(vec3(.32,.38,.58),vec3(.89),shirt);
            #include <tonemapping_fragment>
          `);
        };
        material.customProgramCacheKey=()=>'hunter-navy';
      }
      if(coat) material.color.setHex(0x131b37);
      if(node.name==='Body_3'||coat) {
        material.onBeforeCompile=sh=>{
          sh.fragmentShader=sh.fragmentShader.replace('#include <tonemapping_fragment>',
            'gl_FragColor.rgb*=vec3(.39,.39,.51);\n#include <tonemapping_fragment>');
        };
        material.customProgramCacheKey=()=>'hunter-shadows';
      }
      if(coat) tails.push(geometry);
    } else material.color.setHex(0xab999c);
    const part=new T.SkinnedMesh(geometry,material);
    let skeleton=bindings.get(mesh.skeleton);
    if(!skeleton) bindings.set(mesh.skeleton,skeleton=retarget(mesh));
    part.bind(skeleton,new M());
    part.frustumCulled=false;
    part.name=id+'-'+node.name;
    group.add(part);
  });
  const rest=tails.map(g=>g.attributes.position.clone());
  function flutter(t:number,speed:number) {
    tails.forEach((g,k)=>{
      const p=g.attributes.position, original=rest[k];
      for(let i=0;i<p.count;i++){
        const x=original.getX(i),y=original.getY(i),z=original.getZ(i);
        const drop=Math.max(0,.96-y);
        const wave=Math.sin(4*t-7*drop+6*x);
        p.setXYZ(i,x+drop*drop*(.12*wave+.14*Math.sign(x)),y+drop*drop*(.45*speed+.05*wave),
          z+drop*drop*(.15+.81*speed));
      }
      p.needsUpdate=true;
      g.computeVertexNormals();
    });
  }
  return {group,flutter};
}

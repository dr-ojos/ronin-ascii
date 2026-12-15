// Retarget the skin at bind time. Keep both the artist's original weights and the
// live motion-capture skeleton, including its procedural shoulder and hand IK.
import * as T from 'three';
import { hunterModel, plateModel } from './assets';
import { brocade, leather, hide, metal, wear, pits } from './warrior-materials';
import { raisedHood } from './jin-hood';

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

// ---------------------------------------------------------------------------- dyes of the heroes' armours
// An armour of Jin-Woo or Igris (armor.ts HeroGear.dye) re-dyes and re-weaves the hero's own body: its cloth
// or plate colour, the shade of its lining, a woven pattern and lines of light. Off (uDyeOn = 0) it is the
// artist's look, untouched. The uniforms are shared by every material of the hero, so a change shows at once.
const dyeUniforms = () => ({
  uDyeOn: { value: 0 }, uDyeCloth: { value: new T.Color() }, uDyeShade: { value: new T.Color() },
  uDyeEdge: { value: new T.Color() }, uDyeNeon: { value: new T.Color() }, uDyeNeonAmt: { value: 0 }, uDyePattern: { value: 0 }
});
export const heroDye = { lumen: dyeUniforms(), jinwoo: dyeUniforms(), igris: dyeUniforms() };
export function setHeroDye(id: 'lumen' | 'jinwoo' | 'igris', d?: { cloth: number; shade: number; pattern: number; neon: number; neonAmt: number }, edge = 0xffffff, level = 0) {
  const u = heroDye[id];
  u.uDyeOn.value = d ? 1 : 0;
  if (!d) return;
  u.uDyeCloth.value.setHex(d.cloth); u.uDyeShade.value.setHex(d.shade); u.uDyeEdge.value.setHex(edge);
  u.uDyeNeon.value.setHex(d.neon); u.uDyeNeonAmt.value = d.neonAmt * (1 + 0.14 * level); u.uDyePattern.value = d.pattern;
}
const DYE_GLSL = /* glsl */`
uniform float uDyeOn, uDyeNeonAmt, uDyePattern; uniform vec3 uDyeCloth, uDyeShade, uDyeEdge, uDyeNeon;
float dyeLine(float x, float w) { return 1. - smoothstep(0., w, abs(fract(x) - .5)); }
float dyeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** the weave (x: how much it darkens the cloth) and its lines of light (y), from the rest position */
vec2 dyeWeave(vec3 p) {
  float k = uDyePattern;
  if (k < .5) return vec2(0.);
  if (k < 1.5) {                                   // hexagonal weave (scales on a plate): three families of lines
    vec2 q = p.xy * 38.;
    float l = max(dyeLine(q.x, .05), max(dyeLine(.5 * q.x + .866 * q.y, .05), dyeLine(-.5 * q.x + .866 * q.y, .05)));
    return vec2(l, l * step(.93, fract(q.y * .125)));
  }
  if (k < 2.5) {                                   // diamond quilting, stitched with light
    float l = max(dyeLine((p.x + p.y) * 16., .035), dyeLine((p.x - p.y) * 16., .035));
    return vec2(l * .8, l);
  }
  if (k < 3.5) {                                   // pinstripes, every fourth one lit
    float l = dyeLine((p.x + p.z * .3) * 60., .06);
    return vec2(l * .6, dyeLine((p.x + p.z * .3) * 15., .016));
  }
  vec2 c = floor(p.xy * 14.), f = fract(p.xy * 14.);   // a circuit: in each cell a run, across or down, and its pad
  float h = dyeHash(c);
  float run = h < .5 ? 1. - smoothstep(.0, .06, abs(f.y - .5)) : 1. - smoothstep(.0, .06, abs(f.x - .5));
  run *= step(.35, dyeHash(c + 7.));
  float pad = 1. - smoothstep(.07, .11, length(f - .5));
  return vec2(max(run, pad) * .5, max(run, pad * step(.6, h)));
}
float dyeGlow;
`;

function dye(m: T.MeshStandardMaterial, elf: boolean) {
  m.userData.titanSurface = true;
  m.metalness = elf ? .69 : .84;
  m.roughness = .91;
  m.onBeforeCompile = shader => {
    shader.uniforms.uLeather={value:hide};
    shader.uniforms.uGrain={value:elf?leather:metal};
    shader.uniforms.uWear={value:wear};
    shader.uniforms.uPits={value:pits};
    Object.assign(shader.uniforms, elf ? heroDye.lumen : heroDye.igris);
    // Work from undisturbed rest coordinates so the leather panels follow the UVs.
    shader.vertexShader = 'varying vec3 vSteel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSteel=position;');
    shader.fragmentShader = 'uniform sampler2D uLeather,uGrain,uWear,uPits; varying vec3 vSteel;\n'+DYE_GLSL+shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float l = dot(diffuseColor.rgb, vec3(.299,.587,.114));
      float warmth = max(0.,diffuseColor.r-diffuseColor.b)/max(.004,l);
      float hide = smoothstep(.36,.98,warmth);
      float edge = smoothstep(.08,.48,l);
      vec3 pigment = ${elf ? `mix(vec3(.063,.112,.179),vec3(.026,.134,.078),
        smoothstep(1.06,1.13,vSteel.y)*(1.-smoothstep(.15,.24,abs(vSteel.x))))` : 'vec3(.99,.006,.016)'};
      pigment = mix(pigment, vec3(.34,.11,.036), hide);
      // an armour re-forges the plate in its own colours: its weave, and (pattern 3) a web of magma cracks
      vec2 weave = dyeWeave(vSteel);
      pigment = mix(pigment, uDyeCloth * (1. - .3 * weave.x), uDyeOn);
      pigment = mix(pigment, mix(vec3(1.45,.71,.24), uDyeEdge * 1.3, uDyeOn), edge);
      float crack = uDyePattern > 2.5 ? 1. - smoothstep(.0, .035, abs(texture2D(uWear, vSteel.xy * 1.3 + vSteel.z * .4).r - .5)) : 0.;
      dyeGlow = uDyeOn * (max(weave.y, crack) * (1. - edge));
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
      vec3 dyeTone = mix(${elf?'vec3(.34,.43,.51)':'vec3(.86,.086,.123)'}, uDyeShade, uDyeOn);
      dyeTone=mix(dyeTone,vec3(.26,.25,.28),max(mail,dark));
      gl_FragColor.rgb *= mix(dyeTone,vec3(.93,.69,.54),max(edge,gloss*.58));
      gl_FragColor.rgb += uDyeNeon * uDyeNeonAmt * dyeGlow;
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

/** binds a source skin to the live skeleton: each limb turned and stretched along its bone, its cross section
 *  kept at `width` (the artist's weights and the mocap bones both stay as they are) */
function bindSkeleton(mesh:Source, bones:Rig, P:(n:string)=>T.Vector3, width:number, hunter:boolean) {
  const sourceBones=mesh.skeleton.bones;
  const names=sourceBones.map(b=>jointName(b.name));
  const targets=names.map(n=>bones[n] as T.Bone);
  const bind=sourceBones.map((bone,i)=>{
    const name=names[i], start=bone.getWorldPosition(new V());
    const dest=P(name);
    const side=/^(Left|Right)/.exec(name)?.[0]??'';
    const part=name.slice(side.length), end=chain[part];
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

/** the hood the artist left lying on the back: off, the raised hood (jin-hood.ts) takes its place;
 *  the drawstrings stay, hanging from the front */
function dropHood(mesh: Source, geo: T.BufferGeometry) {
  const si = geo.attributes.skinIndex as T.BufferAttribute, sw = geo.attributes.skinWeight as T.BufferAttribute, bones = mesh.skeleton.bones, idx = geo.index;
  if (!idx) return;
  const hood = new Uint8Array(si.count);
  for (let i = 0; i < si.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (bones[si.getComponent(i, k)]?.name === 'J_Sec_C_Hood') w += sw.getComponent(i, k);
    hood[i] = w > .4 ? 1 : 0;
  }
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2);
    if (!(hood[a] && hood[b] && hood[c])) keep.push(a, b, c);
  }
  geo.setIndex(keep);
}

/** the raised hood in the coat's cloth: darker inside, its edge bound like the coat's opening */
function hoodMaterial() {
  const m = new T.MeshStandardMaterial({ color: 0x131b37, side: T.DoubleSide, roughness: .86, normalMap: brocade });
  m.normalScale.setScalar(.32);
  m.userData.titanSurface = true;
  m.userData.inkCloth = 1;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, heroDye.jinwoo);
    sh.vertexShader = 'attribute float piping; varying vec3 vCoat; varying float vPiping;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vCoat=position; vPiping=piping;');
    sh.fragmentShader = 'varying vec3 vCoat; varying float vPiping;\n' + DYE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 weave=dyeWeave(vCoat);
      diffuseColor.rgb=mix(diffuseColor.rgb,uDyeCloth*(1.-.35*weave.x),uDyeOn);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.12,.14,.19),uDyeNeon*.5,uDyeOn),vPiping);
      if(!gl_FrontFacing) diffuseColor.rgb*=.3;
      dyeGlow=uDyeOn*max(weave.y,vPiping);
    `).replace('#include <tonemapping_fragment>',
      'gl_FragColor.rgb*=mix(vec3(.39,.39,.51),uDyeShade,uDyeOn);\ngl_FragColor.rgb+=uDyeNeon*uDyeNeonAmt*dyeGlow;\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => 'hunter-hood';
  return m;
}

/** a coat panel with what its motion needs: the rest shape and the hip joints, in the panel's own space */
interface Tail { geo: T.BufferGeometry; rest: T.BufferAttribute; hips: [T.Vector3, T.Vector3]; leftX: number }
/** a damped spring the coat hangs on: the waist follows quickly, the hem lags and swings */
interface Spring { k: number; d: number; carry: number; o: T.Vector3; v: T.Vector3 }

export function heroSkin(id:'lumen'|'igris'|'jinwoo', bones:Rig, P:(n:string)=>T.Vector3) {
  const elf=id==='lumen', hunter=id==='jinwoo';
  const source=hunter?hunterModel:plateModel;
  if(!source) return null;
  const group=new T.Group();
  group.userData.part='body-'+id;
  group.visible=false;
  source.updateMatrixWorld(true);
  const tails: Tail[]=[];
  const toPanel=new T.Quaternion();
  const bindings=new Map<T.Skeleton,T.Skeleton>();
  const retarget=(mesh:Source)=>bindSkeleton(mesh,bones,P,elf?.84:hunter?1.04:1,hunter);
  source.traverse(node=>{
    const mesh=node as Source;
    if(!mesh.isSkinnedMesh || (hunter && !/^(Body_|Split_coat)/.test(node.name))) return;
    const coat=node.name.startsWith('Split_coat');
    const geometry=!hunter||node.name==='Body_1'?trim(mesh,elf,hunter):mesh.geometry.clone();
    if(hunter&&node.name==='Body_2') dropHood(mesh,geometry);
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
          Object.assign(sh.uniforms, heroDye.jinwoo);
          sh.vertexShader='varying vec3 vCoat;\n'+sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n vCoat=position;');
          sh.fragmentShader='varying vec3 vCoat;\n'+DYE_GLSL+sh.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float opening=abs(vCoat.x)-.064-.022*cos(11.*vCoat.y)-.012*sin(7.*vCoat.y+vCoat.x*13.);
            float front=1.-smoothstep(-.064,-.025,vCoat.z);
            float piping=1.-smoothstep(.002,.005,abs(opening-.008));
            float lapel=1.-smoothstep(.024,.028,abs(opening));
            float shirt=front*(1.-smoothstep(-.002,.002,opening));
            vec2 weave=dyeWeave(vCoat);
            vec3 cloth=mix(vec3(.012,.019,.054),uDyeCloth*(1.-.35*weave.x),uDyeOn)*(.61+min(.79,diffuseColor.r*3.));
            cloth+=front*(lapel*vec3(.018,.029,.05)+piping*mix(vec3(.12,.14,.19),uDyeNeon*.5,uDyeOn));
            // cyan light along the opening's piping and the weave's seams
            dyeGlow=uDyeOn*max(front*piping,weave.y*(1.-shirt*front));
            diffuseColor.rgb = mix(cloth,vec3(.48,.54,.62)*(.71+.25*diffuseColor.r),shirt);
          `).replace('#include <tonemapping_fragment>',`
            gl_FragColor.rgb*=mix(mix(vec3(.32,.38,.58),vec3(.89),shirt),vec3(.9),uDyeOn*(1.-shirt));
            gl_FragColor.rgb+=uDyeNeon*uDyeNeonAmt*dyeGlow;
            #include <tonemapping_fragment>
          `);
        };
        material.customProgramCacheKey=()=>'hunter-navy';
      }
      if(coat) material.color.setHex(0x131b37);
      if(node.name==='Body_3'||coat) {
        // the coat's hem (its lowest edge) is where an outfit's light runs
        geometry.computeBoundingBox();
        const hem={value:geometry.boundingBox!.min.y};
        material.onBeforeCompile=sh=>{
          Object.assign(sh.uniforms, heroDye.jinwoo, {uHem:hem});
          sh.vertexShader='varying vec3 vCoat;\n'+sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n vCoat=position;');
          sh.fragmentShader='varying vec3 vCoat; uniform float uHem;\n'+DYE_GLSL+sh.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            vec2 weave=dyeWeave(vCoat);
            diffuseColor.rgb=mix(diffuseColor.rgb,uDyeCloth*(1.-.35*weave.x)*${coat?'1.':'(.55+min(1.2,dot(diffuseColor.rgb,vec3(1.))*2.))'},uDyeOn*${coat?'1.':'.85'});
            dyeGlow=uDyeOn*max(weave.y,${coat?'1.-smoothstep(.006,.014,vCoat.y-uHem)':'0.'});
          `).replace('#include <tonemapping_fragment>',
            'gl_FragColor.rgb*=mix(vec3(.39,.39,.51),uDyeShade,uDyeOn);\ngl_FragColor.rgb+=uDyeNeon*uDyeNeonAmt*dyeGlow;\n#include <tonemapping_fragment>');
        };
        material.customProgramCacheKey=()=>coat?'hunter-coat':'hunter-shadows';
      }
      if(coat) {
        // the panel's space is the artist's, turned by the model's own rotation: find the hip joints in it
        const inv=mesh.matrixWorld.clone().invert();
        const joint=(n:string)=>mesh.skeleton.bones.find(b=>b.name===n)!.getWorldPosition(new V()).applyMatrix4(inv);
        const hips:[T.Vector3,T.Vector3]=[joint('J_Bip_L_UpperLeg'),joint('J_Bip_R_UpperLeg')];
        mesh.matrixWorld.decompose(new V(),toPanel,new V());
        tails.push({geo:geometry,rest:geometry.attributes.position.clone() as T.BufferAttribute,hips,leftX:Math.sign(hips[0].x)});
      }
    } else material.color.setHex(0xab999c);
    const part=new T.SkinnedMesh(geometry,material);
    let skeleton=bindings.get(mesh.skeleton);
    if(!skeleton) bindings.set(mesh.skeleton,skeleton=retarget(mesh));
    part.bind(skeleton,new M());
    part.frustumCulled=false;
    part.name=id+'-'+node.name;
    group.add(part);
  });
  if(hunter&&bones.Head) group.add(raisedHood(bones,hoodMaterial()));

  // ---- the coat's motion. Its panels hang from the hips; the hem keeps its own momentum. The body's
  // velocity, acceleration and turning, measured at the hips and carried into the panels' space, drive two
  // springs (the waist, quick and damped; the hem, slow and loose); the front of each panel is also carried
  // part of the way by its thigh, so the stride opens the split instead of passing through it.
  const Q=T.Quaternion;
  const hipsBone=bones.Hips, thighs=[bones.LeftUpLeg,bones.RightUpLeg];
  const fromPanel=toPanel.clone().invert();
  const hips0=hipsBone?hipsBone.getWorldQuaternion(new Q()):new Q();
  const thigh0=thighs.map(b=>b?hips0.clone().invert().multiply(b.getWorldQuaternion(new Q())).invert():new Q());
  const springs:Spring[]=[{k:70,d:9.5,carry:.12,o:new V(),v:new V()},{k:26,d:3.4,carry:.24,o:new V(),v:new V()}];
  const last=new V(), lastVel=new V(), accel=new V(), lastTurn=new Q();
  let primed=false, yaw=0, pace=0;
  const hq=new Q(), toCoat=new Q(), dq=new Q(), legs=[new Q(),new Q()], legQ=new Q(), I=new Q();
  const hp=new V(), vel=new V(), acc=new V(), target=new V(), push=new V(), pt=new V(), ripple=new V();
  function sense(dt:number, speed:number) {
    if(!hipsBone||!(dt>0)) return;
    hipsBone.getWorldQuaternion(hq);
    hipsBone.getWorldPosition(hp);
    if(!primed||hp.distanceTo(last)>1.5||dt>.25){
      last.copy(hp); lastVel.set(0,0,0); accel.set(0,0,0); lastTurn.copy(hq); primed=true;
      return;
    }
    vel.subVectors(hp,last).divideScalar(dt).clampLength(0,12);
    acc.subVectors(vel,lastVel).divideScalar(dt).clampLength(0,40);
    accel.lerp(acc,1-Math.exp(-dt*22));
    last.copy(hp); lastVel.copy(vel);
    // turning: the hips' yaw since the last frame
    dq.copy(hq).multiply(lastTurn.invert());
    if(dq.w<0) dq.set(-dq.x,-dq.y,-dq.z,-dq.w);
    lastTurn.copy(hq);
    const turn=T.MathUtils.clamp(2*Math.asin(T.MathUtils.clamp(dq.y,-1,1))/dt,-9,9);
    yaw+=(turn-yaw)*(1-Math.exp(-dt*10));
    pace+=(speed-pace)*(1-Math.exp(-dt*6));
    // world → the panels' space: undo the hips' present turn, redo their rest, then the model's own rotation
    toCoat.copy(fromPanel).multiply(hips0).multiply(dq.copy(hq).invert());
    push.copy(accel).applyQuaternion(toCoat);
    // a point behind the body lags a turn; the run blows the coat back and lifts it
    target.set(T.MathUtils.clamp(-yaw*.11,-.42,.42),.26*speed,.13+.68*speed);
    const steps=Math.ceil(dt/(1/120)), h=dt/steps;
    for(let s=0;s<steps;s++) for(const sp of springs){
      pt.subVectors(target,sp.o).multiplyScalar(sp.k).addScaledVector(sp.v,-sp.d).addScaledVector(push,-sp.carry);
      sp.v.addScaledVector(pt,h);
      sp.o.addScaledVector(sp.v,h);
    }
    for(const sp of springs){
      sp.o.x=T.MathUtils.clamp(sp.o.x,-.6,.6); sp.o.y=T.MathUtils.clamp(sp.o.y,-.25,.8); sp.o.z=T.MathUtils.clamp(sp.o.z,-.55,1.25);
    }
    // each thigh's swing relative to the hips, in the panels' space
    thighs.forEach((b,k)=>{
      if(!b) return;
      legQ.copy(hq).invert().multiply(b.getWorldQuaternion(dq)).multiply(thigh0[k]);
      legs[k].copy(fromPanel).multiply(hips0).multiply(legQ).multiply(dq.copy(hips0).invert()).multiply(toPanel);
      if(legs[k].w<0) legs[k].set(-legs[k].x,-legs[k].y,-legs[k].z,-legs[k].w);
    });
  }
  function flutter(t:number,speed:number,dt=1/60) {
    sense(dt,speed);
    for(const tail of tails){
      const p=tail.geo.attributes.position, rest=tail.rest;
      for(let i=0;i<p.count;i++){
        const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i);
        const drop=Math.max(0,.96-y);
        if(!drop){ p.setXYZ(i,x,y,z); continue; }
        const d2=drop*drop, hem=T.MathUtils.smoothstep(drop,.08,.62);
        const side=Math.sign(x)===tail.leftX?0:1;
        pt.set(x,y,z);
        // the front of the panel rides on its thigh, the back much less
        const ride=.5*T.MathUtils.smoothstep(drop,.04,.55)*(1-.65*T.MathUtils.smoothstep(z,-.05,.09));
        if(ride>0){
          legQ.slerpQuaternions(I,legs[side],ride);
          pt.sub(tail.hips[side]).applyQuaternion(legQ).add(tail.hips[side]);
        }
        ripple.lerpVectors(springs[0].o,springs[1].o,hem);
        // waves run down the cloth, each panel in its own phase; stronger the faster he goes
        const amp=.035+.09*pace;
        const w1=Math.sin(5.1*t-8.5*drop+6.5*x+side*1.7), w2=Math.sin(8.7*t-12.5*drop-4*x+9*z+side);
        pt.x+=d2*(ripple.x+amp*w1+Math.sign(x)*(.07+.09*pace));
        pt.y+=d2*(ripple.y+amp*.45*w2);
        pt.z+=d2*(ripple.z+amp*(.55*w2+.3*w1));
        p.setXYZ(i,pt.x,pt.y,pt.z);
      }
      p.needsUpdate=true;
      tail.geo.computeVertexNormals();
    }
  }
  return {group,flutter};
}

// ---------------------------------------------------------------------------- the titans' plate
// The colossal bosses wear the same artist-made plate as Igris, bound to their own mocap skeleton with the
// same retarget, but forged in their palette: a near-black base, worn bright only on the raised edges,
// mail and straps in their leather, and veins of their light running through the steel. A `lumen` titan
// (the violet monarch) also burns through the chest, the belly, the biceps and the thighs as muscle of light.

export interface TitanDye {
  /** the plate */ armor: number;
  /** what shows on the worn raised edges */ edge: number;
  /** mail, straps and recesses */ dark: number;
  /** the veins of light (the boss's own colour) */ glow: number;
  /** muscle of light showing through the chest, belly, biceps and thighs */ lumen?: boolean;
  /** cross section of the plate (1 = Igris) */ width?: number;
}

/** the helmet (the titan's carved head and crown take its place) and the gauntlets (its claws show) */
function trimTitan(mesh: Source) {
  const g = mesh.geometry, p = g.attributes.position, pt = new V();
  const omit = new Uint8Array(p.count), keep: number[] = [];
  for (let i = 0; i < p.count; i++) {
    pt.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const x = Math.abs(pt.x), y = pt.y;
    if ((y > 1.53 && x < .2) || (x > .44 && x * .62 - y * .76 > -.493)) omit[i] = 1;
  }
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
    const a = g.index?.getX(i) ?? i, b = g.index?.getX(i + 1) ?? i + 1, c = g.index?.getX(i + 2) ?? i + 2;
    if (!(omit[a] && omit[b] && omit[c])) keep.push(a, b, c);
  }
  const geo = g.clone();
  geo.setIndex(keep);
  return geo;
}

const TITAN_NOISE = /* glsl */`
float tHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(tHash(i), tHash(i + vec3(1, 0, 0)), f.x), mix(tHash(i + vec3(0, 1, 0)), tHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(tHash(i + vec3(0, 0, 1)), tHash(i + vec3(1, 0, 1)), f.x), mix(tHash(i + vec3(0, 1, 1)), tHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float tFbm(vec3 p) { return (tNoise(p) * .5 + tNoise(p * 2.07 + 5.3) * .25 + tNoise(p * 4.13 + 1.9) * .125) / .875; }
float titanVein, titanFlesh;
`;

function paintTitan(m: T.MeshStandardMaterial, d: TitanDye, pulse: { value: number }) {
  m.userData.titanSurface = true;
  m.metalness = .8;
  m.roughness = .86;
  const glow = new T.Color(d.glow);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, {
      uGrain: { value: metal }, uWear: { value: wear }, uPits: { value: pits }, uPulse: pulse,
      uArmor: { value: new T.Color(d.armor) }, uEdge: { value: new T.Color(d.edge) }, uDark: { value: new T.Color(d.dark) },
      uVein: { value: glow.clone().multiplyScalar(1.7) },
      uFlesh: { value: glow.clone().lerp(new T.Color(0xffc4f4), .35).multiplyScalar(1.35) }
    });
    sh.vertexShader = 'varying vec3 vSteel;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSteel = position;');
    sh.fragmentShader = (d.lumen ? '#define TITAN_LUMEN\n' : '')
      + 'uniform sampler2D uGrain, uWear, uPits; uniform vec3 uArmor, uEdge, uDark, uVein, uFlesh; uniform float uPulse; varying vec3 vSteel;\n'
      + TITAN_NOISE + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float l = dot(diffuseColor.rgb, vec3(.299, .587, .114));
      float edge = smoothstep(.1, .5, l);
      vec2 grainUV = vSteel.xy * 2.6 + vSteel.z * .38;
      float scuff = texture2D(uWear, grainUV).r, pits = texture2D(uPits, grainUV).r;
      float mail = (1. - smoothstep(.77, .82, vSteel.y)) * smoothstep(.63, .71, vSteel.y);
      // forged dark, rubbed back to the edge colour where the artist's albedo is bright (the raised rims)
      vec3 pigment = mix(uArmor, uEdge, edge * (.25 + .75 * scuff));
      pigment = mix(pigment, uDark, mail * .8);
      // veins of light: ridges of a slow noise, broken into islands, kept off the bright rims, scorched round
      // (fbm sits close to .5: only a thin band either side of it is a vein, or the light floods the plate)
      float r1 = abs(tFbm(vSteel * 6. + 11.) - .5), r2 = abs(tFbm(vSteel * 15. + 3.) - .5);
      float isl = smoothstep(.42, .7, tNoise(vSteel * 4.5 + 5.));
      titanVein = ((1. - smoothstep(.002, .007, r1)) + .45 * (1. - smoothstep(.0015, .005, r2))) * isl * (1. - .8 * edge);
      pigment *= 1. - .5 * (1. - smoothstep(.0, .03, r1)) * isl;
      titanFlesh = 0.;
      #ifdef TITAN_LUMEN
      {
        // the monarch's muscle of light, drawn in the bind pose: pectorals and a ridged belly, biceps, thighs
        float ax = abs(vSteel.x), y = vSteel.y, z = vSteel.z;
        float torso = (1. - smoothstep(.15, .2, ax)) * smoothstep(1.0, 1.06, y) * (1. - smoothstep(1.4, 1.46, y)) * smoothstep(.0, .06, z);
        float thigh = smoothstep(.05, .08, ax) * (1. - smoothstep(.17, .21, ax)) * smoothstep(.52, .58, y) * (1. - smoothstep(.84, .88, y)) * smoothstep(.02, .07, z);
        float bicep = smoothstep(.22, .26, ax) * (1. - smoothstep(.38, .42, ax)) * smoothstep(.01, .05, z) * smoothstep(1.36, 1.4, y);
        // distance to the nearest groove between the muscles: pectoral arcs, the linea alba, the rows of the belly,
        // the split of the thigh; each muscle is lit full in its middle and shades into a dark violet groove
        float dPec = abs(y - (1.3 - ax * .45));
        float dAlba = y < 1.3 ? ax : 1.;
        float dRow = y < 1.25 && ax < .11 ? abs(fract((y - 1.0) / .065) - .5) * .065 : 1.;
        float dQuad = abs(ax - .12 - (y - .7) * .15);
        float d = min(torso > .01 ? min(dPec, min(dAlba, dRow)) : 1., thigh > .01 ? dQuad : 1.);
        float bulge = smoothstep(.0, .034, d);
        float flesh = max(torso, max(thigh, bicep));
        titanFlesh = flesh * (.12 + .88 * pow(bulge, 1.4)) * (.8 + .35 * tFbm(vSteel * 13.));
        pigment = mix(pigment, uDark * .4, flesh);
        titanVein *= 1. - flesh;
      }
      #endif
      diffuseColor.rgb = (pigment * pow(l, .55) * 1.5 + diffuseColor.rgb * .03) * pits;
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal = normalize(normal + (texture2D(uGrain, grainUV).rgb - .5) * .09);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .12 * (scuff - .5) + .3 * mail, .22, .95);
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      // the flesh runs from deep violet in its grooves to pale lilac-pink on the swell of each muscle
      totalEmissiveRadiance += (uVein * titanVein + mix(uVein * .35, uFlesh, smoothstep(.25, .9, titanFlesh)) * titanFlesh) * uPulse;
    `);
  };
  m.customProgramCacheKey = () => d.lumen ? 'titan-plate-lumen' : 'titan-plate';
}

let titanGeometry: T.BufferGeometry | null = null;
/** the plate of a colossal boss on its own skeleton; `pulse` is how hard its light burns (1 = at rest) */
export function titanSkin(bones: Rig, P: (n: string) => T.Vector3, dye: TitanDye) {
  const source = plateModel;
  if (!source) return null;
  source.updateMatrixWorld(true);
  let found: Source | null = null;
  source.traverse(node => { if (!found && (node as Source).isSkinnedMesh) found = node as Source; });
  if (!found) return null;
  const mesh: Source = found;
  titanGeometry ??= trimTitan(mesh);
  const pulse = { value: 1 }, material = mesh.material.clone();
  paintTitan(material, dye, pulse);
  const part = new T.SkinnedMesh(titanGeometry, material);
  part.bind(bindSkeleton(mesh, bones, P, dye.width ?? 1.1, false), new M());
  part.frustumCulled = false;
  part.castShadow = part.receiveShadow = true;
  part.name = 'titan-plate';
  const group = new T.Group();
  group.userData.part = 'titan-plate';
  group.add(part);
  return { group, material, pulse };
}

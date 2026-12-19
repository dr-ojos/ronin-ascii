// Retarget the skin at bind time. Keep both the artist's original weights and the
// live motion-capture skeleton, including its procedural shoulder and hand IK.
import * as T from 'three';
import { plateModel } from './assets';
import { brocade, leather, hide, metal, wear, pits, surfaceGrain } from './warrior-materials';
import { heraldry } from './heraldry';
import { breastArt, lamellarArt } from './jin-engraving';
import { hoodWeave } from './jin-cape';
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
// An armour of Jin or Igris (armor.ts HeroGear.dye) re-dyes and re-weaves the hero's own body: its cloth
// or plate colour, the shade of its lining, a woven pattern and lines of light. Off (uDyeOn = 0) it is the
// artist's look, untouched. The uniforms are shared by every material of the hero, so a change shows at once.
const dyeUniforms = () => ({
  uDyeOn: { value: 0 }, uDyeCloth: { value: new T.Color() }, uDyeShade: { value: new T.Color() },
  uDyeEdge: { value: new T.Color() }, uDyeNeon: { value: new T.Color() }, uDyeNeonAmt: { value: 0 }, uDyePattern: { value: 0 }
});
export const heroDye = { lumen: dyeUniforms(), jinwoo: dyeUniforms(), igris: dyeUniforms() };
export function setHeroDye(id: 'lumen' | 'jinwoo' | 'igris', d?: { cloth: number; shade: number; pattern: number; neon: number; neonAmt: number }, edge = 0xffffff, level = 0) {
  if (id === 'jinwoo' && !d) {
    d = { cloth: 0x151b25, shade: 0x282e3c, pattern: 0, neon: 0x24deff, neonAmt: .73 };
    edge = 0x4e6071;
  }
  const u = heroDye[id];
  u.uDyeOn.value = d ? 1 : 0;
  if (!d) return;
  u.uDyeCloth.value.setHex(d.cloth); u.uDyeShade.value.setHex(d.shade); u.uDyeEdge.value.setHex(edge);
  u.uDyeNeon.value.setHex(d.neon); u.uDyeNeonAmt.value = d.neonAmt * (1 + 0.14 * level); u.uDyePattern.value = d.pattern;
}
const DYE_GLSL = surfaceGrain + /* glsl */`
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

// The original UVs carry the sculpted seams, mail, leather and plate wear.
// Project the heraldry in bind space so a twisting torso never slides under it.
function jinSteel(m: T.MeshStandardMaterial) {
  const crest = breastArt('umbral'), scales = lamellarArt('umbral');
  m.userData.titanSurface = true;
  m.roughness = .83;
  m.metalness = .78;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, heroDye.jinwoo, {
      uCrest: { value: crest }, uScales: { value: scales }, uWear: { value: wear },
      uPits: { value: pits }, uGrain: { value: metal }
    });
    sh.vertexShader = 'varying vec3 vSteel;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvSteel = position;');
    sh.fragmentShader = 'varying vec3 vSteel; uniform sampler2D uCrest,uScales,uWear,uPits,uGrain;\n'
      + DYE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float l = dot(diffuseColor.rgb, vec3(.299,.587,.114));
      float rim = smoothstep(.12,.54,l);
      float hide = smoothstep(.35,.95,(diffuseColor.r-diffuseColor.b)/max(.004,l));
      float x = abs(vSteel.x), y = vSteel.y;
      vec2 uvJ = (vSteel.xy + vSteel.z*vec2(.51,.37))*3.6;
      float scuff = texture2D(uWear,uvJ).r;
      float patina = texture2D(uPits,uvJ).r * (.32+1.43*scuff);
      vec3 exposed = mix(vec3(.46,.34,.21),uDyeEdge,.48);
      vec3 steel = mix(uDyeCloth*1.5+vec3(.009,.011,.016),uDyeShade,.42);
      float hammered = smoothstep(.55,.8,scuff);
      steel = mix(steel,exposed,clamp(rim*.85 + hammered*.29,0.,1.));
      steel = mix(steel,vec3(.105,.052,.034),hide*.8);
      vec3 scales = texture2D(uScales,uvJ*.87).rgb;
      float inlay = smoothstep(.20,.24,x)*smoothstep(1.1,1.34,y)
        + smoothstep(.82,.86,y)*(1.-smoothstep(1.03,1.09,y));
      steel = mix(steel,scales,.49*inlay*(1.-rim));
      steel *= patina * clamp(pow(l,.53)*2.15,.18,1.6);
      vec2 heraldry = vec2(.5+vSteel.x*2.58,(y-1.116)*2.83);
      vec3 sigil = texture2D(uCrest,heraldry).rgb;
      vec2 bound = smoothstep(vec2(0.),vec2(.085),min(heraldry,1.-heraldry));
      float chest = bound.x*bound.y*smoothstep(.042,.091,vSteel.z);
      diffuseColor.rgb = mix(steel,sigil*patina,chest*.94);
      dyeGlow = chest*smoothstep(.14,.6,sigil.b-sigil.r)*.86
        + smoothstep(.52,.76,l)*smoothstep(.38,.66,scuff)*.13;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal = grainNormal(normal,-vViewPosition,uvJ,(texture2D(uGrain,uvJ).rg-.5)*.72);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor *= (1.-.82*hide)*(.72+.28*hammered);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor+.14*hide-.23*rim-.25*hammered,.28,.92);
    `).replace('#include <tonemapping_fragment>',`
      gl_FragColor.rgb = gl_FragColor.rgb*.39/(1.+gl_FragColor.rgb*.66)
        + diffuseColor.rgb*.55 + uDyeNeon*uDyeNeonAmt*dyeGlow;
      #include <tonemapping_fragment>
    `);
  };
  m.customProgramCacheKey = () => 'jin-steel';
}

function dye(m: T.MeshStandardMaterial, id: keyof typeof heroDye) {
  if (id === 'jinwoo') return jinSteel(m);
  const elf = id === 'lumen';
  m.userData.titanSurface = true;
  const crest=heraldry(id,'chest'), lames=heraldry(id,'scale');
  m.metalness = elf ? .56 : .76;
  m.roughness = .91;
  m.onBeforeCompile = shader => {
    shader.uniforms.uInsignia={value:crest};
    shader.uniforms.uLames={value:lames};
    shader.uniforms.uLeather={value:hide};
    shader.uniforms.uGrain={value:elf?leather:metal};
    shader.uniforms.uWear={value:wear};
    shader.uniforms.uPits={value:pits};
    Object.assign(shader.uniforms, heroDye[id]);
    // Work from undisturbed rest coordinates so the leather panels follow the UVs.
    shader.vertexShader = 'varying vec3 vSteel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSteel=position;');
    shader.fragmentShader = 'uniform sampler2D uLeather,uGrain,uWear,uPits,uInsignia,uLames; varying vec3 vSteel;\n'+DYE_GLSL+shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
      #include <map_fragment>
      float l = dot(diffuseColor.rgb, vec3(.299,.587,.114));
      float warmth = max(0.,diffuseColor.r-diffuseColor.b)/max(.004,l);
      float hide = smoothstep(.36,.98,warmth);
      float edge = smoothstep(.08,.48,l);
      vec3 pigment = ${elf ? `mix(vec3(.063,.112,.179),vec3(.026,.134,.078),
        smoothstep(1.06,1.13,vSteel.y)*(1.-smoothstep(.15,.24,abs(vSteel.x))))` : 'vec3(.39,.004,.017)'};
      pigment = mix(pigment, vec3(.34,.11,.036), hide);
      // an armour re-forges the plate in its own colours: its weave, and (pattern 3) a web of magma cracks
      vec2 weave = dyeWeave(vSteel);
      pigment = mix(pigment, uDyeCloth * (1. - .3 * weave.x), uDyeOn);
      pigment = mix(pigment, mix(vec3(.94,.49,.18), uDyeEdge * .82, uDyeOn), edge);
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
      // Tool the moving plates in bind space. Keep the sculpted joints and rivets.
      vec2 seal=vec2(.5+vSteel.x*2.64,(vSteel.y-1.084)*2.8);
      vec2 fade=smoothstep(vec2(0.),vec2(.095),min(seal,1.-seal));
      float field=fade.x*fade.y*smoothstep(.045,.087,vSteel.z);
      vec3 relief=texture2D(uInsignia,seal).rgb;
      vec3 tile=texture2D(uLames,grainUV*1.18).rgb;
      float plated=smoothstep(.186,.218,abs(vSteel.x))*smoothstep(1.08,1.32,vSteel.y)
        +smoothstep(.81,.86,vSteel.y)*(1.-smoothstep(1.04,1.09,vSteel.y));
      float chips=smoothstep(.58,.82,scuff);
      vec3 worn=mix(pigment,vec3(.28,.19,.11),chips*.24);
      worn=mix(worn,tile,.61*plated*(1.-edge));
      worn*=clamp(pow(l,.54)*1.89,.14,1.17);
      worn=mix(worn,relief,field*(1.-.84*strap)*.97);
      diffuseColor.rgb=worn*pits*clamp(.29+scuff*1.47,.38,1.4);
      dyeGlow*=.22;
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=grainNormal(normal,-vViewPosition,grainUV,(texture2D(uGrain,grainUV).rg-.5)*(.72+strap*.38));
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor *= (1.-.86*strap)*(1.-.63*hide);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor-.20-.23*chips-.18*edge+.24*strap+.18*(1.-pits),.23,.93);
    `).replace('#include <tonemapping_fragment>',`
      vec3 patina=mix(vec3(1.),uDyeShade,.22*uDyeOn);
      gl_FragColor.rgb=gl_FragColor.rgb*.27/(1.+gl_FragColor.rgb*.86)
        + diffuseColor.rgb*patina*.49 + uDyeNeon*uDyeNeonAmt*dyeGlow;
      ${elf ? '' : `
        // Dark garnet on the visor, with the gilded ridge following the forged brow.
        float helm = smoothstep(1.565,1.61,vSteel.y)*(1.-smoothstep(.11,.135,abs(vSteel.x)));
        float ridge = 1.-smoothstep(.003,.007,abs(vSteel.x));
        float brow = 1.-smoothstep(.001,.0035,abs(vSteel.y-1.739+.42*abs(vSteel.x)));
        float gilt = max(ridge,brow)*smoothstep(.085,.117,vSteel.z);
        vec3 enamel = mix(vec3(.18,.005,.012),uDyeCloth,uDyeOn);
        vec3 gold = mix(vec3(.79,.36,.071),uDyeEdge,uDyeOn);
        vec3 finish = mix(enamel,gold,gilt)*(.25+scuff*.65)*pits;
        gl_FragColor.rgb = mix(gl_FragColor.rgb,gl_FragColor.rgb*.24+finish,helm);
        // Light only the recessed eye sockets of the skinned warden. Leave the
        // nose bridge, brow and cheek plates opaque even from grazing angles.
        float xEye = abs(vSteel.x);
        float slot = smoothstep(.014,.023,xEye)*(1.-smoothstep(.049,.061,xEye))
          * smoothstep(.078,.092,vSteel.z)*(1.-smoothstep(.12,.129,vSteel.z));
        float slit = abs(vSteel.y-1.669-.145*xEye);
        float aa = clamp(fwidth(slit)*.6,.00045,.004);
        float spark = 1.-smoothstep(.0012-aa,.0019+aa,slit);
        gl_FragColor.rgb += slot*(vec3(3.4,.65,.07)*spark + vec3(1.25,.045,.004)*exp(-slit*245.));
      `}
      #include <tonemapping_fragment>
    `);
  };
  m.customProgramCacheKey=()=>elf?'forest-steel':'carmine-steel';
}

function trim(mesh: Source, elf: boolean) {
  const g = mesh.geometry, p = g.attributes.position;
  const keep: number[] = [];
  const pt = new V();
  const omit = new Uint8Array(p.count);
  for(let i=0;i<p.count;i++) {
    pt.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    const x=Math.abs(pt.x), y=pt.y;
    // Leave the mocap fingers in place. Trim across the wrist, perpendicular to the arm.
    if ((elf && y>1.524 && x<.128) || (x>.44 && x*.62-y*.76 > -.493)) omit[i]=1;
  }
  for(let i=0;i<(g.index?.count ?? p.count);i+=3){
    const a=g.index?.getX(i)??i,b=g.index?.getX(i+1)??i+1,c=g.index?.getX(i+2)??i+2;
    if(!(omit[a] && omit[b] && omit[c])) keep.push(a,b,c);
  }
  const geo=g.clone();
  geo.setIndex(keep);
  return geo;
}

/** binds a source skin to the live skeleton: each limb turned and stretched along its bone, its cross section
 *  kept at `width` (the artist's weights and the mocap bones both stay as they are) */
function bindSkeleton(mesh:Source, bones:Rig, P:(n:string)=>T.Vector3, width:number) {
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
      start.set(0,.95,0);
      dest.copy(P('Hips'));
      dest.z=P('Spine1').z;
      scale.y=(P('Neck').y-dest.y)/.6;
      if(name==='Head'||name==='Neck'){
        start.y=1.55;
        dest.copy(P('Neck'));
        scale.setScalar(.94);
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

function hoodMaterial() {
  const m = new T.MeshStandardMaterial({ map: hoodWeave(), side: T.DoubleSide, roughness: .96, normalMap: brocade });
  m.normalScale.setScalar(.64);
  m.userData.titanSurface = true;
  m.userData.illustrated = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, heroDye.jinwoo);
    sh.vertexShader = 'attribute float piping; varying float vPiping;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vPiping=piping;');
    sh.fragmentShader = 'varying float vPiping;\n' + DYE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      diffuseColor.rgb *= .95;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.09,.13),vPiping*.7);
      if(!gl_FrontFacing) diffuseColor.rgb*=.3;
      dyeGlow=.21*vPiping;
    `).replace('#include <tonemapping_fragment>',
      'gl_FragColor.rgb+=uDyeNeon*uDyeNeonAmt*dyeGlow;\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => 'hunter-hood';
  return m;
}

export function heroSkin(id: keyof typeof heroDye, bones: Rig, P: (n:string)=>T.Vector3) {
  if (!plateModel) return null;
  const group = new T.Group();
  group.userData.part = 'body-' + id;
  group.visible = false;
  plateModel.updateMatrixWorld(true);
  const bindings = new Map<T.Skeleton,T.Skeleton>();
  plateModel.traverse(node => {
    const mesh = node as Source;
    if (!mesh.isSkinnedMesh) return;
    const geometry = id === 'jinwoo' ? trimTitan(mesh) : trim(mesh, id === 'lumen');
    const material = mesh.material.clone();
    dye(material, id);
    const part = new T.SkinnedMesh(geometry,material);
    let skeleton = bindings.get(mesh.skeleton);
    if (!skeleton) bindings.set(mesh.skeleton, skeleton = bindSkeleton(mesh, bones, P, id === 'lumen' ? .84 : 1));
    part.bind(skeleton,new M());
    part.frustumCulled = false;
    part.name = id + '-' + node.name;
    group.add(part);
  });
  if (id === 'jinwoo') group.add(raisedHood(bones, hoodMaterial()));
  return { group };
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
      + surfaceGrain + TITAN_NOISE + sh.fragmentShader.replace('#include <map_fragment>', /* glsl */`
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
      normal = grainNormal(normal,-vViewPosition,grainUV,(texture2D(uGrain,grainUV).rg-.5)*.76);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + .24*(1.-pits) - .38*edge*scuff + .3*mail, .22, .95);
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
  part.bind(bindSkeleton(mesh, bones, P, dye.width ?? 1.1), new M());
  part.frustumCulled = false;
  part.castShadow = part.receiveShadow = true;
  part.name = 'titan-plate';
  const group = new T.Group();
  group.userData.part = 'titan-plate';
  group.add(part);
  return { group, material, pulse };
}

import * as T from 'three';
import { HangingCloth } from './cloth';
import { blueSteel } from './shiden-steel';
import { taperTube } from './beast-art';
import { tatteredCloth } from './companion-art';
import type { FRAME } from './skeleton-art';

type Point = [number, number, number];
// Horizontal cross section, height, half-width, half-depth, drop at the keel,
// forward offset and lateral offset. A repeated narrow section forms the bevel.
type Section = [number, number, number, number?, number?, number?];
const dark = 0x202033, steel = 0x8d94a6, silver = 0xdce1ef, gunmetal = 0x575970;
const leather = 0x312940, ice = 0x00ffff, bloom = 0x00dfff;
const { sin, cos, PI } = Math;

export function finishGuard(material: T.MeshStandardMaterial, tone: 'cyan' | 'violet' | 'crimson' = 'cyan') {
  const rim = tone === 'crimson' ? 'vec3(.83,.006,.053)' : tone === 'violet' ? 'vec3(.46,.056,.91)' : 'vec3(0.,.26,.49)';
  const seam = tone === 'crimson' ? 'mix(vec3(.63,0.,.035),vec3(1.75,.06,.14),core)'
    : tone === 'violet' ? 'mix(vec3(.31,.025,.63),vec3(.9,.34,1.65),core)' : 'mix(vec3(.0,.22,.54),vec3(.08,1.,1.55),core)';
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <tonemapping_fragment>', `
      vec3 N = normalize(normal);
      vec3 V = normalize(vViewPosition);
      float edge = pow(1.-clamp(dot(N,V),0.,1.),3.5);
      vec3 R = reflect(-V,N);
      float windowLight = smoothstep(.46,.82,dot(R,normalize(vec3(-.68,.64,.31))));
      float strip = smoothstep(.86,.98,abs(dot(R,normalize(vec3(.76,.35,.55)))));
      float polished = smoothstep(.035,.65,vColor.r);
      float etched = dot(diffuseColor.rgb, vec3(.2,.6,.2));
      vec3 steelBlue = vec3(.47,.57,.82);
      vec3 light = steelBlue * (.15*windowLight + .062*strip) * (.35 + 3.*etched);
      vec3 ink = vec3(.004,.006,.015) + steelBlue*(.008 + .19*etched);
      gl_FragColor.rgb = ink + min(gl_FragColor.rgb*.47,vec3(.22,.27,.34)) + polished*light
        + ${rim}*edge*(.32+.68*polished);
      #include <tonemapping_fragment>
      if(vColor.g>.70 && vColor.r<.01) {
        float core = smoothstep(.75,.99,vColor.g);
        gl_FragColor.rgb = ${seam};
      }
    `);
  };
  material.customProgramCacheKey = () => 'guard-steel|' + tone;
}

// Merge all the articulated plate's rivets, bevels and seams at authoring time.
// Duplicating the UV seam along the back leaves a hard central ridge on the visor.
class Plate {
  private positions: number[] = [];
  private uv: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  add(g: T.BufferGeometry, tint: number) {
    const first = this.positions.length / 3, c = new T.Color(tint);
    const { position, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.uv.push(uv.getX(i), uv.getY(i));
      this.colors.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < (g.index?.count ?? position.count); i++) this.indices.push(first + (g.index?.getX(i) ?? i));
    g.dispose();
  }
  shell(tint: number, rings: Section[], facets = 12, ridge = 0) {
    const g = new T.PlaneGeometry(1,1,facets,rings.length-1);
    const { position, uv } = g.attributes;
    rings.forEach(([y,w,d,drop=0,z=0,x=0],j) => {
      for (let i=0; i<=facets; i++) {
        const a = 2*PI*(i/facets-.5), front = Math.max(0,cos(a));
        const keel = front ** 5;
        const k = j*(facets+1)+i;
        position.setXYZ(k, x + w*sin(a), y - drop*keel, z + d*(cos(a)+ridge*keel));
        uv.setXY(k, i/facets*2-.5, 1-j/(rings.length-1));
      }
    });
    this.add(g,tint);
  }
  line(tint: number, pts: Point[], r: number, tip = r) {
    this.add(taperTube(pts,r,tip,6,Math.max(4,pts.length*2)),tint);
  }
  stud(x: number,y: number,z: number,r = .009) {
    this.add(new T.SphereGeometry(r,6,4).translate(x,y,z),silver);
  }
  mount(parent: T.Group, material: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors,3));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    parent.add(new T.Mesh(g,material));
  }
}
function joint(parent: T.Group, x=0, y=0, z=0) {
  const part = new T.Group();
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}

function sallet(slotted: boolean) {
  const h = new Plate();
  h.shell(dark,[[.16,.03,.04],[.09,.089,.101],[.014,.086,.097,.015],[-.055,.047,.059,.02]]);
  // Hollow V under the brow, separated from the bevor by an unlit recess.
  h.shell(gunmetal,[[.047,.089,.104,.038],[.036,.092,.111,.038],[-.027,.076,.097,.026],[-.061,.048,.06,.016]],12,.12);
  h.shell(steel,[[.198,.006,.023,0,-.014],[.18,.043,.064,0,-.016],[.127,.088,.099,0,-.01],
    [.084,.097,.113,.017],[.073,.098,.114,.039],[.066,.094,.113,.04],[.066,.082,.097,.04]],12,.12);
  h.line(silver,[[0,.078,-.113],[0,.165,-.096],[0,.207,-.026],[0,.193,.044],[0,.149,.098],[0,.032,.131]],.008,.004);
  for (const s of [-1,1]) {
    // Recess, reflected light and luminous slit follow the whole V to the temples.
    const slit: Point[] = [[0,.017,.135],[s*.029,.027,.126],[s*.057,.044,.102],[s*.08,.06,.073],[s*.093,.067,.039]];
    h.line(dark,slit,.016,.008);
    h.line(bloom,slit.map(([x,y,z]) => [x*1.045,y,z+.007]),.012,.006);
    h.line(ice,slit.map(([x,y,z]) => [x*1.084,y,z+.013]),.0075,.003);
    h.line(gunmetal,[[s*.085,.105,-.03],[s*.097,.055,.009],[s*.079,-.026,.038],[s*.021,-.072,.075]],.015,.006);
    h.stud(s*.098,.075,.006,.006);
    if (slotted) for (const x of [.022,.045]) {
      const z = x>.03 ? .105 : .119;
      h.line(dark,[[s*x,.018,z],[s*x*.98,-.012,z-.006],[s*x*.79,-.043,z-.018]],.004,.002);
    }
  }
  return h;
}

function breastplate() {
  const p = new Plate();
  // Flexible collar continues under the bevor even as the head turns.
  p.shell(dark,[[.578,.063,.064,0,.014],[.492,.073,.08,0,.009],[.43,.083,.087]]);
  for (const h of [.522,.499]) {
    p.shell(steel,[[h,.073,.076,0,.009],[h-.019,.081,.087,.013,.008],
      [h-.023,.075,.082,.014,.008]],12,.08);
  }
  p.shell(dark,[[.499,.083,.084],[.365,.206,.133],[.186,.14,.094],[-.076,.133,.108]]);
  for (let i=0; i<3; i++) {
    const y = .075+i*.062, w=.14+i*.013;
    p.shell(i===0?gunmetal:steel,[[y+.04,w,.11],[y,w+.008,.119,.046],[y-.009,w,.112,.046]],12,.08);
  }
  p.shell(steel,[[.434,.118,.084],[.402,.19,.127],[.333,.226,.152,.015],
    [.25,.204,.143,.039],[.195,.158,.127,.081],[.185,.156,.125,.081],[.188,.147,.113,.079]],12,.13);
  p.shell(steel,[[.457,.107,.106],[.441,.165,.122,.014],[.404,.205,.134,.046],[.392,.194,.134,.052]],12,.11);
  p.shell(gunmetal,[[.485,.092,.093],[.448,.118,.115,.016],[.431,.136,.137,.085],[.421,.129,.134,.085]],12,.14);
  p.shell(silver,[[.482,.093,.093],[.472,.096,.097,.006]]);
  for (const s of [-1,1]) {
    p.line(gunmetal,[[s*.196,.375,.076],[s*.165,.305,.111],[s*.17,.244,.081],[s*.146,.184,.059]],.009,.004);
    p.line(silver,[[s*.145,.183,.059],[s*.078,.176,.115],[0,.108,.143]],.003,.001);
    p.stud(s*.175,.287,.099);
  }
  return p;
}

function pauldron(s: number, heavy: boolean) {
  const p = new Plate(), w = heavy ? .144 : .13;
  for (let i=1;i>=0;i--) {
    const y=-.026-.045*i;
    p.shell(gunmetal,[[y+.047,w-.021,.114,0,0,s*.034],[y,w,.133,.017,0,s*.046],
      [y-.008,w-.006,.124,.017,0,s*.046]],12);
  }
  p.shell(steel,[[.118,.018,.048,0,0,-s*.019],[.103,.074,.103,0,0,-s*.006],
    [.076,w-.016,.129,0,0,s*.015],[.012,w,.144,.018,0,s*.038],
    [-.037,w+.004,.147,.012,0,s*.052],[-.046,w,.142,.012,0,s*.05],[-.052,w-.009,.131,.012,0,s*.045]]);
  p.shell(silver,[[-.029,w+.004,.148,.013,0,s*.05],[-.039,w+.005,.148,.013,0,s*.052]]);
  for(const f of [-1,1]) {
    p.line(gunmetal,[[-s*.059,.09,0],[-s*.066,.067,f*.097],[-s*.031,.008,f*.135],[s*.011,-.042,f*.144]],.012,.006);
    p.stud(s*.018,-.036,f*.144);
  }
  return p;
}

function weapon(lance: boolean) {
  const p = new Plate();
  p.line(leather, [[0,0,lance?-.91:-.215],[0,0,lance?.98:.14]], .019);
  for(const z of (lance?[-.91,-.7,-.65,.49,.54,.87,.92]:[-.202,-.18,.09,.12]))
    p.line(silver,[[0,0,z],[0,0,z+.019]],.022);
  const guard = lance ? .92 : .124;
  for(const s of [-1,1]) {
    p.line(steel,[[0,0,guard],[0,s*.083,guard+.022],[0,s*.159,guard+.008],[0,s*.23,guard+.047]],.032,.001);
    p.line(silver,[[.014,0,guard],[.019,s*.094,guard+.026],[0,s*.23,guard+.047]],.008,.001);
  }
  const g = new T.PlaneGeometry(1,1,4,4);
  for(let i=0;i<=4;i++) for(let j=0;j<=4;j++) {
    const size = (lance?[.037,.083,.091,.045,.001]:[.046,.061,.043,.028,.001])[i];
    g.attributes.position.setXYZ(i*5+j,[0,.28,0,-.28,0][j]*size,[1,0,-1,0,1][j]*size,
      guard + (lance?[0,.095,.174,.275,.494]:[0,.097,.22,.91,1.156])[i]);
  }
  p.add(g,silver);
  p.line(ice,[[0,0,guard+.05],[0,.004,guard+.09],[0,0,guard+.136]],.015,.001);
  return p;
}

export function sculptGuard(root: T.Group, frame: typeof FRAME, twin: boolean, battalion: boolean) {
  const material = blueSteel(0xffffff,false);
  material.vertexColors = true;
  material.emissive.setHex(0);
  const hips = joint(root,0,frame.hipsY), torso = joint(hips,0,.046);
  const head = joint(torso,0,.546,.017), jaw = joint(head);
  sallet(twin).mount(head,material);
  breastplate().mount(torso,material);
  const belt = new Plate();
  belt.shell(gunmetal,[[.086,.133,.097],[.008,.166,.124],[-.093,.172,.118]]);
  belt.shell(leather,[[.049,.156,.119],[.01,.162,.127,.038],[-.002,.165,.134,.043]]);
  belt.add(new T.OctahedronGeometry().scale(.049,.073,.029).translate(0,-.019,.14),steel);
  belt.mount(hips,material);
  const skirt = joint(hips,0,-.015,-.127), tabard = joint(hips,0,-.024,.137);
  const flag = joint(torso,0,.391,-.135);
  for(const [node,w,h] of [[skirt,.37,.68],[tabard,.107,.46]] as const) {
    const p = new Plate(), g = tatteredCloth(w,h,0,twin?12:31,.29);
    const pos = g.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), v=-pos.getY(i)/h;
      pos.setXYZ(i,x*(1+.77*v),pos.getY(i),pos.getZ(i)+.023*sin(52*x+v)+(node===tabard?.105:-.185)*v);
    }
    p.add(g,dark);
    p.mount(node,material);
  }

  function armRig(s: number) {
    const arm = joint(torso,s*.212,.382), shoulder = joint(torso,s*.211,.382);
    shoulder.scale.set(.74,.79,.84);
    const elbow = joint(arm,0,-.264), wrist = joint(elbow,0,-.263);
    pauldron(s,battalion).mount(shoulder,material);
    const armlet = new Plate(), cuff = new Plate(), glove = new Plate();
    armlet.shell(dark,[[.04,.055,.059],[-.12,.074,.072],[-.263,.055,.054]]);
    for(let i=0;i<3;i++) {
      const y=-.072-.053*i, w=.082-.006*i;
      armlet.shell(gunmetal,[[y,w,.076],[y-.055,w-.004,.07,.021],[y-.068,w-.009,.065,.021]]);
    }
    armlet.mount(arm,material);
    cuff.shell(dark,[[.041,.053,.052],[-.26,.043,.042]]);
    cuff.shell(steel,[[.004,.065,.063],[-.055,.077,.076,.03],[-.161,.057,.057,.019],[-.23,.043,.046],[-.241,.04,.044]],10,.07);
    cuff.shell(silver,[[-.044,.078,.078,.03],[-.055,.078,.078,.03]]);
    cuff.mount(elbow,material);
    glove.shell(gunmetal,[[.033,.039,.041],[-.027,.048,.058],[-.065,.043,.054],[-.078,.028,.045]]);
    for(let i=0;i<4;i++) {
      const z=(i-1.5)*.025;
      glove.line(steel,[[s*.032,-.04,z],[s*.029,-.082,z],[-s*.009,-.096,z],[-s*.026,-.062,z]],.014,.009);
    }
    glove.line(gunmetal,[[-s*.021,-.02,.034],[-s*.043,-.048,.031],[-s*.016,-.074,.009]],.017,.012);
    glove.mount(wrist,material);
    return {arm,shoulder,elbow,wrist};
  }
  function legRig(s: number) {
    const hip=joint(hips,s*frame.thighX,-frame.thighDrop), knee=joint(hip,0,-frame.thigh), foot=joint(knee,0,-frame.shin);
    const thigh=new Plate(), boot=new Plate(), shoe=new Plate();
    thigh.shell(dark,[[.064,.084,.09],[-.184,.088,.095],[-.442,.062,.057]]);
    for(let i=3;i>=0;i--) {
      const y=-.091*i, w=.103-.009*i;
      thigh.shell(i===0?steel:gunmetal,[[y+.04,w,.102-.01*i],[y-.062,w+.006,.119-.01*i,.05],
        [y-.073,w,.109-.01*i,.049]],10,.08);
    }
    thigh.mount(hip,material);
    boot.shell(dark,[[.046,.068,.074],[-.164,.073,.075],[-.468,.048,.047]]);
    boot.shell(steel,[[-.048,.079,.08],[-.149,.083,.087,.016,-.009],[-.348,.053,.061],[-.424,.059,.068,.018]],10,.17);
    boot.shell(gunmetal,[[.061,.041,.064,-.048,.021],[.006,.084,.096,0,.019],[-.054,.073,.08,.043,.021],[-.069,.062,.072,.04,.021]],10,.14);
    boot.mount(knee,material);
    shoe.shell(gunmetal,[[.067,.052,.06],[-.063,.069,.116,0,.04],[-.108,.071,.15,0,.071],[-.135,.068,.148,0,.071]]);
    for(let i=0;i<3;i++) {
      const y=-.044-.021*i;
      shoe.shell(steel,[[y,.062,.082,0,.054+.027*i],[y-.02,.07,.089,.008,.062+.027*i]]);
    }
    shoe.mount(foot,material);
    return {hip,knee,foot};
  }
  const right=armRig(-1), left=armRig(1), blade=joint(right.wrist,0,-.06);
  blade.name=battalion?'Lanza de la vanguardia':'Espada de la guardia';
  if (battalion) blade.rotation.z = 1.25;
  weapon(battalion).mount(blade,material);
  return { hips, torso, head, jaw, skirt, tabard, flag, right, left, blade, material, legR:legRig(-1), legL:legRig(1) };
}

// Shiden's cloth solver on a smaller grid for the sixteen simultaneous capes.
// Only this sheet is per soldier. Plates and engraved textures stay shared.
export function guardMantle(flag: T.Group, material: T.Material, member: number) {
  const cols=11, rows=8;
  const cloth = new HangingCloth({
    cols, rows, closed:false, material, gravity:6, drape:19, drapeMoving:7,
    drag:3.6, flutter:3.2, ceiling:true, behind:.056,
    rest(i,j,p) {
      const u=i/(cols-1)*2-1, v=j/rows;
      return p.set(u*(.143+.13*v), -v*(.96+.072*cos(member*3))-.028*u*u,
        -.041-.36*v+.027*cos(11*u+v*3));
    }
  });
  const geo = cloth.mesh.geometry;
  const color = new T.Float32BufferAttribute(new Float32Array(cols*(rows+1)*3),3);
  for(let i=0;i<color.count;i++) color.setXYZ(i,.011,.016,.046);
  geo.setAttribute('color',color);
  flag.add(cloth.mesh);
  return cloth;
}

// One skin for the whole exoskeleton. Plates bind rigidly to the nearest
// pivot so the seams can slide over the softer tissue as the tail folds.
import * as T from 'three';

export type P = [number,number,number];
export type Atlas = [number,number,number,number]; // centre x, half-width, v0, v1 on a 341 x 512 proof
type Pivot = { name:string; parent:number; at:T.Vector3 };
export type Row = [number,number,number,number,number?]; // centre, lateral and dorsal radii
const V = T.Vector3;
const xyz = (p:P|Row) => new V(p[0],p[1],p[2]);
const sides = [-1,1];

export class Shell {
  private young:boolean;
  constructor(young:boolean) { this.young=young; }
  pivots:Pivot[]=[];
  pos:number[]=[]; indices:number[]=[]; uv:number[]=[]; mask:number[]=[]; bones:number[]=[];

  joint(name:string, parent:number, p:P) {
    return this.pivots.push({name,parent,at:xyz(p)})-1;
  }

  // Parallel transport the cross section along a spline. The dorsal half
  // carries the painted relief, the underside repeats it in reverse.
  curve(bone:number, paint:Atlas, rows:Row[], light=0, ridges=0, n=12, rings=(rows.length-1)*3) {
    // Small arachnids travel in packs. Keep the same silhouette, UVs and
    // articulation, with fewer cross sections on their small plates.
    if(this.young){
      n=Math.max(6,Math.round(n*.59));
      rings=Math.max(rows.length-1,Math.ceil(rings*.49));
    }
    const path=new T.CatmullRomCurve3(rows.map(xyz));
    const [u,w,from,to]=paint;
    const axis=new V(1,0,0), up=new V(), dir=new V(), c=new V(), p=new V();
    for(let i=0;i<=rings;i++){
      const t=i/rings, f=t*(rows.length-1), j=Math.min(Math.floor(f),rows.length-2);
      const a=rows[j], b=rows[j+1];
      path.getPoint(t,c);path.getTangent(t,dir);
      if(!i && Math.abs(dir.x)>.86) axis.set(0,0,1);
      axis.addScaledVector(dir,-axis.dot(dir)).normalize();
      up.crossVectors(dir,axis);
      const rx=T.MathUtils.lerp(a[3],b[3],f-j), ry=T.MathUtils.lerp(a[4]??a[3],b[4]??b[3],f-j);
      for(let k=0;k<n;k++){
        const theta=k*2*Math.PI/n, x=Math.cos(theta),y=Math.sin(theta);
        const relief=1+ridges*(.057*Math.cos(6*theta)+.027*Math.sin(12*theta+6*t)+.03*Math.cos(t*31));
        p.copy(c).addScaledVector(axis,x*rx*relief).addScaledVector(up,y*ry*relief);
        this.pos.push(p.x,p.y,p.z);
        this.uv.push((u+x*w)/341,1-T.MathUtils.lerp(from,to,t)/512);
        this.mask.push(light,.7+.3*y,t);
        this.bones.push(bone,0,0,0);
        if(!i) continue;
        const q=this.pos.length/3-1, r=k===n-1?q-k:q+1;
        this.indices.push(q-n,r-n,q,q,r-n,r);
      }
    }
  }
  bake() {
    const geometry=new T.BufferGeometry();
    geometry.setIndex(this.indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geometry.setAttribute('plating',new T.Float32BufferAttribute(this.mask,3));
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.bones,4));
    const weights=new Float32Array(this.bones.length);
    for(let i=0;i<weights.length;i+=4) weights[i]=1;
    geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    geometry.computeVertexNormals();
    const pivots=this.pivots;
    return function instantiate(material:T.Material) {
      const mesh=new T.SkinnedMesh(geometry,material), bones:T.Bone[]=[], rig:Record<string,T.Bone>={};
      for(const {name,parent,at} of pivots) {
        const b=rig[name]=new T.Bone();
        b.name=name; b.position.copy(at);
        if(parent>=0) b.position.sub(pivots[parent].at);
        (parent<0?mesh:bones[parent]).add(b);
        bones.push(b);
      }
      mesh.bind(new T.Skeleton(bones));
      mesh.boundingSphere=new T.Sphere(new V(0,1,0),2.85);
      return {mesh,rig};
    };
  }
}

// Sample actual enamel, filigree, bone, rib cage and spine from the same
// painted sheets as the humanoid lords. No flat cards or camera-facing UVs.
export function scorpionSculpt(twin:boolean, young=false) {
  const m=new Shell(young);
  const breast:Atlas=[170.5,39,156,94], ridge:Atlas=[170.5,28,173,209];
  const enamel:Atlas=[101,13,331,390], ivory:Atlas=[98,11,397,450];
  const pauldron:Atlas=[101,22,119,91], tissue:Atlas=[170.5,19,135,157];
  const fire:Atlas=[170.5,12,112,138];
  const core=m.joint('heart',-1,[0,.57,0]);
  const size=(twin?.86:1)*(young?.93:1);
  function barb(bone:number,p:P,q:P,r:P,width:number,light=0) {
    m.curve(bone,ivory,[[...p,width],[...q,width*.61],[...r,.001]],light,.75,9,7);
  }
  function link(bone:number,start:P,end:P,width:number,atlas:Atlas,scale=1) {
    const a=xyz(start), b=xyz(end);
    const row=(f:number,w:number):Row=>{
      const p=a.clone().lerp(b,f);
      return [p.x,p.y,p.z,w*width,w*width*scale];
    };
    m.curve(bone,atlas,[row(-.065,.05),row(.04,.74),row(.29,1.04),row(.57,.84),row(.81,1.1),row(.94,1),row(1.05,.1)],0,1,16,14);
    m.curve(bone,ivory,[row(.685,.86),row(.741,1.067),row(.767,1.089),row(.791,.974)],0,.75,14,4);
    m.curve(bone,fire,[row(.91,.42),row(.99,.76),row(1.04,.66),row(1.09,.01)],.36,0,12,6);
  }
  // Abdominal plates overlap on the midline. Each lateral ridge ends in
  // a swept hook. The queen has a much narrower rib cage and high crown.
  m.curve(core,tissue,[[0,.51,-1.11,.05],[0,.53,-.84,.31,.28],[0,.56,-.29,.44,.33],
    [0,.55,.33,.43,.29],[0,.5,.76,.23,.19],[0,.48,.86,.01]],0,0,22);
  for(let i=0;i<6;i++){
    const z=-.08-i*.171, y=.625-i*.012, w=(.575-.017*i-.006*i*i)*size;
    m.curve(core,breast,[[0,y,z-.27,.09,.12],[0,y,z-.18,w*.96,w*.55],
      [0,y,z-.13,w,w*.62],[0,y,z-.06,w*.976,w*.63],[0,y,z+.05,w*.86,w*.51],[0,y,z+.088,w*.47,w*.33]],0,.63,28,14);
    m.curve(core,fire,[[0,y,z-.205,w*.8,w*.45],[0,y,z-.169,w*.974,w*.57],[0,y,z-.125,w*.92,w*.51]],.64,0,22,5);
    barb(core,[0,y+w*.55,z-.06],[0,y+w*.69,z-.16],[0,y+w*.8,z-.265],w*.116);
    for(const s of sides) barb(core,[s*w*.82,y+.045,z-.07],[s*w*1.01,y+.14,z-.18],
      [s*(w+.085),y+(twin?.34:.185),z-.32],w*.145);
  }
  m.curve(core,breast,[[0,.58,-.26,.1],[0,.62,-.09,.52*size,.34],
    [0,.65,.17,.62*size,.38],[0,.62,.44,.52*size,.33],[0,.56,.68,.39,.25],
    [0,.52,.82,.25,.16],[0,.46,.88,.04]],0,.74,36,24);
  // A crested face with recessed eye slits, paired jaws and basal tusks.
  m.curve(core,[170,15,26,67],[[0,.965,.01,.03,.035],[0,.965,.19,.18,.075],
    [0,.886,.46,.209,.11],[0,.796,.65,.145,.083],[0,.661,.83,.045,.086],[0,.59,.9,.008]],0,.55,22);
  for(const s of sides){
    const jaw=m.joint('jaw'+s,core,[s*.143,.491,.7]);
    m.curve(jaw,enamel,[[s*.13,.53,.63,.079],[s*.176,.49,.776,.117],
      [s*.16,.404,.884,.092],[s*.07,.373,.967,.04],[s*.018,.411,.982,.001]],0,.72);
    barb(jaw,[s*.205,.46,.8],[s*.29,.436,.934],[s*.246,.53,1.063],.056);
    for(let i=0;i<3;i++){
      const x=.13+.086*i,z=.81-.063*i,y=.653+.025*i;
      m.curve(core,ridge,[[s*(x-.07),y-.01,z-.04,.026],[s*x,y,z,.084,.067],
        [s*(x+.095),y+.089,z-.095,.052],[s*(x+.18),y+.165,z-.24,.003]],0,.8);
      m.curve(core,fire,[[s*(x-.05),y-.006,z+.039,.002],[s*x,y+.029,z+.072,.043,.031],
        [s*(x+.06),y+.052,z+.034,.001]],3.65,0,12,8);
    }
    for(let i=0;i<3;i++){
      const x=s*(.32+i*.064)*size,z=.47-i*.214;
      m.curve(core,pauldron,[[x,.69,z+.13,.042],[x,.801,z,.166,.132],
        [x*1.13,.886,z-.136,.157,.112],[x*1.29,.91,z-.31,.013]],0,1,18);
      barb(core,[x*1.04,.858,z],[x*1.29,1.03,z-.195],
        [x*(twin?1.36:1.69),1.08+(twin?.33:.085)-i*.047,z-.434],.097);
    }

    // Four walking legs per side, in staggered fans. Each has its own
    // coxa, knee and hooked tarsus, distinct from the two grasping arms.
    for(let i=0;i<4;i++){
      const code=s+':'+i, spread=.47-i*.339;
      const hip:P=[s*.33,.505,.207-i*.245], knee:P=[s*(1.09-.048*Math.abs(i-1.5)),.77+.105*Math.sin(i),hip[2]+spread],
        ankle:P=[s*(1.45-.09*Math.abs(i-1.5)),.205,knee[2]+spread*.65], foot:P=[ankle[0]+s*.119,.006,ankle[2]+spread*.24];
      const femur=m.joint('hip'+code,core,hip), tibia=m.joint('knee'+code,femur,knee);
      link(femur,hip,knee,.111*size,enamel,1.15);
      barb(femur,[knee[0]*.86,knee[1]-.02,knee[2]],[knee[0],knee[1]+.137,knee[2]],[knee[0]*1.129,knee[1]+.217,knee[2]-.126],.091);
      link(tibia,knee,ankle,.089*size,pauldron);
      barb(tibia,ankle,[foot[0],.095,foot[2]],foot,.072);
      barb(tibia,[ankle[0]-s*.051,.326,ankle[2]],[ankle[0]+s*.108,.264,ankle[2]],[ankle[0]+s*.189,.158,ankle[2]-.048],.044);
    }

    // Two-part chela with a hinge on the inner finger. The heavy caste
    // has a broad crushing palm and the pale caste long hooked scissors.
    const arm=m.joint('arm'+s,core,[s*.325,.54,.35]);
    const hand=m.joint('palm'+s,arm,[s*.964,.477,.94]);
    const finger=m.joint('finger'+s,hand,[s*.85,.46,1.28]);
    link(arm,[s*.325,.54,.35],[s*.967,.482,.974],.178*size,ridge);
    const w=twin?.199:.346, h=twin?.153:.294;
    m.curve(hand,breast,[[s*.915,.48,.779,.078],[s*.988,.48,.923,w*.72,h*.83],
      [s*1.051,.503,1.096,w,h],[s*1.024,.497,1.265,w*.966,h*.91],
      [s*.96,.46,1.43,w*.72,h*.7],[s*.921,.45,1.489,.066,.04]],0,.8,26,21);
    for(let i=0;i<3;i++){
      const x=s*(1.035+w*.67),z=1.02+.136*i;
      barb(hand,[x,.524,z],[x+s*.13,.623,z-.09],[x+s*.249,.664,z-.266],.081);
    }
    m.curve(hand,ridge,[[s*.999,.497,1.176,.146],[s*1.104,.5,1.378,.156,.13],
      [s*1.128,.502,1.628,.1,.081],[s*1.029,.52,1.839,.058,.038],
      [s*.833,.572,twin?2.13:1.978,.001]],0,.89,18,18);
    m.curve(finger,enamel,[[s*.882,.467,1.194,.105],[s*.788,.459,1.361,.122],
      [s*.695,.436,1.556,.072],[s*.713,.461,1.747,.048],[s*.805,.51,twin?2:1.885,.001]],0,.91,16);
    // Raised bands hug the joint and split at the base of the digits.
    for(const d of sides){
      m.curve(hand,pauldron,[[s*(1.02+d*w*.34),.54,.88,.018],
        [s*(1.05+d*w*.61),.491+h*.77,1.064,.043],[s*(1.02+d*w*.64),.497+h*.72,1.216,.033],
        [s*(.986+d*w*.37),.47+h*.6,1.417,.006]],0,.8);
    }
    for(let i=0;i<4;i++){
      const z=1.42+i*.085;
      barb(hand,[s*1.053,.484,z],[s*.98,.484,z+.034],[s*(.892-.014*i),.484,z+.083],.043);
      barb(finger,[s*.761,.47,z],[s*.799,.47,z+.02],[s*.874,.47,z+.047],.032);
    }
    m.curve(hand,fire,[[s*.931,.515,1.398,.038],[s*1.005,.514,1.542,.028],
      [s*.964,.513,1.694,.024],[s*.864,.553,1.845,.003]],1.36);
  }

  // Tail segments turn over the back, ending in a hooked venom sac.
  for(const s of twin?sides:[0]){
    const nodes:P[]=[[s*.12,.531,-.864],[s*.32,.624,-1.302],[s*.546,.995,-1.488],
      [s*.755,1.58,-1.375],[s*.828,2.01,-1.032],[s*.736,2.21,-.548],
      [s*.556,2.126,-.052],[s*.418,1.946,.308]];
    let parent=core;
    for(let i=0;i<nodes.length-1;i++){
      const a=nodes[i],b=nodes[i+1], w=(.186-i*.008)*(twin?.684:1);
      parent=m.joint('tail'+s+':'+i,parent,a);
      link(parent,a,b,w,i%2?pauldron:ridge,1.04);
      const t=(i-1.7)*.427, y=Math.sin(t),z=-Math.cos(t);
      barb(parent,[b[0],b[1]+w*y*.68,b[2]+w*z*.68],[b[0],b[1]+w*y*1.32,b[2]+w*z*1.32],
        [b[0]+s*.082,b[1]+w*y*2.11-.045,b[2]+w*z*2.11-.105],w*.5);
    }
    const tip=m.joint('sting'+s,parent,nodes[7]),x=s*.376,w=twin?.153:.218;
    m.curve(tip,breast,[[s*.47,2.018,.169,.061],[x,1.965,.31,w*.88],[x,1.918,.505,w],
      [x*.89,1.805,.651,w*.682],[x*.86,1.712,.71,.051]],0,.84,22);
    m.curve(tip,fire,[[x,1.908,.463,w*.76],[x*.94,1.842,.596,w*.79],
      [x*.87,1.749,.707,w*.47],[x*.84,1.644,.733,.026]],.64,.52,16);
    m.curve(tip,ivory,[[x*.9,1.775,.654,w*.61],[x*.824,1.658,.766,w*.4],
      [x*.74,1.492,.864,.05],[x*.625,1.312,.837,.027],[x*.58,1.239,.722,.001]],0,.68,16);
    for(const d of sides) {
      m.curve(tip,pauldron,[[x+d*w*.44,1.885,.318,.043],[x+d*w*.91,1.891,.489,.047],
        [x*.87+d*w*.65,1.799,.665,.038],[x*.84+d*w*.34,1.69,.759,.007]],0,.82);
      barb(tip,[x+d*w*.65,1.963,.431],[x+d*w*1.17,2.035,.345],[x+d*w*1.3,2.088,.18],.059);
    }
  }
  return m.bake();
}

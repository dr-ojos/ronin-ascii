// Iron's plate is turned on elliptical mandrels. The shield, axe and visor
// are bevelled from their own outlines, with an inset moving layer of light.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { panel, distress, paintMap } from './jin-engraving';
import { blueSteel } from './shiden-steel';
import { NOISE_GLSL } from './vfx-art';

export function socket(parent: T.Object3D, x=0, y=0, z=0) {
  const g = new T.Group();
  g.position.set(x,y,z);
  parent.add(g);
  return g;
}
type Point = [number, number];
type Row = [number, number, number, number?];
type XYZ = [number, number, number];

let patina: T.CanvasTexture | undefined;
function wornMetal() {
  const c=panel(512,512);
  c.fillStyle='#ece5ce'; c.fillRect(0,0,512,512);
  distress(c,false);
  return paintMap(c,true);
}

export function forgeIron(cursed: boolean, neon?: number) {
  const clock = {value:0}, charge = {value:0};
  const black = blueSteel(cursed ? 0x271820 : 0x192036, false);
  const steel = blueSteel(cursed ? 0x593438 : 0x394165, false);
  const bevel = blueSteel(cursed ? 0xcf8454 : 0x7596bd, true);
  const hue = new T.Color(neon);
  const plateGlow = neon ? hue.clone().multiplyScalar(.019).getHex() : cursed ? 0x2c0603 : 0x040d28;
  const edgeGlow = neon ? hue.clone().multiplyScalar(.14).getHex() : cursed ? 0x6b1604 : 0x0b2455;
  black.emissive.setHex(plateGlow);
  steel.emissive.setHex(plateGlow);
  bevel.emissive.setHex(edgeGlow);
  const worn=patina ??= wornMetal();
  const rimMetal = new T.MeshStandardMaterial({map:worn, bumpMap:worn, bumpScale:.003,
    color:cursed ? 0xb77852 : 0x8594a7, roughness:.51, metalness:.56});
  const rubbed = new T.MeshStandardMaterial({map:worn, color:cursed ? 0xffce8e : 0xe9e4d6,
    roughness:.32, metalness:.53, emissive:cursed ? 0x451403 : 0x162033});
  const joint = new T.MeshStandardMaterial({color:0x060910, roughness:.75});
  const trim = new T.MeshBasicMaterial({color:cursed ? 0xff5b16 : 0x3cefff, toneMapped:false});
  const white = new T.MeshBasicMaterial({color:cursed ? 0xffe5a1 : 0xd2ffff, toneMapped:false});
  const deep = new T.MeshStandardMaterial({color:cursed ? 0x801706 : 0x10557c, emissive:cursed ? 0xbf1e03 : 0x00859e, metalness:.48});
  if (neon) {
    trim.color.copy(hue);
    white.color.copy(hue).lerp(new T.Color(0xffffff),.73);
    deep.color.copy(hue).multiplyScalar(.11);
    deep.emissive.copy(hue).multiplyScalar(.36);
    bevel.color.lerp(hue,.18);
  }
  const light = new T.ShaderMaterial({
    defines: neon ? { TEMPLE: 1 } : cursed ? { CURSED: 1 } : {}, uniforms:{clock,charge,hue:{value:hue}}, side:T.DoubleSide,
    vertexShader:`
      varying vec2 p;
      void main(){p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      ${NOISE_GLSL}
      varying vec2 p; uniform float clock,charge; uniform vec3 hue;
      void main(){
        vec2 q=vec2(p.x*8.,p.y*4.-clock*1.4);
        float n=vnoise(q+vec2(vnoise(q*1.6),0.));
        float streak=pow(max(0.,1.-abs(n-.52)*8.),3.);
        float f=.52*n+.24*vnoise(q*2.8)+.17*streak;
        #ifdef TEMPLE
        vec3 col=hue*(.32+1.1*f+.34*charge)+vec3(.46)*pow(max(0.,f+.18*charge),4.);
        #elif defined(CURSED)
        // Hot veins slide through the same inset on the axe, ribs and shield.
        vec3 col=mix(vec3(.68,.006,.001),vec3(1.,.27,.006),smoothstep(.09,.75,f));
        col+=vec3(.29,.23,.06)*pow(max(0.,f+charge*.38),3.);
        col+=vec3(.15,.34,.08)*streak;
        #else
        vec3 col=mix(vec3(.001,.26,.74),vec3(.002,1.,1.),f+.28);
        col+=vec3(.35,.22,.08)*pow(max(0.,f+charge*.38),3.);
        #endif
        gl_FragColor=vec4(col,1.);
      }`
  });
  const geos = new Set<T.BufferGeometry>();
  function mesh(parent:T.Object3D, geo:T.BufferGeometry, mat:T.Material, x=0,y=0,z=0) {
    geos.add(geo);
    const m = new T.Mesh(geo, mat);
    m.position.set(x,y,z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  // The fourth column shifts the centre fore/aft, e.g. the pointed toe.
  function shell(parent:T.Object3D, mat:T.Material, rows:Row[], sides=16) {
    const pos:number[]=[],uv:number[]=[],index:number[]=[];
    for(const [j,[y,rx,rz,z=0]] of rows.entries()) for(let i=0;i<=sides;i++) {
      const a = (i/sides-.5)*Math.PI*2;
      pos.push(rx*Math.sin(a),y,z+rz*Math.cos(a));
      uv.push(i/sides,j/(rows.length-1));
      const k=j*(sides+1)+i;
      if(j && i) index.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(index); geo.computeVertexNormals();
    return mesh(parent,geo,mat);
  }
  function plate(parent:T.Object3D, mat:T.Material, contour:Point[], z:number, depth=.01, lip=.004) {
    const outline=new T.Shape(contour.map(([x,y])=>new T.Vector2(x,y)));
    outline.closePath();
    const geo=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:lip>0,bevelThickness:lip,bevelSize:lip,bevelSegments:2});
    return mesh(parent,geo,mat,0,0,z);
  }
  function seam(parent:T.Object3D, mat:T.Material, path:XYZ[], radius=.004) {
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    return mesh(parent,new T.TubeGeometry(curve,path.length*3,radius,6,false),mat);
  }
  function horn(parent:T.Object3D, path:XYZ[], base:number, mat=black) {
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    const geo=new T.TubeGeometry(curve,20,base,10,false);
    const pos=geo.attributes.position;
    for(let j=0;j<=20;j++){
      const c=curve.getPointAt(j/20), t=j/20;
      const k=(1-t)**.76*(1+.06*Math.cos(28*t));
      for(let i=0;i<=10;i++){
        const b=j*11+i;
        pos.setXYZ(b,c.x+(pos.getX(b)-c.x)*k,c.y+(pos.getY(b)-c.y)*k,c.z+(pos.getZ(b)-c.z)*k);
      }
    }
    geo.computeVertexNormals();
    return mesh(parent,geo,mat);
  }
  function mirror(g:T.Object3D, side:number, x=0,y=0,z=0) {
    const part=socket(g,side*x,y,z);part.scale.x=side;return part;
  }
  function helmet(head:T.Group) {
    head.name='iron-helmet';
    shell(head,black,[[-.151,.062,.075],[-.079,.132,.129],[.046,.141,.14],[.118,.099,.104],[.16,.012,.041],[.161,0,0]]);
    // A single low brow casts a hard shadow over the V-shaped opening.
    // The paired cheek guards extend past the chin, separate from the vent.
    // The temple visors replace the face below the brow.
    const mask=socket(head,0,0,.136);
    mask.name='iron-mask';
    if (!neon) plate(mask,joint,[[0,.092],[.098,.049],[.087,-.067],[.059,-.151],[0,-.164],
      [-.059,-.151],[-.087,-.067],[-.098,.049]],-.016,.029,.004);
    for(const s of [-1,1]){
      const h=mirror(head,s);
      if (!neon) {
        horn(h,[[.078,.079,0],[.187,.102,-.024],[.256,.171,-.034],[.269,.23,-.024],[.26,.275,-.009],[.326,.359,.039]],.044);
        seam(h,steel,[[.111,.061,.039],[.19,.096,.014],[.26,.17,-.006],[.276,.229,-.004],[.268,.274,.005]],.004);
      }
      shell(socket(h,.104,.074,0),steel,[[-.033,.038,.042],[.011,.054,.059],[.04,.031,.037]],12);
      // Recessed temples and three overlapping flanges, turned away from the face.
      const side=socket(h,.072,0,.129);
      side.rotation.y=.58;
      plate(side,steel,[[0,.103],[.067,.062],[.112,.007],[.076,-.081],[.027,-.032]],-.041,.043,.006);
      plate(side,black,[[.02,.005],[.105,-.022],[.157,-.107],[.103,-.093],[.075,-.179],[.009,-.127]],-.027,.039,.005);
      plate(side,black,[[0,.015],[.047,-.009],[.091,-.101],[.046,-.081],[.013,-.168],[-.014,-.095]],.014,.013,.004);
      seam(side,bevel,[[.009,.012,.032],[.048,-.023,.033],[.081,-.088,.033]],.002);
      if (neon) continue;
      const cheek=mirror(mask,s);
      cheek.rotation.y=.16;
      // Two sloping planes meet along the central ridge of the black brow.
      const brow=socket(cheek,0,0,.051);
      brow.rotation.y=.14;
      plate(brow,steel,[[.002,.156],[.066,.103],[.073,.052],[.045,.101],[.004,.124]],-.009,.006,.002);
      seam(brow,steel,[[.004,.111,.003],[.026,.075,.003],[.009,.011,.003]],.0016);
      seam(cheek,bevel,[[.087,.027,.031],[.062,.008,.04],[.012,-.028,.045]],.0018);
      plate(cheek,black,[[.081,.052],[.106,.01],[.083,-.106],[.046,-.167],[.036,-.119],[.062,-.071],[.039,-.038]],.012,.012);
      plate(cheek,deep,[[.004,-.05],[.076,.003],[.058,-.063],[.028,-.095],[.005,-.081]],.029,.012,.002);
      plate(cheek,trim,[[0,-.043],[.041,-.022],[.072,.001],[.062,-.036],[.034,-.078],[0,-.09]],.043,.008,.001);
      plate(cheek,white,[[.011,-.046],[.064,-.01],[.048,-.037],[.018,-.056]],.054,.003,.0007);
      plate(cheek,deep,[[.009,-.056],[.036,-.051],[.019,-.072],[.004,-.087]],.053,.002,.0006);
      plate(cheek,steel,[[.042,-.081],[.065,-.07],[.054,-.126],[.031,-.159],[.011,-.137],[.028,-.116]],.023,.012,.003);
      plate(cheek,trim,[[.039,-.084],[.056,-.078],[.045,-.113],[.035,-.124]],.037,.006,.001);
    }
    if (neon) return;
    plate(mask,black,[[0,.165],[.079,.108],[.091,.026],[.064,.005],[0,-.041],[-.064,.005],[-.091,.026],[-.079,.108]],-.027,.058,.006);
    plate(mask,black,[[0,.163],[.029,.078],[0,-.037],[-.029,.078]],.035,.007,.002);
    // Short horizontal breathing slot. No bright edging across the jaw hinge.
    plate(mask,deep,[[0,-.058],[.043,-.08],[.033,-.129],[0,-.145],[-.033,-.129],[-.043,-.08]],.023,.017,.003);
    plate(mask,trim,[[-.041,-.075],[.041,-.075],[.032,-.094],[-.032,-.094]],.043,.008,.001);
    plate(mask,steel,[[-.037,-.094],[.037,-.094],[.031,-.122],[-.031,-.122]],.045,.006,.0015);
    for (let i=-2;i<=2;i++) {
      const x=i*.011;
      plate(mask,joint,[[x-.004,-.099],[x+.004,-.099],[x+.004,-.114],[x-.004,-.114]],.052,.002,.0004);
    }
    plate(mask,trim,[[-.029,-.121],[.029,-.121],[.021,-.132],[-.021,-.132]],.044,.006,.001);
  }
  function cuirass(chest:T.Group) {
    chest.name='iron-carapace';
    shell(chest,joint,[[-.036,.19,.144],[.25,.218,.149],[.5,.352,.187],[.627,.255,.138],[.71,.082,.095]]);
    shell(chest,black,[[.295,.219,.17],[.36,.31,.2],[.502,.371,.228],[.592,.3,.18],[.63,.112,.128],[.645,.102,.096]]);
    shell(chest,steel,[[.59,.134,.125],[.637,.159,.15],[.652,.149,.139],[.666,.093,.09]]);
    for(let i=0;i<3;i++) {
      const y=.045+i*.096;
      shell(chest,black,[[y,.19+.017*i,.151],[y+.014,.218+.022*i,.174],[y+.115,.235+.023*i,.184]]);
    }
    for(const s of [-1,1]){
      const half=mirror(chest,s);
      horn(half,[[.111,.52,-.1],[.197,.65,-.136],[.226,.798,-.13]],.074);
      plate(half,black,[[0,.51],[.124,.595],[.257,.571],[.32,.535],[.265,.411],[.118,.366],[0,.394]],.155,.054,.013);
      seam(half,bevel,[[.01,.509,.235],[.154,.57,.227],[.27,.538,.217]],.006);
      for(let i=0;i<3;i++){
        const rib=socket(half,0,.103+i*.109,.185+i*.022);
        const w=.174+.041*i;
        rib.rotation.y=.27;
        plate(rib,deep,[[0,-.019],[w*.81,.073],[w,.16],[w*.57,.142],[0,.075]],.014,.012);
        plate(rib,neon ? steel : light,[[0,0],[w*.78,.085],[w,.175],[w*.73,.157],[w*.58,.126],[0,.079]],.032,.009);
        seam(rib,trim,[[0,.011,.046],[w*.48,.064,.046],[w*.78,.095,.046]],.004);
      }
      const back=socket(half,0,.45,-.2);
      back.rotation.y=Math.PI-.38;
      plate(back,steel,[[0,-.11],[.22,-.03],[.285,.084],[.091,.143],[0,.1]],0,.029);
      seam(back,deep,[[.008,-.066,.037],[.123,.01,.037],[.236,.086,.037]],.007);
    }
    plate(chest,black,[[0,.548],[.084,.468],[0,.395],[-.084,.468]],.225,.022);
    plate(chest,deep,[[0,.494],[.017,.457],[0,.422],[-.017,.457]],.251,.005);
  }
  function pauldron(arm:T.Group){
    for(let j=0;j<3;j++){
      const y=-.185+.078*j, w=.146+.014*j;
      shell(arm,j===2?steel:black,[[y,w,.151],[y+.02,w+.013,.16],[y+.115,w-.027,.13],[y+.16,.042,.054]]);
      seam(arm,j===2?deep:bevel,[[-w,y+.007,.031],[-.065,y-.022,.14],[0,y-.038,.165],[.093,y,.124],[w,y+.013,.01]],.005);
    }
    horn(arm,[[.027,.054,.015],[.071,.14,.014],[.083,.272,.014]],.082);
    horn(arm,[[.106,.011,-.035],[.182,.108,-.065],[.266,.196,-.12]],.065,steel);
    plate(arm,black,[[-.108,.032],[-.044,.156],[.029,.214],[.112,.034],[.024,-.054]],.102,.045);
  }
  // A forged rim in three courses: an undercut, a worn raised band and
  // overlapping spearheads. Each half follows the actual shield silhouette.
  function rim(side:T.Group) {
    const rail:Point[]=[
      [0,.453],[.256,.701],[.347,.944],[.396,.608],[.378,.584],[.403,.565],[.433,.382],
      [.424,.201],[.455,.252],[.404,.023],[.378,-.129],[.305,-.303],[.319,-.336],
      [.217,-.549],[0,-.91],[0,-.703],[.156,-.414],[.276,-.063],[.323,.313],
      [.29,.57],[.232,.449],[.088,.274],[0,.133]
    ];
    plate(side,black,rail,.101,.043,.008);
    const band:Point[]=[
      [0,.435],[.268,.694],[.344,.894],[.414,.374],[.365,-.103],[.198,-.535],
      [0,-.863],[0,-.749],[.174,-.455],[.297,-.077],[.348,.321],
      [.302,.657],[.249,.5],[.095,.312],[0,.19]
    ];
    plate(side,rimMetal,band,.143,.022,.006);
    seam(side,rubbed,[[.346,.847,.164],[.412,.376,.166],[.358,-.096,.166],[.202,-.516,.166],[0,-.867,.169]],.005);
    seam(side,joint,[[.329,.68,.169],[.38,.372,.17],[.331,-.083,.17],[.168,-.493,.17],[0,-.804,.17]],.009);
    seam(side,rubbed,[[.298,.62,.168],[.343,.316,.169],[.296,-.078,.169],[.17,-.451,.169],[0,-.745,.169]],.004);
    // Recurved crown with a recessed channel and a small burning lozenge.
    plate(side,black,[[0,.374],[.244,.621],[.32,.796],[.302,.548],[.218,.361],[.226,.464],
      [.088,.239],[.071,.128],[0,.035]],.168,.019,.005);
    plate(side,rimMetal,[[0,.34],[.203,.55],[.307,.738],[.274,.561],[.157,.396],
      [.18,.479],[.048,.271],[0,.111]],.187,.011,.003);
    seam(side,rubbed,[[0,.38,.196],[.136,.502,.197],[.25,.624,.193],[.312,.764,.194]],.006);
    plate(side,rimMetal,[[.324,.471],[.415,.337],[.493,.485],[.423,.17],[.353,-.042],
      [.36,.121],[.282,.016],[.319,.25]],.172,.021,.004);
    plate(side,black,[[.336,.382],[.404,.282],[.449,.365],[.36,.101],[.319,.136]],.197,.009,.003);
    plate(side,trim,[[.365,.313],[.395,.252],[.353,.155],[.335,.234]],.209,.004,.002);
    plate(side,rimMetal,[[.324,-.04],[.357,-.135],[.39,-.083],[.28,-.343],[.164,-.545],
      [.214,-.387],[.15,-.436],[.265,-.206]],.171,.019,.005);
    seam(side,rubbed,[[.325,-.061,.2],[.305,-.173,.2],[.243,-.292,.2],[.195,-.439,.2]],.005);
    for(const [x,y] of [[.333,.57],[.369,.037],[.295,-.167],[.135,-.564],[.072,-.683]]) {
      mesh(side,new T.CylinderGeometry(.02,.024,.014,8).rotateX(Math.PI/2),joint,x,y,.192);
      mesh(side,new T.OctahedronGeometry(.017),rubbed,x,y,.204);
    }
    // Batch the fixed ornament by metal, keeping the moving light on a separate surface.
    for(const mat of [black,rimMetal,rubbed,joint]) {
      const parts=side.children.filter((o):o is T.Mesh => o instanceof T.Mesh && o.material===mat);
      const pieces=parts.map(o=>{
        o.updateMatrix();
        const geo=o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
        geo.applyMatrix4(o.matrix);
        side.remove(o);
        geos.delete(o.geometry);
        return geo;
      });
      mesh(side,mergeGeometries(pieces),mat);
    }
  }
  function shield(g:T.Group) {
    g.name='iron-shield';
    const outline:Point[]=[[0,.45],[.272,.709],[.333,.893],[.417,.377],[.368,-.102],[.202,-.546],[0,-.861],
      [-.202,-.546],[-.368,-.102],[-.417,.377],[-.333,.893],[-.272,.709]];
    plate(g,black,outline,-.076,.132,.021);
    for(const s of [-1,1]){
      const side=mirror(g,s);
      plate(side,steel,[[0,.442],[.324,.816],[.4,.36],[.34,-.119],[.186,-.505],[0,-.804]],.068,.018);
      plate(side,black,[[0,.366],[.314,.715],[.387,.338],[.325,-.115],[.184,-.468],[0,-.798]],.09,.014);
      const inset=socket(side,0,0,.155);inset.rotation.y=.146;
      plate(inset,neon ? steel : light,[[0,.151],[.096,.305],[.253,.502],[.294,.621],[.337,.319],[.285,-.078],[.164,-.434],[0,-.72]],0,.012);
      rim(side);
      seam(side,black,[[.065,.05,-.109],[.25,.076,-.151],[.275,-.2,-.14],[.088,-.25,-.105]],.025);
    }
    plate(g,deep,[[0,.16],[.01,.072],[0,-.726],[-.01,.072]],.169,.003,.001);
    const diamond=(y:number,w:number,h:number):Point[]=>[[0,y+h],[w,y],[0,y-h],[-w,y]];
    for(const [y,w,h] of [[.343,.094,.163],[-.744,.069,.165]]) {
      plate(g,rimMetal,diamond(y,w,h),.191,.02,.004);
      plate(g,black,diamond(y,w*.73,h*.83),.215,.012,.003);
      plate(g,y>0?trim:rubbed,diamond(y,w*.38,h*.51),.231,.006,.003);
    }
  }
  // Both cheeks of the crescent converge on the same cutting line. Separate
  // strips keep the change of grind crisp rather than smoothing across it.
  function cuttingEdge(head:T.Group) {
    const rows=32;
    const bands:[number,number,T.Material][]=[
      [0,0,steel],[0,.036,steel],[.2,.043,bevel],[.27,.035,deep],
      [.34,.033,light],[.75,.015,rubbed],[.92,.007,white],[1,0,white]
    ];
    function point(i:number,band:number,side:number) {
      const t=i/rows, bow=4*t*(1-t);
      const [width,depth]=bands[band];
      const back=-.345+.203*bow, edge=-.345-.06*bow;
      return [back+(edge-back)*width, -.402+.831*t, side*depth*bow];
    }
    for(let j=0;j<bands.length-1;j++){
      const positions:number[]=[],uv:number[]=[];
      for(const s of [-1,1]) for(let i=0;i<rows;i++){
        const a=point(i,j,s), b=point(i+1,j,s), c=point(i,j+1,s), d=point(i+1,j+1,s);
        const triangle=(v:number[],w:number[],u:number[])=>{
          for(const p of s>0?[v,w,u]:[u,w,v]){
            positions.push(...p);
            uv.push(p[0]+.5,p[1]+.5);
          }
        };
        if(i>0) triangle(a,b,c);
        if(i<rows-1) triangle(c,b,d);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.computeVertexNormals();
      mesh(head,geo,bands[j][2]).name=j===bands.length-2?'iron-cutting-edge':'iron-grind';
    }
  }
  function axe(g:T.Group) {
    g.name='iron-axe';
    shell(g,steel,[[-1.289,0,0],[-1.17,.032,.032],[-1.153,.021,.021],[.636,.023,.023],[.68,.041,.041],[.78,0,0]],12);
    for(let i=0;i<18;i++){
      const y=-.64+i*.045;
      shell(g,i%6?joint:bevel,[[y,.03,.03],[y+.022,.034,.034],[y+.044,.031,.031]],10);
    }
    const head=socket(g,0,.64,0);
    plate(head,black,[[.157,.156],[.081,.039],[.075,-.131],[-.062,-.081],[-.151,-.126],
      [-.209,-.241],[-.185,.014],[-.209,.269],[-.136,.158],[-.076,.115]],-.038,.076,.006);
    cuttingEdge(head);
    for(const s of [-1,1]){
      const cheek=socket(head);
      cheek.scale.z=s;
      plate(cheek,steel,[[.134,.131],[.048,.023],[.056,-.092],[-.06,-.044],[-.173,-.105],
        [-.161,.014],[-.181,.184],[-.101,.095]],.042,.009,.003);
      seam(cheek,deep,[[-.166,.132,.056],[-.132,.048,.056],[-.057,.015,.056]],.007);
      mesh(cheek,new T.OctahedronGeometry(.022),rubbed,-.118,-.022,.055);
    }
    shell(head,black,[[-.164,.036,.048],[-.143,.059,.078],[.121,.064,.083],[.146,.021,.042]],10);
    for(const y of [-.122,.116])shell(head,bevel,[[y-.01,.063,.085],[y+.01,.065,.086]],10);
  }
  function dispose(){
    geos.forEach(g=>g.dispose());
    for(const m of [black,steel,bevel,joint,trim,white,deep,light,rimMetal,rubbed]) m.dispose();
  }
  return {mesh, shell,plate,seam,horn,mirror,helmet,cuirass,pauldron,shield,axe,dispose,
    black,steel,bevel,joint,trim,deep,light,rubbed,rimMetal,clock,charge,plateGlow,edgeGlow};
}

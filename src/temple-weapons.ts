import * as T from 'three';
import { socket, type forgeIron } from './iron-forge';
import type { TempleArm } from './temple-trials';

// Local +Y follows the handle. All geometry belongs to this guard's forge,
// including the moving links, so despawning the camp releases it together.
export function forgeTempleWeapon(art:ReturnType<typeof forgeIron>, g:T.Group, weapon:TempleArm['weapon']) {
  const {shell,plate,mesh,seam,black,steel,bevel,rubbed,trim,light,joint,mirror}=art;
  g.name='temple-'+weapon;
  const blade=weapon==='greatsword', spear=weapon==='spear', flail=weapon==='flail';
  const top = blade ? .29 : spear ? 1.06 : flail ? .62 : .92;
  const bottom = blade ? -.48 : flail ? -.54 : -1.08;
  shell(g,steel,[[bottom-.08,0,0],[bottom,.052,.052],[bottom+.08,.034,.034],
    [top-.12,.032,.032],[top-.04,.059,.059],[top,.046,.046],[top+.03,0,0]],12);
  for (let i=0;i<14;i++) {
    const y=-.4+i*.043;
    shell(g,i%4?joint:rubbed,[[y,.038,.038],[y+.022,.041,.041],[y+.043,.038,.038]],10);
  }
  for (const y of [bottom+.06,-.405,.21,top-.085]) {
    shell(g,bevel,[[y-.03,.036,.036],[y-.02,.054,.054],[y+.021,.054,.054],[y+.03,.036,.036]],10);
    shell(g,trim,[[y-.007,.055,.055],[y+.007,.055,.055]],10);
  }
  const h=socket(g,0,top);
  if (blade || spear) {
    // Tapered steel edges flank a recessed luminous fuller on both faces.
    if (spear) h.scale.set(.69,.54,.86);
    const outline:[number,number][]=[[0,1.49],[.119,1.19],[.132,.46],[.188,.31],[.14,.06],
      [0,-.09],[-.14,.06],[-.188,.31],[-.132,.46],[-.119,1.19]];
    plate(h,bevel,outline,-.026,.052,.009);
    for(const s of [-1,1]){
      const wing=mirror(h,s);
      plate(wing,black,[[0,.11],[.22,.024],[.39,.19],[.336,-.035],[.145,-.061],[0,-.165]],-.064,.128,.009);
      seam(wing,rubbed,[[0,-.144,.072],[.145,-.045,.072],[.323,-.018,.072],[.378,.145,.072]],.012);
      const face=socket(h);
      face.scale.z=s;
      plate(face,steel,[[0,1.405],[.084,1.16],[.096,.42],[.14,.31],[0,.018],[-.14,.31],[-.096,.42],[-.084,1.16]],.034,.016);
      plate(face,light,[[0,1.31],[.032,.46],[.076,.32],[0,.12],[-.076,.32],[-.032,.46]],.055,.007);
      plate(face,trim,[[0,.148],[.072,.036],[0,-.096],[-.072,.036]],.077,.01);
      for(let i=0;i<3;i++){
        const y=.46+.155*i;
        seam(face,rubbed,[[-.076,y+.08,.058],[0,y,.069],[.076,y+.08,.058]],.009);
      }
    }
  } else if (weapon==='hammer') {
    // Broad double striking faces, banded sockets and a split lightning rune.
    for(const s of [-1,1]){
      const side=mirror(h,s);
      const end=socket(side); end.rotation.z=-Math.PI/2;
      shell(end,black,[[0,.235,.19],[.205,.18,.15],[.37,.256,.198],[.47,.256,.198],[.47,0,0]],8);
      for(const y of [.32,.43]) shell(end,y>.4?bevel:trim,[[y-.019,.265,.21],[y+.019,.267,.212]],8);
      for(const z of [-1,1]){
        const face=socket(side); face.scale.z=z;
        plate(face,steel,[[0,.237],[.282,.136],[.345,.19],[.339,-.19],[.26,-.145],[0,-.237]],.151,.049,.01);
        plate(face,light,[[.066,.13],[.264,.072],[.183,.01],[.29,-.08],[.09,-.026],[.182,.04]],.208,.012);
      }
    }
    mesh(h,new T.OctahedronGeometry(.22),bevel).scale.set(.61,1.56,1.18);
    mesh(h,new T.OctahedronGeometry(.082),trim,0,0,.241).scale.y=1.8;
  } else if (weapon==='mace') {
    shell(h,light,[[-.32,.07,.07],[-.12,.214,.214],[.16,.22,.22],[.27,.08,.08]],12);
    for(let i=0;i<8;i++){
      const fin=socket(h); fin.rotation.y=i*Math.PI/4;
      plate(fin,i%2?steel:black,[[.036,-.37],[.225,-.247],[.302,-.059],[.269,.14],[.328,.325],
        [.124,.232],[.041,.36]],-.038,.076,.009);
      seam(fin,bevel,[[.13,-.302,0],[.23,-.245,0],[.307,-.06,0],[.278,.14,0],[.326,.313,0]],.015);
      seam(fin,trim,[[.229,-.115,.049],[.245,.032,.049],[.207,.14,.049]],.012);
    }
    shell(h,rubbed,[[.18,.095,.095],[.26,.12,.12],[.474,0,0]],8);
  } else {
    const chains=[-1,1].map(s=>{
      const pivot=socket(h,0,0,s*.085);
      mesh(pivot,new T.TorusGeometry(.072,.018,6,14),rubbed);
      const n=s>0?9:7;
      for(let i=1;i<=n;i++){
        const link=mesh(pivot,new T.TorusGeometry(.058,.017,6,12),i%3?bevel:rubbed,0,i*.104);
        link.scale.set(.76,1.38,1);
        link.rotation.y=i%2?Math.PI/2:0;
      }
      const ball=socket(pivot,0,n*.104+.173);
      if (s>0) ball.name='flail-tip';
      mesh(ball,new T.DodecahedronGeometry(.194,1),steel);
      for(const y of [-.075,.075]) {
        mesh(ball,new T.TorusGeometry(.178,.018,6,18),rubbed,0,y).rotation.x=Math.PI/2;
        mesh(ball,new T.TorusGeometry(.191,.008,6,18),trim,0,y*.55).rotation.x=Math.PI/2;
      }
      for(let i=0;i<8;i++){
        const spike=socket(ball);
        spike.rotation.set(i%2 ? .41 : -.41,0,i*Math.PI/4);
        mesh(spike,new T.ConeGeometry(.062,.16,5),rubbed,0,.219);
      }
      mesh(ball,new T.OctahedronGeometry(.08),trim,0,0,.16);
      return {s,pivot,ball};
    });
    return (time:number,cutting:number,release:number,follow:number)=>{
      for(const {s,pivot,ball} of chains) {
        // Hang on the outer side of the gauntlet, then trail the acceleration
        // and overtake the handle on the follow-through.
        pivot.rotation.set(s*(.34+.11*Math.sin(time*3+s))+.16*follow,0,
          (2.75+.13*Math.sin(time*2.5+s))*(1-cutting)+cutting*(.82*(1-release)-.48*follow),'ZXY');
        ball.rotation.y=time*s*1.6+release*cutting*2;
      }
    };
  }
}

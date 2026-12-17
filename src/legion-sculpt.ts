import { Shell,type P,type Row } from './scorpion-sculpt';
import type { LegionKind } from './legion';

const steel=0,brass=1,bone=2,hide=3,silk=4,fire=5,eye=6,horn=7,quill=8,web=11,glass=12;
const {sin,cos,PI}=Math, sides=[-1,1];

// One indexed skin per creature. Dimensions are metres, facing +Z.
// Small castes use reduced cross sections for crowded waves.
export function sculptLegion(kind:LegionKind) {
  const butcher=kind==='kharven', queen=kind==='naevira', lamia=kind==='lamiaLuto';
  const lance=kind==='lanceroFosa', harpy=kind==='arpiaHumo', reaper=kind==='segadorAscua';
  const royal=queen||butcher, serpent=lamia||queen;
  const m=new Shell(!royal), joint=m.joint.bind(m);
  // The same curves that shape the blades locate the moving edge in bind space.
  const edges:{bone:number,points:(P|Row)[]}[]=[];
  const hips=joint('hips',-1,[0,1.04,0]);
  const chest=joint('chest',hips,[0,1.27,0]);
  const top=butcher?1.836:harpy?1.69:1.748;
  const width=butcher?.428:reaper?.322:lance?.28:.222;
  const depth=width*.656;
  function loft(b:number,id:number,rows:Row[],n=11,flute=.65,steps=(rows.length-1)*2) {
    m.curve(b,[170.5,170.5,0,512],rows,id,flute,n,steps);
  }
  function thorn(b:number,id:number,a:P,v:P,end:P,r:number,flat=1) {
    loft(b,id,[[...a,r,r*flat],[...v,.65*r,.61*r*flat],[...end,.001]],9,.86,6);
  }
  function stud(b:number,id:number,[x,y,z]:P,w:number,h=w,d=w) {
    loft(b,id,[[x,y-h,z,.001],[x,y-.38*h,z,w*.87,d*.92],[x,y+.26*h,z,w,d],[x,y+h,z,.001]],10,.32,6);
  }
  function seal(b:number,p:P,r:number) {
    const [x,y,z]=p;
    stud(b,brass,p,r,r*1.68,r*.54);
    stud(b,horn,[x,y,z+r*.32],r*.78,r*1.38,r*.36);
    stud(b,fire,[x,y,z+r*.55],r*.52,r*1.13,r*.28);
  }
  function chain(b:number,a:P,c:P,slack:number,count:number,r:number) {
    for(let i=0;i<=count;i++){
      const t=i/count;
      stud(b,i%3?brass:steel,[a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t-slack*sin(PI*t),a[2]+(c[2]-a[2])*t],r,r*1.22,r);
    }
  }
  // Graceful waist, convex sternum and paired plates set over the obliques.
  loft(chest,serpent?steel:hide,[[0,.971,0,.17,.126],[0,1.052,0,.221,.157],[0,1.252,0,width*.502,.109],
    [0,top-.25,.023,width*.747,depth*.863],[0,top-.076,.007,width,depth],
    [0,top+.034,-.02,width*.88,depth*.88],[0,top+.137,-.01,.087,.082]],19,.46,17);
  const headY=top+.224, headZ=reaper?.18:.081;
  loft(chest,horn,[[0,top-.029,0,.128],[0,top+.088,headZ*.39,.092],[0,headY,headZ,.078]],12);
  const head=joint('head',chest,[0,headY-.088,headZ*.74]);
  const face=(x:number,y:number,z:number):P=>[x,headY+y,headZ+z];
  const mask=lance||queen?brass:lamia?bone:harpy?steel:horn;
  loft(head,mask,[[...face(0,-.169,.107),.025,.021],[...face(0,-.093,.048),.083,.083],
    [...face(0,.003,0),.114,.117],[...face(0,.084,-.004),.117,.125],[...face(0,.148,-.046),.065,.074],
    [...face(0,.171,-.064),.008]],16,1.07,13);
  if(harpy){
    // Hooked beak and a fan of swept barbs instead of a human jaw.
    loft(head,bone,[[...face(0,.039,.074),.069,.049],[...face(0,-.018,.166),.052,.046],
      [...face(0,-.078,.223),.032,.029],[...face(0,-.166,.185),.001]],13,.61,13);
    for(let i=-2;i<=2;i++)thorn(head,quill,face(.027*i,.119,-.052),face(.049*i,.201,-.164),face(.062*i,.203+.029*cos(i),-.404),.038);
  } else if(lance||queen||lamia){
    thorn(head,brass,face(0,.189,-.021),face(0,.044,.139),face(0,-.227,.124),.039,.55);
    seal(head,face(0,.094,.121),.027);
  } else {
    const jaw=joint('jaw',head,face(0,-.048,.03));
    loft(jaw,steel,[[...face(0,-.062,.03),.074,.056],[...face(0,-.132,.105),.068,.052],[...face(0,-.201,.145),.002]]);
    for(let i=-3;i<=3;i++){
      const x=i*.017;
      thorn(head,bone,face(x,-.068,.129),face(x,-.095,.147),face(x,-.119-.009*(i%2),.149),.009);
    }
  }
  for(const s of sides){
    const q=(x:number,y:number,z:number)=>face(s*x,y,z);
    thorn(head,horn,q(.007,.022,.119),q(.067,.033,.122),q(.128,.062,.074),.032);
    thorn(head,eye,q(.016,.005,.132),q(.063,.021,.136),q(.107,.045,.098),.013);
    thorn(head,mask===horn?bone:steel,q(.102,.007,.057),q(.089,-.062,.117),q(.03,-.163,.141),.032);
    if(butcher||reaper){
      const length=butcher?.52:.271;
      loft(head,butcher?brass:bone,[[...q(.074,.064,-.022),.073],[...q(length*.52,.151,-.126),.081],
        [...q(length,.186,-.164),.052],[...q(length*1.076,.257,-.065),.038],
        [...q(length*.888,.359,butcher?.177:-.29),.001]],16,1.79,23);
      thorn(head,horn,q(.08,.118,-.082),q(.17,.257,-.181),q(.108,.421,-.274),.048);
      thorn(head,bone,q(.082,-.102,.097),q(.108,-.059,.177),q(.103,.022,.208),.021);
      if(butcher)for(let i=0;i<5;i++){
        const x=.2+.053*i;
        stud(head,i%2?steel:bone,q(x,.154+.009*i,-.111-i*.015),.027,.102-.007*i,.091-.005*i);
      }
    } else if(lance){
      thorn(head,steel,q(.061,.08,.059),q(.109,.231,-.074),q(.061,.464,-.24),.067);
      thorn(head,silk,q(.032,.139,-.121),q(.103,.118,-.334),q(.11,-.329,-.521),.08);
    } else if(harpy){
      for(let i=0;i<4;i++)thorn(head,i%2?glass:quill,q(.083,.03*i,0),q(.157,.03*i+.066,-.133),q(.243,.114+.044*i,-.306),.033);
    } else {
      for(let i=0;i<(queen?5:3);i++){
        const x=.13+.077*i;
        thorn(head,i%2?brass:glass,q(.054,.094-i*.021,.011),q(x,.24-i*.031,-.044),q(x*.69,.51-.083*i,-.069),.039);
      }
      for(let i=0;i<5;i++)thorn(head,i%2?silk:quill,q(.09,.092,-.055),q(.129+i*.014,-.123,-.118),q(.151+.066*i,-.526-.113*sin(2*i),-.308),.036);
      chain(head,q(.111,.014,.006),q(.134,-.193,.048),.016,8,.01);
      stud(head,fire,q(.134,-.21,.048),.016,.043,.02);
    }
    if(harpy){
      for(let i=0;i<6;i++){
        const a=i*.443;
        thorn(hips,i%2?steel:quill,[s*.164,1.117,.101*cos(a)],[s*(.213+.066*sin(a)),.944,.153*cos(a)],
          [s*(.291+.094*sin(a)),.603+.124*cos(i*2),-.24+.115*cos(a)],.079,.47);
      }
    }
    if(reaper){
      for(let i=0;i<6;i++){
        const t=i/5;
        thorn(chest,i%2?horn:steel,[s*(.061+t*.112),1.756,-.094+t*.036],
          [s*(.108+t*.175),1.923,-.169],[s*(.137+t*.309),2.084+.094*sin(4*i),-.381],.06);
      }
      thorn(head,fire,q(.088,.068,.121),q(.108,.076,.089),q(.125,.077,.024),.014);
    }
    for(let i=0;i<5;i++){
      const t=i/4,r=width*(1-.421*t),z=depth*(1-.267*t);
      const y=top-.014-i*(top-1.34)/4;
      const accent=butcher?brass:lance?steel:reaper?bone:lamia?brass:quill;
      if(lance){
        // Ridge at the midline, overlapping lames at the sides.
        const v=top-.035-i*.091;
        loft(chest,steel,[[0,v+.025,.01,r*.73,z*.98],[0,v-.016,.03,r*1.027,z*1.053],[0,v-.095,.073,r*.63,z*.93]],12,.91,7);
        thorn(chest,brass,[s*r,v,.048],[s*r*.68,v-.062,z+.05],[0,v-.131,z+.091],.022);
        continue;
      }
      loft(chest,accent,[[s*r*.58,y,-z*.86,.045],[s*r,y-.05,.01,.047],
        [s*r*.712,y-.072,z*.84,.053],[s*r*.28,y-.128,z+.034,.041],[0,y-.169,z+.046,.008]],10,.72,10);
      if(i%2===0)thorn(chest,fire,[s*r*.96,y-.082,.025],[s*r*.69,y-.114,z*.859],[0,y-.18,z+.047],.012);
      if(butcher||reaper)thorn(chest,steel,[s*r*.69,y,-z*.48],[s*r,y+.101,-z],[s*r*1.27,y+.245,-z*1.65],.073);
    }
    if(royal||lance)chain(chest,[s*width*.939,top-.137,depth*.75],[0,1.179,.19],.082,15,.018);
  }
  seal(chest,[0,top-.146,depth+(lance?.127:.045)],royal?.083:.057);
  seal(hips,[0,1.077,.159],.063);

  function leg(s:number){
    const x=s*(butcher?.214:.162),r=butcher?.139:reaper?.104:.089;
    const b=joint('thigh'+s,hips,[x,1.06,0]),knee=joint('knee'+s,b,[x,.595,.149]);
    const foot=joint('paw'+s,knee,[x,.116,-.023]);
    if(harpy)edges.push({bone:foot,points:[[-.104,.0],[0,.054],[.104,.0]].map(([u,v]):P=>[x+u,.071,.212+v])});
    loft(b,harpy||reaper?hide:steel,[[x,1.163,0,r*.51],[x,.98,.022,r*1.18,r*1.44],[1.05*x,.777,.081,r*1.04,r*1.13],
      [x,.571,.152,r*.68]],13,.82,10);
    loft(knee,horn,[[x,.657,.154,r*.72],[x,.527,.113,r],[x,.331,-.098,.066],[x,.176,-.084,.053],[x,.097,.01,.068]],11,.97,11);
    thorn(knee,harpy?bone:brass,[x,.694,.186],[x,.574,.186+r*.47],[x,.377,.067],r*.81,.54);
    thorn(knee,steel,[x,.48,.051],[x,.36,-.114],[x,.37,-.252],.05);
    for(let i=-1;i<=1;i++){
      const u=x+i*.064;
      if(harpy){
        loft(foot,bone,[[x,.139,-.047,.044],[u,.084,.091,.038],[u+i*.043,.036,.191,.028],[u,.045,.267,.012],[u,.116,.277,.001]],9,.43,11);
        continue;
      }
      loft(foot,harpy?bone:steel,[[x,.147,-.054,.056],[u,.076,.027,.051,.071],[u+i*.012,.045,.136,.038],[u,.012,.211,.001]],10,.58);
    }
  }
  if(!serpent)for(const s of sides)leg(s);
  if(lance||butcher||queen){
    for(let i=0;i<12;i++){
      const a=PI*i/6,b=joint('skirt'+i,hips,[.173*sin(a),1.071,.112*cos(a)]);
      const end=(queen?.078:lance?.286:.426)+.148*sin(4.61*i);
      loft(b,i%3?silk:steel,[[.183*sin(a),1.146,.134*cos(a),.078],[.233*sin(a),.972,.167*cos(a),.108,.084],
        [.304*sin(a),.747,.237*cos(a)-.061,.082,.054],[.39*sin(a+.19),end,.303*cos(a)-.288,.002]],10,1.13,10);
    }
  }
  if(serpent){
    let parent=hips;
    for(let i=0;i<11;i++){
      const y=1.079-.092*i,z=-.026*i, r=.188-.0141*i;
      const seg=joint('coil'+i,parent,[0,y,z]);
      loft(seg,steel,[[0,y+.041,z,r*.91],[0,y,z,r*1.06],[0,y-.057,z-.021,r],[0,y-.125,z-.036,r*.78]],14,.71,6);
      loft(seg,i%2?brass:glass,[[0,y-.025,z,r],[0,y-.054,z-.017,r*1.053],[0,y-.079,z-.024,r*.964]],12,.62);
      for(const s of sides)thorn(seg,bone,[s*r*.77,y,z],[s*r*1.29,y+.025,z-.063],[s*r*1.82,y+.033,z-.166],r*.238);
      parent=seg;
    }
    thorn(parent,glass,[0,.112,-.284],[0,-.025,-.361],[0,.035,-.582],.064);
  }

  function arm(s:number,low:boolean){
    const tag=(low?'low':'')+s;
    const x=s*(width+.041)*(low?.802:1),y=top-(low?.269:.032),z=low?.024:0;
    const r=(butcher?.121:reaper?.092:.067)*(low?.77:1);
    const a=joint('upper'+tag,chest,[x,y,z]), fore=joint('elbow'+tag,a,[1.332*x,y-.373,z+.019]);
    const hx=x*1.414,hy=y-.703,hz=z+.246,hand=joint('wrist'+tag,fore,[hx,hy,hz]);
    loft(a,serpent?steel:hide,[[x*.806,y,z,.061],[x*1.041,y-.056,z,r*1.28],[x*1.22,y-.19,z,r*1.13],
      [x*1.338,y-.289,z-.011,r*.88],[x*1.328,y-.418,z+.027,r*.61]],13,1,11);
    if(!low){
      for(let i=0;i<(butcher?3:2);i++){
        const u=x*(1.184-i*.142),v=y+.083*i,R=r*(1.57-.073*i);
        loft(a,steel,[[u,v-.113,0,R*.89],[u,v-.043,0,R*1.069],[u,v+.055,0,R*.89],[u,v+.151,-.046,.002]],13,.94);
        loft(a,serpent?glass:brass,[[u,v-.116,0,R*.979],[u,v-.074,0,R*1.131],[u,v-.047,0,R*1.063]],14,.61);
        thorn(a,reaper?bone:steel,[u,v+.024,0],[u+s*R*1.05,v+.121,-.05],[u+s*R*2.05,v+.183+.115*i,-.192],r*.68);
      }
    }
    loft(fore,steel,[[x*1.33,y-.318,z,r*.438],[x*1.366,y-.466,z+.08,r*1.114],
      [hx,hy+.072,hz-.048,r*.723],[hx,hy,hz,r*.615]],11,.8);
    for(let i=0;i<2;i++){
      const u=hx*(.977+.013*i),v=hy+.111+i*.073,d=hz-.074-i*.052;
      loft(fore,i?brass:fire,[[u,v-.022,d,r*.968],[u,v,d,r*1.184],[u,v+.02,d,r*1.09]],11,.42);
    }
    stud(hand,horn,[hx,hy,hz],r*.954,r*1.012,r*.92);
    const held=(!low&&butcher)||(lance&&s===1);
    for(let i=-2;i<=2;i++){
      if(held){
        const y0=hy+i*r*.282;
        loft(hand,steel,[[hx+s*.043,y0,hz-.049,.031],[hx+s*.073,y0,hz+.027,.028],[hx+s*.022,y0,hz+.076,.027],
          [hx-s*.046,y0,hz+.057,.024],[hx-s*.064,y0,hz+.021,.008]],8,.63,9);
        continue;
      }
      const u=hx+i*r*.313,len=(harpy?.271:.192)-.016*Math.abs(i);
      loft(hand,serpent?brass:bone,[[u,hy,hz+.026,r*.25],[u+i*.021,hy-len*.48,hz+.071,r*.194],
        [u+i*.022,hy-len*.872,hz+.094,r*.117],[u,hy-len,hz+(held?.005:.057),.001]],7,.53,6);
    }
    if(reaper){
      // The sickle sweeps out of the ulna, leaving the fingers free.
      const blade=(t:number,w:number):Row=>[hx+s*(.038+.246*sin(PI*t)),hy+.268-.726*t,hz-.124+.585*t*t,w,w*.38];
      edges.push({bone:fore,points:[blade(.26,0),blade(.68,0),blade(1,0)]});
      loft(fore,bone,[blade(0,.03),blade(.22,.093),blade(.53,.069),blade(.808,.047),blade(1,.001)],13,1.21,18);
      loft(fore,fire,[.12,.3,.52,.79,.96].map(t=>{const a=blade(t,.012);a[2]+=.034;return a;}),7,.34,12);
    }
    if(lance&&s===1){
      const shaft=(t:number,r:number):Row=>[hx,hy+t,hz,r];
      edges.push({bone:hand,points:[[hx-.082,hy+1.18,hz],shaft(1.593,0),[hx+.082,hy+1.18,hz]]});
      loft(hand,steel,[shaft(-1.075,.001),shaft(-.942,.027),shaft(.92,.024),shaft(1.174,.049),shaft(1.593,.001)],12,.99,14);
      for(const j of sides){
        thorn(hand,brass,[hx,hy+.817,hz],[hx+.121*j,hy+1.09,hz],[hx+.048*j,hy+1.401,hz],.042);
        thorn(hand,fire,[hx,hy+1.061,hz+.035],[hx+.041*j,hy+1.213,hz+.048],[hx,hy+1.551,hz],.024);
        thorn(hand,silk,[hx,hy+.86,hz],[hx+.121*j,hy+.724,hz-.102],[hx+.148*j,hy+.421,hz-.47],.053);
      }
      seal(hand,[hx,hy+1.033,hz+.036],.056);
    }
    if(butcher&&!low){
      // Double bevelled execution axes, socket and a curved cutting edge.
      const row=(d:number,r:number):Row=>[hx,hy+d,hz,r];
      loft(hand,horn,[row(-.488,.002),row(-.382,.064),row(-.25,.041),row(.681,.039),row(.819,.102),row(1.107,.003)],15,.87,16);
      loft(hand,brass,[[hx,hy+.762,hz,.123],[hx+s*.114,hy+.773,hz,.131],[hx+s*.288,hy+.748,hz,.155],[hx+s*.415,hy+.716,hz,.077]],14,.74);
      for(const j of sides)thorn(hand,brass,[hx,hy+.765,hz],[hx+s*.168,hy+.765+j*.15,hz],[hx+s*.264,hy+.738+j*.394,hz],.055);
      seal(hand,[hx+s*.147,hy+.763,hz+.123],.071);
      const axe=(t:number,v:number,w:number):Row=>[hx+s*(.067+v+.32*sin(PI*t)),hy+1.29-t*1.146,hz,w,.046*w/.14];
      edges.push({bone:hand,points:[axe(.07,.047,0),axe(.485,.239,0),axe(.945,.023,0)]});
      loft(hand,steel,[axe(0,0,.001),axe(.209,0,.103),axe(.471,0,.207),axe(.751,0,.095),axe(1,0,.001)],15,.38,20);
      loft(hand,brass,[axe(.035,.01,.003),axe(.214,.097,.024),axe(.471,.185,.041),axe(.779,.089,.019),axe(.96,.019,.001)],11,.24,20);
      loft(hand,fire,[axe(.07,.047,.004),axe(.249,.139,.013),axe(.485,.239,.018),axe(.762,.112,.012),axe(.945,.023,.001)],8,.16,18);
      thorn(hand,brass,[hx,hy+.755,hz],[hx-.17*s,hy+.839,hz],[hx-.265*s,hy+1.055,hz],.081);
      seal(hand,[hx,hy+.787,hz+.077],.084);
    }
    if(serpent&&!low){
      const focus=joint('focus'+s,hand,[hx,hy-.286,hz+.12]);
      edges.push({bone:focus,points:[-.135,0,.135].map((u):P=>[hx+u,hy-.286,hz+.12])});
      stud(focus,eye,[hx,hy-.286,hz+.12],.052,.094,.045);
      for(let i=0;i<5;i++){
        const a=i*2*PI/5;
        thorn(focus,glass,[hx+.085*sin(a),hy-.286+.085*cos(a),hz+.111],
          [hx+.145*sin(a+.29),hy-.286+.145*cos(a+.29),hz+.129],
          [hx+.18*sin(a+.75),hy-.286+.18*cos(a+.75),hz+.108],.028);
      }
    }
  }
  for(const s of sides){
    arm(s,false);
    if(butcher||lamia)arm(s,true);
    if(queen){
      // Six articulated, hollow crystal pinions. Split roots spread in
      // phase two and fan all the way out in the last phase.
      for(let i=0;i<3;i++){
        const b=joint('spire'+i+s,chest,[.146*s,top-.049*i,-.156]);
        const point=(t:number,d=0):P=>{
          const q=1.09-.79*i+.217*sin(t*PI);
          const len=1.65+.391*sin(i*1.83);
          return [s*(.128+len*t*cos(q)+d*sin(q)),top-.046*i+len*t*sin(q)-d*cos(q),-.161-.381*t-.105*sin(PI*t)];
        };
        for(const j of sides){
          loft(b,j===1?glass:brass,[[...point(0),.054],[...point(.23,.074*j),.069],[...point(.617,.142*j),.051],
            [...point(.878,.081*j),.029],[...point(1),.001]],11,1.06,15);
          for(let k=0;k<5;k++){
            const f=.162+.107*k;
            thorn(b,k%2?steel:glass,point(f,j*.107),point(f+.089,j*.192),point(f+.204,j*(.29-.02*k)),.043);
          }
        }
        loft(b,fire,[[...point(.185),.001],[...point(.527),.022],[...point(.838),.003]],9,.14,11);
        seal(b,point(.169),.056);
        for(let j=0;j<4;j++){
          const t=.34+.12*j;
          stud(b,eye,point(t),.024,.041,.03);
        }
      }
    }
    if(harpy){
      // Sew the membrane to the radial fingers. Its scalloped edges sag
      // between the tips, with a ridge along each ray.
      const b=joint('wing'+s,chest,[s*.172,top,-.067]);
      const root:P=[s*.147,top-.173,-.114], wrist:P=[s*.638,top+.49,-.264];
      loft(b,steel,[[...root,.087],[s*.426,top-.012,-.176,.069],[...wrist,.054],[s*1.47,top+.24,-.42,.004]],13,.72,14);
      thorn(b,bone,wrist,[s*.714,top+.639,-.241],[s*.826,top+.677,-.177],.047);
      const edges:P[]=[[s*1.47,top+.24,-.42],[s*1.37,top-.307,-.485],[s*1.128,top-.64,-.533],
        [s*.775,top-.861,-.481],[s*.409,top-.755,-.394],root];
      for(let i=0;i<edges.length;i++){
        const tip=edges[i];
        loft(b,steel,[[...wrist,.032],[...tip,.003]],9,.46,5);
        if(!i)continue;
        const from=edges[i-1],n=9;
        for(let row=0;row<=n;row++){
          const t=row/n;
          for(let j=0;j<=n;j++){
            const u=j/n,f=t*(1-.16*sin(u*PI));
            const v=(k:number)=>wrist[k]+(from[k]+(tip[k]-from[k])*u-wrist[k])*f;
            m.pos.push(v(0),v(1),v(2)-.097*sin(t*PI)*sin(u*PI));
            m.uv.push(u,t);m.bones.push(b,0,0,0);m.mask.push(web,.87,t);
            if(j&&row){
              const q=m.pos.length/3-1;m.indices.push(q-n-2,q-n-1,q-1,q-1,q-n-1,q);
            }
          }
        }
      }
    }
  }
  return {spawn:m.bake(),edges};
}

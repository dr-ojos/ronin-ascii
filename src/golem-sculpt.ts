import * as T from 'three';
import { Shell, type P, type Row, type Atlas } from './scorpion-sculpt';

// One skin. Positive values are exposed soul, negatives select the bronze,
// ivory and carved reliefs. The stone uses bind-space coordinates, even mid-swing.
const bronze=-1, ivory=-2;
const trim:Atlas=[170.5,24,164,219], rib:Atlas=[170.5,39,93,160];
const bone:Atlas=[102,14,310,434];
const {sin,cos,PI,abs,pow}=Math, tau=2*PI;
const bevel=(n:number,e:number)=>Math.sign(n)*pow(abs(n),e);

export function carveGolem(wraith:boolean,elite:boolean,titan=false) {
  const m=new Shell(!elite);
  let seed=0;
  // A signed shade selects the spectral atlas on the captive souls.
  function spectral(draw:()=>void) {
    const start=m.mask.length;
    draw();
    for(let i=start+1;i<m.mask.length;i+=3)m.mask[i]*=-1;
  }
  // Each boulder has a chipped, bevelled profile with a distinct fracture
  // plane. Offsets are coherent across the seam and collapse at both poles.
  function stone(j:number,at:P,r:P,rot:P=[0,0,0],surface=0,detail=1) {
    const q=new T.Quaternion().setFromEuler(new T.Euler(...rot));
    const v=new T.Vector3(),phase=++seed*4.128;
    const sides=Math.max(8,Math.round((elite?20:13)*detail)),rings=Math.ceil(sides*.66);
    const e=surface>0?.88:.68+.17*sin(phase);
    for(let i=0;i<=rings;i++){
      const a=(i/rings-.5)*PI, y=bevel(sin(a),e),w=bevel(cos(a),e);
      for(let k=0;k<sides;k++){
        const t=tau*k/sides,x=bevel(cos(t),e)*w,z=bevel(sin(t),e)*w;
        const rough=surface>0?.23:surface===0?1.39:.83;
        const h=1+rough*(.063*sin(5*x+phase+3*y)*cos(6*z-2*y)+.04*cos(7*x-5*y+phase)*sin(z*7+phase)+.025*sin(11*x+12*z+5*y));
        v.set((x*h+.107*y*sin(phase))*r[0],(y*h+.09*x*cos(phase))*r[1],z*h*r[2]).applyQuaternion(q);
        m.pos.push(at[0]+v.x,at[1]+v.y,at[2]+v.z);
        m.mask.push(surface,.83+.16*y,i/rings);
        m.uv.push((170.5+32*x)/341,1-(125-29*y)/512);
        m.bones.push(j,0,0,0);
        if(!i)continue;
        const p=m.pos.length/3-1,b=k===sides-1?p-k:p+1;
        m.indices.push(p-sides,p,b-sides,p,b,b-sides);
      }
    }
  }
  function line(j:number,rows:Row[],surface=bronze,atlas=trim,n=10,rings=(rows.length-1)*3) {
    m.curve(j,atlas,rows,surface,surface===ivory?.85:.33,n,rings);
  }
  function spire(j:number,a:P,b:P,c:P,r:number,surface=0){
    line(j,[[...a,r],[...b,.59*r],[...c,.001]],surface,bone,11,8);
  }
  function arc(j:number,c:P,r:number,width:number,from:number,to:number,surface:number,tilt=0,steps=14) {
    const rows:Row[]=Array.from({length:steps+1},(_,i)=>{
      const a=from+(to-from)*i/steps;
      return [c[0]+sin(a)*r,c[1]+cos(a)*r*cos(tilt),c[2]+cos(a)*r*sin(tilt),width];
    });
    line(j,rows,surface,trim,8,steps*2);
  }
  // Each horizontal section describes the actual relief of a carving.
  // Along the front, unwrap to its own quadrant of the hand-painted atlas.
  // The rear of each volume folds back onto the stone swatch.
  type Section=[height:number,halfWidth:number,depth:number,offset?:number];
  function carving(j:number,at:P,size:P,tile:number,profile:Section[],yaw=0,lean=0){
    const segments=elite?36:24, rot=new T.Quaternion().setFromEuler(new T.Euler(lean,yaw,0));
    const v=new T.Vector3();
    for(let i=0;i<profile.length;i++){
      const [f,r,d,shift=0]=profile[i];
      for(let k=0;k<segments;k++){
        const a=tau*k/segments,x=sin(a),front=cos(a);
        const uneven=sin(9*a+f*5)*.033+sin(17*a-f*8)*.018;
        const ridge=tile===0?Math.exp(-51*x*x)*(.22*sin(f*PI))+.09*cos(9*x)*sin(f*PI*4):.12*cos(8*x)*sin(PI*f);
        v.set(x*r*(1+uneven)*size[0],(.5-f)*size[1],(shift+d*front*(1+uneven+ridge))*size[2]).applyQuaternion(rot);
        m.pos.push(at[0]+v.x,at[1]+v.y,at[2]+v.z);
        m.mask.push(-4,.74+.26*front,front);
        m.uv.push((tile%2)*.5+.25+.241*x,1-(tile>1?.5:0)-.009-.482*f);
        m.bones.push(j,0,0,0);
        if(!i)continue;
        const p=m.pos.length/3-1,b=k===segments-1?p-k:p+1;
        m.indices.push(p-segments,p,b-segments,p,b,b-segments);
      }
    }
  }
  const skull:Section[]=[[0,.04,.06],[.054,.59,.61],[.16,.84,.88],[.27,.96,.94],[.34,1,1],
    [.41,.93,.88],[.5,.98,.95],[.57,.91,.97],[.63,.81,.92],[.69,.69,.93],[.77,.69,.86],[.88,.56,.88],[.96,.35,.7],[1,.02,.05,.32]];
  const mantle:Section[]=[[0,.03,.1],[.056,.6,.62],[.14,.9,.82],[.25,.98,.95],[.37,1,1],
    [.46,.936,.94],[.58,.82,.97],[.71,.76,.94],[.84,.61,.9],[.95,.39,.6],[1,.023,.05]];
  const shell:Section[]=[[0,.04,.05],[.07,.54,.69],[.19,.86,.91],[.32,.97,.996],[.41,1,1],
    [.57,.96,.99],[.68,.89,.91],[.8,.77,.8],[.92,.47,.67],[1,.05,.1]];

  // All four have load-bearing legs. Build the knees, greaves and toes on
  // separate pivots so the companion's heel-to-toe roll reaches the ground.
  function legs(root:number, height:number) {
    const width=wraith?.83:1, bulk=wraith?.74:1;
    for(const s of [-1,1]){
      const p=(x:number,y:number,z:number):P=>[s*x*width,y,z];
      const y=.55*height;
      const hip=m.joint('hip'+s,root,p(.24,height,0));
      const shin=m.joint('shin'+s,hip,p(.294,y,.049));
      const foot=m.joint('foot'+s,shin,p(.312,.158,.006));
      stone(hip,p(.264,.78*height,0),[.191*bulk,height*.28,.186*bulk],[-.11,.1,s*.16]);
      stone(hip,p(.367,.786*height,.063),[.102*bulk,.211,.151*bulk],[-.17,s*.34,s*.08],bronze,.84);
      stone(shin,p(.302,(y+.158)/2,0),[.164*bulk,y*.478,.159*bulk],[.18,-.1,s*.03]);
      stone(shin,p(.298,y,.122),[.155*bulk,.148,.12],[.238,0,.69],bronze);
      carving(shin,p(.31,y-.093,.16),[.135*bulk,.433,.085],2,mantle,s*.13,.17);
      spire(shin,p(.295,y+.03,.211),p(.312,y-.097,.225),p(.323,.159,.17),.062*bulk,wraith?ivory:0);
      if(wraith)spire(shin,p(.406,y-.052,.089),p(.472,y+.053,.036),p(.53,y+.19,-.096),.063,ivory);
      stone(foot,p(.318,.123,.055),[.199*width,.128,.244],[-.066,s*.096,0]);
      for(let i=-1;i<=1;i++){
        const x=.318+i*.131,z=.274-.031*abs(i);
        stone(foot,p(x,.088,z),[.077*width,.087,.126],[.091,s*.11,0],0,.72);
        if(wraith)spire(foot,p(x,.105,z+.033),p(x+i*.009,.083,z+.126),p(x+i*.02,.014,z+.194),.059,ivory);
      }
    }
  }

  if(!elite) {
    // A furnace worker in thick, broken slag armour and a long-limbed
    // revenant with a pierced breastbone and a bifurcated bone crest.
    const pelvis=wraith?1.07:.952, shoulder=wraith?1.835:1.667;
    const root=m.joint('root',-1,[0,pelvis,0]);
    const waist=m.joint('waist',root,[0,pelvis+.085,0]);
    const chest=m.joint('chest',waist,[0,pelvis+.247,0]);
    const neck=m.joint('neck',chest,[0,shoulder,.098]);
    const head=m.joint('mask',neck,[0,shoulder+.073,.168]);
    const jaw=m.joint('jaw',head,[0,shoulder+.024,.286]);
    legs(root,pelvis);
    const breadth=wraith?.74:1;
    stone(root,[0,pelvis,-.027],[.32*breadth,.161,.194]);
    stone(waist,[0,pelvis+.142,.005],[.25*breadth,.212,.164]);
    for(let i=0;i<3;i++){
      stone(waist,[0,pelvis+.048+i*.082,.151],[breadth*(.167+i*.023),.062,.061],[-.23,0,0],i===0?bronze:0,.8);
    }
    stone(chest,[0,shoulder-.186,-.088],[.442*breadth,.32,.226],[.14,0,0],0,1.14);
    stone(neck,[0,shoulder+.047,.112],[.163,.151,.156]);
    if(wraith){
      carving(head,[0,2.013,.214],[.149,.396,.155],0,skull,0,-.061);
      carving(chest,[0,1.606,.047],[.316,.61,.203],1,mantle);
      // Long, narrow ember of light caged between the ribs.
      line(chest,[[0,1.792,.224,.001],[0,1.657,.268,.063],[0,1.591,.275,.051],[0,1.425,.251,.001]],.84,bone,14,16);
      line(chest,[[0,1.703,.293,.001],[0,1.63,.323,.024],[0,1.48,.281,.001]],3.6,bone,14,16);
      carving(root,[0,pelvis-.039,.173],[.111,.372,.058],2,mantle);
    }else{
      carving(head,[0,1.803,.325],[.22,.403,.202],0,skull,0,-.194);
      stone(jaw,[0,1.631,.411],[.168,.072,.106],[.025,0,0],bronze);
      carving(chest,[0,1.431,.047],[.489,.641,.286],1,mantle,0,-.079);
      stone(chest,[0,1.37,.284],[.157,.158,.062],[0,0,.68],1.74);
      for(let i=-2;i<=2;i++){
        const x=i*.06,h=.148-.023*abs(i);
        line(chest,[[x,1.37+h,.298,.026],[x,1.37,.353-.006*abs(i),.019],[x*.81,1.37-h,.31,.024]],bronze);
      }
    }
    for(const s of [-1,1]){
      const p=(x:number,y:number,z:number):P=>[s*x,y,z];
      const row=(x:number,y:number,z:number,r:number,d=r):Row=>[s*x,y,z,r,d];
      const x=wraith?.496:.624;
      const clav=m.joint('clav'+s,chest,p(x-.128,shoulder,0));
      const arm=m.joint('arm'+s,clav,p(x-.045,shoulder-.046,0));
      const elbow=m.joint('elbow'+s,arm,p(x,shoulder-.434,.018));
      const hand=m.joint('fist'+s,elbow,p(x,shoulder-.861,.089));
      const digits=m.joint('fingers'+s,hand,p(x,shoulder-.95,.169));
      const b=wraith?.69:1;
      stone(arm,p(x-.034,shoulder-.261,0),[.153*b,.245,.161*b],[0,0,s*.157]);
      stone(elbow,p(x,shoulder-.443,.016),[.134*b,.119,.125*b],[-.12,0,0],.83);
      stone(elbow,p(x+.018,shoulder-.647,.049),[.192*b,.257,.19*b],[-.179,0,s*.025]);
      stone(hand,p(x,shoulder-.938,.089),[.181*b,.134,.137*b],[-.128,0,.053]);
      line(hand,[row(x-.079*b,shoulder-.888,.13,.067*b),row(x-.172*b,shoulder-.974,.17,.057*b),row(x-.119*b,shoulder-1.076,.213,.01)],wraith?ivory:0);
      for(let i=0;i<4;i++){
        const u=(i-1.5)*.084*b,h=shoulder-.971+.014*abs(i-1.5);
        stone(digits,p(x+u,h,.181),[.051*b,.073,.071*b],[-.16,0,0],0,.68);
        if(wraith){
          line(digits,[row(x+u,h,.18,.036),row(x+u*1.28,h-.102,.211,.031),row(x+u*1.52,h-.244+.02*abs(i-1),.165,.019),
            row(x+u*1.29,h-.298+.031*abs(i-1),.066,.001)],ivory,bone,14,17);
        }else stone(digits,p(x+u,h-.088,.148),[.049,.072,.079],[.39,0,0],bronze,.74);
      }
      if(wraith){
        // Horns sweep back from the temples. Leave air under the arches.
        line(head,[row(.097,1.978,.193,.063),row(.185,2.122,.144,.066),row(.255,2.203,.052,.044),
          row(.29,2.292,-.068,.026),row(.244,2.392,-.138,.001)],ivory,bone,18,28);
        line(head,[row(.034,2.106,.36,.002),row(.061,2.111,.362,.012),row(.087,2.123,.338,.002)],2.4);
        spire(jaw,p(.101,1.994,.303),p(.089,1.897,.335),p(.048,1.776,.352),.029,ivory);
        for(let i=0;i<4;i++){
          const y=1.803-.091*i,u=.336-i*.026;
          line(chest,[row(u,y-.05,-.086,.058),row(u-.012,y,.116,.049),row(u*.55,y-.025,.239,.038),
            row(.036+.008*i,y-.109,.31,.008)],ivory,rib,16,16);
        }
        line(chest,[row(.034,1.616,.283,.006),row(.089,1.671,.264,.013),row(.143,1.676,.236,.009),row(.198,1.737,.212,.001)],1.55);
        stone(clav,p(.444,1.834,-.02),[.181,.153,.189],[0,0,-s*.13]);
        for(let i=0;i<3;i++){
          const u=.311+.106*i;
          line(clav,[row(u,1.912-.06*i,-.074,.104),row(u+.044,1.887-.077*i,.094,.09),
            row(u+.085,1.836-.091*i,.132,.055),row(u+.128,1.703-.132*i,.106,.001)],i===1?bronze:ivory,bone,16,16);
        }
        carving(elbow,p(x,1.187,.154),[.117,.421,.071],2,shell,s*.126,-.162);
        spire(elbow,p(x+.082,1.112,.033),p(x+.16,1.316,.028),p(x+.24,1.55,-.101),.069,ivory);
        for(let i=0;i<2;i++){
          const u=.134+i*.093;
          spire(root,p(u,1.127,.11),p(u+.051,.981,.164),p(u+.131,.762+.079*i,.091),.073,i?ivory:bronze);
        }
      }else{
        line(head,[row(.045,1.855,.52,.005),row(.098,1.875,.515,.016),row(.145,1.895,.483,.002)],3.4);
        spire(jaw,p(.124,1.611,.443),p(.181,1.707,.507),p(.169,1.814,.523),.049,ivory);
        line(head,[row(.019,1.882,.514,.014),row(.137,1.917,.49,.047),row(.225,1.949,.353,.066),row(.27,1.871,.207,.012)],0);
        for(let i=0;i<3;i++){
          const y=1.525-i*.122;
          stone(chest,p(.322-i*.046,y,.169),[.184-i*.01,.089,.138],[-.21,s*.12,s*.5],0);
        }
        // A high broken basalt shoulder opposite a low iron-bound one.
        const big=s===-1;
        stone(clav,p(.554,1.672,0),[.247,.21,.236],[0,0,-s*.237]);
        if(big)for(let i=0;i<4;i++){
          const u=.374+i*.102;
          stone(clav,p(u,1.827-i*.049,-.101+i*.042),[.122,.298-i*.028,.164],[-.334,s*.1,-s*(.18+.215*i)]);
          spire(clav,p(u-.051,1.703,.133),p(u,1.823-i*.033,.143),p(u+.107,1.941-i*.081,.092),.018,1.39);
        }
        carving(clav,p(.595,1.67,.119),[.235,big?.498:.354,.153],2,shell,s*.46,-.23);
        for(let i=0;i<2;i++){
          const y=.91+i*.226;
          arc(elbow,p(x+.012,y,.051),.197,.032,0,tau,bronze,1.414,14);
          arc(elbow,p(x+.012,y+.036,.051),.196,.012,0,tau,1.45,1.414,14);
        }
        for(let i=-1;i<=1;i++)stone(elbow,p(x+.101*i,1.024,.197-.039*abs(i)),[.059,.145,.052],[-.19,0,s*.081],0,.86);
        stone(root,p(.214,.968,.112),[.132,.093,.114],[.23,0,s*.178],bronze);
      }
    }
    return m.bake();
  }
  const root=m.joint('root',-1,[0,.95,0]);
  const waist=m.joint('waist',root,[0,1.05,0]);
  const chest=m.joint('chest',waist,[0,1.21,0]);
  const neck=m.joint('neck',chest,[0,1.766,.156]);
  const head=m.joint('mask',neck,[0,1.85,.27]);
  legs(root,.95);
  const broad=titan?1.164:wraith?.83:1;
  stone(chest,[0,1.57,-.146],[.51*broad,.397,.287],[.13,0,0],0,1.42);
  stone(root,[0,.997,-.04],[.38*broad,.19,.234],[.07,0,0],0);
  carving(chest,[0,1.423,.055],[.571*broad,1.019,.393],1,mantle,0,-.127);
  if(titan){
    // Split sternum, hung from the two sides of the rib cage.
    const heart=m.joint('heart',chest,[0,1.388,.474]);
    stone(chest,[0,1.395,.374],[.281,.282,.132],[.027,0,.76],bronze);
    stone(chest,[0,1.392,.431],[.239,.237,.112],[0,0,.75],0);
    spectral(()=>{
      carving(heart,[0,1.397,.514],[.139,.36,.12],0,skull,0,-.11);
      for(const s of [-1,1]){
        line(heart,[[s*.018,1.229,.58,.001],[s*.095,1.339,.611,.012],[s*.128,1.432,.564,.007],
          [s*.071,1.551,.555,.001]],2.31);
      }
      stone(heart,[0,1.346,.612],[.031,.073,.022],[0,0,0],1.63);
    });
    // Ragged metal tabard, layered over the pelvis.
    const belt=m.joint('tabard',root,[0,1.005,.232]);
    carving(belt,[0,.919,.273],[.182,.485,.079],2,mantle,0,-.13);
    for(let i=-2;i<=2;i++){
      const x=.059*i;
      spire(belt,[x,.869,.306],[x*1.13,.713,.339],[x*1.45,.46+.076*abs(i),.384],.047,i%2?0:bronze);
    }
    stone(neck,[0,1.95,.15],[.283,.241,.256],[-.16,0,0]);
    carving(head,[0,2.071,.394],[.231,.538,.244],0,skull,0,-.099);
    const jaw=m.joint('jaw',head,[0,1.955,.418]);
    stone(jaw,[0,1.874,.504],[.177,.078,.116],[.08,0,.05]);
    for(let i=-3;i<=3;i++){
      const x=i*.036;
      spire(jaw,[x,1.883,.591],[x,1.915,.619],[x*1.16,1.958-.016*(i%2),.633],.022,ivory);
    }
  }else carving(head,[0,1.965,.402],wraith?[.19,.53,.207]:[.223,.47,.235],0,skull,0,-.098);
  for(let i=0;i<4;i++){
    const y=1.1+i*.152;
    stone(chest,[0,y,-.435],[.089,.069,.044],[0,0,.73],bronze,.62);
    spire(chest,[0,y,-.44],[0,y+.062,-.54],[0,y+.162,-.6],.063,ivory);
  }
  for(const s of [-1,1]){
    const p=(x:number,y:number,z:number):P=>[s*x,y,z];
    const row=(x:number,y:number,z:number,r:number,d=r):Row=>[s*x,y,z,r,d];
    for(let i=0;i<3;i++){
      const y=1.568-i*.147,x=(.526-.056*i)*broad;
      line(chest,[row(x,y+.065,-.057,.068),row(x*.89,y,.206,.055),row(x*.567,y-.101,.371,.009)],wraith?ivory:bronze,rib,12);
    }
    stone(root,p(.222,1.01,.17),[.172,.093,.103],[.01,-s*.35,s*.14],bronze,.83);
    for(let i=0;i<(wraith?4:2);i++){
      const x=.117+.081*i,z=.221-.084*i;
      spire(root,p(x,1.038,z),p(x+.035,.79,z+.024),p(x+(wraith?.204:.089),wraith?.615+.053*i:.656+.04*i,z+.057),.103,i%2?bronze:0);
    }
    spire(head,p(.158,1.935,.373),p(.216,1.884,.382),p(.19,1.722,.442),.055,ivory);
    if(titan){
      const gate=m.joint('gate'+s,chest,p(.461,1.455,.221));
      for(let i=0;i<4;i++){
        const x=.556-.068*i,y=1.682-i*.131;
        line(gate,[row(x,y+.032,.115,.089),row(x-.027,y,.32,.083),row(.217-.021*i,y-.063,.489,.056),
          row(.095-.018*i,y-.167,.586,.002)],i%2?bronze:ivory,rib,16,22);
        line(gate,[row(x-.048,y+.052,.319,.014),row(.226-.022*i,y-.014,.495,.012),
          row(.131-.02*i,y-.108,.571,.001)],1.48);
      }
      // Long, recurved horns, collared in bronze at the roots.
      const horn=[row(.124,2.17,.302,.14),row(.3,2.253,.325,.127),row(.472,2.346,.311,.101),
        row(.613,2.55,.249,.072),row(.627,2.776,.193,.045),row(.526,2.966,.165,.023),row(.444,3.024,.185,.001)];
      line(head,horn,ivory,bone,22,66);
      for(let i=0;i<4;i++){
        const a=horn[i],b=horn[i+1];
        const band=(t:number,f:number):Row=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,(a[3]+(b[3]-a[3])*t)*f];
        line(head,[band(.06,1.02),band(.21,1.18),band(.31,.99)],bronze,trim,19,6);
      }
      line(head,[row(.04,2.206,.349,.103),row(.108,2.408,.336,.081),row(.207,2.571,.302,.052),
        row(.207,2.737,.207,.026),row(.18,2.808,.128,.001)],0,bone,15,24);
      line(head,[row(.018,2.158,.636,.024),row(.123,2.207,.58,.052),row(.245,2.253,.48,.053),
        row(.376,2.336,.429,.003)],bronze,trim,12,16);
      line(head,[row(.052,2.131,.62,.005),row(.107,2.15,.614,.02),row(.176,2.17,.561,.002)],3.7);
      line(head,[row(.139,1.874,.55,.043),row(.202,1.948,.628,.038),row(.239,2.071,.647,.001)],ivory,bone,14,16);
      spire(head,p(.147,2.082,.435),p(.295,2.056,.373),p(.434,2.129,.216),.073,bronze);
      // A ridged scapula protects the neck, visible from the overhead camera.
      for(let i=0;i<3;i++){
        const x=.252+i*.141;
        line(chest,[row(x,1.621,-.212,.148),row(x+.061,1.981,-.343,.123),row(x+.121,2.183,-.542,.087),
          row(x+.27,2.54-.122*i,-.758,.001)],i%2?bronze:0,bone,14,18);
      }
    }else if(wraith){
      // A split crown growing through the cranium.
      for(let i=0;i<3;i++){
        const x=.069+i*.06;
        spire(head,p(x,2.003,.388-i*.04),p(x+.066,2.157,.336-i*.064),p(x+.064+i*.057,2.428-i*.089,.273-i*.08),.061,i%2?bronze:ivory);
      }
    }else{
      const r=1;
      const horn=(x:number,y:number,z:number,d:number)=>row(.123+x*r,2+y*r,.32+z*r,d*r);
      const h=[horn(0,0,0,.111),horn(.14,.062,-.02,.096),horn(.254,.046,.067,.086),horn(.291,-.068,.164,.067),
        horn(.227,-.155,.238,.052),horn(.144,-.112,.28,.035),horn(.117,-.012,.311,.001)];
      const start=m.pos.length;
      line(head,h,ivory,bone,20,64);
      for(let n=1;n<64;n++){
        const off=start+n*60;
        for(let k=0;k<3;k++){
          const centre=(m.pos[off+k]+m.pos[off+30+k])*.5;
          for(let v=off+k;v<off+60;v+=3) m.pos[v]+=(m.pos[v]-centre)*.073*cos(n*2.49);
        }
      }
      for(let i=0;i<4;i++){
        const u=h[i],v=h[i+1];
        const b=(f:number,d:number):Row=>[u[0]+f*(v[0]-u[0]),u[1]+f*(v[1]-u[1]),u[2]+f*(v[2]-u[2]),d*u[3]];
        line(head,[b(.08,1.02),b(.18,1.12),b(.32,.96)],bronze,trim,13,4);
      }
      spire(head,p(.105,2.012,.26),p(.201,2.196,.207),p(.166,2.365,.125),.076,0);
    }

    const clav=m.joint('clav'+s,chest,p(.55*broad,1.732,.012));
    const arm=m.joint('arm'+s,clav,p(.679*broad,1.662,.012));
    const elbow=m.joint('elbow'+s,arm,p(.794*broad,1.295,.054));
    const fist=m.joint('fist'+s,elbow,p(.803*broad,.819,.341));
    const x=.794*broad;
    stone(arm,p(.676*broad,1.503,.01),[.183*broad,.32,.178],[.027,0,s*.42]);
    stone(clav,p(.679*broad,1.761,-.021),[.302*broad,.241,.264],[-.12,s*.11,-s*.3],0,1.35);
    for(let i=0;i<4;i++){
      const a=.492*broad+i*.112, y=1.897-i*.037;
      stone(clav,p(a,y,.103-i*.059),[.131,.171,.224],[-.19,s*.14,-s*(.241+i*.17)],0,.83);
      const len=(1-i*.109);
      spire(clav,p(a,y+.021,.031-i*.059),p(a+.09,y+.194*len,-.085-i*.054),
        p(a+.134+i*.053,y+(wraith?.546:.398)*len,-.169-i*.081),.102,wraith?ivory:0);
      spire(clav,p(a-.09,y-.06,.254-i*.036),p(a,y-.067,.262-i*.044),p(a+.109,y+.028,.199-i*.045),.021,.79);
    }
    if(titan){
      const soul=m.joint('captive'+s,clav,p(.854,1.813,.208));
      stone(clav,p(.841,1.827,.021),[.412,.366,.344],[.17,s*.13,-s*.37],0,1.25);
      spectral(()=>{
        carving(soul,p(.877,1.832,.286),[.268,.672,.214],0,skull,s*.424,-.217);
        for(let i=0;i<3;i++){
          const u=.74+.147*i;
          line(clav,[row(u,1.897,.06,.115),row(u+.109,2.103,.113,.092),
            row(u+.318,2.233-i*.091,.053,.056),row(u+.523,2.434-i*.162,-.158,.001)],ivory,bone,16,24);
        }
        line(soul,[row(.817,1.698,.481,.055),row(.92,1.536,.524,.043),row(.952,1.38,.43,.001)],ivory);
        line(soul,[row(1.098,1.699,.382,.053),row(1.131,1.531,.363,.04),row(1.084,1.341,.292,.001)],ivory);
      });
      for(let i=0;i<3;i++){
        const u=.61+.103*i;
        spire(clav,p(u,2.012,.245),p(u+.071,2.171,.308),p(u+.124,2.357-.074*i,.174),.079,bronze);
      }
    }else carving(clav,p(.709*broad,1.783,.158),[.294*broad,.53,.203],2,shell,s*.406,-.21);
    if(wraith){
      for(let i=0;i<3;i++){
        const x=.231+i*.115;
        spire(chest,p(x,1.77,-.19),p(x+.136,2.148,-.284),p(x+.084+i*.064,2.695-.126*i,-.401),.089,i===1?ivory:0);
      }
    }
    stone(elbow,p(x,1.293,.041),[.13,.122,.139],[0,0,0],.56,.8);
    const girth=wraith?.68:1;
    stone(elbow,p(x+.037,1.043,.194),[.248*girth,.315,.237*girth],[-.54,.06,0],0,1.22);
    for(let i=0;i<3;i++){
      const y=1.185-i*.124, z=.113+i*.075;
      line(elbow,[row(x-.147*girth,y+.031,z,.046),row(x,y-.013,z+.219*girth,.051),row(x+.223*girth,y+.016,z+.115,.064),row(x+.243*girth,y+.064,z-.09,.009)],i===1?0:bronze,bone);
      spire(elbow,p(x+.17*girth,y,z),p(x+.27*girth,y+.066,z-.035),p(x+.4*girth,y+.243-i*.045,z-.124),.078,wraith?ivory:0);
    }
    {
      const ring:P=p(x+.023,1.07,.19);
      for(const f of [-1,1]){
        const ctr:P=[ring[0],ring[1]+f*.133,ring[2]-f*.084];
        arc(elbow,ctr,.243*girth,.036,0,tau,bronze,.995,18);
        arc(elbow,ctr,.269*girth,.008,0,tau,.51,.995,18);
      }
      carving(elbow,p(x+.026,1.063,.19+.181*girth),[.184*girth,.369,.116],2,shell,s*.147,-.542);
    }
    if(titan){
      // Hooked fingers on the soul hand, a slab of slag on the striking arm.
      if(s===1)spectral(()=>{
        carving(elbow,p(x+.044,1.063,.431),[.207,.452,.103],2,mantle,.249,-.57);
        for(let i=0;i<3;i++){
          const u=x+.219+i*.022,y=.872+i*.129;
          line(elbow,[row(u,y,.287,.089),row(u+.113,y+.093,.249,.069),row(u+.194,y+.148,.113,.056),
            row(u+.232,y+.29,-.149,.001)],ivory,bone,13,15);
        }
      });
      else for(let i=-1;i<2;i++){
        const u=x+i*.132;
        stone(elbow,p(u,1.089,.403),[.099,.249,.127],[-.54,s*.14,.06],0);
        line(elbow,[row(u-.052,.902,.536,.006),row(u,.996,.552,.018),row(u-.024,1.094,.515,.014),row(u+.052,1.216,.458,.001)],1.49);
      }
    }
    // Curled knuckles on the heavy hand. The spectral hand ends in long,
    // articulated hooks that curl into the palm during the wind-up.
    stone(fist,p(x,.765,.379),[.219*girth,.166,.156],[.1,0,0]);
    const j=m.joint('fingers'+s,fist,p(x,.754,.451));
    for(let i=0;i<4;i++){
      const dx=(i-1.5)*.102*girth;
      if(titan && s===1){
        const claw=m.joint('claw'+i,j,p(x+dx,.751,.47));
        spectral(()=>line(claw,[row(x+dx,.751,.47,.069),row(x+dx*1.18,.592,.568,.059),
          row(x+dx*1.41,.391,.562,.036),row(x+dx*1.21,.293+.059*abs(i-1),.417,.001)],ivory,bone,14,18));
        continue;
      }
      const h=.58+.029*abs(i-1.5),r=wraith?.039:.062;
      stone(j,p(x+dx,.7,.489),[r,.092,.078],[.17,s*.15,0],0,.61);
      line(j,[row(x+dx,.699,.503,r),row(x+dx*1.13,h,.52,r*.9),row(x+dx*1.13,h-(wraith?.122:.031),.44,r*.71),
        row(x+dx*.89,h-(wraith?.23:-.01),.331,wraith?.001:.033)],wraith?ivory:0,bone,10);
    }
    line(fist,[row(x-.108,.813,.359,.08),row(x-.197,.729,.389,.072),row(x-.181,.657,.472,.053),row(x-.112,.637,.5,.008)],0);
  }
  if(!wraith){
    // Alternating link planes follow a catenary across each flank.
    for(const s of [-1,1]) for(let i=0;i<=14;i++){
      const f=i/14;
      arc(chest,[s*(.149+f*.527),1.136-.227*sin(PI*f)+.574*f,.369-.053*f],.035,.011,0,tau,bronze,i%2?.91:.07,9);
    }
  }
  return m.bake();
}

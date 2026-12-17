import { Shell, type P, type Row } from './scorpion-sculpt';
import { sculptHound } from './pyre-hound';
import type { EclipseKind } from './eclipse-foes';

const {sin,cos,PI}=Math, sides=[-1,1];
const steel=0, gold=1, bone=2, hide=3, cloth=4, fire=5, eye=6, black=7, plume=8, sun=9, fur=10;

// The three families share a construction vocabulary, with different
// proportions and joint trees. Coordinates below are in the bind pose (+Z).
export function sculptEclipse(kind:EclipseKind) {
  const priest=kind==='velaria', angel=kind==='saurel', bull=kind==='ormun';
  if(kind==='canPira')return sculptHound();
  const moth=kind==='polillaSepulcral', guard=kind==='penitente';
  const m=new Shell(moth||guard);
  const joint=m.joint.bind(m);
  // Lengthen the legs in bind space, before computing normals and inverse
  // binds. Keep the solar disc circular and the wings at full span.
  function finish(){
    function shape(name:string,x:number,y:number,z:number):P{
      if(moth)return name==='head'?[x*.58,1.23+(y-1.23)*.775,.101+(z-.13)*.65]:
        [name.startsWith('wing')?x:x*.754,y,z*.8];
      // Reduce the whole skull assembly about the neck, including the jaw,
      // hood, tusks and antler jewellery. Keep the wing and halo spans.
      if(name==='head'||name==='jaw'){
        if(bull)return [x*.511,2.231+(y-1.988)*.615,.322+(z-.419)*.559];
        const k=guard?.753:priest?.794:.757;
        return [x*k*.867,2.322+(y-2.076)*k,(z-.04)*k*.827+.048];
      }
      const crest=name==='halo'||name.startsWith('wing');
      const width=crest?1:bull?.817:priest?.763:.758;
      const rise=Math.min(1,y/1.12)*(bull?.19:.229);
      return [x*width,y+rise,z*(bull?.85:.83)];
    }
    for(let i=0;i<m.pos.length;i+=3){
      const bone=m.pivots[m.bones[i/3*4]];
      const [x,y,z]=shape(bone.name,m.pos[i],m.pos[i+1],m.pos[i+2]);
      m.pos[i]=x;m.pos[i+1]=y;m.pos[i+2]=z;
    }
    for(const b of m.pivots)b.at.set(...shape(b.name,b.at.x,b.at.y,b.at.z));
    return m.bake();
  }
  function path(b:number,id:number,rows:Row[],n=10,ridge=.45,steps=2*(rows.length-1)){
    m.curve(b,[170.5,170.5,0,512],rows,id,ridge,n,steps);
  }
  function hook(b:number,id:number,a:P,v:P,z:P,r:number,t=.001){
    path(b,id,[[...a,r],[...v,r*.64],[...z,t]],10,.72,6);
  }
  function oval(b:number,id:number,[x,y,z]:P,[w,h,d]:P,n=12){
    const rows:Row[]=[];
    for(let i=0;i<=6;i++){
      const v=PI*(i/6-.5);
      rows.push([x,y+h*sin(v),z,w*cos(v),d*cos(v)]);
    }
    path(b,id,rows,n,.25,6);
  }
  function arc(b:number,id:number,center:P,rx:number,ry:number,r:number,steps=30){
    const rows:Row[]=[];
    for(let i=0;i<=steps;i++){
      const a=2*PI*i/steps;
      rows.push([center[0]+rx*sin(a),center[1]+ry*cos(a),center[2],r]);
    }
    path(b,id,rows,7,.12,steps);
  }
  function jewel(b:number,x:number,y:number,z:number,r:number,id=fire){
    oval(b,gold,[x,y,z],[r,r*1.39,r*.53]);
    oval(b,black,[x,y,z+r*.26],[r*.85,r*1.22,r*.42]);
    oval(b,id,[x,y,z+r*.46],[r*.61,r*.99,r*.39]);
  }
  // Six fanned vanes form each scallop. Narrow bright spines carry
  // the outline from the shoulder down to the outer flight feathers.
  function wing(chest:number,s:number){
    const b=joint('wing'+s,chest,[s*.24,1.8,-.19]);
    path(b,steel,[[s*.19,1.67,-.17,.15],[s*.73,2.16,-.38,.145],[s*1.31,2.6,-.49,.11],[s*1.74,2.72,-.57,.004]],14,1);
    for(let row=0;row<3;row++){
      for(let i=0;i<12-row*2;i++){
        const f=i/(11-row*2),x=.31+1.03*f, y=1.76+.83*f, z=-.37-.17*f+row*.095;
        const len=(1-row*.29)*(1.19+.46*f), spread=(.15+.66*f)*len, drop=(1.12-.72*f)*len;
        const w=.149-row*.021;
        const feather=(t:number,r:number,dz=0):Row=>[s*(x+spread*(1.29*t-.29*t*t)),y-drop*t+.19*sin(PI*t),z-.45*t+.065*sin(PI*t*2)+dz,r,r*.32];
        path(b,row===1?steel:plume,[feather(0,.045),feather(.22,w),feather(.57,w*.9),feather(.81,w*.63),feather(1,.001)],10,.9,9);
        if(row===0||row===2) path(b,row===2||i%3===0?gold:black,[feather(.05,.019,.034),feather(.46,.012,.05),feather(.95,.001,.016)],6,.1,5);
        if(!row && i%2===0) path(b,sun,[feather(.62,.012,.047),feather(.76,.008,.043),feather(.97,.001,.01)],6,0,4);
      }
    }
    for(let j=0;j<6;j++){
      const x=.48+j*.177,y=2+j*.136;
      hook(b,j%2?gold:steel,[s*x,y,-.28],[s*(x+.19),y+.17,-.29],[s*(x+.33),y+.48,-.42],.094);
    }
  }
  function sunWheel(chest:number){
    const c:P=[0,2.22,-.32], b=joint('halo',chest,c);
    arc(b,gold,c,.629,.629,.04,64);
    arc(b,sun,c,.573,.573,.009,64);
    arc(b,gold,c,.457,.457,.016,54);
    for(let i=0;i<32;i++){
      const a=i*PI/16;
      const ray=(r:number,z:number):P=>[sin(a)*r,2.22+cos(a)*r,z];
      hook(b,i%2?sun:gold,ray(.59,-.32),ray(.689,-.325),ray(i%4===0?1:i%2?.736:.855,-.37),i%2?.012:.046);
      if(!(i%4))oval(b,eye,ray(.63,-.273),[.028,.028,.021],8);
    }
  }
  function face(head:number){
    // A deep socket, individual teeth and a long broken cheekbone.
    const shell=priest?bone:gold;
    oval(head,black,[0,2.075,.087],[.161,.212,.159]);
    path(head,shell,[[0,2.081,.092,.144,.148],[0,2.185,.066,.179,.183],[0,2.276,.031,.144,.146],[0,2.321,0,.011]],18,.63);
    path(head,shell,[[0,2.19,.217,.035],[0,2.061,.265,.023],[0,1.991,.296,.04,.023],[0,1.968,.294,.003]]);
    for(const s of sides){
      hook(head,eye,[s*.023,2.062,.246],[s*.078,2.081,.248],[s*.136,2.098,.201],.017,.006);
      hook(head,shell,[s*.008,2.106,.262],[s*.118,2.141,.219],[s*.21,2.191,.089],.043);
      hook(head,shell,[s*.155,2.088,.152],[s*.121,2.007,.215],[s*.045,1.91,.224],.041);
      for(let i=0;i<4;i++){
        const x=s*(.012+i*.021),z=.246-i*.005;
        hook(head,shell,[x,1.968,z],[x,1.93,z+.008],[x,1.9-(priest?.009:.048)*cos(i*.86),z],.012,.005);
      }
      if(priest){
        path(head,bone,[[s*.132,2.16,.02,.079],[s*.36,2.37,.02,.074],[s*.49,2.516,-.046,.051],[s*.458,2.75,-.084,.035],[s*.582,3.05,-.158,.001]],14,1.5,20);
        for(let i=0;i<3;i++){
          const x=.346+i*.064,y=2.36+.158*i;
          hook(head,bone,[s*x,y,-.025],[s*(x+.2),y+.095,-.034],[s*(x+.32),y+.39,.057],.045);
          hook(head,gold,[s*x,y,.007],[s*(x-.07),y+.152,.04],[s*(x-.09),y+.264,.102],.027);
        }
        path(head,gold,[[s*.63,2.52,.03,.006],[s*.64,2.36,.03,.007],[s*.63,2.195,.04,.006]]);
        jewel(head,s*.63,2.156,.04,.041);
      }else if(angel){
        for(let i=0;i<3;i++){
          hook(head,i===1?steel:gold,[s*.123,2.132+i*.036,.113],[s*(.225-i*.053),2.296,.036],[s*(.338-i*.12),2.5+i*.085,-.087],.054);
        }
      }
    }
    jewel(head,0,2.207,.226,.05);
    if(priest) {
      for(const s of sides)for(let i=0;i<7;i++){
        const x=.163+.022*i, z=.056-i*.026;
        path(head,i%3?black:plume,[[s*.124,2.26,z,.038],[s*x,2.006,z+.012,.047],[s*(x+.03),1.78,z-.045,.044],[s*(x+.136),1.328-.073*i,z-.166,.003]],9,1.26);
      }
    }
    if(!guard)return;
    path(head,cloth,[[0,1.856,-.09,.291,.196],[0,2.06,-.068,.23,.216],[0,2.262,.017,.236,.265],[0,2.45,-.046,.138,.14],[0,2.63,-.24,.012]],22,1.3,16);
    for(const s of sides) path(head,gold,[[0,2.34,.239,.023],[s*.177,2.23,.21,.018],[s*.203,2.041,.181,.022],[s*.275,1.826,.126,.012]]);
  }
  // Suspended, uneven panels of pleated cloth, with embroidered hems.
  function vestment(hips:number){
    const count=priest?21:13;
    for(let i=0;i<count;i++){
      const a=i*2*PI/count, long=priest?1.135+.198*cos(i*4):.771+.24*cos(i*4);
      const b=joint('hem'+i,hips,[sin(a)*.246,1.192,cos(a)*.19]);
      const row=(t:number,w:number,offset=0):Row=>{
        const r=.219+.14*t+(priest?.115:.018)*t*t+offset;
        return [r*sin(a+.113*t*t),1.242-t*long,(.19+.155*t+offset)*cos(a)-t*t*(priest?.28:.145),w,w*.54];
      };
      path(b,i%4===0?plume:cloth,[row(0,.108),row(.43,.133),row(.84,.073),row(1,.002)],11,.96,10);
      if(i%2===0)path(b,gold,[row(.12,.009,.082),row(.68,.009,.073),row(1,.001)],6,.2,6);
    }
  }
  function shield(b:number,s:number){
    const x=.501*s;
    path(b,steel,[[x,.26,.56,.012],[x,.71,.584,.29,.057],[x,1.36,.548,.35,.093],[x,1.61,.533,.248,.056],[x,1.807,.541,.002]],16,.9);
    for(const j of sides){
      path(b,gold,[[x,.266,.57,.011],[x+j*.283,.74,.611,.026],[x+j*.34,1.356,.565,.029],[x+j*.26,1.58,.567,.027],[x,1.792,.56,.008]]);
      for(let i=0;i<4;i++){
        const y=.852+i*.154;
        hook(b,gold,[x,y,.658],[x+.157*j,y+.09,.642],[x+.26*j,y+.205,.61],.019);
      }
    }
    path(b,gold,[[x,.35,.592,.006],[x,1.185,.677,.052,.019],[x,1.79,.559,.006]]);
    jewel(b,x,1.226,.676,.098);
  }
  function muzzle(head:number,y:number,z:number,w:number){
    const p=(x:number,h:number,d:number):P=>[x*w,y+h*w,z+d*w];
    const size=(x:number,h:number,d:number):P=>[x*w,h*w,d*w];
    oval(head,hide,p(0,0,0),size(.294,.304,.304),16);
    path(head,bone,[[...p(0,.222,-.16),.203*w,.156*w],[...p(0,.21,.12),.268*w,.147*w],[...p(0,.083,.29),.134*w,.128*w],[...p(0,-.047,.478),.197*w,.093*w],[...p(0,-.102,.548),.119*w,.015*w]],16,1,13);
    const jaw=joint('jaw',head,p(0,-.087,.166));
    path(jaw,hide,[[...p(0,-.051,.071),.186*w],[...p(0,-.21,.26),.178*w,.066*w],[...p(0,-.203,.47),.133*w,.073*w],[...p(0,-.18,.5),.01]]);
    for(const s of sides){
      const q=(x:number,h:number,d:number)=>p(x*s,h,d);
      oval(head,black,q(.103,-.053,.514),size(.038,.033,.039));
      oval(head,black,q(.167,.044,.253),size(.106,.065,.05));
      hook(head,eye,q(.097,.019,.304),q(.174,.056,.323),q(.242,.091,.262),.023*w,.009*w);
      hook(head,bone,q(.054,.081,.296),q(.216,.122,.279),q(.316,.211,.077),.064*w);
      hook(head,bone,q(.25,.049,.16),q(.251,-.048,.244),q(.191,-.11,.333),.061*w);
      for(let i=0;i<5;i++){
        const d=.261+i*.057, r=.171-.009*i;
        hook(head,bone,q(r,-.07,d),q(r,-.134,d+.021),q(r-.024,i===3?-.258:-.176,d+.015),w*(i===3?.037:.022));
      }
      hook(jaw,bone,q(.144,-.226,.381),q(.211,-.141,.472),q(.229,.022,.509),.05*w);
      {
        path(head,bone,[[...q(.168,.163,.036),.154],[...q(.481,.107,-.014),.132],[...q(.704,.243,.036),.106],[...q(.769,.561,.162),.062],[...q(.622,.805,.387),.001]],16,2.1,32);
        for(let i=0;i<5;i++){
          const a=i*.19;
          const x=.302+.376*a;
          path(head,i%2?gold:steel,[[...q(x-.022,.123+.089*a*a,.009),.171-.026*a],[...q(x,.123+.089*a*a,.009),.188-.026*a],[...q(x+.024,.123+.089*a*a,.009),.166-.026*a]],18,.19);
        }
        hook(head,black,q(.184,.282,-.069),q(.324,.447,-.186),q(.248,.628,-.382),.095);
      }
    }
    arc(head,gold,p(0,-.177,.561),.082,.093,.015);
    for(const s of sides){
      hook(head,steel,p(.03*s,.36,.131),p(.093*s,.242,.319),p(.018*s,.039,.421),.049*w);
      for(let i=0;i<4;i++){
        const t=.036*i;
        hook(head,black,p((.203+t)*s,.05,-.021),p((.319+t)*s,-.033,-.041),p((.384+t)*s,-.305+t,-.242),.062*w);
      }
    }
  }

  function limb(hips:number,s:number){
    const tag=String(s);
    const x=s*(bull?.318:.217), y=1.1, z=0;
    const bend=bull?.217:.147, w=bull?.153:.108;
    const leg=joint('leg'+tag,hips,[x,y,z]), knee=joint('knee'+tag,leg,[x,y*.54,z+bend]);
    path(leg,bull?hide:black,[[x,y+.11,z,w*.76],[x,y*.84,z,w*1.23],[x,y*.63,z+bend,w],[x,y*.51,z+bend,w*.69]],14,1);
    path(knee,steel,[[x,y*.594,z+bend,w*.81],[x,y*.43,z+.037,w],[x,y*.262,z-.06,w*.62],[x,.084,z+.051,w*.72]],12,.89);
    oval(knee,bull?bone:gold,[x,y*.54,z+bend+w*.54],[w*.75,w*.92,w*.65]);
    if(bull){
      // Pointed greaves and split hoof caps echo the brass on the horns.
      path(knee,steel,[[x,.714,.266,.014],[x,.521,.228,.146,.094],[x,.377,.137,.113,.061],
        [x,.212,.066,.015]],14,1.14);
      for(const side of sides)hook(knee,gold,[x,.673,.291],[x+.097*side,.503,.296],[x,.23,.113],.014);
    }
    const foot=joint('foot'+tag,knee,[x,.133,z+.041]);
    if(bull){
      for(const j of sides){
        const u=x+.076*j;
        path(foot,steel,[[u,.009,.15,.086,.169],[u,.039,.153,.088,.172],[u,.154,.091,.068,.126],[x,.242,.016,.062,.07]],15,.64);
        hook(foot,bone,[u,.165,.154],[u,.084,.266],[u,.021,.344],.052);
      }
      return;
    }
    oval(foot,black,[x,.11,z+.076],[w*.94,.11,w*1.33]);
    for(let i=-1;i<=1;i++){
      const u=x+i*w*.51;
      hook(foot,steel,[u,.123,z+.091],[u,.112,z+w*1.45],[u,.026,z+w*1.96],w*.458);
    }
  }
  function arm(chest:number,s:number){
    const x=(bull?.58:priest?.397:.442)*s,w=bull?.16:priest?.064:.095;
    const shoulder=joint('arm'+s,chest,[x,1.725,0]);
    const fore=joint('fore'+s,shoulder,[x*1.28,1.289,.04]);
    path(shoulder,bull?hide:steel,[[x,1.851,0,w*.64],[x*1.13,1.613,0,w*1.17],[x*1.19,1.433,-.05,w],[x*1.28,1.218,.068,w*.7]],14,1.3);
    const radius=bull?.244:priest?.128:.174;
    for(let i=0;i<3;i++){
      const y=1.69+i*.109, u=x*(1.22-i*.115), r=radius*(1-i*.071);
      path(shoulder,steel,[[u,y-.053,0,r*.81],[u,y,0,r],[u,y+.103,0,r*.79],[u,y+.19,0,.012]],16,1.3);
      path(shoulder,priest?bone:gold,[[u,y-.039,0,r*1.045],[u,y-.004,0,r*1.124],[u,y+.018,0,r*1.065]],18,.16);
      if(bull||angel)hook(shoulder,bull?bone:gold,[u+s*r*.53,y+.06,.016],[u+s*r*1.29,y+.15,-.018],[u+s*r*1.92,y+.258+i*.056,-.131],r*.292);
    }
    const hx=x*1.19, hy=bull?.714:.867;
    path(fore,priest?bone:steel,[[x*1.28,1.326,.024,w*.71],[x*1.315,1.17,.099,w*1.18],[hx,hy+.129,.264,w*.74],[hx,hy,.29,w*.65]],14,1.2);
    for(let i=0;i<3;i++) {
      const t=i*.23, r=w*(1.417-.46*t),u=x*(1.315-.125*t),y=1.176-(1.176-hy)*t,z=.106+t*.21;
      path(fore,i===1?fire:gold,[[u,y-.033,z,r*.91],[u,y,z,r],[u,y+.027,z,r*.91]],16,.12);
    }
    const hand=joint('hand'+s,fore,[hx,hy,.294]);
    oval(hand,bull?hide:steel,[hx,hy,.295],[w*1.08,w*1.11,w*.91]);
    for(let i=0;i<5;i++){
      const u=hx+s*(i-2)*w*.395, z=.324+w*(1-.146*Math.abs(i-2)), len=(bull?.224:guard?.172:.255)-.023*Math.abs(i-2);
      const tip=u+(i-2)*.028*s;
      path(hand,priest||bull?bone:gold,[[u,hy,z-.025,w*.252],[tip,hy-len*.404,z+.061,w*.211],
        [tip-s*.017,hy-len*.833,z+.095,w*.129],[u-.044*s,hy-len,z+.043,.001]],9,.75,8);
    }
    if(guard&&s===1)shield(fore,s);
    if(priest) {
      const lantern=joint('censer'+s,hand,[hx,hy-.22,.47]);
      for(const j of sides)path(lantern,gold,[[hx,hy-.193,.461,.009],[hx+j*.112,hy-.46,.47,.008],[hx,hy-.625,.47,.007]]);
      jewel(lantern,hx,hy-.46,.479,.088,eye);
    }
  }

  if(moth){
    const body=joint('hips',-1,[0,1.14,0]);
    const head=joint('head',body,[0,1.25,.137]);
    path(body,plume,[[0,.646,-.36,.017],[0,.896,-.205,.119],[0,1.173,0,.176],[0,1.322,.084,.144],[0,1.4,.146,.001]],14,1.2);
    oval(head,bone,[0,1.26,.16],[.154,.162,.153]);
    for(const s of sides){
      hook(head,black,[s*.022,1.236,.292],[s*.072,1.256,.293],[s*.167,1.297,.252],.042,.016);
      hook(head,eye,[s*.024,1.231,.333],[s*.088,1.26,.323],[s*.143,1.292,.292],.012);
      hook(head,bone,[s*.087,1.182,.232],[s*.092,1.051,.333],[s*.024,1.01,.397],.047);
      hook(head,gold,[s*.064,1.378,.162],[s*.157,1.658,.174],[s*.376,1.713,.125],.024);
      const b=joint('wing'+s,body,[s*.104,1.176,-.024]);
      // Split upper sails, trailing swallowtails and prominent false eyes.
      for(const lower of [false,true]){
        const y=lower?.927:1.415,x=lower?.63:.779,d=lower?-.19:-.094;
        path(b,plume,[[s*.071,1.18,0,.068],[s*x*.6,(y+1.18)*.5,d*.56,.062,.26],[s*x,y,d,.057,lower?.243:.295],[s*x*1.46,lower?.516:1.838,d-.087,.008,.069],[s*x*1.49,lower?.224:1.993,d-.14,.001]],21,.73,16);
        for(let i=-2;i<=2;i++){
          const t=i*.109;
          hook(b,i===2||i===-2?gold:black,[s*.095,1.18,.044],[s*x,y+t,d+.068],[s*x*1.476,lower?.377+t*.22:1.896+t*.37,d-.092],.012,.006);
        }
        const center:P=[x*s,y,d+.09];
        oval(b,black,center,[.128,.169,.028]);
        arc(b,gold,[x*s,y,d+.102],.124,.151,.016,20);
        arc(b,fire,[x*s,y,d+.119],.074,.096,.019,18);
        oval(b,eye,[x*s,y,d+.13],[.028,.059,.017]);
      }
      for(let i=0;i<3;i++)hook(body,steel,[s*.091,1.212-i*.085,.045],[s*(.215+.043*i),1.112-i*.1,.155],[s*.125,.913-.112*i,.252],.023);
    }
    return finish();
  }

  const hips=joint('hips',-1,[0,1.117,0]);
  const chest=joint('chest',hips,[0,1.328,.002]);
  const head=joint('head',chest,[0,1.934,bull?.26:.021]);
  const w=bull?.55:priest?.234:.344, d=bull?.391:priest?.193:.263;
  path(chest,bull?hide:black,[[0,1.005,0,w*.42,d*.6],[0,1.291,0,w*.448,d*.63],[0,1.698,0,w,d],[0,1.857,0,w*.946,d*.886],[0,2.008,-.065,w*.335,d*.57]],22,.82,16);
  if(!bull)vestment(hips);
  if(angel)sunWheel(chest);
  if(bull){
    muzzle(head,1.988,.419,1.08);
    // Sloped trapezius and a ragged mane under the smaller head. The
    // mantle moves with the sternum while the skull can dip to charge.
    path(chest,hide,[[0,1.75,-.169,.358,.271],[0,1.935,-.124,.294,.292],
      [0,2.039,.035,.226,.206],[0,2.061,.272,.183,.167],[0,2.048,.36,.111]],19,1.19,15);
    for(const s of sides){
      for(let i=0;i<12;i++){
        const a=i/11,x=.134+.208*a,y=2.052-.167*a,z=.253-.428*a;
        hook(chest,i%3?fur:steel,[s*x,y,z],[s*(x+.071),y+.107,z-.097],
          [s*(x+.131),y+.203+.064*sin(i*4.6),z-.254],.073);
        hook(chest,fur,[s*x,y-.038,z],[s*(x+.072),y-.124,z+.031],
          [s*(x+.066),y-.293-.064*sin(i*3.6),z+.068],.068);
      }
      for(let i=0;i<5;i++){
        const a=.038*i;
        hook(head,fur,[s*a,1.82,.683],[s*(a+.014),1.71,.672],[s*(a+.033),1.514+a,.586],.048);
      }
    }
  }
  else{
    path(chest,steel,[[0,1.869,0,.165,.126],[0,1.996,.01,.099,.095],[0,2.071,.025,.093,.092]],12);
    face(head);
  }
  for(const s of sides){
    if(angel)wing(chest,s);
    if(!priest)limb(hips,s);
    arm(chest,s);
    for(let i=0;i<6;i++){
      const r=w*(.982-.087*i),y=1.823-i*.102,z=d*(.957-.065*i);
      path(chest,priest||bull?bone:steel,[[s*r*.65,y+.035,-z*.82,.068],[s*r,y,0,.048],[s*r*.749,y-.041,z*.774,.048],[s*r*.21,y-.107,z+.039,.04],[0,y-.096,z+.066,.01]],12,1.1,12);
      path(chest,bull||priest?fire:gold,[[s*r*.962,y-.04,.01,.011],[s*r*.76,y-.093,z*.82,.016],[s*r*.25,y-.162,z+.021,.009],[0,y-.175,z+.069,.003]],7,.2,7);
    }
    if(bull){
      for(let i=0;i<4;i++){
        const u=.197+i*.076;
        path(hips,i%2?cloth:steel,[[s*u,1.243,.193,.074],[s*u,1.052,.252,.102],[s*u*1.09,.841,.218,.092],[s*(u+.049),.651+.069*i,.214,.001]],10,1);
      }
    }
    if(bull)for(let i=0;i<4;i++){
      hook(chest,black,[s*.19,1.858-i*.083,-.176],[s*.32,2.218-i*.123,-.389],[s*.477,2.46-i*.122,-.642],.139);
    }
    // Pointed belt plates tuck into the split cloth, overlapping the hip.
    for(let i=0;i<3;i++){
      const u=(.145+i*.079)*s,z=.231-i*.036;
      path(hips,i===1?gold:steel,[[u*.79,1.265,z,.043],[u,1.179,z+.015,.069,.043],[u*1.064,1.08,z+.029,.058,.042],[u*1.28,.947+i*.046,z+.053,.001]]);
    }
    if(angel||guard){
      path(chest,gold,[[.03*s,1.505,d+.155,.01],[.147*s,1.648,d+.129,.02],[.113*s,1.76,d+.071,.019],[.259*s,1.893,d+.063,.001]]);
      for(let i=0;i<4;i++){
        const u=.182+.037*i;
        hook(chest,gold,[s*u,1.72+i*.026,d+.069],[s*(u+.054),1.847+i*.027,d+.035],[s*(u+.124),2.034+i*.041,.072],.024);
      }
    }
    // Draped votive chains converge under the breastplate.
    for(let i=0;i<11;i++){
      const t=i/10;
      oval(chest,gold,[s*w*t,1.243+.303*t*t,.242+.073*sin(PI*t)-.158*t*t],[.023,.026,.021],7);
    }
  }
  jewel(chest,0,1.624,d+.085,bull?.121:.095);
  jewel(hips,0,1.154,.277,.071);
  return finish();
}

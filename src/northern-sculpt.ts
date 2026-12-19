// All coordinates are in bind space facing +Z. Sweep the actual strokes
// through the skin so the seals also break the silhouette in profile.
import { Shell, type P, type Row } from './scorpion-sculpt';
import type { NorthernBoss } from './northern-bosses';

const {sin,cos,PI}=Math, sides=[-1,1];
const steel=0,gold=1,bone=2,hide=3,silk=4,fire=5,eye=6,black=7,web=11,opal=12;

class Engraving extends Shell {
  path(b:number,id:number,rows:Row[],n=10,flute=.5,steps=(rows.length-1)*2){
    this.curve(b,[170.5,170.5,0,512],rows,id,flute,n,steps);
  }
  thorn(b:number,id:number,a:P,c:P,d:P,w:number,end=.002){
    this.path(b,id,[[...a,w],[...c,.65*w],[...d,end]],10,.7,7);
  }
  gem(b:number,id:number,[x,y,z]:P,w:number,h:number,d:number){
    const rows:Row[]=[];
    for(let j=0;j<=8;j++){
      const a=PI*(j/8-.5);
      rows.push([x,y+sin(a)*h,z,cos(a)*w,cos(a)*d]);
    }
    this.path(b,id,rows,w<.052?9:16,.16,w<.052?5:8);
  }
  // Parametric surfaces for forms with an asymmetric edge (wing scallops
  // and the bevel of a hooked sword). Share the same UVs and bone indices.
  sheet(b:number,id:number,n:number,k:number,point:(u:number,v:number)=>P){
    for(let j=0;j<=k;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/k,q=this.pos.length/3;
      this.pos.push(...point(u,v));
      this.mask.push(id,.8+.2*sin(PI*u),v);
      this.uv.push(u,v);
      this.bones.push(b,0,0,0);
      if(i&&j)this.indices.push(q-n-2,q-n-1,q,q-n-2,q,q-1);
    }
  }
  // Suspended relics. Alternate the planes of consecutive links and end
  // each chain with a spike or a shard of the creature's soul.
  votive(b:number,[x,y,z]:P,l:number,stone=false){
    const n=Math.ceil(l/.074),r=l/n;
    for(let i=0;i<n;i++){
      const rows:Row[]=[];
      for(let a=0;a<=8;a++){
        const q=PI*a/4,h=.3*r*sin(q);
        rows.push([x+(i%2?.26:1)*h,y-r*(i+.51+.64*cos(q)),z+(i%2?1:.26)*h,.007]);
      }
      this.path(b,i%3?gold:steel,rows,5,0,8);
    }
    this.thorn(b,stone?opal:bone,[x,y-l+.04,z],[x,y-l-.052,z+.027],[x,y-l-.212,z+.004],.046);
    this.gem(b,fire,[x,y-l-.031,z+.061],.014,.032,.011);
  }
  // Raised calligraphy. The eye uses a lozenge, the reaper a crossing,
  // and the jagged slash is repeated on both thunder wings.
  seal(b:number,glyph:'X'|'◇'|'ϟ',at:P,u:P,v:P,r:number){
    const strokes=glyph==='X'?[[[-1,1],[1,-1]],[[1,1],[-1,-1]]]:
      glyph==='◇'?[[[0,1],[1,0],[0,-1],[-1,0],[0,1]],[[0,.45],[0,-.45]]]:
      [[[.66,1],[-.74,-.07],[.57,.12],[-.68,-1]]];
    for(const stroke of strokes) for(let i=1;i<stroke.length;i++){
      const lift=([x,y]:number[],w:number,d:number):Row=>[at[0]+x*u[0]+y*v[0],at[1]+x*u[1]+y*v[1],at[2]+x*u[2]+y*v[2]+d,w];
      for(const id of [gold,fire]){
        const w=id===gold?r*1.8:r,d=id===fire?r*1.3:0;
        this.path(b,id,[lift(stroke[i-1],w,d),lift(stroke[i],w,d)],8,0,2);
      }
    }
  }
}

// A swept keel carries overlapping armour, then narrows into the tail.
// The flight membranes fold around a separate wrist outside each elbow.
function stormDragon(m:Engraving,body:number){
  m.path(body,hide,[[0,1,-1.26,.05],[0,1.16,-.8,.28,.35],[0,1.27,0,.456,.416],[0,1.43,.32,.395,.413],[0,1.7,.48,.23]],24,1,16);
  const tail=m.joint('tail',body,[0,1.12,-.72]);
  m.path(tail,steel,[[0,1.15,-.7,.31],[0,.9,-1.28,.207],[.19,.59,-1.96,.13],[.64,.64,-2.53,.085],[.93,1.1,-2.92,.01]],16,1.4,24);
  for(let j=0;j<8;j++){
    const t=j/7,x=.61*t*t,z=-.88-1.64*t,y=1.35-.68*sin(1.77*t);
    m.thorn(tail,j%2?gold:opal,[x,y,z],[x,y+.2,z-.12],[x+.056,y+.27,z-.34],.097-.06*t);
  }
  const neck=m.joint('neck',body,[0,1.41,.25]);
  m.path(neck,steel,[[0,1.38,.28,.35],[0,1.65,.45,.29],[0,2,.37,.197],[0,2.25,.53,.21],[0,2.31,.73,.18]],20,1.1,16);
  for(let j=0;j<7;j++){
    const t=j/6,y=1.31+t*.9,z=.36+.09*sin(t*6),w=.36-.175*t;
    m.path(neck,j===2?gold:bone,[[0,y+.15,z+w*.64,.05,.038],[0,y+.07,z+w*.78,w,.104],[0,y-.02,z+w*.91,w*.83,.1],[0,y-.13,z+w,.009,.01]],14,.92);
    m.thorn(neck,opal,[0,y,z-w*.64],[0,y+.17,z-w-.12],[0,y+.27,z-w-.32],.095);
  }
  const head=m.joint('head',neck,[0,2.25,.57]);
  const jaw=m.joint('jaw',head,[0,2.23,.73]);
  m.path(head,steel,[[0,2.34,.42,.07],[0,2.396,.68,.316,.254],[0,2.35,.96,.266,.16],[0,2.29,1.26,.134,.098],[0,2.29,1.37,.15,.096],[0,2.24,1.43,.027]],24,1.2,18);
  m.path(jaw,black,[[0,2.21,.61,.12],[0,2.155,.85,.23,.11],[0,2.14,1.25,.14,.068],[0,2.18,1.386,.04]],16,.6);
  m.path(jaw,fire,[[0,2.215,.763,.043],[0,2.221,.966,.172,.028],[0,2.197,1.326,.076,.017]],10,.1);
  m.thorn(head,gold,[0,2.354,1.39],[0,2.53,.86],[0,2.87,.34],.068);
  for(const s of sides){
    m.path(head,bone,[[s*.156,2.453,.816,.136],[s*.41,2.625,.479,.12],[s*.487,2.85,.245,.082],[s*.435,3.14,.058,.055],[s*.58,3.39,-.277,.002]],16,1.35,23);
    m.thorn(head,steel,[s*.15,2.415,.782],[s*.45,2.694,.396],[s*.624,3.158,.078],.087);
    // Barbed whiskers sweep behind the jaw. A second line of bony
    // spines breaks up the smooth border between the neck and the wings.
    for(let j=0;j<6;j++){
      const a=j/5;
      m.thorn(head,j%2?steel:bone,[s*.183,2.336-a*.129,.84],[s*(.392-.084*a),2.38-.28*a,.588],[s*(.83-.25*a),2.64-.71*a,.034],.064);
      m.thorn(neck,steel,[s*.19,1.46+.123*j,.32],[s*.38,1.631+.123*j,.183],[s*(.65-.046*j),1.82+.123*j,-.13],.079);
    }
    m.thorn(jaw,bone,[s*.069,2.132,1.262],[s*.117,2.016,1.093],[s*.147,1.862,.862],.056);
    m.thorn(head,gold,[s*.21,2.31,.85],[s*.54,2.46,.53],[s*.73,2.76,.21],.096);
    m.thorn(head,fire,[s*.123,2.366,1.224],[s*.266,2.402,1.09],[s*.333,2.458,.914],.029,.008);
    m.thorn(head,eye,[s*.108,2.359,1.205],[s*.251,2.405,1.064],[s*.311,2.434,.934],.042,.021);
    for(let j=0;j<4;j++){
      const y=1.04+.156*j,w=.29+j*.043;
      m.thorn(body,steel,[s*.068,y-.1,.542],[s*w,y+.02,.366],[s*(w+.3),y+.24,.018],.129);
      m.thorn(body,gold,[s*.046,y-.156,.577],[s*w,y-.055,.446],[s*(w+.293),y+.236,.025],.029);
    }
    m.thorn(head,gold,[s*.105,2.401,1.172],[s*.292,2.462,.976],[s*.441,2.617,.67],.052);
    m.gem(head,black,[s*.098,2.337,1.36],.034,.022,.046);
    for(let i=0;i<6;i++){
      const z=1.34-i*.066,x=s*(.109+i*.016);
      m.thorn(head,bone,[x,2.25,z],[x,2.19,z],[x,2.15-(i===1?.075:0),z-.028],.026);
    }
    for(let i=0;i<5;i++){
      const y=1.24+i*.144,w=.52-i*.065;
      m.thorn(body,steel,[s*w*.68,y,.21],[s*w,y+.16,.056],[s*w*1.35,y+.36,-.22],.168-i*.016);
    }
    const leg=m.joint('leg'+s,body,[s*.28,1.24,-.39]);
    m.path(leg,steel,[[s*.21,1.32,-.35,.16],[s*.412,1,-.17,.222],[s*.429,.77,-.43,.1],[s*.49,.52,-.13,.083],[s*.48,.485,0,.12]],14,1.1);
    for(let j=-1;j<=1;j++)m.thorn(leg,bone,[s*.48,.51,-.04],[s*.48+j*.08,.46,.103],[s*.48+j*.09,.29,.21],.048);
    // Raptorial forelimbs tucked under the wing roots.
    const claw=m.joint('claw'+s,body,[s*.354,1.462,.185]);
    m.path(claw,steel,[[s*.32,1.476,.206,.142],[s*.656,1.16,.09,.112],[s*.775,.874,.365,.083],[s*.812,.729,.616,.114]],14,1.1);
    for(let j=-1;j<=1;j++){
      const x=s*(.826+j*.083);
      m.path(claw,bone,[[s*.79,.817,.534,.054],[x,.742,.747,.041],[x,.563,.886,.027],[x-s*.064,.462,.769,.002]],9,.92);
      m.thorn(claw,steel,[s*.677,1.11+.069*j,.16],[s*.842,1.194+.069*j,.083],[s*(.953+.055*j),1.28+.069*j,-.142],.053);
    }
    const arm=m.joint('arm'+s,body,[s*.34,1.55,-.035]);
    m.path(arm,steel,[[s*.26,1.51,0,.196],[s*.76,1.92,-.24,.13],[s*1.03,2.52,-.07,.118],[s*1.18,2.88,.23,.006]],14,1.2);
    const wing=m.joint('wing'+s,arm,[s*1.03,2.52,-.07]);
    // Join neighbouring fingers with a bowed sail. Both seams sample
    // the same curves as the ribs, including when the wrist rotates.
    const sail=(t:number,a:number):P=>[s*(1.03+(-.64+t*2.55)*a),2.52+(-1.91+t*t*1.64)*a+(.46+.27*t)*sin(PI*a),-.07+(-.79+t*.62)*a];
    m.path(wing,bone,[[s*.92,2.381,-.1,.093],[s*1.177,2.802,.016,.082],[s*1.229,3.122,-.032,.058],[s*1.138,3.38,.103,.001]],14,1.1);
    for(let j=0;j<6;j++){
      const x=1.269+j*.192,y=2.729+.41*sin(.5+j*.465);
      const base=sail(1,(x-1.03)/1.91);
      m.thorn(wing,steel,base,[s*(x+.064),base[1]+.147,-.13],[s*(x+.23),y+.3,-.19],.063);
    }
    for(let j=0;j<6;j++){
      const t=j/5;
      if(j<5)m.sheet(wing,web,34,16,(u,v)=>{
        const bow=sin(PI*u),notch=bow*(.18+.079*sin(27*u+j)+.086*sin(48*u));
        const p=sail((j+u)/5,v*(1-notch*v**5));
        p[2]-=bow*sin(v*PI)*.115;
        return p;
      });
      const vane=(a:number,r:number):Row=>[...sail(t,a),r,r*.87];
      m.path(wing,steel,[vane(0,.1),vane(.36,.078),vane(.75,.053),vane(1.09,.002)],10,1,11);
      const vein=(a:number,r:number):Row=>{const p=vane(a,r);p[2]+=.085;return p;};
      m.path(wing,fire,[vein(.21,.024),vein(.43,.019),vein(.94,.006)],7,.1,8);
    }
    for(let j=0;j<2;j++){
      m.path(wing,j?gold:steel,Array.from({length:13},(_,i):Row=>{
        const p=sail(1,i/12);p[1]+=.063*j;
        return [...p,(j?.033:.107)*(1-i/13)];
      }),12,1.2,18);
    }
    m.votive(wing,[s*1.086,2.491,.056],.394);
    m.seal(wing,'ϟ',[s*1.581,2.122,-.183],[s*.105,.057,0],[0,.403,.107],.015);
  }
}

// A nautilus shell opening into a single luminous iris. Each of the eight
// arms curls around its own pivot and carries a line of porcelain suckers.
function oracle(m:Engraving,body:number){
  m.gem(body,black,[0,1.72,0],.8,.787,.589);
  const iris=m.joint('iris',body,[0,1.78,.49]);
  m.gem(iris,fire,[0,1.78,.47],.44,.397,.242);
  m.gem(iris,black,[0,1.78,.651],.135,.348,.084);
  m.gem(iris,eye,[-.109,1.922,.719],.054,.068,.018);
  for(let i=0;i<26;i++){
    const a=i*PI/13;
    const ray=(r:number,z:number):P=>[r*cos(a),1.78+r*sin(a),z];
    m.thorn(body,i%4?gold:bone,ray(.535,.375),ray(.436,.525),ray(i%4?.35:.29,.615),.047);
    m.thorn(iris,eye,ray(.344,.586),ray(.297,.648),ray(.165,.693),.011);
  }
  const shell=m.joint('shell',body,[0,1.81,-.28]);
  for(let j=-4;j<=4;j++){
    const a=j*.302,c=cos(a),s=sin(a),h=.98+.52*cos(a*1.67)+(j%2===0?.13:0);
    const fan=(r:number,z:number,w:number,d=w):Row=>[s*r,1.81+c*r,z,w,d];
    m.path(shell,web,[fan(.37,-.46,.108),fan(.93,-.35,.183,.07),fan(h*.88,-.174,.166,.05),fan(h,-.08,.006)],14,.89,11);
    m.path(shell,j%2?bone:steel,[fan(.47,-.26,.112),fan(.92,-.18,.09),fan(h,-.052,.032),fan(h+.145,.086,.002)],10,1.25,10);
    m.path(shell,gold,[fan(.65,-.149,.036),fan(.93,-.076,.025),fan(h,-.006,.002)]);
    m.gem(shell,fire,[s*(h-.09),1.81+c*(h-.09),.036],.032,.043,.027);
  }
  for(const s of sides){
    // The blind oracle wears two tall, broken arches. A serrated lower
    // jaw of tapering tusks continues into the taper of the veil.
    m.path(shell,bone,[[s*.609,1.57,.051,.115],[s*.903,2.22,.029,.139],[s*.83,2.642,.061,.105],[s*.482,3.032,.141,.062],[s*.312,3.526,.098,.002]],15,1.14,23);
    for(let j=0;j<5;j++){
      const v=j*.137,x=.79-.064*j;
      m.thorn(shell,j%2?gold:steel,[s*.497,2.186+v,.078],[s*x,2.365+v,.092],[s*(1.376-.16*j),2.649+v,.221],.093);
      m.thorn(body,j%2?steel:bone,[s*(.597-.078*j),1.966,.32],[s*(.717-.102*j),1.554,.489],[s*(.393-.069*j),.924-.075*j,.554],.097-.009*j);
    }
    m.votive(shell,[s*.859,2.196,.032],.912,true);
    m.votive(shell,[s*1.071,2.487,.159],.736);
    m.votive(body,[s*.317,1.373,.528],.759,true);
    m.thorn(body,bone,[s*.089,2.133,.587],[s*.314,2.28,.535],[s*.586,2.541,.346],.081);
    // Sweeping cheek plates frame the eye. The octopus beak closes below.
    m.path(body,bone,[[0,2.51,.17,.038],[s*.39,2.383,.344,.158,.117],[s*.623,2.037,.289,.156,.14],[s*.59,1.64,.351,.114,.09],[s*.34,1.23,.48,.002]],16,1,18);
    m.thorn(body,gold,[s*.048,2.209,.489],[s*.43,2.22,.487],[s*.886,2.54,.276],.074);
    m.thorn(body,opal,[s*.412,1.414,.447],[s*.263,1.262,.539],[s*.06,1.03,.643],.112);
    m.thorn(body,bone,[s*.16,1.311,.476],[s*.142,1.14,.639],[0,.956,.64],.069);
  }
  m.seal(body,'◇',[0,2.431,.485],[.162,0,0],[0,.265,-.098],.024);
  for(let j=0;j<8;j++){
    const s=j%2?1:-1,i=Math.floor(j/2),x=s*(.24+i*.115),z=.26-i*.182;
    const curl=i>=2,y=curl?1.19+(i-2)*.65:.35+i*.05;
    const d=.61+i*.34,tip:P=[s*(d-.18),y,z+.66];
    const arm=m.joint('tentacle'+j,body,[x,1.46,z]);
    const rows:Row[]=[[x,1.52,z,.161],[x*1.36,1.13,z+.096,.149],[s*d*.72,.66+i*.052,z+.25,.109],
      [s*d,.387+i*.146,z+.393,.094],[s*(d+.14),y*.75,z+.514,.07],[s*d,y+.09,z+.594,.043],[...tip,.001]];
    for(const row of rows)row[3]*=.71;
    m.path(arm,i%2?steel:silk,rows,14,.97,21);
    m.thorn(arm,bone,[s*d,y+.09,z+.594],tip,[tip[0]-s*.05,y+(curl?-.214:.171),tip[2]+.056],.037);
    m.path(arm,black,rows.map(([x,y,z,r],k):Row=>[x+s*.129*sin(k),y+.097*cos(k)-.042,z-.272,.48*r]),7,.71,19);
    m.path(arm,fire,rows.map(([x,y,z,r]):Row=>[x,y,z+r*.967,.17*r]),8,.1,26);
    for(let k=1;k<6;k++){
      const [u,v,w,r]=rows[k];
      m.gem(arm,bone,[u-s*r*.62,v,w+.7*r],r*.28,r*.38,r*.22);
      m.gem(arm,black,[u-s*r*.62,v,w+r],r*.21,r*.24,r*.12);
    }
    if(curl)m.gem(arm,eye,tip,.052,.071,.048);
  }
}

// Four independent shoulder / wrist pairs, each wrist carrying a recurved
// blade. The broken hems hang free beneath the rib cage.
function reaper(m:Engraving,body:number){
  m.path(body,black,[[0,.58,0,.063],[0,1.21,0,.266,.188],[0,1.44,0,.18],[0,1.91,0,.456,.26],[0,2.11,0,.24],[0,2.21,0,.099]],18,.72);
  for(let i=0;i<16;i++){
    const a=PI*i/8,s=sin(a),c=cos(a),w=.46+.21*cos(a*3),y=.112+.098*(i%5);
    const b=m.joint('rag'+i,body,[s*.21,1.44,c*.16]);
    const fold=(r:number,h:number,z:number,d:number):Row=>[s*r,h,c*r*.75+z,d,d*.39];
    m.path(b,i%3? silk:black,[fold(.239,1.48,0,.083),fold(.306,1.12,-.031,.145),fold(w,.67,-.194,.137),fold(w*1.26,y+.13,-.428,.1),fold(w*1.1,y,-.681,.002)],12,.65,14);
    m.sheet(b,i%3?silk:black,10,12,(u,v)=>{
      const drop=v*(1.32+.12*sin(11*u+i)+.058*sin(i+31*u));
      const flare=.2+(.26+.39*(1-c))*v**1.4;
      const theta=a+(u-.5)*(.56-v*.24)+.15*sin(v*5+i);
      return [sin(theta)*flare,1.47-drop*(.86+.085*cos(i)),cos(theta)*flare*.74-.78*v*v];
    });
    m.path(b,i%4?gold:fire,[fold(.29,1.34,.039,.022),fold(w+.047,.67,-.151,.016),fold(w*1.31,y+.13,-.388,.002)],7,.1,10);
  }
  const head=m.joint('head',body,[0,2.091,0]);
  m.path(head,black,[[0,2.02,0,.258,.17],[0,2.34,0,.226,.24],[0,2.56,-.035,.214,.183],[0,2.743,-.186,.082],[0,2.834,-.421,.002]],20,.44,16);
  m.path(head,bone,[[0,2.305,.217,.131,.042],[0,2.416,.187,.178,.101],[0,2.505,.136,.126,.069],[0,2.618,.128,.002]],16,.91);
  m.gem(body,black,[0,1.854,.235],.171,.267,.078);
  for(const s of sides){
    // Ragged hood, swept mantle, inner gold piping and hanging chains.
    m.path(head,silk,[[s*.233,1.974,-.039,.114],[s*.289,2.289,.019,.082],[s*.202,2.527,.107,.105],[0,2.739,.139,.039]],14,.71,18);
    m.thorn(head,gold,[s*.244,2.061,.087],[s*.214,2.457,.228],[0,2.728,.193],.019);
    m.path(head,bone,[[s*.176,2.352,.029,.078],[s*.395,2.502,-.128,.085],[s*.493,2.697,-.138,.064],[s*.421,2.891,-.052,.039],[s*.511,3.17,.128,.002]],14,1.39,19);
    m.thorn(head,fire,[s*.197,2.341,.153],[s*.214,2.562,.134],[s*.29,2.689,.102],.014);
    for(let j=0;j<4;j++){
      const y=1.354-j*.159;
      m.thorn(body,j?steel:gold,[s*.229,y+.076,.17],[s*.124,y-.025,.273],[0,y-.162,.315],.048);
      m.thorn(body,fire,[s*.164,y+.041,.236],[s*.116,y-.041,.302],[0,y-.15,.335],.011);
    }
    m.votive(body,[s*.353,1.866,.142],.823);
    m.votive(body,[s*.214,1.439,.196],.854,true);
    for(let j=0;j<7;j++){
      const t=j/6,x=.278+.475*t,y=2.117-.246*t;
      m.path(body,j%3?steel:gold,[[s*.206,1.82,-.056,.089],[s*x,y,-.102,.102],[s*(x+.167),y+.236,-.224,.064],[s*(x+.177+.168*t),y+.865-.56*t,-.316,.002]],12,1.27,12);
      m.thorn(body,bone,[s*.227,1.978,-.154],[s*(x+.039),y-.019,-.322],[s*(x+.38),y+.105,-.598],.068);
    }
  }
  m.seal(body,'X',[0,1.854,.343],[.086,0,0],[0,.189,0],.016);
  for(const s of sides){
    m.thorn(head,steel,[s*.12,2.373,.11],[s*.317,2.69,.04],[s*.268,3.038,-.14],.105);
    m.thorn(head,gold,[s*.11,2.363,.24],[s*.352,2.54,.14],[s*.512,2.864,-.053],.053);
    m.thorn(head,eye,[s*.024,2.244,.274],[s*.096,2.263,.264],[s*.167,2.286,.226],.03,.013);
    m.thorn(head,bone,[s*.156,2.258,.187],[s*.124,2.182,.236],[s*.051,2.056,.24],.051);
    for(let i=0;i<4;i++){
      const x=s*(.012+i*.019);
      m.thorn(head,gold,[x,2.22,.245],[x,2.161,.255],[x,2.134-.035*cos(i),.246],.011);
      const y=1.532+i*.136,w=.235+i*.063;
      m.thorn(body,i%2?gold:bone,[s*w,y+.121,.013],[s*w*.79,y+.043,.194],[s*.08,y-.06,.259],.074);
    }
    for(let i=0;i<2;i++){
      const upper=i===0,k=i+':'+s,y=upper?1.992:1.619,h=upper?2.405:1.16,z=upper?-.14:.247;
      const arm=m.joint('arm'+k,body,[s*.312,y,0]);
      const wrist=m.joint('wrist'+k,arm,[s*1.005,h,z]);
      m.path(arm,steel,[[s*.25,y,0,.184],[s*.492,y+.035,z*.5,.143],[s*.681,y-.202,z-.13,.081],[s*.846,(y+h)/2-.094,z,.129],[s*1.005,h,z,.07]],14,1.23,14);
      for(let j=0;j<3;j++){
        const x=.382+j*.092;
        m.thorn(arm,j===1?gold:steel,[s*x,y+.061,z*.32],[s*(x+.129),y+.179,z*.43],[s*(x+.213),y+.37-j*.06,z-.041],.117);
      }
      m.gem(wrist,steel,[s*1.005,h,z],.107,.136,.127);
      const dir=upper?1:-1;
      for(let j=-1;j<2;j++)m.gem(wrist,gold,[s*1.025,h+j*.048,z+.091],.077,.02,.045);
      m.thorn(wrist,gold,[s*.72,h-dir*.41,z],[s*1.005,h,z],[s*1.326,h+dir*.393,z],.031,.049);
      // A double bevel and inset cutting edge share a single sickle profile.
      const blade=(u:number,v:number,side:number):P=>{
        const a=-.31+2.39*v,r=.613+u*.132*sin(PI*v)**.64;
        return [s*(1.23+r*sin(a)),h+dir*(r*cos(a)-.207),z-.107+.49*v+side*.052*(1-Math.abs(u))*sin(PI*v)];
      };
      for(const side of sides){
        m.sheet(wrist,steel,8,26,(u,v)=>blade(1.58*u-.58,v,side));
        m.sheet(wrist,fire,3,26,(u,v)=>blade(.42*u-1,v,side));
      }
      m.thorn(wrist,gold,[s*1.326,h+dir*.415,z+.063],[s*1.49,h+dir*.664,z+.033],[s*1.426,h+dir*.831,z-.022],.061);
      for(let j=0;j<7;j++){
        const v=.097+.098*j;
        const p=blade(.83,v,1);
        m.thorn(wrist,j%2?steel:gold,p,[p[0]+s*.048,p[1]+dir*.029,p[2]],[p[0]+s*.061,p[1]+dir*(.086+j*.006),p[2]-.055],.026);
      }
      if(upper)m.votive(wrist,[s*.741,h-dir*.379,z],.363,true);
      m.gem(wrist,eye,[s*1.326,h+dir*.415,z+.087],.045,.07,.026);
    }
  }
}

export function sculptNorthern(kind:NorthernBoss){
  const m=new Engraving(false);
  const body=m.joint('body',-1,[0,1.4,0]);
  const sculpt={veyrak:stormDragon,neruma:oracle,sarghel:reaper};
  sculpt[kind](m,body);
  // Carry the proportions into the bind matrices too, so hand, jaw and
  // elbow pivots remain seated after the silhouette is drawn out.
  function proportions(name:string,x:number,y:number,z:number):P{
    if(kind==='neruma'){
      const arm=name.startsWith('tentacle');
      const gaze=name==='iris';
      return [x*(arm?1.19:gaze?.61:.752),y*1.155,z*(gaze?1.1:.95)];
    }
    if(kind==='veyrak'){
      const wing=name.startsWith('wing')||name.startsWith('arm');
      const skull=name==='head'||name==='jaw';
      return [x*(wing?1.17:skull?1.05:.845),y*1.126-(skull?.114:0),z*(skull?1.27:1.08)];
    }
    const limb=name.startsWith('arm')||name.startsWith('wrist');
    return [x*(limb?1.08:.89),y*1.249,z];
  }
  for(let i=0;i<m.pos.length;i+=3){
    const name=m.pivots[m.bones[i/3*4]].name;
    [m.pos[i],m.pos[i+1],m.pos[i+2]]=proportions(name,m.pos[i],m.pos[i+1],m.pos[i+2]);
  }
  for(const {at,name} of m.pivots)at.set(...proportions(name,at.x,at.y,at.z));
  return m.bake();
}

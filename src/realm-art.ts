import * as T from 'three';
import { CLS, tagMat } from './materials';
import {escarpment} from './escarpment';
import {Carving,type Point} from './realm-craft';
import {realms} from './realms';
import {sanctums,seeded,FOOTPRINTS} from './map';
import {disc,solidBox,site,toWorld} from './structures';
import {groundY} from './terrain';

const {PI,sin,cos}=Math,tau=2*PI;
const sides=[-1,1];
const materials=new Map<string,T.MeshStandardMaterial>();
function finish(file:string){
  let m=materials.get(file);
  if(!m){
    const tex=(suffix:string)=>{
      const t=new T.TextureLoader().load(import.meta.env.BASE_URL+'textures/dungeon/'+file+'_'+suffix+'.jpg');
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
      if(suffix==='diff')t.colorSpace=T.SRGBColorSpace;
      return t;
    };
    m=new T.MeshStandardMaterial({vertexColors:true,map:tex('diff'),normalMap:tex('nor_gl'),roughnessMap:tex('arm'),roughness:.94,side:T.DoubleSide});
    m.color.setScalar(2.5);materials.set(file,m);
  }
  return m;
}
const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.62,roughness:.28,side:T.DoubleSide});
const sites=sanctums.map(s=>({...s,root:new T.Group(),wheel:new T.Group(),ember:new T.MeshBasicMaterial({vertexColors:true})}));
export function prepareSanctums(){
  // The cliffs share the temple textures but retain the terrain finish.
  const cliffs=tagMat(finish('rock_01').clone(), CLS.ground);
  for(const s of sites){
    escarpment(s,cliffs);
    const {x,z,ry,root,i}=s;
    root.position.set(x,groundY(x,z),z);root.rotation.y=ry;root.name=realms[i].temple;
    disc(x,z,12);FOOTPRINTS.clearings.push([x,z,30]);
    solidBox(...toWorld(x,z,ry,0,-18),i===3?9:23,7,ry);
    for(const s of sides)for(const v of [-7,7])solidBox(...toWorld(x,z,ry,s*12,v),2.2,2.2,ry);
    site(root,x,z,39,false);
  }
}

function construct({i,root,wheel,ember}:typeof sites[number]){
  const r=realms[i],rng=seeded(893+i),stone=r.stone,glint=r.aura,black=0x312739;
  const gold=r.cold?0xb8bfcc:0xd6994a;
  const wall=new Carving(),cut=new Carving(),trim=new Carving(),lit=new Carving(),orbit=new Carving();
  const pillar=(x:number,z:number,h:number,w:number)=>{
    cut.rod(stone,[x,-.3,z],[x,h,z],w,w*.7,10);
    for(const u of [0,.23,.71,h-.64,h-.18,h]){
      const d=u<1?w*1.33:w;
      (u===.23||u===h-.18?trim:cut).rod(u===.23||u===h-.18?gold:stone,[x,u,z],[x,u+.17,z],d,d,10);
    }
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      cut.rod(stone,[x+w*cos(a),.62,z+w*sin(a)],[x+w*.73*cos(a),h-.42,z+w*.73*sin(a)],w*.155,w*.11);
    }
  };
  const spire=(x:number,y:number,z:number,w:number,h:number)=>{
    cut.rod(stone,[x,y,z],[x,y+h,z],w,.025,7);
    for(let j=0;j<7;j++){
      const a=tau*j/7;trim.rod(gold,[x+cos(a)*w,y,z+sin(a)*w],[x,y+h,z],.058,.025);
    }
    lit.jewel(glint,[x,y+h,z],[.09,.47,.09]);
  };
  const arch=(x:number,y:number,z:number,w:number,h:number)=>{
    for(const s of sides){
      for(let j=0;j<3;j++){
        const u=w-.28*j;
        const pts:Point[]=[[x+s*u,0,z],[x+s*u,y,z],[x+s*u*.77,y+h*.53,z],[x,y+h-j*.36,z]];
        (j===1?trim:cut).sweep(j===1?gold:stone,pts,j===1?.105:.26,undefined,18);
      }
    }
  };
  const lantern=(x:number,y:number,z:number,w=.45)=>{
    lit.jewel(glint,[x,y,z],[w,w*1.9,w]);
    trim.ring(gold,[x,y,z],w*1.16,w*.09,true);
    for(const s of sides)trim.rod(gold,[x,y+s*w*1.37,z],[x,y+s*w*2.1,z],w*.75,0);
  };
  // Stagger the flagstones and alternate different floor seals on each dais.
  for(let a=-11;a<=11;a++)for(let b=-9;b<=9;b++){
    const x=b*1.45+.72*(a%2),z=a*1.17;
    if(x*x+z*z>145)continue;
    cut.block(new T.Color(stone).multiplyScalar(.6+rng()*.55).getHex(),[x,-.118+rng()*.012,z],[1.425,.18,1.139]);
  }
  for(const rad of [3.4,3.66,8.26,8.6,10.5,10.64])trim.ring(gold,[0,-.014,0],rad,.038,true);
  const n=6+i;
  for(let j=0;j<n;j++){
    const a=j*tau/n;
    for(const s of sides){
      const b=a+s*PI/n;
      trim.rod(gold,[3.68*sin(b),0,3.68*cos(b)],[8.21*sin(a),0,8.21*cos(a)],.028);
      trim.rod(gold,[8.65*sin(b),0,8.65*cos(b)],[10.44*sin(a),0,10.44*cos(a)],.041);
    }
    lit.jewel(glint,[8.45*sin(a),.012,8.45*cos(a)],[.09,.03,.34],0,a);
  }
  for(let j=0;j<7;j++)wall.block(stone,[0,j*.26,-12.3-j*.66],[15-j*.52,.53,1.3]);
  for(const s of sides)for(const v of [-7,7]){
    const x=12*s,h=v<0?6.3:3.1;
    pillar(x,v,h,.91);lantern(x,h+1.26,v,.61);
    for(const t of sides)trim.sweep(gold,[[x,h,v],[x+t*.91,h+.96,v],[x+t*.5,h+2.81,v]],.126,.008);
  }
  wheel.position.set(0,[8,11,7,14,7,7,9,10][i],-12.4);
  if(i===0){
    wall.block(stone,[0,6.7,-19],[16,14,6]);arch(0,5,-15.43,4.5,7.3);
    for(let j=-4;j<=4;j++){
      const h=10-.98*Math.abs(j);
      lit.block(glint,[j*.83,1.9+(h-2)/2,-15.97],[.51,h-2,.24]);
      cut.block(black,[j*.83,4,-15.76],[.64,.12,.33]);
    }
    for(let j=-2;j<=2;j++){
      const x=j*5.5,h=16-2.7*Math.abs(j),z=-19+Math.abs(j)*1.9;
      pillar(x,z,h,2.35);spire(x,h,z,2.74,10-Math.abs(j)*1.65);
      for(const s of sides)spire(x+s*1.84,h-2,z+1.46,.64,5);
    }
    for(const s of sides)for(let j=0;j<19;j++){
      const x=s*(5.4+rng()*7),z=-10-rng()*4;
      cut.jewel(0x9edcfb,[x,1,z],[.3+rng()*.7,1+rng()*7,.77],-s*rng()*.37,rng());
    }
  }else if(i===1){
    for(let j=0;j<14;j++){
      const a=j*tau/14,x=10*cos(a),z=-18+4*sin(a);
      if(sin(a)>.4&&Math.abs(x)<6)continue;
      pillar(x,z,12,1.06);
    }
    for(let j=0;j<4;j++)(j%2?trim:wall).rod(j%2?gold:stone,[0,12+j*.41,-18],[0,12.4+j*.41,-18],10.8-j*.39,10.7-j*.39,32);
    for(let j=0;j<10;j++)cut.rod(stone,[0,13.64+j*.54,-18],[0,14.2+j*.54,-18],9*Math.cos(j*.15),9*Math.cos((j+1)*.15),32);
    spire(0,19,-18,1.42,4.4);
    for(let j=0;j<36;j++){
      const a=tau*j/36;
      orbit.jewel(gold,[cos(a)*5.2,sin(a)*5.2,0],[.154,j%3?.49:1.45,.21],a-PI/2);
    }
    lit.jewel(glint,[0,11,-13],[2.1,2.1,2.1],0,0,true);
  }
  else if(i===2){
    // Interwoven buttress roots form a nave with a living canopy.
    for(const s of sides){
      for(let j=0;j<10;j++){
        const a=j*tau/10,d=s*(7+1.5*cos(a)),x=s*(5+rng()*8);
        cut.sweep(0x84532a,[[x,-.5,-11-rng()*7],[d,4,-16+2*sin(a)],[d+s*1.8,8,-16],[s*3+2*cos(a),13,-16+sin(a)],[x,16+rng()*5,-17+rng()*6]],1.46,.26,15);
        for(let k=0;k<6;k++){
          const u=x+rng()*6-3,y=15+rng()*5,z=-17+rng()*8;
          cut.jewel(j%2?r.leaf:0xf2a52b,[u,y,z],[2.67,1.8,2.6],.2*j,k,true);
          if(k===0){trim.rod(gold,[u,y,z],[u,y-6,z],.027);lantern(u,y-6,z,.27);}
        }
      }
      trim.sweep(gold,[[s*5,0,-13],[s*4,6,-12],[s*6,9,-13],[0,14,-13]],.29,.05,24);
    }
    arch(0,6,-16,4.7,7);
  }else if(i===3){
    wall.rod(stone,[0,-.2,-18],[0,16,-18],5.3,2.66,24);
    for(let j=0;j<84;j++){
      const a=j*.183,d=6-j*.03,y=.18*j;
      cut.block(stone,[sin(a)*d,y,-18+d*cos(a)],[1.4,.28,2.32],0,a);
      if(j%4===0)trim.rod(gold,[sin(a)*(d+1),y,-18+(d+1)*cos(a)],[sin(a)*(d+1),y+1,-18+(d+1)*cos(a)],.09);
    }
    for(const h of [15,16,20])cut.rod(stone,[0,h,-18],[0,h+.45,-18],4,3.8,24);
    for(let j=0;j<10;j++)trim.rod(gold,[3*sin(j*.628),16,-18+3*cos(j*.628)],[3*sin(j*.628),20,-18+3*cos(j*.628)],.18);
    lantern(0,18,-18,1.23);spire(0,20,-18,4,4.8);
    for(const s of sides)for(let j=0;j<6;j++){
      const z=-17+3.2*j;
      cut.sweep(0xddd1ac,[[s*12,-1,z],[s*13,4,z-1],[s*10,10-j,z-1],[s*(4+j),14-j,z]],1.38,.016,16,9);
    }
  }else if(i===4){
    for(let j=-2;j<=2;j++){
      const x=j*5,h=18-3*Math.abs(j),z=-19;
      wall.rod(stone,[x,-1,z],[x,h,z],3.9,1.51,12);
      for(let n=0;n<6;n++){
        const y=h*n/6,w=4.2-.4*n;
        trim.rod(black,[x,y,z],[x,y+.55,z],w,w,12);
        lit.ring(glint,[x,y+.59,z],w-.27,.064,true);
      }
      for(let n=0;n<10;n++)lit.jewel(n%3?glint:0xffc23e,[x+rng()*2-1,h,z+rng()*2-1],[.42,rng()*3.6,.36],rng()*.24);
    }
    for(const s of sides){
      for(let j=0;j<33;j++)trim.ring(gold,[s*(2+j*.336),6.6+7*(j/33)**2,-12],.37,.105,j%2===0);
      for(let j=0;j<7;j++)lit.rod(glint,[s*(1+j*.45),1.8,-13.5],[s*(1+j*.45),10-j*.93,-13.5],.18,.07);
    }
    arch(0,4,-13,4.6,5);
  }else if(i===5){
    for(const j of [-1,0,1]){
      const x=j*8,z=-18;
      for(let l=0;l<(j?2:4);l++){
        const y=l*4,w=(j?4.9:6)-.65*l;
        wall.rod(stone,[x,y,z],[x,y+3.7,z],w*.59,w*.51,8);
        for(let m=0;m<8;m++){
          const a=m*PI/4;
          trim.rod(gold,[x+w*.65*sin(a),y,z+w*.65*cos(a)],[x+w*.65*sin(a),y+3,z+w*.65*cos(a)],.19);
          trim.sweep(gold,[[x,y+4.6,z],[x+w*.72*sin(a),y+3.27,z+w*.72*cos(a)],[x+w*1.24*sin(a),y+4.05,z+w*1.24*cos(a)]],.18,.04);
          lantern(x+w*sin(a),y+2.56,z+w*cos(a),.25);
        }
        cut.rod(0x325f53,[x,y+3.04,z],[x,y+4.86,z],w*1.12,w*.37,8);
      }
      spire(x,j?8:16,z,1.65,4);
    }
    for(const s of sides)for(let j=0;j<32;j++){
      const x=s*(6+rng()*8);
      cut.sweep(r.leaf,[[s*10,11,-13],[x,10,-10],[x+.44,rng()*7,-9-rng()]],.165,.032);
    }
  }else if(i===6){
    for(const s of sides)for(let j=0;j<8;j++){
      const x=s*(3+j*1.43),h=22-j*1.93,z=-18+sin(j)*2;
      wall.block(stone,[x,h*.39,z],[2.87,h,4.44],-s*.19);
      trim.block(black,[x,h*.39,z+2.21],[1.58,h*.96,.32],-s*.19);
      lit.block(glint,[x,h*.39,z+2.39],[.12,h*.9,.12],-s*.19);
      for(let k=0;k<4;k++)cut.jewel(black,[x+rng(),1,z+3],[1.27,rng()*8,.94],s*.45,rng());
    }
    for(let j=0;j<7;j++)orbit.jewel(black,[0,0,0],[1.22,4.56,.75],j*.48);
  }else{
    for(let j=-2;j<=2;j++){
      const h=9-2*Math.abs(j);
      arch(j*5,h,-18,2.64,4.43);pillar(j*5-2.46,-18,h,.81);
      if(j!==0)spire(j*5,h+4,-18,1.52,4.8);
    }
    for(let j=0;j<96;j++){
      const a=rng()*tau,d=rng()*9;
      lit.jewel(j%2?0xf0ddff:glint,[cos(a)*d,9+d*sin(a),-14],[.045,.135,.045]);
    }
    for(let j=0;j<9;j++)orbit.ring(j%2?gold:r.aura,[0,0,j*.09],5-j*.21,.132,false,4.2-j*.18,1.58+j*.09);
  }
  const radius=[2.6,4.71,3,1.3,2.6,2.3,2.54,2.05][i];
  for(const d of [.85,1])orbit.ring(gold,[0,0,0],radius*d,.074);
  for(let j=0;j<24;j++){
    const a=tau*j/24;
    orbit.jewel(gold,[radius*cos(a),radius*sin(a),0],[.07,j%3?.18:.46,.074],a-PI/2);
  }
  for(const s of sides)for(let j=0;j<24;j++){
    const a=rng()*PI;
    cut.jewel(j%3?stone:r.leaf,[s*(10+3*sin(a)+rng()),.12,-3+cos(a)*14],[.15+rng()*.52,.14+rng()*.37,.38],rng(),j,true);
  }
  const mesh=(c:Carving,m:T.Material,parent=root)=>{
    const o=new T.Mesh(c.finish(),m);o.castShadow=m!==ember;o.receiveShadow=true;parent.add(o);
  };
  if(i!==2)mesh(wall,tagMat(finish('slate'), CLS.masonry));
  mesh(cut,tagMat(finish('rock_01'), CLS.masonry));mesh(trim,metal);mesh(lit,ember);
  mesh(orbit,metal,wheel);root.add(wheel);root.updateMatrixWorld(true);
}

export function updateSanctums(x:number,z:number,t:number){
  for(const s of sites){
    if(Math.hypot(x-s.x,z-s.z)>155)continue;
    if(!s.root.children.length)construct(s);
    s.wheel.rotation.z=s.i===7?.2*sin(t*.37):t*(s.i===1?.18:.066);
    s.ember.color.setScalar(1.86+.42*sin(t*2.27+s.i));
  }
}

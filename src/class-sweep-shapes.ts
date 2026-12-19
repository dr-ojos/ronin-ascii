import * as THREE from 'three';
import type { Vec3 } from './types';
import type { ClassId } from './classes';

const { sin, cos, PI } = Math;
const tau = PI*2;
const polar = (a: number, r: number, h: number): Vec3 => [sin(a)*r,h,cos(a)*r];

// Horizontal coordinates are fractions of weapon reach, heights are metres.
// Ribbons, stars and the central flash share one draw per strike.
export function sweepShape(style: ClassId, opening = false) {
  const vertices: number[] = [], tangents: number[] = [], pen: number[] = [], ink: number[] = [], indices: number[] = [];
  function quad(i: number) { indices.push(i,i+1,i+2,i+2,i+1,i+3); }
  function stroke(width: number, delay: number, tint: number, curve: (u: number) => Vec3, steps = 36, kind = 0) {
    let here = curve(0), prev = here;
    for (let j=0; j<=steps; j++) {
      const next = j === steps ? here : curve((j+1)/steps);
      if (j<steps) quad(vertices.length/3);
      for (const sign of [-1,1]) {
        vertices.push(...here);
        tangents.push(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]);
        pen.push(j/steps,sign,width);
        ink.push(kind,delay,tint);
      }
      prev = here;
      here = next;
    }
  }
  function star(at: Vec3, size: number, delay: number, kind = 1) {
    quad(vertices.length/3);
    for (const x of [0,1]) for (const y of [-1,1]) {
      vertices.push(...at);
      tangents.push(0,0,0);
      pen.push(x,y,size);
      ink.push(kind,delay,0);
    }
  }
  switch (style) {
    case 'ronin':
      // A razor-thin horizon, with the second cut splitting the first at an angle.
      for (const sign of [-1,1]) {
        stroke(.28,sign<0 ? 0 : .13, .18, u => {
          const x = (2*u-1)*sign;
          return [x,.97+x*(sign<0 ? .18 : -.84),.19+.23*sin(PI*u)*sign];
        });
        stroke(.085,.07,.66,u => polar(sign*(u*PI+.12),.97,.94+.17*sin(u*tau)));
        star([.84*sign,1.08+.14*sign,.25],1.06,.06);
      }
      break;
    case 'lumen':
      for (let i=0;i<(opening ? 1 : 3);i++) {
        const a=i*tau/3;
        stroke(.29,.032*i,i*.21,u=>polar(a+5.5*u,.98-.61*u,.14+3.3*u*u),60);
        stroke(.065,.04*i,.72,u=>polar(a+.2+5.5*u,.99-.56*u,.38+3.45*u*u),54);
        star(polar(a+5.1,.43,2.96),.78,.23);
      }
      break;
    case 'jinwoo':
      // Three raking cuts on each flank. Leave a window over the hood.
      for (const sign of [-1,1]) for (let j=0;j<3;j++) {
        const x=.31+.17*j;
        stroke(.22,.043*j,.26*j,u=>[sign*(x+.23*sin(PI*u)+.12*u),2.92-2.85*u,-.4+u*.87+.04*j]);
        star([sign*(x+.13),.25,.46],.62,.23+.04*j);
      }
      break;
    case 'igris':
      for (let i=0;i<11;i++) {
        const a=tau*i/11, h= i%2 ? 2.23 : 3.36;
        stroke(.39,.015*(i%4),.1,u=>polar(a+.14*sin(u*PI),.54+.42*u,.08+h*u*u),26);
        stroke(.14,.02*(i%3),.75,u=>polar(a+.19*sin(u*PI),.58+.36*u,.12+h*.81*u*u),24);
        stroke(.12,0,.4,u=>polar(a+.048*sin(u*18),.17+.81*u,.11+.05*sin(u*PI)),20);
        star(polar(a,.76,.42),.92,.04*(i%3));
      }
      break;
    case 'sohei':
      // Temple bell with a scalloped lip and an expanding lower harmonic.
      for (const [radius,height,width] of [[.99,.16,.14],[.8,.42,.24],[.73,.69,.06],[.52,2.31,.09]]) {
        stroke(width,.04*height,.15,u=>polar(tau*u,radius,height),84);
      }
      if (opening) break;
      for (let i=0;i<12;i++) {
        const a=tau*i/12;
        stroke(.085,.045,.44,u=>polar(a,.81-.29*Math.sqrt(u),.44+1.87*u),24);
        stroke(.09,.03,.32,u=>polar(a+u*tau/12,.77,.52+.49*sin(u*PI)),24);
        star(polar(a,.77,.58),.59,.024*i);
      }
      break;
    case 'xia':
      // Seven luminous swords, hilt and crossguard traced after the point.
      for (let i=0;i<7;i++) {
        const a=tau*i/7, delay=.026*i;
        const blade=(u:number,offset:number):Vec3=>polar(a+offset,.43+.54*u,2.7-2.52*u);
        for (const side of [-1,1]) {
          stroke(.084,delay,.13,u=>blade(u,.061*side*(1-u**5)),20);
        }
        stroke(.11,delay,.25,u=>blade(u,0),20);
        stroke(.1,delay,.12,u=>blade(.05,(u-.5)*.48),12);
        stroke(.085,delay,.73,u=>blade(-.19*u,0),10);
        star(blade(.05,0),.83,delay+.04);
      }
      break;
    case 'hwarang':
      for (let i=0;i<6;i++) {
        const a=tau*i/6;
        for (const side of [-1,1]) {
          stroke(.19,.024*i,side>0 ? 0 : .32,u=>polar(a+side*.41*sin(PI*u)+.24*u,.16+.84*u,
            .29+1.36*u*u+.28*sin(PI*u)),32);
        }
        stroke(.085,.07,.71,u=>polar(a+.24*u,.24+.64*u,.36+1.16*u*u),24);
        star(polar(a+.24,.97,1.63),.93,.1+.025*i);
      }
  }
  if (!opening) star([0,.86,0],3.65,0,style==='lumen'||style==='jinwoo' ? 3 : 2);
  // Three.Quarks TrailDemo adapted to a fixed burst. Twenty samples along
  // each ballistic arc, gravity 20 m/s², staggered within the first beat.
  for (let i=0;i<(opening ? 8 : 24);i++) {
    const a=i*2.39996, speed=10+5*(.5+.5*sin(i*13)), cone=.38+.61*(.5+.5*cos(i*41));
    stroke(.046,.08*(i%3),.8,u=>{
      const t=u*.27;
      return polar(a,.14+sin(cone)*speed*t/4.5,.31+cos(cone)*speed*t-10*t*t);
    },20,4);
  }
  const geo = new THREE.BufferGeometry();
  for (const [name,array] of Object.entries({position:vertices,along:tangents,detail:pen,ink})) {
    geo.setAttribute(name,new THREE.Float32BufferAttribute(array,3));
  }
  geo.setIndex(indices);
  return geo;
}

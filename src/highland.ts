// Local +Z points downhill. A carved pass alternates sides between shelves.
// The same profile supplies the trail, height samples, ledges and collision.
export const START=30, RUN=46;
export type Ridge={x:number;z:number;ry:number;i:number;levels:number;rise:number;width:number;foot:number;sign:number};
export function ridgePoint(s:Ridge,u:number,v:number):[number,number]{
  const c=Math.cos(s.ry),a=Math.sin(s.ry);
  return [s.x+c*u+a*v,s.z-a*u+c*v];
}
export function localPoint(s:Ridge,x:number,z:number):[number,number]{
  const c=Math.cos(s.ry),a=Math.sin(s.ry);
  return [(x-s.x)*c-(z-s.z)*a,(z-s.z)*c+(x-s.x)*a];
}
export function passAt(s:Ridge,j:number){return s.sign*(j%2?-1:1)*s.width;}
export function edge(s:Ridge,v:number){
  return s.width+23+3.6*Math.sin(.112*v+s.i)+1.8*Math.cos(.22*v-s.i);
}
const smooth=(d:number,a:number,b:number)=>{
  const p=Math.max(0,Math.min(1,(d-a)/(b-a)));return p*p*(3-2*p);
};
export function mountain(s:Ridge,u:number,v:number,base:number,summit:number){
  const taper=smooth(Math.abs(u),edge(s,v)-7,edge(s,v)+7);
  const cliff=Math.max(taper,1-smooth(v,-62,-43),smooth(v,s.foot,s.foot+40));
  if(cliff===1)return base;
  const n=Math.max(0,(v-START)/RUN),j=Math.min(s.levels-1,Math.floor(n));
  const f=Math.min(1,n-j),side=Math.abs(u-passAt(s,j));
  const t=smooth(side,9,22);
  const drop=j+f*(1-t)+smooth(f,.43,.57)*t;
  const altitude=summit-drop*s.rise;
  return altitude+(base-altitude)*cliff;
}
export function ascent(s:Ridge){
  const points:[number,number][]=[ridgePoint(s,0,11)];
  for(let k=0;k<=s.levels*RUN;k++){
    const n=k/RUN;
    const u=s.width*s.sign*Math.sin(n*Math.PI);
    points.push(ridgePoint(s,u,START+k));
  }
  for(let k=1;k<=120;k++)points.push(ridgePoint(s,0,s.foot+k));
  return points.reverse();
}

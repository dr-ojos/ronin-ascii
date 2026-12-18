import * as T from 'three';
import { CLS, tagMat } from './materials';
import { surfaceNoise } from './surfaces';

// Two staggered banks, anchored to the local slope. Each puff faces the
// camera so the mist still has depth when looking down on the arena.
export function hordeFog(radius:number, height:(x:number,z:number)=>number, random:()=>number,
  glint:number, clock:T.IUniform<number>, focus:T.IUniform<T.Vector3>, target:T.IUniform<T.Vector3>) {
  const tint=new T.Color(0xabb5bf).lerp(new T.Color(glint),.22);
  const material=tagMat(new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock,focus,target,tint:{value:tint},noiseMap:{value:surfaceNoise()},density:{value:0}},
    vertexShader:`
      uniform float clock;
      varying vec2 coord;
      varying vec3 world;
      varying float phase;
      void main(){
        vec3 anchor=instanceMatrix[3].xyz;
        phase=anchor.x*.37+anchor.z*.53;
        anchor.xz+=vec2(anchor.z,-anchor.x)*.065*sin(clock*.31+phase);
        anchor.y+=.16*sin(clock*.6+phase);
        vec2 size=vec2(instanceMatrix[0].x,instanceMatrix[1].y);
        vec3 offset=vec3(position.xy*size,0.)*mat3(viewMatrix);
        world=(modelMatrix*vec4(anchor,1.)).xyz+offset;
        coord=uv-.5;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform sampler2D noiseMap;
      uniform vec3 tint,focus,target;
      uniform float density,clock;
      varying vec2 coord;
      varying vec3 world;
      varying float phase;
      float clearance(vec3 point){
        vec3 ray=point-cameraPosition;
        vec3 p=world-cameraPosition;
        return length(p-ray*clamp(dot(p,ray)/max(.01,dot(ray,ray)),0.,1.));
      }
      void main(){
        vec2 p=world.xz*.054+world.y*vec2(.036,.095)+phase;
        float roll=texture2D(noiseMap,p-vec2(.021,.009)*clock).r;
        float wisps=texture2D(noiseMap,p*2.43+vec2(-.034*clock,.2*roll)).r;
        float cloud=smoothstep(.28,.75,.58*roll+.42*wisps);
        float edge=1.-smoothstep(.04,.5,length(coord));
        float sight=smoothstep(1.1,3.6,min(clearance(focus),clearance(target)));
        float range=distance(world,cameraPosition);
        float fade=smoothstep(2.,6.,range)*(1.-smoothstep(48.,76.,range));
        gl_FragColor=vec4(tint*(.67+.48*roll),density*edge*sight*fade*(.055+.5*cloud));
        #include <colorspace_fragment>
      }`
  }),CLS.light);
  const bank=new T.InstancedMesh(new T.PlaneGeometry(),material,64);
  bank.name='horde-fog';
  const matrix=new T.Matrix4();
  for(let i=0;i<bank.count;i++){
    const outer=i%2;
    const a=(i+random()*.56)*2*Math.PI/bank.count;
    const r=radius*(.86+outer*.29+random()*.12);
    const x=r*Math.sin(a),z=r*Math.cos(a);
    const y=height(x,z)+.45+random()*.52+outer*.6;
    matrix.makeScale(7+random()*4,3.3+outer*2+random()*1.8,1).setPosition(x,y,z);
    bank.setMatrixAt(i,matrix);
  }
  return bank;
}

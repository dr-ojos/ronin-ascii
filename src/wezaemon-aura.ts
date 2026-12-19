import type * as T from 'three';

export const ECLIPSE_AURA = 0xff2410;
export const ECLIPSE_LAYER = 4;

// Mark the articulated armour once, before the ribbons and combat FX are added.
export function markEclipseBody(body: T.Group, hilt: T.Group) {
  function mark(part: T.Object3D) {
    if (part === hilt) return;
    if ((part as T.Mesh).isMesh) part.layers.enable(ECLIPSE_LAYER);
    for (const child of part.children) mark(child);
  }
  mark(body);
}

// Trace short, curved paths back to visible armour. Only the hot parts of
// the rising flow emit light, so the fire has gaps even at its roots.
export const eclipseFire = /* glsl */`
  vec4 burningEdge(float limit) {
    vec2 p = (vUv - uOrigin) / uPixel;
    vec2 flow = p * vec2(.16,.068) - vec2(0.,uTime*3.6);
    float bend = noiseAt(flow*.75 + vec2(0., uTime*1.3)) - .5;
    flow.x += bend*1.5 + .18*sin(flow.y*2. + uTime);
    float heat = .71*noiseAt(flow) + .29*noiseAt(flow*2.35 + 19.);
    float spark = smoothstep(.34,.79,heat);
    float reach = 2. + 14.*spark;
    float width = .55 + 2.1*spark;
    float fuel = 0.;
    for(int i=0; i<6; i++) {
      float h = float(i)*.2;
      vec2 base = vUv + uPixel*vec2(bend*8.*h, .65 - h*reach);
      vec2 side = vec2(width*(1.-.48*h)*uPixel.x,0.);
      float mid = visibleBody(base,limit);
      float l = visibleBody(base-side,limit), r = visibleBody(base+side,limit);
      fuel = max(fuel, (mid*.53 + .25*(l+r) + .19*max(l,r)) * (1.-.84*h));
    }
    float fire = fuel*(.13 + spark*1.47);
    float alpha = smoothstep(.075,1.04,fire);
    if (alpha < .015) discard;
    vec3 tint = mix(vec3(1.,.005,.065), vec3(1.,.14,.025), smoothstep(.13,.68,fire));
    tint += vec3(0.,.49,.34)*smoothstep(.67,1.48,fire);
    return vec4(tint, alpha*.98);
  }
`;

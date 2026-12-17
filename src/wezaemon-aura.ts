import * as T from 'three';

// The smoke and its purple edge share a single field, behind the armour.
// Keep the centre aligned with the boss even near the sides of the screen.
export function blackAura(root: T.Group) {
  const clock = { value: 0 }, strength = { value: 0 };
  const mat = new T.SpriteMaterial({ depthWrite: false, fog: false, toneMapped: false });
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { clock, strength });
    shader.vertexShader = 'varying vec2 veil;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', 'veil = uv;'
    ).replace('mvPosition.xy += rotatedPosition;', `
      mvPosition.xy += rotatedPosition;
      float depth = -mvPosition.z;
      mvPosition.xyz *= 1. + .16 * scale.x / max(.1,depth);`);
    shader.fragmentShader = `
      varying vec2 veil;
      uniform float clock, strength;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float smoke(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 q = veil*2.-1.;
      vec2 p = q*vec2(7.6,3.3) - vec2(.09,1.33)*clock;
      p.x += 1.8*smoke(p*.49 + vec2(0., .24*clock));
      float n = .57*smoke(p) + .27*smoke(p*2.1) + .12*smoke(p*4.3) + .04*smoke(p*9.);
      float lift = smoothstep(-.85,.67,q.y);
      vec2 shape = q*vec2(1.34, .99);
      shape.x *= 1. + .25*max(-q.y,0.) - .08*smoothstep(.05,.64,q.y);
      float field = .69 + strength*.24 - length(shape)
                  + (n-.5)*mix(.16,.64,lift);
      // Follow only the outside of the rolling smoke. Use pixel derivatives
      // to keep the stroke legible at gameplay distance.
      float px = clamp(length(vec2(dFdx(field), dFdy(field))), .003, .047);
      float line = 1.-smoothstep(.52*px,1.85*px,abs(field));
      float glow = exp(-abs(field)/(.026 + px*1.3));
      float black = smoothstep(-.035,.105,field) * (.70 + .27*n);
      float mist = smoothstep(-.16,.02,field)*.33;
      float fade = 1.-smoothstep(.88,1.,max(abs(q.x),abs(q.y)));
      fade *= smoothstep(-.60,-.39,q.y + .10*(n-.5));
      vec3 purple = vec3(.33,.012,.94)*glow + vec3(.43,.105,.82)*line;
      diffuseColor = vec4(vec3(.002,.001,.005) + purple,
        opacity * fade * max(max(black,mist), max(.96*line,.84*glow)));
    `);
  };
  const veil = new T.Sprite(mat);
  veil.name = 'aura-negra';
  root.add(veil);
  return {
    update(t: number, surge: number, phase: number) {
      clock.value = t;
      strength.value = .055 * (phase - 1) + .16 * surge;
      veil.position.y = 1.05 + .015 * surge;
      veil.scale.set(3.32 + .2 * surge, 3.4 + .12 * surge, 1);
    },
    dispose() { mat.dispose(); },
  };
}

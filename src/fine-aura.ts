import * as T from 'three';
import { AuraPath, AURA_STEPS, AURA_LIFE } from './aura-path';
import { haloGlyphTex, HALO_GLYPH_COUNT } from './vfx-art';
import { CLS } from './materials';

export interface AuraPalette { glow: T.Color; edge: T.Color }

// One draw on the world layer. Passing the small marks through the combat
// grid again would enlarge them to the same size as a sword strike.
export function fineAura(root: T.Object3D, radius: number, height: number, companion = false, flying = false) {
  const path = new AuraPath(), center = new T.Vector3(), viewport = new T.Vector2();
  const strands = 7, perStrand = companion ? 6 : 18;
  const around = strands * perStrand, lanes = companion ? 3 : 7;
  const total = around + lanes * AURA_STEPS;
  const geo = new T.BufferGeometry();
  // Keep the geometry bounds at the owner's origin, including in the armour preview.
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(total * 3), 3));
  const history = new T.BufferAttribute(new Float32Array(total * 4), 4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('history', history);
  const mat = new T.ShaderMaterial({
    uniforms: {
      glow: { value: new T.Color() }, edge: { value: new T.Color() }, atlas: { value: haloGlyphTex },
      clock: { value: 0 }, extent: { value: new T.Vector3(radius, height, flying ? -height * .5 : 0) },
      pixels: { value: 1 }, energy: { value: 1 }, electric: { value: false }
    },
    transparent: true, depthWrite: false, toneMapped: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor,
    vertexShader: /* glsl */`
      attribute vec4 history;
      uniform float clock, pixels, energy;
      uniform vec3 extent;
      uniform bool electric;
      varying vec3 ink;
      float hash(float x){return fract(sin(x * 17.718 + 3.) * 43758.5453);}
      void main(){
        float id = float(gl_VertexID), seed = hash(id);
        float heat, alpha;
        bool diffuse = false;
        vec4 eye;
        if (id < ${around}.0) {
          // Seven curling strands stay attached to the body at any walking speed.
          float strand = mod(id, ${strands}.0), row = floor(id / ${strands}.0);
          float lift = fract(clock * (.76 + .4 * hash(strand)) + hash(strand+10.) + (row + .35*seed) / ${perStrand}.0);
          float a = strand * (6.283185 / ${strands}.0) + clock * .94 + lift * .8 + .22 * sin(6.*lift + strand + clock*3.);
          float r = extent.x * (.85 + .28 * seed + .14 * sin(7.*lift + a));
          vec3 p = vec3(cos(a)*r, extent.z + extent.y*(.09 + .89*lift), sin(a)*r);
          if (electric) p.xz *= .85 + .38 * hash(id + floor(clock*13.));
          eye = modelViewMatrix * vec4(p,1.);
          // Feather a little light behind the small glyphs in the same draw.
          diffuse = mod(row, 3.) == 0.;
          heat = .15 + .65 * (1.-lift);
          alpha = sin(lift * 3.14159) * (.68 + .52*seed);
        } else {
          float lane = mod(id - ${around}.0, ${lanes}.0);
          float age = history.w;
          seed = hash(floor(history.x*31.) + floor(history.z*47.) + lane*71.);
          // Pair particles along two bright threads. Outer sparks drift farther away.
          float band = mod(lane, 2.);
          float phase = band * 3.14159 + (clock-age*${AURA_LIFE})*6.;
          float spread = 1. - .72 * age;
          float scatter = (.045 + age * .24) * (.5 + .36*lane);
          float lift = .48 + spread * (.26 * (band-.5) + .09*sin(phase)) + .1*age*age;
          vec3 size = extent * length(modelMatrix[1].xyz);
          vec3 p = history.xyz + vec3(size.x*.6*spread*cos(phase), size.z + size.y*lift, size.x*.6*spread*sin(phase));
          p += scatter * vec3(seed-.5,hash(seed)-.28,hash(seed+1.)-.5);
          eye = viewMatrix * vec4(p,1.);
          heat = (.45+.5*seed) * (1.-age);
          alpha = (1.-smoothstep(.18,.99,age)) * (.53+.47*seed);
        }
        gl_Position = projectionMatrix * eye;
        float scale = pixels / max(.2,-eye.z);
        gl_PointSize = diffuse ? clamp(scale * .76, 10., 78.) : clamp(scale * (.074 + .061*seed), 6., 13.);
        ink = vec3(diffuse ? -1. : floor(2. + 5.9*seed),heat,alpha*energy);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D atlas;
      uniform vec3 glow, edge;
      varying vec3 ink;
      void main(){
        vec2 uv = vec2(gl_PointCoord.x, 1.-gl_PointCoord.y);
        float halo = max(0.,1.-2.*length(uv-.5));
        float opacity = ink.z * .8 * halo * halo;
        if (ink.x >= 0.) {
          float glyph = texture2D(atlas, vec2((ink.x + .5 + (uv.x-.5)*.72) / ${HALO_GLYPH_COUNT}.0, uv.y)).a;
          opacity = ink.z * (4.2 * glyph + .88 * halo * halo);
        }
        if (opacity < .015) discard;
        gl_FragColor = vec4(mix(glow, edge, ink.y*ink.y) * opacity, ${CLS.fx.toFixed(2)});
      }`
  });
  const points = new T.Points(geo, mat);
  points.name = 'Aura ASCII';
  points.visible = points.frustumCulled = false;
  points.renderOrder = 5;
  points.onBeforeRender = renderer => {
    mat.uniforms.pixels.value = (renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(viewport).y) * .5;
  };
  root.add(points);
  const u = mat.uniforms;
  function hide() { points.visible = false; path.clear(); geo.setDrawRange(0, 0); }
  return {
    points, hide,
    update(time: number, palette: AuraPalette, moving: boolean, energy: number, electric = false, trailOnly = false) {
      if (!u.glow.value.equals(palette.glow) || !u.edge.value.equals(palette.edge)) path.clear();
      u.glow.value.copy(palette.glow); u.edge.value.copy(palette.edge);
      u.clock.value = time; u.energy.value = energy; u.electric.value = electric;
      root.getWorldPosition(center);
      path.advance(center, time, moving);
      let n = around;
      for (let i = 0; i < path.count; i++) {
        const k = path.offset(i), a = path.samples;
        const age = (time - a[k + 3]) / AURA_LIFE;
        for (let j = 0; j < lanes; j++) history.setXYZW(n++, a[k], a[k+1], a[k+2], age);
      }
      if (path.count) {
        history.clearUpdateRanges();
        history.addUpdateRange(around * 4, (n-around) * 4);
        history.needsUpdate = true;
      }
      // Jin has a separate flame silhouette. Keep his wake in the same world-space buffer.
      const start = trailOnly ? around : 0;
      geo.setDrawRange(start, n - start);
      points.visible = n > start;
    },
    dispose() { root.remove(points); geo.dispose(); mat.dispose(); }
  };
}

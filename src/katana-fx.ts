// Katana effects: blade light, sparks shed by the edge, and the vapour trail of each cut.
import { swingTempleRelic } from './temple-relic-model';
import { engraving } from './jin-blade-finish';
import { crossSection } from './arsenal-art';
import { lightHeroBlades } from './hero-blade-art';
import { LEGEND_PROFILE } from './legendary-art';
import { LOOK_PROFILE } from './blade-looks';
import { MANGA_PROFILE } from './manga-swords';
import { JIN_BLADE_PROFILE } from './jin-blades';
import { jinSweep } from './jin-animation';
import * as THREE from 'three';
import { DPR, scene } from './renderer';
import { BLADE_SHEEN_ALPHA, BLADE_SPARK_ALPHA, CLS, markCombatFx, tagMat } from './materials';
import { sam, bladeMat } from './avatar';
import { BELLY_POW, BLADE_PROFILE, bladeSection } from './samurai';
import { BLADE_LAYOUT } from './weapon-models';
import { displayedWeapon, tipZ, type Weapon } from './weapons';
import { player, state } from './state';
import { rnd } from './utils';
import { shopStageActive } from './shop-stage';
import { kuroOpeningCombat } from './kuro-castle';
import { bladeFilm, colorFilm, bladeFlecks, styles } from './melee-fx';
import { cutElement, type MeleeElement } from './melee-elements';
import { attackForm, attackMove } from './combat-moves';
import { attackPose, cutWindow } from './attack-timing';
import { forgeUniforms } from './weapon-forge';
import { MASTERY_MAX, MAX_WEAPON_LEVEL, weaponLevel } from './weapon-upgrades';

// soft personal glow + a cold light that rides on the blade
const samGlow = new THREE.PointLight(0xffe6c0, 0.8, 3.6, 2);
const cuttingTint = new THREE.Color();
const bladeLight = new THREE.PointLight(0xa6dcff, 3, 6, 1.6);
scene.add(samGlow, bladeLight);

// Paint the moving reflections into the steel. Blade-space coordinates keep them on the bevel
// even when the shop preview changes the length or a swing turns the katana edge-on.
const fxTimeU = { value: 0 };
const bladeSheen = {
  uPanel: { value: null as THREE.Texture | null },
  uCarved: { value: false },
  uBladeStrength: { value: 0 },
  uBladeLightning: { value: 0 },
  uBladeTime: fxTimeU,
  uBladeCurve: new THREE.Uniform<number>(BLADE_PROFILE.curve),
  uBladeWidth: new THREE.Uniform<number>(BLADE_PROFILE.width),
  uBladeTaper: new THREE.Uniform<number>(BLADE_PROFILE.taper),
  uBladeBelly: new THREE.Uniform<number>(BLADE_PROFILE.belly),
  uBladeGlints: { value: new THREE.Vector3() },
  uBladeColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }
};
{
  const compile = bladeMat.onBeforeCompile;
  const cacheKey = bladeMat.customProgramCacheKey.bind(bladeMat);
  bladeMat.onBeforeCompile = (shader, renderer) => {
    compile.call(bladeMat, shader, renderer);
    // A dev reload can reuse the forged material with its previous hook.
    if ('uBladeStrength' in shader.uniforms) return;
    Object.assign(shader.uniforms, bladeSheen);
    shader.vertexShader = 'varying vec2 vBlade;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvBlade = position.yz;'
    );
    shader.fragmentShader = /* glsl */`
      varying vec2 vBlade;
      uniform float uBladeStrength;
      uniform sampler2D uPanel;
      uniform bool uCarved;
      uniform float uBladeLightning;
      uniform float uBladeTime;
      uniform float uBladeCurve;
      uniform float uBladeWidth;
      uniform float uBladeTaper;
      uniform float uBladeBelly;
      uniform vec3 uBladeGlints;
      uniform vec3 uBladeColors[3];
      float lHash(float n) { return fract(sin(n) * 43758.5453123); }
      // Piecewise-linear 1D noise produces sharp electrical kinks like real lightning
      float lNoise(float x) {
        float i = floor(x), f = fract(x);
        return mix(lHash(i), lHash(i + 1.0), f) * 2.0 - 1.0;
      }
      float lBolt(float t, float seed) {
        return lNoise(t * 4.5 + seed) * 0.20
             + lNoise(t * 10.5 + seed * 1.7) * 0.105
             + lNoise(t * 23.0 + seed * 2.3) * 0.052
             + lNoise(t * 47.0 + seed * 3.1) * 0.024
             + lNoise(t * 95.0 + seed * 4.3) * 0.011;
      }
      float lBranch(float along, float across, float startA, float endA, float startC, float slope, float seed) {
        if (along < startA || along > endA) return 1.0;
        float u = (along - startA) / max(0.001, endA - startA);
        float c = startC + slope * u + lBolt(u * 0.55 + seed * 0.1, seed) * (0.28 + 0.55 * u);
        float d = abs(across - c);
        // Taper the branch toward its tip
        return d / max(0.28, 1.0 - u * 0.72);
      }
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
      #include <emissivemap_fragment>
      if (uBladeStrength > 0.0) {
        float along = clamp((vBlade.y - ${BLADE_PROFILE.base.toFixed(3)}) / ${BLADE_PROFILE.length.toFixed(3)}, 0.0, 1.0);
        float belly = uBladeBelly * sin(3.14159265 * pow(along, ${BELLY_POW.toFixed(2)}));
        float width = uBladeWidth - uBladeTaper * along + belly;
        float center = uBladeCurve * along * along - belly * 0.5;
        float across = (vBlade.x - center) / width + 0.5;
        float bevel = 1.0 - smoothstep(0.08, 0.59, across);
        vec3 d = abs(vec3(along + across * 0.027) - uBladeGlints);
        vec3 flashes = 1.0 - smoothstep(vec3(0.006), vec3(0.115), d);
        flashes *= flashes;
        vec3 glints = flashes.x * uBladeColors[0] + flashes.y * uBladeColors[1] + flashes.z * uBladeColors[2];
        vec3 tint = mix(uBladeColors[0], uBladeColors[1], smoothstep(0.12, 0.85, along));
        float grain = 0.9 + 0.1 * sin(along * 121.0 + across * 8.0);
        totalEmissiveRadiance *= mix(0.28, 0.50, bevel);
        totalEmissiveRadiance += uBladeStrength * (tint * bevel * grain * 0.48 + glints * (0.24 + bevel * 1.55));
        if (uBladeLightning > 0.5) {
          // Deepen moonlit steel contrast so the neon-cyan lightning drawing reads razor-sharp
          totalEmissiveRadiance *= 0.48;
          // Main jagged lightning trunk curving naturally around the eclipse cutout (~along 0.67)
          float holeDeflect = -0.22 * exp(-pow((along - 0.67) / 0.11, 2.0));
          float trunk = 0.50 + holeDeflect + lBolt(along, 11.3) * 0.68;
          float dMain = abs(across - trunk);
          // Secondary erratic arc hugging the lower edge
          float arc2 = 0.24 + lBolt(along * 1.15, 37.9) * 0.42;
          float dArc2 = abs(across - arc2) / 0.72;
          // Realistic forked branches shooting diagonally off the main trunk
          float b1 = lBranch(along, across, 0.14, 0.33, 0.50 + lBolt(0.14, 11.3) * 0.68, -0.44, 21.7);
          float b2 = lBranch(along, across, 0.28, 0.50, 0.50 + lBolt(0.28, 11.3) * 0.68,  0.46, 43.1);
          float b3 = lBranch(along, across, 0.45, 0.64, 0.50 + lBolt(0.45, 11.3) * 0.68, -0.42, 67.5);
          float b4 = lBranch(along, across, 0.58, 0.80, 0.50 - 0.12 + lBolt(0.58, 11.3) * 0.68, 0.52, 89.2);
          float b5 = lBranch(along, across, 0.76, 0.94, 0.50 - 0.11 + lBolt(0.76, 11.3) * 0.68, -0.38, 113.7);
          float dFork = min(min(b1, b2), min(b3, min(b4, b5)));
          float dAll = min(dMain, min(dFork * 1.15, dArc2 * 1.35));
          float env = smoothstep(0.02, 0.09, along) * (1.0 - smoothstep(0.92, 0.99, along));
          // Electric surge running along the bolt + subtle crackle flicker
          float surge = 0.86 + 0.26 * sin(along * 15.0 - uBladeTime * 11.0);
          float crackle = 0.92 + 0.16 * lHash(floor(uBladeTime * 24.0) + floor(along * 12.0) * 7.3);
          float core = exp(-dAll * 115.0);
          float neon = exp(-dAll * 29.0);
          float aura = exp(-dAll * 9.5);
          vec3 boltCol = (vec3(0.92, 1.0, 1.0) * core * 1.65
                        + vec3(0.0, 0.96, 1.0) * neon * 1.25
                        + vec3(0.02, 0.56, 1.0) * aura * 0.42) * env * surge * crackle;
          totalEmissiveRadiance += boltCol * (0.85 + 0.35 * uBladeStrength);
        }
      }
    `).replace('#include <opaque_fragment>', /* glsl */`
      if (uBladeStrength > 0.0) {
        // Keep the forge lights from bleaching the coloured steel while preserving its reflections.
        outgoingLight = mix(totalEmissiveRadiance, outgoingLight, 0.25);
      }
      // Keep the holes, teeth and forged bevels of the bespoke greatswords.
      if (uCarved && vForge.z > .5) {
        vec2 uv = vForge.xy;
        float inside = smoothstep(.09,.18,min(uv.y,1.-uv.y));
        float vein = 1.-smoothstep(.018,.043,abs(uv.y-.5));
        vec3 panel = texture2D(uPanel,vec2(uv.x,(uv.y-.5)*1.32+.5)).rgb;
        float flash = pow(.5+.5*cos(uv.x*16.-uBladeTime*4.6),7.);
        vec3 light = panel*(.94+.54*flash)+outgoingLight*.12;
        outgoingLight = mix(outgoingLight,light+vein*emissive*(.64+flash),inside);
      }
      #include <opaque_fragment>
    `).replace(/}\s*$/, `  if (uBladeStrength > 0.0) gl_FragColor.a = ${BLADE_SHEEN_ALPHA.toFixed(2)};\n}`);
  };
  bladeMat.customProgramCacheKey = () => cacheKey() + '|blade-sheen-v2';
}

// ---------------------------------------------------------------- blade halo
// a soft diffuse sleeve of light around the blade in the weapon's own colour: faint at rest, blazing in the cut
function makeDiffuseHaloMat(color: number, power: number, key: string) {
  const mat = tagMat(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.light);
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vHaloN, vHaloV;\nvarying float vHaloZ;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHaloZ = position.z;\nvHaloN = normalize(normalMatrix * normal);')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvHaloV = -mvPosition.xyz;');
    sh.fragmentShader = 'varying vec3 vHaloN, vHaloV;\nvarying float vHaloZ;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          float ndv = abs(dot(normalize(vHaloN), normalize(vHaloV)));
          float softEdge = pow(clamp(ndv, 0.0, 1.0), ${power.toFixed(2)});
          float endFade = smoothstep(1.5, 0.62, abs(vHaloZ));
          diffuseColor.a *= softEdge * endFade;
        }`);
  };
  mat.customProgramCacheKey = () => `blade-halo-${key}`;
  return mat;
}
const haloMat = makeDiffuseHaloMat(0xbfe4ff, 2.6, 'outer');
const haloCore = makeDiffuseHaloMat(0xffffff, 2.0, 'inner');
const halo = new THREE.Group();
{
  const g = new THREE.CapsuleGeometry(1, 1, 8, 16).rotateX(Math.PI / 2);   // axis along z
  const outer = new THREE.Mesh(g, haloMat), inner = new THREE.Mesh(g, haloCore);
  outer.name = 'outer'; inner.name = 'inner'; halo.add(outer, inner);
}
sam.katana.add(halo);
const offhandHalo = halo.clone();
const leftLight = new THREE.Color();
offhandHalo.visible = false;
sam.offhand.add(offhandHalo);

// ---------------------------------------------------------------- blade flames
// Three crossed ribbons from guard to tip. The weapon's native fire returns
// when the temporary elemental coating fades.
const flameUniforms = {
  uTime: { value: 0 },
  uIgnition: { value: 0 },
  uStyle: { value: 0 },
  uInk: { value: new THREE.Color() },
  uRim: { value: new THREE.Color() },
  uIntensity: { value: 1 },
  uCore: { value: new THREE.Color(0xfff0a8) },
  uMid: { value: new THREE.Color(0xff6218) },
  uEdge: { value: new THREE.Color(0xd81808) }
};
const flameMat = new THREE.ShaderMaterial({
  uniforms: flameUniforms,
  transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
  vertexShader: /* glsl */`
    uniform float uTime, uIgnition;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = position;
      p.xy *= 1. + uIgnition * 2.8;
      p.z += uv.y * .26 * uIgnition;
      // subtle licking whip along the upper half of the flame sheath
      float whip = smoothstep(0.15, 1.0, uv.y);
      p.x += sin(uv.y * 11.0 - uTime * 13.0) * 0.014 * whip;
      p.y += cos(uv.y * 9.0 - uTime * 11.5) * 0.012 * whip;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uIntensity, uIgnition;
    uniform float uStyle;
    uniform vec3 uInk, uRim;
    uniform vec3 uCore, uMid, uEdge;
    varying vec2 vUv;
    float fhash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float fnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(fhash(i), fhash(i + vec2(1.0, 0.0)), f.x),
                 mix(fhash(i + vec2(0.0, 1.0)), fhash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float across = abs(vUv.x - 0.5) * 2.0;
      float along = vUv.y;
      float n1 = fnoise(vec2(vUv.x * 3.4, along * 5.2 - uTime * 6.2));
      float n2 = fnoise(vec2(vUv.x * 7.2 + uTime * 1.4, along * 10.5 - uTime * 10.8));
      float n = n1 * 0.65 + n2 * 0.35;
      float rootFade = smoothstep(0.0, 0.10, along);
      float tipFade = 1.0 - smoothstep(0.68, 1.0, along);
      float envelope = rootFade * tipFade;
      float tongue = (1.0 - across) * (0.68 + 0.42 * envelope) + (n - 0.46) * (0.58 + 0.35 * along);
      float alpha = smoothstep(0.24, 0.78, tongue) * rootFade * (1.0 - smoothstep(0.86, 1.0, along));
      float heat = clamp((1.0 - across) * 0.72 + n * 0.55 - along * 0.18, 0.0, 1.0);
      vec3 col = mix(uEdge, uMid, smoothstep(0.18, 0.56, heat));
      col = mix(col, uCore, smoothstep(0.56, 0.90, heat));
      if (uIgnition > 0. && uStyle == 0.) {
        col = mix(vec3(.85,.008,.001),vec3(1.,.19,.009),smoothstep(.27,.74,heat));
        col += vec3(.65,.53,.12)*smoothstep(.78,.96,heat);
      } else if (uIgnition > 0.) {
        float x = vUv.x*2.-1.;
        float width = .48;
        float offset = 0.;
        if(uStyle==1.) {
          width += .34*abs(2.*fract(along*9.)-1.);
        } else if(uStyle==2.) {
          offset = .97*(fnoise(vec2(along*14.,floor(uTime*14.)))-.5);
          width = .29;
        } else {
          offset = .31*sin(16.*along-11.*uTime+2.*n);
          width = uStyle==3. ? .54 : .26;
        }
        float hot = 1.-smoothstep(0.,width,abs(x-offset));
        col = mix(uInk,uRim,hot*hot*.78);
        alpha = envelope*(hot+.29*heat)*(1.-smoothstep(.72,1.,across));
      }
      if (alpha < 0.045) discard;
      float bright = alpha * uIntensity * (0.95 + 0.35 * n);
      gl_FragColor = vec4(col * bright, ${CLS.light.toFixed(2)});
      #include <colorspace_fragment>
    }`
});
flameMat.userData.cls = CLS.light;
const bladeFlames = new THREE.Group();
bladeFlames.name = 'blade-flames';
{
  // PlaneGeometry(width, length) oriented along +z (vUv.y: 0 at guard -> 1 at tip)
  const gA = new THREE.PlaneGeometry(1, 1, 2, 16).rotateX(Math.PI / 2);
  const gB = new THREE.PlaneGeometry(1, 1, 2, 16).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
  const gC = new THREE.PlaneGeometry(1, 1, 2, 16).rotateX(Math.PI / 2).rotateZ(Math.PI / 4);
  for (const g of [gA, gB, gC]) {
    const m = new THREE.Mesh(g, flameMat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    bladeFlames.add(m);
  }
}
bladeFlames.visible = false;
sam.katana.add(markCombatFx(bladeFlames));
const offhandFlames = bladeFlames.clone();
offhandFlames.visible = false;
sam.offhand.add(markCombatFx(offhandFlames));
const C1 = new THREE.Color(), C2 = new THREE.Color(), CG = new THREE.Color();
let fxWeapon: Weapon | undefined;
/** resolved blade metrics for the currently displayed weapon (handles manga models, looks & forms) */
function bladeMetrics(w: Weapon) {
  if (w.stockProfile) return { base:w.stockProfile.base, scale:1, profile:w.stockProfile };
  if (w.profile) return { base: w.profile.base, scale: 1, profile: w.profile };
  if (w.legend) {
    const profile = LEGEND_PROFILE[w.legend];
    return { base: profile.base, scale: 1, profile };
  }
  if (w.mangaModel) {
    return { base: BLADE_PROFILE.base, scale: w.width ?? 1, profile: MANGA_PROFILE[w.mangaModel] };
  }
  const { base, width: baseScale, profile: formProfile } = BLADE_LAYOUT[w.form ?? 'katana'];
  return { base, scale: baseScale * (w.width ?? 1), profile: w.jinBlade ? JIN_BLADE_PROFILE : w.look ? LOOK_PROFILE[w.look] : formProfile };
}
/** the blade's colours changed (another weapon in hand) */
function setWeaponFx(w: Weapon) {
  fxWeapon = w;
  leftLight.set(w.accent ?? (w.id === 'aurora-lumen' ? 0xff2889 : w.fx.glow));
  CG.set(w.fx.glow); C1.set(w.fx.hot); C2.set(w.fx.cool);
  haloMat.color.copy(CG); haloCore.color.copy(CG).lerp(WHITE, 0.35); bladeLight.color.copy(CG);
  const { base, scale, profile } = bladeMetrics(w);
  const len = tipZ(w) - base, r = 0.027 * w.fx.halo;
  // the halo is a straight sleeve laid along the chord from the blade's root to its point;
  // broad-bellied twin blades, heavy cleavers and manga broadswords get a wider sleeve
  const width = (w.form === 'dual' || w.form === 'cleaver' || w.mangaModel || w.jinBlade || w.legend)
    ? scale * bladeSection(profile, 0.6).width / BLADE_PROFILE.width
    : scale;
  const haloTight = w.design ? .32 : w.sigil || w.stockProfile ? .46 : w.legend ? 0.6 : w.id === 'verdugo-luna' ? 0.52 : 1;
  const rise = bladeRise(w, 1);
  for (const glow of [halo, offhandHalo]) {
    const span = glow === offhandHalo && w.id === 'aurora-lumen' ? len * 0.56 : len;
    const outer = glow.getObjectByName('outer')!, inner = glow.getObjectByName('inner')!;
    outer.scale.set(r * haloTight, r * 0.55 * width * haloTight, span / 3);
    inner.scale.set(r * 0.35 * haloTight, r * 0.2 * width * haloTight, span / 3);
    glow.position.set(0, 0.004 * width + rise / 2, base + span / 2);
    glow.rotation.x = -Math.atan2(rise, span);
  }
  flameUniforms.uCore.value.copy(C1);
  flameUniforms.uMid.value.copy(CG);
  flameUniforms.uEdge.value.copy(C2);
  const flameLen = len * 1.14, flameW = Math.max(0.11, 0.085 * width * w.fx.halo * 0.65);
  for (const fl of [bladeFlames, offhandFlames]) {
    fl.scale.set(flameW, flameW, flameLen);
    fl.position.set(0, 0.004 * width + rise / 2, base + flameLen * 0.46);
    // Keep the furnace vents readable. Flames lick just over the spine.
    if (w.legend === 'forge') {
      fl.scale.set(.11, .17, len);
      fl.position.y = .118;
    } else if (w.sigil || w.stockProfile) fl.scale.set(.055,.076,len);
    fl.rotation.x = -Math.atan2(rise, len);
  }
  bladeSheen.uCarved.value = !!w.mangaModel && !w.bossDrop;
  if (bladeSheen.uCarved.value) {
    bladeSheen.uPanel.value = w.mangaModel === 'winged' ? engraving('seraph',0xb9a26a)
      : w.mangaModel === 'buster' ? engraving('forge',0x372324)
      : w.mangaModel === 'fang' ? engraving('thunder',0x362956)
      : w.id === 'verdugo-luna' ? engraving('frost',0x234774) : engraving('ember',0x5b201a);
  }
  bladeSheen.uBladeLightning.value = w.id === 'verdugo-luna' ? 1 : 0;
  bladeSheen.uBladeCurve.value = (w.form === 'spear' || w.form === 'rapier') ? 0 : profile.curve;
  bladeSheen.uBladeWidth.value = profile.width;
  bladeSheen.uBladeTaper.value = profile.taper;
  bladeSheen.uBladeBelly.value = profile.belly;
  // every sword gets a 3-colour spark palette so sparks travel the full blade even on starter blades
  const palette: readonly [number, number, number] = w.fx.sparks ?? [w.fx.glow, w.fx.hot, w.fx.cool];
  bladeSheen.uBladeColors.value.forEach((color, i) => color.set(palette[i]));
  for (let i = 0; i < edgeColors.count; i++) {
    edgeColor.set(palette[i % palette.length]);
    edgeColors.setXYZ(i, edgeColor.r, edgeColor.g, edgeColor.b);
  }
  edgeColors.needsUpdate = true;
}

// Travelling flashes live on the cutting edge in blade space. Loose sparks are emitted on contact and on cuts.
const WHITE = new THREE.Color(0xffffff), edgeColor = new THREE.Color();
const BLADE_GLINTS = 3, ASCII_EDGE_SPARKS = BLADE_GLINTS + 42, EDGE_SPARKS = BLADE_GLINTS + 112;
const edgePositions = new THREE.BufferAttribute(new Float32Array(EDGE_SPARKS * 3), 3).setUsage(THREE.DynamicDrawUsage);
const edgePulses = new THREE.BufferAttribute(new Float32Array(EDGE_SPARKS), 1).setUsage(THREE.DynamicDrawUsage);
const edgeColors = new THREE.BufferAttribute(new Float32Array(EDGE_SPARKS * 3), 3);
const edgeSeeds = new THREE.BufferAttribute(new Float32Array(EDGE_SPARKS), 1);
for (let i = 0; i < EDGE_SPARKS; i++) {
  edgeSeeds.setX(i, i < BLADE_GLINTS ? 0.01 * (i + 1) : ((i * 0.61803398875) % 1));
}
const edgeGeo = new THREE.BufferGeometry();
edgeGeo.setAttribute('position', edgePositions);
edgeGeo.setAttribute('color', edgeColors);
edgeGeo.setAttribute('aPulse', edgePulses);
edgeGeo.setAttribute('aSeed', edgeSeeds);
const edgeViewport = new THREE.Vector4();
const hiResU = { value: 0 };
const edgeMat = new THREE.ShaderMaterial({
  uniforms: {
    uViewportHeight: { value: 1 },
    uRasterScale: { value: 1 },
    uTime: fxTimeU,
    uHiRes: hiResU,
    uHeat: { value: 0 }
  },
  vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
  vertexShader: /* glsl */`
    uniform float uViewportHeight, uRasterScale, uTime, uHiRes, uHeat;
    attribute float aPulse;
    attribute float aSeed;
    varying vec3 vTint;
    varying float vPulse;
    varying float vSeed;
    varying float vGlitch;
    float ehash(float n) { return fract(sin(n) * 43758.5453123); }
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * p;
      vPulse = aPulse;
      vTint = color;
      vSeed = aSeed;
      vGlitch = 0.0;
      if (uHiRes > 0.5) {
        float gTick = floor(uTime * 22.0);
        float gh = ehash(aSeed * 127.1 + gTick * 31.7);
        float isGlint = step(aSeed, 0.04);
        float glitch = step(0.78 - 0.20 * uHeat, gh) * (1.0 - isGlint * 0.5);
        vGlitch = glitch;
        // crisp horizontal digital jitter on glitched ticks
        float snapX = (ehash(aSeed * 73.3 + gTick * 19.1) - 0.5) * 0.024 * (1.0 + uHeat * 1.4);
        float snapY = (ehash(aSeed * 41.9 + gTick * 11.3) - 0.5) * 0.008 * (1.0 + uHeat);
        gl_Position.xy += glitch * vec2(snapX, snapY) * gl_Position.w;
        float fineScale = isGlint > 0.5 ? 0.052 : mix(0.017, 0.038, fract(aSeed * 9.37));
        float size = fineScale * uViewportHeight * projectionMatrix[1][1] / max(1.0, -p.z);
        float minPx = isGlint > 0.5 ? 5.0 : 2.2;
        float maxPx = isGlint > 0.5 ? 10.5 : (glitch > 0.5 ? 9.0 : 6.8);
        gl_PointSize = mix(0.72, 1.0, aPulse) * clamp(size, minPx * uRasterScale, maxPx * uRasterScale);
      } else {
        float size = 0.065 * uViewportHeight * projectionMatrix[1][1] / max(1.0, -p.z);
        gl_PointSize = mix(0.66, 1.0, aPulse) * clamp(size, 8.0 * uRasterScale, 17.0 * uRasterScale);
      }
    }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uHiRes;
    varying vec3 vTint;
    varying float vPulse;
    varying float vSeed;
    varying float vGlitch;
    float sparkShape(vec2 q, float kind) {
      vec2 a = abs(q);
      if (kind < 0.30) {
        // ultra-fine pixel diamond / mote
        float d = a.x + a.y;
        return 1.0 - smoothstep(0.12, 0.42, d);
      } else if (kind < 0.62) {
        // crisp ASCII-like '+' / '*' micro-cross
        float crossA = (1.0 - smoothstep(0.06, 0.18, min(a.x, a.y))) * (1.0 - smoothstep(0.18, 0.48, max(a.x, a.y)));
        float core = 1.0 - smoothstep(0.05, 0.22, length(q));
        return clamp(crossA * 0.9 + core * 0.85, 0.0, 1.0);
      } else if (kind < 0.84) {
        // horizontal glitch sliver / micro-scanline dash
        float bar = (1.0 - smoothstep(0.05, 0.14, a.y)) * (1.0 - smoothstep(0.28, 0.48, a.x));
        return bar;
      } else {
        // twin split glitch pixels (':')
        vec2 q1 = abs(q - vec2(0.0, 0.18));
        vec2 q2 = abs(q + vec2(0.0, 0.18));
        float d1 = 1.0 - smoothstep(0.07, 0.16, max(q1.x, q1.y));
        float d2 = 1.0 - smoothstep(0.07, 0.16, max(q2.x, q2.y));
        return max(d1, d2);
      }
    }
    void main() {
      if (uHiRes > 0.5) {
        vec2 q = gl_PointCoord - 0.5;
        float kind = fract(vSeed * 13.7 + floor(uTime * 18.0) * 0.29 * vGlitch);
        float m = sparkShape(q, kind);
        if (vGlitch > 0.5) {
          // chromatic RGB split along X for crisp digital glitch feel
          float shift = 0.15;
          float mR = sparkShape(q + vec2(shift, 0.0), kind);
          float mB = sparkShape(q - vec2(shift, 0.0), kind);
          float peak = max(m, max(mR, mB));
          if (peak * vPulse < 0.06) discard;
          vec3 colR = mix(vTint, vec3(1.0, 0.35, 0.55), 0.35);
          vec3 colB = mix(vTint, vec3(0.35, 0.92, 1.0), 0.35);
          vec3 rgb = vTint * m * 1.15 + colR * mR * 0.55 + colB * mB * 0.55 + vec3(1.0) * (m * m * 0.55);
          gl_FragColor = vec4(rgb * vPulse * 1.45, ${BLADE_SPARK_ALPHA.toFixed(2)});
        } else {
          if (m * vPulse < 0.06) discard;
          vec3 rgb = mix(vTint, vec3(1.0), 0.32 * m) * (m * vPulse * 1.35);
          gl_FragColor = vec4(rgb, ${BLADE_SPARK_ALPHA.toFixed(2)});
        }
        #include <colorspace_fragment>
        return;
      }
      vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
      float r = length(p);
      float bloom = 0.33 * (1.0 - smoothstep(0.10, 0.85, r));
      float arms = (1.0 - smoothstep(0.04, 0.24, min(p.x, p.y))) * (1.0 - smoothstep(0.14, 0.86, max(p.x, p.y)));
      float center = 1.0 - smoothstep(0.03, 0.19, r);
      float value = vPulse * (bloom + 0.69 * arms + 0.37 * center);
      if (value < 0.045) discard;
      float cls = value > 0.13 ? ${BLADE_SPARK_ALPHA.toFixed(2)} : ${CLS.light.toFixed(2)};
      gl_FragColor = vec4(mix(vTint, vec3(1.0), 0.16 * center) * value, cls);
      #include <colorspace_fragment>
    }`
});
const edgeSparks = new THREE.Points(edgeGeo, edgeMat);
edgeSparks.name = 'blade-sparks';
edgeSparks.frustumCulled = false;
edgeSparks.visible = false;
edgeSparks.renderOrder = 5;
edgeSparks.onBeforeRender = renderer => {
  const height = renderer.getCurrentViewport(edgeViewport).w;
  edgeMat.uniforms.uViewportHeight.value = height;
  edgeMat.uniforms.uRasterScale.value = height / innerHeight;
};
sam.katana.add(markCombatFx(edgeSparks));
const offhandSparks = edgeSparks.clone();
offhandSparks.name = 'offhand-sparks';
offhandSparks.onBeforeRender = edgeSparks.onBeforeRender;
sam.offhand.add(markCombatFx(offhandSparks));
function cuttingEdge(w: Weapon, t: number) {
  if (w.stockProfile) {
    const {center, r} = crossSection(w,t);
    return center-r;
  }
  const { scale, profile } = bladeMetrics(w);
  if (w.form === 'spear' && !w.legend) return -BLADE_PROFILE.width * 0.52 * Math.pow(Math.sin(Math.PI * t), 0.72) * scale;
  const { center, width } = bladeSection(profile, t);
  return (center - width * 0.5) * scale;
}
/** height of the blade's centre line at `t` (0 root … 1 point): curved blades rise off the hilt's axis */
function bladeRise(w: Weapon, t: number) {
  if (w.stockProfile) return crossSection(w,t).center;
  const { scale, profile } = bladeMetrics(w);
  return (w.form === 'dual' || w.form === 'odachi' || w.jinBlade || w.sigil || w.id === 'katana-wetzermon' || w.id === 'katana-wetzermon-oscuro') ? bladeSection(profile, t).center * scale : 0;
}
const katanaWorldQ = new THREE.Quaternion(), katanaInvQ = new THREE.Quaternion(), localDown = new THREE.Vector3();
function updateEdgeSparks(w: Weapon, heat: number, displaying: boolean) {
  const hasBlade = w.form !== 'staff' || Boolean(w.fx.sparks);
  const hiRes = state.viewMode === '3d';
  const active = hasBlade && !state.dead;
  edgeSparks.visible = active && !w.temple && !w.jinBlade && (!w.design || heat > .05);
  offhandSparks.scale.z = w.id === 'aurora-lumen' ? 0.56 : 1;
  offhandSparks.position.z = (1 - offhandSparks.scale.z) * BLADE_LAYOUT.dual.base;
  offhandSparks.visible = edgeSparks.visible && w.form === 'dual';
  bladeSheen.uBladeStrength.value = active ? (w.fx.sparks ? 1 : 0.65) + heat * 0.42 : 0;
  edgeMat.uniforms.uHeat.value = heat;
  edgeGeo.setDrawRange(0, hiRes ? EDGE_SPARKS : ASCII_EDGE_SPARKS);
  if (!edgeSparks.visible) return;
  const { base, scale, profile } = bladeMetrics(w);
  const length = tipZ(w) - base;
  const time = state.time;
  const glints = bladeSheen.uBladeGlints.value;
  const blood = w.fx.extra === 'blood';
  const flames = w.fx.extra === 'flames';
  if (blood || flames) {
    sam.katana.getWorldQuaternion(katanaWorldQ);
    katanaInvQ.copy(katanaWorldQ).invert();
    localDown.set(0, blood ? -1 : 1, 0).applyQuaternion(katanaInvQ);
  }
  for (let i = 0; i < BLADE_GLINTS; i++) {
    const cycle = (time * (0.72 + i * 0.09) + i * 0.34) % 1;
    const travel = cycle * 1.18 - 0.08;
    glints.setComponent(i, travel);
    const along = THREE.MathUtils.clamp(travel, 0.02, 0.98);
    // Straddle the bevel so depth testing keeps the flash on the steel from either side.
    edgePositions.setXYZ(i, 0, cuttingEdge(w, along) - 0.004, base + along * length);
    const fade = THREE.MathUtils.smoothstep(travel, 0.02, 0.14) * (1 - THREE.MathUtils.smoothstep(travel, 0.84, 0.98));
    edgePulses.setX(i, fade * (0.94 + 0.24 * Math.sin(time * 26 + i * 2)));
  }
  const activeTotal = hiRes ? EDGE_SPARKS : ASCII_EDGE_SPARKS;
  const count = activeTotal - BLADE_GLINTS;
  const baseCount = ASCII_EDGE_SPARKS - BLADE_GLINTS;
  for (let i = 0; i < count; i++) {
    const idx = i + BLADE_GLINTS;
    if (i >= baseCount) {
      // Extra fine glitch-mote cloud hugging the blade in 3D high-res mode
      const k = i - baseCount;
      const speed = 0.45 + (k % 7) * 0.11 + heat * 0.4;
      const u = (time * speed + k * 0.381966) % 1;
      const along = 0.03 + u * 0.95;
      const sec = bladeSection(profile, THREE.MathUtils.clamp(along, 0.02, 0.98));
      const gStep = Math.floor(time * 20 + k * 0.7);
      const jitter = Math.sin(gStep * 12.9898 + k * 78.233) * 43758.5453;
      const jFrac = jitter - Math.floor(jitter);
      const glitchPop = jFrac > 0.82 ? (jFrac - 0.82) * 0.16 : 0;
      const angle = k * 2.39996 + time * (3.2 + (k % 3) * 1.3);
      const radial = 0.012 + (k % 5) * 0.006 + glitchPop + heat * 0.022;
      const lane = (Math.sin(angle) * 0.56) + (k % 2 === 0 ? -0.18 : 0.12);
      const xOff = Math.cos(angle) * radial;
      const y = (sec.center + sec.width * lane) * scale + Math.sin(angle) * radial * 0.55;
      edgePositions.setXYZ(idx, xOff, y, base + along * length);
      const blink = 0.45 + 0.55 * Math.sin(time * 29 + k * 3.17);
      const fade = THREE.MathUtils.smoothstep(u, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(u, 0.88, 1));
      edgePulses.setX(idx, fade * blink * (displaying ? 1.15 : 0.95 + 0.35 * heat));
    } else if ((blood || flames) && i % 2 === 0) {
      // Blood-dripping sparks fall straight down; flame sparks dance & rise upward off the blazing blade
      const speed = (flames ? 1.05 : 0.68) + (i % 5) * (flames ? 0.2 : 0.14);
      const dropT = (time * speed + i * 0.371) % 1;
      const along = 0.05 + ((i * 0.618 + Math.floor(time * speed + i * 0.371) * 0.29) % 0.90);
      const sec = bladeSection(profile, along);
      const edgeY = (sec.center - sec.width * (flames ? 0.1 : 0.5)) * scale;
      const fallPhase = Math.max(0, (dropT - (flames ? 0.08 : 0.18)) / (flames ? 0.92 : 0.82));
      const dropDist = (flames ? 0.34 : 0.42) * fallPhase * (flames ? (0.4 + 0.6 * fallPhase) : fallPhase);
      const sway = flames ? Math.sin(time * 14 + i * 2.1) * 0.028 * fallPhase : 0;
      const px = Math.sin(i * 3.1) * 0.01 + sway + localDown.x * dropDist;
      const py = edgeY - (flames ? 0 : 0.005) + localDown.y * dropDist;
      const pz = base + along * length + localDown.z * dropDist;
      edgePositions.setXYZ(idx, px, py, pz);
      const pulse = THREE.MathUtils.smoothstep(dropT, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(dropT, 0.72, 1));
      edgePulses.setX(idx, pulse * (displaying ? 1.2 : 1.0 + 0.25 * heat));
    } else {
      // Sparks circulating continuously around the entire blade:
      // · 60% trace a closed loop along the cutting edge -> tip -> spine -> base
      // · 40% spiral across both faces of the blade in 3D so it shimmers from any angle (including Photo Mode F)
      const speed = 0.36 + (i % 5) * 0.09;
      const u = (time * speed + i * 0.6180339) % 1;
      const blink = 0.55 + 0.40 * Math.sin(time * 19 + i * 2.39);
      let along: number, lane: number, xOff: number;
      if (i % 5 < 3) {
        // Perimeter circulation: up the cutting edge, around the tip, back down the spine, around the guard
        if (u < 0.46) {
          along = 0.03 + (u / 0.46) * 0.94;
          lane = -0.52;
        } else if (u < 0.50) {
          const k = (u - 0.46) / 0.04;
          along = 0.97 + Math.sin(k * Math.PI) * 0.025;
          lane = -0.52 + k * 1.02;
        } else if (u < 0.96) {
          along = 0.97 - ((u - 0.50) / 0.46) * 0.94;
          lane = 0.50;
        } else {
          const k = (u - 0.96) / 0.04;
          along = 0.03;
          lane = 0.50 - k * 1.02;
        }
        xOff = Math.sin(u * Math.PI * 8 + i * 1.7) * 0.015;
      } else {
        // Helical swirl wrapping across both faces of the blade from hilt to tip
        along = 0.04 + u * 0.92;
        const spin = u * Math.PI * 4 + i * 1.9;
        lane = Math.sin(spin) * 0.46;
        xOff = Math.cos(spin) * 0.018;
      }
      const sec = bladeSection(profile, THREE.MathUtils.clamp(along, 0.02, 0.98));
      const y = (sec.center + sec.width * lane) * scale;
      edgePositions.setXYZ(idx, xOff, y, base + along * length);
      const fade = i % 5 < 3 ? 1 : THREE.MathUtils.smoothstep(u, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(u, 0.90, 1));
      edgePulses.setX(idx, fade * blink * (displaying ? 1.05 : 0.9 + 0.2 * heat));
    }
  }
  edgePositions.needsUpdate = true;
  edgePulses.needsUpdate = true;
}

const SPARKS = 900;
const spPos = new Float32Array(SPARKS * 3), spCol = new Float32Array(SPARKS * 3), spVel = new Float32Array(SPARKS * 3);
const spLife = new Float32Array(SPARKS), spMax = new Float32Array(SPARKS).fill(1);
// per spark: how much gravity pulls it (1 = a spark that falls, < 0 = a mote of light that floats up)
const spGrav = new Float32Array(SPARKS).fill(1);
spPos.fill(-999);
const spGeo = new THREE.BufferGeometry();
spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
// additive colour, but the alpha channel is overwritten with the "light" class so the ASCII pass
// draws spark cells with the bright light glyph ramp instead of the grass underneath
const sparkMat = new THREE.PointsMaterial({
  size: 0.11, vertexColors: true, transparent: true, depthWrite: false, fog: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor
});
sparkMat.userData.cls = CLS.light;
sparkMat.customProgramCacheKey = () => 'katana-sparks-hires';
sparkMat.onBeforeCompile = sh => {
  sh.uniforms.uHiRes = hiResU;
  sh.uniforms.uT = fxTimeU;
  sh.vertexShader = `uniform float uHiRes, uT;\nvarying float vSpSeed, vSpGlitch;\n` + sh.vertexShader
    .replace('#include <project_vertex>', /* glsl */`
      #include <project_vertex>
      vSpSeed = fract(sin(dot(position.xz + position.y, vec2(12.9898, 78.233))) * 43758.5453);
      vSpGlitch = 0.0;
      if (uHiRes > 0.5) {
        float gTick = floor(uT * 24.0);
        float gh = fract(sin(vSpSeed * 93.7 + gTick * 23.1) * 43758.5453);
        vSpGlitch = step(0.74, gh);
        gl_Position.x += vSpGlitch * (fract(gh * 17.3) - 0.5) * 0.024 * gl_Position.w;
      }
    `)
    .replace('gl_PointSize = size;', /* glsl */`
      gl_PointSize = uHiRes > 0.5 ? size * (vSpGlitch > 0.5 ? 0.78 : 0.58) : size;
    `);
  sh.fragmentShader = `uniform float uHiRes, uT;\nvarying float vSpSeed, vSpGlitch;\n` + sh.fragmentShader
    .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec2 pc = gl_PointCoord - 0.5;
        float lum = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        if (lum < 0.08) discard;
        if (uHiRes > 0.5) {
          vec2 ap = abs(pc);
          float kind = fract(vSpSeed * 11.3 + floor(uT * 20.0) * 0.31 * vSpGlitch);
          float m;
          if (kind < 0.35) {
            m = 1.0 - smoothstep(0.12, 0.38, ap.x + ap.y);
          } else if (kind < 0.72) {
            float cr = (1.0 - smoothstep(0.06, 0.17, min(ap.x, ap.y))) * (1.0 - smoothstep(0.18, 0.46, max(ap.x, ap.y)));
            m = max(cr, 1.0 - smoothstep(0.06, 0.22, length(pc)));
          } else {
            m = (1.0 - smoothstep(0.05, 0.14, ap.y)) * (1.0 - smoothstep(0.26, 0.48, ap.x));
          }
          if (m < 0.08) discard;
          if (vSpGlitch > 0.5) {
            vec3 chroma = pc.x > 0.0 ? vec3(1.25, 0.9, 0.75) : vec3(0.75, 1.05, 1.3);
            diffuseColor.rgb = mix(diffuseColor.rgb * chroma, vec3(1.0), 0.28 * m) * (m * 1.45);
          } else {
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.22 * m) * (m * 1.3);
          }
        } else {
          if (dot(pc, pc) > 0.25) discard;
        }
      }`)
    .replace(/}\s*$/, `  gl_FragColor.a = ${CLS.light.toFixed(2)};\n}`);
};
const sparkPts = new THREE.Points(spGeo, sparkMat);
sparkPts.frustumCulled = false; scene.add(markCombatFx(sparkPts));
let spNext = 0, sparkAcc = 0, moteAcc = 0, awakeAcc = 0, bloodAcc = 0, flameAcc = 0, bladeHeat = 0, swingS = 0;
// 0..1: how much the ronin is fighting right now. Running swings the blade too, but only a cut
// (player.attackT >= 0) may draw the white trail, flare the halo or shower sparks.
let fight = 0, coatingTime = 0;
let wasDisplaying = false;
const bladeBase = new THREE.Vector3(), bladeTip = new THREE.Vector3(), prevTip = new THREE.Vector3(), tipVel = new THREE.Vector3(), spTmp = new THREE.Vector3();
const prevBase = new THREE.Vector3();
const leftBase = new THREE.Vector3(), leftTip = new THREE.Vector3(), leftPrevBase = new THREE.Vector3(), leftPrevTip = new THREE.Vector3();

// ---------------------------------------------------------------- katana trail
// Two ribbons follow the edge of every cut, in the blade's own colour:
// · the streak: a narrow, bright band hugging the edge. White-hot where the blade is now, it cools
//   into the weapon's colour, thins towards the tip like a comet and is gone in a fraction of a second.
// · the vapour: wider and fainter, it lingers, rises, spreads and breaks into twinkling grains.
// Drawn with different glyph ramps in the ASCII pass: the streak with the bright light ramp, the vapour with
// the sky ramp ( . ' ` * + ), so a cut reads as a sharp stroke dissolving into dust.
const TRAIL_N = 280, TRAIL_KEYS = 64, STREAK_LIFE = 0.2, VAPOUR_LIFE = 0.42;
let trailK = 1;
interface TrailPt { b: THREE.Vector3; t: THREE.Vector3; age: number; k: number }
const blend = {
  vertexColors: true, side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor
} as const;
const trailU = { uT: { value: 0 }, uHiRes: hiResU, uRasterScale: { value: DPR } };
function ribbon(cls: number, grains: boolean) {
  const pos = new Float32Array(TRAIL_N * 6), col = new Float32Array(TRAIL_N * 6), uv = new Float32Array(TRAIL_N * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aTrailUv', new THREE.BufferAttribute(uv, 2));
  const idx: number[] = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mat = new THREE.MeshBasicMaterial(blend);
  mat.userData.cls = cls;
  mat.customProgramCacheKey = () => `katana-trail-${cls}-${grains ? 'v' : 's'}`;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uT = trailU.uT;
    sh.uniforms.uHiRes = trailU.uHiRes;
    sh.uniforms.uRasterScale = trailU.uRasterScale;
    sh.vertexShader = 'attribute vec2 aTrailUv;\nvarying vec2 vTrailUv;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvTrailUv = aTrailUv;'
    );
    sh.fragmentShader = /* glsl */`
      uniform float uT, uHiRes, uRasterScale;
      varying vec2 vTrailUv;
      float thash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // Procedural high-res ASCII-like micro-glyph mask (., ', :, -, +, *, #) inside a cell
      float asciiMark(vec2 lp, float lvl, float seed) {
        vec2 q = abs(lp - 0.5);
        if (lvl < 0.20) {
          // dot / apostrophe pinpoint grain
          vec2 c = lp - vec2(0.5, seed > 0.5 ? 0.30 : 0.70);
          return step(max(abs(c.x), abs(c.y)), 0.16);
        } else if (lvl < 0.40) {
          // ':' or '-' fine stroke
          if (seed > 0.5) {
            return step(q.y, 0.12) * step(q.x, 0.36);
          }
          vec2 c1 = abs(lp - vec2(0.5, 0.28)), c2 = abs(lp - vec2(0.5, 0.72));
          return max(step(max(c1.x, c1.y), 0.14), step(max(c2.x, c2.y), 0.14));
        } else if (lvl < 0.65) {
          // '+' or '*' crisp star/cross
          float plus = max(step(q.x, 0.12) * step(q.y, 0.38), step(q.y, 0.12) * step(q.x, 0.38));
          if (seed > 0.45) {
            float diag = step(abs(q.x - q.y), 0.11) * step(max(q.x, q.y), 0.32);
            return max(plus, diag);
          }
          return plus;
        } else if (lvl < 0.85) {
          // '#' / '=' dense ASCII weave
          float bars = max(step(abs(q.y - 0.20), 0.09), step(abs(q.x - 0.20), 0.09)) * step(max(q.x, q.y), 0.42);
          return bars;
        } else {
          // dense luminous block with crisp micro-border
          return step(max(q.x, q.y), 0.42);
        }
      }
    ` + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        { float f = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
          if (uHiRes > 0.5) {
            float gClock = floor(uT * 24.0);
            vec2 cellSz = vec2(4.0, ${grains ? '5.5' : '6.0'}) * max(1.0, uRasterScale);
            float rowId = floor(gl_FragCoord.y / (cellSz.y * 1.4));
            float rowRand = thash(vec2(rowId, gClock * 1.37));
            float glitchRow = step(0.75, rowRand);
            float xShift = glitchRow * (fract(rowRand * 37.1) - 0.5) * cellSz.x * ${grains ? '6.0' : '4.5'};
            vec2 fc = gl_FragCoord.xy + vec2(xShift, 0.0);
            vec2 cell = floor(fc / cellSz);
            vec2 lp = fract(fc / cellSz);
            float ch = thash(cell + floor(uT * ${grains ? '22.0' : '28.0'}) * vec2(7.13, 3.71));
            ${grains ? `
            // Hi-res ASCII-inspired dissolving vapour: twinkling micro-glyphs & glitch dust
            if (f < 0.012 || ch > f * 4.2) discard;
            float lvl = clamp(f * 2.4 + ch * 0.22, 0.0, 0.99);
            float mark = asciiMark(lp, lvl, fract(ch * 19.7));
            if (mark < 0.5) discard;
            float flick = 0.65 + 0.85 * ch;
            vec3 rgb = diffuseColor.rgb * flick * 2.15;
            if (glitchRow > 0.5 || ch > 0.82) {
              vec3 shiftCol = lp.x > 0.5 ? vec3(1.25, 0.92, 0.8) : vec3(0.75, 1.08, 1.32);
              rgb = mix(rgb * shiftCol, vec3(1.0) * f * 2.4, 0.28);
            }
            diffuseColor.rgb = rgb;` : `
            // Hi-res ASCII-inspired cutting streak: razor-hot leading edge + crisp micro-glyph wake with glitch slices
            if (f < 0.018) discard;
            float lead = (1.0 - smoothstep(0.0, 0.18, vTrailUv.x)) * smoothstep(0.15, 0.85, vTrailUv.y);
            // Two calligraphic lines hug the tip. Keep a strip of negative
            // space between the hot edge and its fractured glyph wash.
            float radial = vTrailUv.y;
            float rim = smoothstep(0.86, 0.94, radial) * (1.0 - smoothstep(0.96, 1.0, radial));
            float hairline = 1.0 - smoothstep(0.0, 0.027, abs(radial - 0.72));
            float ink = (rim + hairline * 0.6) * (1.0 - smoothstep(0.32, 0.86, vTrailUv.x));
            float lvl = clamp(f * 2.1 + lead * 0.45, 0.0, 0.99);
            float mark = asciiMark(lp, lvl, fract(ch * 13.3));
            float keep = max(ink, max(mark * 0.81, lead * 0.78) * (1.0 - smoothstep(0.54, 0.83, radial)));
            if (keep < 0.12) discard;
            vec3 rgb = diffuseColor.rgb * (1.85 + 0.75 * lead);
            // white-hot highlight on the brightest ASCII strokes & leading edge
            rgb = mix(rgb, vec3(1.0) * max(f * 2.2, lead * 1.1), 0.30 * mark + 0.35 * lead);
            if (glitchRow > 0.5) {
              vec3 chroma = lp.x > 0.5 ? vec3(1.3, 0.88, 0.75) : vec3(0.7, 1.05, 1.35);
              rgb *= chroma * 1.25;
            }
            diffuseColor.rgb = rgb * keep + diffuseColor.rgb * ink * 2.1;`}
          } else {
            ${grains ? `// vapour: the fainter the ribbon, the more it breaks into twinkling grains
            vec2 g = floor(gl_FragCoord.xy / 3.0);
            float h = fract(sin(dot(g + floor(uT * 24.0) * vec2(7.13, 3.71), vec2(12.9898, 78.233))) * 43758.5453);
            if (f < 0.015 || h > f * 3.5) discard;
            diffuseColor.rgb *= 0.55 + 0.9 * h;` : `if (f < 0.02) discard;`}
          }
        }`)
      .replace(/}\s*$/, `  gl_FragColor.a = ${cls.toFixed(2)};\n}`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; scene.add(markCombatFx(mesh));
  return { pos, col, uv, geo, mat, mesh: mesh as THREE.Mesh };
}
const makeTrail = () => ({
  element: undefined as MeleeElement | undefined, film: undefined as THREE.ShaderMaterial | undefined,
  distance: 0, clock: 0, points: [] as TrailPt[], streak: ribbon(CLS.light, false), vapour: ribbon(CLS.sky, true) });
const rightTrail = makeTrail(), leftTrail = makeTrail();
const fleckAt = new THREE.Vector3(), path = new THREE.Vector3();
const HOT = new THREE.Color(), tmpC = new THREE.Color();
const crB = new THREE.Vector3(), crT = new THREE.Vector3(), crDir = new THREE.Vector3();
function catmullRom(p0: number, p1: number, p2: number, p3: number, u: number) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * u +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * u3
  );
}
function evalCatmullRom(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, u: number, out: THREE.Vector3) {
  return out.set(
    catmullRom(p0.x, p1.x, p2.x, p3.x, u),
    catmullRom(p0.y, p1.y, p2.y, p3.y, u),
    catmullRom(p0.z, p1.z, p2.z, p3.z, u)
  );
}
function pushKey(keys: TrailPt[], b: THREE.Vector3, t: THREE.Vector3, age: number, k: number) {
  keys.unshift({ b: b.clone(), t: t.clone(), age, k });
  if (keys.length > TRAIL_KEYS) keys.pop();
}
function updateTrail(track: ReturnType<typeof makeTrail>, dt: number, emit: boolean, swing: number,
  base: THREE.Vector3, tip: THREE.Vector3, lastBase: THREE.Vector3, lastTip: THREE.Vector3, compact: boolean) {
  const { points: keys, streak, vapour } = track;
  const light = player.attackKind === 'light' && player.combo < 2;
  const vLife = (light ? .33 : VAPOUR_LIFE) * (0.7 + 0.3 * trailK) * (compact ? 0.63 : 1);
  // A fresh move or a teleport must never draw a bridge to an old blade.
  const active = player.attackT >= 0 && player.melee;
  const next = active ? cutElement : undefined;
  const dist = tip.distanceTo(lastTip);
  if (!emit || dist > 6 || (player.attackT >= 0 && (track.element !== next || player.attackT <= dt))) {
    keys.length = 0;
    track.distance = 0;
    track.clock = 0;
  }
  if (player.attackT >= 0) track.element = next;
  const element = track.element;
  if (element && emit && (keys.length || swing > .12)) {
    track.film ??= bladeFilm();
    track.clock += dt;
    colorFilm(track.film, element, track.clock);
    if (active) {
      // Keep the molten edge visible all the way from the hilt to the projected cut.
      track.film.uniforms.etch.value = element.id === 'fuego' ? 0
        : (player.combo >= 2 ? 1.75 : 1.42)*(compact ? .65 : 1);
      track.film.uniforms.metal.value.setHex(displayedWeapon().fx.glow);
    }
    streak.mesh.material = track.film;
    if (active && swing > .12 && dist > .002 && dist < 6) {
      const spacing = compact ? .64 : light ? .6 : .4;
      path.subVectors(tip,lastTip);
      for (let d = spacing-track.distance; d <= dist; d += spacing) {
        fleckAt.lerpVectors(lastTip,tip,d/dist);
        bladeFlecks(fleckAt,path,element);
      }
      track.distance = (track.distance+dist)%spacing;
    }
  } else streak.mesh.material = streak.mat;
  const sLife = (element ? (light ? .235 : .31) : STREAK_LIFE) * (0.8 + 0.2 * trailK) * (compact ? 0.82 : 1);
  const vapourBrightness = (compact ? .56 : 1) * (element && light ? .44 : 1);
  const tracing = emit && fight > 0.5 && swing > 0.12 && dist < 6;
  // Preserve the finish through recovery. A fresh move still clears both hands.
  for (const s of keys) s.age += dt;
  while (keys.length && keys[keys.length - 1].age > vLife) keys.pop();
  if (tracing) {
    // Seed the start of a fresh cut so even frame 1 forms a clean arc
    if ((!keys.length || keys[0].age > 0.085) && lastTip.distanceToSquared(tip) > 1e-6) {
      pushKey(keys, lastBase, lastTip, dt, swing);
    }
    pushKey(keys, base, tip, 0, swing);
  }
  const tint = element ? cuttingTint.setHex(element.glow) : track === leftTrail ? leftLight : CG;
  HOT.copy(tint).lerp(tmpC.set(0xffffff), 0.4);
  const hiRes = state.viewMode === '3d';
  const kn = keys.length;
  let n = 0;
  let ns = 0;
  const writeVertex = (b: THREE.Vector3, t: THREE.Vector3, age: number, k: number, isEnd: boolean) => {
    if (n >= TRAIL_N) return;
    const i = n++, j = i * 6, uj = i * 4;
    const dx = t.x - b.x, dy = t.y - b.y, dz = t.z - b.z;
    const tail = keys[kn-1].age - age;
    const end = element ? THREE.MathUtils.smoothstep(tail, 0, Math.min(.048, keys[kn-1].age)) : isEnd ? .3 : 1;
    const kk = Math.min(1, k * 1.4) * end;
    // streak: from 62% (3D) / 74% (ASCII) of the blade to just past the tip; thins outward as it ages
    const as = Math.min(1, age / sLife), inner = element ? .17 + .68*as + .14*(1-end) : (hiRes ? 0.62 + 0.32 * as : 0.74 + 0.24 * as);
    const outer = element ? 1.06-.025*as : 1.03;
    streak.pos[j] = b.x + dx * inner; streak.pos[j + 1] = b.y + dy * inner; streak.pos[j + 2] = b.z + dz * inner;
    streak.pos[j + 3] = b.x + dx * outer; streak.pos[j + 4] = b.y + dy * outer; streak.pos[j + 5] = b.z + dz * outer;
    streak.uv[uj] = as; streak.uv[uj + 1] = 0; streak.uv[uj + 2] = as; streak.uv[uj + 3] = 1;
    const fs = Math.pow(1 - as, 2.2) * kk * (0.3 + 0.1 * trailK) * (hiRes ? 1.18 : 1);
    tmpC.copy(HOT).lerp(tint, Math.min(1, as * 4));                     // white-hot → the blade's colour
    streak.col[j] = tmpC.r * fs * 0.25; streak.col[j + 1] = tmpC.g * fs * 0.25; streak.col[j + 2] = tmpC.b * fs * 0.25;
    streak.col[j + 3] = tmpC.r * fs; streak.col[j + 4] = tmpC.g * fs; streak.col[j + 5] = tmpC.b * fs;
    // The elemental shader consumes intensity instead of the weapon's RGB.
    if (element) streak.col[j] = streak.col[j+3] = kk;
    if (age < sLife) ns = n;
    // vapour: the whole blade's sweep, rising, spreading away from the hilt and wobbling as it dissipates
    const av = age / vLife, rise = age * 0.9, spread = age * 0.8, wob = Math.sin(age * 16 + i * 0.35) * age * 0.22;
    vapour.pos[j] = b.x + dx * 0.25 + wob; vapour.pos[j + 1] = b.y + dy * 0.25 + rise * 0.5; vapour.pos[j + 2] = b.z + dz * 0.25 - wob;
    vapour.pos[j + 3] = t.x + dx * spread + wob; vapour.pos[j + 4] = t.y + rise; vapour.pos[j + 5] = t.z + dz * spread - wob;
    vapour.uv[uj] = av; vapour.uv[uj + 1] = 0; vapour.uv[uj + 2] = av; vapour.uv[uj + 3] = 1;
    const fv = Math.pow(Math.max(0, 1 - av), 1.55) * kk * 0.3 * (0.6 + 0.4 * trailK) * Math.min(1, age / 0.06 + 0.25) * (hiRes ? 0.93 : 0.85) * vapourBrightness;
    vapour.col[j] = tint.r * fv * 0.1; vapour.col[j + 1] = tint.g * fv * 0.1; vapour.col[j + 2] = tint.b * fv * 0.1;
    vapour.col[j + 3] = tint.r * fv; vapour.col[j + 4] = tint.g * fv; vapour.col[j + 5] = tint.b * fv;
  };
  if (kn >= 2) {
    // Subdivide between frame keyframes using Catmull-Rom splines + blade-length preservation,
    // so fast circular swings trace true round arcs instead of polygonal/hexagonal chords.
    for (let i = 0; i < kn - 1 && n < TRAIL_N - 1; i++) {
      const k1 = keys[i], k2 = keys[i + 1];
      const gap = k2.age - k1.age > 0.085;
      if (gap) {
        // End the newer stroke cleanly and insert a zero-colour break so separate attacks never bridge
        writeVertex(k1.b, k1.t, k1.age, k1.k, true);
        writeVertex(k1.b, k1.t, k1.age, 0, true);
        writeVertex(k2.b, k2.t, k2.age, 0, true);
        continue;
      }
      const k0 = i > 0 && (k1.age - keys[i - 1].age <= 0.085) ? keys[i - 1] : k1;
      const k3 = i + 2 < kn && (keys[i + 2].age - k2.age <= 0.085) ? keys[i + 2] : k2;
      const len1 = k1.b.distanceTo(k1.t), len2 = k2.b.distanceTo(k2.t);
      const tipDist = k1.t.distanceTo(k2.t);
      const sub = Math.min(14, Math.max(4, Math.ceil(tipDist / 0.045)));
      const lastSeg = i === kn - 2;
      for (let s = 0; s < sub && n < TRAIL_N - 1; s++) {
        const u = s / sub;
        evalCatmullRom(k0.b, k1.b, k2.b, k3.b, u, crB);
        evalCatmullRom(k0.t, k1.t, k2.t, k3.t, u, crT);
        // Preserve blade length along the arc so wide swings stay circular instead of flattening inward
        const targetLen = len1 + (len2 - len1) * u;
        crDir.subVectors(crT, crB);
        if (crDir.lengthSq() > 1e-8) crT.copy(crB).addScaledVector(crDir.normalize(), targetLen);
        const age = k1.age + (k2.age - k1.age) * u;
        const k = k1.k + (k2.k - k1.k) * u;
        writeVertex(crB, crT, age, k, i === 0 && s === 0);
      }
      if (lastSeg) writeVertex(k2.b, k2.t, k2.age, k2.k, true);
    }
  }
  for (const [r, count] of [[streak, ns], [vapour, n]] as const) {
    r.geo.setDrawRange(0, Math.max(0, count - 1) * 6);
    // Each strip sample contributes two vertices. Never upload the unused tail.
    if (count < 2) continue;
    for (const key in r.geo.attributes) {
      const attr = r.geo.attributes[key] as THREE.BufferAttribute;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * 2 * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
}
function spawnSpark(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, grav = 1) {
  const i = spNext; spNext = (spNext + 1) % SPARKS;
  spGrav[i] = grav;
  spPos[i * 3] = p.x; spPos[i * 3 + 1] = p.y; spPos[i * 3 + 2] = p.z;
  spVel[i * 3] = vx; spVel[i * 3 + 1] = vy; spVel[i * 3 + 2] = vz;
  spLife[i] = spMax[i] = life;
}
export function sparkBurst(p: THREE.Vector3, n: number, speed = 6) {
  for (let k = 0; k < n; k++) {
    spTmp.set(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.35, 1));
    spawnSpark(p, spTmp.x, spTmp.y + 1.2, spTmp.z, rnd(0.25, 0.55));
  }
}
let rotatingWeapon: Weapon | undefined;
let rightSeal: THREE.Object3D | undefined, leftSeal: THREE.Object3D | undefined;
/** The selector skips world particles but still illuminates the equipped engravings. */
export function updateWeaponJewels(w:Weapon, heat=0) {
  if (rotatingWeapon !== w) {
    rotatingWeapon = w;
    rightSeal = w.sigil || w.stockProfile ? sam.katana.getObjectByName('constellation') : undefined;
    leftSeal = rightSeal && w.form === 'dual' ? sam.offhand.getObjectByName('constellation') : undefined;
  }
  const angle = state.time * (w.form === 'staff' ? .92 : 1.7);
  if (rightSeal) rightSeal.rotation.x = angle;
  if (leftSeal) leftSeal.rotation.x = -angle;
  lightHeroBlades(state.time, w.sigil || w.stockProfile ? heat : 0, state.viewMode === 'hybrid');
}
export function updateSparks(dt: number, emit: boolean) {
  if (dt <= 0) return;
  const displaying = shopStageActive();
  const staged = displaying || wasDisplaying;
  wasDisplaying = displaying;
  emit &&= !staged;
  const w = displayedWeapon(), grav = w.fx.gravity;
  const draw = sam.offhand.userData.xiaSidearm && sam.offhand.visible;
  const dual = w.form === 'dual' || draw;
  const changed = w !== fxWeapon;
  if (w.legend) {
    const angle = state.time * (w.legend === 'winter' ? 0.55 : 1.15);
    const seal = sam.katana.getObjectByName('seal');
    if (seal) seal.rotation.x = angle;
    if (dual) {
      const twin = sam.offhand.getObjectByName('seal');
      if (twin) twin.rotation.x = -angle;
    }
  }
  if (changed) setWeaponFx(w);
  sparkPts.visible = !displaying;
  trailK = w.fx.trail;
  // on at once with the cut, off a moment after it (so the last arc of the cut still finishes its trail)
  const cutting = !staged && !player.orbCast && player.attackT >= 0;
  cuttingTint.setHex(cutElement.glow);
  bladeLight.color.copy(cutting && player.melee ? cuttingTint : CG);
  const slam = cutting && player.melee && player.attackKind === 'combined';
  const form = player.melee ? attackForm(w.id, w.form) : w.form ?? 'katana';
  const move = attackMove(form, player.attackKind, player.combo, state.cls);
  const progress = slam ? player.attackT/player.attackDur : cutting ? attackPose(player.attackT / player.attackDur, move) : 0;
  const edge = cutting ? cutWindow(progress, move) : 0;
  let movingTip: THREE.Object3D | undefined;
  if (w.temple) {
    let delta = 1;
    for (const {at} of move.strikes) if (Math.abs(progress-at)<Math.abs(delta)) delta=progress-at;
    movingTip = swingTempleRelic(sam.katana,state.time,edge,delta);
  }
  sam.katana.updateMatrixWorld(true);
  const end = tipZ(w), base = bladeMetrics(w).base;
  const from = base + (end - base) * 0.12, fromY = bladeRise(w, 0.12), endY = bladeRise(w, 1);
  sam.katana.localToWorld(bladeBase.set(0, fromY, from));
  if (movingTip) movingTip.getWorldPosition(bladeTip);
  else sam.katana.localToWorld(bladeTip.set(0, endY, end));
  tipVel.subVectors(bladeTip, prevTip).divideScalar(dt);
  if (staged || changed) tipVel.setScalar(0);
  if (tipVel.lengthSq() > 900) tipVel.setLength(30); // teleports (reset, first frame)
  const swing = Math.min(1, tipVel.length() / 12);
  // follows the blade's real speed: flares instantly with the cut, settles more slowly
  swingS += (swing - swingS) * Math.min(1, dt * (swing > swingS ? 30 : 7));
  const sweep = cutting && (slam || player.attackKind === 'sweep' || draw ||
    (state.cls === 'xia' && dual && player.combo >= 2));
  const rightCut = sweep ? edge : w.jinBlade || dual ? jinSweep(dual, player.combo, progress) : edge;
  const leftCut = !dual ? 0 : sweep ? edge : jinSweep(true, player.combo, progress, true);
  fight = cutting ? 1 : Math.max(0, fight - dt * 6);
  const heatTarget = Math.max(rightCut, leftCut);
  const swingF = swingS * fight * rightCut;   // blade speed that counts: the cut's, never the run's
  bladeHeat += (heatTarget - bladeHeat) * Math.min(1, dt * 10);
  const hiRes = state.viewMode === '3d';
  hiResU.value = hiRes ? 1 : 0;
  fxTimeU.value = state.time;
  // the forged steel's nie twinkle, richer the further the blade has been tempered and awakened
  const level = weaponLevel(w.id);
  forgeUniforms.uForgeTime.value = state.time;
  forgeUniforms.uForgeAwake.value = level / MAX_WEAPON_LEVEL;
  // an awakened blade (past mastery) breathes slow motes of its own light, at rest and hotter in the cut
  if (level >= MASTERY_MAX && emit && !w.jinBlade && sam.root.visible) {
    awakeAcc += dt * (2 + (level - MASTERY_MAX) * 1.2) * (1 + bladeHeat * 2.5);
    while (awakeAcc >= 1) {
      awakeAcc -= 1;
      spTmp.lerpVectors(bladeBase, bladeTip, Math.random());
      spawnSpark(spTmp, rnd(-0.12, 0.12), rnd(0.12, 0.4), rnd(-0.12, 0.12), rnd(0.9, 1.6), -0.3 / Math.max(1, grav));
    }
  }
  trailU.uRasterScale.value = DPR;
  if (displaying || changed) rightTrail.points.length = 0;
  trailU.uT.value += dt;
  const compactTrail = kuroOpeningCombat();
  updateTrail(rightTrail, dt, emit && !changed, swingS * rightCut, bladeBase, bladeTip, prevBase, prevTip, compactTrail);
  if (displaying || changed || !dual) leftTrail.points.length = 0;
  if (dual) {
    const span = w.id === 'aurora-lumen' ? 0.56 : 1;
    sam.offhand.localToWorld(leftBase.set(0, fromY, base + (from - base) * span));
    sam.offhand.localToWorld(leftTip.set(0, endY, base + (end - base) * span));
  }
  const leftSwing = dual && !staged && !changed ? Math.min(1, leftTip.distanceTo(leftPrevTip) / (12 * dt)) : 0;
  updateTrail(leftTrail, dt, emit && dual && !changed, leftSwing * leftCut, leftBase, leftTip, leftPrevBase, leftPrevTip, compactTrail);
  prevTip.copy(bladeTip); prevBase.copy(bladeBase);
  leftPrevBase.copy(leftBase); leftPrevTip.copy(leftTip);
  // running (and not fighting) the blade is carried low and behind: its glow would read as a white
  // trail, so it goes quiet — plain steel, no halo — and the ronin sheds a few motes of light instead
  const running = displaying ? 0 : player.moving * (1 - fight), calm = 1 - running;
  // emission: a rare crackle along the edge, a light shower while cutting
  if (emit && !w.jinBlade) {
    const hiSparkBoost = hiRes ? (8 * calm + bladeHeat * 28 + swing * fight * 24) : 0;
    sparkAcc += dt * ((w.fx.sparks ? 0 : 3 * calm) + (bladeHeat * 55 + swing * fight * 25 + hiSparkBoost) * (player.melee ? .54 : 1));
    while (sparkAcc >= 1) {
      sparkAcc -= 1;
      const s = Math.sqrt(Math.random());
      if (dual && spNext % 2 === 0) spTmp.lerpVectors(leftBase, leftTip, s);
      else spTmp.lerpVectors(bladeBase, bladeTip, s);
      const fling = 0.25 + bladeHeat * 0.35;
      spawnSpark(spTmp,
        tipVel.x * s * fling + rnd(-1.4, 1.4),
        tipVel.y * s * fling + rnd(0.2, 2.4),
        tipVel.z * s * fling + rnd(-1.4, 1.4),
        rnd(0.25, 0.55) + bladeHeat * 0.3);
    }
    // continuous falling blood drops off crimson blood blades (even at rest or walking!)
    if (w.fx.extra === 'blood') {
      bloodAcc += dt * (18 + bladeHeat * 45 + swing * fight * 30);
      while (bloodAcc >= 1) {
        bloodAcc -= 1;
        const s = 0.04 + Math.random() * 0.94;
        spTmp.lerpVectors(bladeBase, bladeTip, s);
        spawnSpark(spTmp,
          tipVel.x * s * 0.12 + rnd(-0.18, 0.18),
          rnd(-0.65, -0.05),
          tipVel.z * s * 0.12 + rnd(-0.18, 0.18),
          rnd(0.45, 0.85), 1.45);
      }
    }
    // continuous rising fire embers off flame blades (even at rest or walking, roaring in a cut!)
    if (w.fx.extra === 'flames') {
      flameAcc += dt * (26 + bladeHeat * 65 + swing * fight * 40);
      while (flameAcc >= 1) {
        flameAcc -= 1;
        const s = 0.04 + Math.random() * 0.96;
        spTmp.lerpVectors(bladeBase, bladeTip, s);
        spawnSpark(spTmp,
          tipVel.x * s * 0.16 + rnd(-0.42, 0.42),
          rnd(0.55, 1.55) + bladeHeat * 0.8,
          tipVel.z * s * 0.16 + rnd(-0.42, 0.42),
          rnd(0.35, 0.78), 0.45);
      }
    }
    // motes: a few soft grains of light rising off the body and left behind as it runs
    moteAcc += dt * 7 * running;
    const p = sam.root.position;
    while (moteAcc >= 1) {
      moteAcc -= 1;
      const a = Math.random() * Math.PI * 2, rr = 0.15 + Math.random() * 0.25;
      spTmp.set(p.x + Math.cos(a) * rr, p.y + rnd(0.35, 1.55), p.z + Math.sin(a) * rr);
      spawnSpark(spTmp, rnd(-0.25, 0.25), rnd(0.25, 0.7), rnd(-0.25, 0.25), rnd(0.5, 0.95), -0.08);
    }
  }
  // physics + colour: white-hot → gold → ember red → gone
  for (let i = 0; i < SPARKS; i++) {
    const j = i * 3;
    if (spLife[i] <= 0) { spCol[j] = spCol[j + 1] = spCol[j + 2] = 0; continue; }
    spLife[i] -= dt;
    const t = Math.max(0, spLife[i] / spMax[i]);
    spVel[j + 1] -= grav * spGrav[i] * dt;
    const drag = Math.exp(-2.2 * dt);
    spVel[j] *= drag; spVel[j + 1] *= drag; spVel[j + 2] *= drag;
    spPos[j] += spVel[j] * dt; spPos[j + 1] += spVel[j + 1] * dt; spPos[j + 2] += spVel[j + 2] * dt;
    if (spPos[j + 1] < player.pos.y + 0.03) { spPos[j + 1] = player.pos.y + 0.03; spVel[j + 1] *= -0.35; spVel[j] *= 0.6; spVel[j + 2] *= 0.6; }
    const flick = 0.75 + Math.random() * 0.5;
    // the weapon's hot colour cooling into its cool one
    const e = Math.min(1, t * 3) * 0.85, u = t * t;
    spCol[j] = (C2.r + (C1.r - C2.r) * u) * e * flick;
    spCol[j + 1] = (C2.g + (C1.g - C2.g) * u) * e * flick;
    spCol[j + 2] = (C2.b + (C1.b - C2.b) * u) * e * flick;
  }
  spGeo.attributes.position.needsUpdate = true;
  spGeo.attributes.color.needsUpdate = true;
  // the blade and its light pulse with the heat of the cut
  const fl = 0.85 + Math.random() * 0.3;
  // polished steel at rest; the edge catches light in proportion to how fast it is moving
  const edgeGlow = w.fx.sparks ? 0.42 + 0.09 * Math.sin(state.time * 5.5) : 0;
  bladeMat.emissiveIntensity = (edgeGlow + 0.4 * (0.2 + 0.8 * calm) + swingF * 1.8 + bladeHeat * 0.5) * (0.92 + Math.random() * 0.16);
  bladeLight.position.lerpVectors(bladeBase, bladeTip, 0.6);
  bladeLight.intensity = (0.5 * (0.3 + 0.7 * calm) + swingF * (player.melee ? 6 : 4) + bladeHeat * 1.5) * fl * (0.8 + w.fx.halo * 0.4);
  if (w.design && !cutting) bladeLight.intensity *= .15;
  // the halo breathes at rest and flares with the cut
  const hk = Math.min(1, swingF * 1.2 + bladeHeat * 0.5);
  // The lunar blades keep burning on the ground before pickup.
  updateWeaponJewels(w, hk);
  haloMat.opacity = (0.1 + 0.05 * Math.sin(state.time * 3)) * w.fx.halo * 0.7 * calm + hk * 0.2 + edgeGlow * 0.14;
  haloCore.opacity = 0.08 * calm + hk * 0.25;
  if (w.fx.sparks) { haloMat.opacity *= 0.65; haloCore.opacity *= 0.45; }
  if (w.jinBlade) { haloMat.opacity *= hk; haloCore.opacity *= hk; }
  halo.scale.set(1 + hk * 0.25, 1 + hk * 0.25, 1);
  halo.visible = sam.root.visible && !w.temple && (!w.design || cutting) && (w.jinBlade ? rightCut > 0.05 : w.fx.sparks ? !state.dead : !displaying && (calm > 0.03 || hk > 0.01));
  offhandHalo.scale.copy(halo.scale);
  offhandHalo.visible = dual && (w.jinBlade ? sam.root.visible && leftCut > 0.05 : halo.visible);
  const curvedFire = w.sigil === 'moonfang' || w.sigil === 'bloodclaws';
  if (!emit || player.orbCast || !state.playing) coatingTime = 0;
  else if (cutting && player.melee) coatingTime = 1.25;
  else coatingTime = changed ? 0 : Math.max(0,coatingTime-dt);
  const ignition = THREE.MathUtils.smoothstep(coatingTime,0,.73) * (.6 + .4*heatTarget);
  flameUniforms.uIgnition.value = ignition;
  if (ignition > 0) {
    flameUniforms.uStyle.value = styles[cutElement.id];
    flameUniforms.uInk.value.setHex(cutElement.glow);
    flameUniforms.uRim.value.setHex(cutElement.edge);
  }
  const hasFlames = !w.temple && !curvedFire && (ignition > 0 || (!w.design || cutting) && w.fx.extra === 'flames') && sam.root.visible && !state.dead;
  bladeFlames.visible = hasFlames;
  offhandFlames.visible = dual && hasFlames;
  if (hasFlames) {
    flameUniforms.uTime.value = state.time;
    flameUniforms.uIntensity.value = (displaying ? 1.15 : 0.82 + 0.25 * calm + hk * 0.85) * (0.94 + Math.random() * 0.12);
    if (w.legend === 'forge' || w.sigil || w.stockProfile) flameUniforms.uIntensity.value *= .48;
    if (ignition > 0) flameUniforms.uIntensity.value = .85 * ignition;
  }
  updateEdgeSparks(w, hk, displaying);
  // each blade's own flourish
  if (emit && cutting && w.fx.extra) flourish(w.fx.extra, dt, hk);
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i]; b.life -= dt;
    if (b.life <= 0 || displaying) { scene.remove(b.l); b.l.geometry.dispose(); bolts.splice(i, 1); }
  }
  // sits between the samurai and the camera, chest high: lights his front, barely touches the grass
  const p = sam.root.position;
  const yaw = displaying ? sam.root.rotation.y : state.yaw;
  samGlow.position.set(p.x + Math.sin(yaw) * 0.9, p.y + 1.55, p.z + Math.cos(yaw) * 0.9);
}

// ---------------------------------------------------------------- flourishes
// Raijin's blade crackles with little bolts, Muramasa drips, the crow's blade sheds dark feathers,
// Masamune leaves stars hanging in the air.
const boltMat = tagMat(new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), CLS.light);
const bolts: { l: THREE.Line; life: number }[] = [];
let flAcc = 0;
function flourish(kind: 'bolts' | 'blood' | 'feathers' | 'stars' | 'flames', dt: number, hk: number) {
  flAcc += dt * (kind === 'bolts' ? 4 + hk * 30 : kind === 'blood' ? 2 + hk * 40 : kind === 'flames' ? 5 + hk * 45 : kind === 'feathers' ? 1 + hk * 25 : 1.5 + hk * 35);
  while (flAcc >= 1) {
    flAcc -= 1;
    const s = 0.2 + Math.random() * 0.8;
    spTmp.lerpVectors(bladeBase, bladeTip, s);
    if (kind === 'bolts') {
      // a short jagged arc jumping off the blade
      const pts = [spTmp.clone()];
      for (let k = 0; k < 4; k++) pts.push(pts[k].clone().add(new THREE.Vector3(rnd(-0.18, 0.18), rnd(-0.12, 0.18), rnd(-0.18, 0.18))));
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), boltMat); l.frustumCulled = false;
      scene.add(markCombatFx(l)); bolts.push({ l, life: 0.09 });
      if (Math.random() < 0.3) spawnSpark(spTmp, rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1), 0.2);
    } else if (kind === 'blood') spawnSpark(spTmp, rnd(-0.3, 0.3) + tipVel.x * 0.1, rnd(-0.5, 0.2), rnd(-0.3, 0.3) + tipVel.z * 0.1, rnd(0.5, 0.9));
    else if (kind === 'flames') spawnSpark(spTmp, rnd(-0.9, 0.9) + tipVel.x * 0.18, rnd(0.7, 2.2), rnd(-0.9, 0.9) + tipVel.z * 0.18, rnd(0.45, 0.95), 0.45);
    else if (kind === 'feathers') spawnSpark(spTmp, rnd(-0.8, 0.8), rnd(0.2, 1.2), rnd(-0.8, 0.8), rnd(0.8, 1.3));
    else spawnSpark(spTmp, rnd(-0.3, 0.3), rnd(0.3, 0.9), rnd(-0.3, 0.3), rnd(0.9, 1.5));
  }
}

export function bladePrograms() {
  rightTrail.film ??= bladeFilm();
  return [new THREE.Mesh(rightTrail.streak.geo, rightTrail.film), bladeFlames.children[0]];
}

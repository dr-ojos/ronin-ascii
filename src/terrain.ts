// Terrain: rolling hills, levelled ground under every place, lake basins and broken mountain ranges
// that enclose the passes. One height grid feeds the CPU (groundY: feet, trees, buildings) and the GPU
// (grass, wind and the ground mesh) with the same bilinear filter, so everything sits on the same ground.
import * as THREE from 'three';
import { SOUTH } from './market-villages';
import { menuSlice } from './loading';
import { alpine, inland, coastDistance, TOP,DEPTH, provinceAt } from './frontier';
import { localPoint,mountain } from './highland';
import { realms } from './realms';
import { sanctums,HALF, SIZE, PLACES, roadVillages, northernVillages, originalClearings, LAKES, lakeRadius, fbm, vnoise, place, rockZone, rockyGround, hillsAt, mesaHeight } from './map';
import { cutRoad, GATE_Z, northHeight, trackDistance } from './eclipse-valley';
import { surfaceMaterial } from './surfaces';

export const HN = SIZE / 6.25 + 1;                       // vertices per side
export const HCELL = SIZE / (HN - 1);        // 6.25 m
const sm = THREE.MathUtils.smoothstep;

const nest = place('aerie');
const inari = place('inari'), castle = place('castillo'), ruins = place('ruinas');
function rawHeight(x: number, z: number) {
  let h = (fbm(x * 0.0035, z * 0.0035, 4) - 0.5) * 20;
  h += Math.max(0, fbm(x * 0.0017 + 5, z * 0.0017 + 2, 3) - 0.52) * 46;   // a few big hills
  const di = Math.hypot(x - inari.x, z - inari.z);
  h += 22 * Math.exp(-((di / 80) ** 2));                                     // the hill of the mountain shrine
  const dc = Math.hypot(x - castle.x, z - castle.z);
  h += 5 * Math.exp(-((dc / 110) ** 2));                                     // castle mound
  const dr = Math.hypot(x - ruins.x, z - ruins.z);
  h += 12 * Math.exp(-((dr / 210) ** 2));                                    // the hill of the ruined castle
  // small hills: round knolls, and rocky crags that rise steeply out of the stony country
  for (const hl of hillsAt(x, z)) {
    const d = Math.hypot(x - hl.x, z - hl.z);
    if (d > hl.R * 1.9) continue;
    if (hl.rocky) h += hl.H * Math.pow(Math.max(0, 1 - d / (hl.R * 1.15)), 1.45) * (0.78 + 0.44 * vnoise(x * 0.09 + hl.x, z * 0.09));
    else h += hl.H * Math.exp(-((d / hl.R) ** 2) * 1.7);
  }
  // rugged, broken ground in the rocky country: short ridges and hollows
  const rz = rockZone(x, z);
  if (rz > 0) { const rg = 1 - Math.abs(2 * fbm(x * 0.022 + 7, z * 0.022 - 3, 2) - 1); h += rz * (rg * rg * 9 - 2.5); }
  h += mesaHeight(x, z);                                                     // plateaus and their cliffs
  const d = inland(x,z);
  if (d < 78) {
    const high = alpine(x,z);
    const ridge = 1 - Math.abs(2 * fbm(.015*x,.015*z,4) - 1);
    const mass = fbm(.005*x+7,.005*z-6,3);
    let crags = sm(-d,-45,54) ** 2 * (32 + 74*mass + 68*ridge*ridge);
    if(high>0 && z> -3200){
      // Chiselled ribs rise into a second line of snowy summits. Taper the
      // flanks at both headlands and keep the carved road at its old grade.
      const fold=1-Math.abs(2*fbm(x*.008+mass*.5,z*.008+ridge*.3,5)-1);
      crags=sm(-d,-27,64)**2*(53+105*mass+89*fold**4+39*ridge**3);
      crags*=.65+.35*sm(coastDistance(x,z),16,86);
    }
    const shelf = sm(-d,-65,0) * (2 + 11*mass + ridge*3);
    // Tall isolated stacks and reefs emerge through the surf. They are part
    // of the same height texture as the shore, including the foam test.
    const reef = d < -22 && high < 1
      ? sm(-d,22,47) * sm(fbm(x*.024+5,z*.018,3),.58,.79) * (27+40*mass) : 0;
    const coast = THREE.MathUtils.lerp(h+shelf, -35+6*ridge+reef, sm(-d,3,23+8*mass));
    h = THREE.MathUtils.lerp(coast, h+crags, high);
  }
  return h;
}

// levels of the places (their raw height, unless fixed), computed once before any flattening
const levelSites = PLACES.concat(originalClearings);
for (const p of levelSites) if (p.level === undefined && p.flat > 0) p.level = Math.round(rawHeight(p.x, p.z) * 2) / 2;
for(const s of sanctums){
  const p=place(realms[s.i].ids[0]);
  const x=s.x+Math.sin(s.ry)*(s.foot+35),z=s.z+Math.cos(s.ry)*(s.foot+35);
  p.level=rawHeight(x,z)+s.levels*s.rise;
}
const summits=sanctums.map(s=>place(realms[s.i].ids[0]).level!);
export const lakeLevel = LAKES.map(() => place('lago').level!);

// Preserve the original slope checks for seeded landmark placement. A
// single changed roll would move unrelated camps and renumber saved chests.
const beforeGrading=new Map<number,number>();
const villageSites = new Set([...roadVillages, ...northernVillages].map(p => p.id));
function height(x: number, z: number, nearby: typeof PLACES) {
  let h = rawHeight(x, z);
  for (const p of nearby) {
    if (Math.abs(x - p.x) >= p.flat + p.blend) continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.flat + p.blend) {
      if (villageSites.has(p.id)) beforeGrading.set((z+TOP)/HCELL*HN+(x+HALF)/HCELL, Math.fround(h));
      h = THREE.MathUtils.lerp(p.level!, h, sm(d, p.flat, p.flat + p.blend));
    }
  }
  LAKES.forEach((l, i) => {   // basin under the water
    if(Math.abs(x-l.x)>l.R*1.2+38||Math.abs(z-l.z)>l.R*1.2+38)return;
    const d = Math.hypot(x - l.x, z - l.z), R = lakeRadius(l, Math.atan2(z - l.z, x - l.x));
    if(i>0)h=THREE.MathUtils.lerp(lakeLevel[i]+.45,h,sm(d,R+3,R+36));
    if (d < R + 8) h = Math.min(h, lakeLevel[i] - 3 * (1 - sm(d, R - 10, R + 2)) + 0.2);
  });
  // Keep the same ground under the fighters, grass, debris and camera.
  if(Math.abs(x-nest.x)<105 && Math.abs(z-nest.z)<105){
    beforeGrading.set((z+TOP)/HCELL*HN+(x+HALF)/HCELL, Math.fround(h));
    const u=x-nest.x,v=z-nest.z,d=Math.hypot(u,v);
    const ridge=sm(d,28,64)*(1-sm(v,3,58));
    const noise=fbm(u*.067,v*.067,4);
    h=THREE.MathUtils.lerp(23+1.25*noise+ridge*(6+noise*19),h,sm(d,49,105));
  }
  // Blend the southern court into the hills without moving seeded landmarks.
  if (Math.abs(z-SOUTH.z+12)<78 && Math.abs(x-SOUTH.x)<78) {
    const d = Math.hypot(x-SOUTH.x,z-SOUTH.z+12);
    beforeGrading.set((z+TOP)/HCELL*HN+(x+HALF)/HCELL, Math.fround(h));
    h = THREE.MathUtils.lerp(SOUTH.y,h,sm(d,49,78));
  }
  if(z< -2280)for(const s of sanctums){
    if(Math.abs(s.x-x)>354||Math.abs(s.z-z)>354)continue;
    const [u,v]=localPoint(s,x,z);
    h=mountain(s,u,v,h,summits[s.i]);
  }
  if(z< -1090 && Math.abs(x)<155){
    if(z< -1440)return h;
    const valley=northHeight(x,z,h,fbm(x*.058,z*.058,3));
    const fork=sm(-z,1330,1359);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(valley,11.5+.3*Math.sin(x*.13),fork*(1-sm(Math.abs(x),90,134))),h,sm(-z,1370,1440));
  }
  return h;
}

const ROWS=DEPTH/HCELL+1;
export const heights = new Float32Array(HN * ROWS);
// Only places whose flattening radius reaches this row can affect it.
const terrainSlice = menuSlice();
for (let j = 0; j < ROWS; j++) {
  const z = -TOP + j * HCELL;
  const nearby = levelSites.filter(p => p.flat > 0 && Math.abs(z - p.z) < p.flat + p.blend);
  for (let i = 0; i < HN; i++) heights[j * HN + i] = height(-HALF + i * HCELL, z, nearby);
  const pause = terrainSlice();
  if (pause) await pause;
}

/** ground height at any point (bilinear on the grid, identical to the shader's terrainH) */
export function groundY(x: number, z: number) {
  return sampleGround(x,z,false);
}
export function landmarkY(x:number,z:number){
  return sampleGround(x,z,true);
}
function sampleGround(x:number,z:number,layout:boolean) {
  const gx = (x + HALF) / HCELL, gz = (z + TOP) / HCELL;
  const i = Math.max(0, Math.min(HN - 2, Math.floor(gx))), j = Math.max(0, Math.min(ROWS - 2, Math.floor(gz)));
  const fx = Math.max(0, Math.min(1, gx - i)), fz = Math.max(0, Math.min(1, gz - j));
  const k=j*HN+i;
  let a=heights[k], b=heights[k+1], c=heights[k+HN], d=heights[k+HN+1];
  if(layout){
    a=beforeGrading.get(k)??a; b=beforeGrading.get(k+1)??b;
    c=beforeGrading.get(k+HN)??c; d=beforeGrading.get(k+HN+1)??d;
  }
  const y = (a + (b - a) * fx) * (1 - fz) + (c + (d - c) * fx) * fz;
  return z < -1090 && Math.abs(x) < 100 ? y + cutRoad(trackDistance(x, GATE_Z-z)) : y;
}

const heightTex = new THREE.DataTexture(heights, HN, ROWS, THREE.RedFormat, THREE.FloatType);
heightTex.minFilter = heightTex.magFilter = THREE.NearestFilter; heightTex.needsUpdate = true;
export const terrainUniforms = { uHeight: { value: heightTex } };
/** GLSL: float terrainH(vec2 xz) */
export const TERRAIN_GLSL = /* glsl */`
uniform sampler2D uHeight;
float terrainH(vec2 p) {
  vec2 g = (p + vec2(${HALF.toFixed(1)},${TOP.toFixed(1)})) / ${HCELL.toFixed(4)};
  vec2 i = clamp(floor(g), vec2(0.0), vec2(${(HN - 2).toFixed(1)},${(ROWS - 2).toFixed(1)}));
  vec2 f = clamp(g - i, 0.0, 1.0);
  ivec2 c = ivec2(i);
  float a = texelFetch(uHeight, c, 0).r, b = texelFetch(uHeight, c + ivec2(1, 0), 0).r;
  float d = texelFetch(uHeight, c + ivec2(0, 1), 0).r, e = texelFetch(uHeight, c + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
`;

/** The ground mesh. In ASCII mode the lowland soil is black so only the grass draws characters. */
export function buildTerrainMesh() {
  const geo = new THREE.BufferGeometry();
  // Refine only the cells crossed by the dirt track. The outer edges still
  // interpolate the coarse grid exactly, avoiding a second floating road mesh.
  const dense = new Set<number>(), sub = 12;
  const mid=(HN-1)/2,gate=(TOP+GATE_Z)/HCELL;
  for (let j=gate-24;j<gate+26;j++) for(let i=mid-17;i<mid+17;i++) {
    if (trackDistance((i+.5)*HCELL-HALF, GATE_Z+TOP-(j+.5)*HCELL) < 12) dense.add(j*HN+i);
  }
  const count = HN * ROWS + dense.size * (sub+1)**2;
  const pos = new Float32Array(count * 3), rock = new Float32Array(count), col = new Float32Array(count * 3);
  const track = new Float32Array(count).fill(30);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < HN; i++) {
    const k = j * HN + i, x = -HALF + i * HCELL, z = -TOP + j * HCELL, h = heights[k];
    pos.set([x, h - 0.15, z], k * 3);
    const hx = heights[j * HN + Math.min(HN - 1, i + 1)] - heights[j * HN + Math.max(0, i - 1)];
    const hz = heights[Math.min(ROWS - 1, j + 1) * HN + i] - heights[Math.max(0, j - 1) * HN + i];
    const slope = Math.hypot(hx, hz) / (HCELL * 2);
    rock[k] = Math.max(1 - sm(inland(x,z), -2, 12 + 30*alpine(x,z)), sm(slope, 0.75, 1.0), rockyGround(x, z) ? 1 : 0);
    const v = 0.75 + fbm(x * 0.05, z * 0.05, 2) * 0.5, snow = sm(h, 70, 100);
    const coastal = (1 - alpine(x,z)) * (1 - sm(inland(x,z), 5, 27));
    const basalt = v * (1 - .68*alpine(x,z)*(1-sm(inland(x,z),0,54)) - coastal * (.72 + .17 * (1 - sm(h,-14,-4))));
    const realm=provinceAt(x,z);
    if(realm===0)rock[k]=Math.max(rock[k],.62);
    col.set([.36*basalt + snow*.5, .38*basalt + snow*.5, .45*basalt + snow*.5], k * 3);
    if((realm===0 || realm===4 || realm===7) && !(z> -3200 && alpine(x,z)>.1)){
      const tint=realm===0?[.53,.7,.84]:realm===4?[.23,.11,.08]:[.19,.15,.34];
      for(let u=0;u<3;u++)col[k*3+u]=tint[u]*basalt+snow*.4;
    }
  }
  // Independent index ranges over shared attributes let Three cull distant
  // terrain in the camera and shadow passes. Boundary vertices stay identical.
  const width=64, across=Math.ceil((HN-1)/width);
  const tiles=Array.from({length:across*Math.ceil((ROWS-1)/width)},()=>[] as number[]);
  let offset = HN*ROWS;
  for (let j = 0; j < ROWS - 1; j++) for (let i = 0; i < HN - 1; i++) {
    const idx=tiles[Math.floor(j/width)*across+Math.floor(i/width)];
    const a = j * HN + i, b = a + 1, c = a + HN, d = c + 1;
    if (!dense.has(a)) { idx.push(a, c, b, b, c, d); continue; }
    for (let row = 0; row <= sub; row++) for (let u = 0; u <= sub; u++) {
      const k = offset++, x = (i+u/sub)*HCELL-HALF, z = (j+row/sub)*HCELL-TOP;
      const dist = trackDistance(x, GATE_Z-z);
      track[k] = dist;
      pos.set([x, groundY(x,z) - .15 * sm(dist, 3, 6), z], k*3);
      const lerp = THREE.MathUtils.lerp;
      rock[k] = lerp(lerp(rock[a], rock[b], u/sub), lerp(rock[c], rock[d], u/sub), row/sub);
      for (let n=0; n<3; n++) col[k*3+n] = lerp(lerp(col[a*3+n],col[b*3+n],u/sub),lerp(col[c*3+n],col[d*3+n],u/sub),row/sub);
      if (row < sub && u < sub) idx.push(k,k+sub+1,k+1, k+1,k+sub+1,k+sub+2);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aTrack', new THREE.BufferAttribute(track, 1));
  geo.setAttribute('aRock', new THREE.BufferAttribute(rock, 1));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // Flat shading uses the face derivatives. Supply vertex normals for shadow bias.
  const normals=new Float32Array(pos.length);
  for(let k=0;k<count;k++)normals[k*3+1]=1;
  geo.setAttribute("normal",new THREE.BufferAttribute(normals,3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  mat.userData.cls = 0.2;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aRock, aTrack; varying float vRock, vTrack;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = aRock; vTrack = aTrack;');
    // lowland soil: pure black (so the ASCII pass draws nothing there) and classed like the grass: the
    // ASCII pass samples the class between pixels, and soil of another class showing between the blades
    // would blend into a third class (the lantern glyphs). Mountains: stone.
    sh.fragmentShader = 'varying float vRock, vTrack;\n' + sh.fragmentShader.replace(/}\s*$/, `
  if (uDetailedSurfaces < 0.5 && vRock < 0.5) gl_FragColor = vec4(0.0, 0.0, 0.0, 0.1); else gl_FragColor.a = 0.2;
}`);
  };
  mat.customProgramCacheKey = () => 'terrain';
  const group=new THREE.Group(), surface=surfaceMaterial(mat,'terrain','mesh');
  for(const idx of tiles){
    const tile=new THREE.BufferGeometry();
    for(const [name,attr] of Object.entries(geo.attributes))tile.setAttribute(name,attr);
    tile.setIndex(idx);
    const box=new THREE.Box3(),p=new THREE.Vector3();
    for(const i of idx)box.expandByPoint(p.fromArray(pos,i*3));
    tile.boundingBox=box;tile.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(tile,surface);
    mesh.receiveShadow=true;group.add(mesh);
  }
  return group;
}

/** Three ridges in one draw, fading into the same mist as the distant trees. */
export function buildSkyline() {
  const n = 420, pos: number[] = [], haze: number[] = [], idx: number[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const radius = 236 - 28 * layer;
    for (let i = 0; i <= n; i++) {
      const a = i * Math.PI * 2 / n, x = Math.cos(a), z = Math.sin(a);
      const ridge = fbm(x * 5 + 11 * layer, z * 5 - 17 * layer, 5);
      const crags = fbm(x * 23, z * 23 + 7 * layer, 3);
      // A tall splintered northern skyline and low, more distant southern islands.
      const north = alpine(x * 1100, z * 1100);
      const teeth = 1 - Math.abs(2 * fbm(x * 44 - layer, z * 44, 3) - 1);
      const h = (.032 + ridge*ridge*.38 + crags*.055 + teeth**3*.04)
        * (.52 + .93*north) * (1 - layer*.29);
      const k = pos.length / 3;
      for (const height of [-0.25, 0, h * 0.48, h]) {
        pos.push(x * radius, height * radius, z * radius);
        const relief = THREE.MathUtils.smoothstep(height, 0.005, 0.072) * (0.70 + 0.30 * crags);
        haze.push(1 - (0.13 + 0.22 * layer) * relief);
      }
      if (i < n) for (let j = k; j < k + 3; j++) idx.push(j, j + 4, j + 1, j + 1, j + 4, j + 5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aHaze', new THREE.Float32BufferAttribute(haze, 1));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: 0x141b33, depthWrite: false, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float aHaze; varying float vHaze;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vHaze = aHaze;');
    sh.fragmentShader = 'varying float vHaze;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vHaze);
      #endif`);
  };
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = -1;
  return m;
}

import { DUNGEON_ORIGIN } from './state';

const origin = `vec2(${DUNGEON_ORIGIN.x.toFixed(1)}, ${DUNGEON_ORIGIN.z.toFixed(1)})`;
// The texture coordinates follow the stonework through room joins. Work in
// metres near the dungeon origin to keep narrow seams stable on mobile GPUs.
const slabs = /* glsl */`
  vec2 floorPos = vSurfacePosition.xz - ${origin};
  vec2 grid = floorPos / vec2(1.56,1.13);
  #ifdef CRYPT
    grid = vec2(floorPos.x+floorPos.y, floorPos.y-floorPos.x)*.61;
  #else
    grid.x += floor(grid.y)*.5;
  #endif
  float stoneId = cellVariation(floor(grid));
  vec2 chipped = grid + (tex.gr-.5)*(.028+.075*smoothstep(.57,.77,tex.r));
  float seam = stoneJoint(chipped,.035+.054*stoneId);
  float bevel = 1.-smoothstep(-.053,.005,seam);
  float lip = 1.-smoothstep(.0,.021,abs(seam+.044));
  vec3 rock = diffuseColor.rgb*(.67+.51*stoneId)*(.66+.43*mineral+.31*grain);
  rock *= mix(vec3(.76,.86,1.),vec3(1.23,1.08,.86),stoneId);
  diffuseColor.rgb = mix(rock*.22,rock,bevel)+rock*lip*.45;
  relief = .52*bevel + .18*mineral + .06*grain + .18*stoneId;
  #ifdef CRYPT
    vec2 corner = abs(fract(grid)-.5);
    float diamond = corner.x+corner.y;
    float trim = 1.-smoothstep(.012,.027,abs(diamond-.80));
    float pin = smoothstep(.86,.9,diamond);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.33,.22),(.51*trim+.94*pin)*(.4+.6*grit));
    relief += .14*pin-.1*trim;
  #endif
`;
const water = /* glsl */`
  vec2 ground = vSurfacePosition.xz - ${origin};
  #ifdef CRYPT
    ground = ground.yx+vec2(10.7,6.3);
  #elif defined(BASALT)
    ground += vec2(1.4,7.1);
  #endif
  vec3 erosion = texture2D(uSurfaceTile, ground*.061 + .016*tex.rg).rgb;
  float split = 1.-smoothstep(.003,.022,abs(erosion.r+.05*tex.r-.543));
  float vein = split*smoothstep(.31,.65,erosion.g);
  float pools = .61*erosion.r+.25*erosion.g+.14*tex.r;
  float soak = smoothstep(.43,.65,pools);
  float film = smoothstep(.55,.59,pools);
  diffuseColor.rgb *= (1.-.62*vein)*(1.-.46*soak);
  relief -= vein*.36;
  #ifdef BASALT
    // Light refracted through the mineral pools.
    float t = uSurfaceWeather.z;
    vec2 wave = ground*.135;
    vec2 a = texture2D(uSurfaceTile,wave+vec2(.017,.029)*t).rg;
    vec2 b = texture2D(uSurfaceTile,wave.yx-vec2(.028,.009)*t+.045*a).rg;
    float web = 1.-smoothstep(.0,.046,abs(a.r-b.r));
    totalEmissiveRadiance += vec3(.019,.33,.41)*(.53*vein+soak*web*(.28+.58*b.g));
    relief += .09*web*soak;
    film = max(film,soak*.74);
  #endif
  // A shallow film fills pits. Sparse falling drops ripple across the grout.
  vec2 cell = ground*.67;
  vec2 seed = vec2(cellVariation(floor(cell)),cellVariation(floor(cell)+.42));
  float age = fract(uSurfaceWeather.z*(.38+.23*seed.x)+seed.y);
  float ripple = length(fract(cell)-.3-.4*seed)-age*.31;
  float wavelet = (1.-smoothstep(.005,.024,abs(ripple)))*(1.-age)*film*step(.68,seed.y);
  relief = mix(relief,.52,film*.83)+wavelet*.14;
  #ifdef THRONE
    roughnessFactor = mix(roughnessFactor,.25+.08*grit,film);
    vec3 reflection = vec3(.13,.18,.25);
  #else
    roughnessFactor = mix(roughnessFactor,.35+.11*grit,film);
    vec3 reflection = vec3(.069,.103,.14);
  #endif

  float grazing = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
  totalEmissiveRadiance += reflection*(wavelet*.77 + film*(.07+.74*grazing));
`;
export const KEEP_PAVING = slabs + water;
export const CRYPT_PAVING = '#define CRYPT\n' + KEEP_PAVING;
export const BASALT_POOLS = '#define BASALT\n' + water;
export const OBSIDIAN = '#define THRONE\n' + water;
export const WALL_SEEPAGE = /* glsl */`
  vec2 wallUV = vec2(vSurfacePosition.x+vSurfacePosition.z,vSurfacePosition.y);
  #ifndef USE_MAP
    // The untextured fallback also runs while the scans load. Avoid
    // derivative-based face selection on curved masonry at the world edge.
    diffuseColor.rgb *= stoneTint;
    #ifndef USE_COLOR
      vec2 courses = wallUV / vec2(.94,.46) + .09*(tex.rg-.5);
      courses.x += .5*mod(floor(courses.y),2.);
      float joint = stoneJoint(courses,.18);
      float face = 1.-smoothstep(-.09,.035,joint);
      diffuseColor.rgb *= (.23+.77*face)*(.71+.46*cellVariation(floor(courses)));
      relief += .51*face;
    #endif
  #endif
  vec2 streak = texture2D(uSurfaceTile,wallUV*vec2(.26,.035)+tex.rg*.013).rg;
  float foot = 1.-smoothstep(.1,1.65,vSurfacePosition.y+.63*(tex.r-.5));
  float run = smoothstep(.47,.72,streak.r*.84+grit*.16);
  float moss = smoothstep(.48,.78,.52*streak.r+.28*grit+.2*stain)*foot;
  diffuseColor.rgb *= 1.-.29*foot-.29*run;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.043,.068,.033),moss*.77);
  roughnessFactor = mix(max(roughnessFactor,.72),.51,run);
  // A little skylight reflected up from the wet floor reaches the vaults.
  totalEmissiveRadiance += diffuseColor.rgb * vec3(.095,.114,.149) * (.61+.72*mineral);
  // Thin mineral deposits trace the edges of damp patches.
  float salts = (1.-smoothstep(.01,.075,abs(run-.43)))*grain;
  float cleft = fissure*smoothstep(.46,.74,streak.g);
  diffuseColor.rgb *= (.82+.35*grit+.48*salts)*(1.-.62*cleft);
  relief += .19*moss + .17*salts - .35*cleft;
`;

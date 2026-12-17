// Only the two merchants and their entrance use these finishes. Coordinates in metres,
// independent of mesh batching, including the individual courses of the forge roof.
import { FORGE_X } from './shop-stage';

function roof(curved: boolean) {
  return /* glsl */`
    vec2 run = ${curved ? 'vec2(vSurfacePosition.x, abs(vSurfacePosition.z + 24.))'
      : `vec2(vSurfacePosition.z, abs(vSurfacePosition.x - ${FORGE_X.toFixed(2)}))`};
    vec2 grid = run / vec2(${curved ? '.42, .318' : '.56, .414'});
    vec2 footprint = fwidth(grid);
    float focus = 1.-smoothstep(.12,.47,max(footprint.x,footprint.y));
    vec2 erosion = texture2D(uSurfaceTile, run*.91).rg;
    vec2 wash = texture2D(uSurfaceTile, run*vec2(.19,.083)).rg;
    grid += (erosion-.5)*vec2(.073,.107);
    ${curved ? '' : 'grid.x += .5*mod(floor(grid.y),2.);'}
    vec2 tile = fract(grid);
    float id = cellVariation(floor(grid));
    float edge = min(tile.x,1.-tile.x);
    float cut = min(edge, .97-tile.y+edge-.053*id);
    float side = smoothstep(.012,.065,cut);
    float lip = smoothstep(.85,.97,tile.y)*side;
    float overlap = smoothstep(.013,.23,tile.y);
    float roll = ${curved ? '1.-smoothstep(.02,.23,edge)' : '0.'};
    float crack = (1.-smoothstep(.002,.019,abs(erosion.r-.43+.067*grit)))*smoothstep(.48,.82,id);
    float salt = smoothstep(.55,.75,wash.x*.65+tex.g*.35);
    float moss = smoothstep(.57,.76,.56*wash.y+.3*erosion.r+.14*grit+.10*(1.-side));
    vec3 slate = diffuseColor.rgb*mix(vec3(.53,.62,.78),vec3(1.64,1.46,1.23),mix(.5,id,focus));
    slate *= (.54+.74*mineral+.47*salt+.26*grain);
    slate = mix(slate,vec3(.072,.078,.031)*(.42+grit),moss*.87);
    slate *= mix(.86,(.18+.82*side)*(.22+.78*overlap+.58*lip+.34*roll)*(1.-.71*crack),focus);
    float upper = smoothstep(.4,.72,worldNormal.y);
    diffuseColor.rgb = mix(diffuseColor.rgb*clayTint*.55,slate,upper);
    relief = .18*mineral + upper*focus*(.23*side+.28*overlap+.18*tile.y+.47*roll-.24*crack+.12*id);
    roughnessFactor = .88-.16*mineral+.16*moss;
  `;
}

function timber(across: boolean, painted = false, planks = false) {
  return /* glsl */`
    vec3 pos = vSurfacePosition;
    vec2 uv = abs(worldNormal.y)>.65 ? pos.xz : vec2(pos.x+pos.z,pos.y);
    ${across ? 'uv = uv.yx;' : ''}
    float board = floor(uv.x/.306);
    float seed = cellVariation(vec2(board,4.));
    vec2 barkUV = uv * vec2(.83,.29);
    ${planks ? 'barkUV += vec2(seed,seed*1.3);' : ''}
    vec3 bark = texture2D(uSurfaceTile,barkUV).rgb;
    float split = texture2D(uSurfaceTile,barkUV*vec2(1.87,1.18)+.013*bark.r).b;
    float fibre = smoothstep(.27,.73,.64*bark.b+.36*split);
    float gouge = smoothstep(.64,.79,split)*smoothstep(.29,.56,bark.r);
    float scar = smoothstep(.55,.64,.36*bark.g+.21*split+.21*tex.g+.22*tex.r);
    float grime = smoothstep(.46,.74,.51*tex.r+.32*bark.r+.17*grit);
    vec3 oak = diffuseColor.rgb*(.42+.82*fibre+.41*grit);
    ${painted ? `
    vec3 bare = mix(vec3(.044,.016,.009),vec3(.29,.12,.047),fibre);
    oak = mix(oak,bare*(.48+.63*grit),scar);
    roughnessFactor = .41+.32*scar+.15*grime;` :
    'oak = mix(oak,vec3(.15,.091,.057)*(.24+.89*fibre),scar*.5);'}
    diffuseColor.rgb = oak*(1.-.57*grime)*(1.-.66*gouge);
    relief = .47*fibre+.17*split-.20*scar-.38*gouge;
    ${planks ? `
    float u = fract(uv.x/.306);
    float bevel = smoothstep(.01,.061,min(u,1.-u));
    float pegs = length(vec2(abs(u-.5)-.295,mod(uv.y,.98)-.09)*vec2(.306,1.));
    float nail = 1.-smoothstep(.009,.018,pegs);
    diffuseColor.rgb *= (.18+.82*bevel)*(.64+.71*seed)*(1.-.86*nail);
    relief += .43*bevel-.22*nail;` : ''}
  `;
}

const alloy = /* glsl */`
  float pit = smoothstep(.62,.82,grit*.7+stain*.3);
  float oxide = smoothstep(.47,.75,tex.r*.44+tex.g*.36+grain*.2);
  vec3 metal = diffuseColor.rgb*(.48+.86*mineral+.49*grain);
  diffuseColor.rgb = mix(metal,vec3(.038,.056,.048)*(.46+grit),.77*oxide)*(1.-.63*pit);
  roughnessFactor = .32+.34*oxide+.22*pit;
  relief = .31*mineral+.3*grain-.5*pit;
`;

const oak = { scale: .77, stretch: 1, bump: .018, height: 'grain', color: '', roughness: .8 };
const slate = { scale: .72, stretch: 1, bump: .031, height: 'mineral', color: '', roughness: .87 };
export const courtyardFinishes = {
  forgeSlate: { ...slate, shader: roof(false) },
  shrineTile: { ...slate, shader: roof(true) },
  oldOak: { ...oak, shader: timber(false) },
  crossbeam: { ...oak, shader: timber(true) },
  oakPlanks: { ...oak, shader: timber(false,false,true) },
  redPost: { ...oak, shader: timber(false,true) },
  redBeam: { ...oak, shader: timber(true,true) },
  agedMetal: { ...oak, shader: alloy, metalness: .53, bump: .012 },
};

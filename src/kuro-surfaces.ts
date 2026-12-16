// Weathering in metres. The steps and path share the same fractures, with
// narrower edging stones and water draining into the joints at either side.
export const KURO_PATH = /* glsl */`
  vec2 road = vec2(vSurfacePosition.x - vPavingCentre, vSurfacePosition.z);
  vec3 scour = texture2D(uSurfaceTile, road*.103 + .016*tex.rg).rgb;
  float verge = abs(road.x);
  float border = step(2.24,verge)*step(verge,2.71);
  vec2 tiles = road / vec2(1.13,.86);
  float row = floor(tiles.y);
  tiles.x += cellVariation(vec2(row,6.))*.5 + .5*mod(row,2.);
  if (border>.5) tiles = vec2((verge-2.24)/.46,road.y/.68);
  float block = cellVariation(floor(tiles));
  vec2 chipped = tiles+(tex.rg-.5)*(.065+.145*smoothstep(.57,.79,scour.g));
  float joint = stoneJoint(chipped,.055+.083*block);
  float face = 1.-smoothstep(-.05,.006,joint);
  float lip = 1.-smoothstep(.0,.03,abs(joint+.048));
  float split = abs(scour.r + .048*tex.g - .52);
  float crack = (1.-smoothstep(.002,.019,split))*smoothstep(.42,.65,scour.g);
  float wear = 1.-smoothstep(.9,2.54,verge+.62*(tex.r-.5));
  float damp = smoothstep(.39,.67,.65*scour.r+.35*tex.r);
  float moss = smoothstep(.48,.71,.41*scour.g+.38*tex.r+.21*grit+.13*(1.-face))*(1.-wear);
  vec3 stone = diffuseColor.rgb*mix(vec3(.58,.62,.69),vec3(1.23,1.12,.93),block);
  stone *= (.46+.48*mineral+.34*grain+.53*lip)*(1.-.48*damp-.24*border);
  stone *= (.2+.8*face)*(1.-.81*crack);
  float tread = smoothstep(.36,.92,worldNormal.y);
  vec3 riser = diffuseColor.rgb * stoneTint * (.49+.28*grit);
  diffuseColor.rgb = mix(riser,mix(stone,vec3(.056,.065,.022)*(.37+grit),.85*moss),tread);
  relief = face*.49+block*.12+.21*mineral+.09*grain-.47*crack+.1*moss;
  relief = mix(.29*mineral,relief,tread);
  roughnessFactor = mix(.9,.49,face*damp*(.46+.54*wear));
  float grazing = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  totalEmissiveRadiance += vec3(.057,.08,.11)*grazing*grazing*damp*face;
`;

// Dirt pushes up through sunken cobbles. Keep broad, irregular islands of
// intact paving around the central walk and let the edges fade into the turf.
export const KURO_YARD = /* glsl */`
  vec2 yard = vSurfacePosition.xz;
  vec2 bank = texture2D(uSurfaceTile,yard*.083 + tex.rg*.04).rg;
  float burial = smoothstep(.38,.66,bank.r*.57+tex.r*.3+tex.g*.13);
  #ifdef USE_COLOR
    burial = max(burial,smoothstep(.06,.5,1.-vColor.r+.25*(tex.g-.5)));
  #endif
  float growth = smoothstep(.4,.66,bank.g*.52 + grit*.18 + stain*.3);
  vec3 dirt = mix(vec3(.067,.043,.028),vec3(.053,.063,.023),growth);
  diffuseColor.rgb = mix(diffuseColor.rgb*.52,dirt*(.36+.96*grit),burial);
  #ifdef USE_COLOR
    diffuseColor.rgb *= vColor.r;
  #endif
  relief = mix(relief,.29*mineral,burial);
`;

// The hall pattern uses the same stone IDs and damp patches as KEEP_PAVING.
// Worn brass borders follow the carpet through the central nave and side wings.
export const KURO_HALL = /* glsl */`
  vec2 scar = texture2D(uSurfaceTile,floorPos*.19 + tex.rg*.023).rg;
  float fracture = abs(scar.r + .074*tex.g - .49);
  float crack = (1.-smoothstep(.002,.012+min(.012,fwidth(fracture)),fracture))
    *smoothstep(.34,.61,scar.g)*smoothstep(.18,.53,stoneId);
  float pits = smoothstep(.65,.87,scar.g*.68+tex.g*.32+.13*lip);
  float silt = smoothstep(.51,.74,scar.r*.42+.28*tex.r+.3*erosion.g+.15*(1.-bevel));
  diffuseColor.rgb *= vec3(1.06,.96,.82)*(.88+.21*grit-.77*crack-.44*pits);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.042,.037,.022)*(.4+.67*grit),silt*.71);
  relief -= .36*crack+.17*pits;
  float aisle = abs(floorPos.x);
  if (floorPos.y < -130. && floorPos.y > -164. && aisle > 34.) aisle = abs(aisle-54.);
  float strip = abs(aisle-2.64);
  float rim = 1.-smoothstep(.012,.031,abs(strip-.123));
  float diamond = abs(strip+abs(mod(floorPos.y,.47)-.235)-.094);
  float stamp = (1.-smoothstep(.008,.027,diamond))*step(strip,.105);
  float metal = (rim+.81*stamp)*bevel*smoothstep(.19,.56,scar.g)*(.93-.7*silt);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.39,.214,.076)*(.54+grain),metal);
  roughnessFactor = mix(roughnessFactor,.42,metal);
  relief += .094*metal;
`;

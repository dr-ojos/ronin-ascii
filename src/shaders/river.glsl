uniform sampler2D uCurrentTile, uMirror;
uniform mat4 uMirrorVP;
uniform float uMirrorFade;
varying vec2 vDownstream;

// The ribbon coordinates are in metres. Advect two independent patterns
// instead of multiplying time by local speed, which stretches waves forever.
void riverWater(vec3 wp, vec2 slow, vec2 fast, float shore, float flow, float t,
                inout vec3 viewNormal, inout vec3 albedo, inout float rough,
                inout float metal, inout vec3 radiance, out vec4 reflected, out float skyVisibility) {
  vec2 p = wp.xz, down = normalize(vDownstream), across = vec2(-down.y, down.x);
  mat2 basis = mat2(across, down);
  float channel = smoothstep(.12, 3.6, shore);
  float shallows = 1. - smoothstep(.05, 2.4, shore);
  float distanceToEye = length(cameraPosition - wp);
  float detail = 1. - smoothstep(14., 42., distanceToEye);

  vec3 curl = texture2D(uCurrentTile, slow * vec2(.094,.064)).rgb - .5;
  vec2 warp = vec2(.83 * curl.x + .15 * curl.z, .74 * curl.y);
  vec2 s = slow + warp, f = fast + warp * .64;
  vec3 pool = texture2D(uCurrentTile, s * vec2(.14,.067)).rgb;
  vec3 rush = texture2D(uCurrentTile, f * vec2(.19,.092)).rgb;
  vec3 stream = mix(pool, rush, .16 + .67 * channel);
  // Crosswaves break the long strands of the current into shifting facets.
  vec2 chop = texture2D(uCurrentTile, vec2(f.y + .23*f.x, f.x - .23*f.y)*vec2(.26,.16)).gb;
  vec2 local = vec2(stream.b - .5, chop.y - .5) * vec2(.26,.295)
             + (stream.rg - .5) * vec2(.19,.22) + vec2(curl.x, chop.x - .5)*.11;
  local *= (.54 + .54 * flow) * (.72 + .28 * detail);
  vec2 velocity = down * (.38 + .59 * flow);
  vec3 impact = touchRipples(p + basis * local * .52, t, velocity);
  vec3 rain = rainRings(p, t, uRain);
  vec2 slope = basis * local + impact.xy * .65 + rain.xy * .72;
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  viewNormal = normalize(mat3(viewMatrix) * n);
  vec3 eye = normalize(cameraPosition - wp);
  float fresnel = pow(1. - clamp(dot(n, eye), 0., 1.), 4.);

  // The grassy bank blocks the low sky in the direction of reflection.
  // Vary the height along the shore and break its outline with the ripples.
  vec3 ray = reflect(-eye,n);
  float towardBank = dot(ray.xz, across) * clamp(slow.x, -1., 1.);
  vec2 bankUV = (p + ray.xz * (1.1 + shore)) * vec2(.095,.14);
  vec3 reeds = texture2D(uCurrentTile, bankUV).rgb;
  float height = .35 + .93*reeds.r + .42*reeds.g;
  float shelter = 1. - smoothstep(-.18,.45, shore * max(.05,ray.y) - height * towardBank);
  skyVisibility = (1. - .68*shelter) * (1. - .43*uRain) * smoothstep(-.42,.35,shore);

  // The bed stays fixed. Only refraction and refracted sunlight move.
  vec2 bedUV = p - slope * (.28 + .42 * channel);
  vec3 gravel = texture2D(uCurrentTile, bedUV * .19).rgb;
  float sand = smoothstep(.21,.77, gravel.r*.42 + gravel.g*.58);
  float caustic = 1. - smoothstep(.015,.11, abs(pool.g + .55 * rush.g - .78));
  vec3 bed = mix(vec3(.026,.049,.042), vec3(.115,.145,.091), sand);
  bed *= .7 + .62 * gravel.g + caustic * .43 * (1.-uRain);
  vec3 deep = mix(vec3(.004,.036,.047), vec3(.012,.081,.086), stream.r);
  albedo = mix(deep, bed, shallows * (.82 - .58*fresnel));
  albedo = mix(albedo, vec3(.013,.044,.024) * (.65 + reeds.g), .56*shelter);

  // Detached patches of aerated water on the edges and the breaking wake.
  float lace = smoothstep(.53,.82, pool.b*.41 + rush.g*.29 + chop.x*.30);
  float edge = 1. - smoothstep(.03,.58, shore + .26*curl.y);
  float strands = smoothstep(.61,.83,stream.b*.67 + stream.g*.33) * smoothstep(.39,.74, .6*rush.r + .4*chop.x);
  float churn = min(1., impact.z);
  float foam = clamp(lace * edge * .68 + strands * .29 +
                     churn * (.045 + .68 * smoothstep(.4,.77,chop.x)) + rain.z * .34, 0., 1.);
  albedo = mix(albedo, vec3(.51,.67,.68), foam * .74);
  rough = mix(.155 + .06*shallows + .052*uRain + .035*(1.-detail), .54, foam);
  metal = (.045 + .15*fresnel) * (1. - foam);
  radiance += vec3(.004,.014,.017) * (.48 + stream.r)
            + vec3(.095,.15,.16) * foam + vec3(.012,.032,.038) * caustic * shallows;

  // Distort the reflected pose by the same slopes that catch the sun.
  reflected = vec4(0.);
  if (uMirrorFade > 0.) {
    vec4 clip = uMirrorVP * vec4(wp + vec3(slope.x,0.,slope.y)*.86, 1.);
    vec2 uv = .5 + .5 * clip.xy / max(.001,clip.w);
    if (clip.w > 0. && all(lessThan(abs(uv - .5),vec2(.5)))) {
      vec4 pose = texture2D(uMirror, uv);
      float border = 1. - smoothstep(.43,.5,max(abs(uv.x - .5),abs(uv.y - .5)));
      float rim = pow(1. - abs(pose.b * 2. - 1.), 2.);
      reflected.rgb = vec3(.003,.011,.017) + vec3(.078,.10,.115) * rim;
      reflected.a = pose.a * border * uMirrorFade * (.59 + .28*fresnel) * (1.-foam);
    }
  }
}

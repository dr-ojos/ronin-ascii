// Finish in bind space, using the armour shader's wear, relief and mineral
// maps. The cuts are anchored to individual pieces, even on a rotating arm.
export const northernFinish = /* glsl */`
  float bevel = pow(abs(2.*cut.x-1.), 5.);
  float striae = sin(132.*cut.y + 4.*sin(9.*cut.x)+fracture.r*22.);
  float rubbed = smoothstep(.61,.96,reliefAO*.52+.44*pores+.23*bevel);
  float streak = .5+.5*sin(st.y*189.+sin(st.x*84.)*3.+pores*5.);
  vec3 ironEdge = vec3(.58,.49,.385);
  if(id==0. || id==1. || id==2.) {
    vec3 tarnish = id==1.?vec3(.39,.21,.093):vec3(.19,.145,.112);
    // Dark oxides survive in recesses. Rubbed surfaces carry thin pale lines.
    float ridge=smoothstep(.86,.99,striae)*(.38+.62*pores);
    paint = mix(paint*vec3(.28,.235,.21),paint*.79,pores);
    paint += tarnish*(.19*ridge+.54*rubbed)*reliefAO;
    paint += ironEdge*(.082*bevel+.076*streak*rubbed);
    if(id==2.) {
      paint*=vec3(.74,.657,.528)*(.48+.62*strata.z);
      paint+=vec3(.14,.119,.081)*ridge;
      gloss=.53+.26*(1.-pores);
    }else{
      alloy=.62+.21*rubbed;
      gloss=clamp(gloss-.13*rubbed,.245,.71);
    }
    grain.xy*=.77;
  }else if(id==4. || id==11.){
    // Ragged hems, spreading tears and translucent capillaries.
    float fibre=sin(114.*cut.x+3.*sin(7.*cut.y)+pores*2.);
    float tear=smoothstep(.77,1.,strata.z)*(.32+.21*fibre+.37*pores);
    if(tear>.49 && id==4.)discard;
    if(id==11. && cut.y>.48 && pores<.18 && fibre>.31)discard;
    paint*=.53+.21*fibre+.18*striae;
    light=soul*heat*(.006+.091*smoothstep(.08,.21,fissure)+.018*streak*bevel);
    gloss=.69;
  }else if(id==7. || id==3.){
    paint*=.26;
    light*=.21;
  }else if(id==5.){
    // Old inscriptions glow from the cuts instead of washing out the whole plate.
    paint*=.37;
    light*=.39+.35*streak;
  }else if(id==12.){
    light*=.49;
  }
`;

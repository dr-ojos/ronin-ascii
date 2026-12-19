// The scenes: one per power, plus the orb's four elements, the potion and the dodge.
const FIRE = [0x1c0301, 0xa31a02, 0xff5a08, 0xffb432, 0xfff3c4], ICE = [0x031428, 0x0e5c9c, 0x4cb6f2, 0xc2f0ff, 0xffffff];
const STORM = [0x0a0a3a, 0x3140d8, 0x7ea6ff, 0xdfeaff, 0xffffff], WIND = [0x02201a, 0x0a7a56, 0x3fe0a0, 0xc8ffe4, 0xffffff];
const STEEL = [0x0a1220, 0x3a5f96, 0x9cc4f0, 0xeef6ff, 0xffffff], SEA = [0x02102c, 0x0c3f96, 0x2f8fe8, 0x9fe0ff, 0xffffff];
const GOLD = [0x2a1200, 0x9a5206, 0xf0a52a, 0xffe08a, 0xfffbe4], ROSE = [0x2a0418, 0xa01e5a, 0xff6aa8, 0xffc6de, 0xffffff];
const SOUL = [0x02161e, 0x0a6a80, 0x34d8ee, 0xb8fbff, 0xffffff];

const SCENES = {
  siega() {
    backdrop(0x02624f);
    for (const side of [1,-1]) energy(g=>{
      for(let i=0;i<5;i++) {
        g.save();g.translate(128,128);g.rotate(i*Math.PI*.4);g.scale(side===1?1:-.58,side===1?1:.58);
        g.beginPath(); g.moveTo(15,-38); g.bezierCurveTo(102,-129,137,-16,92,57);
        g.quadraticCurveTo(107,-20,42,-13); g.lineTo(76,-40); g.closePath();g.fill();g.restore();
      }
    },{ramp:side===1?WIND:GOLD,depth:11,warp:2,glow:1.26});
    embers(42,0xffec99);
  },
  gemelos() {
    backdrop(0x932010);
    for(const side of [-1,1]) {
      const mirror=g=>{g.translate(128,0);g.scale(side,1);};
      energy(g=>{g.save();mirror(g);tongue(g,12,225,51,120,62);tongue(g,28,228,44,95,69);g.restore();},
        {ramp:side===1?GOLD:SOUL,depth:12,warp:9,glow:1.4});
      solid(g=>{g.save();mirror(g);poly(g,[[5,121],[28,71],[25,20],[60,51],[105,22],[84,67],[124,63],[102,101],[119,156],[80,129],[83,91],[61,122],[28,119],[47,141],[9,150]]);g.restore();},
        {base:side===1?0x6e2912:0x11257b,rim:side===1?0xffaf44:0x82ecff,depth:10,crack:side===1?0xff5500:0x2fafff});
      energy(g=>{g.save();mirror(g);poly(g,[[26,99],[34,84],[62,74]]);g.restore();},{ramp:GOLD,glow:2,warp:1});
    }
    embers(45,0xffb63a);
  },
  leviatan() {
    backdrop(0x093785);
    energy(g=>{
      g.beginPath();g.moveTo(8,181);g.bezierCurveTo(62,213,31,42,140,35);
      g.bezierCurveTo(205,26,250,76,219,131);g.bezierCurveTo(184,58,93,145,176,184);
      g.lineTo(245,179);g.quadraticCurveTo(146,255,8,181);g.fill();
    },{ramp:SEA,depth:28,warp:7,glow:1.15});
    energy(g=>{
      for(let i=0;i<5;i++)cut(g,156,118,83-i*9,182,362,7,1,1,-18);
      for(let i=-1;i<=1;i++)tongue(g,127+i*27,214,24,100-i*i*40,21);
    },{ramp:SOUL,depth:8,warp:6,glow:1.5});
    embers(60,0x98ffff);
  },
  juicio() {
    backdrop(0x63107d);
    energy(g=>{
      for (const sign of [-1,1]) {
        g.beginPath();g.moveTo(128,128+sign*111);g.lineTo(30,128-sign*54);g.lineTo(226,128-sign*54);
        g.closePath();g.lineWidth=12;g.stroke();
      }
    },{ramp:ROSE,depth:6,warp:3,glow:1.6});
    energy(g=>{bolt(g,175,12,83,231,18,.15,5);poly(g,[[139,15],[73,144],[128,134],[98,231],[183,101],[132,111],[169,12]]);},
      {ramp:STORM,depth:10,warp:3,glow:1.65});
    embers(40,0xffadf6);
  },
  catedral() {
    backdrop(0x264697);
    for(const s of [-1,1]) solid(g=>{
      g.save();g.translate(128,0);g.scale(s,1);
      poly(g,[[0,9],[21,65],[56,104],[56,81],[78,30],[104,107],[92,216],[39,232],[50,143],[0,85]]);
      g.restore();
    },{base:0x234596,rim:0x93f8ff,depth:13,crack:0x87ffff,rough:.12});
    energy(g=>{
      for(let i=0;i<3;i++){cut(g,128,159,58+14*i,183,357,6,1,1.22);}
      poly(g,[[128,98],[153,161],[128,232],[103,161]]);
    },{ramp:ICE,warp:2,depth:12,glow:1.6});
    embers(45,0x94faff);
  },
  guadanas() {
    backdrop(0x027258);
    energy(g => {
      for (let i=0;i<3;i++) {
        g.save(); g.translate(128,128); g.rotate(i*2*Math.PI/3);
        g.beginPath(); g.moveTo(12,0);
        g.bezierCurveTo(126,-4,129,-83,66,-112);
        g.bezierCurveTo(90,-66,45,-45,12,0);
        g.fill(); g.restore();
      }
    },{ramp:WIND,depth:13,warp:3,streak:.58,glow:1.2});
    energy(g=>cut(g,128,128,62,10,294,9),{ramp:GOLD,warp:2,depth:4,glow:1.1});
    embers(28,0x77ffcf);
  },
  aliento() {
    backdrop(0xbb320a);
    energy(g => {
      for(let i=-2;i<=2;i++) poly(g,[[85,164],[210+22*i,115+39*i],[231,183+31*i],[84,184]]);
    },{ramp:FIRE,depth:15,warp:14,streak:.95,glow:1.5});
    solid(g=>poly(g,[[18,218],[49,123],[12,124],[46,94],[23,33],[92,71],[146,25],[122,84],
      [211,112],[185,151],[119,132],[85,173],[150,184],[99,211],[68,182]]),
      {base:0x6a1923,rim:0xffb344,depth:14,warp:2,crack:0xff4713});
    energy(g=>poly(g,[[64,87],[123,103],[94,115]]),{ramp:GOLD,depth:5,glow:2,warp:1});
    embers(25,0xffb72b);
  },
  geiser() {
    backdrop(0x064999);
    energy(g=>{
      for (const sign of [-1,1]) for (let i=0;i<3;i++) {
        g.lineWidth=17-i*4;g.beginPath();g.moveTo(128,210);
        g.bezierCurveTo(128+sign*14,10+i*37,128+sign*94,5+i*40,128+sign*110,114+i*31);g.stroke();
      }
      g.beginPath();g.ellipse(128,210,94,21,0,0,7);g.stroke();
    },{ramp:SOUL,depth:9,warp:7,glow:1.1});
    energy(g=>tongue(g,128,216,47,203,4),{ramp:SEA,depth:15,warp:7,streak:.8,glow:1.4});
    embers(48,0x98eefe);
  },
  cadena() {
    backdrop(0x452080);
    const violet = [0x140641,0x581bd2,0xad64fe,0xffcafa,0xffffff];
    const path = [[41,59],[176,83],[77,179],[218,207]];
    energy(g=>{
      for(let i=1;i<path.length;i++) bolt(g,...path[i-1],...path[i],14,.18,2);
    },{ramp:violet,depth:7,warp:2,glow:1.4});
    energy(g=>{for(const [x,y] of path){g.beginPath();g.arc(x,y,22,0,7);g.fill();}},
      {ramp:STORM,depth:11,warp:5,glow:1.8});
    embers(30,0xc691ff);
  },
  prision() {
    backdrop(0x164fa3);
    for(let i=-2;i<=2;i++){
      const x=128+36*i, h=34+36*Math.abs(i);
      solid(g=>poly(g,[[x,h],[x+19,h+38],[x+15,206],[x,228],[x-18,202],[x-19,h+38]]),
        {base:0x2557ae,rim:0xccffff,depth:12,rough:.18,gloss:10,crack:0x72eaff});
    }
    energy(g=>{for(const y of [134,176]){g.beginPath();g.ellipse(128,y,108,26,-.21,0,Math.PI);g.lineWidth=10;g.stroke();}},
      {ramp:ICE,warp:3,depth:5,glow:1.6});
    embers(36,0xaaddff);
  },
  fenix() {
    backdrop(0xb42a08);
    energy(g => {
      for (const sign of [-1,1]) for (let i=0; i<6; i++) {
        const x = 128+sign*(114-i*9);
        poly(g,[[128,126],[128+sign*64,85+i*13],[x,18+i*25],[x-sign*8,88+i*18],[128,156]]);
      }
      for (let i=-1;i<=1;i++) tongue(g,128+36*i,239,32,101,-31*i);
    }, { ramp:FIRE, depth:12, warp:5, streak:.96, glow:1.2 });
    energy(g => poly(g,[[129,201],[104,113],[126,62],[161,85],[137,87],[153,135]]),
      { ramp:GOLD, depth:11, warp:2, streak:.6, glow:1.6 });
    embers(38,0xffbe42);
  },
  caldera() {
    backdrop(0xa21b07);
    energy(g => {
      for (let i=-2;i<=2;i++) tongue(g,128+35*i,190,41,145-18*Math.abs(i),i*18);
      g.beginPath();g.ellipse(128,188,108,37,0,0,7);g.lineWidth=18;g.stroke();
    },{ramp:FIRE,depth:15,warp:9,streak:.9,glow:1.4});
    for (const sign of [-1,1]) for (let i=0;i<3;i++) {
      const x=128+sign*(94-28*i);
      solid(g=>poly(g,[[x-sign*26,205+i*9],[x+sign*14,200+i*7],[x+sign*13,98+i*35],
        [x-sign*35,38+i*44],[x-sign*11,128+i*18]]),
        {base:0x481024,rim:0xff9237,depth:12,crack:0xff470a,warp:2});
    }
    embers(52,0xff7b10);
  },
  corona() {
    backdrop(0x045686);
    energy(g=>{for (let i=-2;i<=2;i++) bolt(g,128+43*i,84-24*(i%2),128+55*i,10,6,.3,2);},
      {ramp:SOUL,depth:4,warp:2,glow:1.4});
    energy(g=>poly(g,[[18,65],[78,120],[88,59],[111,102],[128,22],[149,102],[175,59],
      [180,120],[238,65],[206,184],[50,184]]),{ramp:WIND,depth:16,warp:3,glow:1.1});
    solid(g=>poly(g,[[128,99],[160,143],[128,184],[96,143]]),{base:0x1b3079,rim:0x8fffff,depth:17});
    energy(g=>{g.beginPath();g.ellipse(128,192,85,22,0,0,7);g.lineWidth=13;g.stroke();},
      {ramp:SOUL,depth:8,warp:3,glow:1.4});
    embers(24,0x44ffef);
  },
  solNegro() {
    const violet=[0x100026,0x4608a0,0xac36ff,0xff9ccf,0xffefbd];
    backdrop(0x44088a);
    energy(g=>{g.beginPath();g.arc(128,128,86,0,7);g.lineWidth=43;g.stroke();},
      {ramp:violet,depth:17,warp:15,glow:1.6});
    solid(g=>{g.beginPath();g.arc(128,128,73,0,7);g.fill();},
      {base:0x090116,rim:0xff895c,light:.1,spec:0,depth:7});
    energy(g=>{g.beginPath();g.ellipse(128,128,137,34,-.38,0,Math.PI);g.lineWidth=16;g.stroke();},
      {ramp:violet,depth:6,warp:3,glow:1.7});
    embers(28,0xffb489);
  },
  async tajos() {
    backdrop(0x2f62b0);
    energy(g => { cut(g, 20, 250, 190, -100, -5, 20); cut(g, 250, 250, 205, -178, -88, 16); cut(g, 128, -70, 190, 35, 140, 18); }, { ramp: STEEL, warp: 2, depth: 8, streak: .5, glow: 1, angle: 45 });
    await picture('armas/katana-wetzermon', { x: 122, y: 134, size: 236, light: 1.5, glow: 0x4c8cff, glowK: .7 });
    energy(g => { cut(g, 178, 214, 150, 172, 268, 24); cut(g, 60, 34, 168, 12, 88, 18); }, { ramp: STEEL, warp: 2, depth: 7, streak: .35, glow: 1.2, gain: 1.4 });
    embers(16, 0x8cc0ff);
  },
  async rayo() {
    backdrop(0x3a3fd0, { y: 70, k: .9 });
    energy(g => { g.beginPath(); for (const [x, y, r] of [[40, 22, 38], [96, 12, 44], [160, 16, 46], [222, 24, 40]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); }, { ramp: [0x05060f, 0x15184a, 0x3a44a8, 0x8ea0ff], depth: 60, warp: 14, streak: .5, glow: .3, stretch: 1.5 });
    energy(g => { bolt(g, 60, 40, 30, 210, 5, .25, 2); bolt(g, 205, 40, 232, 200, 5, .25, 2); }, { ramp: STORM, warp: 0, depth: 3, streak: .1, glow: .7, glowR: 8, alpha: .8 });
    energy(g => { poly(g, [[150, 18], [70, 138], [118, 134], [86, 236], [196, 104], [142, 110], [190, 18]]); bolt(g, 118, 134, 40, 170, 7, .22, 1); bolt(g, 150, 108, 222, 150, 7, .22, 1); }, { ramp: STORM, warp: 4, freq: .06, depth: 11, streak: .35, glow: 1.8, glowR: 20, gain: 1.3 });
    energy(g => { g.beginPath(); g.ellipse(88, 236, 70, 11, 0, 0, 7); g.fill(); }, { ramp: STORM, warp: 7, depth: 8, glow: 1, angle: 0 });
    embers(22, 0x9cb4ff, { y: [120, 250] });
  },
  viento() {
    backdrop(0x0f8a62, { k: .8 });
    // three gusts that curl over at the end
    const gust = (y, x, r, up, w) => g => { const P = []; for (let i = 0; i <= 30; i++) { const t = i / 30; P.push([mix(-24, x, t), y + Math.sin(t * 3.1) * -9 * up, mix(w * .15, w, t)]); }
      for (let i = 1; i <= 44; i++) { const t = i / 44, a = Math.PI / 2 * up - up * t * 4.9, q = r * (1 - t * .52); P.push([x + Math.cos(a) * q, y - up * r + Math.sin(a) * q, w * (1 - t * .8)]); }
      for (let i = 1; i < P.length; i++) { g.lineWidth = P[i][2]; g.beginPath(); g.moveTo(P[i - 1][0], P[i - 1][1]); g.lineTo(P[i][0], P[i][1]); g.stroke(); } };
    energy(g => { gust(60, 120, 20, 1, 12)(g); gust(226, 168, 18, -1, 12)(g); gust(24, 190, 14, -1, 8)(g); }, { ramp: WIND, warp: 5, depth: 7, streak: .8, stretch: 6, angle: 0, alpha: .6, glow: .5 });
    energy(gust(118, 168, 44, 1, 27), { ramp: WIND, warp: 4, depth: 12, streak: .7, stretch: 7, angle: 0, glow: 1, gain: 1.25 });
    energy(gust(168, 118, 32, -1, 23), { ramp: WIND, warp: 4, depth: 11, streak: .7, stretch: 7, angle: 0, glow: 1, gain: 1.25 });
    embers(18, 0x7dffc0);
  },
  fuego() {
    backdrop(0xb03204, { y: 170, k: .9 });
    energy(g => { for (const [x, w, h, l] of [[34, 44, 120, 14], [78, 52, 170, 8], [128, 70, 215, -8], [178, 52, 172, -4], [222, 44, 118, -14]]) tongue(g, x, 205, w, h, l); }, { ramp: FIRE, warp: 13, rise: .5, depth: 22, streak: .95, glow: 1, glowR: 20 });
    energy(g => { g.lineWidth = 20; g.beginPath(); g.ellipse(128, 206, 106, 30, 0, 0, 7); g.stroke(); }, { ramp: FIRE, warp: 7, depth: 8, angle: 0, streak: .6, glow: 1.2, gain: 1.4 });
    energy(g => { for (const [x, w, h, l] of [[74, 34, 66, 8], [112, 30, 44, 4], [150, 32, 50, -6], [188, 34, 68, -8]]) tongue(g, x, 234, w, h, l); }, { ramp: FIRE, warp: 8, rise: .3, depth: 12, streak: .7, glow: .8, gain: 1.2 });
    embers(34, 0xff7a1c);
  },
  agua() {
    backdrop(0x164fa8, { x: 84, y: 76, k: .8 });
    energy(g => { g.beginPath(); g.arc(70, 66, 38, 0, 7); g.fill(); }, { ramp: [0x6f8fc0, 0xb8d0f4, 0xf2f8ff, 0xffffff], warp: 1, depth: 10, streak: .35, stretch: 1, glow: .8, glowR: 22 });
    energy(g => { g.beginPath(); g.moveTo(0, 256); g.lineTo(0, 196); g.bezierCurveTo(58, 190, 70, 130, 112, 78); g.bezierCurveTo(146, 38, 214, 34, 240, 92); g.bezierCurveTo(246, 108, 244, 124, 236, 134); g.bezierCurveTo(222, 100, 186, 92, 168, 120); g.bezierCurveTo(148, 156, 178, 204, 256, 202); g.lineTo(256, 256); g.fill(); }, { ramp: SEA, warp: 5, freq: .05, depth: 46, angle: -58, stretch: 7, streak: 1, grain: .07, glow: .6 });
    energy(g => { cut(g, 176, 118, 76, 168, 375, 22, 1, 1.02); for (const [x, y, r] of [[236, 118, 11], [226, 134, 8], [242, 138, 6], [208, 104, 9], [190, 100, 7], [176, 112, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } cut(g, 120, 330, 110, 215, 325, 12); cut(g, 200, 312, 100, 200, 320, 10); }, { ramp: [0x2f8fe8, 0xa8e2ff, 0xffffff, 0xffffff], warp: 8, freq: .08, depth: 7, streak: .7, glow: .6, stretch: 2 });
    embers(34, 0xc8f0ff, { x: [120, 250], y: [20, 170], k: 1.6 });
  },
  cuatroLlamas() {
    backdrop(0xa82404, { k: .8 });
    for (let k = 0; k < 4; k++) energy(g => cut(g, 250 + k * 42 - 60, 262 + k * 8 - 30, 218, 178 + k * 2, 258 + k * 2, 30), { ramp: FIRE, warp: 8, freq: .045, depth: 12, angle: -58, stretch: 6, streak: .75, glow: .8, glowR: 12, gain: 1.35 });
    embers(34, 0xff8a2a);
  },
  campana() {
    backdrop(0xb87414, { k: .8 });
    energy(g => { g.lineWidth = 7; for (const r of [100, 122]) { g.beginPath(); g.ellipse(128, 138, r, r * .92, 0, 0, 7); g.stroke(); } }, { ramp: GOLD, warp: 3, depth: 5, streak: .7, glow: .9, alpha: .8 });
    solid(g => { g.lineWidth = 13; g.beginPath(); g.arc(128, 40, 16, 0, 7); g.stroke(); }, { base: 0xb07a2c, rim: 0xffc860, depth: 6, rough: .1 });
    solid(g => { g.beginPath(); g.moveTo(92, 62); g.quadraticCurveTo(128, 34, 164, 62); g.bezierCurveTo(176, 104, 178, 152, 196, 196); g.quadraticCurveTo(128, 222, 60, 196); g.bezierCurveTo(78, 152, 80, 104, 92, 62); g.fill(); }, { base: 0xc48a34, rim: 0xffc24a, depth: 52, rough: .28, spec: 1.1, gloss: 16, height: g => { g.lineWidth = 6; for (const [y, w] of [[84, 46], [150, 57], [178, 64]]) { g.beginPath(); g.moveTo(128 - w, y); g.quadraticCurveTo(128, y + 18, 128 + w, y); g.stroke(); } for (let r = 0; r < 2; r++) for (let k = -2; k < 3; k++) { g.beginPath(); g.arc(128 + k * 17, 112 + r * 18 - Math.abs(k) * 2, 4.5, 0, 7); g.fill(); } } });
    energy(g => { g.beginPath(); g.ellipse(128, 206, 66, 11, 0, 0, 7); g.fill(); }, { ramp: GOLD, warp: 2, depth: 10, streak: .4, glow: 1.6, glowR: 22, gain: 1.4, angle: 0 });
    embers(16, 0xffc860);
  },
  sutras() {
    backdrop(0xc08a20, { k: .9 });
    energy(g => { for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 + .1, w = .05; poly(g, [[128, 128], [128 + Math.cos(a - w) * 190, 128 + Math.sin(a - w) * 190], [128 + Math.cos(a + w) * 190, 128 + Math.sin(a + w) * 190]]); } }, { ramp: GOLD, warp: 3, depth: 14, alpha: .45, glow: .4, streak: .6 });
    solid(g => { g.beginPath(); g.moveTo(128, 18); g.quadraticCurveTo(168, 46, 214, 46); g.bezierCurveTo(220, 140, 190, 206, 128, 242); g.bezierCurveTo(66, 206, 36, 140, 42, 46); g.quadraticCurveTo(88, 46, 128, 18); g.fill(); }, { base: 0x7a5420, rim: 0xffc24a, depth: 13, spec: 1, rough: .25 });
    solid(g => { g.beginPath(); g.moveTo(128, 44); g.quadraticCurveTo(160, 64, 194, 66); g.bezierCurveTo(196, 140, 172, 188, 128, 216); g.bezierCurveTo(84, 188, 60, 140, 62, 66); g.quadraticCurveTo(96, 64, 128, 44); g.fill(); }, { base: 0xe6c27a, rim: 0xffdf90, depth: 46, spec: .9, rough: .22, gloss: 14 });
    energy(g => { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 30 : 62, p = a + .38, q = a - .38; poly(g, [[128 + Math.cos(a) * r, 124 + Math.sin(a) * r * 1.1], [128 + Math.cos(p) * 15, 124 + Math.sin(p) * 15], [128, 124], [128 + Math.cos(q) * 15, 124 + Math.sin(q) * 15]]); } }, { ramp: GOLD, warp: 1, depth: 6, streak: .15, glow: 1.5, glowR: 12, gain: 1.6 });
    embers(16, 0xffe08a);
  },
  async feijian() {
    backdrop(0x0f9a6a, { y: 170, k: .9 });
    energy(g => { for (const [x, y, r] of [[40, 60, -32], [128, 20, 0], [216, 60, 32]]) { g.save(); g.translate(128, 262); g.rotate(r * Math.PI / 180); poly(g, [[-13, 0], [-5, -200], [0, -250], [5, -200], [13, 0]]); g.restore(); } }, { ramp: WIND, warp: 6, depth: 11, streak: .8, stretch: 8, alpha: .55, glow: .6 });
    for (const [x, y, r] of [[66, 122, -79], [190, 122, -11], [128, 112, -45]]) await picture('armas/jian', { x, y, size: r === -45 ? 212 : 180, rot: r, light: 1.9, glow: 0x1fd890, glowK: .75, glowR: 8 });
    embers(18, 0x7dffc0);
  },
  petalos() {
    backdrop(0xa8205c, { k: .75 });
    energy(g => { cut(g, 128, 128, 104, 160, 330, 26, 1, .9); cut(g, 128, 128, 104, -20, 150, 26, 1, .9); cut(g, 128, 128, 68, 60, 260, 16); }, { ramp: ROSE, warp: 6, depth: 13, streak: .9, stretch: 6, alpha: .75, glow: .6 });
    const petal = (g, x, y, s, a) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-17, -12, -15, -36, -5, -44); g.lineTo(0, -38); g.lineTo(5, -44); g.bezierCurveTo(15, -36, 17, -12, 0, 0); g.fill(); g.restore(); };
    solid(g => { for (let k = 0; k < 15; k++) { const a = k * 2.4, r = 78 + (k * 29 % 40); petal(g, 128 + Math.cos(a) * r, 128 + Math.sin(a) * r * .95, .42 + (k % 4) * .1, a + 1 + k); } }, { base: 0xff8fbc, rim: 0xff3d8a, depth: 7, rough: .1, spec: .3, light: 1.2, shadow: .5 });
    for (let k = 0; k < 5; k++) solid(g => petal(g, 128, 130, 1.62, k * Math.PI * 2 / 5), { base: 0xffa6c8, rim: 0xff4a94, depth: 20, rough: .12, spec: .35, light: 1.25, shadow: .55 });
    energy(g => { for (let k = 0; k < 9; k++) { const a = k * .698; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 130); g.lineTo(128 + Math.cos(a) * 24, 130 + Math.sin(a) * 24); g.stroke(); g.beginPath(); g.arc(128 + Math.cos(a) * 25, 130 + Math.sin(a) * 25, 4, 0, 7); g.fill(); } g.beginPath(); g.arc(128, 130, 9, 0, 7); g.fill(); }, { ramp: GOLD, warp: 0, depth: 4, streak: .1, glow: .8, glowR: 8, gain: 1.3 });
    embers(14, 0xff9cc4);
  },
  async iai() {
    backdrop(0xb86a18, { x: 90, y: 150, k: .7 });
    await picture('armas/katana-wetzermon', { x: 130, y: 120, size: 262, rot: 14, light: 1.7, glow: 0xffa84a, glowK: .6 });
    energy(g => cut(g, 128, -150, 300, 48, 132, 42), { ramp: [0x3a1200, 0xc8641a, 0xffc87a, 0xffffff, 0xffffff], warp: 3, depth: 13, angle: 0, stretch: 10, streak: .45, glow: 1.5, glowR: 16, gain: 1.5 });
    energy(g => { for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .5, l = k % 2 ? 46 : 84; poly(g, [[186 + Math.cos(a) * l, 138 + Math.sin(a) * l], [186 + Math.cos(a + 1.57) * 7, 138 + Math.sin(a + 1.57) * 7], [186 + Math.cos(a - 1.57) * 7, 138 + Math.sin(a - 1.57) * 7]]); } }, { ramp: [0xffa84a, 0xffe6b0, 0xffffff], warp: 0, depth: 4, streak: 0, glow: 1.4, glowR: 12, gain: 1.6 });
    embers(22, 0xffb45a);
  },
  rueda() {
    backdrop(0xb05e0c, { k: .9 });
    energy(g => { for (let k = 0; k < 4; k++) cut(g, 128, 128, 108, k * 90, k * 90 + 84, 34); }, { ramp: FIRE, warp: 11, depth: 14, streak: .9, stretch: 3, glow: .8 });
    solid(g => { g.lineWidth = 13; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4 + .2, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(128 - c * 106, 128 - s * 106); g.lineTo(128 + c * 106, 128 + s * 106); g.stroke(); } for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .2; g.beginPath(); g.arc(128 + Math.cos(a) * 107, 128 + Math.sin(a) * 107, 11, 0, 7); g.fill(); } }, { base: 0xc28a38, rim: 0xffb040, depth: 7, rough: .15, spec: 1 });
    solid(g => { g.lineWidth = 25; g.beginPath(); g.arc(128, 128, 76, 0, 7); g.stroke(); }, { base: 0xd29a40, rim: 0xffb040, depth: 13, rough: .22, spec: 1.2, gloss: 14, height: g => { for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; g.beginPath(); g.arc(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76, 3.5, 0, 7); g.fill(); } } });
    solid(g => { g.beginPath(); g.arc(128, 128, 29, 0, 7); g.fill(); }, { base: 0xe0aa4c, rim: 0xffc860, depth: 26, rough: .2, spec: 1.2 });
    energy(g => { g.beginPath(); g.arc(128, 128, 12, 0, 7); g.fill(); }, { ramp: FIRE, warp: 1, depth: 8, streak: .2, glow: 1.6, gain: 1.5 });
    embers(22, 0xffa040);
  },
  palma() {
    backdrop(0xc8901c, { y: 110, k: 1 });
    energy(g => { for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, w = .07; poly(g, [[128, 140], [128 + Math.cos(a - w) * 200, 140 + Math.sin(a - w) * 200], [128 + Math.cos(a + w) * 200, 140 + Math.sin(a + w) * 200]]); } }, { ramp: GOLD, warp: 3, depth: 14, alpha: .5, glow: .4, streak: .5 });
    const G = { base: 0xd8a04a, rim: 0xffb83a, rough: .18, spec: .8, gloss: 14, shadow: .5 };
    const finger = (pts, w) => solid(g => { g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }, { ...G, depth: w * .5 });
    solid(g => { g.beginPath(); g.moveTo(78, 138); g.quadraticCurveTo(128, 112, 184, 136); g.bezierCurveTo(190, 176, 180, 206, 168, 226); g.lineTo(172, 262); g.lineTo(96, 262); g.lineTo(98, 228); g.bezierCurveTo(78, 206, 74, 170, 78, 138); g.fill(); }, { ...G, depth: 40, rough: .3 });
    finger([[90, 150], [78, 96], [74, 54]], 26); finger([[118, 144], [112, 80], [110, 28]], 28); finger([[148, 144], [150, 82], [152, 34]], 27); finger([[174, 152], [184, 104], [190, 66]], 23); finger([[96, 206], [58, 178], [34, 138]], 29);
    solid(g => { g.beginPath(); g.ellipse(108, 200, 27, 36, .5, 0, 7); g.fill(); }, { ...G, depth: 26, shadow: .2 });
    energy(g => { g.lineWidth = 8; g.beginPath(); g.arc(136, 172, 24, 0, 7); g.stroke(); g.beginPath(); g.arc(136, 172, 8, 0, 7); g.fill(); }, { ramp: GOLD, warp: 1, depth: 4, streak: .2, glow: 1.5, gain: 1.6, glowR: 12 });
    embers(20, 0xffd070);
  },
  flechas() {
    backdrop(0xa03a6a, { y: 190, k: .8 });
    const arrows = [[70, 120, .72], [196, 96, .72], [40, 196, .8], [222, 186, .8], [132, 176, 1.15]];
    for (const [x, y, s] of arrows) { const T = (g, f) => { g.save(); g.translate(x, y); g.rotate(.32); g.scale(s, s); f(g); g.restore(); };
      energy(g => T(g, g => poly(g, [[-14, 44], [-9, -90], [0, -230], [9, -90], [14, 44]])), { ramp: ROSE, warp: 5, depth: 10, streak: .8, stretch: 8, glow: .6, alpha: .75 });
      solid(g => T(g, g => { g.lineWidth = 7; g.beginPath(); g.moveTo(0, -120); g.lineTo(0, 30); g.stroke(); }), { base: 0x8a5a34, rim: 0xff7ab0, depth: 4, shadow: .3 });
      solid(g => T(g, g => { poly(g, [[-2, -78], [-17, -98], [-17, -140], [-2, -118]]); poly(g, [[2, -78], [17, -98], [17, -140], [2, -118]]); }), { base: 0xe8d0d8, rim: 0xff5a9c, depth: 6, shadow: .3 });
      solid(g => T(g, g => poly(g, [[0, 74], [-21, 20], [0, 30], [21, 20]])), { base: 0xdce6f2, rim: 0xff7ab0, depth: 12, spec: 1.3, rough: .12, shadow: .3 }); }
    embers(26, 0xff9cc4);
  },
  tornado() {
    backdrop(0x14806a, { k: .8 });
    const funnel = g => { g.beginPath(); g.moveTo(18, 26); g.bezierCurveTo(60, 100, 92, 120, 108, 180); g.quadraticCurveTo(112, 214, 122, 236); g.lineTo(140, 236); g.quadraticCurveTo(136, 206, 152, 176); g.bezierCurveTo(176, 120, 206, 96, 240, 26); g.quadraticCurveTo(128, 60, 18, 26); g.fill(); };
    energy(funnel, { ramp: [0x04222a, 0x0f6a60, 0x3cc8a8, 0xb4ffe4, 0xffffff], warp: 7, depth: 30, angle: 8, stretch: 9, grain: .09, streak: 1, glow: 1.1, gain: 1.3 });
    energy(g => { for (const [y, w, h] of [[34, 114, 20], [68, 88, 17], [100, 66, 14], [130, 50, 12], [160, 36, 9], [188, 25, 7], [214, 17, 5]]) cut(g, 130 + Math.sin(y * .05) * 6, y, w, -12, 178, 15 * 16 / w + 5, 1, h / w); }, { ramp: WIND, warp: 4, depth: 5, streak: .3, glow: 1.1, glowR: 8, gain: 1.7 });
    energy(g => { g.beginPath(); g.ellipse(130, 238, 66, 11, 0, 0, 7); g.fill(); }, { ramp: WIND, warp: 9, depth: 12, angle: 0, streak: 1, glow: .7, alpha: .8 });
    solid(g => { for (const [x, y, r] of [[34, 130, 8], [222, 148, 10], [196, 200, 7], [62, 196, 9], [214, 92, 6], [44, 82, 6]]) poly(g, [[x - r, y], [x - r * .3, y - r], [x + r, y - r * .4], [x + r * .7, y + r * .8], [x - r * .4, y + r]]); }, { base: 0x5a6a62, rim: 0x5fffc8, depth: 7, shadow: .2 });
    embers(14, 0x9cffdc);
  },
  meteoro() {
    backdrop(0xa83204, { x: 110, y: 150, k: .9 });
    energy(g => { poly(g, [[268, -30], [196, 6], [86, 92], [34, 152], [60, 214], [130, 214], [190, 148], [252, 62]]); }, { ramp: FIRE, warp: 15, freq: .035, depth: 34, angle: -43, stretch: 7, streak: 1, glow: 1, glowR: 18, gain: 1.2 });
    solid(g => poly(g, [[60, 110], [102, 92], [142, 106], [162, 144], [150, 188], [112, 212], [66, 204], [36, 170], [36, 134]]), { base: 0x5a3a2a, rim: 0xff6a14, depth: 58, rough: 1.1, grain: .045, crack: 0xff5a0a, warp: 6, rimK: 1.6, light: .9 });
    energy(g => cut(g, 100, 152, 72, 88, 212, 18), { ramp: FIRE, warp: 6, depth: 7, streak: .5, glow: 1.2, gain: 1.5 });
    embers(44, 0xff8a2a);
  },
  hielo() {
    backdrop(0x1c6cb8, { y: 170, k: .9 });
    const shard = (x, y, w, l, a, b) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + c * v - s * u, y + s * v + c * u];
      solid(g => poly(g, [P(-w, 0), P(-w * .9, l * .68), P(0, l), P(w * .9, l * .72), P(w, 0)]), { base: b, rim: 0x6fd4ff, depth: w * .5, rough: .22, spec: 1.2, shadow: .45, rimK: .9 });
      energy(g => poly(g, [P(-w * .55, l * .05), P(-w * .5, l * .62), P(0, l * .92), P(-w * .02, l * .05)]), { ramp: ICE, warp: 1, depth: w * .4, angle: a * 57.3, stretch: 8, streak: .8, alpha: .75, glow: .25, glowR: 8 }); };
    for (const [x, w, l, a, b] of [[56, 15, 110, -2.35, 0x2f7ab8], [200, 15, 112, -.82, 0x2f7ab8], [84, 19, 150, -2.0, 0x3c8ccc], [174, 19, 152, -1.16, 0x3c8ccc], [104, 18, 130, -1.8, 0x5aa8dc], [128, 27, 216, -1.56, 0x6cb8e8], [150, 16, 110, -1.35, 0x5aa8dc]]) shard(x, 236, w, l, a, b);
    energy(g => { g.beginPath(); g.ellipse(128, 238, 108, 15, 0, 0, 7); g.fill(); }, { ramp: ICE, warp: 9, depth: 14, angle: 0, streak: .8, glow: 1.1 });
    embers(30, 0xc2f0ff, { k: 1.5 });
  },
  tierra() {
    backdrop(0x9a4a10, { y: 190, k: .9 });
    const spike = (x, w, h, l, b) => { solid(g => poly(g, [[x - w, 246], [x - w * .55 + l * .4, 246 - h * .55], [x + l, 246 - h], [x + w * .45 + l * .5, 246 - h * .5], [x + w, 246]]), { base: b, rim: 0xff8a2c, depth: w * .75, rough: 1, grain: .06, crack: 0xff6a10, warp: 4, rimK: 1.2 }); };
    spike(40, 34, 120, -20, 0x5a4634); spike(216, 34, 130, 22, 0x5a4634); spike(84, 38, 178, -12, 0x75593e); spike(178, 38, 168, 14, 0x75593e); spike(130, 48, 232, 2, 0x927050);
    energy(g => { g.beginPath(); g.ellipse(128, 246, 120, 12, 0, 0, 7); g.fill(); }, { ramp: FIRE, warp: 9, depth: 12, angle: 0, streak: .7, glow: 1.2 });
    solid(g => { for (const [x, y, r] of [[34, 74, 10], [222, 66, 11], [60, 40, 7], [196, 36, 8], [24, 120, 7], [236, 112, 6]]) poly(g, [[x - r, y], [x - r * .3, y - r], [x + r, y - r * .4], [x + r * .7, y + r * .8], [x - r * .4, y + r]]); }, { base: 0x8a6a4a, rim: 0xff8a2c, depth: 8, shadow: .3 });
    embers(26, 0xff9a3c);
  },
  async espectros() {
    backdrop(0x0c7c94, { k: .8 });
    const o = { tint: 0x2fe0f4, tintK: .9, screen: true, gamma: .8 };
    await picture('companeros/soldado', { x: 56, y: 128, size: 262, ...o, light: 1.5, alpha: .7 });
    await picture('companeros/soldado', { x: 200, y: 128, size: 262, ...o, light: 1.5, alpha: .7, flip: -1 });
    solid(g => { g.beginPath(); g.ellipse(128, 120, 46, 62, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(128, 238, 92, 66, 0, 0, 7); g.fill(); }, { base: 0x02080c, rim: 0x000000, depth: 20, light: 0, spec: 0, shadow: .8 });
    await picture('companeros/soldado', { x: 128, y: 138, size: 284, ...o, light: 4.2 });
    energy(g => { poly(g, [[94, 118], [120, 128], [119, 134], [98, 127]]); poly(g, [[162, 118], [136, 128], [137, 134], [158, 127]]); }, { ramp: SOUL, warp: 0, depth: 3, streak: 0, glow: 2, glowR: 8, gain: 1.6 });
    energy(g => { for (const [x, w, h, l] of [[24, 40, 120, 14], [72, 34, 70, 6], [184, 34, 74, -6], [232, 40, 124, -14]]) tongue(g, x, 262, w, h, l); }, { ramp: SOUL, warp: 13, rise: .5, depth: 16, streak: .9, alpha: .7, glow: .6 });
    embers(20, 0x7ff4ff);
  },
  // ---- what is thrown, drunk and dodged
  orbFuego() { orb(0xb03204, FIRE, g => { for (const [x, w, h, l] of [[92, 44, 84, 6], [128, 62, 138, -4], [166, 44, 88, -8]]) tongue(g, x, 190, w, h, l); }, { warp: 9, rise: .4, depth: 17 }, 0xff8a2a, true); },
  orbRayo() { orb(0x2a38c0, STORM, g => { poly(g, [[142, 58], [86, 136], [122, 134], [102, 204], [176, 112], [138, 114], [164, 58]]); }, { warp: 3, depth: 9, streak: .3 }, 0x9cb4ff); },
  orbAgua() { orb(0x124a9c, SEA, g => { cut(g, 128, 128, 48, 120, 330, 34); cut(g, 128, 128, 48, 300, 500, 30); cut(g, 128, 128, 20, 0, 240, 13); }, { warp: 5, depth: 13, stretch: 6 }, 0x9fe0ff); },
  orbViento() { orb(0x0f7a58, WIND, g => { for (let k = 0; k < 3; k++) cut(g, 128 + Math.cos(k * 2.09) * 22, 128 + Math.sin(k * 2.09) * 22, 42, k * 120 + 40, k * 120 + 205, 22); }, { warp: 4, depth: 11, stretch: 6 }, 0x9cffdc); },
  pocion() {
    backdrop(0x9a0c10, { y: 150, k: .8 });
    const body = g => { g.beginPath(); g.moveTo(104, 62); g.lineTo(152, 62); g.lineTo(154, 98); g.bezierCurveTo(200, 116, 218, 152, 214, 184); g.bezierCurveTo(208, 226, 172, 242, 128, 242); g.bezierCurveTo(84, 242, 48, 226, 42, 184); g.bezierCurveTo(38, 152, 56, 116, 102, 98); g.closePath(); g.fill(); };
    solid(body, { base: 0x3c2226, rim: 0xff5a4a, depth: 30, spec: 1.2, rough: .05, rimK: .8 });
    energy(g => { g.save(); g.beginPath(); g.ellipse(128, 176, 74, 56, 0, 0, 7); g.clip(); g.fillRect(40, 140, 180, 110); g.restore(); }, { ramp: [0x200002, 0x8c0408, 0xe01c18, 0xff6a4a, 0xffd0b0], warp: 3, depth: 46, streak: .8, stretch: 2, glow: .9, glowR: 18, gain: 1.15 });
    energy(g => { g.beginPath(); g.ellipse(128, 142, 60, 8, 0, 0, 7); g.fill(); }, { ramp: [0xa80c0c, 0xff5a48, 0xffc0a0], warp: 1, depth: 6, angle: 0, streak: .3, glow: .3 });
    energy(g => { cut(g, 128, 172, 72, 170, 246, 12); cut(g, 128, 172, 70, 20, 66, 6); g.lineWidth = 5; g.beginPath(); g.moveTo(112, 72); g.lineTo(112, 96); g.stroke(); }, { ramp: [0xffa090, 0xffe8e0, 0xffffff], warp: 0, depth: 4, streak: 0, glow: .3, alpha: .85 });
    solid(g => { g.lineWidth = 15; g.beginPath(); g.moveTo(98, 66); g.lineTo(158, 66); g.moveTo(98, 96); g.lineTo(158, 96); g.stroke(); }, { base: 0x9a7440, rim: 0xffa84a, depth: 7, spec: 1.2, rough: .12 });
    solid(g => poly(g, [[108, 18], [148, 18], [152, 60], [104, 60]]), { base: 0x8a5a34, rim: 0xff8a4a, depth: 14, rough: .7, grain: .12 });
    embers(14, 0xff5a48);
  },
  esquiva() {
    backdrop(0x12805c, { x: 110, k: .9 });
    const streaks = g => { for (const [y, w, x] of [[70, 9, 130], [98, 15, 150], [132, 18, 120], [170, 14, 96], [204, 9, 60]]) poly(g, [[-20, y + 14], [x, y], [-20, y + 14 + w]]); };
    energy(streaks, { ramp: WIND, warp: 4, depth: 7, angle: -4, stretch: 10, streak: .8, glow: .6 });
    // a runner leaning hard into the step, with the scarf flying behind
    const man = g => {
      g.beginPath(); g.ellipse(186, 56, 20, 22, .3, 0, 7); g.fill();
      poly(g, [[158, 76], [190, 88], [176, 134], [146, 158], [116, 146], [128, 106]]);
      const limb = (w, ...q) => { for (let i = 1; i < q.length; i++) { g.lineWidth = w - i * 3; g.beginPath(); g.moveTo(...q[i - 1]); g.lineTo(...q[i]); g.stroke(); } };
      limb(30, [148, 146], [196, 168], [176, 222], [196, 226]); limb(29, [130, 144], [96, 186], [40, 196], [30, 178]);
      limb(23, [172, 100], [208, 134], [238, 112]); limb(22, [142, 98], [100, 116], [82, 152]);
      g.lineWidth = 11; g.beginPath(); g.moveTo(166, 76); g.quadraticCurveTo(120, 52, 92, 70); g.quadraticCurveTo(62, 86, 30, 62); g.stroke(); };
    energy(g => { g.translate(-30, 2); man(g); }, { ramp: WIND, warp: 9, depth: 18, alpha: .4, glow: .4, streak: .9, angle: 0, stretch: 8 });
    energy(man, { ramp: [0x064a36, 0x2cc890, 0xc8ffe6, 0xffffff, 0xffffff], warp: 2, depth: 11, angle: 0, stretch: 6, streak: .45, glow: 1.2, glowR: 12, gain: 1.3 });
    embers(16, 0x9cffdc, { x: [4, 150] });
  }
};
/** a sphere of glass and iron light with its element locked inside */
function orb(back, ramp, inside, o, mote, burning) {
  backdrop(back, { k: 1 });
  const ball = (r, x = 128, y = 128) => g => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  energy(ball(104), { ramp, warp: burning ? 17 : 9, rise: burning ? .4 : 0, depth: 30, streak: .95, alpha: .8, glow: 1, glowR: 18 });
  solid(ball(88), { base: 0x141018, rim: ramp[2], depth: 80, rough: .15, spec: .4, light: .4, rimK: 1, shadow: .5 });
  energy(inside, { ramp, glow: 1.3, glowR: 20, gain: 1.4, ...o });
  energy(g => { g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 87, 0, 7); g.stroke(); }, { ramp, warp: 1, depth: 4, streak: .4, glow: .9, glowR: 9, gain: 1.3 });
  energy(g => cut(g, 128, 128, 70, 196, 262, 12), { ramp: [ramp[3], 0xffffff], warp: 0, depth: 4, streak: 0, glow: .3, alpha: .8 });
  embers(22, mote);
}
async function paintAll(size = 160) {
  const only = new URLSearchParams(location.search).get('only')?.split(',').filter(Boolean) ?? [];
  const send = (path, body) => fetch('/' + path, { method: 'POST', body });
  try {
    for (const [name, scene] of Object.entries(SCENES)) {
      if (only.length && !only.includes(name)) continue;
      seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) & 0xffff; R = random(seed); buf = new Float32Array(N * N * 3);
      await scene(); brush(2);
      const picture = finish(size); document.body.append(picture);
      await send(name, await new Promise(r => picture.toBlob(r, 'image/webp', .9)));
    }
    await send('done');
  } catch (e) { await send('error', String(e.stack ?? e)); }
}

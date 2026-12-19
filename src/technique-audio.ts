import type { TechniqueId } from './techniques';

export type Cue = 'gather' | 'cast' | 'swing' | 'strike' | 'finish';
type Output = (node: AudioNode, options: { wet: number; pan: number; gain: number }) => void;

// Tune the charge to the material of the release. Related techniques share a tonal centre.
const pitch: Record<TechniqueId, number> = {
  siega: 247, gemelos: 65, leviatan: 110, juicio: 164, catedral: 392,
  guadanas: 220, aliento: 73, geiser: 185, cadena: 146, prision: 370,
  fenix: 174, caldera: 55, corona: 330, solNegro: 49,
  rayo: 110, viento: 196, tornado: 98, fuego: 87, cuatroLlamas: 131, meteoro: 65,
  tierra: 73, agua: 147, hielo: 294, campana: 98, sutras: 196, rueda: 147, palma: 73,
  tajos: 165, iai: 220, feijian: 247, espectros: 131, flechas: 196, petalos: 262
};

export function techniqueAudio(ctx: BaseAudioContext, noise: AudioBuffer, out: Output) {
  const last = new Map<string, number>();
  const vary = () => .91 + .18 * Math.random();
  return (id: TechniqueId, cue: Cue, pan = 0, level = 1) => {
    const now = ctx.currentTime, key = id + cue;
    const interval = now - (last.get(key) ?? -Infinity);
    // Several enemies can be struck in one frame. Give the final accent its own space.
    if (interval < (cue === 'strike' ? .085 : .042)) return;
    last.set(key, now);
    const bus = ctx.createGain();
    const finish = cue === 'finish', hit = cue === 'strike';
    out(bus, { wet: hit ? .15 : .32, pan: pan * .72, gain: level * (interval < .18 ? .72 : 1) });
    const root = pitch[id];
    const thunder = id === 'rayo' || id === 'cadena' || id === 'juicio';

    function envelope(src: AudioNode, t: number, attack: number, decay: number, volume: number) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + attack);
      gain.gain.exponentialRampToValueAtTime(.0001, t + attack + decay);
      src.connect(gain).connect(bus);
    }
    function tone(hz: number, volume: number, duration: number, delay = 0, end = hz, attack = .005) {
      const t = now + delay, src = ctx.createOscillator();
      src.frequency.setValueAtTime(hz, t);
      src.frequency.exponentialRampToValueAtTime(end, t + duration * .48);
      envelope(src, t, attack, duration, volume);
      src.start(t); src.stop(t + attack + duration + .01);
    }
    function air(from: number, to: number, volume: number, duration: number, delay = 0, attack = .008, q = .85) {
      const t = now + delay, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
      src.buffer = noise; src.loop = true;
      src.playbackRate.value = vary();
      filter.type = 'bandpass'; filter.Q.value = q;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + attack + duration * .58);
      src.connect(filter);
      envelope(filter, t, attack, duration, volume);
      src.start(t, Math.random() * noise.duration); src.stop(t + attack + duration + .01);
    }
    function chime(hz: number, volume: number, duration: number) {
      for (const [ratio, weight, length] of [[1,1,1],[1.003,.4,.8],[2.02,.28,.6],[2.73,.14,.38]])
        tone(hz * ratio, volume * weight, duration * length, .006 * ratio);
    }
    const thud = (strength: number) => {
      tone(102 * vary(), .16 * strength, .39, .008, 43);
      air(325 * vary(), 87, .63 * strength, .54, .01);
    };
    if (cue === 'gather') {
      air(root * 1.6, root * 9, .18, .14, 0, .204, 1.7);
      tone(root, .044, .23, .012, root * 1.003, .195);
      if (thunder) for (const t of [.095, .156, .205]) air(2700 * vary(), 870, .085, .05, t, .002);
      return;
    }
    if (thunder) {
      if (id === 'juicio') chime(finish ? root : root*3*vary(),finish ? .08 : .024,finish ? 2.2 : .45);
      // Short, uneven leaders, a mid-frequency snap and a rolling low tail only on accented strokes.
      const strength = finish ? 1 : .58;
      air(2350 * vary(), 530, .28 * strength, .136, 0, .002);
      air(920 * vary(), 190, .55 * strength, .29, .014, .004);
      air(1520 * vary(), 420, .16 * strength, .14, .047 * vary(), .002);
      thud(strength);
      if (finish) {
        air(195, 54, 1.2, 1.95, .038, .081, .58);
        air(136, 65, .81, 1.65, .31 * vary(), .18);
        air(98, 42, .68, 1.5, .73 * vary(), .2);
      }
      return;
    }
    if (id === 'siega') {
      air(430*vary(),2400,.32,.37,0,.085,1.64);
      tone(780*vary(),.034,.42,.06,184);
      if (finish) { thud(1.2); chime(root*2,.072,1.36); }
      return;
    }
    if (id === 'leviatan' || id === 'gemelos' || id === 'catedral') {
      const ice = id === 'catedral', fire = id === 'gemelos';
      air(ice ? 3200 : fire ? 840 : 1760,fire ? 96 : 350,hit ? .28 : .61,hit ? .45 : 1.4);
      if (ice) chime(root*(finish ? 1 : 2)*vary(),.038,1.06);
      else tone(root*(fire ? 2 : 1),.067,.58,.025,fire ? 43 : 232);
      if (finish) {
        thud(1.2);
        for (let i=0;i<6;i++) air(ice ? 4050 : 990,134,.27,.46,i*.086,.006);
      }
      return;
    }
    if (id === 'solNegro') {
      tone(hit ? 98 : 147, .09, hit ? .4 : 1.6, 0, finish ? 32 : 49);
      air(finish ? 2100 : 185, finish ? 60 : 930, hit ? .18 : .48, hit ? .38 : 1.45);
      if (finish) { thud(1.1); chime(294, .058, 2.1); }
      return;
    }
    if (id === 'corona') {
      air(2900, 210, .23, .24);
      chime(root * (finish ? 1 : 2), .034, .64);
      thud(finish ? .94 : .42);
      return;
    }
    if (id === 'espectros') {
      if (hit || finish) {
        thud(finish ? .76 : .42);
        air(finish ? 1160 : 1750, 255, .21, .22);
        chime((finish ? 392 : 784) * vary(), finish ? .034 : .016, finish ? .86 : .34);
      } else if (cue === 'swing') {
        air(1620 * vary(), 240, .36, .36, 0, .045, 1.55);
      } else {
        air(1220, 135, .22, .87, 0, .07, 2.5);
        tone(196, .05, .85, .04, 131, .09);
      }
      return;
    }
    if (hit) {
      // Short contacts leave room for sustained sounds such as the bell and the vortex.
      thud(id === 'meteoro' ? .85 : .43);
      if (id !== 'meteoro') {
        air(root * 6 * vary(), 185, .22, .2);
        if (id === 'sutras' || id === 'hielo' || id === 'prision') chime(785 * vary(), .032, .62);
        return;
      }
    }
    if (finish) thud(.98);
    switch (id) {
      case 'aliento': case 'fenix': case 'caldera': case 'fuego': case 'cuatroLlamas': case 'meteoro':
        air(id === 'cuatroLlamas' ? 1450 : 710, 105, .54, .94, 0, hit ? .01 : .045);
        air(240, 72, .68, 1.1, .035, .082);
        for (let i = 0; i < 5; i++) air(2100 * vary(), 730, .086, .07, .07 + Math.random() * .46, .002);
        break;
      case 'tierra':
        air(430, 74, .8, .92);
        for (let i = 0; i < 4; i++) air(990 * vary(), 125, .22, .18, .064*i*vary());
        break;
      case 'geiser': case 'prision': case 'agua': case 'hielo':
        air(780, 175, .42, .96, 0, .085);
        air(2350, 590, .19, 1.2, .06, .135);
        for (let i = 0; i < 6; i++) {
          const f = (id === 'agua' ? 430 : 1020) * vary() * (1 + i*.13);
          if (id === 'agua' || id === 'geiser') tone(f, .024, .125, Math.random()*.44, f*1.28);
          else tone(f, .019, .64, Math.random()*.125);
        }
        break;
      case 'guadanas': case 'viento': case 'tornado': case 'petalos':
        air(380 * vary(), 1450, .27, .53, 0, .08, 1.7);
        air(1060 * vary(), 145, .38, id === 'tornado' ? 1.5 : .69, .068, .06);
        if (id === 'petalos') chime(523, .035, 1.25);
        break;
      case 'campana': case 'palma': case 'rueda': case 'sutras':
        air(540, 120, .39, .56);
        chime(root * (id === 'sutras' ? 2 : 1), id === 'campana' ? .14 : .07, id === 'campana' ? 4.8 : 1.6);
        break;
      case 'flechas':
        air(2300 * vary(), 620, .19, .44, 0, .024, 2.8);
        tone(185 * vary(), .062, .15, 0, 124);
        break;
      case 'feijian': case 'iai': case 'tajos':
        air(1600 * vary(), 210, .27, .39, 0, .024);
        air(530, 115, .32, .36, .014);
        chime(root * 4 * vary(), finish ? .055 : .026, finish ? 1.75 : .62);
        break;
    }
  };
}

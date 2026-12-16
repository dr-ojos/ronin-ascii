import { enemySlots, enemyVoice, type EnemyCue } from './enemy-voices';
import type { EnemyKind } from './types';

// Cinematic combat audio with WebAudio:
// master bus with compressor + long hall reverb, layered katana swings, steel rings, body impacts,
// taiko drums, oni roars, temple bells for loot, arrows, rain that only plays while it is raining,
// and music: a deep cinematic ambient bed while exploring, crossfading to a fight theme for the final dungeon bosses
// and to a boss theme for the calamity events (setMusic; battle.ts decides which).
//
// Recorded samples: every sound first looks for files listed in sounds/manifest.json (see sounds/LEEME.md).
// A sample plays through the same reverb / panning / compressor chain; if a slot has no files (or they
// fail to load) the original synthesised version plays instead, so the game is never silent.

// Per-slot defaults; any of these can be overridden in the manifest with { "files": [...], "gain": .. }.
//   gain  – level of the sample      wet   – reverb send       pitch – random ± playback-rate variation
//   layer – level of the synth layer kept underneath the sample (0 = sample only)
//   loop  – rain loop that plays while it rains
interface SlotCfg { wet: number; gain: number; layer?: number; loop?: boolean; pitch?: number }
/** settings once defaults and the manifest are merged in */
type SlotSettings = SlotCfg & { pitch: number; layer: number; files?: string[] };
/** a slot ready to play: its decoded variants and the last one played */
type Slot = SlotSettings & { buffers: AudioBuffer[]; last: number; raw?: undefined };
type RawFile = { f: string; data: ArrayBuffer };
/** manifest.json: a list of files, or { files, gain, wet, ... } */
type ManifestEntry = string[] | (Partial<SlotCfg> & { files?: string[] });
type PlayOpts = { t?: number; pan?: number; gain?: number; rate?: number };
/** 'slot' or ['slot', { rate, gain }] for a re-pitched fallback */
type Candidate = string | [string, PlayOpts];
interface Ambience { rainBus: GainNode; rainLevel: number; rainSample?: GainNode }

const SLOTS = {
  swing:      { wet: 0.2,  gain: 0.9 },
  swingHeavy: { wet: 0.22, gain: 1 },
  dash:       { wet: 0.15, gain: 0.7 },
  hit:        { wet: 0.3,  gain: 1 },
  hitHeavy:   { wet: 0.35, gain: 1 },
  hurt:       { wet: 0.15, gain: 1 },
  warn:       { wet: 0.3,  gain: 0.7 },
  roar:       { wet: 0.4,  gain: 0.8 },
  roarBig:    { wet: 0.45, gain: 1 },
  death:      { wet: 0.4,  gain: 1 },
  deathBig:   { wet: 0.5,  gain: 1 },
  taiko:      { wet: 0.5,  gain: 1 },
  // wild animals (field recordings): wolves howl, snarl and yelp; boars grunt and squeal; bears growl
  wolfHowl:   { wet: 0.55, gain: 0.45, pitch: 0.06 },
  wolfSnarl:  { wet: 0.25, gain: 0.5 },
  wolfYelp:   { wet: 0.3,  gain: 0.5 },
  boarGrunt:  { wet: 0.25, gain: 0.55 },
  boarSqueal: { wet: 0.3,  gain: 0.45 },
  bearGrowl:  { wet: 0.35, gain: 0.6 },
  bearDeath:  { wet: 0.45, gain: 0.65 },
  rain:       { wet: 0.15, gain: 0.14, loop: true, pitch: 0 },
  ...enemySlots,
} satisfies Record<string, SlotCfg>;
type SlotName = keyof typeof SLOTS;
const SOUND_DIR = new URL(import.meta.env.BASE_URL + 'sounds/', location.href);

// Music: three long looping tracks, kept apart from the sample slots. Credits in sounds/CREDITOS.md.
// All are normalised to about -15.5 LUFS, so the gains below are the real balance between them.
// They stream through <audio> elements (decoding 30 minutes of music up front would take ~600 MB of memory)
// routed into the WebAudio graph, so the treble cut, the mute key and the fades all apply.
const MUSIC = {
  explore: { file: 'music/explore.mp3', gain: 0.4 },    // Isolation: 24 min of deep, slow cinematic drone (desert-like)
  combat:  { file: 'music/combat.mp3',  gain: 0.8 },    // Dream Raid I: heavy drums, low brass, tense strings
  boss:    { file: 'music/boss.mp3',    gain: 0.9 },    // Epic Boss Battle (Juhani Junkala): huge orchestra and drums, loops seamlessly
} as const;
type MusicTrack = keyof typeof MUSIC;
export type BeastCry = 'alert' | 'attack' | 'death';
export type MusicMode = MusicTrack | 'none';
const MUSIC_FADE_IN = 1.5, MUSIC_FADE_OUT = 2.8;   // seconds
/** the exploration theme picks up where it left off; a fight theme starts from its opening every fight */
const RESUMES: Partial<Record<MusicTrack, boolean>> = { explore: true };
// the elements are made now, so the browser starts fetching the fight themes before the first fight
const musicEls = Object.fromEntries((Object.keys(MUSIC) as MusicTrack[]).map(k => {
  const el = new Audio(new URL(MUSIC[k].file, SOUND_DIR).href);
  el.loop = true; el.preload = k === 'explore' ? 'metadata' : 'auto';
  el.addEventListener('error', () => console.warn(`[audio] no se pudo cargar sounds/${MUSIC[k].file}`));
  return [k, el];
})) as Record<MusicTrack, HTMLAudioElement>;

// Download the manifest and the raw file bytes straight away (no AudioContext needed yet),
// so the samples are usually ready by the time the player clicks to start.
// Decode each slot as soon as its own files arrive. A slow voice download
// must not delay the first swing, or the rest of the sound bank.
type RawSlot = [SlotName, SlotSettings & { raw: RawFile[] }];
function prefetchSamples(): Promise<Promise<RawSlot>[]> {
  return fetch(new URL('manifest.json', SOUND_DIR)).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
    .then((manifest: Record<string, ManifestEntry>) => (Object.keys(SLOTS) as SlotName[]).map(async (name): Promise<RawSlot> => {
      const entry = manifest[name] || [];
      const base: SlotCfg = SLOTS[name];
      const cfg = { ...base, pitch: base.pitch ?? 0.04, layer: base.layer ?? 0, ...(Array.isArray(entry) ? {} : entry) };
      const files: string[] = Array.isArray(entry) ? entry : entry.files || [];
      const raw = await Promise.all(files.map(f => fetch(new URL(f, SOUND_DIR))
        .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
        .then((data): RawFile => ({ f, data }))
        .catch(e => { console.warn(`[audio] no se pudo cargar sounds/${f} (${e.message})`); return null; })));
      return [name, { ...cfg, raw: raw.filter((r): r is RawFile => r !== null) }];
    }));
}

export function createAudio() {
  // the WebAudio graph is built by init() on the first click; every sound checks ok() before using it
  let ctx!: AudioContext, master!: GainNode, verb!: ConvolverNode, verbSend!: GainNode, noise!: AudioBuffer;
  let amb: Ambience | null = null, rainLevel = 0, muted = false, scale = 1, ready: Promise<Record<string, number>> | null = null;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const prefetch = prefetchSamples();
  const slots: Record<string, Slot> = {}; // name -> { buffers: AudioBuffer[], gain, wet, pitch, layer, loop, last }

  function impulse(seconds: number, decay: number) {
    const len = ctx.sampleRate * seconds, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
    }
    return buf;
  }
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    Object.assign(comp, {});
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.25;
    master = ctx.createGain(); master.gain.value = 0.85;
    master.connect(comp).connect(ctx.destination);
    verb = ctx.createConvolver(); verb.buffer = impulse(3.2, 2.6);
    verbSend = ctx.createGain(); verbSend.gain.value = 0.55;
    verb.connect(verbSend).connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startAmbience();
    // music bus: a gentle treble cut so the score sits under the swords instead of shrilling over them
    musicBus = ctx.createGain();
    const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 3500; shelf.gain.value = -3;
    const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 11000; top.Q.value = 0.5;
    musicBus.connect(shelf).connect(top).connect(master);
    for (const k of Object.keys(MUSIC) as MusicTrack[]) {
      const g = ctx.createGain(); g.gain.value = 0.0001;
      ctx.createMediaElementSource(musicEls[k]).connect(g).connect(musicBus);
      tracks[k] = { g, pause: 0 };
    }
    if (musicMode !== 'none') { const m = musicMode; musicMode = 'none'; setMusic(m); }
    ready = prefetch.then(entries => Promise.all(entries.map(async entry => {
      const [name, cfg] = await entry;
      const buffers = (await Promise.all(cfg.raw.map(({ f, data }) => ctx.decodeAudioData(data)
        .catch(() => { console.warn(`[audio] formato no soportado: sounds/${f}`); return null; })))).filter((b): b is AudioBuffer => b !== null);
      slots[name] = { ...cfg, raw: undefined, buffers, last: -1 };
    }))).then(() => {
      const loaded = Object.entries(slots).filter(([, s]) => s.buffers.length).map(([n, s]) => `${n}×${s.buffers.length}`);
      if (loaded.length) console.info(`[audio] samples: ${loaded.join(', ')}`);
      startSampleAmbience();
      return summary();
    });
  }
  const summary = () => Object.fromEntries(Object.entries(slots).map(([n, s]) => [n, s.buffers.length]));

  // ------------------------------------------------------------ samples
  // Play one random variant of a slot (never the same one twice in a row). Returns false if the slot is empty.
  function playSample(name: string, { t = ctx.currentTime, pan = 0, gain = 1, rate = 1 }: PlayOpts = {}) {
    const s = slots[name]; if (!s || !s.buffers.length) return false;
    let i = (Math.random() * s.buffers.length) | 0;
    if (s.buffers.length > 1 && i === s.last) i = (i + 1) % s.buffers.length;
    s.last = i;
    const src = ctx.createBufferSource(); src.buffer = s.buffers[i];
    src.playbackRate.value = rate * (1 + rnd(-s.pitch, s.pitch));
    out(src, { wet: s.wet, pan, gain: gain * s.gain });
    src.start(t);
    return true;
  }
  // Try each candidate slot in order ('name' or ['name', { rate, gain }] for a re-pitched fallback).
  // If one plays, the synth version is kept underneath at that slot's `layer` level; otherwise the synth plays alone.
  function voice(candidates: Candidate[], opts: PlayOpts, synth: () => void, layerSynth = synth) {
    for (const c of candidates) {
      const [name, extra]: [string, PlayOpts] = Array.isArray(c) ? c : [c, {}];
      if (!playSample(name, { ...opts, ...extra })) continue;
      const l = slots[name].layer;
      if (l > 0) { const prev = scale; scale = prev * l; try { layerSynth(); } finally { scale = prev; } }
      return;
    }
    synth();
  }

  // route a node to the dry bus and the reverb, with stereo position
  function out(node: AudioNode, { wet = 0.25, pan = 0, gain = 1 }: { wet?: number; pan?: number; gain?: number } = {}) {
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    const g = ctx.createGain(); g.gain.value = gain * scale;
    node.connect(g).connect(p); p.connect(master);
    const s = ctx.createGain(); s.gain.value = wet; p.connect(s).connect(verb);
    return g;
  }
  function env(g: GainNode, t: number, a: number, peak: number, d: number, end = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + d);
  }
  function noiseSrc(t: number, dur: number, rate = 1) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate;
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05); return s;
  }
  const ok = () => ctx && !muted;

  // ------------------------------------------------------------ one-shots
  function swing({ power = 1, pan = 0 }: { power?: number; pan?: number } = {}) {
    if (!ok()) return;
    const cands: Candidate[] = power > 1.2 ? ['swingHeavy', ['swing', { rate: 0.9, gain: 1.15 }]] : ['swing'];
    voice(cands, { pan }, () => swingSynth({ power, pan }));
  }
  function swingSynth({ power = 1, pan = 0 }: { power?: number; pan?: number } = {}) {
    const t = ctx.currentTime, len = 0.32 * (0.8 + power * 0.3);
    // body of the whoosh: band-passed noise sweeping up then down (doppler feel)
    const n = noiseSrc(t, len), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(350, t); bp.frequency.exponentialRampToValueAtTime(2600 * power, t + len * 0.45); bp.frequency.exponentialRampToValueAtTime(600, t + len);
    const g = ctx.createGain(); env(g, t, len * 0.4, 0.55 * power, len * 0.6);
    n.connect(bp).connect(g); out(g, { wet: 0.18, pan });
    // airy edge of the blade
    const n2 = noiseSrc(t, len), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5200;
    const g2 = ctx.createGain(); env(g2, t + len * 0.25, 0.04, 0.18 * power, len * 0.4);
    n2.connect(hp).connect(g2); out(g2, { wet: 0.3, pan: pan * 1.4 });
    // low cloth / body movement
    const n3 = noiseSrc(t, len), lp3 = ctx.createBiquadFilter(); lp3.type = 'lowpass'; lp3.frequency.value = 260;
    const g3 = ctx.createGain(); env(g3, t, 0.05, 0.3 * power, len);
    n3.connect(lp3).connect(g3); out(g3, { wet: 0.05 });
  }
  // Fallback synth only (recorded samples normally play instead). Everything here is filtered noise:
  // pitched oscillators read as beeps and pitch-dropping sines as rubber "boings", so none are used.
  function steel(t: number, pan: number, bright = 1) {
    // bright metallic scrape: two narrow noise bands that decay at different speeds
    for (const [f, q, amp, dec] of [[4200 * bright, 6, 0.35, 0.35], [7600 * bright, 4, 0.2, 0.18]]) {
      const n = noiseSrc(t, dec + 0.05), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = ctx.createGain(); env(g, t, 0.001, amp, dec); n.connect(bp).connect(g); out(g, { wet: 0.35, pan });
    }
  }
  function body(t: number, heavy: boolean, pan: number) {
    // low thud (low-passed noise, no pitch sweep) + flesh slap
    const sub = noiseSrc(t, 0.4, 0.5), sl = ctx.createBiquadFilter(); sl.type = 'lowpass'; sl.frequency.value = heavy ? 160 : 220; sl.Q.value = 0.7;
    const g = ctx.createGain(); env(g, t, 0.003, heavy ? 1.6 : 1.1, heavy ? 0.3 : 0.18);
    sub.connect(sl).connect(g); out(g, { wet: 0.12, pan: pan * 0.5 });
    const n = noiseSrc(t, 0.2, 0.6), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const g2 = ctx.createGain(); env(g2, t, 0.002, heavy ? 0.7 : 0.5, 0.14); n.connect(lp).connect(g2); out(g2, { wet: 0.15, pan });
  }
  function blood(t: number, pan: number) {
    const n = noiseSrc(t + 0.03, 0.35, 0.8), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    const g = ctx.createGain(); env(g, t + 0.03, 0.01, 0.22, 0.3); n.connect(bp).connect(g); out(g, { wet: 0.2, pan });
  }
  function hit({ heavy = false, pan = 0, count = 1 }: { heavy?: boolean; pan?: number; count?: number } = {}) {
    if (!ok()) return; const t = ctx.currentTime, big = heavy || count > 1;
    voice(big ? ['hitHeavy', ['hit', { rate: 0.88, gain: 1.15 }]] : ['hit'], { pan },
      () => { steel(t, pan, heavy ? 0.85 : 1); body(t, big, pan); blood(t, pan); },
      () => body(t, big, pan)); // under a recorded hit keep only the synth sub-thump for weight
  }
  function taiko(power = 1, t0 = 0) {
    if (!ok()) return; const t = ctx.currentTime + t0;
    // power doubles as pitch, so a sampled drum still follows the rhythm's accents
    voice(['taiko'], { t, rate: 0.85 + power * 0.15, gain: Math.min(1.2, power) }, () => taikoSynth(t, power));
  }
  function taikoSynth(t: number, power: number) {
    // drum skin: resonant low-passed noise (a body, not a pitch sweep) + the stick slap below
    const b = noiseSrc(t, 1), bl = ctx.createBiquadFilter(); bl.type = 'lowpass'; bl.frequency.value = 70 * power; bl.Q.value = 6;
    const g = ctx.createGain(); env(g, t, 0.004, 2.2, 0.7); b.connect(bl).connect(g); out(g, { wet: 0.5 });
    const n = noiseSrc(t, 0.2), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const g2 = ctx.createGain(); env(g2, t, 0.002, 0.6, 0.18); n.connect(lp).connect(g2); out(g2, { wet: 0.6 });
  }
  // The encounter calls out in its own voice. The drum roll only marks the wave.
  function waveStart(boss: boolean) {
    taiko(1, 0); taiko(0.9, 0.32); taiko(1.15, 0.64);
    if (boss) { taiko(0.7, 1.0); taiko(0.7, 1.15); taiko(1.3, 1.4); }
  }
  function roar({ big = false, pan = 0, delay = 0 }: { big?: boolean; pan?: number; delay?: number } = {}) {
    if (!ok()) return; const t = ctx.currentTime + delay;
    voice(big ? ['roarBig', ['roar', { rate: 0.78, gain: 1.2 }]] : ['roar'], { t, pan }, () => roarSynth(t, big, pan));
  }
  function roarSynth(t: number, big: boolean, pan: number) {
    const dur = big ? 1.4 : 0.7;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(big ? 70 : 110, t); o.frequency.linearRampToValueAtTime(big ? 95 : 150, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(big ? 45 : 70, t + dur);
    const trem = ctx.createOscillator(); trem.frequency.value = big ? 23 : 31; const tg = ctx.createGain(); tg.gain.value = 0.35; trem.connect(tg);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = big ? 700 : 1100; lp.Q.value = 4;
    const g = ctx.createGain(); env(g, t, 0.08, big ? 0.32 : 0.16, dur);
    // Modulate the source, so the envelope can fade the fallback all the way out.
    const pulse = ctx.createGain();
    tg.connect(pulse.gain);
    const n = noiseSrc(t, dur, 0.5), nb = ctx.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = 600; const ng = ctx.createGain(); env(ng, t, 0.06, big ? 0.2 : 0.1, dur);
    o.connect(lp).connect(pulse).connect(g); n.connect(nb).connect(ng);
    out(g, { wet: 0.4, pan }); out(ng, { wet: 0.4, pan });
    o.start(t); o.stop(t + dur + 0.1); trem.start(t); trem.stop(t + dur + 0.1);
  }
  function howl(pan = 0) {
    if (ok()) voice(['wolfHowl'], { pan }, () => howlSynth(pan));
  }
  function howlSynth(pan: number) {
    const t = ctx.currentTime, duration = 1.1;
    const voice = ctx.createOscillator(), wobble = ctx.createOscillator();
    const vibrato = ctx.createGain(), loudness = ctx.createGain(), filter = ctx.createBiquadFilter();
    voice.type = 'triangle'; voice.frequency.setValueAtTime(385, t);
    voice.frequency.exponentialRampToValueAtTime(625, t + 0.26);
    voice.frequency.exponentialRampToValueAtTime(435, t + duration);
    wobble.frequency.value = 5.5; vibrato.gain.value = 14;
    wobble.connect(vibrato).connect(voice.frequency);
    filter.type = 'lowpass'; filter.frequency.value = 1680;
    env(loudness, t, 0.18, 0.22, duration);
    voice.connect(filter).connect(loudness); out(loudness, { wet: 0.6, pan });
    for (const osc of [voice, wobble]) { osc.start(t); osc.stop(t + duration + 0.05); }
  }
  function growl(pan = 0, big = true) {
    if (ok()) roarSynth(ctx.currentTime, big, pan);
  }
  // Wild animals: 'alert' when the pack or the beast spots the player, 'attack' as it winds up, 'death' as it falls.
  // An alpha (big) plays its cries a little lower. Spiders and scorpions keep their own sounds above.
  const CRIES: Record<string, Record<BeastCry, SlotName>> = {
    wolf: { alert: 'wolfHowl', attack: 'wolfSnarl', death: 'wolfYelp' },
    boar: { alert: 'boarGrunt', attack: 'boarGrunt', death: 'boarSqueal' },
    bear: { alert: 'bearGrowl', attack: 'bearGrowl', death: 'bearDeath' },
  };
  const lastCry: Record<string, number> = {};
  function foe(kind: EnemyKind, cue: EnemyCue, pan = 0, leader = false) {
    if (!ok()) return;
    const { slot, rate, gain } = enemyVoice(kind, cue, leader);
    const t = ctx.currentTime;
    // A simultaneous pack gets one voice per family. A leader's warning
    // always cuts through its escorts, even during a multi-kill.
    const key = leader ? kind + ':' + cue : slot;
    const gap = cue === 'alert' ? 1.35 : leader ? .06 : cue === 'attack' ? .14 : .19;
    if (t - (lastCry[key] ?? -Infinity) < gap) return;
    lastCry[key] = t;
    if (playSample(slot, { pan, rate, gain })) {
      // Preserve the distinct silk and crystal tells above the carapace sound.
      if (cue === 'attack') {
        if (kind === 'arana' || kind === 'morveth' || kind === 'nayra') spiderHiss(pan);
        if (kind === 'escorpion' || kind === 'karvax' || kind === 'selyth') scorpionChitter(pan);
      }
      return;
    }
    if (cue === 'attack') warn(pan);
    else if (cue === 'fall') death({ big: leader, pan });
    else roar({ big: leader, pan });
  }
  function beastCry(species: string, act: BeastCry, pan = 0, big = false) {
    const slot = CRIES[species]?.[act]; if (!ok() || !slot) return;
    // a pack winding up together would stack the same cry: one every quarter second is enough
    const t = ctx.currentTime; if (t - (lastCry[slot] ?? -1) < 0.25) return; lastCry[slot] = t;
    const heavy = species === 'bear' || big;
    voice([slot], { pan, rate: big ? 0.88 : 1 }, () => act === 'alert' && species === 'wolf' ? howlSynth(pan) : roarSynth(t, heavy, pan));
  }
  // ------------------------------------------------------------ Spider & Crystal Scorpion combat SFX
  function spiderHiss(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Rapid chitinous mandible clicks (3 crisp micro-bursts)
    for (let i = 0; i < 3; i++) {
      const ti = t + i * 0.042;
      const c = noiseSrc(ti, 0.03), bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2800 + i * 420; bp.Q.value = 5.5;
      const g = ctx.createGain(); env(g, ti, 0.002, 0.20, 0.024);
      c.connect(bp).connect(g); out(g, { wet: 0.22, pan });
    }
    // Tight breathy arachnid hiss (filtered air, no harsh oscillator buzz)
    const n = noiseSrc(t + 0.04, 0.26), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.6;
    bp.frequency.setValueAtTime(1900, t + 0.04);
    bp.frequency.exponentialRampToValueAtTime(4200, t + 0.14);
    bp.frequency.exponentialRampToValueAtTime(2100, t + 0.28);
    const ng = ctx.createGain(); env(ng, t + 0.04, 0.035, 0.24, 0.22);
    n.connect(bp).connect(ng); out(ng, { wet: 0.30, pan });
  }
  function spiderWeb(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Elastic silk-whip launch sweep
    const n = noiseSrc(t, 0.16), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(3800, t + 0.08);
    bp.frequency.exponentialRampToValueAtTime(1400, t + 0.15);
    const g = ctx.createGain(); env(g, t, 0.006, 0.34, 0.14);
    n.connect(bp).connect(g); out(g, { wet: 0.28, pan });
    // Soft sticky silk landing splat
    const s = noiseSrc(t + 0.05, 0.14), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 820; lp.Q.value = 1.4;
    const sg = ctx.createGain(); env(sg, t + 0.05, 0.008, 0.26, 0.12);
    s.connect(lp).connect(sg); out(sg, { wet: 0.22, pan });
  }
  function spiderBite(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Swift fang lunge whoosh
    const w = noiseSrc(t, 0.13), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.0;
    bp.frequency.setValueAtTime(1700, t);
    bp.frequency.exponentialRampToValueAtTime(520, t + 0.12);
    const wg = ctx.createGain(); env(wg, t, 0.008, 0.32, 0.11);
    w.connect(bp).connect(wg); out(wg, { wet: 0.20, pan });
    // Crisp double-fang chitin snap
    for (const [dt, f] of [[0.015, 2400], [0.042, 1650]] as const) {
      const c = noiseSrc(t + dt, 0.04), cf = ctx.createBiquadFilter();
      cf.type = 'bandpass'; cf.frequency.value = f; cf.Q.value = 4.2;
      const cg = ctx.createGain(); env(cg, t + dt, 0.002, 0.30, 0.032);
      c.connect(cf).connect(cg); out(cg, { wet: 0.24, pan });
    }
    body(t + 0.01, false, pan);
  }
  function scorpionChitter(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Sparkling crystalline pincer clacks (3 crisp glassy transients, zero sawtooth buzz)
    const freqs = [2150, 3180, 2640];
    for (let i = 0; i < 3; i++) {
      const ti = t + i * 0.048;
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(freqs[i], ti);
      o.frequency.exponentialRampToValueAtTime(freqs[i] * 0.78, ti + 0.055);
      env(og, ti, 0.002, 0.12, 0.055);
      o.connect(og); out(og, { wet: 0.38, pan });
      o.start(ti); o.stop(ti + 0.065);
      const n = noiseSrc(ti, 0.035), hp = ctx.createBiquadFilter();
      hp.type = 'bandpass'; hp.frequency.value = freqs[i] * 1.4; hp.Q.value = 6;
      const ng = ctx.createGain(); env(ng, ti, 0.001, 0.18, 0.03);
      n.connect(hp).connect(ng); out(ng, { wet: 0.28, pan });
    }
  }
  function scorpionSting(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Whipping tail slash
    const w = noiseSrc(t, 0.16), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(650, t);
    bp.frequency.exponentialRampToValueAtTime(3600, t + 0.10);
    const wg = ctx.createGain(); env(wg, t, 0.01, 0.34, 0.13);
    w.connect(bp).connect(wg); out(wg, { wet: 0.26, pan });
    // Sharp crystalline stinger ring
    for (const [f, amp] of [[2620, 0.13], [3940, 0.08]] as const) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      env(og, t + 0.04, 0.002, amp, 0.20);
      o.connect(og); out(og, { wet: 0.45, pan });
      o.start(t + 0.04); o.stop(t + 0.26);
    }
    body(t + 0.03, false, pan);
  }
  function crystalShard(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    // Shimmering icy crystal wave launch
    const n = noiseSrc(t, 0.28), bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2.8;
    bp.frequency.setValueAtTime(2800, t);
    bp.frequency.exponentialRampToValueAtTime(6200, t + 0.10);
    bp.frequency.exponentialRampToValueAtTime(1900, t + 0.26);
    const ng = ctx.createGain(); env(ng, t, 0.008, 0.24, 0.25);
    n.connect(bp).connect(ng); out(ng, { wet: 0.42, pan });
    for (const [dt, f, amp] of [[0, 1980, 0.10], [0.025, 2970, 0.09], [0.055, 4180, 0.07]] as const) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      env(og, t + dt, 0.002, amp, 0.26);
      o.connect(og); out(og, { wet: 0.52, pan });
      o.start(t + dt); o.stop(t + dt + 0.30);
    }
  }
  function crystalShatter(pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    body(t, false, pan);
    for (let i = 0; i < 4; i++) {
      const ti = t + i * 0.028, f = 1750 + i * 680 + rnd(-120, 120);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      env(og, ti, 0.002, 0.11, 0.16);
      o.connect(og); out(og, { wet: 0.48, pan });
      o.start(ti); o.stop(ti + 0.19);
    }
  }
  function death({ big = false, pan = 0 }: { big?: boolean; pan?: number } = {}) {
    if (!ok()) return;
    voice(big ? ['deathBig', ['death', { rate: 0.82, gain: 1.2 }]] : ['death'], { pan }, () => deathSynth(big, pan));
  }
  function deathSynth(big: boolean, pan: number) {
    const t = ctx.currentTime;
    body(t, big, pan); // body hitting the ground
    roar({ big, pan, delay: 0.02 });
    const n = noiseSrc(t, 0.6, 0.4), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.6);
    const g2 = ctx.createGain(); env(g2, t, 0.005, 0.4, 0.55); n.connect(lp).connect(g2); out(g2, { wet: 0.5, pan });
  }
  function hurt() {
    if (!ok()) return; const t = ctx.currentTime;
    voice(['hurt'], {}, () => body(t, true, 0));
    // duck the world for a moment
    master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(0.4, t); master.gain.linearRampToValueAtTime(0.85, t + 0.9);
  }
  function dash() {
    if (!ok()) return;
    voice(['dash', ['swing', { rate: 0.8, gain: 0.9 }]], {}, () => swingSynth({ power: 0.6 }));
  }
  function jump() { // cloth & wind lift on takeoff
    if (!ok()) return; const t = ctx.currentTime;
    const n = noiseSrc(t, 0.22), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.8;
    bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(1450, t + 0.18);
    const g = ctx.createGain(); env(g, t, 0.015, 0.16, 0.19); n.connect(bp).connect(g); out(g, { wet: 0.25 });
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.1);
    const og = ctx.createGain(); env(og, t, 0.006, 0.12, 0.11); o.connect(og); out(og, { wet: 0.1 }); o.start(t); o.stop(t + 0.15);
  }
  function land(power = 0.7) { // soft grounded thud on touchdown
    if (!ok()) return; const t = ctx.currentTime, p = Math.max(0.35, Math.min(1, power));
    const n = noiseSrc(t, 0.16, 0.5), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 360 + p * 240;
    const g = ctx.createGain(); env(g, t, 0.004, 0.2 * p, 0.14); n.connect(lp).connect(g); out(g, { wet: 0.12 });
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.1);
    const og = ctx.createGain(); env(og, t, 0.003, 0.22 * p, 0.12); o.connect(og); out(og, { wet: 0.08 }); o.start(t); o.stop(t + 0.15);
  }
  function splash({ power = 1, pan = 0 }: { power?: number; pan?: number } = {}) { // stepping into the river
    if (!ok()) return; const t = ctx.currentTime, len = 0.28 + power * 0.18;
    // the slosh: band-passed noise falling in pitch, then a hiss of droplets
    const n = noiseSrc(t, len), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(420, t + len);
    const g = ctx.createGain(); env(g, t, 0.012, 0.32 * power, len); n.connect(bp).connect(g); out(g, { wet: 0.25, pan });
    const n2 = noiseSrc(t + 0.05, len), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4200;
    const g2 = ctx.createGain(); env(g2, t + 0.05, 0.02, 0.09 * power, len * 0.9); n2.connect(hp).connect(g2); out(g2, { wet: 0.35, pan: pan * 1.3 });
    const n3 = noiseSrc(t, 0.25, 0.5), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g3 = ctx.createGain(); env(g3, t, 0.005, 0.4 * power, 0.18); n3.connect(lp).connect(g3); out(g3, { wet: 0.1, pan: pan * 0.5 });
  }
  function warn(pan = 0) { // oni wind-up: a short rising growl
    if (!ok()) return;
    voice(['warn'], { pan }, () => warnSynth(pan));
  }
  function warnSynth(pan: number) {
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.4);
    const g = ctx.createGain(); env(g, t, 0.15, 0.08, 0.35); o.connect(g); out(g, { wet: 0.3, pan }); o.start(t); o.stop(t + 0.6);
  }

  // ------------------------------------------------------------ loot and arrows (synth only)
  function bell(t: number, f: number, peak: number, dur: number) {
    for (const [mul, g0] of [[1, 1], [2.76, 0.35], [5.4, 0.12]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul;
      const g = ctx.createGain(); env(g, t, 0.004, peak * g0, dur / mul); o.connect(g); out(g, { wet: 0.55 }); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  function chime(big = false) { // chest opened: a rising pentatonic arpeggio of temple bells
    if (!ok()) return; const t = ctx.currentTime;
    const notes = big ? [523, 659, 784, 1047, 1319] : [587, 784, 1047];
    notes.forEach((f, i) => bell(t + i * 0.09, f, 0.12, 1.6));
    if (big) taiko(0.8, 0);
  }
  function levelUp(big = false) { // a new level: a gong, a run of bells climbing two octaves, a held chord, drums
    if (!ok()) return; const t = ctx.currentTime;
    bell(t, 65, 0.22, 4.5); bell(t, 98, 0.12, 3.5);
    const run = [392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319];
    run.forEach((f, i) => bell(t + 0.08 + i * 0.055, f, 0.075, 1.1));
    const end = t + 0.08 + run.length * 0.055 + 0.06;
    for (const f of big ? [523, 659, 784, 1047, 1319, 1568] : [523, 784, 1047, 1568]) bell(end, f, big ? 0.085 : 0.07, big ? 4 : 3);
    taiko(1.1, 0); taiko(0.8, 0.16);
    if (big) { taiko(1.2, end - t); taiko(1.3, end - t + 0.22); taiko(1.4, end - t + 0.44); }
    else taiko(1, end - t);
  }
  function templeBell() { // the sōhei's Campana del Templo: a big bronze bell, struck once, humming long after
    if (!ok()) return; const t = ctx.currentTime;
    bell(t, 98, 0.32, 5.5); bell(t, 147, 0.16, 4); bell(t + 0.005, 392, 0.06, 2.2);
  }
  function rings(pan = 0) { // the shakujō's loose rings jingling with a blow
    if (!ok()) return; const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.035 + rnd(0, 0.02);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 2600 + rnd(-300, 500);
      const g = ctx.createGain(); env(g, at, 0.002, 0.03, 0.35); o.connect(g); out(g, { wet: 0.4, pan }); o.start(at); o.stop(at + 0.45);
    }
  }
  function coin(heal = false) {
    if (!ok()) return; const t = ctx.currentTime;
    if (heal) { bell(t, 440, 0.06, 0.5); bell(t + 0.07, 660, 0.05, 0.5); return; }
    bell(t, 1760 + rnd(-60, 60), 0.05, 0.25); bell(t + 0.05, 2350 + rnd(-60, 60), 0.04, 0.3);
  }
  function anvil(pan = 0, gain = 1) { // the smith's hammer on the anvil: a ringing clang, quieter with distance
    if (!ok() || gain < 0.02) return; const t = ctx.currentTime;
    for (const [f, peak, dur] of [[1180, 0.07, 0.7], [2910, 0.035, 0.4], [4630, 0.018, 0.25]] as const) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f * (1 + rnd(-0.01, 0.01));
      const g = ctx.createGain(); env(g, t, 0.001, peak * gain, dur); o.connect(g); out(g, { wet: 0.45, pan }); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  function arrow(pan = 0) { // bowstring twang + the hiss of the arrow
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.15);
    const g = ctx.createGain(); env(g, t, 0.002, 0.12, 0.18); o.connect(g); out(g, { wet: 0.2, pan }); o.start(t); o.stop(t + 0.25);
    const n = noiseSrc(t, 0.45), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(2500, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.45);
    const g2 = ctx.createGain(); env(g2, t, 0.03, 0.07, 0.4); n.connect(bp).connect(g2); out(g2, { wet: 0.25, pan });
  }

  function thunder(pan = 0, big = true) { // a sharp crack, then (for the first bolt) a long rolling rumble
    if (!ok()) return; const t = ctx.currentTime;
    const c = noiseSrc(t, 0.25), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    const g = ctx.createGain(); env(g, t, 0.002, 0.5, 0.22); c.connect(hp).connect(g); out(g, { wet: 0.5, pan });
    if (!big) return;
    const r = noiseSrc(t, 3.2, 0.5), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(90, t + 3);
    const g2 = ctx.createGain(); env(g2, t + 0.05, 0.08, 0.6, 3); r.connect(lp).connect(g2); out(g2, { wet: 0.7 });
  }

  // ------------------------------------------------------------ elemental orb (Ñ)
  function orbCharge(el: 'fuego' | 'rayo' | 'agua' | 'viento') {
    if (!ok()) return; const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const cfg = {
      fuego:  { type: 'sawtooth' as OscillatorType, f0: 110, f1: 360, lp: 900,  gain: 0.14 },
      rayo:   { type: 'square'   as OscillatorType, f0: 320, f1: 1180, lp: 2400, gain: 0.1 },
      agua:   { type: 'sine'     as OscillatorType, f0: 180, f1: 520, lp: 1200, gain: 0.18 },
      viento: { type: 'triangle' as OscillatorType, f0: 260, f1: 780, lp: 1900, gain: 0.14 },
    }[el];
    o.type = cfg.type;
    o.frequency.setValueAtTime(cfg.f0, t); o.frequency.exponentialRampToValueAtTime(cfg.f1, t + 0.3);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(cfg.lp, t);
    env(g, t, 0.08, cfg.gain, 0.26);
    o.connect(lp).connect(g); out(g, { wet: 0.45 });
    o.start(t); o.stop(t + 0.38);
    // airy / crackling shimmer layered under the gather
    const n = noiseSrc(t, 0.34), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3.5;
    bp.frequency.setValueAtTime(el === 'fuego' ? 500 : el === 'rayo' ? 2200 : el === 'agua' ? 900 : 1600, t);
    bp.frequency.exponentialRampToValueAtTime(el === 'fuego' ? 1400 : el === 'rayo' ? 4200 : el === 'agua' ? 1800 : 3200, t + 0.32);
    const ng = ctx.createGain(); env(ng, t, 0.06, 0.12, 0.28);
    n.connect(bp).connect(ng); out(ng, { wet: 0.4 });
  }
  function orbCast(el: 'fuego' | 'rayo' | 'agua' | 'viento') {
    if (!ok()) return; const t = ctx.currentTime;
    // punchy sub-bass release thump
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.type = 'sine'; sub.frequency.setValueAtTime(el === 'rayo' ? 180 : 135, t); sub.frequency.exponentialRampToValueAtTime(42, t + 0.24);
    env(sg, t, 0.004, 0.32, 0.24); sub.connect(sg); out(sg, { wet: 0.35 }); sub.start(t); sub.stop(t + 0.28);
    // element signature sweep
    const n = noiseSrc(t, 0.48), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    if (el === 'fuego') {
      f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(240, t + 0.45);
      env(ng, t, 0.01, 0.34, 0.42);
    } else if (el === 'rayo') {
      f.type = 'highpass'; f.frequency.setValueAtTime(1500, t);
      env(ng, t, 0.002, 0.36, 0.22);
    } else if (el === 'agua') {
      f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(360, t + 0.45);
      env(ng, t, 0.015, 0.3, 0.42);
    } else {
      f.type = 'bandpass'; f.Q.value = 4.2; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(680, t + 0.42);
      env(ng, t, 0.008, 0.28, 0.38);
    }
    n.connect(f).connect(ng); out(ng, { wet: 0.45 });
  }
  function orbHit(el: 'fuego' | 'rayo' | 'agua' | 'viento', pan = 0) {
    if (!ok()) return; const t = ctx.currentTime;
    if (el === 'rayo') { thunder(pan, false); return; }
    if (el === 'agua') { splash({ power: 1.3, pan }); }
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.type = 'sine'; sub.frequency.setValueAtTime(el === 'fuego' ? 110 : el === 'agua' ? 95 : 170, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.36);
    env(sg, t, 0.004, el === 'viento' ? 0.2 : 0.42, 0.36);
    sub.connect(sg); out(sg, { wet: 0.45, pan }); sub.start(t); sub.stop(t + 0.42);
    const n = noiseSrc(t, 0.55), f = ctx.createBiquadFilter(), ng = ctx.createGain();
    f.type = el === 'viento' ? 'bandpass' : 'lowpass';
    f.frequency.setValueAtTime(el === 'fuego' ? 1200 : el === 'agua' ? 1400 : 2200, t);
    f.frequency.exponentialRampToValueAtTime(el === 'viento' ? 600 : 180, t + 0.5);
    if (el === 'viento') f.Q.value = 3;
    env(ng, t, 0.005, el === 'fuego' ? 0.42 : 0.28, 0.5);
    n.connect(f).connect(ng); out(ng, { wet: 0.5, pan });
  }

  // ------------------------------------------------------------ rain
  // No constant background bed: the only ambience is rain, and its level follows the weather (setRain), so it is
  // silent while it is dry. The synth rain is a fallback, muted if the recorded rain loop loads.
  function startAmbience() {
    const t = ctx.currentTime;
    const rain = noiseSrc(t, 3600, 1), rh = ctx.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 1400;
    const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 7000;
    const rainBus = ctx.createGain(); rainBus.gain.value = rainLevel;
    const rg = ctx.createGain(); rg.gain.value = 0.02; rain.connect(rh).connect(rl).connect(rg).connect(rainBus); out(rainBus, { wet: 0.2 });
    amb = { rainBus, rainLevel };
  }
  // Swap the synth rain for the recorded loop once it has decoded (crossfade over ~1 s).
  function startSampleAmbience() {
    if (!amb) return;
    const s = slots.rain; if (!s || !s.buffers.length) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = s.buffers[(Math.random() * s.buffers.length) | 0]; src.loop = true;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(s.gain, t + 1.2);
    amb.rainBus.gain.setTargetAtTime(0, t, 0.3); // fade out the synth version
    src.connect(g); const o = out(g, { wet: s.wet });
    src.start(t, Math.random() * src.buffer!.duration);
    amb.rainSample = o; o.gain.value = amb.rainLevel;
  }
  /** how hard it rains, 0 (dry) .. 1 (downpour); world.ts eases it in and out */
  function setRain(level: number) {
    rainLevel = level; if (!amb) return; amb.rainLevel = level; const t = ctx.currentTime;
    if (amb.rainSample) amb.rainSample.gain.setTargetAtTime(level, t, 0.15);
    else amb.rainBus.gain.setTargetAtTime(level, t, 0.15);
  }
  // ------------------------------------------------------------ music
  let musicBus: GainNode | null = null, musicMode: MusicMode = 'none';
  const tracks: Partial<Record<MusicTrack, { g: GainNode; pause: number }>> = {};
  /** crossfade to a track ('none' fades the music out). Safe to call every frame: only a change does anything. */
  function setMusic(mode: MusicMode) {
    if (mode === musicMode) return;
    musicMode = mode;
    if (!ctx || !musicBus) return;   // remembered; init() starts it
    const t = ctx.currentTime;
    for (const k of Object.keys(tracks) as MusicTrack[]) {
      const tr = tracks[k]!, el = musicEls[k], g = tr.g.gain;
      const from = Math.max(g.value, 0.0001);
      g.cancelScheduledValues(t); g.setValueAtTime(from, t);
      if (k === mode) {
        clearTimeout(tr.pause);
        if (el.paused) {
          if (!RESUMES[k]) el.currentTime = 0;
          el.play().catch(e => console.warn(`[audio] no se pudo reproducir sounds/${MUSIC[k].file} (${e.message})`));
        }
        g.exponentialRampToValueAtTime(MUSIC[k].gain, t + MUSIC_FADE_IN);
      } else if (!el.paused) {
        g.exponentialRampToValueAtTime(0.0001, t + MUSIC_FADE_OUT);
        clearTimeout(tr.pause);
        tr.pause = window.setTimeout(() => { if (musicMode !== k) el.pause(); }, (MUSIC_FADE_OUT + 0.2) * 1000);
      }
    }
  }
  function setMuted(m: boolean) { muted = m; if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05); }

  return {
    init, swing, hit, taiko, waveStart, roar, howl, growl, foe, beastCry, spiderHiss, spiderWeb, spiderBite, scorpionChitter, scorpionSting, crystalShard, crystalShatter, death, hurt, dash, jump, land, splash, warn, chime, levelUp, templeBell, rings, coin, anvil, arrow, thunder, orbCharge, orbCast, orbHit, setRain, setMusic, setMuted,
    get muted() { return muted; },
    /** what the music is doing (for the dev console) */
    get music() { return { mode: musicMode, playing: (Object.keys(MUSIC) as MusicTrack[]).filter(k => !musicEls[k].paused), ctx: ctx?.state ?? 'sin iniciar' }; },
    // resolves to { slot: number of loaded files } once samples have decoded (after init)
    get ready() { return ready || Promise.resolve({}); },
  };
}

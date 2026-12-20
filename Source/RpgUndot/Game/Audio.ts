/**
 * Procedural music, ambience and sound effects (Web Audio; no audio files). Every tune is written here as a chord
 * progression + a seeded motif, played by a look-ahead sequencer with a small medieval band of synthesized instruments
 * (harp, lute, recorder, strings, choir, horn, frame drum, timpani). Ambience = noise loops (wind, rain, sea, fire) +
 * critters (birds and a cuckoo by day; crickets, owls and a distant wolf by night), cross-faded by the weather / clock.
 */
type Inst = 'harp' | 'lute' | 'recorder' | 'strings' | 'choir' | 'horn' | 'bass' | 'bell' | 'drum' | 'tamb' | 'timpani' | 'organ';

interface Track {
  bpm: number;
  bars: [number, 'maj' | 'min' | 'sus' | 'dim' | 'maj7' | 'min7' | 'five'][];
  scale: number[];
  tonic: number;
  lead: Inst;
  arp?: Inst;
  pad?: Inst;
  drums?: 'none' | 'folk' | 'march' | 'battle' | 'war';
  bassStyle?: 'root' | 'walk' | 'drive' | 'drone';
  seed: number;
  loop: boolean;
  density: number;
  /** 6/8 lilt (dotted feel) */
  lilt?: boolean;
}

const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10], HMIN = [0, 2, 3, 5, 7, 8, 11];
const CHORDS = { maj: [0, 4, 7], min: [0, 3, 7], sus: [0, 5, 7], dim: [0, 3, 6], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], five: [0, 7, 12] };

const TRACKS: Record<string, Track> = {
  title: { bpm: 66, tonic: 62, scale: DOR, bars: [[62, 'min'], [60, 'maj'], [58, 'maj'], [57, 'sus'], [62, 'min'], [65, 'maj'], [60, 'maj'], [57, 'maj']], lead: 'choir', arp: 'harp', pad: 'strings', drums: 'none', bassStyle: 'drone', seed: 5, loop: true, density: 0.4 },
  town: { bpm: 104, tonic: 67, scale: MIX, bars: [[67, 'maj'], [65, 'maj'], [67, 'maj'], [62, 'min'], [67, 'maj'], [65, 'maj'], [60, 'maj'], [62, 'maj']], lead: 'recorder', arp: 'lute', pad: 'strings', drums: 'folk', bassStyle: 'walk', seed: 12, loop: true, density: 0.62, lilt: true },
  field: { bpm: 112, tonic: 62, scale: MAJ, bars: [[62, 'maj'], [67, 'maj'], [59, 'min'], [57, 'maj'], [62, 'maj'], [55, 'maj'], [64, 'min'], [57, 'sus']], lead: 'horn', arp: 'harp', pad: 'strings', drums: 'march', bassStyle: 'drive', seed: 23, loop: true, density: 0.62 },
  forest: { bpm: 80, tonic: 64, scale: DOR, bars: [[64, 'min'], [62, 'maj'], [60, 'maj7'], [62, 'maj'], [64, 'min'], [57, 'min7'], [60, 'maj'], [59, 'sus']], lead: 'recorder', arp: 'harp', pad: 'strings', drums: 'none', bassStyle: 'root', seed: 37, loop: true, density: 0.45, lilt: true },
  mountain: { bpm: 76, tonic: 57, scale: MIN, bars: [[57, 'min'], [53, 'maj'], [55, 'maj'], [52, 'min'], [57, 'min'], [60, 'maj'], [55, 'maj'], [52, 'sus']], lead: 'horn', arp: 'harp', pad: 'choir', drums: 'none', bassStyle: 'drone', seed: 41, loop: true, density: 0.4 },
  keep: { bpm: 70, tonic: 62, scale: HMIN, bars: [[62, 'min'], [58, 'maj'], [55, 'min'], [57, 'maj'], [62, 'min'], [60, 'dim'], [58, 'maj'], [57, 'maj']], lead: 'organ', arp: 'harp', pad: 'choir', drums: 'none', bassStyle: 'drone', seed: 53, loop: true, density: 0.38 },
  campfire: { bpm: 72, tonic: 64, scale: MAJ, bars: [[64, 'maj'], [61, 'min'], [57, 'maj'], [59, 'maj'], [64, 'maj'], [56, 'min'], [57, 'maj'], [59, 'sus']], lead: 'recorder', arp: 'lute', pad: 'strings', drums: 'none', bassStyle: 'root', seed: 61, loop: true, density: 0.42, lilt: true },
  sorrow: { bpm: 60, tonic: 57, scale: MIN, bars: [[57, 'min'], [53, 'maj7'], [50, 'min'], [52, 'sus'], [57, 'min'], [55, 'maj'], [53, 'maj'], [52, 'maj']], lead: 'strings', arp: 'harp', pad: 'choir', drums: 'none', bassStyle: 'root', seed: 67, loop: true, density: 0.36 },
  shrine: { bpm: 58, tonic: 69, scale: MAJ, bars: [[69, 'maj'], [64, 'sus'], [66, 'min'], [62, 'maj']], lead: 'bell', arp: 'harp', pad: 'choir', drums: 'none', bassStyle: 'drone', seed: 71, loop: false, density: 0.5 },
  battle: { bpm: 148, tonic: 62, scale: HMIN, bars: [[62, 'min'], [62, 'min'], [58, 'maj'], [57, 'maj'], [62, 'min'], [60, 'maj'], [58, 'maj'], [57, 'five']], lead: 'strings', arp: 'lute', pad: 'horn', drums: 'battle', bassStyle: 'drive', seed: 83, loop: true, density: 0.78 },
  boss: { bpm: 138, tonic: 57, scale: HMIN, bars: [[57, 'min'], [53, 'maj'], [50, 'min'], [52, 'maj'], [57, 'min'], [55, 'five'], [53, 'maj'], [52, 'five']], lead: 'horn', arp: 'strings', pad: 'choir', drums: 'war', bassStyle: 'drive', seed: 97, loop: true, density: 0.8 },
  final: { bpm: 132, tonic: 62, scale: HMIN, bars: [[62, 'min'], [63, 'maj'], [62, 'min'], [61, 'dim'], [58, 'maj'], [60, 'min'], [57, 'maj'], [57, 'five']], lead: 'organ', arp: 'strings', pad: 'choir', drums: 'war', bassStyle: 'drive', seed: 101, loop: true, density: 0.85 },
  victory: { bpm: 120, tonic: 67, scale: MAJ, bars: [[67, 'maj'], [72, 'maj'], [74, 'maj'], [67, 'maj']], lead: 'horn', arp: 'harp', pad: 'strings', drums: 'march', bassStyle: 'root', seed: 109, loop: false, density: 0.9 },
  ending: { bpm: 84, tonic: 65, scale: MAJ, bars: [[65, 'maj'], [60, 'maj'], [62, 'min'], [58, 'maj'], [65, 'maj'], [69, 'min'], [58, 'maj'], [60, 'sus'], [65, 'maj'], [60, 'maj'], [62, 'min'], [58, 'maj'], [55, 'min7'], [58, 'maj'], [60, 'sus'], [65, 'maj']], lead: 'recorder', arp: 'harp', pad: 'choir', drums: 'folk', bassStyle: 'walk', seed: 113, loop: true, density: 0.6, lilt: true },
  gameover: { bpm: 56, tonic: 57, scale: MIN, bars: [[57, 'min'], [53, 'maj'], [52, 'sus'], [57, 'min']], lead: 'strings', pad: 'choir', drums: 'none', bassStyle: 'drone', seed: 127, loop: false, density: 0.4 },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rng = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
};
interface Note {
  t: number;
  inst: Inst;
  midi: number;
  dur: number;
  vel: number;
}

function compose(tr: Track): { notes: Note[]; beats: number } {
  const R = rng(tr.seed);
  const notes: Note[] = [];
  let prev = tr.tonic + 12;
  // a 2-bar motif repeated with variations: loops you can hum
  const motif: [number, number][] = [];
  for (let t = 0; t < 8; ) {
    const d = tr.lilt ? (R() < 0.5 ? 1.5 : 0.5) : R() < 0.55 ? 1 : R() < 0.5 ? 0.5 : 2;
    motif.push([t, Math.min(d, 8 - t)]);
    t += d;
  }
  tr.bars.forEach(([root, kind], b) => {
    const chord = CHORDS[kind].map((i) => root + i);
    const t0 = b * 4;
    if (tr.pad) for (const n of chord.slice(0, 3)) notes.push({ t: t0, inst: tr.pad, midi: n - 12, dur: 4, vel: tr.pad === 'choir' ? 0.13 : 0.16 });
    const br = root - 24 + (root - 24 < 33 ? 12 : 0);
    if (tr.bassStyle === 'drive') for (let k = 0; k < 8; k++) notes.push({ t: t0 + k * 0.5, inst: 'bass', midi: br + (k === 6 ? 7 : 0), dur: 0.45, vel: 0.42 });
    else if (tr.bassStyle === 'walk') for (let k = 0; k < 4; k++) notes.push({ t: t0 + k, inst: 'bass', midi: br + [0, 7, 12, 7][k], dur: 0.9, vel: 0.38 });
    else if (tr.bassStyle === 'drone') notes.push({ t: t0, inst: 'bass', midi: tr.tonic - 24, dur: 4, vel: 0.36 });
    else notes.push({ t: t0, inst: 'bass', midi: br, dur: 3.8, vel: 0.4 });
    if (tr.arp) {
      const step = tr.bpm > 125 ? 0.5 : tr.lilt ? 0.5 : 0.5;
      for (let k = 0; k < 4 / step; k++) {
        const n = chord[[0, 1, 2, 1, 0, 2, 1, 2][k % 8] % chord.length] + 12;
        notes.push({ t: t0 + k * step + (tr.lilt && k % 2 ? 0.08 : 0), inst: tr.arp, midi: n, dur: step * 1.6, vel: 0.13 + (k % 4 === 0 ? 0.05 : 0) });
      }
    }
    const half = b % 2;
    for (const [mt, md] of motif) {
      if (mt < half * 4 || mt >= half * 4 + 4) continue;
      if (R() > tr.density + 0.2) continue;
      let cand: number;
      if (Number.isInteger(mt)) {
        const tones = chord.flatMap((n) => [n + 12, n + 24]).filter((n) => n >= tr.tonic && n <= tr.tonic + 19);
        cand = tones.reduce((a, n) => (Math.abs(n - prev) < Math.abs(a - prev) ? n : a), tones[0] ?? prev);
        if (R() < 0.3) cand = tones[Math.floor(R() * tones.length)] ?? cand;
      } else {
        cand = prev + (Math.floor(R() * 3) - 1) * 2;
        for (let k = 0; k < 3 && !tr.scale.includes((cand - tr.tonic + 120) % 12); k++) cand++;
      }
      prev = cand;
      notes.push({ t: t0 + mt - half * 4, inst: tr.lead, midi: cand, dur: md * 0.95, vel: tr.lead === 'choir' || tr.lead === 'organ' ? 0.2 : 0.27 });
    }
    const d = tr.drums;
    if (d === 'folk') for (let k = 0; k < 4; k++) {
      notes.push({ t: t0 + k, inst: 'drum', midi: 0, dur: 0.2, vel: k % 2 ? 0.12 : 0.24 });
      notes.push({ t: t0 + k + 0.5, inst: 'tamb', midi: 0, dur: 0.1, vel: 0.06 });
    }
    if (d === 'march') for (let k = 0; k < 8; k++) notes.push({ t: t0 + k * 0.5, inst: k % 4 === 0 ? 'timpani' : k % 2 ? 'tamb' : 'drum', midi: tr.tonic - 26, dur: 0.2, vel: k % 4 === 0 ? 0.3 : 0.1 });
    if (d === 'battle' || d === 'war')
      for (let k = 0; k < 8; k++) {
        notes.push({ t: t0 + k * 0.5, inst: 'tamb', midi: 0, dur: 0.05, vel: 0.06 });
        if (k % 2 === 0) notes.push({ t: t0 + k * 0.5, inst: k % 4 === 2 ? 'drum' : 'timpani', midi: tr.tonic - 26, dur: 0.25, vel: d === 'war' ? 0.4 : 0.3 });
        if (k === 7) notes.push({ t: t0 + 3.75, inst: 'drum', midi: 0, dur: 0.1, vel: 0.2 });
      }
  });
  return { notes, beats: tr.bars.length * 4 };
}

export type SfxName =
  | 'cursor' | 'confirm' | 'cancel' | 'buzz' | 'hit' | 'crit' | 'break' | 'heal' | 'magic' | 'fire' | 'ice' | 'storm' | 'holy' | 'shadow'
  | 'chest' | 'levelup' | 'save' | 'coin' | 'miss' | 'encounter' | 'step' | 'perfect' | 'block' | 'ko' | 'door' | 'quest' | 'shrine'
  | 'growl' | 'roar' | 'wail' | 'bell' | 'thunder' | 'shatter' | 'chime' | 'meow' | 'anvil' | 'page' | 'swing' | 'arrow' | 'charge' | 'gather' | 'dual';

export class Sfx {
  static ctx: AudioContext | null = null;
  private static master: GainNode | null = null;
  private static musicBus: GainNode | null = null;
  private static sfxBus: GainNode | null = null;
  private static ambBus: GainNode | null = null;
  private static noise: AudioBuffer | null = null;
  private static current = '';
  private static song: { notes: Note[]; beats: number; bpm: number; loop: boolean } | null = null;
  private static songStart = 0;
  private static nextIndex = 0;
  private static loopIndex = 0;
  static vol = { music: 0.55, sfx: 0.75, amb: 0.7 };
  private static songGain: GainNode | null = null;
  private static reverb: ConvolverNode | null = null;

  static unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!Sfx.ctx) {
      const ctx = new AudioContext();
      Sfx.ctx = ctx;
      Sfx.master = ctx.createGain();
      Sfx.master.gain.value = 0.85;
      const comp = ctx.createDynamicsCompressor();
      Sfx.master.connect(comp).connect(ctx.destination);
      Sfx.musicBus = ctx.createGain();
      Sfx.sfxBus = ctx.createGain();
      Sfx.ambBus = ctx.createGain();
      Sfx.musicBus.gain.value = Sfx.vol.music;
      Sfx.sfxBus.gain.value = Sfx.vol.sfx;
      Sfx.ambBus.gain.value = Sfx.vol.amb;
      // a stone hall: a generated impulse response (decaying noise)
      const len = Math.floor(ctx.sampleRate * 2.6);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
      }
      Sfx.reverb = ctx.createConvolver();
      Sfx.reverb.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.32;
      Sfx.musicBus.connect(Sfx.master);
      Sfx.musicBus.connect(Sfx.reverb);
      Sfx.reverb.connect(wet).connect(Sfx.master);
      Sfx.sfxBus.connect(Sfx.master);
      const sw = ctx.createGain();
      sw.gain.value = 0.12;
      Sfx.sfxBus.connect(sw).connect(Sfx.reverb);
      Sfx.ambBus.connect(Sfx.master);
      const nl = ctx.sampleRate * 2;
      Sfx.noise = ctx.createBuffer(1, nl, ctx.sampleRate);
      const d = Sfx.noise.getChannelData(0);
      for (let i = 0; i < nl; i++) d[i] = Math.random() * 2 - 1;
      if (Sfx.current) {
        const c = Sfx.current;
        Sfx.current = '';
        Sfx.music(c);
      }
    }
    if (Sfx.ctx.state === 'suspended') void Sfx.ctx.resume();
  }

  static setVolumes(music: number, sfx: number, amb: number): void {
    Sfx.vol = { music, sfx, amb };
    if (Sfx.musicBus) Sfx.musicBus.gain.value = music;
    if (Sfx.sfxBus) Sfx.sfxBus.gain.value = sfx;
    if (Sfx.ambBus) Sfx.ambBus.gain.value = amb;
  }
  static get musicName(): string {
    return Sfx.current;
  }

  /** Switches the music with a cross-fade; '' or 'none' = silence. */
  static music(name: string): void {
    if (name === 'none') name = '';
    if (name === Sfx.current) return;
    Sfx.current = name;
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.musicBus) return;
    if (Sfx.songGain) {
      const g = Sfx.songGain;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      setTimeout(() => g.disconnect(), 3000);
    }
    Sfx.songGain = null;
    Sfx.song = null;
    const tr = TRACKS[name];
    if (!tr) return;
    const { notes, beats } = compose(tr);
    notes.sort((a, b) => a.t - b.t);
    Sfx.song = { notes, beats, bpm: tr.bpm, loop: tr.loop };
    Sfx.songGain = ctx.createGain();
    Sfx.songGain.gain.value = 0;
    Sfx.songGain.gain.setTargetAtTime(1, ctx.currentTime + 0.1, 0.5);
    Sfx.songGain.connect(Sfx.musicBus);
    Sfx.songStart = ctx.currentTime + 0.2;
    Sfx.nextIndex = 0;
    Sfx.loopIndex = 0;
  }

  /** Schedules the next notes (call every frame). */
  static update(): void {
    const ctx = Sfx.ctx, song = Sfx.song;
    if (!ctx || !song || !Sfx.songGain || ctx.state !== 'running') return;
    const spb = 60 / song.bpm;
    const horizon = ctx.currentTime + 0.4;
    for (let guard = 0; guard < 256; guard++) {
      if (Sfx.nextIndex >= song.notes.length) {
        if (!song.loop) return;
        Sfx.nextIndex = 0;
        Sfx.loopIndex++;
      }
      const n = song.notes[Sfx.nextIndex];
      const at = Sfx.songStart + (Sfx.loopIndex * song.beats + n.t) * spb;
      if (at > horizon) return;
      if (at >= ctx.currentTime - 0.05) Sfx.voice(n.inst, n.midi, at, n.dur * spb, n.vel, Sfx.songGain);
      Sfx.nextIndex++;
    }
  }

  private static voice(inst: Inst, midi: number, at: number, dur: number, vel: number, out: AudioNode): void {
    const ctx = Sfx.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    const f = mtof(midi);
    const env = (a: number, d: number, s: number, r: number) => {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vel, at + a);
      g.gain.setTargetAtTime(vel * s, at + a, d);
      g.gain.setTargetAtTime(0, at + Math.max(dur, a), r);
    };
    const osc = (type: OscillatorType, freq: number, detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      o.detune.value = detune;
      o.start(at);
      o.stop(at + dur + 2.5);
      return o;
    };
    const filter = (type: BiquadFilterType, freq: number, q = 1) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = freq;
      b.Q.value = q;
      return b;
    };
    const noiseSrc = () => {
      const s = ctx.createBufferSource();
      s.buffer = Sfx.noise;
      s.start(at);
      s.stop(at + dur + 0.5);
      return s;
    };
    setTimeout(() => g.disconnect(), (at - ctx.currentTime + dur + 3) * 1000);
    switch (inst) {
      case 'harp': {
        const o = osc('triangle', f), o2 = osc('sine', f * 2);
        const lp = filter('lowpass', 4200);
        const g2 = ctx.createGain();
        g2.gain.value = 0.25;
        o.connect(lp).connect(g);
        o2.connect(g2).connect(g);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vel, at + 0.004);
        g.gain.setTargetAtTime(0, at + 0.004, 0.55);
        break;
      }
      case 'lute': {
        const o = osc('sawtooth', f), lp = filter('lowpass', 2400, 2);
        lp.frequency.setValueAtTime(3200, at);
        lp.frequency.exponentialRampToValueAtTime(500, at + 0.25);
        o.connect(lp).connect(g);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vel * 0.7, at + 0.003);
        g.gain.setTargetAtTime(0, at + 0.003, 0.22);
        break;
      }
      case 'recorder': {
        const o = osc('sine', f), o2 = osc('triangle', f * 2);
        const vib = ctx.createOscillator(), vg = ctx.createGain();
        vib.frequency.value = 5.4;
        vg.gain.value = f * 0.005;
        vib.connect(vg).connect(o.frequency);
        vib.start(at + 0.18);
        vib.stop(at + dur + 1);
        const breath = noiseSrc(), bf = filter('bandpass', f * 2, 6), bg = ctx.createGain();
        bg.gain.value = 0.05;
        breath.connect(bf).connect(bg).connect(g);
        const g2 = ctx.createGain();
        g2.gain.value = 0.12;
        o.connect(g);
        o2.connect(g2).connect(g);
        env(0.04, 0.2, 0.8, 0.1);
        break;
      }
      case 'strings': {
        const lp = filter('lowpass', 1800);
        for (const d of [-9, 0, 9]) osc('sawtooth', f, d).connect(lp);
        const vib = ctx.createOscillator(), vg = ctx.createGain();
        vib.frequency.value = 5.8;
        vg.gain.value = 3;
        vib.connect(vg);
        vib.start(at);
        vib.stop(at + dur + 1);
        lp.connect(g);
        vel *= 0.5;
        env(0.18, 0.5, 0.85, 0.35);
        break;
      }
      case 'choir': {
        // "aah": a buzzy source through two vowel formants
        const src = ctx.createGain();
        for (const d of [-6, 6]) osc('sawtooth', f, d).connect(src);
        const f1 = filter('bandpass', 750, 6), f2 = filter('bandpass', 1150, 7);
        const mix = ctx.createGain();
        mix.gain.value = 1.6;
        src.connect(f1).connect(mix);
        src.connect(f2).connect(mix);
        mix.connect(g);
        env(0.4, 0.8, 0.9, 0.6);
        break;
      }
      case 'organ': {
        for (const [m, a] of [[1, 0.5], [2, 0.3], [3, 0.12], [4, 0.1]] as const) {
          const gg = ctx.createGain();
          gg.gain.value = a;
          osc('sine', f * m).connect(gg).connect(g);
        }
        env(0.06, 0.4, 0.9, 0.2);
        break;
      }
      case 'horn': {
        const lp = filter('lowpass', 900);
        lp.frequency.setValueAtTime(500, at);
        lp.frequency.linearRampToValueAtTime(1800, at + 0.12);
        lp.frequency.setTargetAtTime(1100, at + 0.15, 0.3);
        osc('sawtooth', f, -4).connect(lp);
        osc('triangle', f, 4).connect(lp);
        lp.connect(g);
        vel *= 0.55;
        env(0.06, 0.3, 0.7, 0.12);
        break;
      }
      case 'bass': {
        osc('triangle', f).connect(g);
        osc('sine', f / 2).connect(g);
        env(0.02, 0.3, 0.6, 0.1);
        break;
      }
      case 'bell': {
        for (const [m, a, d] of [[1, 1, 0.9], [2.76, 0.3, 0.4], [5.4, 0.12, 0.2]] as const) {
          const gg = ctx.createGain();
          gg.gain.setValueAtTime(0, at);
          gg.gain.linearRampToValueAtTime(vel * a, at + 0.004);
          gg.gain.setTargetAtTime(0, at + 0.004, d);
          osc('sine', f * m).connect(gg).connect(out);
        }
        break;
      }
      case 'drum': {
        const o = osc('sine', 160);
        o.frequency.setValueAtTime(170, at);
        o.frequency.exponentialRampToValueAtTime(70, at + 0.12);
        o.connect(g);
        const n = noiseSrc(), nf = filter('bandpass', 700, 1), ng = ctx.createGain();
        ng.gain.value = 0.25;
        n.connect(nf).connect(ng).connect(g);
        g.gain.setValueAtTime(vel, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
        break;
      }
      case 'timpani': {
        const o = osc('sine', mtof(midi));
        o.frequency.setValueAtTime(mtof(midi) * 1.5, at);
        o.frequency.exponentialRampToValueAtTime(mtof(midi), at + 0.05);
        o.connect(g);
        g.gain.setValueAtTime(vel * 1.4, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.7);
        break;
      }
      case 'tamb': {
        const n = noiseSrc(), hp = filter('highpass', 7500);
        n.connect(hp).connect(g);
        g.gain.setValueAtTime(vel, at);
        g.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- ambience
  private static amb: { rain: GainNode; wind: GainNode; windF: BiquadFilterNode; sea: GainNode; fire: GainNode } | null = null;
  private static nextCritter = 0;

  /** Cross-fades the loops to the given levels (0-1) and plays critters for the time of day. */
  static ambience(a: { rain: number; wind: number; sea: number; fire: number; night: number; birds: number; quiet?: boolean }): void {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.noise || !Sfx.ambBus || ctx.state !== 'running') return;
    if (!Sfx.amb) {
      const loop = (type: BiquadFilterType, freq: number, q: number, rate = 0.5) => {
        const s = ctx.createBufferSource();
        s.buffer = Sfx.noise;
        s.loop = true;
        s.playbackRate.value = rate;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = 0;
        s.connect(f).connect(g).connect(Sfx.ambBus!);
        s.start();
        return { g, f };
      };
      const r = loop('highpass', 1100, 0.4, 0.6);
      const w = loop('bandpass', 380, 0.8);
      const sea = loop('lowpass', 500, 0.5, 0.35);
      const fire = loop('bandpass', 1600, 3, 0.9);
      Sfx.amb = { rain: r.g, wind: w.g, windF: w.f, sea: sea.g, fire: fire.g };
    }
    const t = ctx.currentTime;
    const k = a.quiet ? 0.3 : 1;
    Sfx.amb.rain.gain.setTargetAtTime(0.3 * a.rain * k, t, 0.8);
    Sfx.amb.wind.gain.setTargetAtTime((0.04 + 0.22 * a.wind) * a.wind * k, t, 1.2);
    Sfx.amb.windF.frequency.setTargetAtTime(300 + 260 * Math.sin(t * 0.37) + 200 * a.wind, t, 0.5);
    // waves: slow swells
    Sfx.amb.sea.gain.setTargetAtTime(a.sea * k * (0.1 + 0.08 * Math.sin(t * 0.55) + 0.05 * Math.sin(t * 0.21)), t, 0.6);
    Sfx.amb.fire.gain.setTargetAtTime(a.fire * k * (0.03 + 0.03 * Math.random()), t, 0.05);
    if (a.quiet || a.rain > 0.3 || t < Sfx.nextCritter) return;
    const night = a.night > 0.5;
    Sfx.nextCritter = t + (night ? 0.8 + Math.random() * 1.5 : 2 + Math.random() * 4.5) / Math.max(0.3, night ? 1 : a.birds);
    const g = ctx.createGain();
    g.connect(Sfx.ambBus);
    setTimeout(() => g.disconnect(), 3000);
    const tone = (type: OscillatorType, f0: number, f1: number, at: number, d: number, v: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + d);
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(v, at + Math.min(0.02, d / 3));
      e.gain.linearRampToValueAtTime(0, at + d);
      o.connect(e).connect(g);
      o.start(at);
      o.stop(at + d + 0.02);
    };
    if (night) {
      const r = Math.random();
      if (r < 0.1) for (const [d, f] of [[0, 410], [0.42, 380]] as const) tone('sine', f, f * 0.92, t + d, 0.34, 0.05);
      else if (r < 0.13) tone('sine', 330, 520, t, 1.6, 0.025); // a wolf, far away
      else for (let i = 0, n = 3 + Math.floor(Math.random() * 3), f = 4200 + Math.random() * 600; i < n; i++) tone('triangle', f, f, t + i * 0.07, 0.045, 0.016);
    } else if (Math.random() < 0.08) {
      tone('sine', 700, 680, t, 0.25, 0.04);
      tone('sine', 560, 540, t + 0.32, 0.35, 0.04); // cuckoo
    } else {
      const base = 2400 + Math.random() * 1400;
      for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
        const up = Math.random() < 0.5;
        tone('sine', base * (up ? 0.8 : 1.2), base * (up ? 1.25 : 0.85), t + i * (0.09 + Math.random() * 0.05), 0.08, 0.03);
      }
    }
  }

  /** Thunder: a crack then a long low rumble (`distance` 0 = overhead, 1 = far). */
  static thunder(distance = 0.5): void {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.noise || !Sfx.ambBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.15 + distance * 1.4;
    const s = ctx.createBufferSource();
    s.buffer = Sfx.noise;
    s.playbackRate.value = 0.25;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800 - distance * 1200, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + 2.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.9 - distance * 0.45, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 3.8);
    s.connect(lp).connect(g).connect(Sfx.ambBus);
    s.start(t);
    s.stop(t + 4);
  }

  static play(name: SfxName | string): void {
    const ctx = Sfx.ctx;
    if (!ctx || !Sfx.sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01, out = Sfx.sfxBus;
    const v = (inst: Inst, midi: number, dt: number, dur: number, vel: number) => Sfx.voice(inst, midi, t + dt, dur, vel, out);
    const noise = (dur: number, freq: number, vel: number, type: BiquadFilterType = 'bandpass', sweepTo = 0, dt = 0, rate = 1) => {
      const s = ctx.createBufferSource();
      s.buffer = Sfx.noise;
      s.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t + dt);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dt + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + dur);
      s.connect(f).connect(g).connect(out);
      s.start(t + dt);
      s.stop(t + dt + dur + 0.05);
    };
    switch (name) {
      case 'cursor': v('harp', 86, 0, 0.05, 0.18); break;
      case 'confirm': v('harp', 84, 0, 0.08, 0.25); v('harp', 91, 0.05, 0.1, 0.25); break;
      case 'cancel': v('harp', 79, 0, 0.08, 0.22); v('harp', 72, 0.05, 0.1, 0.22); break;
      case 'page': noise(0.12, 3000, 0.12, 'highpass', 6000); break;
      case 'buzz': v('horn', 40, 0, 0.15, 0.4); break;
      case 'swing': noise(0.16, 600, 0.35, 'bandpass', 2600); break;
      case 'arrow': noise(0.22, 2500, 0.25, 'bandpass', 900); v('harp', 96, 0, 0.05, 0.08); break;
      case 'hit': noise(0.12, 900, 0.7, 'bandpass', 250); v('drum', 0, 0, 0.1, 0.5); break;
      case 'crit': noise(0.22, 1600, 0.8, 'bandpass', 200); v('timpani', 40, 0, 0.3, 0.6); v('horn', 52, 0, 0.12, 0.4); break;
      case 'perfect': v('bell', 96, 0, 0.2, 0.25); v('bell', 103, 0.03, 0.25, 0.2); break;
      case 'block': noise(0.1, 2500, 0.5, 'bandpass', 900); v('bell', 72, 0, 0.12, 0.25); break;
      case 'break': for (let k = 0; k < 4; k++) v('bell', 84 + k * 5, k * 0.04, 0.2, 0.3); noise(0.4, 3000, 0.6, 'highpass'); v('timpani', 38, 0, 0.3, 0.7); break;
      case 'shatter': for (let k = 0; k < 9; k++) v('bell', 90 + Math.floor(Math.random() * 14), k * 0.03, 0.3, 0.22); noise(0.8, 5000, 0.6, 'highpass', 1500); break;
      case 'heal': for (let k = 0; k < 5; k++) v('harp', 79 + [0, 4, 7, 12, 16][k], k * 0.06, 0.4, 0.22); break;
      case 'magic': noise(0.5, 300, 0.35, 'bandpass', 4000); v('bell', 76, 0.1, 0.3, 0.18); break;
      case 'fire': noise(0.6, 2000, 0.6, 'lowpass', 180); v('bass', 40, 0, 0.3, 0.4); break;
      case 'ice': for (let k = 0; k < 6; k++) v('bell', 96 - k * 2, k * 0.03, 0.2, 0.18); noise(0.3, 7000, 0.2, 'highpass'); break;
      case 'storm': noise(0.06, 4000, 0.8, 'highpass'); noise(0.9, 900, 0.5, 'lowpass', 90, 0.05, 0.4); break;
      case 'holy': for (let k = 0; k < 4; k++) v('bell', 88 + [0, 7, 12, 19][k], k * 0.05, 0.4, 0.22); v('choir', 76, 0, 0.6, 0.25); break;
      case 'shadow': noise(0.7, 200, 0.45, 'lowpass', 60); v('organ', 38, 0, 0.5, 0.3); break;
      case 'charge': noise(0.9, 200, 0.4, 'bandpass', 2400); v('strings', 50, 0, 0.9, 0.3); break;
      case 'dual': for (let k = 0; k < 5; k++) v('horn', 62 + [0, 4, 7, 12, 16][k], k * 0.06, 0.2, 0.3); noise(0.6, 400, 0.4, 'bandpass', 5000); break;
      case 'chest': for (let k = 0; k < 4; k++) v('harp', 79 + [0, 4, 7, 12][k], k * 0.09, 0.4, 0.3); break;
      case 'gather': v('harp', 88, 0, 0.1, 0.2); v('harp', 93, 0.06, 0.12, 0.2); break;
      case 'levelup': for (let k = 0; k < 6; k++) v('horn', 67 + [0, 4, 7, 12, 7, 12][k], k * 0.1, 0.14, 0.32); break;
      case 'quest': for (let k = 0; k < 3; k++) v('horn', 72 + [0, 5, 12][k], k * 0.12, 0.25, 0.3); break;
      case 'save': for (let k = 0; k < 3; k++) v('bell', 84 + [0, 7, 12][k], k * 0.12, 0.6, 0.28); break;
      case 'shrine': for (let k = 0; k < 6; k++) v('bell', 81 + [0, 4, 7, 12, 16, 19][k], k * 0.11, 0.9, 0.25); v('choir', 69, 0, 2, 0.3); noise(1.2, 400, 0.4, 'bandpass', 3000); break;
      case 'coin': v('bell', 95, 0, 0.1, 0.25); v('bell', 100, 0.07, 0.2, 0.25); break;
      case 'miss': noise(0.2, 2000, 0.3, 'highpass', 500); break;
      case 'encounter': for (let k = 0; k < 6; k++) v('strings', 57 + [0, 3, 7, 12, 15, 19][k], k * 0.05, 0.14, 0.4); v('timpani', 38, 0, 0.4, 0.6); break;
      case 'step': noise(0.05, 500, 0.06, 'lowpass'); break;
      case 'ko': v('horn', 45, 0, 0.3, 0.35); v('horn', 40, 0.15, 0.4, 0.35); break;
      case 'door': noise(0.4, 200, 0.6, 'lowpass', 60); v('bass', 36, 0, 0.4, 0.5); break;
      case 'growl': noise(1.0, 140, 0.6, 'lowpass', 70, 0, 0.3); break;
      case 'roar': noise(1.4, 400, 0.9, 'bandpass', 90, 0, 0.35); v('timpani', 33, 0, 0.6, 0.8); break;
      case 'wail': v('choir', 64, 0, 1.4, 0.3); v('choir', 63, 0.4, 1.4, 0.25); noise(1.6, 900, 0.2, 'bandpass', 300); break;
      case 'bell': for (let k = 0; k < 3; k++) v('bell', 60 + [0, 7, 12][k], k * 0.02, 2.5, 0.45); break;
      case 'thunder': Sfx.thunder(0.2); break;
      case 'chime': for (let k = 0; k < 8; k++) v('bell', 84 + [0, 2, 4, 7, 9, 12, 14, 16][k], k * 0.08, 0.8, 0.18); break;
      case 'meow': {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(600, t);
        o.frequency.linearRampToValueAtTime(900, t + 0.15);
        o.frequency.linearRampToValueAtTime(500, t + 0.45);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1200;
        bp.Q.value = 3;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.25, t + 0.05);
        g.gain.linearRampToValueAtTime(0, t + 0.5);
        o.connect(bp).connect(g).connect(out);
        o.start(t);
        o.stop(t + 0.55);
        break;
      }
      case 'anvil': for (let k = 0; k < 3; k++) { v('bell', 88, k * 0.35, 0.3, 0.35); noise(0.08, 3000, 0.4, 'highpass', 0, k * 0.35); } break;
    }
  }
}

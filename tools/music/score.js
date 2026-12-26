// The score: a choir, organ, strings, brass and drums in D minor, written here as notes and rendered by build.js into assets/music.
// It is one 16-bar piece in three layers that always play together, so the game can bring them in and out without missing a beat.

export const BPM = 138, BARS = 16;
const BEAT = 60 / BPM, BAR = BEAT * 4, TAIL = 4.5, RATE = 44100;
export const LENGTH = BAR * BARS;

// one row a bar: bass, tenor, alto, soprano, as MIDI notes. A pair is two half notes.
const SCORE = [
  [38, 57, 65, 69], [38, 57, 65, [69, 70]], [43, 58, 62, 70], [45, 57, 64, 69], [46, 58, 65, 74], [43, 58, 67, 74], [40, 58, 67, [74, 76]], [45, 57, 64, 73],
  [38, 57, 65, [74, 77]], [46, 58, 65, [77, 74]], [41, 57, 65, [72, 77]], [48, 55, 64, [76, 72]], [43, 58, 62, [74, 79]], [45, 57, 65, [77, 74]], [45, 57, 62, [76, 74]], [45, 57, 61, [73, 76]],
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12), at = (bar, beat = 0) => bar * BAR + beat * BEAT, pair = (n) => (Array.isArray(n) ? n : [n, n]);

/** Mouth shapes for each part: [Hz, width in Hz, dB] for the first formants. */
const MOUTH = {
  S: { a: [[800, 80, 0], [1150, 90, -5], [2900, 120, -20], [3900, 130, -24]], o: [[450, 70, 0], [800, 80, -9], [2830, 100, -22], [3800, 130, -26]], e: [[400, 70, 0], [2000, 110, -16], [2800, 120, -17], [3600, 150, -30]] },
  A: { a: [[800, 80, 0], [1150, 90, -4], [2800, 120, -18], [3500, 130, -26]], o: [[450, 70, 0], [800, 80, -9], [2830, 100, -18], [3500, 130, -28]], e: [[400, 60, 0], [1600, 90, -16], [2700, 120, -22], [3300, 150, -30]] },
  T: { a: [[650, 80, 0], [1080, 90, -6], [2650, 120, -9], [2900, 130, -10]], o: [[400, 60, 0], [800, 80, -9], [2600, 100, -14], [2800, 120, -14]], e: [[400, 70, 0], [1700, 90, -13], [2600, 100, -13], [3200, 120, -16]] },
  B: { a: [[600, 70, 0], [1040, 80, -7], [2250, 110, -10], [2450, 120, -11]], o: [[400, 50, 0], [750, 80, -10], [2400, 100, -19], [2600, 120, -20]], e: [[400, 50, 0], [1620, 90, -12], [2400, 100, -12], [2800, 120, -15]] },
};

/** One layer being written: a stereo sheet with a cathedral around it. */
export class Sheet {
  constructor(seed, wet) {
    this.ac = new OfflineAudioContext(2, Math.ceil((LENGTH + TAIL) * RATE), RATE); let s = seed; this.r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    this.out = this.ac.createGain(); this.out.connect(this.ac.destination);
    const n = Math.floor(3.8 * RATE), ir = this.ac.createBuffer(2, n, RATE);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / RATE; y += (this.r() * 2 - 1 - y) * (0.5 * Math.exp(-t * 0.9) + 0.06); d[i] = y * Math.exp(-t * 1.75) * Math.min(1, t / 0.03); } }
    this.room = this.ac.createConvolver(); this.room.buffer = ir; this.room.connect(this.gain(wet));
    const m = 2 * RATE, b = this.noise = this.ac.createBuffer(1, m, RATE), d = b.getChannelData(0); for (let i = 0; i < m; i++) d[i] = this.r() * 2 - 1;
  }

  gain(g, to = this.out) { const n = this.ac.createGain(); n.gain.value = g; n.connect(to); return n; }
  filter(type, f, q, to) { const n = this.ac.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; }
  /** A place on the stage, heard both directly and through the hall. */
  seat(level, pan) { const p = this.ac.createStereoPanner(); p.pan.value = pan; p.connect(this.out); p.connect(this.room); return this.gain(level, p); }

  /** Attack, hold and release on a fresh gain. */
  swell(to, t, dur, peak, attack, release, sag = 0.8) {
    const g = this.ac.createGain(), p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + attack); p.linearRampToValueAtTime(peak * sag, Math.max(t + attack, t + dur)); p.linearRampToValueAtTime(0, Math.max(t + attack, t + dur) + release); g.connect(to); return g;
  }
  osc(type, f, t, end, to, cents = 0) { const o = this.ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(t); o.stop(end); return o; }
  hiss(t, dur, to) { const s = this.ac.createBufferSource(); s.buffer = this.noise; s.loop = true; s.connect(to); s.start(t, this.r() * 1.9); s.stop(t + dur); }

  /** A section of the choir: every singer has their own pitch, vibrato and timing, and all share the section's mouth. */
  section(part, level, pan) {
    const seat = this.seat(level, pan), mix = this.ac.createGain(), mouth = Array.from({ length: 4 }, (_, i) => { const [f, w] = MOUTH[part].a[i], g = this.gain(1, seat); return [this.filter('bandpass', f, f / w * 0.75, g), g]; });
    for (const [b] of mouth) mix.connect(b); mix.connect(this.filter('lowpass', 420, 0.5, this.gain(0.10, seat))); return { part, mix, mouth };
  }
  shape(sec, vowel, t) {
    MOUTH[sec.part][vowel].forEach(([f, w, db], i) => { const [b, g] = sec.mouth[i]; b.frequency.setTargetAtTime(f, t, 0.035); b.Q.setTargetAtTime(f / w * 0.75, t, 0.035); g.gain.setTargetAtTime(Math.pow(10, db / 20) * Math.sqrt(f / w) * 0.4, t, 0.035); });
  }
  sing(sec, m, t, dur, { vowel = 'a', loud = 1, singers = 8, attack = 0.07, release = 0.16, bite = 0 } = {}) {
    this.shape(sec, vowel, Math.max(0, t - 0.02)); const f = hz(m);
    for (let i = 0; i < singers; i++) {
      const late = this.r() * 0.028, a = t + late, end = a + dur + release + 0.02, g = this.swell(sec.mix, a, dur - late, loud / Math.sqrt(singers), attack * (0.8 + 0.5 * this.r()), release, 0.88), o = this.osc('sawtooth', f, a, end, g, (this.r() - 0.5) * 26);
      if (dur > 0.3) { o.detune.setValueAtTime(o.detune.value - 35, a); o.detune.linearRampToValueAtTime(o.detune.value + 35 * this.r(), a + 0.09); const v = this.osc('sine', 4.8 + 1.3 * this.r(), a, end, (() => { const k = this.ac.createGain(); k.gain.setValueAtTime(0, a); k.gain.linearRampToValueAtTime(14 + 12 * this.r(), a + 0.5); k.connect(o.detune); return k; })()); v.detune.value = 0; }
    }
    this.hiss(t, dur + release, this.swell(sec.mix, t, dur, loud * 0.10, attack, release));                                      // breath
    if (bite) this.hiss(t - 0.03 < 0 ? 0 : t - 0.03, 0.08, this.filter('bandpass', 3400, 0.8, this.swell(sec.mix.bus ??= this.seat(0.05, 0), Math.max(0, t - 0.03), 0.02, bite, 0.012, 0.045)));      // the consonant
  }

  strings(m, t, dur, level, seat, bright = 1500) { const f = this.filter('lowpass', bright, 0.8, this.swell(seat, t, dur * 0.55, level, 0.012, 0.07, 0.35)); f.frequency.setValueAtTime(bright * 1.8, t); f.frequency.exponentialRampToValueAtTime(bright * 0.5, t + dur); for (const c of [-11, 9]) this.osc('sawtooth', hz(m), t, t + dur * 0.55 + 0.1, f, c + this.r() * 6); }
  brass(m, t, dur, level, seat) { const f = this.filter('lowpass', 300, 0.9, this.swell(seat, t, dur, level, 0.045, 0.14, 0.75)); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1900, t + 0.09); f.frequency.linearRampToValueAtTime(950, t + Math.max(0.12, dur)); for (const c of [-7, 1, 8]) this.osc('sawtooth', hz(m), t, t + dur + 0.2, f, c); }
  organ(m, t, dur, level, seat) { const g = this.swell(seat, t, dur, level, 0.06, 0.12, 1); for (const [k, a] of [[0.5, 0.7], [1, 1], [2, 0.55], [3, 0.22], [4, 0.28], [8, 0.10]]) if (hz(m) * k < 9000) this.osc('sine', hz(m) * k, t, t + dur + 0.15, this.gain(a, g), this.r() * 5); }
  taiko(t, level, seat, size = 1) {
    const g = this.ac.createGain(); g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.75 * size); g.connect(seat); const o = this.osc('sine', 60, t, t + 0.8 * size, g); o.frequency.setValueAtTime(165 / size, t); o.frequency.exponentialRampToValueAtTime(58 / size, t + 0.11);
    const n = this.ac.createGain(); n.gain.setValueAtTime(level * 0.8, t); n.gain.exponentialRampToValueAtTime(0.001, t + 0.10); n.connect(seat); this.hiss(t, 0.12, this.filter('bandpass', 620 / size, 0.7, n));
  }
  snap(t, level, seat) { const n = this.ac.createGain(); n.gain.setValueAtTime(level, t); n.gain.exponentialRampToValueAtTime(0.001, t + 0.09); n.connect(seat); this.hiss(t, 0.1, this.filter('bandpass', 1900, 0.6, n)); }
  cymbal(t, rise, level, seat) { const n = this.ac.createGain(), p = n.gain; p.setValueAtTime(0.001, t - rise); p.exponentialRampToValueAtTime(level, t); p.exponentialRampToValueAtTime(0.001, t + 2.4); n.connect(seat); this.hiss(t - rise, rise + 2.4, this.filter('highpass', 4200, 0.5, n)); }
  bell(m, t, level, seat) { for (const [k, a, d] of [[0.5, 0.6, 5], [1, 1, 3.6], [1.19, 0.6, 3], [1.5, 0.35, 2.4], [2, 0.5, 2], [2.52, 0.25, 1.4], [3.01, 0.18, 1]]) { const g = this.ac.createGain(); g.gain.setValueAtTime(level * a, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); g.connect(seat); this.osc('sine', hz(m) * k, t, t + d, g); } }

  /** Renders, then folds the ringing tail back over the start so the loop has no seam. */
  async finish() {
    const b = await this.ac.startRendering(), n = Math.floor(LENGTH * RATE), out = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE }); let peak = 1e-6;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), o = out.getChannelData(c); for (let i = 0; i < n; i++) o[i] = d[i]; for (let i = n; i < d.length; i++) o[i - n] += d[i]; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(o[i])); }
    for (let c = 0; c < 2; c++) { const o = out.getChannelData(c); for (let i = 0; i < n; i++) o[i] /= peak; } out.peak = peak; return out;
  }
}

/** Exploring: organ, a bell and a far-off choir. */
function calm() {
  const s = new Sheet(3, 0.9), organ = s.seat(0.10, 0), bell = s.seat(0.16, 0.3), choir = [s.section('T', 0.5, -0.35), s.section('A', 0.5, 0.35), s.section('S', 0.45, 0.1)];
  SCORE.forEach(([b, t, a, so], i) => {
    s.organ(b, at(i), BAR * 0.98, 0.9, organ); for (const m of [t, a]) s.organ(m, at(i), BAR * 0.98, 0.35, organ);
    [t, a].forEach((m, k) => s.sing(choir[k], m, at(i), BAR * 0.9, { vowel: 'o', loud: 0.6, attack: 0.35, release: 0.4, singers: 7 }));
    pair(so).forEach((m, k) => { if (k && !Array.isArray(so)) return; s.sing(choir[2], m, at(i, k * 2), (Array.isArray(so) ? 2 : 4) * BEAT * 0.92, { vowel: 'o', loud: 0.7, attack: 0.25, release: 0.4, singers: 7 }); });
  });
  for (const b of [0, 4, 8, 12]) s.bell(b === 4 ? 58 : 62, at(b), 1, bell);
  return s.finish();
}

/** Any fight: galloping strings over drums. */
function drive() {
  const s = new Sheet(5, 0.35), low = s.seat(0.5, -0.25), high = s.seat(0.24, 0.35), drum = s.seat(0.9, 0), tick = s.seat(0.22, 0.2);
  SCORE.forEach(([b, t, a], i) => {
    const root = b < 41 ? b + 12 : b, chord = [root, t, a];
    for (let q = 0; q < 4; q++) for (const [o, len, k] of [[0, 0.5, 1], [0.5, 0.25, 0.65], [0.75, 0.25, 0.75]]) {      // long, short-short
      const m = q === 3 && o ? root + 7 : root; s.strings(m, at(i, q + o), len * BEAT, k, low, 900); s.strings(m - 12, at(i, q + o), len * BEAT, k * 0.8, low, 600);
      s.strings(chord[(q * 3 + (o > 0.6 ? 2 : o > 0 ? 1 : 0)) % 3] + 12, at(i, q + o), len * BEAT, k, high, 2600);
    }
    for (const [q, k] of i % 4 === 3 ? [[0, 1], [1.5, 0.7], [2, 0.8], [2.5, 0.8], [3, 0.9], [3.25, 0.6], [3.5, 1], [3.75, 0.8]] : [[0, 1], [1.5, 0.6], [2, 0.85], [3.5, 0.55]]) s.taiko(at(i, q), k, drum);
    for (let q = 0; q < 8; q++) s.snap(at(i, q / 2), q % 4 === 2 ? 1 : 0.35, tick);
  });
  return s.finish();
}

/** The full weight of it: choir, brass, great drums. The first half chants, the second half soars. */
function full() {
  const s = new Sheet(9, 0.6), B = s.section('B', 1.0, -0.4), T = s.section('T', 0.9, -0.15), A = s.section('A', 0.85, 0.2), S = s.section('S', 0.85, 0.4), horn = s.seat(0.20, 0.3), tuba = s.seat(0.20, -0.3), drum = s.seat(0.6, 0), air = s.seat(0.10, 0), organ = s.seat(0.05, 0);
  const CHANT = [[0, 0.8, 'o'], [1, 0.8, 'a'], [2, 0.42, 'e'], [2.5, 0.42, 'e'], [3, 0.85, 'a']];
  SCORE.forEach(([b, t, a, so], i) => {
    const deep = b < 41 ? b + 12 : b, two = pair(so);
    if (i < 8) {
      const beats = i % 4 === 3 ? [[0, 1.8, 'a'], [2, 1.8, 'o']] : CHANT;
      for (const [q, len, vowel] of beats) for (const [sec, m] of [[B, deep], [T, t], [A, a], [S, two[q < 2 ? 0 : 1]]]) s.sing(sec, m, at(i, q), len * BEAT * 0.82, { vowel, loud: q === 0 ? 1.1 : 0.95, attack: 0.03, release: 0.09, bite: sec === S ? 1 : 0 });
      for (const [q, len] of [[0, 0.8], [2.5, 0.4], [3, 0.8]]) { s.brass(deep, at(i, q), len * BEAT, 1, tuba); s.brass(deep - 12, at(i, q), len * BEAT, 0.7, tuba); s.brass(t, at(i, q), len * BEAT, 0.8, horn); }
    } else {
      const vowel = i % 2 ? 'o' : 'a'; for (const [sec, m] of [[B, deep], [T, t], [A, a]]) s.sing(sec, m, at(i), BAR * 0.93, { vowel, loud: 0.95, attack: 0.07 });
      two.forEach((m, k) => { s.sing(S, m, at(i, k * 2), BEAT * 1.9, { vowel: 'a', loud: 1.25, singers: 9, bite: 0.6 }); s.brass(m - 12, at(i, k * 2), BEAT * 1.8, 0.9, horn); });
      for (const q of [0, 1.5, 3]) s.brass(deep - 12, at(i, q), BEAT * 0.9, 1, tuba);
    }
    s.organ(b, at(i), BAR * 0.96, 1, organ); s.taiko(at(i), 1, drum, 1.7); if (i % 2) s.taiko(at(i, 2), 0.8, drum, 1.7);
  });
  s.cymbal(at(8), 1.7, 1, air); s.cymbal(at(4), 0.8, 0.5, air); s.cymbal(at(15, 3.9), 1.7, 0.9, air);
  return s.finish();
}

export const LAYERS = { calm, drive, full };

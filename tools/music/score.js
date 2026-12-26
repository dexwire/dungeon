// The orchestra around the choir: organ, strings, brass, drums and bells in D minor, played from score.json.
// The Latin is sung by choir.py; build.js puts the two together and writes assets/music.
// It is one slow piece in three layers that always play together, so the game can bring them in and out without missing a beat.

const SCORE = await (await fetch('/score.json')).json(), BEAT = 60 / SCORE.bpm, TAIL = SCORE.tail, RATE = 44100, LENGTH = SCORE.beats * BEAT;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12), at = (beat) => beat * BEAT;
// every chord as [beat, length, [bass, tenor, alto, soprano]]: under the chant they are written out, after it they follow the choir
const CHORDS = [...SCORE.chantChords]; for (const l of SCORE.lines) if (l.parts) { let b = l.at; l.parts.forEach((p, i) => { const last = i === l.parts.length - 1, end = last ? (l.at === 52 ? 64 : l.at + 10) : b + l.beats[i]; CHORDS.push([b, end - b, p]); b += l.beats[i]; }); }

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

  /** The singers, recorded dry, brought into the hall. */
  async choir(name, level) { const b = await this.ac.decodeAudioData(await (await fetch(`/${name}.wav`)).arrayBuffer()), s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.seat(level, 0)); s.start(); }

  strings(m, t, dur, level, seat, bright = 1500) { const f = this.filter('lowpass', bright, 0.8, this.swell(seat, t, dur * 0.55, level, 0.012, 0.07, 0.35)); f.frequency.setValueAtTime(bright * 1.8, t); f.frequency.exponentialRampToValueAtTime(bright * 0.5, t + dur); for (const c of [-11, 9]) this.osc('sawtooth', hz(m), t, t + dur * 0.55 + 0.1, f, c + this.r() * 6); }
  brass(m, t, dur, level, seat) { const f = this.filter('lowpass', 300, 0.9, this.swell(seat, t, dur, level, 0.045, 0.14, 0.75)); f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1900, t + 0.09); f.frequency.linearRampToValueAtTime(950, t + Math.max(0.12, dur)); for (const c of [-7, 1, 8]) this.osc('sawtooth', hz(m), t, t + dur + 0.2, f, c); }
  organ(m, t, dur, level, seat) { const g = this.swell(seat, t, dur, level, 0.06, 0.12, 1); for (const [k, a] of [[0.5, 0.7], [1, 1], [2, 0.55], [3, 0.22], [4, 0.28], [8, 0.10]]) if (hz(m) * k < 9000) this.osc('sine', hz(m) * k, t, t + dur + 0.15, this.gain(a, g), this.r() * 5); }
  /** Bowed and held, breathing in and out. */
  bowed(m, t, dur, level, seat, bright = 1400) { const f = this.filter('lowpass', bright, 0.6, this.swell(seat, t, dur * 0.92, level, Math.min(0.35, dur * 0.35), 0.4, 0.85)); for (const c of [-12, -3, 5, 13]) { const o = this.osc('sawtooth', hz(m), t, t + dur + 0.5, f, c + this.r() * 5), v = this.ac.createGain(); v.gain.value = 9; v.connect(o.detune); this.osc('sine', 5 + this.r(), t, t + dur + 0.5, v); } }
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

/** Exploring: a few monks far down the nave, a quiet organ and a bell. */
async function calm() {
  const s = new Sheet(3, 1.0), organ = s.seat(0.045, 0), bell = s.seat(0.10, 0.3); await s.choir('far', 0.55);
  for (const [b, len, [bass, ...rest]] of CHORDS) { s.organ(bass, at(b), at(len) * 0.99, 0.9, organ); if (b >= 7) for (const m of rest) s.organ(m, at(b), at(len) * 0.99, 0.28, organ); }
  for (const b of [0, 10, 20, 32, 42, 52]) s.bell(b % 4 ? 57 : 50, at(b), 1, bell);
  return s.finish();
}

/** Any fight: a low, driving pulse under held strings, and slow drums. */
async function drive() {
  const s = new Sheet(5, 0.4), low = s.seat(0.42, -0.25), pad = s.seat(0.085, 0.35), drum = s.seat(0.75, 0);
  for (const [b, len, [bass, ...rest]] of CHORDS) {
    const root = bass < 41 ? bass + 12 : bass; for (const m of rest) s.bowed(m, at(b), at(len), 0.8, pad, 1700); s.bowed(root - 12, at(b), at(len), 1.6, pad, 700);
    for (let q = 0; q < len * 4; q++) { const m = root + [0, 0, 12, 0][q % 4], k = q % 4 ? 0.55 : 1; s.strings(m, at(b + q / 4), BEAT / 4, k, low, 950); s.strings(m - 12, at(b + q / 4), BEAT / 4, k * 0.7, low, 620); }
  }
  for (let b = 0; b < SCORE.beats; b += 2) { s.taiko(at(b), b % 4 ? 0.7 : 1, drum, 1.3); s.taiko(at(b + 1.5), 0.4, drum); if (b % 8 === 6) for (const [q, k] of [[1, 0.5], [1.25, 0.6], [1.75, 0.8]]) s.taiko(at(b + q), k, drum); }
  return s.finish();
}

/** The whole choir with brass, organ, great drums and bells. The voices lead throughout. */
async function full() {
  const s = new Sheet(9, 0.75), organ = s.seat(0.022, 0), horn = s.seat(0.055, 0.3), tuba = s.seat(0.085, -0.3), violins = s.seat(0.035, 0.4), drum = s.seat(0.34, 0), air = s.seat(0.035, 0), bell = s.seat(0.07, 0.3); await s.choir('near', 0.6);
  for (const [b, len, [bass, t, a, so]] of CHORDS) {
    const chant = b < 32, deep = bass < 41 ? bass + 12 : bass; for (const m of [bass, t, a, so]) s.organ(m, at(b), at(len) * 0.98, m === bass ? 1 : 0.4, organ);
    s.brass(deep - 12, at(b), at(len) * 0.9, chant ? 0.7 : 1, tuba); if (!chant) { s.brass(deep, at(b), at(len) * 0.9, 0.8, tuba); s.brass(so - 12, at(b), at(len) * 0.9, 0.8, horn); s.brass(t, at(b), at(len) * 0.9, 0.6, horn); s.bowed(so + 12, at(b), at(len), 1, violins, 2600); s.bowed(a + 12, at(b), at(len), 0.7, violins, 2400); }
  }
  for (const [b, k] of [[0, 1], [4, 0.6], [7, 0.8], [10, 1], [14, 0.6], [17, 0.8], [20, 1], [24, 0.7], [27, 0.9], [32, 1.2], [34, 0.8], [36, 0.9], [38, 0.8], [40, 1], [42, 1.1], [44, 0.8], [46, 0.9], [48, 1], [50, 1], [52, 1.2], [54, 0.8], [56, 0.9], [58, 1], [61, 1.2]]) s.taiko(at(b), k, drum, 1.8);
  for (const [from, to] of [[30, 32], [40.5, 42], [50.5, 52], [62.5, 64]]) for (let b = from; b < to; b += 0.125) s.taiko(at(b), 0.12 + 0.35 * (b - from) / (to - from), drum, 1.5);      // drum rolls into each new line
  for (const b of [32, 52]) s.cymbal(at(b), 1.8, 1, air); for (const b of [0, 10, 20, 32, 61]) s.bell(50, at(b), 1, bell);
  return s.finish();
}

export const LAYERS = { calm, drive, full };

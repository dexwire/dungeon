// Every sound in the game, written as a small recipe of oscillators, filtered noise and grains.
// They are rendered once at start-up into audio buffers, so there is nothing to download.
// Envelopes are lists of [seconds, value] points joined by exponential curves.

const TAU = Math.PI * 2;

/** Repeatable randomness, so the game sounds the same on every visit. */
function seeded(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The instruments a recipe can use. Everything is wired to the output unless `to` says otherwise. */
class Kit {
  constructor(ac, dur, seed) { this.ac = ac; this.dur = dur; this.r = seeded(seed); this.out = ac.createGain(); this.out.connect(ac.destination); }

  env(param, v) {
    if (typeof v === 'number') { param.value = v; return; }
    const at = (x) => (Math.abs(x) < 1e-4 ? 1e-4 : x);
    param.setValueAtTime(at(v[0][1]), 0); for (const [t, x] of v) param.exponentialRampToValueAtTime(at(x), Math.max(t, 1e-3));
  }

  gain(g, to = this.out) { const n = this.ac.createGain(); this.env(n.gain, g); n.connect(to); return n; }
  filter(type, f, q = 0.7, to = this.out) { const n = this.ac.createBiquadFilter(); n.type = type; this.env(n.frequency, f); n.Q.value = q; n.connect(to); return n; }

  /** Soft clipping: adds weight and grit. */
  drive(k, to = this.out) { const n = this.ac.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * k) / Math.tanh(k); n.curve = c; n.connect(to); return n; }

  /** wob: [cycles a second, Hz up and down] */
  tone(f, g, { type = 'sine', to, wob, detune = 0 } = {}) {
    const o = this.ac.createOscillator(); o.type = type; o.detune.value = detune; this.env(o.frequency, f);
    if (wob) { const l = this.ac.createOscillator(), a = this.ac.createGain(); l.frequency.value = wob[0]; a.gain.value = wob[1]; l.connect(a).connect(o.frequency); l.start(); }
    o.connect(this.gain(g, to)); o.start(); return o;
  }

  play(data, g, to) { const b = this.ac.createBuffer(1, data.length, this.ac.sampleRate); b.copyToChannel(data, 0); const s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.gain(g, to)); s.start(); return s; }

  /** Filtered noise. 'brown' leans low for rumbles and roars. */
  hiss(type, f, q, g, { brown = false, to } = {}) {
    const n = Math.ceil(this.dur * this.ac.sampleRate), d = new Float32Array(n); let y = 0;
    for (let i = 0; i < n; i++) { const w = this.r() * 2 - 1; if (brown) { y = (y + 0.02 * w) / 1.02; d[i] = y * 3.5; } else d[i] = w; }
    return this.play(d, g, this.filter(type, f, q, to));
  }

  /** Scattered ticks: crackle, sparks, gravel, glass. rate(t) is grains a second; each is a decaying ring mixed with noise. */
  grains({ rate, f: [lo, hi], len: [a, b], noise = 0.5, gain = 1, bend = 0, from = 0, till = this.dur, to }) {
    const sr = this.ac.sampleRate, d = new Float32Array(Math.ceil(this.dur * sr)), r = this.r; let t = from;
    for (let guard = 0; t < till && guard < 6000; guard++) {
      const now = Math.max(0.5, typeof rate === 'number' ? rate : rate(t)); t += -Math.log(1 - r() * 0.999) / now; if (t >= till) break;
      const freq = lo * Math.pow(hi / lo, r()), len = a * Math.pow(b / a, r()), amp = 0.15 + 0.85 * r() ** 3, i0 = Math.floor(t * sr), m = Math.min(d.length - i0, Math.ceil(len * 5 * sr)); let ph = r() * TAU;
      for (let i = 0; i < m; i++) { const u = i / sr; ph += TAU * freq * (1 + bend * u / len) / sr; d[i0 + i] += amp * Math.exp(-u / len) * Math.min(1, i / 12) * (Math.sin(ph) * (1 - noise) + (r() * 2 - 1) * noise); }
    }
    return this.play(d, gain, to);
  }

  /** A throat: buzzing saws, roughened, pushed through mouth resonances. gravel (0..1) adds an octave below, an uneven rattle and grinding stone. */
  voice(pitch, g, { formants, rough = 28, depth = 0.5, breath = 0.3, push = 3, gravel = 0 }) {
    const out = this.gain(g), dr = this.drive(push, out), am = this.gain(1 - depth / 2, dr), l = this.ac.createOscillator(); l.type = 'triangle'; l.frequency.value = rough; l.connect(this.gain(depth / 2, am.gain)); l.start();
    for (const [f, q, k] of formants) { const b = this.filter('bandpass', f, q, this.gain(k, am)); for (const c of [-14, 0, 11]) this.tone(pitch, 0.5, { type: 'sawtooth', detune: c, to: b, wob: [6.3, 4] }); this.hiss('lowpass', 5000, 0.5, breath, { to: b }); if (gravel) this.tone(typeof pitch === 'number' ? pitch / 2 : pitch.map(([t, f]) => [t, f / 2]), 0.9 * gravel, { type: 'sawtooth', to: b, wob: [9, 3] }); }
    if (!gravel) return;
    this.hiss('lowpass', 38, 0.8, 9 * gravel, { to: am.gain });
    this.grains({ rate: 75, f: [90, 620], len: [0.005, 0.02], noise: 0.55, gain: 0.9 * gravel, to: am });
  }

  /** The body of an explosion: a falling thump under a closing roar. */
  boom(size, len, bright, g = 1) {
    this.tone([[0, 190 / size], [len * 0.12, 70 / size], [len, 30 / size]], [[0, 0.001], [0.006, 0.75 * g], [len * 0.35, 0.3 * g], [len, 0.001]]);
    const d = this.drive(2.2, this.gain(0.8 * g)); this.hiss('lowpass', [[0, bright], [len * 0.2, bright * 0.35], [len, 90]], 0.5, [[0, 0.001], [0.008, 1.5], [len * 0.25, 0.7], [len, 0.001]], { brown: true, to: d });
    this.hiss('bandpass', [[0, bright], [len * 0.4, bright * 0.3]], 0.6, [[0, 1.3 * g], [len * 0.12, 0.5 * g], [len * 0.45, 0.2 * g], [len * 0.95, 0.001]]);
  }

  /** The tearing snap at the front of a lightning strike. */
  crack(g, len = 0.35) {
    this.hiss('bandpass', 1500, 0.4, [[0, g], [0.025, g * 0.7], [0.05, g * 0.12], [0.065, g * 0.6], [0.11, g * 0.1], [len, 0.001]]);
    this.grains({ rate: (t) => 900 * Math.exp(-t * 9), f: [900, 4600], len: [0.001, 0.008], noise: 0.7, gain: g * 0.9, till: len * 1.6 });
  }

  crackle(rate, g, f = [600, 3600]) { this.grains({ rate, f, len: [0.0015, 0.009], noise: 0.65, gain: g }); }
}

/** name: [seconds, loudness in the mix, recipe, versions]. Versions keep often-heard sounds from repeating exactly. */
const ONCE = {
  // the owl
  step: [0.22, 0.20, (k) => { k.tone([[0, 150], [0.07, 62]], [[0, 0.4], [0.09, 0.001]]); k.hiss('bandpass', 900 + 500 * k.r(), 0.9, [[0, 1.1], [0.02, 0.5], [0.07, 0.001]]); k.grains({ rate: 90, f: [1800, 4200], len: [0.002, 0.006], gain: 0.5, till: 0.07 }); }, 4],
  flap: [0.62, 0.34, (k) => { const f = 1 + 0.2 * k.r(); k.hiss('bandpass', [[0, 260 * f], [0.16, 720 * f], [0.6, 180]], 0.8, [[0, 0.001], [0.13, 1], [0.24, 0.45], [0.6, 0.001]]); k.hiss('lowpass', 210, 0.7, [[0, 0.001], [0.12, 1.6], [0.45, 0.001]], { brown: true }); k.grains({ rate: 130, f: [1200, 3600], len: [0.004, 0.012], noise: 0.95, gain: 0.12, from: 0.05, till: 0.34 }); }, 3],
  dash: [0.55, 0.50, (k) => { k.hiss('bandpass', [[0, 380], [0.09, 2100], [0.5, 320]], 1.1, [[0, 0.02], [0.07, 1.2], [0.2, 0.4], [0.53, 0.001]]); k.hiss('lowpass', [[0, 500], [0.4, 120]], 0.7, [[0, 0.02], [0.05, 1.8], [0.4, 0.001]], { brown: true }); k.crackle((t) => 260 * Math.exp(-t * 6), 0.25); }, 2],
  land: [0.5, 0.45, (k) => { k.tone([[0, 120], [0.12, 46]], [[0, 0.6], [0.24, 0.001]]); k.hiss('bandpass', [[0, 1100], [0.3, 320]], 0.7, [[0, 1.2], [0.1, 0.4], [0.42, 0.001]]); k.grains({ rate: 80, f: [1300, 3600], len: [0.002, 0.008], gain: 0.35, till: 0.2 }); }, 2],
  launch: [1.7, 0.80, (k) => { k.boom(1, 1.0, 3200); k.crack(0.5); k.hiss('bandpass', [[0, 300], [0.5, 1500], [1.6, 500]], 0.7, [[0, 0.05], [0.25, 0.7], [1.6, 0.001]]); k.crackle((t) => 220 * Math.exp(-t * 2.4), 0.5); }],
  launchBig: [2.6, 1.0, (k) => { k.boom(1.5, 2.1, 4200); k.crack(0.8, 0.5); k.tone([[0, 70], [0.6, 240], [2.3, 90]], [[0, 0.2], [0.3, 0.4], [2.4, 0.001]], { type: 'sawtooth', wob: [31, 22], to: k.filter('lowpass', 900) }); k.hiss('bandpass', [[0, 260], [0.6, 1700], [2.4, 420]], 0.7, [[0, 0.05], [0.35, 0.8], [2.4, 0.001]]); k.crackle((t) => 320 * Math.exp(-t * 1.8), 0.6); }],
  swoop: [0.9, 0.45, (k) => { k.hiss('bandpass', [[0, 300], [0.25, 700], [0.85, 2600]], 1.6, [[0, 0.02], [0.3, 0.5], [0.75, 1], [0.89, 0.001]]); k.tone([[0, 520], [0.85, 1250]], [[0, 0.001], [0.5, 0.05], [0.88, 0.001]], { wob: [38, 60] }); }],
  smash: [2.8, 1.0, (k) => { k.boom(1.7, 2.2, 3600, 1.1); k.crack(0.9, 0.5); k.grains({ rate: (t) => 150 * Math.exp(-t * 2.2), f: [220, 1500], len: [0.006, 0.03], noise: 0.6, gain: 0.7, from: 0.04 }); k.tone([[0, 95], [2, 38]], [[0, 0.4], [2.4, 0.001]], { type: 'sawtooth', wob: [27, 20], to: k.filter('lowpass', 700) }); }],
  primed: [0.8, 0.30, (k) => { for (const [f, g] of [[659, 0.5], [988, 0.5], [1977, 0.18]]) k.tone(f, [[0, 0.001], [0.01, g], [0.75, 0.001]], { wob: [19, 9] }); k.crackle((t) => 160 * Math.exp(-t * 7), 0.4, [2500, 7000]); }],
  hurt: [0.6, 0.60, (k) => { const p = 1 + 0.15 * k.r(); k.tone([[0, 130], [0.14, 48]], [[0, 0.8], [0.2, 0.001]]); k.voice([[0, 620 * p], [0.06, 980 * p], [0.45, 430 * p]], [[0, 0.001], [0.03, 0.8], [0.2, 0.5], [0.5, 0.001]], { formants: [[1300, 2.5, 1], [2700, 4, 0.7]], rough: 74, depth: 0.7, breath: 0.6 }); }, 3],
  down: [2.4, 0.65, (k) => { k.voice([[0, 760], [0.12, 900], [0.8, 300]], [[0, 0.001], [0.04, 0.8], [0.9, 0.001]], { formants: [[1100, 2.5, 1], [2300, 4, 0.5]], rough: 60, depth: 0.7, breath: 0.6 }); for (const [t, f] of [[1.0, 300], [1.6, 225]]) k.tone([[0, f], [t, f * 1.06], [t + 0.6, f * 0.8]], [[0, 0.001], [t, 0.001], [t + 0.08, 0.6], [t + 0.6, 0.001]]); }],
  revive: [2.2, 0.42, (k) => { for (const [t, f, l] of [[0.05, 330, 0.3], [0.45, 330, 0.18], [0.7, 392, 0.9]]) { k.tone([[0, f * 0.92], [t, f * 0.92], [t + 0.08, f], [t + l, f * 0.93]], [[0, 0.001], [t, 0.001], [t + 0.06, 0.8], [t + l, 0.001]]); k.tone([[0, f * 2], [t + l, f * 1.9]], [[0, 0.001], [t, 0.001], [t + 0.06, 0.12], [t + l, 0.001]]); } }],
  // his fire, lightning and the purple mix of both
  fireShot: [0.7, 0.46, (k) => { k.tone([[0, 180], [0.22, 50]], [[0, 0.42], [0.34, 0.001]]); k.hiss('bandpass', [[0, 330], [0.07, 780], [0.65, 150]], 0.7, [[0, 0.05], [0.04, 1.2], [0.24, 0.4], [0.68, 0.001]]); k.crackle((t) => 160 * Math.exp(-t * 6), 0.35); }, 3],
  boltShot: [0.6, 0.42, (k) => { k.tone([[0, 1900], [0.06, 660], [0.36, 80]], [[0, 0.5], [0.12, 0.32], [0.42, 0.001]], { type: 'sawtooth', wob: [62, 200], to: k.filter('lowpass', 4200) }); k.crack(0.8, 0.22); k.tone([[0, 140], [0.16, 42]], [[0, 0.4], [0.22, 0.001]]); }, 3],
  fireHit: [1.0, 0.55, (k) => { k.boom(1.35, 0.85, 1600); k.crackle((t) => 200 * Math.exp(-t * 4), 0.5); }, 3],
  boltHit: [0.9, 0.52, (k) => { k.crack(1.2, 0.32); k.boom(1.0, 0.6, 2700, 0.6); k.grains({ rate: (t) => 200 * Math.exp(-t * 5), f: [1200, 4200], len: [0.001, 0.007], gain: 0.4 }); }, 3],
  sweep: [1.5, 0.62, (k) => { const d = k.drive(2, k.gain(0.8)); k.hiss('lowpass', [[0, 180], [0.22, 1700], [1.4, 160]], 0.6, [[0, 0.02], [0.14, 1.7], [0.6, 0.9], [1.45, 0.001]], { brown: true, to: d }); k.hiss('bandpass', [[0, 270], [0.25, 1100], [1.4, 260]], 0.8, [[0, 0.02], [0.12, 0.7], [1.3, 0.001]]); k.tone([[0, 78], [0.9, 34]], [[0, 0.8], [1.0, 0.001]]); k.crackle((t) => 60 + 220 * Math.exp(-t * 2), 0.5); }],
  smite: [3.2, 1.0, (k) => { k.crack(1.5, 0.6); k.boom(1.6, 1.8, 4000, 0.85); k.hiss('lowpass', [[0, 620], [3, 95]], 0.6, [[0, 0.02], [0.2, 0.9], [0.5, 0.5], [0.8, 0.8], [1.5, 0.35], [3.1, 0.001]], { brown: true }); }],
  purple: [3.0, 1.0, (k) => { k.boom(1.8, 2.4, 4600, 1.2); k.crack(1, 0.6); k.tone([[0, 150], [0.4, 62], [2.4, 40]], [[0, 0.6], [0.6, 0.35], [2.6, 0.001]], { type: 'sawtooth', wob: [23, 26], to: k.filter('lowpass', 800) }); k.crackle((t) => 340 * Math.exp(-t * 1.9), 0.7); }],
  zap: [0.16, 0.07, (k) => { k.grains({ rate: 380, f: [900, 3400], len: [0.001, 0.006], noise: 0.25, till: 0.04 + 0.09 * k.r() }); }, 5],
  chime: [0.7, 0.28, (k) => { for (const f of [1420, 2230, 3710]) k.tone(f * (1 + 0.04 * k.r()), [[0, 0.5], [0.05, 0.2], [0.65, 0.001]]); k.hiss('highpass', 3000, 0.7, [[0, 0.4], [0.03, 0.001]]); }, 3],
  shatter: [1.5, 0.50, (k) => { k.hiss('highpass', 2500, 0.7, [[0, 0.9], [0.12, 0.001]]); k.grains({ rate: (t) => 210 * Math.exp(-t * 3.4), f: [1700, 6800], len: [0.012, 0.09], noise: 0.05, gain: 0.55 }); k.tone([[0, 170], [0.1, 70]], [[0, 0.5], [0.16, 0.001]]); }, 2],
  // the gargoyle
  crumble: [1.5, 0.75, (k) => { k.grains({ rate: (t) => 50 + 130 * Math.min(1, t * 2) * Math.exp(-t), f: [160, 1300], len: [0.006, 0.035], noise: 0.6, gain: 0.8, till: 1.2 }); k.hiss('lowpass', [[0, 260], [0.8, 520], [1.4, 160]], 1.2, [[0, 0.1], [0.5, 1.3], [1.45, 0.001]], { brown: true }); }],
  roar: [2.4, 0.9, (k) => { k.voice([[0, 46], [0.3, 78], [1.1, 62], [2.2, 32]], [[0, 0.001], [0.14, 0.9], [1.1, 0.8], [2.35, 0.001]], { formants: [[260, 1.8, 1], [610, 2.6, 0.8], [1350, 3.5, 0.28]], rough: 21, depth: 0.8, breath: 0.8, push: 6, gravel: 1 }); k.tone([[0, 42], [0.3, 56], [2.2, 30]], [[0, 0.001], [0.2, 0.45], [2.3, 0.001]]); }],
  growl: [1.2, 0.48, (k) => { const p = 1 + 0.2 * k.r(); k.voice([[0, 44 * p], [0.35, 58 * p], [1.15, 34 * p]], [[0, 0.001], [0.14, 0.8], [1.15, 0.001]], { formants: [[230, 1.8, 1], [540, 2.6, 0.7]], rough: 17, depth: 0.8, breath: 0.6, push: 5, gravel: 1 }); }, 2],
  grunt: [0.65, 0.48, (k) => { const p = 1 + 0.2 * k.r(); k.voice([[0, 88 * p], [0.09, 104 * p], [0.6, 46 * p]], [[0, 0.001], [0.03, 0.9], [0.62, 0.001]], { formants: [[330, 1.8, 1], [740, 2.6, 0.7]], rough: 25, depth: 0.7, breath: 0.6, push: 5, gravel: 0.8 }); k.grains({ rate: 90, f: [180, 1000], len: [0.005, 0.024], gain: 0.5, till: 0.18 }); }, 3],
  chip: [0.3, 0.42, (k) => { k.tone([[0, 210], [0.07, 90]], [[0, 0.8], [0.09, 0.001]]); k.grains({ rate: (t) => 260 * Math.exp(-t * 12), f: [500, 2800], len: [0.003, 0.016], noise: 0.5, gain: 0.9 }); }, 3],
  stomp: [0.4, 0.40, (k) => { k.tone([[0, 95], [0.14, 40]], [[0, 0.7], [0.26, 0.001]]); k.hiss('bandpass', 520, 0.7, [[0, 1.3], [0.05, 0.5], [0.2, 0.001]]); k.grains({ rate: (t) => 130 * Math.exp(-t * 9), f: [350, 1800], len: [0.004, 0.018], gain: 0.7 }); }, 3],
  wing: [0.8, 0.48, (k) => { const f = 1 + 0.2 * k.r(); k.hiss('bandpass', [[0, 130], [0.18, 430 * f], [0.75, 110]], 0.9, [[0, 0.001], [0.15, 1.3], [0.3, 0.5], [0.77, 0.001]]); k.hiss('lowpass', 150, 0.8, [[0, 0.001], [0.14, 2.2], [0.6, 0.001]], { brown: true }); k.hiss('bandpass', 1500, 1, [[0, 0.001], [0.15, 0.001], [0.165, 0.25], [0.23, 0.001]]); }, 3],
  swipe: [0.45, 0.50, (k) => { k.hiss('bandpass', [[0, 300], [0.14, 1500], [0.42, 280]], 1.5, [[0, 0.01], [0.13, 1.2], [0.43, 0.001]]); k.hiss('lowpass', 240, 0.7, [[0, 0.01], [0.12, 1.4], [0.35, 0.001]], { brown: true }); }, 2],
  slam: [2.2, 1.0, (k) => { k.boom(1.5, 1.5, 1900, 1.1); k.grains({ rate: (t) => 190 * Math.exp(-t * 2.6), f: [170, 1500], len: [0.006, 0.035], noise: 0.55, gain: 0.9, from: 0.02 }); }],
  spit: [0.7, 0.58, (k) => { k.voice([[0, 120], [0.12, 88], [0.6, 46]], [[0, 0.001], [0.03, 0.8], [0.5, 0.001]], { formants: [[380, 1.8, 1], [900, 2.6, 0.8]], rough: 29, depth: 0.7, breath: 1.2, push: 4, gravel: 0.8 }); k.hiss('bandpass', [[0, 1100], [0.6, 260]], 0.9, [[0, 0.45], [0.65, 0.001]]); }, 2],
  bileHit: [1.0, 0.55, (k) => { k.boom(1, 0.6, 1500, 0.8); k.grains({ rate: (t) => 110 * Math.exp(-t * 3), f: [280, 1300], len: [0.012, 0.04], noise: 0, bend: 0.5, gain: 0.5 }); k.hiss('highpass', 3200, 0.5, [[0, 0.4], [0.3, 0.12], [0.95, 0.001]]); }, 2],
  screech: [1.3, 0.62, (k) => { k.voice([[0, 95], [0.22, 185], [1.2, 105]], [[0, 0.001], [0.1, 0.8], [0.7, 0.7], [1.25, 0.001]], { formants: [[520, 2, 1], [1250, 3, 0.7]], rough: 27, depth: 0.8, breath: 0.8, push: 5, gravel: 0.9 }); }, 2],
  groan: [2.6, 0.62, (k) => { k.voice([[0, 78], [0.2, 90], [2.3, 25]], [[0, 0.001], [0.09, 0.9], [1.1, 0.6], [2.5, 0.001]], { formants: [[260, 1.8, 1], [590, 2.6, 0.7]], rough: 15, depth: 0.8, breath: 0.7, push: 5, gravel: 1 }); k.grains({ rate: (t) => 20 + 110 * Math.max(0, t - 0.6), f: [180, 1200], len: [0.005, 0.026], gain: 0.5, from: 0.6, till: 2.2 }); }],
  collapse: [2.8, 0.95, (k) => { k.boom(1.3, 1.1, 1700); k.grains({ rate: (t) => 230 * Math.exp(-t * 1.9), f: [150, 1900], len: [0.007, 0.045], noise: 0.5, gain: 1 }); k.hiss('lowpass', [[0, 700], [2.5, 140]], 0.6, [[0, 0.6], [0.6, 0.6], [2.7, 0.001]], { brown: true }); }],
  // the sky
  thunder: [5.5, 0.55, (k) => { const pts = [[0, 0.001]]; let t = 0.1; while (t < 3.4) { pts.push([t, 0.35 + 0.9 * k.r() * Math.exp(-t * 0.4)]); t += 0.12 + 0.4 * k.r(); pts.push([t, 0.12 * Math.exp(-t * 0.3) + 0.02]); t += 0.08 + 0.2 * k.r(); } pts.push([5.4, 0.001]); k.hiss('lowpass', [[0, 420], [1.5, 230], [5.4, 90]], 0.6, pts, { brown: true, to: k.drive(1.6) }); }, 3],
};

/** Beds that play all the time, silent until the game turns them up. These wrap without a seam. [seconds, loudness, recipe, channels] */
const LOOPS = {
  fire: [4, 0.40, (k) => { k.hiss('lowpass', 360, 0.6, 1.1, { brown: true }); k.hiss('bandpass', 720, 0.7, 0.10); k.crackle(42, 0.6, [600, 3400]); }],
  bolt: [3, 0.30, (k) => { k.crackle(170, 0.8, [950, 4400]); k.tone(66, 0.18, { type: 'sawtooth', wob: [13, 8], to: k.filter('bandpass', 900, 1) }); k.tone(66, 0.14, { type: 'sawtooth', to: k.filter('lowpass', 500) }); }],
  hum: [4, 0.40, (k) => { const f = k.filter('lowpass', 620); for (const [q, g] of [[55, 0.5], [55.75, 0.5], [110.5, 0.25], [165, 0.14]]) k.tone(q, g, { type: 'sawtooth', to: f, wob: [5, 1.5] }); k.crackle(70, 0.4); }],
  bile: [3, 0.40, (k) => { k.grains({ rate: 38, f: [180, 800], len: [0.015, 0.05], noise: 0, bend: 0.5, gain: 0.7 }); k.hiss('bandpass', 700, 0.8, 0.22); k.hiss('lowpass', 200, 0.7, 0.8, { brown: true }); }],
  rush: [5, 0.42, (k) => { k.hiss('bandpass', 640, 0.5, 0.6); k.hiss('lowpass', 420, 0.6, 1.2, { brown: true }); }],
  wind: [14, 0.16, (k) => { for (const [f, q, g, w] of [[260, 1.6, 0.9, 0.11], [520, 3, 0.4, 0.17], [900, 5, 0.12, 0.23]]) { const a = k.gain(g * 0.6), b = k.filter('bandpass', f, q, a), l = k.ac.createOscillator(); l.frequency.value = w; l.connect(k.gain(g * 0.4, a.gain)); l.connect(k.gain(f * 0.35, b.frequency)); l.start(); k.hiss('allpass', 1000, 0.7, 1.6, { to: b }); } }, 2],
  drone: [16, 0.17, (k, side) => { const f = k.filter('lowpass', 340, 0.7), d = side ? 0.13 : -0.13; for (const [q, g] of [[36.7, 0.5], [55, 0.4], [73.4, 0.3], [87.3, 0.13], [110, 0.10]]) k.tone(q + d, g, { type: 'sawtooth', to: f, wob: [0.12 + q * 0.001, 0.35] }); }, 2],
};

const FADE = 0.6;                                                        // seconds of a loop's tail folded back over its start

async function render(rate, dur, seed, recipe, channels = 1, loop = false) {
  const long = dur + (loop ? FADE : 0), tracks = [];
  for (let c = 0; c < channels; c++) {
    const ac = new OfflineAudioContext(1, Math.ceil(long * rate), rate); recipe(new Kit(ac, long, seed + c * 977), c);
    tracks.push((await ac.startRendering()).getChannelData(0));
  }
  const n = Math.floor(dur * rate), out = new AudioBuffer({ length: n, numberOfChannels: channels, sampleRate: rate });
  let peak = 1e-6;
  for (const d of tracks) {
    if (loop) { const m = Math.floor(FADE * rate); for (let i = 0; i < m; i++) { const u = i / m * Math.PI / 2; d[i] = d[i] * Math.sin(u) + d[n + i] * Math.cos(u); } }
    else { const m = Math.floor(0.01 * rate); for (let i = 0; i < m; i++) d[n - 1 - i] *= i / m; }
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  tracks.forEach((d, c) => { const o = out.getChannelData(c); for (let i = 0; i < n; i++) o[i] = d[i] / peak; });
  return out;
}

/** Renders everything off the main thread, one buffer at a time so loading stays smooth. onReady is called as each arrives. */
export async function renderAll(rate, onReady) {
  let seed = 11;
  for (const [name, [dur, gain, recipe, versions = 1]] of Object.entries(ONCE)) {
    const takes = []; for (let v = 0; v < versions; v++) takes.push(await render(rate, dur, seed += 7919, recipe));
    onReady(name, { gain, takes });
  }
  for (const [name, [dur, gain, recipe, channels]] of Object.entries(LOOPS)) onReady(name, { gain, loop: true, takes: [await render(rate, dur, seed += 7919, recipe, channels, true)] });
}

/** The tail of a ruined stone hall. */
export function hall(ac, seconds = 2.4) {
  const n = Math.floor(seconds * ac.sampleRate), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = seeded(501 + c); let y = 0;
    for (let i = 0; i < n; i++) { const t = i / ac.sampleRate, k = 0.55 * Math.exp(-t * 1.1) + 0.05; y += ((r() * 2 - 1) - y) * k; d[i] = y * Math.exp(-t * 2.9) * Math.min(1, t / 0.012); }
  }
  return b;
}

// Every sound in the game except the music, the menu and the voices of the owl and the lions, written as a small recipe of oscillators, filtered noise and grains.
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

  /** Live current: a mains buzz and its sizzle, stuttering together as the arc wanders. */
  arc(g, { f = 100, bright = 3000, to } = {}) {
    const out = this.gain(g, to), wander = this.gain(0.55, out); this.hiss('lowpass', 13, 0.7, 26, { to: wander.gain });
    const buzz = this.drive(4, this.filter('bandpass', bright * 0.28, 0.5, this.gain(0.6, wander))); for (const [k, a] of [[1, 0.5], [1.007, 0.4], [2, 0.35]]) this.tone(f * k, a, { type: 'sawtooth', to: buzz });
    const teeth = this.gain(0.35, wander); this.tone(f, 0.65, { type: 'sawtooth', to: teeth.gain }); this.hiss('bandpass', bright, 0.45, 2.2, { to: teeth });      // the sizzle opens and shuts with every cycle of the buzz
    this.tone(f / 2, 0.12, { to: out });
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
  step: [0.26, 0.15, (k) => { const f = 1 + 0.25 * k.r(), t = 0.02 + 0.02 * k.r(); k.tone([[0, 92 * f], [0.09, 44]], [[0, 0.001], [0.006, 0.42], [0.13, 0.001]]); k.hiss('lowpass', 480, 0.7, [[0, 1.4], [0.09, 0.001]]); k.hiss('bandpass', [[0, 1500 * f], [0.2, 900 * f]], 0.8, [[0, 0.001], [t, 0.001], [t + 0.03, 1.1], [t + 0.07, 0.45], [t + 0.1, 0.8], [0.24, 0.001]]); }, 6],      // a thud, then talons dragging on stone
  flap: [0.62, 0.34, (k) => { const f = 1 + 0.2 * k.r(); k.hiss('bandpass', [[0, 260 * f], [0.16, 720 * f], [0.6, 180]], 0.8, [[0, 0.001], [0.13, 1], [0.24, 0.45], [0.6, 0.001]]); k.hiss('lowpass', 210, 0.7, [[0, 0.001], [0.12, 1.6], [0.45, 0.001]], { brown: true }); k.grains({ rate: 130, f: [1200, 3600], len: [0.004, 0.012], noise: 0.95, gain: 0.12, from: 0.05, till: 0.34 }); }, 3],
  dash: [0.55, 0.50, (k) => { k.hiss('bandpass', [[0, 380], [0.09, 2100], [0.5, 320]], 1.1, [[0, 0.02], [0.07, 1.2], [0.2, 0.4], [0.53, 0.001]]); k.hiss('lowpass', [[0, 500], [0.4, 120]], 0.7, [[0, 0.02], [0.05, 1.8], [0.4, 0.001]], { brown: true }); k.crackle((t) => 260 * Math.exp(-t * 6), 0.25); }, 2],
  land: [0.5, 0.45, (k) => { k.tone([[0, 120], [0.12, 46]], [[0, 0.6], [0.24, 0.001]]); k.hiss('bandpass', [[0, 1100], [0.3, 320]], 0.7, [[0, 1.2], [0.1, 0.4], [0.42, 0.001]]); k.grains({ rate: 80, f: [1300, 3600], len: [0.002, 0.008], gain: 0.35, till: 0.2 }); }, 2],
  launch: [1.7, 0.80, (k) => { k.boom(1, 1.0, 3200); k.crack(0.5); k.hiss('bandpass', [[0, 300], [0.5, 1500], [1.6, 500]], 0.7, [[0, 0.05], [0.25, 0.7], [1.6, 0.001]]); k.crackle((t) => 220 * Math.exp(-t * 2.4), 0.5); }],
  launchBig: [2.6, 1.0, (k) => { k.boom(1.5, 2.1, 4200); k.crack(0.8, 0.5); k.tone([[0, 70], [0.6, 240], [2.3, 90]], [[0, 0.2], [0.3, 0.4], [2.4, 0.001]], { type: 'sawtooth', wob: [31, 22], to: k.filter('lowpass', 900) }); k.hiss('bandpass', [[0, 260], [0.6, 1700], [2.4, 420]], 0.7, [[0, 0.05], [0.35, 0.8], [2.4, 0.001]]); k.crackle((t) => 320 * Math.exp(-t * 1.8), 0.6); }],
  swoop: [0.9, 0.45, (k) => { k.hiss('bandpass', [[0, 300], [0.25, 700], [0.85, 2600]], 1.6, [[0, 0.02], [0.3, 0.5], [0.75, 1], [0.89, 0.001]]); k.tone([[0, 520], [0.85, 1250]], [[0, 0.001], [0.5, 0.05], [0.88, 0.001]], { wob: [38, 60] }); }],
  smash: [2.8, 1.0, (k) => { k.boom(1.7, 2.2, 3600, 1.1); k.crack(0.9, 0.5); k.grains({ rate: (t) => 150 * Math.exp(-t * 2.2), f: [220, 1500], len: [0.006, 0.03], noise: 0.6, gain: 0.7, from: 0.04 }); k.tone([[0, 95], [2, 38]], [[0, 0.4], [2.4, 0.001]], { type: 'sawtooth', wob: [27, 20], to: k.filter('lowpass', 700) }); }],
  primed: [0.7, 0.30, (k) => { k.arc([[0, 0.05], [0.1, 1], [0.65, 0.001]], { f: 120 }); for (const f of [165, 247, 330]) k.tone([[0, f * 0.8], [0.09, f]], [[0, 0.001], [0.08, 0.35], [0.65, 0.001]], { type: 'triangle' }); }],
  // his fire, lightning and the purple mix of both
  fireShot: [0.7, 0.46, (k) => { k.tone([[0, 180], [0.22, 50]], [[0, 0.42], [0.34, 0.001]]); k.hiss('bandpass', [[0, 330], [0.07, 780], [0.65, 150]], 0.7, [[0, 0.05], [0.04, 1.2], [0.24, 0.4], [0.68, 0.001]]); k.crackle((t) => 160 * Math.exp(-t * 6), 0.35); }, 3],
  boltShot: [0.6, 0.42, (k) => { k.tone([[0, 1900], [0.06, 660], [0.36, 80]], [[0, 0.5], [0.12, 0.32], [0.42, 0.001]], { type: 'sawtooth', wob: [62, 200], to: k.filter('lowpass', 4200) }); k.crack(0.8, 0.22); k.tone([[0, 140], [0.16, 42]], [[0, 0.4], [0.22, 0.001]]); }, 3],
  fireHit: [1.0, 0.55, (k) => { k.boom(1.35, 0.85, 1600); k.crackle((t) => 200 * Math.exp(-t * 4), 0.5); }, 3],
  boltHit: [0.9, 0.52, (k) => { k.crack(1.2, 0.32); k.boom(1.0, 0.6, 2700, 0.6); k.grains({ rate: (t) => 200 * Math.exp(-t * 5), f: [1200, 4200], len: [0.001, 0.007], gain: 0.4 }); }, 3],
  purpleShot: [1.1, 0.70, (k) => { k.tone([[0, 210], [0.3, 40]], [[0, 0.8], [0.6, 0.001]]); k.arc([[0, 1], [0.15, 0.6], [0.7, 0.001]], { f: 82 }); k.crack(0.8, 0.25); k.hiss('bandpass', [[0, 300], [0.1, 1000], [1, 160]], 0.7, [[0, 0.05], [0.06, 1.3], [0.4, 0.4], [1.05, 0.001]]); }],
  sweep: [1.5, 0.62, (k) => { const d = k.drive(2, k.gain(0.8)); k.hiss('lowpass', [[0, 180], [0.22, 1700], [1.4, 160]], 0.6, [[0, 0.02], [0.14, 1.7], [0.6, 0.9], [1.45, 0.001]], { brown: true, to: d }); k.hiss('bandpass', [[0, 270], [0.25, 1100], [1.4, 260]], 0.8, [[0, 0.02], [0.12, 0.7], [1.3, 0.001]]); k.tone([[0, 78], [0.9, 34]], [[0, 0.8], [1.0, 0.001]]); k.crackle((t) => 60 + 220 * Math.exp(-t * 2), 0.5); }],
  smite: [3.2, 1.0, (k) => { k.crack(1.5, 0.6); k.boom(1.6, 1.8, 4000, 0.85); k.hiss('lowpass', [[0, 620], [3, 95]], 0.6, [[0, 0.02], [0.2, 0.9], [0.5, 0.5], [0.8, 0.8], [1.5, 0.35], [3.1, 0.001]], { brown: true }); }],
  purple: [3.0, 1.0, (k) => { k.boom(1.8, 2.4, 4600, 1.2); k.crack(1, 0.6); k.tone([[0, 150], [0.4, 62], [2.4, 40]], [[0, 0.6], [0.6, 0.35], [2.6, 0.001]], { type: 'sawtooth', wob: [23, 26], to: k.filter('lowpass', 800) }); k.crackle((t) => 340 * Math.exp(-t * 1.9), 0.7); }],
  zap: [0.26, 0.05, (k) => { const l = 0.08 + 0.13 * k.r(); k.arc([[0, 0.001], [0.008, 1], [l * 0.6, 0.6], [l, 0.001]], { bright: 2600 + 900 * k.r() }); }, 5],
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
  // water: something falls into it, a drop, a jet of it, the heron's cry, and lightning running over it
  splash: [0.9, 0.42, (k) => { const p = 1 + 0.25 * k.r(); k.hiss('bandpass', [[0, 900 * p], [0.08, 2100 * p], [0.8, 700]], 0.6, [[0, 0.001], [0.015, 1.3], [0.12, 0.5], [0.8, 0.001]]); k.hiss('lowpass', [[0, 700], [0.3, 200]], 0.7, [[0, 0.9], [0.18, 0.001]], { brown: true }); k.grains({ rate: (t) => 90 * Math.exp(-t * 4), f: [500, 2200], len: [0.01, 0.04], noise: 0, bend: 1.6, gain: 0.35, till: 0.8 }); }],
  drip: [0.5, 0.20, (k) => { const f = 900 * (1 + 0.35 * k.r()); k.tone([[0, f], [0.03, f * 0.8], [0.09, f * 1.9]], [[0, 0.001], [0.01, 0.6], [0.16, 0.001]]); k.tone(f * 2.7, [[0, 0.2], [0.05, 0.001]]); }],
  gush: [1.6, 0.42, (k) => { k.hiss('bandpass', [[0, 500], [0.2, 1500], [1.4, 900]], 0.5, [[0, 0.001], [0.12, 1.3], [1.0, 0.8], [1.55, 0.001]]); k.hiss('lowpass', 420, 0.7, [[0, 0.001], [0.15, 1.2], [1.5, 0.001]], { brown: true }); k.grains({ rate: (t) => 70 * Math.exp(-t), f: [350, 1500], len: [0.01, 0.05], noise: 0.2, bend: 1.5, gain: 0.4, till: 1.4 }); }],
  heron: [1.9, 0.60, (k) => { const p = 1 + 0.08 * k.r(); k.voice([[0, 210 * p], [0.12, 420 * p], [0.7, 350 * p], [1.6, 170 * p]], [[0, 0.001], [0.06, 1], [0.8, 0.7], [1.7, 0.001]], { formants: [[900, 3, 1], [2100, 4, 0.8], [3300, 5, 0.4]], rough: 44, depth: 0.8, breath: 0.9 }); for (const [m, g] of [[1, 0.16], [1.498, 0.10], [2.76, 0.06]]) k.tone(880 * p * m, [[0, 0.001], [0.05, g], [1.8, 0.001]]); }],
  shock: [1.1, 0.50, (k) => { k.crack(0.9, 0.3); k.arc([[0, 1.2], [0.2, 0.7], [1.0, 0.001]], { f: 96 }); k.hiss('bandpass', [[0, 3200], [0.5, 1200], [1, 700]], 0.7, [[0, 0.8], [0.15, 0.35], [1.0, 0.001]]); }],
  poof: [1.1, 0.8, (k) => { const p = 1 + 0.15 * k.r(); k.boom(0.55, 0.35, 900 * p, 0.7); k.hiss('lowpass', [[0, 900 * p], [0.07, 3200 * p], [0.9, 260]], 0.7, [[0, 0.001], [0.03, 1.5], [0.16, 0.7], [1.05, 0.001]]); k.hiss('bandpass', [[0, 500], [0.8, 1500]], 1.4, [[0, 0.001], [0.12, 0.35], [0.85, 0.001]]); }, 3],      // a cloud where an enemy was
  glassBreak: [3.2, 1.0, (k) => { k.boom(1.2, 1.2, 2200, 0.8); k.hiss('bandpass', [[0, 2200], [0.5, 900]], 0.6, [[0, 1.6], [0.06, 0.7], [0.5, 0.001]]); k.grains({ rate: (t) => 420 * Math.exp(-t * 2.4), f: [350, 3000], len: [0.004, 0.03], noise: 0.72, gain: 0.95 }); k.grains({ rate: (t) => (t < 0.5 ? 0.5 : 90 * Math.exp(-(t - 0.5) * 1.8)), f: [260, 1500], len: [0.006, 0.03], noise: 0.7, gain: 0.8, from: 0.4 }); }],
  // the jade lions
  bite: [0.4, 0.55, (k) => { k.hiss('bandpass', [[0, 300], [0.08, 1000], [0.12, 500]], 1, [[0, 0.05], [0.07, 0.6], [0.13, 0.001]]); k.tone([[0, 240], [0.09, 240], [0.16, 85]], [[0, 0.001], [0.088, 0.001], [0.094, 1], [0.2, 0.001]]); k.hiss('bandpass', 1250, 0.8, [[0, 0.001], [0.088, 0.001], [0.094, 1.4], [0.13, 0.2], [0.24, 0.001]]); }, 2],      // stone jaws shutting
  jade: [0.7, 0.42, (k) => { for (const [f, g] of [[430, 0.6], [1010, 0.35], [1730, 0.15]]) k.tone(f * (1 + 0.08 * k.r()), [[0, g], [0.08, g * 0.3], [0.5, 0.001]]); k.hiss('bandpass', 900, 0.7, [[0, 1.4], [0.05, 0.001]]); k.tone([[0, 190], [0.08, 80]], [[0, 0.8], [0.12, 0.001]]); }, 3],
  // the stained glass ghost: heavy leaded panes and a breath through them, nothing that chimes
  glassHit: [0.6, 0.46, (k) => { const p = 1 + 0.2 * k.r(); k.tone([[0, 260 * p], [0.09, 120 * p]], [[0, 0.8], [0.14, 0.001]]); k.hiss('bandpass', 1400 * p, 0.8, [[0, 1.5], [0.035, 0.35], [0.2, 0.001]]); k.grains({ rate: (t) => 170 * Math.exp(-t * 9), f: [600, 2400], len: [0.004, 0.02], noise: 0.7, gain: 0.7 }); }, 3],
  glassStir: [3.4, 0.42, (k) => { k.grains({ rate: (t) => 12 + 70 * Math.min(1, t / 1.6) * Math.exp(-Math.max(0, t - 1.8) * 1.6), f: [320, 1700], len: [0.008, 0.035], noise: 0.75, gain: 0.55 }); k.hiss('bandpass', [[0, 220], [1.8, 620], [3.3, 260]], 1.4, [[0, 0.001], [1.6, 1.1], [3.3, 0.001]]); k.hiss('lowpass', [[0, 90], [1.8, 260], [3.3, 90]], 0.8, [[0, 0.02], [1.5, 1.8], [3.3, 0.001]], { brown: true }); }],
  ghostWail: [2.4, 0.40, (k) => { const p = 1 + 0.12 * k.r(), f = [[0, 150 * p], [0.5, 220 * p], [2.3, 140 * p]]; for (const [m, g] of [[1, 0.5], [1.007, 0.4], [1.5, 0.22]]) k.tone(f.map(([t, q]) => [t, q * m]), [[0, 0.001], [0.45, g], [1.2, g * 0.7], [2.35, 0.001]], { type: 'triangle', wob: [4.6, 5], to: k.filter('lowpass', 1100) }); for (const [q, w, g] of [[420, 5, 1.6], [900, 6, 0.8], [1900, 5, 0.3]]) k.hiss('bandpass', [[0, q * 0.8], [0.5, q * 1.15], [2.3, q * 0.75]], w, [[0, 0.001], [0.4, g], [1.3, g * 0.6], [2.35, 0.001]]); }, 2],
  // the chandelier spiders
  chain: [1.3, 0.50, (k) => { k.grains({ rate: (t) => 14 + 60 * Math.min(1, t * 2.5) * Math.exp(-t * 0.8), f: [700, 3200], len: [0.006, 0.03], noise: 0.45, gain: 0.8, till: 1.1 }); k.hiss('bandpass', [[0, 300], [0.6, 520], [1.25, 260]], 1.6, [[0, 0.05], [0.4, 0.7], [1.25, 0.001]], { brown: true }); k.tone([[0, 150], [0.5, 205], [1.2, 140]], [[0, 0.001], [0.3, 0.12], [1.2, 0.001]], { type: 'sawtooth', wob: [11, 30], to: k.filter('bandpass', 620, 2) }); }, 2],      // links grinding under a weight
  chandelier: [2.6, 0.90, (k) => { k.boom(1.1, 0.9, 1700, 0.9); for (const [f, g] of [[196, 0.5], [311, 0.35], [523, 0.22], [847, 0.12]]) k.tone(f * (1 + 0.06 * k.r()), [[0, g], [0.12, g * 0.4], [1.3, 0.001]], { type: 'triangle' }); k.grains({ rate: (t) => 300 * Math.exp(-t * 2.6), f: [600, 4200], len: [0.004, 0.03], noise: 0.6, gain: 0.8 }); }, 2],
  hiss: [0.9, 0.42, (k) => { const p = 1 + 0.2 * k.r(); k.hiss('bandpass', [[0, 1700 * p], [0.2, 3100 * p], [0.85, 1500 * p]], 1.1, [[0, 0.001], [0.08, 1], [0.35, 0.6], [0.87, 0.001]]); k.grains({ rate: 95, f: [420, 1500], len: [0.003, 0.012], noise: 0.4, gain: 0.45, from: 0.03, till: 0.7 }); }, 3],
  skitter: [0.22, 0.24, (k) => { for (let i = 0; i < 4; i++) { const t = 0.004 + i * 0.03 + 0.012 * k.r(), f = 1500 + 1300 * k.r(); k.tone([[0, f], [t + 0.03, f * 0.7]], [[0, 0.001], [t, 0.001], [t + 0.002, 0.5], [t + 0.03, 0.001]], { type: 'triangle' }); } k.hiss('bandpass', 2600, 0.9, [[0, 0.5], [0.12, 0.25], [0.2, 0.001]]); }, 5],      // eight metal feet on marble
  // the bell tower: everything in it is cast bronze, and a bell is a hum, a few partials that are not quite in tune, and the knock that woke it
  ding: [1.9, 0.30, (k) => { const f = 760 * (1 + 0.12 * k.r()); for (const [m, g, l] of [[0.5, 0.25, 1.7], [1, 0.6, 1.4], [1.19, 0.3, 1.0], [1.51, 0.22, 0.8], [2.0, 0.4, 0.7], [2.74, 0.18, 0.4], [4.1, 0.10, 0.2]]) k.tone(f * m, [[0, g], [l * 0.3, g * 0.35], [l, 0.001]]); k.hiss('bandpass', 3400, 1.2, [[0, 0.5], [0.02, 0.001]]); }, 3],
  toll: [5.2, 0.95, (k) => { const f = 98; for (const [m, g, l] of [[0.5, 0.55, 5], [0.503, 0.3, 5], [1, 0.6, 3.8], [1.006, 0.35, 3.6], [1.19, 0.42, 2.8], [1.5, 0.22, 2.0], [2.0, 0.40, 2.2], [2.52, 0.2, 1.3], [3.01, 0.16, 1.0], [4.17, 0.12, 0.6], [5.43, 0.07, 0.35]]) k.tone(f * m, [[0, g * 0.4], [0.012, g], [l * 0.3, g * 0.38], [l, 0.001]]); k.boom(1.1, 0.5, 1300, 0.5); k.hiss('bandpass', 1500, 0.9, [[0, 1.1], [0.05, 0.2], [0.14, 0.001]]); }],
  clank: [0.8, 0.45, (k) => { const p = 1 + 0.25 * k.r(); for (const [f, g, l] of [[310, 0.7, 0.35], [517, 0.5, 0.28], [893, 0.35, 0.2], [1460, 0.22, 0.12], [2290, 0.12, 0.08]]) k.tone(f * p, [[0, g], [l * 0.4, g * 0.3], [l, 0.001]], { type: 'triangle' }); k.hiss('bandpass', 1900, 0.8, [[0, 1.3], [0.03, 0.3], [0.12, 0.001]]); }, 3],
  // the Foundry: bronze that sets, bubbles and falls, the crane that tips it, and a hammer on something that rings
  forgeQuench: [1.8, 0.55, (k) => { const p = 1 + 0.15 * k.r(); k.hiss('bandpass', [[0, 5200 * p], [0.3, 3400 * p], [1.7, 1500]], 0.7, [[0, 0.02], [0.02, 1.5], [0.25, 0.7], [1.75, 0.001]]); k.hiss('lowpass', [[0, 900], [0.6, 260]], 0.7, [[0, 1], [0.5, 0.001]], { brown: true }); k.grains({ rate: (t) => 130 * Math.exp(-t * 2.4), f: [1800, 6200], len: [0.002, 0.012], noise: 0.3, gain: 0.45 }); }, 2],
  forgeBlub: [0.9, 0.42, (k) => { const p = 1 + 0.25 * k.r(); k.tone([[0, 62 * p], [0.12, 128 * p], [0.3, 78 * p]], [[0, 0.001], [0.05, 0.9], [0.32, 0.001]]); k.grains({ rate: (t) => 34 * Math.exp(-t * 3), f: [110, 420], len: [0.03, 0.09], noise: 0.05, bend: 1.7, gain: 0.8 }); k.hiss('lowpass', [[0, 600], [0.5, 180]], 0.7, [[0, 0.05], [0.06, 0.7], [0.6, 0.001]], { brown: true }); }, 3],
  forgePour: [2.0, 0.7, (k) => { k.boom(1.2, 0.8, 900); k.hiss('bandpass', [[0, 420], [0.4, 700], [1.9, 260]], 0.6, [[0, 0.2], [0.08, 1.3], [0.9, 0.7], [1.95, 0.001]], { brown: true }); k.hiss('bandpass', 3600, 0.7, [[0, 0.7], [0.4, 0.25], [1.6, 0.001]]); k.grains({ rate: (t) => 70 * Math.exp(-t * 1.6), f: [120, 620], len: [0.02, 0.07], noise: 0.2, bend: 1.5, gain: 0.6 }); }, 2],
  forgeCrane: [1.8, 0.45, (k) => { for (let i = 0; i < 9; i++) { const t = i * 0.15 + 0.03 * k.r(); for (const [f, g] of [[640, 0.35], [1130, 0.2], [1870, 0.1]]) k.tone(f * (1 + 0.06 * k.r()), [[t, 0.001], [t + 0.004, g], [t + 0.09, 0.001]], { type: 'triangle' }); } k.tone([[0, 92], [0.9, 118], [1.7, 84]], [[0, 0.001], [0.2, 0.22], [1.4, 0.16], [1.75, 0.001]], { type: 'sawtooth', to: k.filter('lowpass', 700) }); }, 2],
  forgeAnvil: [2.4, 0.75, (k) => { const p = 1 + 0.10 * k.r(); for (const [f, g, l] of [[412, 0.55, 1.3], [418, 0.30, 1.2], [1090, 0.42, 1.6], [2075, 0.30, 1.1], [3310, 0.16, 0.6], [5020, 0.08, 0.3]]) k.tone(f * p, [[0, g], [l * 0.3, g * 0.3], [l, 0.001]]); k.boom(1.2, 0.5, 1500, 0.4); k.hiss('bandpass', 2600, 0.8, [[0, 1.5], [0.03, 0.3], [0.1, 0.001]]); }, 3],
  tick: [0.16, 0.24, (k) => { const p = 1 + 0.1 * k.r(); k.tone([[0, 1150 * p], [0.03, 760 * p]], [[0, 0.7], [0.05, 0.001]], { type: 'triangle' }); k.tone(290 * p, [[0, 0.6], [0.09, 0.001]]); k.hiss('bandpass', 2800, 1.2, [[0, 1.0], [0.012, 0.15], [0.05, 0.001]]); }, 2],
  brass: [2.2, 0.95, (k) => { k.boom(0.8, 0.5, 1500, 0.7); for (let i = 0; i < 9; i++) { const f = 240 * Math.pow(2, 3 * k.r()), t = 0.01 + 0.5 * k.r() ** 2, l = 0.2 + 0.5 * k.r(); k.tone(f, [[0, 0.001], [t, 0.001], [t + 0.004, 0.4], [t + l, 0.001]], { type: 'triangle' }); } k.grains({ rate: (t) => 170 * Math.exp(-t * 2.6), f: [500, 3000], len: [0.01, 0.06], noise: 0.3, gain: 0.9 }); }, 2],      // a body of bronze in pieces on the floor
  // the glasshouse: dry leaves, thorns going into something, wings of felt, and a stag of wood
  rustle: [0.9, 0.36, (k) => { const p = 1 + 0.25 * k.r(); k.hiss('bandpass', [[0, 2600 * p], [0.3, 4200 * p], [0.85, 2200]], 0.7, [[0, 0.001], [0.06, 0.8], [0.2, 0.3], [0.34, 0.7], [0.88, 0.001]]); k.grains({ rate: (t) => 160 * Math.exp(-t * 2.4), f: [1400, 5200], len: [0.002, 0.012], noise: 0.85, gain: 0.7 }); }, 3],
  thorns: [0.5, 0.42, (k) => { const p = 1 + 0.2 * k.r(); k.hiss('bandpass', [[0, 1800 * p], [0.1, 3400 * p], [0.45, 900]], 1.2, [[0, 0.02], [0.05, 1], [0.48, 0.001]]); k.grains({ rate: (t) => 90 * Math.exp(-t * 6), f: [400, 1600], len: [0.004, 0.014], noise: 0.4, gain: 0.9 }); }, 2],
  flutter: [0.7, 0.34, (k) => { const p = 1 + 0.2 * k.r(); for (let i = 0; i < 7; i++) { const t = i * 0.085; k.hiss('bandpass', 620 * p + 60 * i, 0.9, [[0, 0.001], [t + 0.001, 0.001], [t + 0.03, 0.9 - 0.1 * i], [t + 0.08, 0.001]]); } }, 3],
  stag: [1.6, 0.55, (k) => { const p = 1 + 0.12 * k.r(); k.voice([[0, 70 * p], [0.25, 128 * p], [0.9, 96 * p], [1.5, 52 * p]], [[0, 0.001], [0.1, 0.9], [0.9, 0.6], [1.55, 0.001]], { formants: [[340, 2, 1], [820, 3, 0.7], [1700, 4, 0.25]], rough: 31, depth: 0.7, breath: 0.9 }); k.grains({ rate: (t) => 60 * Math.exp(-t), f: [250, 1100], len: [0.006, 0.03], noise: 0.5, gain: 0.5, till: 1.3 }); }, 2],
  // the sky
  thunder: [5.5, 0.55, (k) => { const pts = [[0, 0.001]]; let t = 0.1; while (t < 3.4) { pts.push([t, 0.35 + 0.9 * k.r() * Math.exp(-t * 0.4)]); t += 0.12 + 0.4 * k.r(); pts.push([t, 0.12 * Math.exp(-t * 0.3) + 0.02]); t += 0.08 + 0.2 * k.r(); } pts.push([5.4, 0.001]); k.hiss('lowpass', [[0, 420], [1.5, 230], [5.4, 90]], 0.6, pts, { brown: true, to: k.drive(1.6) }); }, 3],
};

/** Beds that play all the time, silent until the game turns them up. These wrap without a seam. [seconds, loudness, recipe, channels] */
const LOOPS = {
  fire: [4, 0.40, (k) => { k.hiss('lowpass', 360, 0.6, 1.1, { brown: true }); k.hiss('bandpass', 720, 0.7, 0.10); k.crackle(42, 0.6, [600, 3400]); }],
  bolt: [4, 0.34, (k) => { k.arc(1); k.arc(0.35, { f: 150, bright: 4200 }); }],
  hum: [4, 0.40, (k) => { const f = k.filter('lowpass', 620); for (const [q, g] of [[55, 0.5], [55.75, 0.5], [110.5, 0.25], [165, 0.14]]) k.tone(q, g, { type: 'sawtooth', to: f, wob: [5, 1.5] }); k.arc(0.5, { f: 82, bright: 2200 }); }],
  bile: [3, 0.40, (k) => { k.grains({ rate: 38, f: [180, 800], len: [0.015, 0.05], noise: 0, bend: 0.5, gain: 0.7 }); k.hiss('bandpass', 700, 0.8, 0.22); k.hiss('lowpass', 200, 0.7, 0.8, { brown: true }); }],
  rush: [5, 0.42, (k) => { k.hiss('bandpass', 640, 0.5, 0.6); k.hiss('lowpass', 420, 0.6, 1.2, { brown: true }); }],
  wind: [14, 0.16, (k) => { for (const [f, q, g, w] of [[260, 1.6, 0.9, 0.11], [520, 3, 0.4, 0.17], [900, 5, 0.12, 0.23]]) { const a = k.gain(g * 0.6), b = k.filter('bandpass', f, q, a), l = k.ac.createOscillator(); l.frequency.value = w; l.connect(k.gain(g * 0.4, a.gain)); l.connect(k.gain(f * 0.35, b.frequency)); l.start(); k.hiss('allpass', 1000, 0.7, 1.6, { to: b }); } }, 2],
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

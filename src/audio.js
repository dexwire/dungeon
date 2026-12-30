import * as THREE from 'three';
import { renderAll, hall } from './sounds.js';
import { RUNS } from './runs.js';
import { ORDER } from './scenes.js';

// every piece is three layers, always playing together: loudness of each
const SCORE = { calm: 0.30, drive: 0.42, full: 0.56 }, PAD = 0.25, PRELUDE = 5.6, CHANGE = 1.6;      // seconds of the opening chord before the first piece begins, and of the old piece before a new one does
// the pieces in assets/music and how many seconds each lasts; then one row for each place, with a piece for each of its four levels
const PIECES = { vigil: 66, 'pange-lingua': 66, lament: 62, 'mirror-waltz': 64 }, [VIGIL, PANGE, LAMENT, WALTZ] = Object.keys(PIECES);
const PLACES = [
  [VIGIL, PANGE, LAMENT, VIGIL], [PANGE, LAMENT, VIGIL, PANGE], [LAMENT, WALTZ, PANGE, LAMENT], [WALTZ, VIGIL, LAMENT, WALTZ],      // cathedral, library, cloister, glasshouse
  [VIGIL, LAMENT, PANGE, VIGIL], [LAMENT, PANGE, WALTZ, LAMENT], [PANGE, WALTZ, VIGIL, PANGE], [WALTZ, VIGIL, PANGE, WALTZ],      // foundry, bell tower, observatory, mirrors
];
// recordings of real animals, cut to length by tools/voices/build.py: loudness, then one file for each take
const VOICES = {
  lionRoar: [1, 'lion-roar-1', 'lion-roar-2'], lionSnap: [0.8, 'lion-snap-1', 'lion-snap-2'], lionGrowl: [0.5, 'lion-growl-1', 'lion-growl-2', 'lion-growl-3'], lionDying: [0.8, 'lion-dying'],
  hurt: [0.6, 'owl-hurt-1', 'owl-hurt-2', 'owl-hurt-3'], down: [0.65, 'owl-down'], revive: [0.45, 'owl-revive'],
  page: [0.14, 'page-1', 'page-2'], book: [0.4, 'book'], bell: [0.32, 'bell'],
};
// how each small enemy sounds next to the big gargoyle: pitch, loudness and any sounds of its own
const KINDS = {
  imp: { size: 0.6, rate: 1.45, gain: 0.5 },
  lion: { size: 1, rate: 1, gain: 0.6, wake: 'lionRoar', roar: 'lionRoar', lionRoar: 'lionSnap', growl: 'lionGrowl', grunt: 'lionGrowl', groan: 'lionDying', swipe: 'bite', chip: 'jade' },
  spider: { size: 0.8, rate: 1, gain: 0.8, wake: 'chain', crumble: 'chain', crash: 'chandelier', screech: 'chain', roar: 'hiss', growl: 'hiss', grunt: 'hiss', groan: 'hiss', lionRoar: 'hiss', stomp: 'skitter', chip: 'glassHit', poof: 'glassBreak', spit: 'fireShot' },
  greatlion: { size: 2.6, rate: 0.78, gain: 1.5, wake: 'lionRoar', roar: 'lionRoar', lionRoar: 'lionSnap', growl: 'lionGrowl', grunt: 'lionGrowl', groan: 'lionDying', swipe: 'bite' },
  // on, let: further sounds as a state begins, or as the blow in it lands: { state: [name, how] }
  ...Object.assign({}, ...RUNS.map((r) => r.sounds)),
};

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const STEPS = 5, NEAR = 7;                                              // volume steps; metres from the camera before sounds start to fade
const HIT = { fire: 'fireHit', bolt: 'boltHit', both: 'purple', bile: 'bileHit', glass: 'glassHit', ink: 'bileHit', page: 'page', gilt: 'fireHit', water: 'splash', star: 'glassHit', sun: 'fireHit', frost: 'glassHit', thorn: 'thorns', pollen: 'poof' };
const OWL_STEP = 0.03, FOE_STEP = 0.02, DOWNBEAT = 0.12;                // where in each loop a foot lands and a wing starts down
const turn = (x) => ((x % 1) + 1) % 1;
/** Whether a looping clock went past `at` or half a turn after it (or only `at`, with n = 1). */
const passed = (a, b, at, n = 2) => a !== undefined && a !== b && (Math.floor(turn(a - at) * n) !== Math.floor(turn(b - at) * n) || Math.abs(turn(a - at) - turn(b - at)) > 0.5);

/**
 * Watches the game and plays what it hears. The game itself knows nothing about sound:
 * each frame, `follow` compares the hero, the gargoyle and the effects with the frame before.
 */
export class Audio {
  constructor() {
    this.sounds = {}; this.loops = {}; this.live = 0; this.lastAt = {}; this.seen = new WeakSet(); this.was = {}; this.foes = new WeakMap(); this.bossUp = this.fightUp = 0; this.asked = 0; this.waiting = 0;
    this.p = new THREE.Vector3(); this.side = new THREE.Vector3(); this.ear = new THREE.Vector3();
    let v = NaN; try { v = parseInt(localStorage.getItem('volume'), 10); } catch { /* storage blocked */ }
    this.level = v >= 0 && v <= STEPS ? v : 4; this.before = this.level || 4; this.onChange = () => {};
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return;
    const ac = this.ac = new AC({ latencyHint: 'interactive' });
    // everything meets in a limiter, so stacked explosions never distort
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 12; limit.knee.value = 6; limit.attack.value = 0.002; limit.release.value = 0.18;
    this.master = ac.createGain(); this.master.gain.value = this._gain(); this.mix = ac.createGain(); this.mix.connect(limit).connect(this.master).connect(ac.destination);
    this.room = ac.createConvolver(); this.room.buffer = hall(ac); const wet = ac.createGain(); wet.gain.value = 0.5; this.room.connect(wet).connect(this.mix);
    // browsers keep a page silent until the player clicks, taps or types
    const wake = () => this.wake(); for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) ac.suspend().catch(() => {}); else if (this.started) this.wake(); });
    this.ready = Promise.all([this._voices(), renderAll(ac.sampleRate, (name, s) => { this.sounds[name] = s; if (s.loop) this._loop(name, s); })]).then(() => this._score()).catch((e) => console.error('The sound did not load.', e));
  }

  async _load(path) { const r = await fetch(`assets/${path}.mp3`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${path}: ${r.status}`); return this.ac.decodeAudioData(await r.arrayBuffer()); }

  /** A voice that fails to load stays silent; everything else still plays. */
  async _voices() {
    await Promise.all(Object.entries(VOICES).map(async ([name, [gain, ...files]]) => { this.sounds[name] = { gain, takes: await Promise.all(files.map((f) => this._load(`voices/${f}`))) }; })).catch((e) => console.error('The voices did not load.', e));
  }

  async _score() { this.sounds.opening = { gain: 0.45, takes: [await this._load('music/opening')] }; }

  /** Fetches the piece for a level. What is playing goes on until it is here. */
  async _piece(level) {
    const i = Math.max(0, ORDER.indexOf(level)), name = PLACES[Math.floor(i / 4) % PLACES.length][i % 4]; if (name === this.wanted) return; this.wanted = name; this.tracks = null;
    try { const layers = await Promise.all(Object.keys(SCORE).map((n) => this._load(`music/${name}/${n}`))); if (this.wanted === name) this.tracks = { name, layers }; } catch (e) { console.error('The music did not load.', e); }
  }

  /** The first time, once the browser lets sound through: the opening chord, and the piece out of its echo. Later pieces come in as the one before dies away. */
  _begin() {
    const ac = this.ac, { name, layers } = this.tracks, now = ac.currentTime, start = now + (this.scored ? CHANGE : PRELUDE); this.tracks = null; if (!this.scored) this.play('opening', null, { wet: 0, vary: 0 });
    Object.keys(SCORE).forEach((n, i) => {      // the files repeat a little of themselves at both ends, so this loops cleanly inside them
      const old = this.loops[n]; if (old) { old.g.gain.setTargetAtTime(0, now, 0.7); old.src.stop(now + 6); }
      const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = layers[i]; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + PIECES[name]; g.gain.value = 0; src.connect(g).connect(this.mix); src.start(start, PAD); this.loops[n] = { src, g, base: SCORE[n] };
    });
    this.scored = true; this.playing = name; this.mood = null;
  }

  // ---------------------------------------------------------------- switching on, and volume
  get on() { return this.ac?.state === 'running'; }
  wake() { if (!this.ac || this.on || document.hidden) return; this.ac.resume().then(() => { this.started = true; }).catch(() => {}); }

  /** Controller buttons do not count as a click in every browser. True once one has been tried without success. */
  padWake(anyDown, dt) {
    if (!this.ac || this.on) { this.waiting = 0; return false; }
    this.asked -= dt; if (anyDown && this.asked <= 0) { this.asked = 0.5; this.wake(); } if (anyDown || this.waiting) this.waiting += dt;
    return this.waiting > 0.8;
  }

  _gain() { return Math.pow(this.level / STEPS, 1.7); }
  setLevel(v) {
    this.level = clamp(v, 0, STEPS); if (this.level) this.before = this.level; try { localStorage.setItem('volume', this.level); } catch { /* storage blocked */ }
    this.master?.gain.setTargetAtTime(this._gain(), this.ac.currentTime, 0.03); this.onChange(this.level);
  }
  nudge(by) { this.setLevel(this.level + by); }
  mute() { this.setLevel(this.level ? 0 : this.before); }

  // ---------------------------------------------------------------- playing
  /** at: where in the world, or nothing for a sound that is not in a place. */
  play(name, at = null, { gain = 1, rate = 1, delay = 0, wet = 0.35, gap = 0.04, vary = 0.05 } = {}) {
    const s = this.sounds[name], ac = this.ac; if (!s || !this.on || !this.level || this.live > 36) return;
    const now = ac.currentTime; if (now - (this.lastAt[name] ?? -9) < gap) return; this.lastAt[name] = now;
    const src = ac.createBufferSource(), g = ac.createGain(), pan = ac.createStereoPanner?.(); let far = 1, tail = g;
    src.buffer = s.takes[Math.floor(Math.random() * s.takes.length)]; src.playbackRate.value = rate * (1 + vary * (2 * Math.random() - 1)); src.connect(g);
    if (at) { const [k, x] = this._place(at); far = k; if (pan) { pan.pan.value = x; tail = g.connect(pan); } }
    g.gain.value = s.gain * gain * far; tail.connect(this.mix);
    if (wet) { const w = ac.createGain(); w.gain.value = wet * (1.6 - 0.6 * far); tail.connect(w).connect(this.room); }
    this.live++; src.onended = () => { this.live--; }; src.start(now + delay);
  }

  /** For the menus. The press that switches the sound on is heard too, unless the browser takes too long over it. */
  cue(name, o) { if (!this.ac) return; if (this.on) return this.play(name, null, o); const t = performance.now(); this.ac.resume().then(() => { if (performance.now() - t < 500) this.play(name, null, o); }).catch(() => {}); }

  /** Loudness and left-right position of a point, as heard from the camera. */
  _place(at) { const d = this.p.subVectors(at, this.ear), l = d.length(); return [NEAR / (NEAR + Math.max(0, l - NEAR) * 0.9), clamp(d.dot(this.side) / Math.max(l, 3), -1, 1) * 0.75]; }

  _loop(name, s) {
    const src = this.ac.createBufferSource(), g = this.ac.createGain(); src.buffer = s.takes[0]; src.loop = true; g.gain.value = 0; src.connect(g).connect(this.mix); src.start(); this.loops[name] = { src, g, base: s.gain };
  }
  _bed(name, level, rate = 1, ease = 0.06) { const l = this.loops[name]; if (!l) return; const t = this.ac.currentTime; l.g.gain.setTargetAtTime(l.base * level, t, ease); l.src.playbackRate.setTargetAtTime(rate, t, ease); }

  // ---------------------------------------------------------------- listening to the game
  /** Call once a frame, after everything has moved. */
  follow(hero, foe, fx, world, camera, guards = [], half = null) {
    if (!this.ac) return;
    this._piece(world.level); if (this.tracks && this.on && this.sounds.opening) this._begin();
    this.ear.setFromMatrixPosition(camera.matrixWorld); this.side.setFromMatrixColumn(camera.matrixWorld, 0);
    this._owl(hero); if (foe) this._enemy(foe); for (const g of guards) if (g.kind === 'glass') this._ghost(g, 0.6, 1.3); else this._enemy(g, KINDS[g.kind]); if (half?.bodies) for (const b of half.bodies) this._enemy(b, KINDS[b.kind]); else if (half && KINDS[half.kind]) this._enemy(half, KINDS[half.kind]); else if (half) this._ghost(half); this._effects(fx); this._sky(world); this._beds(hero, foe, fx); this._music(hero, foe ?? half, guards);
  }

  _owl(h) {
    const w = this.was, p = h.position, fresh = (k) => h[k] && h[k] !== w[k], pace = Math.abs(h.speed);
    if (h.grounded && w.grounded && !h.launch && !h.swoop && !h.down && pace > 0.25 && passed(w.phase, h.phase, OWL_STEP)) this.play('step', p, { gain: lerp(0.6, 1.25, smoothstep(pace, 1, 4.4)), rate: lerp(0.9, 1.08, smoothstep(pace, 1, 4.4)), wet: 0.25, gap: 0.12 });
    if (h.flying && !h.swoop && !h.dash && passed(w.beat, h.beat, DOWNBEAT, 1)) this.play('flap', p, { gain: h.vy > 1 ? 1.1 : 0.75, rate: h.vy > 1 ? 1.1 : 0.92, wet: 0.2 });
    if (h.flapT < (w.flapT ?? 0) && !h.dash) this.play('flap', p, { gain: 1.2, rate: 1.2, wet: 0.2 });
    if (h.gliding && !w.gliding) this.play('flap', p, { gain: 0.9, rate: 0.85 });
    if (h.grounded && w.grounded === false && !h.swoop) { if (h.landT === 0) this.play('land', p, { gain: 0.5 + 0.8 * h.landed, rate: 1.12 - 0.2 * h.landed }); else this.play('step', p, { gain: 1.2 }); }
    if (fresh('dash')) this.play('dash', p);
    if (h.denied) this.play('zap', p, { rate: 0.45, gain: 0.8, wet: 0, gap: 0.12 });      // not ready yet: a dull fizzle
    if (h.swoop?.let && !w.let) this.play('swoop', p); w.let = h.swoop?.let;
    if (h.cleansed) this.play('primed', p, { rate: 1.35, gain: 2, wet: 0.6, delay: 0.15, gap: 0 });
    if (h.smashed) this.play('smash', p, h.smashed === 'both' ? { wet: 0.5 } : { wet: 0.5, gain: 0.85, rate: 1.15 });
    if (h.launched) this.play(h.launched === 'both' ? 'launchBig' : 'launch', p, { wet: 0.5 });
    if (h.launch?.primed || h.burst?.primed || h.swoop?.primed) this.play('primed', p); if (h.primed) this.play('primed', p, { rate: 0.7, gain: 1.6, gap: 0 });
    for (const s of ['L', 'R']) { const a = h.aim[s]; if (a.held && a.draw === 1 && (w[s] ?? 0) < 1) this.play('primed', p, { rate: s === 'L' ? 0.84 : 1.12 }); w[s] = a.draw; }
    if (h.hurtT < (w.hurtT ?? 9) && !h.down) this.play('hurt', p); if (fresh('down')) this.play('down', p); if (w.down && !h.down) this.play('revive');
    if (!h.down && !this.still && Math.random() < 0.3 * (h.t - (w.t ?? h.t))) this.play('zap', p, { gain: 0.5 + Math.random(), wet: 0.1 });      // the storm in his right hand never quite settles
    for (const k of ['t', 'grounded', 'phase', 'beat', 'flapT', 'gliding', 'dash', 'swoop', 'hurtT', 'down']) w[k] = h[k];
  }

  /** Any stone enemy. `as` swaps in the sounds of a smaller kind. */
  _enemy(f, as = {}) {
    let w = this.foes.get(f); if (!w) this.foes.set(f, w = {});
    const big = as.size && f.c?.scale ? Math.sqrt(f.c.scale / as.size) : 1;      // larger ones of a kind sound deeper and louder
    const p = f.position, s = f.state, dur = (n) => f.dur?.[n] ?? 1, clock = (n) => (f.clock?.[n] ?? 0) / dur(n), walk = clock('Walk'), fly = clock('Fly'), hp = f.target?.hp ?? 0;
    const fresh = w.state !== undefined && (s !== w.state || f.st < w.st), let_go = f.done && !w.done, say = (name, o = {}) => this.play(as[name] ?? name, p, { ...o, gain: (o.gain ?? 1) * (as.gain ?? 1) * big, rate: (o.rate ?? 1) * (as.rate ?? 1) / big });
    if (fresh) {
      if (s === 'wake') { say('crumble'); if (as.wake) say('wake', { delay: 0.5 }); } else if (s === 'slam') say('growl'); else if (s === 'aim') say('screech'); else if (s === 'dive') say('wing', { rate: 1.3 }); else if (s === 'pounce') say('lionRoar');
      else if (s === 'land') say('stomp', { gain: 2, rate: 0.8 }); else if (s === 'hit' || (s === 'fall' && f.clip === 'Hit')) say('grunt', { gain: 1.2 }); else if (s === 'dead') say('groan');
      else if (s === 'gone') { if (w.state === 'dead') { say('poof', { wet: 0.5, gain: 1.6 }); if (as.crash) say('crash', { wet: 0.5, gain: 0.6, rate: 1.3 }); } } else if (s === 'swipe' && Math.random() < 0.5) say('growl', { gain: 0.7, rate: 1.25 }); else if (s === 'statue' && w.state === 'gone') say('crumble', { gain: 0.8, rate: 0.85 });
    }
    if (fresh && as.on?.[s]) say(...as.on[s]); if (let_go && as.let?.[s]) say(...as.let[s]);
    // only the giant lion does these
    if (fresh) { if (s === 'stir') say('crumble', { gain: 0.9, rate: 1.1 }); else if (s === 'paw') say('growl', { gain: 1.1 }); else if (s === 'charge') say('roar', { gain: 0.9 }); else if (s === 'daze') { say('slam', { rate: 1.4, wet: 0.5 }); say('crumble', { gain: 0.7, rate: 1.5 }); } else if (s === 'spit' && as.size) say('roar', { gain: 0.8 }); }
    if (s === 'charge') say('stomp', { gain: 1.2, gap: 0.24 });
    if (s === 'swipe' && f.st >= 0.30 * dur(f.clip) && (fresh || w.st < 0.30 * dur(f.clip))) say('swipe');
    if (as.crash) { if (fresh && s === 'climb') say('crumble', { rate: 1.3 }); if ((s === 'wake' || s === 'drop') && let_go) say('crash', { wet: 0.6 }); }      // a chandelier hitting the floor
    if (s === 'wake' && let_go && !as.wake) say('roar', { wet: 0.6 });
    if (s === 'roar') { if (fresh) say('growl', { gain: 1.3, rate: 0.9 }); if (let_go) say('roar', { gain: 1.7, wet: 0.7, gap: 0 }); }
    if (s === 'taunt' && let_go) say('roar', { gain: 0.8, wet: 0.6 });
    if ((s === 'pounce' || s === 'hop') && let_go) this.play('swipe', p, { gain: s === 'hop' ? 0.6 : 1.1, rate: 0.85 });      // leaves the ground
    if (s !== 'hop' && w.state === 'hop' && f.awake) say('stomp', { gain: 1.3 });
    if (s === 'slam' && let_go) say('slam', { wet: 0.5 });
    if (f.awake) {
      if (s === 'stalk' && Math.max(f.speed, Math.abs(f.slide ?? 0)) > 0.4 && passed(w.walk, walk, FOE_STEP)) say('stomp', { gap: 0.2 });
      if (['fly', 'aim'].includes(s) && passed(w.fly, fly, DOWNBEAT, 1)) say('wing');
    }
    if (hp < w.hp && hp !== f.target.singed) say('chip', { gap: 0.08 });
    for (const shot of f.shots ?? []) if (this._new(shot)) this.play(as.spit ?? 'spit', shot.p);
    Object.assign(w, { state: s, st: f.st, done: f.done, walk, fly, hp });
  }

  /** The stained glass ghost: a hollow breath, and thick old panes that knock and crack. */
  _ghost(g, loud = 1, high = 1) {
    let w = this.foes.get(g); if (!w) this.foes.set(g, w = {}); const say = (name, at, o = {}) => this.play(name, at, { ...o, gain: (o.gain ?? 1) * loud, rate: (o.rate ?? 1) * high });
    const p = g.position, s = g.state, at = (t) => s === w.state && w.st < t && g.st >= t;
    if (s === 'wake' && s !== w.state) say('glassStir', p, { rate: 1.2, wet: 0.7 });
    if (s === 'rise') { if (at(0.7) || s !== w.state) say('glassStir', g.target.pos, { gain: 1.6, wet: 0.8, gap: 5 }); if (at(3.7)) say('ghostWail', p, { gain: 1.5, wet: 0.9 }); }
    else if (s !== w.state || g.st < w.st) {
      if (s === 'aim' || s === 'rose') say('ghostWail', p, { gain: 0.8, rate: s === 'aim' ? 1.2 : 0.85, wet: 0.7 }); else if (s === 'volley') say('glassStir', p, { rate: 1.5, wet: 0.6 }); else if (s === 'lance') say('swipe', p, { gain: 1.8, rate: 0.6, wet: 0.5 });
      else if (s === 'hit') { say('glassHit', p, { gain: 1.5, rate: 0.75, wet: 0.5 }); say('ghostWail', p, { gain: 0.6, rate: 1.35, wet: 0.6 }); } else if (s === 'dead') say('ghostWail', p, { gain: 1.4, rate: 0.7, wet: 0.9 });
    }
    if (s === 'slash' && g.done && !w.done) say('swipe', p, { gain: 1.5, rate: 0.75, wet: 0.45 });
    if (s === 'dead' && g.done && !w.done) say('glassBreak', p, { wet: 0.8 });
    if (g.target.hp < (w.hp ?? 0) && g.target.hp !== g.target.singed && s !== 'dead') say('glassHit', p, { gap: 0.08 });
    for (const d of g.shots) if (d.free && this._new(d)) say('swipe', d.p, { gain: 0.6, rate: 1.5 });
    for (const b of g.blooms) if (b.fell && this._new(b)) say('smash', b.p, { gain: 0.45, rate: 1.25, wet: 0.7 });
    Object.assign(w, { state: s, st: g.st, done: g.done, hp: g.target.hp });
  }

  /** A quiet organ while exploring, running pipes and drums in any fight, and the full organ for the boss. */
  _music(h, f, guards) {
    if (!this.scored) return; const t = h.t; if (f?.awake) this.bossUp = t; if (f?.awake || guards.some((g) => g.awake)) this.fightUp = t; if (h.down) this.bossUp = this.fightUp = 0;
    const boss = !h.down && (f?.awake || (this.bossUp && t - this.bossUp < 1.5)), fight = !h.down && this.fightUp && t - this.fightUp < 3, mood = h.down ? 'down' : boss ? 'boss' : fight ? 'fight' : 'calm';
    if (mood === this.mood) return; this.mood = mood; const [calm, drive, full] = { down: [0.5, 0, 0], calm: [1, 0, 0], fight: [0.15, 0.8, 0.8], boss: [0.1, 1, 1.15] }[mood], ease = mood === 'calm' ? 2 : 0.7;
    this._bed('calm', calm, 1, ease); this._bed('drive', drive, 1, ease); this._bed('full', full, 1, ease);
  }

  /** For the pause screen: only the quiet organ and the wind go on. `follow` brings the rest back. */
  hush() { if (!this.ac) return; this.mood = null; for (const n of Object.keys(this.loops)) if (n !== 'wind') this._bed(n, n === 'calm' ? 0.6 : 0, 1, 0.25); }

  _new(o) { if (this.seen.has(o)) return false; this.seen.add(o); return true; }

  _effects(fx) {
    for (const s of fx.shots) if (this._new(s)) this.play({ fire: 'fireShot', both: 'purpleShot' }[s.kind] ?? 'boltShot', s.p, { gain: 0.8 + 0.7 * s.power, rate: 1.1 - 0.35 * s.power });
    for (const v of fx.waves) if (this._new(v)) this.play('sweep', v.p, { gain: 1 + 0.5 * v.power, rate: 1 - 0.2 * v.power });
    for (const s of fx.strikes) if (this._new(s) && s.kind === 'bolt') this.play('smite', s.p, { wet: 0.6, gain: 1 + 0.4 * s.power, rate: 1 - 0.2 * s.power });
    for (const c of fx.ails.arcs) if (this._new(c)) this.play('boltHit', c.b, { gain: 0.7, rate: 1.35, wet: 0.5 });
    for (const [t, a] of fx.ails.on) if (a.fresh) { a.fresh = false; this.play('primed', t.pos, { rate: 0.55, gain: 1.4, wet: 0.5 }); }
    for (const b of fx.blasts) {
      if (!this._new(b)) continue;
      if (!b.big) this.play(HIT[b.kind], b.p, { gain: 0.7 + 0.25 * b.r, rate: 1.2 - 0.12 * b.r });
      else if (b.kind === 'both' && !b.pure) this.play('purple', b.p, b.side ? { wet: 0.6, gain: 0.85, rate: 1.15 } : { wet: 0.6 });      // the smash, launch, lightning call and slam bring their own
    }
  }

  _sky(world) {
    for (const d of Object.values(world.exits)) { if (d.moved) this.play('crumble', d.at, { gain: 2.4, rate: 0.55, wet: 0.6 }); if (d.shut) this.play('slam', d.at, { gain: 1.6, rate: 0.7, wet: 0.7 }); }
    const s = world.strike; if (!s || !this._new(s)) return;
    this.play('thunder', s.p, { gain: 2 + Math.random() * 1.5, delay: 0.5 + Math.random() * 1.3, wet: 0.5 });
  }

  _beds(h, f, fx) {
    const b = h.burst && !h.burst.fired ? h.burst : null, wind = b ? 0.35 + 0.65 * Math.min(1, b.t / 0.5) : 0, la = h.launch && !h.launch.fired ? h.launch : null, L = h.aim.L, R = h.aim.R, lp = la ? la.power : 0, ground = Math.max(0, ...fx.zones.map((z) => 0.8 * z.k * this._place(z.p)[0]));      // where he took off keeps burning
    const arm = (a) => (a.held || a.pending ? 0.25 + 0.75 * a.draw : 0), dive = h.swoop && !h.swoop.hit ? 0.4 + 0.4 * h.swoop.power : 0, twin = b?.kind === 'both' && b.power < 1 ? 0.7 * wind : 0, fire = Math.max(arm(L), twin, b?.kind === 'fire' ? wind : 0, dive, la ? 0.5 : 0, ground), bolt = Math.max(arm(R), twin, b?.kind === 'bolt' ? wind : 0, dive, la ? 0.5 : 0, ground), both = Math.max(b?.kind === 'both' && b.power === 1 ? wind : 0, lp, h.fused ? 1 : 0, h.swoop?.power === 1 ? dive : 0);
    this._bed('fire', h.down ? 0 : 0.10 + 0.9 * fire, 1 + 0.35 * fire); this._bed('bolt', bolt, 0.85 + 0.5 * bolt); this._bed('hum', both, 0.8 + 0.7 * both);
    const air = h.grounded ? 0 : Math.hypot(h.speed, h.vy); this._bed('rush', h.swoop?.let && !h.swoop.hit ? 1 : (h.gliding ? 0.75 : 0.45) * smoothstep(air, 2, 11), 0.8 + 0.5 * smoothstep(air, 3, 18), 0.15);
    let bile = 0; if (f?.awake) { const at = f.position, k = f.state === 'spit' && f.st < 0.55 * f.dur.Spit ? f.st / (0.55 * f.dur.Spit) : f.state === 'fly' ? f.charge : 0; bile = Math.max(k * this._place(at)[0], ...f.shots.map((s) => 0.7 * this._place(s.p)[0])); }
    this._bed('bile', Math.min(1, bile), 0.9 + 0.4 * bile);
    this._bed('wind', 0.35, 1, 1);
  }
}

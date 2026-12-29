import * as THREE from 'three';
import { Gargoyle } from '../gargoyle.js';
import { Brass, forge, rig, lathe, wedge } from '../brass.js';
import { sweep, v3 } from '../masonry.js';
import { LEVEL } from './water.js';

/**
 * Who lives in the cloister: the figures off the fountains, who carry their urns with them and throw what is in them, and the owl's own reflections, which stay in the water when he walks on, and then climb out.
 * The statues break to pieces when they fall; a reflection goes back to being water.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, DOWN = v3(0, -1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z);
const BASE = { boss: false, ledge: 0, tint: [1, 1, 1], dead: '0.80, 0.84, 0.90', gait: {}, dodge: 0.3, hop: 2.4, end: 0.3, gone: 14, dive: null, spit: null, swipe: null, slam: null, fx: 'water', ail: '' };
/** Drops of water thrown up round a point. */
export const spray = (fx, p, n, wide, up, size = 0.05) => { for (let i = 0; i < n * fx.rich; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * wide; fx.sparks.add(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r, Math.cos(a) * (0.6 + wide), up * (0.4 + 0.8 * Math.random()), Math.sin(a) * (0.6 + wide), 0.4 + Math.random() * 0.5, size, [0.36, 0.66, 0.80], [0.04, 0.14, 0.20], { rise: -11, drag: 0.7 }); } };

/** What both do the same: they sleep until the owl is near, walk on whatever floor there is, and leave rings in the water. */
const wader = (Up) => class extends Up {
  _doze(dt, { alive, flat }) { const c = this.c; if (!alive || this.sealed) return; if (flat < c.wakeRange) this._go('wake', 'Wake'); else if (flat < c.wakeRange * 1.8 && (this.stir -= dt) < 0) { this.stir = 1.4 + Math.random() * 3; this.twitch = 1; } }
  get pond() { return this.world.levels[this.world.level]?.water; }
  _move(dt, o) {
    super._move(dt, o); const p = this.position; if (!this.awake || this.aloftNow || this.state === 'wake') return; p.y = damp(p.y, this.world.solids.ground(p.x, p.z, p.y), 14, dt);
    this.gone_ = (this.gone_ ?? 0) + (Math.abs(this.speed) + Math.abs(this.slide)) * dt; if (this.gone_ > 0.9) { this.gone_ = 0; this.pond?.drop(p.x, p.z, 0.35 * this.c.scale); }
  }
};

// ================================================================ the figures off the fountains
const NAIAD = { ...BASE, kind: 'naiad', tint: [0.24, 0.255, 0.28], hp: 9, pace: 0.9, scale: 0.98, size: 0.65, ledge: 0.55, plinth: 1.5, wakeRange: 9, near: 2.2, body: 0.55, tall: 1.9, walk: 2.1, turn: 4.6, poise: 4, dust: 0.4, edge: 0.8, smoke: [[0.4, 0.42, 0.45]],
  spit: { damage: 8, radius: 1.3, speed: 12.5, count: 1, from: [3.2, 17] }, jet: { damage: 5, long: 8.5, wide: 0.55, time: 1.35, from: 7.5 }, burst: { damage: 10, radius: 2.7, from: 2.3 } };
/** The tall ones empty their urns three times over, and further. */
const MATRON = { ...NAIAD, hp: 21, scale: 1.42, size: 0.9, ledge: 0.7, plinth: 2.0, wakeRange: 11, near: 2.8, body: 0.8, tall: 2.7, walk: 1.9, turn: 3.8, poise: 7, dust: 0.7, spit: { damage: 9, radius: 1.5, speed: 13, count: 3, from: [3.6, 19] }, jet: { damage: 7, long: 12, wide: 0.75, time: 1.8, from: 10.5 }, burst: { damage: 15, radius: 3.9, from: 3.2 } };
const ARM = 0.33, FORE = 0.31;
/** Where the urn is and how it is turned, in the frame of the chest, and how much the body leans into it. */
const HOLD = { rest: [-0.25, 0.36, 0.02, 0.10, -0.42, 0], carry: [-0.02, -0.06, 0.34, 0.35, 0.15, 0.05], back: [-0.30, 0.34, -0.20, -1.0, 0.1, -0.28], hurl: [0.04, 0.12, 0.50, 1.35, 0, 0.42], brace: [-0.10, 0.02, 0.16, 0.95, 0, -0.12], jet: [0, 0.12, 0.42, 1.52, 0, 0.12], high: [0, 0.74, 0.02, -0.15, 0, -0.22], dash: [0, -0.18, 0.46, 2.6, 0, 0.62], reel: [-0.28, 0.0, 0.26, 0.2, -0.7, -0.35] };
let naiad = null;
function naiadBody() {
  if (!naiad) {
    const { put, metal, glass, merged } = forge(['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'urn', 'mouth_socket']), STONE = [0.80, 0.82, 0.86], SHADE = [0.56, 0.60, 0.66], MOSS = [0.26, 0.36, 0.30], GOLD = [0.66, 0.48, 0.20];
    // a skirt in deep folds, wet and green at the hem
    const pts = [[0.52, -0.98], [0.47, -0.90], [0.40, -0.68], [0.33, -0.42], [0.25, -0.16], [0.185, 0.02], [0.165, 0.10], [0.0, 0.12]], g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 72), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), low = clamp(-y, 0, 1), f = 1 + low * (0.13 * Math.sin(a * 11 + 2.2 * low) + 0.07 * Math.sin(a * 5 - 1)); q.setXYZ(i, x * f, y + 0.03 * low * Math.sin(a * 11), z * f * 0.92); } g.computeVertexNormals(); put(metal, g, STONE, 'hips', (x, y, z) => `${Math.floor((Math.atan2(z, x) / TAU + 1) * 6)} ${Math.floor(y / 0.35)}`);
    put(metal, lathe([[0.535, -0.99], [0.50, -0.90], [0.46, -0.80]], 40).scale(1, 1, 0.92), MOSS, 'hips', wedge(6)); put(metal, new THREE.TorusGeometry(0.178, 0.022, 6, 24).rotateX(1.571).scale(1, 1, 0.86).translate(0, 0.055, 0), GOLD, 'hips'); for (const s of [0, 1]) put(metal, sweep([v3(0.05 + s * 0.05, 0.05, 0.16), v3(0.07 + s * 0.06, -0.2, 0.26), v3(0.05 + s * 0.08, -0.5, 0.36)], 0.018, v3(1, 0, 0), 5), GOLD, 'hips');
    // the body under wet cloth, and folds of it drawn across to one shoulder
    put(metal, lathe([[0, -0.22], [0.155, -0.22], [0.150, -0.12], [0.175, 0.02], [0.195, 0.13], [0.180, 0.22], [0.105, 0.29], [0.062, 0.32], [0.056, 0.40], [0, 0.41]], 28).scale(1.08, 1, 0.78), STONE, 'chest', wedge(3, 0.25)); for (const s of [-1, 1]) { put(metal, ball(0.082, s * 0.082, 0.125, 0.105, 1, 1, 0.85), STONE, 'chest'); put(metal, ball(0.075, s * 0.20, 0.24, 0), STONE, 'chest'); }
    for (let i = 0; i < 6; i++) put(metal, sweep([v3(0.17 - i * 0.012, -0.16 - i * 0.012, 0.09), v3(0.06 - i * 0.018, 0.0 + i * 0.008, 0.170 + 0.006 * i), v3(-0.08, 0.15 + i * 0.012, 0.178), v3(-0.17 + i * 0.006, 0.27, 0.06), v3(-0.16 + i * 0.01, 0.24, -0.10)], 0.013, v3(0, 0, 1), 5), i % 2 ? SHADE : STONE, 'chest');
    // a mantle down the back
    { const m = new THREE.CylinderGeometry(0.20, 0.42, 1.25, 40, 8, true, Math.PI * 0.62, Math.PI * 0.76).translate(0, -0.42, 0), w = m.attributes.position; for (let i = 0; i < w.count; i++) { const x = w.getX(i), y = w.getY(i), z = w.getZ(i), a = Math.atan2(x, z), k = clamp((0.2 - y) / 1.2, 0, 1), f = 1 + 0.10 * k * Math.sin(a * 16); w.setXYZ(i, x * f, y, z * f - 0.02); } m.computeVertexNormals(); put(metal, m, SHADE, 'chest', (x, y) => `${Math.floor(x / 0.2)} ${Math.floor(y / 0.4)}`); }
    // a calm face under a veil, with water where the eyes were
    put(metal, ball(0.105, 0, 0.13, 0.015, 0.84, 1.14, 0.98), STONE, 'head'); put(metal, new THREE.ConeGeometry(0.016, 0.055, 5).rotateX(-0.35).translate(0, 0.125, 0.118), STONE, 'head'); put(metal, ball(0.026, 0, 0.078, 0.095, 1, 0.38, 0.6), SHADE, 'head'); for (const s of [-1, 1]) { put(metal, ball(0.030, s * 0.036, 0.150, 0.088, 1, 0.55, 0.6), SHADE, 'head'); put(glass, ball(0.021, s * 0.036, 0.147, 0.100, 1.1, 0.62, 0.6), [0.55, 1.5, 2.0], 'head'); put(glass, box(0.007, 0.075, 0.006, s * 0.036, 0.10, 0.103), [0.25, 0.8, 1.1], 'head'); }
    { const h = new THREE.SphereGeometry(0.142, 26, 16, 0, TAU, 0, 1.75).scale(0.92, 1.16, 1.08).rotateX(-0.42).translate(0, 0.125, -0.022); put(metal, h, STONE, 'head', wedge(3)); } for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 3.6 + Math.PI, x = Math.sin(a) * 0.125, z = Math.cos(a) * 0.13 - 0.02; put(metal, sweep([v3(x, 0.16, z), v3(x * 1.12, 0.0, z * 1.1 - 0.01), v3(x * 1.35, -0.17, z * 1.2 - 0.02)], 0.024, v3(0, 0, 1), 5), i % 2 ? SHADE : STONE, 'head'); } put(metal, new THREE.TorusGeometry(0.118, 0.010, 5, 24).rotateX(1.35).translate(0, 0.205, -0.005), GOLD, 'head'); put(glass, ball(0.018, 0, 0.225, 0.112), [0.5, 1.3, 1.8], 'head');
    for (const S of ['L', 'R']) { const s = S === 'L' ? 1 : -1; put(metal, lathe([[0, 0.03], [0.062, 0], [0.058, -0.12], [0.046, -ARM], [0, -ARM]], 14), STONE, `arm${S}`); put(metal, lathe([[0.070, 0.02], [0.085, -0.10], [0.098, -0.20], [0.078, -0.21]], 18).translate(0, 0, 0), SHADE, `arm${S}`); put(metal, ball(0.047), STONE, `fore${S}`); put(metal, lathe([[0.046, 0], [0.050, -0.08], [0.032, -FORE + 0.03], [0, -FORE + 0.02]], 14), STONE, `fore${S}`); put(metal, new THREE.TorusGeometry(0.042, 0.010, 5, 16).rotateX(1.571).translate(0, -0.21, 0), GOLD, `fore${S}`); put(metal, ball(0.040, 0, -FORE, 0.005, 0.85, 1.15, 0.6), STONE, `fore${S}`); for (let i = 0; i < 4; i++) put(metal, sweep([v3((i - 1.5) * 0.017, -FORE - 0.025, 0.004), v3((i - 1.5) * 0.020, -FORE - 0.07, 0.014 + s * 0), v3((i - 1.5) * 0.020, -FORE - 0.095, 0.035)], 0.0095, v3(1, 0, 0), 5), STONE, `fore${S}`); }
    // the urn, with its mouth upwards. The water in it shines a little
    put(metal, lathe([[0, -0.27], [0.075, -0.27], [0.070, -0.24], [0.045, -0.21], [0.110, -0.12], [0.165, 0.0], [0.160, 0.09], [0.105, 0.18], [0.072, 0.22], [0.078, 0.26], [0.118, 0.29], [0.105, 0.30], [0.060, 0.25]], 28), STONE, 'urn', wedge(5, 0.25)); for (const [r, y] of [[0.166, 0.03], [0.148, 0.11], [0.076, 0.225]]) put(metal, new THREE.TorusGeometry(r, 0.010, 5, 28).rotateX(1.571).translate(0, y, 0), GOLD, 'urn'); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put(metal, sweep([v3(Math.cos(a) * 0.105, -0.13, Math.sin(a) * 0.105), v3(Math.cos(a + 0.2) * 0.150, -0.06, Math.sin(a + 0.2) * 0.150), v3(Math.cos(a) * 0.168, 0.0, Math.sin(a) * 0.168)], 0.010, v3(0, 1, 0), 4), SHADE, 'urn'); } for (const s of [-1, 1]) put(metal, sweep([v3(s * 0.075, 0.23, 0), v3(s * 0.19, 0.24, 0), v3(s * 0.215, 0.14, 0), v3(s * 0.155, 0.06, 0)], 0.016, v3(0, 0, 1), 6), STONE, 'urn'); put(glass, new THREE.CylinderGeometry(0.09, 0.07, 0.02, 20).translate(0, 0.272, 0), [0.28, 1.0, 1.45], 'urn');
    naiad = { ...merged(), metalness: 0.02, roughness: 0.42 };
  }
  return rig({ ...naiad }, { hips: [null, 0, 0.99, 0], chest: ['hips', 0, 0.30, 0], head: ['chest', 0, 0.38, 0.01], armL: ['chest', 0.205, 0.23, 0], foreL: ['armL', 0, -ARM, 0], armR: ['chest', -0.205, 0.23, 0], foreR: ['armR', 0, -ARM, 0], urn: ['chest', 0, 0, 0.3], mouth_socket: ['urn', 0, 0.30, 0] });
}
const jetShader = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { time: { value: 0 }, on: { value: 0 }, reach: { value: 1 } },
  vertexShader: 'varying vec2 u; varying vec3 n, e; void main(){ u=uv; n=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position,1.); e=-m.xyz; gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying vec2 u; varying vec3 n, e; uniform float time, on, reach; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float f(vec2 p){ vec2 i=floor(p),q=p-i; q=q*q*(3.-2.*q); return mix(mix(h(i),h(i+vec2(1,0)),q.x),mix(h(i+vec2(0,1)),h(i+1.),q.x),q.y); } void main(){ float y=u.y*reach, x=abs(u.x-.5)*8.; float s=f(vec2(x*2.,y*1.4-time*21.))*.6+f(vec2(x*5.,y*3.1-time*30.))*.4, rim=pow(1.-abs(dot(normalize(n),normalize(e))),2.); float a=smoothstep(.25,.62,s+.28*(1.-u.y))*step(u.y,on)*(1.-.5*u.y); vec3 c=mix(vec3(.05,.24,.34),vec3(.62,.95,1.10),s*s+rim*.5); a=clamp(a*.72+rim*.2*step(u.y,on),0.,1.); gl_FragColor=vec4(c*a*1.25,a*.8); }' });

export class Naiad extends wader(Brass) {
  constructor(world, spot) { const big = spot.mid; super(naiadBody(), { ...(big ? MATRON : NAIAD), home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = 'naiad'; Object.assign(this.dur, { Wake: big ? 1.7 : 1.4, Hop: big ? 1.1 : 0.95, Spit: big ? 1.55 : 1.25, Jet: this.c.jet.time + 1.0, Burst: big ? 1.35 : 1.15, Hit: 0.5, Land: 0.35, Taunt: 1.4, Walk: 1, Idle: 1, Death: 1 }); this._jetMesh(); this.ready = true; this.reset(); }
  /** What it stands on: a foot of stone with a basin round it, which it runs into. */
  _plinth() {
    const [x, z] = this.c.home, W = this.c.plinth / 2, H = this.c.ledge, g = lathe([[W * 1.02, 0], [W * 1.02, 0.12], [W * 0.88, 0.16], [W * 0.80, H * 0.5], [W * 0.92, H * 0.80], [W, H * 0.9], [W, H + 0.07], [W * 0.90, H + 0.07], [W * 0.88, H], [0, H]], 28), m = new THREE.Mesh(g, this.world.stone); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; this.group.add(m); this.homeYaw = this.c.yaw ?? Math.PI; this.solid = [x, z, W + 0.5, H + 0.3];
  }
  _jetMesh() { const g = new THREE.CylinderGeometry(1, 0.35, 1, 14, 12, true).translate(0, 0.5, 0).rotateX(Math.PI / 2); this.jet = new THREE.Mesh(g, jetShader()); this.jet.frustumCulled = false; this.jet.renderOrder = 3; this.jet.visible = false; this.group.add(this.jet); }
  reset() { if (!this.ready) return; super.reset(); this.u.stone.value = 0; this.flare = 0; this.lids = 0; this.twitch = 0; this.arm = [...HOLD.rest]; this.rest = 1 + Math.random() * 2; this.last = ''; this.jet.visible = false; this.run = 0; }
  _launch() { const h = this.prey ?? this.position; this._hop(Math.atan2(h.x - this.position.x, h.z - this.position.z) + rand(0.3), 0.4); }
  stun(s) { this.jet.visible = false; return super.stun(s); }
  hurt(d, kind) { super.hurt(d, kind); if (this.state !== 'lance') this.jet.visible = false; }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur; this.prey = h;
    if (s === 'statue') { this._doze(dt, o); if (Math.random() < dt * 9) { const m = this.at('mouth_socket', this._v[0]); spray(fx, m, 1, 0.04, 0.5, 0.045); } return [0, 0]; }      // it has run over for as long as anyone remembers
    if (s === 'wake') { this.twitch = Math.max(this.twitch, 0.6 * (1 - this.st / D.Wake)); if (Math.random() < 0.3) this._dust(fx, 1); if (this.st > D.Wake) this._launch(); return [this.st > 0.7 ? 2.2 : 0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; const mine = alive && this.may(), air = h.y > 2; if (alive && this._fidget(dt, fx, flat, off, false)) return [c.turn, 0];
      if (alive && this.think < 0 && Math.abs(off) < 0.6) {
        if (mine && flat < c.burst.from && h.y < 1.6) { this._go('chop', 'Burst'); return [0, 0]; }
        if (mine && this.rest < 0 && flat < c.jet.from) { this.bit = 0; this._go('lance', 'Jet'); this.side = Math.random() < 0.5 ? -1 : 1; return [0, 0]; }
        if (this.maySpit() && flat > c.spit.from[0] && flat < c.spit.from[1]) { this.spat = 0; this._go('spit', 'Spit'); return [0, 0]; } if (mine && air) this.think = 0.3;
      }
      const ring = 6.2; if (!alive) return [0, 0]; if (flat < ring + 1.5) return [c.turn, clamp((flat - (mine && this.think < 0.2 && !air ? c.near : ring)) * 0.9, -c.walk * 0.7, c.walk), off, (this.way || 1) * 1.2]; return [c.turn, c.walk, wrap(off + 0.35 * Math.sin(this.t * 0.9))];
    }
    if (s === 'spit') {                                                 // swings the urn back and throws what is in it
      const k = this.st / D.Spit, n = c.spit.count; if (k < 0.52) fx.charge('water', this.at('mouth_socket', this._v[0]).clone(), k / 0.52, 0.12 * c.scale);
      while (this.spat < n && k > 0.54 + this.spat * 0.05) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.24, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; spray(fx, this.at('mouth_socket', this._v[0]), 12, 0.2, 2.5); } if (k >= 1) this._stalk(0.9 + Math.random() * 1.1); return [k < 0.5 ? 6 : 0, 0];
    }
    if (s === 'lance') {                                                // a jet that sweeps across: over it, or round with it
      const on = clamp((this.st - 0.62) / 0.22, 0, 1) * (1 - smoothstep(this.st, D.Jet - 0.35, D.Jet - 0.15)); this._stream(dt, on, o); if (this.st >= D.Jet) { this.jet.visible = false; this.rest = 5 + Math.random() * 4; this._stalk(1 + Math.random()); }
      const q = clamp((this.st - 0.62) / c.jet.time, 0, 1); return [this.st < 0.55 ? 5 : 1.9, this.st < 0.5 ? 0 : -0.3, wrap(off + this.side * lerp(0.42, -0.30, q))];
    }
    if (s === 'chop') {                                                 // brings it down on the floor
      const k = this.st / D.Burst; if (!this.done && k >= 0.60) { this.done = true; const at = this._v[0].set(p.x + Math.sin(this.heading) * 0.7 * c.scale, 0.15, p.z + Math.cos(this.heading) * 0.7 * c.scale).clone(); fx.explode('water', at, c.burst.radius * 0.75, true); this.pond?.splash(fx, at.x, at.z, 1.6 * c.scale, 34); spray(fx, at, 50 * c.scale, c.burst.radius * 0.5, 5, 0.07); fx.kick = Math.max(fx.kick, 0.4 * c.scale); if (this._strike(hero, fx, c.burst.damage, () => Math.hypot(h.x - at.x, h.z - at.z) < c.burst.radius && h.y < 1.1, at)) hero.knock.multiplyScalar(1.4); }
      if (k >= 1) this._stalk(1 + Math.random()); return [k < 0.45 ? 4 : 0, k > 0.35 && k < 0.58 ? 1.6 : 0];
    }
    if (s === 'dead' && this.st > c.end) { this.jet.visible = false; this._shatter(fx); spray(fx, this.target.pos, 40, 0.4, 4); this._go('gone', null); return [0, 0]; }
    return super._act(dt, o);
  }
  _stream(dt, on, { hero, fx, h, flat }) {
    const j = this.jet, c = this.c.jet, u = j.material.uniforms, m = this.at('mouth_socket', this._v[0]); j.visible = on > 0.01; u.time.value = this.t; u.on.value = on; if (!j.visible) { if (this.st < 0.62) fx.charge('water', m.clone(), this.st / 0.62, 0.16 * this.c.scale); return; }
    const want = clamp(Math.atan2(h.y + 1.0 - m.y, Math.max(1, flat)), -0.35, 0.75); this.aimY = this.st < 0.9 ? want : damp(this.aimY ?? want, want, 1.6, dt); const dir = this._v[1].set(Math.sin(this.heading) * Math.cos(this.aimY), Math.sin(this.aimY), Math.cos(this.heading) * Math.cos(this.aimY)), end = this._v[2].copy(m).addScaledVector(dir, c.long), free = this.world.solids.sight(m, end, 0.05, true) * c.long, long = Math.max(0.3, Math.min(free, dir.y < 0 ? (m.y - 0.1) / -dir.y : 99));
    j.position.copy(m); j.quaternion.setFromUnitVectors(this._v[3].set(0, 0, 1), dir); j.scale.set(c.wide, c.wide, long); u.reach.value = long; end.copy(m).addScaledVector(dir, long * on); spray(fx, end, 3, 0.3, 2.4, 0.07); if (Math.random() < 0.3) this.pond?.drop(end.x, end.z, 0.7);
    const q = this._v[3].copy(h).setY(h.y + 1).sub(m), t = q.dot(dir), d = Math.sqrt(Math.max(0, q.lengthSq() - t * t)); if (on > 0.6 && t > 0 && t < long * on + 0.4 && d < c.wide + 0.55 && this.bit < 3 && this.t > (this.next_ ?? 0)) { if (this._strike(hero, fx, c.damage, () => true, m)) { this.bit++; hero.knock.multiplyScalar(2.6); if (h.y > 1.2) hero.plummet(); } this.next_ = this.t + 0.3; }
  }
  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, D = this.dur, k = this.st, A = this.arm; let to = HOLD.carry, fast = 7;
    if (s === 'statue') { to = HOLD.rest; } else if (s === 'wake') to = k < D.Wake * 0.6 ? HOLD.rest : HOLD.carry; else if (s === 'spit') { const q = k / D.Spit; to = q < 0.46 ? HOLD.back : q < 0.75 ? HOLD.hurl : HOLD.carry; fast = q < 0.46 ? 7 : 24; } else if (s === 'lance') { to = k < 0.55 ? HOLD.brace : HOLD.jet; fast = 10; } else if (s === 'chop') { const q = k / D.Burst; to = q < 0.50 ? HOLD.high : q < 0.80 ? HOLD.dash : HOLD.carry; fast = q < 0.5 ? 8 : 26; } else if (['hit', 'fall', 'dead'].includes(s)) to = HOLD.reel; else if (s === 'taunt') to = HOLD.high;
    for (let i = 0; i < 6; i++) A[i] = damp(A[i], to[i], s === 'statue' && k < 0.1 ? 1e3 : fast, dt); const go = clamp(this.speed / 2.4, -1, 1), side = clamp(this.slide / 2.4, -1, 1), life = s === 'statue' ? 0 : 1, sway = Math.sin(t * 1.5) * life, up = s === 'hop' ? 0.10 * Math.sin(Math.min(1, k / D.Hop) * Math.PI) : 0;
    B.hips.position.set(0, 0.99 + 0.02 * sway + up, 0); B.hips.rotation.set(0.14 * go, 0, -0.10 * side + this.tilt * 0.4 + 0.010 * this.twitch * Math.sin(t * 60)); B.chest.rotation.set(A[5] + 0.06 * go - this.nod * 0.7, this.lag * 0.4 + 0.04 * sway, 0.03 * Math.sin(t * 1.1) * life + this.tilt * 0.5); B.head.rotation.set((s === 'statue' ? 0.28 : 0.02) - A[5] * 0.5 - this.nod * 0.4, s === 'statue' ? 0.30 : 0, s === 'statue' ? -0.10 : 0.05 * sway); B.urn.position.set(A[0], A[1] + 0.012 * sway, A[2]); B.urn.rotation.set(A[3], 0, A[4]);
    // both hands stay on the urn
    for (const [S, q] of [['L', 1], ['R', -1]]) {
      const a = B[`arm${S}`], f = B[`fore${S}`], T = this._v[0].set(q * 0.13, S === 'L' ? 0.02 : -0.16, S === 'L' ? 0.10 : 0.02).applyQuaternion(B.urn.quaternion).add(B.urn.position).sub(a.position); if (to === HOLD.rest && S === 'L') T.set(0.10, -0.60, 0.06); const L = ARM + FORE - 0.01, l = Math.min(L, Math.max(0.12, T.length())); T.setLength(l);
      const x = (ARM * ARM + l * l - FORE * FORE) / (2 * l), y = Math.sqrt(Math.max(0, ARM * ARM - x * x)), dir = this._v[1].copy(T).normalize(), out = this._v[2].set(q * 0.8, -0.8, -0.35); out.addScaledVector(dir, -out.dot(dir)).normalize(); const E = this._v[3].copy(dir).multiplyScalar(x).addScaledVector(out, y); a.quaternion.setFromUnitVectors(DOWN, this._v[4].copy(E).normalize()); f.quaternion.setFromUnitVectors(DOWN, T.sub(E).normalize()).premultiply(this._q[0].copy(a.quaternion).invert());
    }
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); this.target.pos.y += 0.05 * this.c.scale; this.lids = damp(this.lids, s === 'statue' ? 0.06 + 0.7 * this.twitch : s === 'dead' ? 0 : 1, 6, dt); if (['spit', 'lance', 'chop'].includes(s) && !this.done) this.flare = 0.7; this.flare = Math.max(0, this.flare - 1.8 * dt); this.glow.emissiveIntensity = this.lids * 1.1 * (1 + 0.1 * Math.sin(t * 7) + this.flare) * (1 + this.u.flash.value); this.u.fire.value = 0;
  }
  update(dt, ...o) { this.twitch = Math.max(0, this.twitch - 1.6 * dt); super.update(dt, ...o); }
}

// ================================================================ the owl's reflections
const ECHO = { ...BASE, kind: 'echo', hp: 8, pace: 0.85, scale: 1.0, size: 0.6, wakeRange: 7.5, near: 1.9, body: 0.5, tall: 1.8, walk: 2.3, run: 5.6, turn: 7, poise: 4, dust: 0.4, dodge: 0.55, hop: 3.4, end: 0.75, sink: 6.6, well: { damage: 11, radius: 1.5, high: 3.0, warn: 0.6 },
  swipe: { damage: 9, reach: 2.7, arc: 1.2, from: 2.5 }, spit: { damage: 8, radius: 1.1, speed: 14, count: 1, from: [3, 18] }, smoke: [[0.10, 0.20, 0.26], [0.06, 0.13, 0.18], [0.20, 0.34, 0.40]] };
const DEEP = { ...ECHO, hp: 19, scale: 1.42, size: 0.85, wakeRange: 9.5, near: 2.5, body: 0.75, tall: 2.5, walk: 2.1, run: 5.2, turn: 5.5, poise: 7, dust: 0.75, dodge: 0.35, well: { damage: 16, radius: 2.2, high: 4.0, warn: 0.7 }, swipe: { damage: 14, reach: 3.7, arc: 1.2, from: 3.3 }, spit: { damage: 9, radius: 1.3, speed: 14, count: 3, from: [3.4, 19] } };
let model = null;
/** The owl once more, but coarse: his vertices are gathered into cells a few centimetres wide, and all his parts put into one. */
function likeness(hero) {
  if (model) return model; const meshes = []; hero.root.traverse((o) => { if (o.isSkinnedMesh && !/Gem|Eyes/.test(o.name)) meshes.push(o); }); const cell = 0.058, V = [], cells = new Map(), idx = [], main = meshes.find((m) => m.name === 'Outfit'), bones = main.skeleton.bones, at = new Map(bones.map((b, i) => [b.name, i])), root = main.skeleton.bones.findIndex((b) => b.name === 'root'), p = v3(0, 0, 0), M = new THREE.Matrix4(), crown = at.get('head');
  // every part has a frame of its own; with the rest pose of the root taken out they agree
  const inv = main.skeleton.boneInverses.map((m) => m.clone().multiply(M.copy(main.skeleton.boneInverses[root]).multiply(main.bindMatrix).invert()));
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, Q = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, own = m.skeleton.bones.map((b) => at.get(b.name) ?? 0), F = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === 'root')], m.bindMatrix), to = new Uint32Array(P.count), wing = m.name === 'Feathers';
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(F); const head = own[I.getX(i)] === crown, e = head ? 0.026 : cell, key = `${wing ? own[I.getX(i)] : head ? 'h' : ''} ${Math.round(p.x / e)} ${Math.round(p.y / e)} ${Math.round(p.z / e)}`; let c = cells.get(key); if (c === undefined) { c = V.length; cells.set(key, c); V.push({ head, x: 0, y: 0, z: 0, n: 0, d: v3(0, 0, 0), i: [0, 1, 2, 3].map((k) => own[I.getComponent(i, k)]), w: [0, 1, 2, 3].map((k) => W.getComponent(i, k)) }); } const v = V[c]; v.x += p.x; v.y += p.y; v.z += p.z; v.n++; to[i] = c; v.d.add(p.fromBufferAttribute(Q, i).transformDirection(F)); }
    for (let i = 0; i < g.index.count; i += 3) { const a = to[g.index.getX(i)], b = to[g.index.getX(i + 1)], c = to[g.index.getX(i + 2)]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  }
  const seen = new Set(), tri = []; for (let i = 0; i < idx.length; i += 3) { const k = [idx[i], idx[i + 1], idx[i + 2]].sort((a, b) => a - b).join(); if (!seen.has(k)) { seen.add(k); tri.push(idx[i], idx[i + 1], idx[i + 2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V.flatMap((v) => [v.x / v.n, v.y / v.n, v.z / v.n]), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(V.flatMap((v) => v.i), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(V.flatMap((v) => { const s = v.w.reduce((a, b) => a + b, 0) || 1; return v.w.map((w) => w / s); }), 4)); g.setIndex(tri);
  // the face goes by its own shape, or the beak would be lost
  { const at3 = (k, o) => { const v = V[k]; return o.set(v.x / v.n, v.y / v.n, v.z / v.n); }, a = v3(0, 0, 0), b = v3(0, 0, 0), c = v3(0, 0, 0); for (const v of V) if (v.head) v.d.set(0, 0, 0); for (let i = 0; i < tri.length; i += 3) { const t = [tri[i], tri[i + 1], tri[i + 2]]; if (!t.some((k) => V[k].head)) continue; at3(t[0], a); b.copy(at3(t[1], b)).sub(a); c.copy(at3(t[2], c)).sub(a); b.cross(c); for (const k of t) if (V[k].head) V[k].d.add(b); } }
  // water has no creases: each point faces the way all those round it do
  const wide = 0.13, near = new Map(), spot = (v, a, b, c) => `${Math.floor(v.x / v.n / wide) + a} ${Math.floor(v.y / v.n / wide) + b} ${Math.floor(v.z / v.n / wide) + c}`; for (const v of V) { const k = spot(v, 0, 0, 0); if (!near.has(k)) near.set(k, []); near.get(k).push(v); v.d.normalize(); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(V.flatMap((v) => { const s = p.set(0, 0, 0); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const w of near.get(spot(v, a, b, c)) ?? []) { const wide = v.head ? 0.036 : 0.13, l = Math.hypot(v.x / v.n - w.x / w.n, v.y / v.n - w.y / w.n, v.z / v.n - w.z / w.n); if (l < wide) s.addScaledVector(w.d, (1 - l / wide) ** 2); } s.normalize(); return [s.x, s.y, s.z]; }), 3));
  const eyes = [v3(0, 0, 0), v3(0, 0, 0)]; { let m; hero.root.traverse((o) => { if (o.isSkinnedMesh && [o.material].flat().some((q) => q === hero.eyes)) m = o; }); const P = m.geometry.attributes.position, F = new THREE.Matrix4().multiplyMatrices(m.skeleton.boneInverses[m.skeleton.bones.findIndex((b) => b.name === 'root')], m.bindMatrix), n = [0, 0]; for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(F); const k = p.x > 0 ? 1 : 0; eyes[k].add(p); n[k]++; } eyes.forEach((e, k) => e.divideScalar(n[k] || 1).applyMatrix4(inv[crown])); }
  const copy = (b) => { const c = new THREE.Bone(); c.name = b.name; c.position.copy(b.position); c.quaternion.copy(b.quaternion); c.scale.copy(b.scale); for (const k of b.children) if (k.isBone) c.add(copy(k)); return c; };
  model = { g, inv, eyes, names: bones.map((b) => b.name), make: () => { const r = copy(bones[root]); r.position.set(0, 0, 0); return r; }, clips: Object.fromEntries(Object.entries(hero.act).map(([k, a]) => [k, a.getClip()])), tris: tri.length / 3 }; return model;
}
/** Dark water that stands up: it shows the night at its edges, and light runs down inside it. */
function liquid() {
  const u = { time: { value: 0 }, lit: { value: 1 }, hurt: { value: 0 }, cut: { value: -9 } }, m = new THREE.MeshStandardMaterial({ name: 'EchoGlow', color: new THREE.Color(0.012, 0.045, 0.062), roughness: 0.10, metalness: 0.0, envMapIntensity: 0.9, side: THREE.DoubleSide });
  m.userData.u = u; m.userData.pour = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = `uniform float time; varying vec3 q, wq;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n q=position; transformed+=normal*(.007*sin(position.y*23.+time*5.1+position.x*9.)+.005*sin(position.x*31.-time*6.3+position.z*17.));').replace('#include <project_vertex>', '#include <project_vertex>\n wq=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = `uniform float time, lit, hurt, cut; varying vec3 q, wq; float eh(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float en(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(eh(i),eh(i+vec3(1,0,0)),f.x),mix(eh(i+vec3(0,1,0)),eh(i+vec3(1,1,0)),f.x),f.y),mix(mix(eh(i+vec3(0,0,1)),eh(i+vec3(1,0,1)),f.x),mix(eh(i+vec3(0,1,1)),eh(i+vec3(1,1,1)),f.x),f.y),f.z); }\n${s.fragmentShader}`
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(vNormal); if(dot(normal,normalize(vViewPosition))<0.) normal=-normal;').replace('#include <opaque_fragment>', `{ if(wq.y<cut) discard; float face=clamp(dot(normalize(vViewPosition),normal),0.,1.), rim=pow(1.-face,2.4), run=en(vec3(q.x*7.,q.y*3.2+time*1.7,q.z*7.)), vein=pow(1.-abs(2.*en(vec3(q.x*5.,q.y*2.6+time*1.1,q.z*5.)+3.)-1.),8.);
        outgoingLight*=.62; outgoingLight+=rim*vec3(.13,.46,.66)*(.45+.6*run)*lit+vein*vec3(.03,.16,.23)*lit+pow(run,6.)*vec3(.5,.8,.9)*.45*lit;
        outgoingLight+=hurt*vec3(.35,.8,1.05)*(.4+rim); outgoingLight+=smoothstep(.07,.0,wq.y-cut)*vec3(.4,.9,1.1)*step(-5.,cut); }\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'echo'; return m;
}
/** The pool one waits in: his likeness upside down in it, ring by ring. open: how big. warn: about to come up. */
const well = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { time: { value: 0 }, open: { value: 0 }, eyes: { value: 0 }, warn: { value: 0 }, seed: { value: Math.random() * 50 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 q; uniform float time, open, eyes, warn, seed; void main(){ float l=length(q), a=atan(q.x,q.y), r=open*(.80+.05*sin(a*3.+seed+time)+.04*sin(a*7.-time*1.7)); float k=1.-smoothstep(r-.25,r,l); float ring=pow(.5+.5*sin(l*22.-time*5.),6.)*smoothstep(r,r*.3,l)*.35;
    vec3 c=vec3(.004,.022,.030)*k+vec3(.20,.62,.80)*(ring*k+.6*smoothstep(.06,.0,abs(l-r))*step(.05,open)); vec2 o=vec2(q.x,q.y); float body=smoothstep(1.,.6,length(o*vec2(2.2,1.25)+vec2(.05*sin(q.y*18.+time*3.),0.))); c+=body*vec3(.012,.050,.066)*k; for(int s=-1;s<=1;s+=2){ vec2 e=(q-vec2(.125*float(s)+.012*sin(time*2.+q.y*30.),.22))/vec2(.062,.062*max(.05,eyes)); c+=vec3(.75,1.7,2.1)*step(.02,eyes)*smoothstep(1.,.45,length(e)); }
    float w=warn*(smoothstep(.90,.94,l)*smoothstep(1.,.97,l)+.6*smoothstep(.05,0.,abs(l-(1.-warn)))+.12*l*l)*step(l,1.); c+=vec3(.35,1.05,1.5)*w; gl_FragColor=vec4(c,clamp(k*.85+w*.4,0.,1.)); }` });
const PART = ['core', 'legs', 'armL', 'armR'], FULL = { Idle: 1, Walk: 1, Run: 1, Glide: 1 };

export class Echo extends wader(Gargoyle) {
  constructor(world, spot, hero) {
    const L = likeness(hero), scene = new THREE.Group(), root = L.make(), list = {}; root.traverse((b) => { list[b.name] = b; }); scene.add(root); const mouth = new THREE.Bone(); mouth.name = 'mouth_socket'; (list.cast_socket_R ?? list.hand_R).add(mouth); const mesh = new THREE.SkinnedMesh(L.g, liquid()); mesh.bind(new THREE.Skeleton(L.names.map((n) => list[n]), L.inv), new THREE.Matrix4()); scene.add(mesh);
    super({ scene, animations: [] }, null, { ...(spot.mid ? DEEP : ECHO), home: spot.at, yaw: spot.yaw }, world); this.glow = mesh.material; this.glow.userData.base = 1; this.glow.onBeforeCompile = this.glow.userData.pour; this.wet = mesh.material.userData.u; this.group.name = this.kind = 'echo'; mesh.castShadow = true;
    for (const [k, c] of Object.entries(L.clips)) { if (/^(Aim|Draw|Blink)/.test(k)) continue; const a = this.mixer.clipAction(c); a.play(); a.paused = true; a.setEffectiveWeight(0); this.act[k] = a; } this.long = Object.fromEntries(Object.entries(this.act).map(([k, a]) => [k, a.getClip().duration])); this.mix = {}; this.w = {}; this.clock = { Walk: 0, Run: 0 };
    Object.assign(this.dur, { Wake: spot.mid ? 1.9 : 1.6, Swipe: 0.95, Spit: spot.mid ? 1.2 : 1.0, Dash: 0.55, Hit: 0.45, Taunt: 1.1, Land: 0.3, Hop: 0.5, Sink: 0.45, Death: 1, Walk: 1, Idle: 1 }); this.ready = true; this.reset();
  }
  _plinth() { const [x, z] = this.c.home; this.homeYaw = this.c.yaw ?? Math.PI; this.solid = [x, z, 0, -1]; this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), well()); this.pool.renderOrder = 2; this.pool.frustumCulled = false; this.group.add(this.pool); this.pool.position.set(x, LEVEL, z); this.eyes = []; const e = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 3.2, 3.8) }); for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), e); m.frustumCulled = false; this.eyes.push(m); } this.face = new THREE.Group(); this.face.add(...this.eyes); this.group.add(this.face); }
  reset() { if (!this.ready) return; super.reset(); this.u.stone.value = 0; this.out = 0; this.twitch = 0; this.hidden = false; this.rest = 1 + Math.random() * 2; this.size = 0.8; for (const k in this.mix) this.mix[k] = 0; this.root.visible = false; this.flare = 0; }
  _hide(on) { this.hidden = on; this.target.dead = on ? 1e9 : 0; }
  stun(s) { return this.hidden || this.state === 'erupt' ? false : super.stun(s); }
  /** Water carries lightning, and does not much mind a flame. */
  hurt(d, kind) { super.hurt(d * (kind === 'bolt' ? 1.5 : kind === 'fire' || kind === 'burn' ? 0.7 : 1), kind); }
  _hop(yaw, wait = 0.3) { this.hopYaw = yaw; this.after = wait; this.wary = 2 + Math.random() * 1.5; this._go('hop', 'Dash'); }
  _sink() { this._go('sink', 'Sink'); this.speed *= 0.3; }
  _launch() { this._stalk(0.4 + Math.random() * 0.6); }
  get aloftNow() { return this.state === 'fall'; }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'statue') { this._doze(dt, o); if (Math.random() < dt * 0.8) this.pond?.drop(p.x, p.z, 0.3); return [flat < c.wakeRange * 2.5 ? 2 : 0, 0]; }      // it keeps looking up at him
    if (s === 'wake') { const k = this.st / D.Wake; this.out = smoothstep(k, 0.12, 0.85); if (Math.random() < dt * 26) { spray(fx, this._v[0].set(p.x, LEVEL, p.z), 3, 0.5 * c.scale, 2.6); } if (k < 0.4 && Math.random() < dt * 6) this.pond?.drop(p.x, p.z, 0.8); if (k >= 1) this._launch(); return [3, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; const mine = alive && this.may(), high = h.y > 2.2; this.out = 1; if (alive && this._fidget(dt, fx, flat, off, false)) return [c.turn, 0];
      if (alive && this.think < 0 && Math.abs(off) < 0.7) {
        if (mine && flat < c.swipe.from && h.y < 1.8) { this._go('swipe', 'Swipe'); return [0, 0]; }
        if (mine && this.rest < 0 && flat < 14 && h.y < c.well.high + 0.6 && this.pond?.wet(h.x, h.z)) { this._sink(); this.hunting = true; return [0, 0]; }
        if (flat > c.spit.from[0] && flat < c.spit.from[1] && this.maySpit() && Math.random() < 0.65) { this.spat = 0; this._go('spit', 'Spit'); return [0, 0]; } this.think = 0.35; if (mine && !high && flat < 6.5 && Math.random() < 0.5) { this._hop(this.heading + rand(0.3), 0.05); return [0, 0]; }
      }
      if (!alive) return [0, 0]; const ring = mine && !high ? c.near : 5; if (flat > 8) return [c.turn, c.run, off]; return [c.turn, clamp((flat - ring) * 1.6, -c.walk, mine ? c.run * 0.7 : c.walk), off, mine && this.think < 0.3 ? 0 : (this.way || 1) * 1.8];
    }
    if (s === 'hop') { const k = this.st / D.Dash; if (!this.done) { this.done = true; this.pond?.splash(fx, p.x, p.z, 0.6, 14); } if (k >= 1) this._stalk(this.after); const go = Math.sin(Math.min(1, k) * Math.PI) * c.hop / D.Dash * 1.55, a = wrap(this.hopYaw - this.heading); p.x += Math.sin(this.hopYaw) * go * dt; p.z += Math.cos(this.hopYaw) * go * dt; this.lean = a; return [2, 0]; }
    if (s === 'swipe') { const k = this.st / D.Swipe; if (!this.done && k >= 0.46) { this.done = true; const at = this._v[0].set(p.x + Math.sin(this.heading) * 1.3 * c.scale, 0.9, p.z + Math.cos(this.heading) * 1.3 * c.scale); spray(fx, at, 26, 0.8 * c.scale, 2.5, 0.07); this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 2); } if (k >= 1) { if (alive && Math.random() < 0.5) this._hop(this.heading + Math.PI + rand(0.6), 0.5); else this._stalk(0.7 + Math.random() * 0.8); } return [k < 0.4 ? 6 : 0.5, k > 0.25 && k < 0.5 ? Math.min(4.5, Math.max(0, (flat - 1.1) * 7)) : 0]; }
    if (s === 'spit') {
      const k = this.st / D.Spit, n = c.spit.count; if (k < 0.5) fx.charge('water', this.at('mouth_socket', this._v[0]).clone(), k / 0.5, 0.11 * c.scale);
      while (this.spat < n && k > 0.52 + this.spat * 0.06) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.2, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; } if (k >= 1) this._stalk(0.7 + Math.random() * 0.8); return [k < 0.5 ? 8 : 0, 0];
    }
    if (s === 'sink') { this.out = 1 - smoothstep(this.st, 0, D.Sink); if (!this.done) { this.done = true; this.pond?.splash(fx, p.x, p.z, 0.8, 18); } if (this.st > D.Sink) { this._hide(true); this._go('lurk', 'Idle'); this.far = this.hunting ? 2.6 : 0.9; } return [0, 0]; }
    if (s === 'lurk') { this.out = 0; if (!alive) this.hunting = false; if (Math.random() < dt * 9) this.pond?.drop(p.x, p.z, 0.4); const there = this.hunting && flat < 0.5; if (there || this.st > this.far) { this._go('well', 'Idle'); this.speed *= 0.3; } return [14, there ? 0 : Math.min(c.sink, this.hunting ? 1.5 + flat * 4 : 99), off]; }
    if (s === 'well') { if (this.st > c.well.warn) { this._hide(false); this._go('erupt', 'Idle'); this.bit = false; this.pond?.splash(fx, p.x, p.z, 1.6 * c.scale, 40); spray(fx, this._v[0].set(p.x, LEVEL, p.z), 40, 0.6 * c.scale, 7, 0.07); fx.kick = Math.max(fx.kick, 0.4); this.rest = 5 + Math.random() * 4; } return [6, 0]; }
    if (s === 'erupt') { this.out = smoothstep(this.st, 0, 0.18); if (!this.bit && this.st > 0.05 && this.st < 0.32 && flat < c.well.radius && h.y < c.well.high) this.bit = this._strike(hero, fx, c.well.damage, () => true, this._v[0].set(p.x, 0, p.z)); if (this.st > 1.0) this._stalk(0.6 + Math.random()); return [2, 0]; }
    if (s === 'dead') { this.out = 1 - smoothstep(this.st, 0.1, c.end); if (Math.random() < 0.6) spray(fx, this._v[0].copy(p).setY(p.y + 1.6 * this.out * c.scale), 5, 0.4, 1, 0.07); }
    return super._act(dt, o);
  }
  _poof(fx) { const p = this.position; this.root.visible = false; this.pond?.splash(fx, p.x, p.z, 1.5 * this.c.scale, 40); spray(fx, this._v[0].set(p.x, p.y + 0.2, p.z), 46 * this.c.scale, 0.6 * this.c.scale, 4.5, 0.08); }
  _move(dt, o) { if (!this.hidden) return super._move(dt, o); const b = this.c.body; this.c.body = 0.35; super._move(dt, { ...o, alive: false }); this.c.body = b; }
  _follow() {}
  /** Which of the owl's own moves it borrows: [body, wings, how far through it]. */
  _part() {
    const s = this.state, k = this.st, D = this.dur, go = Math.hypot(this.speed, this.slide), side = this.lean ?? 0;
    if (s === 'statue' || s === 'lurk' || s === 'well') return ['Idle', 'WingsFolded']; if (s === 'wake') { const q = k / D.Wake; return q < 0.8 ? ['Glide', 'WingsFlare', q] : ['Idle', 'WingsSpread']; } if (s === 'erupt') return k < 0.5 ? ['Launch', 'WingsLaunch', 0.35 + k * 0.9] : ['Idle', 'WingsSpread'];
    if (s === 'swipe') return ['Sweep', 'WingsSpread', k / D.Swipe]; if (s === 'spit') return ['Smite', 'WingsSpread', k / D.Spit * 0.9]; if (s === 'hop') { const n = Math.abs(side) < 0.8 ? 'Forward' : Math.abs(side) > 2.3 ? 'Back' : side > 0 ? 'Left' : 'Right'; return [`Dash${n}`, `WingsDash${n}`, k / D.Dash]; }
    if (s === 'sink' || s === 'dead') return ['Land', 'WingsFolded', 0.45]; if (s === 'hit' || s === 'land') return ['DashBack', 'WingsFlare', 0.35 + 0.3 * k]; if (s === 'taunt') return ['BurstBoth', 'WingsFlare', k / D.Taunt]; if (s === 'fall') return ['Air', 'WingsFlare', 0.5]; return go > 3.6 ? ['Run', 'WingsFolded'] : go > 0.4 ? ['Walk', 'WingsFolded'] : ['Idle', 'WingsSpread'];
  }
  _pose(dt, hero) {
    if (!this.ready || this.state === 'gone') { if (this.face) this.face.visible = false; return; } const s = this.state, t = this.t, o = this.out, c = this.c; this.root.visible = o > 0.01; this.face.visible = o > 0.6;
    if (this.root.visible) {
      const [body, wings, k] = this._part(), L = this.long, go = Math.hypot(this.speed, this.slide) * (this.speed < -0.3 ? -1 : 1); this.clock.Walk = (this.clock.Walk + dt * go / 1.7 / c.scale) % 1; const f = (this.clock.Walk + 1) % 1; let sum = 0, wing = 0;
      for (const n in this.act) { const [a, part] = n.split(':'), on = part ? a === body : a === wings, w = this.mix[n] = damp(this.mix[n] ?? 0, on ? 1 : 0, 16, dt); if (w < 0.01 && !on) { this.mix[n] = 0; this.act[n].setEffectiveWeight(0); continue; } if (part === 'core') sum += w; else if (!part) wing += w; }
      for (const n in this.act) { const w = this.mix[n]; if (!w) continue; const [a, part] = n.split(':'), A = this.act[n], d = L[n]; A.enabled = true; A.setEffectiveWeight(w / Math.max(0.01, part ? sum : wing)); A.time = (part ? a === body : a === wings) && k !== undefined ? clamp(k, 0, 0.999) * d : a === 'Walk' || a === 'Run' ? f * d : a in FULL || /Spread|Folded/.test(a) ? t % d : Math.min(A.time, d * 0.999); }
      this.mixer.update(0); this.root.position.y = this.position.y; const tall = lerp(-2.3 * c.scale, 0, Math.min(1, o)); this.bones.root.position.y = tall / c.scale; this.root.rotation.x += -this.nod * 0.5; this.root.rotation.z += this.tilt * 0.6 + (s === 'wake' ? 0.03 * Math.sin(t * 9) : 0); this.root.scale.set(c.scale * (s === 'dead' ? 1 + 0.25 * (1 - o) : 1), c.scale, c.scale * (s === 'dead' ? 1 + 0.25 * (1 - o) : 1)); this.root.updateMatrixWorld(true);
      this.bones.head.matrixWorld.decompose(this.face.position, this.face.quaternion, this.face.scale); this.eyes.forEach((m, i) => m.position.copy(model.eyes[i]));
    }
    this.target.pos.set(this.position.x, this.position.y + (o > 0.5 ? 1.15 * c.scale : 0.35), this.position.z); const u = this.wet; u.time.value = t; u.hurt.value = this.u.flash.value; u.cut.value = o < 0.99 ? (this.pond?.wet(this.position.x, this.position.z) ? LEVEL - 0.02 : 0.02) : -9; if (['swipe', 'spit'].includes(s) && !this.done) this.flare = 1; this.flare = Math.max(0, this.flare - 2 * dt); u.lit.value = (1 + 0.6 * this.flare);
  }
  update(dt, hero, fx, solids, camera) {
    this.twitch = Math.max(0, this.twitch - 1.1 * dt); super.update(dt, hero, fx, solids, camera); const u = this.pool.material.uniforms, s = this.state, p = this.position, c = this.c, gone = s === 'gone', low = s === 'statue' || s === 'lurk' || s === 'well'; this.size = damp(this.size, gone || !(low || s === 'wake' || s === 'sink' || s === 'erupt') ? 0 : s === 'statue' ? 0.8 : 1, 4, dt); u.time.value = this.t; u.open.value = this.size;
    u.warn.value = s === 'well' ? clamp(this.st / c.well.warn, 0.01, 1) : 0; u.eyes.value = damp(u.eyes.value, s === 'statue' ? 0.35 + 0.65 * this.twitch : s === 'lurk' ? 1 : 0, 8, dt); this.pool.position.set(p.x, Math.max(LEVEL, solids.ground(p.x, p.z, 0.3)) + 0.015, p.z); this.pool.rotation.y = this.heading; this.pool.scale.setScalar(this.hidden && s === 'well' ? c.well.radius : 1.25 * c.scale); this.pool.visible = this.size > 0.03;
  }
  _cull(camera, dist) { this.ball.center.copy(this.target.pos); this.view.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const seen = dist < 7 || this.view.intersectsSphere(this.ball); for (const m of this.meshes) { m.visible = seen; m.castShadow = dist < 7 && this.out > 0.9; } }
}

/** One spot for each: [x, z]. yaw: the way the statues look. */
export const naiadAt = (x, z, yaw, team, mid = false) => ({ kind: 'naiad', at: [x, z], yaw, team, mid, make: (w, s) => new Naiad(w, s) });
export const echoAt = (x, z, team, mid = false) => ({ kind: 'echo', at: [x, z], team, mid, make: (w, s) => new Echo(w, s, w.owl) });

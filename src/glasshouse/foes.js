import * as THREE from 'three';
import { Brass, forge, rig, leaf, sheet, LEAFY, along, wedge } from '../brass.js';
import { as } from '../finish.js';
import { sculpted } from '../sculpt.js';
import { LION, Lion } from '../guards.js';
import { Bat } from '../bats.js';
import { Hound, ringMaterial } from '../observatory/beasts.js';
import { sweep, v3, rnd } from '../masonry.js';

/**
 * Who lives in the glasshouse.
 * The thorn stags were clipped out of box and yew by a gardener who is long gone, and have grown out since. They stand among the shrubs until the owl comes near, then lower their antlers: a sweep up close, a charge along a line that one can see coming,
 * and thorns for an owl on the wing. A stag that charges into a wall hangs there by its antlers. They burn well.
 * The moths sleep on the columns with their wings shut. A moth wants the owl less than it wants his fire: a flame that burns anywhere near draws it away from him, and into the basket if he has lit one.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, PI = Math.PI, { sin, cos, max, min, hypot } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a, G = 15;

const STAG = {
  ...LION, hp: 11, scale: 1.0, ledge: 0, size: 0.75, fx: 'thorn', heat: [1.2, 0.3, 0.5], wakeRange: 10, walk: 1.9, run: 5.4, near: 2.1, body: 0.8, tall: 1.8, poise: 3, dust: 0.6, end: 0.35, gait: {}, plain: 0, edge: 0.55, tint: [0.62, 0.68, 0.66], dodge: 0.18, hop: 2.6, ail: 'bleed',
  swipe: { damage: 9, reach: 2.7, arc: 1.0, from: 2.7 }, pounce: { damage: 0, reach: 0, from: [99, 0], air: 0.5, high: 0 }, roar: { damage: 0, half: 0, speed: 1, far: 0, rest: 99 },
  charge: { damage: 14, from: [4.2, 13], far: 14, speed: 15, wide: 0.95, warn: 0.95, rest: 4.5, stuck: 2.6 }, spit: { damage: 6, radius: 0.8, speed: 14, count: 3 }, open: 1.5, burns: 1.35,
};
const HART = { ...STAG, hp: 22, scale: 1.42, size: 1.05, wakeRange: 12, near: 2.8, body: 1.1, tall: 2.4, poise: 6, dust: 0.9, walk: 1.8, run: 5.6, dodge: 0.05,
  swipe: { damage: 13, reach: 3.6, arc: 1.0, from: 3.5 }, charge: { ...STAG.charge, damage: 17, wide: 1.25, from: [5, 15], far: 17, speed: 16 }, slam: { damage: 14, radius: 4.0, from: 5, warn: 1.05 }, spit: { damage: 7, radius: 0.9, speed: 14, count: 5 } };
const DURATION = { Wake: 1.4, Idle: 1, Walk: 1, Run: 1, SideL: 1, SideR: 1, Bite: 0.95, Pounce: 1, Taunt: 1.5, Land: 0.45, Hit: 0.45, Hop: 0.55, Death: 1, Perch: 1, Fly: 1, Dive: 1, SwipeL: 0.95, SwipeR: 0.95, Slam: 1.7, Spit: 1.2 };

// ---------------------------------------------------------------- the stag
const THORN = as('horn', [0.42, 0.24, 0.15]), LEAF = [[0.050, 0.140, 0.040], [0.080, 0.195, 0.05], [0.032, 0.10, 0.045], [0.13, 0.20, 0.050], [0.17, 0.10, 0.035]].map((c) => as('leaf', c, LEAFY)), ROSE = [0.58, 0.035, 0.10], EYE = [1.7, 0.22, 0.42], SAP = [1.3, 0.16, 0.34];
const S = { hip: 1.10, legs: [0.52, 0.58], wide: [0.17, 0.18], long: [0.42, 0.44], neck: [0.16, 0.22], head: [0.44, 0.24], drop: 0.2 };
const TREE = { hips: [null, 0, S.hip, -S.long[0] - 0.1], spine: ['hips', 0, 0.03, S.long[0]], chest: ['spine', 0, 0.02, S.long[1]], neck: ['chest', 0, S.neck[0], S.neck[1]], head: ['neck', 0, S.head[0], S.head[1]], jaw: ['head', 0, -0.05, 0.05], mouth_socket: ['head', 0, 0.35, 0.35],
  armL: ['chest', S.wide[1], -0.05, 0.08], handL: ['armL', 0, -S.legs[0], 0], armR: ['chest', -S.wide[1], -0.05, 0.08], handR: ['armR', 0, -S.legs[0], 0], legL: ['hips', S.wide[0], -0.04, 0], footL: ['legL', 0, -S.legs[0], 0], legR: ['hips', -S.wide[0], -0.04, 0], footR: ['legR', 0, -S.legs[0], 0], tail0: ['hips', 0, 0.16, -0.26] };
const LEGS = [['armL', 'handL', 1, 1], ['armR', 'handR', -1, 1], ['legL', 'footL', 1, 0], ['legR', 'footR', -1, 0]], up = v3(0, 1, 0), O = v3(0, 0, 0);
const egg = (x, y, z, a, b, c) => new THREE.SphereGeometry(1, 14, 10).scale(a, b, c).translate(x, y, z);
/** Turns a leaf so that it grows along `dir` with its good side `out`. */
const facing = (dir, out) => { const x = dir.clone().cross(out).normalize(); return new THREE.Matrix4().makeBasis(x, dir, x.clone().cross(dir)); };
let stag = null;
function topiary() {
  // the wood of it is carved (tools/foes/glasshouse.py); leaves, thorns and roses go on here
  if (stag) return stag; const names = Object.keys(TREE), { put, metal, glass, merged } = forge(names), q = new THREE.Quaternion(); let id = 0;
  /** Leaves on an egg, that lie back the way the coat of a beast does, thickest along the top. bare: how much of the underside shows through. */
  const coat = (bone, [x, y, z], [a, b, c], n, l = 0.17, bare = 0.35) => { for (let i = 0; i < n; i++) { const k = 1 - 2 * (i + 0.5) / n, f = i * 2.39996, s = Math.sqrt(1 - k * k), d = v3(cos(f) * s, sin(f) * s, k); if (d.y < -0.1 + 0.9 * (rnd(++id, 9) - 1 + bare)) continue; const at = v3(x + d.x * a, y + d.y * b, z + d.z * c), out = v3(d.x / a, d.y / b, d.z / c).normalize(), lay = out.clone().multiplyScalar(0.55 + 0.5 * rnd(id, 5)).add(v3(rand(0.45), rand(0.35) - 0.10, -0.75)).normalize(), t = l * (0.6 + 0.75 * rnd(id, 2)); put(metal, leaf(t, t * 0.27, { bend: 0.1 + 0.25 * rnd(id, 7), n: 3 }).applyMatrix4(facing(lay, out)).translate(at.x, at.y, at.z), LEAF[rnd(id, 6) < 0.10 ? 4 : id % 4], bone); } };
  const thorn = (bone, at, d, l = 0.13, r = 0.018) => { const h = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(0, -0.02, 0), v3(0, l * 0.5, l * 0.05), v3(0, l, l * 0.22)]), 4, r, 6), p = h.attributes.position; for (let i = 0; i < p.count; i++) { const t = clamp(p.getY(i) / l, 0, 1), c = l * 0.22 * t * t, w = (1 - t) ** 0.8 * (1 + 0.8 * (1 - t) ** 6); p.setXYZ(i, p.getX(i) * w, p.getY(i), c + (p.getZ(i) - c) * w); } h.computeVertexNormals(); put(metal, h.applyQuaternion(q.setFromUnitVectors(up, d.clone().normalize())).translate(at.x, at.y, at.z), THORN, bone); };
  const rose = (bone, at, r) => { put(glass, new THREE.SphereGeometry(r * 0.24, 8, 6).translate(at.x, at.y + r * 0.45, at.z), SAP, bone); for (let i = 0; i < 13; i++) { const t = i / 12, a = i * 2.4, w = r * (0.26 + 0.74 * t), open = 0.15 + 0.95 * t, P = (u, v) => { const b = a + u * (1.25 - 0.45 * t), y = v * r * (1.05 - 0.35 * t), k = w * (0.35 + 0.65 * sin(v * 1.7)) + v * v * r * 0.45 * open * (1 - 0.3 * u * u); return v3(at.x + cos(b) * k, at.y - r * 0.15 + y - 0.35 * r * t * v * v - 0.10 * r * u * u * v, at.z + sin(b) * k); }; put(metal, sheet(P, 5, 4, { tone: (u, v) => ROSE.map((c) => c * (0.35 + 0.85 * v) * (0.7 + 0.45 * t)) }), as('petal', ROSE), bone); } for (let i = 0; i < 4; i++) put(metal, leaf(r * 1.3, r * 0.36).rotateX(1.25).rotateY(i * 1.6 + 0.4).translate(at.x, at.y - r * 0.15, at.z), LEAF[i], bone); };
  coat('chest', [0, 0.0, 0.0], [0.235, 0.33, 0.37], 230); coat('spine', [0, 0.02, 0.03], [0.205, 0.235, 0.40], 150); coat('hips', [0, 0.03, -0.02], [0.225, 0.265, 0.32], 170); coat('neck', [0, 0.10, 0.02], [0.165, 0.25, 0.18], 110, 0.20, 0.7); coat('neck', [0, 0.34, 0.15], [0.11, 0.19, 0.12], 60, 0.15, 0.7); coat('head', [0, 0.095, -0.015], [0.075, 0.060, 0.10], 34, 0.10);
  for (let i = 0; i < 26; i++) { const t = i / 25, s = i % 2 ? 1 : -1, l = 0.22 + 0.12 * rnd(i, 4); put(metal, leaf(l, l * 0.17, { bend: 0.4 }).rotateX(-0.9 - 0.4 * t).rotateZ(s * (0.10 + 0.5 * rnd(i, 1))).translate(s * 0.02, 0.50 - 0.50 * t, 0.16 - 0.32 * t), LEAF[i % 5], 'neck'); }      // a mane down the back of the neck
  for (const s of [-1, 1]) {
    put(glass, new THREE.SphereGeometry(0.024, 12, 9).scale(0.7, 0.85, 1.2).translate(s * 0.080, 0.058, 0.130), EYE, 'head'); for (let i = 0; i < 3; i++) put(metal, leaf(0.24 - 0.05 * i, 0.046, { fold: 0.9, n: 6 }).rotateX(-0.5 - 0.2 * i).rotateZ(-s * (1.05 + 0.2 * i)).translate(s * 0.075, 0.10, -0.02), LEAF[i], 'head');
    // what grows on the antlers: a thorn at the end of each tine, ivy, and roses that have found their way up
    const beam = [[0.05, 0.12, 0], [0.13, 0.30, -0.10], [0.30, 0.52, -0.16], [0.44, 0.78, -0.10], [0.46, 1.02, 0.06], [0.38, 1.20, 0.20]].map(([x, y, z]) => v3(s * x, y, z));
    for (const [i, x, y, z, r] of [[0, 0.10, 0.22, 0.34, 0.024], [1, 0.20, 0.42, 0.26, 0.024], [2, 0.56, 0.62, 0.14, 0.024], [3, 0.66, 0.98, 0.04, 0.022], [4, 0.62, 1.24, 0.10, 0.018], [2, 0.42, 0.72, -0.36, 0.020], [4, 0.30, 1.30, -0.06, 0.018]]) { const e = v3(s * x, y, z), m = beam[i].clone().lerp(e, 0.5).add(v3(0, -0.05, 0.03)), d = e.clone().sub(m).normalize(); thorn('head', e.addScaledVector(d, -0.035), d, 0.19, r * 0.72); } thorn('head', beam[5].clone(), v3(-s * 0.4, 1, 0.8), 0.15, 0.015);
    for (let i = 0; i < 24; i++) { const t = rnd(i, s + 5) * 4.9, a = Math.floor(t), p = beam[a].clone().lerp(beam[a + 1], t - a), d = v3(rand(), rand(), rand()).normalize(); if (i % 3 === 1) thorn('head', p.addScaledVector(d, 0.02), d, 0.10, 0.012); else put(metal, leaf(0.13, 0.042).applyQuaternion(q.setFromUnitVectors(up, d)).translate(p.x + d.x * 0.025, p.y + d.y * 0.025, p.z + d.z * 0.025), LEAF[i % 4], 'head'); } rose('head', beam[2].clone().add(v3(0, 0.04, 0.05)), 0.085); rose('head', beam[4], 0.065);
  }
  for (const [a, h, s, fore] of LEGS) { const f = fore ? 1 : 1.15; coat(a, [0, 0.0, 0], [0.12 * f, 0.17, 0.13 * f], 40, 0.14, 0.7); thorn(h, v3(0, -0.10, -0.035), v3(0, 0.3, -1), 0.10, 0.014); thorn(h, v3(s * 0.03, -0.30, 0), v3(s, 0.4, -0.3), 0.08, 0.012); thorn(a, v3(s * 0.05, -0.32, -0.02), v3(s, 0.3, -0.5), 0.09, 0.013); for (let i = 0; i < 6; i++) put(metal, leaf(0.10, 0.028).rotateX(2.3).rotateY(i * 1.05).translate(sin(i * 1.05) * 0.035, -S.legs[1] + 0.15, cos(i * 1.05) * 0.035), LEAF[i % 5], h); }
  // a spine of long thorns, a bob of ferns, and light in the seams
  for (let i = 0; i < 9; i++) { const [bone, z, y] = i < 3 ? ['chest', 0.22 - i * 0.16, 0.27] : i < 6 ? ['spine', 0.34 - (i - 3) * 0.16, 0.20] : ['hips', 0.18 - (i - 6) * 0.15, 0.22]; thorn(bone, v3(0, y, z), v3(0, 1, -0.55), 0.30 - 0.012 * i, 0.026); } for (let i = 0; i < 9; i++) put(metal, leaf(0.34, 0.055, { bend: 0.4, n: 6 }).rotateX(-1.9 + 0.12 * (i % 3)).rotateY((i - 4) * 0.22), LEAF[i % 4], 'tail0');
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(glass, new THREE.SphereGeometry(0.015, 6, 6).scale(1, 4.5 - 0.4 * i, 1).rotateZ(s * 0.5).translate(s * (0.222 - 0.008 * i), -0.05 - 0.02 * (i % 2), 0.20 - 0.10 * i), SAP, 'chest'); rose('chest', v3(0.17, 0.25, 0.16), 0.10); rose('hips', v3(-0.18, 0.18, 0.02), 0.09); return (stag = { ...merged(), sculpt: sculpted('stag', names), metalness: 0, roughness: 0.82 });
}

/** The line a stag is about to come down: thorns pointing the way. */
const lane = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, span: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=vec2(position.x,-position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 q; uniform float k,span; void main(){ float y=(.5-q.y*.5)*span, x=abs(q.x), e=smoothstep(.84,.95,x)*smoothstep(1.,.97,x); float n=fract(y*.8+x*.9), a=smoothstep(.0,.5,n)*smoothstep(.62,.5,n)*smoothstep(.85,.2,x); float go=smoothstep(0.,.08,k*1.15-y/span); gl_FragColor=vec4(vec3(1.7,.30,.46)*(a*.8+e*.9+.08)*go*(.35+.65*k)*smoothstep(0.,.05,.5-abs(q.y)*.5),1.); }' }));
export const thornRing = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), ringMaterial([1.7, 0.30, 0.46])); m.visible = false; m.renderOrder = 3; m.frustumCulled = false; return m; };
/** Leaves and thorns that fly from a blow. */
export function clippings(fx, at, n, wide = 0.4, fast = 3, size = 0.07) { for (let i = 0; i < n; i++) fx.sparks.add(at.x + rand(wide), at.y + rand(wide), at.z + rand(wide), rand(fast), rand(fast) + 1.5, rand(fast), 0.5 + Math.random() * 0.8, size, i % 3 ? [0.22, 0.55, 0.16] : [0.95, 0.16, 0.28], [0.03, 0.08, 0.02], { drag: 1.6, rise: -4 }); }

export class Stag extends Brass {
  kind = 'stag';
  constructor(world, { at, mid = false, yaw, face }) {
    super(rig(topiary(), TREE), { ...(mid ? HART : STAG), home: at, face, yaw }, world); this.big = mid; this.S = S; this.group.name = 'stag'; Object.assign(this.dur, DURATION); this.p = { up: 0, lean: 0, nod: 0, jaw: 0, reach: 0, lift: 0, tuck: 0, toss: 0 }; this.step = Math.random();
    this.marker = lane(); this.marker.visible = false; this.marker.renderOrder = 3; this.group.add(this.marker); if (mid) { this.ring = thornRing(); this.group.add(this.ring); } this.made = true; this.reset();
  }
  _plinth() { const [x, z] = this.c.home, [sx, sz] = this.c.face ?? [0, z - 9]; this.solid = [x, z, 0, -1]; this.homeYaw = this.c.yaw ?? Math.atan2(sx - x, sz - z); }
  reset() { if (!this.made) return; super.reset(); this.position.y = 0; this.u.stone.value = 0; this.hoarse = 99; this.cries = []; this.rest = 1 + Math.random() * 2; this.volley = 1 + Math.random() * 2; this._unmark(); for (const k in this.p) this.p[k] = 0; this.flare = 0; this.posed1 = false; this.lit = 0.12; this.hits = 0; }
  _unmark() { this.marker.visible = false; if (this.ring) this.ring.visible = false; this.path = null; }
  get aloftNow() { return this.state === 'fall' || (this.state === 'hop' && this.done); }
  _launch() { this._stalk(0.2 + Math.random() * 0.6); }
  _fall() { this._unmark(); super._fall(); }
  stun(t) { const did = super.stun(t); if (did) this._unmark(); return did; }
  /** Dry wood: fire bites deeper, and so does everything while it hangs by its antlers. */
  hurt(d, kind) { if (d && kind !== 'burn') { if (kind === 'fire') d *= this.c.burns; if (this.state === 'stuck') { d *= this.c.open; this.hurtSum = -9; } this.shed = 1; } super.hurt(d, kind); if (this.state === 'hit') this._unmark(); }
  _dust(fx, n, at = this.position) { super._dust(fx, n, at); if (n > 4) clippings(fx, this._v[2].copy(at).setY(at.y + 0.3), Math.ceil(n * 0.4 * fx.rich), 0.5 * this.c.scale, 2.5); }
  _spit(hero) {                                                          // a spread of thorns off its antlers
    const from = this.at('mouth_socket', this._v[0]).clone(), to = this._v[1].copy(hero.position), c = this.c.spit, n = c.count; to.y += 1.1; const d = from.distanceTo(to) / c.speed; to.x += sin(hero.heading) * hero.speed * d * 0.5; to.z += cos(hero.heading) * hero.speed * d * 0.5; to.sub(from).normalize().multiplyScalar(c.speed);
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.17; this.shots.push({ p: from.clone(), v: v3(to.x * cos(a) + to.z * sin(a), to.y, to.z * cos(a) - to.x * sin(a)), age: i === (n - 1) / 2 ? 0 : 0.9 }); }      // only the middle one follows him
  }

  _act(dt, o) {
    const { hero, fx, h, p, dx, dz, flat, off, alive } = o, c = this.c, s = this.state, K = c.charge, D = this.dur; if (this.shed) { this.shed = 0; clippings(fx, this.target.pos, 14 * fx.rich, 0.35 * c.scale, 3); }
    if (s === 'wake') { if (this.wait > 0) { this.wait -= dt; this.st = 0; return [0, 0]; } this.lit = smoothstep(this.st, 0.1, 0.8); if (this.st < 0.9) { this.rattle = 1; if (Math.random() < 0.4) clippings(fx, this.target.pos, 3, 0.5 * c.scale, 1.5); } if (this.st > D.Wake) this._launch(); return [this.st > 0.9 ? 3 : 0, 0]; }
    if (s === 'stalk') {
      this.rest -= dt; this.volley -= dt; if (alive && this.may()) {
        if (this.rest < 0 && this.think < 0.4 && flat > K.from[0] && flat < K.from[1] && h.y < p.y + 1.9 && Math.abs(off) < 0.6) { this.rest = K.rest * (0.8 + 0.6 * Math.random()); this.cut = false; this._go('lunge', 'Pounce'); return [0, 0]; }
        if (c.slam && this.think < 0 && flat < c.slam.from && h.y < 1.8 && Math.random() < 0.35) { this._go('slam', 'Slam'); return [0, 0]; }
      }
      if (alive && this.volley < 0 && flat < 16 && Math.abs(off) < 0.6 && (h.y > 2 || (this.big && flat > 6)) && (this.maySpit?.() ?? true)) { this.volley = (h.y > 2 ? 2.4 : 5) + 2 * Math.random(); this._go('spit', 'Spit'); return [0, 0]; }
    }
    if (s === 'lunge') {                                                  // head down, one hoof scraping, then as straight as a wall
      const M = this.marker, u = M.material.uniforms; if (this.st < K.warn || !this.path) {
        if (this.st < K.warn * 0.7 || !this.path) { const a = this.heading, x = sin(a), z = cos(a), S0 = this.world.solids, far = min(...[-0.45, 0.45].map((w) => { const at = this._v[0].set(p.x + z * w, 0.9, p.z - x * w); return K.far * S0.sight(at, this._v[1].set(at.x + x * K.far, 0.9, at.z + z * K.far), 0.25, true); })); this.path = { yaw: a, x, z, wall: far < K.far - 0.3, far: max(0.8, far - c.body * 0.8), ox: p.x, oz: p.z }; }
        const P = this.path; if (Math.random() < 0.25) super._dust(fx, 3); M.visible = true; u.k.value = smoothstep(this.st, 0, K.warn * 0.85); u.span.value = P.far; M.position.set(p.x + P.x * P.far / 2, p.y + 0.07, p.z + P.z * P.far / 2); M.rotation.y = P.yaw; M.scale.set(K.wide, 1, P.far / 2); return [this.st < K.warn * 0.7 ? 7 : 0, 0];
      }
      const P = this.path; if (!this.done) { this.done = true; this.left = 0; this.went = 0; P.ox = p.x; P.oz = p.z; M.visible = false; fx.kick = max(fx.kick, 0.25); } const t = this.st - K.warn, want = min(P.far, K.speed * max(0, t - 0.10) + 20 * min(0.1, t) ** 2), d = max(0, want - this.left), x0 = p.x, z0 = p.z; this.left = want; p.x += P.x * d; p.z += P.z * d; this.run = 1; if (Math.random() < 0.5) this._dust(fx, 6);
      if (!this.cut && alive) { const x = h.x - p.x, z = h.z - p.z, a = x * P.x + z * P.z, b = Math.abs(x * P.z - z * P.x); if (a > -0.8 * c.scale && a < 1.7 * c.scale && b < K.wide && h.y < p.y + 2.0 * c.scale && this._strike(hero, fx, K.damage, () => true, this._v[3].set(p.x - P.x * 3, 0, p.z - P.z * 3), 'bleed')) { this.cut = true; hero.knock.multiplyScalar(1.7); } }
      if (want >= P.far - 0.01) { this.speed = 0; if (P.wall) { fx.kick = max(fx.kick, 0.6); this._dust(fx, 30, this.at('head', this._v[0]).clone()); this._unmark(); this.lie = K.stuck; this._go('stuck'); } else { this._unmark(); this.speed = 4; this._go('land', 'Land'); } } return [0, 0];
    }
    if (s === 'stuck') { this.rattle = 0.7 * (0.5 + 0.5 * sin(this.st * 9)); if (this.st > this.lie) { this.hurtSum = 0; this._dust(fx, 12); this._hop(this.heading + PI, 0.5); } return [0, 0]; }
    if (s === 'swipe') {                                                  // the antlers go low and come across
      const k = this.st / D.Bite; if (!this.done && k >= 0.46) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.7 * c.scale, p, 'bleed'); } if (k >= 1) { const wait = 0.9 + Math.random(); if (alive && flat < 3.5 && Math.random() < 0.5) this._hop(this.heading + PI + rand(0.5), wait * 0.6); else this._stalk(wait); } return [k < 0.38 ? 6 : 0.5, k > 0.32 && k < 0.5 ? min(4.5, max(0, (flat - 1.4) * 7)) : 0];
    }
    if (s === 'slam') {                                                   // rears, comes down, and briars go up all round
      const t0 = c.slam.warn, M = this.ring; if (!this.done) { M.visible = true; M.position.set(p.x, p.y + 0.07, p.z); M.scale.setScalar(c.slam.radius); M.material.uniforms.k.value = this.st / t0; }
      if (!this.done && this.st >= t0) { this.done = true; M.visible = false; const at = v3(p.x, p.y + 0.2, p.z); fx.explode('thorn', at, c.slam.radius * 0.7, true); this._dust(fx, 40, at); for (let i = 0; i < 60 * fx.rich; i++) { const a = Math.random() * TAU, r = c.slam.radius * (0.4 + 0.6 * Math.random()); fx.sparks.add(p.x + cos(a) * r, p.y + 0.1, p.z + sin(a) * r, 0, 4 + 3 * Math.random(), 0, 0.5, 0.09, this.K.hot, this.K.cool, { drag: 2, rise: -9 }); } this._strike(hero, fx, c.slam.damage, () => flat < c.slam.radius && h.y < p.y + 1.2, at, 'bleed'); }
      if (this.st > D.Slam) this._stalk(1 + Math.random()); return [this.st < t0 * 0.7 ? 3 : 0, 0];
    }
    if (s === 'spit') { const k = this.st / D.Spit; if (k < 0.52) fx.charge('thorn', this.at('mouth_socket', this._v[0]).clone(), k / 0.52, 0.10); if (!this.done && k > 0.55) { this.done = true; this._spit(hero); } if (k >= 1) this._stalk(0.7 + Math.random()); return [k < 0.5 ? 4 : 0, 0]; }
    if (s === 'dead') { if (this.st > c.end) { this._unmark(); this._shatter(fx); clippings(fx, this.target.pos, 60 * fx.rich, 0.6 * c.scale, 5, 0.09); this._go('gone', null); } return [0, 0]; } if (s === 'gone') return [0, 0];
    return Lion.prototype._act.call(this, dt, o);
  }

  _targets(s) {
    const t = { up: 0, lean: 0, nod: 0, jaw: 0, reach: 0, lift: 0, tuck: 0, toss: 0 }, D = this.dur, k = this.st;
    if (s === 'wake') { const h = smoothstep(k, 0.6, 0.95) * (1 - smoothstep(k, 1.1, 1.4)); Object.assign(t, { nod: -0.5 * h, jaw: h, toss: 0.25 * sin(k * 16) * h }); }
    else if (s === 'swipe') { const q = k / D.Bite; Object.assign(t, q < 0.38 ? { up: -0.10, lean: 0.10, nod: 1.0, toss: -0.75 } : q < 0.60 ? { lean: -0.06, nod: 0.75, toss: 0.95, reach: 0.25, up: 0.02 } : { nod: 0.1 }); }
    else if (s === 'lunge') Object.assign(t, this.done ? { nod: 1.15, lean: 0.05, up: -0.06 } : { nod: 1.05, up: -0.12, lean: 0.12, toss: 0.10 * sin(k * 10) }); else if (s === 'stuck') Object.assign(t, { nod: 1.0, up: -0.12, lean: 0.12, toss: 0.35 * sin(k * 8.5), jaw: 0.6 }); else if (s === 'spit') Object.assign(t, k / D.Spit < 0.52 ? { nod: -0.35, up: -0.05 } : { nod: 0.75, toss: 0.1 }); else if (s === 'hop') Object.assign(t, this.done ? { tuck: 0.5 } : { up: -0.16 }); else if (s === 'land') t.up = -0.16 * (1 - k / D.Land); else if (s === 'taunt') { const h = sin(clamp(k / D.Taunt, 0, 1) * PI); Object.assign(t, { nod: -0.6 * h, jaw: h, toss: 0.3 * h * sin(k * 7) }); }
    else if (s === 'hit' || s === 'fall') Object.assign(t, { up: -0.14, lean: 0.10, nod: -0.4, toss: 0.4, jaw: 0.6 }); else if (s === 'dead') Object.assign(t, { up: -0.32, nod: 0.7, tuck: 0.2, jaw: 0.8 }); else if (s === 'stalk') { t.up = -0.02; t.nod = this.speed > 3 ? 0.25 : 0.12; } return t;
  }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const s = this.state; if (s === 'statue' && this.posed1) return; this.posed1 = s === 'statue'; const B = this.bones, p = this.p, T = this._targets(s), q = ['swipe', 'spit'].includes(s) ? 15 : 9; for (const k in T) p[k] = s === 'statue' ? T[k] : damp(p[k], T[k], q, dt);
    this.run = max(0, (this.run ?? 0) - dt * 4); const v = max(this.speed / this.c.scale, s === 'lunge' && this.done ? 7.5 : 0), side = this.slide / this.c.scale, go = hypot(v, side), run = smoothstep(go, 2.2, 4), stride = lerp(0.72, 2.0, run), Y = S; this.step += go * dt / stride * Math.sign(v || 1); this.clock.Walk = (this.step % 1 + 1) % 1; const W = this.step * TAU, t = this.t, stands = p.stand = damp(p.stand ?? 0, s === 'slam' && !this.done ? 1 : 0, s === 'slam' && !this.done ? 7 : 15, dt), still = s === 'statue' ? 0 : 1;
    const bob = run * 0.09 * sin(W) + (1 - run) * 0.02 * sin(W * 2) * min(1, go), sink = p.up + still * 0.012 * sin(t * 2.1) + bob; B.hips.position.set(0, Y.hip + sink * lerp(1, 0.75, stands) + 0.02 * stands, -Y.long[0] - 0.1 + 0.25 * stands); B.hips.rotation.set(p.lean + run * 0.13 * cos(W) - 1.0 * stands, 0, 0.03 * sin(W) * min(1, go), 'YXZ'); B.spine.rotation.set(-p.lean * 0.7 - run * 0.16 * cos(W) - 0.1 * stands, 0, 0); B.chest.rotation.set(-p.lean * 0.6 + run * 0.08 * cos(W) + 0.15 * stands, 0, 0);
    B.neck.rotation.set(p.nod * 0.95 + 0.10 * run + 0.45 * stands, p.toss * 0.45, 0, 'YXZ'); B.head.rotation.set(0.12 + p.nod * 0.28 + 0.3 * stands, p.toss * 0.35, -p.toss * 0.5, 'YXZ'); B.jaw.rotation.set(0.04 + p.jaw * 0.4, 0, 0); B.tail0.rotation.set(0.5 + 0.2 * run, still * 0.3 * sin(t * 4.3) * max(0, sin(t * 0.7)), 0, 'YXZ');
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); if (!['lunge', 'stuck', 'swipe', 'spit'].includes(s)) Hound.prototype._watch.call(this, dt, hero, s); else this.look = 0; }
    const scrape = s === 'lunge' && !this.done ? max(0, sin(this.st * 14)) : 0; for (const [arm, hand, sx, fore] of LEGS) {      // the feet are planted, or step in pairs; then the legs are bent to reach them
      const trot = (sx > 0) === !!fore ? 0 : 0.5, gallop = fore ? 0.5 + (sx > 0 ? 0.08 : 0) : (sx > 0 ? 0.08 : 0), ph = (((this.step + lerp(trot, gallop, run)) % 1) + 1) % 1, air = ph < 0.45 ? sin(ph / 0.45 * PI) : 0, fwd = ph < 0.45 ? lerp(-0.5, 0.5, smoothstep(ph / 0.45, 0, 1)) : lerp(0.5, -0.5, (ph - 0.45) / 0.55), amt = min(1, go * 1.6), z0 = fore ? Y.long[1] + 0.0 : -Y.long[0] - 0.12;
      const f = this._v[0].set(sx * (Y.wide[fore ? 1 : 0] + 0.01) + fwd * stride * 0.5 * amt * side / (go || 1), 0.03 + air * amt * lerp(0.17, 0.34, run), z0 + fwd * stride * lerp(0.52, 0.52, run) * amt * (go ? Math.abs(v) / go : 0)); if (p.tuck > 0.02) { f.y += p.tuck * (fore ? 0.4 : 0.18); f.z += p.tuck * (fore ? 0.35 : -0.35); }
      if (fore) { f.z += p.reach * 0.35 + (sx > 0 ? scrape * 0.28 : 0); f.y += sx > 0 ? scrape * 0.10 : 0; if (stands > 0.02) f.lerp(this._v[1].set(sx * (Y.wide[1] + 0.10), 1.75 + 0.06 * sin(t * 11 + sx), 0.30), stands); } else if (stands > 0.02) f.x *= 1 + 0.3 * stands;
      Hound.prototype._reach.call(this, arm, hand, f.applyMatrix4(this.root.matrixWorld), fore ? -1 : 1);
    }
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos).lerp(this.at('spine', this._v[0]), 0.35); const wind = ['swipe', 'lunge', 'slam', 'spit'].includes(s) && !this.done ? 1 : 0; this.flare = damp(this.flare, wind, 9, dt); this.glow.emissiveIntensity = (s === 'statue' ? 0.12 : s === 'wake' ? this.lit : 1) * (1 + 0.12 * sin(t * 7) + 1.2 * this.flare) + this.u.flash.value; this.u.fire.value = 0;
  }
}

// ---------------------------------------------------------------- the moth
const MOTH = {
  boss: false, hp: 5, pace: 0.85, scale: 1.0, size: 0.55, wakeRange: 9.5, near: 1.4, body: 0.55, tall: 0.8, poise: 2, dust: 0.35, end: 0.3, gone: 14, fx: 'pollen', tint: [0.52, 0.55, 0.62], dead: '0.8, 0.8, 0.8', edge: 0.7, heat: [0.5, 0.9, 0.7], gait: {}, ledge: 0, dodge: 0.45, hop: 2, ail: 'poison', burns: 1.6,
  walk: 0, turn: 5, fly: 5.6, hover: 4.4, height: [1.6, 0.8], swipe: { damage: 0, reach: 0, arc: 0, from: 0 }, spit: null, dive: { damage: 8, reach: 1.05, speed: 12 }, lure: { far: 15, time: 4.2, rest: 5 },
};
const ATLAS = { ...MOTH, hp: 15, scale: 1.9, size: 0.95, wakeRange: 11.5, body: 0.95, tall: 1.4, poise: 5, dust: 0.65, dodge: 0.15, fly: 5, hover: 6, height: [2.2, 1.0], dive: { damage: 13, reach: 1.6, speed: 12 }, roar: { damage: 5, half: 0.42, speed: 13, far: 14, rest: 5.5 }, lure: { far: 18, time: 3.4, rest: 5.5 } };
const FUR = as('fur', [0.62, 0.54, 0.42]), FUR2 = as('fur', [0.30, 0.23, 0.18]), DUN = [0.40, 0.30, 0.20], CREAM = as('fur', [0.86, 0.78, 0.62]), DARKW = [0.085, 0.055, 0.060], BLUSH = as('fur', [0.62, 0.24, 0.26]), HORNY = as('horn', [0.20, 0.13, 0.09]), SPOT = [0.35, 1.25, 1.0], SPOT2 = [1.6, 0.75, 0.25];
const MTREE = { chest: [null, 0, 0, 0], head: ['chest', 0, 0.02, 0.24], mouth_socket: ['head', 0, -0.02, 0.2], armL: ['chest', 0.11, 0.09, 0.08], hindL: ['chest', 0.10, 0.07, -0.06], armR: ['chest', -0.11, 0.09, 0.08], hindR: ['chest', -0.10, 0.07, -0.06], feelL: ['head', 0.045, 0.09, 0.07], feelR: ['head', -0.045, 0.09, 0.07], tail0: ['chest', 0, 0, -0.18] };
let moth = null;
function lepidopteran() {
  if (moth) return moth; const { put, metal, glass, merged } = forge(Object.keys(MTREE)), q = new THREE.Quaternion(); let id = 0;
  /** Hair on an egg, combed towards the tail, dark at the root. */
  const tuft = (bone, [x, y, z], [a, b, c], n, l, cols, back = 0.8) => { for (let i = 0; i < n; i++) { const k = 1 - 2 * (i + 0.5) / n, f = i * 2.4, s = Math.sqrt(1 - k * k), d = v3(cos(f) * s, sin(f) * s, k), lay = d.clone().add(v3(rand(0.25), rand(0.25), -back)).normalize(), t = l * (0.7 + 0.6 * rnd(++id, 4)), c0 = cols[id % cols.length], g = leaf(t, t * 0.135, { bend: 0.25, n: 2 }), p = g.attributes.position; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, j) => c0.map((q) => q * (0.22 + 0.95 * p.getY(j) / t))).flat(), 3)); put(metal, g.applyMatrix4(facing(lay, d)).translate(x + d.x * a, y + d.y * b, z + d.z * c), c0, bone); } };
  put(metal, egg(0, 0, 0, 0.16, 0.16, 0.22), FUR2, 'chest', wedge(3)); tuft('chest', [0, 0.01, 0.02], [0.15, 0.15, 0.21], 420, 0.135, [FUR, FUR2, CREAM, FUR]); for (let i = 0; i < 26; i++) { const a = (i / 25 - 0.5) * 4.4, d = v3(sin(a), cos(a), 0.30); tuft('chest', [d.x * 0.14, 0.01 + d.y * 0.13, 0.17], [0.012, 0.012, 0.012], 5, 0.16, [CREAM, FUR], -0.2); } put(metal, egg(0, 0, 0.06, 0.09, 0.085, 0.09), FUR2, 'head'); tuft('head', [0, 0.01, 0.06], [0.086, 0.082, 0.092], 190, 0.070, [FUR, CREAM, FUR2], 0.55);
  for (let i = 0; i < 6; i++) { const r = 0.125 * (1 - i * 0.12); put(metal, egg(0, -0.01 * i, -0.02 - i * 0.082, r, r, 0.062), i % 2 ? FUR : FUR2, 'tail0'); tuft('tail0', [0, -0.01 * i, -0.02 - i * 0.082], [r, r, 0.05], 60, 0.085, i % 2 ? [FUR, CREAM] : [BLUSH, FUR2], 1.4); }
  // the wings are painted as moths' wings are: bands with scalloped edges, dark veins, and an eye in the middle, whose rings shine
  const mix = (a, b, k) => { k = clamp(k, 0, 1); return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k); }, wing = (bone, s, edge, eye, r, base) => {
    const rim = new THREE.CatmullRomCurve3(edge.slice(1).map(([x, z]) => v3(x, 0, z))), C = edge.length - 2 , at = (u, v) => { const k = (u + 1) / 2, p = rim.getPoint(k), vein = cos(k * C * TAU), t = v * (1 + 0.018 * vein * smoothstep(v, 0.8, 1)); return v3(s * p.x * t, 0.035 * sin(v * PI) - 0.05 * v * v + 0.010 * vein * sin(v * PI), p.z * t); };
    const tone = (u, v) => { const k = (u + 1) / 2 * C, vein = cos(k * TAU), p = at(u, v), e = Math.hypot(p.x - s * eye[0], p.z - eye[1]) / r, w = v + 0.018 * vein + 0.012 * sin(k * 9), band = (a, b) => smoothstep(w, a - 0.02, a + 0.02) * (1 - smoothstep(w, b - 0.02, b + 0.02)); let c = mix(base, DUN, smoothstep(w, 0.18, 0.55)); c = mix(c, FUR, 0.35 * (0.5 + 0.5 * sin(w * 60 + vein * 1.5)) * smoothstep(w, 0.3, 0.6)); c = mix(c, CREAM, band(0.31, 0.37)); c = mix(c, DARKW, band(0.27, 0.31) * 0.9); c = mix(c, BLUSH, band(0.71, 0.79)); c = mix(c, DARKW, band(0.79, 0.90)); c = mix(c, CREAM, band(0.90, 1.2)); c = mix(c, DARKW, band(0.945, 0.96) * 0.8); c = mix(c, DARKW, 0.45 * smoothstep(vein, 0.86, 1)); return mix(c, e < 1.15 ? DARKW : CREAM, e < 1.15 ? 1 : 1 - smoothstep(e, 1.45, 1.75)).map((x) => x * 1.05); };
    put(metal, sheet(at, 40, 16, { tone, lay: (u, v) => { const p = at(u, v); return [Math.atan2(p.z, p.x * s) * 0.35, -Math.hypot(p.x, p.z), 0]; } }), as('fur', DUN, { tiles: 0.8, bump: 0.45, rough: 0.8 }), bone, (x, y, z) => Math.floor(Math.atan2(z, Math.abs(x)) * 4));
    for (let i = 0; i <= C; i++) { const u = i / C * 2 - 1; put(metal, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.02, 0.35, 0.7, 0.99].map((v) => at(u, v))), 6, 0.0055, 5), HORNY, bone, along(0.4)); } const mid = v3(s * eye[0], 0, eye[1]); let y = 0.02, d = 9; for (let i = 0; i < 40; i++) for (let j = 0; j < 20; j++) { const p = at(i / 20 - 1, j / 20), l = Math.hypot(p.x - mid.x, p.z - mid.z); if (l < d) { d = l; y = p.y; } } const flat = (g, h) => g.rotateX(-PI / 2).translate(mid.x, h, mid.z); put(glass, flat(new THREE.TorusGeometry(r * 0.80, r * 0.13, 5, 26), y), SPOT, bone); put(glass, flat(new THREE.TorusGeometry(r * 0.50, r * 0.045, 4, 22), y), SPOT, bone); put(glass, new THREE.SphereGeometry(r * 0.27, 12, 8).scale(1, 0.55, 1).translate(mid.x, y, mid.z), SPOT2, bone);
    tuft(bone, [s * 0.05, 0.02, 0.01], [0.09, 0.03, 0.08], 44, 0.12, [FUR, FUR2, CREAM], 0.3);
  };
  for (const s of [-1, 1]) {
    const L = s > 0 ? 'L' : 'R'; wing(`arm${L}`, s, [[0, 0], [0.28, 0.30], [0.62, 0.42], [0.96, 0.40], [1.12, 0.28], [1.04, 0.10], [0.98, -0.12], [0.80, -0.26], [0.50, -0.30], [0.16, -0.20]], [0.62, 0.10], 0.085, FUR2); wing(`hind${L}`, s, [[0, 0], [0.34, 0.12], [0.62, 0.04], [0.76, -0.16], [0.72, -0.42], [0.60, -0.62], [0.44, -0.72], [0.30, -0.58], [0.16, -0.40], [0.05, -0.18]], [0.42, -0.26], 0.065, BLUSH);
    // combs of feelers, eyes of a hundred facets, and jointed legs
    for (let i = 0; i < 22; i++) { const t = i / 21, l = 0.11 * sin((t * 0.88 + 0.12) * PI); for (const k of [-1, 1]) put(metal, new THREE.ConeGeometry(0.0045, l, 4).translate(0, l / 2, 0).rotateZ(k * (1.15 - 0.3 * t)).rotateX(0.15).translate(0, 0.02 + t * 0.40, 0.07 * t * t), CREAM, `feel${L}`); } put(metal, sweep([v3(0, 0, 0), v3(0, 0.12, 0.004), v3(0, 0.22, 0.02), v3(0, 0.34, 0.045), v3(0, 0.43, 0.075)], 0.007, v3(1, 0, 0), 5), HORNY, `feel${L}`);
    put(glass, new THREE.SphereGeometry(0.038, 14, 10).translate(s * 0.074, 0.03, 0.104), [0.95, 0.42, 0.22], 'head'); put(metal, new THREE.TorusGeometry(0.036, 0.009, 6, 18).rotateY(PI / 2 - s * 0.5).translate(s * 0.074, 0.03, 0.102), HORNY, 'head');
    for (let i = 0; i < 3; i++) { const P = [v3(s * 0.07, -0.10, 0.10 - i * 0.09), v3(s * 0.19, -0.13, 0.14 - i * 0.10), v3(s * 0.17, -0.25, 0.16 - i * 0.12), v3(s * 0.20, -0.31, 0.18 - i * 0.13)]; for (let j = 0; j < 3; j++) { const d = P[j + 1].clone().sub(P[j]), l = d.length(); put(metal, new THREE.CylinderGeometry(0.008 - 0.002 * j, 0.015 - 0.004 * j, l, 7).translate(0, l / 2, 0).applyQuaternion(q.setFromUnitVectors(up, d.normalize())).translate(P[j].x, P[j].y, P[j].z), j ? HORNY : FUR2, 'chest'); } tuft('chest', [P[0].x * 1.4, -0.11, P[0].z], [0.03, 0.02, 0.02], 8, 0.07, [FUR, CREAM], 0.2); }
  }
  return (moth = { ...merged(), metalness: 0, roughness: 0.9 });
}

export class Moth extends Brass {
  kind = 'moth';
  /** at: where it sleeps, y: how high, yaw: which way the thing it sleeps on lies. */
  constructor(world, { at, y, yaw = 0, mid = false, level }) { super(rig(lepidopteran(), MTREE), { ...(mid ? ATLAS : MOTH), home: at }, world); this.high = y; this.homeYaw = yaw; this.level = level; this.solid = [...at, 0, -1]; this.group.name = 'moth'; this.target.moth = true; Object.assign(this.dur, { Wake: 1.15, Fly: 1, Dive: 1, Land: 0.5, Hit: 0.4, Taunt: 1.5, Perch: 1, Idle: 1, Walk: 1, Hop: 0.5 }); this.made = true; this.reset(); }
  _plinth() {}
  reset() { if (!this.made) return; super.reset(); this.position.y = this.high; this.heading = this.homeYaw; this.u.stone.value = 0; this.open = this.flare = 0; this.wait = 0; this.swing = 0; this.hoarse = 2 + Math.random() * 3; this.cries = []; this.beat = Math.random(); this.tumble = 0; this.lit = 0.2; this.target.pos.copy(this.position); this.drawn = 0; this.sated = 0; this.lure = null; this.catch = 0.3; }
  _stalk() { if (this.target.dead > 0) return; this._launch(); this.vel.y = 3; }
  _launch() { this.side = Math.random() < 0.5 ? -1 : 1; this.think = (0.9 + Math.random()) * this.haste; this.charge = 0; this._go('fly', 'Fly'); }
  _hop() {}
  hurt(d, kind) { super.hurt(kind === 'fire' ? d * this.c.burns : d, kind); }
  _dust(fx, n, at = this.target.pos) { for (let i = 0; i < Math.ceil(n * 0.7 * fx.rich); i++) fx.sparks.add(at.x + rand(0.5) * this.c.scale, at.y + rand(0.3), at.z + rand(0.5) * this.c.scale, rand(0.8), rand(0.5), rand(0.8), 1 + Math.random(), 0.05, [0.75, 0.70, 0.45], [0.12, 0.14, 0.08], { drag: 2, rise: -0.6 }); }

  /** The nearest thing that burns, as [point, whether it is the owl's own hand], or null. */
  _flame(hero, fx) {
    const at = this.target.pos, far = this.c.lure.far; let best = null, most = far; const see = (p, w = 1, his = false) => { const d = at.distanceTo(p) / w; if (d < most) { most = d; best = [p, his]; } };
    for (const c of this.level?.()?.lures ?? []) see(c.p, 1.5); for (const z of fx.zones) see(z.p, 1.2); for (const s of fx.shots) if (s.kind !== 'bolt') see(s.p, 0.8); for (const [t, a] of fx.ails.on) if (a.burn && t !== this.target && t.dead <= 0) see(t.pos, 0.9); const L = hero.aim?.L; if (L?.held && L.draw > 0.25 && !hero.down) see(this._v[4].copy(hero.position).setY(hero.position.y + 1.4), 0.8, true); return best;
  }

  _act(dt, o) {
    const { hero, fx, h, p, flat, alive } = o, c = this.c, s = this.state; this.sated -= dt;
    if (s === 'statue') { const d = hypot(flat, h.y + 1 - p.y); if (alive && !this.sealed && (d < c.wakeRange || (this.level?.()?.lures.some((l) => l.p.distanceTo(p) < 13)))) { this.wait = Math.random() * 0.4; this._go('wake', 'Wake'); } else if ((this.stir -= dt) < 0) { this.stir = 2 + Math.random() * 4; this.twitch = 1; } return [0, 0]; }
    if (s === 'fly' && alive) {
      const f = this.sated < 0 ? this._flame(hero, fx) : null; if (f) {
        if (f[1]) { if (this.think > 0.25 && flat < 11) this.think = 0.25; }      // a flame in his hand: straight for it
        else { this.drawn += dt; if (this.drawn > c.lure.time && !this.level?.()?.lures.some((l) => l.p === f[0])) { this.drawn = 0; this.sated = c.lure.rest; } const a = this.t * 3.1 * this.side + this.tempo * 40, r = 0.8 + 0.5 * sin(this.t * 2.3), q = this._v[2].set(f[0].x + cos(a) * r, max(0.7, f[0].y + 0.35 + 0.5 * sin(this.t * 3.7)), f[0].z + sin(a) * r), v = this.vel, to = q.sub(p), l = to.length(); to.multiplyScalar(min(c.fly * 1.35, l * 4) / (l || 1)); v.lerp(to, 1 - Math.exp(-5 * dt)); this.lure = f[0]; if (l < 1.5) this._dust(fx, 1); return [6, 0, Math.atan2(Math.sin(Math.atan2(f[0].x - p.x, f[0].z - p.z) - this.heading), cos(Math.atan2(f[0].x - p.x, f[0].z - p.z) - this.heading))]; }
      } else this.drawn = max(0, this.drawn - dt * 0.5);
      this.lure = null;
    }
    return Bat.prototype._act.call(this, dt, o);
  }
  get aloftNow() { return ['fly', 'aim', 'dive', 'fall', 'roar'].includes(this.state) || (this.state === 'wake' && this.done); }
  _move(dt, o) { if (this.state === 'statue' || (this.state === 'wake' && !this.done)) { this.position.set(this.c.home[0], this.high, this.c.home[1]); this.heading = this.lastYaw = this.homeYaw; this.root.rotation.set(0, this.heading, 0, 'YXZ'); return; } super._move(dt, o); }

  update(dt, hero, fx, solids, camera) {
    super.update(dt, hero, fx, solids, camera); if (this.cries.length) this._carry(dt, hero, fx, solids);
    if (this.awake && fx.ails.burning(this.target) && (this.catch -= dt) < 0) { this.catch = 0.45; for (const t of fx.targets) if (t.moth && t !== this.target && t.dead <= 0 && t.awake && !fx.ails.burning(t) && t.pos.distanceTo(this.target.pos) < 1.4 + this.c.scale * 0.4) fx.ails.burn(t, 2); }      // one that burns sets light to the next
    if (this.state === 'dive') this._dust(fx, 1);
  }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, s = this.state, o = this.open, dead = s === 'dead', down = ['land', 'hit', 'fall'].includes(s); this.twitch = max(0, (this.twitch ?? 0) - 2 * dt);
    this.beat += dt * (s === 'roar' ? 5.5 : s === 'dive' ? 1 : 2.9 + 0.2 * max(0, this.vel.y)) * (this.c.roar ? 0.65 : 1); if (o > 0.5 && !down) this.clock.Fly += dt * 1.3; this.flare = max(0, this.flare - 1.5 * dt); this.fold = damp(this.fold ?? 0, s === 'dive' ? 0.75 : down || dead ? 0.6 : 0, 9, dt); this.tumble = s === 'fall' ? this.tumble + 8 * dt : damp(this.tumble % TAU, 0, 8, dt);
    const w = this.beat * TAU, flap = sin(w), lag = sin(w - 0.8), quiver = s === 'wake' ? 0.12 * sin(this.t * 42) * (1 - o) : 0.04 * this.twitch * sin(this.t * 40);
    B.chest.rotation.set(lerp(-PI / 2, s === 'dive' ? 0.1 : s === 'roar' ? -0.75 : -0.42, o) + this.tumble + (dead ? 0.6 : 0), 0, dead ? this.st * 4 : 0.10 * sin(this.t * 2.1) * o); B.chest.position.set(0, -0.09 * flap * o * (1 - this.fold), lerp(0.16, 0, o)); B.head.rotation.set(lerp(0.2, 0.3, o), 0, 0); B.tail0.rotation.set(lerp(0, 0.35, o) + 0.10 * lag * o, 0, 0);
    for (const [k, L] of [[1, 'L'], [-1, 'R']]) {      // asleep the wings lie back over its body like the slates of a roof
      const up1 = lerp(0.05 + 0.85 * flap, 0.35, this.fold), up2 = lerp(0.0 + 0.75 * lag, 0.2, this.fold); B[`arm${L}`].rotation.set(0, k * lerp(0.95, 0.85 * this.fold + 0.05 - 0.12 * lag, o), k * (lerp(-0.10, up1, o) + quiver)); B[`hind${L}`].rotation.set(0, k * lerp(0.55, 0.6 * this.fold, o), k * (lerp(-0.16, up2, o) + quiver * 0.6)); B[`feel${L}`].rotation.set(lerp(-0.5, 0.75, o) + 0.12 * sin(this.t * 3 + k), 0, -k * (0.5 + 0.1 * sin(this.t * 2.3)));
    }
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); } this.at('chest', this.target.pos); this.flare = max(this.flare, s === 'aim' ? 1 : this.lure ? 0.5 : 0); const lit = s === 'statue' ? 0.16 : s === 'wake' ? this.lit : 1; this.glow.emissiveIntensity = lit * (0.8 + 0.12 * sin(this.t * 6) + 0.9 * this.flare) + this.u.flash.value; this.u.fire.value = 0;
  }
}
export const stagAt = (x, z, yaw, team, mid = false) => ({ kind: 'stag', at: [x, z], yaw, team, mid, make: (w, s) => new Stag(w, s) });
/** side: which way what it sleeps on lies, as an angle. */
export const mothAt = (key, x, y, z, side, team, mid = false) => ({ kind: 'moth', at: [x, z], y, yaw: side, team, mid, make: (w, s) => new Moth(w, { ...s, level: () => w.levels[key] }) });

import * as THREE from 'three';
import { Brass, forge, rig, wedge } from '../brass.js';
import { sweep, v3, rnd } from '../masonry.js';
import { ROSARIUM } from './rooms.js';
import { fires } from './briar.js';
import { clippings, thornRing } from './foes.js';

/**
 * The Night Rose: rooted under the dome, shut as tight as a fist, with her vines standing guard round her.
 * Nothing touches her while a vine is left. Fire burns them back twice as fast as anything else, and when the last is down she opens: that is the only time she can be hurt.
 * Then the petals tremble, snap shut on whoever is still close, and the vines grow again; more of them once she is past half.
 * The vines lash along a line, reach for an owl on the wing, and come up through the floor as thorns. The bud throws petals, and breathes pollen that fire clears out of the air.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, PI = Math.PI, { sin, cos, max, min, hypot } = Math;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
export const ROSE = {
  boss: true, kind: 'rose', hp: 110, pace: 1, scale: 1, size: 1.5, ledge: 0, tint: [1, 1, 1], dead: '0.5, 0.4, 0.4', edge: 0.8, gait: {}, dodge: 0, end: 2.4, gone: 14, body: 1.4, tall: 4, dust: 1.2, poise: 1e9, fx: 'thorn', dive: null, spit: null, swipe: null, slam: null,
  vines: [5, 7], vine: 7, open: [9, 7.5], soft: 1.25, snap: { damage: 16, radius: 4.8, warn: 1.0 }, lash: { damage: 14, far: 13.5, wide: 0.95, warn: 1.0 }, snatch: { damage: 12, reach: 1.4, warn: 0.85 }, thorns: { damage: 13, radius: 1.7, warn: 0.9 }, petal: { damage: 8, speed: 13, count: 7 }, pollen: { damage: 4, radius: 1.9 },
};
const X = ROSARIUM.rose.x, Z = ROSARIUM.rose.z, PETALS = [[5, 0.55, 1.5], [6, 0.80, 1.85], [7, 1.05, 2.1]], STEM = 4, MOST = 7, up = v3(0, 1, 0);

// ---------------------------------------------------------------- her body
const NAMES = ['chest', ...Array.from({ length: STEM }, (_, i) => `stem${i}`), 'bud', 'mouth_socket', ...PETALS.flatMap(([n], r) => Array.from({ length: n }, (_, i) => `p${r}_${i}`))];
function flower() {
  const { put, metal, glass, merged } = forge(NAMES), GREEN = [0.045, 0.10, 0.04], WOOD = [0.075, 0.05, 0.035], q = new THREE.Quaternion(), tree = { chest: [null, 0, 0, 0] };
  for (let i = 0; i < STEM; i++) { tree[`stem${i}`] = i ? [`stem${i - 1}`, 0, 0.9, 0] : ['chest', 0, 0, 0]; const r = 0.42 - i * 0.06; put(metal, new THREE.CylinderGeometry(r - 0.06, r, 0.95, 12).translate(0, 0.45, 0), i ? GREEN : WOOD, `stem${i}`, wedge(3)); for (let j = 0; j < 9; j++) { const a = j * 2.4 + i, d = v3(cos(a), 0.5, sin(a)).normalize(); put(metal, new THREE.ConeGeometry(0.05, 0.34, 5).translate(0, 0.14, 0).applyQuaternion(q.setFromUnitVectors(up, d)).translate(cos(a) * (r - 0.05), 0.1 * j, sin(a) * (r - 0.05)), [0.45, 0.20, 0.18], `stem${i}`); } }
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = 1.6 + 0.9 * rnd(i, 3); put(metal, sweep([v3(cos(a) * 0.2, 0.7, sin(a) * 0.2), v3(cos(a) * 0.7, 0.35, sin(a) * 0.7), v3(cos(a + 0.2) * l, 0.0, sin(a + 0.2) * l), v3(cos(a + 0.3) * (l + 0.5), -0.3, sin(a + 0.3) * (l + 0.5))], 0.15, up, 7), WOOD, 'chest'); }
  tree.bud = [`stem${STEM - 1}`, 0, 0.9, 0]; tree.mouth_socket = ['bud', 0, 0.9, 0]; put(metal, new THREE.SphereGeometry(0.55, 18, 10).scale(1, 0.65, 1).translate(0, 0.1, 0), GREEN, 'bud'); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; put(metal, new THREE.ConeGeometry(0.17, 1.3, 5).scale(1, 1, 0.3).translate(0, 0.6, 0).rotateX(1.9).rotateY(a).translate(sin(a) * 0.4, 0.05, cos(a) * 0.4), GREEN, 'bud'); }
  // the heart: gold threads round a coal
  put(glass, new THREE.IcosahedronGeometry(0.34, 2).translate(0, 0.5, 0), [2.0, 0.85, 0.22], 'bud'); for (let i = 0; i < 34; i++) { const a = i * 2.4, t = Math.sqrt(i / 34) * 0.42, e = v3(cos(a) * t * 1.5, 1.05 - t * 0.5, sin(a) * t * 1.5); put(glass, sweep([v3(cos(a) * t * 0.5, 0.4, sin(a) * t * 0.5), e], 0.012, v3(1, 0, 0.2), 4), [1.5, 0.8, 0.3], 'bud'); put(glass, new THREE.SphereGeometry(0.045, 6, 4).translate(e.x, e.y, e.z), [2.2, 1.3, 0.4], 'bud'); }
  // petals: cupped sheets that lean on the bud, darker at the foot, with a lit rim
  PETALS.forEach(([n, w, l], r) => { for (let i = 0; i < n; i++) {
    const bone = `p${r}_${i}`, a = i / n * TAU + r * 0.4; tree[bone] = ['bud', sin(a) * (0.20 + 0.10 * r), 0.12, cos(a) * (0.20 + 0.10 * r)]; const U = 8, V = 9, at = (u, v) => { const half = w * (0.35 + 0.65 * sin(min(1, v * 1.35) * PI / 2)) * Math.sqrt(max(0, 1 - max(0, (v - 0.72) / 0.28) ** 2 * 0.8)), x = u * half; return v3(x, v * l + 0.05 * sin(u * 9 + i) * v, 0.55 * sin(v * PI * 0.8) * (1 - 0.9 * u * u) + 0.42 * max(0, v - 0.75) * 3 * (v - 0.6) - 0.35 * u * u * w); };
    for (let v = 0; v < V; v++) { const pos = [], nor = [], round = ([x, y]) => { const u = x / U * 2 - 1, w = y / V, e = 0.02, n = at(u + e, w).sub(at(u - e, w)).cross(at(u, min(1, w + e)).sub(at(u, max(0, w - e)))).normalize(); nor.push(n.x, n.y, n.z); }; for (let u = 0; u < U; u++) { for (const k of [[u, v], [u + 1, v], [u + 1, v + 1], [u, v], [u + 1, v + 1], [u, v + 1]]) round(k); const [A, B, C, D] = [[u, v], [u + 1, v], [u + 1, v + 1], [u, v + 1]].map(([x, y]) => at(x / U * 2 - 1, y / V)); for (const p of [A, B, C, A, C, D]) pos.push(p.x, p.y, p.z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); const t = v / (V - 1), k = 0.28 + 0.30 * t; put(metal, g, [lerp(0.16, 0.62, t) * k, lerp(0.004, 0.012, t), lerp(0.10, 0.26, t) * k], bone); }
    put(glass, sweep(Array.from({ length: 13 }, (_, j) => { const u = j / 6 - 1; return at(u, 1); }), 0.016, up, 4), [1.5, 0.25, 0.65], bone); for (const u of [-0.5, 0, 0.5]) put(glass, sweep([0.1, 0.4, 0.7, 0.95].map((v) => at(u * v, v).add(v3(0, 0, 0.015))), 0.007, v3(1, 0, 0), 3), [0.7, 0.08, 0.28], bone);
  } }); return rig({ ...merged(), metalness: 0.05, roughness: 0.55 }, tree);
}

// ---------------------------------------------------------------- her vines
let tube = null;
/** A thorny shoot along t = 0..1, bent over four points by the graphics card: position holds where it is round the stem, and t. */
function shoot() {
  if (tube) return tube; const pos = [], nor = [], col = [], idx = [], N = 44, M = 7, put = (x, y, t, a, b, c, k) => { pos.push(x, y, t); nor.push(a, b, c); col.push(...k); return pos.length / 3 - 1; };
  for (let i = 0; i <= N; i++) { const t = i / N, r = 0.22 * (1 - t) ** 0.7 + 0.02; for (let j = 0; j <= M; j++) { const a = j / M * TAU; put(cos(a) * r, sin(a) * r, t, cos(a), sin(a), 0, [0.045 + 0.06 * t, 0.085 - 0.03 * t, 0.035]); if (i < N && j < M) { const k = i * (M + 1) + j, l = k + M + 1; idx.push(k, k + 1, l, k + 1, l + 1, l); } } }
  for (let i = 0; i < 90; i++) { const t = 0.03 + 0.93 * i / 90, a = i * 2.4, r = 0.22 * (1 - t) ** 0.7, l = r + 0.13 + 0.14 * (1 - t), c = [0.30, 0.09, 0.09], n = [put(cos(a - 0.35) * r, sin(a - 0.35) * r, t, cos(a - 0.8), sin(a - 0.8), 0, c), put(cos(a + 0.35) * r, sin(a + 0.35) * r, t, cos(a + 0.8), sin(a + 0.8), 0, c), put(cos(a) * r, sin(a) * r, t + 0.012, cos(a), sin(a), 0, c), put(cos(a) * l, sin(a) * l, t + 0.012, cos(a), sin(a), 0, c)]; idx.push(n[0], n[1], n[3], n[1], n[2], n[3], n[2], n[0], n[3]); }
  for (let i = 0; i < 46; i++) { const t = 0.08 + 0.9 * i / 46, a = i * 2.1, r = 0.2 * (1 - t) ** 0.7, l = r + 0.42, c = i % 5 ? [0.04, 0.13, 0.045] : [0.20, 0.02, 0.06], n = [put(cos(a) * r, sin(a) * r, t, 0, 0, 1, c), put(cos(a - 0.35) * (r + 0.22), sin(a - 0.35) * (r + 0.22), t + 0.012, 0, 0, 1, c), put(cos(a) * l, sin(a) * l, t + 0.02, 0, 0, 1, c), put(cos(a + 0.35) * (r + 0.22), sin(a + 0.35) * (r + 0.22), t + 0.012, 0, 0, 1, c)]; idx.push(n[0], n[1], n[2], n[0], n[2], n[3]); }
  tube = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) tube.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); tube.setIndex(idx); return tube;
}
class Vine {
  constructor(boss, i) {
    this.boss = boss; this.i = i; this.p = Array.from({ length: 4 }, () => ({ value: v3(0, 0, 0) })); this.u = { grow: { value: 0 }, heat: { value: 0 }, char: { value: 0 } }; const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, emissive: 0x05080a }), u = { p0: this.p[0], p1: this.p[1], p2: this.p[2], p3: this.p[3], ...this.u };
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 p0,p1,p2,p3; uniform float grow; varying float along;').replace('#include <beginnormal_vertex>', 'along=position.z; float bt=clamp(position.z,0.,1.)*grow, bi=1.-bt; vec3 bT=normalize(3.*bi*bi*(p1-p0)+6.*bi*bt*(p2-p1)+3.*bt*bt*(p3-p2)+vec3(1e-4)), bA=normalize(cross(bT,vec3(.31,.17,.93))), bB=cross(bT,bA); vec3 objectNormal=bA*normal.x+bB*normal.y+bT*normal.z;').replace('#include <begin_vertex>', 'vec3 transformed=bi*bi*bi*p0+3.*bi*bi*bt*p1+3.*bi*bt*bt*p2+bt*bt*bt*p3+(bA*position.x+bB*position.y)*smoothstep(0.,.25,grow);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float heat,char; varying float along;').replace('#include <opaque_fragment>', 'outgoingLight*=1.-.85*char; float hot=.5+.5*sin(along*60.+heat*9.); outgoingLight+=vec3(2.2,.62,.10)*heat*(.25+hot*hot)+diffuseColor.rgb*vec3(.5,.8,1.)*.25;\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'rose-vine';
    this.mesh = new THREE.Mesh(shoot(), m); this.mesh.frustumCulled = false; this.mesh.visible = false; boss.group.add(this.mesh); this.target = { foe: true, boss: false, pos: v3(X, 1, Z), size: 0.75, hp: 0, dead: 1e9, awake: false, onHurt: (d, k) => this.hurt(d, k), onStun: () => false }; this.seat(MOST); this.lie = 0; this.want = [v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0)];
  }
  seat(n) { const a = this.i / n * TAU + PI + 0.3; this.a = a; this.p[0].value.set(X + sin(a) * 2.7, -0.2, Z + cos(a) * 2.7); }
  get alive() { return this.target.dead <= 0; }
  sprout() { this.target.hp = ROSE.vine; this.target.dead = 0; this.u.char.value = 0; this.u.heat.value = 0; this.mesh.visible = true; this.lie = 0; this.mode = 'idle'; for (let i = 1; i < 4; i++) this.p[i].value.copy(this.p[0].value).y += i * 0.5; }
  wither(gone = false) { this.target.dead = 1e9; this.target.awake = false; this.mode = 'dead'; if (gone) { this.u.grow.value = 0; this.mesh.visible = false; } }
  hurt(d, kind) { if (!this.alive || this.boss.intro) return; this.target.hp -= d * (kind === 'fire' || kind === 'burn' ? 2 : kind === 'both' ? 1.3 : 0.6); this.u.heat.value = max(this.u.heat.value, kind === 'bolt' ? 0.35 : 1); this.hit = true; if (this.target.hp <= 0) this.wither(); }
  /** Bends towards where it is wanted. */
  update(dt, t, fx) {
    const u = this.u, alive = this.alive; if (!this.mesh.visible) return; u.grow.value = damp(u.grow.value, alive ? 1 : 0, alive ? 2.2 : 1.1, dt); u.heat.value = max(alive && fx.ails.burning(this.target) ? 0.35 : 0, u.heat.value - dt * 1.4); if (!alive) { u.char.value = min(1, u.char.value + dt * 1.6); u.heat.value = max(u.heat.value, 0.8 * (1 - u.char.value)); if (u.grow.value < 0.03) this.mesh.visible = false; if (Math.random() < 0.5) clippings(fx, this.target.pos, 1, 0.6, 1); }
    if (this.hit) { this.hit = false; clippings(fx, this.target.pos, 12 * fx.rich, 0.4, 3); } const [a, b, c] = this.want, o = this.p[0].value, w = t * 1.1 + this.i * 1.9; if (this.mode === 'idle') { const x = sin(this.a), z = cos(this.a), s = 0.7 * sin(w), s2 = 0.8 * cos(w * 1.3); a.set(o.x + x * 1.6, 2.2, o.z + z * 1.6); b.set(o.x + x * 2.2 + z * s, 4.2 + 0.3 * s2, o.z + z * 2.2 - x * s); c.set(o.x - x * 0.2 + z * s2 * 1.6, 3.3 + 0.7 * s, o.z - z * 0.2 - x * s2 * 1.6); }
    const k = 1 - Math.exp(-(this.quick ?? 4) * dt); for (let i = 0; i < 3; i++) this.p[i + 1].value.lerp(this.want[i], k); const q = this.mode === 'lash' && this.lie > 0 ? 0.6 : 0.5, i = 1 - q, P = this.p; this.target.pos.set(0, 0, 0).addScaledVector(P[0].value, i * i * i).addScaledVector(P[1].value, 3 * i * i * q).addScaledVector(P[2].value, 3 * i * q * q).addScaledVector(P[3].value, q * q * q);
  }
}

const strip = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float x=abs(q.x), e=smoothstep(.82,.94,x)*smoothstep(1.,.96,x), n=fract(q.y*9.+x*.8-k*2.); gl_FragColor=vec4(vec3(1.7,.28,.50)*(e+.10+.8*smoothstep(.3,.6,n)*smoothstep(.75,.6,n)*(1.-x))*smoothstep(0.,.06,k*1.2-q.y)*(.4+.6*k),1.); }' }));

export class Rose extends Brass {
  kind = 'rose'; intro = false; risen = false; roared = false; landed = false;
  constructor(world, house) {
    super(flower(), { ...ROSE, home: [X, Z] }, world); this.house = house; this.group.name = 'rose'; this.ball.radius = 8; this.vines = Array.from({ length: MOST }, (_, i) => new Vine(this, i)); this.lane = strip(); this.lane.visible = false; this.lane.frustumCulled = false; this.lane.renderOrder = 3; this.group.add(this.lane); this.rings = Array.from({ length: 5 }, () => { const r = thornRing(); this.group.add(r); return { r, t: -1, s: null }; });
    const spike = new THREE.MeshStandardMaterial({ color: 0x5a2430, roughness: 0.6, emissive: 0x3a0612 }); for (const q of this.rings) { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i ? 0.5 + 0.09 * i : 0, h = i ? 1.6 + rnd(i, 2) : 3.0, m = new THREE.Mesh(new THREE.ConeGeometry(0.17, h, 6).translate(0, h / 2, 0), spike); m.position.set(cos(a) * d, 0, sin(a) * d); m.rotation.set(sin(a) * 0.3, 0, -cos(a) * 0.3); m.frustumCulled = false; g.add(m); } g.visible = false; this.group.add(g); q.s = g; }
    const leaf = new THREE.SphereGeometry(0.34, 8, 5, 0, 2.6, 0.4, 1.4).scale(1, 0.5, 1.3); this.petals = Array.from({ length: 22 }, () => { const m = new THREE.Mesh(leaf, new THREE.MeshStandardMaterial({ color: 0xa01038, emissive: 0x70102c, side: THREE.DoubleSide, roughness: 0.5 })); m.visible = false; m.frustumCulled = false; this.group.add(m); return { m, on: false, v: v3(0, 0, 0) }; }); this.clouds = []; this.made = true; this.reset();
  }
  _plinth() { this.homeYaw = PI; this.solid = [X, Z, 1.0 + 0.5, 6]; }
  reset() { if (!this.made) return; super.reset(); this.u.stone.value = 0; this.position.set(X, 0, Z); this.heading = PI; this.root.rotation.set(0, PI, 0); this.target.dead = 1e9; this.wide = 0; this.bow = 0; this.high = 0.25; this.lit = 0; this.think = 2; this.count = 0; this.last = ''; this.still(); for (const v of this.vines) v.wither(true); this._go('statue'); this._pose(1 / 60); }
  still() { this.lane.visible = false; for (const q of this.rings) { q.t = -1; q.r.visible = q.s.visible = false; } for (const p of this.petals) p.on = p.m.visible = false; this.clouds.length = 0; this.move = null; }
  _grow() { const n = this.c.vines[this.fierce ? 1 : 0]; this.vines.forEach((v, i) => { if (i < n) { v.seat(n); v.sprout(); } }); }
  get left() { return this.vines.filter((v) => v.alive).length; }
  get awake() { return !['statue', 'dead', 'gone'].includes(this.state); }
  get aloftNow() { return false; }
  get entering() { return this.intro; }
  get beaten() { return this.state === 'gone'; }
  rise() { if (this.state !== 'statue') return; this.intro = !this.risen; this.risen = true; this.shown = 0; this._go('wake'); }
  skip() { if (!this.intro) return; this.intro = false; if (!this.left) this._grow(); this.high = 1; this.think = 1; this._go('guard'); }
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this.intro = false; this.reset(); }
  clear() { this.still(); for (const v of this.vines) v.wither(true); this.intro = false; this.risen = true; this.target.dead = 1e9; this.target.awake = false; this.root.visible = false; this._go('gone', null); }
  shot(hero, out) { const t = this.shown, a = smoothstep(t, 0, 3), b = smoothstep(t, 3.1, 4.8); out.w = smoothstep(t, 0, 0.7) * (1 - smoothstep(t, 6.2, 6.9)); out.eye.set(X + lerp(lerp(-3.5, 3, a), 4.5, b), lerp(lerp(0.7, 3.4, a), 2.2, b), Z - lerp(lerp(6, 6.8, a), 14, b)); out.look.set(X, lerp(lerp(0.6, 4.2, a), 3.8, b), Z); return out; }

  hurt(d, kind) { if (!d || this.target.dead > 0 || this.state !== 'open') return; this.u.flash.value = max(this.u.flash.value, kind === 'burn' ? 0.25 : 1); this.target.hp -= d * this.c.soft; this.tremble = 1; if (this.target.hp <= 0) { this.target.hp = 0; this.target.dead = 1e9; this.still(); this._go('dead'); } }
  stun() { if (this.state !== 'open' || this.held) return false; this.held = true; this.long += 2; return true; }      // fire and lightning together hold her open a little longer

  update(dt, hero, fx, solids, camera) {
    if (this.intro) this.shown += dt; if (this.state === 'gone' && !this.broken) return; for (const v of this.vines) if (!fx.targets.includes(v.target)) fx.targets.push(v.target);
    super.update(dt, hero, fx, solids, camera); for (const v of this.vines) { v.target.awake = v.alive && this.awake && !this.intro; v.update(dt, this.t, fx); } this.target.awake = this.awake && !this.intro && this.state !== 'wake'; this._things(dt, hero, fx, solids);
  }
  _pick(h) { const all = [['lash', h.y < 2 ? 0.36 : 0.05], ['snatch', h.y > 2 ? 0.55 : 0], ['thorns', h.y < 2.5 ? 0.28 : 0.05], ['petals', 0.24], ['pollen', 0.16]].filter(([n]) => n !== this.last); let r = Math.random() * all.reduce((a, b) => a + b[1], 0); for (const [n, w] of all) if ((r -= w) <= 0) return (this.last = n); return (this.last = 'petals'); }

  _act(dt, { hero, fx, h, p, flat, off, alive }) {
    const c = this.c, s = this.state, st = this.st, F = this.fierce ? 1 : 0; if (['guard', 'open'].includes(s)) this.heading += clamp(off, -1, 1) * (1 - Math.exp(-(s === 'open' ? 1.2 : 2.5) * dt));
    if (s === 'statue') this.goal = [0.02, 0, 0.45];
    else if (s === 'wake') {                                             // the floor cracks, the vines come up, and she looks round once
      const t = this.intro ? st : st + 2.5; this.goal = [t > 3.2 && t < 5 ? 0.75 : 0, t > 5 ? 0.25 : 0, 1]; this.lit = smoothstep(t, 1, 3); if (t < 2.5) { this.rattle = 0.7; this._dust(fx, 3); } if (!this.done && t > 1.6) { this.done = true; this._grow(); this.landed = true; fx.kick = 1; this._dust(fx, 60); } if (!this.cried && t > 3.4) { this.cried = this.roared = true; fx.kick = 1; } if (t > 6.7) { this.intro = false; this.cried = false; this.think = 1; this._go('guard'); }
    } else if (s === 'guard') {
      this.goal = [0, 0.12, 1]; if (!this.move && !this.left) { this.held = false; this.long = c.open[F]; this.target.dead = 0; this.roared = true; fx.kick = max(fx.kick, 0.8); this.still(); this._go('open'); return [0, 0]; }
      if (this.move) this._turnOf(dt, hero, fx, h, flat, alive); else if (alive && (this.think -= dt) < 0) this.move = { k: this._pick(h), t: 0, n: 0 };
    } else if (s === 'open') {
      const near = st > this.long - c.snap.warn; this.goal = [near ? 0.8 : 1, 1, 0.82]; if (near) { this.tremble = 1; const q = this.rings[0]; q.r.visible = true; q.r.position.set(p.x, 0.07, p.z); q.r.scale.setScalar(c.snap.radius); q.r.material.uniforms.k.value = 1 - (this.long - st) / c.snap.warn; }
      if (st > this.long) { this.rings[0].r.visible = false; this.target.dead = 1e9; this.landed = true; fx.kick = max(fx.kick, 0.9); this._strike(hero, fx, c.snap.damage, () => flat < c.snap.radius && h.y < 6, p, 'bleed'); clippings(fx, this.target.pos, 50 * fx.rich, 1.2, 5); this._go('shut'); }
    } else if (s === 'shut') { this.goal = [0, 0.1, 1]; if (!this.done && st > 0.9) { this.done = true; this._grow(); this._dust(fx, 50); fx.kick = max(fx.kick, 0.5); } if (st > 2.4) { this.think = 0.6; this._go('guard'); } }
    else if (s === 'dead') { this.goal = [1.25, 1.1, 0.7]; this.rattle = 1; this.tremble = 1; this.lit = 1 + st; for (const v of this.vines) if (v.alive) v.wither(); if (Math.random() < 0.6) fx.sparks.add(this.target.pos.x + rand(), this.target.pos.y + rand(), this.target.pos.z + rand(), rand(1), rand(1), rand(1), 1.5, 0.12, this.K.hot, this.K.cool, { rise: 1, drag: 1 }); if (st > c.end) { this._shatter(fx); fx.explode('thorn', this.target.pos.clone(), 5, true, 0); clippings(fx, this.target.pos, 120 * fx.rich, 1.5, 7, 0.1); this.landed = true; this._go('gone', null); } }
    return [0, 0];
  }
  /** One attack at a time, whichever is under way. */
  _turnOf(dt, hero, fx, h, flat, alive) {
    const m = this.move, c = this.c, F = this.fierce ? 1 : 0, quick = F ? 1.25 : 1, p = this.position; m.t += dt; const end = (wait) => { if (m.v && m.v.mode !== 'dead') { m.v.mode = 'idle'; m.v.quick = 4; m.v.lie = 0; } this.lane.visible = false; this.move = null; this.think = wait / quick * (this.left < 3 ? 0.75 : 1); };
    if (m.k === 'lash' || m.k === 'snatch') {
      const K = c[m.k], w = K.warn / quick; m.v ??= this.vines.filter((v) => v.alive).sort((a, b) => a.p[0].value.distanceTo(h) - b.p[0].value.distanceTo(h))[0]; const v = m.v; if (!v || !v.alive) return end(0.5); const o = v.p[0].value, [A, B, C] = v.want; v.mode = m.k;
      if (m.k === 'lash') {
        if (m.t < w * 0.7) m.yaw = Math.atan2(h.x - o.x, h.z - o.z); const x = sin(m.yaw), z = cos(m.yaw);
        if (m.t < w) { v.quick = 6; A.set(o.x - x * 0.4, 3, o.z - z * 0.4); B.set(o.x - x * 1.5, 6.5, o.z - z * 1.5); C.set(o.x - x * 4, 7.5, o.z - z * 4); const L = this.lane; L.visible = true; L.position.set(o.x, 0.08, o.z); L.rotation.y = m.yaw; L.scale.set(K.wide * 2, 1, K.far); L.material.uniforms.k.value = m.t / w; }
        else { v.quick = 26; this.lane.visible = false; for (const [q, d, y] of [[A, 0.3, 0.7], [B, 0.65, 0.15], [C, 1, 0.12]]) q.set(o.x + x * K.far * d, y, o.z + z * K.far * d); if (!v.lie && m.t > w + 0.13) { v.lie = 1; fx.kick = max(fx.kick, 0.7); this.landed = true; for (let i = 1; i < 6; i++) this._dust(fx, 6, v3(o.x + x * i * 2.4, 0.1, o.z + z * i * 2.4)); const a = (h.x - o.x) * x + (h.z - o.z) * z, b = Math.abs((h.x - o.x) * z - (h.z - o.z) * x); this._strike(hero, fx, K.damage, () => a > -0.5 && a < K.far + 0.5 && b < K.wide && h.y < 1.3, o, 'bleed'); } if (m.t > w + 1.3) { if (F && !m.n) { v.mode = 'idle'; v.lie = 0; m.n = 1; m.t = 0; m.v = null; } else end(1.4); } }
      } else {
        if (m.t < w * 0.75) m.at = v3(h.x, h.y + 1, h.z); const g = m.at, d = v3(g.x - o.x, 0, g.z - o.z); v.quick = m.t < w ? 5 : 22; const k = m.t < w ? 0.55 : 1.08; A.set(o.x, 2.5, o.z); B.set(o.x + d.x * 0.3, g.y * 0.9 + 1, o.z + d.z * 0.3); C.set(o.x + d.x * k, lerp(2, g.y, m.t < w ? 0.6 : 1), o.z + d.z * k); if (m.t < w) fx.charge('thorn', v.p[3].value.clone(), m.t / w, 0.12); else if (!m.hit && m.t < w + 0.4 && alive && v.p[3].value.distanceTo(v3(h.x, h.y + 1, h.z)) < K.reach) { m.hit = true; if (this._strike(hero, fx, K.damage, () => true, o, 'bleed')) hero.plummet(); } if (m.t > w + 0.9) end(1.2);
      }
    } else if (m.k === 'thorns') { const n = 3 + 2 * F; if (m.n < n && m.t > m.n * 0.42) { const q = this.rings[m.n++]; q.t = 0; const a = Math.random() * TAU, r = m.n % 2 ? 0 : 2.4; q.r.position.set(h.x + sin(hero.heading) * hero.speed * 0.4 + sin(a) * r, 0.07, h.z + cos(hero.heading) * hero.speed * 0.4 + cos(a) * r); q.s.position.copy(q.r.position); q.hit = false; } if (m.t > n * 0.42 + 1.4) end(1.2); }
    else if (m.k === 'petals') { const from = this.at('mouth_socket', this._v[0]); if (m.t < 0.8) { fx.charge('thorn', from.clone(), m.t / 0.8, 0.2); this.tremble = 0.6; } else if (m.n <= F && m.t > 0.8 + m.n * 0.55) { m.n++; const K = c.petal, d = v3(h.x, h.y + 1, h.z).sub(from).normalize(), n = K.count + 2 * F; for (let i = 0; i < n; i++) { const q = this.petals.find((x) => !x.on); if (!q) break; const a = (i - (n - 1) / 2) * 0.17; q.on = q.m.visible = true; q.age = 0; q.m.position.copy(from); q.v.set(d.x * cos(a) + d.z * sin(a), d.y, d.z * cos(a) - d.x * sin(a)).multiplyScalar(K.speed); } this.roared = true; } if (m.t > 1.7 + 0.5 * F) end(1.0); }
    else if (m.t > 0.7) { const from = this.at('mouth_socket', this._v[0]); for (let i = 0; i < 3 + F; i++) { const a = i / (3 + F) * TAU + Math.random(); this.clouds.push({ p: from.clone().add(v3(sin(a) * 2, -1, cos(a) * 2)), age: 0, next: 0, off: a }); } end(1.6); }
  }
  /** What is in the air and in the floor. */
  _things(dt, hero, fx, solids) {
    const c = this.c, h = hero.position; for (const q of this.rings) { if (q.t < 0) continue; const w = c.thorns.warn; q.t += dt; q.r.visible = q.t < w; q.r.scale.setScalar(c.thorns.radius); q.r.material.uniforms.k.value = q.t / w; const k = smoothstep(q.t, w, w + 0.12) * (1 - smoothstep(q.t, w + 0.7, w + 1.1)); q.s.visible = k > 0.01; q.s.scale.set(1, max(0.01, k), 1); if (!q.hit && q.t > w + 0.05) { q.hit = true; this._dust(fx, 14, q.r.position); this._strike(hero, fx, c.thorns.damage, () => hypot(h.x - q.r.position.x, h.z - q.r.position.z) < c.thorns.radius + 0.2 && h.y < 2.4, q.r.position, 'bleed'); } if (q.t > w + 1.1) { q.t = -1; q.s.visible = false; } }
    for (const q of this.petals) { if (!q.on) continue; q.age += dt; const p = q.m.position; p.addScaledVector(q.v, dt); q.m.rotation.set(q.age * 7, q.age * 9, 0); if (Math.random() < 0.4) fx.sparks.add(p.x, p.y, p.z, 0, 0, 0, 0.5, 0.12, this.K.hot, this.K.cool, { grow: 0.4 }); if (p.distanceTo(this._v[0].copy(h).setY(h.y + 1)) < 0.85 && !hero.down) { this._strike(hero, fx, c.petal.damage, () => true, p); q.on = false; } else if (q.age > 3 || p.y < 0.05 || (q.age > 0.3 && solids.hits(p))) q.on = false; if (!q.on) { q.m.visible = false; clippings(fx, p, 5, 0.1, 2); } }
    for (const q of this.clouds) { q.age += dt; const d = this._v[0].copy(h).setY(h.y + 1.1).sub(q.p), l = d.length(); q.p.addScaledVector(d, min(1.7, l) / (l || 1) * dt); q.p.y += 0.4 * sin(this.t * 1.5 + q.off) * dt; for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = Math.random() * c.pollen.radius * 0.8; fx.sparks.add(q.p.x + sin(a) * r, q.p.y + rand(0.9), q.p.z + cos(a) * r, rand(0.3), rand(0.3), rand(0.3), 1.0, i ? 0.06 : 0.75, [0.75, 0.80, 0.18], [0.12, 0.16, 0.03], { drag: 1, grow: i ? 0 : 0.6 }); }
      if ((q.next -= dt) < 0 && l < c.pollen.radius) { q.next = 0.9; this._strike(hero, fx, c.pollen.damage, () => true, q.p, 'poison'); } for (const [x, y, z, r] of fires(fx)) if (hypot(x - q.p.x, y - q.p.y, z - q.p.z) < r + 1.2) { q.age = 99; fx.explode('fire', q.p.clone(), 3, false, 2); break; } for (const s of fx.shots) if (s.kind === 'fire' && s.p.distanceTo(q.p) < 1.5 && q.age < 99) { q.age = 99; fx.explode('fire', q.p.clone(), 3, false, 2); } } this.clouds = this.clouds.filter((q) => q.age < 9);
  }
  _move() { this.root.rotation.set(0, this.heading, 0); this.rattle = max(0, this.rattle - 2 * this._dt); }
  _pose(dt) {
    if (!this.made || this.state === 'gone') return; this._dt = dt; const B = this.bones, t = this.t, [open, bow, high] = this.goal ?? [0, 0, 0.25], f = this.state === 'shut' ? 14 : 3; this.wide = damp(this.wide, open, f, dt); this.bow = damp(this.bow, bow, 2.5, dt); this.high = damp(this.high, high, 2, dt); this.tremble = max(0, (this.tremble ?? 0) - 2 * dt); const sh = 0.03 * (this.tremble + this.rattle) * sin(t * 47);
    B.chest.scale.setScalar(0.5 + 0.5 * this.high); for (let i = 0; i < STEM; i++) B[`stem${i}`].rotation.set(0.04 * sin(t * 0.9 + i) + this.bow * [0.05, 0.10, 0.28, 0.45][i] - 0.12 * (i < 2 ? this.bow : 0), 0, 0.05 * sin(t * 0.7 + i * 0.8) + sh); B.bud.rotation.set(this.bow * 0.35, 0, 0);
    PETALS.forEach(([n], r) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + r * 0.4, lean = lerp(-0.24 - 0.02 * r, [0.35, 0.80, 1.25][r], this.wide) + 0.03 * sin(t * 1.7 + i * 2 + r) * (0.3 + this.wide) + sh * (i % 2 ? 1 : -1); B[`p${r}_${i}`].rotation.set(lean, a, 0, 'YXZ'); } });
    this.root.updateMatrixWorld(true); this.at('mouth_socket', this.target.pos).lerp(this.at('bud', this._v[0]), 0.35); if (['guard', 'open', 'shut'].includes(this.state)) this.lit = 1; this.glow.emissiveIntensity = this.lit * (0.45 + 0.75 * this.wide) * (1 + 0.15 * sin(t * 4)) + this.u.flash.value; this.u.fire.value = 0;
  }
}

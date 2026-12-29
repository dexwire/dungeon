import * as THREE from 'three';
import { Brass, forge, rig, wedge } from '../brass.js';
import { KINDS } from '../effects.js';
import { sweep, v3 } from '../masonry.js';
import { ice, icicle, NOISE } from './kit.js';
import { ringMaterial } from './beasts.js';
import { DOME } from './rooms.js';

/**
 * The Eclipse: a brass sun and a silver moon, two faces that hunt together. Lightning cracks the sun and fire melts the moon; the other way round they hardly feel it, and purple does what it always does to both.
 * The sun throws fire, draws a beam across the floor, and rolls. The moon throws crescents that come back, raises ice, and mows. When they have lost enough between them they meet in the middle, the dome goes dark, and what follows burns everyone who is not behind a stone.
 * One left alone is faster and angrier. The fight is over when both are down.
 */
export const ECLIPSE = {
  each: 52, sun: { weak: 'bolt', strong: 'fire' }, moon: { weak: 'fire', strong: 'bolt' }, more: 1.5, less: 0.35,      // how much of a blow each feels
  fan: { damage: 9, speed: 11.5, radius: 1.1, warn: 0.95, count: 5 }, beam: { damage: 14, warn: 0.9, time: 1.7, wide: 0.95 }, wheel: { damage: 16, warn: 1.0, speed: 13.5, time: 2.8, reach: 1.9, daze: 2.8 },
  blades: { damage: 11, warn: 0.7, out: 13, time: 2.3, count: 3 }, spikes: { damage: 12, radius: 1.35, high: 2.7, warn: 1.05, count: 5 }, scythe: { damage: 14, warn: 0.85, speed: 24, wide: 1.5, high: 2.8 },
  total: { damage: 28, warn: 3.5, gather: 1.5, at: [0.68, 0.36], high: 6.4 },      // at: how much of what they had between them is left as it comes
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), TAU = 6.28318;
const C = v3(0, 0, DOME.z), FAR = DOME.r - 3.2, UP = v3(0, 1, 0);
const NUMBERS = { boss: true, hp: ECLIPSE.each, pace: 1, scale: 1.25, size: 1.35, wakeRange: 99, near: 6, body: 1.5, tall: 2, poise: 1e9, dust: 1.4, end: 1.5, gone: 1e9, gait: {}, ledge: 0, plinth: 1, tint: [0.62, 0.62, 0.64], edge: 0.5, plain: 0, spit: { damage: ECLIPSE.fan.damage, radius: ECLIPSE.fan.radius, speed: ECLIPSE.fan.speed } };
const TREE = { chest: [null, 0, 0, 0], rays: ['chest', 0, 0, -0.12], rays2: ['chest', 0, 0, -0.2], head: ['chest', 0, 0, 0], jaw: ['head', 0, -0.28, 0.35], mouth_socket: ['head', 0, -0.42, 0.95] };

// ---------------------------------------------------------------- two faces
const GOLD = [0.90, 0.56, 0.16], DEEP = [0.55, 0.26, 0.07], RED = [0.48, 0.15, 0.06], PALE = [0.62, 0.68, 0.78], WHITE = [0.80, 0.85, 0.94], SLATE = [0.24, 0.28, 0.38];
/** A baroque mask on the front of a ball of radius 1: brows, eyes, nose, cheeks and lips. eye: the colour that burns in it. stern: how far the brows come down. */
function face(put, metal, glass, main, dark, eye, stern) {
  const on = (x, y, r = 1) => v3(x, y, Math.sqrt(Math.max(0.02, r * r - x * x - y * y)) * 0.72), M = (g, c, b = 'head', cut) => put(metal, g, c, b, cut);
  M(new THREE.SphereGeometry(1, 40, 28).scale(1, 1, 0.72), main, 'head', wedge(6, 0.7));
  for (const s of [-1, 1]) {
    M(sweep([on(s * 0.10, 0.20 - stern * 0.10), on(s * 0.24, 0.32), on(s * 0.46, 0.36 + stern * 0.05), on(s * 0.66, 0.24)].map((p) => p.addScaledVector(p.clone().normalize(), 0.04)), 0.062, UP, 8), dark); M(new THREE.SphereGeometry(0.20, 16, 12).scale(1.15, 0.72, 0.42).translate(...on(s * 0.36, 0.13).toArray()), dark); put(glass, new THREE.SphereGeometry(0.145, 14, 10).scale(1.15, 0.52, 0.5).rotateZ(s * 0.22 * stern).translate(s * 0.36, 0.12, on(0.36, 0.13).z + 0.06), eye, 'head');
    for (const [y, q] of [[0.045, 1], [-0.05, -1]]) M(sweep([-0.21, -0.1, 0, 0.1, 0.21].map((x) => { const p = on(s * 0.36 + x, 0.13 + q * 0.085 * Math.sqrt(Math.max(0, 1 - (x / 0.21) ** 2)) + y * 0.2); p.z += 0.05; return p; }), 0.026, UP, 6), main); M(new THREE.SphereGeometry(0.27, 16, 12).scale(1, 0.86, 0.42).translate(...on(s * 0.50, -0.18).toArray()), main); M(sweep([on(s * 0.17, -0.12), on(s * 0.32, -0.26), on(s * 0.42, -0.44)].map((p) => p.multiplyScalar(1.02)), 0.022, UP, 6), dark);
    M(sweep([on(0, -0.375), on(s * 0.12, -0.345), on(s * 0.24, -0.38), on(s * 0.31, -0.36)].map((p) => p.multiplyScalar(1.04)), 0.045, UP, 7), dark); M(new THREE.SphereGeometry(0.075, 10, 8).translate(s * 0.095, -0.13, 0.80), main);
  }
  M(new THREE.CylinderGeometry(0.045, 0.125, 0.46, 9).rotateX(-0.20).translate(0, 0.06, 0.755), main); M(new THREE.SphereGeometry(0.125, 12, 9).translate(0, -0.125, 0.80), main); put(glass, new THREE.SphereGeometry(0.24, 16, 10).scale(1.05, 0.62, 0.35).translate(0, -0.45, 0.60), eye, 'head');
  M(sweep([-1, -0.5, 0, 0.5, 1].map((k) => v3(k * 0.27, -0.17 + 0.07 * k * k, 0.33 - 0.07 * k * k)), 0.055, UP, 7), dark, 'jaw'); M(new THREE.SphereGeometry(0.24, 16, 12).scale(1.15, 0.62, 0.55).translate(0, -0.30, 0.15), main, 'jaw');
}
function sun() {
  const { put, metal, glass, merged } = forge(Object.keys(TREE)); face(put, metal, glass, GOLD, DEEP, [2.6, 1.15, 0.20], 1); put(metal, new THREE.TorusGeometry(1.0, 0.09, 10, 64).translate(0, 0, -0.04), DEEP, 'chest', wedge(8)); put(metal, new THREE.TorusGeometry(1.14, 0.045, 8, 64).translate(0, 0, -0.08), GOLD, 'chest', wedge(8)); for (let i = 0; i < 32; i++) put(glass, new THREE.SphereGeometry(0.032, 6, 5).translate(Math.sin(i / 32 * TAU) * 1.07, Math.cos(i / 32 * TAU) * 1.07, 0.03), [2.2, 0.9, 0.2], 'chest');
  for (let i = 0; i < 12; i++) {                                         // straight rays and rays like flames, on two rings that turn against each other
    const a = i / 12 * TAU, spin = (g) => g.rotateZ(-a), ray = new THREE.ConeGeometry(0.155, 0.92, 4).scale(1, 1, 0.42).translate(0, 1.58, 0); put(metal, spin(ray), GOLD, 'rays'); put(glass, spin(new THREE.ConeGeometry(0.035, 0.72, 4).translate(0, 1.52, 0.055)), [1.8, 0.62, 0.10], 'rays');
    const n = 9, pos = [], idx = []; for (let j = 0; j <= n; j++) { const k = j / n, w = 0.145 * (1 - k) ** 0.8, x = 0.13 * Math.sin(k * 7.2) * (0.3 + k), y = 1.10 + 0.86 * k; pos.push(x - w, y, 0, x, y, 0.06 * (1 - k), x + w, y, 0, x, y, -0.06 * (1 - k)); if (j < n) for (let q = 0; q < 4; q++) { const o = j * 4 + q, u = j * 4 + (q + 1) % 4; idx.push(o, u, o + 4, u, u + 4, o + 4); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(metal, g.rotateZ(-a - TAU / 24), i % 2 ? RED : DEEP, 'rays2');
  }
  put(metal, new THREE.TorusGeometry(1.24, 0.05, 8, 48), DEEP, 'rays2', wedge(6)); return Object.assign(merged(), { roughness: 0.30, metalness: 0.92 });
}
function moon() {
  const { put, metal, glass, merged } = forge(Object.keys(TREE)); face(put, metal, glass, PALE, SLATE, [0.42, 1.15, 2.4], 0.4); for (const [x, y, r] of [[-0.62, 0.52, 0.13], [0.15, 0.72, 0.17], [0.72, -0.42, 0.10], [-0.50, -0.66, 0.12], [0.55, 0.62, 0.08], [-0.82, 0.05, 0.08]]) put(metal, new THREE.TorusGeometry(r, r * 0.22, 6, 20).lookAt(v3(x, y, 0.6)).translate(x * 0.98, y * 0.98, Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.72), SLATE, 'head');      // craters
  // the crescent it sits in, horned like a bull, set with stars
  const S = new THREE.Shape(); const n = 40; for (let i = 0; i <= n; i++) { const a = lerp(-2.55, 2.55, i / n); S[i ? 'lineTo' : 'moveTo'](Math.sin(a) * 1.72, -Math.cos(a) * 1.72); } for (let i = 0; i <= n; i++) { const a = lerp(2.55, -2.55, i / n), k = Math.abs(a) / 2.55, r = lerp(1.12, 1.71, k ** 2.6); S.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
  put(metal, new THREE.ExtrudeGeometry(S, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -0.07), WHITE, 'rays', wedge(9)); for (let i = 0; i < 13; i++) { const a = lerp(-1.75, 1.75, i / 12), g = new THREE.OctahedronGeometry(i % 3 ? 0.045 : 0.085).translate(Math.sin(a) * 1.45, -Math.cos(a) * 1.45, 0.12); put(glass, g, [0.55, 1.2, 2.2], 'rays'); }
  put(metal, new THREE.TorusGeometry(1.03, 0.05, 8, 64), SLATE, 'chest', wedge(8));
  put(metal, new THREE.TorusGeometry(1.95, 0.022, 6, 72), WHITE, 'rays2', wedge(10)); for (let i = 0; i < 8; i++) put(metal, new THREE.SphereGeometry(i % 2 ? 0.05 : 0.09, 10, 8).translate(Math.sin(i / 8 * TAU) * 1.95, Math.cos(i / 8 * TAU) * 1.95, 0), i % 2 ? WHITE : PALE, 'rays2'); return Object.assign(merged(), { roughness: 0.26, metalness: 0.88 });
}
/** Fire or cold light that stands round a ball, always facing the camera. */
const halo = (cold) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, size: { value: 4 }, ring: { value: 0 } }, vertexShader: 'uniform float size; varying vec2 q; varying float near; void main(){ q=position.xy; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.); m.xy+=q*size; m.z-=.3; near=smoothstep(2.,8.,-m.z); gl_Position=projectionMatrix*m; }',
  fragmentShader: `varying vec2 q; varying float near; uniform float t,k,ring; ${NOISE} void main(){ float l=length(q)*3.2, a=atan(q.x,q.y); if(l>3.2) discard; float sa=sin(a), ca=cos(a); vec2 d=vec2(sa,ca); ${cold
    ? 'float f=n2(d*3.+t*.12)*.6+n2(d*7.-t*.2)*.4, e=exp(-abs(l-1.)*2.6)*.55+exp(-l*1.1)*.35+pow(max(0.,f),3.)*exp(-l*.9)*1.4; vec3 c=mix(vec3(.10,.30,.95),vec3(.65,1.,1.6),e);'
    : 'float f=n2(d*4.+vec2(0.,-t*.7)+l*1.1-t*1.3)*.55+n2(d*9.+l*2.2-t*2.4)*.45, e=smoothstep(.0,1.,(1.15+f*1.35-l)*.9)*.85*smoothstep(.55,.95,l)+exp(-max(0.,l-1.)*1.5)*.30; vec3 c=mix(vec3(1.6,.22,.02),vec3(2.2,1.25,.32),clamp(e*1.3,0.,1.));'}
    float cor=exp(-abs(l-1.02)*16.)*1.8+pow(n2(d*5.+t*.05)*.6+n2(d*13.)*.4,3.)*exp(-max(0.,l-1.)*1.3)*step(1.,l)*3.2; c=mix(c*e,vec3(1.5,1.25,1.)*cor,ring); gl_FragColor=vec4(c*k*near*smoothstep(3.2,2.2,l),1.); }` })); m.frustumCulled = false; m.renderOrder = 4; return m; };
const crescent = () => { const S = new THREE.Shape(), n = 22; for (let i = 0; i <= n; i++) { const a = lerp(-1.7, 1.7, i / n); S[i ? 'lineTo' : 'moveTo'](Math.sin(a), Math.cos(a)); } for (let i = 0; i <= n; i++) { const a = lerp(1.7, -1.7, i / n), r = lerp(0.52, 1, (Math.abs(a) / 1.7) ** 2.2); S.lineTo(Math.sin(a) * r, Math.cos(a) * r); } return new THREE.ExtrudeGeometry(S, { depth: 0.05, bevelEnabled: false }).translate(0, -0.35, -0.025).rotateX(Math.PI / 2); };
const glow = (c) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 q; void main(){ q=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 q; uniform float k,t; ${NOISE} void main(){ ${c} }` });

// ---------------------------------------------------------------- either of them
class Orb extends Brass {
  constructor(world, kind, pair) {
    super(rig(kind === 'sun' ? sun() : moon(), TREE), { ...NUMBERS, fx: kind === 'sun' ? 'sun' : 'frost', ail: 'burn', home: [kind === 'sun' ? -3.4 : 3.4, C.z + 1] }, world); this.kind = this.group.name = kind; this.pair = pair; this.e = ECLIPSE; this.day = kind === 'sun'; this.halo = halo(!this.day); this.group.add(this.halo); this.ball.radius = 4; this.shots = []; this.vel = v3(0, 0, 0); this.goal = v3(0, 0, 0); this.aimAt = v3(0, 0, 0);
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), glow(`vec2 u=q.xz; float x=abs(u.x), e=smoothstep(.84,.94,x)*smoothstep(1.,.97,x)+.14+.55*smoothstep(.12,.0,abs(fract(u.y*5.+k*4.-x*.35)-.5)-.02)*step(x,.8); gl_FragColor=vec4(${this.day ? 'vec3(2.2,.85,.14)' : 'vec3(.45,1.,2.)'}*e*(.25+.75*k)*(1.-pow(abs(u.y),8.)),1.);`)); this.lane.visible = false; this.lane.renderOrder = 3; this.lane.frustumCulled = false; this.group.add(this.lane);
    if (this.day) { this.ray = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), glow('float f=n2(vec2(atan(q.x,q.z)*3.,q.y*14.-t*9.)); gl_FragColor=vec4(mix(vec3(2.4,.8,.12),vec3(3.,2.1,.9),f)*k*(.5+f),1.);')); this.ray.visible = false; this.ray.renderOrder = 4; this.ray.frustumCulled = false; this.spot = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMaterial([2.2, 0.85, 0.14])); this.spot.visible = false; this.spot.frustumCulled = false; this.group.add(this.ray, this.spot); } else {
      const g = crescent(), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.9, 3.0) }); this.blades = Array.from({ length: 5 }, () => { const b = new THREE.Mesh(g, m); b.visible = false; b.scale.setScalar(0.85); this.group.add(b); return { b, on: false }; });
      this.spikes = Array.from({ length: 9 }, () => { const s = new THREE.Group(), mark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMaterial([0.5, 1.05, 2.0])); mark.scale.setScalar(ECLIPSE.spikes.radius); mark.position.y = 0.06; const ices = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 5 * TAU, r = i === 5 ? 0 : 0.55, c = new THREE.Mesh(icicle(i === 5 ? 0.42 : 0.26, i === 5 ? 3.0 : 1.7, i), ice()); c.rotation.set(Math.PI + Math.cos(a) * r * 0.6, 0, Math.sin(a) * r * 0.6); c.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); ices.add(c); } s.add(mark, ices); s.visible = false; this.group.add(s); return { s, mark, ices, t: -1 }; });
    }
    this.made = true; this.reset();
  }
  _plinth() { this.homeYaw = Math.PI; this.solid = null; }
  get awake() { return !['statue', 'gone', 'dead'].includes(this.state); }
  get fierce() { return this.pair?.alone ?? false; }
  get weight() { return this.position.y; }
  reset() { if (!this.made) return; super.reset(); this.u.stone.value = 0; this.lit = 0; this.position.set(this.c.home[0], 13.4, this.c.home[1]); this.heading = Math.PI; this.vel.set(0, 0, 0); this.jaw = this.roll = this.whirl = this.flareK = this.side = this.tiltX = 0; this.spin = Math.random() * 6; this.think = 1.5; this.last = ''; this.guard = 0; this.target.dead = 1e9; this.halo.visible = true; this._still(); this._go('statue'); this.root.visible = true; this._pose(1 / 60); }
  _still() { this.lane.visible = false; this.shots.length = 0; if (this.day) this.ray.visible = this.spot.visible = false; else { for (const b of this.blades) b.on = b.b.visible = false; for (const s of this.spikes) { s.t = -1; s.s.visible = false; } } }

  hurt(d, kind) {
    const T = this.target, w = this.e[this.kind]; if (T.dead > 0 || !this.awake || this.pair.intro) return; const hot = kind === 'burn' ? 'fire' : kind, k = hot === w.weak ? this.e.more : hot === w.strong ? (kind === 'burn' ? 0 : this.e.less) : 1; d *= k * (this.state === 'daze' ? 1.3 : 1) * (this.pair.phase === 'total' ? 0.5 : 1); if (!d) return;
    this.u.flash.value = Math.max(this.u.flash.value, k < 1 ? 0.25 : kind === 'burn' ? 0.3 : 1); this.jolt = Math.min(1, (this.jolt ?? 0) + (k < 1 ? 0.1 : 0.12 + 0.1 * d)); if (kind !== 'burn') this.struckBy = k > 1 ? 'weak' : k < 1 ? 'strong' : 'plain'; T.hp -= d; if (T.hp <= 0) this._fall();
  }
  _fall() { this.target.hp = 0; this.target.dead = 1e9; this.target.awake = false; this._still(); this.vel.set(this.mo.x * 0.4, 2, this.mo.z * 0.4); this._go('dead'); }
  /** Both bumpers knock one out of the air; while they stand together, they break them apart. */
  stun(s) { if (!this.awake || this.pair.intro || this.target.dead > 0) return false; if (this.pair.phase) return this.pair.shatter(); this.daze(s + 1.6); return true; }
  daze(time) { this._still(); this.lie = time; this.whirl = 0; this.vel.set(0, 1, 0); this._go('daze'); }
  _dust(fx, n, at = this.position) { const K = this.K; for (let i = 0; i < n * (n > 4 ? fx.rich : 1); i++) { const a = Math.random() * TAU, r = 0.6 + Math.random(); fx.sparks.add(at.x + Math.cos(a) * r, Math.max(0.1, at.y - 1.2) + Math.random() * 0.5, at.z + Math.sin(a) * r, Math.cos(a) * 3.5, Math.random() * 3, Math.sin(a) * 3.5, 0.5 + Math.random() * 0.6, 0.09, K.hot, K.cool, { drag: 1.6, rise: -4 }); } }

  /** Glides to `goal`. */
  _glide(dt, speed, k = 2.2) { const d = this._v[2].subVectors(this.goal, this.position), l = d.length(); d.multiplyScalar(Math.min(speed, l * 2.4) / (l || 1)); this.vel.lerp(d, 1 - Math.exp(-k * dt)); }
  /** Where they wait: side by side across the room from the owl, so that it can keep an eye on both. */
  _post(h, dt) { const P = this.pair, a = P.turn + (P.alone ? 0 : this.day ? -0.62 : 0.62) + 0.35 * Math.sin(this.t * 0.45), r = 9.5 + 1.5 * Math.sin(this.t * 0.7), x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, l = Math.hypot(x - C.x, z - C.z), q = l > FAR - 1 ? (FAR - 1) / l : 1; this.goal.set(C.x + (x - C.x) * q, clamp(h.y * 0.55 + 2.5, 2.6, 8) + 0.5 * Math.sin(this.t * 1.3 + (this.day ? 0 : 2)), C.z + (z - C.z) * q); }

  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; const h = hero.position, p = this.position, alive = !hero.down, s = this.state; this.u.flash.value = Math.max(0, this.u.flash.value - dt * 6); this.halo.material.uniforms.t.value = this.t; this.jolt = damp(this.jolt ?? 0, 0, 5, dt); this.target.awake = this.awake && !this.pair.intro;
    if (this.broken) { this.u.broke.value = Math.max(1e-3, this.st); this.glow.emissiveIntensity = Math.exp(-1.2 * this.st); this.halo.visible = false; if (this.st > 6.5) { this.broken = false; this.root.visible = false; } } if (s === 'gone') { this._things(dt, hero, fx, solids); return; }
    this.was.copy(p); if (dt > 0) { this.face = 5; this._mind(dt, { hero, fx, h, p, alive, solids }); if (this.state !== 'gone') { p.addScaledVector(this.vel, dt); this._bounds(dt, h, alive, solids); this.mo.lerp(this.was.subVectors(p, this.was).divideScalar(dt), 0.5).clampLength(0, 24); } }
    this._things(dt, hero, fx, solids); if (this.state !== 'gone') { this._pose(dt); this._cull(camera, Math.hypot(h.x - p.x, h.z - p.z)); if (dt > 0 && this.lit > 0.4 && Math.random() < 0.5 * fx.rich) { const a = Math.random() * TAU; fx.sparks.add(p.x + Math.cos(a) * 1.3, p.y + rand(1.2), p.z + Math.sin(a) * 1.3, rand(0.6), 0.4, rand(0.6), 0.6 + Math.random() * 0.6, this.day ? 0.12 : 0.05, this.K.hot, this.K.cool, { rise: this.day ? 2.5 : -1.2, grow: this.day ? 0.6 : 0 }); } }
  }
  _bounds(dt, h, alive, solids) {
    const p = this.position, s = this.state; if (s === 'dead' || this.pair.phase || s === 'statue' || s === 'come') return; const x = p.x - C.x, z = p.z - C.z, l = Math.hypot(x, z); if (l > FAR) { p.x = C.x + x / l * FAR; p.z = C.z + z / l * FAR; }
    if (s !== 'wheel') { const y = p.y; p.y = Math.max(0, y - 1.2); solids.resolve(p, { r: 1.5, h: 2.4 }); p.y = y; } const a = h.x - p.x, b = h.z - p.z, q = Math.hypot(a, b); if (alive && q < 1.35 && q > 0 && Math.abs(h.y + 0.9 - p.y) < 1.9 && s !== 'wheel' && s !== 'scythe') { h.x = p.x + a / q * 1.35; h.z = p.z + b / q * 1.35; solids.resolve(h); }
  }

  _mind(dt, o) {
    const { hero, fx, h, p, alive } = o, s = this.state, st = this.st, F = this.fierce ? 1 : 0, quick = this.fierce ? 1.35 : 1; this.guard -= dt;
    if (s === 'statue') { this.vel.set(0, 0, 0); this.face = 0; return; } if (s === 'come' || s === 'meet') return;      // the two of them together: see Eclipse
    if (s === 'dead') { this.vel.y -= 13 * dt; this.vel.x *= Math.exp(-dt); this.vel.z *= Math.exp(-dt); this.whirl = 7 * (1 - st / this.c.end); this.face = 0; this.lit = 0.6 + 0.4 * Math.sin(st * 40); if (p.y < 1.3 && this.vel.y < 0) { p.y = 1.3; if (!this.done) { this.done = true; this.landed = true; fx.kick = Math.max(fx.kick, 1); this._dust(fx, 60); } this.vel.set(0, 0, 0); } if (st > this.c.end) { this.vel.set(0, 0, 0); this.halo.visible = false; this._shatter(fx); this._shatter(fx); fx.explode(this.day ? 'sun' : 'frost', p, 4, true); this.root.visible = true; this._go('gone'); } return; }
    if (s === 'daze') { this.lit = damp(this.lit, 0.35, 5, dt); this.vel.x *= Math.exp(-3 * dt); this.vel.z *= Math.exp(-3 * dt); this.vel.y -= 12 * dt; if (p.y <= 1.35 && this.vel.y < 0) { if (!this.done) { this.done = this.landed = true; fx.kick = Math.max(fx.kick, 0.6); this._dust(fx, 34); } p.y = 1.35; this.vel.set(0, 0, 0); } this.whirl = 0; this.face = 0; if (st > this.lie) this._rest(0.8); return; }
    this.lit = damp(this.lit, 1, 4, dt); this.whirl = damp(this.whirl, 0, 3, dt);
    if (s === 'hover') {
      this._post(h, dt); this._glide(dt, 7.5 * quick); this.think -= dt * quick; if (!alive || this.think > 0) return; if (this.pair.busy(this)) { this.think = 0.35; return; }
      const all = (this.day ? ['fan', 'beam', 'wheel'] : ['blades', 'spikes', 'scythe']).filter((k) => k !== this.last && !(k === 'wheel' && h.y > 3) && !(k === 'spikes' && h.y > 2.6)); this.last = all[Math.floor(Math.random() * all.length)]; this.count = 0; this.bit = false; this.path = null; this._go(this.last); return;
    }
    const c = this.e[s]; if (this.day) {
      if (s === 'fan') { this.vel.multiplyScalar(Math.exp(-4 * dt)); const T = c.warn / quick, k = st - this.count * 0.62; if (k < T) fx.charge('sun', this.at('mouth_socket', this._v[0]).clone(), clamp(k / T, 0, 1), 0.42); else if (this.count < 1 + F + (this.target.hp < 26 ? 1 : 0)) { this.count++; this.done = true; const from = this.at('mouth_socket', this._v[0]).clone(), d = this._v[1].copy(h).setY(h.y + 1).sub(from).normalize(), n = c.count + 2 * F; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.20 + (this.count % 2 ? 0 : 0.10); this.shots.push({ p: from.clone(), v: v3(d.x * Math.cos(a) + d.z * Math.sin(a), d.y, d.z * Math.cos(a) - d.x * Math.sin(a)).multiplyScalar(c.speed), age: 0 }); } this.kickback = 1; fx.kick = Math.max(fx.kick, 0.4); } else if (k > T + 0.4) this._rest(1.5); return; }
      if (s === 'beam') {                                                 // a line of light on the floor, drawn from one side of the owl to the other
        const T = c.warn / quick; if (!this.path) { const a = Math.atan2(h.x - p.x, h.z - p.z), q = Math.random() < 0.5 ? -1 : 1; this.path = { a, q, d: clamp(Math.hypot(h.x - p.x, h.z - p.z), 3, 16) }; this.bit = false; } const P = this.path; this.goal.copy(p).setY(Math.max(4.6, h.y + 2.6)); this._glide(dt, 5, 4); if (st < T) { P.a += wrap(Math.atan2(h.x - p.x, h.z - p.z) - P.a) * (1 - Math.exp(-5 * dt)); P.d = damp(P.d, clamp(Math.hypot(h.x - p.x, h.z - p.z), 3, 16), 5, dt); }
        const T1 = c.time / quick, k = clamp((st - T) / T1, 0, 1), sw = P.q * lerp(-0.95, 0.95, k), end = this._v[3].set(p.x + Math.sin(P.a + sw) * P.d, 0, p.z + Math.cos(P.a + sw) * P.d), from = this.at('mouth_socket', this._v[4]); if (st < T) fx.charge('sun', from.clone(), st / T, 0.30);
        // on through the owl's height to the floor beyond
        this.spot.visible = true; this.spot.position.set(end.x, 0.07, end.z); this.spot.scale.setScalar(1.3); this.spot.material.uniforms.k.value = clamp(st / T, 0, 1); this.ray.visible = true; const dir = this._v[2].subVectors(end, from), l = dir.length(); this.ray.position.copy(from); this.ray.quaternion.setFromUnitVectors(UP, dir.divideScalar(l)); const on = st > T && k < 1, w = on ? 0.34 + 0.05 * Math.sin(this.t * 40) : 0.025; this.ray.scale.set(w, l, w); this.ray.material.uniforms.t.value = this.t; this.ray.material.uniforms.k.value = on ? 1 : 0.6 * clamp(st / T, 0, 1); this.jawWant = 1;
        if (on) { if (!this.done) { this.done = true; } fx.kick = Math.max(fx.kick, 0.12); for (let i = 0; i < 4; i++) fx.sparks.add(end.x + rand(0.4), 0.1, end.z + rand(0.4), rand(3), 2 + Math.random() * 4, rand(3), 0.4 + Math.random() * 0.5, i % 2 ? 0.05 : 0.24, this.K.hot, this.K.cool, { rise: i % 2 ? -7 : 2, grow: i % 2 ? 0 : 0.8 }); if (!this.bit) { const c1 = this._v[0].copy(h).setY(h.y + 0.9).sub(from), t = clamp(c1.dot(dir), 0, l), near = c1.addScaledVector(dir, -t).length(); if (near < c.wide && this._strike(hero, fx, c.damage, () => true, end, 'burn')) this.bit = true; } }
        if (st > T + T1 + 0.15) { this._still(); this._rest(1.3); } return;
      }
      if (s === 'wheel') {                                                // comes down, stands on its rim, and rolls
        const T = (c.warn + 0.5) / quick, a = Math.atan2(h.x - p.x, h.z - p.z); this.face = 0; if (st < T) { this.goal.copy(p).setY(2.15); this._glide(dt, 7, 6); this.way = this.way === undefined || st < T * 0.75 ? a : this.way; this.heading = wrap(this.heading + wrap(this.way + Math.PI / 2 - this.heading) * (1 - Math.exp(-7 * dt))); this.whirl = 16 * smoothstep(st, 0.3, T); const L = this.lane; L.visible = st > 0.35; L.material.uniforms.k.value = smoothstep(st, 0.35, T); const far = 16; L.position.set(p.x + Math.sin(this.way) * far / 2, 0.06, p.z + Math.cos(this.way) * far / 2); L.rotation.y = this.way; L.scale.set(1.25, 1, far / 2); if (p.y < 2.4) this._dust(fx, 2); this.bit = false; return; }
        this.lane.visible = false; this.whirl = 17; if (!this.done) { this.done = true; fx.kick = Math.max(fx.kick, 0.6); } const go = c.speed * (1 + 0.15 * F) * Math.min(1, (st - T) * 3 + 0.3); this.way = wrap(this.way + clamp(wrap(a - this.way), -1, 1) * (1 - Math.exp(-(0.9 + 0.5 * F) * dt))); this.heading = this.way + Math.PI / 2; this.vel.set(Math.sin(this.way) * go, (2.05 - p.y) * 6, Math.cos(this.way) * go); this._trail(fx, 5);
        if (!this.bit && Math.hypot(h.x - p.x, h.z - p.z) < c.reach && h.y < 3.6 && this._strike(hero, fx, c.damage, () => true, p, 'burn')) { this.bit = true; hero.knock.multiplyScalar(1.6); } const x = p.x - C.x, z = p.z - C.z, wall = Math.hypot(x, z) > FAR - 0.3 && x * this.vel.x + z * this.vel.z > 0, ahead = this._v[0].set(p.x + Math.sin(this.way) * 1.3, 1.2, p.z + Math.cos(this.way) * 1.3); if (wall || o.solids.hits(ahead) || st > T + c.time) { const hard = st <= T + c.time; if (hard) { fx.kick = Math.max(fx.kick, 1.2); this.landed = true; this._dust(fx, 50); } this.daze(hard ? c.daze : 1.2); this.vel.set(-Math.sin(this.way) * 4, 4, -Math.cos(this.way) * 4); this.crashed = hard; } return;
      }
    } else {
      if (s === 'blades') { this.vel.multiplyScalar(Math.exp(-3 * dt)); const T = c.warn / quick, n = c.count + F, k = st - T; if (k < 0) fx.charge('frost', this._v[0].copy(p).setY(p.y + 1.4).clone(), st / T, 0.30); while (this.count < n && k > this.count * 0.28) { const b = this.blades.find((q) => !q.on); if (b) { const a = Math.atan2(h.x - p.x, h.z - p.z), i = this.count; Object.assign(b, { on: true, t: 0, hit: false, a, bend: (i % 2 ? -1 : 1) * (2.4 + i * 0.5), from: p.clone(), to: h.y + 1, far: Math.min(18, Math.max(c.out, Math.hypot(h.x - p.x, h.z - p.z) + 3)) }); b.b.visible = true; this.thrown = true; } this.count++; } if (k > c.time * 0.8) this._rest(1.3); return; }
      if (s === 'spikes') { this.vel.multiplyScalar(Math.exp(-3 * dt)); this.jawWant = 0.6; const n = c.count + 2 * F, each = 0.26 / quick; while (this.count < n && st > 0.45 + this.count * each) { const q = this.spikes.find((x) => x.t < 0); if (q) { const lead = this.count ? 0.55 : 0, a = Math.random() * TAU, r = this.count % 2 ? 2.2 : 0; q.x = h.x + Math.sin(hero.heading) * hero.speed * lead + Math.sin(a) * r; q.z = h.z + Math.cos(hero.heading) * hero.speed * lead + Math.cos(a) * r; q.t = 0; q.hit = q.up = false; q.s.position.set(q.x, 0, q.z); q.s.visible = true; } this.count++; } if (st > 0.45 + n * each + 0.9) this._rest(1.2); return; }
      if (s === 'scythe') {                                               // lies on its side and mows straight through
        const T = c.warn / quick; if (!this.path) this.path = {}; const P = this.path; this.jawWant = 0.8; if (st < T) { if (st < T * 0.75) { const a = Math.atan2(h.x - p.x, h.z - p.z); P.x = Math.sin(a); P.z = Math.cos(a); P.a = a; P.o = p.clone(); const x = p.x - C.x, z = p.z - C.z, b = x * P.x + z * P.z, q = Math.sqrt(Math.max(0, b * b - x * x - z * z + FAR * FAR)); P.far = Math.min(22, q - b); P.y = clamp(h.y + 1, 1.3, 9); } this.goal.set(P.o.x - P.x * 1.5, Math.max(P.y, 1.5), P.o.z - P.z * 1.5); this._glide(dt, 5, 5); const L = this.lane; L.visible = true; L.material.uniforms.k.value = st / T; L.position.set(P.o.x + P.x * P.far / 2, 0.06, P.o.z + P.z * P.far / 2); L.rotation.y = P.a; L.scale.set(c.wide, 1, P.far / 2); this.tiltWant = 1; this.whirl = 9 * st / T; return; }
        this.tiltWant = 1; this.face = 0; if (!this.done) this.done = true; this.whirl = 20; const g = (p.x - P.o.x) * P.x + (p.z - P.o.z) * P.z, sp = c.speed * smoothstep(st - T, -0.1, 0.2); this.vel.set(P.x * sp, (P.y - p.y) * 8, P.z * sp); this._trail(fx, 5); if (!this.bit && Math.hypot(h.x - p.x, h.z - p.z) < 2.3 && Math.abs(h.y + 0.9 - p.y) < 1.5 && this._strike(hero, fx, c.damage, () => true, p, 'bleed')) this.bit = true; this.lane.material.uniforms.k.value = Math.max(0, 1 - (st - T) * 2);
        if (g > P.far - 1.5 || st > T + 1.6) { this.lane.visible = false; this.vel.multiplyScalar(0.3); if (F && this.count < 1) { this.count++; this.path = null; this.bit = false; this._go('scythe'); this.count = 1; } else this._rest(1.4); } return;
      }
    }
  }
  _rest(t) { this.think = t * (0.8 + 0.5 * Math.random()); this.lane.visible = false; this._go('hover'); }
  _trail(fx, n) { const p = this.position, K = this.K; for (let i = 0; i < n; i++) fx.sparks.add(p.x + rand(0.7), Math.max(0.1, p.y + rand(1.4)), p.z + rand(0.7), rand(1), this.day ? 1.5 : 0.2, rand(1), 0.35 + Math.random() * 0.4, this.day ? 0.26 : 0.09, K.hot, K.cool, { drag: 2, rise: this.day ? 2 : -1, grow: this.day ? 0.8 : 0 }); }

  /** What they have let go of: balls of fire, blades and ice. */
  _things(dt, hero, fx, solids) {
    const h = hero.position; if (this.day) { if (this.shots.length) this._flames(dt, hero, fx, solids); return; }
    const c = this.e.blades; for (const b of this.blades) { if (!b.on) continue; b.t += dt; const k = b.t / c.time; if (k >= 1 || (k > 0.6 && !this.awake)) { b.on = b.b.visible = false; continue; } const out = Math.sin(k * Math.PI) * b.far, side = Math.sin(k * TAU) * b.bend, x = Math.sin(b.a), z = Math.cos(b.a), back = this._v[0].copy(b.from).lerp(this.position, smoothstep(k, 0.5, 1)), m = b.b; m.position.set(back.x + x * out + z * side, lerp(lerp(b.from.y, b.to, smoothstep(k, 0, 0.35)), back.y, smoothstep(k, 0.7, 1)), back.z + z * out - x * side); m.rotation.set(0.2, b.t * 17, 0.1, 'XYZ'); const K = this.K; for (let i = 0; i < 2; i++) fx.sparks.add(m.position.x + rand(0.5), m.position.y, m.position.z + rand(0.5), 0, 0, 0, 0.3, 0.08, K.hot, K.cool); if (!b.hit && Math.hypot(h.x - m.position.x, h.z - m.position.z) < 1.15 && Math.abs(h.y + 0.95 - m.position.y) < 1.1 && this._strike(hero, fx, c.damage, () => true, m.position, 'bleed')) b.hit = true; }
    const q = this.e.spikes; for (const s of this.spikes) { if (s.t < 0) continue; s.t += dt; const k = s.t / q.warn; s.mark.visible = k < 1; s.mark.material.uniforms.k.value = Math.min(1, k); s.ices.visible = k >= 1; if (k >= 1 && !s.up) { s.up = this.burstIce = true; const at = v3(s.x, 0.4, s.z); fx.explode('frost', at, 1.2, false, 0); fx.kick = Math.max(fx.kick, 0.3); if (!s.hit && Math.hypot(h.x - s.x, h.z - s.z) < q.radius && h.y < q.high) this._strike(hero, fx, q.damage, () => true, at); } const up = s.t - q.warn; if (up > 0) { const y = smoothstep(up, 0, 0.07) * (1 - smoothstep(up, 0.9, 1.3)); s.ices.scale.set(1, Math.max(0.01, y), 1); } if (up > 1.35) { s.t = -1; s.s.visible = false; } }
  }
  _flames(dt, hero, fx, solids) { const K = this.K, c = this.e.fan; for (const s of this.shots) { s.age += dt; s.p.addScaledVector(s.v, dt); fx.frameBalls.push(['sun', s.p.clone(), 0.27, 1]); for (let i = 0; i < 2; i++) fx.sparks.add(s.p.x + rand(0.1), s.p.y + rand(0.1), s.p.z + rand(0.1), rand(0.8), rand(0.8), rand(0.8), 0.3 + Math.random() * 0.3, 0.19, K.hot, K.cool, { rise: 1.2, grow: 0.5 }); const near = this._v[0].copy(hero.position).setY(hero.position.y + 1).distanceTo(s.p); if (near < 0.8 || s.p.y < 0.1 || s.age > 3 || solids.hits(s.p)) { s.dead = true; s.p.y = Math.max(0.1, s.p.y); fx.explode('sun', s.p, c.radius, false, 0); this._strike(hero, fx, c.damage, () => near < c.radius, s.p, 'burn'); } } this.shots = this.shots.filter((s) => !s.dead); }

  _pose(dt) {
    if (!this.made) return; const B = this.bones, p = this.position, s = this.state, h = this.pair.owl; if (this.face > 0 && h) { const a = Math.atan2(h.x - p.x, h.z - p.z); this.heading = wrap(this.heading + wrap(a - this.heading) * (1 - Math.exp(-this.face * dt))); const pitch = Math.atan2(p.y - h.y - 1, Math.hypot(h.x - p.x, h.z - p.z)); this.pitch = damp(this.pitch, clamp(pitch, -0.8, 1), 5, dt); } else if (s === 'daze' || s === 'dead') this.pitch = damp(this.pitch, s === 'daze' ? -0.75 : -0.3, 4, dt); else if (s !== 'statue') this.pitch = damp(this.pitch, 0, 6, dt);
    this.tiltX = damp(this.tiltX, this.tiltWant ? Math.PI / 2 : 0, 8, dt); this.tiltWant = 0; this.jaw = damp(this.jaw, Math.max(this.jawWant ?? 0, ['fan', 'beam'].includes(s) ? 0.9 : s === 'meet' ? 0.7 : s === 'daze' ? 0.45 : 0.12 + 0.08 * Math.sin(this.t * 2)), 10, dt); this.jawWant = 0; this.kickback = damp(this.kickback ?? 0, 0, 6, dt);
    this.spin += dt * (this.day ? 0.5 : 0.35) * (0.3 + this.lit) * (this.fierce ? 2 : 1); const roll = s === 'wheel' || s === 'dead' || s === 'scythe' ? this.whirl : 0; this.roll = roll ? this.roll + roll * dt * (s === 'wheel' ? -1 : 1) : damp(wrap(this.roll), s === 'daze' ? 0.35 * Math.sin(this.t * 2.6) : 0, 5, dt); const j = this.jolt * 0.10 * Math.sin(this.t * 60);
    this.root.rotation.set(this.pitch + j, this.heading, 0, 'YXZ'); B.chest.rotation.set(s === 'scythe' || this.tiltX > 0.05 ? this.tiltX : 0, 0, this.roll, 'XYZ'); B.head.position.z = -0.14 * this.kickback; B.jaw.position.y = TREE.jaw[2] - 0.17 * this.jaw; B.jaw.rotation.x = 0.45 * this.jaw; const sway = this.day ? this.spin : 0.12 * Math.sin(this.t * 1.1) + (s === 'scythe' || s === 'blades' ? this.whirl * 0.1 : 0); B.rays.rotation.z = sway; B.rays2.rotation.z = this.day ? -this.spin * 0.8 : this.spin; B.rays.scale.setScalar(1 + (this.day ? 0.05 * Math.sin(this.t * 3) + 0.14 * this.kickback : 0)); this.root.updateMatrixWorld(true); this.target.pos.copy(p);
    const life = this.lit * (1 + 0.12 * Math.sin(this.t * 7)) + 0.5 * this.kickback; this.glow.emissiveIntensity = 0.05 + 1.05 * life; this.u.fire.value = 0; const H = this.halo; H.position.copy(p); const U = H.material.uniforms; U.size.value = (this.day ? 4.2 : 4.1) * this.c.scale * (0.85 + 0.15 * life); U.k.value = damp(U.k.value, this.lit * (this.day ? 0.72 : 0.55) * (1 - this.pair.black), 8, dt || 0.02);
  }
  _cull(camera, dist) { super._cull(camera, dist); this.halo.visible = this.lit > 0.02; }
}

// ---------------------------------------------------------------- the pair
export class Eclipse {
  kind = 'eclipse'; shots = []; roared = false;
  constructor(world) {
    this.world = world; this.group = new THREE.Group(); this.group.name = 'eclipse'; this.t = this.turn = 0; this.black = 0; this.phase = null; this.owl = null; this.risen = this.intro = false; this.state = 'statue'; this.st = 0; this.bodies = []; const s = new Orb(world, 'sun', this), m = new Orb(world, 'moon', this); this.bodies.push(s, m); this.sun = s; this.moon = m; this.group.add(s.group, m.group);
    this.target = { foe: true, boss: true, pos: v3(C.x, 8, C.z), size: 2, hp: ECLIPSE.each * 2, dead: 1e9, awake: false }; this.corona = halo(false); this.corona.material.uniforms.ring.value = 1; this.corona.visible = false; this.corona.position.set(C.x, ECLIPSE.total.high, C.z); this.group.add(this.corona);
    // while it is dark, a cold gleam on the floor behind each of the four stones: there the light cannot reach
    const { piers } = DOME, g = new THREE.BufferGeometry(), pos = [], uv = [], idx = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, n = 8, o = pos.length / 3, w = Math.asin(1.3 / piers); for (let j = 0; j <= n; j++) for (const q of [-1, 1]) { const r = lerp(piers + 1.2, DOME.r - 0.8, j / n); pos.push(C.x + Math.sin(a + q * w) * r, 0.05, C.z + Math.cos(a + q * w) * r); uv.push(q, j / n); if (j < n && q > 0) { const k = o + j * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    this.shade = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float k,t; void main(){ float x=abs(u.x), e=smoothstep(.80,.93,x)*smoothstep(1.,.97,x)*1.2+.22+.35*smoothstep(.2,.0,abs(fract(u.y*3.-t*.8)-.5)); gl_FragColor=vec4(vec3(.20,.85,1.9)*e*k*(1.-u.y*.7)*smoothstep(1.,.9,u.y),1.); }' })); this.shade.visible = false; this.shade.renderOrder = 3; this.shade.frustumCulled = false; this.group.add(this.shade); this.reset();
  }
  get room() { return this.world.levels.dome; }
  get position() { return this.target.pos; }
  get living() { return this.bodies.filter((b) => b.target.hp > 0 && b.state !== 'gone' && b.state !== 'dead'); }
  get alone() { return this.risen && this.living.length === 1; }
  get awake() { return this.risen && this.living.length > 0; }
  get entering() { return this.intro; }
  get beaten() { return this.risen && this.bodies.every((b) => b.state === 'gone' && b.st > 1.6); }
  /** Only one of them does something at a time, unless what the other does is already on its way. */
  busy(me) { return !!this.phase || this.bodies.some((b) => b !== me && !['hover', 'daze', 'dead', 'gone', 'statue'].includes(b.state) && !(b.state === 'spikes' && b.st > 1.2) && !(b.state === 'blades' && b.st > 1.2)); }

  rise() { if (this.risen) return; this.risen = this.intro = true; this.shown = 0; this.beat = 0; this.stage = ''; for (const b of this.bodies) { b.target.dead = 1e9; b._go('come'); } }
  skip() { if (!this.intro) return; this._begin(); }
  _begin() { this.intro = false; this.phase = null; this.black = 0; this.corona.visible = false; for (const [i, b] of this.bodies.entries()) { b.target.dead = 0; b.lit = 1; if (b.position.y > 7 || b.position.distanceTo(this.target.pos) < 3) b.position.set(C.x + (i ? 6 : -6), 4, C.z + 3); b.think = 1.2 + i * 1.6; b._go('hover'); } this.target.dead = 1e9; this.target.awake = true; }
  retry() { if (!this.risen || this.beaten) return; this.reset(); this.risen = true; this.wait = 1.2; for (const [i, b] of this.bodies.entries()) { b.position.set(C.x + (i ? 5 : -5), 6, C.z + 5); b._go('come'); b.lit = 1; } }
  clear() { this.reset(); this.risen = true; for (const b of this.bodies) { b._still(); b.target.dead = 1e9; b.target.hp = 0; b.root.visible = b.halo.visible = false; b._go('gone'); b.st = 9; } }
  reset() { this.risen = this.intro = false; this.phase = null; this.black = 0; this.done = 0; this.wait = 0; this.state = 'statue'; this.corona.visible = this.shade.visible = false; for (const b of this.bodies) b.reset(); this.target.awake = false; if (this.room?.dim) this.room.dim.value = 0; }

  /** Both bumpers, while they stand together: the light goes out before it can burst. */
  shatter() { if (this.phase !== 'total') return false; this.phase = null; this.broke = true; for (const [i, b] of this.bodies.entries()) { b.daze(4.2); b.vel.set(i ? 6 : -6, 3, 0); } return true; }

  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; const h = this.owl = hero.position, c = ECLIPSE.total, R = this.room; if (this.intro) this.shown += dt; { const x = C.x - h.x, z = C.z - h.z, l = Math.hypot(x, z); this.turn = wrap(this.turn + wrap(Math.atan2(x, z) - this.turn) * (1 - Math.exp(-0.9 * Math.min(1, l / 5) * dt)) + 0.12 * dt); }
    if (this.wait > 0 && !hero.down) { for (const b of this.bodies) { b.goal.copy(b.position).setY(5); b._glide(dt, 2); } if ((this.wait -= dt) <= 0) { this.wait = 0; this._begin(); } }
    if (this.intro) this._enter(dt, fx, h); const live = this.living, sum = this.bodies.reduce((a, b) => a + Math.max(0, b.target.hp), 0); this.target.hp = sum; this.target.awake = this.risen && !this.intro && live.length > 0; this.state = !this.risen ? 'statue' : live.length ? 'fight' : 'dead'; if (this.state !== this.stateWas) { this.stateWas = this.state; this.st = 0; }
    // when they have lost enough between them they meet in the middle
    if (!this.intro && !this.phase && this.done < c.at.length && live.length === 2 && sum < ECLIPSE.each * 2 * c.at[this.done] && !hero.down && live.every((b) => ['hover', 'daze'].includes(b.state) || b.st > 6)) { this.done++; this.phase = 'gather'; this.pt = 0; for (const b of live) { b._still(); b._go('meet'); } }
    if (this.phase && live.length < 2) this.phase = null; let dark = this.intro ? this.dusk ?? 0 : 0;
    if (this.phase) {
      this.pt += dt; const near = this._near(h); this.sun.goal.set(C.x, c.high, C.z); this.moon.goal.set(C.x + near.x * 1.5, c.high - 0.35, C.z + near.z * 1.5); for (const b of this.bodies) { b._glide(dt, 16, 5); b.face = 6; }
      if (this.phase === 'gather') { dark = smoothstep(this.pt, 0.3, c.gather); if (this.pt > c.gather) { this.phase = 'total'; this.pt = 0; this.roared = true; } }
      else if (this.phase === 'total') {
        dark = 1; const k = this.pt / c.warn; fx.kick = Math.max(fx.kick, 0.08 + 0.35 * k * k); this.corona.material.uniforms.k.value = 0.5 + 2.2 * k * k; for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, r = 5 + 7 * Math.random(), y = Math.random() * 7; fx.sparks.add(C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r, -Math.cos(a) * r * 1.4, (c.high - y) * 1.4, -Math.sin(a) * r * 1.4, 0.65, 0.07, KINDS.sun.hot, KINDS.sun.cool); }
        if (k >= 1) { const at = v3(C.x, c.high, C.z); this.burst = true; fx.explode('sun', at, 15, true, 0); fx.explode('star', at, 9, true, 0); fx.kick = Math.max(fx.kick, 2.2); this.landed = true; const eye = v3(h.x, h.y + 1.1, h.z); if (!hero.down && solids.sight(at, eye, 0.1, true) > 0.97 && hero.hurt(c.damage, at)) { hero.knock.multiplyScalar(2); hero.afflict('burn', true); hero.plummet(); } this.phase = null; for (const [i, b] of this.bodies.entries()) { b.vel.set(i ? 9 : -9, 1, 3); b.think = 1.5 + i; b._go('hover'); } }
      }
    }
    this.black = damp(this.black, dark, dark > this.black ? 5 : 7, dt || 0); if (R?.dim) { R.dim.value = this.black * 0.88; const [a, b] = R.suns; for (const [l, o, s] of [[a, this.sun, 1], [b, this.moon, -1]]) l.set(o.position.x, o.position.y, o.position.z, o.state === 'gone' ? 0 : s * o.lit * (o.day ? 9 : 7) * (1 + 0.1 * Math.sin(this.t * 9))); }
    const N = this.corona; N.visible = this.black > 0.05; N.material.uniforms.t.value = this.t; if (this.intro || !this.phase) N.material.uniforms.k.value = this.black * 0.9; N.material.uniforms.size.value = 7.2; N.position.copy(this.moon.position); this.shade.visible = this.phase !== null; this.shade.material.uniforms.k.value = this.phase === 'total' ? 1 : this.black; this.shade.material.uniforms.t.value = this.t;
    if (!this.phase && !this.intro && live.length === 2) { const [a, b] = live, x = b.position.x - a.position.x, z = b.position.z - a.position.z, l = Math.hypot(x, z) || 1, q = (5.2 - l) * 1.5 * dt; if (l < 5.2) for (const [o, k] of [[a, -1], [b, 1]]) if (o.state === 'hover') { o.position.x += k * x / l * q; o.position.z += k * z / l * q; } }      // side by side, not one inside the other
    for (const b of this.bodies) b.update(dt, hero, fx, solids, camera); if (this.bodies.some((b) => b.landed)) { for (const b of this.bodies) b.landed = false; this.landed = true; }
    if (this.beaten && R) R.opening = true;
  }
  _near(h) { const x = h.x - C.x, z = h.z - C.z, l = Math.hypot(x, z) || 1; return (this._n ??= v3(0, 0, 0)).set(x / l, 0, z / l); }

  // ---------------------------------------------------------------- their entrance: two ornaments under the top of the dome, that wake, wind down, and pass over one another
  _enter(dt, fx, h) {
    const t = this.shown, [s, m] = this.bodies; s.lit = damp(s.lit, t > 0.7 ? 1 : 0, 4, dt); m.lit = damp(m.lit, t > 1.4 ? 1 : 0, 4, dt); if (t > 0.7 && this.beat < 1) { this.beat = 1; this.stage = 'light'; fx.kick = Math.max(fx.kick, 0.5); } if (t > 1.4 && this.beat < 2) { this.beat = 2; this.stage = 'light'; fx.kick = Math.max(fx.kick, 0.5); }
    for (const [i, b] of this.bodies.entries()) {
      if (t < 1.9) { b.vel.set(0, 0, 0); b.face = 0; b.pitch = damp(b.pitch, 0.9 * b.lit, 3, dt); b.heading = Math.PI; continue; } b.face = 0; b.heading = wrap(b.heading + wrap(Math.PI - b.heading) * 0.1); b.pitch = damp(b.pitch, 0.1, 3, dt);
      if (t < 4.4) { const k = (t - 1.9) / 2.5, a = -Math.PI / 2 + i * Math.PI + k * 6.2, r = 3.4 + 2.6 * Math.sin(k * Math.PI); b.goal.set(C.x + Math.sin(a) * r, lerp(13.4, 5.2, smoothstep(k, 0, 1)), C.z + 1 + Math.cos(a) * r); b._glide(dt, 22, 9); } else if (t < 6.8) { const k = clamp((t - 4.4) / 1.5, 0, 1); b.goal.set(C.x + (i ? lerp(3.5, 0, smoothstep(k, 0, 1)) : 0), 5, C.z + (i ? -1.6 : 0.6)); b._glide(dt, 18, 8); } else { b.goal.set(C.x + (i ? 6.5 : -6.5), 4, C.z + 3); b._glide(dt, 20, 6); }
    }
    this.dusk = smoothstep(t, 5.0, 5.9) * (1 - smoothstep(t, 6.8, 7.0)); this.target.pos.set(C.x, 5, C.z); if (t > 6.8 && this.beat < 3) { this.beat = 3; this.stage = 'part'; this.roared = true; fx.explode('sun', v3(C.x, 5, C.z), 5, true, 0); fx.kick = Math.max(fx.kick, 1.3); } if (t > 8.1) this._begin();
  }
  shot(hero, out) {
    const t = this.shown, k1 = smoothstep(t, 1.7, 4.4), k2 = smoothstep(t, 4.4, 5.8); out.w = smoothstep(t, 0, 0.6) * (1 - smoothstep(t, 7.4, 8.1)); out.eye.set(lerp(lerp(2.2, 5.5, k1), 0.5, k2), lerp(lerp(5.5, 2.4, k1), 2.2, k2), C.z - lerp(lerp(6.5, 12.5, k1), 10.5, k2)); out.look.set(0, lerp(13.2, 5.0, k1), C.z + 0.5); return out;
  }
}

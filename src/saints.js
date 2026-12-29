import * as THREE from 'three';
import { Brass, forge, rig } from './brass.js';
import { v3 } from './masonry.js';
import { hour, TOWER } from './tower.js';
import { EMBER } from './bell.js';
import { as } from './finish.js';
import { sculpted } from './sculpt.js';

/**
 * Clockwork saints: robed figures of bronze with a clock for a halo, who glide about in ticks. All the clocks in the tower keep the same time, and when they strike, so does every saint that is awake:
 * with the hammer up close, with a crack that runs along the floor from further off, and with the halo itself at an owl in the air. Halfway through the hour they swing at whoever stands next to them.
 * They stay on the floor they were put on.
 */
const SMALL = {
  boss: false, hp: 9, pace: 1, scale: 0.95, size: 0.75, wakeRange: 11, near: 2.4, body: 0.7, tall: 2.1, poise: 5, dust: 0.5, end: 0.45, gone: 14, fx: 'fire', tint: [0.68, 0.66, 0.66], dead: '0.62, 0.60, 0.56', edge: 0.3, heat: [0.9, 0.45, 0.12], gait: {}, ledge: 0, dodge: 0, hop: 0,
  turn: 5, walk: 3.4, slam: { damage: 14, radius: 2.7, from: 3.6 }, lane: { damage: 10, speed: 15, far: 15, wide: 0.8 }, disc: { damage: 11, speed: 15, reach: 0.95 }, swipe: { damage: 8, reach: 2.6, arc: 1.2, from: 2.4 },
};
const LARGE = { ...SMALL, hp: 20, scale: 1.4, size: 1.0, wakeRange: 13, near: 3.2, body: 1.0, tall: 3.1, poise: 8, dust: 0.9, turn: 3.6, slam: { damage: 20, radius: 3.7, from: 4.6 }, lane: { damage: 14, speed: 16, far: 18, wide: 1.1 }, disc: { damage: 15, speed: 16, reach: 1.25 }, swipe: { damage: 12, reach: 3.6, arc: 1.2, from: 3.3 } };
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DURATION = { Wake: 1.6, Hit: 0.5, Land: 0.5, Taunt: 1, Idle: 1, Walk: 1, Fly: 1, Perch: 1, Hop: 0.5, Swipe: 0.8 }, LIFT = 1.15;      // LIFT: seconds before the hour at which the hammers go up
const BRONZE = as('bronze', [0.36, 0.185, 0.070]), GILT = as('gilt', [0.64, 0.38, 0.12]), IRON = as('iron', [0.065, 0.060, 0.068]), PEARL = [0.62, 0.47, 0.29], TREE = {
  chest: [null, 0, 0, 0], torso: ['chest', 0, 1.18, 0], heart: ['torso', 0, 0.26, 0.17], head: ['torso', 0, 0.78, 0.04], mouth_socket: ['head', 0, 0.0, 0.2], halo: ['head', 0, 0.18, -0.17], hand: ['halo', 0, 0, 0.05], hand2: ['halo', 0, 0, 0.04], key: ['torso', 0, 0.3, -0.3],
  armL: ['torso', 0.36, 0.52, 0], foreL: ['armL', 0, -0.42, 0], armR: ['torso', -0.36, 0.52, 0], foreR: ['armR', 0, -0.42, 0],
};
const HALO = 0.52;

/** The dial that is a saint's halo; also what it throws. put(geometry, colour) */
function halo(put, glow) {
  const bar = (w, h, d, x, y, z, a) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateZ(a); put(new THREE.TorusGeometry(HALO, 0.032, 8, 40), GILT); put(new THREE.TorusGeometry(HALO * 0.93, 0.011, 5, 40), BRONZE); put(new THREE.TorusGeometry(HALO * 0.62, 0.020, 6, 32), BRONZE); put(new THREE.TorusGeometry(HALO * 0.56, 0.009, 5, 32), GILT); glow(new THREE.RingGeometry(HALO * 0.64, HALO * 0.93, 60), PEARL);
  for (let i = 0; i < 60; i++) put(bar(i % 5 ? 0.007 : 0.014, 0.030, 0.016, 0, HALO * 0.885, 0.006, i / 60 * 6.28319), IRON);
  // hours, rays between tongues of flame, and beads along the rim
  for (let i = 0; i < 12; i++) {
    const a = -i / 12 * 6.28319, big = i % 3 === 0, n = big ? 3 : i % 3; for (let k = 0; k < n; k++) put(bar(0.017, 0.092, 0.020, (k - (n - 1) / 2) * 0.030, HALO * 0.755, 0.009, a), IRON); for (const y of [0.052, -0.052]) put(bar(0.030 * n + 0.018, 0.011, 0.022, 0, HALO * 0.755 + y, 0.009, a), IRON);
    const l = big ? 0.30 : 0.18, g = new THREE.ConeGeometry(big ? 0.056 : 0.040, l, 5, 5).translate(0, HALO + l / 2 + 0.01, 0), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setXYZ(j, p.getX(j) + (big ? 0 : 0.022 * Math.sin((p.getY(j) - HALO) * 34)), p.getY(j), p.getZ(j) * 0.45); g.computeVertexNormals(); put(g.rotateZ(a), GILT); if (big) put(new THREE.SphereGeometry(0.034, 12, 9).translate(0, HALO + 0.045, 0.012).rotateZ(a), BRONZE); for (const q of [-0.13, 0.13, 0.262]) put(new THREE.SphereGeometry(0.018, 6, 4).translate(0, HALO, 0.026).rotateZ(a + q), BRONZE);
  }
}
let model = null;
function build() {
  // robe, yoke, head, arms and hammer are carved (tools/foes/tower.py); the works are put in here
  const names = Object.keys(TREE), { put, metal, glass, merged } = forge(names), M = (g, c, b, cut) => put(metal, g, c, b, cut);
  put(glass, new THREE.SphereGeometry(0.10, 16, 12).translate(0, 0, -0.08), EMBER, 'heart'); for (const [r, n, x, y, z, c] of [[0.175, 18, 0, 0, 0, GILT], [0.085, 10, 0.135, 0.165, -0.045, BRONZE], [0.070, 9, -0.150, 0.135, -0.05, BRONZE]]) { const s = new THREE.Shape(), w = Math.PI / n; for (let i = 0; i < n; i++) for (const [d, q] of [[-0.6, 0.86], [-0.3, 1], [0.3, 1], [0.6, 0.86]]) { const a = (i * 2 + d) * w, X = Math.cos(a) * r * q, Y = Math.sin(a) * r * q; i || d > -0.6 ? s.lineTo(X, Y) : s.moveTo(X, Y); } s.closePath(); for (let i = 0; i < 5; i++) { const h = new THREE.Path(); h.absarc(Math.cos(i * 1.2566) * r * 0.52, Math.sin(i * 1.2566) * r * 0.52, r * 0.21, 0, 6.2832, true); s.holes.push(h); } M(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false, curveSegments: 4 }).translate(x, y, z), c, 'heart'); M(new THREE.CylinderGeometry(r * 0.13, r * 0.20, 0.05, 10).rotateX(Math.PI / 2).translate(x, y, z + 0.02), IRON, 'heart'); }
  for (const s of [-1, 1]) put(glass, new THREE.SphereGeometry(0.0250, 12, 9).scale(1.1, 0.72, 1).translate(s * 0.0454, 0.1600, 0.1255), EMBER, 'head');
  halo((g, c) => M(g, c, 'halo', wedgeZ), (g, c) => put(glass, g, c, 'halo', wedgeZ)); for (const [n, l, w] of [['hand', 0.88, 0.022], ['hand2', 0.60, 0.030]]) { const s = new THREE.Shape([[-w * 0.6, -0.06], [w * 0.6, -0.06], [w * 0.35, HALO * l * 0.60], [w * 1.5, HALO * l * 0.72], [0, HALO * l], [-w * 1.5, HALO * l * 0.72], [-w * 0.35, HALO * l * 0.60]].map((p) => new THREE.Vector2(...p))); M(new THREE.ExtrudeGeometry(s, { depth: 0.010, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }), IRON, n); }
  return { ...merged(), sculpt: sculpted('saint', names) };
}
const wedgeZ = (x, y) => Math.floor((Math.atan2(y, x) / 6.2832 + 1) * 6);

export class Saint extends Brass {
  kind = 'saint';
  /** at: [x, z], y: the floor it stands on, pen: [x0, x1, z0, z1] it stays inside, look: where it faces while it sleeps. */
  constructor(world, { at, y = 0, mid = false, pen, look = [0, at[1]] }) {
    super(rig((model ??= build()), TREE), { ...(mid ? LARGE : SMALL), home: at }, world); Object.assign(this, { floor: y, pen }); this.group.name = 'saint'; Object.assign(this.dur, DURATION); this.homeYaw = Math.atan2(look[0] - at[0], look[1] - at[1]); this.solid = [at[0], at[1], 0, -1]; this.discs = []; this.lanes = [];
    const parts = []; halo((g, c) => parts.push([g, c]), (g, c) => parts.push([g, c.map((v) => v * 1.4)])); const m = this.disc = new THREE.Mesh(joined(parts), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.35, emissive: 0xff8a30, emissiveIntensity: 0.35, side: THREE.DoubleSide })); m.scale.setScalar(this.c.scale * 1.25); m.visible = false; m.frustumCulled = false; m.rotation.order = 'YXZ'; this.group.add(m);
    this.strip = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { front: { value: 0 }, far: { value: 10 }, k: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 q; uniform float front,far,k; void main(){ float z=q.y*far, d=front-z; if(d<0.) discard; float mid=.35*sin(z*2.3)+.22*sin(z*5.7+1.), l=abs(q.x-mid*.6), crack=smoothstep(.16,.02,l)+.5*smoothstep(.07,.01,abs(q.x-mid*.6-.45*sin(z*3.1)*fract(z*.7))); float e=crack*exp(-d*.42)+smoothstep(1.,.2,abs(q.x))*smoothstep(0.,.2,d)*exp(-d*2.6); gl_FragColor=vec4(vec3(2.,.72,.16)*e*k,1.); }' })); this.strip.visible = false; this.strip.frustumCulled = false; this.strip.renderOrder = 3; this.group.add(this.strip);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float l=length(q); if(l>1.) discard; float a=atan(q.x,q.y)/6.28318; float e=smoothstep(.90,.95,l)*smoothstep(1.,.97,l)+(1.-smoothstep(.02,.05,abs(fract(a*12.+.5)-.5)*l))*step(.78,l)*.8+.16*step(fract(a+.5),k)*step(l,.9); gl_FragColor=vec4(vec3(1.9,.72,.18)*e*(.35+.65*k),1.); }' })); this.ring.visible = false; this.ring.frustumCulled = false; this.ring.renderOrder = 3; this.group.add(this.ring);
    this.made = true; this.reset();
  }
  _plinth() {}
  reset() {
    if (!this.made) return; super.reset(); this.position.y = this.floor; this.u.stone.value = 1; this.lit = this.up = this.flare = this.swat = 0; this.thrown = false; this.disc.visible = this.strip.visible = this.ring.visible = false; this.lane = null; this.wait = 0; this.nod2 = 0; this.step = 0; this.root.updateMatrixWorld(true); this._pose(1 / 60);
  }
  get aloftNow() { return false; }
  _launch() { this._stalk(0); }
  _hop() {}
  /** It stands too firmly to be knocked off its feet, and a stun only stops its works. */
  hurt(d, kind) { const y = this.position.y; this.position.y = 0; super.hurt(d, kind); this.position.y = y; if (this.state === 'hit' && this.strikes) this.strikes = false; }
  stun(s) { const y = this.position.y; this.position.y = 0; const r = super.stun(s); this.position.y = y; if (r) this.strikes = false; return r; }

  _act(dt, o) {
    const { hero, fx, h, p, dx, dz, flat, off, alive } = o, c = this.c, s = this.state, high = h.y - this.floor, now = hour(this.world), left = (1 - now) * TOWER.hour;      // seconds to the next stroke
    this.tock = (this.tock ?? 0) + dt; if (this.tock > 0.5) { this.tock -= 0.5; this.ticked = true; } else this.ticked = false;
    if (s === 'statue') { if (alive && !this.sealed && Math.hypot(flat, high) < c.wakeRange) this._go('wake', 'Wake'); return [0, 0]; }
    if (s === 'wake') { this.u.stone.value = 1 - smoothstep(this.st, 0.2, 1); this.lit = smoothstep(this.st, 0.5, 1.2); if (this.st < 0.8) this._dust(fx, 1); if (this.st > DURATION.Wake) this._stalk(0); return [this.st > 1 ? 2 : 0, 0]; }
    if (s === 'stalk') {
      this.lit = 1; if (!alive) return [0, 0];
      if (left < LIFT && left > 0.5) { this.how = flat < c.slam.from && Math.abs(high) < 2 ? 'slam' : high > 1.6 || high < -2 || !this._reaches(h) ? 'disc' : 'lane'; if (flat < 26) { this._go('strike', 'Idle'); this.mark = v3(p.x, 0, p.z); return [c.turn, 0]; } }
      if (now > 0.42 && now < 0.60 && flat < c.swipe.from && Math.abs(high) < 1.8 && Math.abs(off) < 0.8 && this.beatAt !== Math.floor(this.world.uniforms.time.value / TOWER.hour)) { this.beatAt = Math.floor(this.world.uniforms.time.value / TOWER.hour); this._go('swipe', 'Swipe'); return [c.turn, 0]; }
      const go = this.tock < 0.24 ? 1 : 0, gap = flat - c.near; return [this.tock < 0.24 ? c.turn * 2 : 0, go * clamp(gap * 2, -1.2, c.walk)];      // half a second at a time, like the hand of a clock
    }
    if (s === 'swipe') { const k = this.st / DURATION.Swipe; this.swat = smoothstep(k, 0, 0.4) - 2.2 * smoothstep(k, 0.42, 0.56) + 1.2 * smoothstep(k, 0.65, 1); if (!this.done && k > 0.48) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && Math.abs(high) < 2); } if (k >= 1) { this.swat = 0; this._stalk(0); } return [k < 0.35 ? 5 : 0, 0]; }
    if (s === 'strike') {
      this.up = damp(this.up, this.done ? -0.9 : 1, this.done ? 26 : 7, dt); this.flare = Math.max(this.flare, this.done ? 0 : 1 - left / LIFT); const f = this._v[0].set(p.x + Math.sin(this.heading) * 1.05 * c.scale, this.floor + 0.1, p.z + Math.cos(this.heading) * 1.05 * c.scale);
      if (!this.done && (now < 0.5 || left < 0.03)) {
        this.done = true; this.struckAt = f.clone(); if (this.how === 'disc') this._throw(hero, h); else {
          fx.kick = Math.max(fx.kick, 0.35 * c.scale); this._dust(fx, 20, f); for (let i = 0; i < 30 * c.scale; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 4; fx.sparks.add(f.x, f.y + 0.1, f.z, Math.cos(a) * v, 1 + Math.random() * 4, Math.sin(a) * v, 0.4 + Math.random() * 0.4, 0.05, this.K.hot, this.K.cool, { rise: -8 }); }
          if (this.how === 'slam') this._strike(hero, fx, c.slam.damage, () => Math.hypot(h.x - f.x, h.z - f.z) < c.slam.radius && high < 1 && high > -1, f); else this._crackle(f);
        }
      }
      if (this.done && this.st > LIFT + 0.6) { this.up = 0; this._stalk(0); } return [this.done || left < 0.3 ? 0 : 6, 0];
    }
    if (s === 'hit') { this.up = damp(this.up, 0, 8, dt); if (this.st > DURATION.Hit) this._stalk(0); return [0, 0]; }
    if (s === 'land') { this._stalk(0); return [0, 0]; }
    if (s === 'dead') { this.flare = 1; this.rattle = 1; this.up = damp(this.up, 0.3, 6, dt); if (this.st > c.end) { this._shatter(fx); this._go('gone', null); } return [0, 0]; }
    if (s === 'gone' || s === 'taunt') return [0, 0];
    return super._act(dt, o);
  }
  /** Whether a crack along the floor could get to it. */
  _reaches(h) { const [x0, x1, z0, z1] = this.pen; return h.x > x0 - 1 && h.x < x1 + 1 && h.z > z0 - 1 && h.z < z1 + 1; }

  _throw(hero, h) { const c = this.c.disc, m = this.disc, to = this._v[1].copy(h), from = this.at('halo', this._v[2]); to.y += 1; const d = from.distanceTo(to), T = Math.min(1.1, d / c.speed); to.x += Math.sin(hero.heading) * hero.speed * T * 0.55; to.z += Math.cos(hero.heading) * hero.speed * T * 0.55; if (hero.vy) to.y += clamp(hero.vy * T * 0.4, -2, 2); to.sub(from).normalize(); m.position.copy(from); this.thrown = { v: to.clone().multiplyScalar(c.speed), t: 0, hit: false, back: false, far: Math.min(1.5, (d + 4) / c.speed) }; m.visible = true; }
  _crackle(f) { const c = this.c.lane, u = this.strip.material.uniforms; this.lane = { x: f.x, z: f.z, sin: Math.sin(this.heading), cos: Math.cos(this.heading), r: 0, hit: false, far: Math.min(c.far, this._edge(f, c.far)) }; this.strip.position.set(f.x, this.floor + 0.06, f.z); this.strip.rotation.y = this.heading; this.strip.scale.set(c.wide, 1, this.lane.far); u.far.value = this.lane.far; this.strip.visible = true; }
  /** How far ahead its floor goes. */
  _edge(f, far) { const [x0, x1, z0, z1] = this.pen, s = Math.sin(this.heading), k = Math.cos(this.heading); return Math.max(1, Math.min(far, s > 0.01 ? (x1 + 0.8 - f.x) / s : s < -0.01 ? (x0 - 0.8 - f.x) / s : far, k > 0.01 ? (z1 + 0.8 - f.z) / k : k < -0.01 ? (z0 - 0.8 - f.z) / k : far)); }

  update(dt, hero, fx, solids, camera) {
    super.update(dt, hero, fx, solids, camera); const h = hero.position, c = this.c, m = this.disc;
    const q = this.thrown; if (q) {
      q.t += dt; m.rotation.y = Math.atan2(q.v.x, q.v.z); m.rotation.x = Math.PI / 2 - 0.2; m.rotation.z -= 16 * dt; const home = this.at('halo', this._v[4]), v = this._v[3];
      if (q.back) { q.v.copy(home).sub(m.position); const d = q.v.length(); if (d < 0.7 || this.state === 'gone') { this.thrown = false; m.visible = false; } else q.v.multiplyScalar(c.disc.speed * 1.15 / d); } else if (q.t > q.far || solids.hits(m.position)) q.back = true;
      m.position.addScaledVector(q.v, dt); if (Math.random() < 0.8) fx.sparks.add(m.position.x, m.position.y, m.position.z, 0, 0, 0, 0.35, 0.10, this.K.hot, this.K.cool, { grow: 0.5 }); v.copy(h).setY(h.y + 1); if (!q.hit && v.distanceTo(m.position) < c.disc.reach) q.hit = this._strike(hero, fx, c.disc.damage, () => true, m.position);
    }
    const l = this.lane; if (l) {
      const was = l.r; l.r += c.lane.speed * dt; const u = this.strip.material.uniforms; u.front.value = l.r; u.k.value = 1 - smoothstep(l.r, l.far, l.far + 7); if (l.r > l.far + 7) { this.lane = null; this.strip.visible = false; }
      if (l.r < l.far) { const x = l.x + l.sin * l.r, z = l.z + l.cos * l.r; for (let i = 0; i < 3; i++) fx.sparks.add(x + (Math.random() - 0.5) * c.lane.wide, this.floor + 0.1, z + (Math.random() - 0.5) * c.lane.wide, (Math.random() - 0.5) * 2, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, 0.4, 0.09, this.K.hot, this.K.cool, { rise: -6 }); }
      const a = h.x - l.x, b = h.z - l.z, along = a * l.sin + b * l.cos, side = Math.abs(a * l.cos - b * l.sin); if (!l.hit && along > was - 0.4 && along < l.r + 0.3 && l.r < l.far && side < c.lane.wide + 0.3 && Math.abs(h.y - this.floor) < 0.6) l.hit = this._strike(hero, fx, c.lane.damage, () => true, this._v[3].set(x0(l, was), this.floor, z0(l, was)));
    }
    const warn = this.state === 'strike' && this.how === 'slam' && !this.done; this.ring.visible = warn; if (warn) { this.ring.position.set(this.position.x + Math.sin(this.heading) * 1.05 * c.scale, this.floor + 0.05, this.position.z + Math.cos(this.heading) * 1.05 * c.scale); this.ring.scale.setScalar(c.slam.radius); this.ring.material.uniforms.k.value = clamp(this.st / LIFT, 0, 1); }
  }

  _move(dt, o) {
    super._move(dt, o); const p = this.position; if (this.state !== 'dead' && this.state !== 'gone') { p.x = clamp(p.x, this.pen[0], this.pen[1]); p.z = clamp(p.z, this.pen[2], this.pen[3]); } p.y = this.floor;
  }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone' || (this.state === 'statue' && this.st > 0.5 && this.t > 1)) return; const B = this.bones, s = this.state, awake = this.awake && s !== 'wake', now = hour(this.world), up = clamp(this.up, -1, 1), tick = Math.exp(-(this.tock ?? 0) * 9) * Math.sin((this.tock ?? 0) * 60) * (awake ? 1 : 0); this.flare = Math.max(0, this.flare - 2 * dt); this.clock.Walk += dt * 0;
    B.chest.position.set(0, 0, 0); B.chest.rotation.set(0.05 * Math.min(1, this.speed / 3), 0, 0.02 * tick); const w = this.swat; B.torso.rotation.set(up > 0 ? -0.16 * up : -0.42 * up, 0.75 * w + 0.03 * tick, s === 'hit' ? 0.25 * Math.sin(this.st * 9) : 0); B.head.rotation.set(up > 0 ? 0.12 * up : 0.1 * up, -0.5 * w, s === 'statue' ? 0.12 : 0.05 * tick);
    // the hammer lies across it until the hour comes; the left hand blesses
    const raise = Math.max(0, up), fall = Math.max(0, -up); B.armR.rotation.set(lerp(lerp(-0.55, -2.75, raise), -0.95, fall), 0, lerp(-0.22, -0.12, raise + fall)); B.foreR.rotation.set(lerp(lerp(-0.95, -0.5, raise), -0.15, fall), 0, 0.35 * (1 - raise) * (1 - fall));
    B.armL.rotation.set(lerp(-0.5, this.how === 'disc' && raise ? -2.2 : -0.9, raise) - 1.0 * Math.abs(w), 0, 0.28 + 0.9 * Math.max(0, w) - 0.9 * Math.max(0, -w)); B.foreL.rotation.set(-1.75 + 0.9 * raise + 1.3 * Math.abs(w), 0, 0);
    B.heart.rotation.z -= dt * (awake ? 1.2 + 6 * this.flare : 0); B.key.rotation.z += dt * (awake ? 0.8 : 0); B.halo.rotation.z = 0; B.halo.scale.setScalar(this.thrown ? 0.001 : 1 + 0.12 * this.flare); if (s !== 'statue') { B.hand.rotation.z = -now * 6.28319; B.hand2.rotation.z = -now * 0.5236; }
    this.root.updateMatrixWorld(true); this.at('torso', this.target.pos); this.target.pos.y += 0.25 * this.c.scale; const life = this.lit * (0.75 + 0.1 * Math.sin(this.t * 6) + 1.1 * this.flare); this.glow.emissiveIntensity = Math.max(0.06, s === 'dead' ? 1.2 : life); this.u.fire.value = life;
  }
}
const x0 = (l, r) => l.x + l.sin * r, z0 = (l, r) => l.z + l.cos * r;
function joined(parts) { const all = parts.map(([geo, c]) => { const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }); let n = 0; for (const g of all) n += g.attributes.position.count; const out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = new Float32Array(n * 3); let i = 0; for (const g of all) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return out; }

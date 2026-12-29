import * as THREE from 'three';
import { Brass, forge, rig, lathe, wedge, along } from './brass.js';
import { sweep, v3 } from './masonry.js';
import { bell, hoops, BRONZE, OLD, GREEN, GILT, IRON, EMBER } from './bell.js';

/**
 * Bronze bats. Asleep they are small bells on a cord, with their wings shut round them; when the owl comes near they ring, unfold and drop into flight.
 * They circle and dive like the small gargoyles. The big ones also peal: a cone of sound that takes an owl off the wing.
 */
const SMALL = {
  boss: false, hp: 5, pace: 0.8, scale: 0.9, size: 0.5, wakeRange: 9, near: 1.4, body: 0.55, tall: 0.8, poise: 2, dust: 0.3, end: 0.3, gone: 14, fx: 'fire', tint: [0.68, 0.66, 0.66], dead: '0.80, 0.62, 0.40', edge: 0.35, heat: [0.9, 0.4, 0.1], gait: {}, ledge: 0, dodge: 0.35, hop: 2,
  walk: 0, turn: 5, fly: 6.5, hover: 4.6, height: [1.6, 0.7], swipe: { damage: 0, reach: 0, arc: 0, from: 0 }, spit: null, dive: { damage: 8, reach: 1.0, speed: 13.5 },
};
const LARGE = { ...SMALL, hp: 15, scale: 1.7, size: 0.85, wakeRange: 11, body: 0.95, tall: 1.4, poise: 5, dust: 0.6, dodge: 0.12, fly: 5.4, hover: 6, height: [2.2, 1.0], dive: { damage: 13, reach: 1.5, speed: 13 }, roar: { damage: 6, half: 0.42, speed: 15, far: 14, rest: 5 } };
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const DURATION = { Wake: 1.15, Fly: 1, Dive: 1, Land: 0.5, Hit: 0.4, Taunt: 1.5, Perch: 1, Idle: 1, Walk: 1, Hop: 0.5 };
const R = 0.36, H = 0.66;                                                 // the bell that is its body: from the lip at z = +H/2 back to the crown
const TREE = { chest: [null, 0, 0, 0], head: ['chest', 0, 0, 0.24], mouth_socket: ['head', 0, -0.05, 0.3], armL: ['chest', 0.24, 0.02, -0.04], handL: ['armL', 0.62, 0, 0], armR: ['chest', -0.24, 0.02, -0.04], handR: ['armR', -0.62, 0, 0], tail0: ['chest', 0, 0, -0.36] };

let model = null;
function build() {
  const { put, metal, glass, merged } = forge(Object.keys(TREE)), lay = (g) => g.rotateX(-Math.PI / 2).translate(0, 0, H / 2);      // the bell on its side, mouth ahead
  put(metal, lay(bell(R, H, 18)), BRONZE, 'chest', (x, y, z) => `${Math.floor((Math.atan2(y, x) / 6.2832 + 1) * 6)} ${Math.round(z / 0.4)}`); for (const g of hoops(R, H, [[0.10, 0.02], [0.36, 0.018], [0.78, 0.02]], 18)) put(metal, lay(g), GILT, 'chest', wedge(3)); put(glass, new THREE.CircleGeometry(R * 0.6, 14).translate(0, 0, 0.12), EMBER, 'chest', wedge(5));
  for (const i of [0, 1]) put(metal, new THREE.TorusGeometry(0.075, 0.022, 5, 12).rotateY(i * Math.PI / 2 + Math.PI / 4).rotateX(Math.PI / 2).translate(0, 0, -0.06), OLD, 'tail0'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(metal, new THREE.ConeGeometry(0.02, 0.16, 4).rotateX(-Math.PI / 2 + 0.4).translate(s * (0.05 + i * 0.035), -0.1, -0.08), IRON, 'tail0');      // its feet
  // a snub face with tall ears, on a neck that slides in and out of the mouth of the bell
  put(metal, new THREE.SphereGeometry(0.19, 14, 11).scale(1.05, 0.95, 1.0).translate(0, 0, 0.1), OLD, 'head', wedge(4, 0.2)); put(metal, new THREE.SphereGeometry(0.1, 10, 8).scale(1.1, 0.8, 1).translate(0, -0.06, 0.25), BRONZE, 'head'); put(metal, new THREE.TorusGeometry(0.05, 0.018, 5, 12).scale(1.2, 1, 1).translate(0, -0.025, 0.335), GILT, 'head');
  for (const s of [-1, 1]) {
    const ear = lathe([[0.004, 0], [0.085, 0.10], [0.095, 0.20], [0.055, 0.34], [0, 0.46]], 8).scale(1, 1, 0.45).rotateX(-0.25).rotateZ(-s * 0.42).translate(s * 0.10, 0.10, 0.05); put(metal, ear, BRONZE, 'head', (x, y) => Math.floor(y / 0.2)); put(glass, new THREE.SphereGeometry(0.03, 6, 5).scale(1, 3, 0.5).rotateX(-0.25).rotateZ(-s * 0.42).translate(s * 0.17, 0.27, 0.075), [0.75, 0.22, 0.05], 'head');
    put(glass, new THREE.IcosahedronGeometry(0.052, 1).scale(1.15, 0.8, 0.7).rotateZ(s * 0.35).translate(s * 0.095, 0.045, 0.262), EMBER, 'head'); put(metal, new THREE.ConeGeometry(0.018, 0.09, 5).rotateX(Math.PI).translate(s * 0.045, -0.15, 0.30), [0.8, 0.7, 0.55], 'head');
    // wings: ribs of bronze with a thin beaten sheet between them, scalloped behind
    const arm = s > 0 ? 'armL' : 'armR', hand = s > 0 ? 'handL' : 'handR', sheet = (pts, bone, c) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(s * x, z)))).rotateX(Math.PI / 2).toNonIndexed(); g.computeVertexNormals(); put(metal, g, c, bone, (x) => Math.floor(Math.abs(x) / 0.22)); }, rib = (pts, bone, r) => put(metal, sweep(pts.map(([x, y, z]) => v3(s * x, y, z)), r, v3(0, 1, 0.01), 5), GILT, bone, along(0.4));
    sheet([[0, 0.10], [0.32, 0.17], [0.62, 0.06], [0.60, -0.36], [0.46, -0.27], [0.32, -0.42], [0.16, -0.27], [0, -0.30]], arm, GREEN); rib([[0, 0, 0.08], [0.32, 0.03, 0.17], [0.62, 0, 0.06]], arm, 0.03); rib([[0.62, 0.01, 0.05], [0.47, 0.01, -0.12], [0.32, 0, -0.42]], arm, 0.016);
    sheet([[0, 0.06], [0.30, 0.13], [0.62, 0.02], [0.92, -0.24], [0.66, -0.26], [0.58, -0.46], [0.36, -0.34], [0.20, -0.50], [-0.02, -0.36]], hand, GREEN); rib([[0, 0, 0.06], [0.30, 0.015, 0.13], [0.62, 0, 0.02], [0.92, 0, -0.24]], hand, 0.024); rib([[0, 0.01, 0.05], [0.34, 0.01, -0.12], [0.58, 0, -0.46]], hand, 0.014); rib([[0, 0.01, 0.05], [0.14, 0.01, -0.2], [0.20, 0, -0.50]], hand, 0.014); put(metal, new THREE.ConeGeometry(0.03, 0.16, 5).rotateX(Math.PI / 2).translate(0, 0.02, 0.14), IRON, hand);
  }
  return merged();
}

export class Bat extends Brass {
  kind = 'bat';
  /** at: [x, z] and the height its crown hangs at. cord: metres of it above. wild: it is not asleep, but comes when it is called. */
  constructor(world, { at, y, mid = false, cord = 1, wild = false }) {
    super(rig((model ??= build()), TREE), { ...(mid ? LARGE : SMALL), home: at }, world); Object.assign(this, { high: y, wild }); this.group.name = 'bat'; Object.assign(this.dur, DURATION); this.homeYaw = Math.PI + rand(0.7); this.solid = [at[0], at[1], 0, -1];
    this.cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * this.c.scale, 0.02 * this.c.scale, cord, 5).translate(0, -cord / 2, 0), new THREE.MeshStandardMaterial({ color: 0x5b4629, roughness: 1 })); this.cord.position.set(at[0], y + cord, at[1]); this.long = cord; this.group.add(this.cord); this.cord.visible = !wild; this.made = true; this.reset();
  }
  _plinth() {}

  reset() {
    if (!this.made) return; super.reset(); this.position.y = this.high - 0.45 * this.c.scale; this.u.stone.value = 0; this.open = this.flare = 0; this.wait = 0; this.swing = 0.4 + Math.random() * 0.6; this.hoarse = 2 + Math.random() * 3; this.cries = []; this.beat = Math.random(); this.tumble = 0; this.lit = 0.25; this.target.pos.copy(this.position);
    if (this.wild) { this.root.visible = false; this.target.dead = 1e9; this._go('gone', null); }
  }
  /** One that was waiting outside comes in, from wherever it is put. */
  call(x, y, z) { this.reset(); this.position.set(x, y, z); this.root.visible = true; this.target.dead = 0; this.open = 1; this.lit = 1; this._launch(); this.vel.set(0, 0, 0); }
  seal(on) { if (this.wild) return; super.seal(on); }

  _stalk() { if (this.target.dead > 0) return; this._launch(); this.vel.y = 3.5; }      // it is never on foot for long
  _launch() { this.side = Math.random() < 0.5 ? -1 : 1; this.think = (0.9 + Math.random()) * this.haste; this.charge = 0; this._go('fly', 'Fly'); }
  _hop() {}

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, g = this.world.solids.ground(p.x, p.z, p.y);
    if (s === 'statue') {
      const d = Math.hypot(flat, h.y + 1 - p.y); if (alive && !this.sealed && d < c.wakeRange) { this.wait = 0; this._go('wake', 'Wake'); }
      else if (alive && !this.sealed && d < c.wakeRange * 1.8 && (this.stir -= dt) < 0) { this.stir = 1.5 + Math.random() * 3; this.swing = 1.6; this.chimed = true; }
      this.swing = damp(this.swing, 0.4, 0.5, dt); return [0, 0];
    }
    if (s === 'wake') {
      const t = this.st - this.wait; if (t < 0) return [0, 0]; this.swing = 2.4; this.lit = smoothstep(t, 0, 0.5); this.open = smoothstep(t, 0.45, 0.95); if (!this.done && t > 0.8) { this.done = true; this.free = true; this.vel.set(0, -2.5, 0); this.swing = 1.4; } if (this.done) this.vel.y += 5 * dt; if (t > DURATION.Wake) this._launch(); return [this.open > 0.5 ? 6 : 0, 0];
    }
    if (s === 'fly' && c.roar && alive && !this.done && (this.hoarse -= dt) < 0 && h.y > g + 1.2 && Math.hypot(flat, h.y - p.y) < c.roar.far * 0.75 && (this.may?.() ?? true)) { this._go('roar', 'Fly'); return [6, 0]; }
    if (s === 'roar') {                                                   // rings itself, then the sound goes out
      const v = this.vel, at = this.at('mouth_socket', this._v[0]); v.multiplyScalar(Math.exp(-3 * dt)); this.flare = Math.max(this.flare, 0.6);
      if (!this.done && this.st > 0.85) { this.done = true; const d = this._v[1].copy(h); d.y += 1.1; d.sub(at).normalize(); this.cries.push({ p: at.clone(), dir: d.clone(), r: 0.4, hit: false }); fx.cries.add(at, d, c.roar.half, c.roar.speed, c.roar.far, [1.0, 0.72, 0.36]); fx.kick = Math.max(fx.kick, 0.35); this.hoarse = c.roar.rest * (1 + 0.7 * Math.random()); this.vel.addScaledVector(d, -3); }
      if (this.st > 1.4) this._launch(); return [7, 0];
    }
    if ((s === 'dive' || s === 'fall') && p.y <= g + 0.12 && this.vel.y < 0) { p.y = g; this._dust(fx, 14); this.vel.set(0, 0, 0); this._go('land', 'Land'); return [0, 0]; }
    if (s === 'dive' && this.done && this.st > 0.2) { this.vel.y = Math.max(this.vel.y, 2); if (this.st > 0.45) this._launch(); return [0, 0]; }      // past the owl and up again
    if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > DURATION.Land && !(this.stunned > 0)) this._stalk(); return [0, 0]; }
    if (s === 'hit') { if (this.st > DURATION.Hit) this._stalk(); return [0, 0]; }
    if (s === 'dead') { if (this.st > c.end) { this._shatter(fx); this._go('gone', null); } return [0, 0]; }
    return super._act(dt, o);
  }
  get aloftNow() { return ['fly', 'aim', 'dive', 'fall', 'roar'].includes(this.state) || (this.state === 'wake' && this.done); }

  _move(dt, o) {
    if (this.state === 'statue' || (this.state === 'wake' && !this.done)) {
      const [x, z] = this.c.home, L = this.long + 0.45 * this.c.scale, a = 0.05 * this.swing * Math.sin(this.t * 2.2), b = 0.04 * this.swing * Math.sin(this.t * 1.9 + 1); this.position.set(x + Math.sin(a) * L, this.high + this.long - Math.cos(a) * L, z + Math.sin(b) * L); this.heading = this.homeYaw; this.root.rotation.set(0, this.heading, 0, 'YXZ'); this.sway = [a, b]; this.cord.rotation.set(-b, 0, a); this.lastYaw = this.heading; return;
    }
    super._move(dt, o); if (this.cord.visible) { this.swing *= Math.exp(-0.8 * dt); this.cord.rotation.set(0.2 * this.swing * Math.sin(this.t * 3), 0, 0.2 * this.swing * Math.sin(this.t * 3.4)); }
  }

  update(dt, hero, fx, solids, camera) { if (this.wild && this.state === 'gone' && !this.broken) return; super.update(dt, hero, fx, solids, camera); if (this.cries.length) this._carry(dt, hero, fx, solids); }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, s = this.state, o = this.open, dead = s === 'dead', down = s === 'land' || s === 'hit' || s === 'fall';
    const fast = s === 'dive' || s === 'aim' ? 0.4 : s === 'roar' ? 0 : 1; this.beat += dt * (2.6 + 0.15 * Math.max(0, this.vel.y)) * (0.4 + 0.6 * fast) * (this.c.roar ? 0.7 : 1); if (o > 0.5 && !down) this.clock.Fly += dt * 1.3; this.flare = Math.max(0, this.flare - 1.5 * dt); this.fold = damp(this.fold ?? 0, s === 'dive' ? 1 : down || dead ? 0.55 : 0, 9, dt); this.tumble = down && s === 'fall' ? this.tumble + 9 * dt : damp(this.tumble % 6.2832, 0, 8, dt);
    const flap = Math.sin(this.beat * 6.2832), lag = Math.sin(this.beat * 6.2832 - 0.9), ring = s === 'roar' ? Math.sin(this.st * 26) * (this.done ? Math.exp(-3 * (this.st - 0.85)) : this.st) * 0.5 : s === 'wake' ? 0.25 * Math.sin(this.t * 34) * (1 - o) : 0;
    // hanging, its mouth points at the floor; in the air it lies level, or stands up a little to flap
    B.chest.rotation.set(lerp(Math.PI / 2, s === 'dive' ? 0 : s === 'roar' ? 0.1 : -0.38, o) + this.tumble + (dead ? 0.6 : 0), 0, ring + (dead ? this.st * 3 : 0)); B.chest.position.set(0, (0.12 * flap * -0.5) * o * fast + lerp(0, 0.4, o * (down && s !== 'fall' ? 0.4 : 1)), 0);
    B.head.position.z = lerp(-0.2, 0.30, o); B.head.scale.setScalar(lerp(0.4, 1.2, smoothstep(o, 0, 0.6))); B.head.rotation.set(lerp(0, s === 'dive' ? 0 : 0.34, o) - (s === 'roar' ? 0.35 : 0), 0, -ring * 0.6);
    for (const [k, a, b] of [[1, 'armL', 'handL'], [-1, 'armR', 'handR']]) {      // shut, they lie round the bell like the leaves of a bud
      const up = 0.62 * flap + 0.12, tip = 0.55 * lag; B[a].rotation.set(0, k * lerp(1.15, 0.75 * this.fold, o), k * lerp(-1.35, lerp(up, 0.45, this.fold), o)); B[b].rotation.set(0, k * lerp(1.25, 1.1 * this.fold, o), k * lerp(-1.5, lerp(tip, 0.1, this.fold), o)); const w = lerp(0.62, 1.12, o); B[a].scale.setScalar(w);
    }
    B.tail0.rotation.set(0.3 * o, 0, 0); this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); }
    this.at('chest', this.target.pos); const wind = s === 'aim' ? 1 : 0; this.flare = Math.max(this.flare, wind); const life = this.lit * (1 + 0.15 * Math.sin(this.t * 9) + 0.9 * this.flare); this.glow.emissiveIntensity = dead ? 1 : life; this.u.fire.value = life * o;
  }
}

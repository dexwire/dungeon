import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Hero, TUNE } from '../hero.js';
import { Effects, KINDS, FIRE, BLUE, PURPLE } from '../effects.js';
import { NOISE, SHARDS } from '../observatory/kit.js';
import { ringMaterial } from '../observatory/beasts.js';
import { GLASS } from './rooms.js';
import { PLAIN } from './glass.js';

/**
 * The Mirror Owl. He is the owl: the same body, the same `Hero` with the same clips, waits and stamina, only that his shots never run out and the buttons are pressed from here instead of on a controller.
 * What he throws goes through a second `Effects` with colours of its own, whose one target is the player. He walks in and out of the glass, and twice he breaks into four, of whom only one is real.
 */
export const MIRROR = {
  hp: 185, size: 1.12, hurt: [5, 3.0], most: 30,                         // what a blow costs the player: this much, and this much more for each point the same blow would take off an enemy
  split: [0.66, 0.33], round: 9.5, patience: 15,                          // when he breaks into four, how far from the player they stand, and how long before he gives it up
  daze: 3.6, weak: 1.5,                                                  // found among his copies: how long he is on his knees, and how much harder everything hits meanwhile
  dodge: 0.45, home: 0.5,                                                // how often he sees a shot coming, and how long his own go after the player
  near: 6.5, freeze: 0.42,                                               // how close he likes to be; called lightning stops following this long before it strikes
};
const DYING = 2.2, Z = GLASS.z, NORTH = GLASS.north, TAU = Math.PI * 2, SETS = 3;
const { clamp, lerp, smoothstep } = THREE.MathUtils, v3 = (x, y, z) => new THREE.Vector3(x, y, z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------------------------------------------------------------- his colours: a white flame and red lightning
const pale = [1.05, 1.10, 1.50], red = [1.65, 0.10, 0.22], rose = [1.55, 0.20, 0.85];
const DARK = {
  fire: { color: pale, light: 0xcfd6ff, hot: [1.25, 1.28, 1.60], cool: [0.14, 0.08, 0.42] }, bolt: { color: red, light: 0xff3a50, hot: [1.80, 0.28, 0.34], cool: [0.42, 0.01, 0.06] }, both: { color: rose, light: 0xff4ab4, hot: [1.70, 0.42, 1.05], cool: [0.36, 0.01, 0.28] },
};
DARK.glass = DARK.fire; DARK.star = DARK.bolt; DARK.sun = DARK.both; const FALSE = { fire: 'glass', bolt: 'star', both: 'sun' };      // the same to look at, but these hurt nobody: what his copies throw
const BASE = [[FIRE, pale], [BLUE, red], [PURPLE, rose]];
/** Runs `f` while everything that glows has his colours instead of the owl's. */
function darkly(f) {
  const undo = []; for (const [a, b] of BASE) { undo.push([a, [...a]]); a.splice(0, 3, ...b); } const kinds = Object.entries(DARK).map(([k, c]) => { const K = KINDS[k], was = { color: K.color, light: K.light, hot: K.hot, cool: K.cool }; Object.assign(K, c); return [K, was]; });
  try { return f(); } finally { for (const [K, was] of kinds) Object.assign(K, was); for (const [a, b] of undo) a.splice(0, 3, ...b); }
}

/** Black glass where the owl has cloth and feathers. It cracks as he is hurt, and light comes out of it. */
function obsidian(m, u) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nrest=(bindMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 rest; uniform float broken, glow, clock; ${NOISE} ${SHARDS}`).replace('#include <opaque_fragment>', `{
      float grey=dot(outgoingLight,vec3(.30,.55,.15)), rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.4); outgoingLight=grey*vec3(.42,.44,.62)+rim*mix(vec3(.95,1.05,1.75),vec3(1.6,.20,.34),smoothstep(-.6,.7,normal.x))*(.16+.9*grey+.10);
      vec2 q=rest.xy*7.+rest.z*vec2(3.1,-4.3); float where=n2(rest.xy*2.3+rest.z*3.+4.)*.7+n2(q*.6)*.3, on=smoothstep(1.-broken*.95,1.12-broken*.95,where+.12), e=shards(q).x, line=1.-smoothstep(.0,.045+.05*broken,e);
      outgoingLight+=line*on*mix(vec3(2.0,.16,.30),vec3(2.2,2.1,2.5),glow)*(.75+.25*sin(clock*5.+rest.y*9.))+glow*glow*vec3(.8,.8,1.1)*(.2+line*2.);
    }
    #include <opaque_fragment>`);
  };
}

/** The same mesh with far fewer triangles: corners that lie close together become one. For the copies, who are only seen from some way off. */
function coarser(mesh, cell = 0.016) {
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, at = v3(0, 0, 0), seen = new Map(), to = new Uint32Array(p.count), out = [], i = g.index;
  for (let j = 0; j < p.count; j++) { at.fromBufferAttribute(p, j).applyMatrix4(mesh.bindMatrix).divideScalar(cell); const k = `${Math.round(at.x)},${Math.round(at.y)},${Math.round(at.z)},${Math.round(n.getX(j))}${Math.round(n.getY(j))}${Math.round(n.getZ(j))}${uv ? `,${Math.floor(uv.getX(j) * 24)},${Math.floor(uv.getY(j) * 24)}` : ''}`; const f = seen.get(k); if (f === undefined) seen.set(k, to[j] = j); else to[j] = f; }
  for (let j = 0; j < i.count; j += 3) { const a = to[i.getX(j)], b = to[i.getX(j + 1)], c = to[i.getX(j + 2)]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) q.setAttribute(k, a); q.setIndex(out); return q;
}

/** Pieces of black glass that fly and fall. */
class Splinters {
  constructor(group, n = 260) { this.n = n; this.i = 0; this.list = Array.from({ length: n }, () => ({ left: 0, p: v3(0, -9, 0), v: v3(0, 0, 0), e: new THREE.Euler(), w: v3(0, 0, 0), s: 1 })); const m = this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1).scale(0.6, 1, 0.14), new THREE.MeshStandardMaterial({ color: 0x39405c, metalness: 1, roughness: 0.1, envMapIntensity: 2.4 }), n); m.frustumCulled = false; m.visible = false; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = v3(1, 1, 1); group.add(m); }
  burst(at, count, power = 5, spread = 0.5) { for (let i = 0; i < count; i++) { const o = this.list[this.i = (this.i + 1) % this.n]; o.p.set(at.x + rand(0.35), at.y + rand(spread), at.z + rand(0.35)); o.v.set(rand(), rand() * 0.6 + 0.5, rand()).normalize().multiplyScalar(power * (0.4 + Math.random())); o.w.set(rand(9), rand(9), rand(9)); o.s = 0.035 + 0.12 * Math.random() ** 2; o.left = 1.6 + Math.random() * 1.4; } }
  update(dt) { let any = false; for (const [i, o] of this.list.entries()) { if (o.left > 0) { any = true; o.left -= dt; o.v.y -= 11 * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.04) { o.p.y = 0.04; o.v.multiplyScalar(0.45); o.v.y *= -0.7; o.w.multiplyScalar(0.6); } o.e.x += o.w.x * dt; o.e.y += o.w.y * dt; o.e.z += o.w.z * dt; } this.m.compose(o.p, this.q.setFromEuler(o.e), this.s.setScalar(o.left > 0 ? o.s * Math.min(1, o.left * 2) : 0)); this.mesh.setMatrixAt(i, this.m); } this.mesh.visible = any; if (any) this.mesh.instanceMatrix.needsUpdate = true; }
}

/** One of the three who are not there. He has no will of his own: he stands as the true one stands, turned round the player by his share of the circle. No light falls from him, no glass shows him, and now and then he skips like a bad picture. */
class Copy {
  kind = 'copy'; shots = []; awake = false; state = 'gone'; st = 9; entering = false; c = { scale: 1 };
  constructor(owner, i, meshes) {
    this.owner = owner; this.turn = (i + 1) / (SETS + 1) * TAU; this.root = clone(owner.h.root); this.bones = {}; this.root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; o.geometry = meshes.get(o.name) ?? o.geometry; } }); this.root.visible = false; this.wink = Math.random() * 2;
    this.target = { foe: true, boss: false, pos: v3(0, -9, 0), size: 0.6, hp: 1, dead: 1e9, awake: false, onHurt: (d, kind) => { if (kind !== 'burn' && this.on) owner.fooled(this); }, onStun: () => false };
  }
  get position() { return this.root.position; }
  at(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }
  show(on) { this.on = this.awake = this.target.awake = on; this.state = on ? 'fight' : 'gone'; this.st = 0; this.target.dead = 1e9; this.root.visible = on; }
  update(dt, h, player) {
    this.st += dt; if (!this.on) return; const p = h.position, m = this.owner.middle, x = p.x - m.x, z = p.z - m.z, c = Math.cos(this.turn), s = Math.sin(this.turn), q = this.root.position; q.set(m.x + x * c + z * s, p.y, m.z + z * c - x * s);
    const yaw = (o) => Math.atan2(player.x - o.x, player.z - o.z); this.heading = wrap(yaw(q) + h.heading - yaw(p)); this.root.rotation.set(h.root.rotation.x, this.heading, h.root.rotation.z, 'YXZ'); mimic(this.bones, h.bones);
    this.wink -= dt; if (this.wink < -0.07) this.wink = 0.7 + 1.6 * Math.random(); this.root.visible = this.wink > 0; this.root.updateMatrixWorld(true); this.at('chest', this.target.pos);
  }
}
const mimic = (to, from) => { for (const k in to) { const a = to[k], b = from[k]; if (b) { a.quaternion.copy(b.quaternion); a.position.copy(b.position); a.scale.copy(b.scale); } } };
const NOWHERE = { ground: () => 0, carry: () => 0, resolve: () => false };

export class MirrorOwl {
  kind = 'mirrorowl'; shots = []; roared = false; landed = false; homeYaw = Math.PI; c = { scale: 1, hp: MIRROR.hp, end: DYING };
  constructor(world, hero) {
    this.world = world; this.hero = hero; const g = this.group = new THREE.Group(); g.name = 'mirror-owl'; this.look = { broken: { value: 0 }, glow: { value: 0 }, clock: { value: 0 } };
    const root = clone(hero.root), own = new Map(); root.traverse((o) => { if (o.isMesh) { if (!own.has(o.material)) own.set(o.material, o.material.clone()); o.material = own.get(o.material); } }); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
    const h = this.h = new Hero({ scene: root, animations: hero.clips }); root.scale.setScalar(MIRROR.size); g.add(root);
    for (const m of own.values()) { if (m.normalMap) { obsidian(m, this.look); m.roughness = Math.min(m.roughness, 0.5); m.envMapIntensity = 1.5; if (m.name !== 'Feathers') m.color.setRGB(0.55, 0.58, 0.75); } if (m.name === 'Eyes') { m.emissiveMap = null; m.emissive.setRGB(1.6, 0.06, 0.12); m.color.setRGB(0.02, 0, 0.01); } if (/^Gem/.test(m.name)) { m.emissive.setRGB(0.85, 0.9, 1.4); m.color.setRGB(0.3, 0.3, 0.5); } }
    const meshes = new Map(); root.traverse((o) => { if (o.isSkinnedMesh) meshes.set(o.name, coarser(o, PLAIN ? 0.024 : 0.016)); }); this.copies = Array.from({ length: SETS }, (_, i) => { const c = new Copy(this, i, meshes); g.add(c.root); return c; });
    // a second set of everything that flies, burns and strikes. Its own lights stay out of the scene: they are handed to the game's, so that their number never changes
    const fx = this.dark = new Effects({ add: (...list) => { for (const o of list) if (!o.isLight) g.add(o); } }, null, PLAIN ? 0.4 : 0.8); fx.ails.burn = () => {}; fx.ails.stun = () => false; fx.hideReticle = true;
    for (const m of fx.waveMeshes) m.material.fragmentShader = m.material.fragmentShader.replace('vec3(.75,.06,.01)', 'vec3(.12,.08,.46)').replace('vec3(1.9,.72,.12)', 'vec3(1.30,1.34,1.75)');
    this.prey = { pos: v3(0, 0, 0), size: 0.42, hp: 1e9, dead: 0, awake: true, boss: true, onHurt: (d, kind) => this._strike(d, kind), onStun: () => false }; fx.targets.push(this.prey);
    this.rings = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMaterial([1.7, 0.16, 0.30])); m.visible = false; m.renderOrder = 3; g.add(m); return m; }); this.splinters = new Splinters(g);
    this.target = { foe: true, boss: true, pos: v3(0, 1, Z), size: 0.62, hp: MIRROR.hp, dead: 1e9, awake: false, onHurt: (d, kind) => this._hurt(d, kind), onStun: (s) => this._stunned(s) };
    this.dir = v3(0, 0, 0); this.aim = v3(0, 0, 0); this.mark = v3(0, 0, 0); this.middle = v3(0, 0, Z); this._v = Array.from({ length: 6 }, () => v3(0, 0, 0)); this.keys = {}; this.t = 0; this.was = {}; this.heard = new WeakSet(); this.reset();
  }
  get room() { return this.world.levels.glass; }
  get position() { return this.h.position; }
  get awake() { return this.risen && !['statue', 'enter', 'dead', 'gone'].includes(this.state); }
  get entering() { return this.state === 'enter'; }
  get beaten() { return this.risen && this.state === 'gone' && this.st > 1.8; }
  get bodies() { return this.members ??= [this, ...this.copies]; }
  get speed() { return 0; }
  get rage() { return 1 - this.target.hp / MIRROR.hp; }

  _go(s) { this.state = s; this.st = 0; }
  _vis(on) { this.h.root.visible = on; this.target.dead = on ? 0 : 1e9; }
  /** Out of the great mirror again, or for the first time. */
  _place(x, z, heading) { const h = this.h; h.halt(); h.revive([x, z]); h.heading = h.base = heading; }

  rise() { if (this.risen) return; this.risen = true; this.shown = 0; this.beat = 0; this._place(clamp(this.hero.position.x, -2, 2), Math.max(this.hero.position.z, NORTH - 11), 0); this._go('enter'); }
  skip() { if (this.state === 'enter') this._begin(); }
  _begin() { this.beat = 9; if (this.h.position.z > NORTH - 2 || this.h.position.y > 0.1 || !this.h.root.visible) this._place(0, NORTH - 5, Math.PI); this.h.halt(); this._vis(true); this.target.hp = MIRROR.hp; this.target.awake = true; this.think = 0.9; this._go('fight'); }
  reset() { this.risen = false; this.plan = null; this.last = ''; this.done = 0; this.think = 1; this.way = 1; this.tired = 0; this.weak = 0; this._still(); this.dark.clear(); this.look.broken.value = this.look.glow.value = 0; this.target.hp = MIRROR.hp; this.target.awake = false; this.h.down = null; this._place(0, NORTH - 5, Math.PI); this._vis(false); this._go('statue'); }
  retry() { if (!this.risen || this.beaten) return; this.reset(); this.room?.mend(); this.risen = true; this.target.awake = true; this._out(this.room?.threshold, 1.4); }
  clear() { this.reset(); this.risen = true; this.target.hp = 0; this._go('gone'); this.st = 9; }
  _still() { for (const r of this.rings) r.visible = false; for (const c of this.copies) c.show(false); this.plan = null; }

  // ---------------------------------------------------------------- blows, both ways
  _strike(d, kind) {
    const o = this.owl, h = this.h; if (kind === 'burn' || !o || o.down) return; const hit = o.hurt(Math.min(MIRROR.most, MIRROR.hurt[0] + MIRROR.hurt[1] * d), h.position); if (!hit) return;
    if (kind === 'fire' && d >= 3) o.afflict('burn', false); if (kind === 'both' && d >= 3) o.plummet();
  }
  _hurt(d, kind) {
    const t = this.target, h = this.h; if (!this.awake || t.dead > 0) return; const tick = kind === 'burn'; if (!tick && h.dash) { this.missed = true; return; }      // a dash takes him through it, as it does the owl
    if (this.state === 'four' && !tick) this._found(); if (this.weak > 0) d *= MIRROR.weak; t.hp = Math.max(0, t.hp - d);
    if (!tick) { h.hurtT = Math.min(h.hurtT, d >= 2.5 ? 0 : 0.26); if (d >= 4 && h.burst && !h.burst.fired) { h.burst = null; this.plan = null; this.think = 0.7; } if (h.swoop && !h.swoop.let && d >= 4) { h.swoop = null; this.plan = null; } this.splinters.burst(t.pos, Math.min(24, 3 + 3 * d), 2.5 + d * 0.4); }      // a hard blow makes him lose what he was charging
    if (t.hp <= 0) this._fall();
  }
  _stunned(s) { if (!['fight', 'four'].includes(this.state)) return false; if (this.state === 'four') this._found(); else this._daze(s + 0.8, 1); return true; }
  _daze(time, weak) { const h = this.h; this._still(); h.halt(); if (!h.grounded) h.noFly = true; h.down = { t: 0 }; this.tired = time; this.weak = weak > 1 ? time : 0; this._go('daze'); }
  _fall() { const h = this.h; this._still(); this.dark.shots.length = 0; for (const b of this.dark.balls) b.visible = false; h.halt(); h.noFly = true; h.down = { t: 0 }; this.target.awake = false; this.target.dead = 1e-3; this.beat = 0; this._go('dead'); }

  /** The player hit one who was not there: he bursts, and what is left of him flies at the player. */
  fooled(c) { const at = c.target.pos.clone(); c.show(false); this.splinters.burst(at, 46, 6, 0.8); this._say('glassBreak', at, { gain: 1.1, rate: 1.2, wet: 0.5 }); const to = this.prey.pos.clone().sub(at).normalize(); this.wild = [...(this.wild ?? []), ['fire', at, to]]; }
  /** The player found the true one. */
  _found() { for (const c of this.copies) if (c.on) { this.splinters.burst(c.target.pos, 46, 6, 0.8); this._say('glassBreak', c.target.pos, { gain: 0.8, rate: 0.9 + 0.3 * Math.random(), wet: 0.6, gap: 0 }); c.show(false); } this.roared = true; this._daze(MIRROR.daze, 2); }

  // ---------------------------------------------------------------- what he does next
  _pick() {
    const h = this.h, w = h.wait, o = this.owl, p = h.position, far = Math.hypot(o.position.x - p.x, o.position.z - p.z), high = o.position.y > 2.2, r = this.rage, list = [];
    const add = (name, k, ok = true) => { if (ok && k > 0) list.push([name, name === this.last ? k * 0.25 : k]); };
    add('volley', 3, w.L <= 0.2 && w.R <= 0.2); add('charged', 2, w.L <= 0 && w.R <= 0); add('purple', r > 0.3 ? 1.6 : 0.5, w.L <= 0 && w.R <= 0 && far > 6); add('sweep', high ? 0.4 : 2.4, w.fire <= 0); add('call', high ? 2.4 : 2, w.bolt <= 0); add('blast', 2 * r + (far < 5 ? 1.4 : 0), r > 0.25 && w.both <= 0 && !high && far < 11); add('dive', 2.2, w.launch <= 0 && w.dive <= 0); add('slip', 1.4 + (far > 13 ? 2 : 0), this.quiet > 9); add('chase', high ? 4 : 0);
    let k = Math.random() * list.reduce((a, [, b]) => a + b, 0); const [name] = list.find(([, b]) => (k -= b) <= 0) ?? ['volley']; this.last = name; this.plan = { name, t: 0, i: 0, side: Math.random() < 0.5 ? 'L' : 'R' }; if (Math.random() < 0.5) this.way *= -1;
  }
  /** Moves round the player at a distance. */
  _circle(want, k = 1) { const p = this.h.position, h = this.owl.position, x = h.x - p.x, z = h.z - p.z, l = Math.hypot(x, z) || 1, near = clamp((l - want) / 3, -0.8, 1), d = this.dir.set(x / l * near + z / l * this.way * 0.8, 0, z / l * near - x / l * this.way * 0.8), r = Math.hypot(p.x, p.z - Z); if (r > 15) { const q = (r - 15) * 0.5; d.x -= p.x / r * q; d.z -= (p.z - Z) / r * q; if (d.x * z - d.z * x > 0 !== this.way > 0) this.way *= -1; } if (d.length() > 1) d.normalize(); d.multiplyScalar(k); return l; }
  _toward(k = 1) { const p = this.h.position, h = this.owl.position; this.dir.set(h.x - p.x, 0, h.z - p.z); const l = this.dir.length() || 1; this.dir.multiplyScalar(k / l); return l; }
  /** Presses the buttons of the plan he is following. Returns true once it is over. */
  _follow(P, dt) {
    const h = this.h, K = this.keys, t = P.t += dt, o = this.owl, aloft = !h.grounded, busy = h.aim.L.held || h.aim.R.held || h.aim.L.pending || h.aim.R.pending, r = this.rage; if (t > 9) return true;
    switch (P.name) {
      case 'volley': this._circle(MIRROR.near); P.n ??= 3 + Math.floor(Math.random() * 3 + 2 * r); if (P.i < P.n && t > 0.2 + P.i * 0.34 && h.shoot(P.side)) { P.i++; P.side = P.side === 'L' ? 'R' : 'L'; } return P.i >= P.n && !busy;
      case 'charged': this._circle(MIRROR.near + 2, 0.8); if (!P.i) { if (h.shoot(P.side)) { P.i = 1; P.t = 0; } } else if (t < 1.35) K[P.side] = true; else if (P.i < 2 && t > 1.5) { P.i = 2; h.shoot(P.side === 'L' ? 'R' : 'L'); } else return P.i > 1 && !busy; return false;
      case 'purple': this._circle(MIRROR.near + 4, 0.7); if (!P.i) { if (h.shoot('L') && h.shoot('R')) { P.i = 1; P.t = 0; } else if (t > 1) return true; } else if (t < 1.7) K.L = K.R = true; else return !busy; return false;
      case 'sweep': { const l = P.i ? this._circle(5, 0.5) : this._toward(); if (!P.i) { if (l < 7 || t > 1.6) { if (!h.startBurst('fire')) return true; P.i = 1; P.t = 0; } } else if (t < 0.5 + 0.35 * r && h.burst) K.fire = true; else return !h.burst; return false; }
      case 'call': {
        if (!P.i) { this._circle(8, 0.6); if (!h.startBurst('bolt')) return true; P.i = 1; P.t = 0; this.mark.copy(o.position); } this._circle(8, 0.3); const T = 1.05, live = t < T - MIRROR.freeze + 0.15; if (live) this.mark.copy(o.position); if (h.burst && !h.burst.fired) { this.fixed = this.mark; this._ring(0, this.mark, 4.4 + 2 * h.burst.power, clamp(t / T, 0, 1)); }
        if (t < T) K.bolt = true; else return !h.burst; return false;
      }
      case 'blast': this._toward(t < 0.6 && !P.i ? 1 : 0.6); if (!P.i) { if (this._toward() < 5.5 || t > 1.1) { if (!h.startBurst('both')) return true; P.i = 1; P.t = 0; this.quake = false; } } else { if (h.burst && !h.burst.fired) this._ring(0, h.position, 9.4 + 4 * h.burst.power, clamp(t / 1.35, 0, 1)); if (t < 1.1) K.both = true; else return !h.burst; } return false;
      case 'dive': {
        if (!P.i) { if (!h.startLaunch()) return true; P.i = 1; P.t = 0; return false; } if (P.i === 1) { if (h.launch && !h.launch.let) { this._ring(0, h.position, 3.4 + h.launch.power, clamp(t / 0.55, 0, 1)); if (t < 0.5) K.hold = true; } if (aloft && h.vy < 4 && !h.launch?.let) { P.i = 2; P.t = 0; } else if (aloft && h.vy < 3) { P.i = 2; P.t = 0; } return t > 3; }
        const l = this._toward(); if (P.i === 2) { if (!h.flying) h.jump(); K.jump = h.position.y < 5.5; if ((l < 3 && t > 0.3) || t > 1.8) { if (!h.startSwoop()) return true; P.i = 3; P.t = 0; } return false; }
        if (h.swoop && !h.swoop.hit) { const s = h.swoop, low = Math.max(0, h.position.y - h.floor), a = s.let ? low * 0.32 : 2.2; if (!s.let) { K.hold = t < 0.55 + 0.35 * r; if (l < 2) this.dir.multiplyScalar(0.1); } this._ring(0, this._v[0].set(h.position.x + Math.sin(h.heading) * a, h.floor, h.position.z + Math.cos(h.heading) * a), s.power === 1 ? 7 : 5 + 1.4 * s.power, s.let ? 1 : clamp(t / 0.8, 0.1, 0.95)); } return !h.swoop;
      }
      case 'chase': { const y = o.position.y; this._circle(6); if (h.grounded && !P.i) { h.jump(); P.i = 1; } if (aloft) { if (!h.flying && h.vy < 3) h.jump(); K.jump = h.position.y < y - 0.2; if (t > 0.7 && !busy && h.shoot(P.side)) P.side = P.side === 'L' ? 'R' : 'L'; } if (y < 1.2 || t > 4.5) { if (aloft && h.wait.dive <= 0 && this._toward() < 6) { P.name = 'dive'; P.i = 2; P.t = 1; return false; } return true; } return false; }
      case 'slip': { const s = P.spot ??= this._nearest(), q = this._v[1].copy(s.at).addScaledVector(s.n, 1.2), p = h.position, l = Math.hypot(q.x - p.x, q.z - p.z); this.dir.set(q.x - p.x, 0, q.z - p.z).normalize(); if (t < dt * 2 && h.stamina > 50) h.startDash(this.dir); if (l < 1.3 && !h.dash) { this._in(s); return true; } return t > 3; }
    } return true;
  }
  _ring(i, at, r, k) { const m = this.rings[i]; m.visible = true; m.position.set(at.x, (this.dark.ground(at.x, at.z, at.y) ?? 0) + 0.05, at.z); m.scale.set(r, 1, r); m.material.uniforms.k.value = k; }

  // ---------------------------------------------------------------- through the glass
  _nearest() { const p = this.h.position; return this.room.glass.spots.slice().sort((a, b) => Math.hypot(a.at.x - p.x, a.at.z - p.z) - Math.hypot(b.at.x - p.x, b.at.z - p.z))[0]; }
  _in(s) { const h = this.h; h.halt(); this.spot = s; this.from = h.position.clone(); this._say('glassStir', s.at, { gain: 1.4, rate: 0.8, wet: 0.6 }); this._go('in'); }
  /** After a while he comes out of `spot`, or of one behind the player. */
  _out(spot, wait = 0.55 + 0.5 * Math.random(), then = 'fight') {
    const o = this.hero.position, cam = this.eye ?? v3(0, 0, 1), list = this.room?.glass.spots ?? []; if (!spot && list.length) { const score = (s) => { const x = s.at.x - o.x, z = s.at.z - o.z, l = Math.hypot(x, z); return (x * cam.x + z * cam.z) / l + Math.abs(l - 10) * 0.06 + Math.random() * 0.5 + (s === this.spot ? 2 : 0); }; spot = list.map((s) => [score(s), s]).sort((a, b) => a[0] - b[0])[0][1]; }
    this._vis(false); this.spot = spot; this.wait = wait; this.then = then; this._go('away');
  }
  _emerge(dt) {
    const h = this.h, s = this.spot, k = this.st / 0.55; if (!this.stepped) { this.stepped = true; this._place(s.at.x, s.at.z, Math.atan2(s.n.x, s.n.z)); this._vis(true); if (this.then === 'four') for (const c of this.copies) c.show(true); this._say('glassStir', s.at, { gain: 1.2, rate: 1.2, wet: 0.5 }); }
    const d = lerp(-1.1, 1.9, Math.min(1, k)), y = s.y0 * (1 - smoothstep(k, 0.55, 1)); this.dir.copy(s.n); h.position.set(s.at.x + s.n.x * d, y, s.at.z + s.n.z * d); if (k < 1) return; h.position.y = 0; h.speed = 4; this.stepped = false; if (this.then === 'four') { this._four(); return; } this._go('fight'); this.quiet = 0; this.think = 0.15; if (this.then !== 'calm' && Math.random() < 0.7) { this.plan = { name: Math.random() < 0.6 ? 'sweep' : 'volley', t: 0, i: 0, side: 'L' }; }
  }

  // ---------------------------------------------------------------- four of him
  _part() { this._still(); this.h.halt(); this.h.noFly = true; this.done++; this.roared = true; this.splinters.burst(this.target.pos, 90, 7, 0.9); this._say('glassBreak', this.target.pos, { gain: 1.8, rate: 0.7, wet: 1 }); this.dark.clear(); this.middle.set(0, 0, Z); const wide = this.room.glass.spots.filter((s) => s.a > 2 && Math.abs(s.at.x) > 5 && Math.abs(s.at.z - Z) > 5);      // the four on the slant: what comes out of one of them comes out of all
    this._out(wide[Math.floor(Math.random() * wide.length)], 1.1, 'four'); }
  /** For the first moment nobody can be aimed at, and then everyone at once, in no order: whoever the game turns to is a guess. */
  _four() { this._go('four'); this.target.dead = 1e9; const list = this.fx.targets, mine = this.bodies.map((b) => b.target).filter((t) => list.includes(t)), at = mine.map((t) => list.indexOf(t)); mine.sort(() => Math.random() - 0.5).forEach((t, i) => { list[at[i]] = t; }); this.salvo = 1.6; this.way = Math.random() < 0.5 ? 1 : -1; this.think = 1; }
  _together(dt) {
    const h = this.h, p = h.position, K = this.keys, m = this.middle, o = this.owl.position, seen = this.st > 0.7; if (seen && this.target.dead > 1) { this.target.dead = 0; for (const c of this.copies) if (c.on) c.target.dead = 0; } const off = Math.hypot(o.x, o.z - Z), q = Math.min(1, 7 / (off || 1)); m.x = damp(m.x, o.x * q, 1.6, dt); m.z = damp(m.z, Z + (o.z - Z) * q, 1.6, dt); const x = p.x - m.x, z = p.z - m.z, a = Math.atan2(x, z) + this.way * 0.4, want = this._v[2].set(m.x + Math.sin(a) * MIRROR.round, 0, m.z + Math.cos(a) * MIRROR.round); this.dir.subVectors(want, p).setY(0); const l = this.dir.length(); this.dir.multiplyScalar((l > 4 ? 1 : 0.68) / Math.max(1, l)); 
    // they all lift the same arm at the same moment, and one of the four shots is meant
    this.salvo -= dt; if (this.salvo < 0 && !this.owl.down) { const s = this.side = this.side === 'L' ? 'R' : 'L'; if (h.shoot(s)) { this.pull = Math.random() < 0.45 ? 1.1 : 0; this.salvo = 1.35 + Math.random() * 0.5 + this.pull; } } if (this.pull > 0) { this.pull -= dt; K[this.side] = true; }
    if (this.st > MIRROR.patience || !this.copies.some((c) => c.on)) { for (const c of this.copies) if (c.on) { this.splinters.burst(c.target.pos, 30, 5, 0.8); c.show(false); } this._go('fight'); this.think = 0.3; this.plan = { name: 'dive', t: 0, i: 0, side: 'L' }; }
  }
  /** Fire and lightning in the hands of the copies, and what they throw. */
  _pretend(dt) {
    const fx = this.dark, h = this.h, [a, b] = this._v, tick = Math.floor(this.t * 17);
    for (const [i, c] of this.copies.entries()) {
      if (!c.on || !c.root.visible) continue; for (const s of 'LR') { const palm = c.at(`cast_socket_${s}`, a), A = h.aim[s], kind = s === 'L' ? 'fire' : 'bolt'; if (s === 'L') { fx.frameBalls.push(['fire', palm.clone(), 0.055, 0.42]); for (let j = 0; j < 2; j++) fx.sparks.add(palm.x + rand(0.04), palm.y + rand(0.03), palm.z + rand(0.04), rand(0.25), 0.4 + Math.random() * 0.5, rand(0.25), 0.4, 0.115, KINDS.fire.hot, KINDS.fire.cool, { rise: 2.4, grow: 0.5 }); } else for (const n of ['index3', 'ring3', 'thumb3']) fx.bolts.bolt(palm, c.at(`${n}_R`, b), { color: BLUE, width: 0.0035, jag: 0.3, depth: 4, seed: tick + i * 40 + n.length, power: 0.9, forks: 1 });
        if (A.held || A.pending) fx.charge(kind, palm, 0.3 + 0.7 * A.draw, 0.06 + 0.12 * A.draw); if (A.fire) fx.shoot(FALSE[kind], palm, b.subVectors(this.aim, palm).normalize(), this.prey, A.power); }
    }
  }

  // ---------------------------------------------------------------- the frame
  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; this.owl = hero; this.fx = fx; const D = this.dark, h = this.h, s = this.state, o = hero.position, K = this.keys = {}, R = this.room; this.look.clock.value = this.t; if (!R) return; if (!this.known) { this.known = true; D.bolts = fx.bolts; D.ground = fx.ground; for (const c of this.copies) R.glass.hide.push(c.root); R.glass.points.push(D.sparks.px); R.glass.guise = (pane, set) => { if (pane === R.great && (this.state === 'statue' || (this.state === 'enter' && this.beat < 3))) { set(this.hero.root, false); set(h.root, true); } }; }
    D.sparks.px.value = fx.sparks.px.value; camera.getWorldDirection(this.eye ??= v3(0, 0, 1)); this.dir.set(0, 0, 0); this.fixed = null; for (const r of this.rings) r.visible = false; this.quiet = (this.quiet ?? 0) + dt; this.weak = Math.max(0, this.weak - dt); this.splinters.update(dt); this.missed = false;
    if (s === 'statue') { mimic(h.bones, this.hero.bones); h.root.position.copy(this.hero.position); h.root.rotation.copy(this.hero.root.rotation); h.root.visible = false; return; }      // until he comes he is only the owl's reflection, in the one great glass
    if (s === 'gone') { h.root.visible = false; this._magic(dt, fx, solids, camera, false); if (R) { R.opening = this.st < 60; } return; }
    let ground = solids; const alive = !hero.down;
    if (s === 'enter') { this._enter(dt, fx); ground = NOWHERE; }
    else if (s === 'in') { const k = this.st / 0.45, S = this.spot, d = lerp(0, 1, k), f = this.from; if (!this.dipped && k > 0.4) { this.dipped = true; R.glass.ripple(S.at); } ground = NOWHERE; h.position.set(lerp(f.x, S.at.x - S.n.x * 1.1, d), S.y0 * smoothstep(k, 0, 0.5), lerp(f.z, S.at.z - S.n.z * 1.1, d)); this.dir.copy(S.n).multiplyScalar(-1); if (k >= 1) { this.dipped = false; this._out(); } }
    else if (s === 'away') { ground = NOWHERE; if (!this.stirred && this.wait - this.st < 0.5) { this.stirred = true; if (this.then === 'four') for (const S of R.glass.spots) { if (S.a > 2 && Math.abs(S.at.x) > 5 && Math.abs(S.at.z - Z) > 5) R.glass.ripple(S.at); } else R.glass.ripple(this.spot.at); this._say('glassStir', this.spot.at, { gain: 1.7, rate: 1.4, wet: 0.6 }); } if (this.st > this.wait && (alive || this.then !== 'fight')) { this.stirred = this.stepped = false; this._go('emerge'); } }
    else if (s === 'emerge') { ground = NOWHERE; if (!this.waved) { this.waved = true; R.glass.ripple(this.spot.at); } this._emerge(dt); if (this.state !== 'emerge') this.waved = false; }
    else if (s === 'daze') { if (this.st > this.tired) { h.down = null; this._go('fight'); this.think = 0.4; this.quiet = 99; } }
    else if (s === 'dead') this._die(dt, fx);
    else if (s === 'four') this._together(dt);
    else {
      const at = MIRROR.split[this.done]; if (at && this.target.hp < MIRROR.hp * at && alive && h.grounded && !h.swoop && !h.launch) { this._part(); return this._magic(dt, fx, solids, camera, false); }
      this._duck(fx); if (!alive) { this.plan = null; this._circle(9, 0.4); } else if (this.plan) { if (this._follow(this.plan, dt)) { this.plan = null; this.think = lerp(0.75, 0.25, this.rage) + 0.4 * Math.random(); } } else { this._circle(MIRROR.near); this.think -= dt; if (this.think < 0) this._pick(); if (!h.grounded && h.flying) { h.flying = false; h.noFly = true; } }
    }
    if (this.state === 'gone') return this._magic(dt, fx, solids, camera, false);
    // he aims a little ahead of the player
    const P = this.prey; P.dead = hero.down || ['enter', 'dead', 'away', 'in'].includes(this.state) ? 1 : 0; P.pos.copy(o); P.pos.y += 1.05; const lead = 0.16; this.aim.copy(P.pos); this.aim.x += Math.sin(hero.heading) * hero.speed * lead; this.aim.z += Math.cos(hero.heading) * hero.speed * lead;
    const to = Math.atan2(o.x - h.position.x, o.z - h.position.z), eyes = this.state === 'enter' ? null : P.pos, spot = this.fixed ?? eyes, ctl = { paused: false, jumpHeld: !!K.jump, launchHeld: !!K.hold, focus: eyes, target: spot, targetRef: P, aimPoint: this.aim, camYaw: this.state === 'enter' ? h.heading : to, shotHeld: { L: !!K.L, R: !!K.R }, burstHeld: { fire: !!K.fire, bolt: !!K.bolt, both: !!K.both } };
    h.hp = TUNE.health; h.shots.L = h.shots.R = TUNE.shots; const y = h.position.y, hold = ground === NOWHERE ? h.position.clone() : null; h.update(dt, this.dir, ground, ctl); if (hold) { h.position.copy(hold); h.floor = 0; h.vy = 0; h.grounded = true; h.root.updateMatrixWorld(true); }
    if (!hold && this.state !== 'dead' && !h.dash) { const x = h.position.x - o.x, z = h.position.z - o.z, l = Math.hypot(x, z) || 1; if (l < 1 && Math.abs(h.position.y - o.y) < 1.8) { h.position.x += x / l * (1 - l) * 0.5; h.position.z += z / l * (1 - l) * 0.5; } }
    h.at('chest', this.target.pos); for (const c of this.copies) c.update(dt, h, o); this.look.broken.value = damp(this.look.broken.value, this.state === 'dead' ? 1.2 : this.rage * 0.95, 4, dt);
    this._magic(dt, fx, solids, camera, h.root.visible && !(this.state === 'enter' && this.beat < 3), ctl); this._hear();
  }

  /** His own fire and lightning, in his own colours. */
  _magic(dt, fx, solids, camera, lit, ctl) {
    const D = this.dark, h = this.h; for (const s of D.shots) if (s.age > MIRROR.home && s.target) s.target = null; for (const s of D.shots) if (!s.target && !this.prey.dead && s.p.distanceTo(this.prey.pos) < 0.95) s.target = this.prey;
    darkly(() => { D.begin(); if (lit) { h.energy(D.bolts, D, ctl, dt); this._pretend(dt); } for (const [kind, at, to] of this.wild ?? []) D.shoot(kind, at, to, this.prey, 0); this.wild = null; D.hideReticle = true; D.update(dt, camera, solids); for (const l of D.lights) if (l.intensity > 0) fx.guests.push([l.position.clone(), l.color.getHex(), l.intensity]); });
    fx.kick = Math.max(fx.kick, D.kick * 0.7); this.room.crackle?.(D.blasts); this._ring2(D);
  }
  /** Sounds of what goes off. */
  _ring2(D) { const fresh = (o) => !this.heard.has(o) && this.heard.add(o), p = this._say.bind(this); for (const s of D.shots) if (fresh(s)) p({ fire: 'fireShot', both: 'purpleShot', sun: 'purpleShot', glass: 'fireShot' }[s.kind] ?? 'boltShot', s.p, { gain: 0.8 + 0.6 * s.power, rate: 0.82 - 0.2 * s.power }); for (const w of D.waves) if (fresh(w)) p('sweep', w.p, { gain: 1, rate: 0.75 }); for (const s of D.strikes) if (fresh(s) && s.kind === 'bolt') p('smite', s.p, { wet: 0.6, rate: 0.8 }); for (const b of D.blasts) if (fresh(b)) { if (!b.big) p({ fire: 'fireHit', bolt: 'boltHit', both: 'purple' }[b.kind] ?? 'glassHit', b.p, { gain: 0.7 + 0.2 * b.r, rate: 0.95 }); else if (b.kind === 'both' && !b.pure) p('purple', b.p, { wet: 0.6, rate: 0.85 }); } }
  /** Sounds of his body: the owl's, a little lower. */
  _hear() {
    const h = this.h, w = this.was, p = h.position, now = { dash: h.dash, let: h.swoop?.let, air: !h.grounded, flap: h.flapT, beat: h.beat, phase: h.phase }; if (!h.root.visible || (this.state === 'enter' && this.beat < 3)) { this.was = now; return; } const over = (a, b, x) => (b >= a ? a < x && b >= x : a < x || b >= x);
    if (h.dash && h.dash !== w.dash) this._say('dash', p, { rate: 0.8 }); if (h.swoop?.let && !w.let) this._say('swoop', p, { rate: 0.8 }); if (h.smashed) { this._say('smash', p, { wet: 0.5, rate: 0.85 }); this.landed = true; } if (h.launched) this._say('launch', p, { wet: 0.5, rate: 0.8 }); if (h.burst?.primed || h.launch?.primed || h.swoop?.primed || h.primed) this._say('primed', p, { rate: 0.6, gain: 1.6 });
    if (h.flying && !h.swoop && over(w.beat ?? 0, h.beat, 0.25)) this._say('flap', p, { rate: 0.8 }); if (h.grounded && Math.abs(h.speed) > 0.5 && (over(w.phase ?? 0, h.phase, 0.1) || over(w.phase ?? 0, h.phase, 0.6))) this._say('step', p, { rate: 0.8, gap: 0.12 }); this.was = now;
  }
  _say(name, at, how) { this.room?.play?.(name, at, how); }

  /** He sees what comes at him, now and then, and dashes aside for as long as he has the breath. */
  _duck(fx) {
    const h = this.h; if (h.dashCool > 0 || h.swoop || h.launch || (h.burst && !h.burst.fired) || h.stamina < TUNE.dashCost) return; for (const s of fx.shots) { if (s.target !== this.target || s.p.distanceTo(this.target.pos) > 4.5) continue; if (this.heard.has(s)) continue; this.heard.add(s); if (Math.random() > MIRROR.dodge) continue; const x = s.v.x, z = s.v.z, l = Math.hypot(x, z) || 1, w = Math.random() < 0.5 ? 1 : -1; h.startDash(this._v[3].set(z / l * w, 0, -x / l * w)); return; }
  }

  // ---------------------------------------------------------------- how he comes, and how he goes
  _enter(dt, fx) {
    this.shown += dt; const t = this.shown, h = this.h, G = this.room, hit = (n) => this.beat < n && (this.beat = n), p = h.position; h.root.visible = this.beat >= 3; this.homeYaw = Math.PI;
    if (t > 0.05 && hit(1)) { this._say('ghostWail', G.great.at, { gain: 0.7, rate: 0.6, wet: 1 }); this.look.glow.value = 0; } if (t < 1.3) this.dir.set(0, 0, 0);
    if (PLAIN && t < 3.6 && t > 0.6) { const k = (t - 0.6) / 3, e = lerp(0.05, 0.13, k); for (const q of [-1, 1]) fx.sparks.add(q * e, lerp(1.7, 2.2, k), NORTH - 0.12, 0, 0, 0, 0.12, lerp(0.07, 0.2, k), [2.2, 0.12, 0.2], [0.6, 0, 0.05]); }      // where nothing is reflected, his eyes come up through the silver
    if (t < 1.3) return; if (t < 3.6) { if (hit(2)) this._say('glassStir', G.great.at, { gain: 1, rate: 0.6, wet: 1 }); this.dir.set(0, 0, 0.62); const k = (t - 1.3) / 2.3, z = Math.max(NORTH - 11, this.hero.position.z); p.z = lerp(z, NORTH + 0.2, k); p.x = damp(p.x, 0, 2, dt); p.y = G.threshold.y0 * smoothstep(k, 0.9, 1); h.heading = h.base = 0; if (k > 0.85 && !this.wet) { this.wet = true; G.glass.ripple(v3(0, 1.6, NORTH)); } return; }
    // he has reached the glass from the other side: from here on it is he who walks, not the picture
    if (hit(3)) { this.wet = false; this._place(0, NORTH + 0.8, Math.PI); h.root.visible = true; G.glass.ripple(v3(0, 1.6, NORTH)); this._say('glassStir', G.great.at, { gain: 2, rate: 0.8, wet: 1 }); fx.kick = Math.max(fx.kick, 0.5); }
    if (t < 5.4) { const k = (t - 3.6) / 1.8; this.dir.set(0, 0, -0.62); p.z = lerp(NORTH + 0.8, NORTH - 4.6, k); p.y = G.threshold.y0 * (1 - smoothstep(k, 0.3, 0.55)); h.heading = h.base = Math.PI; if (!this.wet && k > 0.12) { this.wet = true; G.glass.ripple(v3(0, 1.4, NORTH)); } return; }
    if (hit(4)) { this.wet = false; h.wait.both = 0; h.startBurst('both'); } if (t < 6.5) this.keys.both = true; else if (hit(5)) { this.roared = true; for (const s of G.glass.spots) if (s.a > 2) G.glass.ripple(s.at); } if (t > 7.6) this._begin();
  }
  shot(hero, out) {
    const t = this.shown, k1 = smoothstep(t, 0.2, 3.4), k2 = smoothstep(t, 3.4, 5.6), k3 = smoothstep(t, 6.4, 7.0); out.w = smoothstep(t, 0, 0.5) * (1 - smoothstep(t, 6.9, 7.6));
    out.eye.set(lerp(lerp(1.9, 1.0, k1), -2.3, k2), lerp(lerp(1.9, 1.5, k1), 0.75, k2), NORTH - lerp(lerp(8.5, 6.0, k1), 9.4 + 1.6 * k3, k2)); out.look.set(0, lerp(lerp(1.8, 1.5, k1), 1.55, k2), NORTH - lerp(0, 4.4, k2)); return out;
  }
  _die(dt, fx) {
    const t = this.st, L = this.look, at = this.target.pos; L.glow.value = smoothstep(t, 0.3, 2.0); for (let i = 0; i < 1 + 5 * L.glow.value; i++) { const a = Math.random() * TAU, r = 0.3 + Math.random() * 0.5; fx.sparks.add(at.x + Math.cos(a) * r, at.y + rand(0.8), at.z + Math.sin(a) * r, Math.cos(a) * 2, 1 + Math.random() * 2, Math.sin(a) * 2, 0.5, 0.05, [1.7, 1.7, 2.1], [0.3, 0.25, 0.5]); }
    if (t > 0.7 && this.beat < 1) { this.beat = 1; this._say('glassHit', at, { gain: 1.5, rate: 0.7, wet: 0.8 }); this.splinters.burst(at, 20, 3); } if (t < DYING) return;
    this.splinters.burst(at, 240, 9, 0.9); this._say('glassBreak', at, { gain: 2.2, rate: 0.6, wet: 1 }); fx.kick = Math.max(fx.kick, 1.8); darkly(() => this.dark.explode('sun', at.clone(), 5, true, 0)); this.landed = true; this._vis(false); this.target.dead = 1e9; this._go('gone');
  }

  // ---------------------------------------------------------------- before that, in the other rooms
  /** Now and then the owl's reflection is not quite his. */
  haunt(room) {
    if (PLAIN) return; const h = this.h; let wait = 9, on = 0;
    room.haunt = (dt, hero, play) => { if (on > 0) { on -= dt; mimic(h.bones, this.hero.bones); h.root.position.copy(this.hero.position); h.root.rotation.copy(this.hero.root.rotation); } else if ((wait -= dt) < 0) { const p = hero.position, s = room.glass.spots.find((q) => Math.hypot(q.at.x - p.x, q.at.z - p.z) < 7); if (!s) return; on = 1.5; wait = 14 + 12 * Math.random(); play('ghostWail', s.at, { gain: 0.35, rate: 0.55, wet: 1 }); } };
    room.glass.guise = (pane, set) => { if (on <= 0 || this.world.levels[this.world.level] !== room) return; set(this.hero.root, false); set(this.group, true); set(h.root, true); };
  }
}

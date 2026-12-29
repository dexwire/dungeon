import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Brass, forge, rig, lathe, wedge, level, along } from '../brass.js';
import { sweep, v3, rnd, GOLD } from '../masonry.js';
import { vellum, script, initial, PAPER } from './kit.js';

/**
 * Who lives in the library. All three are built by code and have no animation clips: books that flap about and bite, creatures of ink that climb out of pages on the floor, and suits of armour that would rather go on reading.
 * Books and ink go up in smoke when they fall; armour falls to pieces.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
const BASE = { boss: false, ledge: 0, tint: [1, 1, 1], dead: '0.70, 0.62, 0.50', gait: {}, dodge: 0.3, hop: 2.2, end: 0.3, gone: 14, dive: null, spit: null, swipe: null, slam: null };

/** What the three have in common: awake or asleep they are never stone, and their eyes glow with `flare`. */
export class Reader extends Brass {
  constructor(gltf, c, world, spot, durations) { super(gltf, { ...BASE, ...c, home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = c.kind; Object.assign(this.dur, durations); this.make?.(); this.ready = true; this.reset(); }
  _plinth() { this.homeYaw = this.c.yaw ?? Math.PI; this.solid = [...this.c.home, 0, -1]; }
  reset() { if (!this.ready) return; super.reset(); this.u.stone.value = 0; this.flare = 0; this.lids = 0; this.twitch = 0; this._dt = 0; }
  /** Asleep: stirs as the owl gets close, and wakes as it gets closer. */
  _doze(dt, { alive, flat }) {
    const c = this.c; if (!alive || this.sealed) return; if (flat < c.wakeRange) this._go('wake', 'Wake'); else if (flat < c.wakeRange * 2 && (this.stir -= dt) < 0) { this.stir = 1.4 + Math.random() * 3; this.twitch = 1; }
  }
  _shine(open, base = 1) { this.flare = Math.max(0, this.flare - 1.8 * this._dt); this.glow.emissiveIntensity = open * base * (1 + 0.1 * Math.sin(this.t * 9) + 1.2 * this.flare) * (1 + this.u.flash.value); this.u.fire.value = 0; }
  update(dt, ...o) { this._dt = dt; this.twitch = Math.max(0, this.twitch - 1.6 * dt); super.update(dt, ...o); }
}

// ================================================================ books
const BW = 0.62, BH = 0.92, TAU = 6.28318;
const BOOK = { ...BASE, tint: [0.15, 0.15, 0.15], kind: 'book', hp: 5, pace: 0.8, scale: 0.82, size: 0.55, wakeRange: 9, near: 1.5, body: 0.5, tall: 0.9, hover: 4.2, height: [1.5, 0.9], fly: 6.4, turn: 6, poise: 2, dust: 0.45, fx: 'page', ail: 'bleed', dodge: 0.45, dive: { damage: 9, reach: 1.15, speed: 13 }, smoke: [[0.62, 0.52, 0.36], [0.44, 0.35, 0.23], [0.30, 0.20, 0.12]] };
/** The big folios also throw their own pages. */
const FOLIO = { ...BOOK, hp: 14, scale: 1.45, size: 0.8, wakeRange: 11, body: 0.85, tall: 1.4, hover: 5.6, height: [2.1, 1.0], fly: 5.4, poise: 4, dust: 0.8, dodge: 0.25, dive: { damage: 15, reach: 1.6, speed: 13.5 }, spit: { damage: 7, radius: 1.0, speed: 12, fan: 3 } };
const COVERS = [[[0.34, 0.035, 0.03], [0.17, 0.015, 0.012]], [[0.03, 0.15, 0.085], [0.012, 0.07, 0.04]], [[0.04, 0.075, 0.26], [0.016, 0.03, 0.12]], [[0.20, 0.05, 0.24], [0.09, 0.02, 0.11]]], EYE = [2.0, 0.42, 0.05];
const books = [];
function bookBody(n) {
  if (!books[n]) {
    const [hide, dark] = COVERS[n], { put, metal, glass, merged } = forge(['chest', 'coverL', 'coverR', 'leafL', 'leafR', 'tail0', 'tail1', 'mouth_socket']), gilt = [0.75, 0.46, 0.13], page = PAPER.map((c) => c * 0.8);
    put(metal, box(0.34, 0.06, BH, 0, -0.03, 0), hide, 'chest'); for (const z of [-0.33, -0.12, 0.12, 0.33]) put(metal, box(0.35, 0.05, 0.05, 0, -0.06, z), z * z > 0.05 ? gilt : dark, 'chest'); put(metal, box(0.26, 0.08, BH * 0.93, 0, 0.03, 0), page, 'chest');
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
      const B = `cover${S}`; put(metal, box(BW, 0.05, BH, s * BW / 2, -0.03, 0), hide, B); put(metal, box(BW * 0.72, 0.012, BH * 0.72, s * BW * 0.52, -0.058, 0), dark, B);
      for (const [x, z, w, h] of [[0.52, 0.36, 0.72, 0.016], [0.52, -0.36, 0.72, 0.016]]) put(metal, box(BW * w, 0.012, h, s * BW * x, -0.062, z * BH), gilt, B); for (const x of [0.16, 0.88]) put(metal, box(0.016, 0.012, BH * 0.72, s * BW * x, -0.062, 0), gilt, B); put(metal, new THREE.TorusGeometry(0.11, 0.013, 5, 20).rotateX(Math.PI / 2).translate(s * BW * 0.52, -0.064, 0), gilt, B); put(glass, ball(0.05, s * BW * 0.52, -0.06, 0, 1, 0.5, 1), [0.9, 0.16, 0.05], B);
      for (const z of [-1, 1]) put(metal, box(0.13, 0.075, 0.13, s * (BW - 0.055), -0.03, z * (BH / 2 - 0.055)), gilt, B);
      // the pages lie in uneven quires, a little arched
      for (const [j, w] of [0.95, 0.92, 0.89].entries()) { const g = new THREE.BoxGeometry(BW * w, 0.036, BH * (0.94 - j * 0.012), 6, 1, 1).translate(s * BW * w / 2, 0.012 + j * 0.037, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = Math.abs(p.getX(i)) / BW; p.setY(i, p.getY(i) + 0.05 * Math.sin(u * 3.1) * (j + 1) / 3); } g.computeVertexNormals(); put(metal, g, j % 2 ? page.map((c) => c * 0.86) : page, B); }
      // its face, once it opens: an eye on either page, scowling, over lines of writing
      const top = 0.158; put(metal, ball(0.145, s * BW * 0.50, top - 0.03, -0.13, 1.15, 0.30, 0.85), [0.02, 0.014, 0.012], B); put(glass, ball(0.100, s * BW * 0.49, top, -0.125, 1.1, 0.42, 0.78), EYE, B); put(metal, ball(0.032, s * BW * 0.45, top + 0.03, -0.12, 0.6, 0.7, 1.5), [0.02, 0.005, 0.005], B); put(metal, new THREE.BoxGeometry(0.31, 0.035, 0.055).rotateY(-s * 0.42).translate(s * BW * 0.47, top + 0.008, -0.245), [0.05, 0.03, 0.02], B);
      for (let j = 0; j < 5; j++) put(metal, box(BW * (0.60 - 0.13 * (j % 3)), 0.006, 0.014, s * BW * (0.44 - 0.03 * (j % 2)), top - 0.012, 0.06 + j * 0.066), [0.10, 0.05, 0.03], B);
      const tooth = (x, z, h, r = 0.03) => put(metal, new THREE.ConeGeometry(r, h, 5).translate(x, 0.10 + h / 2, z), [0.95, 0.90, 0.74], B); for (let j = 0; j < 7; j++) tooth(s * (BW * 0.955), (j / 6 - 0.5) * BH * 0.86, 0.15 + 0.07 * ((j + (s > 0)) % 2)); for (let j = 0; j < 3; j++) tooth(s * BW * (0.34 + j * 0.24), BH * 0.44, 0.11 + 0.05 * (j % 2), 0.026);
      const leaf = new THREE.PlaneGeometry(BW * 0.88, BH * 0.86, 4, 1).rotateX(-Math.PI / 2).translate(s * BW * 0.44, 0, 0), q = leaf.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, 0.09 * Math.sin(Math.abs(q.getX(i)) / BW * 3)); leaf.computeVertexNormals(); put(metal, leaf, page, `leaf${S}`);
    }
    put(metal, box(0.055, 0.012, 0.34, 0, 0, 0.17), [0.55, 0.03, 0.04], 'tail0'); put(metal, box(0.055, 0.012, 0.30, 0, 0, 0.15), [0.45, 0.02, 0.03], 'tail1'); books[n] = { ...merged(), metalness: 0.05, roughness: 0.62 };
  }
  return rig(books[n], { chest: [null, 0, 0.3, 0], coverL: ['chest', 0.13, 0, 0], coverR: ['chest', -0.13, 0, 0], leafL: ['chest', 0.05, 0.1, 0], leafR: ['chest', -0.05, 0.1, 0], tail0: ['chest', 0, 0.08, BH * 0.45], tail1: ['tail0', 0, 0, 0.33], mouth_socket: ['chest', 0, 0.2, 0] });
}
let paint = null; const matte = () => (paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, color: new THREE.Color(0.35, 0.35, 0.35), envMapIntensity: 0.4 }));
/** A pile of ordinary books, for one that is not to lie on. */
function pile(n, wide, seed) {
  const parts = []; let y = 0; const add = (g, c) => { const k = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < k.length; i++) k[i] = c[i % 3]; g.setAttribute('color', new THREE.BufferAttribute(k, 3)); parts.push(g); };
  for (let i = 0; i < n; i++) { const t = (0.13 + 0.09 * rnd(i, seed)) * Math.sqrt(wide), w = wide * (0.94 - 0.04 * i + 0.08 * rnd(i, seed + 1)), a = rnd(i, seed + 2) * 1.2 - 0.6; add(box(w, t, w * 1.35).rotateY(a).translate(0, y + t / 2, 0), COVERS[Math.floor(rnd(i, seed + 3) * 4)][0].map((c) => c * 0.3)); add(box(w * 0.95, t * 0.7, w * 1.31, 0.05 * w).rotateY(a).translate(0, y + t / 2, 0), PAPER.map((c) => c * 0.16)); y += t; }
  return [mergeGeometries(parts), y];
}

export class Tome extends Reader {
  constructor(world, spot) { super(bookBody(Math.floor(rnd(spot.at[0], spot.at[1]) * 4)), spot.mid ? FOLIO : BOOK, world, spot, { Wake: 0.9, Fly: 0.62, Dive: 1, Hit: 0.4, Land: 0.45, Idle: 1, Perch: 1, Death: 1, Spit: 1 }); }
  _plinth() {
    const [x, z] = this.c.home, big = this.c.scale > 1; this.homeYaw = rnd(x, z + 1) * TAU; const [g, y] = pile(big ? 4 : 5, big ? 1.0 : 0.66, x * 3 + z); this.c.ledge = y; const m = new THREE.Mesh(g, matte()); m.position.set(x, 0, z); m.rotation.y = this.homeYaw; m.castShadow = m.receiveShadow = true; this.group.add(m); this.solid = [x, z, big ? 0.85 : 0.6, y];
  }
  reset() { if (!this.ready) return; super.reset(); this.lay = 1; this.gape = 1.5; this.tilt2 = 0; this.pages = 0; this.side = 1; }
  /** Nothing it does is done standing. */
  _stalk(wait) { this._launch(); this.think = wait * 1.4; }
  _launch() { super._launch(); this.vel.multiplyScalar(0.8); }
  _hop() { this._stalk(0.5); }
  _spit(hero) {
    const n = this.c.spit.fan; for (let i = 0; i < n; i++) { super._spit(hero); const v = this.shots.at(-1).v, a = (i - (n - 1) / 2) * 0.22, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); } this.gape = 0.2;
  }
  _act(dt, o) {
    const { fx, alive } = o, s = this.state, D = this.dur;
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { this.twitch = 1; if (this.st > D.Wake) { this._launch(); this.flare = 1; this._leaves(fx, 10); } return [this.st > 0.4 ? 4 : 0, 0]; }
    if (s === 'fly' && alive) for (const q of fx.shots) if (q.target === this.target && q.dodged !== this && q.p.distanceTo(this.target.pos) < 5) { q.dodged = this; if (Math.random() < this.c.dodge) { const a = this.heading + (Math.random() < 0.5 ? 1.57 : -1.57); this.vel.x += Math.sin(a) * 8; this.vel.z += Math.cos(a) * 8; this.vel.y += 2; } }
    if (s === 'dive' && !this.done && o.flat < 2.6) this.gape = damp(this.gape, 0.1, 20, dt);
    const was = this.done, r = super._act(dt, o); if (s === 'dive' && this.done && !was) { this.snapped = 0.35; this._leaves(fx, 6); } return r;
  }
  _leaves(fx, n) { const p = this.target.pos; for (let i = 0; i < n * fx.rich; i++) fx.sparks.add(p.x + rand(0.3), p.y + rand(0.3), p.z + rand(0.3), rand(2), rand(1.5) + 0.8, rand(2), 0.6 + Math.random() * 0.6, 0.06, [0.75, 0.6, 0.36], [0.2, 0.13, 0.06], { drag: 2, rise: -1.4 }); }
  _poof(fx) { this._leaves(fx, this.c.scale > 1 ? 90 : 45); this.shape = ['chest', 'coverL', 'coverR', 'leafL', 'leafR', 'mouth_socket']; super._poof(fx); }

  /** Belly up to the owl like a bat, so that he sees its face; edge first when it dives. */
  _pose(dt, hero) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, asleep = s === 'statue' || (s === 'wake' && this.st < 0.5);
    const v = this.vel, clap = Math.hypot(v.x, v.z), rate = s === 'fly' || s === 'aim' ? (v.y > 1 ? 1.5 : 1.05) + 0.04 * clap : 0; this.clock.Fly += dt * rate; const f = this.clock.Fly / this.dur.Fly * TAU, beat = Math.sin(f);
    this.snapped = Math.max(0, (this.snapped ?? 0) - dt); let want = asleep ? 1.5 - 0.35 * this.twitch * Math.abs(Math.sin(t * 24)) : s === 'wake' ? 0.5 + 0.4 * Math.sin(t * 20) : s === 'dive' ? (this.snapped > 0 ? 1.45 : this.done ? 0.6 : 0.15) : ['hit', 'land', 'fall', 'dead'].includes(s) ? 0.4 + 0.5 * Math.sin(t * 13) : s === 'aim' ? 0.05 + 0.12 * Math.sin(t * 30) : 0.42 - 0.62 * beat; if (this.charge > 0) want = 0.12 + 0.05 * Math.sin(t * 40);
    this.gape = damp(this.gape, want, this.snapped > 0 ? 60 : s === 'dive' ? 14 : 26, dt); this.lay = damp(this.lay, asleep ? 1 : 0, 9, dt); this.tilt2 = damp(this.tilt2, asleep ? 0 : s === 'dive' ? 1.25 - this.pitch : s === 'dead' ? 0.4 : s === 'land' || s === 'hit' ? 0.1 : 1.0, 8, dt);
    const c = this.c.scale, wide = this.lay; B.chest.position.set(0, lerp(0.62, 0.20, wide) + (s === 'fly' ? 0.05 * Math.cos(f) : 0), 0); B.chest.rotation.set(this.tilt2 + (s === 'fly' ? 0.10 * Math.cos(f) : 0), 0, wide * Math.PI / 2 + (s === 'dead' || s === 'fall' ? this.st * 4 : 0) + this.twitch * wide * 0.05 * Math.sin(t * 50)); this.root.rotation.x -= this.nod * 0.8; this.root.rotation.z += this.tilt * 0.9;
    const a = this.gape; B.coverL.rotation.z = a; B.coverR.rotation.z = -a; for (const [n, q] of [['L', 1], ['R', -1]]) { B[`cover${n}`].position.x = q * lerp(0.13, 0.17, clamp(a / 1.5, 0, 1)); B[`leaf${n}`].rotation.z = q * clamp(a + 0.75 + 0.35 * Math.sin(f - 1.1 + q * 0.3), 0, 1.5); B[`leaf${n}`].visible = true; }
    B.tail0.rotation.set(0.5 * (1 - wide) + 0.35 * Math.sin(f - 1) * (1 - wide), 0.3 * Math.sin(t * 3), 0); B.tail1.rotation.set(0.4 * Math.sin(f - 2.2) * (1 - wide), 0.4 * Math.sin(t * 3 - 1), 0);
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); this.target.pos.y += 0.1 * c; this.lids = damp(this.lids, asleep ? 0.15 + this.twitch * 0.8 : s === 'dead' ? 0 : 1, 8, dt); if (s === 'aim') this.flare = Math.max(this.flare, 0.9); this._shine(this.lids);
  }
}

// ================================================================ ink
const INKLING = { ...BASE, kind: 'ink', tint: [0.4, 0.4, 0.5], hp: 8, pace: 0.9, scale: 0.92, size: 0.6, wakeRange: 8.5, near: 1.7, body: 0.6, tall: 1.5, walk: 2.6, turn: 6, poise: 3, dust: 0.4, fx: 'ink', ail: 'poison', edge: 1.0, end: 0.55, sink: 6.4, well: { damage: 11, radius: 1.5, high: 3.0, warn: 0.6 },
  swipe: { damage: 9, reach: 2.2, arc: 1.0, from: 2.2 }, spit: { damage: 8, radius: 1.1, speed: 11, count: 1, from: [3, 15] }, smoke: [[0.05, 0.045, 0.12], [0.03, 0.03, 0.07], [0.09, 0.08, 0.20]] };
const BLOT = { ...INKLING, hp: 19, scale: 1.4, size: 0.85, wakeRange: 10, near: 2.4, body: 0.95, tall: 2.2, walk: 2.3, turn: 4.5, poise: 5, dust: 0.75, well: { damage: 17, radius: 2.3, high: 4.2, warn: 0.7 }, swipe: { damage: 13, reach: 3.1, arc: 1.0, from: 3.0 }, spit: { damage: 9, radius: 1.2, speed: 11.5, count: 3, from: [3.4, 16] } };
let inkModel = null;
function inkBody() {
  if (!inkModel) {
    const { put, metal, glass, merged } = forge(['hips', 'chest', 'head', 'jaw', 'mouth_socket', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR']), INK = [0.012, 0.010, 0.030], WET = [0.022, 0.018, 0.055], limb = (a, b, l) => lathe([[0, 0.02], [a, 0], [a * 0.86, -l * 0.3], [b * 1.15, -l * 0.7], [b, -l], [0, -l - 0.02]], 10), drip = (list, x, y, z, h, r, b) => put(list, new THREE.ConeGeometry(r, h, 6).rotateX(Math.PI).translate(x, y - h / 2, z), WET, b);
    put(metal, lathe([[1.0, -0.02], [0.74, 0.05], [0.48, 0.17], [0.33, 0.36], [0.24, 0.62], [0.22, 0.86], [0, 0.92]], 18), INK, 'hips'); for (let i = 0; i < 7; i++) put(metal, ball(0.13 + 0.05 * (i % 3), Math.cos(i * 0.9) * 0.62, 0.03, Math.sin(i * 0.9) * 0.62, 1.4, 0.6, 1.4), WET, 'hips');
    put(metal, ball(0.30, 0, 0.20, -0.02, 1.08, 1.2, 0.80), INK, 'chest'); put(metal, ball(0.22, 0, -0.04, 0, 1.05, 1.1, 0.85), INK, 'chest'); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(metal, sweep([v3(s * 0.03, 0.30 - i * 0.10, 0.235 - i * 0.01), v3(s * 0.16, 0.27 - i * 0.10, 0.20), v3(s * 0.26, 0.22 - i * 0.10, 0.07)], 0.020, v3(0, 1, 0), 5), WET, 'chest'); put(metal, limb(0.10, 0.09, 0.24).translate(0, 0.62, 0), INK, 'chest');
    for (let i = 0; i < 5; i++) put(metal, new THREE.ConeGeometry(0.05, 0.30 - 0.03 * i, 5).rotateX(-1.0).translate(0, 0.42 - i * 0.11, -0.28), WET, 'chest');      // a crest down its back
    // a long skull, with hollow bright eyes and a jaw that hangs
    put(metal, ball(0.20, 0, 0.12, 0.02, 0.86, 1.02, 1.16), INK, 'head'); put(metal, ball(0.12, 0, 0.05, 0.19, 0.86, 0.72, 1.0), INK, 'head'); for (const s of [-1, 1]) { put(glass, ball(0.058, s * 0.088, 0.125, 0.185, 1.0, 1.35, 0.7), [0.62, 0.72, 0.95], 'head'); put(metal, new THREE.ConeGeometry(0.055, 0.40, 6).rotateX(-1.15).rotateZ(-s * 0.35).translate(s * 0.13, 0.27, -0.14), INK, 'head'); drip(metal, s * 0.10, 0.075, 0.24, 0.15, 0.022, 'head'); }
    for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.030; put(metal, new THREE.ConeGeometry(0.011, 0.065, 4).rotateX(Math.PI).translate(x, -0.045, 0.285 - x * x * 12), [0.75, 0.74, 0.80], 'head'); put(metal, new THREE.ConeGeometry(0.011, 0.055, 4).translate(x, 0.03, 0.20 - x * x * 12), [0.75, 0.74, 0.80], 'jaw'); } put(metal, ball(0.10, 0, -0.01, 0.12, 0.9, 0.42, 1.15), INK, 'jaw'); for (const s of [-0.05, 0.02, 0.06]) drip(metal, s, -0.03, 0.14, 0.16 + s, 0.020, 'jaw');
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
      put(metal, ball(0.115, 0, 0, 0), INK, `arm${S}`); put(metal, limb(0.112, 0.074, 0.60), INK, `arm${S}`); put(metal, ball(0.074), INK, `fore${S}`); put(metal, limb(0.080, 0.056, 0.60), INK, `fore${S}`); drip(metal, 0, -0.10, -0.04, 0.24, 0.045, `fore${S}`); drip(metal, 0, -0.36, -0.03, 0.17, 0.034, `fore${S}`); drip(metal, 0, -0.28, -0.05, 0.22, 0.045, `arm${S}`);
      put(metal, ball(0.07, 0, -0.03, 0, 1.1, 1.1, 0.8), INK, `hand${S}`); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.048, l = 0.32 - 0.03 * Math.abs(i - 1.5); put(metal, sweep([v3(x, -0.05, 0.02), v3(x * 1.8, -0.05 - l * 0.45, 0.09), v3(x * 2.0, -0.05 - l * 0.8, 0.07), v3(x * 1.8, -0.05 - l, 0.0)].map((p) => p), 0.020, v3(1, 0, 0), 5), INK, `hand${S}`); put(metal, new THREE.ConeGeometry(0.020, 0.10, 5).rotateX(Math.PI - 0.5).translate(x * 1.7, -0.08 - l, -0.02), [0.55, 0.55, 0.66], `hand${S}`); }
    }
    inkModel = { ...merged(), metalness: 0, roughness: 0.16 };
  }
  return rig(inkModel, { hips: [null, 0, 0, 0], chest: ['hips', 0, 0.88, 0], head: ['chest', 0, 0.60, 0.05], jaw: ['head', 0, -0.03, 0.04], mouth_socket: ['head', 0, 0.02, 0.28], armL: ['chest', 0.30, 0.34, 0], foreL: ['armL', 0, -0.60, 0], handL: ['foreL', 0, -0.58, 0], armR: ['chest', -0.30, 0.34, 0], foreR: ['armR', 0, -0.60, 0], handR: ['foreR', 0, -0.58, 0] });
}
let sheet = null;
/** The page it comes out of: large, and lying on the floor. */
function page() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = 512; c.height = 704; const g = c.getContext('2d'); vellum(g, 0, 0, 512, 704, 3); initial(g, 50, 60, 130, 'I'); script(g, 200, 66, 260, 130, 26, 4, '#241608'); script(g, 50, 214, 412, 430, 26, 9, '#241608'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(1.9, 2.6, 8, 8).rotateX(-Math.PI / 2), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.025 + 0.10 * Math.max(0, Math.hypot(p.getX(i) / 0.95, p.getZ(i) / 1.3) - 0.95) ** 1.3); geo.computeVertexNormals(); return (sheet = [geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, color: 0xd8c8a8 })]);
}
/** A pool of ink: open is its size, eyes how far it peers out of it, warn a ring where it is about to come up. */
const pool = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, open: { value: 0 }, eyes: { value: 0 }, warn: { value: 0 }, seed: { value: Math.random() * 50 } }, vertexShader: 'varying vec2 q; varying vec3 w; void main(){ q=position.xz; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
  fragmentShader: `varying vec2 q; varying vec3 w; uniform float time, open, eyes, warn, seed; void main(){ float l=length(q), a=atan(q.x,q.y); float r=open*(.62+.07*sin(a*3.+seed+time*.7)+.06*sin(a*5.-seed*2.-time*1.1)+.05*sin(a*9.+seed+time*1.7)); float k=1.-smoothstep(r-.03,r,l); for(int i=0;i<5;i++){ float b=float(i)*1.31+seed; vec2 c=vec2(sin(b),cos(b*1.7))*r*(1.08+.10*float(i)); k=max(k,1.-smoothstep(.03,.055,length(q-c)-.05*open*fract(b*3.7))); }
    vec3 n=normalize(vec3(.12*sin(q.x*9.+time*2.)+.35*smoothstep(r-.16,r,l)*q.x/max(l,.01),1.,.12*cos(q.y*8.-time*2.3)+.35*smoothstep(r-.16,r,l)*q.y/max(l,.01))), V=normalize(w-cameraPosition), R=reflect(V,n); vec3 c=vec3(.006,.005,.016)+vec3(.9,.55,.25)*pow(max(0.,dot(R,normalize(vec3(.3,.9,.3)))),30.)+vec3(.05,.08,.16)*pow(1.-max(0.,R.y),2.);
    for(int s=-1;s<=1;s+=2){ vec2 e=(q-vec2(.13*float(s),.05))/vec2(.055,.075*max(.05,eyes)); c+=vec3(1.0,1.15,1.5)*step(.02,eyes)*(1.-smoothstep(.6,1.,length(e))); }
    float ring=warn*(smoothstep(.90,.94,l)*smoothstep(1.,.97,l)+.5*smoothstep(.05,0.,abs(l-(1.-warn)))+.10*l*l)*step(l,1.); gl_FragColor=vec4(mix(vec3(.55,.42,1.9),c,k),max(k*.97,ring)); }` });

export class Inkling extends Reader {
  constructor(world, spot) { super(inkBody(), spot.mid ? BLOT : INKLING, world, spot, { Wake: 1.5, Idle: 1, Walk: 1.1, Hit: 0.45, Swipe: 0.8, Spit: 1.05, Taunt: 1.1, Land: 0.3, Hop: 0.5, Sink: 0.45, Death: 1 }); }
  _plinth() {
    super._plinth(); const [x, z] = this.c.home, s = this.c.scale, m = this.sheet = new THREE.Mesh(...page()); m.position.set(x, 0, z); m.rotation.y = rnd(x, z) * TAU; m.scale.setScalar(s); m.receiveShadow = true; this.group.add(m);
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), pool()); this.pool.renderOrder = 2; this.pool.frustumCulled = false; this.group.add(this.pool); const u = this.u.wave = { value: 0 };
    for (const o of this.meshes) if (o.material !== this.glow) { const m2 = o.material; m2.envMapIntensity = 0.22; const base = m2.onBeforeCompile, key = m2.customProgramCacheKey(); m2.customProgramCacheKey = () => `${key} wet`; m2.onBeforeCompile = (q) => { base(q); q.uniforms.wave = u; q.vertexShader = `uniform float wave;\n${q.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * (.016 * sin(position.y * 17. + wave * 3.1 + position.x * 9.) + .010 * sin(position.x * 31. - wave * 4.3 + position.z * 23.));'); }; }      // it never holds quite still
  }
  reset() { if (!this.ready) return; super.reset(); this.out = 0; this.hidden = false; this.arms = 0; this.rest = 1 + Math.random() * 2; this.size = 0.62; this.reach = 0; this.up = 0; }
  _hide(on) { this.hidden = on; this.target.dead = on ? 1e9 : 0; }
  stun(s) { return this.hidden || this.state === 'erupt' ? false : super.stun(s); }
  _hop() { this._sink(); }                                               // a shot on its way: gone into the floor
  _sink() { this._go('sink', 'Sink'); this.speed *= 0.3; }
  _launch() { this._stalk(0.4 + Math.random() * 0.6); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { const k = this.st / D.Wake; this.out = 0.30 * smoothstep(k, 0.05, 0.30) + 0.70 * smoothstep(k, 0.50, 0.95); this.arms = 1 - smoothstep(k, 0.8, 1); this.size = lerp(0.62, 1, k); if (Math.random() < dt * 20) this._drops(fx, 2); if (k >= 1) this._launch(); return [2, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; const mine = alive && this.may(), high = h.y > 2.2; this.out = 1; if (alive && this._fidget(dt, fx, flat, off, !mine)) return [c.turn, 0];
      if (alive && this.think < 0 && flat > c.spit.from[0] && flat < c.spit.from[1] && Math.abs(off) < 0.8 && this.maySpit() && Math.random() < 0.6) { this.spat = 0; this._go('spit', 'Spit'); return [0, 0]; }
      if (mine && this.think < 0) { if (flat < c.swipe.from && h.y < 1.7 && Math.abs(off) < 0.7) { this._go('swipe', 'Swipe'); return [0, 0]; } if (this.rest < 0 && flat < 14 && h.y < c.well.high + 0.6 && (flat > 3.4 || high)) { this._sink(); this.hunting = true; return [0, 0]; } }
      const circle = !mine || this.think > 0.5, want = !alive || (!circle && flat < c.near) ? 0 : circle && flat < 5 ? c.walk * 0.7 : c.walk; this.clock.Walk += dt; return [c.turn, want, circle && flat < 6 ? wrap(off + (this.way || 1) * lerp(0.8, 1.8, clamp((5 - flat) / 2.6, 0, 1))) : off];
    }
    if (s === 'swipe') {
      const k = this.st / D.Swipe; this.reach = k < 0.42 ? -smoothstep(k, 0, 0.36) : lerp(-1, 1, smoothstep(k, 0.42, 0.56)) * (1 - smoothstep(k, 0.68, 1)); if (!this.done && k >= 0.5) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 2); this._drops(fx, 10); }
      if (k >= 1) { this.reach = 0; if (alive && Math.random() < 0.4) { this.hunting = false; this._sink(); } else this._stalk(0.8 + Math.random() * 0.8); } return [k < 0.4 ? 6 : 0.5, k > 0.34 && k < 0.56 ? Math.min(4.5, Math.max(0, (flat - 0.9) * 8)) : 0];
    }
    if (s === 'spit') {
      const k = this.st / D.Spit, n = c.spit.count; this.nod += (k < 0.5 ? -1.2 : 0) * dt; if (k < 0.52) fx.charge('ink', this.at('mouth_socket', this._v[0]).clone(), k / 0.52, 0.10 + 0.04 * c.scale);
      while (this.spat < n && this.st > 0.52 * D.Spit + this.spat * 0.12) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.24, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; this.nodV += 4; } if (k >= 1) this._stalk(0.7 + Math.random() * 0.8); return [k < 0.5 ? 8 : 0, 0];
    }
    if (s === 'sink') { this.out = 1 - smoothstep(this.st, 0, D.Sink); if (this.st > D.Sink) { this._hide(true); this._go('lurk', 'Idle'); this.far = this.hunting ? 2.6 : 0.8 + Math.random() * 0.7; this.away = this.hunting ? 0 : 2.2 * (Math.random() < 0.5 ? -1 : 1); } return [0, 0]; }
    if (s === 'lurk') {                                                 // a pool of ink that slides over the floor
      this.out = 0; if (!alive) { this.hunting = false; } if (Math.random() < dt * 14) this._drops(fx, 1); const there = this.hunting && flat < 0.5; if (there || this.st > this.far) { this._go('well', 'Idle'); this.speed *= 0.3; } return [14, there ? 0 : Math.min(c.sink, this.hunting ? 1.5 + flat * 4 : 99), wrap(off + (this.hunting ? 0 : this.away))];
    }
    if (s === 'well') { if (this.st > c.well.warn) { this._hide(false); this._go('erupt', 'Idle'); this.bit = false; this._drops(fx, 40); fx.kick = Math.max(fx.kick, 0.4); this.rest = 4 + Math.random() * 3; } return [6, 0]; }      // still now: the moment to get off it
    if (s === 'erupt') {
      this.out = this.st < 0.3 ? 1.35 * smoothstep(this.st, 0, 0.16) : 1 + 0.35 * (1 - smoothstep(this.st, 0.35, 0.7)); this.up = 1 - smoothstep(this.st, 0.4, 0.9);
      if (!this.bit && this.st > 0.05 && this.st < 0.32 && flat < c.well.radius && h.y < c.well.high) this.bit = this._strike(hero, fx, c.well.damage, () => true, this._v[0].set(p.x, 0, p.z)); if (this.st > 1.1) { this.up = 0; this._stalk(0.6 + Math.random()); } return [2, 0];
    }
    if (s === 'dead') { this.out = 1 - 0.75 * smoothstep(this.st, 0, c.end); this.size = 1 + 0.5 * smoothstep(this.st, 0, c.end); }
    return super._act(dt, o);
  }
  _drops(fx, n) { const p = this.position, s = this.c.scale; for (let i = 0; i < n * fx.rich; i++) { const a = Math.random() * TAU, r = 0.4 * s; fx.sparks.add(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r, Math.cos(a) * 1.6 * s, 2 + Math.random() * 3.5 * s, Math.sin(a) * 1.6 * s, 0.5 + Math.random() * 0.4, 0.07, [0.10, 0.08, 0.34], [0.01, 0.01, 0.05], { rise: -11 }); } }
  _poof(fx) { this._drops(fx, 40); this.shape = ['hips', 'chest', 'head', 'foreL', 'foreR', 'handL', 'handR']; super._poof(fx); }
  _move(dt, o) { if (!this.hidden) return super._move(dt, o); const b = this.c.body; this.c.body = 0.35; super._move(dt, { ...o, alive: false }); this.c.body = b; }
  update(dt, ...o) {
    super.update(dt, ...o); const u = this.pool.material.uniforms, s = this.state, p = this.position, c = this.c, gone = s === 'gone'; this.u.wave.value = this.t; u.time.value = this.t; this.size = damp(this.size, gone ? 0 : s === 'statue' ? 0.62 : s === 'dead' ? this.size : 1, gone ? 0.6 : 3, dt); u.open.value = this.size * (s === 'well' ? 0.8 + 0.12 * Math.sin(this.t * 40) : 1);
    u.warn.value = s === 'well' ? clamp(this.st / c.well.warn, 0.01, 1) : 0; u.eyes.value = damp(u.eyes.value, s === 'statue' ? this.twitch > 0 ? 1 : 0 : s === 'lurk' ? 0.8 : 0, 8, dt); this.pool.position.set(p.x, 0.045, p.z); this.pool.rotation.y = this.heading; this.pool.scale.setScalar(this.hidden && s === 'well' ? c.well.radius : 1.12 * c.scale); this.pool.visible = this.size > 0.03;
  }
  _pose(dt, hero) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, t = this.t, s = this.state, o = this.out; this.root.visible = o > 0.02; const sway = Math.sin(t * 1.9), go = Math.min(1, this.speed / 2.4), tall = s === 'taunt' ? Math.sin(Math.min(1, this.st / this.dur.Taunt) * Math.PI) : 0;
    B.hips.position.set(0, -2.25 * (1 - Math.min(1, o)), 0); B.hips.scale.set(1, Math.max(1, o) * (1 + 0.12 * tall), 1); B.hips.rotation.set(0.16 * go, 0, 0.05 * sway); const r = this.reach, w = Math.max(0, -r), hit = Math.max(0, r), A = this.arms, U = this.up + tall;
    B.chest.rotation.set(0.10 + 0.22 * go + 0.35 * hit - 0.25 * w - 0.25 * U, -0.75 * w + 0.7 * hit + 0.08 * Math.sin(t * 1.3), 0.06 * sway); B.head.rotation.set(-0.08 - 0.22 * go - 0.15 * hit + 0.2 * U * (s === 'erupt' ? -2 : 1), 0.6 * w - 0.5 * hit, 0.10 * Math.sin(t * 1.1)); B.jaw.rotation.x = 0.12 + 0.10 * Math.sin(t * 2.7) + 0.5 * Math.max(U, hit, s === 'spit' ? 1 : 0);
    for (const [q, S] of [[1, 'L'], [-1, 'R']]) {      // arms: hanging and reaching; hauling itself out; raking across with the right; thrown up
      const sw = 0.18 * Math.sin(t * 2.1 + q), rake = S === 'R' ? 1 : 0.25; let a = -0.55 + sw - 0.35 * go, z = q * 0.30, f = -0.75 - sw; a = lerp(a, -1.5 - 0.6 * rake, w); z = lerp(z, q * 0.9 * rake, w); f = lerp(f, -0.9, w); a = lerp(a, -1.45, hit * rake); z = lerp(z, -q * 0.35, hit * rake); f = lerp(f, -0.12, hit * rake); a = lerp(a, -2.75, U); z = lerp(z, q * 0.28, U); f = lerp(f, -0.25, U); a = lerp(a, -2.5 + 0.5 * Math.sin(t * 5 + q * 1.5), A); z = lerp(z, q * 0.35, A); f = lerp(f, -0.5, A);
      B[`arm${S}`].rotation.set(a, 0, z); B[`fore${S}`].rotation.set(f, 0, 0); B[`hand${S}`].rotation.set(-0.35 + 0.15 * Math.sin(t * 2.6 + q), 0, 0);
    }
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { const [a, b, c] = this._v; a.set(0, 1, 0); b.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); c.set(Math.sin(this.heading), 0, Math.cos(this.heading)); this._twist('chest', b, this.nod * 1.4); this._twist('chest', c, this.tilt); this._twist('chest', a, this.lag * 0.5); this.root.updateMatrixWorld(true); }
    this.at('chest', this.target.pos); this.target.pos.y = Math.max(0.3, this.target.pos.y); this._shine(s === 'dead' ? 1 - smoothstep(this.st, 0, 0.3) : 1); if (s === 'swipe' && !this.done) this.flare = 0.8;
  }
}

// ================================================================ armour
const ARMOR = { ...BASE, tint: [0.42, 0.43, 0.46], kind: 'armor', hp: 12, pace: 0.9, scale: 1.0, size: 0.65, wakeRange: 8.5, near: 1.9, body: 0.55, tall: 1.9, walk: 1.9, run: 6.4, turn: 4.5, poise: 6, dust: 0.4, fx: 'gilt', ail: 'bleed', edge: 0.6, dodge: 0, end: 0.35, smoke: [[0.3, 0.3, 0.3]],
  swipe: { damage: 11, reach: 2.7, arc: 1.25, from: 2.5 }, chop: { damage: 14, reach: 2.9, wide: 0.7, from: 2.7 }, lunge: { damage: 13, reach: 2.2, from: [3.6, 8] }, spit: { damage: 9, radius: 0.9, speed: 14, from: [4, 16] } };
/** The captains strike the floor so hard that it bursts: fly, or keep away. */
const CAPTAIN = { ...ARMOR, hp: 26, scale: 1.32, size: 0.85, wakeRange: 10, near: 2.5, body: 0.75, tall: 2.5, walk: 1.9, run: 6.8, turn: 3.8, poise: 9, dust: 0.7, swipe: { damage: 16, reach: 3.5, arc: 1.3, from: 3.2 }, chop: { damage: 20, reach: 3.6, wide: 0.6, from: 3.4, blast: 2.6 }, lunge: { damage: 17, reach: 2.8, from: [4.4, 9] } };
const J = ['hips', 'chest', 'head', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL'];
/** How it holds itself, in turns of its joints about x, y and z. What a pose leaves out stays straight. */
const POSES = {
  read: { chest: [0.34, 0, 0], head: [0.42, 0, 0], armR: [0.12, 0, -0.28], foreR: [-0.18, 0, 0], handR: [2.0, 0, 0], armL: [-0.82, 0, 0.10], foreL: [-0.80, 0, -0.5], handL: [0, 0, 0] },
  look: { chest: [0.12, 0, 0], head: [-0.12, 0, 0], armR: [0.12, 0, -0.28], foreR: [-0.18, 0, 0], handR: [2.0, 0, 0], armL: [-0.82, 0, 0.10], foreL: [-0.80, 0, -0.5] },
  guard: { hips: [0, -0.35, 0], chest: [0.08, -0.1, 0], head: [0, 0.4, 0], armR: [-0.10, 0, -0.42], foreR: [-1.25, 0, 0], handR: [0.55, 0, 0], armL: [-0.55, 0, 0.28], foreL: [-1.35, 0, -0.55] },
  back: { hips: [0, -0.5, 0], chest: [-0.02, -0.85, 0.05], head: [0, 1.0, 0], armR: [-0.95, 0, -1.35], foreR: [-0.95, 0, 0], handR: [0.75, 0, 0], armL: [-0.9, 0, 0.25], foreL: [-1.1, 0, -0.5] },
  sweep: { hips: [0, 0.35, 0], chest: [0.16, 0.95, -0.05], head: [0, -0.7, 0], armR: [-1.35, 0, 0.55], foreR: [-0.15, 0, 0], handR: [1.35, 0, 0], armL: [0.2, 0, 0.7], foreL: [-1.0, 0, 0] },
  high: { hips: [0, -0.15, 0], chest: [-0.30, -0.25, 0], head: [0.2, 0.3, 0], armR: [-2.65, 0, -0.20], foreR: [-0.85, 0, 0], handR: [0.45, 0, 0], armL: [-0.8, 0, 0.5], foreL: [-1.0, 0, -0.3] },
  low: { hips: [0.12, 0.1, 0], chest: [0.62, 0.15, 0], head: [-0.45, -0.2, 0], armR: [-0.95, 0, 0.10], foreR: [-0.10, 0, 0], handR: [0.85, 0, 0], armL: [0.5, 0, 0.5], foreL: [-0.8, 0, 0] },
  cock: { hips: [0, -0.6, 0], chest: [0.12, -0.6, 0], head: [0, 1.1, 0], armR: [0.65, 0, -0.35], foreR: [-1.75, 0, 0], handR: [1.0, 0, 0], armL: [-1.1, 0, 0.1], foreL: [-0.8, 0, -0.4] },
  thrust: { hips: [0.10, 0.35, 0], chest: [0.32, 0.5, 0], head: [-0.2, -0.7, 0], armR: [-1.65, 0, 0.12], foreR: [-0.05, 0, 0], handR: [1.45, 0, 0], armL: [0.7, 0, 0.5], foreL: [-0.6, 0, 0] },
  wind: { hips: [0, 0.5, 0], chest: [-0.05, 0.7, 0], head: [0, -1.0, 0], armR: [-0.1, 0, -0.5], foreR: [-1.1, 0, 0], handR: [0.5, 0, 0], armL: [-1.5, 0, 1.2], foreL: [-1.2, 0, 0] },
  hurl: { hips: [0, -0.4, 0], chest: [0.25, -0.6, 0], head: [-0.1, 0.8, 0], armR: [0.3, 0, -0.5], foreR: [-1.0, 0, 0], handR: [0.5, 0, 0], armL: [-1.65, 0, -0.2], foreL: [-0.1, 0, 0] },
  reel: { chest: [-0.35, 0.3, 0.1], head: [-0.3, 0, 0.2], armR: [0.3, 0, -0.9], foreR: [-0.5, 0, 0], handR: [0.9, 0, 0], armL: [-0.2, 0, 0.9], foreL: [-0.5, 0, 0] },
  salute: { chest: [-0.10, 0, 0], head: [-0.05, 0, 0], armR: [-0.45, 0, -0.05], foreR: [-1.95, 0, 0.1], handR: [0.85, 0, 0], armL: [-0.4, 0, 0.2], foreL: [-1.2, 0, -0.4] },
};
/** The moves, as [share of the time, pose]. */
const MOVES = { Swipe: [[0, 'guard'], [0.34, 'back'], [0.42, 'back'], [0.56, 'sweep'], [0.70, 'sweep'], [1, 'guard']], Chop: [[0, 'guard'], [0.40, 'high'], [0.52, 'high'], [0.61, 'low'], [0.80, 'low'], [1, 'guard']], Lunge: [[0, 'guard'], [0.30, 'cock'], [0.62, 'cock'], [0.72, 'thrust'], [0.86, 'thrust'], [1, 'guard']], Spit: [[0, 'guard'], [0.45, 'wind'], [0.55, 'wind'], [0.66, 'hurl'], [0.8, 'hurl'], [1, 'guard']], Taunt: [[0, 'guard'], [0.35, 'salute'], [0.7, 'salute'], [1, 'guard']], Hit: [[0, 'reel'], [0.5, 'reel'], [1, 'guard']] };
let armorModel = null;
function armorBody() {
  if (!armorModel) {
    const { put, metal, glass, merged } = forge(['hips', 'chest', 'head', 'mouth_socket', ...['L', 'R'].flatMap((S) => ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + S))]), STEEL = [0.34, 0.36, 0.42], DARK = [0.10, 0.10, 0.125], TRIM = [0.72, 0.42, 0.11], flat = (g, x = 1, z = 1) => g.scale(x, 1, z), ring = (r, t, y, x = 1, z = 1) => flat(new THREE.TorusGeometry(r, t, 6, 24).rotateX(Math.PI / 2), x, z).translate(0, y, 0);
    // mail and skirt, breastplate with a ridge, gorget
    put(metal, flat(lathe([[0, -0.12], [0.17, -0.10], [0.17, 0.12], [0.15, 0.2], [0, 0.22]], 16), 1.1, 0.8), DARK, 'hips'); for (let i = 0; i < 4; i++) put(metal, flat(lathe([[0.175 + i * 0.022, 0.05 - i * 0.075], [0.205 + i * 0.026, -0.045 - i * 0.075]], 20), 1.12, 0.86), i === 3 ? TRIM : STEEL, 'hips', wedge(4));
    put(metal, flat(lathe([[0, -0.20], [0.155, -0.20], [0.165, -0.12], [0.225, 0.02], [0.245, 0.14], [0.215, 0.26], [0.12, 0.33], [0, 0.34]], 24), 1.06, 0.80), STEEL, 'chest', wedge(4, 0.26)); put(metal, sweep([v3(0, -0.18, 0.135), v3(0, 0.0, 0.195), v3(0, 0.14, 0.205), v3(0, 0.28, 0.135)], 0.014, v3(1, 0, 0), 5), TRIM, 'chest'); for (const [r, y] of [[0.170, -0.175], [0.125, 0.33]]) put(metal, ring(r, 0.016, y, 1.06, 0.82), TRIM, 'chest'); put(metal, lathe([[0.075, 0.30], [0.105, 0.33], [0.095, 0.42], [0.08, 0.43]], 16), DARK, 'chest'); for (const s of [-1, 1]) put(metal, sweep([v3(s * 0.05, 0.27, 0.15), v3(s * 0.14, 0.17, 0.175), v3(s * 0.19, 0.02, 0.105)], 0.008, v3(0, 0, 1), 4), TRIM, 'chest');
    // a pointed visor, spectacles, and a quill for a plume
    put(metal, lathe([[0, 0.01], [0.098, 0.0], [0.128, 0.07], [0.132, 0.16], [0.105, 0.245], [0.05, 0.31], [0, 0.345]], 20).scale(1, 1, 1.08), STEEL, 'head', wedge(2, 0.2)); put(metal, new THREE.ConeGeometry(0.108, 0.20, 12).scale(1, 1, 1.05).rotateX(Math.PI / 2 + 0.12).translate(0, 0.085, 0.165), STEEL, 'head'); put(metal, box(0.225, 0.045, 0.05, 0, 0.168, 0.118), [0.01, 0.01, 0.012], 'head'); for (const s of [-1, 1]) { put(glass, ball(0.027, s * 0.052, 0.168, 0.140, 1.25, 0.62, 0.6), [1.9, 1.05, 0.25], 'head'); put(metal, new THREE.TorusGeometry(0.046, 0.0065, 6, 20).translate(s * 0.055, 0.166, 0.168), TRIM, 'head'); for (let i = 0; i < 4; i++) put(metal, box(0.006, 0.030, 0.006, s * (0.022 + i * 0.013), 0.075, 0.232 - i * 0.022), [0.01, 0.01, 0.012], 'head'); } put(metal, box(0.022, 0.007, 0.007, 0, 0.176, 0.170), TRIM, 'head');
    put(metal, sweep([v3(0, 0.20, 0.13), v3(0, 0.33, 0.04), v3(0, 0.34, -0.03), v3(0, 0.2, -0.14)], 0.011, v3(1, 0, 0), 5), TRIM, 'head'); { const spine = [v3(0, 0.33, -0.02), v3(0, 0.50, -0.05), v3(0, 0.62, -0.16), v3(0, 0.66, -0.30)]; put(metal, sweep(spine, 0.007, v3(1, 0, 0), 4), PAPER, 'head'); const c = new THREE.CatmullRomCurve3(spine), pos = []; for (let i = 0; i < 14; i++) { const p = c.getPoint(0.15 + i / 14 * 0.85), q = c.getPoint(Math.min(1, 0.21 + i / 14 * 0.85)), w = 0.085 * Math.sin((i + 2) / 16 * Math.PI) + 0.012; for (const s of [-1, 1]) pos.push(p.x, p.y, p.z, q.x, q.y, q.z, s * w, p.y - 0.015, p.z + 0.035); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); put(metal, g, [0.80, 0.09, 0.07], 'head'); }
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
      const tube = (a, b, l) => lathe([[0, 0.02], [a, 0], [a * 1.06, -l * 0.35], [b, -l * 0.92], [0, -l]], 14); put(metal, flat(lathe([[0, 0.12], [0.08, 0.105], [0.135, 0.05], [0.15, -0.03], [0.135, -0.055]], 18), 1, 1.05).rotateZ(-s * 0.35), STEEL, `arm${S}`, wedge(3)); put(metal, ring(0.146, 0.012, -0.045, 1, 1.05).rotateZ(-s * 0.35), TRIM, `arm${S}`); put(metal, tube(0.062, 0.050, 0.32), DARK, `arm${S}`); put(metal, lathe([[0.070, -0.08], [0.074, -0.18], [0.058, -0.26]], 14), STEEL, `arm${S}`);
      put(metal, ball(0.070, 0, 0, 0, 1, 1, 1.1), STEEL, `fore${S}`); put(metal, new THREE.CircleGeometry(0.06, 10).rotateY(s * 1.57).translate(s * 0.075, 0, 0), TRIM, `fore${S}`); put(metal, tube(0.060, 0.046, 0.27), STEEL, `fore${S}`); put(metal, lathe([[0.048, -0.20], [0.082, -0.15], [0.085, -0.145]], 14), TRIM, `fore${S}`); put(metal, box(0.085, 0.10, 0.065, 0, -0.05, 0), STEEL, `hand${S}`); for (let i = 0; i < 4; i++) put(metal, box(0.020, 0.055, 0.075, (i - 1.5) * 0.022, -0.115, 0.020), DARK, `hand${S}`);
      put(metal, tube(0.088, 0.066, 0.45), DARK, `thigh${S}`); put(metal, lathe([[0.098, -0.04], [0.102, -0.20], [0.076, -0.38]], 16), STEEL, `thigh${S}`, wedge(2)); put(metal, ball(0.078, 0, 0, 0.012), STEEL, `shin${S}`); put(metal, new THREE.TorusGeometry(0.05, 0.010, 5, 14).translate(0, 0, 0.080), TRIM, `shin${S}`); put(metal, lathe([[0.066, -0.05], [0.080, -0.17], [0.056, -0.40], [0.062, -0.42]], 16), STEEL, `shin${S}`, wedge(2)); put(metal, ring(0.062, 0.010, -0.41), TRIM, `shin${S}`);
      put(metal, box(0.095, 0.065, 0.17, 0, -0.005, 0.02), STEEL, `foot${S}`); put(metal, new THREE.ConeGeometry(0.056, 0.17, 8).scale(1, 1, 0.62).rotateX(Math.PI / 2).translate(0, -0.012, 0.185), STEEL, `foot${S}`);
    }
    // the sword lies along +z in his right hand; the book is clasped in his left
    const H = 'handR', y = -0.10; put(metal, new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8).rotateX(Math.PI / 2).translate(0, y, -0.02), [0.20, 0.05, 0.04], H); put(metal, ball(0.036, 0, y, -0.17), TRIM, H); put(metal, sweep([v3(-0.17, y, 0.15), v3(-0.10, y, 0.115), v3(0.10, y, 0.115), v3(0.17, y, 0.15)], 0.018, v3(0, 1, 0), 6), TRIM, H); { const b = new THREE.ConeGeometry(0.052, 1.0, 4).scale(1, 1, 0.26), p = b.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const k = 0; p.setX(i, k); } put(metal, new THREE.CylinderGeometry(0.036, 0.052, 0.92, 4).rotateY(Math.PI / 4 * 0).scale(1, 1, 0.24).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, y, 0.58), [0.62, 0.66, 0.74], H, (x, u, z) => Math.floor(z / 0.32)); put(metal, new THREE.ConeGeometry(0.036, 0.22, 4).scale(1, 1, 0.24).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, y, 1.15), [0.62, 0.66, 0.74], H); }
    const L = 'handL', [hide] = COVERS[0]; for (const k of [-1, 1]) put(metal, box(0.34, 0.46, 0.025, 0.04, -0.14, 0.085 + k * 0.052), hide, L); put(metal, box(0.31, 0.43, 0.085, 0.05, -0.14, 0.085), PAPER.map((c) => c * 0.8), L); put(metal, box(0.03, 0.46, 0.125, -0.135, -0.14, 0.085), hide, L); for (const a of [-1, 1]) for (const b of [-1, 1]) put(metal, box(0.07, 0.07, 0.135, 0.04 + a * 0.145, -0.14 + b * 0.205, 0.085), TRIM, L); put(glass, ball(0.035, 0.04, -0.14, 0.155, 1, 1, 0.5), [1.6, 0.75, 0.15], L); put(metal, new THREE.TorusGeometry(0.07, 0.010, 5, 18).translate(0.04, -0.14, 0.152), TRIM, L);
    armorModel = { ...merged(), metalness: 0.88, roughness: 0.30 };
  }
  const leg = (s) => ({ [`thigh${s > 0 ? 'L' : 'R'}`]: ['hips', s * 0.105, -0.03, 0], [`shin${s > 0 ? 'L' : 'R'}`]: [`thigh${s > 0 ? 'L' : 'R'}`, 0, -0.45, 0], [`foot${s > 0 ? 'L' : 'R'}`]: [`shin${s > 0 ? 'L' : 'R'}`, 0, -0.44, 0] }), arm = (s, S) => ({ [`arm${S}`]: ['chest', s * 0.275, 0.24, 0], [`fore${S}`]: [`arm${S}`, 0, -0.32, 0], [`hand${S}`]: [`fore${S}`, 0, -0.27, 0] });
  return rig({ ...armorModel }, order(armorModel.names, { hips: [null, 0, 0.97, 0], chest: ['hips', 0, 0.36, 0], head: ['chest', 0, 0.41, 0.01], mouth_socket: ['head', 0, 0.1, 0.25], ...arm(1, 'L'), ...arm(-1, 'R'), ...leg(1), ...leg(-1) }));
}
const order = (names, tree) => { if (names.some((n) => !tree[n])) throw new Error('bones'); return tree; };

export class Armor extends Reader {
  constructor(world, spot) { super(armorBody(), spot.mid ? CAPTAIN : ARMOR, world, spot, spot.mid ? { Wake: 2.0, Swipe: 1.15, Chop: 1.5, Lunge: 1.35, Spit: 1.3, Taunt: 1.5, Hit: 0.5, Land: 0.3, Hop: 0.5, Walk: 1, Idle: 1, Death: 1 } : { Wake: 1.6, Swipe: 0.95, Chop: 1.25, Lunge: 1.2, Spit: 1.15, Taunt: 1.4, Hit: 0.5, Land: 0.3, Hop: 0.5, Walk: 1, Idle: 1, Death: 1 }); }
  make() { this.now = Object.fromEntries(J.map((n) => [n, [0, 0, 0]])); }
  reset() { if (!this.ready) return; super.reset(); this.sit = 1; this.book = 1; this.throwing = 2 + Math.random() * 3; this.stir = 2; this._set(POSES.read, 1); }
  _set(p, k) { for (const n of J) { const a = this.now[n], b = p[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * k; } }
  _launch() { this._stalk(0.3 + Math.random() * 0.6); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { const k = this.st / D.Wake; this.sit = 1 - smoothstep(k, 0.38, 0.72); if (k >= 1) this._launch(); return [k > 0.6 ? 3 : 0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.throwing -= dt; const mine = alive && this.may(), high = h.y > 2.1, circle = !mine || this.think > 0.3; if (alive && this._fidget(dt, fx, flat, off, circle)) return [c.turn, 0];
      if (alive && this.throwing < 0 && this.book > 0.9 && flat > c.spit.from[0] && flat < c.spit.from[1] && (high || flat > 7 || Math.random() < 0.01) && Math.abs(off) < 0.5 && this.maySpit()) { this._go('spit', 'Spit'); return [0, 0]; }
      if (mine && this.think < 0 && Math.abs(off) < 0.5) { const w = h.y < 2.2; if (w && flat < c.swipe.from) { const chop = Math.random() < 0.45; this._go(chop ? 'chop' : 'swipe', chop ? 'Chop' : 'Swipe'); return [0, 0]; } if (w && flat > c.lunge.from[0] && flat < c.lunge.from[1] && Math.random() < 0.7) { this.bit = false; this._go('lunge', 'Lunge'); return [0, 0]; } if (flat > c.lunge.from[0]) this.think = 0.4; }
      if (!alive) return [0, 0]; if (circle && flat < 4.6) return [c.turn, clamp((flat - c.near * 1.6) * 1.2, -1, 1), off, this.way * 1.3]; return [c.turn, flat < c.near ? 0 : c.walk * clamp(1.3 - Math.abs(off), 0.2, 1), off];
    }
    if (s === 'swipe') { const k = this.st / D.Swipe; if (!this.done && k >= 0.49) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 2, p, 'bleed'); } if (k >= 1) this._stalk(0.7 + Math.random() * 0.9); return [k < 0.38 ? 5 : 0.4, k > 0.40 && k < 0.56 ? Math.min(3.6, Math.max(0, (flat - 1.2) * 6)) : 0]; }
    if (s === 'chop') {
      const k = this.st / D.Chop; if (!this.done && k >= 0.60) {
        this.done = true; const r = c.chop.reach * 0.72, at = this._v[0].set(p.x + Math.sin(this.heading) * r, 0.15, p.z + Math.cos(this.heading) * r).clone(); this._dust(fx, 24, at); fx.kick = Math.max(fx.kick, 0.35 * c.scale); for (let i = 0; i < 20 * fx.rich; i++) fx.sparks.add(at.x, at.y, at.z, rand(4), 1 + Math.random() * 4, rand(4), 0.3 + Math.random() * 0.4, 0.05, this.K.hot, this.K.cool, { rise: -10 });
        const hit = this._strike(hero, fx, c.chop.damage, () => flat < c.chop.reach && Math.abs(off) < c.chop.wide && h.y - p.y < 2.2, p, 'bleed'); if (c.chop.blast) { fx.explode('gilt', at, c.chop.blast * 0.8, true); if (!hit) this._strike(hero, fx, c.chop.damage * 0.6, () => Math.hypot(h.x - at.x, h.z - at.z) < c.chop.blast && h.y < 0.9, at); }
      }
      if (k >= 1) this._stalk(0.8 + Math.random()); return [k < 0.46 ? 4 : 0, k > 0.45 && k < 0.6 ? Math.min(3, Math.max(0, (flat - 1.4) * 5)) : 0];
    }
    if (s === 'lunge') {                                                // draws back, then crosses the room behind the point of its sword
      const k = this.st / D.Lunge, go = k > 0.38 && k < 0.80; if (go && !this.bit && flat < c.lunge.reach && Math.abs(off) < 0.6 && h.y - p.y < 2) { this.bit = this._strike(hero, fx, c.lunge.damage, () => true, p, 'bleed'); if (this.st < 0.66 * D.Lunge) this.st = 0.66 * D.Lunge; }
      if (k >= 1) this._stalk(1.0 + Math.random()); return [k < 0.36 ? 6 : go ? 0.7 : 0, go && flat > 1.1 ? c.run * (k > 0.72 ? 0.4 : 1) : 0];
    }
    if (s === 'spit') { const k = this.st / D.Spit; if (!this.done && k >= 0.62) { this.done = true; this.book = 0; this._spit(hero); const q = this.shots.at(-1); this.at('handL', q.p); this.throwing = 5 + Math.random() * 4; } if (k >= 1) this._stalk(0.6 + Math.random()); return [k < 0.6 ? 6 : 0, 0]; }
    if (s === 'dead' && this.st > c.end) { this._shatter(fx); this._go('gone', null); return [0, 0]; }
    return super._act(dt, o);
  }

  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, D = this.dur, key = { swipe: 'Swipe', chop: 'Chop', lunge: 'Lunge', spit: 'Spit', taunt: 'Taunt', hit: 'Hit' }[s];
    if (key) { const m = MOVES[key], k = clamp(this.st / D[key], 0, 1); let i = 0; while (i < m.length - 2 && k > m[i + 1][0]) i++; const [a, A] = m[i], [b, Bn] = m[i + 1], w = smoothstep(k, a, b), P = POSES[A], Q = POSES[Bn], mixd = {}; for (const n of J) { const x = P[n] ?? [0, 0, 0], y = Q[n] ?? [0, 0, 0]; mixd[n] = x.map((v, j) => lerp(v, y[j], w)); } this._set(mixd, 1 - Math.exp(-(this.st < 0.12 ? 18 : 60) * dt)); }
    else this._set(s === 'statue' ? POSES.read : s === 'wake' ? (this.st < 0.42 * D.Wake ? POSES.look : POSES.guard) : s === 'dead' || s === 'fall' ? POSES.reel : POSES.guard, 1 - Math.exp(-(s === 'statue' ? 30 : 7) * dt));
    for (const n of J) B[n].rotation.set(...this.now[n]); if (s !== 'statue' && this.sit < 0.6) B.handL.rotation.x = 0.1 - this.now.armL[0] - this.now.foreL[0] - this.now.chest[0];      // the book is its shield
    const sit = this.sit, go = this.speed / this.c.scale, side = this.slide / this.c.scale, fast = Math.min(1, Math.hypot(go, side) / 1.6), run = clamp((Math.abs(go) - 2.5) / 3, 0, 1); this.clock.Walk += dt * Math.max(Math.abs(go), Math.abs(side)) / lerp(1.5, 2.8, run); const f = this.clock.Walk * TAU * (go < -0.2 ? -1 : 1), amp = lerp(0.42, 0.75, run) * fast;
    const wide = s === 'chop' || s === 'swipe' || s === 'lunge' ? 1 : 0; this.brace = damp(this.brace ?? 0, wide, 8, dt); let low = 0;
    for (const [q, S, ph] of [[1, 'L', 0], [-1, 'R', Math.PI]]) {
      const sw = Math.sin(f + ph), lift = Math.max(0, Math.cos(f + ph)), k = Math.abs(side) > Math.abs(go) ? 0.35 : 1; let th = -sw * amp * k - 0.10 - 0.25 * lift * fast - q * 0.42 * this.brace * (1 - fast), sh = 0.20 + 0.75 * lift * fast * (1 + 0.5 * run) + 0.25 * this.brace, z = q * (0.07 + 0.10 * this.brace) + (k < 1 ? sw * 0.22 * Math.sign(side) : 0);
      th = lerp(th, -1.48, sit); sh = lerp(sh, 1.45, sit); z = lerp(z, q * 0.10, sit); B[`thigh${S}`].rotation.set(th, 0, z); B[`shin${S}`].rotation.set(sh, 0, 0); B[`foot${S}`].rotation.set(-th - sh, 0, -z); low = Math.max(low, 0.45 * Math.cos(th) + 0.44 * Math.cos(th + sh)); }
    B.hips.position.set(0, lerp(low + 0.075, 0.735, sit), lerp(0, -0.02, sit)); B.hips.rotation.y += lerp(0, 0, sit); B.chest.rotation.z += 0.05 * Math.sin(f) * fast; B.chest.rotation.x += 0.12 * run + 0.012 * Math.sin(t * 1.6);
    if (sit > 0.9) { const turn = Math.max(0, Math.sin(t * 0.55)) ** 24; B.head.rotation.y += 0.18 * Math.sin(t * 0.8); B.foreL.rotation.z += 0.7 * turn; B.armL.rotation.x -= 0.2 * turn; B.head.rotation.x -= 0.35 * this.twitch; }      // follows the lines, and now and then turns a page
    this.book = this.throwing < 3 ? damp(this.book, 1, 6, dt) : this.book; if (s === 'dead') { const k = smoothstep(this.st, 0, 0.35); B.hips.position.y -= 0.25 * k; B.chest.rotation.x += 0.3 * k; }
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { const [a, b, c] = this._v; a.set(0, 1, 0); b.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); c.set(Math.sin(this.heading), 0, Math.cos(this.heading)); this._twist('chest', b, this.nod * 0.8); this._twist('chest', c, this.tilt * 0.8); this._twist('head', b, -this.nod * 0.5); this.root.updateMatrixWorld(true); }
    this.at('chest', this.target.pos); this.target.pos.y += 0.1 * this.c.scale; this._shine(s === 'dead' ? 1 - smoothstep(this.st, 0, 0.3) : s === 'statue' ? 0.35 + 0.5 * this.twitch : s === 'wake' ? 0.35 + 0.65 * smoothstep(this.st, 0.1, 0.4) : 1); if (!this.done && ['chop', 'swipe', 'lunge'].includes(s)) this.flare = Math.max(this.flare, 0.8);
  }
}

/** One spot for each: [x, z], and for those who sit, the way they face. */
export const book = (x, z, team, mid = false) => ({ kind: 'book', at: [x, z], team, mid, make: (w, s) => new Tome(w, s) });
export const ink = (x, z, team, mid = false) => ({ kind: 'ink', at: [x, z], team, mid, make: (w, s) => new Inkling(w, s) });
export const armor = (x, z, yaw, team, mid = false) => ({ kind: 'armor', at: [x, z], yaw, team, mid, make: (w, s) => new Armor(w, s) });

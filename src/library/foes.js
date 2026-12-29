import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Brass, forge, rig, lathe, wedge, level, along } from '../brass.js';
import { sweep, v3, rnd, GOLD } from '../masonry.js';
import { vellum, script, initial, PAPER } from './kit.js';
import { paperArmor, papery } from './paper.js';
import { as } from '../finish.js';
import { sculpted } from '../sculpt.js';

/**
 * Who lives in the library. All three are built by code and have no animation clips: books that flap about and bite, creatures of ink that climb out of pages on the floor, and suits of paper armour that would rather go on reading.
 * Books and ink go up in smoke when they fall; the armour comes apart into the sheets it was folded from, and they burn.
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
    const [hide, dark] = COVERS[n], { put, metal, glass, merged } = forge(['chest', 'coverL', 'coverR', 'leafL', 'leafR', 'tail0', 'tail1', 'mouth_socket']), HIDE = as('tooled', hide.map((c) => c * 1.5)), DARK = as('leather', dark.map((c) => c * 1.3)), GILT = as('gilt', [0.85, 0.52, 0.16]), PAGE = as('script', PAPER.map((c) => c * 0.86)), SIDE = as('leaves', PAPER.map((c) => c * 0.95)), BLANK = as('plain', PAPER.map((c) => c * 0.72)), GUM = as('wet', [0.30, 0.025, 0.035]), TOOTH = as('horn', [0.85, 0.76, 0.56]), HOLE = as('plain', [0.02, 0.012, 0.010]);
    // a board with its edges rounded off, lying flat, of any outline
    const board = (pts, thick, bevel, seg = 1) => { const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))); return new THREE.ExtrudeGeometry(sh, { depth: thick - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, bevel, 0); }, rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const nub = (r, x, y, z, sy) => new THREE.SphereGeometry(r, 7, 4).scale(1, sy, 1).translate(x, y, z), swell = (g, fn) => { const p = g.attributes.position, v = v3(0, 0, 0); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
    // the back, round, with four raised bands and a title between them; and a red gullet where the pages meet
    put(metal, new THREE.CylinderGeometry(0.185, 0.185, BH, 20, 6, true, Math.PI * 0.5, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2).scale(1, 0.42, 1).translate(0, -0.008, 0), HIDE, 'chest'); for (const z of [-0.36, -0.17, 0.17, 0.36]) put(metal, new THREE.TorusGeometry(0.186, 0.018, 5, 14, Math.PI).rotateZ(Math.PI).scale(1, 0.44, 1).translate(0, -0.008, z), z * z > 0.05 ? GILT : DARK, 'chest'); put(metal, board(rect(-0.075, 0.075, -0.085, 0.085), 0.018, 0.005).translate(0, -0.100, 0), GILT, 'chest');
    put(metal, swell(new THREE.PlaneGeometry(0.30, BH * 0.90, 8, 12).rotateX(-Math.PI / 2), (v) => { v.y = 0.055 - 0.05 * Math.cos(v.x * 10) + 0.012 * Math.sin(v.z * 60) * Math.cos(v.x * 8); }), GUM, 'chest'); for (let i = 0; i < 5; i++) for (const q of [-1, 1]) put(metal, new THREE.ConeGeometry(0.014, 0.075, 6).translate(q * 0.055, 0.075, (i - 2) * 0.16 + q * 0.03), TOOTH, 'chest');
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
      const B = `cover${S}`, X = (x) => s * BW * x, mid = X(0.52), under = (g) => g.rotateZ(Math.PI); put(metal, board(rect(Math.min(0, s * BW), Math.max(0, s * BW), -BH / 2, BH / 2), 0.052, 0.016, 2).translate(0, -0.058, 0), HIDE, B);
      // tooling on the outside: a gilded frame, a boss with a stone in it, corners that are riveted on, and straps with buckles
      for (const [x0, x1, z0, z1] of [[0.13, 0.91, 0.395, 0.412], [0.13, 0.91, -0.412, -0.395], [0.125, 0.150, -0.40, 0.40], [0.89, 0.915, -0.40, 0.40], [0.22, 0.82, 0.335, 0.343], [0.22, 0.82, -0.343, -0.335]]) put(metal, under(board(rect(Math.min(X(x0), X(x1)), Math.max(X(x0), X(x1)), z0 * BH, z1 * BH), 0.014, 0.004)).translate(X(x0) + X(x1), -0.054, 0), GILT, B);
      put(metal, lathe([[0, -0.030], [0.05, -0.030], [0.075, -0.018], [0.120, -0.016], [0.135, -0.008], [0.140, 0.004]], 18).translate(mid, -0.058, 0), GILT, B); put(metal, new THREE.TorusGeometry(0.052, 0.010, 5, 16).rotateX(Math.PI / 2).translate(mid, -0.088, 0), GILT, B); put(glass, ball(0.045, mid, -0.086, 0, 1, 0.55, 1), [0.9, 0.16, 0.05], B); for (let i = 0; i < 8; i++) { const a = i * 0.785; put(metal, nub(0.012, mid + Math.cos(a) * 0.105, -0.077, Math.sin(a) * 0.105, 1), GILT, B); put(metal, nub(0.022, mid + Math.cos(a + 0.39) * 0.155, -0.058, Math.sin(a + 0.39) * 0.155, 0.4), GILT, B); }
      for (const z of [-1, 1]) { const cx = X(1), cz = z * BH / 2, L = 0.17; put(metal, board([[cx + s * 0.012, cz + z * 0.012], [cx - s * L, cz + z * 0.012], [cx - s * L * 0.72, cz - z * 0.045], [cx - s * 0.075, cz - z * 0.075], [cx - s * 0.045, cz - z * L * 0.72], [cx + s * 0.012, cz - z * L]], 0.080, 0.010).translate(0, -0.072, 0), GILT, B); for (const [a, b] of [[0.045, 0.045], [0.125, 0.022], [0.022, 0.125]]) put(metal, nub(0.012, cx - s * a, -0.074, cz - z * b, 0.7), GILT, B); }
      for (const z of [-0.20, 0.20]) { put(metal, board(rect(Math.min(X(0.70), X(1.03)), Math.max(X(0.70), X(1.03)), z - 0.030, z + 0.030), 0.020, 0.006).translate(0, -0.078, 0), DARK, B); put(metal, new THREE.TorusGeometry(0.036, 0.008, 6, 4).rotateZ(Math.PI / 4).rotateX(Math.PI / 2).translate(X(0.99), -0.076, z), GILT, B); }
      // the pages, in quires that have come apart a little, arched and uneven, with a few leaves that stick out
      for (let j = 0; j < 5; j++) { const w = BW * (0.955 - 0.020 * j - 0.012 * (j % 2)), h = BH * (0.945 - 0.012 * j), g = swell(new THREE.BoxGeometry(w, 0.021, h, 8, 1, 3).translate(s * w / 2, 0.008 + j * 0.023, 0), (v) => { const u = Math.abs(v.x) / BW; v.y += (0.055 * Math.sin(Math.min(1, u * 1.05) * 3.14) + 0.006 * Math.sin(v.z * 9 + j * 2) * u) * (j + 1.5) / 5; v.x += s * 0.006 * Math.sin(v.z * 14 + j * 3) * u; v.z += 0.004 * Math.sin(u * 9 + j); }); put(metal, g, j === 4 ? PAGE : SIDE, B); }
      for (let j = 0; j < 4; j++) { const z = (j - 1.5) * 0.22 + 0.04 * s, g = swell(new THREE.PlaneGeometry(0.16, 0.13, 5, 3).rotateX(-Math.PI / 2).rotateY(0.3 * (j - 1.5)).translate(X(0.93), 0.10 - 0.02 * (j % 3), z), (v) => { const k = Math.max(0, Math.abs(v.x) / BW - 0.90); v.y += k * k * (6 + 3 * (j % 2)); }); put(metal, g, PAGE, B); }
      // its face: an eye that has worked its way up through each page, with lids and pouches of folded paper, and a brow torn out of the leaf
      const top = 0.170, ex = X(0.48), ez = -0.12, eye = (r, t, y, sx, sz, turn = 0) => new THREE.TorusGeometry(r, t, 5, 20).rotateX(Math.PI / 2).scale(sx, 1, sz).rotateY(turn).translate(ex, y, ez); put(metal, ball(0.150, ex, top - 0.050, ez, 1.12, 0.42, 0.88), HOLE, B); put(glass, ball(0.104, ex, top - 0.012, ez, 1.08, 0.50, 0.80), EYE, B); put(metal, ball(0.032, ex - s * 0.022, top + 0.026, ez + 0.008, 0.52, 0.55, 1.75), HOLE, B); put(metal, new THREE.TorusGeometry(0.060, 0.006, 5, 24).rotateX(Math.PI / 2).translate(ex - s * 0.018, top + 0.026, ez + 0.006), as('plain', [0.35, 0.04, 0.01]), B);
      for (const [r, t, y, sx, sz] of [[0.120, 0.020, top - 0.012, 1.10, 0.86], [0.146, 0.018, top - 0.026, 1.12, 0.92], [0.172, 0.015, top - 0.036, 1.10, 0.95], [0.195, 0.011, top - 0.042, 1.08, 0.97]]) put(metal, eye(r, t, y, sx, sz, s * 0.12), BLANK, B);
      for (let j = 0; j < 3; j++) { const l = 0.36 - j * 0.05, g = swell(new THREE.PlaneGeometry(l, 0.13 - 0.02 * j, 9, 4).rotateX(-Math.PI / 2), (v) => { const u = v.x / l + 0.5, w = v.z / 0.13 + 0.5; v.y = 0.055 * Math.sin(w * 2.6) + 0.030 * j + 0.05 * (s > 0 ? 1 - u : u) * w; v.z += 0.05 * Math.sin(u * 3.14) * -1 + 0.012 * Math.sin(u * 40 + j) * (1 - w); }); g.rotateY(-s * 0.46).translate(ex - s * 0.01, top - 0.02, ez - 0.115 - 0.012 * j); put(metal, g, PAGE, B); }
      // gums along the open edges, and teeth of three sizes in them
      const row = (at, n, big) => { for (let j = 0; j < n; j++) { const [x, z, out] = at((j + 0.5) / n), h = big * (j % 3 === 0 ? 1 : j % 3 === 1 ? 0.55 : 0.75), g = lathe([[0.027, -0.01], [0.024, h * 0.35], [0.013, h * 0.75], [0, h]], 6); swell(g, (v) => { const k = Math.max(0, v.y / h); v.x += out[0] * 0.030 * k * k; v.z += out[1] * 0.030 * k * k; }); put(metal, g.translate(x, 0.092, z), TOOTH, B); put(metal, nub(0.032, x, 0.096, z, 0.55), GUM, B); } };
      put(metal, sweep(Array.from({ length: 12 }, (_, j) => v3(X(0.945) + s * 0.004 * Math.sin(j * 2), 0.086, (j / 11 - 0.5) * BH * 0.90)), 0.026, v3(1, 0, 0), 8), GUM, B); put(metal, sweep(Array.from({ length: 9 }, (_, j) => v3(X(0.24 + 0.70 * j / 8), 0.105, BH * 0.445)), 0.024, v3(0, 0, 1), 8), GUM, B); row((k) => [X(0.945), (k - 0.5) * BH * 0.86, [-s, 0]], 10, 0.205); row((k) => [X(0.24 + 0.68 * k), BH * 0.445, [0, -1]], 5, 0.150);
      put(metal, swell(new THREE.PlaneGeometry(BW * 0.90, BH * 0.88, 12, 8).rotateX(-Math.PI / 2).translate(s * BW * 0.45, 0, 0), (v) => { const u = Math.abs(v.x) / BW; v.y = 0.10 * Math.sin(u * 3) + 0.05 * u * u * Math.sin(v.z * 8); v.x -= s * 0.03 * Math.max(0, Math.abs(v.z) - 0.33) * 4 * u; }), PAGE, `leaf${S}`);
    }
    // the ribbon is its tongue
    const lick = (l, w0, w1, fork) => swell(new THREE.BoxGeometry(1, 0.014, l, 6, 1, 10).translate(0, 0, l / 2), (v) => { const k = v.z / l, w = lerp(w0, w1, k); v.y += 0.018 * Math.sin(v.x * 3.1) - 0.02 * Math.abs(v.x) + 0.004 * Math.sin(v.z * 90); if (fork) v.z -= l * 0.30 * Math.max(0, k - 0.55) * (1 - Math.abs(v.x) * 2); v.x *= w; }); put(metal, lick(0.34, 0.10, 0.085, false), GUM, 'tail0'); put(metal, lick(0.34, 0.085, 0.07, true), GUM, 'tail1'); books[n] = merged();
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
const INKLING = { ...BASE, kind: 'ink', tint: [0.4, 0.4, 0.5], hp: 8, pace: 0.9, scale: 0.92, size: 0.6, wakeRange: 8.5, near: 1.7, body: 0.6, tall: 1.5, walk: 2.6, turn: 6, poise: 3, dust: 0.4, fx: 'ink', ail: 'poison', edge: 0.6, end: 0.55, sink: 6.4, well: { damage: 11, radius: 1.5, high: 3.0, warn: 0.6 },
  swipe: { damage: 9, reach: 2.2, arc: 1.0, from: 2.2 }, spit: { damage: 8, radius: 1.1, speed: 11, count: 1, from: [3, 15] }, smoke: [[0.05, 0.045, 0.12], [0.03, 0.03, 0.07], [0.09, 0.08, 0.20]] };
const BLOT = { ...INKLING, hp: 19, scale: 1.4, size: 0.85, wakeRange: 10, near: 2.4, body: 0.95, tall: 2.2, walk: 2.3, turn: 4.5, poise: 5, dust: 0.75, well: { damage: 17, radius: 2.3, high: 4.2, warn: 0.7 }, swipe: { damage: 13, reach: 3.1, arc: 1.0, from: 3.0 }, spit: { damage: 9, radius: 1.2, speed: 11.5, count: 3, from: [3.4, 16] } };
let inkModel = null;
function inkBody() {
  if (!inkModel) {
    const names = ['hips', 'chest', 'head', 'jaw', 'mouth_socket', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'], { put, metal, glass, merged } = forge(names), TOOTH = as('horn', [0.72, 0.70, 0.62]), NIB = as('steel', [0.62, 0.45, 0.20]), VANE = as('feather', [0.055, 0.05, 0.13]), SHAFT = as('horn', [0.55, 0.50, 0.42]);
    // it is carved (tools/foes/library.py); the hard parts are put on here: eyes, teeth, pen nibs for claws, and the quills it was written with, stuck in its back
    for (const s of [-1, 1]) put(glass, ball(0.029, s * 0.074, 0.110, 0.172, 1.25, 0.72, 0.7).translate(0, 0, 0), [0.62, 0.72, 0.95], 'head');
    const fang = (list, x, y, z, h, up, b) => put(metal, new THREE.ConeGeometry(0.0085, h, 6).rotateX(up ? 0.12 : Math.PI - 0.12).translate(x, y + (up ? h / 2 : -h / 2), z), TOOTH, b); for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.0195, z = 0.236 - x * x * 11; fang(metal, x, 0.012, z, i % 2 ? 0.075 : 0.05, false, 'head'); fang(metal, x * 0.92, -0.022, z - 0.062, i % 2 ? 0.05 : 0.07, true, 'jaw'); }
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) for (let i = 0; i < 5; i++) { const thumb = i === 4, x = (i - 1.5) * 0.036, l = 0.30 - 0.03 * Math.abs(i - 1.5), at = thumb ? v3(-s * 0.085, -0.175, 0.04) : v3(x * 1.8, -0.05 - l, 0.004), g = new THREE.CylinderGeometry(0.013, 0.0145, 0.045, 10, 1, true).translate(0, -0.02, 0), n = new THREE.CylinderGeometry(0.0155, 0.001, 0.105, 10, 5, true, -1.7, 3.4).translate(0, -0.090, 0); for (const k of [g, n]) put(metal, k.rotateX(thumb ? -0.2 : 0.35).translate(at.x, at.y, at.z), NIB, `hand${S}`); }
    const quill = (x, y, z, l, lean, side) => { const c = new THREE.CatmullRomCurve3([v3(0, -0.06, 0), v3(0, l * 0.4, -0.02), v3(0, l * 0.75, -0.07), v3(0, l, -0.17)]), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, 0, side, 'ZXY')).setPosition(x, y, z); put(metal, sweep(c.getPoints(10), 0.007, v3(1, 0, 0), 6).applyMatrix4(M), SHAFT, 'chest'); for (const q of [-1, 1]) { const pos = [], idx = [], n = 14; for (let i = 0; i <= n; i++) { const t = 0.24 + 0.76 * i / n, p = c.getPoint(t), w = l * 0.13 * Math.sin(Math.min(1, (t - 0.2) * 1.35) * 3.0) + 0.004, cut = i % 5 === 3 ? 0.55 : 1; pos.push(p.x, p.y, p.z, q * w * 0.6 * cut, p.y + w * 0.45, p.z + 0.012, q * w * cut, p.y + w * 0.75, p.z - 0.01); if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k, b = i * 3 + k; idx.push(a, b, a + 1, a + 1, b, b + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(metal, g.applyMatrix4(M), VANE, 'chest'); } };
    for (const [x, y, l, a, b] of [[0, 0.44, 0.62, -0.75, 0], [0.09, 0.38, 0.52, -0.95, -0.35], [-0.10, 0.36, 0.56, -0.95, 0.40], [0.04, 0.24, 0.46, -1.15, -0.15], [-0.05, 0.16, 0.40, -1.3, 0.2], [0.15, 0.24, 0.40, -1.1, -0.65], [-0.16, 0.22, 0.36, -1.1, 0.75]]) quill(x, y, -0.17, l, a, b);
    inkModel = { ...merged(), sculpt: sculpted('ink', names) };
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
const ARMOR = { ...BASE, tint: [0.62, 0.62, 0.62], kind: 'armor', hp: 12, pace: 0.9, scale: 1.0, size: 0.65, wakeRange: 8.5, near: 1.9, body: 0.55, tall: 1.9, walk: 1.9, run: 6.4, turn: 4.5, poise: 6, dust: 0.4, fx: 'gilt', ail: 'bleed', edge: 0.4, dodge: 0, end: 0.35, smoke: [[0.3, 0.3, 0.3]],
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
/** Folded out of the manuscript: see paper.js. What shines through the holes in it is all there is inside. */
function armorBody() {
  if (!armorModel) {
    const { put, glass, merged } = forge(['hips', 'chest', 'head', 'mouth_socket', ...['L', 'R'].flatMap((S) => ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + S))]);
    for (const s of [-1, 1]) put(glass, new THREE.SphereGeometry(0.030, 12, 8).scale(1.35, 0.62, 0.6).rotateY(s * 0.42).rotateZ(-s * 0.16).translate(s * 0.066, 0.166, 0.118), [2.1, 1.0, 0.20], 'head'); put(glass, ball(0.05, 0, 0.08, 0.02), [1.2, 0.55, 0.12], 'chest');
    const { names, glass: lights } = merged(); armorModel = { names, glass: lights, ...paperArmor(names, matchMedia('(pointer: coarse)').matches), metalness: 0, roughness: 0.9 };
  }
  const leg = (s) => ({ [`thigh${s > 0 ? 'L' : 'R'}`]: ['hips', s * 0.105, -0.03, 0], [`shin${s > 0 ? 'L' : 'R'}`]: [`thigh${s > 0 ? 'L' : 'R'}`, 0, -0.45, 0], [`foot${s > 0 ? 'L' : 'R'}`]: [`shin${s > 0 ? 'L' : 'R'}`, 0, -0.44, 0] }), arm = (s, S) => ({ [`arm${S}`]: ['chest', s * 0.275, 0.24, 0], [`fore${S}`]: [`arm${S}`, 0, -0.32, 0], [`hand${S}`]: [`fore${S}`, 0, -0.27, 0] });
  return rig(armorModel, order(armorModel.names, { hips: [null, 0, 0.97, 0], chest: ['hips', 0, 0.36, 0], head: ['chest', 0, 0.41, 0.01], mouth_socket: ['head', 0, 0.1, 0.25], ...arm(1, 'L'), ...arm(-1, 'R'), ...leg(1), ...leg(-1) }));
}
const order = (names, tree) => { if (names.some((n) => !tree[n])) throw new Error('bones'); return tree; };

export class Armor extends Reader {
  constructor(world, spot) { super(armorBody(), spot.mid ? CAPTAIN : ARMOR, world, spot, spot.mid ? { Wake: 2.0, Swipe: 1.15, Chop: 1.5, Lunge: 1.35, Spit: 1.3, Taunt: 1.5, Hit: 0.5, Land: 0.3, Hop: 0.5, Walk: 1, Idle: 1, Death: 1 } : { Wake: 1.6, Swipe: 0.95, Chop: 1.25, Lunge: 1.2, Spit: 1.15, Taunt: 1.4, Hit: 0.5, Land: 0.3, Hop: 0.5, Walk: 1, Idle: 1, Death: 1 }); }
  make() {
    this.now = Object.fromEntries(J.map((n) => [n, [0, 0, 0]])); Object.assign(this.u, { stir: { value: 0 }, gale: { value: v3(0, 0, 0) }, royal: { value: this.c.chop.blast ? 1 : 0 } }); for (const m of this.meshes) if (m.material !== this.glow) papery(m.material, this.u);
  }
  reset() { if (!this.ready) return; super.reset(); this.sit = 1; this.book = 1; this.throwing = 2 + Math.random() * 3; this.stir = 2; this._set(POSES.read, 1); }
  _set(p, k) { for (const n of J) { const a = this.now[n], b = p[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * k; } }
  _launch() { this._stalk(0.3 + Math.random() * 0.6); }
  /** Its sheets come down slowly, and burn on the way. */
  update(dt, ...o) { super.update(dt, ...o); if (this.broken) { const k = this.u.broke; k.value = Math.max(1e-3, this.st * 0.62); this.glow.emissiveIntensity *= 0.5; } }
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
    this.u.stir.value += dt * (1 + Math.min(2, Math.abs(this.speed) * 0.4)); const gale = this.u.gale.value; gale.x = damp(gale.x, clamp(this.speed / 4, -0.4, 1.4), 5, dt); gale.y = damp(gale.y, clamp(this.slide / 3, -1, 1), 5, dt);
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

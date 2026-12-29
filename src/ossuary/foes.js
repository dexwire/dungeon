import * as THREE from 'three';
import { Brass, forge, rig, lathe, wedge } from '../brass.js';
import { sweep, v3 } from '../masonry.js';
import { DARK, HUES, shaded } from './dark.js';
import { wickMesh } from './kit.js';

/**
 * Who lives in the ossuary: hounds of loose bones, and wraiths of candle wax.
 * A hound that is knocked to pieces lies there for a few seconds and then puts itself together again, unless the pieces are burnt first. Fire that lands the last blow burns it at once.
 * A wraith is a flame that grew a body: fire feeds it, and makes it taller, stronger and brighter. Lightning blows it down again.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, G = 15;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), burns = (k) => k === 'fire' || k === 'both' || k === 'burn';
const BASE = { boss: false, ledge: 0, tint: [1, 1, 1], dead: '0.80, 0.72, 0.56', gait: {}, gone: 14, dive: null, spit: null, swipe: null, slam: null, plain: 0, edge: 0.5 };
const IVORY = [0.62, 0.52, 0.37], AGED = [0.36, 0.27, 0.17], DIM = [0.030, 0.022, 0.016], MARROW = [0.55, 2.1, 0.85], GREEN = [[0.45, 1.6, 0.65], [0.02, 0.30, 0.12]];

/** What both do the same: they sink into the dark, and sleep until the owl is near. */
const dweller = (Up) => class extends Up {
  _dark(gather) { Object.assign(this.u, { seen: { value: v3(0.2, 0.2, 0.2) }, char: { value: 0 }, near: { value: gather }, now: { value: 0 } }); for (const m of this.meshes) if (m.material !== this.glow) shaded(m.material, this.u); }
  _plinth() { this.homeYaw = this.c.yaw ?? Math.PI; this.solid = [...this.c.home, 0, -1]; }
  _doze(dt, { alive, flat }) { const c = this.c; if (!alive || this.sealed) return; if (flat < c.wakeRange) this._go('wake', 'Wake'); else if (flat < c.wakeRange * 2 && (this.stir -= dt) < 0) { this.stir = 1.6 + Math.random() * 3; this.twitch = 1; } }
  update(dt, ...o) { this.twitch = Math.max(0, (this.twitch ?? 0) - 1.5 * dt); super.update(dt, ...o); DARK.eye = o[3]; this.u.now.value = this.t % 600; DARK.at(this.target.pos, this.u.seen.value).multiplyScalar(0.85); }
};

// ================================================================ hounds
const HOUND = { ...BASE, kind: 'bonehound', hp: 7, pace: 0.75, scale: 1.12, size: 0.6, wakeRange: 9, near: 1.5, body: 0.6, tall: 1.1, walk: 2.0, run: 6.0, turn: 6.5, poise: 3, dust: 0.4, dodge: 0.4, hop: 2.6, end: 0.9, fx: 'page', ail: null, heap: 1.5, wait: 4.6, share: 0.7,      // heap: how much fire the pieces take; wait: how long they lie there; share: of its health when it gets up
  swipe: { damage: 9, reach: 2.0, arc: 0.9, from: 2.1 }, pounce: { damage: 12, reach: 1.1, from: [2.8, 7.2], air: 0.52, high: 3.6 } };
const CERBER = { ...HOUND, hp: 17, scale: 1.72, size: 0.9, wakeRange: 11, near: 2.2, body: 0.95, tall: 1.8, walk: 1.9, run: 5.8, turn: 5, poise: 5, dust: 0.8, dodge: 0.25, ail: 'bleed', heap: 3, wait: 5.4, swipe: { damage: 14, reach: 2.9, arc: 1.0, from: 3.0 }, pounce: { damage: 16, reach: 1.55, from: [3.6, 8.4], air: 0.6, high: 4.6 } };
const LEG = [0.36, 0.37], models = {}, FRONT = 0.76;
function houndBody(big) {
  if (!models[big]) {
    const heads = big ? ['', '2'] : [''], names = ['chest', 'hips', 'mouth_socket', ...heads.flatMap((h) => [`neck${h}`, `head${h}`, `jaw${h}`]), 'tail0', 'tail1', 'tail2', ...['FL', 'FR', 'BL', 'BR'].flatMap((l) => [`u${l}`, `l${l}`, `p${l}`])], { put, metal, glass, merged } = forge(names), M = (g, c, b, cut) => put(metal, g, c, b, cut);
    const long = (l, r, b, x = 0, z = 0) => { M(new THREE.LatheGeometry([[0, 0.03], [r * 1.5, 0.02], [r * 1.6, -0.03], [r * 0.9, -0.09], [r * 0.75, -l * 0.5], [r * 0.9, -l + 0.08], [r * 1.45, -l + 0.03], [r * 1.3, -l - 0.01], [0, -l - 0.02]].map((p) => new THREE.Vector2(...p)), 9).translate(x, 0, z), IVORY, b); };
    // the spine: a knob for every joint, ribs under the front of it
    for (let i = 0; i < 9; i++) { const z = 0.16 - i * 0.092, y = 0.045 * Math.sin(i / 8 * Math.PI), B = i < 7 ? 'chest' : 'hips', o = i < 7 ? 0 : 0.62; M(ball(0.047, 0, y, z + o, 1, 0.95, 0.95, 8, 6), IVORY, B, () => i); M(new THREE.ConeGeometry(0.020, 0.13, 5).rotateX(-0.5).translate(0, y + 0.075, z + o - 0.02), AGED, B, () => i); }
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = 0.13 - i * 0.075, w = 0.155 + 0.03 * Math.sin(i * 0.7), d = 0.34 - 0.022 * i; M(sweep([v3(0, 0.02, z), v3(s * w * 0.85, -0.02, z + 0.005), v3(s * w, -d * 0.5, z + 0.03), v3(s * w * 0.65, -d * 0.88, z + 0.07), v3(s * 0.03, -d, z + 0.09)], 0.0155, v3(0, 0, 1), 5), i % 2 ? IVORY : AGED, 'chest'); } M(sweep([v3(0, -0.34, 0.24), v3(0, -0.33, 0.06), v3(0, -0.24, -0.24)], 0.024, v3(1, 0, 0), 5), AGED, 'chest');
    for (const s of [-1, 1]) { M(ball(0.10, s * 0.13, -0.02, 0.08, 0.28, 1.35, 0.85), IVORY, 'chest'); M(ball(0.10, s * 0.085, 0.0, 0.0, 0.40, 0.80, 1.45), IVORY, 'hips'); M(new THREE.TorusGeometry(0.055, 0.02, 5, 12).rotateY(1.571).translate(s * 0.11, -0.03, -0.02), AGED, 'hips'); }
    put(glass, ball(0.085, 0, -0.17, 0.02, 0.8, 1.1, 1.4), MARROW, 'chest');      // what holds it together
    for (const h of heads) {
      for (let i = 0; i < 4; i++) M(ball(0.043, 0, 0.055 * i, 0.055 * i, 1, 0.9, 1, 8, 6), IVORY, `neck${h}`, () => i); const H = `head${h}`, J = `jaw${h}`;
      M(ball(0.105, 0, 0.045, -0.01, 0.95, 0.88, 1.15), IVORY, H); M(ball(0.062, 0, 0.005, 0.17, 0.85, 0.72, 2.15), IVORY, H); M(new THREE.ConeGeometry(0.018, 0.17, 5).rotateX(-1.35).translate(0, 0.135, -0.04), IVORY, H); for (const s of [-1, 1]) { M(ball(0.040, s * 0.062, 0.050, 0.070, 0.85, 1, 0.9, 8, 6), DIM, H); put(glass, ball(0.023, s * 0.070, 0.052, 0.088, 1, 1, 1, 8, 6), MARROW, H); M(sweep([v3(s * 0.05, -0.01, 0.13), v3(s * 0.108, 0.0, 0.05), v3(s * 0.085, 0.02, -0.05)], 0.016, v3(0, 1, 0), 5), IVORY, H); M(new THREE.ConeGeometry(0.034, 0.16, 6).rotateX(-0.75).rotateZ(-s * 0.25).translate(s * 0.075, 0.155, -0.065), AGED, H); M(ball(0.014, s * 0.022, 0.012, 0.302, 1, 1, 1, 6, 4), DIM, H); }
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = 0.285 - i * 0.034, t = i === 1 ? 0.075 : 0.036; M(new THREE.ConeGeometry(0.0095, t, 5).rotateX(Math.PI).translate(s * (0.030 + i * 0.0035), -0.030 - t / 2, z), IVORY, H); M(new THREE.ConeGeometry(0.009, t * 0.8, 5).translate(s * (0.028 + i * 0.0035), 0.018 + t * 0.3, z - 0.028), IVORY, J); } for (const s of [-1, 1]) M(sweep([v3(0, -0.012, 0.28), v3(s * 0.032, -0.012, 0.20), v3(s * 0.060, -0.008, 0.07), v3(s * 0.070, 0.045, -0.015)], 0.018, v3(0, 1, 0), 6), AGED, J);
    }
    for (const [t, l] of [['tail0', 3], ['tail1', 3], ['tail2', 4]]) for (let i = 0; i < l; i++) M(ball(0.028 - 0.004 * i - (t === 'tail2' ? 0.006 : 0), 0, 0, -0.035 - i * 0.062, 0.9, 0.9, 1.4, 7, 5), i % 2 ? AGED : IVORY, t, () => i);
    for (const f of ['F', 'B']) for (const S of ['L', 'R']) { const n = f + S; long(LEG[0], f === 'F' ? 0.028 : 0.033, `u${n}`); long(LEG[1], 0.022, `l${n}`); M(ball(0.036, 0, 0, 0, 1, 1, 1, 7, 5), IVORY, `p${n}`); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.026; M(sweep([v3(x * 0.6, 0, 0.01), v3(x, 0.012, 0.06), v3(x * 1.2, -0.02, 0.105)], 0.0105, v3(1, 0, 0), 5), AGED, `p${n}`); M(new THREE.ConeGeometry(0.010, 0.05, 5).rotateX(1.9).translate(x * 1.25, -0.030, 0.128), DIM, `p${n}`); } }
    if (big) for (let i = 0; i < 5; i++) M(new THREE.ConeGeometry(0.026, 0.24 - 0.02 * i, 5).rotateX(-0.6).translate(0, 0.17, 0.12 - i * 0.12), AGED, 'chest');
    models[big] = { ...merged(), metalness: 0, roughness: 0.62 };
  }
  const T = { chest: [null, 0, FRONT, 0.26], hips: ['chest', 0, 0, -0.62] }; for (const [h, x] of big ? [['', 0.11], ['2', -0.11]] : [['', 0]]) { T[`neck${h}`] = ['chest', x, 0.05, 0.17]; T[`head${h}`] = [`neck${h}`, x * 0.5, 0.21, 0.21]; T[`jaw${h}`] = [`head${h}`, 0, -0.055, 0.02]; } T.mouth_socket = ['head', 0, -0.02, 0.28]; T.tail0 = ['hips', 0, 0.03, -0.10]; T.tail1 = ['tail0', 0, 0, -0.20]; T.tail2 = ['tail1', 0, 0, -0.20];
  for (const [f, up, z, x] of [['F', 'chest', 0.07, 0.125], ['B', 'hips', -0.02, 0.11]]) for (const [S, s] of [['L', 1], ['R', -1]]) { T[`u${f}${S}`] = [up, s * x, -0.05, z]; T[`l${f}${S}`] = [`u${f}${S}`, 0, -LEG[0], 0]; T[`p${f}${S}`] = [`l${f}${S}`, 0, -LEG[1], 0]; }
  return rig({ ...models[big] }, T);
}
const DOWN = new Set(['statue', 'pile', 'knit']);                         // while it is in pieces, and while they come together

export class Hound extends dweller(Brass) {
  constructor(world, spot) {
    const big = !!spot.mid; super(houndBody(big), { ...(big ? CERBER : HOUND), home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = 'bonehound'; Object.assign(this.dur, { Wake: 1.25, Knit: 1.15, Idle: 1, Walk: 0.8, Run: 0.46, Bite: big ? 0.95 : 0.8, Pounce: 1.0, Land: 0.32, Hit: 0.42, Hop: 0.62, Taunt: 1.5, Death: 1 });
    this._dark(0.45); this.heads = big ? ['', '2'] : ['']; this.ready = true; this.reset();
  }
  /** Asleep it is a heap on the floor like all the others. */
  reset() { if (!this.ready) return; super.reset(); this.twitch = 0; this.u.stone.value = 0; this.u.char.value = 0; this.flare = this.lids = 0; this.stride = Math.random(); this.crouch = 0; this.gape = 0; this.apart = 3; this.raised = 0; this._pose(1 / 60); this._break(v3(0, 0, 0)); }
  get awake() { return !['statue', 'gone', 'dead'].includes(this.state); }
  get aloftNow() { return this.state === 'fall' || (['pounce', 'hop'].includes(this.state) && this.done); }
  _break(v) { const u = this.u, at = this.at('chest', u.heart.value); u.ground.value = 0; u.carry.value.copy(v); const l = Math.hypot(v.x, v.z), far = l * 1.6 + 0.5; u.stop.value = l > 0.1 ? Math.max(0, far * this.world.solids.sight(at, this._v[1].set(at.x + v.x / l * far, at.y, at.z + v.z / l * far)) - 0.3) : 0; }

  hurt(d, kind) {
    if (!d || this.target.dead > 0) return; const s = this.state; if (s === 'knit' || s === 'pile') {      // only fire is any use now
      this.u.flash.value = Math.max(this.u.flash.value, burns(kind) ? 0.6 : 0.3); if (!burns(kind)) return; this.target.hp -= d * (kind === 'burn' ? 1.6 : 1); if (this.target.hp <= 0) this._ash(); return;
    } this.last = kind; super.hurt(d, kind);
  }
  stun(s) { return DOWN.has(this.state) ? false : super.stun(s); }
  /** The last blow. */
  _fall() { if (burns(this.last)) return this._ash(); this.target.hp = this.c.heap; this.vel.copy(this.mo); this._collapse(); this._go('pile', 'Idle'); }
  _ash() { const whole = !DOWN.has(this.state); this.target.hp = 0; this.target.dead = 1e9; if (whole) this._collapse(); this._go('dead', 'Death'); }
  _collapse() { this._break(this.vel.copy(this.mo).clampLength(0, 7)); this.apart = 1e-3; this.vel.set(0, 0, 0); this.speed = this.slide = 0; this.position.y = 0; this.fell = true; this.rest = Math.random() * 1.2; this.spill = this.u.carry.value.clone().multiplyScalar(0.45); }

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (this.fell) { this.fell = false; const at = this.u.heart.value; fx.kick = Math.max(fx.kick, 0.25 * c.scale); for (let i = 0; i < 40 * c.scale * fx.rich; i++) fx.sparks.add(at.x + rand(0.4), at.y + rand(0.3), at.z + rand(0.4), rand(4), rand(3) + 1.5, rand(4), 0.4 + Math.random() * 0.5, 0.05, i % 2 ? [0.9, 0.75, 0.5] : GREEN[0], i % 2 ? [0.2, 0.14, 0.08] : GREEN[1], { rise: -7, drag: 1 }); this._dust(fx, 14); }
    if (s === 'statue') { this.apart = 3; this._doze(dt, o); return [0, 0]; }
    if (s === 'wake' || s === 'knit') { const k = clamp(this.st / D[s === 'wake' ? 'Wake' : 'Knit'], 0, 1); this.apart = 3 * (1 - k) ** 3; this.lids = k; this._marrow(fx, 3, 0.7); if (k >= 1) { this.apart = 0; this.flare = 1; if (s === 'knit') { this.target.hp = c.hp * c.share; this.raised++; } this._go('taunt', 'Taunt'); this.st = 0.45; this.think = 0.2; } return [0, 0]; }
    if (s === 'pile') {      // the light in it gathers again; nearly there, the bones begin to jump
      const wait = c.wait + this.rest, k = this.st / wait; this.apart = Math.min(3, this.apart + dt); if (Math.random() < dt * (3 + 22 * k * k)) this._marrow(fx, 1, 0.9); if (k > 0.72) this.twitch = Math.max(this.twitch, (k - 0.72) * 1.6); if (this.st > wait) this._go('knit', 'Knit'); return [0, 0];
    }
    if (s === 'dead') { this.apart += dt * (this.apart > 1.4 ? 2.6 : 1.4); this.u.char.value = Math.min(1, this.u.char.value + dt * 1.5); this._fire(fx, dt); if (this.st > c.end) { const at = this._heart(); fx.puffs.burst([at, at.clone().add(v3(0.4, 0.1, 0)), at.clone().add(v3(-0.3, 0.1, 0.3))], [[0.10, 0.09, 0.08], [0.16, 0.13, 0.10]], 0.6 * c.scale, fx.rich); this._go('gone', null); } return [0, 0]; }
    if (s === 'gone') { if (this.apart > 0) { this.apart += dt * 2.6; if (this.st < 1.2) this._fire(fx, dt); if (this.apart > 6.6) { this.apart = 0; this.root.visible = false; } } return [0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; const mine = alive && this.may(), low = h.y < 2.4, circle = !mine || !low || this.think > 0.35; if (alive && this._fidget(dt, fx, flat, off, circle)) return [c.turn, 0];
      if (alive && mine && this.think < 0 && Math.abs(off) < 0.6) { if (flat < c.swipe.from && h.y < 1.4) { this._go('swipe', 'Bite'); return [0, 0]; } if (flat > (h.y > 1.4 ? 0 : c.pounce.from[0]) && flat < c.pounce.from[1] && h.y < c.pounce.high) { this._go('pounce', 'Pounce'); return [0, 0]; } }
      const still = !alive || (!circle && flat < c.near), want = still ? 0 : flat > 6 ? c.run : circle ? c.run * (0.42 + 0.18 * Math.sin(this.t * 1.9)) : c.run * 0.75; return [c.turn, want, flat > 6 || !circle || still ? off : wrap(off + (this.way || 1) * lerp(0.8, 1.8, clamp((5.2 - flat) / 3, 0, 1)))];
    }
    if (s === 'swipe') { const k = this.st / D.Bite; if (!this.done && k >= 0.45) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.5, p, c.ail); } if (k >= 1) { const wait = 0.7 + Math.random() * 0.8; if (alive && flat < 3.4 && Math.random() < 0.6) this._hop(this.heading + Math.PI + rand(0.6), wait * 0.6); else this._stalk(wait); } return [k < 0.38 ? 6 : 0.5, k > 0.32 && k < 0.5 ? clamp((flat - 0.9) * 8, 0, 5) : 0]; }
    if (s === 'pounce') {
      if (!this.done && this.st >= 0.42 * D.Pounce) { this.done = true; this.bit = false; const T = c.pounce.air, x = h.x + Math.sin(hero.heading) * hero.speed * T * 0.5 - p.x, z = h.z + Math.cos(hero.heading) * hero.speed * T * 0.5 - p.z, l = Math.hypot(x, z) || 1, go = Math.min(c.pounce.from[1] + 0.6, Math.max(1.5, l - 0.4)) / T; this.vel.set(x / l * go, G * T / 2, z / l * go); this.speed = 0; if (h.y > 1.4) { const v = Math.sqrt(2 * G * clamp(h.y - 0.1, 1.4, c.pounce.high)), fast = Math.min(12, Math.max(0, l - 0.3) * G / v); this.vel.set(x / l * fast, v, z / l * fast); } }
      else if (this.done) { this.vel.y -= G * dt; const d = this._v[0].copy(h); d.y += 1; if (!this.bit && d.distanceTo(this.target.pos) < c.pounce.reach + 0.2) { this.bit = true; this._strike(hero, fx, c.pounce.damage, () => true, p, c.ail); } if (p.y <= 0.02 && this.vel.y < 0) { this._dust(fx, 18); this._go('land', 'Land'); } } return [this.done ? 0 : 7, 0];
    }
    if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > D.Land) this._stalk(0.8 + Math.random() * 0.8); return [0, 0]; }
    if (s === 'hit') { if (this.st > D.Hit) this._stalk(0.4); return [0, 0]; } if (s === 'fall') { this.vel.y -= G * dt; if (p.y <= 0.02) this._go('land', 'Land'); return [0, 0]; }
    return super._act(dt, o);
  }
  _launch() { this._stalk(0.3); }
  _move(dt, o) { if (DOWN.has(this.state) || !this.awake) { this.pitch = this.roll = 0; this.speed = 0; this.root.rotation.set(0, this.heading, 0, 'YXZ'); return; } super._move(dt, o); }
  _heart() { const a = this.u.heart.value; return v3(a.x + (this.spill?.x ?? 0), 0.25, a.z + (this.spill?.z ?? 0)); }
  _marrow(fx, n, up) { const a = this._heart(); for (let i = 0; i < n; i++) { const q = Math.random() * TAU, r = Math.random() * 1.0 * this.c.scale; fx.sparks.add(a.x + Math.cos(q) * r, 0.1 + Math.random() * 0.3, a.z + Math.sin(q) * r, -Math.cos(q) * r * 1.4, up + Math.random(), -Math.sin(q) * r * 1.4, 0.5 + Math.random() * 0.5, 0.06, ...GREEN, { drag: 1, rise: 0.6 }); } }
  _fire(fx, dt) { const a = this._heart(); DARK.shine(a, HUES.fire, 3.2); for (let n = dt * 130 * fx.rich; n > Math.random(); n--) { const q = Math.random() * TAU, r = Math.random() * 1.1 * this.c.scale; fx.sparks.add(a.x + Math.cos(q) * r, 0.08, a.z + Math.sin(q) * r, rand(0.3), 0.9 + Math.random() * 1.8, rand(0.3), 0.35 + Math.random() * 0.5, Math.random() < 0.25 ? 0.05 : 0.34, [1.75, 0.66, 0.10], [0.60, 0.05, 0.01], { rise: 3, drag: 1.4, grow: 0.5 }); } }

  update(dt, hero, fx, ...o) {
    super.update(dt, hero, fx, ...o); const down = DOWN.has(this.state) || this.apart > 0, u = this.u; u.broke.value = this.apart > 0 ? Math.max(1e-3, this.state === 'statue' || this.state === 'pile' ? this.apart - (this.apart - 0.42) * 0.85 * this.twitch * Math.abs(Math.sin(this.t * 13)) * (this.apart > 1.5 ? 1 : 0) : this.apart) : 0;
    if (down) { for (const m of this.meshes) { m.visible = this.root.visible && m.visible; m.castShadow = false; } if (['pile', 'knit'].includes(this.state) || (this.state === 'wake')) DARK.shine(this._heart(), [0.25, 1.0, 0.45], 0.5 + 0.8 * (this.state === 'pile' ? this.st / this.c.wait : 1)); }
  }
  _pose(dt, hero) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, c = this.c, D = this.dur, k = this.st;
    if (!['pile', 'dead', 'knit'].includes(s) || this.apart <= 0) {
      const v = Math.abs(this.speed), go = clamp(v / 1.2, 0, 1), run = clamp((v - 2.4) / 2.4, 0, 1), air = this.aloftNow; this.stride += v * dt / (c.scale * lerp(0.95, 1.9, run)); this.clock.Walk = this.stride * D.Walk; let low = 0, lean = 0, head = 0, gape = 0.08 + 0.04 * Math.sin(t * 3);
      if (s === 'swipe') { const q = k / D.Bite; low = 0.12 * smoothstep(q, 0, 0.3) * (1 - smoothstep(q, 0.42, 0.6)); head = q < 0.4 ? -0.5 * smoothstep(q, 0, 0.3) : 0.35 * (1 - smoothstep(q, 0.6, 1)); gape = q < 0.45 ? 0.9 * smoothstep(q, 0.1, 0.35) : 0; } else if (s === 'pounce') { low = this.done ? 0 : 0.2 * smoothstep(k, 0, 0.35); gape = this.done ? 0.8 : 0.3; lean = this.done ? clamp(-this.vel.y * 0.07, -0.5, 0.5) : 0; } else if (s === 'taunt') { head = -0.75 * Math.sin(clamp(k / D.Taunt, 0, 1) * Math.PI); gape = 0.8 * Math.sin(clamp(k / D.Taunt, 0, 1) * Math.PI); } else if (s === 'land') low = 0.18 * (1 - k / D.Land); else if (s === 'hit') { low = 0.12; head = -0.4 * Math.sin(t * 24) * 0.4; }
      this.crouch = damp(this.crouch, low, 16, dt); this.gape = damp(this.gape, gape, 18, dt); this.dip = damp(this.dip ?? 0, head, 14, dt); this.leap = damp(this.leap ?? 0, lean, 12, dt); const ph = this.stride * TAU, bound = run * go, bob = 0.05 * Math.sin(ph * (1 + (1 - run))) * go + 0.012 * Math.sin(t * 2.6) * (1 - go), arch = 0.20 * Math.sin(ph + 0.6) * bound; const y = FRONT - this.crouch + bob * 0.6;
      B.chest.position.set(0, y, 0.26); B.chest.rotation.set(this.leap + arch * 0.5 - this.nod * 0.3, this.lag * 0.25, this.tilt * 0.4, 'YXZ'); B.hips.rotation.set(-arch, -this.lag * 0.4 + 0.08 * Math.sin(ph) * go * (1 - run), 0); let look = 0; if (hero && this.awake && !hero.down) look = clamp(wrap(Math.atan2(hero.position.x - this.position.x, hero.position.z - this.position.z) - this.heading), -0.8, 0.8); this.eyes = damp(this.eyes ?? 0, look, 7, dt);
      for (const [i, h] of this.heads.entries()) { const w = this.heads.length > 1 ? (i ? -1 : 1) : 0, beat = w * Math.sin(t * 2.3 + i * 2) * 0.12; B[`neck${h}`].rotation.set(0.10 + this.dip * 0.5 + beat - arch * 0.4 + 0.25 * run, this.eyes * 0.5 + w * 0.22, 0, 'YXZ'); B[`head${h}`].rotation.set(0.12 + this.dip * 0.5 - this.leap - 0.2 * run, this.eyes * 0.5 + w * 0.05, 0.05 * Math.sin(t * 1.7 + i), 'YXZ'); B[`jaw${h}`].rotation.x = this.gape * (w && s === 'taunt' ? 0.8 + 0.3 * w : 1); }
      for (let i = 0; i < 3; i++) B[`tail${i}`].rotation.set((i ? 0.10 : 0.55) - 0.35 * run + 0.10 * Math.sin(t * 3 - i), 0.30 * Math.sin(t * 2.6 - i * 0.8) - this.lag * 0.5, 0);
      for (const f of ['F', 'B']) for (const [S, q] of [['L', 0], ['R', 1]]) {      // a walk on the diagonals, a gallop with the hind legs together
        const F = f === 'F', walk = ph + (q ^ (F ? 0 : 1) ? Math.PI : 0), gal = ph + (F ? 0 : 2.6) + q * 0.5, P = lerp(walk, gal, run > 0.5 ? 1 : 0), reach = lerp(0.20, 0.38, run) * go, up = lerp(0.10, 0.20, run) * go; let z = Math.sin(P) * reach, l = Math.max(0, Math.cos(P)) * up + 0.035; if (air) { z = F ? 0.36 : -0.38; l = 0.22; } const turn = this.leap + arch * 0.5 - (F ? 0 : arch), hy = y - 0.05 + (F ? 0.07 : -0.6) * -Math.sin(this.leap + arch * 0.5), dy = clamp(hy - l, 0.3, 0.72), d = clamp(Math.hypot(dy, z), 0.28, LEG[0] + LEG[1] - 0.008), a = Math.atan2(z, dy), A = Math.acos(clamp((LEG[0] ** 2 + d * d - LEG[1] ** 2) / (2 * LEG[0] * d), -1, 1)), K = Math.PI - Math.acos(clamp((LEG[0] ** 2 + LEG[1] ** 2 - d * d) / (2 * LEG[0] * LEG[1]), -1, 1)), g = F ? -1 : 1;
        B[`u${f}${S}`].rotation.set(-a - g * A - turn, 0, (q ? -1 : 1) * 0.04); B[`l${f}${S}`].rotation.set(g * K, 0, 0); B[`p${f}${S}`].rotation.set(a + g * A - g * K + (air ? 0.7 : 0.5 * Math.max(0, Math.cos(P)) * go), 0, 0);
      }
    }
    this.root.updateMatrixWorld(true); if (DOWN.has(s) || s === 'dead') this.target.pos.copy(this._heart()).setY(0.35); else { this.at('chest', this.target.pos); this.target.pos.y -= 0.05; }
    this.lids = damp(this.lids, s === 'statue' ? 0.04 + 0.6 * this.twitch : s === 'dead' ? 0 : s === 'pile' ? 0.15 + 0.7 * clamp(k / c.wait, 0, 1) : 1, 7, dt); this.flare = Math.max(0, this.flare - 1.8 * dt); this.glow.emissiveIntensity = this.lids * (0.9 + 0.12 * Math.sin(t * 8) + this.flare) * (1 + this.u.flash.value); this.u.fire.value = 0;
  }
}

// ================================================================ candle wraiths
const WRAITH = { ...BASE, kind: 'wraith', hp: 9, pace: 0.95, scale: 0.98, size: 0.6, wakeRange: 8.5, near: 2.1, body: 0.55, tall: 1.9, walk: 2.1, turn: 5, poise: 4, dust: 0.4, dodge: 0, hop: 0, end: 0.7, fx: 'gilt', ail: 'burn', heat: [2.4, 1.2, 0.4], most: 3, grow: 0.24,      // most: how far it can grow; grow: how much taller each step makes it
  swipe: { damage: 9, reach: 2.5, arc: 1.0, from: 2.4 }, spit: { damage: 8, radius: 1.1, speed: 11, from: [3.4, 16] }, flare: { damage: 14, radius: 3.6, warn: 1.1 } };
const PASCHAL = { ...WRAITH, hp: 20, scale: 1.4, size: 0.85, wakeRange: 10.5, near: 2.9, body: 0.8, tall: 2.7, walk: 1.9, turn: 4, poise: 7, dust: 0.7, most: 3, grow: 0.16, swipe: { damage: 13, reach: 3.4, arc: 1.05, from: 3.2 }, spit: { damage: 9, radius: 1.3, speed: 11.5, from: [4, 18] }, flare: { damage: 18, radius: 4.8, warn: 1.2 } };
const WAX = [0.52, 0.42, 0.26], MELT = [0.62, 0.51, 0.32], SCORCH = [0.10, 0.065, 0.035], CROWN = [[0, 0.40, 0], [0.30, 0.42, 0], [-0.30, 0.42, 0], [0.17, 0.46, -0.13], [-0.17, 0.46, -0.13]];      // where its flames stand: the first on its head, the rest on its shoulders
let waxModel = null;
function waxBody() {
  if (!waxModel) {
    const { put, metal, glass, merged } = forge(['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'mouth_socket']), M = (g, c, b, cut) => put(metal, g, c, b, cut), drip = (x, y, z, l, r, b, c = MELT) => { M(new THREE.CylinderGeometry(r * 0.7, r, l, 7).translate(x, y - l / 2, z), c, b); M(ball(r * 1.25, x, y - l, z, 1, 1.3, 1, 7, 6), c, b); };
    // no feet: it has run down into a skirt of old wax
    const g = lathe([[0.80, -0.96], [0.70, -0.93], [0.50, -0.84], [0.40, -0.62], [0.31, -0.36], [0.235, -0.10], [0.20, 0.06], [0, 0.08]], 60), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), low = clamp(-y, 0, 1), f = 1 + low * (0.13 * Math.pow(Math.abs(Math.sin(a * 6 + 1)), 0.6) + 0.07 * Math.sin(a * 11)) + low * low * 0.12 * Math.sin(a * 3); q.setXYZ(i, x * f, y, z * f); } g.computeVertexNormals(); M(g, WAX, 'hips', (x, y, z) => `${Math.floor((Math.atan2(z, x) / TAU + 1) * 7)} ${Math.floor(y / 0.33)}`); for (let i = 0; i < 13; i++) { const a = i * 0.483 * 2.1, r = 0.27 + 0.05 * (i % 3), y = -0.05 - 0.07 * (i % 4); drip(Math.cos(a) * r, y, Math.sin(a) * r, 0.22 + 0.10 * (i % 3), 0.026, 'hips'); } for (let i = 0; i < 9; i++) M(ball(0.10 + 0.05 * (i % 3), Math.cos(i * 0.7) * (0.76 + 0.1 * (i % 2)), -0.95, Math.sin(i * 0.7) * (0.76 + 0.1 * (i % 2)), 1.4, 0.35, 1.4), MELT, 'hips');
    M(lathe([[0, -0.26], [0.19, -0.26], [0.21, -0.10], [0.245, 0.08], [0.27, 0.22], [0.22, 0.31], [0.11, 0.37], [0.085, 0.42], [0, 0.43]], 28).scale(1.15, 1, 0.86), WAX, 'chest', wedge(4, 0.25)); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.3; drip(Math.cos(a) * 0.285, 0.23 - 0.03 * (i % 3), Math.sin(a) * 0.215, 0.13 + 0.09 * (i % 4), 0.024, 'chest'); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) M(sweep([v3(s * 0.02, 0.10 - i * 0.09, 0.205), v3(s * 0.12, 0.13 - i * 0.09, 0.195), v3(s * 0.20, 0.09 - i * 0.09, 0.12)], 0.018, v3(0, 1, 0), 5), SCORCH, 'chest');
    for (const [x, y, z] of CROWN.slice(1)) { const h = y - 0.10 - (z ? 0.18 : 0.14); M(new THREE.CylinderGeometry(0.036, 0.048, h, 9).translate(x, 0.16 + h / 2, z), MELT, 'chest'); drip(x + 0.035, 0.16 + h * 0.8, z + 0.02, h * 0.5, 0.014, 'chest'); M(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 4).translate(x, 0.18 + h, z), SCORCH, 'chest'); }
    // a skull gone soft, with the wax of the candle on it run down over the brow
    M(ball(0.142, 0, 0.15, 0, 0.86, 1.10, 1.0, 20, 14), WAX, 'head', wedge(3)); M(ball(0.088, 0, 0.055, 0.065, 0.80, 1.0, 0.85), WAX, 'head'); for (const s of [-1, 1]) { M(ball(0.043, s * 0.054, 0.140, 0.112, 0.95, 1.35, 0.6), SCORCH, 'head'); put(glass, ball(0.024, s * 0.054, 0.135, 0.130, 1, 1.4, 0.7, 8, 6), [2.6, 1.35, 0.35], 'head'); } M(ball(0.040, 0, 0.020, 0.125, 0.85, 1.65, 0.6), SCORCH, 'head'); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; drip(Math.cos(a) * 0.105, 0.25 - 0.02 * (i % 2), Math.sin(a) * 0.115, 0.08 + 0.05 * (i % 3), 0.017, 'head'); } for (const x of [-0.045, 0.01, 0.05]) drip(x, 0.02, 0.105, 0.10 + x, 0.012, 'head'); M(new THREE.CylinderGeometry(0.062, 0.088, 0.16, 14).translate(0, 0.33, 0), MELT, 'head'); M(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 5).translate(0, 0.43, 0), SCORCH, 'head');
    for (const S of ['L', 'R']) { M(ball(0.075), WAX, `arm${S}`); M(lathe([[0, 0.02], [0.066, 0], [0.060, -0.18], [0.046, -0.40], [0, -0.41]], 12), WAX, `arm${S}`); M(ball(0.052), WAX, `fore${S}`); M(lathe([[0, 0.02], [0.050, 0], [0.050, -0.16], [0.036, -0.42], [0, -0.43]], 12), WAX, `fore${S}`); for (let i = 0; i < 4; i++) { drip(0, -0.06 - i * 0.09, -0.04, 0.12 + 0.05 * (i % 2), 0.014, `fore${S}`); const x = (i - 1.5) * 0.028; M(sweep([v3(x, -0.42, 0.005), v3(x * 1.7, -0.53, 0.035), v3(x * 1.6, -0.65, 0.015)], 0.0125, v3(1, 0, 0), 5), MELT, `fore${S}`); } for (const y of [-0.08, -0.24]) drip(0, y, -0.05, 0.16, 0.017, `arm${S}`); }
    waxModel = { ...merged(), metalness: 0, roughness: 0.42 };
  }
  return rig({ ...waxModel }, { hips: [null, 0, 0.97, 0], chest: ['hips', 0, 0.34, 0], head: ['chest', 0, 0.42, 0.02], armL: ['chest', 0.29, 0.24, 0], foreL: ['armL', 0, -0.41, 0], armR: ['chest', -0.29, 0.24, 0], foreR: ['armR', 0, -0.41, 0], mouth_socket: ['foreL', 0, -0.62, 0.02] });
}
/** How the arms are held: right upper x, z, right elbow, left upper x, z, left elbow, lean, twist. */
const HOLD = { hunch: [-0.6, 0.25, -1.9, -0.6, -0.25, -1.9, 0.85, 0], ready: [-0.75, -0.30, -1.0, -0.75, 0.30, -1.0, 0.10, 0], back: [-2.6, -0.5, -0.5, -0.4, 0.5, -0.9, -0.20, -0.6], lash: [-0.7, 0.25, -0.05, 0.3, 0.6, -0.4, 0.42, 0.75], aim: [0.2, -0.4, -0.8, -2.4, 0.3, -0.9, -0.20, 0.45], hurl: [0.3, -0.5, -0.5, -1.35, 0, -0.05, 0.34, -0.5], spread: [-1.5, -1.25, -0.2, -1.5, 1.25, -0.2, -0.28, 0], reel: [-0.3, -0.9, -0.6, -0.3, 0.9, -0.6, -0.35, 0.2] };

export class Wraith extends dweller(Brass) {
  constructor(world, spot) {
    const big = !!spot.mid; super(waxBody(), { ...(big ? PASCHAL : WRAITH), home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = 'wraith'; Object.assign(this.dur, { Wake: 1.4, Lash: big ? 1.2 : 1.0, Spit: 1.25, Flare: 1.9, Hit: 0.45, Land: 0.3, Taunt: 1.3, Walk: 1, Idle: 1, Hop: 1, Death: 1 });
    this._dark(0.6); this.u.lume = { value: 0 }; for (const m of this.meshes) if (m.material !== this.glow) { const q = m.material, base = q.onBeforeCompile, key = q.customProgramCacheKey(); q.customProgramCacheKey = () => `${key} wax`; q.onBeforeCompile = (s) => { base(s); s.uniforms.lume = this.u.lume; s.uniforms.wick_ = this.u.tip; s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'at_=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>').replace('varying vec3 own_;', 'varying vec3 own_, at_;'); s.fragmentShader = s.fragmentShader.replace('varying vec3 own_;', 'varying vec3 own_, at_; uniform float lume; uniform vec3 wick_;').replace('outgoingLight*=seen;', 'outgoingLight*=seen; { float d=length(at_-wick_), face=clamp(dot(normalize(vViewPosition),normal),0.,1.); outgoingLight+=diffuseColor.rgb*vec3(1.9,.80,.24)*lume*(exp(-d*2.1)*1.5+.10)*(.45+.55*face); }'); }; }
    this.u.tip = { value: v3(0, 0, 0) }; this.flames = wickMesh(CROWN.map(() => [0, -50, 0, 1]), { time: { value: 0 } }, world.kit ? world.px_ ?? (world.px_ = { value: 9 }) : { value: 9 }); this.group.add(this.flames);
    const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.mark = new THREE.Mesh(disc, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float l=length(q); if(l>1.) discard; float e=smoothstep(.90,.95,l)*smoothstep(1.,.98,l)+.5*smoothstep(.05,0.,abs(l-k))+.16*l*l; gl_FragColor=vec4(vec3(2.,.85,.20)*e*(.3+.7*k),1.); }' })); this.mark.visible = false; this.mark.renderOrder = 3; this.mark.position.y = 0.05; this.group.add(this.mark); this.ready = true; this.reset();
  }
  get aloftNow() { return this.state === 'fall'; }
  reset() { if (!this.ready) return; super.reset(); this.twitch = 0; this.u.stone.value = 0; this.grown = this.fed = 0; this.flare = this.lids = 0; this.light = 0; this.arm = [...HOLD.hunch]; this.sunk = 0.42; this.rest = 2 + Math.random() * 3; this.mark.visible = false; this.root.scale.setScalar(this.c.scale); this._pose(1 / 60); }
  /** Reach, health and everything else that goes with its size. */
  get big() { return 1 + this.c.grow * this.fed; }

  hurt(d, kind) {
    if (!d || this.target.dead > 0 || kind === 'burn') return;      // what goes on smouldering on it does it no harm
    if (kind === 'fire') { if (this.state === 'statue') this._go('wake', 'Wake'); const was = Math.floor(this.grown); this.grown = Math.min(this.c.most, this.grown + 0.45 + 0.22 * d); this.target.hp = Math.min(this.c.hp * (1 + 0.28 * this.grown), this.target.hp + d); this.flare = 1; this.u.flash.value = Math.max(this.u.flash.value, 0.35); this.swell = Math.floor(this.grown) > was || this.swell; return; }
    const bolt = kind === 'bolt'; if (bolt) { this.grown = Math.max(0, this.grown - 0.25 - 0.20 * d); this.light *= 0.35; } super.hurt(d * (bolt ? 1.3 : 1), kind);
  }
  stun(s) { this.mark.visible = false; return super.stun(s); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur, K = this.big, G0 = Math.round(this.grown); this.fed = damp(this.fed, this.grown, 5, dt); this.root.scale.setScalar(c.scale * K); this.target.size = c.size * K; if (this.awake && s !== 'wake') this.grown = Math.max(0, this.grown - dt * 0.05);
    if (this.swell) { this.swell = false; const at = this.target.pos; for (let i = 0; i < 50 * fx.rich; i++) { const a = Math.random() * TAU; fx.sparks.add(at.x + Math.cos(a) * 1.4, Math.random() * 0.6, at.z + Math.sin(a) * 1.4, -Math.cos(a) * 2, 2 + Math.random() * 3, -Math.sin(a) * 2, 0.6 + Math.random() * 0.4, 0.22, [2.0, 1.0, 0.2], [0.6, 0.12, 0.01], { rise: 2, drag: 1.5, grow: 0.5 }); } }
    if (s !== 'erupt') this.mark.visible = false;
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { if (this.st > D.Wake) this._stalk(0.5); return [this.st > 0.7 ? 3 : 0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; if (!alive) return [0, 0]; const mine = this.may(); if ((this.wayT -= dt) < 0) { this.wayT = 1.6 + Math.random() * 2; this.way = Math.random() < 0.5 ? -1 : 1; }
      if (this.think < 0 && Math.abs(off) < 0.7) {
        if (mine && this.rest < 0 && G0 >= 1 && flat < c.flare.radius * K * 0.9 && h.y < 2.5) { this._go('erupt', 'Flare'); return [0, 0]; } if (mine && flat < c.swipe.from * K && h.y < 2 * K) { this._go('swipe', 'Lash'); return [0, 0]; }
        if (this.maySpit() && flat > c.spit.from[0] && flat < c.spit.from[1]) { this.spat = 0; this._go('spit', 'Spit'); return [0, 0]; }
      }
      const ring = mine ? c.near * K : 6; if (flat < ring + 1.6) return [c.turn, clamp((flat - ring) * 0.9, -1.4, c.walk), off, (this.way || 1) * 1.1]; return [c.turn, c.walk * (1 + 0.12 * G0), wrap(off + 0.4 * Math.sin(this.t * 0.8))];
    }
    if (s === 'swipe') { const k = this.st / D.Lash; if (!this.done && k >= 0.48) { this.done = true; this._drops(fx, this.at('foreR', this._v[0]), 14); this._strike(hero, fx, c.swipe.damage + 2 * G0, () => flat < c.swipe.reach * K && Math.abs(off) < c.swipe.arc && h.y - p.y < 2 * K, p, 'burn'); } if (k >= 1) this._stalk(0.8 + Math.random() * 0.8); return [k < 0.4 ? 5 : 0.4, k > 0.34 && k < 0.52 ? clamp((flat - 1) * 4, 0, 3.6) : 0]; }
    if (s === 'spit') {
      const k = this.st / D.Spit, n = 1 + Math.min(2, G0) + (c.scale > 1.2 ? 1 : 0); if (k < 0.5) fx.charge('gilt', this.at('mouth_socket', this._v[0]).clone(), k / 0.5, 0.11 * c.scale * K);
      while (this.spat < n && k > 0.52 + this.spat * 0.05) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.24, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; } if (k >= 1) this._stalk(1.1 + Math.random()); return [k < 0.5 ? 6 : 0, 0];
    }
    if (s === 'erupt') {      // spends what it was fed in one burst
      const R = c.flare.radius * K, k = clamp(this.st / c.flare.warn, 0, 1); if (!this.done) { this.mark.visible = true; this.mark.position.set(p.x, 0.05, p.z); this.mark.scale.setScalar(R); this.mark.material.uniforms.k.value = k; this.flare = Math.max(this.flare, k); this.rattle = Math.max(this.rattle, k * 0.7); }
      if (!this.done && k >= 1) { this.done = true; this.mark.visible = false; const at = v3(p.x, 0.5, p.z); fx.explode('gilt', at, R * 0.85, true, 0); this._strike(hero, fx, c.flare.damage, () => Math.hypot(h.x - p.x, h.z - p.z) < R && h.y < 2.6 * K, p, 'burn'); this.grown = Math.max(0, this.grown - 1); this.rest = 6 + Math.random() * 3; } if (this.st > D.Flare) this._stalk(1); return [0, 0];
    }
    if (s === 'hit') { if (this.st > D.Hit) this._stalk(0.5); return [0, 0]; } if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > D.Land) this._stalk(0.4); return [0, 0]; } if (s === 'fall') { this.vel.y -= 14 * dt; if (p.y <= 0.02) this._go('land', 'Land'); return [0, 0]; }
    if (s === 'dead') { if (this.st > c.end) { this._shatter(fx); this._drops(fx, this.target.pos, 40); const at = this.u.tip.value; fx.puffs.burst([at.clone(), at.clone().add(v3(0, 0.3, 0)), this.target.pos.clone()], [[0.20, 0.19, 0.20], [0.28, 0.26, 0.25]], 0.5 * c.scale * K, fx.rich); this._go('gone', null); } return [0, 0]; }
    return super._act(dt, o);
  }
  _launch() { this._stalk(0.4); }
  _drops(fx, at, n) { for (let i = 0; i < n * fx.rich; i++) fx.sparks.add(at.x + rand(0.2), at.y + rand(0.3), at.z + rand(0.2), rand(3), rand(2) + 2, rand(3), 0.5 + Math.random() * 0.5, 0.07, [1.9, 1.1, 0.4], [0.5, 0.18, 0.04], { rise: -8, drag: 0.8 }); }
  update(dt, hero, fx, solids, camera) {
    super.update(dt, hero, fx, solids, camera); this.u.seen.value.multiplyScalar(0.6); const w = this.light, K = this.big * this.c.scale, tip = this.u.tip.value; if (w > 0.02 && this.state !== 'gone') DARK.shine(v3(tip.x, tip.y + 0.2, tip.z), HUES.fire, w * (1.4 + 1.1 * this.fed) * (0.9 + 0.1 * Math.sin(this.t * 17)));
    // its flames, from the wicks on its head and shoulders
    const F = this.flames.geometry.attributes, m = this.bones, v = this._v[4]; this.flames.material.uniforms.time.value = this.t % 600; this.flames.visible = this.state !== 'gone' && this.root.visible; CROWN.forEach(([x, y, z], i) => { (i ? m.chest : m.head).localToWorld(v.set(x, i ? y + 0.02 : 0.52, z)); F.position.setXYZ(i, v.x, v.y, v.z); const on = i ? w * clamp(this.fed * 1.6 - (i > 2 ? 1.2 : 0) + (this.c.scale > 1.2 ? 0.6 : 0.15), 0, 1) : w; F.burn.setXYZW(i, ...HUES.fire, on); F.size.setX(i, (i ? 1.0 : 2.3) * K * (0.8 + 0.35 * this.fed + 0.5 * this.flare)); }); for (const k of ['position', 'burn', 'size']) F[k].needsUpdate = true;
  }
  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, k = this.st, D = this.dur, A = this.arm, q = (n) => k / D[n]; let to = HOLD.ready, fast = 6, sunk = 0;
    if (s === 'statue') { to = HOLD.hunch; sunk = 0.42; } else if (s === 'wake') { to = q('Wake') < 0.35 ? HOLD.hunch : q('Wake') < 0.8 ? HOLD.spread : HOLD.ready; sunk = 0.42 * (1 - smoothstep(q('Wake'), 0.2, 0.75)); } else if (s === 'swipe') { to = q('Lash') < 0.42 ? HOLD.back : q('Lash') < 0.72 ? HOLD.lash : HOLD.ready; fast = q('Lash') < 0.42 ? 8 : 24; } else if (s === 'spit') { to = q('Spit') < 0.5 ? HOLD.aim : q('Spit') < 0.8 ? HOLD.hurl : HOLD.ready; fast = q('Spit') < 0.5 ? 7 : 22; } else if (s === 'erupt') { to = this.done ? HOLD.spread : HOLD.hunch; sunk = this.done ? 0 : 0.25; fast = this.done ? 18 : 5; } else if (['hit', 'fall', 'land'].includes(s)) to = HOLD.reel; else if (s === 'dead') { to = HOLD.hunch; sunk = 0.7 * smoothstep(k, 0, 0.7); fast = 4; }
    for (let i = 0; i < A.length; i++) A[i] = damp(A[i], to[i], fast, dt); this.sunk = damp(this.sunk, sunk, 8, dt); const S = this.sunk, live = s === 'statue' ? 0 : 1, sway = Math.sin(t * 1.5) * live, go = clamp(this.speed / 3, -1, 1), shake = 0.03 * (this.twitch + this.rattle) * Math.sin(t * 55);
    B.hips.position.set(0, 0.97 * (1 - S), 0); B.hips.scale.set(1 + S * 0.55, 1 - S, 1 + S * 0.55); const g = B.hips.scale; B.chest.scale.set(1 / g.x, 1 / g.y, 1 / g.z); B.hips.rotation.set(0.08 * go, 0, 0.04 * sway + shake); B.chest.rotation.set(A[6] + 0.16 * go - this.nod * 0.6, A[7] + this.lag * 0.4 + 0.07 * sway, 0.05 * Math.sin(t * 1.1) * live + this.tilt * 0.5 - shake); B.head.rotation.set(-A[6] * 0.55 - this.nod * 0.4 + (live ? 0 : 0.5), -A[7] * 0.6, 0.10 * Math.sin(t * 0.9) * live); B.armR.rotation.set(A[0] + 0.12 * sway, 0, A[1], 'YXZ'); B.foreR.rotation.set(A[2], 0, 0); B.armL.rotation.set(A[3] - 0.12 * sway, 0, A[4], 'YXZ'); B.foreL.rotation.set(A[5], 0, 0);
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); B.head.localToWorld(this.u.tip.value.set(0, 0.46, 0)); this.flare = Math.max(0, this.flare - 1.4 * dt); this.light = damp(this.light, s === 'statue' ? 0.35 * this.twitch : s === 'wake' ? smoothstep(q('Wake'), 0.15, 0.5) : s === 'dead' ? 0 : 1, s === 'dead' ? 6 : 3, dt); this.u.lume.value = this.light * (0.55 + 0.12 * this.fed + 0.4 * this.flare); this.glow.emissiveIntensity = this.light * (1 + this.flare) * (1 + this.u.flash.value); this.u.fire.value = 0;
  }
}
// an enemy for a level's list of spots: where it lies or stands, which way it looks, who wakes with it, and whether it is one of the big ones
const spot = (kind, make) => (x, z, yaw, team, mid = false) => ({ kind, mid, team, at: [x, z], yaw, make: (world, s) => new make(world, s) });
export const houndAt = spot('bonehound', Hound), waxAt = spot('wraith', Wraith);

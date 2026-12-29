import * as THREE from 'three';
import { Brass, forge, rig } from '../brass.js';
import { as } from '../finish.js';
import { sculpted } from '../sculpt.js';
import { sweep, v3 } from '../masonry.js';
import { NOISE, BANK, HOT, COOL } from './bronze.js';

/**
 * Who works in the foundry: statues that got up before they had cooled, and the hammers.
 * A statue that is still soft swallows most blows, and burns whoever it touches. Lightning sets it: it stands rigid for a moment, and until it has warmed up again it is slow, brittle, and can be broken like any other.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, G = 15;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz).translate(x, y, z);
const BASE = { boss: false, ledge: BANK, tint: [1, 1, 1], dead: '0.80, 0.62, 0.40', gait: {}, dodge: 0.3, hop: 2.4, end: 0.3, gone: 14, dive: null, spit: null, swipe: null, slam: null, fx: 'gilt', ail: 'burn', heat: [2.2, 0.8, 0.15] };
const BRONZE = as('bronze', [0.36, 0.185, 0.070]), GILT = as('gilt', [0.62, 0.36, 0.11]), EMBER = [2.2, 0.62, 0.08];
/** Drops of bronze thrown up round a point. */
export const drops = (fx, p, n, wide, up, size = 0.07) => { for (let i = 0; i < n * fx.rich; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * wide; fx.sparks.add(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r, Math.cos(a) * (0.6 + wide), up * (0.4 + 0.8 * Math.random()), Math.sin(a) * (0.6 + wide), 0.4 + Math.random() * 0.6, size, HOT, COOL, { rise: -9, drag: 0.7 }); } };

/** Lets a material run and glow. u.soft: 0 set .. 1 molten; u.chill: how lately lightning went through it; u.foot, u.high: where the body begins and how tall it is, as the lower parts stay hottest. */
export function molten(m, u) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} molten`;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { soft: u.soft, chill: u.chill, foot: u.foot, high: u.high, now: u.now, only: u.only ?? { value: 0 } });
    s.vertexShader = `uniform float soft, now, foot, high; varying vec3 own; varying float up;\n${s.vertexShader}`.replace('#include <project_vertex>', 'own=position; up=((modelMatrix*vec4(transformed,1.)).y-foot)/high; transformed+=normalize(objectNormal)*soft*(1.-clamp(up,0.,1.))*.035*sin(own.y*13.+own.x*9.+now*4.5);\n#include <project_vertex>');
    s.fragmentShader = `uniform float soft, chill, now, only; varying vec3 own; varying float up; ${NOISE}\n${s.fragmentShader}`.replace('#include <opaque_fragment>', `{ vec2 q=vec2(own.x*1.7+own.z*2.3,own.y*1.9-now*.22*soft); float a=n2(q*2.2)*.6+n2(q*6.1)*.4, v=pow(1.-abs(2.*n2(q*3.1+a)-1.),7.), low=1.-clamp(up,0.,1.), s=soft*mix(1.,step(.25,vColor.r),only), h=s*(.30+1.05*low)+(a-.5)*.75*s, k=smoothstep(.34,.62,h), face=clamp(dot(normalize(vViewPosition),normal),0.,1.);
      outgoingLight=mix(outgoingLight*(1.-.35*(1.-soft)*(1.-only)),mix(vec3(.70,.045,.002),vec3(1.75,.36,.024),clamp(a*1.5-.35+.35*low,0.,1.))*(.40+.6*face),k); outgoingLight+=vec3(1.6,.28,.015)*v*s*(1.-k)*.9+vec3(.30,.85,1.8)*chill*(v*1.6+pow(1.-face,2.)*.5); outgoingLight+=vec3(1.,.13,.0)*v*(1.-soft)*.16*(1.-only); }
      #include <opaque_fragment>`);
  };
}

/** What both do the same: they sleep until the owl is near, stand on whatever floor there is, and splash. */
const smith = (Up) => class extends Up {
  _doze(dt, { alive, flat }) { const c = this.c; if (!alive || this.sealed) return; if (flat < c.wakeRange) this._go('wake', 'Wake'); else if (flat < c.wakeRange * 1.8 && (this.stir -= dt) < 0) { this.stir = 1.4 + Math.random() * 3; this.twitch = 1; } }
  get river() { return this.world.levels[this.world.level]?.bronze; }
  get below() { return this.world.solids.ground(this.position.x, this.position.z, this.position.y); }
  _move(dt, o) {
    super._move(dt, o); const p = this.position, g = this.world.solids.ground(p.x, p.z, p.y); if (!this.awake || this.state === 'wake') return; if (this.aloftNow) { p.y = Math.max(p.y, g); return; } p.y = damp(p.y, g, 14, dt);
    this.gone_ = (this.gone_ ?? 0) + (Math.abs(this.speed) + Math.abs(this.slide)) * dt; if (this.gone_ > 0.8) { this.gone_ = 0; if (p.y < 0.15 && this.river?.wet(p.x, p.z) && this.fx_) this.river.splash(this.fx_, p.x, p.z, 0.4 * this.c.scale); }
  }
  /** Jumps and falls, down to the floor that is there. */
  _air(dt, fx) {
    const s = this.state, p = this.position, v = this.vel, D = this.dur; if (s === 'fall') { v.x *= Math.exp(-2 * dt); v.z *= Math.exp(-2 * dt); v.y -= 14 * dt; if (p.y <= this.below + 0.02 && v.y <= 0) { v.set(0, 0, 0); this._dust(fx, 24); this._go('land', 'Land', 0.12); } return [0, 0]; }
    if (s !== 'hop') return null; const T = 0.5 * D.Hop; if (!this.done && this.st > 0.2 * D.Hop) { this.done = true; v.set(Math.sin(this.hopYaw) * this.c.hop / T, 7 * T, Math.cos(this.hopYaw) * this.c.hop / T); } else if (this.done) { v.y -= 14 * dt; if (p.y <= this.below + 0.02 && v.y < 0) v.set(0, 0, 0); } if (this.st >= D.Hop) { this.speed = 0; this._stalk(this.after); } return [5, 0];
  }
  _launch() { const h = this.prey ?? this.position; this._hop(Math.atan2(h.x - this.position.x, h.z - this.position.z) + rand(0.3), 0.4); }
  update(dt, hero, fx, ...o) { this.fx_ = fx; this.twitch = Math.max(0, (this.twitch ?? 0) - 1.6 * dt); super.update(dt, hero, fx, ...o); }
};

// ================================================================ half-poured statues
const CAST = { ...BASE, kind: 'cast', hp: 9, pace: 0.95, scale: 1.0, size: 0.65, wakeRange: 9, near: 2.0, body: 0.6, tall: 1.9, walk: 2.0, turn: 4.4, poise: 4, dust: 0.4, edge: 0.6, dodge: 0, set: 8, smoke: [[0.4, 0.2, 0.1]],
  swipe: { damage: 10, reach: 2.6, arc: 1.1, from: 2.4 }, spit: { damage: 8, radius: 1.2, speed: 11.5, count: 1, from: [3.6, 16] }, surge: { damage: 11, speed: 9.5, time: 0.6, reach: 1.35, from: [2.8, 7.5] } };
const COLOSSUS = { ...CAST, hp: 21, scale: 1.48, size: 0.95, wakeRange: 11, near: 2.8, body: 0.9, tall: 2.8, walk: 1.8, turn: 3.6, poise: 7, dust: 0.75, swipe: { damage: 15, reach: 3.7, arc: 1.2, from: 3.3 }, spit: { damage: 9, radius: 1.4, speed: 12, count: 3, from: [4, 18] }, surge: { damage: 15, speed: 9.5, time: 0.75, reach: 1.9, from: [3.4, 9] } };
let castModel = null;
function castBody() {
  if (!castModel) {
    // all of it but the sword and what still glows is carved (tools/foes/foundry.py)
    const names = ['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'mouth_socket'], { put, metal, glass, merged } = forge(names), M = (g, c, b, cut) => put(metal, g, c, b, cut);
    for (const [x, y, l, r] of [[-0.13, 0.20, 0.40, 0.045], [0.10, 0.08, 0.28, 0.055], [0.02, 0.32, 0.52, 0.038]]) put(glass, new THREE.SphereGeometry(r * 0.72, 12, 8).scale(1, 0.4, 1).rotateX(-1.0).translate(x, y - 0.04 + 0.545 * (l + 0.10), -0.12 - 0.84 * (l + 0.10)), EMBER, 'chest'); for (const s of [-1, 1]) put(glass, ball(0.0178, s * 0.032, 0.140, 0.0808), [2.4, 0.95, 0.18], 'head');
    // hand and sword came out of the mould in one piece
    { const edge = [[0, 0.052], [0.10, 0.060], [0.24, 0.044], [0.60, 0.050], [0.92, 0.056], [1.10, 0.034], [1.22, 0.001]], g = new THREE.BufferGeometry(), pos = [], idx = []; edge.forEach(([l, w], i) => { for (const [x, y] of [[w, 0], [w * 0.55, 0.013], [0.012, 0.011], [-0.012, 0.011], [-w * 0.55, 0.013], [-w, 0], [-w * 0.55, -0.013], [-0.012, -0.011], [0.012, -0.011], [w * 0.55, -0.013]]) pos.push(y * Math.min(1, w * 25), -0.36 + x, 0.14 + l); if (i) for (let k = 0; k < 10; k++) { const a = (i - 1) * 10 + k, b = (i - 1) * 10 + (k + 1) % 10; idx.push(a, b, a + 10, b, b + 10, a + 10); } }); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); M(f, BRONZE, 'foreR', (x, y, z) => Math.floor(z / 0.3)); for (const s of [-1, 1]) put(glass, box(0.004, 0.012, 0.62, s * 0.010, -0.36, 0.52), EMBER, 'foreR'); }
    M(sweep([v3(0, -0.21, 0.18), v3(0, -0.28, 0.135), v3(0, -0.36, 0.125), v3(0, -0.44, 0.135), v3(0, -0.51, 0.18)], 0.021, v3(1, 0, 0), 9), GILT, 'foreR'); for (const y of [-0.20, -0.52]) M(ball(0.031, 0, y, 0.19), GILT, 'foreR'); M(ball(0.034, 0, -0.36, 0.125, 0.8, 1.3, 1), GILT, 'foreR'); M(new THREE.CylinderGeometry(0.019, 0.019, 0.24, 10).rotateX(1.571).translate(0, -0.36, 0.0), as('leather', [0.16, 0.08, 0.04]), 'foreR'); M(ball(0.036, 0, -0.36, -0.13), GILT, 'foreR');
    castModel = { ...merged(), sculpt: sculpted('cast', names), metalness: 0.8, roughness: 0.36 };
  }
  return rig(castModel, { hips: [null, 0, 0.98, 0], chest: ['hips', 0, 0.34, 0], head: ['chest', 0, 0.42, 0.01], armL: ['chest', 0.31, 0.22, 0], foreL: ['armL', 0, -0.34, 0], armR: ['chest', -0.31, 0.22, 0], foreR: ['armR', 0, -0.34, 0], mouth_socket: ['foreL', 0, -0.50, 0] });
}
/** How the arms are held: right upper x, y, z, right elbow, left upper x, z, left elbow, lean, twist. */
const HOLD = { rest: [-0.15, 0, -0.12, -0.35, -0.1, 0.15, -0.3, 0.22, 0], ready: [-0.55, 0.1, -0.30, -1.15, -0.55, 0.35, -0.95, 0.06, 0.15], back: [-2.5, -0.5, -0.35, -0.75, -0.9, 0.5, -0.7, -0.22, -0.7], cut: [-0.75, 0.35, 0.15, -0.10, 0.2, 0.6, -0.5, 0.42, 0.75], aim: [0.2, 0, -0.4, -0.7, -1.9, 0.5, -1.3, -0.18, 0.4], hurl: [0.4, 0, -0.5, -0.5, -1.5, 0.05, -0.1, 0.32, -0.5], sink: [0.5, 0, -0.7, -0.3, 0.5, 0.7, -0.2, 0.55, 0], reel: [-0.3, 0, -0.9, -0.5, -0.3, 0.9, -0.5, -0.35, 0.2] };
export class Cast extends smith(Brass) {
  constructor(world, spot) {
    const big = spot.mid; super(castBody(), { ...(big ? COLOSSUS : CAST), home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = 'cast'; Object.assign(this.dur, { Wake: big ? 1.7 : 1.4, Hop: 0.95, Spit: big ? 1.6 : 1.3, Cut: big ? 1.35 : 1.1, Set: 0.95, Hit: 0.5, Land: 0.35, Taunt: 1.4, Walk: 1, Idle: 1, Death: 1 });
    Object.assign(this.u, { soft: { value: 1 }, chill: { value: 0 }, foot: { value: 0 }, high: { value: 1.75 * this.c.scale }, now: { value: 0 } }); for (const m of this.meshes) if (m.material !== this.glow) molten(m.material, this.u); this.ready = true; this.reset();
  }
  /** It leans in the back half of its mould, which stays standing there. */
  _plinth() {
    const [x, z] = this.c.home, s = this.c.scale, yaw = this.homeYaw = this.c.yaw ?? Math.PI, half = (p) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a * s, b * s)), 16, Math.PI / 2, Math.PI), g = half([[0.98, 0], [1.04, 0.1], [0.98, 1.1], [0.72, 1.75], [0.40, 2.15], [0.28, 2.05], [0.54, 1.66], [0.72, 1.0], [0.80, 0.12], [0.80, 0]]), m = new THREE.Mesh(g, (Cast.clay ??= new THREE.MeshStandardMaterial({ color: 0x382c27, roughness: 0.95, envMapIntensity: 0.25, side: THREE.DoubleSide }))); m.rotation.y = yaw; m.position.set(x, BANK, z); m.castShadow = m.receiveShadow = true; this.group.add(m);
    for (const y of [0.35, 1.2]) { const t = new THREE.Mesh(new THREE.TorusGeometry((y < 1 ? 1.03 : 0.97) * s, 0.04 * s, 5, 20, Math.PI).rotateX(-Math.PI / 2), (Cast.iron ??= new THREE.MeshStandardMaterial({ color: 0x2c2422, metalness: 0.7, roughness: 0.55 }))); t.rotation.y = yaw; t.position.set(x, BANK + y * s, z); this.group.add(t); } this.solid = [x - Math.sin(yaw) * 0.45 * s, z - Math.cos(yaw) * 0.45 * s, 0.6 * s + 0.5, BANK + 1.9 * s];
  }
  reset() { if (!this.ready) return; super.reset(); this.u.stone.value = 0; this.hard = 0; this.u.soft.value = 0.55; this.u.chill.value = 0; this.flare = this.lids = this.twitch = this.low = 0; this.arm = [...HOLD.rest]; this.rest = 1 + Math.random() * 2; }
  /** Lightning went through it. */
  set() { if (this.target.dead > 0) return; const fresh = this.hard < 1; this.hard = this.c.set; this.u.chill.value = 1; if (!['statue', 'wake'].includes(this.state) && fresh && this.position.y < 0.35) { this.charge = 0; this.speed = 0; this.vel.set(0, 0, 0); this._go('set', 'Set'); } }
  hurt(d, kind) { if (this.target.dead > 0) return; const was = this.hard > 0, bolt = kind === 'bolt' || kind === 'both'; if (bolt && d) this.set(); super.hurt(d * (was ? 1.6 : kind === 'burn' ? 0.3 : bolt ? 0.8 : 0.35), kind); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur, slow = this.hard > 0 ? 0.5 : 1; this.prey = h; const air = this._air(dt, fx); if (air) return air;
    if (this.awake && s !== 'set') { if (this.hard > 0) { this.hard -= dt * (p.y < 0.15 && this.river?.wet(p.x, p.z) ? 5 : 1); if (this.hard <= 0) { this.flare = 1; drops(fx, this.target.pos, 14, 0.4 * c.scale, 2.5); } } else if (Math.random() < dt * 14) { const q = this._v[0].copy(p); q.y += 0.7 * c.scale * Math.random(); drops(fx, q, 1.6, 0.45 * c.scale, 0.8, 0.06); } }
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { this.twitch = Math.max(this.twitch, 0.6 * (1 - this.st / D.Wake)); if (Math.random() < 0.3) drops(fx, p, 2, 0.6 * c.scale, 2); if (this.st > D.Wake) this._stalk(0.5); return [this.st > 0.7 ? 2.2 : 0, this.st > 0.8 ? 1.5 : 0]; }
    if (s === 'set') { if (this.st > D.Set) this._stalk(0.5); return [0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; if (!alive) return [0, 0]; const mine = this.may();
      if (this.think < 0 && Math.abs(off) < 0.6) {
        if (mine && flat < c.swipe.from && h.y < 2) { this._go('swipe', 'Cut'); return [0, 0]; }
        if (mine && this.rest < 0 && !(this.hard > 0) && flat > c.surge.from[0] && flat < c.surge.from[1] && h.y < 1.6) { this._go('lunge', 'Cut'); return [0, 0]; }
        if (!(this.hard > 0) && this.maySpit() && flat > c.spit.from[0] && flat < c.spit.from[1]) { this.spat = 0; this._go('spit', 'Spit'); return [0, 0]; }
      }
      const ring = mine ? c.near : 5.4, want = clamp((flat - ring) * 0.9, -c.walk * 0.6, c.walk) * slow; if (flat < ring + 1.4) return [c.turn * slow, want, off, (this.way || 1) * 0.9 * slow]; if ((this.wayT -= dt) < 0) { this.wayT = 2 + Math.random() * 2; this.way = Math.random() < 0.5 ? -1 : 1; } return [c.turn * slow, want, wrap(off + 0.3 * Math.sin(this.t * 0.9))];
    }
    if (s === 'swipe') {
      const q = this.hard > 0 ? 1.3 : 1, k = this.st / (D.Cut * q); if (!this.done && k >= 0.50) { this.done = true; const soft = !(this.hard > 0); if (soft) drops(fx, this.at('foreR', this._v[0]), 16, 0.3, 2); this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 2, p, soft ? 'burn' : null); }
      if (k >= 1) this._stalk(0.9 + Math.random() * 0.9); return [k < 0.4 ? 5 * slow : 0.4, k > 0.36 && k < 0.52 ? clamp((flat - 1) * 4, 0, 3.6) * slow : 0];
    }
    if (s === 'lunge') {                                                // sinks into itself, then comes across the floor as a wave
      const t0 = 0.6, t = this.st - t0; if (this.st < t0) { if (Math.random() < 0.6) drops(fx, p, 2, 0.8 * c.scale, 1.6); return [6, 0]; }
      if (t < c.surge.time) { drops(fx, p, 5, 0.6 * c.scale, 2.6, 0.09); if (!this.done && flat < c.surge.reach && h.y < 1.5 * c.scale) { this.done = this._strike(hero, fx, c.surge.damage, () => true, p, 'burn') || !!hero.dash; } this.speed = c.surge.speed; return [0.8, c.surge.speed]; } if (t > c.surge.time + 0.45) { this.rest = 4 + Math.random() * 4; this._stalk(0.8 + Math.random()); } return [0, 0];
    }
    if (s === 'spit') {
      const k = this.st / D.Spit, n = c.spit.count; if (k < 0.52) fx.charge('gilt', this.at('mouth_socket', this._v[0]).clone(), k / 0.52, 0.12 * c.scale);
      while (this.spat < n && k > 0.54 + this.spat * 0.05) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.24, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; } if (k >= 1) this._stalk(1 + Math.random() * 1.1); return [k < 0.5 ? 6 : 0, 0];
    }
    if (s === 'dead' && this.st > c.end) { const at = this.target.pos; this._shatter(fx); drops(fx, at, 40, 0.5 * c.scale, 4); fx.explode('gilt', at, 1.2 * c.scale, false, 0); this._go('gone', null); return [0, 0]; }
    return super._act(dt, o);
  }
  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, k = this.st, D = this.dur, A = this.arm, hard = this.hard > 0, U = this.u; let to = HOLD.ready, fast = hard ? 4 : 7, low = 0;
    if (s === 'statue') to = HOLD.rest; else if (s === 'wake') to = k < D.Wake * 0.55 ? HOLD.rest : HOLD.ready; else if (s === 'swipe') { const q = k / (D.Cut * (hard ? 1.3 : 1)); to = q < 0.44 ? HOLD.back : q < 0.72 ? HOLD.cut : HOLD.ready; fast = q < 0.44 ? 8 : 26; } else if (s === 'spit') { const q = k / D.Spit; to = q < 0.5 ? HOLD.aim : q < 0.78 ? HOLD.hurl : HOLD.ready; fast = q < 0.5 ? 7 : 22; } else if (s === 'lunge') { to = HOLD.sink; low = k < 0.6 ? k / 0.6 : k < 0.6 + this.c.surge.time ? 1 : 1 - (k - 0.6 - this.c.surge.time) / 0.45; } else if (['hit', 'fall', 'land', 'dead'].includes(s)) to = HOLD.reel;
    this.low = damp(this.low, low, 12, dt); const still = s === 'set' ? 0 : 1; if (still) for (let i = 0; i < A.length; i++) A[i] = damp(A[i], to[i], s === 'statue' && k < 0.1 ? 1e3 : fast, dt); const life = s === 'statue' ? 0 : still, sway = Math.sin(t * 1.7) * life * (hard ? 0.4 : 1), go = clamp(this.speed / 3, -1, 1), sink = this.low, run = (hard || !life ? 0 : 1);
    B.hips.position.set(0, 0.98 - 0.50 * sink + 0.025 * sway, 0); B.hips.scale.set(1 + 0.40 * sink + 0.03 * run * Math.sin(t * 2.3), 1 - 0.48 * sink, 1 + 0.40 * sink - 0.03 * run * Math.sin(t * 2.3)); B.hips.rotation.set(0.05 * go, 0, 0.012 * this.twitch * Math.sin(t * 60) + this.tilt * 0.3); const g = B.hips.scale; B.chest.scale.set(1 / g.x, 1 / g.y, 1 / g.z);
    B.chest.rotation.set(A[7] + 0.14 * go - this.nod * 0.7, A[8] + this.lag * 0.4 + 0.05 * sway, 0.05 * Math.sin(t * 1.3) * life + this.tilt * 0.5); B.head.rotation.set(-A[7] * 0.6 - this.nod * 0.4 + (s === 'statue' ? 0.35 : 0), -A[8] * 0.7, s === 'statue' ? -0.15 : 0.08 * sway);
    B.armR.rotation.set(A[0], A[1], A[2], 'YXZ'); B.foreR.rotation.set(A[3], 0, 0); B.armL.rotation.set(A[4] + 0.10 * sway, 0, A[5], 'YXZ'); B.foreL.rotation.set(A[6], 0, 0);
    U.now.value = t % 600; U.foot.value = this.position.y; U.chill.value = Math.max(0, U.chill.value - dt * (s === 'set' ? 0.7 : 1.4)); U.soft.value = damp(U.soft.value, s === 'dead' ? U.soft.value : hard ? 0 : s === 'statue' ? 0.5 + 0.3 * this.twitch : 1, hard ? 9 : 2.5, dt);
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); this.target.pos.y += 0.05 * this.c.scale; this.lids = damp(this.lids, s === 'statue' ? 0.12 + 0.7 * this.twitch : s === 'dead' ? 0 : hard ? 0.4 : 1, 6, dt); this.flare = Math.max(0, this.flare - 1.8 * dt); this.glow.emissiveIntensity = this.lids * (1 + 0.1 * Math.sin(t * 7) + this.flare) * (1 + U.flash.value); U.fire.value = 0;
  }
}

// ================================================================ living hammers
const HAMMER = { ...BASE, kind: 'hammer', hp: 8, pace: 0.8, scale: 0.98, size: 0.55, ledge: BANK, wakeRange: 8.5, near: 1.9, body: 0.5, tall: 1.6, walk: 2.9, turn: 6.5, poise: 3, dust: 0.45, dodge: 0.45, hop: 2.8, edge: 0.9, ail: null, smoke: [[0.2, 0.2, 0.22]], slam: { damage: 11, radius: 1.55, ahead: 1.35, from: 2.3 }, leap: { damage: 10, reach: 1.1, high: 4.4, from: [3, 9] } };
const SLEDGE = { ...HAMMER, hp: 20, scale: 1.55, size: 0.9, wakeRange: 10.5, near: 2.7, body: 0.8, tall: 2.5, walk: 2.5, turn: 5, poise: 6, dust: 0.8, dodge: 0.2, slam: { damage: 17, radius: 2.7, ahead: 2.1, from: 3.4 }, leap: { damage: 15, reach: 1.6, high: 5.5, from: [4, 11] } };
const LONG = 1.28; let hammerModel = null;
function hammerBody() {
  if (!hammerModel) {
    const names = ['haft', 'chest', 'jaw', 'mouth_socket'], { put, glass, merged } = forge(names); put(glass, box(0.21, 0.052, 0.02, 0, -0.086, 0.431), [1.3, 0.30, 0.03], 'chest'); for (const s of [-1, 1]) { put(glass, ball(0.027, s * 0.082, 0.044, 0.452, 1.35, 0.72, 0.7), [2.4, 1.0, 0.2], 'chest'); put(glass, ball(0.047, s * 0.134, 0.01, 0, 0.42, 1, 1), EMBER, 'chest'); }
    hammerModel = { ...merged(), sculpt: sculpted('hammer', names), metalness: 0.75, roughness: 0.36 };
  }
  return rig(hammerModel, { haft: [null, 0, 0.05, 0], chest: ['haft', 0, LONG, 0], jaw: ['chest', 0, -0.12, 0.40], mouth_socket: ['chest', 0, -0.05, 0.5] });
}
export class Hammer extends smith(Brass) {
  constructor(world, spot) { const big = spot.mid; super(hammerBody(), { ...(big ? SLEDGE : HAMMER), home: spot.at, yaw: spot.yaw }, world); this.group.name = this.kind = 'hammer'; Object.assign(this.dur, { Wake: big ? 1.3 : 1.0, Hop: big ? 0.9 : 0.75, Slam: big ? 1.9 : 1.45, Leap: 0.55, Land: big ? 1.0 : 0.75, Hit: 0.5, Taunt: 1.2, Walk: 1, Idle: 1, Death: 1 }); this.ready = true; this.reset(); }
  /** Asleep it leans on an anvil. */
  _plinth() {
    const [x, z] = this.c.home, s = this.c.scale, yaw = this.homeYaw = this.c.yaw ?? Math.PI, g = new THREE.Group(), iron = (Hammer.iron ??= new THREE.MeshStandardMaterial({ color: 0x2b2a30, metalness: 0.85, roughness: 0.42 })), wood = (Hammer.wood ??= new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: 0.9 })); const add = (q, m) => { const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o); };
    add(new THREE.CylinderGeometry(0.40, 0.46, 0.5, 12).translate(0, 0.25, 0), wood); add(box(0.32, 0.12, 0.50, 0, 0.56, 0), iron); add(box(0.19, 0.18, 0.22, 0, 0.68, 0), iron); add(box(0.27, 0.17, 0.72, 0, 0.85, 0), iron); add(new THREE.ConeGeometry(0.10, 0.42, 10).rotateX(Math.PI / 2).translate(0, 0.86, 0.56), iron); g.scale.setScalar(s); this.base = [x - Math.sin(yaw) * 0.75 * s, z - Math.cos(yaw) * 0.75 * s]; g.position.set(this.base[0], BANK, this.base[1]); g.rotation.y = yaw + Math.PI / 2; this.group.add(g); this.solid = [...this.base, 0.42 * s + 0.5, BANK + 0.95 * s];
  }
  get aloftNow() { return this.state === 'fall' || (['hop', 'pounce'].includes(this.state) && this.done); }
  reset() { if (!this.ready) return; super.reset(); this.u.stone.value = 0; this.flare = this.lids = this.twitch = this.spin = this.bounce = this.gape = 0; this.pose = [-0.42, 0]; this.rest = 1 + Math.random() * 2; this.stuck = 0; }
  hurt(d, kind) { super.hurt(d * (this.stuck > 0 ? 1.4 : 1), kind); }
  _blow(fx, hero, h, at, damage, radius) { const p = this.position; this.landed = true; fx.kick = Math.max(fx.kick, 0.35 * this.c.scale); fx.explode('gilt', at, radius * 0.55, this.c.scale > 1.2, 0); this._dust(fx, 22, at); for (let i = 0; i < 26 * fx.rich * this.c.scale; i++) { const a = Math.random() * TAU, q = 2 + Math.random() * 5; fx.sparks.add(at.x, at.y + 0.1, at.z, Math.cos(a) * q, 1 + Math.random() * 3.5, Math.sin(a) * q, 0.4 + Math.random() * 0.4, 0.055, HOT, COOL, { rise: -9, drag: 0.8 }); } if (this.river?.wet(at.x, at.z)) this.river.splash(fx, at.x, at.z, 1.4 * this.c.scale); return this._strike(hero, fx, damage, () => Math.hypot(h.x - at.x, h.z - at.z) < radius && h.y - p.y < 1.0, at, null); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur; this.prey = h; this.stuck -= dt; const air = this._air(dt, fx); if (air) return air;
    if (s === 'statue') { this._doze(dt, o); return [0, 0]; }
    if (s === 'wake') { this.twitch = Math.max(this.twitch, 0.7 * (1 - this.st / D.Wake)); if (this.st > D.Wake) this._launch(); return [this.st > 0.5 ? 3 : 0, 0]; }
    if (s === 'stalk') {
      this.think -= dt; this.rest -= dt; if (!alive) return [0, 0]; const mine = this.may(); if (this._fidget(dt, fx, flat, off, false)) return [c.turn, 0];
      if (mine && this.think < 0 && Math.abs(off) < 0.5) { if (flat < c.slam.from && h.y < 1.6) { this._go('chop', 'Slam'); return [0, 0]; } if ((this.rest < 0 || h.y > 1.6) && flat > (h.y > 1.6 ? 0 : c.leap.from[0]) && flat < c.leap.from[1]) { this.bit = false; this._go('pounce', 'Leap'); return [0, 0]; } }
      const ring = mine ? c.near : 4.8, hopping = 0.35 + 1.3 * Math.max(0, Math.sin(this.bounce)); if (flat < ring + 1.2) return [c.turn, clamp((flat - ring) * 1.4, -1.6, 2) * hopping, off, (this.way || 1) * 1.7 * hopping]; return [c.turn, c.walk * hopping, wrap(off + 0.4 * Math.sin(this.t * 1.2))];
    }
    if (s === 'chop') {
      const k = this.st / D.Slam; if (!this.done && k >= 0.44) { this.done = true; this.stuck = 0.5 * D.Slam; const at = this._v[0].set(p.x + Math.sin(this.heading) * c.slam.ahead, p.y + 0.1, p.z + Math.cos(this.heading) * c.slam.ahead).clone(); if (this._blow(fx, hero, h, at, c.slam.damage, c.slam.radius)) hero.knock.multiplyScalar(1.4); } if (k >= 1) this._stalk(0.6 + Math.random() * 0.8); return [k < 0.32 ? 6 : 0, k > 0.12 && k < 0.40 ? clamp((flat - c.slam.ahead) * 3, -1, 3.4) : 0];
    }
    if (s === 'pounce') {                                               // throws itself, end over end, at the owl on the floor or in the air
      if (!this.done && this.st >= D.Leap) { this.done = true; const up = h.y > 1.6, v = up ? Math.sqrt(2 * G * clamp(h.y + 0.4 - p.y, 1.4, c.leap.high)) : 5.4, T = up ? v / G : 2 * v / G, x = h.x + Math.sin(hero.heading) * hero.speed * T * 0.5 - p.x, z = h.z + Math.cos(hero.heading) * hero.speed * T * 0.5 - p.z, l = Math.hypot(x, z) || 1, go = Math.min(13, l / T); this.vel.set(x / l * go, v, z / l * go); this.speed = 0; }
      else if (this.done) { this.vel.y -= G * dt; const d = this._v[0].copy(h); d.y += 1; if (!this.bit && d.distanceTo(this.target.pos) < c.leap.reach + 0.2) { this.bit = true; if (this._strike(hero, fx, c.leap.damage, () => true) && h.y > 1.2) hero.plummet(); } if (p.y <= this.below + 0.02 && this.vel.y < 0) { this.vel.set(0, 0, 0); this.rest = 3 + Math.random() * 3; this.stuck = D.Land; const at = this._v[0].copy(p).clone(); at.y += 0.1; this._blow(fx, hero, h, at, this.bit ? 0 : c.slam.damage * 0.8, c.slam.radius * 0.85); this._go('land', 'Land'); } } return [this.done ? 0 : 8, 0];
    }
    if (s === 'land') { if (this.st > D.Land) this._stalk(0.5 + Math.random() * 0.6); return [0, 0]; }
    if (s === 'dead' && this.st > c.end) { this._shatter(fx); this._go('gone', null); return [0, 0]; }
    return super._act(dt, o);
  }
  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, D = this.dur, k = this.st, P = this.pose; let lean = 0, up = 0, fast = 12, tip = 0, gape = 0.12 + 0.08 * Math.sin(t * 5);
    if (s === 'statue') { lean = -0.42; gape = 0; } else if (s === 'wake') { lean = k < D.Wake * 0.5 ? -0.42 : 0; } else if (s === 'stalk' || s === 'taunt') { const v = Math.hypot(this.speed, this.slide), was = this.bounce; this.bounce += dt * (4.6 + 1.4 * Math.min(3, v)); if (Math.floor(this.bounce / TAU) !== Math.floor(was / TAU)) { this.clock.Walk += 0.5; this.bounce %= TAU; } up = 0.26 * Math.max(0, Math.sin(this.bounce)) * Math.min(1, 0.35 + v * 0.4); lean = 0.16 * Math.sin(this.bounce + 0.8) + 0.05 * this.speed; }
    else if (s === 'chop') { const q = k / D.Slam; lean = q < 0.34 ? -0.75 : q < 0.80 ? 1.50 : 0; fast = q < 0.34 ? 9 : q < 0.80 ? 42 : 7; up = q > 0.22 && q < 0.44 ? 0.55 * Math.sin((q - 0.22) / 0.22 * Math.PI) : 0; gape = q < 0.44 ? 1 : 0; } else if (s === 'pounce') { if (!this.done) { lean = -0.6; up = -0.02; gape = 1; } else { this.spin += dt * 15; tip = this.spin; } } else if (s === 'land') { lean = k < D.Land * 0.6 ? 1.45 : 0; fast = k < 0.1 ? 60 : 8; } else if (['hit', 'fall'].includes(s)) lean = -0.5 + 0.2 * Math.sin(k * 30); else if (s === 'dead') lean = -0.3 - k; if (s === 'hop' && this.done) lean = 0.3;
    if (s !== 'pounce') this.spin = 0; P[0] = damp(P[0], lean, fast, dt); P[1] = damp(P[1], up, 22, dt); const r = tip ? tip : P[0] - this.nod * 0.8; B.haft.rotation.set(r, 0.10 * Math.sin(t * 2.1) * (s === 'statue' ? 0 : 1) + this.lag * 0.5, this.tilt * 0.8 + 0.02 * this.twitch * Math.sin(t * 60) - 0.06 * this.slide); const y = 0.05 + P[1]; if (tip) B.haft.position.set(0, 0.7 - Math.cos(r) * 0.7 + 0.05, -Math.sin(r) * 0.7); else B.haft.position.set(0, y, 0); B.chest.rotation.set(s === 'chop' && this.done ? 0 : 0.10 * Math.sin(this.bounce + 1.5), 0.12 * Math.sin(t * 1.3), 0); this.gape = damp(this.gape, gape, 14, dt); B.jaw.rotation.set(0.7 * this.gape, 0, 0); B.jaw.position.y = -0.12 - 0.05 * this.gape;
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); this.lids = damp(this.lids, s === 'statue' ? 0.10 + 0.8 * this.twitch : s === 'dead' ? 0 : 1, 7, dt); if (['chop', 'pounce'].includes(s) && !this.done) this.flare = 0.9; this.flare = Math.max(0, this.flare - 1.8 * dt); this.glow.emissiveIntensity = this.lids * (1 + 0.1 * Math.sin(t * 7) + this.flare) * (1 + this.u.flash.value); this.u.fire.value = 0;
  }
}
const spot = (kind, C) => (x, z, yaw, team, mid = false) => ({ kind, mid, team, at: [x, z], yaw, make: (w, s) => new C(w, s) });
export const castAt = spot('cast', Cast), hammerAt = spot('hammer', Hammer);

import * as THREE from 'three';
import { Gargoyle } from './gargoyle.js';
import { Lion, LION } from './guards.js';

/** The half-boss of the crypt: a guardian lion as tall as a gate, in plain grey stone with jade fire inside. */
export const GREAT = {
  ...LION, boss: true, hp: 50, pace: 0.8, scale: 2.6, ledge: 1.0, plinth: 4.6, size: 1.5, wakeRange: 15, near: 4.3, body: 1.75, tall: 2.9,
  tint: [0.50, 0.50, 0.53], dead: '1.10, 1.10, 1.13', plain: 0.94, edge: 0.4, heat: [0.08, 0.75, 0.42], fx: 'bile', smoke: [[0.28, 0.27, 0.29], [0.19, 0.19, 0.21], [0.22, 0.29, 0.26]], end: 0.9, dust: 1.7, poise: 8, gone: 16,
  roam: 15.6,                                                          // how far he goes from his plinth: he keeps to his den
  walk: 2.3, run: 6, turn: 3, hop: 4, dodge: 0.12,
  swipe: { damage: 13, reach: 4.7, arc: 0.8, from: 4.7 }, swat: { damage: 12, reach: 4.6, arc: 1.5 },
  stomp: { damage: 21, radius: 3.2 }, wave: { damage: 13, speed: 10, far: 13, leap: 7 },      // jump over the wave, or leave the ground some other way
  pounce: { damage: 18, reach: 2.5, from: [6, 13], air: 0.85, high: 7.5 }, charge: { damage: 20, speed: 13, time: 1.5, reach: 1.9 }, spit: { damage: 10, radius: 1.2, speed: 12, count: 3 }, roar: { damage: 8, half: 0.55, speed: 16, far: 24, rest: 5 },
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const STIR = 1.5;                                                       // seconds of grinding stone before he breaks loose

export class StoneLion extends Lion {
  kind = 'greatlion'; name = 'Stone lion';
  static async load(url, stone, world) { return new StoneLion(await Gargoyle.fetch(url), stone, { ...GREAT, home: world.spawns.den, face: world.starts.crypt }, world); }

  constructor(gltf, stone, c, world) {
    super(gltf, stone, c, world); this.may = () => true; this.waves = []; this.risen = this.intro = false; this.seal(true);
    this.glow.emissive.setRGB(0.25, 1, 0.62);
    const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(disc, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: 1 }, k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        // a bright front with a ragged tail of cracks behind it
        fragmentShader: 'varying vec2 q; uniform float r,k; void main(){ float l=length(q), d=(1.-l)*r; if(d<0.) discard; float a=atan(q.x,q.y), crack=pow(abs(sin(a*23.+sin(l*r*2.1)*1.6)),14.)+pow(abs(sin(a*9.+2.+sin(l*r*1.3)*2.)),20.); float e=smoothstep(0.,.10,d)*exp(-d*3.2)+crack*.4*exp(-d*.75)*smoothstep(.1,.4,d); gl_FragColor=vec4(vec3(.22,1.5,.85)*e*k,1.); }',
      })); m.visible = false; m.frustumCulled = false; m.position.y = 0.07; this.group.add(m); return m;
    });
  }

  // ---------------------------------------------------------------- the same handles as the ghost's
  get awake() { return super.awake && this.state !== 'stir'; }
  /** While this is true the game shows his entrance and the owl holds still. */
  get entering() { return this.intro; }
  /** Beaten, and broken to pieces. */
  get beaten() { return this.state === 'gone'; }

  /** The small ones are down: he breaks loose. */
  rise() { if (this.risen) return; this.risen = this.intro = true; this.shown = 0; this.seal(false); this._go('stir'); }
  /** Cut his entrance short. */
  skip() { if (!this.intro) return; if (['stir', 'wake'].includes(this.state)) { this.u.stone.value = 0; this._launch(); } this.intro = false; }
  /** After the owl falls: back on his plinth, whole again, and awake as soon as the owl comes near. */
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this._still(); this.reset(); }
  /** Off the board without a fight. */
  clear() { this._still(); this.risen = true; this.target.dead = 1e9; this.target.awake = false; this.root.visible = false; this._go('gone', null); }
  _still() { this.intro = false; this.waves.length = 0; for (const m of this.rings) m.visible = false; }

  /** Where the camera should be during his entrance: how much it counts (0..1), where it stands and what it looks at. */
  shot(hero, out) {
    const t = this.shown, sin = Math.sin(this.homeYaw), cos = Math.cos(this.homeYaw), [x, z] = this.c.home, side = hero.x > x ? 1 : -1, k = smoothstep(t, 0.2, 2.6), b = this.state === 'stir' || this.state === 'wake' ? 0 : smoothstep(this.st + (this.state === 'pounce' ? 0 : 1), 0, 1.1);
    const far = lerp(lerp(8.5, 6.6, k), 12.5, b), off = side * lerp(lerp(3.6, 1.8, k), 5, b); out.w = smoothstep(t, 0, 0.7) * (this.state === 'taunt' ? 1 - smoothstep(this.st, this.dur.Taunt - 0.6, this.dur.Taunt) : 1);
    out.eye.set(x + sin * far + cos * off, lerp(lerp(2.6, 1.3, k), 2.4, b), z + cos * far - sin * off); out.look.copy(this.target.pos); out.look.y += lerp(1.1, 0.4, b); return out;
  }

  hurt(d, kind) {
    if (this.intro || !this.risen) return; if (['charge', 'slam'].includes(this.state) || this.guard > 0) this.hurtSum = 0;      // nothing stops him once he has started, short of a stun
    super.hurt(this.state === 'daze' ? d * 1.5 : d, kind); if (this.state === 'hit') this.guard = 4;
  }

  // ---------------------------------------------------------------- behaviour
  update(dt, hero, fx, solids, camera) {
    this.guard = (this.guard ?? 0) - dt; if (this.intro) this.shown += dt; super.update(dt, hero, fx, solids, camera); this._waves(dt, hero, fx);
  }

  _move(dt, o) {
    super._move(dt, o); const p = this.position, [x, z] = this.c.home, a = p.x - x, b = p.z - z, l = Math.hypot(a, b), R = this.c.roam; this.held = l > R; this.out = Math.hypot(o.h.x - x, o.h.z - z) > R + 1.6;
    if (this.held && this.awake) { p.x = x + a / l * R; p.z = z + b / l * R; }
  }

  _pick(flat, low, high) {
    const r = Math.random(), was = this.plan;
    if (this.out) return (this.plan = 'spit');                            // he does not follow an owl out of the den
    if (!low) {                                                           // up at him if he is within reach, or down with him
      const can = [high < this.c.pounce.high && flat < this.c.pounce.from[1] && 'pounce', this.hoarse < 0 && flat < this.c.roar.far * 0.8 && 'roar', 'spit'].filter((k) => k && k !== was); return (this.plan = can.length > 1 && r < 0.45 ? can[1] : can[0] ?? 'spit');
    }
    let n = flat < this.c.swipe.from ? (r < 0.36 ? 'Swat' : r < 0.70 ? 'Bite' : 'slam') : flat < 6 ? (r < 0.5 ? 'slam' : 'close') : flat < this.c.pounce.from[1] ? (r < 0.40 ? 'charge' : r < 0.72 ? 'pounce' : r < 0.88 ? 'slam' : 'spit') : r < 0.7 ? 'charge' : 'spit';
    if (n === was) n = flat < this.c.swipe.from ? (n === 'slam' ? 'Bite' : 'slam') : n === 'charge' ? 'pounce' : 'charge';      // never the same thing twice running
    return (this.plan = n);
  }

  _act(dt, o) {
    const { hero, fx, h, p, dx, dz, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'gone') return [0, 0];
    if (s === 'stir') {
      this.rattle = 0.5 + this.st; if (Math.random() < 0.5) this._dust(fx, 3); fx.kick = Math.max(fx.kick, 0.12 + 0.12 * this.st); if (this.st > STIR) this._go('wake', 'Wake', 0.1); return [0, 0];
    }
    if (s === 'stalk') {
      this.think -= dt; const low = h.y < 3; if (this.intro) { this.intro = false; this.think = 0.4; }      // first of all: while his entrance lasts nobody is there to fight
      if (!alive) { this._clip('Idle'); return [c.turn, 0]; }
      if (this._fidget(dt, fx, flat, off, false)) return [c.turn, 0];
      if (this.think < 0 && low && flat < 4.6 && Math.abs(off) > 1.5) { this.plan = 'slam'; this._go('slam', 'Stomp', 0.15); return [2, 0]; }      // someone at his tail
      if (this.think < 0 && (Math.abs(off) < 0.6 || (!low && flat < 2.5))) {
        const n = this._pick(flat, low, h.y);
        if (n === 'Bite' || n === 'Swat') this._go('swipe', n, 0.14); else if (n === 'slam') this._go('slam', 'Stomp', 0.16); else if (n === 'pounce') this._go('pounce', 'Pounce', 0.16);
        else if (n === 'charge') { this.runs = this.fierce ? 1 : 0; this._go('paw', 'Paw', 0.2); } else if (n === 'roar') this._go('roar', 'Taunt', 0.16); else if (n === 'spit') { this.spat = 0; this._go('spit', 'Taunt', 0.16); } else this.think = 0.5;
        return [c.turn, 0];
      }
      // prowls around the owl, a few strides off, first one way and then the other
      const ring = 7, close = this.plan === 'close' || this.think < 0.15, goal = close ? c.near : ring, away = flat - goal, want = away > 5 ? c.run : c.walk * (1.15 + 0.35 * Math.sin(this.t * 1.7));
      const aim = away > 2.5 || close ? off : wrap(off + (this.way || 1) * clamp(1.45 - away * 0.35, 0.5, 2)); this._clip(this.speed > 3.6 ? 'Run' : this.speed > 0.3 || want ? 'Walk' : 'Idle');
      return [c.turn, close && away < 0 ? 0 : want, aim];
    }
    if (s === 'swipe') {
      const swat = this.clip === 'Swat', a = swat ? c.swat : c.swipe, k = this.st / D[this.clip];
      if (!this.done && k >= 0.43) { this.done = true; this._strike(hero, fx, a.damage, () => flat < a.reach && Math.abs(off) < a.arc && h.y - p.y < 2.6); if (swat) this._dust(fx, 10); }
      if (k >= 1) this._stalk(0.7 + Math.random() * 0.7); return [k < 0.36 ? 4 : 0.4, k > 0.32 && k < 0.46 ? Math.min(6, Math.max(0, (flat - 3) * 7)) : 0];
    }
    if (s === 'slam') {
      const k = this.st / D.Stomp;
      if (!this.done && k >= 0.55) {
        this.done = true; const at = new THREE.Vector3(p.x + Math.sin(this.heading) * 1.4, 0, p.z + Math.cos(this.heading) * 1.4); fx.kick = Math.max(fx.kick, 1.1); this._dust(fx, 50, at); this.landed = true;
        if (!hero.down && Math.hypot(h.x - at.x, h.z - at.z) < c.stomp.radius && h.y < 2) this._strike(hero, fx, c.stomp.damage, () => true, at); this._wave(at, c.wave.far); if (this.fierce) this._wave(at, c.wave.far, 0.55);
      }
      if (k >= 1) this._stalk(0.9 + Math.random() * 0.7); return [k < 0.45 ? 2.4 : 0, 0];
    }
    if (s === 'paw') { this.last = null; if (Math.random() < 0.4) this._dust(fx, 2); if (this.st > (this.fierce ? 0.8 : 1) * D.Paw) { this._go('charge', 'Run', 0.12); this.bit = false; } return [this.st < D.Paw * 0.72 ? 5 : 0.6, 0]; }
    if (s === 'charge') {
      const a = c.charge, gone = this.last ? Math.hypot(p.x - this.last.x, p.z - this.last.z) / Math.max(this.lastDt, 1e-3) : 99; (this.last ??= new THREE.Vector3()).copy(p); this.lastDt = dt; this._dust(fx, 2);
      const nx = p.x + Math.sin(this.heading) * 1.3, nz = p.z + Math.cos(this.heading) * 1.3; if (!this.bit && Math.hypot(h.x - nx, h.z - nz) < a.reach && h.y < 2.6) { this.bit = true; this._strike(hero, fx, a.damage, () => true); }
      if (this.st > 0.3 && gone < this.speed * 0.45 && !this.bit && !this.held) { this.speed = -3; fx.kick = Math.max(fx.kick, 1.2); this._dust(fx, 60); this.landed = true; this.hurtSum = 0; this._go('daze', 'Daze', 0.06); return [0, 0]; }      // straight into a wall
      if (this.st > a.time || this.held) { if (this.runs > 0 && alive) { this.runs--; this._go('paw', 'Paw', 0.2); this.st = D.Paw * 0.45; } else this._go('land', 'Land', 0.12); this.skid = 1; }
      return [0.5, a.speed];
    }
    if (s === 'daze') { if (this.st > D.Daze) this._stalk(0.5); return [0, 0]; }
    if (s === 'spit') {                                                   // a roar with fire in it, for an owl that stays up or far off
      const t0 = 0.52 * D.Taunt, n = c.spit.count + (this.fierce ? 2 : 0); if (this.st < t0) fx.charge('bile', this.at('mouth_socket', this._v[0]).clone(), this.st / t0, 0.24);
      while (this.spat < n && this.st > t0 + this.spat * 0.16) { this._spit(hero); const q = this.shots.at(-1), a = (this.spat - (n - 1) / 2) * 0.22, x = q.v.x; q.v.x = x * Math.cos(a) + q.v.z * Math.sin(a); q.v.z = q.v.z * Math.cos(a) - x * Math.sin(a); this.spat++; }
      if (this.st >= Math.max(D.Taunt, t0 + n * 0.16 + 0.2)) this._stalk(0.8 + Math.random() * 0.6); return [3, 0];
    }
    if (s === 'wake' && this.intro && this.st > D.Wake) { this.leap = Math.min(Math.max(flat - 6, 3.8), 8); this._launch(); return [0, 0]; }
    if (s === 'pounce') {
      if (this.intro && !this.done) { (this.aimAt ??= new THREE.Vector3()).set(p.x + dx / (flat || 1) * this.leap, 0, p.z + dz / (flat || 1) * this.leap); o = { ...o, hero: { hurt: () => false, down: true, heading: 0, speed: 0 }, h: this.aimAt }; }
      const r = super._act(dt, o); if (this.state === 'land') { fx.kick = Math.max(fx.kick, 1); this.landed = true; this._dust(fx, 30); this._wave(p, this.intro ? 5 : c.wave.leap, 0, this.intro ? 0 : c.wave.damage); } return r;
    }
    if (s === 'land') { this.vel.set(0, 0, 0); this.speed *= Math.exp(-3 * dt); if (this.st > D.Land * 1.4) { if (this.intro) this._go('taunt', 'Taunt', 0.15); else this._stalk(0.7 + Math.random() * 0.6); } return [0, 0]; }
    if (s === 'dead' && !this.done) { this.done = true; this.waves.length = 0; for (const m of this.rings) m.visible = false; }
    return super._act(dt, o);
  }

  // ---------------------------------------------------------------- the wave his paws send through the floor
  _wave(at, far, wait = 0, damage = this.c.wave.damage) { const m = this.rings.find((q) => !this.waves.some((w) => w.m === q)); if (m) this.waves.push({ m, x: at.x, z: at.z, r: 1.2, far, wait, damage, hit: !damage }); }

  _waves(dt, hero, fx) {
    const c = this.c.wave, h = hero.position;
    for (const w of this.waves) {
      if ((w.wait -= dt) > 0) continue; const was = w.r; w.r += c.speed * dt; const k = 1 - smoothstep(w.r, w.far * 0.55, w.far), d = Math.hypot(h.x - w.x, h.z - w.z), u = w.m.material.uniforms;
      w.m.visible = w.r < w.far; w.m.position.x = w.x; w.m.position.z = w.z; w.m.scale.set(w.r, 1, w.r); u.r.value = w.r; u.k.value = 0.25 + 1.0 * k;
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283; fx.sparks.add(w.x + Math.sin(a) * w.r, 0.1, w.z + Math.cos(a) * w.r, Math.sin(a) * 2, 1.2 + Math.random() * 2, Math.cos(a) * 2, 0.35 + Math.random() * 0.4, 0.2, [0.22, 0.24, 0.23], [0.05, 0.06, 0.06], { drag: 2, grow: 1.2, rise: -3 }); }
      if (!w.hit && d > was - 0.45 && d < w.r + 0.35 && w.r < w.far) { if (h.y < 0.55) { w.hit = true; this._strike(hero, fx, w.damage, () => true, this._v[4].set(w.x, 0, w.z)); } }
    }
    if (this.waves.some((w) => w.r >= w.far)) this.waves = this.waves.filter((w) => w.r < w.far || ((w.m.visible = false)));
  }
}

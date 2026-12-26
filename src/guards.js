import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Gargoyle, FOE } from './gargoyle.js';
import { Squire } from './ghost.js';
import { Spider } from './spider.js';

const { clamp, lerp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A small gargoyle: the boss's body at about half the size, quick and fragile. It swipes on the ground and dives from the air. */
const IMP = {
  ...FOE, boss: false, hp: 5, scale: 0.60, ledge: 0.75, plinth: 1.15, wakeRange: 9, size: 0.5, tint: [0.66, 0.68, 0.74], dead: '1.10, 1.12, 1.20',
  walk: 3.0, strafe: 2.0, dodge: 0.45, hop: 2.4, turn: 5, fly: 6, near: 1.35, body: 0.6, tall: 1.2, hover: 4.6, height: [1.7, 0.5],
  swipe: { damage: 7, reach: 1.75, arc: 1.1, from: 1.8, combo: 0.35 }, slam: null, spit: null, dive: { damage: 9, reach: 1.15, speed: 12 },
  poise: 2, rubble: 34, dust: 0.45,
};
/** A guardian lion in jade-grey stone. It stays on the ground: gallops in, circles, bites, and pounces from a few metres off. */
export const LION = {
  ...IMP, hp: 6, scale: 1.0, ledge: 0.5, plinth: 1.35, size: 0.55, tint: [0.74, 0.74, 0.74], dead: '0.98, 1.10, 1.03', plain: 0.5, heat: [3.0, 1.7, 0.4], fx: 'fire',
  walk: 1.7, run: 4.8, hop: 2.2, turn: 5, near: 1.5, body: 0.75, tall: 1.2, gait: { Walk: 0.95, Run: 3.6 },
  swipe: { damage: 8, reach: 2.0, arc: 0.9, from: 2.1 }, pounce: { damage: 11, reach: 1.15, from: [2.6, 6.8], air: 0.55 }, dive: null, color: 0x35463d,
};
/** The middle sizes: slower to fall, harder to stagger, longer in the arm. The gargoyle also spits fire from the air. */
const MID = {
  imp: { ...IMP, hp: 12, scale: 0.86, ledge: 0.8, plinth: 1.65, size: 0.7, wakeRange: 11, near: 1.9, body: 0.8, tall: 1.5, hover: 5.4, height: [1.9, 0.6], poise: 4, rubble: 54, dust: 0.7,
    swipe: { damage: 10, reach: 2.4, arc: 1.1, from: 2.5, combo: 0.5 }, dive: { damage: 13, reach: 1.4, speed: 13.5 }, spit: { damage: 9, radius: 1.2, speed: 10 } },
  lion: { ...LION, hp: 14, scale: 1.45, ledge: 0.6, plinth: 1.95, size: 0.8, wakeRange: 11, near: 2.1, body: 1.05, tall: 1.6, walk: 1.8, run: 5.4, poise: 4, rubble: 54, dust: 0.75,
    swipe: { damage: 12, reach: 2.8, arc: 0.9, from: 2.9 }, pounce: { damage: 15, reach: 1.55, from: [3.4, 8], air: 0.62 } },
};
const G = 15, FIERCE = new Set(['swipe', 'pounce', 'aim', 'dive', 'slash', 'lance', 'volley', 'climb', 'drop']);

const SPITTERS = 2;                                                     // how many more may spit fire from further off
const ATTACKERS = 2;                                                    // how many may go for the owl at the same time

class Imp extends Gargoyle { kind = 'imp'; }

export class Lion extends Gargoyle {
  kind = 'lion';
  get aloftNow() { return this.state === 'fall' || (['pounce', 'hop'].includes(this.state) && this.done); }

  _launch() { this._go('pounce', 'Pounce', 0.15); }                     // straight off the plinth once it has woken

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'stalk') {
      this.think -= dt; const mine = alive && this.may(), low = h.y < 2.4, circle = !mine || !low || this.think > 0.4;
      if (alive && this._fidget(dt, fx, flat, off, circle)) return [c.turn, 0];
      if (alive && mine && this.think < 0 && Math.abs(off) < 0.6) {
        if (flat < c.swipe.from && h.y < 1.4) { this._go('swipe', 'Bite', 0.12); return [0, 0]; }
        if (flat > c.pounce.from[0] && flat < c.pounce.from[1] && h.y < 2) { this._go('pounce', 'Pounce', 0.15); return [0, 0]; }
      }
      const far = flat > 6.2, still = !alive || (circle ? !this.way : flat < c.near), want = still ? 0 : far ? c.run : circle ? c.walk * (1.25 + 0.45 * Math.sin(this.t * 1.9)) : c.walk * 1.8;      // prowls in bursts, first one way and then the other
      const clip = still ? 'Idle' : this.speed > 2.6 ? 'Run' : 'Walk'; if (clip !== this.clip) { this.clip = clip; this.fade = 0.2; }
      if (this.w.Run > 0.5) this.clock.Walk = this.clock.Run / D.Run * D.Walk;                     // footfalls stay in step between the two
      return [c.turn, want, far || !circle || still ? off : wrap(off + this.way * lerp(0.7, 1.75, clamp((5.5 - flat) / 3, 0, 1)))];
    }
    if (s === 'swipe') {
      const k = this.st / D.Bite;
      if (!this.done && k >= 0.43) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.4); }
      if (k >= 1) { const wait = 0.9 + Math.random(); if (alive && flat < 3.5 && Math.random() < 0.6) this._hop(this.heading + Math.PI + (Math.random() - 0.5), wait * 0.6); else this._stalk(wait); }
      return [k < 0.36 ? 6 : 0.5, k > 0.32 && k < 0.46 ? Math.min(4.5, Math.max(0, (flat - 0.9) * 8)) : 0];
    }
    if (s === 'pounce') {
      const at = 0.5 * D.Pounce;
      if (!this.done && this.st >= at) {                                // leaps at where the owl is heading, so a dash or a jump gets clear
        this.done = true; this.bit = false; const T = c.pounce.air, x = h.x + Math.sin(hero.heading) * hero.speed * T * 0.5 - p.x, z = h.z + Math.cos(hero.heading) * hero.speed * T * 0.5 - p.z, l = Math.hypot(x, z) || 1, go = Math.min(c.pounce.from[1] + 0.6, Math.max(1.5, l - 0.5)) / T;
        this.vel.set(x / l * go, G * T / 2 - p.y / T, z / l * go); this.speed = 0;
      } else if (this.done) {
        this.vel.y -= G * dt; const d = this._v[0].copy(h); d.y += 1; if (!this.bit && d.distanceTo(this.target.pos) < c.pounce.reach + 0.2) { this.bit = true; this._strike(hero, fx, c.pounce.damage, () => true); }
        if (p.y <= 0.02 && this.vel.y < 0) { this._dust(fx, 26); this._go('land', 'Land', 0.08); }
      }
      return [this.done ? 0 : 7, 0];
    }
    if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > D.Land) this._stalk(1 + Math.random()); return [0, 0]; }
    if (s === 'hit' && this.st > D.Hit) { this._stalk(0.7); return [0, 0]; }
    if (s === 'fall') { this.vel.y -= G * dt; if (p.y <= 0.02) this._go('land', 'Land', 0.1); return [0, 0]; }
    return super._act(dt, o);                                           // the statue, waking, hopping, roaring and falling apart are the same as his
  }
}

/** The enemies of one level that stand between the owl and whatever comes next. */
export class Guards {
  static async fetch() { const [imp, lion] = await Promise.all(['assets/imp.glb', 'assets/lion.glb'].map((u) => Gargoyle.fetch(u))); return { imp, lion }; }

  /** The spiders of a level need no model files, so they can hang there from the first frame. Give them to the constructor as `made`. */
  static hang(world, spots) { return spots.filter((s) => s.kind === 'spider').map((s) => new Spider(world, s.at, s.mid, s.lamp)); }

  /** spots: [{ kind, mid, team, at: [x, z] }]. A team wakes together. face: the point their plinths are turned to. */
  constructor(world, models, spots, face, made = []) {
    this.quiet = 99; this.world = world; this.sealed = false;
    this.list = spots.map(({ kind, mid, team, at }, i) => {
      if (kind === 'glass') return this._glass(at, team, i);
      if (kind === 'spider') { const g = made.shift(); g.team = team; g.may = () => FIERCE.has(g.state) || this.busy < ATTACKERS; g.maySpit = () => this.list.filter((m) => m.state === 'spit').length < SPITTERS; return g; }
      const L = kind === 'lion', src = models[kind], scene = clone(src.scene);
      scene.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });      // each one flashes and turns to stone by itself
      const g = new (L ? Lion : Imp)({ scene, animations: src.animations }, world.stone, { ...(mid ? MID[kind] : L ? LION : IMP), home: at, face }, world), big = mid ? 0.4 : 1;
      if (!L) for (const [b, k] of [['head', 0.22], ['hand_L', 0.2], ['hand_R', 0.2]]) g.bones[b].scale.setScalar(1 + k * big);      // big head and hands on a small body
      g.group.name = kind; g.team = team; g.may = () => FIERCE.has(g.state) || this.busy < ATTACKERS; return g;
    });
  }

  /** Glass knights leave their windows when everyone else is down, or when the owl has gone past them. */
  _glass(at, team, i) {
    const g = new Squire(this.world, at, i % 2 ? { blue: 'teal', violet: 'blue', ruby: 'violet' } : { blue: 'ruby', teal: 'violet' }); g.group.name = 'glass'; g.team = team;
    g.may = () => FIERCE.has(g.state) || this.busy < ATTACKERS; g.called = (hero) => hero.position.z > at[1] + 2 || (hero.position.z > at[1] - 16 && this.list.every((m) => m.kind === 'glass' || m.target.dead > 0)); return g;
  }

  /** On the level the owl is not in, nobody wakes or can be aimed at. */
  seal(on) { this.sealed = on; for (const g of this.list) g.seal(on); }
  show(on) { for (const g of this.list) g.group.visible = on; }
  get left() { return this.list.filter((g) => g.sealed || g.hidden || g.target.dead <= 0).length; }

  /** Everyone back on their plinths. */
  reset() { for (const g of this.list) g.reset(); this.quiet = 99; }
  /** All of them beaten already, for starting further on. */
  clear() { for (const g of this.list) { g.target.dead = 1e9; g.root.visible = false; g._go('gone', null); } }
  /** After the owl falls: whoever still stood goes back to stone, and those already beaten stay beaten. */
  retry() { for (const g of this.list) if (g.target.dead <= 0 || g.hidden) g.reset(); this.quiet = 99; }

  update(dt, hero, fx, solids, camera, foe) {
    this.busy = this.list.filter((g) => FIERCE.has(g.state)).length;
    for (const g of this.list) {
      g.update(dt, hero, fx, solids, camera); if (FIERCE.has(g.state) && g.st === 0) this.busy++;
      if (g.slept && g.state === 'wake') for (const m of this.list) if (m.team === g.team && m.state === 'statue') { m._go('wake', 'Wake', 0.1); m.wait = m.kind === 'spider' ? 0.25 + Math.random() * 0.7 : 0; }      // by sight or by a blow; chandeliers come down one after another
      g.slept = g.state === 'statue';
    }
    // they keep out of each other's way
    const up = this.list.filter((g) => g.awake && g.state !== 'wake'), n = up.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = up[i].position, b = up[j].position, x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z), q = up[i].c.body + up[j].c.body + 0.25; if (l >= q || l < 1e-4 || Math.abs(a.y - b.y) > 1.3) continue;
      const k = (q - l) / l * 0.5 * Math.min(1, 10 * dt); a.x -= x * k; a.z -= z * k; b.x += x * k; b.z += z * k; this.world.confine(a, 0.5, 1.2); this.world.confine(b, 0.5, 1.2);
    }
    this.quiet = this.list.some((g) => g.awake || g.state === 'dead') ? 0 : this.quiet + dt;
    if (foe) { if (foe.returned) { foe.returned = false; this.reset(); } foe.seal(this.left > 0); }
  }
}

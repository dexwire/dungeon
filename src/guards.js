import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Gargoyle, FOE } from './gargoyle.js';

const { clamp, lerp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** A small gargoyle: the boss's body at about half the size, quick and fragile. It swipes on the ground and dives from the air. */
const IMP = {
  ...FOE, boss: false, hp: 6, scale: 0.60, ledge: 0.75, plinth: 1.15, wakeRange: 7, size: 0.5, tint: [0.66, 0.68, 0.74],
  walk: 2.5, turn: 5, fly: 6, near: 1.35, body: 0.6, tall: 1.2, hover: 4.6, height: [1.7, 0.5],
  swipe: { damage: 7, reach: 1.75, arc: 1.1, from: 1.8, combo: 0.35 }, slam: null, spit: null, dive: { damage: 9, reach: 1.15, speed: 12 },
  poise: 2, rubble: 34, dust: 0.45,
};
/** A guardian lion in jade-grey stone. It stays on the ground: gallops in, circles, bites, and pounces from a few metres off. */
const LION = {
  ...IMP, hp: 8, scale: 1.0, ledge: 0.5, plinth: 1.35, size: 0.55, tint: [0.74, 0.74, 0.74], dead: '1.24, 1.40, 1.31', plain: 0.5, heat: [3.0, 1.7, 0.4], fx: 'fire',
  walk: 1.5, run: 4.8, turn: 5, near: 1.5, body: 0.75, tall: 1.2, gait: { Walk: 0.95, Run: 3.6 },
  swipe: { damage: 8, reach: 2.0, arc: 0.9, from: 2.1 }, pounce: { damage: 11, reach: 1.15, from: [2.6, 6.8], air: 0.55 }, dive: null, color: 0x35463d,
};
const G = 15, FIERCE = new Set(['swipe', 'pounce', 'aim', 'dive']);

// Where they wait when the world does not say: [x, z] in pairs, lions then small gargoyles, in the order they are met. A group is two pairs and wakes together.
const SPOTS = [[-3, 7], [3, 7], [-7, 3.4], [7, 3.4], [-3, -6.8], [3, -6.8], [-6.6, -4], [6.6, -4]], GROUP = 4;
const ATTACKERS = 2;                                                    // how many may go for the owl at the same time

class Imp extends Gargoyle { kind = 'imp'; }

class Lion extends Gargoyle {
  kind = 'lion';
  get aloftNow() { return this.state === 'fall' || (this.state === 'pounce' && this.done); }

  _launch() { this._go('pounce', 'Pounce', 0.15); }                     // straight off the plinth once it has woken

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur;
    if (s === 'stalk') {
      this.think -= dt; const mine = alive && this.may(), low = h.y < 2.4, circle = !mine || !low || this.think > 0.5;
      if (alive && mine && this.think < 0 && Math.abs(off) < 0.6) {
        if (flat < c.swipe.from && h.y < 1.4) { this._go('swipe', 'Bite', 0.12); return [0, 0]; }
        if (flat > c.pounce.from[0] && flat < c.pounce.from[1] && h.y < 2) { this._go('pounce', 'Pounce', 0.15); return [0, 0]; }
      }
      this.side ??= Math.random() < 0.5 ? -1 : 1;
      const far = flat > 6.2, still = !alive || (!circle && flat < c.near), want = still ? 0 : far ? c.run : circle ? c.walk : c.walk * 1.5;
      const clip = still ? 'Idle' : this.speed > 2.6 ? 'Run' : 'Walk'; if (clip !== this.clip) { this.clip = clip; this.fade = 0.2; }
      if (this.w.Run > 0.5) this.clock.Walk = this.clock.Run / D.Run * D.Walk;                     // footfalls stay in step between the two
      return [c.turn, want, far || !circle || still ? off : wrap(off + this.side * lerp(0.7, 1.75, clamp((5.5 - flat) / 3, 0, 1)))];
    }
    if (s === 'swipe') {
      const k = this.st / D.Bite;
      if (!this.done && k >= 0.43) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.4); }
      if (k >= 1) this._stalk(0.9 + Math.random());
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
    return super._act(dt, o);                                           // statue, waking and falling apart are the same as his
  }
}

/** The small enemies that stand between the owl and the boss. */
export class Guards {
  /** world.spawns.guards may hold the spots; see SPOTS for the order. */
  static async load(world) {
    const [imp, lion] = await Promise.all(['assets/imp.glb', 'assets/lion.glb'].map((u) => Gargoyle.fetch(u)));
    return new Guards(world, imp, lion);
  }

  constructor(world, imp, lion) {
    this.quiet = 99;
    this.list = (world.spawns?.guards ?? SPOTS).map((home, i) => {
      const L = i % 4 < 2, src = L ? lion : imp, scene = clone(src.scene);
      scene.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });      // each one flashes and turns to stone by itself
      const g = new (L ? Lion : Imp)({ scene, animations: src.animations }, world.stone, { ...(L ? LION : IMP), home }, world);
      if (!L) for (const [b, k] of [['head', 1.22], ['hand_L', 1.2], ['hand_R', 1.2]]) g.bones[b].scale.setScalar(k);      // big head and hands on a small body
      g.group.name = g.kind; g.team = Math.floor(i / GROUP); g.may = () => FIERCE.has(g.state) || this.busy < ATTACKERS; return g;
    });
  }

  get left() { return this.list.filter((g) => g.target.dead <= 0).length; }

  /** Everyone back on their plinths. */
  reset() { for (const g of this.list) g.reset(); this.quiet = 99; }
  /** After the owl falls: whoever still stood goes back to stone, and those already beaten stay beaten. */
  retry() { for (const g of this.list) if (g.target.dead <= 0) g.reset(); this.quiet = 99; }

  update(dt, hero, fx, solids, camera, foe) {
    this.busy = this.list.filter((g) => FIERCE.has(g.state)).length;
    for (const g of this.list) {
      g.update(dt, hero, fx, solids, camera); if (FIERCE.has(g.state) && g.st === 0) this.busy++;
      if (g.slept && g.state === 'wake') for (const m of this.list) if (m.team === g.team && m.state === 'statue') m._go('wake', 'Wake', 0.1);      // by sight or by a blow
      g.slept = g.state === 'statue';
    }
    // they keep out of each other's way
    const up = this.list.filter((g) => g.awake && g.state !== 'wake'), n = up.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = up[i].position, b = up[j].position, x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z), q = up[i].c.body + up[j].c.body + 0.25; if (l >= q || l < 1e-4 || Math.abs(a.y - b.y) > 1.3) continue;
      const k = (q - l) / l * 0.5 * Math.min(1, 10 * dt); a.x -= x * k; a.z -= z * k; b.x += x * k; b.z += z * k;
    }
    this.quiet = this.list.some((g) => g.awake || g.state === 'dead') ? 0 : this.quiet + dt;
    if (foe) { if (foe.returned) { foe.returned = false; this.reset(); } foe.seal(this.left > 0); }
  }
}

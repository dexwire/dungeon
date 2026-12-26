import * as THREE from 'three';
import { KINDS } from './effects.js';

/** What the owl's attacks leave behind on enemies. */
export const BURN = { each: 0.3, most: 5, time: 4 };                    // damage a second for each stack, how many stacks, and how long after the last hit they burn
export const CHAIN = { reach: 5.5, jumps: 3, keep: 0.6 };               // lightning leaps this far, this often for each attack, and keeps this share of its damage each time
export const STUN = { time: 1.8, grand: 2.2, boss: 1, rest: 1.5, bossRest: 5 };      // seconds: any purple attack, both bumpers, and both bumpers on a boss; then how long before the same enemy can be stunned again

/** What enemies leave on the owl: damage a second, and how long it lasts. From a boss it stays until both bumpers clear it. */
export const AILS = {
  burn: { rate: 2, time: 4, hot: [1.75, 0.66, 0.10], cool: [0.60, 0.05, 0.01], rise: 3, size: 0.15 },
  poison: { rate: 2, time: 4, hot: [0.16, 1.05, 0.50], cool: [0.01, 0.28, 0.18], rise: 1.2, size: 0.10 },
  bleed: { rate: 2, time: 4, hot: [1.5, 0.12, 0.16], cool: [0.35, 0.0, 0.03], rise: -7, size: 0.055 },
};
const TICK = 0.5;
const rand = (a = 1) => (Math.random() * 2 - 1) * a;

/** Ailments the owl carries. */
export class Afflicted {
  constructor() { this.on = {}; }
  get any() { return Object.keys(this.on).length > 0; }
  add(kind, stays) { const a = this.on[kind]; this.on[kind] = { left: stays || a?.left === Infinity ? Infinity : AILS[kind].time, next: a?.next ?? TICK }; }
  clear() { const had = Object.keys(this.on); this.on = {}; return had; }

  /** Returns the damage due this frame. */
  update(dt) {
    let sum = 0;
    for (const [k, a] of Object.entries(this.on)) { a.left -= dt; a.next -= dt; if (a.next <= 1e-6) { a.next += TICK; sum += AILS[k].rate * TICK; } if (a.left <= 1e-6) delete this.on[k]; }
    return sum;
  }
}

/** Burning, stunned and shocked enemies. */
export class Ailments {
  constructor(fx) { this.fx = fx; this.on = new Map(); this.arcs = []; this.paused = false; }

  _of(t) { let a = this.on.get(t); if (!a) this.on.set(t, a = { burn: 0, left: 0, next: 0, stun: 0, rest: 0, hp: t.hp }); return a; }
  burning(t) { return this.on.get(t)?.burn ?? 0; }

  burn(t, stacks) { const a = this._of(t); if (!a.burn) a.next = TICK; a.burn = Math.min(BURN.most, a.burn + stacks); a.left = BURN.time; a.hp = t.hp; }

  /** grand: both bumpers, the only thing that stuns a boss. */
  stun(t, grand) {
    const a = this._of(t), time = t.boss ? STUN.boss : grand ? STUN.grand : STUN.time;
    if ((t.boss && !grand) || a.rest > 0 || !t.onStun?.(time)) return false;
    a.stun = time; a.rest = time + (t.boss ? STUN.bossRest : STUN.rest); a.fresh = true; return true;
  }

  /** Lightning goes on from whoever was hit to the nearest others that are awake. seen: everyone this attack has already touched. */
  chain(hits, damage, seen) {
    const from = [...hits]; let d = damage;
    for (let j = 0; j < CHAIN.jumps; j++) {
      let best = null, near = CHAIN.reach;
      for (const a of from) for (const b of this.fx.targets) { if (b.dead > 0 || !b.awake || seen.has(b)) continue; const l = a.pos.distanceTo(b.pos) - a.size - b.size; if (l < near) { near = l; best = [a, b]; } }
      if (!best) return;
      const [a, b] = best; d *= CHAIN.keep; seen.add(b); from.push(b); this.arcs.push({ a: a.pos.clone(), b: b.pos, t: 0, life: 0.45, seed: Math.random() * 900 }); this.fx.explode('bolt', b.pos, 0.5, false, 0); this.fx._hurt(b, d, 'bolt', { force: 0 });
    }
  }

  update(dt) {
    const { sparks, bolts, t: time } = this.fx, F = KINDS.fire, P = KINDS.both;
    for (const [t, a] of this.on) {
      a.stun -= dt; a.rest -= dt;
      if (t.dead > 0 || t.hp > a.hp) { this.on.delete(t); continue; }      // beaten, or back on its plinth and whole again
      if (a.burn && !this.paused) {
        a.left -= dt; a.next -= dt; const s = t.size;
        for (let i = Math.random() + 1 + a.burn * 0.35 + s * 0.5; i > 1; i--) sparks.add(t.pos.x + rand(0.7 * s), t.pos.y + rand(0.9 * s), t.pos.z + rand(0.7 * s), rand(0.4), 0.6 + Math.random(), rand(0.4), 0.3 + Math.random() * 0.4, Math.random() < 0.25 ? 0.05 : 0.12 + 0.10 * s + 0.02 * a.burn, F.hot, F.cool, { rise: 3, drag: 1.4 });
        if (a.next <= 1e-6) { a.next += TICK; t.blow = 0; t.onHurt(BURN.each * a.burn * TICK, 'burn'); t.singed = t.hp; }
        if (a.left <= 1e-6) a.burn = 0;
      }
      if (a.stun > 0) {                                                 // a crackling band about its head
        const r = 0.35 + 0.6 * t.size, y = t.pos.y + 0.75 * t.size, tick = Math.floor(time * 18), at = (q) => new THREE.Vector3(t.pos.x + Math.cos(q) * r, y + 0.12 * Math.sin(q * 3 + time * 6), t.pos.z + Math.sin(q) * r);
        for (let i = 0; i < 4; i++) { const q = time * 3.5 + i * 1.571; bolts.bolt(at(q), at(q + 1.2), { color: P.color, width: 0.012, jag: 0.2, depth: 4, seed: tick + i * 17, power: 1.4 * Math.min(1, a.stun * 4), forks: 1 }); }
        const q = Math.random() * 6.283; sparks.add(t.pos.x + Math.cos(q) * r, y, t.pos.z + Math.sin(q) * r, rand(0.5), 0.6, rand(0.5), 0.4, 0.07, P.hot, P.cool, { rise: 1 });
      }
      a.hp = t.hp; if (!a.burn && a.rest <= 0) this.on.delete(t);
    }
    for (const c of this.arcs) { c.t += dt; const k = 1 - c.t / c.life; if (k > 0) for (let i = 0; i < 3; i++) bolts.bolt(c.a, c.b, { color: KINDS.bolt.color, width: i ? 0.014 : 0.034, jag: i ? 0.24 : 0.13, depth: 5, seed: c.seed + i * 31 + Math.floor(c.t * 20), power: 1.8 * k, forks: 2 }); }
    if (this.arcs.some((c) => c.t >= c.life)) this.arcs = this.arcs.filter((c) => c.t < c.life);
  }
}

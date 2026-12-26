import * as THREE from 'three';

/**
 * The moment an enemy falls: time slows, and the camera leans in. The bigger the attack that did it, and the bigger the enemy, the more of both.
 * The player keeps control throughout, and turning the camera calls the lean off.
 * LEAST is a tap on the smallest enemy, MOST a fully charged attack on a boss; every other kill lies between the two.
 * slow: how fast time runs at first. hold, out: real seconds it stays so and then takes to recover. back: seconds the camera takes to return. turn: how far the camera looks over to the fallen.
 * push: how much of the way it moves in. side, rise: how far it steps aside and up, so that the owl is not in front of him. zoom: degrees. shade: how dark the edges get.
 */
const LEAST = { slow: 0.45, hold: 0.06, out: 0.15, back: 0.15, turn: 0, push: 0.02, side: 0, rise: 0, zoom: 1.2, shade: 0.1 };
const MOST = { slow: 0.22, hold: 1.5, out: 0.9, back: 0.4, turn: 0.85, push: 0.13, side: 0.7, rise: 0.08, zoom: 10, shade: 1 };
const SHARE = { attack: 0.45, size: 0.55, last: 0.12 };                   // what the attack and the size count for, and a little extra for the last enemy of a fight
const SIZE = [0.5, 1.05];                                                 // `size` of the smallest enemies, and that from which they count as the biggest; a boss always does
const BIG = 0.3;                                                          // from here on the camera steps aside, and waits for him to go up in smoke
const REST = 1.6, FAR = 24;                                               // a kill this soon after another does not slow time unless it is a greater one; and nothing further off than this counts, bosses aside
const NEAR = 14, BUSY = 0.2;                                               // with another enemy awake this near, the camera is free again after so many seconds
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** What a kill worth k (0..1) looks like. end: seconds of game time until the fallen one goes up in smoke. */
function moment(k, end) {
  const m = { k }, bold = smoothstep(k, 0.2, 0.75); for (const n in LEAST) m[n] = lerp(LEAST[n], MOST[n], n === 'hold' ? k ** 1.5 : ['turn', 'side', 'rise'].includes(n) ? bold : k);
  m.leave = m.hold + m.out; if (k > BIG) m.leave += Math.max(0, end + 0.05 - m.hold * m.slow - m.out * (1 + m.slow) / 2); return m;
}

export class Kills {
  constructor({ calm = false } = {}) { this.calm = calm; this.was = new WeakMap(); this.at = new THREE.Vector3(); this.from = new THREE.Vector3(); this.look = new THREE.Vector3(); this.v = new THREE.Vector3(); this.rest = 9; this.last = 0; this.stop(); }

  stop() { this.now = null; this.t = 0; this.held = 1; this.moved ??= false; this.weight = this.w0 = 0; }
  /** How fast time runs. */
  get pace() { const k = this.now; return k && !this.brief ? lerp(k.slow, 1, smoothstep(this.t, k.hold, k.hold + k.out)) : 1; }
  /** Degrees the view narrows by, and how dark its edges are. */
  get zoom() { return this.now && !this.calm ? this.now.zoom * this.weight : 0; }
  get shade() { return this.now ? this.now.shade * this.weight : 0; }

  /** Call at the start of a frame with the real time that has passed. turning: the player is moving the camera. */
  tick(dt, turning) {
    this.rest += dt; const k = this.now; if (!k) return; this.t += dt; if (this.t > k.leave + k.back) return this.stop();
    if (this.star.state === 'dead') this.at.copy(this.star.target.pos);
    this.held = Math.max(0, Math.min(1, this.held + (turning ? -dt / 0.15 : 0))); this.weight = lerp(this.w0, 1, smoothstep(this.t, 0, clamp(k.hold, 0.06, 0.3))) * (1 - smoothstep(this.t, k.leave, k.leave + k.back));
  }

  /** Looks for anyone who has just fallen. Call once they have all moved; list: everyone on the level. Returns how great the greatest of the kills is, 0..1, or null if there was none worth showing. */
  watch(list, hero, camera, targets) {
    let best = -1, star = null;
    for (const e of list) {
      const was = this.was.get(e); this.was.set(e, e.state); if (e.state !== 'dead' || !was || was === 'dead') continue;
      const p = e.target.pos; if (!e.target.boss) { this.v.copy(p).project(camera); if (p.distanceTo(hero.position) > FAR || this.v.z > 1 || Math.abs(this.v.x) > 1.15 || Math.abs(this.v.y) > 1.3) continue; }      // out of sight
      const k = this._worth(e, list); if (k > best) { best = k; star = e; }
    }
    const now = this.now; if (!star || (now && now.k > BIG && now.k >= best)) return null;
    const soon = this.rest < REST && best < this.last + 0.15; this.brief = soon; if (!soon) { this.rest = 0; this.last = best; }
    const next = moment(soon ? best * 0.4 : best, star.c.end); if (this.busy(targets, hero, star.target)) { next.leave = Math.min(next.leave, BUSY); next.back = Math.min(next.back, 0.3); } this.w0 = now ? Math.min(1, this.weight * this.held * now.zoom / next.zoom) : 0; if (!now) this.side = 0;
    this.now = next; this.star = star; this.t = 0; this.held = 1; this.weight = this.w0; this.at.copy(star.target.pos); return best;
  }

  /** Whether there is another enemy to deal with. */
  busy(targets, hero, fallen) { return targets.some((t) => t !== fallen && t.awake && t.dead <= 0 && t.pos.distanceTo(hero.position) < NEAR); }

  /** target.blow: how hard he was hit last, see _hurt in effects.js. */
  _worth(e, list) {
    const t = e.target, last = e.team !== undefined && !list.some((m) => m !== e && m.target.dead <= 0 && (m.team === e.team || m.target.awake));
    return Math.min(1, SHARE.attack * (t.blow ?? 0) + SHARE.size * (t.boss ? 1 : clamp((t.size - SIZE[0]) / (SIZE[1] - SIZE[0]), 0, 1)) + (last ? SHARE.last : 0));
  }

  /** Puts the camera back where the game left it. Call before the game moves it. */
  release(camera) { if (this.moved) { camera.position.copy(this.from); this.moved = false; } }

  /** Leans in, once the game has placed the camera looking at `look`. Returns the point to look at. */
  frame(camera, look, solids) {
    const k = this.now, w = this.weight * this.held; if (!k || this.calm || w < 1e-3) return look;
    this.from.copy(camera.position); this.moved = true;
    const c = camera.position, a = this.v.subVectors(look, c), near = a.length(), yaw = Math.atan2(a.x, a.z), lean = near * w, bend = (d) => Math.atan2(Math.sin(d), Math.cos(d));
    const eye = (side) => this.look.set(c.x + (Math.sin(yaw) * k.push + Math.cos(yaw) * k.side * side) * lean, c.y + k.rise * lean, c.z + (Math.cos(yaw) * k.push - Math.sin(yaw) * k.side * side) * lean);
    // to the side he is on already, unless there is a wall
    if (!this.side) { this.side = bend(Math.atan2(this.at.x - c.x, this.at.z - c.z) - yaw) < 0 ? -1 : 1; if (k.side) { const s = this.side, far = (d) => this.from.distanceTo(this.look.set(c.x + Math.cos(yaw) * k.side * near * d, c.y, c.z - Math.sin(yaw) * k.side * near * d)) * solids.sight(c, this.look); if (far(-s) > far(s) * 1.5) this.side = -s; } }
    c.lerp(eye(this.side), solids.sight(c, this.look));
    // he may be far off to one side: turn by a share of the angle, not towards a point between, which could be right beside the camera
    a.subVectors(look, c); const y0 = Math.atan2(a.x, a.z), q0 = Math.asin(clamp(a.y / a.length(), -1, 1)), b = this.look.subVectors(this.at, c), far = Math.hypot(b.x, b.z), t = k.turn * w;
    const y = y0 + clamp(bend(Math.atan2(b.x, b.z) - y0), -0.9, 0.9) * t * smoothstep(far, 1, 3), q = q0 + clamp(Math.atan2(b.y, Math.max(far, 1)) - q0, -0.6, 0.6) * t;
    return this.look.set(Math.sin(y) * Math.cos(q), Math.sin(q), Math.cos(y) * Math.cos(q)).multiplyScalar(near).add(c);
  }
}

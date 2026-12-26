import * as THREE from 'three';

/**
 * The moment an enemy falls: time slows, and the camera leans in. The player keeps control throughout, and turning the camera calls the lean off.
 * The long ones last until he goes up in smoke, 0.3 s of game time after his fall for most and 0.9 for a boss, and the camera stays a little longer than the slow motion.
 * slow: how fast time runs at first. hold, out: real seconds it stays so and then takes to recover. turn: how far the camera looks over to the fallen. push: how much of the way it moves in. side, rise: how far it steps aside and up, so that the owl is not in front of him. zoom: degrees. shade: how dark the edges get.
 */
const KILL = {
  small: { rank: 1, slow: 0.40, hold: 0.07, out: 0.16, turn: 0, push: 0.02, side: 0, rise: 0, zoom: 1.6, shade: 0.15 },
  mid: { rank: 2, slow: 0.28, hold: 0.14, out: 0.26, turn: 0.18, push: 0.06, side: 0, rise: 0, zoom: 3, shade: 0.35 },
  last: { rank: 3, slow: 0.30, hold: 0.50, out: 0.40, turn: 0.6, push: 0.12, side: 0.45, rise: 0.06, zoom: 7, shade: 0.8 },      // nobody of his group is left, nor anyone else in the fight
  boss: { rank: 4, slow: 0.35, hold: 1.30, out: 0.80, turn: 0.85, push: 0.12, side: 0.7, rise: 0.08, zoom: 9, shade: 1 },
};
const REST = 1.6, FAR = 24;                                               // small kills this soon after another do not slow time; and nothing further off than this counts, bosses aside
const { clamp, lerp, smoothstep } = THREE.MathUtils;

export class Kills {
  constructor({ calm = false } = {}) { this.calm = calm; this.was = new WeakMap(); this.at = new THREE.Vector3(); this.from = new THREE.Vector3(); this.look = new THREE.Vector3(); this.v = new THREE.Vector3(); this.rest = 9; this.stop(); }

  stop() { this.now = null; this.t = 0; this.held = 1; this.moved ??= false; this.weight = 0; }
  /** How fast time runs. */
  get pace() { const k = this.now; return k && !this.brief ? lerp(k.slow, 1, smoothstep(this.t, k.hold, k.hold + k.out)) : 1; }
  /** Degrees the view narrows by, and how dark its edges are. */
  get zoom() { return this.now && !this.calm ? this.now.zoom * this.weight : 0; }
  get shade() { return this.now ? this.now.shade * this.weight : 0; }

  /** Call at the start of a frame with the real time that has passed. turning: the player is moving the camera. */
  tick(dt, turning) {
    this.rest += dt; const k = this.now; if (!k) return; this.t += dt; const leave = k.hold + k.out * 1.1, end = k.hold + k.out * 2.1; if (this.t > end) return this.stop();
    if (this.star.state === 'dead') this.at.copy(this.star.target.pos);
    this.held = Math.max(0, Math.min(1, this.held + (turning ? -dt / 0.15 : 0))); this.weight = smoothstep(this.t, 0, Math.min(0.3, k.hold)) * (1 - smoothstep(this.t, leave, end));
  }

  /** Looks for anyone who has just fallen. Call once they have all moved; list: everyone on the level. Returns the kind of kill, if there was one worth showing. */
  watch(list, hero, camera) {
    let best = null, star = null;
    for (const e of list) {
      const was = this.was.get(e); this.was.set(e, e.state); if (e.state !== 'dead' || !was || was === 'dead') continue;
      const kind = this._kind(e, list), p = e.target.pos; if (kind !== 'boss') { this.v.copy(p).project(camera); if (p.distanceTo(hero.position) > FAR || this.v.z > 1 || Math.abs(this.v.x) > 1.15 || Math.abs(this.v.y) > 1.3) continue; }      // out of sight
      if (!best || KILL[kind].rank > KILL[best].rank) { best = kind; star = e; }
    }
    if (!best || (this.now && this.now.rank >= KILL[best].rank && this.now.rank > 2)) return null;
    this.brief = KILL[best].rank < 3 && this.rest < REST; if (!this.brief) this.rest = 0;
    this.now = KILL[best]; this.star = star; this.t = 0; this.held = 1; this.weight = 0; this.side = 0; this.at.copy(star.target.pos); return best;
  }

  _kind(e, list) {
    if (e.target.boss) return 'boss';
    if (e.team !== undefined && !list.some((m) => m !== e && m.target.dead <= 0 && (m.team === e.team || m.target.awake))) return 'last';
    return e.target.size >= 0.7 ? 'mid' : 'small';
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

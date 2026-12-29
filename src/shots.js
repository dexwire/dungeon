import * as THREE from 'three';

/**
 * Camera moves that scenes are put together from. A shot is [seconds, draw(o, k, g), when].
 * draw sets o.eye and o.look for k from 0 to 1. g is what `update` in scenes.js was given. A shot whose `when` is false as its turn comes is left out.
 */
const { lerp } = THREE.MathUtils;
export const mix = (out, a, b, k) => out.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));

/** A straight move of the camera, and of the point it looks at. */
export const move = (time, e0, e1, l0, l1 = l0) => [time, (o, k) => { mix(o.eye, e0, e1, k); mix(o.look, l0, l1, k); }];
/** Round an enemy: angles are measured from the way he faces, distances and heights in multiples of his size. */
export const round = (time, pick, [a0, a1], [d0, d1], [y0, y1], tall) => [time, (o, k, g) => {
  const e = pick(g), s = e.c.scale, a = e.homeYaw + lerp(a0, a1, k), d = lerp(d0, d1, k) * s, p = e.position; o.look.set(p.x, p.y + tall * s, p.z); o.eye.set(p.x + Math.sin(a) * d, p.y + lerp(y0, y1, k) * s, p.z + Math.cos(a) * d);
}, (g) => !!pick(g)];
/** Settles into the camera of the game, from `far` times its distance. */
export const home = (time, far) => [time, (o, k, g) => {
  const j = k * k * (3 - 2 * k); o.look.copy(o.at); o.eye.subVectors(o.from, o.at).multiplyScalar(lerp(far, 1, j)).add(o.at); o.eye.y += (1 - j) * 0.8;
  const clear = g.solids.sight(o.at, o.eye); if (clear < 1) o.eye.sub(o.at).multiplyScalar(clear).add(o.at);
}];
/** The camera stays the player's. */
export const stay = (time) => [time, (o) => { o.eye.copy(o.from); o.look.copy(o.at); }];
/** The biggest sleeping enemy of a kind on the level, for `round`. */
export const statue = (kind) => (g) => (g.guards?.list ?? g.hung).filter((e) => e.kind === kind && e.state === 'statue').sort((a, b) => b.c.scale - a.c.scale)[0];

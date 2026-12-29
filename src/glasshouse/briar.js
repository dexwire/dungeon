import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sweep, v3, rnd, IRON } from '../masonry.js';
import { flameMesh } from '../glow.js';
import { KINDS } from '../effects.js';

/** What fire does in the glasshouse besides hurting: it burns brambles down, and lights the old fire baskets, which moths cannot keep away from. */
const { min, max, abs, hypot, sin, cos } = Math, rand = (a = 1) => (Math.random() * 2 - 1) * a, clamp = THREE.MathUtils.clamp;
export const THORNS = { damage: 5, speed: 4.2 };                           // what brambles do to an owl who walks into them, and how many metres of them a second burn
export const BASKET = { time: 11, reach: 2.1, singe: 1 };                  // how long a fire basket burns, how near it singes moths, and how much each half second

/** The owl's fires that can set something alight at this moment, as [x, y, z, radius]. */
export function* fires(fx) {
  for (const b of fx.blasts) if (b.t < 0.14 && (b.kind === 'fire' || b.kind === 'both' || b.side)) yield [b.p.x, b.p.y, b.p.z, b.r];
  for (const z of fx.zones) if (z.k > 0.2) yield [z.p.x, z.p.y + 0.5, z.p.z, z.r];
  for (const w of fx.waves) if (w.r) for (let i = -2; i <= 2; i++) { const a = w.heading + i * 0.36; for (const q of [w.r, w.r - 1.4]) if (q > 0) yield [w.p.x + sin(a) * q, w.p.y, w.p.z + cos(a) * q, 1.5 * w.tall]; }
}

const tangle = (L, H, D, seed) => {                                       // along x, from 0 to L
  const parts = [], add = (g, c) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); q.setAttribute('color', new THREE.BufferAttribute(k, 3)); q.deleteAttribute('uv'); parts.push(q); };
  const n = Math.ceil(L * 3.4), CANE = [[0.16, 0.12, 0.07], [0.12, 0.17, 0.07], [0.20, 0.09, 0.08]], thorn = new THREE.ConeGeometry(0.022, 0.17, 4).translate(0, 0.08, 0), up = v3(0, 1, 0), q = new THREE.Quaternion(), leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.10, 0.02, 0.12, 0, 0.03, 0.30, 0, 0, 0, 0, 0.03, 0.30, -0.10, 0.02, 0.12], 3)); leaf.computeVertexNormals();
  for (let i = 0; i < n; i++) {
    const r = (k) => rnd(i + seed * 57, k), x0 = L * (i + r(1)) / n, span = (1.6 + 2.6 * r(2)) * (r(3) < 0.5 ? -1 : 1), top = H * (0.45 + 0.6 * r(4)), pts = []; for (let j = 0; j <= 9; j++) { const t = j / 9; pts.push(v3(clamp(x0 + span * t + 0.22 * sin(t * 7 + i), 0, L), max(0.02, top * sin(min(1, t * 1.02) * Math.PI) ** 0.8 + 0.15 * sin(t * 9 + i * 2)), (r(5) - 0.5) * D * 0.7 + 0.35 * D * sin(t * 4.4 + r(6) * 6))); }
    const w = 0.026 + 0.040 * r(7); add(sweep(pts, w, v3(0.2, 0.1, 1).normalize(), 5), CANE[i % 3]);
    for (let j = 0; j < 15; j++) { const t = r(j + 10) * 8.99, a = Math.floor(t), p = pts[a].clone().lerp(pts[a + 1], t - a), d = v3(rnd(i, j) - 0.5, rnd(j, i) - 0.4, rnd(i + j, 5) - 0.5).normalize(); add(thorn.clone().applyQuaternion(q.setFromUnitVectors(up, d)).scale(1, 1, 1).translate(p.x + d.x * w, p.y + d.y * w, p.z + d.z * w), [0.36, 0.22, 0.14]); }
    for (let j = 0; j < 34; j++) { const t = r(j + 40) * 8.99, a = Math.floor(t), p = pts[a].clone().lerp(pts[a + 1], t - a), s = 0.8 + 0.9 * rnd(j, i + 3); add(leaf.clone().scale(s, s, s).rotateX(rnd(j, i) * 1.6 - 1).rotateY(rnd(j, i + 1) * 6.28).translate(p.x, p.y, p.z), j % 4 ? [0.08, 0.20, 0.09] : [0.24, 0.07, 0.09]); }
    if (r(8) < 0.5) { const p = pts[4 + i % 3]; for (let k = 0; k < 6; k++) add(new THREE.SphereGeometry(0.10, 6, 4, 0, 2.2, 0.3, 1.5).rotateY(k * 1.05).scale(1, 0.9, 1).translate(p.x, p.y + 0.05, p.z), [0.75, 0.08, 0.20]); }
  }
  const g = mergeGeometries(parts); return g;
};

export class Briar {
  constructor(group, solids, material, [x0, z0, x1, z1, h, thick], id) {
    Object.assign(this, { solids, x0, z0, x1, z1, h, thick }); this.along = abs(x1 - x0) > abs(z1 - z0); this.long = this.along ? x1 - x0 : z1 - z0; this.t = -1; this.u = { front: { value: -9 }, seat: { value: 0 } };
    const m = material(), base = m.onBeforeCompile, key = m.customProgramCacheKey(), u = this.u; m.side = THREE.DoubleSide; m.customProgramCacheKey = () => `${key}-burns`;
    m.onBeforeCompile = (s) => { base(s); Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('varying vec3 wp;', 'varying vec3 wp, own;').replace('wp=(', 'own=position; wp=('); s.fragmentShader = s.fragmentShader.replace('varying vec3 wp;', 'varying vec3 wp, own; uniform float front, seat;').replace('#include <opaque_fragment>', `float gone=front-abs(own.x-seat)-own.y*.35-1.1*n2(own.xy*3.+own.z*4.)+.4; if(gone>1.) discard; if(gone>-.7){ float k=smoothstep(-.7,.2,gone); outgoingLight*=1.-.9*k; outgoingLight+=vec3(2.6,.75,.10)*smoothstep(-.5,.1,gone)*smoothstep(1.,.2,gone)*(.4+1.1*n2(own.xy*9.+vec2(0.,-time*3.))); }\n#include <opaque_fragment>`); };
    this.mesh = new THREE.Mesh(tangle(this.long, h, thick, id + 1), m); this.mesh.position.set(x0, 0, z0); if (!this.along) this.mesh.rotation.y = -Math.PI / 2; group.add(this.mesh);
    const d = thick / 2 - 0.1; this.box = this.along ? [x0, x1, 0, h * 0.92, z0 - d, z0 + d] : [x0 - d, x0 + d, 0, h * 0.92, z0, z1]; solids.boxes.push(this.box);
  }
  /** Where along it, 0..long, a point is nearest. */
  _on(x, z) { return clamp(this.along ? x - this.x0 : z - this.z0, 0, this.long); }
  update(dt, hero, fx, play) {
    if (this.over) return; const p = hero.position, B = this.box;
    if (this.t < 0) {
      for (const [x, y, z, r] of fires(fx)) { const s = this._on(x, z), dx = x - clamp(x, B[0], B[1]), dy = y - clamp(y, 0, B[3]), dz = z - clamp(z, B[4], B[5]); if (dx * dx + dy * dy + dz * dz < (r * 0.8 + 0.3) ** 2) { this.t = 0; this.u.seat.value = s; play('fireHit', v3(x, y, z), { gain: 1.4, rate: 0.7 }); break; } }
      this.sting = (this.sting ?? 0) - dt; if (this.sting < 0 && p.y < B[3] && p.x > B[0] - 0.62 && p.x < B[1] + 0.62 && p.z > B[4] - 0.62 && p.z < B[5] + 0.62 && hero.hurt(THORNS.damage, this.along ? { x: p.x, z: this.z0 } : { x: this.x0, z: p.z })) { this.sting = 1; hero.afflict('bleed', false); play('rustle', p, { gain: 1.4 }); }
      return;
    }
    this.t += dt; const f = this.t * THORNS.speed, s = this.u.seat.value, F = KINDS.fire; this.u.front.value = f - 0.6; const far = max(s, this.long - s);
    for (let i = 0; i < 7; i++) for (const q of [-1, 1]) { const a = s + q * (f - Math.random() * 1.6); if (a < 0 || a > this.long) continue; const y = Math.random() * this.h * 0.8, w = rand(this.thick * 0.4), x = this.along ? this.x0 + a : this.x0 + w, z = this.along ? this.z0 + w : this.z0 + a; fx.sparks.add(x, y, z, rand(0.5), 1 + Math.random() * 2, rand(0.5), 0.3 + Math.random() * 0.5, i % 3 ? 0.34 : 0.05, F.hot, F.cool, { rise: 3, drag: 1.5, grow: i % 3 ? 0.8 : 0 }); }
    if (f < far) { const q = far === s ? s - f : s + f; (fx.guests ??= []).push([v3(this.along ? this.x0 + q : this.x0, 1.4, this.along ? this.z0 : this.z0 + q), F.light, 22]); }
    if (!this.free && f > min(far, 3)) { this.free = true; const i = this.solids.boxes.indexOf(B); if (i >= 0) this.solids.boxes.splice(i, 1); } if (f > far + this.h * 0.5 + 3) { this.over = true; this.mesh.visible = false; }
  }
}

/** A basket of old embers on a pole. The owl's fire wakes it for a while. */
export class Cresset {
  constructor(group, solids, material, shared, px, [x, z]) {
    this.p = v3(x, 2.35, z); this.lit = 0; this.left = 0; const parts = [], add = (g, c = IRON) => { const q = g.index ? g : g, n = q.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); q.setAttribute('color', new THREE.BufferAttribute(k, 3)); const uv = q.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, 0.1, 0.0625); parts.push(q.index ? q.toNonIndexed() : q); };
    add(new THREE.CylinderGeometry(0.055, 0.075, 1.7, 8).translate(x, 0.95, z)); add(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 8).translate(x, 0.07, z)); add(new THREE.CylinderGeometry(0.30, 0.13, 0.12, 10).translate(x, 1.82, z)); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; add(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 4).rotateX(-0.28).rotateY(-a + Math.PI / 2).translate(x + cos(a) * 0.36, 2.1, z + sin(a) * 0.36)); } for (const [r, y] of [[0.30, 1.9], [0.45, 2.38]]) add(new THREE.TorusGeometry(r, 0.02, 5, 22).rotateX(Math.PI / 2).translate(x, y, z)); for (let i = 0; i < 9; i++) add(new THREE.IcosahedronGeometry(0.12, 0).rotateX(i).translate(x + 0.17 * cos(i * 2.4), 1.98 + 0.05 * (i % 3), z + 0.17 * sin(i * 2.4)), [0.06, 0.05, 0.05]);
    group.add(new THREE.Mesh(mergeGeometries(parts), material)); this.flame = flameMesh([[x, 2.42, z, 2.6], [x + 0.12, 2.32, z, 1.9], [x - 0.12, 2.3, z + 0.08, 1.9]], shared, px); this.flame.visible = false; group.add(this.flame); solids.push([x, z, 0.3 + 0.5, 2.4]);
  }
  update(dt, fx, play) {
    const p = this.p; for (const [x, y, z, r] of fires(fx)) if (hypot(x - p.x, y - p.y, z - p.z) < r + 1.0) { if (this.left < BASKET.time - 1) play('fireHit', p, { gain: 1.2, rate: 0.6 }); this.left = BASKET.time; break; }
    this.left = max(0, this.left - dt); this.lit = min(1, this.left / 1.5); this.flame.visible = this.lit > 0.05; if (!this.lit) return; const F = KINDS.fire; (fx.guests ??= []).push([p, F.light, 16 * this.lit]);
    if (Math.random() < dt * 50) fx.sparks.add(p.x + rand(0.2), p.y, p.z + rand(0.2), rand(0.4), 1.5 + Math.random() * 1.5, rand(0.4), 0.5 + Math.random() * 0.6, Math.random() < 0.5 ? 0.3 : 0.05, F.hot, F.cool, { rise: 2.5, drag: 1.3, grow: 0.6 });
    this.next = (this.next ?? 0) - dt; if (this.next < 0) { this.next = 0.5; for (const t of fx.targets) if (t.moth && t.dead <= 0 && t.awake && t.pos.distanceTo(p) < BASKET.reach + t.size) fx._hurt(t, BASKET.singe, 'fire', { force: 0 }); }
  }
}

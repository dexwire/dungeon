import * as THREE from 'three';
import { sweep, v3, rnd } from '../masonry.js';
import { icicle, mirror } from '../observatory/kit.js';

/** What a winter palace is furnished with: cold plaster, rose gold, frozen velvet, crystal, and an orchestra nobody came back for. */
export const PLASTER = [0.86, 0.78, 1.02], IVORY = [1.10, 1.00, 1.12], GILT = [0.90, 0.52, 0.26], ROSE = [0.78, 0.34, 0.26], VELVET = [0.62, 0.030, 0.11], EBONY = [0.030, 0.022, 0.032], WALNUT = [0.20, 0.075, 0.035];
export const PLAIN = { scale: 0.02 }, SMOOTH = { box: false, scale: 0.02 };
/** Veined stone at q, for a floor. */
export const MARBLE = '\n#define marble(q,base,vein,seed) mix((base)*(.80+.40*n2((q)*.9+(seed)*31.)),vein,.75*pow(1.-abs(2.*n2((q)*.55+(seed)*17.+n2((q)*1.7+(seed)*5.)*1.6)-1.),12.)+.3*pow(1.-abs(2.*n2((q)*1.9+(seed)*9.+n2((q)*3.7)*1.3)-1.),16.))\n';
export const INLAY = (n, gloss) => mirror(n, gloss, '.025');
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), at = (F, x, y, z) => F.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));

/** A rectangle of gilded moulding on a wall. */
export function moulding(b, F, u0, u1, y0, y1, r = 0.045) { const u = (u0 + u1) / 2, y = (y0 + y1) / 2; for (const q of [y0, y1]) b.add(new THREE.BoxGeometry(u1 - u0 + r, r, r * 1.6).translate(u, q, -0.02), GILT, F); for (const q of [u0, u1]) b.add(new THREE.BoxGeometry(r, y1 - y0, r * 1.6).translate(q, y, -0.02), GILT, F); }

/** One curtain, gathered to the side of its window. q: which side of it, -1 or 1. */
export function curtain(F, u, top, wide, q, seed) {
  const n = 26, m = 16, pos = [], uv = [], idx = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const v = j / m, tie = 0.60, near = Math.exp(-(((v - tie) / 0.13) ** 2)), w = wide * (1 - 0.62 * near) * (v > tie ? 0.80 : 1), x = u + q * (0.35 + wide * 0.5) - q * wide * 0.5 + (i / n) * w * -q, y = top - v * (top - 0.04), fold = Math.sin(i / n * 26 + seed + 0.5 * Math.sin(v * 5 + seed)) * 0.11 * (1 - 0.55 * near) + Math.sin(i / n * 11 + seed * 2) * 0.05; pos.push(x, y, -0.40 - fold); uv.push(i / n, v); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i, l = k + n + 1; q > 0 ? idx.push(k, l, k + 1, k + 1, l, l + 1) : idx.push(k, k + 1, l, k + 1, l + 1, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g.applyMatrix4(F);
}

/** A block of marble with a gilded rim. */
export function pedestal(room, M, w, h, d) { room.k.add(new THREE.BoxGeometry(w, 0.10, d * 1.9).translate(0, h, 0), IVORY, M, PLAIN); room.b.add(new THREE.BoxGeometry(w * 0.96, 0.10, d * 1.8).translate(0, h - 0.10, 0), GILT, M); for (const s of [-1, 1]) for (const z of [-1, 1]) room.b.add(sweep([v3(s * w * 0.42, h - 0.12, z * d * 0.7), v3(s * w * 0.50, h * 0.66, z * d * 0.8), v3(s * w * 0.38, h * 0.30, z * d * 0.6), v3(s * w * 0.46, 0.03, z * d * 0.8)], 0.05, v3(0, 0, 1), 6), GILT, M); room.b.add(new THREE.BoxGeometry(w * 0.8, 0.05, d * 1.2).translate(0, h * 0.3, 0), ROSE, M); }

/** Five candles on a stand h metres tall, from y0 up. */
export function candelabrum(room, M, y0, h) {
  const { b, k } = room, s = h > 1.5 ? 1.2 : 0.85, put = (g, c = GILT) => b.add(g.translate(0, y0, 0), c, M); put(lathe([[0.26 * s, 0], [0.26 * s, 0.05], [0.10 * s, 0.12], [0.05, 0.25], [0.045, h * 0.55], [0.09, h * 0.6], [0.045, h * 0.66], [0.05, h * 0.95], [0.09, h], [0, h]]));
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, r = i ? 0.42 * s : 0, y = h * (i ? 0.94 : 1.0) + 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r; if (i) put(sweep([v3(0, h * 0.66, 0), v3(x * 0.6, h * 0.62, z * 0.6), v3(x, h * 0.76, z), v3(x, y, z)], 0.03, v3(Math.sin(a), 0, -Math.cos(a)), 5)); put(new THREE.CylinderGeometry(0.075, 0.045, 0.05, 8).translate(x, y, z), ROSE); k.add(new THREE.CylinderGeometry(0.035, 0.038, 0.30, 7).translate(x, y0 + y + 0.17, z), [1.0, 0.9, 0.8], M, PLAIN); const p = v3(x, y0 + y + 0.43, z).applyMatrix4(M); room.flames.push([p.x, p.y, p.z, 1.5]); }
}

/** Crystal and candles. y is the height of its lower tier, size its radius; hung from `top`, or fallen over by `tilt` radians. */
export function chandelier(room, x, y, z, size, top, tilt) {
  const M = new THREE.Matrix4(); if (tilt) M.makeRotationFromEuler(new THREE.Euler(tilt, 0.7, tilt * 0.4)); M.setPosition(x, y, z); const { b, k, ices, flames } = room, s = size, put = (g, c = GILT) => b.add(g, c, M), drop = (r, h, p, seed) => { const g = icicle(r, h, seed); g.applyMatrix4(new THREE.Matrix4().makeTranslation(...p).premultiply(M)); ices.push(g); }, bead = (r, p) => ices.push(new THREE.OctahedronGeometry(r, 0).scale(1, 1.6, 1).translate(...p).applyMatrix4(M));
  put(lathe([[0, -0.45], [0.10, -0.36], [0.20, -0.18], [0.09, 0], [0.13, 0.15], [0.06, 0.4], [0.16, 0.75], [0.07, 0.95], [0.05, 1.5], [0.12, 1.55], [0, 1.6]].map(([r, h]) => [r * s, h * s]), 14));
  for (const [r, h, n] of [[1, 0.08, 10], [0.58, 0.72, 6]]) { put(new THREE.TorusGeometry(r * 0.80 * s, 0.022 * s, 6, 40).rotateX(Math.PI / 2).translate(0, (h - 0.02) * s, 0), ROSE); for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832 + h, c = Math.cos(a), q = Math.sin(a), P = (d, e) => v3(c * d * r * s, (h + e) * s, q * d * r * s); put(sweep([P(0.08, 0.10), P(0.35, -0.16), P(0.75, -0.14), P(0.98, 0.02), P(1, 0.10)], 0.026 * s, v3(q, 0, -c), 5)); const e = P(1, 0.10); put(new THREE.CylinderGeometry(0.075 * s, 0.03 * s, 0.05 * s, 8).translate(e.x, e.y, e.z), GILT); k.add(new THREE.CylinderGeometry(0.026 * s, 0.028 * s, 0.17 * s, 6).translate(e.x, e.y + 0.1 * s, e.z), [1.0, 0.9, 0.8], M, PLAIN);
    if (!tilt || i % 3 === 0) { const f = v3(e.x, e.y + 0.26 * s, e.z).applyMatrix4(M); flames.push([f.x, f.y, f.z, 1.1 + 0.55 * s]); } drop(0.030 * s, 0.20 * s, [e.x, e.y - 0.04 * s, e.z], i); drop(0.024 * s, 0.15 * s, [e.x * 0.72, e.y - 0.23 * s, e.z * 0.72], i + 3);
    for (let j = 1; j < 6; j++) { const t = j / 6, a1 = a + t * 6.2832 / n; bead(0.024 * s, [Math.cos(a1) * r * s, (h + 0.08 - 0.62 * t * (1 - t)) * s, Math.sin(a1) * r * s]); if (h < 0.5) { const l = 1 - t; bead(0.02 * s, [c * (l * 0.94 + 0.08) * s, (h + 0.12 + t * 1.32 - 0.5 * t * (1 - t)) * s, q * (l * 0.94 + 0.08) * s]); } }
  } }
  drop(0.09 * s, 0.5 * s, [0, -0.42 * s, 0], 2); for (let i = 0; i < 6; i++) { const a = i * 1.047; drop(0.03 * s, (0.3 + 0.25 * rnd(i, x + z)) * s, [Math.cos(a) * 0.26 * s, -0.12 * s, Math.sin(a) * 0.26 * s], i); }
  if (!tilt) { const l = top - y - 1.55 * s; if (l > 0) b.add(new THREE.CylinderGeometry(0.035, 0.035, l, 6).translate(x, y + 1.55 * s + l / 2, z), GILT); b.add(lathe([[0.5, 0], [0.42, -0.10], [0.16, -0.22], [0, -0.3]].map(([r, h]) => [r * (0.5 + s * 0.5), h])).translate(x, top - 0.02, z), GILT); }
}

/** Piano, harp, cello or a stand for the music, all of it white with frost. */
export function instrument(room, kind, x, y, z, yaw) {
  const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), { k, b, ices } = room, wood = (g, c = WALNUT, m = M) => k.add(g, c, m, PLAIN), gold = (g, c = GILT, m = M) => b.add(g, c, m), hang = (n, f, h, seed) => { for (let i = 0; i < n; i++) { const p = f((i + 0.5) / n).applyMatrix4(M); ices.push(icicle(0.03, h * (0.3 + rnd(i, seed)), i).translate(p.x, p.y, p.z)); } };
  if (kind === 'piano') {
    const s = new THREE.Shape(); s.moveTo(-0.95, -1.1); s.lineTo(0.95, -1.1); s.lineTo(0.95, -0.2); s.bezierCurveTo(0.95, 0.6, 0.25, 0.5, 0.15, 1.2); s.bezierCurveTo(0.05, 1.8, -0.95, 1.8, -0.95, 1.1); s.closePath(); const flat = (y0, d, o = {}) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10, ...o }).rotateX(Math.PI / 2).translate(0, y0, 0);
    wood(flat(1.18, 0.36), EBONY); wood(flat(1.20, 0.03), [0.45, 0.42, 0.52]); wood(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 10 }).rotateX(Math.PI / 2).translate(0.95, 0, 0).rotateZ(0.62).translate(-0.95, 1.24, 0), EBONY); wood(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6).rotateZ(-0.3).translate(0.55, 1.68, 0), EBONY); wood(new THREE.BoxGeometry(1.8, 0.10, 0.45).translate(0, 0.92, -1.3), EBONY); wood(new THREE.BoxGeometry(1.6, 0.05, 0.30).translate(0, 1.0, -1.3), [0.85, 0.80, 0.80]); for (let i = 0; i < 14; i++) if (i % 7 !== 2 && i % 7 !== 6) wood(new THREE.BoxGeometry(0.05, 0.05, 0.18).translate(-0.72 + i * 0.11, 1.05, -1.24), EBONY);
    for (const [a, c] of [[-0.75, -0.9], [0.75, -0.9], [-0.4, 1.1]]) { wood(new THREE.CylinderGeometry(0.09, 0.05, 0.85, 8).translate(a, 0.42, c), EBONY); gold(new THREE.SphereGeometry(0.06, 8, 6).translate(a, 0.05, c)); } gold(new THREE.BoxGeometry(1.92, 0.03, 0.03).translate(0, 1.17, -1.11)); wood(new THREE.BoxGeometry(0.9, 0.10, 0.42).translate(0, 0.55, -2.05), VELVET); for (const a of [-0.38, 0.38]) wood(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).translate(a, 0.25, -2.05), EBONY); hang(9, (t) => v3(-0.9 + 1.8 * t, 0.84, -1.12), 0.35, 4);
  } else if (kind === 'harp') {
    gold(sweep([v3(0, 0.05, 0.55), v3(0, 0.9, 0.62), v3(0, 1.7, 0.60), v3(0, 2.25, 0.55)], 0.06, v3(1, 0, 0), 8)); gold(sweep([v3(0, 2.25, 0.55), v3(0, 2.45, 0.35), v3(0, 2.2, 0.05), v3(0, 1.95, -0.25), v3(0, 2.0, -0.5)], 0.06, v3(1, 0, 0), 8)); wood(sweep([v3(0, 2.0, -0.5), v3(0, 1.2, -0.18), v3(0, 0.3, 0.3)], 0.12, v3(1, 0, 0), 8), WALNUT); gold(new THREE.BoxGeometry(0.4, 0.14, 0.8).translate(0, 0.07, 0.35)); for (let i = 0; i < 16; i++) { const t = i / 15, y1 = 2.2 - 0.2 * Math.sin(t * 3), z1 = 0.45 - t * 0.85, y0 = 0.35 + t * 1.45, z0 = 0.30 - t * 0.7, l = Math.hypot(y1 - y0, z1 - z0); gold(new THREE.CylinderGeometry(0.006, 0.006, l, 3).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2), [0.8, 0.8, 0.95]); } hang(6, (t) => v3(0, 2.2 - 0.2 * t, 0.4 - 0.8 * t), 0.4, 8);
  } else if (kind === 'cello') {
    const lean = M.clone().multiply(new THREE.Matrix4().makeRotationX(-0.28)), s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.34, 0, 0.34, 0.36, 0.17, 0.44); s.bezierCurveTo(0.12, 0.52, 0.27, 0.56, 0.24, 0.74); s.bezierCurveTo(0.2, 0.9, 0.05, 0.88, 0, 0.88); s.bezierCurveTo(-0.05, 0.88, -0.2, 0.9, -0.24, 0.74); s.bezierCurveTo(-0.27, 0.56, -0.12, 0.52, -0.17, 0.44); s.bezierCurveTo(-0.34, 0.36, -0.34, 0, 0, 0); wood(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 8 }).translate(0, 0.28, -0.08), [0.34, 0.12, 0.045], lean); wood(new THREE.BoxGeometry(0.05, 0.85, 0.04).translate(0, 1.35, 0.12), EBONY, lean); gold(new THREE.TorusGeometry(0.06, 0.025, 6, 14).translate(0, 1.82, 0.1), ROSE, lean); wood(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5).translate(0, 0.14, 0), EBONY, lean); for (let i = 0; i < 4; i++) gold(new THREE.CylinderGeometry(0.004, 0.004, 1.4, 3).translate(-0.02 + i * 0.013, 1.05, 0.15), [0.8, 0.8, 0.95], lean);
    wood(new THREE.BoxGeometry(0.5, 0.06, 0.5).translate(0, 0.48, -0.55), VELVET); for (const a of [-1, 1]) for (const c of [-0.78, -0.33]) wood(new THREE.BoxGeometry(0.05, c < -0.5 ? 1.15 : 0.48, 0.05).translate(a * 0.22, c < -0.5 ? 0.57 : 0.24, c), EBONY); wood(new THREE.BoxGeometry(0.44, 0.35, 0.04).translate(0, 0.95, -0.78), EBONY);
  } else { gold(new THREE.CylinderGeometry(0.02, 0.03, 1.1, 6).translate(0, 0.55, 0)); for (let i = 0; i < 3; i++) gold(new THREE.BoxGeometry(0.03, 0.03, 0.35).translate(0, 0.03, 0.16).rotateY(i * 2.094)); gold(new THREE.BoxGeometry(0.55, 0.36, 0.02).rotateX(-0.4).translate(0, 1.2, 0), ROSE); wood(new THREE.BoxGeometry(0.44, 0.30, 0.02).rotateX(-0.4).translate(0, 1.22, 0.03), [0.8, 0.76, 0.78]); }
}

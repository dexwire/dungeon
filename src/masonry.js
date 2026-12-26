import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc } from './glass.js';

/** The stonemason's kit: pieces of wall, arch, column and vault that both levels are put together from. */
export const rnd = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 47.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
export const STONE = [0.50, 0.49, 0.55], PALE = [0.68, 0.65, 0.66], DARK = [0.20, 0.20, 0.25], GOLD = [0.95, 0.62, 0.22], IRON = [0.09, 0.09, 0.11], WOOD = [0.24, 0.13, 0.08], WAX = [1.1, 0.95, 0.70];

/** The middle of one stone in the picture made by `ashlar`. */
const FACE = [((0.5 - rnd(0, 5) * 4) / 4 + 2) % 1, 1 / 16];

/** Gathers coloured pieces and merges them by zone, so whole parts of the building can be skipped when out of view. */
export class Mason {
  constructor(zoneOf) { this.zoneOf = zoneOf; this.zones = new Map(); this.m = new THREE.Matrix4(); }

  add(geo, colour, m = this.m.identity(), { box = true, scale = 0.25 } = {}) {
    const g = geo.index ? geo : geo.clone(); g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, N = p.count;
    if (!g.index) g.setIndex([...Array(N).keys()]);
    const uv = new Float32Array(N * 2), col = new Float32Array(N * 3); let z = 0;
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), y = p.getY(i), w = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); z += w;
      if (box) { if (ay > ax && ay > az) uv.set([x * scale, w * scale], i * 2); else uv.set([(ax > az ? w : x) * scale, y * scale], i * 2); } else uv.set([g.attributes.uv.getX(i) * scale, g.attributes.uv.getY(i) * scale], i * 2);
      if (scale <= 0.02) uv.set([FACE[0] + (uv[i * 2] - Math.round(uv[i * 2])) * 0.1, FACE[1] + (uv[i * 2 + 1] - Math.round(uv[i * 2 + 1])) * 0.05], i * 2);      // plain surfaces keep to the face of one stone, away from the dark joints
      if (!(ax + ay + az > 0.1)) n.setXYZ(i, 0, 1, 0);                    // a point where the shape closes up has no direction of its own, and would draw black
      col.set(colour, i * 3);
    }
    z /= N; const zone = this.zoneOf(z), out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(p.array, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(n.array, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex([...g.index.array]);
    if (!this.zones.has(zone)) this.zones.set(zone, []); this.zones.get(zone).push(out);
  }

  build(mat) { return [...this.zones.values()].map((list) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); return m; }); }
}

/** A wall's own frame: u runs along it, y up, depth away from the room. */
export const frame = (x, z, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
export const archPoints = (u, a, y, rise, n = 10) => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = -a * Math.cos(i / (n * 2) * Math.PI); return new THREE.Vector2(u + t, y + arc(t, a, rise)); });
export const opening = (u, w, n) => [new THREE.Vector2(u - w.a, w.y), ...archPoints(u, w.a, w.spring, w.rise, n), new THREE.Vector2(u + w.a, w.y)];

/** A slab of wall from u0 to u1 with openings cut through it. */
export function slab(u0, u1, y0, y1, holes, depth, door = null) {
  const s = new THREE.Shape(); s.moveTo(u0, y0); if (door) for (const q of [new THREE.Vector2(door.u - door.a, y0), ...archPoints(door.u, door.a, door.spring, door.rise), new THREE.Vector2(door.u + door.a, y0)]) s.lineTo(q.x, q.y);
  s.lineTo(u1, y0); s.lineTo(u1, y1); s.lineTo(u0, y1); s.closePath(); for (const h of holes) s.holes.push(new THREE.Path(h));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Round moulding along a line of points; `side` is any direction roughly across the line. */
export function sweep(pts, r, side = new THREE.Vector3(0, 0, 1), sides = 6, squash = 1) {
  const pos = [], nor = [], uv = [], idx = [], t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); let len = 0;
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); a.crossVectors(t, side).normalize(); b.crossVectors(t, a); if (i) len += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) { const q = j / sides * 6.2832, c = Math.cos(q), s = Math.sin(q); nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); pos.push(p.x + (a.x * c + b.x * s * squash) * r, p.y + (a.y * c + b.y * s * squash) * r, p.z + (a.z * c + b.z * s * squash) * r); uv.push(j / sides * r * 6, len); }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const k = i * (sides + 1) + j, l = k + sides + 1; idx.push(k, k + 1, l, k + 1, l + 1, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const trim = (points, d) => points.map((q) => v3(q.x, q.y, d));

/** Clustered column: rings are [height, size]; lobes are the shafts round it. */
export function column(r, rings, lobes = 8, seg = 48) {
  const pos = [], uv = [], idx = [];
  rings.forEach(([y, s, round = 0]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, k = 0.80 + 0.20 * Math.pow(Math.abs(Math.cos(a * lobes / 2)), 0.7), q = r * s * (k + (1 - k) * round); pos.push(Math.cos(a) * q, y, Math.sin(a) * q); uv.push(a * r, y); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i, l = k + seg + 1; idx.push(k, l, k + 1, k + 1, l, l + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const pierRings = (h) => [[0, 1.55, 1], [0.45, 1.55, 1], [0.55, 1.32, 1], [0.8, 1.32, 1], [1.0, 1, 0], [h - 0.75, 1, 0], [h - 0.72, 1.14, 1], [h - 0.6, 1.14, 1], [h - 0.55, 1.02, 0.2], [h - 0.1, 1.22, 0.7], [h - 0.08, 1.32, 1], [h + 0.12, 1.32, 1], [h + 0.12, 0, 1]];

/** Underside of a vault: `at(u, v)` gives a point for u, v in 0..1; cells where `gone` says so are left out. */
export function web(at, nu, nv, gone = null) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(p.x, p.z + p.y); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, l = k + nu + 1; if (gone) { const c = at((i + 0.5) / nu, (j + 0.5) / nv); if (gone(c.x, c.z)) continue; } idx.push(k, k + 1, l, k + 1, l + 1, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * Lays courses of stone along a curved surface: each triangle is mapped along the slope it lies on, so no stone, and no dark joint between stones, is drawn out into a long streak.
 * For the vaults, whose slopes run along x or z.
 */
export function coursed(geo) {
  const g = geo.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, w = g.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    const nx = n.getX(i) + n.getX(i + 1) + n.getX(i + 2), nz = n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2), alongX = Math.abs(nx) > Math.abs(nz);
    for (let j = i; j < i + 3; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j); if (alongX) w.setXY(j, z, y + (nx < 0 ? -x : x)); else w.setXY(j, x, y + (nz < 0 ? -z : z)); }
  }
  return g;
}

/** Height of a groin vault above its springing, u and v being the distances from its middle. */
export const groin = (u, a, v, b, rise) => Math.max(arc(u, a, rise), arc(v, b, rise));

/** Ribbed groin vault over a rectangle centred at (x, z). */
export function vault(k, x, z, a, b, spring, rise, { gone = null, n = 14, rib = 0.24, ridge = true } = {}) {
  k.add(coursed(web((u, v) => { const X = (u * 2 - 1) * a, Z = (v * 2 - 1) * b; return v3(x + X, spring + groin(X, a, Z, b, rise), z + Z); }, n, n, gone)), PALE, undefined, { box: false });
  const keep = (pts, side, r) => { let run = []; const flush = () => { if (run.length > 1) k.add(sweep(run, r, side), STONE, undefined, { box: false }); run = []; }; for (const p of pts) if (gone?.(p.x, p.z)) flush(); else run.push(p); flush(); };
  const at = (w, h) => { const c = (rise * rise - w * w) / (2 * w); return Math.sqrt(Math.max(0, (w + c) ** 2 - h * h)) - c; };
  for (const s of [-1, 1]) keep(Array.from({ length: 33 }, (_, i) => { const t = i / 16 - 1, h = rise * Math.sin((1 - Math.abs(t)) * Math.PI / 2), q = Math.sign(t); return v3(x + q * at(a, h), spring + h - 0.05, z + s * q * at(b, h)); }), v3(b, 0, -s * a).normalize(), rib);
  if (ridge) { const line = (p, q) => Array.from({ length: 17 }, (_, i) => p.clone().lerp(q, i / 16)), y = spring + rise - 0.04; keep(line(v3(x - a, y, z), v3(x + a, y, z)), v3(0, 0, 1), rib * 0.7); keep(line(v3(x, y, z - b), v3(x, y, z + b)), v3(1, 0, 0), rib * 0.7); if (!gone?.(x, z)) k.add(new THREE.CylinderGeometry(rib * 3, rib * 2.2, 0.5, 12).translate(x, y - 0.1, z), GOLD); }
}

/** Cut stone in courses, half a metre high, tiling every four metres. */
export function ashlar(size = 512) {
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4), rows = 8;
  const vn = (x, y, f, k) => { x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => rnd(((a % f) + f) % f + (((b % f) + f) % f) * f, k); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = y / size * rows, r = Math.floor(v), n = 4 + (r % 3 === 1 ? 1 : 0), u = (x / size + rnd(r, 5)) * n, c = ((Math.floor(u) % n) + n) % n, fx = (u % 1) / n * rows, fy = v % 1, ex = Math.min(fx, rows / n - fx), ey = Math.min(fy, 1 - fy);
    const e = Math.min(1, Math.max(0, (Math.min(ex, ey) + (vn(x / size, y / size, 40, 2) - 0.5) * 0.025 - 0.006) / 0.04)), id = rnd(r * 7 + c, 9), g = vn(x / size, y / size, 16, 1) * 0.6 + vn(x / size, y / size, 64, 3) * 0.4, k = y * size + x;
    H[k] = e * (0.8 + id * 0.3) + g * 0.35; const m = 255 * Math.min(1, (0.52 + 0.48 * e) * (0.66 + 0.20 * id) * (0.74 + 0.45 * g)); col.set([m, m, m, 255], k * 4);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const at = (i, j) => H[((j + size) % size) * size + (i + size) % size], a = (at(x - 1, y) - at(x + 1, y)) * 1.8, b = (at(x, y - 1) - at(x, y + 1)) * 1.8, l = Math.hypot(a, b, 1); nrm.set([(a / l * 0.5 + 0.5) * 255, (b / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * size + x) * 4); }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(col, true), normalMap: tex(nrm) };
}


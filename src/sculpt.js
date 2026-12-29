import * as THREE from 'three';
import { finishOf } from './finish.js';

/** Bodies carved by tools/foes, read from assets/foes. They have to be fetched (`carved`) before a body is put together with `sculpted`. */
const files = new Map(), ready = new Map();
export const carved = (...names) => Promise.all(names.map((n) => { if (!files.has(n)) files.set(n, fetch(`assets/foes/${n}.bin`).then((r) => { if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.arrayBuffer(); }).then((b) => ready.set(n, b)).catch((e) => { files.delete(n); throw e; })); return files.get(n); }));

/** names: the bones of the body it goes with, in their order. dye: changes a colour, given the colour and the name of its material. */
export function sculpted(name, names, dye = null) {
  const data = ready.get(name); if (!data) throw new Error(`${name} has not been fetched`); const size = new DataView(data).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))), n = h.v; let o = 4 + size; const take = (T, l) => { const a = new T(data, o, l); o += Math.ceil(a.byteLength / 4) * 4; return a; };
  const q = take(Uint16Array, n * 3), nr = take(Int16Array, n * 3), idx = take(h.big ? Uint32Array : Uint16Array, h.i), c = take(Uint8Array, n * 3), si = take(Uint8Array, n * 4), sw = take(Uint8Array, n * 4), mat = take(Uint8Array, n), bit = take(Uint8Array, n), g = new THREE.BufferGeometry(), map = h.bones.map((b) => names.indexOf(b)); if (map.includes(-1)) throw new Error(`${name}: ${h.bones[map.indexOf(-1)]}`);
  const F = (w) => new Float32Array(n * w), P = F(3), N = F(3), C = F(3), W = F(4), fin = F(4), wear = F(3), mid = F(3), seed = F(3), S = new Uint16Array(n * 4), looks = h.mats.map((m) => finishOf({ finish: m })), sums = new Map(), tone = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { P[i * 3 + k] = h.lo[k] + q[i * 3 + k] / 65535 * (h.hi[k] - h.lo[k]); N[i * 3 + k] = nr[i * 3 + k] / 32767; tone[k] = 4 * (c[i * 3 + k] / 255) ** 2; } C.set(dye ? dye(tone, h.mats[mat[i]], P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) : tone, i * 3); for (let k = 0; k < 4; k++) { S[i * 4 + k] = map[si[i * 4 + k]]; W[i * 4 + k] = sw[i * 4 + k] / 255; }
    const l = looks[mat[i]]; fin.set([l.layer, l.tiles, l.metal, l.rough], i * 4); wear.set([1, 0, l.bump], i * 3); let b = sums.get(bit[i]); if (!b) sums.set(bit[i], b = { x: 0, y: 0, z: 0, n: 0, s: [Math.random(), Math.random(), Math.random()] }); b.x += P[i * 3]; b.y += P[i * 3 + 1]; b.z += P[i * 3 + 2]; b.n++;
  }
  for (let i = 0; i < n; i++) { const b = sums.get(bit[i]); mid.set([b.x / b.n, b.y / b.n, b.z / b.n], i * 3); seed.set(b.s, i * 3); }
  for (const [k, a, w] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['skinIndex', S, 4], ['skinWeight', W, 4], ['fin', fin, 4], ['wear', wear, 3], ['mid', mid, 3], ['seed', seed, 3], ['lay', P.slice(), 3], ['layN', N.slice(), 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, w)); g.setIndex([...idx]); return g;
}

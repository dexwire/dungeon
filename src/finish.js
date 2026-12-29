import * as THREE from 'three';

/**
 * What the enemies built by code are made of. Each part of a body names a material (`as('marble', colour)`), which brings a small picture of its surface: the lie of it, its hollows, how it shines.
 * The pictures are drawn once when the game starts, sit together in one texture, and are laid on from three sides, so no body needs to be unwrapped. How deep in a corner a point lies, and how much it sticks out, is worked out from the shape itself (`weather`).
 */
const N = 256, { clamp, lerp, smoothstep } = THREE.MathUtils;
/** layer, tiles per metre, metalness, roughness, how deep the relief is */
const LIST = {
  plain: [0, 3, 0, 0.75, 0.35], steel: [1, 2.2, 0.90, 0.34, 0.45], engraved: [2, 3.4, 0.92, 0.32, 0.9], bronze: [3, 2.6, 0.90, 0.42, 0.75], marble: [4, 1.3, 0, 0.42, 0.55], cloth: [5, 5, 0, 0.92, 0.7], leather: [6, 5, 0, 0.62, 0.9], bark: [7, 2.4, 0, 0.90, 1.2], bone: [8, 3.4, 0, 0.55, 0.6],
  script: [9, 3.0, 0, 0.90, 0.25], leaves: [10, 4.5, 0, 0.90, 0.9], feather: [11, 4.2, 0, 0.80, 0.8], fur: [12, 3.2, 0, 0.95, 1.0], wet: [13, 1.8, 0, 0.12, 0.7], crust: [14, 1.8, 0.35, 0.75, 1.2], petal: [15, 2.2, 0, 0.60, 0.6], tooled: [16, 2.2, 0, 0.55, 1.0], leaf: [17, 5, 0, 0.62, 0.7], frost: [18, 2.2, 0, 0.28, 0.7], vane: [19, 1, 0, 0.62, 0.8], barbs: [19, 1, 0.05, 0.40, 0.7],
  gilt: [2, 4.2, 1.0, 0.30, 0.6], silver: [2, 3.0, 1.0, 0.20, 0.55], iron: [3, 3.2, 0.80, 0.58, 0.9], horn: [8, 4.5, 0, 0.35, 0.8], skin: [6, 7, 0, 0.55, 0.45], porcelain: [0, 2, 0, 0.12, 0.10], glass: [0, 2, 0, 0.10, 0.05],
};
export const MATERIALS = LIST, LAYERS = 20;
/** A colour that knows what it is the colour of. more: other tiles, relief, roughness or metalness than usual. */
export const as = (name, colour, more = null) => { if (!LIST[name]) throw new Error(`no finish ${name}`); const c = [...colour]; c.finish = name; c.more = more; return c; };
export const finishOf = (colour, fallback = 'plain') => { const [layer, tiles, metal, rough, bump] = LIST[colour?.finish ?? fallback], m = colour?.more; return { layer, tiles: tiles * (m?.tiles ?? 1), metal: m?.metal ?? metal, rough: m?.rough ?? rough, bump: bump * (m?.bump ?? 1) }; };

// ---------------------------------------------------------------- the pictures
const noises = new Map(), hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise that repeats at the edges, fx by fy lumps across. */
function noise(fx, fy = fx, seed = 0) {
  const key = `${fx} ${fy} ${seed}`; if (noises.has(key)) return noises.get(key); const out = new Float32Array(N * N), g = new Float32Array(fx * fy); for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) g[j * fx + i] = hash(i, j, seed);
  const X = Array.from({ length: N }, (_, x) => { const a = x / N * fx, i = Math.floor(a), f = a - i; return [i, (i + 1) % fx, f * f * (3 - 2 * f)]; });
  for (let y = 0; y < N; y++) { const b = y / N * fy, j = Math.floor(b), q = b - j, v = q * q * (3 - 2 * q), r0 = j * fx, r1 = ((j + 1) % fy) * fx; for (let x = 0; x < N; x++) { const [i, k, u] = X[x], a = g[r0 + i] + (g[r0 + k] - g[r0 + i]) * u, c = g[r1 + i] + (g[r1 + k] - g[r1 + i]) * u; out[y * N + x] = a + (c - a) * v; } } noises.set(key, out); return out;
}
/** Distance to the nearest of n x n scattered points and to the edge between two of them, both repeating. */
function cells(n, seed, squash = 1) {
  const near = new Float32Array(N * N), edge = new Float32Array(N * N), id = new Float32Array(N * N), m = Math.round(n * squash), px = new Float32Array(n * m), py = new Float32Array(n * m), pw = new Float32Array(n * m); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const k = j * n + i; px[k] = 0.15 + 0.7 * hash(i, j, seed); py[k] = 0.15 + 0.7 * hash(i, j, seed + 1); pw[k] = hash(i, j, seed + 2); } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * n, v = y / N * m, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, w = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const o = ((j + q + m) % m) * n + (i + p + n) % n, dx = i + p + px[o] - u, dy = j + q + py[o] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; w = pw[o]; } else if (d < b) b = d; } const k = y * N + x; near[k] = a; edge[k] = b - a; id[k] = w; } return { near, edge, id };
}
/** Lines drawn with a pen, as a height from 0 to 1. draw is called nine times over, so that what leaves on one side comes in on the other. */
function pen(fn, blur = 1.2) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.filter = `blur(${blur}px)`;
  for (const x of [-N, 0, N]) for (const y of [-N, 0, N]) { g.save(); g.translate(x, y); fn(g); g.restore(); } const d = g.getImageData(0, 0, N, N).data, out = new Float32Array(N * N); for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255; return out;
}
const curl = (g, x, y, r, a, s, w) => { g.lineWidth = w; g.beginPath(); for (let k = 0; k <= 26; k++) { const b = a + s * k * 0.36, q = r * (1 - k / 29); g.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } g.stroke(); for (let k = 2; k < 20; k += 4) { const b = a + s * k * 0.36, q = r * (1 - k / 29), X = x + Math.cos(b) * q, Y = y + Math.sin(b) * q; g.beginPath(); g.ellipse(X + Math.cos(b) * w * 2.2, Y + Math.sin(b) * w * 2.2, w * 2.3, w * 1.1, b + s * 0.7, 0, 7); g.fill(); } g.beginPath(); g.arc(x, y, w * 1.4, 0, 7); g.fill(); };
const scroll = (w) => (g) => { for (const [x, y, r, a, s] of [[64, 64, 50, 0.6, 1], [192, 70, 46, 2.6, -1], [70, 194, 46, -0.6, -1], [190, 190, 52, 3.6, 1], [128, 128, 24, 0, 1], [2, 128, 24, 2, -1], [128, 4, 22, 1, -1]]) curl(g, x, y, r, a, s, w); };

/** Each gives [height, brightness round 0.5, roughness round 0.5] for a point. */
const PICTURES = [
  () => { const a = noise(32), b = noise(96); return (k) => [a[k] * 0.5 + b[k] * 0.3, 0.46 + 0.08 * a[k], 0.5]; },
  () => { const a = noise(9), b = noise(128, 6, 1), c = noise(200, 10, 2), s = pen((g) => { for (let i = 0; i < 34; i++) { const x = hash(i, 1, 0) * N, y = hash(i, 2, 0) * N, t = hash(i, 3, 0) * 6.3, l = 14 + 50 * hash(i, 4, 0); g.globalAlpha = 0.3 + 0.7 * hash(i, 5, 0); g.lineWidth = 0.8 + hash(i, 6, 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); } }, 0.4), d = cells(7, 3); return (k) => { const dent = smoothstep(d.near[k], 0.05, 0.42); return [a[k] * 1.4 + dent * 0.8 + b[k] * 0.12 - s[k] * 0.5, 0.40 + 0.10 * b[k] + 0.08 * a[k] - 0.10 * s[k] + 0.04 * dent, 0.34 + 0.18 * c[k] + 0.18 * a[k] - 0.1 * s[k]]; }; },
  () => { const s = pen(scroll(5), 1.4), a = noise(12), b = noise(110, 110, 3); return (k) => [s[k] * 2.6 + b[k] * 0.22, 0.30 + 0.24 * s[k] + 0.08 * a[k], 0.72 - 0.34 * s[k] + 0.1 * a[k]]; },
  () => { const a = noise(10, 10, 1), b = noise(40, 40, 2), c = noise(120, 120, 3), p = cells(26, 9); return (k) => { const pit = 1 - smoothstep(p.near[k], 0.04, 0.05 + 0.34 * p.id[k] ** 3); return [a[k] * 1.6 + b[k] * 0.9 + c[k] * 0.35 - pit * 1.6, 0.34 + 0.22 * a[k] + 0.10 * b[k] - 0.18 * pit, 0.30 + 0.34 * a[k] + 0.12 * b[k]]; }; },
  () => { const a = noise(5, 5, 1), b = noise(11, 11, 2), c = noise(27, 27, 3), d = noise(90, 90, 4), p = cells(5, 4); return (k) => { const w = a[k] * 0.55 + b[k] * 0.30 + c[k] * 0.15, v = Math.abs(w - 0.5), vein = Math.exp(-((v / 0.020) ** 2)), v2 = Math.exp(-(((b[k] * 0.6 + c[k] * 0.4 - 0.46) / 0.022) ** 2)), chip = 1 - smoothstep(p.edge[k], 0.0, 0.018 + 0.03 * c[k]), crack = chip * smoothstep(a[k] * 0.7 + c[k] * 0.3, 0.56, 0.72); return [b[k] * 0.8 + d[k] * 0.22 - crack * 2.2 - vein * 0.25, 0.54 - 0.15 * vein - 0.07 * v2 - 0.24 * crack + 0.10 * (c[k] - 0.5), 0.40 + 0.25 * b[k] + 0.4 * crack]; }; },
  () => { const a = noise(6, 6, 1), b = noise(64, 64, 2); return (k) => { const x = k % N, y = (k / N) | 0, u = Math.sin(x / N * 201.06), v = Math.sin(y / N * 201.06), over = ((x >> 3) + (y >> 3)) % 2 ? Math.abs(u) : Math.abs(v); return [over * 0.9 + a[k] * 1.6 + b[k] * 0.3, 0.38 + 0.14 * over + 0.12 * a[k], 0.55]; }; },
  () => { const c = cells(22, 5), a = noise(8, 8, 3), b = noise(80, 80, 4); return (k) => { const e = smoothstep(c.edge[k], 0, 0.22); return [e * 1.4 + a[k] * 1.2 + b[k] * 0.2, 0.34 + 0.16 * e + 0.12 * a[k], 0.68 - 0.22 * e]; }; },
  () => { const a = noise(26, 3, 1), b = noise(60, 7, 2), c = noise(9, 5, 3), d = noise(90, 90, 5); return (k) => { const r = Math.abs(a[k] * 0.6 + b[k] * 0.25 + c[k] * 0.35 - 0.6) * 3.2, h = Math.min(1, r); return [h * 3.0 + b[k] * 0.8 + d[k] * 0.3, 0.22 + 0.34 * h + 0.10 * c[k], 0.55 + 0.1 * d[k]]; }; },
  () => { const a = noise(46, 4, 1), b = noise(7, 7, 2), p = cells(20, 7, 0.4), d = noise(100, 100, 3); return (k) => { const pore = 1 - smoothstep(p.near[k], 0.03, 0.03 + 0.18 * p.id[k] ** 2), cr = Math.exp(-(((a[k] - 0.5) / 0.05) ** 2)) * smoothstep(b[k], 0.4, 0.7); return [b[k] * 1.3 + d[k] * 0.2 - pore * 1.2 - cr * 0.9, 0.50 + 0.08 * (b[k] - 0.5) - 0.2 * pore - 0.16 * cr, 0.5 + 0.2 * b[k]]; }; },
  () => { const t = pen((g) => { let n = 0; for (let y = 14; y < N; y += 21.33) { let x = 10; while (x < N - 14) { const l = 2 + Math.floor(hash(x, y, 1) * 6); g.lineWidth = 2.1; for (let i = 0; i < l && x < N - 10; i++, x += 5.2) { const q = hash(x, y, ++n), up = q > 0.75 ? 11 : 6.5; g.beginPath(); g.moveTo(x, y + 5); g.lineTo(x + 0.6, y + 5 - up); if (q < 0.55) g.lineTo(x + 3.6, y); if (q < 0.3) g.lineTo(x + 3, y + 5); g.stroke(); } x += 6; } } }, 0.3), a = noise(6, 6, 2), b = noise(70, 70, 3); return (k) => [a[k] * 1.2 + b[k] * 0.3, (0.44 + 0.12 * a[k] + 0.04 * b[k]) * (1 - 0.88 * t[k]), 0.5]; },
  () => { const a = noise(3, 90, 1), b = noise(7, 170, 2); return (k) => { const h = a[k] * 0.6 + b[k] * 0.4; return [h * 3, 0.24 + 0.42 * h, 0.5]; }; },
  // overlapping feathers pointing down, each with a shaft and barbs
  () => (k) => { const x = (k % N) / N, y = ((k / N) | 0) / N; let best = -9, sh = 0.4; for (let r = 0; r < 3; r++) { const V = y * 8 - r * 0.72, row = Math.floor(V), v = V - row, U = x * 6 + (((row % 2) + 2) % 2) * 0.5, u = U - Math.floor(U) - 0.5, w = 0.5 * Math.sqrt(Math.max(0, 1 - Math.max(0, (v * 1.0 - 0.35) / 0.65) ** 2)); if (Math.abs(u) < w) { const h = 1.2 - r * 0.9 + v * 0.5 - Math.abs(u) * 0.9; if (h > best) { best = h; const barb = 0.5 + 0.5 * Math.sin((v * 34 + Math.abs(u) * 40)), shaft = Math.exp(-((u / 0.035) ** 2)), e = smoothstep(w - Math.abs(u), 0, 0.12); sh = 0.28 + 0.20 * e + 0.07 * barb + 0.10 * shaft; best += barb * 0.10 + shaft * 0.25; } } } return [best * 2.2, sh, 0.5]; },
  () => { const a = noise(70, 5, 1), b = noise(120, 9, 2), c = noise(10, 6, 3); return (k) => { const h = a[k] * 0.5 + b[k] * 0.3 + c[k] * 0.4; return [h * 3.2, 0.16 + 0.55 * h, 0.5]; }; },
  () => { const a = noise(4, 6, 1), b = noise(9, 13, 2), c = noise(20, 26, 3); return (k) => { const h = Math.abs(a[k] + b[k] * 0.5 - 0.75) * 1.6 + c[k] * 0.25; return [h * 3, 0.38 + 0.24 * h, 0.35 + 0.35 * c[k]]; }; },
  () => { const c = cells(7, 2), e = cells(19, 8), a = noise(14, 14, 3), b = noise(70, 70, 4); return (k) => { const h = smoothstep(c.edge[k], 0, 0.13), q = smoothstep(e.edge[k], 0, 0.16); return [h * 2.4 + q * 0.6 + a[k] + b[k] * 0.4, 0.14 + 0.26 * h + 0.06 * q + 0.10 * a[k], 0.5 + 0.2 * b[k]]; }; },
  () => { const a = noise(44, 3, 1), b = noise(90, 5, 2), c = noise(7, 5, 3); return (k) => [a[k] * 1.2 + b[k] * 0.6 + c[k] * 1.6, 0.36 + 0.14 * a[k] + 0.12 * c[k], 0.45 + 0.2 * c[k]]; },
  () => { const s = pen((g) => { scroll(4)(g); g.lineWidth = 4; g.strokeRect(6, 6, N - 12, N - 12); }, 1), c = cells(30, 5), a = noise(9, 9, 1); return (k) => { const e = smoothstep(c.edge[k], 0, 0.25); return [e * 0.6 + a[k] - s[k] * 1.8, 0.36 + 0.10 * e + 0.10 * a[k] - 0.16 * s[k], 0.6 - 0.15 * e]; }; },
  () => { const a = noise(8, 8, 1), b = noise(60, 60, 2); return (k) => { const x = (k % N) / N, y = ((k / N) | 0) / N, u = Math.abs(((x * 2) % 1) - 0.5) * 2, vein = Math.exp(-((u / 0.05) ** 2)), side = Math.exp(-((Math.sin((y * 6 + u * 0.7) * 6.2832 / 1) / 0.32) ** 2)) * (1 - u * 0.4); return [-vein * 1.4 - side * 0.7 + a[k] * 0.9 + b[k] * 0.2, 0.40 + 0.12 * vein + 0.08 * side + 0.12 * (a[k] - 0.5), 0.45 + 0.2 * a[k]]; }; },
  () => { const c = cells(6, 3), d = cells(15, 6), a = noise(30, 30, 2); return (k) => { const e = 1 - smoothstep(c.edge[k], 0, 0.06), f = 1 - smoothstep(d.edge[k], 0, 0.07); return [c.id[k] * 1.4 + d.id[k] * 0.7 - e - f * 0.5 + a[k] * 0.2, 0.40 + 0.22 * e + 0.12 * f + 0.08 * c.id[k], 0.35 + 0.3 * f + 0.2 * a[k]]; }; },
  // one feather: its shaft down the middle, barbs that slant away from it, and here and there a split
  () => { const a = noise(5, 9, 1), b = noise(24, 60, 2); return (k) => { const x = (k % N) / N, y = ((k / N) | 0) / N, u = Math.abs(x - 0.5) * 2, shaft = Math.exp(-((u / 0.05) ** 2)), t = (y + u * 0.30) % 1, barb = 0.5 + 0.5 * Math.sin(t * 6.2832 * 22), split = Math.exp(-((((t * 3) % 1 - 0.5) / 0.05) ** 2)) * smoothstep(u, 0.35, 0.8) * smoothstep(a[k], 0.45, 0.65); return [barb * 0.55 * (1 - shaft) + shaft * 2.6 - split * 2 + (1 - u) * 1.2 + b[k] * 0.3, 0.36 + 0.10 * barb + 0.12 * shaft - 0.24 * split - 0.10 * smoothstep(u, 0.75, 1) + 0.10 * a[k], 0.5]; }; },
];
let picture = null;
export function pictures() {
  if (picture) return picture; const out = new Uint8Array(N * N * 4 * LAYERS), H = new Float32Array(N * N);
  PICTURES.forEach((make, l) => {
    const f = make(), at = l * N * N * 4; for (let k = 0; k < N * N; k++) { const [h, b, r] = f(k); H[k] = h; out[at + k * 4 + 2] = clamp(b, 0, 1) * 255; out[at + k * 4 + 3] = clamp(r, 0, 1) * 255; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * 1.1, v = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * 1.1, i = at + (y * N + x) * 4, q = 1 / Math.sqrt(1 + u * u + v * v); out[i] = (0.5 - 0.5 * u * q) * 255; out[i + 1] = (0.5 - 0.5 * v * q) * 255; }
  }); noises.clear();
  picture = new THREE.DataArrayTexture(out, N, N, LAYERS); picture.format = THREE.RGBAFormat; picture.type = THREE.UnsignedByteType; picture.wrapS = picture.wrapT = THREE.RepeatWrapping; picture.minFilter = THREE.LinearMipmapLinearFilter; picture.magFilter = THREE.LinearFilter; picture.generateMipmaps = true; picture.anisotropy = 4; picture.needsUpdate = true; return picture;
}

// ---------------------------------------------------------------- hollows and edges
const WAYS = Array.from({ length: 14 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 14, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** Fills in `wear` on a body standing in its resting pose: x how open to the sky each point is, y how much it stands out. Walks a grid of filled cells, cheap enough to do while loading. */
export function weather(geo, cell = null) {
  geo.computeBoundingBox(); const b = geo.boundingBox, s = new THREE.Vector3(); b.getSize(s); cell ??= Math.max(0.022, Math.max(s.x, s.y, s.z) / 90); const o = b.min.clone().subScalar(cell * 2), X = Math.ceil(s.x / cell) + 5, Y = Math.ceil(s.y / cell) + 5, Z = Math.ceil(s.z / cell) + 5, full = new Uint8Array(X * Y * Z), P = geo.attributes.position, Q = geo.attributes.normal, I = geo.index, n = I ? I.count : P.count;
  const mark = (x, y, z) => { full[Math.floor((x - o.x) / cell) + X * (Math.floor((y - o.y) / cell) + Y * Math.floor((z - o.z) / cell))] = 1; }, p = [0, 0, 0].map(() => [0, 0, 0]);
  for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) { const j = I ? I.getX(i + k) : i + k; p[k][0] = P.getX(j); p[k][1] = P.getY(j); p[k][2] = P.getZ(j); } const [A, B, C] = p, l = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2])), m = Math.min(24, Math.ceil(l / cell)); for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const a = u / m, c = v / m, d = 1 - a - c; mark(A[0] * d + B[0] * a + C[0] * c, A[1] * d + B[1] * a + C[1] * c, A[2] * d + B[2] * a + C[2] * c); } }
  const out = geo.attributes.wear.array, at = (x, y, z) => { const i = Math.floor((x - o.x) / cell), j = Math.floor((y - o.y) / cell), k = Math.floor((z - o.z) / cell); return i < 0 || j < 0 || k < 0 || i >= X || j >= Y || k >= Z ? 0 : full[i + X * (j + Y * k)]; };
  for (let i = 0; i < P.count; i++) {
    const nx = Q.getX(i), ny = Q.getY(i), nz = Q.getZ(i), x = P.getX(i) + nx * cell * 1.3, y = P.getY(i) + ny * cell * 1.3, z = P.getZ(i) + nz * cell * 1.3; let dark = 0, all = 0, inside = 0; for (const [a, c, d] of WAYS) { const dot = a * nx + c * ny + d * nz; if (dot > 0.15) { all += dot; for (const q of [1.2, 2.4, 4.2, 7]) if (at(x + a * q * cell, y + c * q * cell, z + d * q * cell)) { dark += dot * (1 - q / 9); break; } } else if (dot < -0.05) for (const q of [2.2, 4]) inside += at(P.getX(i) + a * q * cell, P.getY(i) + c * q * cell, P.getZ(i) + d * q * cell); }
    out[i * 3] = 1 - Math.min(1, dark / Math.max(all, 1e-3)) * 0.85; out[i * 3 + 1] = clamp(1 - inside / 7, 0, 1) * out[i * 3];
  }
  return geo;
}

// ---------------------------------------------------------------- the shader
// what gathers in the hollows of each layer, and how much
const GRIME = [[0.3, 0.28, 0.25, 0.25], [0.10, 0.09, 0.08, 0.5], [0.08, 0.05, 0.03, 0.75], [0.10, 0.30, 0.25, 0.7], [0.20, 0.23, 0.18, 0.45], [0.15, 0.12, 0.10, 0.35], [0.10, 0.06, 0.04, 0.5], [0.06, 0.09, 0.03, 0.6], [0.28, 0.18, 0.08, 0.7], [0.30, 0.17, 0.07, 0.5], [0.25, 0.14, 0.06, 0.5], [0.15, 0.13, 0.14, 0.4], [0.1, 0.08, 0.07, 0.4], [0.01, 0.01, 0.03, 0.4], [0.03, 0.02, 0.02, 0.7], [0.12, 0.01, 0.10, 0.45], [0.05, 0.02, 0.01, 0.6], [0.02, 0.05, 0.02, 0.5], [0.08, 0.16, 0.30, 0.4], [0.14, 0.14, 0.17, 0.55]];
/** Lays the pictures on. Goes over whatever the material does already, and needs the attributes that `forge` and `sculpted` give. */
export function finish(m) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} finish`; const pics = { value: pictures() };
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.pics = pics;
    s.vertexShader = `attribute vec4 fin; attribute vec3 wear, lay, layN; flat varying vec4 vFin; varying vec3 vWear, vRest, vRestN; varying mat3 vTurn;\n${s.vertexShader}`.replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
      vFin = fin; vWear = wear; vRest = lay; vRestN = layN;
      #ifdef USE_SKINNING
        vTurn = normalMatrix * mat3(skinMatrix);
      #else
        vTurn = normalMatrix;
      #endif`);
    s.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray pics; flat varying vec4 vFin; varying vec3 vWear, vRest, vRestN; varying mat3 vTurn; const vec4 GRIME[${LAYERS}] = vec4[${LAYERS}](${GRIME.map((c) => `vec4(${c.map((x) => x.toFixed(3)).join(',')})`).join(',')});\n${s.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fw = pow(abs(normalize(vRestN)), vec3(4.)); fw /= fw.x + fw.y + fw.z; vec3 fq = vRest * vFin.y; int fl = int(vFin.x + .5);
        vec4 fx = texture(pics, vec3(fq.z, -fq.y, vFin.x)), fy = texture(pics, vec3(fq.x, -fq.z, vFin.x)), fz = texture(pics, vec3(fq.x, -fq.y, vFin.x)), ft = fx * fw.x + fy * fw.y + fz * fw.z;
        float far = texture(pics, vec3((fq.xy + fq.zz * vec2(.7, .4)) * .17, 0.)).b * 2. + texture(pics, vec3((fq.zy + fq.xx * .6) * .11, 4.)).b - 1.5;      // broad blotches, so that no two parts are quite alike
        float open = vWear.x, cut = smoothstep(.45, .95, vWear.y); vec4 grime = GRIME[fl]; float dirt = clamp((1. - open) * 1.25 + (.42 - ft.b) * 1.6, 0., 1.) * grime.a;
        diffuseColor.rgb *= (ft.b * 2.1 + .06) * (1. + (fl == 9 ? .28 : .55) * far); diffuseColor.rgb = mix(diffuseColor.rgb, grime.rgb * (dot(diffuseColor.rgb, vec3(.4)) + .02), dirt); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.55 + .012, cut * .55 * ft.b * 2.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFin.w + (ft.a - .5) * .7 + dirt * .35 - cut * .10, .06, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.z * (1. - dirt * .75);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 a = fx.rgb * 2. - 1., b = fy.rgb * 2. - 1., c = fz.rgb * 2. - 1.; vec3 g = vec3(0., -a.g, a.r) * fw.x + vec3(b.r, 0., -b.g) * fw.y + vec3(c.r, -c.g, 0.) * fw.z; normal = normalize(normal + normalize(vTurn[0] + vec3(1e-6)) * g.x * vWear.z + normalize(vTurn[1] + vec3(1e-6)) * g.y * vWear.z + normalize(vTurn[2] + vec3(1e-6)) * g.z * vWear.z); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { float shut = mix(.30, 1., open); reflectedLight.directDiffuse *= mix(.55, 1., open); reflectedLight.indirectDiffuse *= shut; reflectedLight.directSpecular *= shut; reflectedLight.indirectSpecular *= shut * shut; }');
  };
}

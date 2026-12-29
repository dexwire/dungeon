import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd, GOLD, v3 } from '../masonry.js';
import { litStone } from '../glow.js';

/** What all four rooms of the library are furnished with: bookcases, books, floating candles, loose pages, and the light they stand in. */
export const WALNUT = [0.33, 0.175, 0.09], OAK = [0.46, 0.26, 0.13], BAIZE = [0.05, 0.17, 0.12], PAPER = [0.95, 0.84, 0.62], INK = [0.02, 0.018, 0.035], SLATE = [0.27, 0.31, 0.33], MOSS = [0.36, 0.42, 0.39];
const HIDES = ['#5c1a1c', '#7a2a1e', '#23402f', '#17324a', '#3b2352', '#4a3018', '#6b4a1f', '#1f2226', '#52122e', '#2f4a4a', '#73351a', '#2a2a4e'];
const draw = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const picture = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// ---------------------------------------------------------------- writing
/** Lines of a script nobody can read. */
export function script(g, x, y, w, h, line, seed, colour = '#33230f') {
  g.strokeStyle = colour; g.lineCap = 'round'; let n = 0; const s = line * 0.30;
  for (let Y = y + line * 0.7; Y < y + h; Y += line) {
    const end = x + w * (rnd(seed, ++n) > 0.85 ? 0.35 + 0.5 * rnd(seed, n + 50) : 1); let X = x + (rnd(seed, n + 90) > 0.86 ? line * 1.6 : 0);
    while (X < end - s * 2) {
      const len = 2 + Math.floor(rnd(seed + n, X) * 7); g.lineWidth = Math.max(0.7, line * 0.13);
      for (let i = 0; i < len && X < end; i++, X += s * 0.95) { const k = rnd(X * 3 + seed, n), up = k > 0.75 ? 1.9 : 1; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + s * 0.1, Y - s * up); if (k < 0.5) g.lineTo(X + s * 0.7, Y - s * 0.75); if (k < 0.28) g.lineTo(X + s * 0.6, Y); if (k > 0.55 && k < 0.65) g.lineTo(X - s * 0.3, Y + s * 0.8); g.stroke(); }
      X += s * 1.1;
    }
  }
}
/** An initial in gold on a coloured ground, as big as a chapter deserves. */
export function initial(g, x, y, s, letter, ground = '#1d3f8a') {
  g.save(); g.fillStyle = '#c9952e'; g.fillRect(x, y, s, s); g.fillStyle = ground; g.fillRect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88); g.strokeStyle = '#e8d6a0'; g.lineWidth = s * 0.012;
  for (let i = 0; i < 9; i++) { const a = rnd(i, s) * 6.28, r = s * (0.1 + 0.28 * rnd(i, 3)), X = x + s / 2 + Math.cos(a) * s * 0.28, Y = y + s / 2 + Math.sin(a) * s * 0.28; g.beginPath(); g.arc(X, Y, r * 0.4, a, a + 4.4); g.stroke(); g.fillStyle = i % 2 ? '#a3271f' : '#2f7a4a'; g.beginPath(); g.arc(X + Math.cos(a) * r * 0.4, Y + Math.sin(a) * r * 0.4, s * 0.025, 0, 7); g.fill(); }
  g.fillStyle = '#eec25a'; g.strokeStyle = '#3a220a'; g.lineWidth = s * 0.02; g.font = `700 ${s * 0.86}px "Times New Roman", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, x + s / 2, y + s * 0.54); g.strokeText(letter, x + s / 2, y + s * 0.54); g.restore();
}
export function vellum(g, x, y, w, h, seed = 1) {
  g.fillStyle = '#d9c294'; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < 40; i++) { const X = x + rnd(i, seed) * w, Y = y + rnd(i, seed + 1) * h, r = w * (0.05 + 0.25 * rnd(i, seed + 2)), k = g.createRadialGradient(X, Y, 0, X, Y, r), c = rnd(i, seed + 3) > 0.5 ? '120,80,30' : '250,235,195'; k.addColorStop(0, `rgba(${c},.13)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(X - r, Y - r, 2 * r, 2 * r); }
  const e = g.createLinearGradient(x, 0, x + w, 0); for (const [q, a] of [[0, 0.38], [0.08, 0], [0.92, 0], [1, 0.38]]) e.addColorStop(q, `rgba(90,52,16,${a})`); g.fillStyle = e; g.fillRect(x, y, w, h); g.restore();
}

// ---------------------------------------------------------------- one picture for every book: 32 spines, 8 shelves of them seen from afar, and 4 pages. Regions in pixels of 2048 x 1024
const SPINE = (i) => [(i % 16) * 64, Math.floor(i / 16) * 300, 64, 300], ROW = (i) => [1024, i * 100, 1024, 100], LEAF = (i) => [1024 + i * 160, 804, 156, 216], EDGE = [0, 620, 200, 60], BLANK = [220, 620, 60, 60];
const uvOf = ([x, y, w, h]) => [(x + 1) / 2048, 1 - (y + h - 1) / 1024, (x + w - 1) / 2048, 1 - (y + 1) / 1024];
let atlas = null;
export function bookTexture() {
  if (atlas) return atlas; const [c, g] = draw(2048, 1024); g.fillStyle = '#0a0706'; g.fillRect(0, 0, 2048, 1024);
  const spine = (x, y, w, h, i) => {
    const s = g.createLinearGradient(x, 0, x + w, 0); g.fillStyle = HIDES[(i * 5 + (i >> 3)) % HIDES.length]; g.fillRect(x, y, w, h); s.addColorStop(0, 'rgba(0,0,0,.62)'); s.addColorStop(0.32, 'rgba(255,240,210,.16)'); s.addColorStop(0.6, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.62)');
    const gold = i % 4 === 3 ? '#8d8470' : '#d09a3c', n = 3 + (i % 3); g.fillStyle = gold; for (const q of [0.03, 0.95]) g.fillRect(x, y + h * q, w, h * 0.014);
    for (let j = 0; j <= n; j++) { const Y = y + h * (0.09 + 0.8 * j / n); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, Y + h * 0.012, w, h * 0.014); g.fillStyle = i % 5 === 2 ? 'rgba(255,255,255,.14)' : gold; g.fillRect(x, Y, w, h * 0.012); if (j < n && (j + i) % 2) { g.fillStyle = gold; const X = x + w / 2, m = Y + h * 0.4 / n, r = w * 0.17; g.beginPath(); g.moveTo(X, m - r * 1.4); g.lineTo(X + r, m); g.lineTo(X, m + r * 1.4); g.lineTo(X - r, m); g.fill(); } }
    if (i % 3 !== 1) { const Y = y + h * (0.10 + 0.8 / n), k = h * 0.72 / n; g.fillStyle = i % 2 ? '#1a0f0a' : '#3a0d10'; g.fillRect(x + w * 0.06, Y, w * 0.88, k); g.fillStyle = gold; for (let j = 0; j < 3; j++) g.fillRect(x + w * (0.2 + 0.08 * rnd(i, j)), Y + k * (0.22 + 0.24 * j), w * (0.44 + 0.14 * rnd(i, j + 4)), Math.max(1, k * 0.09)); }
    g.fillStyle = s; g.fillRect(x, y, w, h);
  };
  for (let i = 0; i < 32; i++) spine(...SPINE(i), i);
  for (let r = 0; r < 8; r++) { const [X, Y, W, H] = ROW(r); for (let x = 0, i = 0; x < W; i++) { const w = 9 + 13 * rnd(i, r + 7), h = H * (0.66 + 0.32 * rnd(i, r + 17)); if (rnd(i, r + 27) > 0.05) spine(X + x, Y + H - h, Math.min(w, W - x) - 0.6, h, Math.floor(rnd(i, r + 37) * 32)); x += w; } }
  for (let i = 0; i < 4; i++) { const [x, y, w, h] = LEAF(i); vellum(g, x, y, w, h, i + 3); script(g, x + 16, y + 18, w - 32, h - 36, 9.5, i + 4); if (i !== 2) initial(g, x + 16, y + 18, 42, 'MSAD'[i], ['#1d3f8a', '#7a1c22', '', '#1f5a3c'][i]); }
  { const [x, y, w, h] = EDGE; g.fillStyle = '#d8c49a'; g.fillRect(x, y, w, h); for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(90,60,25,${0.1 + 0.3 * rnd(i, 1)})`; g.fillRect(x, y + rnd(i, 2) * h, w, 1); } } g.fillStyle = '#fff'; g.fillRect(...BLANK);
  return (atlas = picture(c));
}

/** Gathers books and pages, which all share that picture. */
export class Books {
  constructor(zoneOf) { this.zoneOf = zoneOf; this.zones = new Map(); }
  _z(z) { const k = this.zoneOf(z); if (!this.zones.has(k)) this.zones.set(k, { p: [], n: [], u: [], c: [], i: [] }); return this.zones.get(k); }
  /** Points are in a frame F; u runs along the shelf, y up, d into the wall. */
  _quad(o, F, pts, nor, uv, tint) { const b = o.p.length / 3, a = this._a ??= v3(0, 0, 0); pts.forEach((q, i) => { a.set(...q).applyMatrix4(F); o.p.push(a.x, a.y, a.z); a.set(...(Array.isArray(nor[0]) ? nor[i] : nor)).transformDirection(F); o.n.push(a.x, a.y, a.z); o.u.push(...uv[i]); o.c.push(...tint); }); o.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }

  /** One book standing with its spine towards the room. d: how far its spine is from the wall frame, negative being out into the room. lean: radians. */
  stand(F, z, u, y, w, h, d, i, lean = 0) {
    const o = this._z(z), [a, b, c, e] = uvOf(SPINE(i % 32)), t = 0.78 + 0.45 * rnd(i, 5), tint = [t, t, t], sin = Math.sin(lean), cos = Math.cos(lean), P = (x, Y, D) => [u + x * cos + Y * sin, y + Y * cos - x * sin, D], deep = 0.4, r = w * 0.28;
    const xs = [0, 0.3, 0.7, 1], ds = [r, 0, 0, r], ns = [[-0.8, 0, -0.6], [-0.3, 0, -1], [0.3, 0, -1], [0.8, 0, -0.6]];
    for (let j = 0; j < 3; j++) { const x0 = xs[j] * w, x1 = xs[j + 1] * w, U0 = c + (a - c) * xs[j], U1 = c + (a - c) * xs[j + 1]; this._quad(o, F, [P(x1, 0, d + ds[j + 1]), P(x0, 0, d + ds[j]), P(x0, h, d + ds[j]), P(x1, h, d + ds[j + 1])], [ns[j + 1], ns[j], ns[j], ns[j + 1]], [[U1, b], [U0, b], [U0, e], [U1, e]], tint); }
    const [p, q, s, v] = uvOf(EDGE); this._quad(o, F, [P(w, h, d + r), P(0, h, d + r), P(0, h, d + deep), P(w, h, d + deep)], [0, 1, 0], [[p, q], [p, v], [s, v], [s, q]], tint);
    const m = (a + c) / 2, side = [[m, b], [m, b], [m, e], [m, e]], dim = tint.map((x) => x * 0.8); this._quad(o, F, [P(0, 0, d + r), P(0, 0, d + deep), P(0, h, d + deep), P(0, h, d + r)], [-1, 0, 0], side, dim); this._quad(o, F, [P(w, 0, d + deep), P(w, 0, d + r), P(w, h, d + r), P(w, h, d + deep)], [1, 0, 0], side, dim);
  }
  /** A whole shelf of them, painted, for up where nobody gets close. */
  row(F, z, u0, u1, y, h, d, i) { const [a, b, c, e] = uvOf(ROW(i % 8)), k = Math.min(1, (u1 - u0) / 5), off = rnd(i, 3) * (1 - k) * (c - a), t = 0.8 + 0.35 * rnd(i, 4); this._quad(this._z(z), F, [[u1, y, d], [u0, y, d], [u0, y + h, d], [u1, y + h, d]], [0, 0, -1], [[a + off, b], [a + off + k * (c - a), b], [a + off + k * (c - a), e], [a + off, e]], [t, t, t]); }
  /** A sheet of vellum: M places it, facing up its own +z. */
  leaf(M, z, w, h, i, curl = 0, tint = 1) { const o = this._z(z), [a, b, c, e] = uvOf(LEAF(i % 4)), n = 4, y = (q) => (q - 0.5) * h, bow = (q) => curl * (q - 0.5) ** 2 * 4; for (let j = 0; j < n; j++) { const p = j / n, q = (j + 1) / n, N = (t) => [0, -curl * 8 * (t - 0.5) / h, 1], T = [tint, tint, tint]; this._quad(o, M, [[-w / 2, y(p), bow(p)], [w / 2, y(p), bow(p)], [w / 2, y(q), bow(q)], [-w / 2, y(q), bow(q)]], [N(p), N(p), N(q), N(q)], [[a, b + (e - b) * p], [c, b + (e - b) * p], [c, b + (e - b) * q], [a, b + (e - b) * q]], T); } }
  /** An open book lying flat, wide side along x. */
  open(M, z, s, i) { for (const q of [-1, 1]) this.leaf(M.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, q * -0.10, 0)).setPosition(q * 0.36 * s, 0.07 * s, 0)), z, 0.72 * s, 1.0 * s, i + (q > 0), 0); }

  build(material) {
    return [...this.zones.values()].map((o) => { const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.u, 2], ['color', o.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.setIndex(o.i); const m = new THREE.Mesh(g, material); m.matrixAutoUpdate = false; g.computeBoundingSphere(); return m; });
  }
}

/**
 * A bookcase from u0 to u1 in a wall's frame, its front `out` metres into the room. k: the mason. b: the books. z: where it stands, for the zones.
 * real: up to this height the books are separate things, above it they are painted. gaps: how many are missing.
 */
export function bookcase(k, b, F, z, { u0, u1, y0 = 0, y1, out = 0.72, step = 0.86, real = 5, seed = 1, gaps = 0.12, back = true, crown = true }) {
  const plain = { scale: 0.02 }, W = u1 - u0, n = Math.max(1, Math.round(W / 2.7)), rows = Math.max(1, Math.round((y1 - y0 - 0.55) / step)), dy = (y1 - y0 - 0.55) / rows, box = (w, h, d, u, y, dd, c) => k.add(new THREE.BoxGeometry(w, h, d).translate(u, y, dd), c, F, plain);
  if (back) box(W, y1 - y0, 0.08, (u0 + u1) / 2, (y0 + y1) / 2, -0.05, [0.07, 0.04, 0.025]); box(W + 0.12, 0.38, out + 0.06, (u0 + u1) / 2, y0 + 0.19, -out / 2, WALNUT); box(W + 0.06, 0.06, out + 0.12, (u0 + u1) / 2, y0 + 0.41, -out / 2, GOLD);
  if (crown) { box(W + 0.3, 0.24, out + 0.22, (u0 + u1) / 2, y1 + 0.02, -out / 2, WALNUT); box(W + 0.42, 0.07, out + 0.32, (u0 + u1) / 2, y1 + 0.17, -out / 2, GOLD); }
  for (let i = 0; i <= n; i++) { const u = u0 + W * i / n; box(0.16, y1 - y0 - 0.1, out, u, (y0 + y1) / 2, -out / 2, WALNUT); box(0.07, y1 - y0 - 0.5, 0.05, u, (y0 + y1) / 2, -out - 0.02, GOLD); }
  for (let r = 0; r <= rows; r++) { const y = y0 + 0.44 + r * dy; if (r) box(W, 0.07, out - 0.04, (u0 + u1) / 2, y, -out / 2 + 0.02, OAK);
    if (r < rows) for (let i = 0; i < n; i++) {
      const a = u0 + W * i / n + 0.09, e = u0 + W * (i + 1) / n - 0.09, id = seed * 97 + r * 13 + i * 7, base = y + 0.035;
      if (y > real) { b.row(F, z, a, e, base, dy * 0.9, -out + 0.16, id); continue; }
      for (let u = a + 0.02 + 0.1 * rnd(id, 2), j = 0; u < e - 0.12; j++) {
        const q = id * 31 + j, w = Math.min(0.09 + 0.15 * rnd(q, 1) ** 1.5, e - u), h = dy * (0.60 + 0.28 * rnd(q, 2)); if (rnd(q, 3) < gaps) { u += 0.12 + 0.4 * rnd(q, 4); continue; }
        const lean = rnd(q, 5) > 0.93 && u + h * 0.3 < e ? 0.26 : 0; b.stand(F, z, u, base, w, h, -out + 0.08 + 0.12 * rnd(q, 6), Math.floor(rnd(q, 7) * 32), lean); u += w + 0.006 + (lean ? h * 0.27 : 0);
      }
    }
  }
}

// ---------------------------------------------------------------- light
/**
 * The light in a room: lamps gathers every cluster of candles as [x, y, z, strength], and each stone adds up the ones within reach.
 * low, high: colour of the gloom near the floor and under the vault. moon: GLSL for a function `vec3 moon(vec3 p)`.
 */
export const lightOf = (n, { low, high, moon = 'vec3 moon(vec3 p){ return vec3(0.); }' }) => /* glsl */`
  uniform vec4 lamp[${n}]; ${moon}
  vec3 lamps(vec3 p, vec3 n){ float e=0.; for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-p; float l=dot(d,d); if(l<324.){ float far=1.-l/324.; e+=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*lamp[i].w*far*far/(1.+.13*l)*flick(float(i)*1.7); } } return vec3(1.,.60,.28)*e*1.15; }
  vec3 gloom(vec3 p, vec3 n){ vec3 c=mix(vec3(${low}),vec3(${high}),clamp(p.y*.07,0.,1.))*(.72+.42*n.y); return c*(1.+flash*1.1)+flash*vec3(.03,.08,.12); }`;
export const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*2.);';
/** Tall windows down the right-hand wall, one to a bay, that the moon shines through. */
export const windowMoon = ({ half, south, north, bay, a, y0, y1 }) => /* glsl */`vec3 moon(vec3 p){ if(p.x>${(half - 0.1).toFixed(2)}) return vec3(0.); vec3 q=p+moonDir*((${half.toFixed(2)}-p.x)/moonDir.x); vec2 g=vec2((mod(q.z-(${south.toFixed(2)}),${bay.toFixed(2)})-${(bay / 2).toFixed(2)})/${(2 * a).toFixed(2)}+.5,(q.y-${y0.toFixed(2)})/${(y1 - y0).toFixed(2)}); if(any(greaterThan(abs(g-.5),vec2(.5)))||q.z>${north.toFixed(2)}||q.z<${south.toFixed(2)}) return vec3(0.); return (textureLod(panes,vec2((2.+1.-g.x)/6.,g.y),2.).rgb*2.2+vec3(.08,.16,.20))*vec3(.8,1.05,1.15); }`;
/** Polished floors show the lamps again, upside down. gloss: 0..1. */
export const mirror = (n, gloss) => /* glsl */`{ vec3 V=normalize(wp-cameraPosition), M=normalize(vec3((n2(wp.xz*1.7)-.5)*.05,1.,(n2(wp.xz*1.7+9.)-.5)*.05)), R=reflect(V,M); R.y=max(R.y,.02); float fres=.05+.75*pow(1.-max(0.,-V.y),4.); vec3 refl=vec3(.012,.022,.026); for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-wp; float l=length(d), k=dot(R,d)/l; if(k>.9&&l<30.) refl+=vec3(1.9,.98,.34)*min(1.,lamp[i].w*.3)*(pow(k,50.+l*l)*.9+(k-.9)*.5); } reflectedLight.directDiffuse+=refl*fres*${gloss}; }`;

/** The candles of a room: some stand on things, some hang in the air and bob. Each is [x, y, z, height, radius, whether it floats]. */
export function candleMesh(list, shared, px) {
  const wax = mergeGeometries(list.map(([x, y, z, h, r, f], i) => {
    const g = new THREE.CylinderGeometry(r * 0.86, r, h, 8, 3).translate(0, h / 2, 0), p = g.attributes.position, n = p.count; for (let j = 0; j < n; j++) if (f && p.getY(j) < 0.01) p.setXYZ(j, p.getX(j) * 0.3, -h * 0.14, p.getZ(j) * 0.3); const up = Array.from({ length: n }, (_, j) => p.getY(j) / h);      // those in the air end in a drip
    g.translate(x, y, z); g.setAttribute('up', new THREE.Float32BufferAttribute(up, 1)); g.setAttribute('bob', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0).map((_, j) => (j % 2 ? f ? 1 : 0 : i * 1.37 % 6.28)), 2)); return g;
  })), BOB = 'attribute vec2 bob; uniform float time; vec3 float_(vec3 p){ p+=bob.y*vec3(.10*sin(time*.41+bob.x*3.),.20*sin(time*.63+bob.x),.10*cos(time*.37+bob.x*2.)); return p; }';
  const m = new THREE.Mesh(wax, new THREE.ShaderMaterial({ uniforms: { time: shared.time }, vertexShader: `${BOB} attribute float up; varying float v; varying vec3 n; void main(){ v=up; n=normalMatrix*normal; gl_Position=projectionMatrix*viewMatrix*vec4(float_(position),1.); }`,
    fragmentShader: 'varying float v; varying vec3 n; void main(){ float k=.45+.55*max(0.,normalize(n).z); gl_FragColor=vec4(mix(vec3(.30,.20,.11),vec3(1.5,.88,.38),pow(clamp(v,0.,1.),2.2))*k,1.); }' })); m.frustumCulled = false;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([x, y, z, h]) => [x, y + h + 0.09, z]), 3)); g.setAttribute('bob', new THREE.Float32BufferAttribute(list.flatMap((c, i) => [i * 1.37 % 6.28, c[5] ? 1 : 0]), 2)); g.setAttribute('size', new THREE.Float32BufferAttribute(list.map((c) => 0.8 + c[4] * 9), 1));
  const f = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, px }, vertexShader: `${BOB} attribute float size; uniform float px; varying float f; void main(){ vec3 p=float_(position); vec4 m=viewMatrix*vec4(p,1.); f=.8+.2*sin(time*11.+bob.x*31.)*sin(time*7.+bob.x*23.); gl_Position=projectionMatrix*m; gl_PointSize=min(260.,px*58.*size/max(.3,-m.z)); }`,
    fragmentShader: 'varying float f; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float y=-p.y; float halo=pow(max(0.,1.-length(p)),2.2)*.30; vec2 q=vec2(p.x*(5.2+6.*max(0.,y)),(y-.05)*(y>.05?2.7/f:4.6)); float core=smoothstep(1.,.25,length(q)); gl_FragColor=vec4((vec3(1.6,.62,.18)*halo+vec3(2.6,1.55,.55)*core)*f,1.); }' })); f.frustumCulled = false; f.renderOrder = 3; return [m, f];
}

/** Pages that never settle: they drift down round whoever is there, wherever that is. high: how far up they start. */
export function pageMesh(count, high, shared, centre) {
  const pos = [], uv = [], seed = [], idx = []; for (let i = 0; i < count; i++) { const s = [rnd(i, 1), rnd(i, 2), rnd(i, 3), rnd(i, 4)], [a, b, c, e] = uvOf(LEAF(i % 4)), w = 0.17, h = 0.24, n = pos.length / 3; for (let j = 0; j <= 3; j++) for (const x of [0, 1]) { pos.push((x - 0.5) * 2 * w, (j / 3 - 0.5) * 2 * h, 0); uv.push(a + (c - a) * x, b + (e - b) * j / 3); seed.push(...s); if (j < 3 && x) { const q = n + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { time: shared.time, map: { value: bookTexture() }, centre, high: { value: high }, flash: shared.flash, bounds: { value: new THREE.Vector4(-99, 99, -999, 999) } },
    vertexShader: `attribute vec4 seed; uniform float time, high; uniform vec3 centre; uniform vec4 bounds; varying vec2 u; varying float k, d;
      void main(){ u=uv; float t=time*(.22+.25*seed.w)+seed.y*90., a=time*(.5+.8*seed.z)+seed.x*50.; vec3 c=vec3(seed.x*32.,mod(seed.y*high-time*(.22+.25*seed.w),high),seed.z*32.); c.xz+=vec2(sin(t*1.9),cos(t*1.3))*1.3; c.xz=mod(c.xz-centre.xz+16.,32.)-16.+centre.xz;
        vec3 p=position; p.z+=.10*sin(p.y*7.+a*2.); float s=sin(a), q=cos(a), b=1.1+.7*sin(t*1.9), S=sin(b), C=cos(b); p=vec3(p.x*q-p.y*s,p.x*s+p.y*q,p.z); p=vec3(p.x,p.y*C-p.z*S,p.y*S+p.z*C); vec3 n=vec3(0.,-S,C);
        float in_=step(bounds.x,c.x)*step(c.x,bounds.y)*step(bounds.z,c.z)*step(c.z,bounds.w); p*=in_; p+=c; vec4 m=viewMatrix*vec4(p,1.); d=-m.z; k=.55+.45*abs(n.y); k*=smoothstep(0.,.5,c.y)*smoothstep(high,high-1.,c.y); gl_Position=projectionMatrix*m; }`,
    fragmentShader: 'uniform sampler2D map; uniform float flash; varying vec2 u; varying float k, d; void main(){ vec3 c=texture2D(map,u).rgb; gl_FragColor=vec4(c*vec3(.95,.72,.46)*(.35+.65*k)*(1.+flash),min(1.,k*2.)*smoothstep(1.6,3.6,d)*smoothstep(17.,12.,d)); }' })); m.frustumCulled = false; m.renderOrder = 2; return m;
}

export const surface = (shared, textures, key, light, ground) => litStone(shared, textures, { key: `library-${key}`, light, shade: SHADE, ground });

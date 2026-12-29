import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc } from '../glass.js';
import { Mason, frame, archPoints, slab, sweep, trim, v3, column, rnd } from '../masonry.js';
import { DOOR } from '../doors.js';
import { litStone } from '../glow.js';
import { DARK, HUES, SHADE, lightOf, mirrored } from './dark.js';

/** What the four rooms of the ossuary are put together from: walls of stacked bone, skulls by the hundred, wax, a little gold, and lamps that nobody has lit for a long time. */
export const BONE = [0.86, 0.76, 0.58], OLD = [0.60, 0.48, 0.33], PALLID = [0.98, 0.92, 0.78], EARTH = [0.34, 0.27, 0.22], ROCK = [0.52, 0.47, 0.44], TRIM = [0.72, 0.66, 0.58], HOLE = [0.025, 0.018, 0.015], TALLOW = [0.95, 0.84, 0.60], GOLD = [0.95, 0.60, 0.20], TARNISH = [0.42, 0.25, 0.09], IRON = [0.07, 0.065, 0.07];
export const FAR = 60, PLAIN = { scale: 0.02 }, SMOOTH = { box: false }, { PI } = Math, TAU = PI * 2;
export { rnd, frame, v3, sweep, slab, trim, archPoints, column };
const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), clamp01 = (x) => Math.min(1, Math.max(0, x));

// ---------------------------------------------------------------- bones
/** Paints geometry in one colour, ready to be merged. */
export const dyed = (geo, c) => { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, i * 3); const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(k, 3)); return o; };
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z);
/** A skull about as big as a real one, looking along +z, its underside at y = 0. jaw: with the lower one. */
export function skull({ jaw = false, fine = 1 } = {}) {
  const S = Math.round(12 * fine), T = Math.round(9 * fine), out = [], W = [1, 1, 1], D = [0.03, 0.02, 0.015]; const add = (g, c = W) => out.push(dyed(g, c));
  add(ball(0.112, 0, 0.142, -0.012, 0.86, 0.92, 1.10, S, T)); add(ball(0.074, 0, 0.082, 0.058, 0.92, 0.86, 0.80, S, T)); add(ball(0.030, 0.056, 0.082, 0.070, 1.2, 0.6, 1.0, 6, 5)); add(ball(0.030, -0.056, 0.082, 0.070, 1.2, 0.6, 1.0, 6, 5)); add(new THREE.BoxGeometry(0.066, 0.052, 0.05).translate(0, 0.034, 0.078));
  for (const s of [-1, 1]) add(ball(0.031, s * 0.037, 0.115, 0.088, 0.98, 0.94, 0.62, 8, 6), D); add(new THREE.ConeGeometry(0.014, 0.034, 3).translate(0, 0.078, 0.116), D); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.0085, 0.020, 0.012).translate((i - 2.5) * 0.0105, 0.010, 0.102 - Math.abs(i - 2.5) * 0.004), W);
  if (jaw) { add(new THREE.BoxGeometry(0.074, 0.024, 0.040).translate(0, -0.020, 0.074)); for (const s of [-1, 1]) add(sweep([v3(s * 0.034, -0.018, 0.074), v3(s * 0.056, -0.006, 0.030), v3(s * 0.058, 0.062, 0.002)], 0.012, v3(0, 1, 0.1), 5)); }
  return mergeGeometries(out);
}
/** A long bone a metre long, lying along y with its middle at 0. */
export const femur = (r = 0.045, sides = 6) => mergeGeometries([new THREE.LatheGeometry([[0, -0.5], [r * 1.5, -0.49], [r * 1.65, -0.45], [r * 0.95, -0.38], [r * 0.72, -0.1], [r * 0.74, 0.15], [r, 0.38], [r * 1.5, 0.45], [r * 1.3, 0.49], [0, 0.5]].map((p) => new THREE.Vector2(...p)), sides), ball(r * 1.15, r * 0.9, 0.475, 0, 1, 1, 1, 6, 5), ball(r * 1.1, r * 0.8, -0.475, 0, 1, 0.8, 1, 6, 5), ball(r * 1.1, -r * 0.8, -0.475, 0, 1, 0.8, 1, 6, 5)].map((g) => dyed(g, [1, 1, 1])));
/** Half a cage of ribs with its spine, lying on its back. */
const ribs = () => { const out = [dyed(sweep([v3(0, 0.03, -0.26), v3(0, 0.05, 0), v3(0, 0.03, 0.26)], 0.024, v3(1, 0, 0), 5), [1, 1, 1])]; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = -0.22 + i * 0.075, w = 0.13 + 0.03 * Math.sin(i * 0.6 + 0.4); out.push(dyed(sweep([v3(0, 0.05, z), v3(s * w * 0.9, 0.07, z + 0.01), v3(s * w * 1.12, 0.16, z + 0.03), v3(s * w * 0.5, 0.23, z + 0.05)], 0.011, v3(0, 0, 1), 4), [1, 1, 1])); } return mergeGeometries(out); };
const SHAPES = { skull: () => skull(), jawed: () => skull({ jaw: true, fine: 1.2 }), femur: () => femur(0.040, 5), ribs };
let shapes = null;

/** Bones built into a wall, as in the old catacombs: rows of the ends of long ones, and a row of skulls every metre or so. Tiles every WALL metres. */
export const WALL = 2.4;
let wall = null;
export function boneWall(size = 1024) {
  if (wall) return wall; const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4), COLS = 30, HEADS = 11, ROWS = 14, band = 0.11, half = 0.5;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, part = v < half ? 0 : 1, w = v - part * half; let h = 0, id = 0, dark = 0;
    if (w < band) {                                                       // a row of skulls
      const p = u * HEADS + part * 0.5, i = Math.floor(p), n = (i % HEADS + HEADS) % HEADS, j = rnd(n, part + 3) - 0.5, X = ((p - i) * 2 - 1) * 1.02 + j * 0.10, Y = (w / band * 2 - 1) + j * 0.06, d = (X / 0.95) ** 2 + ((Y - 0.14) / 0.84) ** 2; id = rnd(n, part + 7);
      if (d < 1) h = Math.sqrt(1 - d) * 1.35; const jaw = Math.max(Math.abs(X) / 0.50, Math.abs(Y + 0.60) / 0.36); if (jaw < 1) h = Math.max(h, 0.78 * Math.sqrt(1 - jaw ** 4)); const e = Math.hypot((Math.abs(X) - 0.36) / 0.25, (Y + 0.04) / 0.23), q = Math.max(Math.abs(X) / (0.13 + (Y + 0.30) * -0.25), Math.abs(Y + 0.38) / 0.15);
      if (e < 1) { h *= 0.15 + 0.85 * e ** 4; dark = 1 - e ** 5; } if (q < 1) { h *= 0.4; dark = Math.max(dark, 0.85); } if (Math.abs(Y + 0.78) < 0.10 && Math.abs(X) < 0.42) { const t = Math.abs(Math.sin(X * 22)); h *= 0.75 + 0.25 * t; dark = Math.max(dark, 0.6 * (1 - Math.min(1, t * 3))); }
    } else {                                                             // the ends of long bones
      const k = (w - band) / (half - band) * ROWS, r0 = Math.floor(k); let best = -1;
      for (let r = r0 - 1; r <= r0 + 1; r++) { if (r < 0 || r >= ROWS) continue; const p = u * COLS + (r % 2) * 0.5, c0 = Math.floor(p); for (let c = c0 - 1; c <= c0 + 1; c++) { const n = ((c % COLS) + COLS) % COLS + r * 41 + part * 977, a = p - c - 0.5 + (rnd(n, 1) - 0.5) * 0.22, b = k - r - 0.5 + (rnd(n, 2) - 0.5) * 0.2, R = 0.50 + 0.09 * rnd(n, 3), t = (rnd(n, 5) - 0.5) * 1.2, A = a * Math.cos(t) + b * Math.sin(t), B = b * Math.cos(t) - a * Math.sin(t); for (const s of [-1, 1]) { const d = Math.hypot((A - s * 0.17) / 0.86, B * 1.12) / R; if (d < 1) { const q = Math.sqrt(1 - d * d) * 0.72 + rnd(n, 4) * 0.38; if (q > best) { best = q; id = rnd(n, 6); } } } } }
      if (best > 0) h = best;
    }
    const g = rnd(x * 0.37 + y * 1.7, 2) * 0.10, o = y * size + x; H[o] = h; const deep = clamp01(h * 1.25), m = (0.10 + 0.90 * deep ** 0.8) * (0.62 + 0.36 * id) * (1 - dark * 0.86) * (0.95 + g); col.set([255 * Math.min(1, m * 1.0), 255 * Math.min(1, m * (0.93 + 0.04 * id)), 255 * Math.min(1, m * (0.80 + 0.10 * id)), 255], o * 4);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const q = (i, j) => H[((j + size) % size) * size + (i + size) % size], a = (q(x - 1, y) - q(x + 1, y)) * 7, b = (q(x, y - 1) - q(x, y + 1)) * 7, l = Math.hypot(a, b, 1); nrm.set([(a / l * 0.5 + 0.5) * 255, (b / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * size + x) * 4); }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return (wall = { map: tex(col, true), normalMap: tex(nrm) });
}
const STACKED = { scale: 1 / WALL };

// ---------------------------------------------------------------- light
/** Gold and iron: dark until something burns near by, and then full of it. */
function goldOf(shared, n, light, key) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.4, envMapIntensity: 0.05, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp; uniform float time; float flick(float id){ return .86+.09*sin(time*7.3+id*3.1)+.07*sin(time*13.1+id*1.7); } ${light}`)
      .replace('#include <opaque_fragment>', `{ vec3 N=inverseTransformDirection(normal,viewMatrix), V=normalize(wp-cameraPosition), R=reflect(V,N), lit=gloom(wp,N)+lamps(wp,N)+owl(wp,N), see=gloom(wp,R)*1.5+(lamps(wp+R*1.5,-R)+owl(wp+R*1.5,-R))*.45; ${mirrored(n, '24.')} float f=pow(1.-clamp(-dot(N,V),0.,1.),4.);
        outgoingLight=outgoingLight*.10+diffuseColor.rgb*lit*.42+(diffuseColor.rgb+.10*f)*see*.95; }
      #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => `ossuary-gold-${key}`; return m;
}
/** Flames that are only there once their lamp burns. */
export function wickMesh(flames, shared, px) {
  const g = new THREE.BufferGeometry(), f = (k, n, a) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); f('position', 3, flames.flatMap(([x, y, z]) => [x, y, z])); f('size', 1, flames.map((q) => q[3])); f('burn', 4, flames.flatMap(() => [0, 0, 0, 0])); g.attributes.burn.setUsage(THREE.DynamicDrawUsage); g.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, px },
    vertexShader: 'attribute float size; attribute vec4 burn; uniform float time,px; varying float f; varying vec4 b; void main(){ b=burn; vec4 m=modelViewMatrix*vec4(position,1.); f=.8+.2*sin(time*11.+position.x*31.+position.z*17.)*sin(time*7.+position.y*23.); gl_Position=projectionMatrix*m; gl_PointSize=burn.w<=0.?0.:min(280.,px*58.*size*(.4+.6*burn.w)/max(.3,-m.z)); if(burn.w<=0.) gl_Position=vec4(2.,2.,2.,1.); }',
    fragmentShader: 'varying float f; varying vec4 b; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float y=-p.y; float halo=pow(max(0.,1.-length(p)),2.2)*.34; vec2 q=vec2(p.x*(5.2+3.*max(0.,y)*2.),(y-.05)*(y>0.05?2.7/f:4.6)); float core=smoothstep(1.,.25,length(q)); gl_FragColor=vec4((b.rgb*1.7*halo+(b.rgb*2.+vec3(.5))*core)*f*b.w,1.); }' }));
  m.renderOrder = 3; m.frustumCulled = false; return m;
}

/** Floor of worn grave slabs, damp in places. plan: GLSL that may raise `line`, 0..1, where brass is let into it, and `strew`, where bone dust lies. */
const FLOOR = (n, plan) => /* glsl */`
  vec2 q=wp.xz; float px=fwidth(q.x)+fwidth(q.y)+.006, line=0., strew=0.; ${plan}
  float dirt=n2(q*.45)*.6+n2(q*1.7)*.4, worn=n2(q*8.), wet=smoothstep(.54,.72,n2(q*.23+7.)); vec3 base=diffuseColor.rgb*vec3(.86,.78,.70)*(.50+.55*dirt);
  float bits=smoothstep(.70,.86,n2(q*19.)*.6+n2(q*47.)*.4+strew*.22); base=mix(base,vec3(.42,.36,.26)*(.6+.5*worn),clamp(bits*(.35+strew)+strew*.35,0.,1.)); base=mix(base,vec3(.80,.48,.14)*(.6+.5*worn),line*.85); base*=1.-.45*wet;
  reflectedLight.indirectDiffuse+=base*lit*1.5*grime; vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(mix(vec3(0.,1.,0.),N,.10*(1.-wet)+.03))), see=vec3(0.); R.y=max(R.y,.02); ${mirrored(n, 'mix(18.,120.,wet)')}
  float fres=.05+.7*pow(1.-max(0.,-V.y),4.); reflectedLight.directDiffuse+=see*fres*(wet*.9+.16+line*.8);`;

/** Gathers pieces of metal and merges them by zone. */
class Pile {
  constructor(zoneOf) { this.zoneOf = zoneOf; this.zones = new Map(); }
  add(geo, colour, m = null) { const g = dyed(geo, colour); if (m) g.applyMatrix4(m); const p = g.attributes.position; let z = 0; for (let i = 0; i < p.count; i++) z += p.getZ(i); const zone = this.zoneOf(z / p.count); if (!this.zones.has(zone)) this.zones.set(zone, []); this.zones.get(zone).push(g); }
  build(material) { return [...this.zones.values()].map((l) => new THREE.Mesh(mergeGeometries(l), material)); }
}

// ---------------------------------------------------------------- a room
export class Hall {
  /** P: { south, north, half }. */
  constructor(kit, solids, P, key) {
    Object.assign(this, { P, key, solids, cut: kit.cut, flags: kit.flags, flames: [], lights: [], extra: [], queue: [] }); this.px = { value: 1 }; this.group = new THREE.Group(); kit.scene.add(this.group);
    this.shared = { ...kit.shared, moonDir: { value: v3(0, 1, 0) }, lamp: { value: [] }, wick: { value: [] }, glow: DARK.glow, hue: DARK.hue }; const zone = this.zone = (z) => Math.floor((z - P.south) / 22); this.k = new Mason(zone); this.bones = new Mason(zone); this.b = new Pile(zone); this.heaps = new Map(); this._o = new THREE.Object3D();
  }

  // ---------------------------------------------------------------- walls
  box(w, h, d, x, y, z, c, F, plain = false) { this.k.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, F, plain ? PLAIN : undefined); }
  /** The same of stacked bone. */
  stack(w, h, d, x, y, z, F, c = BONE) { this.bones.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, F, STACKED); }
  bar(a, b, r, c = IRON, sides = 6) { this.b.add(sweep([a, a.clone().lerp(b, 0.5), b], r, Math.abs(b.y - a.y) > Math.hypot(b.x - a.x, b.z - a.z) ? v3(1, 0, 0.01) : v3(0, 1, 0.01), sides), c); }
  pillar(x, z, r, h, c = ROCK, lobes = 8) { this.k.add(column(r, [[0, 1.55, 1], [0.5, 1.55, 1], [0.65, 1.25, 1], [0.85, 1, 0.4], [h - 0.9, 1, 0.4], [h - 0.75, 1.25, 1], [h - 0.15, 1.6, 0.8], [h - 0.1, 1.7, 1], [h + 0.1, 1.7, 1], [h + 0.1, 0, 1]], lobes, lobes * 4).translate(x, 0, z), c, undefined, SMOOTH); this.solids.push([x, z, r * 1.25 + 0.5, FAR]); }
  /** A round pillar of bones: collars of skulls, and long bones between them. */
  bonePillar(x, z, r, h, { skulls = true } = {}) {
    const g = new THREE.CylinderGeometry(r, r, h, 20, 1, true).translate(x, h / 2, z), t = g.attributes.uv, laps = Math.max(1, Math.round(TAU * r / WALL)); for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * laps, t.getY(i) * h / WALL); this.bones.add(g, BONE, undefined, { box: false, scale: 1 }); this.k.add(new THREE.CylinderGeometry(r * 1.35, r * 1.45, 0.4, 20).translate(x, 0.2, z), TRIM); this.k.add(new THREE.CylinderGeometry(r * 1.5, r * 1.15, 0.5, 20).translate(x, h - 0.2, z), TRIM);
    if (skulls) for (const y of [0.42, h * 0.36, h * 0.68]) { const n = Math.round(TAU * r / 0.27); for (let i = 0; i < n; i++) { const a = i / n * TAU; this.put('skull', x + Math.sin(a) * (r + 0.05), y, z + Math.cos(a) * (r + 0.05), { yaw: a, s: 1.25 + 0.2 * rnd(i, y), seed: i + y }); } } this.solids.push([x, z, r + 0.55, FAR]);
  }
  /** A wall across the room. dir: 1 at its north end, -1 at the south. */
  across(z, dir, { door = true, deep = 1, wide = this.P.half + 1, high, way = DOOR } = {}) {
    const F = frame(0, z, dir > 0 ? 0 : PI); this.k.add(slab(-wide, wide, 0, high, [], deep, door ? { u: 0, ...way } : null), ROCK, F);
    if (door) { for (let i = 0; i < 3; i++) this.k.add(sweep([v3(-way.a - i * 0.38, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.38, way.spring, way.rise + i * 0.42), -i * 0.12), v3(way.a + i * 0.38, 0, -i * 0.12)], 0.22), i % 2 ? EARTH : TRIM, F, SMOOTH);
      const w = way.a + 1.35, arch = archPoints(0, w, way.spring, way.rise + 1.3, 12); arch.forEach((q, i) => { const p = v3(q.x, q.y, -0.34).applyMatrix4(F); this.put('skull', p.x, p.y - 0.12, p.z, { yaw: dir > 0 ? PI : 0, s: 1.5, seed: i + z }); }); for (const s of [-1, 1]) for (let y = 0.1; y < way.spring; y += 0.34) { const p = v3(s * w, y, -0.30).applyMatrix4(F); this.put('skull', p.x, p.y, p.z, { yaw: dir > 0 ? PI : 0, s: 1.4, seed: y * 9 + s }); } } return F;
  }
  /** What is solid round an opening between z0 and z1. */
  gate(z0, z1, way = DOOR) { const B = this.solids.boxes, n = 4; for (const s of [-1, 1]) { const add = (a, b, y) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y, FAR, z0, z1]); add(way.a, FAR, 0); for (let i = 0; i < n; i++) add(way.a * i / n, way.a * (i + 1) / n, way.spring + arc(way.a * (i + 1) / n, way.a, way.rise)); } }
  sides(half, z0, z1) { for (const s of [-1, 1]) this.solids.boxes.push([...(s > 0 ? [half, FAR] : [-FAR, -half]), 0, FAR, z0, z1]); }

  // ---------------------------------------------------------------- the dead
  /** One bone of a kind in SHAPES. way: a direction for long ones to point. */
  put(kind, x, y, z, { yaw = 0, pitch = 0, roll = 0, s = 1, long = s, seed = x * 3.1 + z * 7.3 + y, way = null, tone = null } = {}) {
    const o = this._o; o.position.set(x, y, z); if (way) o.quaternion.setFromUnitVectors(v3(0, 1, 0), way.clone().normalize()); else o.rotation.set(pitch, yaw + (kind === 'skull' ? (rnd(seed, 1) - 0.5) * 0.24 : 0), roll, 'YXZ'); o.scale.set(s, long, s); o.updateMatrix(); const key = `${kind} ${this.zone(z)}`; if (!this.heaps.has(key)) this.heaps.set(key, []); const t = 0.62 + 0.42 * rnd(seed, 4), a = rnd(seed, 5); this.heaps.get(key).push([o.matrix.clone(), tone ?? [t * lerp(OLD[0], PALLID[0], a), t * lerp(OLD[1], PALLID[1], a), t * lerp(OLD[2], PALLID[2], a)]]);
  }
  /** A row of skulls along a wall's frame, at depth d. */
  row(F, u0, u1, y, d, { s = 1.3, gap = 0.27, every = 1 } = {}) { const n = Math.max(1, Math.round((u1 - u0) / gap)), yaw = Math.atan2(-F.elements[8], -F.elements[10]); for (let i = 0; i < n; i += every) { const p = v3(u0 + (i + 0.5) * (u1 - u0) / n, y, d).applyMatrix4(F); this.put('skull', p.x, p.y, p.z, { yaw, s: s * (0.92 + 0.16 * rnd(i, y + p.z)), seed: i * 1.7 + p.x + p.z }); } }
  /** A heap on the floor, r wide and h high. */
  heap(x, z, r, h, n = 60, solid = true) {
    this.bones.add(new THREE.ConeGeometry(r * 0.92, h * 0.86, 16, 3).translate(x, h * 0.42, z), OLD, undefined, STACKED);
    for (let i = 0; i < n; i++) { const k = i / n, a = i * 2.39996 + rnd(i, x), y = h * 0.86 * k, q = r * (1 - k) * 0.94; if (i % 3) this.put('skull', x + Math.sin(a) * q, y - 0.04, z + Math.cos(a) * q, { yaw: a, pitch: -0.25 + 0.4 * rnd(i, 3), roll: (rnd(i, 8) - 0.5) * 0.7, s: 1.25 + 0.3 * rnd(i, 2), seed: i + x }); else this.put('femur', x + Math.sin(a) * q, y + 0.06, z + Math.cos(a) * q, { way: v3(Math.cos(a) + (rnd(i, 5) - 0.5), (rnd(i, 6) - 0.5) * 0.7, -Math.sin(a)), s: 1.3, long: 0.55 + 0.25 * rnd(i, 7), seed: i + z }); }
    if (solid) this.solids.push([x, z, r * 0.82 + 0.5, h * 0.8]);
  }
  /** Loose ones on the floor. */
  strew(x, z, r, n, seed = 0) { for (let i = 0; i < n; i++) { const a = rnd(i, x + seed) * TAU, q = r * Math.sqrt(rnd(i, z + seed)), X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q; if (i % 4 === 0) this.put('skull', X, -0.02, Z, { yaw: rnd(i, 3) * TAU, roll: rnd(i, 4) * 1.8 - 0.9, s: 1.2, seed: i + X }); else this.put('femur', X, 0.05, Z, { way: v3(rnd(i, 5) - 0.5, 0.02, rnd(i, 6) - 0.5), s: 1.15, long: 0.3 + 0.25 * rnd(i, 7), seed: i + Z }); } }
  /** Someone laid out on a shelf. F: the wall's frame, u: where along it, y, d: how high and deep the shelf. */
  lying(F, u, y, d, flip = 1, s = 1) {
    const yaw = Math.atan2(F.elements[8], F.elements[10]) + PI / 2, P = (a, h, w) => v3(u + a * flip * s, y + h * s, d + w * s).applyMatrix4(F), along = v3(flip, 0, 0).transformDirection(F), sd = u + d + y + F.elements[14]; let p = P(-0.78, -0.02, 0); this.put('jawed', p.x, p.y + 0.02, p.z, { yaw: yaw + PI / 2 + 0.5 * (rnd(sd, 1) - 0.5) + PI, pitch: -0.35, s: 1.15 * s, seed: sd });
    p = P(-0.36, 0.0, 0); this.put('ribs', p.x, p.y, p.z, { yaw: yaw, s: 1.05 * s, seed: sd }); for (const q of [-1, 1]) { for (const [a, l, w] of [[0.32, 0.46, 0.10], [0.80, 0.42, 0.09]]) { p = P(a, 0.05, q * w); this.put('femur', p.x, p.y, p.z, { way: along.clone().addScaledVector(v3(0, 0, 1).transformDirection(F), q * 0.08), s: 0.95 * s, long: l * s, seed: sd + a }); } p = P(-0.22, 0.10, q * 0.22); this.put('femur', p.x, p.y, p.z, { way: along.clone().addScaledVector(v3(0, 0, 1).transformDirection(F), -q * 0.5), s: 0.75 * s, long: 0.34 * s, seed: sd + q }); }
  }

  // ---------------------------------------------------------------- lamps
  /** A light that waits for a flame. wicks: [x, y, z, size]. then: seconds after which it sets the next lamp in the list alight too. Returns its number. */
  lamp(x, y, z, w, wicks, { reach = 1.3, next = null, wait = 0.22 } = {}) { this.lights.push({ x, y, z, w, now: 0, want: 0, hue: HUES.fire, reach, next, wait, from: this.flames.length, to: this.flames.length + wicks.length }); this.flames.push(...wicks); return this.lights.length - 1; }
  /** Candles of different heights standing close together at a point. */
  candles(x, y, z, n = 5, w = 2.6, wide = 0.26, o) { const wicks = []; for (let i = 0; i < n; i++) { const a = i * 2.4 + x, q = i ? wide * (0.55 + 0.45 * rnd(i, z)) : 0, h = (0.16 + 0.34 * rnd(i, x + z)) * (i ? 1 : 1.3), r = 0.045 + 0.02 * rnd(i, 3), X = x + Math.sin(a) * q, Z = z + Math.cos(a) * q; this.k.add(new THREE.CylinderGeometry(r, r * 1.25, h, 7).translate(X, y + h / 2, Z), TALLOW, undefined, PLAIN); this.k.add(new THREE.SphereGeometry(r * 1.8, 7, 4).scale(1, 0.35, 1).translate(X, y + 0.01, Z), TALLOW, undefined, PLAIN); wicks.push([X, y + h + 0.09, Z, 0.95]); } return this.lamp(x, y + 0.6, z, w, wicks, o); }
  /** A bowl of oil on a stand of long bones. */
  bowl(x, z, w = 3.4) { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + x; this.put('femur', x + Math.sin(a) * 0.20, 0.52, z + Math.cos(a) * 0.20, { way: v3(-Math.sin(a) * 0.34, 1, -Math.cos(a) * 0.34), s: 1.5, long: 1.1 }); } this.b.add(new THREE.LatheGeometry([[0, 0], [0.16, 0.01], [0.34, 0.12], [0.42, 0.28], [0.45, 0.30], [0.38, 0.30], [0.28, 0.14], [0, 0.08]].map((p) => new THREE.Vector2(...p)), 18), TARNISH, at(x, 1.02, z)); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; this.put('skull', x + Math.sin(a) * 0.36, 0.94, z + Math.cos(a) * 0.36, { yaw: a, s: 0.95 }); } this.solids.push([x, z, 0.42 + 0.5, 1.4]); return this.lamp(x, 1.65, z, w, [[x, 1.52, z, 2.2], [x + 0.12, 1.44, z + 0.08, 1.4], [x - 0.12, 1.44, z - 0.06, 1.3]], { reach: 1.5 }); }
  /** Sets a lamp alight. kind: what with, which decides the colour of its flame. */
  kindle(i, kind = 'fire', play = null) { const l = this.lights[i]; if (!l || l.want) return; l.want = 1; l.hue = HUES[kind] ?? HUES.fire; if (l.next !== null) this.queue.push([l.wait, l.next, kind]); play?.('fireHit', v3(l.x, l.y, l.z), { gain: 0.35, rate: 1.5, gap: 0.08 }); }

  /** The end of the work. floor: [x0, x1, z0, z1]. */
  finish({ floor: [x0, x1, z0, z1], plan = '', light }) {
    const { shared, group } = this, n = this.lights.length, L = lightOf(n, light), key = `ossuary-${this.key}`; shared.lamp.value = this.lights.map((l) => new THREE.Vector4(l.x, l.y, l.z, 0)); shared.wick.value = this.lights.map((l) => v3(...l.hue));
    const stone = (tex, o = {}) => litStone(shared, tex, { key, light: L, shade: SHADE, ...o }); this.wood = stone(this.cut); for (const m of this.k.build(this.wood)) group.add(m);
    const stacked = stone(boneWall(), { key: `${key}-stacked` }); stacked.normalScale.setScalar(1.0); for (const m of this.bones.build(stacked)) group.add(m); this.gold = goldOf(shared, n, L, this.key); for (const m of this.b.build(this.gold)) group.add(m);
    // every loose bone of a kind in one draw for each stretch of the room
    this.loose = stone({}, { key: `${key}-loose` }); const base = this.loose.onBeforeCompile; this.loose.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('wp=(modelMatrix*vec4(position,1.)).xyz;', '\n#ifdef USE_INSTANCING\n wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;\n#else\n wp=(modelMatrix*vec4(position,1.)).xyz;\n#endif\n'); };
    shapes ??= Object.fromEntries(Object.entries(SHAPES).map(([k, f]) => [k, f()])); const c = new THREE.Color(); for (const [id, list] of this.heaps) { const m = new THREE.InstancedMesh(shapes[id.split(' ')[0]], this.loose, list.length); list.forEach(([mat, t], i) => { m.setMatrixAt(i, mat); m.setColorAt(i, c.setRGB(...t)); }); m.computeBoundingSphere(); group.add(m); }
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6); const f = new THREE.Mesh(g, stone(this.flags, { ground: FLOOR(n, plan) })); f.material.color.setRGB(2.3, 2.2, 2.1); f.receiveShadow = true; group.add(f);
    this.wicks = wickMesh(this.flames, shared, this.px); group.add(this.wicks); if (this.extra.length) group.add(...this.extra); group.traverse((o) => { if (!o.userData.moves && !o.parent?.userData.moves) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }

  /** What the owl's attacks set alight this frame. */
  _catch(fx, play) {
    const near = (l, p, r) => (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2 < (l.reach + r) ** 2;
    this.lights.forEach((l, i) => {
      if (l.want) return; for (const s of fx.shots) if (HUES[s.kind] && near(l, s.p, 0.4)) return this.kindle(i, s.kind, play); for (const b of fx.blasts) if (HUES[b.kind] && near(l, b.p, b.r * 0.9)) return this.kindle(i, b.side && Math.sign((l.x - b.p.x) * b.side.x + (l.z - b.p.z) * b.side.z) < 0 ? 'bolt' : b.side ? 'fire' : b.kind, play);
      for (const w of fx.waves) { const x = l.x - w.p.x, z = l.z - w.p.z, d = Math.hypot(x, z), off = Math.atan2(x, z) - w.heading; if (d < (w.r ?? 0) + 0.8 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.9 && Math.abs(l.y - w.p.y) < 2.6 * w.tall) return this.kindle(i, 'fire', play); } for (const z of fx.zones) if (Math.hypot(l.x - z.p.x, l.z - z.p.z) < z.r + 0.5 && l.y - z.p.y < 3) return this.kindle(i, z.pure ? 'both' : 'fire', play);
    });
  }
  /** For World and main.js: once a frame while the owl is here. */
  live(dt, hero, fx, play) {
    this.play = play; DARK.update(hero, fx, this); this._catch(fx, play); for (const q of this.queue) q[0] -= dt; for (const q of this.queue.filter((q) => q[0] <= 0)) this.kindle(q[1], q[2], play); this.queue = this.queue.filter((q) => q[0] > 0);
    const A = this.wicks.geometry.attributes.burn; this.lights.forEach((l, i) => { if (l.now === l.want * l.w) return; l.now = Math.min(l.w, l.now + dt * l.w * 2.2); this.shared.lamp.value[i].w = l.now; this.shared.wick.value[i].set(...l.hue); for (let j = l.from; j < l.to; j++) A.setXYZW(j, ...l.hue, l.now / l.w); A.needsUpdate = true; });
  }
}
const lerp = THREE.MathUtils.lerp;

import * as THREE from 'three';
import { arc } from '../glass.js';
import { Mason, frame, archPoints, slab, sweep, trim, v3, column, rnd, STONE, PALE, IRON } from '../masonry.js';
import { DOOR } from '../doors.js';
import { beamMesh, flameMesh, litStone } from '../glow.js';
import { Water, LEVEL } from './water.js';

/** What the four rooms of the cloister are put together from, and the light they stand in: a cold moon, a few lanterns, and what the water throws back on the walls. */
export const MARBLE = [0.78, 0.80, 0.84], WET = [0.40, 0.44, 0.47], MOSSY = [0.30, 0.38, 0.34], LEAF = [0.10, 0.24, 0.16], BARK = [0.17, 0.15, 0.15], PETAL = [1.5, 1.45, 1.6], DRY = 0.28;      // DRY: how high the stones that stand out of the water are
export const FAR = 60, PLAIN = { scale: 0.02 }, SMOOTH = { box: false };
const SHOCKS = 4;

/** n: how many lamps. low, high: colour of the gloom near the water and up above. moon: GLSL for `vec3 moon(vec3 p)`, the moonlight that gets to a point. drop: how strongly the water plays on the walls. */
const lightOf = (n, { low, high, moon, play = 1 }) => /* glsl */`
  uniform vec4 lamp[${n}]; uniform vec4 shock[${SHOCKS}]; ${moon}
  vec3 lamps(vec3 p, vec3 n){ float e=0.; for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-p; float l=dot(d,d); if(l<256.){ float far=1.-l/256.; e+=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*lamp[i].w*far*far/(1.+.16*l)*flick(float(i)*1.7); } } return vec3(1.,.62,.30)*e*1.15; }
  float ripple(vec2 p){ float a=n2(p*.9+vec2(time*.21,-time*.17)), b=n2(p*1.9-vec2(time*.27,time*.12)+a*1.8); return pow(1.-abs(2.*b-1.),6.)+.6*pow(1.-abs(2.*n2(p*1.3+a*2.+time*.1)-1.),9.); }
  vec3 cold(vec3 p, vec3 n){ vec3 c=mix(vec3(${low}),vec3(${high}),clamp(p.y*.07,0.,1.))*(.72+.42*n.y); c*=1.+flash*1.3; c+=flash*vec3(.04,.10,.16);
    if(p.y>.14){ vec2 q=abs(n.y)>.7?p.xz:vec2(p.x+p.z,p.y*1.5); float up=exp(-(p.y-.14)*.24)*(.55-.45*n.y); c+=vec3(.16,.44,.52)*ripple(q)*up*${play.toFixed(2)}*(1.+flash); }
    for(int i=0;i<${SHOCKS};i++){ vec4 s=shock[i]; if(s.w<=0.) continue; float d=length(p.xz-s.xy)-s.z; c+=vec3(.30,.85,1.9)*s.w*exp(-max(d,0.)*.55+min(d,0.)*.22)*exp(-p.y*.22)*1.1; } return c; }`;
const SHADE = `vec3 lit=cold(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*2.);
  float line=smoothstep(.05,1.1,wp.y-.35*n2(vec2(wp.x+wp.z,wp.y)*2.3)); diffuseColor.rgb*=mix(vec3(.42,.58,.50),vec3(1.),line);`;      // green and dark where the water has stood
/** A floor that lies under water, or is still wet. */
const FLOOR = 'vec3 base=diffuseColor.rgb*(.75+.45*n2(wp.xz*.5))*vec3(.62,.80,.84); reflectedLight.indirectDiffuse+=base*(lit+vec3(.10,.30,.36)*ripple(wp.xz*1.1)*(.5+.5*moon(wp).b))*1.2*grime;';

/** GLSL: how open a pointed arch is at (u, y), 0..1. */
export const ARCH = 'float archway(float u, float y, float a, float spring, float rise){ u=abs(u); if(u>=a||y<0.) return 0.; float c=(rise*rise-a*a)/(2.*a); return smoothstep(-.25,.25,spring+sqrt(max(0.,(a+c)*(a+c)-(u+c)*(u+c)))-y)*smoothstep(0.,.12,a-u); }';

export class Court {
  /** P: { south, north, half }, next: where the following room begins, or null. moon: where it stands. */
  constructor(kit, solids, P, next, key, moon) {
    Object.assign(this, { P, key, next, solids }); this.px = { value: 1 }; this.group = new THREE.Group(); kit.scene.add(this.group); this.cut = kit.cut; this.flags = kit.flags; this.moonAt = moon;
    this.shared = { ...kit.shared, moonDir: { value: moon }, lamp: { value: [] }, shock: { value: Array.from({ length: SHOCKS }, () => new THREE.Vector4()) } }; this.lamps = this.shared.lamp.value; this.beams = []; this.flames = []; this.falls = []; this.extra = [];
    this.k = new Mason((z) => Math.floor((z - P.south) / 26));
  }

  box(w, h, d, x, y, z, c, F, plain = false) { this.k.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, F, plain ? PLAIN : undefined); }
  /** A stone that stands out of the water, to walk on. */
  slab(x0, x1, z0, z1, c = PALE, top = DRY) {
    const seed = Math.round(x0 * 7 + z0 * 13), n = Math.max(1, Math.round((z1 - z0) / 2.6)), d = (z1 - z0) / n; this.solids.deck(x0, x1, 0, top, z0, z1);
    for (let i = 0; i < n; i++) { const t = 0.86 + 0.24 * rnd(seed, i), g = new THREE.BoxGeometry(x1 - x0 - 0.05 * rnd(i, seed), top, d - 0.06).rotateZ((rnd(seed, i + 9) - 0.5) * 0.008).translate((x0 + x1) / 2, top / 2 - 0.004 * rnd(i, seed + 3), z0 + d * (i + 0.5)); this.k.add(g, c.map((q) => q * t)); }
  }
  round(x, z, r, c = PALE, top = DRY) { this.solids.wheel(x, z, r, 0, top); this.k.add(new THREE.CylinderGeometry(r, r * 1.06, top, 28).translate(x, top / 2, z), c); this.k.add(new THREE.TorusGeometry(r * 0.99, 0.045, 5, 40).rotateX(Math.PI / 2).translate(x, top - 0.03, z), c, undefined, PLAIN); }
  /** The step that keeps the water in at one end of the room. */

  /** A round pillar with a carved head, and what it is solid as. */
  pillar(x, z, r, h, c = PALE, { lobes = 8, top = FAR } = {}) {
    this.k.add(column(r, [[0, 1.6, 1], [0.35, 1.6, 1], [0.48, 1.3, 1], [0.62, 1.35, 1], [0.8, 1, 0], [h - 0.75, 1, 0], [h - 0.70, 1.16, 1], [h - 0.6, 1.16, 1], [h - 0.54, 1.0, 0.3], [h - 0.12, 1.42, 0.7], [h - 0.10, 1.55, 1], [h + 0.08, 1.55, 1], [h + 0.08, 0, 1]], lobes, lobes * 4).translate(x, 0, z), c, undefined, SMOOTH); this.solids.push([x, z, r * 1.25 + 0.5, top]);
  }

  /** A row of pointed arches along a wall frame F, open to the floor: n of them from u0 to u1, with masonry above up to `high`. */
  arcade(F, u0, u1, n, { spring, rise, high, deep = 0.7, r = 0.26, c = STONE, twin = false, solid = null, gap = 0.34 }) {
    const w = (u1 - u0) / n, a = w / 2 - gap, s = new THREE.Shape(); s.moveTo(u0, spring); for (let i = 0; i < n; i++) for (const q of archPoints(u0 + w * (i + 0.5), a, spring, rise, 8)) s.lineTo(q.x, q.y); s.lineTo(u1, spring); s.lineTo(u1, high); s.lineTo(u0, high); s.closePath();
    this.k.add(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }).translate(0, 0, -deep / 2), c, F);
    for (let i = 0; i < n; i++) for (const d of [-1, 1]) this.k.add(sweep(trim(archPoints(u0 + w * (i + 0.5), a + 0.05, spring, rise + 0.06, 8), d * deep / 2), 0.09), PALE, F, SMOOTH);
    for (let i = 0; i <= n; i++) { const u = u0 + w * i, at = v3(u, 0, 0).applyMatrix4(F); if (twin) for (const d of [-1, 1]) { const p = v3(u, 0, d * deep * 0.34).applyMatrix4(F); this.k.add(column(r * 0.62, [[0, 1.8, 1], [0.3, 1.8, 1], [0.42, 1.2, 1], [0.6, 1, 1], [spring - 0.5, 1, 1], [spring - 0.42, 1.3, 1], [spring - 0.06, 1.8, 0.6], [spring, 1.9, 1], [spring, 0, 1]], 8, 14).translate(p.x, 0, p.z), PALE, undefined, SMOOTH); } else this.k.add(column(r, [[0, 1.7, 1], [0.35, 1.7, 1], [0.5, 1.2, 1], [0.7, 1, 0], [spring - 0.6, 1, 0], [spring - 0.5, 1.25, 1], [spring - 0.08, 1.7, 0.6], [spring, 1.8, 1], [spring, 0, 1]], 6, 24).translate(at.x, 0, at.z), PALE, undefined, SMOOTH); if (solid) this.solids.push([at.x, at.z, 0.34 + 0.5, solid]); }
  }

  /** A wall across the room with a pair of doors, or an open arch, in it. dir: 1 at its north end, -1 at the south. */
  across(z, dir, { door = true, holes = [], deep = 1, wide = this.P.half + 1, high, c = STONE, way = DOOR } = {}) {
    const F = frame(0, z, dir > 0 ? 0 : Math.PI); this.k.add(slab(-wide, wide, 0, high, holes, deep, door ? { u: 0, ...way } : null), c, F);
    if (door) for (let i = 0; i < 4; i++) this.k.add(sweep([v3(-way.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.36, way.spring, way.rise + i * 0.42), -i * 0.12), v3(way.a + i * 0.36, 0, -i * 0.12)], 0.21), i % 2 ? [0.55, 0.62, 0.68] : PALE, F, SMOOTH); return F;
  }
  /** What is solid round an opening between z0 and z1. */
  gate(z0, z1, way = DOOR) { const B = this.solids.boxes, n = 4; for (const s of [-1, 1]) { const add = (a, b, y) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y, FAR, z0, z1]); add(way.a, FAR, 0); for (let i = 0; i < n; i++) add(way.a * i / n, way.a * (i + 1) / n, way.spring + arc(way.a * (i + 1) / n, way.a, way.rise)); } }
  sides(half, z0, z1) { for (const s of [-1, 1]) this.solids.boxes.push([...(s > 0 ? [half, FAR] : [-FAR, -half]), 0, FAR, z0, z1]); }

  // ---------------------------------------------------------------- things to put in it
  lamp(x, y, z, w) { this.lamps.push(new THREE.Vector4(x, y, z, w)); }
  /** A lantern on a chain, from y up to `top`. */
  lantern(x, y, z, top, w = 2.4) {
    const s = 0.34; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; this.k.add(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 4).translate(x + Math.cos(a) * s * 0.8, y, z + Math.sin(a) * s * 0.8), IRON, undefined, PLAIN); } for (const [q, r, h] of [[-0.38, s, 0.06], [0.36, s, 0.06]]) this.k.add(new THREE.CylinderGeometry(r, r, h, 6).translate(x, y + q, z), IRON, undefined, PLAIN);
    this.k.add(new THREE.ConeGeometry(s * 1.15, 0.42, 6).translate(x, y + 0.6, z), IRON, undefined, PLAIN); this.k.add(new THREE.CylinderGeometry(0.02, 0.02, top - y - 0.8, 4).translate(x, (top + y + 0.8) / 2, z), IRON, undefined, PLAIN); this.flames.push([x, y - 0.02, z, 1.15]); this.lamp(x, y - 0.3, z, w);
  }
  /** Little boats of paper with a light in them, set on the water. */
  boat(x, z, light = 0) { const y = LEVEL; this.k.add(new THREE.CylinderGeometry(0.15, 0.10, 0.12, 6, 1).translate(x, y + 0.05, z), [0.62, 0.36, 0.18], undefined, PLAIN); this.flames.push([x, y + 0.22, z, 0.62]); if (light) this.lamp(x, y + 0.5, z, light); }
  /** Water lilies: pads, and a flower on some. */
  lilies(x, z, n, wide, seed) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + seed, d = wide * Math.sqrt((i + 0.3) / n), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, r = 0.22 + 0.26 * rnd(i, seed); if (this.dryAt(X, Z, r)) continue; const y = LEVEL + 0.012 + 0.006 * (i % 3), t = 0.7 + 0.6 * rnd(i, seed + 1);
      this.k.add(new THREE.CylinderGeometry(r, r * 0.96, 0.022, 14, 1, false, a, 5.7).translate(X, y, Z), LEAF.map((c) => c * t), undefined, PLAIN);
      if (rnd(i, seed + 2) > 0.62) for (let ring = 0; ring < 2; ring++) for (let j = 0; j < 7; j++) this.k.add(new THREE.ConeGeometry(0.045, 0.20 - 0.04 * ring, 4).scale(1, 1, 0.5).translate(0, 0.09, 0).rotateX(ring ? 0.45 : 0.95).rotateY(j / 7 * 6.283 + ring * 0.4).translate(X, y + 0.02, Z), PETAL.map((c) => c * (0.8 + 0.2 * ring)), undefined, PLAIN);
    }
  }
  reeds(x, z, n, wide, seed) { for (let i = 0; i < n; i++) { const a = i * 2.4, d = wide * Math.sqrt((i + 0.4) / n), h = 0.7 + 1.2 * rnd(i, seed), l = (rnd(i, seed + 1) - 0.5) * 0.4, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; this.k.add(new THREE.ConeGeometry(0.026, h, 3).translate(0, h / 2, 0).rotateZ(l).rotateY(a).translate(X, 0, Z), LEAF.map((c) => c * (0.7 + rnd(i, 4))), undefined, PLAIN); if (i % 4 === 0) this.k.add(new THREE.CapsuleGeometry(0.045, 0.16, 2, 6).translate(0, h * 0.92, 0).rotateZ(l * 0.9).rotateY(a).translate(X, 0, Z), BARK, undefined, PLAIN); } }
  /** A bare tree that has drowned, with moss hanging from it. */
  tree(x, z, tall, seed) {
    const limb = (p, dir, len, r, depth, id) => {
      const pts = [p.clone()], d = dir.clone(); for (let i = 1; i <= 4; i++) { d.x += (rnd(id, i) - 0.5) * 0.5; d.z += (rnd(id, i + 5) - 0.5) * 0.5; d.y += 0.05; d.normalize(); pts.push(pts.at(-1).clone().addScaledVector(d, len / 4)); } this.k.add(sweep(pts, r, v3(0.3, 0.1, 1).normalize(), depth ? 6 : 4), BARK, undefined, SMOOTH);
      if (!depth) { for (const q of [2, 3, 4]) if (rnd(id, q + 20) > 0.45) { const l = 0.7 + 1.5 * rnd(id, q + 30), b = pts[q]; this.k.add(new THREE.ConeGeometry(0.07, l, 4).rotateX(Math.PI).translate(b.x, b.y - l / 2, b.z), MOSSY.map((c) => c * 0.7), undefined, PLAIN); } return; }
      const n = depth > 1 ? 4 : 3; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(id, i + 40) * 1.4, e = v3(Math.cos(a) * 0.85, 0.42 + 0.4 * rnd(id, i + 50), Math.sin(a) * 0.85).normalize(); limb(pts[i % 2 ? 3 : 4], e, len * (0.60 + 0.2 * rnd(id, i + 60)), r * 0.5, depth - 1, id * 5 + i + 1); }
    }; limb(v3(x, -0.1, z), v3(rnd(seed, 1) - 0.5, 3, rnd(seed, 2) - 0.5).normalize(), tall * 0.5, tall * 0.045, 2, seed); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + seed; this.k.add(sweep([v3(x, 0.7, z), v3(x + Math.cos(a) * 0.45, 0.28, z + Math.sin(a) * 0.45), v3(x + Math.cos(a) * 1.1, -0.05, z + Math.sin(a) * 1.1)], tall * 0.018, v3(0, 1, 0.1), 5), BARK, undefined, SMOOTH); } this.solids.push([x, z, 0.45 + 0.5, tall * 0.5]);
  }
  /** A stone basin on a foot, full to the brim, that runs over. */
  basin(x, z, r, h, c = PALE) { this.k.add(new THREE.LatheGeometry([[r * 0.42, 0], [r * 0.44, 0.12], [r * 0.24, 0.24], [r * 0.20, h * 0.5], [r * 0.34, h * 0.72], [r * 0.86, h * 0.88], [r, h * 0.96], [r, h], [r * 0.92, h], [r * 0.86, h * 0.95], [0, h * 0.93]].map((p) => new THREE.Vector2(...p)), 28).translate(x, 0, z), c, undefined, SMOOTH); this.solids.push([x, z, r + 0.5, h]); }
  /** Falling water: a curtain from a to b that comes down h metres. out: how far it is thrown. */
  fall(a, b, h, { out = v3(0, 0, 0), speed = 1, thin = 0 } = {}) { this.falls.push({ a, b, h, out, speed, thin }); }
  /** Falls all round a basin. */
  spill(x, y, z, r, h, n = 10) { for (let i = 0; i < n; i++) { const p = i / n * 6.283, q = p + 4.4 / n, m = (p + q) / 2; this.fall(v3(x + Math.cos(p) * r, y, z + Math.sin(p) * r), v3(x + Math.cos(q) * r, y, z + Math.sin(q) * r), h, { out: v3(Math.cos(m), 0, Math.sin(m)).multiplyScalar(0.14 + h * 0.05), thin: 0.4 }); } }
  dryAt(x, z, r = 0) { const S = this.solids; return S.decks.some((d) => x > d[0] - r && x < d[1] + r && z > d[4] - r && z < d[5] + r) || S.wheels.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + r) || S.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] - 0.5 + r); }

  // ---------------------------------------------------------------- the end of the work
  /** water: { half, z0, z1 } or { x, z, r }: where it stands; east or sea: how much further it can be seen. floor: [half, z0, z1]. moonSize: how big the moon looks, 0 where it cannot be seen. */
  finish({ light, water, floor, deep = 0.6, open = 40, moonSize = 0, glint = 1 }) {
    const { shared, group } = this, L = lightOf(this.lamps.length, light), mat = (tex, ground) => litStone(shared, tex, { key: `cloister-${this.key}`, light: L, shade: SHADE, ground }); this.wood = mat(this.cut); for (const m of this.k.build(this.wood)) group.add(m);
    const [x, z0, z1, east = x] = floor, g = new THREE.PlaneGeometry(x + east, z1 - z0).rotateX(-Math.PI / 2).translate((east - x) / 2, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6); const f = new THREE.Mesh(g, mat(this.flags, FLOOR)); f.material.color.setRGB(2.2, 2.2, 2.2); f.receiveShadow = true; group.add(f);
    const round = water.r, geo = round ? new THREE.CircleGeometry(water.sea ?? water.r, 64).rotateX(-Math.PI / 2).translate(water.x, LEVEL, water.z) : new THREE.PlaneGeometry(water.half + (water.east ?? water.half), water.z1 - water.z0).rotateX(-Math.PI / 2).translate(((water.east ?? water.half) - water.half) / 2, LEVEL, (water.z0 + water.z1) / 2), wet = round ? (x, z) => (Math.hypot(x - water.x, z - water.z) < water.r) || (Math.abs(x) < water.porch && z > water.z0 && z < water.z) : (x, z) => Math.abs(x) < water.half && z > water.z0 && z < water.z1;
    this.water = new Water(geo, shared, { wet, deep, open, moon: glint }); this.shared.shock.value = this.water.u.shock.value; group.add(this.water.mesh); this.water.points.push(this.px);
    if (this.beams.length) group.add(beamMesh(this.beams, shared)); if (this.flames.length) group.add(flameMesh(this.flames, shared, this.px)); if (this.falls.length) group.add(this._falls()); if (moonSize) group.add(this._sky(moonSize)); if (this.extra.length) group.add(...this.extra);
    group.traverse((o) => { if (!o.userData.moves) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }
  /** For World and main.js: once a frame while the owl is here. */
  live(dt, hero, fx, play) { this.play = play; this.water.update(dt, hero, fx, play, this.storm); this.drip = (this.drip ?? 1) - dt; if (this.drip < 0) { this.drip = 0.5 + Math.random() * 1.6; const a = Math.random() * 6.283, r = 2 + Math.random() * 7, x = hero.position.x + Math.cos(a) * r, z = hero.position.z + Math.sin(a) * r; if (this.water.wet(x, z)) { this.water.drop(x, z, 0.5); play('drip', v3(x, LEVEL, z), { gain: 0.5, wet: 0.9 }); } } }

  /** A night of its own, bluer than the cathedral's: high cloud with the moon in it, and stars where it parts. It covers the sky of world.js. */
  _sky(size) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(70, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { dir: { value: this.moonAt }, size: { value: size / 80 }, time: this.shared.time, flash: this.shared.flash },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); gl_Position.z=gl_Position.w*.99998; }',
      fragmentShader: `varying vec3 d; uniform vec3 dir; uniform float size, time, flash; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); } float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.07+11.; a*=.5; } return s; }
        void main(){ vec3 v=normalize(d); float up=max(v.y,0.), k=dot(v,dir), near=max(0.,k); vec2 c=v.xz/(up+.22); float b=fbm(c*1.15+vec2(time*.010,0.)), f=fbm(c*2.9-vec2(time*.016,3.)+b*1.6); float cloud=smoothstep(.36,.78,b*.62+f*.44);
          vec3 r=normalize(cross(vec3(0.,1.,0.),dir)), u=cross(dir,r); vec2 q=vec2(dot(v,r),dot(v,u))/size; float l=k>0.?length(q):99., disc=smoothstep(1.,.97,l);
          vec3 col=mix(vec3(.030,.070,.105),vec3(.006,.013,.028),pow(up,.55)); col+=pow(near,7.)*vec3(.030,.080,.115)+pow(near,60.)*vec3(.10,.19,.25); vec3 lit=mix(vec3(.020,.042,.066),vec3(.30,.44,.54),pow(near,14.))*(.45+.9*f); col=mix(col,lit,cloud*.85);
          vec2 s=c*26., id=floor(s); float star=step(.93,h(id))*smoothstep(.16,.02,length(fract(s)-.5))*(.5+.5*sin(time*2.+h(id+3.)*40.)); col+=star*(1.-cloud)*smoothstep(.03,.25,v.y)*vec3(.7,.85,1.);
          if(l<6.){ float sea=smoothstep(.42,.68,n(q*1.7+3.)*.65+n(q*4.3)*.25+n(q*11.)*.10), pit=0.; for(int i=0;i<7;i++){ vec2 o=vec2(h(vec2(i,1.))-.5,h(vec2(i,2.))-.5)*1.5; float w=.05+.11*h(vec2(i,3.)), e=length(q-o)/w; pit+=smoothstep(1.,.8,e)*.10-smoothstep(1.25,1.,e)*smoothstep(.85,1.,e)*.16; }
            vec3 face=vec3(1.30,1.44,1.58)*(1.-.40*sea-pit)*(.80+.20*sqrt(max(0.,1.-l*l))); float veil=smoothstep(.45,.95,cloud)*smoothstep(-.5,-1.1,q.y+f*.6); col=mix(col,face,disc*(1.-.55*veil)); col+=(1.-disc)*(pow(max(0.,1.-l/6.),3.)*.22+exp(-max(0.,l-1.)*5.)*.30)*vec3(.42,.70,.95)*(.6+.8*f); }
          col+=flash*vec3(.10,.22,.42)*(.3+cloud); col=mix(col,vec3(.045,.085,.115),smoothstep(.09,-.02,v.y)*.8); gl_FragColor=vec4(col,1.); }` })); m.frustumCulled = false; m.renderOrder = 0.5; return m;
  }

  _falls() {
    const pos = [], uv = [], k = [], idx = [], N = 8; for (const { a, b, h, out, speed, thin } of this.falls) { const o = pos.length / 3, wide = a.distanceTo(b); for (let j = 0; j <= N; j++) for (const [p, u] of [[a, 0], [b, 1]]) { const t = j / N; pos.push(p.x + out.x * Math.sqrt(t), p.y - h * t * (0.35 + 0.65 * t), p.z + out.z * Math.sqrt(t)); uv.push(u, t); k.push(wide, h, speed, thin); } for (let j = 0; j < N; j++) { const q = o + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { time: this.shared.time, flash: this.shared.flash }, vertexShader: 'attribute vec4 k; varying vec2 u; varying vec4 q; varying vec3 w; void main(){ u=uv; q=k; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; varying vec4 q; varying vec3 w; uniform float time, flash; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
        void main(){ float x=u.x*q.x, y=sqrt(clamp(u.y,0.,1.))*q.y, id=floor(w.x+w.z); float s=n(vec2(x*7.+id,y*.9-time*2.6*q.z))*.6+n(vec2(x*19.,y*1.7-time*4.1*q.z))*.4; float edge=smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x); float a=smoothstep(.36+q.w*.3,.80,s+.12*(1.-u.y))*edge; float foam=smoothstep(.75,1.,u.y)*smoothstep(.3,.7,s)*edge; vec3 c=mix(vec3(.10,.26,.33),vec3(.62,.86,.98),s*s)*(1.+flash*1.5); a=clamp(a*.62+foam*.5+.10*edge,0.,1.); gl_FragColor=vec4(c*a*1.05,a*.75); }` })); m.renderOrder = 2; m.frustumCulled = false; return m;
  }
}

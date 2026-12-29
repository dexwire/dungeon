import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Gargoyle } from './gargoyle.js';
import { finish, finishOf, weather } from './finish.js';

/** Enemies of metal and crystal that are built by code, have no animation clips, and fly to pieces when they fall: the chandelier spiders, and everyone in the bell tower. */
const GLINT = [[1.5, 1.2, 0.9], [0.5, 0.35, 0.2]], rand = (a = 1) => (Math.random() * 2 - 1) * a;

// ---------------------------------------------------------------- putting a body together
// ways to say how a part breaks: into wedges round its axis, or every so many metres along it
export const wedge = (n, tall = 9) => (x, y, z) => `${Math.floor((Math.atan2(z, x) / 6.2832 + 1) * n)} ${Math.round(y / tall)}`, along = (l) => (x) => Math.floor(x / l), level = (l) => (x, y) => Math.floor(y / l);
export const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);

/** One feather, which lies along -z from its root, w wide, with its good side up. bend: how far the tip hangs, as a share of its length. cup: how much it is hollowed. ragged: how torn. Wants the finish `vane` or `barbs`. */
export function feather(l, w, { bend = 0.06, tip = 0.5, cup = 0.10, ragged = 0, n = 9, seed = 0 } = {}) {
  const pos = [], lay = [], idx = [], at = [-1, -0.55, 0, 0.55, 1]; for (let i = 0; i <= n; i++) {
    const t = i / n, half = w * 0.5 * Math.min(1, Math.sqrt(t * 7 + 0.05)) * (t > 0.62 ? Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.385) ** 2)) * (1 - 0.35 * tip * (t - 0.62) / 0.38) : 1), y = -bend * l * t * t; for (const u of at) { const torn = ragged && Math.abs(u) === 1 ? 1 - ragged * (Math.sin(i * 12.9 + u * 7 + seed) * 0.5 + 0.5) : 1; pos.push(u * half * torn * (u < 0 ? 0.85 : 1), y - cup * w * u * u + (u ? 0 : 0.012 * w + 0.004), -l * t + Math.abs(u) * w * 0.10); lay.push(0.5 + u * 0.5 * (half * 2 / w), 0, -t * l / w * 0.45 - Math.abs(u) * 0.05 + seed * 0.37); }
    if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 5 + k, b = i * 5 + k; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 3)); g.setAttribute('layN', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** One leaf, which stands along +y from its stalk with its good side to +z, folded along the rib. bend: how far the tip hangs back, as a share of its length. Wants the finish LEAFY. */
export function leaf(l, w, { bend = 0.18, fold = 0.35, n = 4 } = {}) {
  const pos = [], lay = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, h = i === n ? 0 : w * Math.sin(Math.PI * Math.min(1, 0.10 + t * 0.92) ** 0.8), z = -bend * l * t * t; for (const u of [-1, 0, 1]) { pos.push(u * h, l * t, z + (u ? fold * h : 0)); lay.push(0.25 + u * 0.24, -t, 0); } if (i) for (const k of [0, 1]) { const a = (i - 1) * 3 + k, b = i * 3 + k; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lay', new THREE.Float32BufferAttribute(lay, 3)); g.setAttribute('layN', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const LEAFY = { tiles: 0.2 };
/** A sheet that is as smooth as `at(u, v)` is, u from -1 to 1 and v from 0 to 1, in U by V squares. tone: the colour at a point, for those that are not all of one colour. lay: where on the picture of its material a point lies. */
export function sheet(at, U, V, { tone = null, lay = null } = {}) {
  const pos = [], col = [], on = [], idx = []; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const u = i / U * 2 - 1, v = j / V, p = at(u, v); pos.push(p.x, p.y, p.z); if (tone) col.push(...tone(u, v)); if (lay) on.push(...lay(u, v)); if (i && j) { const a = (j - 1) * (U + 1) + i - 1, b = a + U + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (tone) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (lay) { g.setAttribute('lay', new THREE.Float32BufferAttribute(on, 3)); g.setAttribute('layN', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); } g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Gathers the parts of a body, each fixed to one of the bones in `names`, into one piece of metal and one that glows. A colour made with `as` says what a part is made of; `plain` is for those that do not. */
export function forge(names, plain = 'plain') {
  const metal = [], glass = [];
  // cut: a name for the piece that the point [x, y, z] of a part belongs to; without one it stays whole
  const put = (list, geo, colour, bone, cut = () => 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo; if (list === glass) g.computeVertexNormals(); const p = g.attributes.position, at = names.indexOf(bone), n = p.count, out = new THREE.BufferGeometry(), fill = (k, w, type, f) => { const a = new type(n * w); for (let i = 0; i < n; i++) a.set(f(i), i * w); out.setAttribute(k, new THREE.BufferAttribute(a, w)); }, bits = new Map(), of = [];
    for (let i = 0; i < n; i += 3) { const c = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3), key = cut(...c); let b = bits.get(key); if (!b) bits.set(key, b = { sum: [0, 0, 0], n: 0, seed: [Math.random(), Math.random(), Math.random()] }); c.forEach((x, k) => { b.sum[k] += x; }); b.n++; of.push(b); }
    out.setAttribute('position', p); out.setAttribute('normal', g.attributes.normal); if (g.attributes.color) out.setAttribute('color', g.attributes.color); else fill('color', 3, Float32Array, () => colour); fill('skinIndex', 4, Uint16Array, () => [at, 0, 0, 0]); fill('skinWeight', 4, Float32Array, () => [1, 0, 0, 0]);
    if (list === metal) { const f = finishOf(colour, plain); fill('fin', 4, Float32Array, () => [f.layer, f.tiles, f.metal, f.rough]); fill('wear', 3, Float32Array, () => [1, 0, f.bump]); for (const [k, own] of [['lay', 'position'], ['layN', 'normal']]) out.setAttribute(k, g.attributes[k] ?? g.attributes[own].clone()); }
    fill('mid', 3, Float32Array, (i) => { const b = of[Math.floor(i / 3)]; return b.sum.map((x) => x / b.n); }); fill('seed', 3, Float32Array, (i) => of[Math.floor(i / 3)].seed); list.push(out);
  };
  return { put, metal, glass, merged: () => ({ names, metal: metal.length ? mergeGeometries(metal) : null, glass: mergeGeometries(glass) }) };
}

/** Hangs a forged body on its bones. */
export function clad(scene, bones, model) {
  const skeleton = new THREE.Skeleton(bones, bones.map((_, i) => { const m = new THREE.Matrix4(), p = model.placed?.[i]; return p ? m.makeTranslation(-p[0], -p[1], -p[2]) : m; })), metal = new THREE.MeshStandardMaterial({ name: 'Brass', vertexColors: true, metalness: model.metalness ?? 0.9, roughness: model.roughness ?? 0.34, side: THREE.DoubleSide, ...(model.map && { map: model.map, alphaTest: 0.5 }) }), glass = new THREE.MeshStandardMaterial({ name: 'CrystalGlow', vertexColors: true, metalness: 0, roughness: 0.12, emissive: 0xffffff, emissiveIntensity: 1, side: THREE.DoubleSide });
  for (const [g, m] of [[model.metal, metal], [model.glass, glass]]) { const s = new THREE.SkinnedMesh(g, m); s.bind(skeleton, new THREE.Matrix4()); scene.add(s); }
}

/** Moves the parts of a body from their own bones to where they stand when it is at rest, once for each model, and lets the weather at them. */
function place(model, tree) {
  const at = {}; for (const [n, [up, x, y, z]] of Object.entries(tree)) { const o = at[up] ?? [0, 0, 0]; at[n] = [o[0] + x, o[1] + y, o[2] + z]; } const spots = model.placed = model.names.map((n) => at[n]);
  for (const g of [model.metal, model.glass]) if (g && !g.userData.placed) { const si = g.attributes.skinIndex, p = g.attributes.position, m = g.attributes.mid; g.userData.placed = true; for (let i = 0; i < p.count; i++) { const [x, y, z] = spots[si.getX(i)]; p.setXYZ(i, p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); m.setXYZ(i, m.getX(i) + x, m.getY(i) + y, m.getZ(i) + z); } }
  if (model.sculpt) model.metal = model.metal ? join(model.metal, model.sculpt) : model.sculpt; if (model.metal.attributes.fin) { weather(model.metal); model.metal.userData.finished = true; }
}
/** Forged parts and a sculpted body in one. */
const join = (a, b) => { if (!a.index) a.setIndex([...Array(a.attributes.position.count).keys()]); return mergeGeometries([a, b]); };

/** The shape Gargoyle expects from a loaded model. tree: { name: [parent, x, y, z] }, parents first, with the same names in the same order as the model. */
export function rig(model, tree) {
  if (!model.placed) place(model, tree); const scene = new THREE.Group(), bones = {}; for (const [n, [up, x, y, z]] of Object.entries(tree)) { const b = bones[n] = new THREE.Bone(); b.name = n; b.position.set(x, y, z); (bones[up] ?? scene).add(b); }
  clad(scene, model.names.map((n) => bones[n]), model); return { scene, animations: [] };
}

/** Lets a material fly apart. broke: seconds since then. ground: the height of the floor they fall to. heart: the middle of the burst. carry: how the spider was moving, which its pieces go on with. stop: how far they get before a wall. */
export function brittle(m, u) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} brittle`;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { broke: u.broke, heart: u.heart, carry: u.carry, stop: u.stop, ground: u.ground });
    s.vertexShader = `attribute vec3 mid, seed; uniform float broke, stop, ground; uniform vec3 heart, carry; vec3 spin(vec3 p, vec3 k, float a){ return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a)); }\n${s.vertexShader}`.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      if(broke>0.){
        vec3 m=(modelMatrix*(bindMatrixInverse*(boneMatX*(bindMatrix*vec4(mid,1.))))).xyz, o=(modelMatrix*vec4(transformed,1.)).xyz-m, k=normalize(seed-.5+vec3(.01));
        vec3 v=normalize(m-heart+k*.35)*(1.+3.2*seed.x)+vec3(k.x*1.4,1.2+2.6*seed.y+carry.y,k.z*1.4);
        // down to the floor, one short bounce, and then it slides to rest
        m.y-=ground; float y0=max(0.,m.y-.05), hit=sqrt(v.y*v.y+22.*y0), land=(v.y+hit)/11., up=min(3.,hit*.34), rest=land+up/5.5, t=min(broke,rest), b=clamp(broke-land,0.,up/5.5), f=min(broke,land);
        float y=min(m.y,.05)+y0+v.y*f-5.5*f*f+up*b-5.5*b*b, slide=(1.-exp(-5.*max(0.,broke-rest)))/5.;
        float go=(t+slide)*(.75+.45*seed.z), far=length(carry.xz)*go; m.xz+=v.xz*(t+slide*.5)*.8; if(far>0.) m.xz+=carry.xz*go*min(1.,stop*(.7+.3*seed.x)/far); m.y=y;
        float turn=(t+slide*.6)*(5.+9.*seed.z); o=spin(o,k,turn)*(1.-smoothstep(4.2+seed.x,5.4+seed.x,broke)); vec3 w=m+o; w.y=max(w.y,.02)+ground;
        transformed=(inverse(modelMatrix)*vec4(w,1.)).xyz; vNormal=normalize((viewMatrix*vec4(spin(inverseTransformDirection(vNormal,viewMatrix),k,turn),0.)).xyz);
      }`);
  };
}

/** A body of brass: see forge. Its parts have to include `chest` and `mouth_socket`. */
export class Brass extends Gargoyle {
  constructor(gltf, c, world) {
    super(gltf, null, c, world); this.clock = { Walk: 0, Fly: 0 }; this.w = {};
    this.glow.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float face = clamp(dot(normalize(vViewPosition), normal), 0., 1.); outgoingLight = (outgoingLight - totalEmissiveRadiance) * .3 + (totalEmissiveRadiance * vColor.rgb) * (.18 + .82 * pow(face, 2.2)) + vec3(.40, .20, .10) * pow(1. - face, 3.) * totalEmissiveRadiance;\n#include <opaque_fragment>').replace('#include <emissivemap_fragment>', ''); }; this.glow.customProgramCacheKey = () => 'lustre';
    const v = () => new THREE.Vector3(); Object.assign(this.u, { broke: { value: 0 }, heart: { value: v() }, carry: { value: v() }, stop: { value: 0 }, ground: { value: 0 } }); for (const m of this.meshes) { brittle(m.material, this.u); if (m.geometry.userData.finished) finish(m.material); }
  }

  reset() { super.reset(); this.broken = false; if (this.u.broke) this.u.broke.value = 0; }

  /** Flies to pieces, which go on the way it was moving as far as there is room. They lie there for a while after it is gone. */
  _shatter(fx) {
    const u = this.u, v = this.vel, at = this.at('chest', u.heart.value), l = Math.hypot(v.x, v.z), far = l * 1.6 + 1, s = this.c.scale; this.broken = true; u.broke.value = 1e-3; u.ground.value = this.world.solids.ground(at.x, at.z, at.y); u.carry.value.copy(v);
    u.stop.value = l > 0.1 ? Math.max(0, far * this.world.solids.sight(at, this._v[1].set(at.x + v.x / l * far, at.y, at.z + v.z / l * far)) - 0.3) : 0; fx.kick = Math.max(fx.kick, 0.3 * s);
    for (let i = 0; i < 46 * s * fx.rich; i++) { const a = Math.random() * 6.283, q = (1.5 + Math.random() * 4) * s, [hot, cool] = i % 3 ? [this.K.hot, this.K.cool] : GLINT; fx.sparks.add(at.x + rand(0.4) * s, at.y + rand(0.4) * s, at.z + rand(0.4) * s, Math.cos(a) * q + v.x, rand(3) + 2 + v.y * 0.5, Math.sin(a) * q + v.z, 0.4 + Math.random() * 0.7, 0.05, hot, cool, { drag: 1.2, rise: -8 }); }
  }

  _cull(camera, dist) { super._cull(camera, dist); if (this.broken) for (const m of this.meshes) { m.visible = true; m.castShadow = false; } }      // the pieces are spread wide, and their shadow would still be the whole body's

  update(dt, hero, fx, solids, camera) {
    super.update(dt, hero, fx, solids, camera); if (!this.broken) return;
    this.u.broke.value = Math.max(1e-3, this.st); this.glow.emissiveIntensity = 0.3 + 0.7 * Math.exp(-1.5 * this.st); if (this.st > 6.5) { this.broken = false; this.root.visible = false; }
  }
}

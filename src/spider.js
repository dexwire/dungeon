import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Gargoyle } from './gargoyle.js';
import { sweep, v3 } from './masonry.js';
import { flameMesh } from './glow.js';

/**
 * A spider that hangs from the vault as a chandelier: its folded legs are the arms, a candle on every knee, and its body is the crystal drop below.
 * When the owl comes near it shakes, falls, unfolds and gives chase. It is built by code and has no animation clips: the legs plant their own feet.
 */
const SMALL = {
  boss: false, hp: 6, pace: 0.85, scale: 0.80, size: 0.55, wakeRange: 8.5, near: 1.7, body: 0.75, tall: 1.1, poise: 3, dust: 0.45, end: 0.35, gone: 14, fx: 'fire',
  tint: [1, 1, 1], dead: '0.80, 0.62, 0.40', edge: 0.35, heat: [0.9, 0.4, 0.1], gait: {}, ledge: 0, dodge: 0.3, hop: 2.2,
  walk: 2.2, run: 4.6, turn: 6, crush: { damage: 10, radius: 1.5 },        // crush: standing under one as it lands
  swipe: { damage: 7, reach: 2.2, arc: 0.9, from: 2.2 }, pounce: { damage: 10, reach: 1.1, from: [2.8, 6], air: 0.5 },
  spit: { damage: 8, radius: 1.1, speed: 11, count: 1, from: [2.8, 14], rest: 2.4 },      // rest: seconds before it can spit again, or a little more
};
/** The big ones do not leap. They haul themselves back up on a thread, glide over the owl and drop: leave the glowing ring. */
const LARGE = { ...SMALL, hp: 17, scale: 1.25, size: 0.8, wakeRange: 10, near: 2.4, body: 1.1, tall: 1.6, poise: 5, dust: 0.8, dodge: 0.1, walk: 2, run: 4.2, turn: 4.5, crush: { damage: 16, radius: 2.3 }, swipe: { damage: 12, reach: 3.2, arc: 0.9, from: 3.1 }, pounce: null, spit: { damage: 9, radius: 1.3, speed: 11.5, count: 3, from: [3.2, 16], rest: 3.2 }, web: { from: 11, high: 6.4, glide: 5.4, time: 1.5, warn: 0.5 } };

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const FEMUR = 1.0, TIBIA = 1.32, HIP = 0.24, DROP = 1.28, TALL = 0.80, G = 22;      // leg lengths, how far the folded legs reach below the body, how high it stands, and how fast it falls
const LEGS = Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4, front = Math.cos(a); return { a, foot: v3(Math.sin(a) * 1.62, 0, front * 1.55 + Math.sign(front) * 0.12) }; });      // clockwise from ahead
const FOLD = [0.10, -2.02], CURL = [0.95, -2.75];                       // hip and knee as a chandelier, and when it dies
const BRASS = [0.44, 0.23, 0.065], DULL = [0.12, 0.068, 0.032], IRON = [0.03, 0.028, 0.034], TALLOW = [1.0, 0.88, 0.66], AMBER = [1.15, 0.33, 0.045], CLEAR = [0.62, 0.52, 0.44], EYE = [1.9, 0.07, 0.03];
const GLINT = [[1.5, 1.2, 0.9], [0.5, 0.35, 0.2]];
const DURATION = { Wake: 1, Taunt: 1.1, Hop: 0.55, Hit: 0.45, Land: 0.35, Swipe: 0.75, Spit: 1.15, Walk: 1, Fly: 1, Perch: 1, Idle: 1 };

// ---------------------------------------------------------------- the model: one metal and one crystal piece, shared by all of them
let model = null;
function build() {
  const names = ['chest', 'head', 'tail0', 'stem', 'mouth_socket', ...LEGS.flatMap((_, i) => [`thigh${i}`, `shin${i}`, `cup${i}`])], metal = [], glass = [];
  // cut: how a part breaks when the spider does, a name for the piece that the point [x, y, z] belongs to; without one it stays whole
  const put = (list, geo, colour, bone, cut = () => 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo; if (list === glass) g.computeVertexNormals(); const p = g.attributes.position, n = p.count, out = new THREE.BufferGeometry(), fill = (k, w, type, f) => { const a = new type(n * w); for (let i = 0; i < n; i++) a.set(f(i), i * w); out.setAttribute(k, new THREE.BufferAttribute(a, w)); }, bits = new Map(), of = [];
    for (let i = 0; i < n; i += 3) { const c = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3), key = cut(...c); let b = bits.get(key); if (!b) bits.set(key, b = { sum: [0, 0, 0], n: 0, seed: [Math.random(), Math.random(), Math.random()] }); c.forEach((x, k) => { b.sum[k] += x; }); b.n++; of.push(b); }
    out.setAttribute('position', p); out.setAttribute('normal', g.attributes.normal); fill('color', 3, Float32Array, () => colour); fill('skinIndex', 4, Uint16Array, () => [names.indexOf(bone), 0, 0, 0]); fill('skinWeight', 4, Float32Array, () => [1, 0, 0, 0]);
    fill('mid', 3, Float32Array, (i) => { const b = of[Math.floor(i / 3)]; return b.sum.map((x) => x / b.n); }); fill('seed', 3, Float32Array, (i) => of[Math.floor(i / 3)].seed); list.push(out);
  };
  const wedge = (n, tall = 9) => (x, y, z) => `${Math.floor((Math.atan2(z, x) / 6.2832 + 1) * n)} ${Math.round(y / tall)}`, along = (l) => (x) => Math.floor(x / l), level = (l) => (x, y) => Math.floor(y / l);
  const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), gem = (r, h) => lathe([[0, -h * 0.62], [r, 0], [r * 0.55, h * 0.26], [0, h * 0.38]], 6);
  put(metal, lathe([[0, -0.20], [0.16, -0.20], [0.24, -0.12], [0.33, -0.04], [0.33, 0.05], [0.25, 0.10], [0.27, 0.15], [0.17, 0.22], [0, 0.24]], 20), BRASS, 'chest', wedge(5, 0.2)); put(metal, new THREE.TorusGeometry(0.32, 0.035, 6, 24).rotateX(Math.PI / 2), DULL, 'chest', wedge(4));
  put(metal, lathe([[0, 0], [0.12, 0], [0.09, 0.08], [0.05, 0.14], [0.13, 0.26], [0.13, 0.32], [0.05, 0.42], [0.04, 0.52], [0.08, 0.58], [0.03, 0.66], [0, 0.68]], 12), BRASS, 'stem', level(0.24)); put(metal, new THREE.TorusGeometry(0.07, 0.02, 6, 14).translate(0, 0.74, 0), IRON, 'stem');
  // the abdomen: a cut drop in a cage of brass
  put(glass, lathe([[0, -1.08], [0.13, -0.92], [0.34, -0.66], [0.41, -0.46], [0.33, -0.22], [0.15, -0.08], [0, -0.06]], 9), AMBER, 'tail0', wedge(9, 0.24)); put(metal, new THREE.TorusGeometry(0.42, 0.028, 6, 24).rotateX(Math.PI / 2).translate(0, -0.46, 0), BRASS, 'tail0', wedge(5)); put(metal, lathe([[0, 0.02], [0.17, 0], [0.19, -0.08], [0.12, -0.13], [0, -0.14]], 12), BRASS, 'tail0');
  for (let i = 0; i < 6; i++) put(metal, sweep([[0.10, -0.06], [0.36, -0.22], [0.44, -0.46], [0.37, -0.68], [0.16, -0.95], [0.02, -1.13]].map(([r, y]) => v3(Math.cos(i * 1.0472) * r, y, Math.sin(i * 1.0472) * r)), 0.018, v3(-Math.sin(i * 1.0472), 0, Math.cos(i * 1.0472)), 4), BRASS, 'tail0', level(0.5)); put(glass, gem(0.07, 0.2).translate(0, -1.2, 0), CLEAR, 'tail0');
  // the head: a brass mask with eight eyes and two fangs
  put(metal, new THREE.SphereGeometry(0.21, 14, 10).scale(1, 0.82, 1.05).translate(0, 0, 0.14), DULL, 'head', wedge(4, 0.2)); put(metal, new THREE.TorusGeometry(0.17, 0.022, 5, 16, Math.PI).translate(0, 0.02, 0.24), BRASS, 'head');
  for (const s of [-1, 1]) { for (const [x, y, z, r] of [[0.065, 0.045, 0.345, 0.050], [0.145, 0.065, 0.285, 0.036], [0.05, 0.125, 0.300, 0.028], [0.185, 0.0, 0.225, 0.026]]) put(glass, new THREE.IcosahedronGeometry(r, 1).translate(s * x, y, z), EYE, 'head'); const f = new THREE.ConeGeometry(0.045, 0.30, 6).rotateX(Math.PI - 0.35).translate(s * 0.085, -0.20, 0.32); put(metal, f, IRON, 'head'); put(metal, new THREE.SphereGeometry(0.07, 8, 6).translate(s * 0.085, -0.07, 0.29), BRASS, 'head'); }
  // each leg along x: a scrolled arm, a blade below the knee, and the candle that stays upright on it
  LEGS.forEach((_, i) => {
    const T = `thigh${i}`, S = `shin${i}`, U = `cup${i}`; put(metal, sweep([[0, 0], [0.22, -0.10], [0.45, -0.17], [0.68, -0.14], [0.86, -0.06], [1.0, 0]].map(([x, y]) => v3(x, y, 0)), 0.046, v3(0, 0, 1), 7), BRASS, T, along(0.36)); put(metal, new THREE.SphereGeometry(0.08, 8, 6), DULL, T); put(metal, new THREE.TorusGeometry(0.10, 0.02, 5, 14, 5).translate(0.50, -0.04, 0), DULL, T); put(metal, new THREE.TorusGeometry(0.065, 0.016, 5, 12, 5).translate(0.76, 0.02, 0), DULL, T);
    put(metal, new THREE.SphereGeometry(0.072, 8, 6), BRASS, S); put(metal, lathe([[0, 0], [0.055, 0.04], [0.035, 0.12], [0.062, 0.26], [0.045, 0.60], [0.022, 1.05], [0, TIBIA]], 6).rotateZ(-Math.PI / 2), DULL, S, along(0.45)); put(metal, new THREE.TorusGeometry(0.062, 0.016, 5, 12).rotateY(Math.PI / 2).translate(0.27, 0, 0), BRASS, S); put(glass, gem(0.05, 0.17).rotateZ(Math.PI / 2).translate(0.44, -0.08, 0), CLEAR, S);
    put(metal, lathe([[0, 0.02], [0.05, 0.03], [0.05, 0.07], [0.17, 0.10], [0.19, 0.15], [0.17, 0.14], [0.05, 0.11], [0, 0.11]], 12), BRASS, U, wedge(3)); put(metal, new THREE.CylinderGeometry(0.036, 0.042, 0.27, 8, 2).translate(0, 0.24, 0), TALLOW, U, level(0.24)); for (let j = 0; j < 4; j++) put(glass, gem(0.028, 0.15).translate(Math.cos(j * 1.571 + 0.4) * 0.17, 0.02, Math.sin(j * 1.571 + 0.4) * 0.17), CLEAR, U);
  });
  return { names, metal: mergeGeometries(metal), glass: mergeGeometries(glass) };
}

/** A chain hanging l metres down from its own top. */
function chain(l) { const n = Math.ceil(l / 0.15); return mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.TorusGeometry(0.075, 0.018, 4, 8).scale(0.62, 1.2, 1).rotateY(i % 2 ? Math.PI / 2 : 0).translate(0, -(i + 0.5) / n * l, 0))); }

/** Lets a material fly apart. broke: seconds since then. heart: the middle of the burst. carry: how the spider was moving, which its pieces go on with. stop: how far they get before a wall. */
function brittle(m, u) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} brittle`;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { broke: u.broke, heart: u.heart, carry: u.carry, stop: u.stop });
    s.vertexShader = `attribute vec3 mid, seed; uniform float broke, stop; uniform vec3 heart, carry; vec3 spin(vec3 p, vec3 k, float a){ return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a)); }\n${s.vertexShader}`.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      if(broke>0.){
        vec3 m=(modelMatrix*(bindMatrixInverse*(boneMatX*(bindMatrix*vec4(mid,1.))))).xyz, o=(modelMatrix*vec4(transformed,1.)).xyz-m, k=normalize(seed-.5+vec3(.01));
        vec3 v=normalize(m-heart+k*.35)*(1.+3.2*seed.x)+vec3(k.x*1.4,1.2+2.6*seed.y+carry.y,k.z*1.4);
        // down to the floor, one short bounce, and then it slides to rest
        float y0=max(0.,m.y-.05), hit=sqrt(v.y*v.y+22.*y0), land=(v.y+hit)/11., up=min(3.,hit*.34), rest=land+up/5.5, t=min(broke,rest), b=clamp(broke-land,0.,up/5.5), f=min(broke,land);
        float y=min(m.y,.05)+y0+v.y*f-5.5*f*f+up*b-5.5*b*b, slide=(1.-exp(-5.*max(0.,broke-rest)))/5.;
        float go=(t+slide)*(.75+.45*seed.z), far=length(carry.xz)*go; m.xz+=v.xz*(t+slide*.5)*.8; if(far>0.) m.xz+=carry.xz*go*min(1.,stop*(.7+.3*seed.x)/far); m.y=y;
        float turn=(t+slide*.6)*(5.+9.*seed.z); o=spin(o,k,turn)*(1.-smoothstep(4.2+seed.x,5.4+seed.x,broke)); vec3 w=m+o; w.y=max(w.y,.02);
        transformed=(inverse(modelMatrix)*vec4(w,1.)).xyz; vNormal=normalize((viewMatrix*vec4(spin(inverseTransformDirection(vNormal,viewMatrix),k,turn),0.)).xyz);
      }`);
  };
}

/** A body in the shape Gargoyle expects from a loaded model. */
function body() {
  model ??= build(); const bones = model.names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }), get = (n) => bones[model.names.indexOf(n)], scene = new THREE.Group(); scene.add(get('chest')); for (const n of ['head', 'tail0', 'stem']) get('chest').add(get(n)); get('head').add(get('mouth_socket'));
  get('head').position.set(0, -0.02, 0.24); get('mouth_socket').position.set(0, -0.12, 0.35); get('tail0').position.set(0, -0.12, 0); get('stem').position.set(0, 0.2, 0);
  LEGS.forEach(({ a }, i) => { const t = get(`thigh${i}`); t.position.set(Math.sin(a) * HIP, 0, Math.cos(a) * HIP); t.rotation.order = 'YXZ'; get('chest').add(t); for (const n of ['shin', 'cup']) { const b = get(n + i); b.position.x = FEMUR; t.add(b); } });
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), metal = new THREE.MeshStandardMaterial({ name: 'Brass', vertexColors: true, metalness: 0.9, roughness: 0.34, side: THREE.DoubleSide }), glass = new THREE.MeshStandardMaterial({ name: 'CrystalGlow', vertexColors: true, metalness: 0, roughness: 0.12, emissive: 0xffffff, emissiveIntensity: 1, side: THREE.DoubleSide });
  for (const [g, m] of [[model.metal, metal], [model.glass, glass]]) { const s = new THREE.SkinnedMesh(g, m); s.bind(skeleton, new THREE.Matrix4()); scene.add(s); } return { scene, animations: [] };
}

export class Spider extends Gargoyle {
  kind = 'spider';
  /** at: [x, z] under its hook. lamp: the light it carries, a Vector4 of place and strength. */
  constructor(world, at, large, lamp) {
    super(body(), null, { ...(large ? LARGE : SMALL), home: at }, world); this.group.name = 'spider'; this.lamp = lamp; Object.assign(this.dur, DURATION); this.clock = { Walk: 0, Fly: 0 }; this.w = {};
    this.glow.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float face = clamp(dot(normalize(vViewPosition), normal), 0., 1.); outgoingLight = (outgoingLight - totalEmissiveRadiance) * .3 + (totalEmissiveRadiance * vColor.rgb) * (.18 + .82 * pow(face, 2.2)) + vec3(.40, .20, .10) * pow(1. - face, 3.) * totalEmissiveRadiance;\n#include <opaque_fragment>').replace('#include <emissivemap_fragment>', ''); }; this.glow.customProgramCacheKey = () => 'lustre';
    Object.assign(this.u, { broke: { value: 0 }, heart: { value: v3(0, 0, 0) }, carry: { value: v3(0, 0, 0) }, stop: { value: 0 } }); for (const m of this.meshes) brittle(m.material, this.u);
    this.feet = LEGS.map(() => ({ p: v3(0, 0, 0), from: v3(0, 0, 0), to: v3(0, 0, 0), t: 1 })); this.legs = LEGS.map((_, i) => ({ thigh: this.bones[`thigh${i}`], shin: this.bones[`shin${i}`], cup: this.bones[`cup${i}`] }));
    this.px = { value: 1 }; this.flames = flameMesh(LEGS.map(() => [0, 0, 0, 1.5 * this.c.scale]), { time: world.uniforms.time }, this.px); this.flames.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); this.group.add(this.flames);
    this.thread = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xb9b4c4 })); this.thread.frustumCulled = false; this.group.add(this.thread);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float l=length(q); if(l>1.) discard; float e=smoothstep(.88,.94,l)*smoothstep(1.,.97,l)+.35*smoothstep(.06,.0,abs(l-(1.-k)))+.12*l*l; gl_FragColor=vec4(vec3(1.9,.62,.14)*e*(.35+.65*k),1.); }' })); this.ring.position.y = 0.05; this.ring.renderOrder = 3; this.ring.frustumCulled = false; this.group.add(this.ring);
    this.ready = true; this.reset();
  }

  /** In place of a plinth, a chain from the vault. */
  _plinth() {
    const [x, z] = this.c.home; this.roof = this.world.solids.ceiling(x, z); this.up = this.world.hang; const l = this.roof - this.up - 0.95 * this.c.scale;
    this.homeYaw = Math.PI; this.solid = [x, z, 0, -1]; this.chain = new THREE.Mesh(chain(l), new THREE.MeshStandardMaterial({ color: 0x4a3a22, metalness: 0.7, roughness: 0.5 })); this.chain.position.set(x, this.roof, z); this.group.add(this.chain); this.long = this.roof - this.up + DROP * this.c.scale;
  }

  reset() {
    if (!this.ready) return; super.reset(); this.broken = false; this.u.broke.value = 0; this.position.y = this.up - DROP * this.c.scale; this.u.stone.value = 0; this.open = this.curl = this.flare = this.twitch = this.stabbing = this.crouch = this.snap = 0; this.lit = 1; this.wait = 0; this.staged = false; this.embers = 0.5 + Math.random() * 2; this.fallen = false; this.rocking = 0.3 + Math.random() * 0.5; this.thread.visible = this.ring.visible = false; this.chain.scale.y = 1; this.flames.visible = true; this._pose(1 / 60);
  }

  seal(on) { super.seal(on); if (!on && this.state === 'statue') this.target.dead = 0; }
  get aloftNow() { const s = this.state; return s === 'fall' || s === 'climb' || s === 'aim' || s === 'drop' || (s === 'wake' && this.fallen && this.position.y > 0) || ((s === 'pounce' || s === 'hop') && this.done); }

  /** Down it comes: whoever stands beneath is hit. */
  _crash(hero, fx, h) {
    const p = this.position, c = this.c; p.y = 0; this.vel.set(0, 0, 0); fx.kick = Math.max(fx.kick, c.web ? 0.9 : 0.6); this._dust(fx, 40); this.rattle = 1; this.nodV += rand(4); this.tiltV += rand(5); this._plant();
    for (let i = 0; i < 50 * c.scale; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 5; fx.sparks.add(p.x + Math.cos(a) * 0.5, 0.2 + Math.random() * 0.6, p.z + Math.sin(a) * 0.5, Math.cos(a) * v, 1 + Math.random() * 4, Math.sin(a) * v, 0.4 + Math.random() * 0.6, 0.05, this.K.hot, this.K.cool, { rise: -9, drag: 0.8 }); }
    if (!this.staged) this._strike(hero, fx, c.crush.damage, () => Math.hypot(h.x - p.x, h.z - p.z) < c.crush.radius && h.y < 1.2);
  }
  /** Anyone in the air under it is hit on the way. */
  _graze(hero, fx, h) { const p = this.position; if (!this.bit && !this.staged && h.y > 0.6 && Math.hypot(h.x - p.x, h.z - p.z) < this.c.crush.radius * 0.7 && p.y < h.y + 1.6 && p.y > h.y - 1) { this.bit = true; this._strike(hero, fx, this.c.crush.damage, () => true); } }

  _act(dt, o) {
    const { hero, fx, h, p, dx, dz, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur; this.crouch = damp(this.crouch, s === 'pounce' && !this.done ? 1 : 0, 9, dt);
    if (s === 'statue') {
      const near = alive && !this.sealed; if (near && flat < c.wakeRange) this._go('wake', 'Wake');
      else if (near && flat < c.wakeRange * 2 && (this.stir -= dt) < 0) { this.stir = 1 + Math.random() * 3; this.twitch = 1; this.rocking = Math.max(this.rocking, 0.9); }      // was that a leg?
      this.rocking = damp(this.rocking, 0.35, 0.4, dt); return [0, 0];
    }
    if (s === 'wake') {
      const t = this.st - this.wait; if (t < 0) { this.twitch = 1; if (this.staged) { this.rattle = 0.6; this.rocking = 1.2; } return [0, 0]; }
      if (!this.fallen) { this.rocking = 1.6; this.rattle = 1; this.twitch = 1; this.flare = Math.max(this.flare, 0.8); if (Math.random() < dt * 30) fx.sparks.add(p.x + rand(0.8), this.up, p.z + rand(0.8), 0, 0, 0, 0.7, 0.05, this.K.hot, this.K.cool, { rise: -9 }); if (t > 0.65) { this.fallen = true; this.snap = 1; this.bit = false; this.vel.set(0, -1, 0); } return [0, 0]; }
      if (!this.done) { this.vel.y -= G * dt; this._graze(hero, fx, h); if (p.y <= 0.001) { this.done = true; this.down = this.st; this._crash(hero, fx, h); } return [0, 0]; }
      this.open = smoothstep(this.st - this.down, 0.22, 0.85); if (this.st > this.down + 1) this._launch(); return [this.open > 0.5 ? 4 : 0, 0];
    }
    if (s === 'stalk') {
      if (this.staged) return [c.turn, 0]; this.think -= dt; this.embers -= dt;      // staged: a cutscene has it, so it waits
      const mine = alive && this.may(), low = h.y < 2.2, circle = !mine || (!low && !c.web) || this.think > 0.35; if (alive && this._fidget(dt, fx, flat, off, circle)) return [c.turn, 0];
      if (alive && this.embers < 0 && flat > c.spit.from[0] && flat < c.spit.from[1] && Math.abs(off) < 1.8 && this.maySpit()) { this.spat = 0; this._go('spit', 'Spit'); return [c.turn, 0]; }
      if (alive && mine && this.think < 0) {
        if (c.web && flat < c.web.from && (!low || flat > 4 || Math.random() < 0.3)) { this._go('climb', 'Fly'); this.vel.set(0, 1, 0); this._dust(fx, 14); return [0, 0]; }
        if (Math.abs(off) < 0.6) { if (flat < c.swipe.from && h.y < 1.4) { this._go('swipe', 'Swipe'); return [0, 0]; } if (c.pounce && flat > c.pounce.from[0] && flat < c.pounce.from[1] && low) { this._go('pounce', 'Pounce'); return [0, 0]; } }
      }
      // runs in short bursts and stops dead in between
      const burst = Math.sin(this.t * 3.1) + 0.6 * Math.sin(this.t * 7.3 + 1) > -0.55, far = flat > 6, want = !alive || !burst || (!circle && flat < c.near) ? 0 : far || !circle ? c.run : this.way ? c.run * 0.8 : 0;
      return [c.turn, want, far || !circle || !want ? off : wrap(off + this.way * lerp(0.7, 1.8, clamp((5.2 - flat) / 2.6, 0, 1)))];
    }
    if (s === 'swipe') {                                                  // rears up and stabs with its two front legs
      const k = this.st / D.Swipe; this.stabbing = k < 0.5 ? smoothstep(k, 0, 0.36) : 1 + smoothstep(k, 0.5, 0.6) - 2 * smoothstep(k, 0.72, 1);
      if (!this.done && k >= 0.56) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.6); }
      if (k >= 1) { this.stabbing = 0; const wait = 0.8 + Math.random() * 0.8; if (alive && Math.random() < 0.6) this._hop(this.heading + Math.PI + rand(0.8), wait * 0.6); else this._stalk(wait); } return [k < 0.4 ? 6 : 0.5, k > 0.4 && k < 0.6 ? Math.min(4.5, Math.max(0, (flat - 1) * 8)) : 0];
    }
    if (s === 'spit') {                                                   // rears back with fire between its fangs, then lets fly; the big ones fan out three
      const k = this.st / D.Spit, n = c.spit.count; this.stabbing = 0.45 * smoothstep(k, 0, 0.35) * (1 - smoothstep(k, 0.5, 0.62)); this.flare = Math.max(this.flare, 0.5 * (1 - k));
      if (k < 0.52) fx.charge('fire', this.at('mouth_socket', this._v[0]).clone(), k / 0.52, 0.10 + 0.05 * c.scale);
      while (this.spat < n && this.st > 0.52 * D.Spit + this.spat * 0.13) { this._spit(hero); const v = this.shots.at(-1).v, a = (this.spat - (n - 1) / 2) * 0.24, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); this.spat++; this.nodV += 3; }
      if (k >= 1) { this.stabbing = 0; this.embers = c.spit.rest * (1 + Math.random() * 0.7); this._stalk(0.5 + Math.random() * 0.7); } return [k < 0.5 ? 9 : 0, 0];
    }
    if (s === 'pounce') {                                                 // sinks low, its candles flare, and it leaps where the owl is heading
      if (!this.done) { this.flare = Math.max(this.flare, this.st * 2); if (this.st > 0.5) { this.done = true; this.bit = false; const T = c.pounce.air, x = h.x + Math.sin(hero.heading) * hero.speed * T * 0.5 - p.x, z = h.z + Math.cos(hero.heading) * hero.speed * T * 0.5 - p.z, l = Math.hypot(x, z) || 1, go = clamp(l - 0.4, 1.5, c.pounce.from[1] + 0.6) / T; this.vel.set(x / l * go, 15 * T / 2, z / l * go); this.speed = 0; } return [7, 0]; }
      this.vel.y -= 15 * dt; const d = this._v[0].copy(h); d.y += 1; if (!this.bit && d.distanceTo(this.target.pos) < c.pounce.reach + 0.2) { this.bit = true; this._strike(hero, fx, c.pounce.damage, () => true); }
      if (p.y <= 0.02 && this.vel.y < 0) { this._dust(fx, 22); this.vel.set(0, 0, 0); this._plant(); this._go('land', 'Land'); } return [0, 0];
    }
    if (s === 'climb') {                                                  // folds up as it rises, a chandelier again
      const top = Math.min(this.roof - 3, Math.max(c.web.high, h.y + 3)); this.open = Math.max(0.12, 1 - smoothstep(this.st, 0.1, 0.8)); this.vel.set(0, clamp((top - p.y) * 5, -2, 9), 0); if (this.st > 1 || p.y > top - 0.2) { this._go('aim', 'Fly'); this.lock = 0; } return [2, 0];
    }
    if (s === 'aim') {
      const v = this.vel, near = flat < 0.5; v.y = damp(v.y, 0, 6, dt); if (this.lock || near || this.st > c.web.time) { this.lock += dt; v.x = damp(v.x, 0, 14, dt); v.z = damp(v.z, 0, 14, dt); this.rattle = 1; this.flare = Math.max(this.flare, 1); if (this.lock > c.web.warn) { this.bit = false; v.set(0, -2, 0); this._go('drop', 'Fly'); } }
      else { const go = Math.min(c.web.glide, flat * 4) / (flat || 1); v.x = damp(v.x, dx * go, 6, dt); v.z = damp(v.z, dz * go, 6, dt); } if (!alive) this._go('fall', 'Fly'); return [1, 0];
    }
    if (s === 'drop') {
      if (!this.done) { this.vel.y -= G * 1.4 * dt; this._graze(hero, fx, h); if (p.y <= 0.001) { this.done = true; this.down = this.st; this._crash(hero, fx, h); } return [0, 0]; }
      this.open = Math.max(this.open, smoothstep(this.st - this.down, 0.35, 0.9)); if (this.st > this.down + 1.3) this._stalk(1.2 + Math.random()); return [0, 0];      // slow to get up: the moment to strike back
    }
    if (s === 'fall') { this.open = Math.min(1, this.open + 2 * dt); this.vel.y -= G * dt; if (p.y <= 0.02) { this._dust(fx, 20); this.vel.set(0, 0, 0); this._plant(); this._go('land', 'Land'); } return [0, 0]; }
    if (s === 'land') { this.open = Math.min(1, this.open + 3 * dt); if (this.st > D.Land && this.open === 1) this._stalk(0.8 + Math.random()); return [0, 0]; }
    if (s === 'dead') {
      this.curl = smoothstep(this.st, 0, 0.32); this.lit = 1 - smoothstep(this.st, 0.05, 0.35);
      if (this.st > c.end) { this._shatter(fx); this._go('gone', null); } return [0, 0];
    }
    return super._act(dt, o);                                             // hopping, showing off, being hurt and lying in pieces are the same as the others'
  }

  /** Flies to pieces, which go on the way it was moving as far as there is room. They lie there for a while after it is gone. */
  _shatter(fx) {
    const u = this.u, v = this.vel, at = this.at('chest', u.heart.value), l = Math.hypot(v.x, v.z), far = l * 1.6 + 1, s = this.c.scale; this.broken = true; u.broke.value = 1e-3; u.carry.value.copy(v);
    u.stop.value = l > 0.1 ? Math.max(0, far * this.world.solids.sight(at, this._v[1].set(at.x + v.x / l * far, at.y, at.z + v.z / l * far)) - 0.3) : 0; fx.kick = Math.max(fx.kick, 0.3 * s);
    for (let i = 0; i < 46 * s * fx.rich; i++) { const a = Math.random() * 6.283, q = (1.5 + Math.random() * 4) * s, [hot, cool] = i % 3 ? [this.K.hot, this.K.cool] : GLINT; fx.sparks.add(at.x + rand(0.4) * s, at.y + rand(0.4) * s, at.z + rand(0.4) * s, Math.cos(a) * q + v.x, rand(3) + 2 + v.y * 0.5, Math.sin(a) * q + v.z, 0.4 + Math.random() * 0.7, 0.05, hot, cool, { drag: 1.2, rise: -8 }); }
  }

  _cull(camera, dist) { super._cull(camera, dist); if (this.broken) for (const m of this.meshes) { m.visible = true; m.castShadow = false; } }      // the pieces are spread wide, and their shadow would still be the whole spider's

  /** Once unfolded it shows off for the cutscene: rears up with fire in its jaws. */
  _launch() { if (this.staged) this._go('taunt', 'Taunt'); else this._stalk(0.4 + Math.random() * 0.6); }

  update(dt, hero, fx, solids, camera) {
    const was = this.state; super.update(dt, hero, fx, solids, camera); if (this.broken) { this.u.broke.value = Math.max(1e-3, this.st); this.glow.emissiveIntensity = 0.3 + 0.7 * Math.exp(-1.5 * this.st); if (this.st > 6.5) { this.broken = false; this.root.visible = false; } } if (this.state === 'hit' && was !== 'hit') this.stabbing = 0;
    const warn = this.state === 'aim' || (this.state === 'drop' && !this.done), p = this.position, y = this._v[4]; this.ring.visible = warn; if (warn) { this.ring.position.x = p.x; this.ring.position.z = p.z; this.ring.scale.setScalar(this.c.crush.radius); this.ring.material.uniforms.k.value = this.state === 'drop' ? 1 : clamp(this.lock / this.c.web.warn, 0, 1); }
    this.thread.visible = this.state === 'climb' || this.state === 'aim'; if (this.thread.visible) { this.at('stem', y); this.thread.position.copy(y); this.thread.scale.y = Math.max(0.1, solids.ceiling(p.x, p.z) - y.y); }
    if (this.snap > 0) { this.snap = Math.max(0, this.snap - dt * 0.5); this.chain.scale.y = 1 - 0.28 * smoothstep(1 - this.snap, 0, 0.06) + 0.10 * Math.sin(this.snap * 60) * this.snap ** 3; this.chain.rotation.set(0.22 * Math.sin(this.t * 4) * this.snap, 0, 0.28 * Math.sin(this.t * 4.6) * this.snap); }
    if (this.staged && this.state === 'taunt') fx.charge('fire', this.at('mouth_socket', y).clone(), smoothstep(this.st, 0, 0.8), 0.10 + 0.05 * this.c.scale);
    this._shine();
  }

  /** Its candles, and the light they throw on the hall. */
  _shine() {
    if (this.state === 'gone') this.lit = 0; this.flames.visible = this.lit > 0.02; if (!this.flames.visible) { this.lamp.w = 0; return; }
    const a = this.flames.geometry.attributes.position, v = this._v[4], s = this.c.scale; this.px.value = this.world.gallery.px.value * this.lit * (1 + 0.5 * this.flare); this.legs.forEach((l, i) => { v.set(0, 0.47, 0).applyMatrix4(l.cup.matrixWorld); a.setXYZ(i, v.x, v.y, v.z); }); a.needsUpdate = true;
    const c = this.at('chest', v); this.lamp.set(c.x, c.y + 0.5 * s, c.z, this.lit * (this.c.web ? 1.45 : 1) * (0.93 + 0.05 * Math.sin(this.t * 7.3) + 0.04 * Math.sin(this.t * 13.1)) * (1 - 0.55 * this.open) * (1 + 0.35 * this.flare));
  }

  _move(dt, o) {
    if (this.state === 'statue' || (this.state === 'wake' && !this.fallen)) {      // a pendulum under its hook
      const a = 0.022 * this.rocking * Math.sin(this.t * 1.3), b = 0.018 * this.rocking * Math.sin(this.t * 1.13 + 2), sh = 0.02 * this.rattle * Math.sin(this.t * 60), [x, z] = this.c.home, L = this.long; this.rattle = Math.max(0, this.rattle - 2 * dt);
      this.position.set(x + L * (a + sh * 0.1), this.up - DROP * this.c.scale, z + L * b); this.heading = this.homeYaw; this.root.rotation.set(b, this.heading, -a - sh, 'YXZ'); this.chain.rotation.set(-b, 0, a); this.lastYaw = this.heading; return;      // it faces the other way, hence the signs
    }
    super._move(dt, o);
  }

  _rest(i, out, ahead = 0) { const f = LEGS[i].foot, s = this.c.scale, sin = Math.sin(this.heading), cos = Math.cos(this.heading), p = this.position, v = this.speed * ahead; return out.set(p.x + (f.x * cos + f.z * sin) * s + sin * v, 0, p.z + (-f.x * sin + f.z * cos) * s + cos * v); }
  _plant() { this.feet.forEach((f, i) => { this._rest(i, f.p); f.t = 1; }); }

  /** Feet stay where they are put until the body has moved too far, then step over in two sets of four. */
  _step(dt) {
    const s = this.c.scale, air = this.aloftNow, busy = [0, 0]; this.feet.forEach((f, i) => { if (f.t < 1) busy[i % 2]++; }); let stepped = false;
    this.feet.forEach((f, i) => {
      const to = this._rest(i, this._v[2], 0.13); if (air) { to.lerp(this.position, 0.25); to.y = this.position.y - 0.05 * s; f.p.lerp(to, 1 - Math.exp(-16 * dt)); f.t = 1; return; }
      if (f.t < 1) { f.to.lerp(to, 0.3); f.t = Math.min(1, f.t + dt / 0.115); f.p.lerpVectors(f.from, f.to, f.t); f.p.y = Math.sin(f.t * Math.PI) * 0.32 * s; return; }
      const d = f.p.distanceTo(to); if (d > 1.6 * s) { f.p.copy(to); return; } if (d > 0.34 * s && (!busy[1 - i % 2] || d > 0.85 * s)) { f.from.copy(f.p); f.to.copy(to); f.t = 0; busy[i % 2]++; stepped = true; }
    });
    this.since = (this.since ?? 0) + dt; if (stepped && this.since > 0.1) { this.since = 0; this.clock.Walk += 0.5; }
  }

  _pose(dt) {
    if (!this.ready || this.state === 'gone') return; const B = this.bones, open = this.state === 'dead' ? 1 : this.state === 'statue' ? 0 : ['wake', 'climb', 'aim', 'drop', 'fall', 'land', 'dead'].includes(this.state) ? this.open : (this.open = 1), up = this.stabbing, rear = Math.min(1, up) - Math.max(0, up - 1) * 1.3;
    this.flare = Math.max(0, this.flare - 1.6 * dt); this.twitch = Math.max(0, this.twitch - 2.2 * dt); if (open > 0) this._step(dt);
    const bob = 0.035 * Math.sin(this.t * 2.3) * open + 0.03 * Math.min(1, this.speed / 3) * Math.sin(this.t * 24), high = TALL + bob - 0.30 * this.crouch + 0.22 * Math.max(0, rear) + (this.state === 'taunt' ? 0.25 * Math.sin(Math.min(1, this.st / this.dur.Taunt) * Math.PI) : 0);
    B.chest.position.set(0, lerp(lerp(DROP, high, open), 0.42, this.curl), 0.12 * up); B.chest.rotation.set((-0.42 * rear + 0.12 * this.crouch) * open, 0, this.curl * 0.35); const lift = this.state === 'taunt' ? 0.5 * Math.sin(this.t * 22) * Math.sin(Math.min(1, this.st / this.dur.Taunt) * Math.PI) : 0;
    this.peek = damp(this.peek ?? 0, this.twitch > 0 ? 1 : 0, this.twitch > 0 ? 9 : 2, dt); B.head.rotation.set(lerp(lerp(2.5, 1.0, this.peek), 0.05 + 0.3 * rear, open), 0, 0); B.head.scale.setScalar(lerp(0.7 + 0.45 * this.peek, 1.35, open)); B.tail0.rotation.set(lerp(0, 1.86 + 0.05 * Math.sin(this.t * 2.3), open), 0, 0); B.stem.rotation.set(lerp(0, -1.12, open), 0, 0); B.tail0.position.set(0, lerp(-0.12, 0.02, open), lerp(0, -0.20, open)); B.stem.position.set(0, lerp(0.2, 0.17, open), lerp(0, -0.08, open));
    this.root.updateMatrixWorld(true); if (this.awake && this.state !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); }
    const inv = this._m.copy(B.chest.matrixWorld).invert(), t = this._v[2];
    this.legs.forEach((l, i) => {
      const { a } = LEGS[i], hip = l.thigh.position; let yaw = a - Math.PI / 2, p1 = FOLD[0], p2 = FOLD[1];      // local x turned by yaw points out along the leg
      if (open > 0) {
        t.copy(this.feet[i].p); if ((i === 0 || i === 7) && (up > 0 || lift)) { const s = i ? -1 : 1, q = this._v[1], k = clamp(up, 0, 1), j = clamp(up - 1, 0, 1), c = this.c.scale, x = s * lerp(0.62, 0.30, j), y = lerp(1.75, 0.15, j) + lift * s, z = lerp(1.15, 2.05, j), sin = Math.sin(this.heading), cos = Math.cos(this.heading), P = this.position; q.set(P.x + (x * cos + z * sin) * c, P.y + y * c, P.z + (-x * sin + z * cos) * c); t.lerp(q, lift ? Math.sin(Math.min(1, this.st / this.dur.Taunt) * Math.PI) : k); }
        t.applyMatrix4(inv).sub(hip); const r = Math.max(0.05, Math.hypot(t.x, t.z)), d = clamp(Math.hypot(r, t.y), 0.45, FEMUR + TIBIA - 0.02), e = Math.atan2(t.y, r), Y = Math.atan2(-t.z, t.x), A = Math.acos(clamp((FEMUR ** 2 + d * d - TIBIA ** 2) / (2 * FEMUR * d), -1, 1)), K = Math.acos(clamp((FEMUR ** 2 + TIBIA ** 2 - d * d) / (2 * FEMUR * TIBIA), -1, 1));
        yaw += wrap(Y - yaw) * open; p1 = lerp(p1, e + A, open); p2 = lerp(p2, K - Math.PI, open);
      }
      if (this.curl) { p1 = lerp(p1, CURL[0], this.curl); p2 = lerp(p2, CURL[1], this.curl); } if (this.twitch && open < 1) { const w = this.twitch * (1 - open) * Math.sin(this.t * 31 + i * 2.4) * (this.state === 'wake' || (i * 5 + Math.floor(this.t / 3)) % 8 < 3 ? 1 : 0); p1 += 0.10 * w; p2 += 0.28 * w; }
      l.thigh.rotation.set(0, yaw, p1); l.shin.rotation.z = p2; l.cup.rotation.z = -p1 * (1 - this.curl * 0.6);
    });
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); const life = this.lit * (1 + 0.12 * Math.sin(this.t * 9) + 0.8 * this.flare); this.glow.emissiveIntensity = this.state === 'dead' ? 1 : life; this.u.fire.value = life * open;
  }
}

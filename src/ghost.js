import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { YARD } from './yard.js';

/** The half-boss of the yard: a knight of stained glass who steps out of the rose window once the stone guardians are beaten. */
export const GHOST = {
  hp: 60, pace: 0.8, end: 0.9, scale: 1.3, size: 1.1, body: 0.95, hover: 0.55, range: 6.2, tone: 0.55, arms: 1.45,              // the distance he likes to keep
  speed: 5.9, turn: 5.5, poise: 7,                                        // poise: damage in quick succession that staggers him
  slash: { damage: 14, reach: 4.7, from: 3.8, close: 2.8, arc: 1.35, wind: 0.68 },
  lance: { damage: 19, reach: 4.5, aim: 0.9, lock: 0.62, speed: 25, time: 0.5 },
  volley: { damage: 8, count: 7, wind: 0.75, gap: 0.15, speed: 14 },
  rose: { damage: 17, radius: 3.2, chase: 0.55, fuse: 1.25 },
  wake: 25,                                                             // after a restart he waits before the doors, and sees the owl from this far
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rand = (a = 1) => (Math.random() * 2 - 1) * a;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const seeded = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const WINDOW = v3(0, 21, YARD.front - 0.3), PERCH = v3(0, 18.4, YARD.front - 5), FLOOR = v3(0, GHOST.hover, YARD.front - 12.5);
const BOUNDS = [-25, 25, -80, YARD.front - 2.2];
/** The glass knights of the cathedral: half his size, out of the aisle windows, without the halo and with fewer moves. */
export const SQUIRE = {
  ...GHOST, boss: false, hp: 13, end: 0.3, scale: 0.78, size: 0.7, body: 0.6, hover: 0.45, range: 4.6, tone: 0.7, arms: 1.15, speed: 5, poise: 4,
  slash: { damage: 9, reach: 2.7, from: 2.2, close: 1.6, arc: 1.25, wind: 0.6 }, lance: { damage: 12, reach: 2.4, aim: 0.95, lock: 0.65, speed: 19, time: 0.45 }, volley: { damage: 6, count: 3, wind: 0.7, gap: 0.2, speed: 12 }, rose: null,
};
// moments of his entrance, in seconds
const CUE = { shine: 0.7, gather: 1.7, whole: 3.9, fall: 4.8, down: 6.3, end: 7.4 };

const JEWEL = { blue: [[0.03, 0.12, 0.85], [0.05, 0.22, 1.0], [0.02, 0.07, 0.55], [0.08, 0.38, 0.95]], violet: [[0.28, 0.05, 0.85], [0.42, 0.10, 1.0], [0.16, 0.03, 0.55]], ruby: [[0.95, 0.03, 0.08], [0.70, 0.02, 0.10], [1.0, 0.12, 0.08]], amber: [[1.0, 0.50, 0.06], [1.0, 0.68, 0.18], [0.95, 0.34, 0.03]], teal: [[0.02, 0.60, 0.62], [0.04, 0.78, 0.62]], clear: [[0.80, 0.92, 1.0], [0.62, 0.80, 1.0]] };
let coat = {};                                                          // which colour stands in for which, while a knight is being cut
const jewel = (k) => { const a = JEWEL[coat[k] ?? k]; return a[Math.floor(seeded() * a.length)]; };
const NONE = v3(0, 0, 0), SPARK = [[[1.5, 0.20, 0.25], [0.4, 0.01, 0.06]], [[0.25, 0.60, 1.7], [0.02, 0.05, 0.5]], [[0.95, 0.32, 1.7], [0.2, 0.01, 0.5]], [[1.6, 0.85, 0.20], [0.5, 0.12, 0.01]]];

// ---------------------------------------------------------------- cutting the glass
/** Puts panes of coloured glass together. Every pane is a flat polygon raised a little in the middle, like a cut stone, with lead round its edge. */
class Glazier {
  constructor() { this.parts = []; }

  /** inside: a point behind the pane. lift: how far the middle stands out, as a share of the pane's size. sway: how loosely it hangs. */
  pane(pts, tint, { inside = v3(0, 0, 0), lift = 0.12, sway = 0, glow = 0 } = {}) {
    const mid = pts.reduce((a, p) => a.add(p), v3(0, 0, 0)).divideScalar(pts.length), n = v3(0, 0, 0), a = v3(0, 0, 0), b = v3(0, 0, 0);
    for (let i = 0; i < pts.length; i++) n.add(a.subVectors(pts[i], mid).cross(b.subVectors(pts[(i + 1) % pts.length], mid)));
    if (n.lengthSq() < 1e-12) return; n.normalize(); if (n.dot(a.subVectors(mid, inside)) < 0) n.negate();
    const size = Math.min(...pts.map((p) => p.distanceTo(mid))), top = mid.clone().addScaledVector(n, size * lift), seed = [seeded(), seeded(), seeded()], out = { position: [], normal: [], tint: [], edge: [], mid: [], seed: [], sway: [] }, hang = (y) => sway * Math.max(0, -y) ** 1.6;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], e = b.subVectors(q, p), l = e.length(); if (l < 1e-5) continue; e.divideScalar(l);
      const far = a.subVectors(mid, p).addScaledVector(e, -a.dot(e)).length(), m = v3(0, 0, 0).subVectors(p, top).cross(v3(0, 0, 0).subVectors(q, top)).normalize(); if (m.dot(n) < 0) m.negate();
      for (const [c, d] of [[top, far], [p, 0], [q, 0]]) { out.position.push(c.x, c.y, c.z); out.normal.push(m.x, m.y, m.z); out.tint.push(...tint, glow); out.edge.push(d); out.mid.push(mid.x, mid.y, mid.z); out.seed.push(...seed); out.sway.push(hang(c.y), hang(mid.y)); }
    }
    const g = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['normal', 3], ['tint', 4], ['edge', 1], ['mid', 3], ['seed', 3], ['sway', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], w)); this.parts.push(g);
  }

  /** A many-sided body from rings of [y, half-width, half-depth, z shift], n panes round. paint(ring, side) names the colour. */
  loft(rings, n, paint, { turn = 0.5, at = [0, 0, 0], caps = true, ...o } = {}) {
    const P = rings.map(([y, w, d, z = 0]) => Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * 6.2832; return v3(Math.sin(a) * w + at[0], y + at[1], Math.cos(a) * d + z + at[2]); }));
    const core = (j) => v3(at[0], (rings[j][0] + rings[Math.min(j + 1, rings.length - 1)][0]) / 2 + at[1], (rings[j][3] ?? 0) + at[2]);
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, q = [P[j][i], P[j][k], P[j + 1][k], P[j + 1][i]].filter((p, x, l) => p.distanceTo(l[(x + 1) % l.length]) > 1e-4); if (q.length > 2) this.pane(q, jewel(paint(j, i)), { inside: core(j), ...o }); }
    if (caps) for (const j of [0, P.length - 1]) if (rings[j][1] > 0.02) this.pane(P[j], jewel(paint(Math.min(j, P.length - 2), 0)), { inside: core(Math.min(j, P.length - 2)), ...o });
  }

  /** A flat sheet seen from both sides. */
  sheet(pts, tint, { thick = 0.03, ...o } = {}) {
    const a = v3(0, 0, 0).subVectors(pts[1], pts[0]), b = v3(0, 0, 0).subVectors(pts[2], pts[0]), n = a.cross(b).normalize().multiplyScalar(thick), mid = pts.reduce((s, p) => s.add(p), v3(0, 0, 0)).divideScalar(pts.length);
    for (const s of [1, -1]) this.pane(pts.map((p) => p.clone().addScaledVector(n, s)), tint, { inside: mid, lift: 0.10, ...o });
  }

  build() { return mergeGeometries(this.parts); }
}

/** A round window in small: rings of petals about an eye. Lies in the x-y plane. */
function roseSheet(g, r, z, { y = 0, inner = 0, petals = 12 } = {}) {
  const at = (a, q) => v3(Math.sin(a) * q, y + Math.cos(a) * q, z), step = 6.2832 / petals;
  if (!inner) g.sheet(Array.from({ length: 8 }, (_, i) => at(i / 8 * 6.2832, r * 0.22)), jewel('amber'), { glow: 0.5 });
  for (let i = 0; i < petals; i++) {
    const a = i * step, b = a + step, m = a + step / 2, r0 = inner || r * 0.24, r1 = lerp(r0, r, 0.52);
    g.sheet([at(a, r0), at(b, r0), at(b, r1), at(a, r1)], jewel(i % 2 ? 'violet' : 'ruby')); g.sheet([at(a, r1 * 1.02), at(b, r1 * 1.02), at(b, r * 0.88), at(m, r), at(a, r * 0.88)], jewel(i % 2 ? 'blue' : 'teal'));
    if (inner) g.sheet([at(b - step * 0.2, r * 0.92), at(b + step * 0.2, r * 0.92), at(b, r * 1.22)], jewel('amber'), { glow: 0.25 });
  }
}

const VERTEX = /* glsl */`
  attribute vec4 tint; attribute vec3 mid, seed; attribute vec2 sway; attribute float edge;
  uniform float time, gather, broke, loose, scale; uniform vec3 source, heart, drift, along, carry; uniform float stop; uniform vec2 span;
  varying vec4 c; varying vec3 n, w, s; varying float e;
  vec3 spin(vec3 p, vec3 k, float a){ return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a)); }
  vec3 hang(vec3 p, float q){ return p+vec3(sin(time*1.7+p.y*2.4+seed.x*.6),0.,cos(time*1.3+p.y*2.1))*q*.16; }
  void main(){
    c=tint; s=seed; e=edge*scale; vec3 k=normalize(seed-.5+vec3(.01)), a=hang(mid,sway.y), b=hang(position,sway.x)-a;
    vec3 m=(modelMatrix*vec4(a,1.)).xyz-drift*sway.y*.09; mat3 R=mat3(modelMatrix); vec3 o=R*b; n=normalize(R*normal);
    m+=normalize(m-heart+k*.2)*loose*(.05+.22*seed.x); float turn=loose*(seed.y-.5)*2.;
    // in the window: every pane has its place in the rose, and they leave one after another
    float g=smoothstep(seed.y*.5,seed.y*.5+.5,gather), th=seed.x*6.2832+(1.-g)*2.5; float q=sqrt(seed.z); vec3 home=source+along*sin(th)*span.x*q+vec3(0.,cos(th)*span.y*q,0.); m=mix(m,home,g)+(along*cos(th*2.)+vec3(0.,sin(th*3.),0.)+cross(vec3(0.,1.,0.),along)*2.2)*g*(1.-g)*min(2.2,span.x); turn+=g*(6.+9.*seed.z); o*=1.+g*1.3;
    // broken: thrown out, and down onto the flagstones, on the way he was going until they have slid to rest or met a wall
    if(broke>0.){ vec3 v=normalize(m-heart+k*.4)*(1.2+3.4*seed.x)+vec3(k.x*1.5,1.+3.*seed.y+carry.y,k.z*1.5); float y0=m.y-.03, land=(v.y+sqrt(v.y*v.y+22.*max(0.,y0)))/11., t=min(broke,land); m+=v*t; m.y-=5.5*t*t; float go=(t+(1.-exp(-4.*(broke-t)))/4.)*(.75+.45*seed.z), far=length(carry.xz)*go; if(far>0.) m.xz+=carry.xz*go*min(1.,stop*(.7+.3*seed.x)/far); turn+=t*(5.+8.*seed.z); o*=1.-smoothstep(4.2+seed.x,5.4+seed.x,broke); }
    o=spin(o,k,turn); n=spin(n,k,turn); w=m+o; if(broke>0.) w.y=max(w.y,.03); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
  }`;
const FRAGMENT = /* glsl */`
  varying vec4 c; varying vec3 n, w, s; varying float e; uniform vec3 heart; uniform float time, flash, hurt, flare, shine, broke, tone;
  float h(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); } float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){
    vec3 V=normalize(cameraPosition-w), N=normalize(n); if(dot(N,V)<0.) N=-N; float nv=dot(N,V), rim=pow(1.-nv,2.4);
    float old=.72+.5*n2(vec2(w.x+w.z,w.y)*9.+s.xy*40.)*(.6+.8*s.z);                                            // uneven old glass
    vec3 q=heart-w; float lit=1.5/(1.+.55*dot(q,q));                                                               // the light he carries inside
    vec3 col=c.rgb*old*(.26+lit*(.45+.55*nv)+.22*max(0.,N.y)+flash*1.2)*tone+c.rgb*old*shine;
    vec3 prism=.5+.5*cos(6.2832*(nv*1.7+s.x*.4+w.y*.12+vec3(0.,.33,.67))); col+=prism*rim*.55*(.35+.65*tone);                      // white light split at the edges
    vec3 R=reflect(-V,N); float glint=pow(max(0.,dot(R,normalize(vec3(-.45,.62,-.64)))),70.)*2.2+pow(max(0.,dot(R,normalize(vec3(.5,.55,.65)))),40.)*.7; col+=(prism*.5+.6)*glint*vec3(.8,.92,1.1)*(.3+.7*tone);
    col+=c.rgb*c.a*(1.1+.35*sin(time*3.))*mix(tone,1.,smoothstep(1.,2.5,c.a)); col+=(c.rgb*1.4+.12)*flare; col+=hurt*(c.rgb+.35)*1.1;
    float px=fwidth(e), lead=1.-smoothstep(.019-px*.5,.019+px,e); lead*=clamp(.05/max(px,1e-4),0.,1.); col=mix(col,vec3(.012,.012,.020)+rim*vec3(.10,.13,.20)+glint*.12,lead);
    float a=mix(mix(.66,.94,rim),1.,lead); gl_FragColor=vec4(col,a);
  }`;

// ---------------------------------------------------------------- poses: turns of each joint in radians, [x, y, z]
// a hanging arm lifts forward with x below zero; shoulder + elbow + wrist x adds up to the blade's slope, 0 being level
const P = (torso, head, shR, elR, wrR, shL, elL) => ({ torso, head, shR, elR, wrR, shL, elL });
const POSE = {
  idle: P([0.04, 0.12, 0], [0.02, -0.1, 0], [-0.05, 0, -0.30], [-0.75, 0, 0], [1.25, 0.1, 0], [-0.45, 0, 0.25], [-1.0, 0.3, 0]),
  still: P([0, 0, 0], [0.12, 0, 0], [-0.75, 0.35, -0.12], [-0.95, 0, 0], [3.25, 0, 0], [-0.55, -0.2, 0.18], [-1.15, 0.3, 0]),      // sword point down before him, like a figure on a tomb
  salute: P([-0.12, 0, 0], [-0.22, 0, 0], [-2.55, 0, -0.18], [-0.15, 0, 0], [1.15, 0, 0], [-0.7, 0, 0.7], [-0.6, 0, 0]),
  windR: P([0.02, -0.85, 0], [0, 0.7, 0], [-1.35, -0.7, -0.75], [-0.75, 0, 0], [1.75, 0, 0], [-0.9, 0, 0.35], [-1.1, 0, 0]),
  cutR: P([0.16, 1.0, 0], [0, -0.7, 0], [-1.35, 0.9, 0.30], [-0.10, 0, 0], [1.45, 0, 0], [0.4, 0, 0.7], [-0.6, 0, 0]),
  windL: P([0.02, 0.9, 0], [0, -0.7, 0], [-1.35, 1.0, 0.45], [-1.2, 0, 0], [2.2, 0, 0], [0.3, 0, 0.5], [-0.6, 0, 0]),
  cutL: P([0.16, -0.9, 0], [0, 0.7, 0], [-1.35, -1.0, -0.6], [-0.05, 0, 0], [1.4, 0, 0], [-0.8, 0, 0.3], [-1.0, 0, 0]),
  aim: P([0.18, -0.65, 0], [-0.1, 0.55, 0], [0.75, 0.6, -0.25], [-1.75, 0, 0], [0.85, 0, 0], [-1.35, 0.5, 0.1], [-0.25, 0, 0]),
  thrust: P([0.42, 0.5, 0], [-0.3, -0.4, 0], [-1.65, -0.45, 0], [-0.05, 0, 0], [1.30, 0, 0], [0.7, 0, 0.55], [-0.3, 0, 0]),
  hit: P([-0.42, 0.3, 0.1], [-0.4, 0, 0.15], [-0.4, 0, -0.9], [-0.5, 0, 0], [0.6, 0, 0], [-0.3, 0, 0.9], [-0.5, 0, 0]),
};

export class Ghost {
  constructor(world, c = GHOST, o = {}) {
    this.c = c; this.world = world; this.rose = o.rose ?? world.rose; this.bounds = o.bounds ?? BOUNDS; this.fire = o.fire ?? null; this.group = new THREE.Group(); this.root = new THREE.Group(); this.root.scale.setScalar(this.c.scale); this.group.add(this.root); this.vel = v3(0, 0, 0); this.t = 0;
    this.u = { time: { value: 0 }, flash: world.uniforms.flash, gather: { value: 1 }, broke: { value: 0 }, loose: { value: 0 }, hurt: { value: 0 }, shine: { value: 0 }, scale: { value: this.c.scale }, source: { value: o.window ?? WINDOW }, along: { value: o.along ?? v3(1, 0, 0) }, span: { value: o.span ?? new THREE.Vector2(6, 6) }, tone: { value: c.tone }, heart: { value: v3(0, 0, 0) }, drift: { value: v3(0, 0, 0) }, carry: { value: v3(0, 0, 0) }, stop: { value: 0 } };
    this.target = { foe: true, boss: c.boss !== false, glass: true, pos: v3(0, 3, FLOOR.z), size: c.size, hp: this.c.hp, dead: 1e9, awake: false, onHurt: (d, kind) => this.hurt(d, kind), onStun: (s) => this.stun(s) };
    this._v = Array.from({ length: 5 }, () => v3(0, 0, 0)); this.shots = []; this.blooms = [];
    coat = o.coat ?? {}; this._body(); coat = {}; this._light(); this.reset();
  }

  _glass(own = {}) { return new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...this.u, flare: { value: 0 }, ...own }, vertexShader: VERTEX, fragmentShader: FRAGMENT }); }

  _body() {
    const mat = this._glass(); this.steel = this._glass(); this.joint = {}; this.meshes = [];
    const joint = (name, parent, x, y, z, draw, m = mat) => { const j = this.joint[name] = new THREE.Group(); j.position.set(x, y, z); parent.add(j); if (draw) { const g = new Glazier(); draw(g); const q = new THREE.Mesh(g.build(), m); q.frustumCulled = false; j.add(q); this.meshes.push(q); } return j; };
    // measured from the ground: waist 1.45, shoulders 2.15, crown 3
    const hips = joint('hips', this.root, 0, 1.45, 0, (g) => {
      g.loft([[0.06, 0.25, 0.19], [-0.12, 0.29, 0.23], [-0.40, 0.40, 0.33]], 8, (j, i) => (j ? (i % 2 ? 'blue' : 'violet') : 'amber'), { caps: false, sway: 0.5 });
      // the skirt of his coat falls away in long loose splinters where legs would be
      for (const [n, r, y0, y1, k, off] of [[8, 0.40, -0.40, -1.32, ['blue', 'violet'], 0.5], [7, 0.24, -0.42, -1.62, ['violet', 'ruby'], 0], [5, 0.10, -0.50, -1.85, ['teal', 'blue'], 0.3]]) for (let i = 0; i < n; i++) {
        const a = (i + off) / n * 6.2832, b = 0.5 / n * 6.2832, long = y1 + 0.28 * seeded(), at = (q, R, y) => v3(Math.sin(q) * R, y, Math.cos(q) * R * 0.85), my = lerp(y0, long, 0.42), o = { inside: v3(0, my, 0), sway: 0.9, lift: 0.16 }, col = jewel(k[i % 2]);
        g.pane([at(a - b * 0.96, r, y0), at(a + b * 0.96, r, y0), at(a + b * 0.9, r * 1.25, my), at(a, r * 1.32, my - 0.08), at(a - b * 0.9, r * 1.25, my)], col, o); g.pane([at(a - b * 0.88, r * 1.24, my - 0.02), at(a, r * 1.31, my - 0.10), at(a + b * 0.88, r * 1.24, my - 0.02), at(a, r * 0.95, long)], jewel(k[(i + 1) % 2]), o);
      }
      for (const s of [-1, 0, 1]) g.pane([v3(s * 0.24 - 0.10, 0, 0.27 - 0.05 * Math.abs(s)), v3(s * 0.24 + 0.10, 0, 0.27 - 0.05 * Math.abs(s)), v3(s * 0.27 + 0.09, -0.34, 0.40 - 0.06 * Math.abs(s)), v3(s * 0.27, -0.50, 0.42 - 0.06 * Math.abs(s)), v3(s * 0.27 - 0.09, -0.34, 0.40 - 0.06 * Math.abs(s))], jewel(s ? 'amber' : 'ruby'), { inside: v3(0, -0.2, 0), sway: 0.4 });      // tassets
    });
    const torso = joint('torso', hips, 0, 0.06, 0, (g) => {
      g.loft([[0, 0.24, 0.18], [0.20, 0.30, 0.23, 0.01], [0.46, 0.44, 0.31, 0.03], [0.66, 0.42, 0.27, 0.01], [0.78, 0.20, 0.17]], 10, (j, i) => (j === 0 ? 'violet' : j === 3 ? 'amber' : (i + j) % 3 === 0 ? 'teal' : i % 2 ? 'blue' : 'violet'));
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, b = a + 1.0472, y = 0.46, z = 0.365, at = (q, r) => v3(Math.sin(q) * r, y + Math.cos(q) * r, z - r * 0.25); g.pane([v3(0, y, z + 0.05), at(a, 0.11), at(a + 0.5236, 0.16), at(b, 0.11)], jewel(i % 2 ? 'ruby' : 'amber'), { inside: v3(0, y, 0), glow: 0.9 }); }      // a small rose over the heart
    });
    if (this.c.boss !== false) this.halo = joint('halo', torso, 0, 1.12, -0.20, (g) => roseSheet(g, 0.62, 0, { inner: 0.40, petals: 14 }));      // his halo is a rose window, always turning
    joint('head', torso, 0, 0.82, 0.01, (g) => {
      g.loft([[0.02, 0.15, 0.17, 0.02], [0.14, 0.19, 0.22, 0.02], [0.25, 0.195, 0.23, 0.02]], 8, (j, i) => (i % 2 ? 'blue' : 'violet'), { turn: 0, caps: false });
      g.loft([[0.31, 0.195, 0.23, 0.02], [0.42, 0.18, 0.20, 0.01], [0.53, 0.09, 0.10], [0.60, 0, 0]], 8, (j, i) => (j === 0 ? 'amber' : i % 2 ? 'blue' : 'violet'), { turn: 0, caps: false });
      for (const s of [-1, 1]) g.pane([v3(s * 0.012, 0.255, 0.262), v3(s * 0.135, 0.262, 0.19), v3(s * 0.135, 0.302, 0.19), v3(s * 0.012, 0.300, 0.262)], [1.0, 0.75, 0.35], { inside: v3(0, 0.28, 0), glow: 3.2, lift: 0.02 });      // the light behind his visor
      g.loft([[0.252, 0.17, 0.20, 0.02], [0.312, 0.17, 0.20, 0.02]], 8, () => 'violet', { turn: 0, caps: false });
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.62, r = 0.20, h = i === 3 ? 0.36 : 0.24 - Math.abs(i - 3) * 0.015, at = (q, R, y) => v3(Math.sin(q) * R, y, Math.cos(q) * R * 1.12 + 0.02); g.sheet([at(a - 0.2, r, 0.38), at(a, r * 1.05, 0.34), at(a + 0.2, r, 0.38), at(a, r * 1.22, 0.38 + h)], jewel(i % 2 ? 'ruby' : 'amber'), { thick: 0.018, glow: 0.2 }); }      // crown of points
    });
    for (const [L, s] of [['R', -1], ['L', 1]]) {
      const sh = joint(`sh${L}`, torso, s * 0.50, 0.66, 0, (g) => {
        g.loft([[-0.16, 0.24, 0.23], [0.02, 0.23, 0.22], [0.15, 0.13, 0.13], [0.22, 0, 0]], 7, (j, i) => (j === 0 ? 'amber' : i % 2 ? 'ruby' : 'violet'), { at: [s * 0.05, 0, 0], caps: false });
        g.sheet([v3(s * 0.12, 0.08, -0.09), v3(s * 0.12, 0.08, 0.09), v3(s * 0.40, 0.34, 0)], jewel('amber'), { glow: 0.15 }); g.loft([[-0.12, 0.11, 0.11], [-0.40, 0.085, 0.085]], 6, (j, i) => (i % 2 ? 'blue' : 'teal'));
      });
      const el = joint(`el${L}`, sh, 0, -0.45, 0, (g) => { g.loft([[0.06, 0.06, 0.07], [-0.02, 0.115, 0.12], [-0.30, 0.085, 0.085], [-0.38, 0.125, 0.125]], 6, (j, i) => (j === 0 ? 'amber' : i % 2 ? 'violet' : 'blue')); });
      const hand = joint(`wr${L}`, el, 0, -0.46, 0, (g) => { g.loft([[0.06, 0.05, 0.05], [0, 0.085, 0.085], [-0.10, 0.05, 0.06]], 6, () => 'amber'); });
      if (L === 'R') joint('sword', hand, 0, -0.03, 0, (g) => {
        // along +z: a long six-sided blade with a coloured core
        const edge = (z, w) => [v3(-w, 0, z), v3(0, w * 0.32, z), v3(w, 0, z), v3(0, -w * 0.32, z)], cuts = [[0.16, 0.085], [0.46, 0.105], [0.80, 0.10], [1.14, 0.092], [1.48, 0.082], [1.78, 0.07]], k = ['ruby', 'violet', 'blue', 'teal', 'clear'];
        cuts.slice(1).forEach(([z1, w1], j) => { const [z0, w0] = cuts[j], a = edge(z0, w0), b = edge(z1, w1); for (let i = 0; i < 4; i++) g.pane([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], jewel(k[j]), { inside: v3(0, 0, (z0 + z1) / 2), glow: 0.35, lift: 0.05 }); });
        const last = edge(1.78, 0.07); for (let i = 0; i < 4; i++) g.pane([last[i], last[(i + 1) % 4], v3(0, 0, 2.12)], jewel('clear'), { inside: v3(0, 0, 1.8), glow: 0.5, lift: 0.04 });
        for (const q of [-1, 1]) g.sheet([v3(0, 0, 0.09), v3(q * 0.13, 0, 0.06), v3(q * 0.34, 0, 0.17), v3(q * 0.15, 0, 0.17), v3(0, 0, 0.18)], jewel('amber'), { thick: 0.03, glow: 0.2 });
        for (let i = 0; i < 4; i++) { const p = edge(-0.05, 0.03), q = edge(0.12, 0.03); g.pane([p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i]], jewel('violet'), { inside: v3(0, 0, 0.04) }); g.pane([p[i], p[(i + 1) % 4], v3(0, 0, -0.16)], jewel('ruby'), { inside: v3(0, 0, -0.08), glow: 0.5 }); }
      }, this.steel);
      else joint('shield', hand, 0.10, 0.12, 0.06, (g) => {
        // a kite shield, quartered, faces out to his left and front
        const top = 0.42, w = 0.36, m = 0.05, o = [v3(-w, top, 0), v3(0, top + 0.08, m), v3(w, top, 0), v3(w * 0.96, 0.05, 0), v3(w * 0.55, -0.42, 0), v3(0, -0.78, m), v3(-w * 0.55, -0.42, 0), v3(-w * 0.96, 0.05, 0)], c = v3(0, 0.08, 0.10);
        const inner = o.map((p) => p.clone().lerp(c, 0.26)), core = o.map((p) => p.clone().lerp(c, 0.70)); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; g.sheet([o[i], o[j], inner[j], inner[i]], jewel('amber'), { thick: 0.016 }); g.sheet([inner[i], inner[j], core[j], core[i]], jewel(Math.floor(i / 2) % 2 ? 'ruby' : 'blue'), { thick: 0.016 }); } g.sheet(core, jewel('clear'), { thick: 0.02, glow: 0.5 });
      });
    }
    this.joint.shield.rotation.set(0.95, 0.75, 0); this.joint.shield.scale.setScalar(this.c.arms * 1.03); this.joint.shield.position.x += 0.12 * this.c.arms; this.joint.sword.scale.setScalar(this.c.arms);
    // splinters that never quite joined, circling his waist
    this.moons = joint('moons', this.root, 0, 1.25, 0, (g) => { for (let i = 0; i < 11; i++) { const a = i / 11 * 6.2832, r = 0.62 + 0.24 * seeded(), y = rand(0.02) + (seeded() - 0.5) * 0.7, s = 0.05 + 0.07 * seeded(), at = (dx, dy) => v3(Math.sin(a + dx / r) * r, y + dy, Math.cos(a + dx / r) * r); g.sheet([at(-s * 0.6, 0), at(0, s * 1.7), at(s * 0.6, 0), at(0, -s * 2.2)], jewel(['blue', 'ruby', 'violet', 'amber', 'teal'][i % 5]), { thick: 0.014, glow: 0.25 }); } });
    // the splinters he throws
    const g = new Glazier(); for (let i = 0; i < 4; i++) { const at = (q, r, z) => v3(Math.sin(q) * r, Math.cos(q) * r * 0.5, z), a = i / 4 * 6.2832, b = a + 1.5708; g.pane([at(a, 0.13, 0), at(b, 0.13, 0), v3(0, 0, 0.55)], jewel(['ruby', 'amber', 'violet', 'blue'][i]), { inside: v3(0, 0, 0.1), glow: 0.9 }); g.pane([at(a, 0.13, 0), at(b, 0.13, 0), v3(0, 0, -0.26)], jewel(['blue', 'violet', 'amber', 'ruby'][i]), { inside: v3(0, 0, 0), glow: 0.9 }); }
    const shard = g.build(), whole = this._glass({ gather: { value: 0 }, broke: { value: 0 }, loose: { value: 0 }, scale: { value: 0.8 }, hurt: { value: 0 }, drift: { value: v3(0, 0, 0) } }); whole.uniforms.flare.value = 0.7;
    this.darts = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(shard, whole); m.visible = false; m.frustumCulled = false; this.group.add(m); return m; });
  }

  /** Coloured light without real lamps: the pool under him, the roses he calls down, the line of his charge and the sweep of his blade. */
  _light() {
    const panes = this.world.panes, add = (geo, uniforms, vertexShader, fragmentShader) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: this.u.time, panes, k: { value: 0 }, ...uniforms }, vertexShader: `varying vec2 u; varying vec3 q; ${vertexShader}`, fragmentShader: `varying vec2 u; varying vec3 q; uniform sampler2D panes; uniform float time, k; ${fragmentShader}` })); m.visible = false; m.frustumCulled = false; m.renderOrder = 3; this.group.add(m); return m; };
    const PLAIN = 'void main(){ u=uv; q=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', DISC = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const ROSE = 'vec3 rose(vec2 p, float l){ return textureLod(panes,vec2(.5+(p.x*.485+.5)*.5,.25+(p.y*.485+.5)*.75),l).rgb; }';
    this.pool = add(DISC, {}, PLAIN, `${ROSE} void main(){ vec2 p=q.xz; float r=length(p); if(r>1.) discard; float a=time*.12; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; gl_FragColor=vec4(rose(p,2.5)*smoothstep(1.,.25,r)*k,1.); }`);
    // fills from the middle as the fuse burns; the bright rim is where it will reach
    const disc = `${ROSE} uniform float hot; void main(){ vec2 p=q.xz; float r=length(p); if(r>1.) discard; float a=time*.5; p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; vec3 c=rose(p,1.)*(.30+1.3*smoothstep(k+.06,k-.06,r)); c+=vec3(.9,.45,1.3)*smoothstep(.93,.965,r)*smoothstep(1.,.985,r)*(.7+.3*sin(time*18.)); gl_FragColor=vec4(c*smoothstep(0.,.15,k)*(1.+hot*4.)*(k>1.?max(0.,2.-k):1.),1.); }`;
    const shaft = 'void main(){ float a=atan(q.x,q.z), y=u.y; vec3 c=textureLod(panes,vec2(.5+(sin(a*2.+time*.8)*.33*.5+.25),.25+(cos(a*2.+time*.8)*.33+.5)*.75),2.).rgb; float s=.55+.45*sin(a*13.+time*3.)*sin(a*7.-time*2.); gl_FragColor=vec4(c*s*k*pow(1.-y,1.3)*1.7,1.); }';
    this.roses = Array.from({ length: this.c.rose ? 3 : 0 }, () => ({ disc: add(DISC, { hot: { value: 0 } }, PLAIN, disc), shaft: add(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0), {}, PLAIN, shaft), busy: false }));
    this.line = add(new THREE.PlaneGeometry(2, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), {}, PLAIN, 'void main(){ float x=abs(q.x), z=q.z; vec3 c=.5+.5*cos(6.2832*(z*1.2-time*.9+vec3(0.,.33,.67))); float e=smoothstep(.80,.95,x)*smoothstep(1.,.97,x)+.35*smoothstep(1.,0.,x)*step(z,k); gl_FragColor=vec4(c*vec3(1.1,.7,1.5)*e*(1.-z*.75)*smoothstep(0.,.25,k)*1.3,1.); }');
    this.sweep = add(new THREE.RingGeometry(0.42, 1, 48, 4, 0, Math.PI).rotateX(-Math.PI / 2), { way: { value: 1 } }, PLAIN, 'uniform float way; void main(){ float r=length(q.xz), at=atan(-q.z,q.x*way)/3.1416, head=clamp(k*1.7,0.,1.2); float tail=smoothstep(head-.75,head,at)*step(at,head); vec3 c=.5+.5*cos(6.2832*(r*1.5+vec3(0.,.33,.67))); gl_FragColor=vec4((c*.9+.25)*tail*smoothstep(.42,.9,r)*smoothstep(1.,.97,r)*max(0.,1.-k)*1.8,1.); }');
    this.root.add(this.sweep); this.sweep.position.y = 1.75;
  }

  // ---------------------------------------------------------------- state
  get position() { return this.root.position; }
  get awake() { return !['glass', 'wait', 'dead', 'gone'].includes(this.state); }
  /** While this is true the game shows his entrance and the owl holds still. */
  get entering() { return this.state === 'rise'; }
  /** Beaten, and the glass has come to rest. */
  get beaten() { return this.state === 'gone' || (this.state === 'dead' && this.st > 2.4); }
  /** Whether it is his turn to attack; a group takes turns. */
  may() { return true; }
  get fierce() { return !!this.target.boss && this.target.hp < this.c.hp / 2; }

  _go(state) { this.state = state; this.st = 0; this.done = false; }

  /** Back into the window. */
  reset() {
    this._go('glass'); this.group.visible = false; this.rose.value = 1; this._heal(); this.u.gather.value = 1; this.target.dead = 1e9; this.position.copy(PERCH); this.pose = 'still'; this._snap();
  }

  _heal() {
    this.target.hp = this.c.hp; this.target.awake = false; this.hurtSum = this.guard = this.stunned = 0; this.vel.set(0, 0, 0); this.heading = Math.PI; this.lean = 0; this.think = 1; this.plan = 'lance'; this.cuts = 0; this.side = 1; this.root.visible = true;
    for (const k of ['broke', 'loose', 'hurt', 'shine']) this.u[k].value = 0; for (const s of this.shots) s.m.visible = false; this.shots.length = 0; this.blooms.length = 0; for (const r of this.roses) r.busy = r.disc.visible = r.shaft.visible = false; this.line.visible = this.sweep.visible = false; this.steel.uniforms.flare.value = 0; this.root.rotation.set(0, this.heading, 0);
  }

  /** The yard is won: he comes out of the window. */
  rise() { if (this.state !== 'glass') return; this._go('rise'); this.group.visible = true; }
  /** Cut his entrance short. */
  skip() { if (this.entering && this.st < CUE.down) { this.st = CUE.down; this.u.gather.value = 0; } }

  /** After the owl falls. Once he has left the window he waits before the doors, whole again. */
  retry() { if (this.state === 'glass' || this.beaten) return; this._heal(); this._go('wait'); this.target.dead = 0; this.u.gather.value = 0; this.position.set(0, this.c.hover + 1.7, YARD.front - 7); this.pose = 'still'; this._snap(); }

  /** Off the board without a fight. */
  clear() { this._go('gone'); this.group.visible = false; this.rose.value = 1; this.target.dead = 1e9; this.target.awake = false; }

  hurt(d, kind) {
    if (!d || this.target.dead > 0) return; const smoulder = kind === 'burn';      // which never staggers him
    this.u.hurt.value = Math.max(this.u.hurt.value, smoulder ? 0.3 : 1); if (this.state === 'wait') this._float(0.8); this.target.hp -= d; if (!smoulder) this.hurtSum += d;
    if (this.target.hp <= 0) { this.target.hp = 0; this.target.dead = 1e9; this._go('dead'); this.vel.clampLength(0, 14); for (const q of this.shots) { q.dead = true; q.m.visible = false; } for (const r of this.roses) if (!this.blooms.some((b) => b.r === r && b.t > this.c.rose.fuse)) r.busy = r.disc.visible = r.shaft.visible = false; this.blooms = this.blooms.filter((b) => b.t > this.c.rose.fuse); this.line.visible = this.sweep.visible = false; return; }
    if (!smoulder && this.hurtSum >= this.c.poise && this.guard <= 0 && this.state !== 'lance') this._stagger();
  }

  /** Breaks at once, however strong he still was, and even while he is only taking shape. */
  shatter() { if (['glass', 'statue', 'dead', 'gone'].includes(this.state)) return; this.target.dead = 0; this.hurt(1e6); }

  _stagger() { this.hurtSum = 0; this.guard = 3; this.line.visible = this.sweep.visible = false; for (const s of this.shots) if (s.wait > 0) { s.dead = true; s.m.visible = false; } this._go('hit'); }

  /** Whatever he was doing ends, and he hangs there reeling for that long. Returns whether it took. */
  stun(seconds) {
    if (!this.awake || this.entering || this.state === 'wake' || this.target.dead > 0) return false;
    this.stunned = seconds; this.vel.multiplyScalar(0.2); this.cuts = 0; this.cuts2 = false; this._stagger(); return true;
  }

  /** Where the camera should be during his entrance: how much it counts (0..1), where it stands and what it looks at. */
  shot(hero, out) {
    const t = this.st, a = smoothstep(t, CUE.gather, CUE.whole), b = smoothstep(t, CUE.fall - 0.2, CUE.down), side = hero.x > 1 ? -1 : 1;      // from the side the owl is not on
    out.w = smoothstep(t, 0.1, CUE.gather) * (1 - smoothstep(t, CUE.down + 0.1, CUE.end)); out.eye.set(side * 3.4, 3.2, -45.5).lerp(this._v[4].set(side * 2.2, 15.5, -35), a).lerp(this._v[4].set(side * 5.2, 2.6, -41.5), b);
    out.look.copy(WINDOW); out.look.lerp(this._v[4].copy(this.position).setY(this.position.y + 2.3), smoothstep(t, CUE.gather + 0.6, CUE.whole)); return out;
  }

  // ---------------------------------------------------------------- behaviour
  /** Call between fx.begin() and fx.update(). */
  update(dt, hero, fx, solids) {
    this.t += dt; this.st += dt; if (this.stunned > 0) { this.stunned -= dt; if (this.state === 'hit') this.st = Math.min(this.st, 0.45); } this.u.time.value = this.t; if (this.state === 'glass' || this.state === 'gone') return;
    this.hurtSum = Math.max(0, this.hurtSum - dt * 1.2); this.guard -= dt; const p = this.position, h = hero.position, dx = h.x - p.x, dz = h.z - p.z, flat = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, dz) - this.heading);
    this.target.awake = this.awake && !this.entering; this.goal = null; this.flare = 0; if (this.state === 'dead' && this.done) { this._act(dt, { hero, fx, h, p }); this._shots(dt, hero, fx, solids); this._bloom(dt, hero, fx); this.u.hurt.value = Math.max(0, this.u.hurt.value - dt * 5); this._under(); return; }      // in pieces, and those move by themselves
    const turn = this._act(dt, { hero, fx, h, p, dx, dz, flat, off, solids });
    if (turn) this.heading = wrap(this.heading + clamp(off, -1.2, 1.2) * (1 - Math.exp(-turn * dt)));
    this._move(dt, h, solids, hero); this._pose(dt); this._shots(dt, hero, fx, solids); this._bloom(dt, hero, fx);
    const u = this.u; u.hurt.value = Math.max(0, u.hurt.value - dt * 5); u.loose.value = damp(u.loose.value, this.state === 'hit' ? 0.9 * Math.max(0, 1 - this.st * 1.8) : u.hurt.value * 0.45, 18, dt); this.steel.uniforms.flare.value = damp(this.steel.uniforms.flare.value, this.flare, 10, dt);
    u.drift.value.lerp(this.vel, 1 - Math.exp(-4 * dt)); this.target.pos.set(p.x, p.y + 1.35 * this.c.scale, p.z); u.heart.value.set(p.x, p.y + 1.95 * this.c.scale, p.z);      // aimed at below the heart, so that fire on the ground reaches him
    if (this.awake && Math.random() < 0.5) this._spark(fx, 1, this._v[0].set(p.x + rand(0.6), p.y + Math.random() * 1.6, p.z + rand(0.6)), 0.5, 0.04, 0.8);
    this._under();
  }

  /** The coloured light on the ground below him. */
  _under() {
    const p = this.position, u = this.u, show = this.state === 'dead' ? Math.max(0, 1 - this.st / (this.c.end + 0.1)) : 1 - u.gather.value; this.pool.visible = show > 0.01 && p.y < 9; this.pool.position.set(p.x, 0.05, p.z); this.pool.scale.setScalar(2 * this.c.scale + 0.35 * p.y); this.pool.material.uniforms.k.value = show * 0.85 * (1 - p.y / 9) * (1 + this.flare * 0.5);
  }

  _float(wait) {
    this._go('float'); this.think = wait * this.c.pace * (this.fierce ? 0.65 : 1); this.side = Math.random() < 0.5 ? -1 : 1;
    const r = Math.random(), was = this.plan; this.plan = r < 0.34 ? 'slash' : r < 0.58 ? 'aim' : r < 0.80 || !this.c.rose ? 'volley' : 'rose'; if (this.plan === was) this.plan = was === 'slash' ? 'volley' : 'slash';
  }

  /** What he does this frame. Returns how fast to turn towards the owl. */
  _act(dt, { hero, fx, h, p, dx, dz, flat, off, solids }) {
    const s = this.state, t = this.st, G = this.c, nx = dx / (flat || 1), nz = dz / (flat || 1), v = this.vel, alive = !hero.down, level = h.y - p.y;
    if (s === 'rise') { this._enter(dt, fx); return 0; }
    if (s === 'wait') { this.pose = 'still'; if (alive && flat < G.wake && h.z > YARD.arch + 3) this._float(0.9); return 0; }
    if (s === 'float') {
      this.pose = 'idle'; this.think -= dt; const close = this.plan === 'slash' && this.think < 0.3, want = close ? G.slash.close : G.range, gap = flat - want, circ = close ? 0 : this.side * (1.5 + 0.7 * Math.sin(this.t * 0.7));
      const go = clamp(gap * 1.6, -3, close ? G.speed * (this.fierce ? 1.25 : 1) : 3.6); this.goal = this._v[0].set(nx * go - nz * circ, 0, nz * go + nx * circ);
      if (!alive) { this.goal.set(0, 0, 0); return 2; }
      if (this.think < 0 && Math.abs(off) < 0.5 && this.may()) {
        if (this.plan === 'slash') { if (flat < G.slash.from && Math.abs(level) < 2.4) { this.cuts = this.fierce ? 2 : Math.random() < 0.5 ? 1 : 0; this.way = 1; this._go('slash'); } else if (this.think < -2.6) this.plan = 'aim'; }
        else if (this.plan === 'rose' || flat > 2.6) this._go(this.plan);
        else this.plan = 'slash';
      }
      return G.turn;
    }
    if (s === 'slash') {
      const c = G.slash, wind = c.wind * (this.cuts2 ? 0.75 : 1) * (this.fierce ? 0.88 : 1), k = t - wind; this.pose = k < 0 ? (this.way > 0 ? 'windR' : 'windL') : this.way > 0 ? 'cutR' : 'cutL'; this.flare = k < 0.1 ? 0.8 : 0;
      this.goal = this._v[0].set(nx, 0, nz).multiplyScalar(k > -0.12 && k < 0.12 ? clamp((flat - G.slash.close * 0.75) * 6, 0, 8) : 0); const w = this.sweep; w.visible = k > 0 && k < 0.38; w.material.uniforms.k.value = k / 0.38; w.material.uniforms.way.value = this.way; w.scale.setScalar(c.reach / G.scale); w.rotation.set(0.10, Math.PI, 0.16 * this.way);
      if (!this.done && k >= 0.05) { this.done = true; this._strike(hero, fx, c.damage, () => flat < c.reach && Math.abs(off) < c.arc && level < 2.9 && level > -2); }
      if (k > 0.42 && this.cuts > 0 && flat < c.reach + 1.2) { this.cuts--; this.cuts2 = true; this.way *= -1; this._go('slash'); return 4; }
      if (k > 0.75) { this.cuts2 = false; this._float(1.0 + Math.random() * 0.5); } return k < -0.1 ? 6 : 0.4;
    }
    if (s === 'aim') {                                                  // the line on the ground shows where he will go
      const c = G.lance; this.pose = 'aim'; this.flare = 1.1 * Math.min(1, t / c.aim); this.goal = this._v[0].set(-nx, 0, -nz).multiplyScalar(t < 0.35 ? 1.6 : 0);
      this.line.visible = true; this.line.position.set(p.x, 0.07, p.z); this.line.rotation.y = this.heading; this.line.scale.set(0.73 * this.c.scale, 1, c.speed * c.time + 1.5); this.line.material.uniforms.k.value = Math.min(1, t / c.aim);
      if (t < c.lock) { this.rush = clamp((h.y - p.y + 0.2) / Math.max(flat, 3), -1, 1); }
      if (t >= c.aim) { const l = 1 / Math.hypot(1, this.rush); v.set(Math.sin(this.heading) * l, this.rush * l, Math.cos(this.heading) * l).multiplyScalar(c.speed); this.goal = null; this._go('lance'); fx.kick = Math.max(fx.kick, 0.4); } return t < c.lock ? 9 : 0;
    }
    if (s === 'lance') {
      const c = G.lance; this.pose = 'thrust'; const on = t < c.time; this.line.visible = t < 0.15; this.flare = on ? 1.2 : 0;
      if (on) { this._spark(fx, 5, this._v[1].copy(p).setY(p.y + 1 + Math.random() * 2), 1.2, 0.07); } else { this.goal = this._v[0].set(0, 0, 0); }
      if (on && !this.done) { const a = this._v[1].set(h.x - p.x, h.y - p.y - 0.4, h.z - p.z), along = clamp(a.dot(this._v[2].copy(v).normalize()), 0, c.reach); if (a.addScaledVector(this._v[2], -along).length() < 1.3) { this.done = true; this._strike(hero, fx, c.damage, () => true); } }
      if (t > c.time + (this.fierce ? 0.45 : 0.75)) this._float(0.8 + Math.random() * 0.5); return on ? 0 : 1.5;
    }
    if (s === 'volley') {
      const c = G.volley, n = c.count + (this.fierce ? 3 : 0); this.pose = 'salute'; this.flare = 0.9; this.goal = this._v[0].set(0, 0, 0);
      if (!this.done) { this.done = true; for (let i = 0; i < n; i++) { const m = this.darts.find((d) => !d.visible); if (!m) break; m.visible = true; const a = lerp(-1.35, 1.35, i / (n - 1)); this.shots.push({ m, p: v3(0, 0, 0), v: v3(0, 0, 0), a, wait: c.wind + c.gap * (i % 2 ? n - 1 - (i >> 1) : i >> 1), age: 0 }); } }
      if (t > c.wind + c.gap * n + 0.35) this._float(1.0 + Math.random() * 0.5); return 5;
    }
    if (s === 'rose') {
      this.pose = 'salute'; this.flare = 1; this.goal = this._v[0].set(0, 0, 0); const n = this.fierce ? 3 : 1, i = Math.floor((t - 0.25) / 0.6); if (t > 0.25 && i < n && i >= (this.done || 0)) { this.done = i + 1; const r = this.roses.find((q) => !q.busy); if (r) { r.busy = true; this.blooms.push({ r, p: v3(h.x, 0.06, h.z), t: 0 }); } }
      if (t > 0.6 * n + 0.8) this._float(1.0 + Math.random() * 0.5); return 3;
    }
    if (s === 'hit') { this.pose = 'hit'; this.goal = this._v[0].set(-nx, 0, -nz).multiplyScalar(t < 0.2 ? 5 : 0); if (t > 0.85) this._float(0.5); return 1; }
    if (s === 'dead') {
      const u = this.u, end = this.c.end; this.pose = 'hit';
      if (t < end) { u.shine.value = 1.3 * (t / end) ** 2; u.loose.value = Math.max(u.loose.value, 0.25 + 0.55 * t / end); if (Math.random() < 0.6) this._spark(fx, 4, this.target.pos, 3, 0.05); }
      else { if (!this.done) { this.done = true; this._break(fx, solids); } u.shine.value = damp(u.shine.value, 0.1, 2.5, dt); u.broke.value = t - end; }
      this.rose.value = lerp(0.07, 1, smoothstep(t, 1.0, 2.8)) + 1.6 * smoothstep(t, 1.0, 1.8) * (1 - smoothstep(t, 1.8, 3.6));      // his colours go home to the window
      if (u.broke.value > 6.5 && !this.shots.length && !this.blooms.length) { this._go('gone'); this.group.visible = false; this.rose.value = 1; }
    }
    return 0;
  }

  /** Bursts. The shards fly on the way he was going, as far as there is room. */
  _break(fx, solids) {
    const u = this.u, v = this.vel, at = u.heart.value, l = Math.hypot(v.x, v.z), far = l * 1.6 + 1, S = this.target.boss; u.loose.value = 0; u.carry.value.copy(v);
    u.stop.value = l > 0.1 ? Math.max(0, far * solids.sight(at, this._v[1].set(at.x + v.x / l * far, at.y, at.z + v.z / l * far)) - 0.3) : 0;
    fx.explode('glass', at, 2.45 * this.c.scale, S, 0); this._spark(fx, S ? 160 : 60, this.target.pos, 6, 0.07, -3, 0, v); fx.kick = Math.max(fx.kick, S ? 1.1 : 0.4);
  }

  _enter(dt, fx) {
    const t = this.st, u = this.u, p = this.position; this.vel.set(0, 0, 0); this.heading = Math.PI; u.gather.value = t < CUE.gather ? 1 : Math.min(u.gather.value, 1 - clamp((t - CUE.gather) / (CUE.whole - CUE.gather), 0, 1));
    const flash = smoothstep(t, CUE.whole - 0.25, CUE.whole) * (1 - smoothstep(t, CUE.whole, CUE.whole + 0.7)); u.shine.value = 1.1 * flash + 0.5 * u.gather.value; this.root.visible = t > CUE.gather - 0.05;
    this.rose.value = lerp(1, 1.8, smoothstep(t, CUE.shine, CUE.gather)) * (1 - smoothstep(t, CUE.gather, CUE.whole)) + 0.07 * smoothstep(t, CUE.gather, CUE.whole);      // the window drains as he takes shape
    if (t > CUE.gather && t < CUE.whole) this._spark(fx, 6, this._v[0].set(rand(5.5), WINDOW.y + rand(5.5), WINDOW.z - Math.random() * 3), 1.5, 0.08, 0, 1.2);
    if (!this.done && t >= CUE.whole) { this.done = true; fx.kick = Math.max(fx.kick, 0.8); this._spark(fx, 90, this._v[0].copy(p).setY(p.y + 2.4), 5, 0.07); }
    this.pose = t > CUE.whole - 0.3 && t < CUE.fall + 0.3 ? 'salute' : t < CUE.whole ? 'still' : 'idle'; this.flare = t > CUE.whole - 0.3 && t < CUE.fall ? 1.2 : 0;
    p.lerpVectors(PERCH, FLOOR, smoothstep(t, CUE.fall, CUE.down)); if (t < CUE.fall) p.y += 0.12 * Math.sin(t * 2);
    if (t >= CUE.end) { this.target.dead = 0; this._float(0.8); }
  }

  _move(dt, h, solids, hero) {
    const p = this.position, v = this.vel, s = this.state, x = p.x, z = p.z; if (s === 'rise') return;
    if (this.goal) { v.x = damp(v.x, this.goal.x, 5, dt); v.z = damp(v.z, this.goal.z, 5, dt); }
    if (s === 'dead') { v.multiplyScalar(Math.exp(-0.4 * dt)); v.y -= 4 * dt; }      // drifts on and sinks
    else if (s !== 'lance' || this.goal) {                                   // rises to meet an owl in the air, and passes over the steps of the violet fire
      const over = this.fire && Math.hypot(p.x - this.fire[0], p.z - this.fire[1]) < 5.4 ? 1 : 0, want = s === 'wait' ? this.c.hover + 1.7 : Math.max(this.c.hover + over, hero.down ? 0 : Math.min(17, h.y - 0.4)); v.y = damp(v.y, clamp((want + 0.12 * Math.sin(this.t * 1.7) - p.y) * 2, -5, 5), 4, dt);
    }
    p.addScaledVector(v, dt); p.y = Math.max(0.25, p.y);
    // graves and low walls do not stop a ghost; columns, trees and the cathedral do
    const feet = p.y; p.y = Math.max(p.y, 1.4); solids.resolve(p, { r: this.c.body * 0.85, h: 2 }); p.y = feet; const B = this.bounds; p.x = clamp(p.x, B[0], B[1]); p.z = clamp(p.z, B[2], B[3]);
    if (s === 'dead' && dt > 1e-4) { const a = (p.x - x) / dt, b = (p.z - z) / dt; if (a * a + b * b < v.x * v.x + v.z * v.z) { v.x = a; v.z = b; } if (p.y <= 0.25) v.y = Math.max(0, v.y); }      // a wall or the ground takes its share
    if (this.awake && !hero.down && Math.abs(h.y - p.y) < 2.6) { const a = h.x - p.x, b = h.z - p.z, l = Math.hypot(a, b); if (l < this.c.body && l > 0 && s !== 'lance') { h.x = p.x + a / l * this.c.body; h.z = p.z + b / l * this.c.body; solids.resolve(h); } }
  }

  _strike(hero, fx, damage, test, from = this.position, ail = null) {
    if (hero.down || !test() || !hero.hurt(damage, from)) return; if (ail) hero.afflict(ail, this.target.boss); this._spark(fx, 30, this._v[3].copy(hero.position).setY(hero.position.y + 1.1), 4, 0.05); fx.kick = Math.max(fx.kick, 0.7);
  }

  _spark(fx, n, at, speed, size, rise = -3, spread = 0, v = NONE) {
    for (let i = 0; i < n; i++) { const [hot, cool] = SPARK[Math.floor(Math.random() * SPARK.length)]; fx.sparks.add(at.x + rand(0.2 + spread), at.y + rand(0.2 + spread), at.z + rand(0.2), rand(speed) + v.x, rand(speed) + speed * 0.25 + v.y, rand(speed) + v.z, 0.4 + Math.random() * 0.7, size, hot, cool, { drag: 1.6, rise }); }
  }

  _shots(dt, hero, fx, solids) {
    const c = this.c.volley, a = this._v[0], b = this._v[1];
    for (const s of this.shots) {
      if (s.dead) continue; b.copy(hero.position); b.y += 1.1;
      if (s.wait > 0) {                                                 // a fan of splinters over his shoulders, each turning to the owl
        s.wait -= dt; s.age += dt; const r = 1.35 * this.c.scale, y = this.position.y + (2.5 + Math.cos(s.a)) * this.c.scale, x = Math.sin(s.a) * r; s.p.set(this.position.x + Math.cos(this.heading) * x, y, this.position.z - Math.sin(this.heading) * x);
        s.m.scale.setScalar(Math.max(0.01, 1.3 * this.c.scale * smoothstep(s.age, 0, 0.45))); if (this.state === 'dead') { s.dead = true; s.m.visible = false; continue; } if (s.wait <= 0) { s.age = 0; s.free = true; const T = s.p.distanceTo(b) / c.speed; a.copy(b); a.x += Math.sin(hero.heading) * hero.speed * T * 0.4; a.z += Math.cos(hero.heading) * hero.speed * T * 0.4; s.v.subVectors(a, s.p).normalize().multiplyScalar(c.speed); }
      } else {
        s.age += dt; const near = b.distanceTo(s.p); if (s.age < 0.7 && !hero.down) { a.subVectors(b, s.p).normalize().multiplyScalar(c.speed); s.v.lerp(a, 1 - Math.exp(-1.3 * dt)).setLength(c.speed); }
        s.p.addScaledVector(s.v, dt); this._spark(fx, 1, s.p, 0.3, 0.07, 0);
        if (near < 0.8 || s.p.y < 0.1 || s.age > 3 || solids.hits(s.p)) { s.dead = true; s.m.visible = false; this._spark(fx, 14, s.p, 3, 0.05); this._strike(hero, fx, c.damage, () => near < 0.95, s.p, 'bleed'); }
      }
      s.m.position.copy(s.p); s.m.lookAt(s.free ? a.copy(s.p).add(s.v) : b); s.m.rotateZ(this.t * (s.free ? 9 : 1.5) + s.a);
    }
    if (this.shots.some((s) => s.dead)) this.shots = this.shots.filter((s) => !s.dead);
  }

  /** Roses of light on the ground: they follow the owl for a moment, hold still, then the light comes down. */
  _bloom(dt, hero, fx) {
    const c = this.c.rose, h = hero.position;
    for (const b of this.blooms) {
      b.t += dt; const { disc, shaft } = b.r, k = b.t / c.fuse, after = b.t - c.fuse; if (b.t < c.chase && !hero.down) { const f = 1 - Math.exp(-7 * dt); b.p.x += (h.x - b.p.x) * f; b.p.z += (h.z - b.p.z) * f; }
      disc.visible = shaft.visible = true; disc.position.copy(b.p); disc.scale.setScalar(c.radius); disc.material.uniforms.k.value = after < 0 ? k : 1 + after / 0.7; disc.material.uniforms.hot.value = after < 0 ? 0 : 1; shaft.position.copy(b.p); shaft.scale.set(c.radius * 0.97, after < 0 ? 5 + 5 * k : 26, c.radius * 0.97); shaft.material.uniforms.k.value = after < 0 ? 0.16 + 0.2 * k * k : 2.0 * Math.max(0, 1 - after / 0.7) ** 1.5;
      if (after >= 0 && !b.fell) {
        b.fell = true; fx.kick = Math.max(fx.kick, 0.8); for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, r = c.radius * Math.sqrt(Math.random()), [hot, cool] = SPARK[i % 4]; fx.sparks.add(b.p.x + Math.sin(a) * r, Math.random() * 7, b.p.z + Math.cos(a) * r, rand(0.6), -9 - Math.random() * 8, rand(0.6), 0.5 + Math.random() * 0.4, 0.08, hot, cool, { drag: 0.4 }); }
        this._strike(hero, fx, c.damage, () => Math.hypot(h.x - b.p.x, h.z - b.p.z) < c.radius + 0.1, b.p);      // as tall as the sky: step out of it, flying up does not help
      }
      if (after > 0.7) { b.dead = true; b.r.busy = disc.visible = shaft.visible = false; }
    }
    if (this.blooms.some((b) => b.dead)) this.blooms = this.blooms.filter((b) => !b.dead);
  }

  // ---------------------------------------------------------------- pose
  _snap() { for (const [n, r] of Object.entries(POSE[this.pose])) this.joint[n].rotation.set(...r); }
  _pose(dt) {
    const quick = { cutR: 24, cutL: 24, thrust: 22, hit: 14 }[this.pose] ?? 7, f = 1 - Math.exp(-quick * dt), t = this.t, breathe = Math.sin(t * 1.6) * 0.04, J = this.joint;
    for (const [n, r] of Object.entries(POSE[this.pose])) { const q = J[n].rotation, sway = n === 'shL' || n === 'shR' ? breathe : n === 'torso' ? breathe * 0.6 : 0; q.x += (r[0] + sway - q.x) * f; q.y += (r[1] - q.y) * f; q.z += (r[2] + (n === 'shR' ? -sway : sway) - q.z) * f; }
    if (this.halo && this.state !== 'dead') this.halo.rotation.z = t * 1.2; this.moons.rotation.y = t * 0.55; this.moons.position.y = 1.25 + 0.05 * Math.sin(t * 1.3);
    const v = this.vel, ahead = v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading), across = v.x * Math.cos(this.heading) - v.z * Math.sin(this.heading); this.lean = damp(this.lean, clamp(ahead * 0.055, -0.3, 0.6), 7, dt); this.roll = damp(this.roll ?? 0, clamp(-across * 0.05, -0.25, 0.25), 5, dt);
    this.root.rotation.set(this.lean, this.heading, this.roll, 'YXZ');
  }
}

/** A lesser knight for a crowd: he answers to Guards as the stone ones do, asleep as 'statue' inside his window and stepping out as 'wake'. */
export class Squire extends Ghost {
  kind = 'glass';
  /** at: [x, z] just inside the wall under his window, on one of the long sides. For any other wall, o says where everything is; c in it holds other numbers. */
  constructor(world, at, coat, o = {}) {
    const s = Math.sign(at[0]), [x, z] = at; super(world, o.c ?? SQUIRE, { rose: { value: 1 }, bounds: [-20, 20, -14, 77], window: v3(x + s * 1.2, 6.2, z), along: v3(0, 0, s), span: new THREE.Vector2(1.6, 3), coat, ...o });
    this.home = o.home ?? v3(x - s * 2.2, 5.2, z); this.floor = o.floor ?? v3(s * 8.5, SQUIRE.hover, z - 1); this.yaw = o.yaw ?? -s * Math.PI / 2; this.solid = [x, z, 0, -1]; this.sealed = false; this.reset();
  }

  get awake() { return !['statue', 'dead', 'gone'].includes(this.state); }
  get entering() { return false; }
  /** Still to come: he counts as standing, though nobody can aim at him. */
  get hidden() { return this.state === 'statue' || this.state === 'wake'; }
  seal(on) { this.sealed = on; if (this.state !== 'statue') this.target.dead = on || this.state === 'dead' || this.state === 'gone' ? 1e9 : 0; }
  show() { this.root.visible = this.state !== 'statue' && this.state !== 'gone'; }

  reset() {
    if (!this.home) return; this._heal(); this.group.visible = true; this._go('statue'); this.heading = this.yaw; this.position.copy(this.home); this.target.dead = 1e9; this.u.gather.value = 1; this.pose = 'still'; this._snap(); this.root.visible = false; this.pool.visible = false;
  }

  update(dt, hero, fx, solids) {
    if (this.state === 'statue') { this.st += dt; if (!this.sealed && !hero.down && this.called?.(hero)) this._go('wake'); return; }
    super.update(dt, hero, fx, solids); if (this.hidden) this.target.awake = false;
  }

  _act(dt, o) { if (this.state !== 'wake') return super._act(dt, o); this._enter(dt, o.fx); return 0; }

  _enter(dt, fx) {
    const t = this.st, p = this.position, u = this.u; this.goal = this._v[0].set(0, 0, 0); this.vel.set(0, 0, 0); this.heading = this.yaw; this.root.visible = true; u.gather.value = 1 - clamp((t - 0.3) / 1.5, 0, 1);
    u.shine.value = 0.9 * smoothstep(t, 0, 0.3) * (1 - smoothstep(t, 1.4, 2.2)); this.pose = t > 1.5 && t < 2.3 ? 'salute' : t < 1.5 ? 'still' : 'idle';
    if (t < 1.6) this._spark(fx, 2, this._v[1].copy(u.source.value).add(this._v[2].set(-Math.sign(p.x) * Math.random() * 2, rand(3), rand(1.6))), 1.2, 0.06, 0);
    p.lerpVectors(this.home, this.floor, smoothstep(t, 1.7, 3)); if (t > 3) { this.target.dead = 0; this._float(0.6 + Math.random()); }
  }

  _move(dt, h, solids, hero) { if (this.state !== 'wake') super._move(dt, h, solids, hero); }
}

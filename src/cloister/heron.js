import * as THREE from 'three';
import { Brass, forge, rig, lathe, wedge } from '../brass.js';
import { sweep, v3 } from '../masonry.js';
import { MERE } from './rooms.js';
import { LEVEL } from './water.js';
import { spray } from './foes.js';

/**
 * The Moon Heron: she has stood on the tallest column since the cloister was dry, one leg drawn up, and nobody took her for anything but marble.
 * She fights from the air and from the stumps of the columns, never from the ground: so an owl who will not fly only ever sees half of her.
 * A lance of a beak that can be made to stick in stone, quills thrown in a fan, blades of moonlight off her wings, and a beat of them that puts lightning through the whole pool.
 * Enough blows in a row, or lightning and fire together, bring her down into the water, where every blow counts for more, and lightning finds her from any side.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318, PI = Math.PI;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
export const HERON = {
  boss: true, kind: 'heron', hp: 140, pace: 1, scale: 1, size: 1.35, ledge: 0, tint: [0.30, 0.32, 0.36], dead: '0.80, 0.84, 0.92', edge: 1.0, gait: {}, dodge: 0, end: 2.2, gone: 14, body: 1.3, tall: 3.4, dust: 1.4, poise: 20, guard: 9, fx: 'water', ail: '', dive: null, spit: null, swipe: null, slam: null, smoke: [[0.5, 0.54, 0.6]],
  open: 1.5, down: 5.2, stuck: 3.4,                                      // how much more a blow does while she is down, and for how long that is; and with her beak in a column
  lance: { damage: 18, speed: 34, reach: 1.35, warn: 1.05, far: 17 }, quill: { damage: 7, speed: 19, count: 7, fan: 0.95 }, storm: { damage: 16, warn: 2.1 }, blade: { damage: 13, speed: 15, wide: 4.6, high: 1.0, far: 40, count: 2 }, peck: { damage: 10, reach: 5.2, arc: 0.55 }, spear: { damage: 14, radius: 1.45, high: 3.8, warn: 0.85, count: 3 },
};
const C = v3(MERE.pool.x, 0, MERE.pool.z), T = MERE.throne, PERCH = [...MERE.stumps, [T.x, T.z, T.r, T.h]], N = 6, SEG = 0.50, HIP = 2.28;

// ---------------------------------------------------------------- her body
const FEATHERS = { hum: 3, fore: 4, hand: 5 }, WING = { hum: 1.25, fore: 1.75, hand: 0.95 };
/** One long quill along -z, w wide: a ridge down the middle, and both halves falling away from it. */
function quill(l, w, bend = 0.06, tip = 0.5) {
  const pos = [], idx = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n, half = w * 0.5 * Math.sqrt(Math.min(1, t * 9 + 0.12)) * (t > 0.72 ? Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) * (1 - tip * 0.2) + 0.02 : 1), y = -bend * l * t * t; pos.push(-half * 0.8, y - 0.028 * w * 4 * 0.3, -l * t, 0, y + 0.02, -l * t, half, y - 0.028 * w * 4 * 0.3, -l * t); if (i < n) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const S2 = [['L', 1], ['R', -1]], wingBones = (S) => [`hum${S}`, `fore${S}`, `hand${S}`, ...Array.from({ length: FEATHERS.hum }, (_, i) => `cov${i}${S}`), ...Array.from({ length: FEATHERS.fore }, (_, i) => `sec${i}${S}`), ...Array.from({ length: FEATHERS.hand }, (_, i) => `pri${i}${S}`)];
const NAMES = ['hips', 'chest', ...Array.from({ length: N }, (_, i) => `neck${i}`), 'head', 'jaw', 'mouth_socket', 'tail0', ...S2.flatMap(([S]) => [...wingBones(S), `thigh${S}`, `shin${S}`, `foot${S}`])];
let body = null;
function marble() {
  if (!body) {
    const { put, metal, glass, merged } = forge(NAMES), M = [0.84, 0.86, 0.90], G = [0.60, 0.64, 0.71], D = [0.20, 0.24, 0.32], AU = [0.80, 0.55, 0.20], LUX = [0.45, 0.95, 1.35], ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), lay = (g) => g.rotateX(PI / 2);      // lay: from upright to pointing ahead
    // the trunk lies along z, deep in the breast and narrow at the tail
    put(metal, lay(lathe([[0, -1.05], [0.10, -1.0], [0.26, -0.72], [0.42, -0.30], [0.50, 0.10], [0.46, 0.45], [0.30, 0.74], [0.17, 0.88], [0, 0.9]], 30)).scale(0.86, 1.02, 1), M, 'chest', wedge(5, 0.5)); put(metal, ball(0.40, 0, -0.03, -0.42, 0.9, 0.9, 1.3), G, 'hips');
    for (let i = 0; i < 46; i++) { const a = i * 2.4, z = 0.66 - i * 0.034, r = 0.43 * Math.sqrt(Math.max(0.05, 1 - ((z - 0.06) / 1.06) ** 2)), x = Math.sin(a) * r * 0.93, y = Math.cos(a) * r * 1.05; put(metal, quill(0.36, 0.17, 0.15).rotateZ(-a).translate(x, y, z + 0.08), i % 3 ? M : G, 'chest'); }
    for (let i = 0; i < 9; i++) put(metal, quill(0.72 + 0.11 * ((i * 5) % 4), 0.13, 0.12).rotateX(-1.28 + 0.06 * (i % 3)).rotateZ((i - 4) * 0.05).translate((i - 4) * 0.055, -0.20 - 0.02 * Math.abs(i - 4), 0.66 - 0.05 * (i % 2)), i % 2 ? M : G, 'chest');      // the long plumes that hang from her breast
    for (let i = 0; i < 7; i++) put(metal, quill(0.95 - 0.05 * Math.abs(i - 3), 0.20, 0.05).rotateY((i - 3) * 0.13).translate((i - 3) * 0.035, -0.02 * Math.abs(i - 3), 0), i % 2 ? G : M, 'tail0'); for (let i = 0; i < 6; i++) put(metal, quill(1.5 - 0.1 * i, 0.05, 0.10).rotateY((i - 2.5) * 0.10).translate((i - 2.5) * 0.05, 0.12, 0.3), AU, 'tail0');
    // the neck, seam by seam with gold
    for (let i = 0; i < N; i++) { const a = lerp(0.185, 0.098, i / N), b = lerp(0.185, 0.098, (i + 1) / N); put(metal, lathe([[a, -0.02], [(a + b) / 2, SEG * 0.5], [b, SEG]], 18), M, `neck${i}`, wedge(2)); put(metal, ball(a * 1.02, 0, 0, 0), M, `neck${i}`); put(metal, new THREE.TorusGeometry(a * 1.03, 0.011, 5, 24).rotateX(PI / 2), AU, `neck${i}`); for (let j = 0; j < 6; j++) { const q = j / 6 * TAU + i * 0.5; put(metal, quill(0.24, 0.085, 0.10).rotateX(-1.45).rotateY(q).translate(Math.sin(q) * a * -0.9, SEG * 0.86, Math.cos(q) * a * -0.9), (i + j) % 3 ? M : G, `neck${i}`); } }
    // the head: a dagger, with a crest swept back and a moon in the forehead
    put(metal, ball(0.150, 0, 0.05, 0.02, 0.80, 0.86, 1.45), M, 'head'); put(metal, new THREE.ConeGeometry(0.082, 1.55, 10).scale(0.80, 1, 1).rotateX(PI / 2).translate(0, 0.055, 0.92), AU, 'head', (x, y, z) => Math.floor(z / 0.5)); put(metal, new THREE.ConeGeometry(0.056, 1.40, 8).scale(0.85, 1, 0.8).rotateX(PI / 2).translate(0, -0.035, 0.80), AU, 'jaw'); put(metal, ball(0.075, 0, 0.0, 0.12, 0.9, 0.6, 1.2), D, 'jaw');
    for (const [, s] of S2) { put(metal, sweep([v3(s * 0.07, 0.07, 0.30), v3(s * 0.112, 0.10, 0.12), v3(s * 0.10, 0.12, -0.08), v3(s * 0.05, 0.14, -0.26)], 0.024, v3(0, 1, 0), 6), D, 'head'); put(glass, ball(0.036, s * 0.103, 0.072, 0.115, 0.55, 1, 1.1), LUX, 'head'); put(metal, new THREE.TorusGeometry(0.042, 0.009, 5, 16).rotateY(PI / 2).translate(s * 0.112, 0.072, 0.115), AU, 'head'); }
    for (let i = 0; i < 4; i++) for (const [, s] of S2) put(metal, sweep([v3(s * 0.03, 0.15, -0.10), v3(s * (0.05 + 0.02 * i), 0.24 - 0.04 * i, -0.42), v3(s * (0.07 + 0.035 * i), 0.20 - 0.08 * i, -0.86 + 0.08 * i)], 0.017, v3(1, 0, 0), 5), i % 2 ? AU : D, 'head'); put(glass, new THREE.TorusGeometry(0.048, 0.013, 6, 16, 4.3).rotateZ(PI + 0.5).translate(0, 0.165, 0.145), LUX, 'head');
    for (const [S, s] of S2) {
      const along = (l) => (g) => g.rotateZ(-s * PI / 2), arm = (a, b, l) => along(l)(lathe([[0, -0.02], [a, 0], [a * 0.94, l * 0.5], [b, l], [0, l + 0.02]], 14).scale(0.62, 1, 0.9));
      put(metal, ball(0.15, 0, 0, 0, 1, 0.8, 1), M, `hum${S}`); put(metal, arm(0.15, 0.11, WING.hum), M, `hum${S}`, (x) => Math.floor(x / 0.5)); put(metal, arm(0.115, 0.08, WING.fore), M, `fore${S}`, (x) => Math.floor(x / 0.5)); put(metal, arm(0.085, 0.045, WING.hand), M, `hand${S}`); for (const n of ['fore', 'hand']) put(metal, new THREE.TorusGeometry(n === 'fore' ? 0.125 : 0.095, 0.016, 5, 20).rotateY(PI / 2), AU, `${n}${S}`); put(glass, ball(0.05, 0, 0.09, 0, 1, 0.6, 1), LUX, `hand${S}`);
      // small feathers in two rows over the arm, and the great ones that open and shut
      for (const [B, k, n, a, w] of [['cov', 'hum', 3, 0.62, WING.hum / 9], ['sec', 'fore', 3, 0.60, WING.fore / 12], ['pri', 'hand', 1, 0.62, 0]]) for (let i = 0; i < FEATHERS[k]; i++) for (let j = 0; j < n; j++) for (const row of [0, 1]) put(metal, quill(a * (row ? 0.60 : 1), 0.23, 0.10).rotateX(0.08 + 0.08 * row).translate(s * w * (j - (n - 1) / 2 + 0.5 * row - 0.25), 0.05 + 0.05 * row, 0.06), (i + j + row) % 3 ? M : G, `${B}${i}${S}`);
      for (let i = 0; i < FEATHERS.hum; i++) for (const q of [0, 1]) put(metal, quill(1.12, 0.29, 0.06).translate(s * (q - 0.5) * 0.21, -0.02 - 0.01 * q, 0), q ? M : G, `cov${i}${S}`);
      for (let i = 0; i < FEATHERS.fore; i++) for (const q of [0, 1]) { const l = 1.35 + 0.07 * i; put(metal, quill(l, 0.31, 0.06).translate(s * (q - 0.5) * 0.22, -0.02 - 0.01 * q, 0), q ? M : G, `sec${i}${S}`); put(metal, quill(l * 0.30, 0.14, 0.06).translate(s * (q - 0.5) * 0.22, -0.012, -l * 0.68), D, `sec${i}${S}`); }
      for (let i = 0; i < FEATHERS.hand; i++) { const l = 1.75 + 0.32 * Math.sin((i + 0.6) / 5 * PI) + 0.10 * i; put(metal, quill(l, 0.29, 0.05).translate(0, -0.02 - 0.008 * i, 0), M, `pri${i}${S}`); put(metal, quill(l * 0.42, 0.24, 0.07, 1).translate(0, 0.0 - 0.008 * i, -l * 0.60), D, `pri${i}${S}`); put(metal, sweep([v3(0, 0.012 - 0.008 * i, 0), v3(0, 0.012 - 0.05 * l * 0.25 - 0.008 * i, -l * 0.5), v3(0, 0.012 - 0.05 * l * 0.85 - 0.008 * i, -l * 0.94)], 0.011, v3(1, 0, 0), 4), AU, `pri${i}${S}`); }
      put(metal, lathe([[0, 0.05], [0.15, 0], [0.12, -0.28], [0.055, -0.62], [0, -0.63]], 14), M, `thigh${S}`); for (let i = 0; i < 6; i++) put(metal, quill(0.45, 0.13, 0.05).rotateX(-1.4).rotateY(i * 1.05).translate(Math.sin(i * 1.05) * -0.10, -0.12, Math.cos(i * 1.05) * -0.10), i % 2 ? M : G, `thigh${S}`); put(metal, ball(0.062, 0, 0, 0), AU, `shin${S}`); put(metal, lathe([[0.045, 0], [0.034, -0.4], [0.032, -0.9], [0.045, -1.18], [0, -1.19]], 10), D, `shin${S}`, (x, y) => Math.floor(y / 0.4)); for (const [a, l] of [[0, 0.52], [0.55, 0.44], [-0.55, 0.44], [PI, 0.34]]) { put(metal, sweep([v3(0, 0.01, 0), v3(Math.sin(a) * l * 0.5, 0.05, Math.cos(a) * l * 0.5), v3(Math.sin(a) * l, -0.02, Math.cos(a) * l)], 0.022, v3(0, 1, 0), 5), D, `foot${S}`); put(metal, new THREE.ConeGeometry(0.020, 0.12, 5).rotateX(PI / 2 + 0.4).rotateY(a).translate(Math.sin(a) * (l + 0.05), -0.035, Math.cos(a) * (l + 0.05)), AU, `foot${S}`); }
    }
    body = { ...merged(), metalness: 0.06, roughness: 0.34 };
  }
  const tree = { hips: [null, 0, HIP, 0], chest: ['hips', 0, 0, 0] }; for (let i = 0; i < N; i++) tree[`neck${i}`] = i ? [`neck${i - 1}`, 0, SEG, 0] : ['chest', 0, 0.14, 0.72]; Object.assign(tree, { head: [`neck${N - 1}`, 0, SEG, 0], jaw: ['head', 0, 0, 0.05], mouth_socket: ['head', 0, 0.04, 1.62], tail0: ['hips', 0, 0.04, -0.86] });
  for (const [S, s] of S2) { tree[`hum${S}`] = ['chest', s * 0.32, 0.26, 0.34]; tree[`fore${S}`] = [`hum${S}`, s * WING.hum, 0, 0]; tree[`hand${S}`] = [`fore${S}`, s * WING.fore, 0, 0]; for (let i = 0; i < FEATHERS.hum; i++) tree[`cov${i}${S}`] = [`hum${S}`, s * WING.hum * (i + 0.6) / FEATHERS.hum, -0.01, 0]; for (let i = 0; i < FEATHERS.fore; i++) tree[`sec${i}${S}`] = [`fore${S}`, s * WING.fore * (i + 0.5) / FEATHERS.fore, -0.02, 0]; for (let i = 0; i < FEATHERS.hand; i++) tree[`pri${i}${S}`] = [`hand${S}`, s * WING.hand * (i + 0.4) / FEATHERS.hand, -0.02, 0]; tree[`thigh${S}`] = ['hips', s * 0.17, -0.26, -0.22]; tree[`shin${S}`] = [`thigh${S}`, 0, -0.60, 0]; tree[`foot${S}`] = [`shin${S}`, 0, -1.18, 0]; }
  return rig({ ...body }, tree);
}
/** How the neck lies, as the lean of each of its bones from upright, and last the head. */
const NECK = { sleep: [1.0, 0.1, -0.9, -0.5, 0.9, 1.9, 0.55], stand: [0.95, 0.35, -0.35, -0.45, 0.05, 0.55, 0.10], cock: [0.6, -0.5, -1.25, -0.6, 0.7, 1.5, 0.15], stab: [1.25, 1.35, 1.42, 1.45, 1.45, 1.42, 0.10], fly: [1.35, 0.35, -0.75, -0.15, 0.95, 1.45, 0.05], lance: [1.50, 1.54, 1.57, 1.57, 1.57, 1.57, 0.0], cry: [0.55, 0.15, -0.10, -0.2, -0.25, -0.2, -1.05], limp: [1.7, 1.9, 1.95, 1.7, 1.5, 1.45, 0.35], stuck: [1.5, 1.5, 1.6, 1.6, 1.55, 1.5, 0.25] };

// ---------------------------------------------------------------- the light she fights with
const glowing = (frag, u = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, time: { value: 0 }, ...u }, vertexShader: 'varying vec2 q; varying vec3 n, e; void main(){ q=uv; vec4 m=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; e=-m.xyz; gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec2 q; varying vec3 n, e; uniform float k, time; ${frag}` });
const line = () => glowing('void main(){ float x=abs(q.x*2.-1.), a=smoothstep(.10*(1.6-k),.0,x)*1.6+smoothstep(1.,.0,x)*.22; a*=.35+.65*smoothstep(.35,.5,abs(fract(q.y*14.-time*3.)-.5)); a*=smoothstep(0.,.04,q.y)*smoothstep(1.,.86,q.y); gl_FragColor=vec4(vec3(.50,1.15,1.65)*a*k,1.); }');
const crescent = () => glowing('void main(){ float a=(q.x*2.-1.), w=sqrt(max(0.,1.-a*a)), y=q.y, edge=smoothstep(.0,.16,y)*(1.-smoothstep(.55,1.,y)); float s=pow(max(0.,1.-abs(y-.22)*3.2),2.); gl_FragColor=vec4((vec3(.30,.75,1.25)*edge*.9+vec3(1.2,1.6,1.8)*s)*w*k,1.); }');
const mark = () => glowing('void main(){ vec2 p=q*2.-1.; float l=length(p); if(l>1.) discard; float a=smoothstep(.88,.94,l)*smoothstep(1.,.97,l)+.7*smoothstep(.06,0.,abs(l-(1.-k)))+.12+.5*smoothstep(.16,.0,abs(p.x))*smoothstep(.75,.2,abs(p.y)); gl_FragColor=vec4(vec3(.40,1.05,1.55)*a*(.3+.7*k),1.); }');

export class Heron extends Brass {
  kind = 'heron'; intro = false; risen = false; roared = false; landed = false;
  constructor(world, pool) {
    super(marble(), { ...HERON, home: [T.x, T.z], yaw: PI }, world); this.group.name = 'heron'; this.pool = pool; Object.assign(this.dur, { Fly: 0.92, Hit: 0.5 }); this.clock.Fly = 0; this.ball.radius = 7;
    this.lane = new THREE.Group(); const q = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).rotateY(PI).translate(0, 0, 0.5), m = line(); for (const r of [0, PI / 2]) { const p = new THREE.Mesh(q, m); p.rotation.z = r; p.frustumCulled = false; this.lane.add(p); } this.lane.m = m; this.lane.visible = false; this.lane.renderOrder = 3; this.group.add(this.lane);
    { const c = this.c.blade, g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], n = 28; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, x = t * c.wide, z = -1.7 * t * t; pos.push(x, 0, z, x, 0, z - 1.25 * Math.sqrt(1 - t * t * 0.96)); uv.push(i / n, 0, i / n, 1); if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); this.blades = Array.from({ length: 4 }, () => { const b = new THREE.Mesh(g, crescent()); b.frustumCulled = false; b.visible = false; b.renderOrder = 3; this.group.add(b); return { m: b, on: false }; }); }
    this.quills = new THREE.InstancedMesh(quill(1.25, 0.22, 0.02).translate(0, 0, 0.6), new THREE.MeshStandardMaterial({ color: 0x5d6675, roughness: 0.35, emissive: new THREE.Color(0.10, 0.32, 0.46), side: THREE.DoubleSide }), 32); this.quills.frustumCulled = false; this.quills.count = 0; this.group.add(this.quills); this.darts = [];
    { const g = new THREE.ConeGeometry(0.42, 4.6, 10).scale(1, 1, 0.8).translate(0, 2.3, 0), w = glowing('void main(){ float r=pow(1.-abs(dot(normalize(n),normalize(e))),1.6); gl_FragColor=vec4((vec3(.22,.62,.85)*(.35+r)+vec3(.8,1.1,1.2)*pow(q.y,3.)*.6+vec3(.3,.7,.9)*pow(.5+.5*sin(q.y*30.-time*20.+q.x*18.),5.)*.5)*k,1.); }'); this.spears = Array.from({ length: 5 }, () => { const s = new THREE.Mesh(g, w.clone()), r = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), mark()); for (const o of [s, r]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 3; this.group.add(o); } return { s, r, t: -1 }; }); }
    this.made = true; this.reset();
  }
  _plinth() { this.homeYaw = PI; this.solid = [T.x, T.z, 0, -1]; }
  reset() {
    if (!this.made) return; super.reset(); this.u.stone.value = 0; this.position.set(T.x, T.h, T.z); this.heading = PI; this.on = PERCH.length - 1; this.target.dead = 1e9; this.fold = 0; this.beat = 0; this.bow = 0; this.neck = [...NECK.sleep]; this.legs = 0; this.one = 1; this.flap = 0; this.lit = 0; this.cocked = 0; this.wide = 0; this.guard = 0; this.last = ''; this.path = null; this.jaw = 0; this.turnt = 0; this.sag = 0; this._still(); this.root.rotation.set(0, PI, 0); this._go('statue'); this._pose(1 / 60, { position: C });
  }
  _still() { this.lane.visible = false; for (const b of this.blades) { b.on = b.m.visible = false; } for (const s of this.spears) { s.t = -1; s.s.visible = s.r.visible = false; } this.darts.length = 0; this.quills.count = 0; }

  // ---------------------------------------------------------------- the same handles as the other bosses'
  get awake() { return !['statue', 'dead', 'gone'].includes(this.state); }
  get aloftNow() { return this.awake && !['perch', 'peck', 'wake', 'stuck'].includes(this.state); }
  get entering() { return this.intro; }
  get beaten() { return this.state === 'gone'; }
  get prone() { return this.state === 'down' || this.state === 'stuck'; }
  rise() { if (this.state !== 'statue') return; this.intro = !this.risen; this.risen = true; this.shown = 0; if (!this.intro) this.target.dead = 0; this._go('wake'); }
  skip() { if (!this.intro) return; this.intro = false; this.target.dead = 0; this.one = 0; this._soar(0.8); }
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this.intro = false; this.reset(); }
  clear() { this._still(); this.intro = false; this.risen = true; this.target.dead = 1e9; this.target.awake = false; this.root.visible = false; this._go('gone', null); }
  /** Her entrance: from the water up the column to her, then back to see how wide she is. */
  shot(hero, out) {
    const t = this.shown, a = smoothstep(t, 0, 2.3), b = smoothstep(t, 2.5, 4.4), p = this.position; out.w = smoothstep(t, 0, 0.7) * (1 - smoothstep(t, 6.3, 7.0));
    out.eye.set(lerp(lerp(3.2, 3.6, a), -4.5, b), lerp(lerp(0.9, T.h + 3.9, a), 2.6, b), lerp(lerp(T.z - 9.5, T.z - 7.0, a), T.z - 15.5, b)); out.look.set(T.x, lerp(1.4, T.h + 4.1, a), T.z).lerp(this._v[0].copy(p).setY(p.y + 2.2), b); return out;
  }

  hurt(d, kind) {
    if (!d || this.target.dead > 0 || !this.awake || this.intro || this.state === 'wake') return; const was = this.hurtSum; this.u.flash.value = Math.max(this.u.flash.value, kind === 'burn' ? 0.25 : 1); d *= this.prone ? this.c.open : 1; this.target.hp -= d; this.nodV -= 1.5; this.tiltV += rand(3);
    if (this.target.hp <= 0) { this._still(); this.target.hp = 0; this.target.dead = 1e9; this.vel.copy(this.mo).multiplyScalar(0.5); this.vel.y = 0; this._go('dead'); return; }
    if (kind === 'burn' || this.prone || this.guard > 0) return; this.hurtSum = was + d; if (this.hurtSum >= this.c.poise) this._down(this.c.down);
  }
  _down(time) { this.hurtSum = 0; this.lie = time; this.lane.visible = false; this.path = null; this.vel.copy(this.mo).multiplyScalar(0.4); this.vel.y = Math.min(2, this.vel.y); this.fell = false; this._go('down'); }
  stun(s) { if (!this.awake || this.intro || this.state === 'wake' || this.target.dead > 0 || this.prone) return false; this._down(s + 1.4); return true; }
  _stalk() { this._soar(0.4); }

  // ---------------------------------------------------------------- flying
  /** Steers towards a point, slower as she gets there. */
  _to(dt, goal, fast, turn = 2.6) { const v = this.vel, d = this._v[2].subVectors(goal, this.position), l = d.length(); d.multiplyScalar(Math.min(fast, l * 2.2) / (l || 1)); v.lerp(d, 1 - Math.exp(-turn * dt)); this.position.addScaledVector(v, dt); return l; }
  _soar(wait) { this.think = wait; this.path = null; this.lane.visible = false; this.side = Math.random() < 0.5 ? -1 : 1; this._go('soar'); }
  /** To the stump that suits her best: neither the one the owl is on nor the last one, and not too far from either. */
  _roost(h) { const p = this.position; let best = 0, most = -1e9; PERCH.forEach(([x, z, , y], i) => { const o = Math.hypot(x - h.x, z - h.z), k = -Math.abs(o - 11) - 0.35 * Math.hypot(x - p.x, z - p.z) + (y > 2 ? 2 : 0) + Math.random() * 7 - (o < 3.5 ? 40 : 0) - (i === this.on ? 9 : 0); if (k > most) { most = k; best = i; } }); this.on = best; const [x, z, , y] = PERCH[best]; this.path = { a: p.clone(), b: v3(x, y, z), t: 0, long: clamp(p.distanceTo(v3(x, y, z)) / 11, 1.0, 2.2) }; this._go('roost'); }

  _pick(o) {
    const { h, flat } = o, F = this.fierce, all = [['lance', 0.30], ['quills', 0.24], ['blades', 0.24], ['storm', h.y < 1.2 ? 0.26 : 0.16]]; if (F) all.push(['spears', h.y < 2.5 ? 0.30 : 0.12]); const can = all.filter(([n]) => n !== this.last && !(n === 'lance' && flat < 5)); let r = Math.random() * can.reduce((a, [, w]) => a + w, 0); for (const [n, w] of can) if ((r -= w) <= 0) return (this.last = n); return (this.last = can[0][0]);
  }

  update(dt, hero, fx, solids, camera) {
    if (this.intro) this.shown += dt; this.guard -= dt; const before = this.state; super.update(dt, hero, fx, solids, camera); if (before === 'gone' && !this.broken) return;
    if (this.state !== 'gone') this.target.awake = this.awake && !this.intro && this.state !== 'wake'; this._light(dt, hero, fx, solids);
  }

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, st = this.st, F = this.fierce ? 1 : 0, quick = F ? 1.25 : 1; this.off = off; this.beatWant = 0; let want = { neck: 'fly', fold: 1, bow: 0, legs: 1, beat: 0.4, jaw: 0 }; const turn = (k) => { this.heading = wrap(this.heading + clamp(off, -1, 1) * (1 - Math.exp(-k * dt))); }, face = (x, z, k) => { this.heading = wrap(this.heading + clamp(wrap(Math.atan2(x, z) - this.heading), -1.4, 1.4) * (1 - Math.exp(-k * dt))); };
    if (s === 'statue') { want = { neck: 'sleep', fold: 0, bow: 0, legs: 0, beat: 0, jaw: 0 }; this.one = 1; }
    else if (s === 'wake') {                                             // dust, an eye, a long neck, and then the wings
      const t = this.intro ? st : st + 1.6; if (t < 1.8) { this.rattle = 0.8; if (Math.random() < 0.5) this._dust(fx, 3, this._v[1].copy(p).setY(p.y + 1.5)); } this.lit = smoothstep(t, 0.9, 1.4); this.one = 1 - smoothstep(t, 2.0, 2.6); want = { neck: t < 1.5 ? 'sleep' : t < 3.0 ? 'stand' : t < 4.7 ? 'cry' : 'stand', fold: t < 2.8 ? 0 : 1, bow: t > 3 ? -0.35 : 0, legs: 0, beat: 0, jaw: t > 3.3 && t < 4.6 ? 1 : 0 }; this.wide = t > 3 && t < 5 ? 1 : 0;
      if (!this.done && t > 3.35) { this.done = true; this.roared = true; this.cried = true; fx.kick = Math.max(fx.kick, 1); fx.cries.add(this.at('mouth_socket', this._v[0]).clone(), this._v[1].copy(h).sub(p).normalize(), 0.6, 15, 18, [0.4, 0.95, 1.35]); } if (t > 4.4) turn(1.5);
      if (t > 5.1) { if (this.vel.lengthSq() < 0.1) this.vel.set(0, 5, 0); want = { ...want, neck: 'fly', legs: 1, beat: 1.5 }; this._to(dt, this._v[1].set(C.x + 4, 9, C.z + 9), 7, 2); } if (t > 6.9) { this.intro = false; this.target.dead = 0; this._soar(0.6); }
    } else if (s === 'soar') {                                           // round the pool, always a little out of reach
      this.think -= dt * quick; const a = Math.atan2(p.x - h.x, p.z - h.z) + 0.55 * this.side, r = 9.5, q = this._v[1].set(h.x + Math.sin(a) * r, clamp(h.y + 3.4 + Math.sin(this.t * 0.9), 4.2, 13), h.z + Math.cos(a) * r), l = Math.hypot(q.x - C.x, q.z - C.z); if (l > 18) { q.x = C.x + (q.x - C.x) * 18 / l; q.z = C.z + (q.z - C.z) * 18 / l; } this._to(dt, q, 8); turn(3); want.beat = this.vel.y > 1 ? 1.5 : 1;
      if (alive && this.think < 0) { this.turns = (this.turns ?? 0) + 1; if (this.turns % 3 === 0) this._roost(h); else this._go(this._pick(o)); }
    } else if (s === 'roost') {
      const q = this.path; q.t += dt / q.long; const k = smoothstep(q.t, 0, 1), was = this._v[1].copy(p); p.lerpVectors(q.a, q.b, k); p.y += Math.sin(k * PI) * 2.2; this.vel.subVectors(p, was).divideScalar(Math.max(dt, 1e-3)); if (q.t < 0.6) face(q.b.x - q.a.x, q.b.z - q.a.z, 6); else turn(5); want = { neck: 'fly', fold: 1, bow: q.t > 0.65 ? -0.75 : 0.1, legs: q.t > 0.7 ? 0 : 1, beat: q.t > 0.65 ? 1.8 : 1, jaw: 0 };
      if (q.t >= 1) { p.copy(q.b); this.vel.set(0, 0, 0); this._dust(fx, 14); this.pecks = 2 + F; this.think = 2.4 / quick; this._go('perch'); }
    } else if (s === 'perch') {
      this.think -= dt; turn(4); want = { neck: 'stand', fold: 0, bow: 0, legs: 0, beat: 0, jaw: 0 }; this.vel.set(0, 0, 0); if (alive && flat < c.peck.reach + 0.6 && Math.abs(h.y - p.y) < 4.2 && Math.abs(off) < 0.5 && this.pecks > 0 && st > 0.45) { this.pecks--; this._go('peck'); } else if (alive && this.think < 0) { if (Math.random() < 0.55) { this.last = 'quills'; this._go('quills'); this.stood = true; } else this._soar(0.2); }
    } else if (s === 'peck') {
      const w = 0.42 / quick; want = { neck: st < w ? 'cock' : st < w + 0.28 ? 'stab' : 'stand', fold: 0.12, bow: st < w ? -0.1 : 0.25, legs: 0, beat: 0, jaw: st < w ? 0.3 : 0 }; if (st < w) turn(6); if (!this.done && st > w + 0.07) { this.done = true; const m = this._v[0].copy(h).setY(h.y + 1), e = this._v[1].set(p.x + Math.sin(this.heading) * 1.2, p.y + 2.4, p.z + Math.cos(this.heading) * 1.2); this.jab = true; if (this._strike(hero, fx, c.peck.damage, () => m.distanceTo(e) < c.peck.reach && Math.abs(off) < c.peck.arc, p, 'bleed')) hero.knock.multiplyScalar(1.5); } if (st > w + 0.75) this._go('perch');
    } else if (s === 'lance') {                                          // hangs in the air, draws a line through him, and comes down it
      const L = c.lance, w = L.warn / quick, q = this.path;
      if (this.n0 !== this.runs || !q) { this.runs = this.n0 = (this.runs ?? 0) + 1; const a = Math.atan2(p.x - h.x, p.z - h.z) + rand(0.5), g = v3(h.x + Math.sin(a) * L.far * 0.75, 0, h.z + Math.cos(a) * L.far * 0.75), l = Math.hypot(g.x - C.x, g.z - C.z); if (l > 20) { g.x = C.x + (g.x - C.x) * 20 / l; g.z = C.z + (g.z - C.z) * 20 / l; } g.y = clamp(h.y + 3.6, 4.5, 14); this.path = { g, phase: 0, t: 0, dir: v3(0, 0, 1), b: v3(0, 0, 0) }; return this._want(want); }
      q.t += dt;
      if (q.phase === 0) { const l = this._to(dt, q.g, 13, 4); turn(5); want.beat = 1.4; if (l < 1.4 || q.t > 1.7) { q.phase = 1; q.t = 0; this.charged = true; } }
      else if (q.phase === 1) {                                          // she stops following him a moment before she goes: that is the time to move
        this._to(dt, q.g, 3, 5); this.position.y += Math.sin(this.t * 7) * 0.01; const from = this.at('chest', this._v[0]); if (q.t < w * 0.68) { q.dir.copy(h).setY(h.y + 1.0).sub(from).normalize(); } face(q.dir.x, q.dir.z, 9); q.from = from.clone(); this._mark(q, this.world.solids, clamp(q.t / w, 0, 1)); want = { neck: 'cock', fold: 1, bow: -0.55, legs: 0.6, beat: 1.9, jaw: 0 }; this.wide = 0.4; this.flare = q.t / w; if (q.t > w) { q.phase = 2; q.t = 0; q.gone = 0; q.bit = false; this.lane.visible = false; fx.kick = Math.max(fx.kick, 0.4); this.whoosh = true; }
      } else {
        const go = Math.min(L.speed, 14 + q.t * 150), stop = q.stop; q.gone += go * dt; p.addScaledVector(q.dir, go * dt); this.vel.copy(q.dir).multiplyScalar(go); this.dash_ = q.dir; want = { neck: 'lance', fold: 0.26, bow: Math.asin(clamp(-q.dir.y, -1, 1)), legs: 1, beat: 0, jaw: 0 }; const m = this.at('mouth_socket', this._v[0]), b = this._v[1].copy(h).setY(h.y + 1.0), d = segment(b, this.at('chest', this._v[3]), m); this._trail(fx, m);
        if (!q.bit && alive && d < L.reach) { q.bit = true; if (this._strike(hero, fx, L.damage, () => true, this._v[4].copy(p).addScaledVector(q.dir, -3), 'bleed')) { hero.knock.multiplyScalar(1.6); hero.plummet(); } }
        if (q.gone > stop) {                                             // what is in the way: stone holds her fast, water lets her go
          if (q.stone) { p.addScaledVector(q.dir, stop - q.gone); fx.kick = Math.max(fx.kick, 1.1); this.landed = true; this._dust(fx, 40, m.clone()); this.lie = c.stuck; this.path = null; this.vel.set(0, 0, 0); this._go('stuck'); }
          else { const at = this._v[4].copy(p); this.pool.water?.splash(fx, at.x + q.dir.x * 2, at.z + q.dir.z * 2, 2.2, 40); q.dir.y = damp(q.dir.y, 0.55, 9, dt); q.dir.normalize(); if (q.gone > stop + 10 || this._out(p)) { this.again = (this.again ?? 0) + 1; if (F && this.again % 2) { this.path = null; this.state = 'lance'; this.st = 0; } else this._soar(1.3 / quick); } }
        }
      }
    } else if (s === 'stuck') { want = { neck: 'stuck', fold: 0.75, bow: 0.55, legs: 0.5, beat: 2.2, jaw: 0 }; this.rattle = 0.8 * (0.5 + 0.5 * Math.sin(st * 9)); this.hurtSum = 0; if (st > this.lie) { this.guard = 4; this._dust(fx, 20); this.vel.set(-Math.sin(this.heading) * 6, 5, -Math.cos(this.heading) * 6); this._soar(1.1); } }
    else if (s === 'quills') {                                           // both wings drawn back, and a fan of stone out of them
      const w = (this.stood ? 0.75 : 1.0) / quick, n = 1 + F, every = 0.5; if (!this.stood) { this._to(dt, this._v[1].set(p.x, clamp(h.y + 3, 4, 12), p.z), 3, 3); want.beat = 1.2; } turn(st < w ? 6 : 1.5); this.cocked = st < w ? smoothstep(st, 0, w) : Math.max(0, 1 - (st - w) * 5); want = { neck: st < w ? 'cock' : 'stand', fold: 1, bow: -0.5, legs: this.stood ? 0 : 0.6, beat: this.stood ? 0 : want.beat, jaw: st > w && st < w + 0.4 ? 0.7 : 0 }; this.flare = Math.max(this.flare ?? 0, this.cocked);
      while (alive && this.volleys < n && st > w + this.volleys * every) { this._fan(hero, this.volleys); this.volleys++; } if (st > w + n * every + 0.35) { const was = this.stood; this.stood = false; this.volleys = 0; if (was) { this.think = 0.7; this._go('perch'); } else this._soar(1.2 / quick); }
    } else if (s === 'blades') {                                         // one wing after the other
      const w = 0.65 / quick, each = 0.62 / quick, n = c.blade.count + F, i = this.cuts ?? 0; const q = this._v[1].copy(p); q.y = clamp(h.y + 0.4, 1.4, 11); this._to(dt, q, 6, 3); turn(st < w ? 6 : 3.5); const k = clamp((st - w - (i - 1) * each) / each, 0, 1); want = { neck: 'fly', fold: 1, bow: -0.6, legs: 0.5, beat: 0.8, jaw: 0 }; this.turnt = (i % 2 ? 1 : -1) * (i ? 0.9 * (1 - k) - 0.7 * k : 0.7 * smoothstep(st, 0, w)); this.cocked = i ? 0.3 : 0.6 * smoothstep(st, 0, w);
      if (alive && i < n && st > w + i * each) { this.cuts = i + 1; this._blade(hero, i); } if (st > w + n * each + 0.3) { this.cuts = 0; this.turnt = 0; this._soar(1.3 / quick); }
    } else if (s === 'storm') {                                          // hangs over the middle and beats the storm down into the water
      const w = c.storm.warn / quick, l = this._to(dt, this._v[1].set(C.x, 6.2 + 0.5 * Math.sin(this.t * 3), C.z + 2), 14, 3.4); turn(3); want = { neck: 'cry', fold: 1, bow: -0.7, legs: 0.5, beat: 2.3, jaw: 0.4 }; this.wide = 0.6;
      if (!this.done && (l < 4 || st > 1.6)) { this.done = true; this.t0 = st; this.pool.water?.warn(C.x, C.z, MERE.pool.r + 3, { time: w, damage: c.storm.damage, foes: 0, bolt: true, then: () => { this.roared = true; fx.kick = Math.max(fx.kick, 1.2); } }); this.charged = true; } if (this.done) { this.flare = 1; if (Math.random() < 0.7) { const a = Math.random() * TAU, r = Math.random() * 5; fx.bolts.bolt(this.at(`hand${Math.random() < 0.5 ? 'L' : 'R'}`, this._v[0]).clone(), v3(p.x + Math.cos(a) * r, LEVEL, p.z + Math.sin(a) * r), { color: [0.25, 0.72, 1.5], width: 0.02, jag: 0.16, depth: 5, seed: Math.random() * 900, power: 1.1, forks: 2 }); } }
      if (this.done && st > this.t0 + w + 1.5) this._roost(h);
    } else if (s === 'spears') {                                         // her image in the water strikes from below
      const n = c.spear.count + 1, each = 0.55; this._to(dt, this._v[1].set(C.x + Math.sin(this.t * 0.5) * 9, 9, C.z + Math.cos(this.t * 0.5) * 9), 6); turn(3); want = { neck: st % each < 0.25 ? 'stab' : 'cock', fold: 1, bow: 0.15, legs: 1, beat: 1.1, jaw: 0.4 }; const i = this.stabs ?? 0; if (alive && i < n && st > 0.5 + i * each) { this.stabs = i + 1; const lead = i % 2 ? 0.55 : 0; this._spear(h.x + Math.sin(hero.heading) * hero.speed * lead, h.z + Math.cos(hero.heading) * hero.speed * lead); } if (st > 0.5 + n * each + 0.9) { this.stabs = 0; this._soar(1.2 / quick); }
    } else if (s === 'down') {
      const v = this.vel, g = solidsAt(this, p); if (!this.fell) { v.y -= 15 * dt; p.addScaledVector(v, dt); want = { neck: 'limp', fold: 0.8, bow: 0.3, legs: 0.7, beat: 0.2, jaw: 0.6 }; if (p.y <= g - 1.55) { p.y = g - 1.55; this.fell = true; this.hitAt = st; this.landed = true; fx.kick = Math.max(fx.kick, 1); this.pool.water?.splash(fx, p.x, p.z, 3.2, 60); this._dust(fx, 30); v.set(0, 0, 0); } }
      else { const k = st - this.hitAt; p.y = damp(p.y, g - 1.55, 8, dt); want = { neck: 'limp', fold: 0.72 + 0.08 * Math.sin(st * 3), bow: 0.05 + 0.08 * Math.sin(st * 2.2), legs: 0.9, beat: 0, jaw: 0.4 + 0.3 * Math.sin(st * 5) }; this.sag = 1; if (Math.random() < 0.25) this.pool.water?.drop(p.x + rand(3), p.z + rand(3), 0.5); if (k > this.lie) { this.guard = this.c.guard; this.sag = 0; this.hurtSum = 0; this.pool.water?.splash(fx, p.x, p.z, 2, 40); v.set(0, 7, 0); this._soar(1.0); this.cried = true; } }
    } else if (s === 'dead') {
      const v = this.vel, g = solidsAt(this, p); v.y -= 13 * dt; v.x *= Math.exp(-1.5 * dt); v.z *= Math.exp(-1.5 * dt); p.addScaledVector(v, dt); if (p.y <= g - 1.5) { p.y = g - 1.5; if (!this.done) { this.done = true; this.landed = true; fx.kick = Math.max(fx.kick, 1); this.pool.water?.splash(fx, p.x, p.z, 3.4, 60); } v.set(0, 0, 0); } want = { neck: 'limp', fold: 0.7, bow: 0.2, legs: 0.8, beat: 0, jaw: 0.6 }; this.rattle = Math.max(this.rattle, smoothstep(st, 1.2, c.end)); this.u.flash.value = Math.max(this.u.flash.value, 0.8 * smoothstep(st, c.end - 0.7, c.end)); if (this.done && st > c.end) { this.vel.set(0, 1, 0); this._shatter(fx); this.at('chest', this._v[0]); spray(fx, this._v[0], 90, 1.5, 6, 0.08); this.landed = true; fx.kick = Math.max(fx.kick, 1.3); this._go('gone', null); }
    }
    return this._want(want);
  }
  _want(w) { this.goal = w; return [0, 0]; }
  _go(s, clip, fade) { super._go(s, clip, fade); if (s === 'lance') this.path = null; if (s === 'quills') this.volleys = 0; if (s === 'blades') this.cuts = 0; if (s === 'spears') this.stabs = 0; if (s !== 'quills') this.stood = false; if (!['quills', 'blades'].includes(s)) { this.cocked = 0; this.turnt = 0; } }
  _out(p) { return Math.hypot(p.x - C.x, p.z - C.z) > MERE.pool.r - 3 || p.y > 17; }

  // ---------------------------------------------------------------- what she throws
  /** Where the line ends: at stone, or at the water. */
  _mark(q, solids, k) {
    const L = 46, a = this._v[1].copy(q.from), b = this._v[2].copy(a).addScaledVector(q.dir, L), wet = q.dir.y < 0 ? (a.y - 0.4) / -q.dir.y : 99, stone = solids.sight(a, b, 0.1, true) * L; q.stone = stone < wet - 0.3; q.stop = Math.max(2, Math.min(stone, wet) - (q.stone ? 4.6 : 1.8)); const l = Math.min(stone, wet), m = this.lane; m.visible = true; m.position.copy(a); m.quaternion.setFromUnitVectors(this._v[3].set(0, 0, 1), q.dir); m.scale.set(0.9, 0.9, l); m.m.uniforms.k.value = 0.35 + 0.9 * k * k; m.m.uniforms.time.value = this.t;
  }
  _trail(fx, m) { for (let i = 0; i < 4; i++) fx.sparks.add(m.x + rand(0.2), m.y + rand(0.2), m.z + rand(0.2), rand(1.5), rand(1.5), rand(1.5), 0.35 + Math.random() * 0.3, 0.10, [0.7, 1.2, 1.5], [0.08, 0.24, 0.4], { drag: 1.5 }); }
  _fan(hero, row) {
    const c = this.c.quill, h = hero.position, from = this.at('chest', this._v[0]).clone(), n = c.count, T0 = from.distanceTo(h) / c.speed, aim = v3(h.x + Math.sin(hero.heading) * hero.speed * T0 * 0.5, h.y + 1, h.z + Math.cos(hero.heading) * hero.speed * T0 * 0.5).sub(from), yaw = Math.atan2(aim.x, aim.z), pitch = Math.atan2(aim.y, Math.hypot(aim.x, aim.z));
    for (let i = 0; i < n; i++) { const a = yaw + (i - (n - 1) / 2 + (row % 2) * 0.5) * c.fan / (n - 1), d = v3(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)); if (this.darts.length < 32) this.darts.push({ p: from.clone().addScaledVector(d, 1.5), d, t: 0, spin: rand(3) }); } this.threw = true;
  }
  _blade(hero, i) { const b = this.blades.find((q) => !q.on), h = hero.position; if (!b) return; b.on = true; b.hit = false; b.far = 0; b.p = this.at('chest', v3(0, 0, 0)); const d = b.d = v3(h.x - b.p.x, 0, h.z - b.p.z), l = d.length() || 1; d.divideScalar(l); b.y0 = b.p.y; b.y1 = Math.max(0.9, h.y + 1.0); b.reach = l; b.roll = 0.22 * (i % 2 ? 1 : -1); this.cut = true; }
  _spear(x, z) { const s = this.spears.find((q) => q.t < 0); if (!s || !this.pool.water?.wet(x, z)) return; s.t = 0; s.hit = false; s.x = x; s.z = z; }

  /** What the ear should hear of all this, beyond what her states say. */
  _hear() {
    const say = (n, o) => this.pool.play?.(n, this.position, o), f = Math.floor(this.clock.Fly / this.dur.Fly + 0.1); if (f !== this.beats) { this.beats = f; if (this.awake && this.fold > 0.6 && (this.flapK ?? 0) > 0.3) say('wing', { gain: 1.1, rate: 0.8, wet: 0.4 }); }
    if (this.whoosh) say('swoop', { gain: 2, rate: 0.9, wet: 0.5 }); if (this.threw) { say('swipe', { gain: 2, rate: 0.7 }); say('glassHit', { gain: 1.2, rate: 0.7 }); } if (this.cut) say('swipe', { gain: 2.2, rate: 0.55, wet: 0.5 }); if (this.jab) say('swipe', { gain: 1.6, rate: 1.3 }); if (this.charged) say('primed', { gain: 2, rate: 0.8, wet: 0.6 }); if (this.cried) say('heron', { gain: 1.4, wet: 0.8 }); this.whoosh = this.threw = this.cut = this.jab = this.charged = this.cried = false;
  }

  _light(dt, hero, fx, solids) {
    this._hear(); const c = this.c, h = hero.position, chest = this._v[4].copy(h).setY(h.y + 1.0);
    for (const q of this.darts) { q.t += dt; q.p.addScaledVector(q.d, c.quill.speed * dt); if (!hero.down && q.p.distanceTo(chest) < 0.85) { q.dead = true; this._strike(hero, fx, c.quill.damage, () => true, q.p, 'bleed'); chest.copy(h).setY(h.y + 1); } if (q.t > 2.4 || q.p.y < LEVEL || solids.hits(q.p)) { q.dead = true; if (q.p.y < 0.4) this.pool.water?.drop(q.p.x, q.p.z, 0.6); for (let i = 0; i < 6 * fx.rich; i++) fx.sparks.add(q.p.x, q.p.y, q.p.z, rand(2.5), Math.random() * 3, rand(2.5), 0.4, 0.05, [0.7, 0.9, 1.1], [0.1, 0.16, 0.24], { rise: -8 }); } }
    if (this.darts.some((q) => q.dead)) this.darts = this.darts.filter((q) => !q.dead); this.quills.count = this.darts.length; this.darts.forEach((q, i) => { this._m.lookAt(this._v[0].set(0, 0, 0), this._v[1].copy(q.d), this._v[2].set(Math.sin(q.t * q.spin), 1, 0)); this._m.setPosition(q.p); this.quills.setMatrixAt(i, this._m); }); if (this.darts.length) this.quills.instanceMatrix.needsUpdate = true;
    for (const b of this.blades) if (b.on) {
      const was = b.far; b.far += c.blade.speed * dt; const y = lerp(b.y0, b.y1, smoothstep(b.far, 0, Math.max(3, b.reach * 0.7))), x = b.p.x + b.d.x * b.far, z = b.p.z + b.d.z * b.far, k = Math.min(1, b.far / 2) * (1 - smoothstep(b.far, c.blade.far * 0.7, c.blade.far)); b.m.visible = true; b.m.position.set(x, y, z); b.m.rotation.set(0, Math.atan2(b.d.x, b.d.z), b.roll, 'YXZ'); b.m.material.uniforms.k.value = k * 1.5;
      const dx = h.x - b.p.x, dz = h.z - b.p.z, f = dx * b.d.x + dz * b.d.z, side = dx * b.d.z - dz * b.d.x, at = y + side * Math.tan(b.roll) * 0.9; if (!b.hit && !hero.down && f > was - 0.8 && f < b.far + 0.4 && Math.abs(side) < c.blade.wide && h.y < at + 0.15 && h.y + 1.7 > at - 0.15) b.hit = this._strike(hero, fx, c.blade.damage, () => true, this._v[0].set(x, y, z)) || !!hero.dash;
      if (y < 1.6 && Math.random() < 0.5) this.pool.water?.drop(x, z, 0.5); if (b.far > c.blade.far || Math.hypot(x - C.x, z - C.z) > MERE.pool.r) { b.on = b.m.visible = false; }
    }
    for (const s of this.spears) if (s.t >= 0) { const w = c.spear.warn, was = s.t; s.t += dt; const k = s.t / w; s.r.visible = k < 1; s.r.position.set(s.x, LEVEL + 0.03, s.z); s.r.scale.setScalar(c.spear.radius); s.r.material.uniforms.k.value = clamp(k, 0.01, 1); if (was < w && s.t >= w) { this.pool.water?.splash(fx, s.x, s.z, 1.6, 40); spray(fx, this._v[0].set(s.x, LEVEL, s.z), 40, 0.6, 8, 0.08); fx.kick = Math.max(fx.kick, 0.5); this.jab = true; } const u = s.t - w; s.s.visible = u > 0 && u < 0.7; if (s.s.visible) { const up = u < 0.12 ? u / 0.12 : 1 - smoothstep(u, 0.35, 0.7); s.s.position.set(s.x, LEVEL - 4.6 * (1 - up), s.z); s.s.material.uniforms.k.value = 1.4 * Math.min(1, up * 2); s.s.material.uniforms.time.value = this.t; if (!s.hit && u < 0.3 && Math.hypot(h.x - s.x, h.z - s.z) < c.spear.radius && h.y < c.spear.high) s.hit = this._strike(hero, fx, c.spear.damage, () => true, this._v[0].set(s.x, 0, s.z)); } if (u > 0.75) { s.t = -1; s.s.visible = s.r.visible = false; } }
  }

  // ---------------------------------------------------------------- how she moves
  _move(dt, { h, alive, solids }) {
    const p = this.position, l = Math.hypot(p.x - C.x, p.z - C.z), most = MERE.pool.r - 2.2; if (this.awake && this.state !== 'stuck' && l > most) { p.x = C.x + (p.x - C.x) * most / l; p.z = C.z + (p.z - C.z) * most / l; }
    if (this.awake && alive) { const a = h.x - p.x, b = h.z - p.z, d = Math.hypot(a, b), B = this.c.body, low = this.state === 'down' ? p.y + 1.2 : p.y; if (d < B && d > 0 && h.y + 1.8 > low && h.y < low + 3) { h.x = p.x + a / d * B; h.z = p.z + b / d * B; solids.resolve(h); } }
    const spin = clamp(wrap(this.heading - this.lastYaw) / Math.max(dt, 1e-3), -5, 5); this.lastYaw = this.heading; const v = this.vel, air = this.aloftNow && this.state !== 'down', bank = air ? clamp(-0.055 * (v.x * Math.cos(this.heading) - v.z * Math.sin(this.heading)), -0.6, 0.6) : 0; this.roll = damp(this.roll, bank, 4, dt); this.rattle = Math.max(0, this.rattle - 2.2 * dt); this._springs(dt, spin, 0);
    this.root.rotation.set(0, this.heading, this.roll + 0.012 * this.rattle * Math.sin(this.t * 75), 'YXZ');
  }
  _cull(camera, dist) { super._cull(camera, dist); for (const m of this.meshes) { m.castShadow = false; m.visible = this.root.visible; } }

  _pose(dt) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, g = this.goal ?? { neck: 'sleep', fold: 0, bow: 0, legs: 0, beat: 0, jaw: 0 }, s = this.state, t = this.t, fast = s === 'peck' ? 26 : s === 'lance' && this.path?.phase === 2 ? 16 : 5; this.fold = damp(this.fold, g.fold, s === 'lance' ? 9 : 4.5, dt); this.bow = damp(this.bow, g.bow, 5, dt); this.legs = damp(this.legs, g.legs, 4, dt); this.jaw = damp(this.jaw, g.jaw, 14, dt); this.flapK = damp(this.flapK ?? 0, g.beat, 5, dt); this.wideK = damp(this.wideK ?? 0, this.wide, 4, dt); this.wide = 0; this.sagK = damp(this.sagK ?? 0, this.sag, 5, dt); this.cockK = damp(this.cockK ?? 0, this.cocked, 14, dt); this.turnK = damp(this.turnK ?? 0, this.turnt, 12, dt);
    this.clock.Fly += dt * clamp(this.flapK, 0, 2.4) ** 0.6; const f = this.clock.Fly / this.dur.Fly * TAU, amp = clamp(this.flapK, 0, 1.6) * 0.42, beat = Math.sin(f), lag = Math.sin(f - 0.9), late = Math.sin(f - 1.7), F = this.fold, still = s === 'statue' ? 0 : 1;
    B.hips.position.set(0, HIP - 0.10 * amp * Math.cos(f) * 2, 0); B.hips.rotation.set(this.bow - this.nod * 0.15, this.turnK, this.tilt * 0.3); B.chest.rotation.set(0.05 * amp * beat, 0, 0); const body = this.bow;
    const k = NECK[g.neck]; let up = 0; for (let i = 0; i < 7; i++) { this.neck[i] = damp(this.neck[i], k[i], fast, dt); } const look = still && !['down', 'stuck', 'dead'].includes(s) && !(s === 'lance' && this.path?.phase === 2) ? clamp(this.off ?? 0, -1.2, 1.2) : 0; this.turn = damp(this.turn ?? 0, look, 5, dt);
    for (let i = 0; i < N; i++) { const a = this.neck[i] + 0.05 * still * Math.sin(t * 1.4 - i * 0.7) - this.nod * 0.12, free = s === 'lance' ? 1 : 0; B[`neck${i}`].rotation.set(a - up - (i === 0 ? body * (1 - free) * 0.8 : 0), this.turn / N, 0.02 * Math.sin(t * 1.1 + i)); up = a; } B.head.rotation.set(this.neck[6] - up + 0.03 * still * Math.sin(t * 1.9), 0, this.tilt * 0.4 + (['perch', 'soar'].includes(s) ? 0.16 * Math.sin(t * 0.8) : 0)); B.jaw.rotation.x = -0.045 + 0.42 * this.jaw; B.tail0.rotation.set(0.10 - 0.12 * amp * lag + 0.25 * Math.max(0, -this.bow), 0, 0);
    // the wing folds like a letter z; whatever the arm does, the quills turn back to where they should point
    for (const [S, q] of S2) {
      const roll0 = lerp(-1.18, 0.10 + 0.55 * this.wideK + 0.35 * Math.max(0, -this.bow) * this.wideK, F) - 0.55 * this.sagK, h0 = lerp(1.42, 0.16, F) - 0.5 * this.cockK * -1, h1 = lerp(-2.80, -0.42, F), h2 = lerp(2.66, 0.30, F), H = B[`hum${S}`], E = B[`fore${S}`], W = B[`hand${S}`]; H.rotation.order = E.rotation.order = W.rotation.order = 'ZYX';
      H.rotation.set(0.10 * amp * Math.cos(f) * F - 0.35 * this.cockK, q * h0, q * (roll0 + amp * beat * F + 0.35 * this.cockK)); E.rotation.set(0, q * h1, q * (0.55 * amp * lag + 0.12 * this.sagK - 0.10) * F); W.rotation.set(0, q * h2, q * (0.5 * amp * late - 0.10) * F);
      const a1 = h0 + h1, a2 = a1 + h2; for (let i = 0; i < FEATHERS.hum; i++) B[`cov${i}${S}`].rotation.set(0, q * (lerp(0.10 - 0.06 * i, -0.02 * i, F) - h0), 0); for (let i = 0; i < FEATHERS.fore; i++) { const to = lerp(0.03 * i - 0.05, -0.05 - 0.10 * i, F); B[`sec${i}${S}`].rotation.set(0.10 * amp * lag * F, q * (to - a1), 0); } for (let i = 0; i < FEATHERS.hand; i++) { const to = lerp(0.02 * i, -0.42 - 0.23 * i, F); B[`pri${i}${S}`].rotation.set(0.16 * amp * late * F, q * (to - a2), 0); }
      const L = this.legs, one = S === 'L' ? this.one : 0; B[`thigh${S}`].rotation.set(lerp(-0.42 - body * 0.9, 1.35 - Math.max(0, -this.bow) * 0.7, L) - 0.9 * one, 0, q * 0.03); B[`shin${S}`].rotation.set(lerp(0.52, 0.12, L) + 2.0 * one, 0, 0); B[`foot${S}`].rotation.set(lerp(-0.10, 1.2, L) + 0.2 * one, 0, 0);
    }
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos).lerp(this.at('neck2', this._v[0]), 0.25); this.lit = s === 'statue' ? 0 : s === 'wake' ? this.lit : s === 'dead' ? 1 - smoothstep(this.st, 0.6, 2) : 1; this.flare = Math.max(0, (this.flare ?? 0) - 1.5 * dt); this.glow.emissiveIntensity = this.lit * 1.2 * (1 + 0.15 * Math.sin(t * 5) + 1.6 * this.flare) + this.u.flash.value; this.u.fire.value = 0;
  }
}
const solidsAt = (o, p) => o.world.solids.ground(p.x, p.z, Math.max(0, p.y + 1.6));
const _a = v3(0, 0, 0), _b = v3(0, 0, 0);
/** How far a point is from the line between a and b. */
function segment(p, a, b) { _a.subVectors(b, a); _b.subVectors(p, a); const t = clamp(_b.dot(_a) / _a.lengthSq(), 0, 1); return _b.addScaledVector(_a, -t).length(); }

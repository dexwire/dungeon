import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { frame, archPoints, sweep, trim, v3, column, rnd, PALE } from '../masonry.js';
import { DOOR } from '../doors.js';
import { arc } from '../glass.js';
import { beamMesh, flameMesh, litStone } from '../glow.js';
import { Court, FAR, PLAIN, SMOOTH } from '../cloister/kit.js';
import { Briar, Cresset } from './briar.js';

/** What the four houses are put together from: painted iron and old glass, whatever has grown up inside it, and the moon coming through both. */
export const PAINT = [0.62, 0.76, 0.70], RUST = [0.30, 0.17, 0.10], BRICK = [0.46, 0.27, 0.22], CLAY = [0.62, 0.30, 0.18], SOIL = [0.09, 0.065, 0.05], TRUNK = [0.50, 0.38, 0.27], VINE = [0.15, 0.21, 0.09];
export const GREEN = { deep: [0.09, 0.24, 0.12], leaf: [0.17, 0.38, 0.15], palm: [0.15, 0.37, 0.20], lime: [0.32, 0.50, 0.15], blue: [0.12, 0.32, 0.28], dry: [0.42, 0.31, 0.12], wine: [0.30, 0.07, 0.13] };
const { min, max, abs, hypot, PI, sin, cos } = Math, TAU = PI * 2, SILVER = 'vec3(.66,.90,1.10)', f2 = (x) => x.toFixed(2);

// ---------------------------------------------------------------- leaves. Each lies along +z from 0 to 1, and bends in the draught towards its tip
function sheet(rows) {                                                     // rows: [z, y, half width, how much the edges hang]
  const pos = [], col = [], idx = []; rows.forEach(([z, y, w, e = 0], i) => { for (const s of [-1, 0, 1]) { pos.push(s * w, y - abs(s) * e, z); const c = 0.62 + 0.5 * z + (s ? 0 : 0.18); col.push(c, c, c); } if (i < rows.length - 1) for (const j of [0, 1]) { const a = i * 3 + j; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A feather of a leaf: a rib with n pairs of leaflets, w long in the middle, hanging down by `droop` at its tip. */
function feather(n, w, droop, thin = 0.024, hang = 0.10) {
  const pos = [], col = [], y = (z) => 0.10 * sin(z * PI) - droop * z * z, tri = (...p) => { for (const [a, b, c, k] of p) { pos.push(a, b, c); col.push(k, k, k); } };
  for (let i = 0; i < n; i++) { const z = 0.10 + 0.88 * i / (n - 1), l = w * (0.35 + 0.65 * sin(min(1, z * 1.25 + 0.05) * PI * 0.86)), lean = 0.10 + 0.13 * z, d = thin * (1.2 - 0.5 * z); for (const s of [-1, 1]) { const a = [0, y(z), z - d, 0.7], b = [0, y(z), z + d, 0.85], m = [s * l * 0.55, y(z) + 0.012 - hang * l * 0.4, z + lean * 0.55 + d, 1.05], m2 = [s * l * 0.55, y(z) - 0.006 - hang * l * 0.4, z + lean * 0.55 - d, 0.95], t = [s * l, y(z) - hang * l * 1.6, z + lean, 1.2]; tri(a, b, m, a, m, m2, m2, m, t); } }
  for (let i = 0; i < 6; i++) { const z = i / 6, q = (i + 1) / 6, r = 0.014 * (1.2 - z), e = 0.014 * (1.2 - q); tri([-r, y(z), z, 0.8], [r, y(z), z, 0.8], [e, y(q), q, 0.8], [-r, y(z), z, 0.8], [e, y(q), q, 0.8], [-e, y(q), q, 0.8]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const turned = (g, x, y, z = 0, s = 1, at = [0, 0, 0]) => g.clone().scale(s, s, s).rotateZ(z).rotateX(x).rotateY(y).translate(...at);
const flat = (g) => (g.index ? g.toNonIndexed() : g);
/** A twig with leaves all round it. */
const sprig = () => { const l = sheet([[0, 0, 0.02], [0.3, 0.05, 0.17, 0.03], [0.65, 0.04, 0.16, 0.03], [1, -0.06, 0.005]]); return mergeGeometries([[-0.2, 0, 1, [0, 0, 0.30]], [-0.5, 1.2, 0.8, [0, 0, 0.12]], [-0.4, -1.3, 0.82, [0, 0, 0.14]], [0.35, 0.6, 0.72, [0, 0, 0.05]], [0.4, -0.7, 0.7, [0, 0, 0.05]], [-1.1, 2.6, 0.6, [0, 0, 0]]].map(([x, y, s, at]) => flat(turned(l, x, y, 0, s * 0.72, at)))); };
/** Five petals round a yellow eye, looking along +z. */
const bloom = (n = 5, cup = 0.5) => { const l = sheet([[0, 0, 0.05], [0.35, 0.05, 0.22, 0.02], [0.75, 0.02, 0.25, 0.04], [1, -0.10, 0.06]]), a = []; for (let i = 0; i < n; i++) a.push(flat(l.clone().rotateX(-cup).rotateZ(0).applyMatrix4(new THREE.Matrix4().makeRotationX(PI / 2)).rotateY(0).applyMatrix4(new THREE.Matrix4().makeRotationZ(i / n * TAU)))); return mergeGeometries(a); };
const LEAVES = {
  palm: () => feather(26, 0.30, 0.62, 0.013, 0.42), fern: () => feather(20, 0.20, 0.40, 0.020, 0.10), blade: () => sheet([[0, 0, 0.012], [0.3, 0.10, 0.030, -0.01], [0.65, 0.10, 0.026, -0.008], [1, -0.08, 0.002]]),
  broad: () => sheet([[0, 0, 0.012], [0.14, 0.05, 0.03, 0], [0.24, 0.09, 0.15, 0.03], [0.45, 0.13, 0.22, 0.05], [0.68, 0.10, 0.20, 0.06], [0.88, -0.01, 0.10, 0.03], [1, -0.12, 0.006]]), sprig, ivy: () => sheet([[0, 0, 0.05], [0.18, 0.05, 0.42, 0.10], [0.45, 0.07, 0.28, 0.05], [0.62, 0.05, 0.34, 0.08], [1, -0.06, 0.01]]), flower: () => bloom(6, 0.35), bell: () => bloom(5, 1.05),
};
const GEO = {};

// ---------------------------------------------------------------- the light
/** n: how many lamps. low, high: the gloom near the floor and under the roof. moon: GLSL for `float open(vec3 p)`, how much of the moon gets to a point. */
const lightOf = (n, { low, high, open, strong = 1.5 }) => /* glsl */`
  uniform vec4 lamp[${n}]; ${open}
  vec3 lamps(vec3 p, vec3 n){ float e=0.; for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-p; float l=dot(d,d); if(l<220.){ float far=1.-l/220.; e+=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*lamp[i].w*far*far/(1.+.18*l)*flick(float(i)*1.7); } } return vec3(1.,.60,.27)*e*1.9; }
  vec3 cold(vec3 p, vec3 n){ vec3 c=mix(vec3(${low}),vec3(${high}),clamp(p.y*.08,0.,1.))*(.86+.38*n.y); return 1.25*c*(1.+flash*1.3)+flash*vec3(.05,.10,.15); }
  vec3 moon(vec3 p){ return ${SILVER}*${f2(strong)}*open(p); }`;
const SHADE = `vec3 lit=cold(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*2.);
  float damp=(1.-smoothstep(.1,1.6,wp.y-1.1*n2(vec2(wp.x+wp.z,wp.y)*1.7)))*.75; diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.74,.44),damp);`;      // moss up to the knee
const LEAFY = `vec3 lit=cold(wp,N)*1.15+lamps(wp,N)*.8; { float f=dot(N,moonDir); lit+=moon(wp)*(max(f,0.)*1.05+max(-f,0.)*vec3(.55,1.0,.42)*.85)*(1.+flash*2.); vec3 V=normalize(cameraPosition-wp); lit+=moon(wp)*pow(max(0.,1.-abs(dot(N,V))),3.)*.35; }`;      // light comes through a leaf, and greener
/** A tiled path down the middle, worn flags at the sides, and grass outside. */
const floorOf = ({ path, half, round = null }) => `
  { vec2 q=wp.xz; float side=abs(q.x), wild=${round ? `smoothstep(${f2(round[2])},${f2(round[2] + 0.4)},length(q-vec2(${f2(round[0])},${f2(round[1])})))*step(${f2(round[1] - round[2] + 6)},q.y)+smoothstep(${f2(half)},${f2(half + 0.3)},side)*(1.-step(${f2(round[1] - round[2] + 6)},q.y))` : `smoothstep(${f2(half)},${f2(half + 0.3)},side)`};
    float r=${round ? `length(q-vec2(${f2(round[0])},${f2(round[1])}))` : '99.'}; vec2 d=vec2(q.x+q.y,q.x-q.y)*.85, c=floor(d), f=abs(fract(d)-.5), s=floor(q*2.2), sf=abs(fract(q*2.2)-.5); float on=${round ? `step(r,${f2(round[3])})+step(side,${f2(path)})*(1.-step(${f2(round[1] - round[2] + 4)},q.y))` : `step(side,${f2(path)})`}, rim=${round ? `smoothstep(.34,.30,abs(r-${f2(round[3])}))` : `smoothstep(.34,.30,abs(side-${f2(path)}))`};
    float ch=mod(c.x+c.y,2.), k=h2(c+3.); vec3 tile=mix(vec3(.80,.77,.66),mix(vec3(.16,.30,.27),vec3(.42,.17,.13),step(.72,k)),ch)*(.72+.45*h2(c)); tile*=mix(.35,1.,smoothstep(.5,.455,max(f.x,f.y))); float dot_=smoothstep(.17,.13,length(fract(d)-.5))*(1.-ch); tile=mix(tile,vec3(.42,.17,.13),dot_*.8);
    vec3 edge=mix(vec3(.13,.17,.16),vec3(.74,.70,.60),step(.5,fract(${round ? 'atan(q.x,q.y-' + f2(round[1]) + ')*r*.35' : 'q.y*.7'}))); float worn=n2(q*.8)*.6+n2(q*2.7)*.4, moss=smoothstep(.52,.74,n2(q*.45+7.)*.6+n2(q*1.9)*.4);
    vec3 base=diffuseColor.rgb*.8; base=mix(base,tile*.62*(.65+.7*worn)+diffuseColor.rgb*.10,clamp(on,0.,1.)*(1.-.6*moss)); base=mix(base,edge*.6,rim*(1.-wild)*(1.-.7*moss)); base=mix(base,vec3(.07,.15,.05)*(.5+worn),moss*.85); base=mix(base,vec3(.055,.12,.06)*(.4+1.2*n2(q*6.)),clamp(wild,0.,1.));
    float wet=smoothstep(.40,.75,n2(q*.6+3.))*(1.-moss)*(1.-clamp(wild,0.,1.)); vec3 V=normalize(cameraPosition-wp), R=reflect(-V,N); float gl=pow(max(0.,1.-V.y),2.); reflectedLight.indirectDiffuse+=base*lit*1.15*grime+moon(wp)*wet*(.045+.16*gl)+vec3(.05,.09,.11)*wet*gl; }`;

/** The shadow of the glazing bars: GLSL for how much light a grid of them lets by. h: how high the roof is there; each: [metres between ribs along z, bars across x]. */
export const barred = (h, [z, x], half = 99) => `float open(vec3 p){ if(p.y>${f2(h)}||abs(p.x)>${f2(half + 0.2)}) return 1.; vec3 q=p+moonDir*((${f2(h)}-p.y)/moonDir.y); float soft=.035+.010*(${f2(h)}-p.y); vec2 a=abs(fract(q.xz/vec2(${f2(x)},${f2(z)})+.5)-.5)*vec2(${f2(x)},${f2(z)}), b=abs(fract(q.z/${f2(z / 3)}+.5)-.5)*vec2(${f2(z / 3)}); float e=smoothstep(.03,.05+soft*2.,a.x)*smoothstep(.09,.12+soft*2.,a.y)*(.55+.45*smoothstep(0.,.02+soft,b.x)); float leaf=n2(q.xz*.55+vec2(time*.03,0.))*.65+n2(q.xz*1.9-vec2(0.,time*.05))*.35; return e*(.16+.84*smoothstep(.30,.56,leaf)); }`;

const GLASS = {
  vertexShader: 'attribute vec3 pane; varying vec3 w, n, id; varying vec2 u; void main(){ u=uv; id=pane; w=position; n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 w, n, id; varying vec2 u; uniform vec3 moonDir; uniform float flash, time;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float ns(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
    void main(){ vec3 V=normalize(w-cameraPosition), N=normalize(n); float f=pow(1.-abs(dot(V,N)),3.), k=max(0.,dot(V,moonDir)); vec2 m=u*id.xy;
      float streak=ns(vec2(m.x*5.+id.z*40.,m.y*.7))*.6+ns(m*2.3+id.z*9.)*.4, dirt=smoothstep(.35,.9,streak), e=min(min(u.x,1.-u.x)*id.x,min(u.y,1.-u.y)*id.y), moss=smoothstep(.16,.0,e-.10*ns(m*4.+id.z*7.))+smoothstep(.55,.0,m.y)*smoothstep(.4,.7,ns(m*3.+id.z))*.8;
      vec3 c=vec3(.050,.105,.115)*(.35+dirt)+(pow(k,5.)*.12+pow(k,40.)*.55)*vec3(.55,.80,.95)*(.35+dirt)+f*vec3(.10,.19,.23)+flash*vec3(.16,.30,.52)*(.3+dirt); float a=.10+.24*dirt+.35*f;
      vec2 q=u-.5; float sheen=smoothstep(.03,.0,abs(fract((q.x*.7+q.y)*1.1+id.z*5.)-.5)-.05)*.05; c+=sheen*vec3(.5,.8,.9);
      if(id.z>.86){ vec2 o=vec2(h(id.zz),h(id.zz+2.))*.6+.2, d=(u-o)*id.xy; float an=atan(d.x,d.y), l=length(d), s=floor(an*1.4), j=abs(fract(an*1.4)-.5+.12*sin(l*9.+s)); float px=max(length(fwidth(d)),.001), thin=clamp(.006/px,0.,1.), crack=smoothstep(max(.010,px)/(l+.05),.0,j)*smoothstep(1.4,.2,l)*thin+smoothstep(max(.012,px),.0,abs(l-.18-.05*sin(an*3.)))*thin; c+=crack*vec3(.30,.44,.50); a+=crack*.5; }
      c=mix(c,vec3(.018,.045,.018),clamp(moss,0.,1.)*.8); a=clamp(a+moss*.55,0.,.92); gl_FragColor=vec4(c,a); }`,
};

// ---------------------------------------------------------------- the houses
export class House extends Court {
  constructor(kit, solids, P, next, key, moon) { super(kit, solids, P, next, key, moon); this.leaves = {}; this.panes = []; this.briars = []; this.cressets = []; this.m = new THREE.Matrix4(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.q = new THREE.Quaternion(); }

  /** kind: one of LEAVES. up: how far its tip is raised, in radians. */
  leaf(kind, p, yaw, up, size, c, roll = 0, wide = 1) { const t = 0.75 + 0.5 * Math.random(); (this.leaves[kind] ??= []).push([new THREE.Matrix4().compose(p, this.q.setFromEuler(this.e.set(-up, yaw, roll, 'YXZ')), v3(size * wide, size, size)).clone(), c.map((x) => x * t)]); }

  // ---------------------------------------------------------------- iron and glass
  /** Glazes a line of points [x, y] from z0 to z1: glass between the points, a rib every `rib` metres and two thin bars between ribs. */
  glaze(line, z0, z1, { rib = 3, lost = 0.05, r = 0.10, thin = true } = {}) {
    const n = Math.round((z1 - z0) / rib), at = ([x, y], z) => v3(x, y, z), fine = 3;
    for (let i = 0; i <= n; i++) this.k.add(sweep(line.map((p) => at(p, z0 + i * rib)), r, v3(0, 0, 1), 6), PAINT, undefined, PLAIN2);
    if (thin) for (let i = 0; i < n * fine; i++) if (i % fine) this.k.add(sweep(line.map((p) => at(p, z0 + i * rib / fine)), 0.026, v3(0, 0, 1), 4), PAINT, undefined, PLAIN2);
    for (let j = 0; j < line.length; j++) if (j % 2 === 0 || j === line.length - 1) this.k.add(new THREE.BoxGeometry(0.07, 0.07, z1 - z0).translate(line[j][0], line[j][1], (z0 + z1) / 2), PAINT, undefined, PLAIN);
    for (let i = 0; i < n * fine; i++) for (let j = 0; j < line.length - 1; j++) { const a = line[j], b = line[j + 1], z = z0 + i * rib / fine, id = i * 31 + j * 7 + z0; if (rnd(id, 5) < lost) continue; this.pane(at(a, z), at(a, z + rib / fine), at(b, z + rib / fine), at(b, z), rnd(id, 6)); }
  }
  /** One pane, by its corners: bottom left, bottom right, top right, top left. */
  pane(a, b, c, d, id) { this.panes.push([a, b, c, d, id]); }

  /** The brick wall at one end of a house, cut to its roof. */
  gable(z, dir, roof, half, { deep = 1, way = DOOR, windows = [], lift = 0.12, tint = BRICK } = {}) {
    const F = frame(0, z, dir > 0 ? 0 : PI), s = new THREE.Shape(), W = half + 0.35; s.moveTo(-W, 0); if (way) { s.lineTo(-way.a, 0); for (const p of archPoints(0, way.a, way.spring, way.rise)) s.lineTo(p.x, p.y); s.lineTo(way.a, 0); } s.lineTo(W, 0); const n = 48; for (let i = 0; i <= n; i++) { const x = W - 2 * W * i / n; s.lineTo(x, roof(min(half - 0.02, abs(x))) + lift); } s.closePath();
    for (const [u, y, r] of windows) { const h = Array.from({ length: 20 }, (_, i) => new THREE.Vector2(u + cos(i / 20 * TAU) * r, y + sin(i / 20 * TAU) * r)); s.holes.push(new THREE.Path(h)); this.k.add(sweep([...trim(h, 0), v3(u + r, y, 0)], 0.13), PALE, F, SMOOTH); for (let i = 0; i < 4; i++) this.k.add(new THREE.CylinderGeometry(0.035, 0.035, r * 2, 5).rotateZ(i * PI / 4).translate(u, y, 0.35), PAINT, F, PLAIN); const g = (x, q) => v3(u + x, y + q, 0.4).applyMatrix4(F); this.pane(g(-r, -r), g(r, -r), g(r, r), g(-r, r), 0.4); }
    this.k.add(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false }), tint, F);
    if (way) { for (let i = 0; i < 3; i++) this.k.add(sweep([v3(-way.a - i * 0.34, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.34, way.spring, way.rise + i * 0.36), -i * 0.12), v3(way.a + i * 0.34, 0, -i * 0.12)], 0.19), i % 2 ? CLAY : PALE, F, SMOOTH); }
    const gap = way ? way.a + 0.6 : 0; for (const q of [-1, 1]) this.box(W - gap, 0.3, 0.5, q * (W + gap) / 2, 1.25, -0.02, PALE, F); return F;      // a band of stone along the wall, but not across the doorway
  }

  /** A slim iron column with brackets at its head. ways: the directions they reach in. */
  post(x, z, h, { r = 0.15, ways = [[1, 0], [-1, 0]], reach = 1.2, solid = true } = {}) {
    this.k.add(column(r, [[0, 2.3, 1], [0.12, 2.3, 1], [0.2, 1.7, 1], [0.7, 1.5, 1], [0.78, 1.8, 1], [0.86, 1.15, 0], [h * 0.45, 1, 0], [h * 0.45 + 0.05, 1.5, 1], [h * 0.45 + 0.15, 1.5, 1], [h * 0.45 + 0.2, 1, 0], [h - 0.6, 0.95, 0], [h - 0.5, 1.6, 1], [h - 0.42, 1.2, 1], [h - 0.12, 1.9, 0.5], [h, 2.2, 1], [h, 0, 1]], 8, 20).translate(x, 0, z), PAINT, undefined, SMOOTH2);
    for (const [a, b] of ways) { const q = (t) => v3(x + a * reach * (1 - cos(t * PI / 2)), h - 1.5 + 1.45 * sin(t * PI / 2), z + b * reach * (1 - cos(t * PI / 2))); this.k.add(sweep(Array.from({ length: 9 }, (_, i) => q(i / 8)), 0.045, v3(b, 0, -a), 5), PAINT, undefined, PLAIN2); this.k.add(new THREE.TorusGeometry(0.24, 0.028, 5, 18).rotateY(a ? 0 : PI / 2).translate(x + a * 0.34, h - 0.42, z + b * 0.34), PAINT, undefined, PLAIN2); this.k.add(new THREE.TorusGeometry(0.12, 0.024, 5, 14).rotateY(a ? 0 : PI / 2).translate(x + a * 0.68, h - 0.24, z + b * 0.68), PAINT, undefined, PLAIN2); }
    if (solid) this.solids.push([x, z, r * 1.8 + 0.5, h]);
  }
  /** Scrolls and spikes along the top of something, from u0 to u1 in a frame. */
  cresting(F, u0, u1, y) { const n = Math.round((u1 - u0) / 0.7), w = (u1 - u0) / n; for (let i = 0; i < n; i++) { const u = u0 + w * (i + 0.5); this.k.add(new THREE.TorusGeometry(0.17, 0.02, 4, 12).translate(u, y + 0.2, 0), PAINT, F, PLAIN2); this.k.add(new THREE.ConeGeometry(0.035, 0.42, 4).translate(u - w / 2, y + 0.26, 0), PAINT, F, PLAIN); } this.k.add(new THREE.BoxGeometry(u1 - u0, 0.05, 0.06).translate((u0 + u1) / 2, y + 0.02, 0), PAINT, F, PLAIN); }

  // ---------------------------------------------------------------- what grows
  /** A kerb with earth in it. h: how high; it can be stood on. */
  bed(x0, x1, z0, z1, h = 0.5, c = BRICK) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; this.solids.deck(x0, x1, 0, h, z0, z1); this.k.add(new THREE.BoxGeometry(w - 0.4, 0.1, d - 0.4).translate(x, h - 0.09, z), SOIL, undefined, PLAIN); for (const s of [-1, 1]) { this.k.add(new THREE.BoxGeometry(w, h, 0.24).translate(x, h / 2, z + s * (d / 2 - 0.12)), c); this.k.add(new THREE.BoxGeometry(0.24, h, d).translate(x + s * (w / 2 - 0.12), h / 2, z), c); this.k.add(new THREE.BoxGeometry(w + 0.12, 0.09, 0.36).translate(x, h, z + s * (d / 2 - 0.12)), PALE, undefined, PLAIN); this.k.add(new THREE.BoxGeometry(0.36, 0.09, d + 0.12).translate(x + s * (w / 2 - 0.12), h, z), PALE, undefined, PLAIN); } }
  /** Undergrowth of mixed kinds in a rectangle, n plants. */
  thicket(x0, x1, z0, z1, n, seed, { y = 0.45, tall = 1, bloom: glow = 0.3 } = {}) {
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * rnd(i, seed), z = z0 + (z1 - z0) * rnd(i, seed + 1), k = rnd(i, seed + 2), p = v3(x, y, z), s = (0.7 + 0.6 * rnd(i, seed + 3)) * tall;
      if (k < 0.42) this.tuft('fern', p, 9, 1.0 * s, 0.75, [GREEN.leaf, GREEN.palm, GREEN.lime][i % 3]); else if (k < 0.60) this.tuft('broad', p, 7, 1.35 * s, 0.95, [GREEN.deep, GREEN.blue, GREEN.leaf][i % 3]); else if (k < 0.80) this.tuft('blade', p, 16, 1.1 * s, 1.05, [GREEN.lime, GREEN.leaf][i % 2]); else this.shrub(x, y, z, 0.45 * s, 0.7 * s, i % 4 ? GREEN.deep : GREEN.wine);
      if (rnd(i, seed + 4) < glow) this.nightbloom(v3(x + 0.3 * sin(i), y, z + 0.3 * cos(i)), 0.7 + 0.8 * rnd(i, seed + 5), i);
    }
  }
  tuft(kind, p, n, size, up, c) { const a = rnd(p.x, p.z) * TAU; for (let i = 0; i < n; i++) this.leaf(kind, p, a + i * 2.4, up * (0.55 + 0.75 * rnd(i, p.x)), size * (0.7 + 0.5 * rnd(i, p.z)), c, (rnd(i, 3) - 0.5) * 0.5); }
  /** A stem with a few pale flowers that open at night. */
  nightbloom(p, h, id, c = [[0.75, 1.25, 1.5], [1.35, 0.62, 1.3], [1.2, 1.15, 0.85]][id % 3]) { const n = 2 + id % 3, top = v3(p.x + 0.12 * sin(id), p.y + h, p.z + 0.12 * cos(id)); this.k.add(sweep([p.clone(), v3(p.x, p.y + h * 0.5, p.z), top], 0.014, v3(1, 0, 0.2), 4), GREEN.deep, undefined, PLAIN2); for (let i = 0; i < n; i++) { const a = i * 2.1 + id, q = top.clone().add(v3(sin(a) * 0.1, -i * 0.16, cos(a) * 0.1)); this.leaf(id % 2 ? 'flower' : 'bell', q, a, 0.35 - 0.5 * (id % 2), 0.16 + 0.05 * rnd(i, id), c); } }
  shrub(x, y, z, r, h, c = GREEN.deep, n = Math.round(34 + 70 * r * h)) { this.k.add(new THREE.IcosahedronGeometry(1, 2).scale(r * 0.82, h * 0.82, r * 0.82).translate(x, y + h * 0.9, z), c.map((q) => q * 0.35), undefined, PLAIN); const s = 0.26 + 0.12 * r; for (let i = 0; i < n; i++) { const b = 1 - 2 * (i + 0.5) / n, a = i * 2.4, q = Math.sqrt(1 - b * b); this.leaf('sprig', v3(x + cos(a) * q * r * 0.86, y + h * 0.9 + b * h * 0.86, z + sin(a) * q * r * 0.86), PI / 2 - a, Math.asin(b) * 0.9 + 0.2, s * (0.8 + 0.5 * rnd(i, x)), c, rnd(i, z) * 6); } }
  /** An orange tree in a tub. */
  orange(x, z, h = 3.1, id = 0) {
    const w = 1.15; this.k.add(new THREE.BoxGeometry(w, 0.8, w).translate(x, 0.5, z), [0.32, 0.36, 0.33], undefined, PLAIN); for (const a of [-1, 1]) for (const b of [-1, 1]) { this.k.add(new THREE.BoxGeometry(0.14, 1.05, 0.14).translate(x + a * w / 2, 0.52, z + b * w / 2), PAINT, undefined, PLAIN); this.k.add(new THREE.SphereGeometry(0.1, 10, 8).translate(x + a * w / 2, 1.12, z + b * w / 2), PAINT, undefined, PLAIN2); } for (const y of [0.22, 0.8]) this.k.add(new THREE.BoxGeometry(w + 0.08, 0.07, w + 0.08).translate(x, y, z), RUST, undefined, PLAIN);
    this.k.add(new THREE.BoxGeometry(w - 0.16, 0.05, w - 0.16).translate(x, 0.9, z), SOIL, undefined, PLAIN); this.k.add(sweep([v3(x, 0.8, z), v3(x + 0.05, 1.5, z - 0.03), v3(x - 0.03, h - 0.4, z + 0.03)], 0.085, v3(1, 0, 0.1), 7), TRUNK, undefined, PLAIN2); const r = 0.95; this.shrub(x, h - r * 0.9, z, r, r, GREEN.leaf, 110);
    for (let i = 0; i < 9; i++) { const b = 0.6 - i * 0.17, a = i * 2.4 + id, q = Math.sqrt(max(0, 1 - b * b)); this.k.add(new THREE.IcosahedronGeometry(0.10, 2).translate(x + cos(a) * q * r * 1.08, h + b * r, z + sin(a) * q * r * 1.08), [1.35, 0.50, 0.06], undefined, PLAIN); } this.solids.push([x, z, 0.72 + 0.5, 1.15]);
  }
  /** A palm: tall with a ringed trunk. lean: how far its head stands from its foot. */
  palm(x, z, h, { r = 0.24, n = 17, size = 3.6, lean = [0, 0], c = GREEN.palm, solid = true, y = 0 } = {}) {
    const at = (t) => v3(x + lean[0] * t * t, y + h * t, z + lean[1] * t * t), pts = Array.from({ length: 13 }, (_, i) => at(i / 12)); this.k.add(sweep(pts, r, v3(1, 0, 0.1), 12), TRUNK, undefined, SMOOTH2); for (let i = 0; i < h * 2.4; i++) { const p = at((i + 0.4) / (h * 2.4)); this.k.add(new THREE.CylinderGeometry(r * 1.30, r * 0.98, 0.24, 9, 1, true).rotateY(i).translate(p.x, p.y, p.z), i % 2 ? TRUNK : TRUNK.map((q) => q * 0.7), undefined, PLAIN); }
    const top = at(1); this.k.add(new THREE.SphereGeometry(r * 1.7, 10, 8).scale(1, 1.3, 1).translate(top.x, top.y, top.z), TRUNK, undefined, PLAIN2); for (let i = 0; i < n; i++) { const t = i / n; this.leaf('palm', top.clone().add(v3(0, 0.25 - 0.3 * t, 0)), i * 2.4, 1.15 - 1.35 * t, size * (0.85 + 0.3 * rnd(i, x + z)), t > 0.86 ? GREEN.dry : c, (rnd(i, 9) - 0.5) * 0.6); }
    for (let i = 0; i < 9; i++) this.k.add(new THREE.IcosahedronGeometry(0.11, 1).translate(top.x + 0.35 * sin(i * 2.4), top.y - 0.35 - 0.05 * i, top.z + 0.35 * cos(i * 2.4)), [0.55, 0.28, 0.08], undefined, PLAIN); if (solid) this.solids.push([x, z, r + 0.15 + 0.5, h]);
  }
  /** Leaves of ivy along a line of points: round it if r > 0, hanging from it if not. */
  climb(pts, { r = 0.2, each = 5, size = 0.26, c = GREEN.deep, stem = 0.028, blooms = 0 } = {}) {
    if (stem) this.k.add(sweep(pts, stem, v3(0.3, 0.2, 1).normalize(), 5), VINE, undefined, PLAIN2); for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]), n = Math.ceil(l * each); for (let j = 0; j < n; j++) { const p = pts[i].clone().lerp(pts[i + 1], (j + Math.random()) / n), a = Math.random() * TAU; this.leaf('ivy', p.add(v3(sin(a) * r, 0, cos(a) * r)), a, -0.3 - 0.8 * Math.random(), size * (0.6 + 0.7 * Math.random()), j % 3 ? c : GREEN.leaf, (Math.random() - 0.5) * 1.4); if (Math.random() < blooms) this.leaf('flower', p.clone().add(v3(sin(a) * 0.12, 0, cos(a) * 0.12)), a, 0, 0.17, [1.1, 0.5, 1.2]); } }
  }
  /** Ivy that winds up a column. */
  wind(x, z, r, h, seed, o = {}) { const n = Math.ceil(h * 3); for (const q of [0, PI]) this.climb(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = q + seed + t * h * 1.3; return v3(x + cos(a) * r, t * h * (q ? 0.7 : 1), z + sin(a) * r); }), { r: 0.05, each: 6, size: 0.24, ...o }); }
  /** A creeper that hangs from the roof. */
  hang(x, y, z, long, seed, o = {}) { const n = 7; this.climb(Array.from({ length: n }, (_, i) => v3(x + 0.12 * sin(i * 1.3 + seed), y - long * i / (n - 1), z + 0.12 * cos(i * 1.7 + seed))), { r: 0.07, each: 8, size: 0.21, stem: 0.017, ...o }); }
  /** One that has pulled loose and hangs between two points. */
  swag(a, b, drop, o = {}) { const n = 12; this.climb(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = a.clone().lerp(b, t); p.y -= drop * 4 * t * (1 - t); return p; }), { r: 0.08, each: 7, size: 0.24, ...o }); }
  /** A bench of cast iron. */
  bench(x, z, yaw) { const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), add = (g) => this.k.add(g, PAINT, M, PLAIN2); for (const s of [-1, 1]) { add(sweep([v3(s * 0.9, 0, 0.3), v3(s * 0.9, 0.45, 0.22), v3(s * 0.9, 0.5, -0.2), v3(s * 0.9, 1.05, -0.36)], 0.035, v3(1, 0, 0), 5)); add(sweep([v3(s * 0.9, 0, -0.35), v3(s * 0.9, 0.5, -0.2)], 0.035, v3(1, 0, 0), 5)); add(new THREE.TorusGeometry(0.13, 0.022, 4, 14).rotateY(PI / 2).translate(s * 0.9, 0.68, 0.1)); } for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(1.8, 0.035, 0.07).translate(0, 0.5, -0.2 + i * 0.11)); for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(0.13, 0.018, 4, 14).rotateX(-0.28).translate(-0.78 + i * 0.26, 0.82, -0.30)); this.solids.push([x, z, 0.75 + 0.5, 0.5]); }

  /** Brambles across the way, from (x0, z0) to (x1, z1) along one axis. They burn. */
  briar(x0, z0, x1, z1, h = 3.3, thick = 1.5) { this.briars.push([x0, z0, x1, z1, h, thick]); }
  cresset(x, z) { this.cressets.push([x, z]); }

  // ---------------------------------------------------------------- the end of the work
  finish({ light, path, moonSize = 0, round = null, out = 58, z0 = this.P.south - 1, z1 = this.next ? this.next - 1 : this.P.north }) {
    const { shared, group, P } = this, L = lightOf(this.lamps.length, light), mat = (tex, shade, ground, tag = '') => litStone(shared, tex, { key: `glasshouse-${this.key}${tag}`, light: L, shade, ground }); this.wood = mat(this.cut, SHADE); for (const m of this.k.build(this.wood)) group.add(m);
    const g = new THREE.PlaneGeometry(out * 2, z1 - z0).rotateX(-PI / 2).translate(0, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6); const f = new THREE.Mesh(g, mat(this.flags, SHADE.split('float damp')[0], floorOf({ path, half: P.half, round }))); f.material.color.setRGB(1.9, 1.9, 1.9); f.receiveShadow = true; group.add(f);
    // leaves
    const green = mat({}, LEAFY, null, '-leaf'), base = green.onBeforeCompile; green.side = THREE.DoubleSide; green.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('varying vec3 wp;', 'varying vec3 wp; uniform float time;').replace('wp=(modelMatrix*vec4(position,1.)).xyz;', '{ vec3 o=instanceMatrix[3].xyz; float k=position.z*position.z; transformed.y+=(sin(time*1.1+o.x*1.7+o.z*.9)*.035+sin(time*2.7+o.z*3.1)*.012)*k; transformed.x+=sin(time*.9+o.z*1.3+o.x)*.03*k; wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; }'); };
    for (const [kind, list] of Object.entries(this.leaves)) { GEO[kind] ??= LEAVES[kind](); const zones = new Map(); for (const l of list) { const z = Math.floor((l[0].elements[14] - P.south) / 22); if (!zones.has(z)) zones.set(z, []); zones.get(z).push(l); } for (const part of zones.values()) { const m = new THREE.InstancedMesh(GEO[kind].clone(), green, part.length), c = new THREE.Color(); part.forEach(([M, k], i) => { m.setMatrixAt(i, M); m.setColorAt(i, c.setRGB(...k)); }); m.computeBoundingSphere(); group.add(m); } } this.leaves = null;
    // glass
    { const pos = [], uv = [], id = [], nor = [], idx = [], n = v3(0, 0, 0), t = v3(0, 0, 0); for (const [a, b, c, d, k] of this.panes) { const o = pos.length / 3, w = a.distanceTo(b), h = a.distanceTo(d); n.subVectors(b, a).cross(t.subVectors(d, a)).normalize(); for (const [q, u, v] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]]) { pos.push(q.x, q.y, q.z); uv.push(u, v); id.push(w, h, k); nor.push(n.x, n.y, n.z); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('pane', new THREE.Float32BufferAttribute(id, 3)); G.setIndex(idx); const m = new THREE.Mesh(G, new THREE.ShaderMaterial({ ...GLASS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { moonDir: shared.moonDir, flash: shared.flash, time: shared.time } })); m.renderOrder = 1.5; group.add(m); this.panes = null; }
    if (this.beams.length) group.add(beamMesh(this.beams, shared)); if (this.flames.length) group.add(flameMesh(this.flames, shared, this.px)); if (this.falls.length) group.add(this._falls()); if (moonSize) group.add(this._sky(moonSize)); if (this.extra.length) group.add(...this.extra);
    this.briars = this.briars.map((b, i) => new Briar(group, this.solids, () => mat({}, LEAFY, null, '-briar'), b, i)); this.cressets = this.cressets.map((c) => new Cresset(group, this.solids, this.wood, this.shared, this.px, c));
    group.traverse((o) => { if (!o.userData.moves) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }
  /** For World and main.js: once a frame while the owl is here. */
  live(dt, hero, fx, play) { this.play = play; for (const b of this.briars) b.update(dt, hero, fx, play); for (const c of this.cressets) c.update(dt, fx, play); this.hush = (this.hush ?? 2) - dt; if (this.hush < 0) { this.hush = 2.5 + Math.random() * 5; const a = Math.random() * TAU; play('rustle', v3(hero.position.x + sin(a) * 7, 1, hero.position.z + cos(a) * 7), { gain: 0.35, rate: 0.7 }); } }
  /** The fire baskets that are alight, for the moths. */
  get lures() { return this.cressets.filter((c) => c.lit > 0.2); }

  /** Shafts of moonlight through the roof at some places along the house. */
  shafts(list, h) { for (const [x, z, w = 1.6] of list) for (const t of [0, PI / 2]) this.beams.push({ a: v3(x - w * cos(t), h, z - w * sin(t)), b: v3(x + w * cos(t), h, z + w * sin(t)), dir: this.moonAt, len: h / this.moonAt.y, c: [0.10, 0.20, 0.26] }); }
  /** A row of bare trees and clipped hedges out in the park, seen through the glass. */
  park(x, z0, z1, seed) { for (let z = z0; z < z1; z += 9) { const s = rnd(z, seed), side = z % 2 ? 1 : -1; this.tree(side * (x + 6 + 9 * s), z + 3 * s, 8 + 6 * rnd(z, seed + 1), z + seed); this.tree(-side * (x + 9 + 8 * s), z + 5 * s, 7 + 6 * rnd(z, seed + 2), z + seed + 5); } for (const s of [-1, 1]) for (let z = z0; z < z1; z += 6) { const h = 1.6 + 0.8 * rnd(z, s); this.k.add(new THREE.BoxGeometry(1.6, h, 5.2).translate(s * (x + 4.5), h / 2, z + 3), [0.05, 0.10, 0.06], undefined, PLAIN); this.k.add(new THREE.SphereGeometry(0.9, 10, 8).translate(s * (x + 4.5), h + 0.5, z + 5.8), [0.05, 0.10, 0.06], undefined, PLAIN); } }
}
export const PLAIN2 = { box: false, scale: 0.02 }, SMOOTH2 = { box: false, scale: 0.02 };
export { FAR, PLAIN, SMOOTH, arc };

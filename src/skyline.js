import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { v3, rnd } from './masonry.js';

/**
 * The towers that stand in the cloud round the top of the bell tower: far off, never reached, and drawn with one material of their own.
 * Each is a shaft of coursed stone, round, eight-sided or square, with string courses, windows with frames and bars, a parapet on corbels, a slate roof with dormers and a finial. Some have a gallery of arches, a clock, a turret on their shoulder, or a wall with battlements across to a neighbour.
 */
const TAU = Math.PI * 2, STONE = 0, SLATE = 1, TRIM = 2, GOLD = 3, LIT = 4, DARK = 5, DIAL = 6, FLAG = 7, CLOUD = -10;      // what a piece is made of, for the shader; and how high the cloud lies

/** Gathers the pieces. turn, x, z: where the tower stands, facing the belfry. */
class Pile {
  constructor() { this.list = []; this.at = new THREE.Matrix4(); this.id = 0; }
  stand(x, z, id) { this.at.makeRotationY(Math.atan2(-x, -z)).setPosition(x, 0, z); this.id = id; return this; }
  /** wide, high: how many metres the picture on it runs, for shapes that have one of their own; boxes find it themselves. */
  put(geo, kind, wide = 0, high = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, N = p.count;
    for (let i = 0; i < N; i++) if (wide) uv.setXY(i, uv.getX(i) * wide, uv.getY(i) * high); else { const X = Math.abs(n.getX(i)), Y = Math.abs(n.getY(i)), Z = Math.abs(n.getZ(i)); uv.setXY(i, X > Z && X > Y ? p.getZ(i) : p.getX(i), Y > X && Y > Z ? p.getZ(i) : p.getY(i)); }
    g.setAttribute('kind', new THREE.Float32BufferAttribute(Array.from({ length: N * 2 }, (_, i) => (i % 2 ? this.id : kind)), 2)); g.applyMatrix4(this.at); this.list.push(g);
  }
  box(w, h, d, x, y, z, a = 0, kind = STONE) { this.put(new THREE.BoxGeometry(w, h, d).translate(x, y, z).rotateY(a), kind); }
  /** A wall that goes round, from y0 to y1, with n sides. */
  ring(r0, r1, y0, y1, n, kind = STONE, open = true, x = 0, z = 0) { this.put(facets(new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1, open), n).rotateY(Math.PI / n).translate(x, (y0 + y1) / 2, z), kind, Math.round(r1 * TAU), y1 - y0); }
  /** A roof that flares at the foot. */
  roof(r, y, h, n, x = 0, z = 0) {
    this.put(facets(new THREE.LatheGeometry([[r * 1.16, 0], [r * 0.88, h * 0.13], [r * 0.60, h * 0.36], [r * 0.30, h * 0.66], [0.03, h]].map(([a, b]) => new THREE.Vector2(a, b)), n), n).rotateY(Math.PI / n).translate(x, y, z), SLATE, Math.round(r * TAU * 1.2), h * 1.1); this.ring(r * 1.16, r * 1.18, y - 0.10, y + 0.02, n, TRIM, false, x, z);
    this.put(new THREE.CylinderGeometry(0.03, 0.07, r * 0.9, 5).translate(x, y + h + r * 0.35, z), GOLD); this.put(new THREE.SphereGeometry(0.10 + r * 0.06, 8, 6).translate(x, y + h + r * 0.10, z), GOLD);
  }
  /** An arched window with its frame, on a wall d from the middle, looking out at angle a. lean: how much further out it stands. */
  window(w, h, y, d, a, lit) {
    const arch = (k) => { const s = new THREE.Shape(), b = w / 2 + k, t = h - w * 0.55; s.moveTo(-b, -k); s.lineTo(b, -k); s.lineTo(b, t); s.quadraticCurveTo(b, t + w * 0.45 + k, 0, h + k * 1.5); s.quadraticCurveTo(-b, t + w * 0.45 + k, -b, t); return s; }, pane = new THREE.ShapeGeometry(arch(0), 4), uv = pane.attributes.uv, p = pane.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
    const frame = arch(w * 0.24); frame.holes.push(arch(0)); this.put(new THREE.ExtrudeGeometry(frame, { depth: 0.16, bevelEnabled: false, curveSegments: 4 }).translate(0, y, d - 0.04).rotateY(a), TRIM); this.put(pane.translate(0, y, d + 0.02).rotateY(a), lit ? LIT : DARK, 1, 1); this.box(w * 1.8, 0.14, 0.34, 0, y - w * 0.24, d + 0.08, a, TRIM);
  }
  mesh(uniforms) { return new THREE.Mesh(mergeGeometries(this.list.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'kind'].includes(k)) g.deleteAttribute(k); return g; })), new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT })); }
}
/** Round walls stay smooth; those with few sides get an edge at each corner. */
const facets = (g, n) => { if (n > 10) return g; const q = g.toNonIndexed(); q.computeVertexNormals(); return q; };

function tower(P, x, z, r, top, seed, { sides = 14, stage = false, dial = false, shoulder = false } = {}) {
  const R = (k) => rnd(seed * 7 + k, 11), flat = sides > 10 ? 1 : Math.cos(Math.PI / sides), d = r * flat, faces = sides > 10 ? [-1.25, -0.62, 0, 0.62, 1.25] : sides === 8 ? [-Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4, Math.PI / 2] : [-Math.PI / 2, 0, Math.PI / 2], foot = CLOUD - 8, tall = 1.5 + r * 0.35; P.stand(x, z, seed);
  P.ring(r, r, foot, top, sides); const step = 3.4 + R(1) * 1.2;
  // string courses, and between them the windows
  for (let y = top - 1.1 - (stage ? tall + 1.2 : 0), i = 0; y > CLOUD - 1; y -= step, i++) {
    P.ring(r * 1.07, r * 1.07, y - 0.13, y + 0.13, sides, TRIM, false); faces.forEach((a, j) => { if (R(20 + i * 7 + j) < 0.62) P.window(0.42 + r * 0.10, 1.15 + r * 0.22, y - step * 0.72, d, a, R(60 + i * 7 + j) < 0.45); });
  }
  if (sides === 4) for (const s of [-1, 1]) for (const q of [-1, 1]) for (const [w, a, b] of [[0.62, foot, top - 4.5], [0.44, top - 4.5, top - 0.4]]) { P.box(w * r * 0.6, b - a, w * r * 0.6, s * d, (a + b) / 2, q * d); P.put(facets(new THREE.ConeGeometry(w * r * 0.45, 0.8, 4).toNonIndexed(), 4).rotateY(Math.PI / 4).translate(s * d, b + 0.4, q * d), SLATE, 2, 1); }      // buttresses up the corners
  if (sides === 8) for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; P.box(0.24, top - foot, 0.24, 0, (top + foot) / 2, r, a, TRIM); }
  if (stage) faces.forEach((a, j) => { P.window(0.7 + r * 0.18, tall, top - tall - 0.8, d, a, R(3) < 0.7 || j === 2); });      // the gallery under the roof
  if (dial) { P.put(new THREE.CircleGeometry(r * 0.62, 28).translate(0, top - r * 0.95, d + 0.16), DIAL, 1, 1); P.put(new THREE.TorusGeometry(r * 0.64, 0.10, 6, 28).translate(0, top - r * 0.95, d + 0.16), GOLD); }
  // the parapet, on corbels
  const n = sides > 10 ? 16 : sides * 2, w = r * 1.22, e = w * flat; P.ring(r, w, top - 0.55, top, sides, TRIM); P.ring(w, w, top, top + 0.62, sides, STONE, false); for (let i = 0; i < n; i++) { const a = i / n * TAU + (sides > 10 ? 0 : Math.PI / n), b = Math.max(-1, Math.min(1, Math.cos(a))), o = sides > 10 ? e : e / Math.cos(((a + Math.PI / sides) % (TAU / sides)) - Math.PI / sides); if (b < -0.5) continue; P.box(w * TAU / n * 0.52, 0.55, 0.30, 0, top + 0.88, o - 0.13, a); P.box(0.20, 0.50, 0.34, 0, top - 0.36, r * (o / e) * flat + 0.16, a, TRIM); }
  // the roof, set back behind it
  const h = r * (2.9 + R(5) * 1.5), foot2 = top + 0.62; P.ring(r * 0.94, r * 0.94, foot2, foot2 + 0.7, sides, STONE); P.roof(r * 0.95, foot2 + 0.7, h, sides);
  if (r > 1.6) for (const a of sides === 4 ? [0, Math.PI / 2] : [-0.78, 0.78]) { const y = foot2 + 0.7 + h * 0.16, o = r * 0.66 * (sides === 4 ? 0.86 : 1); P.box(0.72, 0.95, 0.8, 0, y + 0.35, o, a, TRIM); P.put(facets(new THREE.ConeGeometry(0.72, 0.85, 4).toNonIndexed(), 4).rotateY(Math.PI / 4).translate(0, y + 1.24, o).rotateY(a), SLATE, 3, 1); P.window(0.34, 0.62, y + 0.06, o + 0.41, a, R(9 + a) < 0.7); }
  if (R(6) < 0.4) P.put(new THREE.PlaneGeometry(r * 0.95, r * 0.42, 5, 1).translate(r * 0.5, foot2 + 0.7 + h + r * 0.55, 0), FLAG, 1, 1);
  if (shoulder) { const s = R(7) < 0.5 ? -1 : 1, X = s * d * 0.98, Z = d * 0.55, q = r * 0.40, y = top - 3.4 - R(8) * 1.5, t = y + 3.8; P.put(new THREE.ConeGeometry(q, 1.8, 10).rotateX(Math.PI).translate(X, y - 0.9, Z), TRIM, 4, 2); P.ring(q, q, y, t, 12, STONE, true, X, Z); P.ring(q * 1.15, q * 1.15, y - 0.1, y + 0.1, 12, TRIM, false, X, Z); P.roof(q, t, q * 4.2, 12, X, Z); const at = P.at; P.at = at.clone().multiply(new THREE.Matrix4().makeTranslation(X, 0, Z)); P.window(0.30, 0.85, y + 1.6, q, s * 0.3, true); P.at = at; }
}

/** A wall on arches from one tower to another, with battlements along it. */
function bridge(P, a, b, y) {
  const d = v3(b[0] - a[0], 0, b[1] - a[1]), L = d.length(), n = Math.max(1, Math.round((L - 2) / 3.4)), w = L / n, s = new THREE.Shape(), F = Math.atan2(-d.z, d.x); s.moveTo(0, CLOUD - 6); s.lineTo(0, y); s.lineTo(L, y); s.lineTo(L, CLOUD - 6);
  for (let i = n - 1; i >= 0; i--) { const l = i * w + 0.45, r = (i + 1) * w - 0.45, m = (l + r) / 2, t = y - 2.6; s.lineTo(r, CLOUD - 6); s.lineTo(r, t); s.quadraticCurveTo(r, t + 1.1, m, t + 1.75); s.quadraticCurveTo(l, t + 1.1, l, t); s.lineTo(l, CLOUD - 6); } s.closePath();
  P.at.makeRotationY(F).setPosition(a[0], 0, a[1]); P.id = 40; P.put(new THREE.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.65), STONE); for (const q of [-1, 1]) { P.box(L, 0.18, 0.22, L / 2, y - 0.1, q * 0.72, 0, TRIM); P.box(L, 0.45, 0.22, L / 2, y + 0.2, q * 0.6); for (let i = 0.6; i < L; i += 1.25) P.box(0.62, 0.42, 0.22, i, y + 0.62, q * 0.6); }
}

export function skyline(uniforms) {
  const P = new Pile(), all = [], polar = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  // nine castles in a ring, a tall tower in each and smaller ones about its feet; and lone towers further out
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.34 + 0.24 * (rnd(i, 1) - 0.5), far = 42 + 24 * rnd(i, 2), [x, z] = polar(a, far), r = 2.1 + 1.1 * rnd(i, 4), top = 3 + 9 * rnd(i, 3) + (far - 42) * 0.16, sides = [14, 4, 8][i % 3]; tower(P, x, z, r, top, i + 1, { sides, stage: i % 2 === 0, dial: i % 4 === 1, shoulder: i % 3 !== 1 });
    for (let j = 0; j < 1 + i % 2; j++) { const s = j ? -1 : 1, [X, Z] = polar(a + s * (8 + 3 * rnd(i, 6 + j)) / far, far + 5 * (rnd(i, 8 + j) - 0.3)), t = Math.min(top - 3.5, 1.5 + 4 * rnd(i, 10 + j)), q = 1.25 + 0.5 * rnd(i, 12 + j); tower(P, X, Z, q, t, 20 + i * 2 + j, { sides: [8, 14][(i + j) % 2], stage: j === 0 }); all.push([[x, z], [X, Z], t - 2.2]); }
  }
  for (const [a, b, y] of all) bridge(P, a, b, y);
  for (let i = 0; i < 9; i++) { const [x, z] = polar((i + 0.5) / 9 * TAU + 0.34, 82 + 22 * rnd(i, 14)); tower(P, x, z, 2.2 + 1.6 * rnd(i, 15), 6 + 12 * rnd(i, 16), 50 + i, { sides: [8, 14, 4][i % 3], stage: i % 2 === 1 }); }
  return P.mesh(uniforms);
}

const VERTEX = 'attribute vec2 kind; varying vec2 q,k; varying vec3 N,wp; varying float d; void main(){ q=uv; k=kind; N=normal; wp=position; vec4 m=modelViewMatrix*vec4(position,1.); d=length(m.xyz); gl_Position=projectionMatrix*m; }';
const FRAGMENT = /* glsl */`
  varying vec2 q,k; varying vec3 N,wp; varying float d; uniform float time,dawn,flash;
  float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); }
  float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  void main(){
    float kind=floor(k.x+.5), id=floor(k.y+.5); vec3 n=normalize(N), c, glow=vec3(0.); float px=max(fwidth(q.x),fwidth(q.y));
    if(kind<.5||(kind>1.5&&kind<2.5)){      // stone in courses, and dressed stone
      float t=step(.5,kind), row=floor(q.y/.46), u=q.x/.95+h2(vec2(row,3.)), e=min(min(fract(u),1.-fract(u))*.95,min(fract(q.y/.46),1.-fract(q.y/.46))*.46), one=h2(vec2(floor(u),row)+id), fade=smoothstep(.30,.05,px);
      c=mix(vec3(.40,.37,.40),vec3(.58,.54,.55),t)*mix(1.,.72+.50*one,fade*(1.-t*.6)); c*=mix(1.,.45+.55*smoothstep(.0,.045+px,e),fade*(1.-t)); float run=n2(vec2(q.x*1.7+id,q.y*.16)); c*=.70+.55*run; c=mix(c,c*vec3(.70,.95,.78),.5*smoothstep(.55,.8,n2(q*.7+id)));
    } else if(kind<1.5){ float row=floor(q.y/.34), u=q.x/.42+.5*mod(row,2.), f=fract(q.y/.34), fade=smoothstep(.22,.04,px); vec3 tint=mod(id,3.)<.5?vec3(.16,.34,.30):mod(id,3.)<1.5?vec3(.24,.25,.36):vec3(.34,.20,.19); c=tint*mix(1.,(.62+.62*h2(vec2(floor(u),row)+id))*(.55+.45*smoothstep(.0,.35,f))*(.6+.4*smoothstep(.0,.12,min(fract(u),1.-fract(u)))),fade); }
    else if(kind<3.5) c=vec3(.95,.62,.24);
    else if(kind<5.5){ float bar=min(smoothstep(.03,.07,abs(q.x-.5)),smoothstep(.02,.05,abs(fract(q.y*3.)-.5))); c=vec3(.05,.06,.10); if(kind<4.5) glow=mix(vec3(1.7,.72,.20),vec3(2.,1.15,.45),1.-abs(q.y-.45)*1.6)*mix(1.,bar,smoothstep(.16,.03,px))*(.85+.15*sin(time*2.3+id*5.+wp.y*3.))*mix(1.,.30,dawn); }
    else if(kind<6.5){ vec2 p=q*2.-1.; float l=length(p), a=atan(p.x,p.y), tick=step(.72,l)*step(l,.92)*step(abs(fract(a/.5235988+.5)-.5)*.5235988*l,.05), m=time*.02, w=time*.24; float hand=min(length(p-vec2(sin(w),cos(w))*clamp(dot(p,vec2(sin(w),cos(w))),0.,.74)),length(p-vec2(sin(m),cos(m))*clamp(dot(p,vec2(sin(m),cos(m))),0.,.48))-.02); c=vec3(.5,.45,.36); glow=vec3(1.25,.95,.55)*(1.-.45*l)*(1.-.92*max(tick,smoothstep(.06,.03,hand)))*mix(1.,.35,dawn); }
    else c=mod(id,2.)<.5?vec3(.55,.08,.10):vec3(.12,.22,.50);
    // the moon by night and the sun by day, and the light of the cloud from below
    float moon=max(0.,dot(n,normalize(vec3(-.75,.50,.45)))), rim=max(0.,dot(n,normalize(vec3(.6,.1,-.5)))), sun=max(0.,dot(n,normalize(vec3(.75,.3,.45))));
    vec3 night=vec3(.050,.068,.135)*(.75+.35*n.y)+vec3(.20,.30,.52)*moon+vec3(.080,.045,.075)*rim+vec3(.03,.05,.10)*smoothstep(4.,-9.,wp.y), day=vec3(.62,.50,.56)+vec3(1.5,.92,.52)*sun; c=c*mix(night,day,dawn)+glow; c+=vec3(.3,.4,.6)*flash*.12;
    vec3 haze=mix(vec3(.045,.066,.125),vec3(.95,.64,.52),dawn); float f=exp(-max(0.,d-20.)*mix(.0105,.014,dawn)); f*=mix(.15,1.,smoothstep(-10.5,-3.,wp.y)); gl_FragColor=vec4(mix(haze,c,f),1.);
  }`;

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc } from '../glass.js';
import { Mason, frame, archPoints, slab, sweep, trim, v3, column, rnd, STONE, PALE } from '../masonry.js';
import { DOOR } from '../doors.js';
import { beamMesh, flameMesh, litStone } from '../glow.js';
import { bell, hoops } from '../bell.js';
import { Bronze, Pours, bankOf, fallMesh, hotMesh, emberMesh, NOISE, LEVEL, BANK } from './bronze.js';

/** What the four rooms of the foundry are put together from: sooty brick, black iron, and the light that the bronze throws on both. */
export const BRICK = [0.44, 0.27, 0.22], SOOT = [0.19, 0.155, 0.16], ASH = [0.52, 0.46, 0.44], BLACK = [0.060, 0.058, 0.068], RUST = [0.24, 0.105, 0.05], CAST = [0.52, 0.28, 0.095], DULL = [0.25, 0.14, 0.06], GILT = [0.80, 0.50, 0.16], CLAY = [0.50, 0.33, 0.24], VERD = [0.12, 0.27, 0.22];
export const FAR = 60, PLAIN = { scale: 0.02 }, SMOOTH = { box: false }, { PI } = Math, TAU = PI * 2;
const f2 = (x) => x.toFixed(2);

/**
 * n: how many lamps. rivers: [x0, x1, z0, z1], where bronze lies open and lights the room from below. low, high: colour of the gloom near the floor and under the roof.
 * moon: GLSL for `vec3 moon(vec3 p)`, the moonlight that gets to a point. glare: how strong the light of the rivers is.
 */
const lightOf = (n, rivers, bank, { low, high, moon = 'vec3 moon(vec3 p){ return vec3(0.); }', glare = 1 }) => /* glsl */`
  uniform vec4 lamp[${n}]; ${moon} ${bank}
  const vec4 RIVER[${rivers.length}]=vec4[${rivers.length}](${rivers.map((r) => `vec4(${r.map(f2).join(',')})`).join(',')});
  vec3 lamps(vec3 p, vec3 n){ float e=0.; for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-p; float l=dot(d,d); if(l<289.){ float far=1.-l/289.; e+=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*lamp[i].w*far*far/(1.+.15*l)*flick(float(i)*1.7); } } return vec3(1.,.58,.26)*e*1.15; }
  vec3 pours(vec3 p, vec3 n){ float e=0.; for(int i=0;i<${rivers.length};i++){ vec4 r=RIVER[i]; vec2 c=mix(clamp(p.xz,r.xz,r.yw),.5*(r.xz+r.yw),.10); vec3 d=vec3(c.x-p.x,-.3-p.y,c.y-p.z); float l=dot(d,d); if(l<400.){ float far=1.-l/400.; e+=max(0.,dot(n,d)*inversesqrt(l+.02)*.80+.20)*far*far/(1.+.085*l); } }
    e=1.-exp(-e*1.15); float roll=.80+.45*n2(p.xz*.55+vec2(time*.35,-time*.27)+p.y*.3); return vec3(1.02,.31,.070)*e*roll*${f2(glare)}; }
  vec3 gloom(vec3 p, vec3 n){ vec3 c=mix(vec3(${low}),vec3(${high}),clamp(p.y*.07,0.,1.))*(.72+.42*n.y); return c*(1.+flash*1.6)+flash*vec3(.03,.08,.15); }`;
const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N)+pours(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*2.);';
/** Flags with iron let in at their edges, worn and sooty. plan: GLSL that may raise `line`, 0..1, where there is brass, or `pit`, where there is sand. */
const FLOOR = (plan) => /* glsl */`
  vec2 q=wp.xz; float in_=-bank(q), px=fwidth(q.x)+fwidth(q.y)+.006, line=0., pit=0.; ${plan}
  float soot=n2(q*.33)*.6+n2(q*1.4)*.4, worn=n2(q*9.); vec3 base=diffuseColor.rgb*vec3(.80,.66,.62)*(.42+.62*soot);
  base=mix(base,vec3(.21,.135,.10)*(.6+.8*n2(q*13.)*.6+.35*n2(q*31.)),pit); base=mix(base,vec3(.72,.42,.13)*(.7+.5*worn),line*.85);
  float lip=smoothstep(.36+px,.36,in_), stud=smoothstep(.055+px,.055,length(vec2(in_-.18,(fract((q.x+q.y)*1.1)-.5)/1.1)*vec2(1.,.75))); base=mix(base,vec3(.075,.070,.078)*(.7+.7*worn)+stud*vec3(.10,.085,.075),lip);
  float cinder=smoothstep(.80,.97,n2(q*17.))*smoothstep(1.7,.2,in_); reflectedLight.indirectDiffuse+=base*lit*1.45*grime+vec3(1.4,.35,.04)*cinder*(.35+.35*sin(time*2.+q.x*9.+q.y*7.));
  vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(vec3((n2(q*3.)-.5)*.10,1.,(n2(q*3.+9.)-.5)*.10))); float fres=.05+.55*pow(1.-max(0.,-V.y),4.), gloss=.35+.9*lip+.8*line+.5*smoothstep(.55,.35,soot); reflectedLight.directDiffuse+=(pours(wp+R*3.5,-R)*1.3+moon(wp)*.12)*fres*gloss*(1.-.8*pit);`;

/** Cast metal that stands in a room: lit like the walls, and with the rivers and lamps mirrored in it. */
function metalOf(shared, n, light) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.46, envMapIntensity: 0.55, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp; uniform float time, flash; uniform vec3 moonDir; ${NOISE} float flick(float id){ return .86+.09*sin(time*7.3+id*3.1)+.07*sin(time*13.1+id*1.7); } ${light}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n float worn=n2(wp.xz*2.3+wp.y*1.9)*.6+n2(wp.xy*7.+wp.z*5.)*.4; diffuseColor.rgb*=.55+.8*worn;')
      .replace('#include <opaque_fragment>', `{ vec3 N=inverseTransformDirection(normal,viewMatrix), V=normalize(wp-cameraPosition), R=reflect(V,normalize(N+.12*(worn-.5))); float f=pow(1.-clamp(-dot(N,V),0.,1.),4.);
        vec3 lit=gloom(wp,N)+lamps(wp,N)+pours(wp,N)+moon(wp)*max(0.,dot(N,moonDir)), see=gloom(wp+R*4.,-R)*1.2+pours(wp+R*4.,-R)*2.2+vec3(.05,.11,.22)*smoothstep(.1,.9,R.y); for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-wp; float l=length(d), k=dot(R,d)/l; if(k>.8&&l<16.) see+=vec3(1.9,1.0,.40)*min(1.,lamp[i].w*.3)*pow(k,26.)*(1.-l/16.); }
        outgoingLight+=diffuseColor.rgb*lit*.34+(diffuseColor.rgb*.72+.012+.18*f)*see*(.45+.6*worn); }
      #include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => `forge-metal-${n}-${light.length}`; return m;
}

/** Gathers cast pieces and merges them by zone. */
class Pile {
  constructor(zoneOf) { this.zoneOf = zoneOf; this.zones = new Map(); }
  add(geo, colour, m = null) { const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); const p = g.attributes.position, o = new THREE.BufferGeometry(), c = new Float32Array(p.count * 3); let z = 0; for (let i = 0; i < p.count; i++) { c.set(colour, i * 3); z += p.getZ(i); } o.setAttribute('position', p); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); const zone = this.zoneOf(z / p.count); if (!this.zones.has(zone)) this.zones.set(zone, []); this.zones.get(zone).push(o); }
  build(material) { return [...this.zones.values()].map((l) => { const m = new THREE.Mesh(mergeGeometries(l), material); m.receiveShadow = true; return m; }); }
}

/** GLSL: how open a pointed arch is at (u, y), 0..1. */
export const ARCH = 'float archway(float u, float y, float a, float spring, float rise){ u=abs(u); if(u>=a||y<0.) return 0.; float c=(rise*rise-a*a)/(2.*a); return smoothstep(-.25,.25,spring+sqrt(max(0.,(a+c)*(a+c)-(u+c)*(u+c)))-y)*smoothstep(0.,.12,a-u); }';
const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const spun = (pts, seg = 24) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);

export class Hall {
  /** P: { south, north, half }. moon: where it stands. */
  constructor(kit, solids, P, key, moon) {
    Object.assign(this, { P, key, solids, cut: kit.cut, flags: kit.flags, floors: [], discs: [], beams: [], flames: [], falls: [], hot: [], panes: [], extra: [] }); this.px = { value: 1 }; this.centre = { value: v3(0, 0, P.south) }; this.group = new THREE.Group(); kit.scene.add(this.group);
    this.shared = { ...kit.shared, moonDir: { value: moon }, lamp: { value: [] } }; this.lamps = this.shared.lamp.value; const zone = (z) => Math.floor((z - P.south) / 24); this.k = new Mason(zone); this.b = new Pile(zone); this.turning = [];
  }

  box(w, h, d, x, y, z, c, F, plain = false) { this.k.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, F, plain ? PLAIN : undefined); }
  bar(a, b, r, c = BLACK, sides = 6) { this.b.add(sweep([a, a.clone().lerp(b, 0.5), b], r, Math.abs(b.y - a.y) > Math.hypot(b.x - a.x, b.z - a.z) ? v3(1, 0, 0.01) : v3(0, 1, 0.01), sides), c); }
  /** Floor beside the bronze. */
  floor(x0, x1, z0, z1) { this.floors.push([x0, x1, z0, z1]); this.solids.deck(x0, x1, 0, BANK, z0, z1); this.k.add(new THREE.BoxGeometry(x1 - x0 - 0.02, BANK - 0.015, z1 - z0 - 0.02).translate((x0 + x1) / 2, (BANK - 0.015) / 2, (z0 + z1) / 2), SOOT); }
  /** A round one. One that turns is a great iron wheel laid flat. */
  disc(x, z, r, rate = 0) {
    this.solids.wheel(x, z, r, 0, BANK, rate); this.discs.push([x, z, r]); if (!rate) { this.k.add(new THREE.CylinderGeometry(r - 0.01, r, BANK - 0.015, 48).translate(x, (BANK - 0.015) / 2, z), SOOT); return; }
    const p = new Pile(() => 0), n = Math.round(r * 5), M = at(0, 0, 0); p.add(new THREE.CylinderGeometry(r * 0.96, r * 0.96, BANK - 0.02, 48).translate(0, BANK / 2 - 0.01, 0), BLACK, M); for (let i = 0; i < n; i++) { const a = i / n * TAU; p.add(new THREE.BoxGeometry(0.34, BANK * 0.8, 0.30).translate(r * 0.98, BANK * 0.45, 0).rotateY(a), RUST); }
    for (const q of [0.34, 0.90]) p.add(new THREE.TorusGeometry(r * q, 0.045, 6, 48).rotateX(PI / 2).translate(0, BANK - 0.02, 0), DULL); for (let i = 0; i < 6; i++) { p.add(new THREE.BoxGeometry(r * 0.52, 0.05, 0.24).translate(r * 0.62, BANK - 0.01, 0).rotateY(i / 6 * TAU), DULL); for (const q of [0.45, 0.62, 0.8]) p.add(new THREE.SphereGeometry(0.05, 6, 4).translate(r * q, BANK + 0.02, 0).rotateY(i / 6 * TAU), GILT); } p.add(new THREE.CylinderGeometry(r * 0.16, r * 0.2, 0.05, 6).translate(0, BANK + 0.01, 0), GILT);
    const g = new THREE.Group(); g.position.set(x, 0, z); g.userData.moves = true; this.turning.push({ g, rate, pile: p }); this.group.add(g);
  }

  /** A round pillar of brick bound with iron. */
  pillar(x, z, r, h, c = BRICK, lobes = 8) {
    this.k.add(column(r, [[0, 1.55, 1], [0.7, 1.55, 1], [0.85, 1.25, 1], [1.05, 1, 0.3], [h - 0.9, 1, 0.3], [h - 0.75, 1.3, 1], [h - 0.15, 1.6, 0.8], [h - 0.1, 1.7, 1], [h + 0.1, 1.7, 1], [h + 0.1, 0, 1]], lobes, lobes * 4).translate(x, 0, z), c, undefined, SMOOTH); this.solids.push([x, z, r * 1.25 + 0.5, FAR]);
    for (const y of [1.6, h * 0.42, h * 0.68]) this.b.add(spun([[r * 1.0, y - 0.14], [r * 1.09, y - 0.13], [r * 1.09, y + 0.13], [r * 1.0, y + 0.14]], 28), BLACK, at(x, 0, z)); for (let i = 0; i < 8; i++) for (const y of [1.6, h * 0.42]) this.b.add(new THREE.SphereGeometry(0.055, 6, 4).translate(r * 1.1, y, 0).rotateY(i / 8 * TAU), RUST, at(x, 0, z));
  }
  /** A wall across the room. dir: 1 at its north end, -1 at the south. */
  across(z, dir, { door = true, holes = [], deep = 1, wide = this.P.half + 1, high, c = BRICK, way = DOOR } = {}) {
    const F = frame(0, z, dir > 0 ? 0 : PI); this.k.add(slab(-wide, wide, 0, high, holes, deep, door ? { u: 0, ...way } : null), c, F);
    if (door) for (let i = 0; i < 4; i++) { const line = [v3(-way.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.36, way.spring, way.rise + i * 0.42), -i * 0.12), v3(way.a + i * 0.36, 0, -i * 0.12)]; i % 2 ? this.b.add(sweep(line, 0.15), DULL, F) : this.k.add(sweep(line, 0.22), ASH, F, SMOOTH); } return F;
  }
  /** What is solid round an opening between z0 and z1. */
  gate(z0, z1, way = DOOR) { const B = this.solids.boxes, n = 4; for (const s of [-1, 1]) { const add = (a, b, y) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y, FAR, z0, z1]); add(way.a, FAR, 0); for (let i = 0; i < n; i++) add(way.a * i / n, way.a * (i + 1) / n, way.spring + arc(way.a * (i + 1) / n, way.a, way.rise)); } }
  sides(half, z0, z1) { for (const s of [-1, 1]) this.solids.boxes.push([...(s > 0 ? [half, FAR] : [-FAR, -half]), 0, FAR, z0, z1]); }

  // ---------------------------------------------------------------- what stands and hangs in it
  lamp(x, y, z, w) { this.lamps.push(new THREE.Vector4(x, y, z, w)); }
  /** An iron basket of coals on the wall, or on a post when no wall is given. */
  brazier(x, y, z, w = 2.4, size = 1) {
    const b = this.b, M = at(x, y, z); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, c = Math.cos(a), s = Math.sin(a); b.add(sweep([v3(c * 0.14, -0.32, s * 0.14).multiplyScalar(size), v3(c * 0.30, -0.12, s * 0.30).multiplyScalar(size), v3(c * 0.36, 0.14, s * 0.36).multiplyScalar(size)], 0.022 * size, v3(0, 1, 0.1), 4), BLACK, M); } for (const [r, h] of [[0.35, 0.10], [0.27, -0.16], [0.15, -0.32]]) b.add(new THREE.TorusGeometry(r * size, 0.026 * size, 5, 20).rotateX(PI / 2).translate(0, h * size, 0), RUST, M);
    this.hot.push([new THREE.SphereGeometry(0.29 * size, 12, 8).scale(1, 0.6, 1).translate(x, y - 0.03, z), 0.75]); this.flames.push([x, y + 0.24 * size, z, 1.25 * size], [x + 0.1, y + 0.16, z + 0.06, 0.8 * size]); this.lamp(x, y + 0.35, z, w);
  }
  torch(s, y, z, w = 2.4, half = this.P.half) { const x = s * (half - 0.75); this.brazier(x, y, z, w); this.bar(v3(s * half, y - 0.55, z), v3(x, y - 0.32, z), 0.05); this.bar(v3(s * half, y + 0.1, z), v3(s * (half - 0.4), y + 0.1, z), 0.04); }
  stand(x, z, w = 2.4, y = BANK) { this.brazier(x, y + 1.55, z, w, 1.15); this.b.add(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 8).translate(0, 0.62, 0), BLACK, at(x, y, z)); for (let i = 0; i < 3; i++) this.b.add(sweep([v3(0, 0.45, 0), v3(0.22, 0.25, 0), v3(0.40, 0.02, 0)], 0.03, v3(0, 0, 1), 5).rotateY(i * 2.094), BLACK, at(x, y, z)); this.solids.push([x, z, 0.3 + 0.5, 1.6]); }
  chain(x, z, y0, y1, size = 0.13) { const n = Math.max(1, Math.floor((y1 - y0) / (size * 2.6))); for (let i = 0; i < n; i++) this.b.add(new THREE.TorusGeometry(size, size * 0.24, 4, 9).scale(0.7, 1.25, 1).rotateY(i % 2 ? PI / 2 : 0.1), BLACK, at(x, y0 + (i + 0.5) * (y1 - y0) / n, z)); }
  /** A finished bell, its lip at y. */
  bell(x, y, z, r, h, top = null, c = CAST) { const M = at(x, y, z), b = this.b; b.add(bell(r, h, 32), c, M); for (const g of hoops(r, h, [[0.09, 0.02], [0.19, 0.012], [0.45, 0.012], [0.78, 0.014]], 32)) b.add(g, GILT, M); for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(r * 0.17, r * 0.045, 6, 14).rotateY(i * 1.05).translate(0, h * 1.05, 0), DULL, M); if (top) { this.bar(v3(x, y + h * 1.15, z), v3(x, y + h * 1.35, z), 0.05); this.chain(x, z, y + h * 1.3, top); } else this.solids.push([x, z, r + 0.5, y + h]); }
  /** A ladle of bronze on a crane: r wide. */
  ladle(x, y, z, r, top, tilt = 0) {
    const M = at(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(tilt)), b = this.b; b.add(spun([[0, -r * 1.15], [r * 0.72, -r * 1.1], [r * 0.86, -r * 0.4], [r, r * 0.55], [r * 1.1, r * 0.6], [r * 1.1, r * 0.72], [r * 0.92, r * 0.72], [r * 0.80, -r * 0.3], [0, -r]], 28), BLACK, M); for (const q of [-0.75, -0.1, 0.42]) b.add(new THREE.TorusGeometry(r * (q < -0.5 ? 0.82 : q < 0 ? 0.92 : 1.0), r * 0.055, 6, 28).rotateX(PI / 2).translate(0, r * q, 0), RUST, M); b.add(new THREE.ConeGeometry(r * 0.35, r * 0.5, 4).rotateZ(-2.0).translate(r * 1.1, r * 0.55, 0), BLACK, M);
    for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(r * 0.12, r * 0.12, r * 0.4, 10).rotateX(PI / 2).translate(0, r * 0.15, s * r * 1.05), DULL, M); this.bar(v3(x, y + r * 0.15, z + s * r * 1.18), v3(x, y + r * 1.9, z + s * r * 1.05), r * 0.07); } this.bar(v3(x, y + r * 1.9, z - r * 1.15), v3(x, y + r * 1.9, z + r * 1.15), r * 0.10); b.add(new THREE.TorusGeometry(r * 0.22, r * 0.06, 6, 14).translate(x, y + r * 2.1, z), BLACK); this.chain(x, z, y + r * 2.25, top, 0.18); this.hot.push([new THREE.CircleGeometry(r * 0.93, 28).rotateX(-PI / 2).translate(x, y + r * 0.55, z), 1]); this.lamp(x, y + r * 1.2, z, 1.4 * r);
  }
  /** A cog on a wall or an axle; F puts it in place, facing the way a wall's frame does. */
  cog(F, r, c = RUST) { const s = new THREE.Shape(), n = Math.round(r * 9), d = 0.12 + r * 0.06, w = PI / n; for (let i = 0; i < n; i++) { const a = i / n * TAU; for (const [q, l] of [[-0.62, r - d], [-0.34, r], [0.34, r], [0.62, r - d]]) { const X = Math.cos(a + q * w) * l, Y = Math.sin(a + q * w) * l; i || q > -0.6 ? s.lineTo(X, Y) : s.moveTo(X, Y); } } s.closePath(); for (let i = 0; i < 5; i++) { const h = new THREE.Path(), a = i / 5 * TAU; for (const [q, l] of [[-0.45, 0.30], [0.45, 0.30], [0.50, 0.74], [0, 0.78], [-0.50, 0.74]]) { const X = Math.cos(a + q * 0.95) * r * l, Y = Math.sin(a + q * 0.95) * r * l; q === -0.45 ? h.moveTo(X, Y) : h.lineTo(X, Y); } h.closePath(); s.holes.push(h); }
    this.b.add(new THREE.ExtrudeGeometry(s, { depth: 0.22 + r * 0.05, bevelEnabled: false }).translate(0, 0, -0.3 - r * 0.05), c, F); this.b.add(new THREE.CylinderGeometry(r * 0.15, r * 0.18, 0.7, 14).rotateX(PI / 2).translate(0, 0, -0.35), DULL, F); }
  /** An anvil on its block. */
  anvil(x, z, yaw = 0, s = 1, y = BANK) { const M = at(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeScale(s, s, s)); this.k.add(new THREE.CylinderGeometry(0.42, 0.48, 0.6, 12).translate(0, 0.3, 0), [0.15, 0.09, 0.06], M.clone(), PLAIN); const b = this.b; b.add(new THREE.BoxGeometry(0.52, 0.12, 0.34).translate(0, 0.66, 0), BLACK, M); b.add(new THREE.BoxGeometry(0.24, 0.2, 0.2).translate(0, 0.80, 0), BLACK, M); b.add(new THREE.BoxGeometry(0.74, 0.18, 0.28).translate(0, 0.98, 0), BLACK, M); b.add(new THREE.ConeGeometry(0.10, 0.44, 10).rotateZ(-PI / 2).translate(0.58, 0.99, 0), BLACK, M); this.solids.push([x, z, 0.45 * s + 0.5, y + 1.05 * s]); }
  /** Half a mould of clay, bound with iron, for something `tall` high, and still warm inside. */
  mould(x, z, yaw, tall = 2.6, r = 0.95, heat = 0.7, y = BANK) {
    const M = at(x, y, z).multiply(new THREE.Matrix4().makeRotationY(yaw)), out = [[r * 0.92, 0], [r, 0.1], [r * 0.94, tall * 0.55], [r * 0.74, tall * 0.86], [r * 0.45, tall]], inn = [[r * 0.32, tall * 0.94], [r * 0.52, tall * 0.80], [r * 0.40, tall * 0.62], [r * 0.60, tall * 0.42], [r * 0.70, 0.12], [r * 0.7, 0]], half = (p, s) => new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), s, PI / 2, PI);
    this.k.add(half([...out, inn[0]], 18), CLAY, M, SMOOTH); this.hot.push([half(inn, 18).applyMatrix4(M), heat]); for (const s of [-1, 1]) { const p = new THREE.Shape(); out.forEach(([a, h], i) => (i ? p.lineTo(s * a, h) : p.moveTo(s * a, h))); inn.forEach(([a, h]) => p.lineTo(s * a, h)); p.closePath(); this.k.add(new THREE.ShapeGeometry(p), CLAY.map((c) => c * 0.8), M.clone(), PLAIN); } for (const q of [0.18, 0.52, 0.82]) { const R = r * (q > 0.7 ? 0.80 : 0.985); this.b.add(new THREE.TorusGeometry(R, 0.045, 5, 20, PI).rotateX(-PI / 2).translate(0, tall * q, 0), RUST, M); }
    this.solids.push([x, z, r * 0.9 + 0.5, y + tall]);
  }
  /** A lip in a wall frame F that bronze runs out of, at height y. */
  spout(F, u, y, wide = 0.9, out = 0.9, floor = LEVEL) {
    const p = (a, h, d) => v3(a, h, d).applyMatrix4(F); this.b.add(new THREE.BoxGeometry(wide + 0.5, 0.22, out + 0.5).translate(u, y - 0.14, -out / 2), BLACK, F); for (const s of [-1, 1]) this.b.add(new THREE.BoxGeometry(0.2, 0.5, out + 0.5).translate(u + s * (wide / 2 + 0.16), y + 0.08, -out / 2), BLACK, F); this.b.add(new THREE.TorusGeometry(wide * 0.72, 0.16, 8, 20).translate(u, y + 0.2, -0.05), DULL, F);
    this.hot.push([new THREE.CircleGeometry(wide * 0.66, 20).rotateY(PI).translate(u, y + 0.2, -0.04).applyMatrix4(F), 1], [new THREE.PlaneGeometry(wide, out + 0.3).rotateX(-PI / 2).translate(u, y + 0.02, -out / 2 - 0.1).applyMatrix4(F), 1]);
    const a = p(u - wide / 2, y, -out - 0.24), b = p(u + wide / 2, y, -out - 0.24), d = v3(0, 0, -0.55).transformDirection(F).multiplyScalar(0.55); this.falls.push({ a, b, h: y - floor, out: d }); const m = a.clone().lerp(b, 0.5); this.lamp(m.x, Math.min(y, 2.6), m.z, 2.2);
  }

  /** A row of windows high up in a wall, and the moon in them. */
  pane(F, u, w, d = 0.5) { this.panes.push(new THREE.PlaneGeometry(w.a * 2, w.spring + w.rise - w.y).translate(u, (w.spring + w.rise + w.y) / 2, d).applyMatrix4(F)); for (const o of [-0.5, 0, 0.5]) this.b.add(new THREE.BoxGeometry(0.06, w.spring + w.rise * 0.8 - w.y, 0.06).translate(u + o * w.a, (w.spring + w.rise * 0.8 + w.y) / 2, d - 0.1), BLACK, F); for (let y = w.y + 0.9; y < w.spring + 0.3; y += 0.9) this.b.add(new THREE.BoxGeometry(w.a * 2, 0.05, 0.05).translate(u, y, d - 0.1), BLACK, F); }
  _panes() { const g = mergeGeometries(this.panes); return new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: this.shared.time, flash: this.shared.flash, dir: this.shared.moonDir }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; varying vec3 w; uniform float time, flash; uniform vec3 dir; ${NOISE} void main(){ vec3 d=normalize(w-cameraPosition); vec2 s=vec2(w.x+w.z,w.y); float c=n2(d.xy*7.+d.z*5.+time*.03)*.6+n2(d.zy*17.)*.4, dirt=n2(s*1.6)*.6+n2(s*7.)*.4; vec3 col=mix(vec3(.05,.11,.22),vec3(.30,.55,.95),smoothstep(.25,.85,c)*(.45+.55*u.y))+vec3(.9,1.2,1.6)*pow(max(0.,dot(d,dir)),30.); col*=(.35+.75*smoothstep(.75,.25,dirt))*(1.+flash*3.5); col+=vec3(.28,.10,.03)*(1.-u.y)*dirt; gl_FragColor=vec4(col,1.); }` })); }

  dryAt(x, z, r = 0) { return this.floors.some((d) => x > d[0] - r && x < d[1] + r && z > d[2] - r && z < d[3] + r) || this.discs.some((w) => Math.hypot(x - w[0], z - w[1]) < w[2] + r); }

  // ---------------------------------------------------------------- the end of the work
  /** sheet: [x0, x1, z0, z1] under everything. rivers: where it lies open, for the light. flow: see Bronze. inside(x, z): whether a point is in the room at all. */
  finish({ light, sheet, rivers, flow, plan = '', inside = () => true, pours = 0, embers = 150, open = [] }) {
    const { shared, group } = this, bank = bankOf(this.floors, this.discs), n = this.lamps.length, L = lightOf(n, rivers, bank, light), stone = (tex, ground) => litStone(shared, tex, { key: `foundry-${this.key}`, light: L, shade: SHADE, ground }); this.wood = stone(this.cut); for (const m of this.k.build(this.wood)) group.add(m); const metal = this.metal = metalOf(shared, n, L); for (const m of this.b.build(metal)) group.add(m); for (const t of this.turning) for (const m of t.pile.build(metal)) t.g.add(m);
    const tops = [...this.floors.map(([a, b, c, d]) => new THREE.PlaneGeometry(b - a, d - c).rotateX(-PI / 2).translate((a + b) / 2, BANK, (c + d) / 2)), ...this.discs.filter((d) => !this.turning.some((t) => t.g.position.x === d[0] && t.g.position.z === d[1])).map(([x, z, r]) => new THREE.CircleGeometry(r, 64).rotateX(-PI / 2).translate(x, BANK, z))], g = mergeGeometries(tops), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 5, -p.getZ(i) / 5); const f = new THREE.Mesh(g, stone(this.flags, FLOOR(plan))); f.material.color.setRGB(2.2, 2.2, 2.2); f.receiveShadow = true; group.add(f);
    this.bronze = new Bronze(shared, this.solids, { bounds: sheet, bank, flow, wet: (x, z) => x > sheet[0] && x < sheet[1] && z > sheet[2] && z < sheet[3] && inside(x, z) && !this.dryAt(x, z) }); group.add(this.bronze.mesh);
    if (this.beams.length) group.add(beamMesh(this.beams, shared)); if (this.flames.length) group.add(flameMesh(this.flames, shared, this.px)); if (this.falls.length) group.add(fallMesh(this.falls, shared)); if (this.hot.length) group.add(hotMesh(this.hot, shared)); if (this.panes.length) group.add(this._panes()); if (embers) group.add(emberMesh(embers, 11, shared, this.px, this.centre)); if (this.extra.length) group.add(...this.extra); this.pours = new Pours(group, pours); this.open = open;
    group.traverse((o) => { if (!o.userData.moves && !o.parent?.userData.moves) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }
  /** For World and main.js: once a frame while the owl is here. */
  live(dt, hero, fx, play) {
    this.play = play; this.centre.value.copy(hero.position); this.bronze.update(dt, hero, fx, play); for (const t of this.turning) t.g.rotation.y += t.rate * dt; this.pours.update(dt, hero, fx, play);
    if (this.open.length && !hero.down) { this.wait = (this.wait ?? 6) - dt; if (this.wait < 0) { this.wait = 4.5 + Math.random() * 4; const h = hero.position, o = this.open.map((q) => [Math.hypot(q[0] - h.x, q[1] - h.z), q]).filter(([d]) => d < 13).sort((a, b) => a[0] - b[0])[0]; if (o) { const [x, z, top] = o[1]; this.pours.call(x, z, { r: 2.1, top, warn: 1.8, y: this.dryAt(x, z) ? BANK : LEVEL + 0.02 }); play('forgeCrane', v3(x, top, z), { gain: 0.8 }); } } }
  }
}
export { rnd, frame, STONE, PALE };

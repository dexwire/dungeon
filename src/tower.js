import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLASS } from './glass.js';
import { Mason, frame, opening, slab, sweep, trim, archPoints, v3, rnd, STONE, PALE, DARK, GOLD, IRON, WOOD } from './masonry.js';
import { litStone, glassMesh, flameMesh, beamMesh } from './glow.js';
import { bell, hoops, BRONZE, OLD, GREEN, GILT } from './bell.js';

/**
 * The bell tower, in metres. Its four rooms stand one above the other in the story, and side by side in space: each has its own floor at height 0, GAP metres along z from the last.
 * The owl leaves one through a hatch in its roof, in the dark, and comes up through the floor of the next.
 */
export const TOWER = { gap: 60, half: 14, top: 21, hatch: 2.6, moon: v3(-0.62, 0.72, 0.30).normalize(), hour: 8, face: { y: 13.2, r: 4.7 }, frame: { x: 10.5, z: 5, y: 15 }, crown: 15.5 };      // hour: seconds the clocks of the tower take for one
const { gap: GAP, half: HALF, top: TOP, hatch: HATCH, moon: MOON, face: FACE, frame: FRAME } = TOWER, FAR = 60;
const WIN = [[1.8, 4.6, 1.1], [8.8, 11.6, 1.1], [15.6, 18.2, 1.1]], AT = [-6, 6];      // windows: foot, where the arch springs, rise; and how far along the wall
const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const middle = (i) => i * GAP;
/** Where the hands of every clock in the tower are, 0 to 1. */
export const hour = (world) => (world.uniforms.time.value / TOWER.hour) % 1;

const LIGHT = /* glsl */`
  vec3 loc(vec3 p){ return vec3(p.x,p.y,mod(p.z+30.,60.)-30.); }
  float storey(vec3 p){ return floor((p.z+30.)/60.); }
  vec3 moon(vec3 p){
    if(storey(p)>2.5) return vec3(.46,.64,1.)*1.25*(1.-dawn);
    vec3 q=loc(p), g=q+moonDir*((q.x+14.)/max(.05,-moonDir.x)); float w=smoothstep(1.05,.7,abs(abs(g.z)-6.)), y=max(smoothstep(1.6,2.,g.y)*smoothstep(5.6,5.,g.y),max(smoothstep(8.6,9.,g.y)*smoothstep(12.6,12.,g.y),smoothstep(15.4,15.8,g.y)*smoothstep(19.2,18.6,g.y)));
    return vec3(.46,.66,1.)*2.3*w*y;
  }
  float glowAt(vec3 p, vec3 n, vec3 at, float k){ vec3 d=at-p; float l=dot(d,d); return max(0.,dot(n,d)/sqrt(l+.01)*.62+.38)*k/(1.+.24*l)*flick(at.x+at.y+at.z); }
  vec3 lamps(vec3 p, vec3 n){
    vec3 q=loc(p); float r=storey(p); vec2 s=vec2(q.x<0.?-1.:1.,q.z<0.?-1.:1.);
    if(r>2.5) return vec3(1.,.46,.14)*glowAt(q,n,vec3(s.x*12.4,2.1,s.y*12.4),6.5);
    vec3 c=vec3(1.,.47,.15)*glowAt(q,n,vec3(s.x*11.9,clamp(floor((q.y-3.2)/7.+.5),0.,2.)*7.+3.2,s.y*11.9),5.6);
    if(r>.5&&r<1.5) c+=vec3(.42,.62,.86)*max(0.,dot(n,normalize(vec3(0.,13.2,14.)-q))*.6+.4)*9./(9.+dot(vec3(0.,13.2,14.)-q,vec3(0.,13.2,14.)-q)*.35);      // the moon behind the great dial
    return c;
  }
  vec3 gloom(vec3 p, vec3 n){
    vec3 q=loc(p); float r=storey(p), up=n.y*.5+.5;
    if(r>2.5){ vec3 c=mix(vec3(.075,.085,.135),vec3(.17,.23,.36),up); vec3 sun=normalize(vec3(.75,.30,.45)); c=mix(c,mix(vec3(.34,.24,.26),vec3(.50,.42,.47),up)+vec3(1.6,.88,.42)*max(0.,dot(n,sun)),dawn); return c*(1.+flash*1.4); }
    vec3 c=mix(vec3(.095,.082,.105),vec3(.105,.135,.20),up); c+=vec3(.10,.052,.024)*exp(-abs(q.y-3.)*.25); c*=mix(1.,.55,smoothstep(17.,21.,q.y)); return c*(1.+flash*.8);
  }`;
const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.1+flash*1.6);';
/** Boards along the longest side of whatever is made of them. */
const PLANKS = /* glsl */`
  vec3 q=loc(wp); vec2 g=vMapUv.x>50.?vec2(abs(N.x)>abs(N.z)?q.z:q.x,q.y):abs(N.y)>.5?q.xz:abs(N.x)>.5?vec2(q.y,q.z):vec2(q.y,q.x); float id=floor(g.x/.62), f=fract(g.x/.62), seam=min(f,1.-f)*.62, off=h2(vec2(id,3.))*5., along=(g.y+off)/5., butt=abs(fract(along)-.5)*5., px=fwidth(g.x)+.004;
  float cell=h2(vec2(id,floor(along)+7.)), grain=n2(vec2(g.x*24.,g.y*1.2+id*7.))*.6+n2(vec2(g.x*70.,g.y*3.))*.4, knot=smoothstep(.12,.0,length(vec2(f-.5,(fract(along*2.+cell)-.5)*3.))-.05)*step(.7,cell);
  vec3 wood=mix(vec3(.115,.060,.030),vec3(.30,.175,.085),grain)*(.62+.62*cell)*(1.-.55*knot); wood*=.18+.82*smoothstep(.006,.022+px,seam)*smoothstep(.0,.03,2.5-butt);
  float nail=smoothstep(.045,.02,length(vec2(abs(f-.5)*.62-.2,2.5-butt-.16))); wood=mix(wood,vec3(.05),nail*step(.5,abs(N.y)));
  reflectedLight.indirectDiffuse+=wood*lit*1.75*grime; vec3 V=normalize(wp-cameraPosition), R=reflect(V,N); vec2 s=vec2(q.x<0.?-1.:1.,q.z<0.?-1.:1.); reflectedLight.directDiffuse+=vec3(1.,.5,.16)*pow(max(0.,dot(R,normalize(vec3(s.x*11.9,floor(q.y/7.+.05)*7.+3.2,s.y*11.9)-q))),26.)*.22*grain*step(.5,N.y);`;
/** The flagstones of the belfry, with the hours let into them in bronze. */
const HOURS = /* glsl */`
  vec3 q=loc(wp); float dr=length(q.xz), da=atan(q.x,q.z), px=fwidth(dr)+.015, worn=n2(wp.xz*3.)*.35+n2(wp.xz*11.)*.2, line=0.;
  for(int i=0;i<4;i++){ float r=i==0?4.2:i==1?4.5:i==2?11.4:11.8; line=max(line,1.-smoothstep(.06,.06+px,abs(dr-r))); }
  float a=abs(fract(da/.5235988+.5)-.5)*.5235988*dr, big=step(.5,fract(floor(da/.5235988+.5)/3.+.17)*3.<1.?1.:0.); line=max(line,(1.-smoothstep(.09+.10*big,.09+.10*big+px,a))*step(9.2-1.2*big,dr)*step(dr,11.));
  float m=abs(fract(da/.10471976+.5)-.5)*.10471976*dr; line=max(line,(1.-smoothstep(.04,.04+px,m))*step(10.6,dr)*step(dr,11.4)); float star=abs(dr-(2.2+1.7*pow(abs(cos(da*4.)),6.))); line=max(line,1.-smoothstep(.06,.06+px,star));
  vec3 base=diffuseColor.rgb*(.75+.4*n2(wp.xz*.5)); base=mix(base,vec3(.50,.30,.11),line*.9*step(.12,worn)); float wet=smoothstep(.50,.68,n2(wp.xz*.3+9.)); base*=1.-.4*wet; reflectedLight.indirectDiffuse+=base*lit*1.25*grime;
  vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(mix(vec3(0.,1.,0.),N,.06))); float fres=.05+.7*pow(1.-max(0.,-V.y),4.); reflectedLight.directDiffuse+=(mix(vec3(.07,.10,.18),vec3(1.1,.66,.40),dawn)+vec3(.8,1.,1.5)*pow(max(0.,dot(R,moonDir)),90.)*2.*(1.-dawn))*fres*(wet*.8+.1);`;

/** Cast metal that hangs or turns in a room. parts: [[geometry, colour]]. */
let METAL = null;
function cast(parts) {
  METAL ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.56, envMapIntensity: 0.85, side: THREE.DoubleSide });
  const g = mergeGeometries(parts.map(([geo, c, spots = 0]) => { const q = geo.index ? geo.toNonIndexed() : geo, p = q.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = spots ? clamp(Math.sin(p.getX(i) * 3.1 + p.getY(i) * 1.3) * Math.sin(p.getZ(i) * 2.7 - p.getY(i) * 2.1) * 1.6 + 0.2, 0, 1) * spots : 0; for (let j = 0; j < 3; j++) col[i * 3 + j] = lerp(c[j], GREEN[j], k); } const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', q.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(col, 3)); return o; }));
  const m = new THREE.Mesh(g, METAL); m.receiveShadow = true; return m;
}
/** A gear lying flat, its middle at y = 0. */
export function gear(r, t, n, spokes = 5) {
  const s = new THREE.Shape(), d = r * 0.055 + 0.12, w = Math.PI / n; for (let i = 0; i < n; i++) { const a = i / n * 6.28319; for (const [da, q] of [[-0.62, r - d], [-0.34, r], [0.34, r], [0.62, r - d]]) { const x = Math.cos(a + da * w) * q, y = Math.sin(a + da * w) * q; i || da > -0.6 ? s.lineTo(x, y) : s.moveTo(x, y); } } s.closePath();
  return { rim: new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 6 }).rotateX(Math.PI / 2).translate(0, t / 2, 0), hoops: [r * 0.84, r * 0.30, r * 0.84, r * 0.30].map((q, i) => new THREE.TorusGeometry(q, 0.05, 5, 48).rotateX(Math.PI / 2).translate(0, (t / 2 + 0.03) * (i < 2 ? 1 : -1), 0)), spokes: Array.from({ length: spokes * 2 }, (_, i) => new THREE.BoxGeometry(r * 0.56, 0.06, 0.16 + r * 0.03).translate(r * 0.57, (t / 2 + 0.05) * (i % 2 ? -1 : 1), 0).rotateY(Math.floor(i / 2) / spokes * 6.28319)) };
}

/** A way up: two leaves in the roof that fall open, and light coming down through them. */
export class Hatch {
  constructor(scene, material, solids, i, shared) {
    this.z = middle(i); this.at = v3(0, TOP, this.z); this.angle = this.want = 0; this.moved = this.shut = false; this.apart = true; this.group = new THREE.Group(); this.group.position.set(0, TOP + 0.1, this.z); scene.add(this.group); this.level = { value: 0 };
    this.leaves = [-1, 1].map((s) => { const k = new Mason(() => 0); k.add(new THREE.BoxGeometry(HATCH - 0.03, 0.2, HATCH * 2).translate(-s * HATCH / 2, 0, 0), WOOD, new THREE.Matrix4().makeTranslation(s * HATCH, 0, 0)); const g = new THREE.Group(), [m] = k.build(material); m.matrixAutoUpdate = true; m.position.x = -s * HATCH; for (const z of [-1.7, 1.7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(HATCH - 0.3, 0.06, 0.24).translate(-s * HATCH / 2, -0.13, z), IRONWORK()); g.add(b); } g.add(m); g.position.x = s * HATCH; this.group.add(g); return g; });
    const lid = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(Math.PI / 2).translate(0, 5, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.16, 0.28), fog: false })), walls = [0, 1, 2, 3].map((j) => new THREE.PlaneGeometry(HATCH * 2, 5).translate(0, 2.4, -HATCH).rotateY(j * Math.PI / 2)); this.group.add(lid, new THREE.Mesh(mergeGeometries(walls), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.07, 0.12), fog: false })));
    const y = TOP + 0.4; this.beam = beamMesh([0, 1, 2, 3].map((j) => { const a = j * Math.PI / 4, c = Math.cos(a) * 2.2, s = Math.sin(a) * 2.2; return { a: v3(c, y, this.z + s), b: v3(-c, y, this.z - s), dir: v3(0, 1, 0), len: y, c: [0.55, 0.62, 0.80] }; }), shared, this.level); scene.add(this.beam);
  }
  get ajar() { return this.angle > 0.01; }
  swing() { if (this.want) return; this.want = 1.9; this.moved = true; }
  show(on) { this.group.visible = on; this.beam.visible = on && this.angle > 0; }
  shutBehind() { this.want = this.angle = 0; }
  _under(p) { return this.want > 0 && Math.abs(p.x) < HATCH + 0.6 && Math.abs(p.z - this.z) < HATCH + 0.6; }
  dark(p) { return this._under(p) ? smoothstep(p.y, TOP - 3.4, TOP - 1.2) : 0; }
  through(p) { return this._under(p) && p.y > TOP - 1; }
  /** Up through the floor of the next room. */
  emerge(hero) { hero.position.set(0, 0.05, this.z + GAP - 9); hero.heading = hero.base = 0; hero.flying = hero.gliding = hero.grounded = false; hero.floor = 0; hero.vy = 6.2; hero.airTime = 0; hero.speed = 1; hero.noFly = false; hero.knock.set(0, 0, 0); }
  update(dt) {
    if (this.told) this.moved = false; this.told = this.moved; this.angle = Math.min(this.want, this.angle + dt * (0.25 + 2 * this.angle)); this.level.value = this.angle / 1.9 * 1.1;
    this.leaves.forEach((g, i) => { g.rotation.z = (i ? -1 : 1) * this.angle; });
  }
}
let BLACK = null; const IRONWORK = () => (BLACK ??= new THREE.MeshStandardMaterial({ color: 0x1d1c20, metalness: 0.7, roughness: 0.55 }));

/** What all four rooms have in common. */
class Room {
  constructor(tower, i) {
    Object.assign(this, { i, z: middle(i), tower, solids: tower.solids, shared: tower.shared, px: { value: 1 }, flames: [], panes: [], beams: [], moving: [] }); this.group = new THREE.Group(); this.k = new Mason((z) => (z < this.z ? 0 : 1)); this.p = new Mason(() => 0);
    const plan = [-FAR / 2, FAR / 2, 0, FAR], Z = this.z, B = this.solids.boxes, H = i === 3 ? TOWER.crown : HALF; for (const s of [-1, 1]) { B.push([Math.min(s * H, s * FAR / 2), Math.max(s * H, s * FAR / 2), 0, FAR, Z - 30, Z + 30]); B.push([...plan, Math.min(Z + s * H, Z + s * 30), Math.max(Z + s * H, Z + s * 30)]); }
    this.build(); this._finish();
  }

  /** Something to stand on, made of boards. */
  deck(x0, x1, y, z0, z1, t = 0.34) { this.solids.deck(x0, x1, y - t, y, this.z + z0, this.z + z1); this.p.add(new THREE.BoxGeometry(x1 - x0, t, z1 - z0).translate((x0 + x1) / 2, y - t / 2, this.z + (z0 + z1) / 2), WOOD); }
  /** A timber from a to b. Steep ones carry a mark for the shader, so that their grain runs upwards. */
  beam(a, b, w = 0.5, h = 0.6) { const d = new THREE.Vector3().subVectors(b, a), l = d.length(), m = new THREE.Matrix4().lookAt(a, b, Math.abs(d.y) > l * 0.98 ? v3(1, 0, 0) : v3(0, 1, 0)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, this.z + (a.z + b.z) / 2); this.p.add(new THREE.BoxGeometry(w, h, l), WOOD, m); if (Math.abs(d.y) > l * 0.5) { const uv = this.p.zones.get(0).at(-1).attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 100); } }
  /** A handrail along a line at height y. */
  rail(x0, z0, x1, z1, y0, y1 = y0) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5)), at = (k, h) => v3(lerp(x0, x1, k), lerp(y0, y1, k) + h, this.z + lerp(z0, z1, k)); for (let i = 0; i <= n; i++) { const p = at(i / n, 0.45); this.k.add(new THREE.BoxGeometry(0.09, 0.9, 0.09).translate(p.x, p.y, p.z), [0.17, 0.10, 0.06], undefined, { scale: 0.02 }); } this.k.add(sweep([at(0, 0.92), at(0.5, 0.92), at(1, 0.92)], 0.07, v3(0, 1, 0.01), 5), [0.22, 0.13, 0.07], undefined, { scale: 0.02 }); }
  /** A gallery along part of a wall: x0..x1 and z0..z1, with a rail on the side that faces the middle. */
  gallery(x0, x1, y, z0, z1, side) {
    this.deck(x0, x1, y, z0, z1); const wide = x1 - x0 > z1 - z0, u0 = wide ? x0 : z0, u1 = wide ? x1 : z1, edge = side > 0 ? (wide ? z1 : x1) - 0.12 : (wide ? z0 : x0) + 0.12, wall = side > 0 ? (wide ? z0 : x0) : wide ? z1 : x1, at = (u, v, h) => (wide ? v3(u, h, v) : v3(v, h, u));
    wide ? this.rail(u0, edge, u1, edge, y) : this.rail(edge, u0, edge, u1, y); const n = Math.max(2, Math.round((u1 - u0) / 5)); for (let i = 0; i <= n; i++) { const u = lerp(u0 + 0.5, u1 - 0.5, i / n); this.beam(at(u, wall, y - 2.6), at(u, edge - side * 0.4, y - 0.4), 0.22, 0.26); }
  }
  /** Steps along a wall from (z0, y0) to (z1, y1). */
  stair(x0, x1, z0, y0, z1, y1) { const n = Math.ceil((y1 - y0) / 0.35), d = (z1 - z0) / n; for (let i = 0; i < n; i++) { const a = z0 + d * i, b = a + d; this.deck(x0, x1, y0 + (i + 1) * (y1 - y0) / n, Math.min(a, b), Math.max(a, b), 0.22); } const s = x0 < 0 ? x1 : x0; this.rail(s, z0, s, z1, y0 + 0.2, y1 + 0.1); this.beam(v3(s, y0 - 0.1, z0), v3(s, y1 - 0.35, z1), 0.16, 0.4); }
  lantern(x, y, z, size = 1) { const X = x, Z = this.z + z, k = this.k, plain = { scale: 0.02 }; for (const [w, h, dy] of [[0.46, 0.07, -0.34], [0.54, 0.07, 0.34], [0.30, 0.10, 0.44]]) k.add(new THREE.BoxGeometry(w, h, w).translate(X, y + dy, Z), IRON, undefined, plain); for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.add(new THREE.BoxGeometry(0.05, 0.7, 0.05).translate(X + a * 0.2, y, Z + b * 0.2), IRON, undefined, plain); this.flames.push([X, y + 0.02, Z, 2.6 * size]); }

  /** Four walls, a roof with a hatch in it, and a floor with one that has shut. skip: walls that are not to have windows, by number, and holes they have instead. */
  shell(own = {}) {
    const { k, z: Z } = this;
    for (let w = 0; w < 4; w++) {
      const yaw = w * Math.PI / 2, F = frame(Math.sin(yaw) * HALF, Z + Math.cos(yaw) * HALF, yaw), wins = own[w]?.windows ?? AT.flatMap((u) => WIN.map(([y, spring, rise]) => ({ u, a: 0.85, y, spring, rise }))), holes = wins.map((o) => opening(o.u, o, 6));
      k.add(slab(-HALF - 0.9, HALF + 0.9, 0, TOP + 0.4, [...holes, ...(own[w]?.holes ?? [])], 0.9, own[w]?.door), STONE, F);
      wins.forEach((o, j) => { const top = o.spring + o.rise; k.add(sweep(trim(holes[j], 0), 0.13), PALE, F, { box: false }); k.add(new THREE.BoxGeometry(2.3, 0.2, 0.5).translate(o.u, o.y - 0.1, 0), PALE, F); this.panes.push({ geo: new THREE.PlaneGeometry(1.7, top - o.y).translate(o.u, (top + o.y) / 2, 0), F, region: GLASS.tall, d: 0.5, glow: w === 3 ? 1.5 : 0.75 }); if (w === 3) for (const dz of [-0.35, 0.35]) this.beams.push({ a: v3(-HALF + 0.1, o.y + 0.5, Z + o.u + dz * 1.6), b: v3(-HALF + 0.1, top - 0.3, Z + o.u + dz), dir: MOON, len: Math.min(16, (o.y + 2) / MOON.y), c: [0.26, 0.36, 0.62] }); });
      for (const [y, h] of [[0.25, 0.5], [6.9, 0.28], [13.9, 0.28], [20.4, 0.5]]) if (!own[w]?.plain || y < 1 || y > 20) for (const [a, b] of own[w]?.door && y < 1 ? [[-HALF, -4], [4, HALF]] : [[-HALF, HALF]]) k.add(new THREE.BoxGeometry(b - a, h, 0.36).translate((a + b) / 2, y, -0.1), PALE, F);
      // a pier in the corner, and a lantern on each storey of it
      const c = v3(-HALF + 0.7, 0, -0.7).applyMatrix4(F); k.add(new THREE.BoxGeometry(1.5, TOP, 1.5).translate(c.x, TOP / 2, c.z), PALE); for (const y of [0.3, 6.9, 13.9]) k.add(new THREE.BoxGeometry(1.8, y < 1 ? 0.6 : 0.4, 1.8).translate(c.x, y, c.z), STONE); this.solids.boxes.push([c.x - 0.75, c.x + 0.75, 0, FAR, c.z - 0.75, c.z + 0.75]);
      for (const y of [3.2, 10.2, 17.2]) { const s = v3(Math.sign(c.x), 0, Math.sign(c.z - Z)); this.lantern(s.x * 11.9, y, s.z * 11.9); k.add(sweep([v3(s.x * 12.6, y + 0.9, Z + s.z * 12.6), v3(s.x * 12.2, y + 0.95, Z + s.z * 12.2), v3(s.x * 11.9, y + 0.5, Z + s.z * 11.9)], 0.05, v3(0, 1, 0.01), 5), IRON, undefined, { scale: 0.02 }); }
    }
    for (const s of [-1, 1]) { const c = (HATCH + HALF) / 2, w = HALF - HATCH; this.p.add(new THREE.BoxGeometry(w, 0.3, HALF * 2).translate(s * c, TOP + 0.15, Z), WOOD); this.p.add(new THREE.BoxGeometry(HATCH * 2, 0.3, w).translate(0, TOP + 0.15, Z + s * c), WOOD); this.beam(v3(s * (HATCH + 0.3), TOP - 0.4, -HALF), v3(s * (HATCH + 0.3), TOP - 0.4, HALF), 0.6, 0.8); for (const q of [-1, 1]) this.beam(v3(q * HALF, TOP - 0.35, s * (HATCH + 0.3)), v3(q * (HATCH + 0.6), TOP - 0.35, s * (HATCH + 0.3)), 0.5, 0.7); for (const q of [7, 11]) this.beam(v3(s * q, TOP - 0.15, -HALF), v3(s * q, TOP - 0.15, HALF), 0.3, 0.4); }
    if (this.i) this.trap();
  }
  /** The hatch the owl came through. */
  trap() { const k = this.k, z = this.z - 9; for (const s of [-1, 1]) { k.add(new THREE.BoxGeometry(0.22, 0.12, 4.4).translate(s * 2.1, 0.05, z), IRON, undefined, { scale: 0.02 }); k.add(new THREE.BoxGeometry(4.4, 0.12, 0.22).translate(0, 0.05, z + s * 2.1), IRON, undefined, { scale: 0.02 }); k.add(new THREE.BoxGeometry(4, 0.05, 0.2).translate(0, 0.03, z + s * 1.1), IRON, undefined, { scale: 0.02 }); k.add(new THREE.TorusGeometry(0.2, 0.035, 6, 16).rotateX(Math.PI / 2).translate(s * 0.5, 0.07, z), GOLD, undefined, { scale: 0.02 }); } }

  floor() { return new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 2, HALF * 2 + 2).rotateX(-Math.PI / 2).translate(0, 0, this.z), this.tower.planks); }
  _finish() {
    const g = this.group, floor = this.floor(); floor.receiveShadow = true; for (const m of this.k.build(this.tower.stone)) g.add(m); if (this.p.zones.size) for (const m of this.p.build(this.tower.planks)) { m.receiveShadow = true; g.add(m); }
    g.add(floor); if (this.panes.length) g.add(glassMesh(this.panes, this.shared)); g.add(flameMesh(this.flames, this.shared, this.px)); if (this.beams.length) g.add(beamMesh(this.beams, this.shared)); g.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); for (const m of this.moving) { m.matrixAutoUpdate = true; g.add(m); } this.tower.scene.add(g);
  }
  get time() { return this.shared.time.value; }
  live() {}
}

/** The ringers' room: ropes from floor to roof, two flights of steps, and two lifts that balance each other. */
class Ropes extends Room {
  build() {
    const arch = { u: 0, a: 2.6, spring: 3.6, rise: 2.6 }, k = this.k, Z = this.z; this.shell({ 2: { door: arch, windows: AT.flatMap((u) => WIN.map(([y, spring, rise]) => ({ u: u * 1.25, a: 0.85, y, spring, rise }))) } });
    const F = frame(0, Z - HALF, Math.PI); for (let i = 0; i < 3; i++) k.add(sweep([v3(-arch.a - i * 0.34, 0, -i * 0.12), ...trim(archPoints(0, arch.a + i * 0.34, arch.spring, arch.rise + i * 0.4), -i * 0.12), v3(arch.a + i * 0.34, 0, -i * 0.12)], 0.2), i % 2 ? GOLD : PALE, F, { box: false }); for (let i = 0; i < 9; i++) k.add(new THREE.BoxGeometry(0.56, 6.4, 0.2).translate(-2.32 + i * 0.58, 3.2, 0.4), i % 2 ? WOOD : [0.20, 0.11, 0.07], F, { scale: 0.02 }); for (const y of [1.2, 3.4]) k.add(new THREE.BoxGeometry(5, 0.24, 0.1).translate(0, y, 0.26), IRON, F, { scale: 0.02 });
    this.gallery(-14, 14, 7, 11, 14, -1); this.gallery(-14, 14, 7, -14, -11, 1); this.gallery(11, 14, 7, -11, 11, -1); this.gallery(-14, 14, 14, 11, 14, -1); this.gallery(-14, 14, 14, -14, -11, 1); this.gallery(-14, -11, 14, -11, 11, 1);
    this.stair(-14, -12.2, -9.5, 0, 11, 7); this.stair(12.2, 14, 9.5, 7, -11, 14);
    // the ropes, each with its woollen grip, and the wheel it runs over
    this.ropes = []; for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * 6.28319, r = i % 2 ? 7.6 : 5.4, x = Math.cos(a) * r, z = Math.sin(a) * r; this.ropes.push([x, z, 1.1 + 0.5 * rnd(i, 4), i]); const q = new THREE.TorusGeometry(0.95, 0.09, 6, 28), m = new THREE.Matrix4().makeRotationY(-a).setPosition(x, TOP - 1.7, Z + z); k.add(q, [0.24, 0.14, 0.08], m, { scale: 0.02 }); for (let j = 0; j < 3; j++) k.add(new THREE.BoxGeometry(1.9, 0.08, 0.06).rotateZ(j * Math.PI / 3), [0.24, 0.14, 0.08], m, { scale: 0.02 }); }
    this.moving.push(this._ropes()); this.lifts = [[-7.6, 1.5, 0], [7.6, -1.5, Math.PI]].map(([x, z, phase]) => this._lift(x, z, phase));
    for (const [x, z, s] of [[-9, -10.5, 1.1], [9.4, 9, 0.9], [-9.5, 9.2, 0.8]]) { k.add(new THREE.CylinderGeometry(0.5 * s, 0.42 * s, 1.0 * s, 12).translate(x, 0.5 * s, Z + z), WOOD); for (const y of [0.2, 0.8]) k.add(new THREE.TorusGeometry(0.49 * s, 0.03, 5, 20).rotateX(Math.PI / 2).translate(x, y * s, Z + z), IRON, undefined, { scale: 0.02 }); this.solids.push([x, Z + z, 0.5 * s + 0.5, 1.0 * s]); }
    for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.42 - i * 0.03, 0.06, 6, 20).rotateX(Math.PI / 2).translate(8.6, 0.06 + i * 0.1, Z - 9.4), [0.55, 0.44, 0.28], undefined, { scale: 0.02 });      // a coil of rope
  }
  _ropes() {
    const parts = this.ropes.flatMap(([x, z, y0, i]) => {
      const Z = this.z + z, n = 46, seg = (a, b, r, c, m) => { const g = new THREE.CylinderGeometry(r, r, b - a, 7, m, true).translate(x, (a + b) / 2, Z), col = new Float32Array(g.attributes.position.count * 3); for (let j = 0; j < col.length / 3; j++) { const y = g.attributes.position.getY(j), q = c(y); col.set(q, j * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('root', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, j) => [x, Z, i][j % 3]), 3)); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.13, 0.06); return g; };
      return [seg(y0, TOP - 1, 0.055, () => [0.62, 0.50, 0.33], n), ...[1.6, 9].map((y) => seg(y0 + y, y0 + y + 1.6, 0.115, (h) => [[0.75, 0.10, 0.08], [0.85, 0.80, 0.72], [0.12, 0.20, 0.55]][Math.floor((h - y0) * 2.4) % 3], 12)), seg(y0 - 0.1, y0 + 0.5, 0.09, () => [0.62, 0.50, 0.33], 3)];
    }), g = mergeGeometries(parts), m = this.tower.wall(), base = m.onBeforeCompile; this.owl = { value: v3(0, -99, 0) };
    m.onBeforeCompile = (s) => { base(s); s.uniforms.owl = this.owl; s.vertexShader = s.vertexShader.replace('varying vec3 wp;', 'varying vec3 wp; attribute vec3 root; uniform float time; uniform vec3 owl;').replace('#include <begin_vertex>\n', `#include <begin_vertex>
      { float hang=clamp((20.-position.y)/19.,0.,1.); vec2 a=root.xy-owl.xz; float l=length(a), near=smoothstep(1.7,.2,l); vec2 push=(l>.01?a/l:vec2(1.,0.))*near*1.5*exp(-pow((position.y-owl.y-1.2)/3.2,2.))*min(1.,hang*6.);
        transformed.xz+=push+vec2(sin(time*.9+root.z*2.1+position.y*.12),cos(time*.7+root.z*1.3+position.y*.1))*.22*hang; }\n`); }; m.customProgramCacheKey = () => 'tower-ropes';
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
  }
  _lift(x, z, phase) {
    const g = new THREE.Group(), k = new Mason(() => 0); k.add(new THREE.BoxGeometry(2.8, 0.26, 2.8), WOOD); const [m] = k.build(this.tower.planks); m.matrixAutoUpdate = true; m.receiveShadow = true; m.frustumCulled = false; g.add(m);
    const iron = mergeGeometries([[-1.3, -1.3], [-1.3, 1.3], [1.3, -1.3], [1.3, 1.3]].map(([a, b]) => { const s = v3(a, 0.1, b), e = v3(0, 3.6, 0); return sweep([s, e], 0.035, v3(1, 0, 0.2), 5); }).concat(new THREE.TorusGeometry(0.16, 0.05, 6, 14).translate(0, 3.7, 0))); g.add(new THREE.Mesh(iron, IRONWORK())); g.position.set(x, 1, this.z + z);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0x6b5638, roughness: 1 })); rope.position.set(x, TOP, this.z + z); this.moving.push(g, rope); return { g, rope, phase, box: this.solids.deck(x - 1.4, x + 1.4, 0.8, 1.1, this.z + z - 1.4, this.z + z + 1.4) };
  }
  live(dt, hero, fx, play) {
    this.owl.value.copy(hero.position); for (const l of this.lifts) { const y = 7.2 + 6.9 * Math.sin(this.time * 0.36 + l.phase), up = Math.cos(this.time * 0.36 + l.phase); l.g.position.y = y; l.rope.scale.y = Math.max(0.1, TOP - y - 3.7); l.box[2] = y - 0.13; l.box[3] = y + 0.13; if (l.way && Math.sign(up) !== l.way) play('chain', l.g.position, { gain: 0.5, rate: 0.7 }); l.way = Math.sign(up); }
    for (const [x, z] of this.ropes) { const d = Math.hypot(hero.position.x - x, hero.position.z - this.z - z); if (d < 0.8 && !this.brushed) { this.brushed = 1.4; play('ding', hero.position, { gain: 0.35, rate: 1.5 + Math.random() * 0.4, wet: 1 }); } } this.brushed = Math.max(0, (this.brushed ?? 0) - dt) || 0;
  }
}

/** The clock of the tower: wheels to ride up on, a pendulum, and the great dial from behind. */
class Clockwork extends Room {
  build() {
    const Z = this.z, k = this.k, disc = Array.from({ length: 40 }, (_, i) => new THREE.Vector2(-Math.cos(i / 40 * 6.28319) * FACE.r, FACE.y - Math.sin(i / 40 * 6.28319) * FACE.r)); this.shell({ 0: { windows: [-11, 11].map((u) => ({ u, a: 0.7, y: 15.6, spring: 18, rise: 0.9 })), holes: [disc], plain: true } });
    const F = frame(0, Z + HALF, 0), ring = (r, t, c) => k.add(sweep(Array.from({ length: 65 }, (_, i) => v3(Math.cos(i / 64 * 6.28319) * r, FACE.y + Math.sin(i / 64 * 6.28319) * r, -0.05)), t, v3(0, 0, 1), 6), c, F, { box: false }); ring(FACE.r + 0.1, 0.26, PALE); ring(FACE.r + 0.5, 0.16, GOLD);
    const face = new THREE.Mesh(new THREE.CircleGeometry(FACE.r, 64), new THREE.MeshBasicMaterial({ map: dial(), fog: false })); face.material.color.setRGB(1.5, 1.6, 1.75); face.rotation.y = Math.PI; face.position.set(0, FACE.y, Z + HALF + 0.35); this.moving.push(face);
    this.hands = [[0.30, 0.55, 0.14], [0.17, 0.86, 0.10]].map(([w, l, d]) => { const s = new THREE.Shape(); s.moveTo(-w * 0.5, -0.9); s.lineTo(w * 0.5, -0.9); s.lineTo(w * 0.7, FACE.r * l * 0.72); s.lineTo(w * 1.5, FACE.r * l * 0.76); s.lineTo(0, FACE.r * l); s.lineTo(-w * 1.5, FACE.r * l * 0.76); s.lineTo(-w * 0.7, FACE.r * l * 0.72); s.closePath(); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), IRONWORK()); m.position.set(0, FACE.y, Z + HALF - 0.1 - d); this.moving.push(m); return m; });
    this.gallery(-8, 8, 7, 11.2, 14, -1); this.gallery(11, 14, 14, -7, 8, -1);
    // the great wheels, on their shafts
    this.wheels = [[-6.6, -4.2, 4.6, 2.4, 0.34], [7.2, 0.6, 4.3, 6.2, -0.38], [-6.0, 5.2, 4.6, 10.0, 0.36], [5.6, -5.4, 4.2, 14.2, -0.42]].map(([x, z, r, y, rate], i) => {
      const w = gear(r, 0.5, Math.round(r * 7)), m = cast([[w.rim, i % 2 ? OLD : BRONZE, 0.35], ...w.hoops.map((g) => [g, GILT]), ...w.spokes.map((g) => [g, GREEN]), [new THREE.CylinderGeometry(0.55, 0.65, 0.5, 14).translate(0, 0.45, 0), GILT]]); m.position.set(x, y, Z + z); this.moving.push(m); this.solids.wheel(x, Z + z, r - 0.1, y - 0.25, y + 0.28, rate); this.solids.boxes.push([x - 0.35, x + 0.35, y + 0.28, y + 0.7, Z + z - 0.35, Z + z + 0.35]);
      k.add(new THREE.CylinderGeometry(0.22, 0.22, y, 10).translate(x, y / 2, Z + z), IRON, undefined, { scale: 0.02 }); k.add(new THREE.CylinderGeometry(0.6, 0.8, 0.5, 10).translate(x, 0.25, Z + z), IRON, undefined, { scale: 0.02 }); this.solids.push([x, Z + z, 0.8, y]); return { m, rate };
    });
    // more on the walls, that only turn
    this.dials = [[-13.6, 7.2, -9.6, 1.9, 1], [-13.6, 9.9, -11.2, 1.2, 1], [13.6, 5, 9.6, 2.2, -1], [13.6, 8.4, 10.8, 1.3, -1], [13.6, 3, 6.4, 1.3, -1], [-13.6, 17.6, 0, 2.4, 1], [-13.6, 14.6, 2.6, 1.6, 1]].map(([x, y, z, r, s], i) => { const w = gear(r, 0.3, Math.round(r * 8)), m = cast([[w.rim, i % 2 ? GREEN : BRONZE, 0.3], ...w.hoops.map((g) => [g, GILT]), ...w.spokes.map((g) => [g, OLD])]); m.rotation.order = 'ZYX'; m.rotation.z = -s * Math.PI / 2; m.position.set(x, y, Z + z); this.moving.push(m); return { m, rate: (i % 2 ? -1 : 1) * 0.9 / r }; });
    const rod = 14.2, bob = cast([[new THREE.CylinderGeometry(0.07, 0.07, rod, 8).translate(0, -rod / 2, 0), OLD], [new THREE.CylinderGeometry(1.35, 1.35, 0.34, 32).rotateX(Math.PI / 2).translate(0, -rod, 0), BRONZE, 0.3], [new THREE.TorusGeometry(1.35, 0.13, 8, 36).translate(0, -rod, 0), GILT], [new THREE.SphereGeometry(0.5, 14, 10).scale(1, 1, 0.6).translate(0, -rod, 0), GILT]]); bob.position.set(0, TOP - 0.8, Z - 11.4); this.moving.push(bob); this.pendulum = { m: bob, rod, at: v3(0, 0, 0), was: 0 };
  }
  live(dt, hero, fx, play) {
    const t = this.time; for (const w of this.wheels) w.m.rotation.y += w.rate * dt; for (const w of this.dials) w.m.rotateY(w.rate * dt); const k = hour({ uniforms: this.shared }); this.hands[1].rotation.z = k * 6.28319; this.hands[0].rotation.z = Math.floor(t / TOWER.hour) / 12 * 6.28319 + k * 0.5236;
    const p = this.pendulum, a = 0.72 * Math.sin(t * Math.PI / 2); p.m.rotation.z = a; p.at.set(Math.sin(a) * p.rod, p.m.position.y - Math.cos(a) * p.rod, p.m.position.z); if (Math.sign(a) !== p.was) { p.was = Math.sign(a); play('tick', p.at, { gain: 1.6, rate: p.was > 0 ? 0.62 : 0.7, wet: 0.8 }); play('swipe', p.at, { gain: 0.5, rate: 0.6 }); }
    const h = hero.position; if (Math.hypot(h.x - p.at.x, h.y + 1 - p.at.y, (h.z - p.at.z) * 1.6) < 2 && hero.hurt(12, p.at)) { play('clank', p.at, { gain: 1.2 }); fx.kick = Math.max(fx.kick, 0.8); hero.plummet(); }
  }
}
/** The face of the tower's clock, from behind. */
function dial() {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.translate(n / 2, n / 2); g.scale(-1, 1); const R = n / 2, bg = g.createRadialGradient(-90, -120, 40, 0, 0, R); bg.addColorStop(0, '#e8efff'); bg.addColorStop(0.35, '#a9bfe4'); bg.addColorStop(1, '#42598c'); g.fillStyle = bg; g.fillRect(-R, -R, n, n);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(20,30,60,${0.03 + 0.05 * rnd(i, 1)})`; g.beginPath(); g.arc((rnd(i, 2) - 0.5) * n, (rnd(i, 3) - 0.5) * n, 10 + 50 * rnd(i, 4), 0, 7); g.fill(); }
  g.strokeStyle = g.fillStyle = '#0b0d15'; for (const [r, w] of [[R - 6, 14], [R * 0.86, 7], [R * 0.60, 9], [R * 0.20, 9]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i / 60 * 6.28319); g.fillRect(i % 5 ? -2 : -6, -R * 0.97, i % 5 ? 4 : 12, R * 0.10); g.restore(); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${R * 0.21}px Georgia, serif`;
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { g.save(); g.rotate(i * Math.PI / 6); g.fillText(s, 0, -R * 0.73); g.restore(); g.save(); g.rotate((i + 0.5) * Math.PI / 6); g.fillRect(-3, -R * 0.60, 6, R * 0.40); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Three great bells that swing through the climb. */
class Bells extends Room {
  build() {
    const Z = this.z; this.shell(); const beamAt = (x0, x1, y, z0, z1) => this.deck(x0, x1, y, z0, z1, 0.7);
    beamAt(-10.2, -9.2, 9.4, -14, 14); beamAt(-4.6, -3.6, 9.4, -14, 14); beamAt(3.6, 4.6, 14.6, -14, 14); beamAt(9.2, 10.2, 14.6, -14, 14); beamAt(-14, 14, 18.4, 5.0, 5.9); beamAt(-14, 14, 18.4, 11.0, 11.9);
    for (const x of [-9.7, -4.1]) for (const s of [-1, 1]) this.beam(v3(x, 5.6, s * 13.8), v3(x, 8.9, s * 10.6), 0.5, 0.5); for (const x of [4.1, 9.7]) for (const s of [-1, 1]) this.beam(v3(x, 10.8, s * 13.8), v3(x, 14.1, s * 10.6), 0.5, 0.5);
    this.gallery(-3.4, 14, 5, -14, -11, 1); this.gallery(11, 14, 9, -4, 10, -1); this.gallery(-14, -11, 14, -8, 8, 1);
    this.bells = [{ x: -6.9, y: 9.9, z: -1, axis: 'x', size: 1.95, beat: 0.95, turn: 0 }, { x: 6.9, y: 15.1, z: 1, axis: 'x', size: 1.8, beat: 1.04, turn: 2 }, { x: 0, y: 18.9, z: 8.45, axis: 'z', size: 1.7, beat: 1.12, turn: 4 }].map((b) => {
      const r = b.size, h = r * 1.65, drop = 0.8, w = b.axis === 'x' ? 3.4 : 5.4, yoke = new THREE.BoxGeometry(b.axis === 'x' ? 4.8 : 0.7, 0.62, b.axis === 'x' ? 0.7 : 5.4), m = cast([[bell(r, h, 36).translate(0, -drop - h, 0), BRONZE, 0.5], ...hoops(r, h, [[0.10, 0.014], [0.34, 0.012], [0.38, 0.012], [0.74, 0.012], [0.82, 0.014]], 36).map((g) => [g.translate(0, -drop - h, 0), GILT]), ...[0, 1, 2].map((i) => [new THREE.TorusGeometry(0.32, 0.09, 6, 14).rotateY(i * 1.047).translate(0, -drop + 0.12, 0), OLD]), [new THREE.CylinderGeometry(0.06, 0.08, h, 6).translate(0, -drop - h * 0.55, 0), OLD], [new THREE.SphereGeometry(r * 0.19, 12, 10).translate(0, -drop - h * 1.02, 0), OLD]]);
      m.add(new THREE.Mesh(yoke, this.tower.timber)); m.position.set(b.x, b.y, Z + b.z); this.moving.push(m); return { ...b, m, arm: drop + h * 0.55, at: v3(0, 0, 0), was: 0, w };
    });
  }
  live(dt, hero, fx, play) {
    const h = hero.position;
    for (const b of this.bells) {
      const s = Math.sin(this.time * b.beat + b.turn), a = 1.05 * s, way = Math.sign(Math.cos(this.time * b.beat + b.turn)); b.m.rotation[b.axis] = b.axis === 'x' ? -a : a; const x = Math.sin(a) * b.arm; b.at.set(b.x + (b.axis === 'z' ? x : 0), b.y - Math.cos(a) * b.arm, this.z + b.z + (b.axis === 'x' ? x : 0));
      if (way !== b.was) { if (b.was) { play('toll', b.at, { gain: 0.75, rate: 1.9 / b.size * 1.1, wet: 1 }); for (let i = 0; i < 14; i++) { const q = Math.random() * 6.283; fx.sparks.add(b.at.x + Math.cos(q) * b.size, b.at.y - b.size * 0.6, b.at.z + Math.sin(q) * b.size, Math.cos(q) * 3, 0.4, Math.sin(q) * 3, 0.5, 0.05, [1.2, 0.8, 0.35], [0.3, 0.12, 0.03], { drag: 2 }); } } b.was = way; }
      if (Math.hypot(h.x - b.at.x, h.z - b.at.z) < b.size + 0.35 && Math.abs(h.y + 0.9 - b.at.y) < b.size * 0.85 + 0.8 && hero.hurt(12, b.at)) { hero.knock.multiplyScalar(1.9); hero.plummet(); fx.kick = Math.max(fx.kick, 1); play('toll', b.at, { gain: 1.6, rate: 1.5, wet: 1 }); }
    }
  }
}

/** The top of the tower, open to the sky. */
class Belfry extends Room {
  build() {
    const k = this.k, Z = this.z, H = TOWER.crown, W = 0.7;
    for (let w = 0; w < 4; w++) { const yaw = w * Math.PI / 2, F = frame(Math.sin(yaw) * H, Z + Math.cos(yaw) * H, yaw); k.add(new THREE.BoxGeometry(H * 2 + 2, 0.9, W).translate(0, 0.45, W / 2), STONE, F); k.add(new THREE.BoxGeometry(H * 2 + 2, 0.18, W + 0.3).translate(0, 0.95, W / 2), PALE, F); for (let i = -4; i <= 4; i++) { k.add(new THREE.BoxGeometry(1.7, 1.1, W).translate(i * 3, 1.55, W / 2), STONE, F); k.add(new THREE.CylinderGeometry(0.01, 0.75, 0.5, 4, 1).rotateY(Math.PI / 4).scale(1.6, 1, 0.75).translate(i * 3, 2.35, W / 2), PALE, F); }
      k.add(new THREE.BoxGeometry(H * 2 + 3, 26, 1).translate(0, -13, W), STONE, F); k.add(new THREE.BoxGeometry(H * 2 + 3.4, 0.6, 1.8).translate(0, -1.2, W), PALE, F);
      const c = v3(-H + 0.2, 0, -0.2).applyMatrix4(F), at = (y) => [c.x, y, c.z]; k.add(new THREE.CylinderGeometry(1.7, 1.9, 9, 8).translate(...at(3.5)), STONE); for (const y of [0.4, 4.2, 7.7]) k.add(new THREE.CylinderGeometry(2.0, 2.0, 0.35, 8).translate(...at(y)), PALE); k.add(new THREE.ConeGeometry(2.1, 6.4, 8).translate(...at(11.1)), [0.16, 0.34, 0.30], undefined, { scale: 0.25 }); k.add(new THREE.SphereGeometry(0.26, 10, 8).translate(...at(14.5)), GOLD, undefined, { scale: 0.02 }); this.solids.push([c.x, c.z, 2.4, 9]);
      const s = v3(Math.sign(c.x), 0, Math.sign(c.z - Z)), x = s.x * 12.4, z = s.z * 12.4; k.add(new THREE.CylinderGeometry(0.14, 0.3, 1.5, 8).translate(x, 0.75, Z + z), IRON, undefined, { scale: 0.02 }); k.add(new THREE.CylinderGeometry(0.62, 0.3, 0.42, 10).translate(x, 1.65, Z + z), IRON, undefined, { scale: 0.02 }); for (let j = 0; j < 4; j++) this.flames.push([x + Math.cos(j * 1.57) * 0.22, 2.05 + (j % 2) * 0.14, Z + z + Math.sin(j * 1.57) * 0.22, 3]); this.solids.push([x, Z + z, 0.95, 2.4]);
    }
    // the frame the bell hangs in
    const { x: X, z: D, y: Y } = FRAME; for (const s of [-1, 1]) { for (const q of [-1, 1]) { this.beam(v3(s * X, 0, q * D), v3(s * X, Y, q * 0.7), 0.8, 0.8); this.beam(v3(s * X, 9, q * 2.2), v3(s * (X - 5), Y - 0.4, 0), 0.4, 0.45); this.solids.push([s * X, Z + q * D * 0.93, 1.15, 5]); k.add(new THREE.BoxGeometry(1.5, 0.7, 1.5).translate(s * X, 0.35, Z + q * D), PALE); } this.beam(v3(s * X, 5.5, -3.6), v3(s * X, 5.5, 3.6), 0.5, 0.6); this.solids.deck(s * X - 0.25, s * X + 0.25, 5.2, 5.8, Z - 3.6, Z + 3.6); } this.beam(v3(-X - 1.6, Y, 0), v3(X + 1.6, Y, 0), 1.2, 1.1); this.solids.deck(-X - 1.6, X + 1.6, Y - 0.55, Y + 0.55, Z - 0.6, Z + 0.6);
    this.trap(); this.moving.push(...this._sky());
  }
  floor() { const g = new THREE.PlaneGeometry(33, 33).rotateX(-Math.PI / 2).translate(0, 0, this.z), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6); return new THREE.Mesh(g, this.tower.flags); }
  /** A sea of cloud with other towers standing in it, and the moon. */
  _sky() {
    const u = { time: this.shared.time, dawn: this.shared.dawn, flash: this.shared.flash }, noise = 'float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); } float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }';
    const cloud = new THREE.Mesh(new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `${noise} varying vec2 p; uniform float time,dawn,flash; float f(vec2 q){ return n2(q)*.5+n2(q*2.1+3.)*.27+n2(q*4.3+7.)*.15+n2(q*9.+1.)*.08; } void main(){ vec2 q=p*.045+vec2(time*.018,time*.007); q+=.6*vec2(f(q+4.),f(q+9.)); float a=f(q), b=f(q+vec2(-.16,.08)), lit=clamp((a-b)*4.+.45,0.,1.), l=length(p); vec3 c=mix(vec3(.030,.045,.095),vec3(.30,.40,.62),lit*smoothstep(.2,.75,a)); c=mix(c,mix(vec3(.42,.24,.30),vec3(1.7,1.02,.66),lit*smoothstep(.15,.7,a)),dawn); c*=1.+flash*1.6; gl_FragColor=vec4(c,smoothstep(150.,60.,l)*smoothstep(.12,.36,a+.12)); }` })); cloud.position.set(0, -10, this.z); cloud.renderOrder = 2;
    const parts = [], lit = []; for (let i = 0; i < 26; i++) { const a = i * 2.399 + rnd(i, 1), r = 34 + 62 * rnd(i, 2), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 5 + 16 * rnd(i, 3) ** 2, w = 1.2 + 2 * rnd(i, 4); parts.push(new THREE.BoxGeometry(w * 1.5, 24, w * 1.5).translate(x, h - 24, z), new THREE.ConeGeometry(w * 1.25, w * 4.2, 6).translate(x, h - 12 + w * 2.1, z)); for (let j = 0; j < 3; j++) lit.push(new THREE.PlaneGeometry(0.28, 0.7).translate(0, h - 14 - j * 2.4 + rnd(i, j), 0).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(-x, -z)).setPosition(x - x / r * w, 0, z - z / r * w))); }
    const far = (geo, night, day) => { const m = new THREE.Mesh(mergeGeometries(geo.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: 'varying float d,s; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); d=length(m.xyz); s=dot(normal,normalize(vec3(.75,.3,.45))); gl_Position=projectionMatrix*m; }', fragmentShader: `varying float d,s; uniform float dawn,flash; void main(){ vec3 n=${night}, m=${day}; float f=exp(-d*.017); gl_FragColor=vec4(mix(mix(mix(vec3(.040,.055,.105),vec3(.95,.62,.50),dawn),mix(n,m*(.6+.8*max(0.,s)),dawn),f),vec3(.3,.4,.6),flash*.12),1.); }` })); m.position.set(0, 0, this.z); return m; };
    const disc = (r, dir, frag) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `${noise} varying vec2 q; uniform float dawn; void main(){ float l=length(q); ${frag} }` })); m.position.copy(dir).normalize().multiplyScalar(120).add(v3(0, 0, this.z)); m.lookAt(0, 0, this.z); m.renderOrder = 2; return m; };
    const moon = disc(34, v3(-0.75, 0.42, 0.62), 'float d=smoothstep(.235,.225,l), g=pow(max(0.,1.-l),3.5)*.5; vec3 c=vec3(.80,.90,1.15)*(d*(1.05-.35*n2(q*17.+2.)-.2*n2(q*40.))*1.5+g*(1.-d)); gl_FragColor=vec4(c*(1.-dawn),1.);'), sun = disc(80, v3(0.75, 0.10, 0.62), 'float d=smoothstep(.095,.08,l), g=pow(max(0.,1.-l),5.)*1.3; gl_FragColor=vec4((vec3(4.,2.7,1.5)*d+vec3(1.5,.75,.34)*g)*dawn,1.);');
    const all = [cloud, far(parts, 'vec3(.012,.016,.034)', 'vec3(.42,.30,.32)'), far(lit, 'vec3(1.6,.85,.30)', 'vec3(.6,.45,.4)'), moon, sun]; for (const m of all) m.frustumCulled = false; return all;
  }
}

export class Tower {
  /** kit: { scene, shared, flags, cut } from the world. */
  constructor({ scene, shared, flags, cut }, solids) {
    this.scene = scene; this.solids = solids; this.shared = { ...shared, moonDir: { value: MOON } }; const lit = (tex, key, ground) => litStone(this.shared, tex, { key, light: LIGHT, shade: SHADE, ground });
    this.wall = () => lit(cut, 'tower'); this.stone = this.wall(); this.planks = lit({ map: cut.map }, 'tower-planks', PLANKS); this.flags = lit(flags, 'tower-hours', HOURS); this.flags.color.setRGB(2.4, 2.3, 2.4); this.timber = new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: 0.85 });
    this.rooms = [Ropes, Clockwork, Bells, Belfry].map((R, i) => new R(this, i)); this.open = [0, 1, 2].map((i) => new Hatch(scene, this.stone, solids, i, this.shared));
    solids.ceiling = (x, z) => { const i = clamp(Math.round(z / GAP), 0, 3); if (i === 3) return FAR; const h = this.open[i]; return h.angle > 0.8 && Math.abs(x) < HATCH - 0.2 && Math.abs(z - h.z) < HATCH - 0.2 ? FAR : TOP; };
  }
}

import * as THREE from 'three';
import { arc, GLASS } from '../glass.js';
import { Mason, frame, archPoints, opening, slab, sweep, trim, v3, column, web, vault, groin, rnd, STONE, PALE, DARK, GOLD, IRON, WAX } from '../masonry.js';
import { DOOR } from '../doors.js';
import { glassMesh, beamMesh } from '../glow.js';
import { Books, bookcase, bookTexture, candleMesh, pageMesh, lightOf, mirror, windowMoon, surface, script, initial, vellum, WALNUT, OAK, BAIZE, PAPER, INK, SLATE, MOSS } from './kit.js';

/**
 * The Forbidden Library, in metres, along z like the levels before it but in coordinates of its own: a reading hall, the stacks, the scriptorium, and a domed vault where the manuscript stands.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const READING = { south: 0, north: 84, half: 11, bay: 12, spring: 11, rise: 11.4 };
export const STACKS = { south: 87.6, north: 171.6, half: 16, bay: 12, spring: 12, rise: 16.4 };
export const SCRIPT = { south: 175.2, north: 247.2, half: 12, bay: 12, spring: 9.5, rise: 12.4 };
export const VAULT = { south: 250.8, north: 274.8, half: 7, bay: 8, spring: 7, rise: 7.4, arch: { a: 4.6, spring: 5.2, rise: 5 }, den: { x: 0, z: 294.6, r: 19, spring: 13.5, rise: 15, eye: 3 }, book: { z: 306.4, y: 2.1, w: 7.4, h: 10.4, turn: 0.16 } };      // book: where the manuscript's spine is, the foot of its pages, their size and how far they lean towards the reader
const FAR = 60, PLAIN = { scale: 0.02 }, GLOOM = { low: '.17,.13,.10', high: '.10,.14,.16' }, MOON = new THREE.Vector3(0.62, 0.72, -0.30).normalize(), ZENITH = new THREE.Vector3(0.08, 0.98, -0.14).normalize();
const { clamp } = THREE.MathUtils;

const bayed = (P) => (x, z) => { const v = (((z - P.south) % P.bay) + P.bay) % P.bay - P.bay / 2; return P.spring + groin(Math.min(Math.abs(x), P.half), P.half, v, P.bay / 2, P.rise); };
const D = VAULT.den, CORNER = D.r / Math.cos(Math.PI / 12), dome = (r) => D.spring + arc(Math.min(r, CORNER), CORNER, D.rise);
const CEILINGS = [[STACKS.south - 1.6, bayed(READING)], [SCRIPT.south - 1.6, bayed(STACKS)], [VAULT.south - 1.6, bayed(SCRIPT)], [VAULT.north + 0.7, bayed(VAULT)], [Infinity, (x, z) => dome(Math.hypot(x - D.x, z - D.z))]];
/** Underside of the roof above a point. */
export const libraryCeiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);

/** A floor plan's worth of building, common to all four. P: its measures. next: where the following room begins, or null. */
class Room {
  constructor(kit, solids, P, next, key, moonDir = MOON) {
    this.P = P; this.key = key; this.next = next; this.solids = solids; this.px = { value: 1 }; this.group = new THREE.Group(); kit.scene.add(this.group); this.cut = kit.cut; this.flags = kit.flags;
    this.shared = { ...kit.shared, moonDir: { value: moonDir }, lamp: { value: [] } }; this.panes = []; this.beams = []; this.candles = []; this.lamps = this.shared.lamp.value;
    const zone = (z) => Math.floor((z - P.south) / 28); this.k = new Mason(zone); this.b = new Books(zone); this.bays = Array.from({ length: Math.round((P.north - P.south) / P.bay) }, (_, i) => P.south + P.bay * (i + 0.5)); this.piers = this.bays.slice(1).map((z) => z - P.bay / 2);
  }

  /** ground: GLSL for the floor. pages: how many drift about, and from how high. */
  finish(kit, { light, ground, floor, tint = [2.2, 2.2, 2.2], pages = [70, 9], bare = false }) {
    const { shared, group, P } = this, n = this.lamps.length, L = lightOf(n, light), mat = (tex) => surface(shared, tex, this.key, L); this.wood = mat(this.cut); for (const m of this.k.build(this.wood)) group.add(m); for (const m of this.b.build(mat({ map: bookTexture() }))) group.add(m);
    const [x, z0, z1] = floor, g = new THREE.PlaneGeometry(x * 2, z1 - z0).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
    const f = new THREE.Mesh(g, surface(shared, bare ? {} : this.flags, this.key, L, ground(n))); if (!bare) f.material.color.setRGB(...tint); f.receiveShadow = true; group.add(f);
    if (this.panes.length) group.add(glassMesh(this.panes, shared)); if (this.beams.length) group.add(beamMesh(this.beams, shared)); if (this.extra) group.add(...this.extra);
    this.centre = { value: v3(0, 0, 0) }; this.drift = pageMesh(...pages, shared, this.centre); this.drift.material.uniforms.bounds.value.set(-P.half + 0.8, P.half - 0.8, P.south + 0.5, (this.end ?? P.north) - 0.5); group.add(...candleMesh(this.candles, shared, this.px), this.drift);
    this.drift.onBeforeRender = (r, s, camera) => this.centre.value.copy(camera.position); group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  lamp(x, y, z, w) { this.lamps.push(new THREE.Vector4(x, y, z, w)); }
  /** A few candles on something, by themselves too weak to count as a lamp. */
  stand(x, y, z, n = 1, r = 0.045) { for (let i = 0; i < n; i++) { const a = i * 2.4 + x + z, d = i ? 0.10 + 0.05 * i : 0; this.candles.push([x + Math.cos(a) * d, y, z + Math.sin(a) * d, 0.14 + 0.2 * rnd(i + z, x), r, 0]); } }
  /** A cloud of candles in the air, which lights what is below. */
  cloud(x, y, z, n, wide, w = 3) { for (let i = 0; i < n; i++) { const a = i * 2.4 + z, d = wide * Math.sqrt((i + 0.4) / n); this.candles.push([x + Math.cos(a) * d, y + (rnd(i + z, x + 3) - 0.4) * 2.4, z + Math.sin(a) * d, 0.24 + 0.24 * rnd(i, z + 1), 0.05 + 0.02 * rnd(i, 7), 1]); } this.lamp(x, y + 0.3, z, w); }

  vaults(rib = 0.24) {
    const { k, P } = this; for (const z of this.bays) vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 16, rib });
    for (const z of [P.south, ...this.piers, P.north]) k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z), 0.4), MOSS, undefined, { box: false });
  }
  /** Half-sunk shafts between the bays, with gilded rings. */
  shafts(r = 0.8) {
    const { k, P } = this, h = P.spring; for (const z of this.piers) for (const s of [-1, 1]) {
      k.add(column(r, [[0, 1.5, 1], [0.5, 1.5, 1], [0.65, 1.2, 1], [0.9, 1, 0], [h - 1, 1, 0], [h - 0.3, 1.45, 0.6], [h - 0.25, 1.6, 1], [h + 0.1, 1.6, 1], [h + 0.1, 0, 1]], 8, 32).translate(s * P.half, 0, z), MOSS, undefined, { box: false });
      for (const y of [0.95, h - 1.05]) k.add(new THREE.TorusGeometry(r * 1.12, 0.06, 6, 24).rotateX(Math.PI / 2).translate(s * P.half, y, z), GOLD, undefined, PLAIN); this.solids.push([s * P.half, z, r * 1.5 + 0.5, FAR]);
    }
  }
  /** A wall across the room. dir: 1 at its north end, -1 at the south. door: whether there is a pair in it. lights: openings with glass in them. */
  across(z, dir, { door = true, lights = [], deep = 1, wide = this.P.half + 1, high = this.P.spring + this.P.rise + 0.3, way = DOOR } = {}) {
    const { k } = this, F = frame(0, z, dir > 0 ? 0 : Math.PI); k.add(slab(-wide, wide, 0, high, lights.map(([u, w]) => opening(u, w, 7)), deep, door ? { u: 0, ...way } : null), STONE, F);
    for (const [u, w] of lights) { const top = w.spring + w.rise; k.add(sweep(trim(opening(u, w, 7), 0), 0.17), GOLD, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, top - w.y).translate(u, (top + w.y) / 2, 0), F, region: GLASS.tall, d: 0.5, glow: 1.2 }); }
    if (door) for (let i = 0; i < 4; i++) k.add(sweep([v3(-way.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.36, way.spring, way.rise + i * 0.42), -i * 0.12), v3(way.a + i * 0.36, 0, -i * 0.12)], 0.21), i % 2 ? GOLD : PALE, F, { box: false }); return F;
  }
  /** Solid walls along both sides and over the doors. */
  shell(half = this.P.half, z0 = this.P.south - 2, z1 = this.P.north) {
    const B = this.solids.boxes; for (const s of [-1, 1]) B.push([...(s > 0 ? [half, FAR] : [-FAR, -half]), 0, FAR, z0, z1]); if (this.next) this.gate(this.P.north, this.next);
  }
  gate(z0, z1, way = DOOR) { const B = this.solids.boxes, n = 4; for (const s of [-1, 1]) { const add = (a, b, y) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y, FAR, z0, z1]); add(way.a, FAR, 0); for (let i = 0; i < n; i++) add(way.a * i / n, way.a * (i + 1) / n, way.spring + arc(way.a * (i + 1) / n, way.a, way.rise)); } }

  /** A desk with a sloping top and an open book on it. yaw: the way its reader faces. */
  desk(x, z, yaw, i, { wide = 2.1, candle = true, stool = true, book = true } = {}) {
    const { k } = this, F = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z), box = (w, h, d, u, y, t, c, tilt = 0) => k.add(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(u, y, t), c, F, PLAIN);
    box(wide, 0.09, 1.1, 0, 1.0, 0, OAK); box(wide - 0.16, 0.02, 0.92, 0, 1.052, 0, BAIZE); for (const s of [-1, 1]) { box(0.12, 0.98, 0.9, s * (wide / 2 - 0.12), 0.49, 0, WALNUT); box(0.2, 0.1, 1.06, s * (wide / 2 - 0.12), 0.05, 0, WALNUT); } box(wide - 0.3, 0.42, 0.06, 0, 0.76, 0.34, WALNUT); box(wide + 0.05, 0.04, 0.05, 0, 1.03, -0.56, GOLD);
    box(0.92, 0.05, 0.66, 0, 1.17, -0.02, WALNUT, -0.32); const M = F.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.32, Math.PI, 0)).setPosition(0, 1.17, -0.04)); if (book) this.b.open(M, z, 0.62, i);      // open towards the reader
    if (candle) { const p = v3(wide * 0.36, 1.06, 0.2).applyMatrix4(F); k.add(new THREE.CylinderGeometry(0.10, 0.13, 0.04, 10).translate(p.x, p.y + 0.02, p.z), GOLD, undefined, PLAIN); this.stand(p.x, p.y + 0.03, p.z, 2, 0.04); }
    for (let j = 0, h = 1.06; j < 1 + (i % 3); j++) { const t = 0.09 + 0.05 * rnd(i, j), p = new THREE.Matrix4().makeRotationY(rnd(i, j + 4)).setPosition(-wide * 0.36, h + t / 2, 0.1); k.add(new THREE.BoxGeometry(0.4, t, 0.52), [[0.32, 0.07, 0.06], [0.07, 0.19, 0.13], [0.08, 0.13, 0.24]][(i + j) % 3], F.clone().multiply(p), PLAIN); k.add(new THREE.BoxGeometry(0.37, t * 0.7, 0.5).translate(0.03, 0, 0), PAPER, F.clone().multiply(p), PLAIN); h += t; }
    if (stool) { box(0.62, 0.09, 0.5, 0, 0.6, -1.1, OAK); for (const s of [-1, 1]) box(0.08, 0.58, 0.42, s * 0.24, 0.29, -1.1, WALNUT); }
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), hx = wide / 2 * c + 0.5 * s, hz = wide / 2 * s + 0.5 * c; this.solids.boxes.push([x - hx, x + hx, 0, 1.15, z - hz, z + hz]);
  }
  /** Loose sheets on the floor. */
  litter(n, x, z0, z1, seed) { for (let i = 0; i < n; i++) { const Z = z0 + (z1 - z0) * rnd(i, seed); this.b.leaf(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, 0, rnd(i, seed + 1) * 6.3, 'YXZ')).setPosition((rnd(i, seed + 2) * 2 - 1) * x, 0.02 + 0.012 * (i % 3), Z), Z, 0.34, 0.47, i, 0.03, 0.75); } }
  /** Books left in a heap or a pile. */
  pile(x, z, n, seed) { let y = 0; for (let i = 0; i < n; i++) { const t = 0.11 + 0.09 * rnd(i, seed), w = 0.46 + 0.14 * rnd(i, seed + 1), M = new THREE.Matrix4().makeRotationY(rnd(i, seed + 2) * 6.3).setPosition(x + 0.07 * (rnd(i, seed + 3) - 0.5), y + t / 2, z + 0.07 * (rnd(i, seed + 4) - 0.5)); this.k.add(new THREE.BoxGeometry(w, t, w * 1.35), [[0.30, 0.07, 0.06], [0.07, 0.18, 0.12], [0.08, 0.12, 0.22], [0.28, 0.17, 0.07], [0.17, 0.09, 0.22]][Math.floor(rnd(i, seed + 5) * 5)], M, PLAIN); this.k.add(new THREE.BoxGeometry(w * 0.94, t * 0.72, w * 1.3).translate(0.03, 0, 0.02), PAPER, M, PLAIN); y += t; } if (n > 4) this.solids.push([x, z, 0.85, y]); }
  /** A ladder leaning on the shelves of the wall on side s. */
  ladder(x, z, s, h) { const lean = 0.16, g = (o) => sweep([v3(x, 0, z + o), v3(x + s * h * lean, h, z + o)], 0.05, v3(0, 0, 1), 5); for (const o of [-0.3, 0.3]) this.k.add(g(o), OAK, undefined, PLAIN); for (let y = 0.4; y < h; y += 0.42) this.k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 5).rotateX(Math.PI / 2).translate(x + s * y * lean, y, z), OAK, undefined, PLAIN); }
  /** Where nobody stands, so nothing in the way is put there. */
  clear(x, z, r) { return this.spots.every(([a, b]) => Math.hypot(a - x, b - z) > r + 1.4); }
}

// ---------------------------------------------------------------- floors
const WOOD = (n) => /* glsl */`
  // herringbone oak, waxed, with a long green carpet
  vec2 t=wp.xz*1.25; vec2 r=vec2(t.x+t.y,t.x-t.y)*.7071; float s=mod(floor(r.x)+floor(r.y),2.); vec2 q=s<.5?r:r.yx; vec2 pl=vec2(q.x*4.,q.y); float id=h2(floor(pl)+s*17.), e=min(abs(fract(pl.x)-.5),.5), gap=smoothstep(.44,.49,e);
  float grain=n2(vec2(q.x*26.,q.y*2.+id*9.))*.5+n2(vec2(q.x*70.,q.y*5.))*.3; vec3 base=mix(vec3(.115,.055,.026),vec3(.30,.165,.075),id*.6+grain*.45); base*=1.-gap*.55; float worn=n2(wp.xz*2.6)*.4+n2(wp.xz*9.)*.2; base=mix(base,vec3(.15,.13,.11),smoothstep(.5,.9,n2(wp.xz*.33+2.))*.35);
  float cx=abs(wp.x)+worn*.10, rug=smoothstep(2.42,2.37,cx)*step(2.,wp.z)*step(wp.z,82.)*step(.10,worn); vec3 dye=mix(vec3(.012,.085,.062),vec3(.42,.26,.07),smoothstep(1.92,1.96,cx)*smoothstep(2.2,2.16,cx)); vec2 dm=abs(fract(vec2(wp.x/1.3+.5,wp.z/2.2))-.5); float dia=dm.x+dm.y; dye=mix(dye,vec3(.36,.22,.06),step(cx,1.8)*(1.-smoothstep(.02,.04,abs(dia-.36)))*.8); dye=mix(dye,vec3(.20,.02,.03),step(cx,1.8)*step(dia,.14));
  base=mix(base,dye*(.6+.6*n2(wp.xz*vec2(26.,9.))),rug); reflectedLight.indirectDiffuse+=base*lit*1.3; ${mirror(n, '(1.-rug*.95)*(1.-gap*.5)*.75')}`;
const FLAG = (n) => /* glsl */`
  // old flagstones with a strip of brass let in along the aisles
  vec3 base=diffuseColor.rgb*(.75+.4*n2(wp.xz*.5))*vec3(.90,.98,1.); float px=fwidth(wp.x)+.01, worn=n2(wp.xz*3.); for(int i=0;i<2;i++){ float c=i==0?3.1:3.4; base=mix(base,vec3(.50,.32,.11),(1.-smoothstep(.03,.03+px,abs(abs(wp.x)-c)))*.8*step(.2,worn)); }
  vec2 g=vec2(wp.x,mod(wp.z-93.6+6.,12.)-6.); float r=length(g), a=atan(g.x,g.y); float star=abs(r-(1.35+.55*cos(a*8.))); base=mix(base,vec3(.50,.32,.11),((1.-smoothstep(.03,.03+px,star))+(1.-smoothstep(.03,.03+px,abs(r-2.3))))*.75*step(.2,worn));
  reflectedLight.indirectDiffuse+=base*lit*1.25*grime; ${mirror(n, '.45*smoothstep(.45,.75,n2(wp.xz*.27+5.))')}`;
const SPILT = (n) => /* glsl */`
  // pale stone that has had ink spilt on it for centuries
  vec3 base=diffuseColor.rgb*(.9+.35*n2(wp.xz*.5))*vec3(1.08,1.02,.90); float b=n2(wp.xz*.42+3.)*.62+n2(wp.xz*1.3)*.28+n2(wp.xz*4.1)*.10, near=smoothstep(8.5,3.,length(wp.xz-vec2(0.,211.2)))*.30; float ink=smoothstep(.60,.635,b+near); float edge=smoothstep(.55,.60,b+near)*(1.-ink);
  base=mix(base,vec3(.012,.011,.022),ink); base*=1.-.45*edge; reflectedLight.indirectDiffuse+=base*lit*1.25*mix(grime,1.,ink); ${mirror(n, '(.10+1.1*ink)')}`;
const STARS = (n) => /* glsl */`
  // black slate, and round the dome a chart of the heavens in gold leaf
  vec2 q=wp.xz-vec2(${D.x.toFixed(1)},${D.z.toFixed(1)}); float r=length(q), a=atan(q.x,q.y), px=fwidth(r)+.012, worn=n2(wp.xz*3.)*.4+n2(wp.xz*9.)*.25, line=0., in_=step(r,18.4);
  for(int i=0;i<6;i++){ float R=i==0?4.:i==1?4.25:i==2?9.:i==3?12.4:i==4?14.6:14.9; line=max(line,1.-smoothstep(.035,.035+px,abs(r-R))); }
  float k=a*12./6.28318, ray=abs(fract(k)-.5)*6.28318/12.*r, w=.62*smoothstep(9.,4.25,r); line=max(line,(1.-smoothstep(.035,.035+px,abs(ray-w)))*step(4.25,r)*step(r,9.)); line=max(line,(1.-smoothstep(.03,.03+px,abs(fract(k*3.)-.5)*6.28318/36.*r))*step(12.4,r)*step(r,14.6)*.8);
  vec2 off=q-vec2(2.4,-3.); float er=length(off); line=max(line,(1.-smoothstep(.03,.03+px,abs(er-6.6)))*.7); vec2 c=floor(q*1.1), f=fract(q*1.1)-.5; float h=h2(c+31.); line=max(line,step(.90,h)*(1.-smoothstep(.04,.10,length(f-vec2(h2(c)-.5,h2(c+7.)-.5)*.6)))*step(4.4,r));
  float strip=step(wp.z,${VAULT.north.toFixed(1)})*(1.-smoothstep(.03,.03+px,abs(abs(wp.x)-2.6))); vec3 base=diffuseColor.rgb*vec3(.38,.46,.52)*(.8+.4*n2(wp.xz*.5)); float gold=max(line*in_,strip)*step(.16,worn); base=mix(base,vec3(.80,.50,.14),gold*.9); reflectedLight.indirectDiffuse+=base*lit*1.3*mix(grime,1.,gold); ${mirror(n, '(.35+.9*gold)')}`;

// ---------------------------------------------------------------- the rooms
/** Two storeys of shelves with a gallery between them, and rows of desks where suits of armour sit and read. */
export class Reading extends Room {
  constructor(kit, solids, spawns) {
    super(kit, solids, READING, STACKS.south, 'reading'); const { k, b, P } = this, WIN = { a: 1.8, y: 10.0, spring: 14.0, rise: 3.0 }; this.spots = spawns.map((s) => s.at); this.vaults(); this.shafts();
    for (const s of [-1, 1]) this.bays.forEach((z, i) => {
      const F = frame(s * P.half, z, s * Math.PI / 2), id = i * 2 + (s > 0), top = WIN.spring + WIN.rise; k.add(slab(-6, 6, 9, P.spring + P.rise + 0.2, [opening(0, WIN, 8)], 0.9), SLATE, F); k.add(sweep(trim(opening(0, WIN, 8), 0), 0.18), GOLD, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(WIN.a * 2, top - WIN.y).translate(0, (top + WIN.y) / 2, 0), F, region: GLASS.tall, d: 0.5, glow: s > 0 ? 1.3 : 0.7 });
      bookcase(k, b, F, z, { u0: -4.7, u1: 4.7, y1: 4.2, real: 5, seed: id + 1 }); bookcase(k, b, F, z, { u0: -4.7, u1: 4.7, y0: 4.75, y1: 8.8, real: 0, seed: id + 40 }); k.add(new THREE.PlaneGeometry(12, 9.2).rotateY(Math.PI).translate(0, 4.6, 0), DARK, F);
      // the gallery, and its rail
      k.add(new THREE.BoxGeometry(12, 0.24, 1.9).translate(0, 4.58, -0.95), WALNUT, F, PLAIN); k.add(new THREE.BoxGeometry(12, 0.1, 0.1).translate(0, 4.72, -1.86), GOLD, F, PLAIN); k.add(new THREE.BoxGeometry(12, 0.08, 0.12).translate(0, 5.62, -1.8), OAK, F, PLAIN); for (let j = 0; j < 24; j++) k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5).translate(-5.75 + j * 0.5, 5.17, -1.8), j % 4 ? IRON : GOLD, F, PLAIN);
      for (const u of [-4.9, 4.9]) k.add(sweep([v3(u, 3.4, -0.75), v3(u, 3.7, -1.3), v3(u, 4.4, -1.75)], 0.07, v3(1, 0, 0), 5), GOLD, F, { box: false });
      if (s > 0) for (const o of [-1.0, 0.7]) this.beams.push({ a: v3(P.half - 0.4, 15, z + o - 0.7), b: v3(P.half - 0.4, 11, z + o + 0.7), dir: MOON, len: 18, c: i % 2 ? [0.16, 0.26, 0.38] : [0.14, 0.30, 0.34] });
      solids.boxes.push(s > 0 ? [P.half - 1.9, FAR, 4.46, 4.74, z - 6, z + 6] : [-FAR, -P.half + 1.9, 4.46, 4.74, z - 6, z + 6], s > 0 ? [P.half - 0.78, FAR, 0, FAR, z - 4.8, z + 4.8] : [-FAR, -P.half + 0.78, 0, FAR, z - 4.8, z + 4.8]);
      if (i % 3 === (s > 0 ? 1 : 0)) this.ladder(s * (P.half - 1.55), z + 2.4, s, 4.4);
    });
    this.across(P.south, -1, { door: false, lights: [-6, 0, 6].map((u) => [u, { a: u ? 1.4 : 1.9, y: u ? 7 : 9, spring: u ? 11 : 13.4, rise: 3 }]) }); this._barred(); this.across(P.north, 1, { deep: STACKS.south - 1 - P.north, lights: [[0, { a: 2, y: 12.2, spring: 15, rise: 2.6 }]] });
    // desks: those who read at some of them are in the way later on
    const taken = spawns.filter((s) => s.kind === 'armor'); let i = 0; for (const z of [9, 15, 27, 33, 45, 51, 63, 69, 76]) for (const s of [-1, 1]) { const x = s * 5.6, seat = taken.find((t) => Math.sign(t.at[0]) === s && Math.abs(t.at[1] - z) < 2.9); i++; if (seat) { this.desk(seat.at[0] - s * 1.12, seat.at[1], -s * Math.PI / 2, i, { stool: true }); continue; } if (rnd(i, 9) > 0.22 && this.clear(x, z, 0.8)) this.desk(x, z, -s * Math.PI / 2, i); else if (this.clear(x, z, 0)) this.pile(x + s, z, 3 + (i % 5), i); }
    for (const [j, z] of [6, 18, 30, 42, 54, 66, 78].entries()) { this.cloud((j % 2 ? 1 : -1) * 2.6, 6.3 + 0.5 * (j % 3), z, 13, 3.4, 3.6); if (j % 2) for (const s of [-1, 1]) this.lamp(s * 6.4, 2.0, z, 1.9); }
    this.litter(60, 9, 2, 82, 5); this.shell(); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.9]);
    this.finish(kit, { light: { ...GLOOM, moon: windowMoon({ half: P.half, south: P.south, north: P.north, bay: P.bay, a: WIN.a, y0: WIN.y, y1: 17 }) }, ground: WOOD, floor: [13, P.south - 1, STACKS.south - 1], pages: [60, 9], bare: true });
  }

  /** The way in, long since nailed up. */
  _barred() {
    const { k, P } = this, S = frame(0, P.south, Math.PI), leaf = new THREE.Shape(); leaf.moveTo(-DOOR.a, 0); leaf.lineTo(DOOR.a, 0); for (const p of archPoints(0, DOOR.a, 3.4, 3).reverse()) leaf.lineTo(p.x, p.y); leaf.closePath(); k.add(new THREE.ExtrudeGeometry(leaf, { depth: 0.14, bevelEnabled: false }).translate(0, 0, -0.15), WALNUT, S, PLAIN);
    k.add(sweep([v3(-DOOR.a, 0, -0.1), ...trim(archPoints(0, DOOR.a, 3.4, 3), -0.1), v3(DOOR.a, 0, -0.1)], 0.22), GOLD, S, { box: false }); for (const [y, a] of [[1.6, 0.1], [3.4, -0.12]]) k.add(new THREE.BoxGeometry(7.2, 0.4, 0.2).rotateZ(a).translate(0, y, -0.32), OAK, S, PLAIN);
    for (const s of [-1, 1]) bookcase(k, this.b, S, P.south, { u0: s > 0 ? 4.6 : -10, u1: s > 0 ? 10 : -4.6, y1: 6, seed: 80 + s });
  }
}

/** Shelves as tall as houses with alleys between them. One has come down across the middle. */
export class Stacks extends Room {
  constructor(kit, solids, spawns) {
    super(kit, solids, STACKS, SCRIPT.south, 'stacks'); const { k, b, P } = this; this.spots = spawns.map((s) => s.at); this.vaults(0.3); this.shafts(0.95); const B = solids.boxes;
    for (const s of [-1, 1]) this.bays.forEach((z, i) => { const F = frame(s * P.half, z, s * Math.PI / 2); k.add(slab(-6, 6, 0, P.spring + P.rise + 0.2, [], 0.6), SLATE, F); bookcase(k, b, F, z, { u0: -4.6, u1: 4.6, y1: 11.6, real: 2.6, seed: i * 2 + (s > 0) + 100, step: 0.95 }); B.push(s > 0 ? [P.half - 0.78, FAR, 0, FAR, z - 4.8, z + 4.8] : [-FAR, -P.half + 0.78, 0, FAR, z - 4.8, z + 4.8]); });
    // the free-standing ones: [x, middle z, length, height]
    this.cases = []; for (const [i, z] of [97, 111, 125, 139, 153].entries()) for (const s of [-1, 1]) { this._case(s * 5.4, z, 8.4, 9.2 + 1.2 * (i % 2), i * 4 + s + 200); if (i !== 2) this._case(s * 10.6, z + 5, 8.4, 8.2 + 1.4 * ((i + 1) % 2), i * 4 + s + 300); }
    // the one that fell leans on its neighbour over the aisle: fly over it, or walk through beneath
    { const F = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, Math.PI / 2, 0.98, 'ZYX')).setPosition(-4.6, 0.25, 162.2); for (const q of [0, 1]) bookcase(k, b, q ? F.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)) : F, 162, { u0: -2.6, u1: 2.6, y1: 9.6, out: 0.6, seed: 401 + q, gaps: 0.45, real: 12 }); for (let i = 0; i < 7; i++) { const x = -4.6 + i * 1.36, y = i * 0.92; B.push([x - 0.3, x + 1.5, Math.max(0, y - 0.75), y + 1.6, 159.5, 164.9]); } this._case(6.6, 162.2, 6, 9.4, 420, 1); }
    this.across(P.south, -1, { high: 28.7 }); this.across(P.north, 1, { deep: SCRIPT.south - 1 - P.north, lights: [[0, { a: 2, y: 12.6, spring: 16, rise: 3 }]] });
    for (const [j, z] of [92, 104, 118, 132, 146, 157, 168].entries()) { this.cloud((j % 2 ? 1 : -1) * 0.9, 7.4 + 0.7 * (j % 3), z, 13, 2.6, 4.0); } for (const [j, z] of [104, 118, 132, 146].entries()) for (const s of [-1, 1]) if ((j + (s > 0)) % 2) this.cloud(s * 8.1, 5, z, 6, 1.6, 2.6); for (const s of [-1, 1]) this.cloud(s * 13.4, 5.4, 125, 5, 1.2, 2.2);
    for (let i = 0; i < 26; i++) { const x = (rnd(i, 60) * 2 - 1) * 13, z = 91 + rnd(i, 61) * 78; if (this.clear(x, z, 0.4) && this.cases.every((c) => Math.abs(x - c[0]) > 1.5 || Math.abs(z - c[1]) > c[2] / 2 + 0.6) && Math.abs(x) > (z < 106 ? 4.4 : 3.2) && !(z > 156 && z < 168)) this.pile(x, z, 2 + Math.floor(rnd(i, 62) * 9), i + 500); }
    for (const [x, z, s] of [[-3.1, 113, -1], [3.1, 138, 1], [-13.3, 104, -1]]) this.ladder(x, z, s, 7.5); this.litter(110, 13, 89, 170, 15); this.shell();
    this.finish(kit, { light: { low: '.15,.135,.12', high: '.075,.13,.155' }, ground: FLAG, floor: [18, P.south - 1, SCRIPT.south - 1], pages: [130, 13] });
  }

  _case(x, z, long, tall, seed, thin = 1) { for (const s of [-1, 1]) bookcase(this.k, this.b, frame(x, z, s * Math.PI / 2), z, { u0: -long / 2, u1: long / 2, y1: tall, out: 0.66 * thin, seed: seed * 2 + (s > 0), real: 4.4, back: s > 0, gaps: 0.16 }); for (const e of [-1, 1]) { this.k.add(new THREE.BoxGeometry(1.36, tall, 0.12).translate(x, tall / 2, z + e * (long / 2 + 0.06)), WALNUT, undefined, PLAIN); this.k.add(new THREE.BoxGeometry(0.8, 1.1, 0.06).translate(x, 2.2, z + e * (long / 2 + 0.13)), GOLD, undefined, PLAIN); } this.solids.boxes.push([x - 0.78, x + 0.78, 0, tall + 0.2, z - long / 2 - 0.15, z + long / 2 + 0.15]); this.cases.push([x, z, long]); }
}

/** Where the books were written: slanting desks, sheets hung up to dry, and a well of ink that has overflowed. */
export class Scriptorium extends Room {
  constructor(kit, solids, spawns) {
    super(kit, solids, SCRIPT, VAULT.south, 'scriptorium'); const { k, b, P } = this, WIN = { a: 2.1, y: 2.4, spring: 11.2, rise: 3.8 }; this.spots = spawns.map((s) => s.at); this.vaults(); this.shafts(0.8);
    this.bays.forEach((z, i) => { for (const s of [-1, 1]) {
      const F = frame(s * P.half, z, s * Math.PI / 2), top = WIN.spring + WIN.rise;
      if (s > 0) { k.add(slab(-6, 6, 0, P.spring + P.rise + 0.2, [opening(0, WIN, 8)], 0.9), SLATE, F); k.add(sweep(trim(opening(0, WIN, 8), 0), 0.2), PALE, F, { box: false }); k.add(new THREE.BoxGeometry(5.2, 0.24, 0.7).translate(0, WIN.y - 0.1, 0), PALE, F); this.panes.push({ geo: new THREE.PlaneGeometry(WIN.a * 2, top - WIN.y).translate(0, (top + WIN.y) / 2, 0), F, region: GLASS.tall, d: 0.5, glow: 1.5 }); for (const o of [-1.1, 0.8]) this.beams.push({ a: v3(P.half - 0.4, 12.4, z + o - 0.8), b: v3(P.half - 0.4, 5, z + o + 0.8), dir: MOON, len: 14, c: i % 2 ? [0.20, 0.30, 0.46] : [0.18, 0.36, 0.42] }); }
      else { k.add(slab(-6, 6, 0, P.spring + P.rise + 0.2, [], 0.6), SLATE, F); bookcase(k, b, F, z, { u0: -4.6, u1: 4.6, y1: 8.4, real: 3.4, seed: i + 600 }); solids.boxes.push([-FAR, -P.half + 0.78, 0, FAR, z - 4.8, z + 4.8]); }
    } });
    this.across(P.south, -1, { high: 22.2 }); this.across(P.north, 1, { deep: VAULT.south - 1 - P.north, high: 22.2, lights: [[0, { a: 1.9, y: 11.6, spring: 14, rise: 2.6 }]] });
    const taken = spawns.filter((s) => s.kind === 'armor'); for (const t of taken) this.desk(t.at[0] + Math.sin(t.yaw) * 1.12, t.at[1] + Math.cos(t.yaw) * 1.12, t.yaw, Math.round(t.at[1]));
    let i = 30; for (const z of [181, 187, 194, 201, 221, 228, 235, 241]) for (const x of [-7.6, -4.6, 4.6, 7.6]) { i++; if (rnd(i, 9) > 0.3 && this.clear(x, z, 1.3)) this.desk(x, z, 0, i, { wide: 1.9 }); }
    // lines across the room with sheets on them
    for (const [j, z] of [179, 184, 191, 198, 204.5, 218, 225, 232, 239].entries()) { const y = 5.4 + 0.7 * (j % 2), at = (x) => y - 0.9 * (1 - (x / P.half) ** 2); k.add(sweep(Array.from({ length: 17 }, (_, q) => v3(-P.half + q / 8 * P.half, at(-P.half + q / 8 * P.half), z)), 0.018, v3(0, 0, 1), 4), OAK, undefined, PLAIN); for (let q = 0; q < 13; q++) { const x = -9.6 + q * 1.6 + 0.4 * rnd(q, j); if (rnd(q, j + 70) < 0.28) continue; for (const f of [0, Math.PI]) b.leaf(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05 * (rnd(q, j) - 0.5), f + 0.3 * (rnd(q, j + 9) - 0.5) * (f ? -1 : 1) * 0, 0)).setPosition(x, at(x) - 0.62, z), z, 0.86, 1.2, q + j, 0.05, 0.9); } }
    // the well
    const W = [0, 211.2]; k.add(new THREE.LatheGeometry([[2.5, 0], [3.3, 0], [3.3, 0.22], [3.05, 0.3], [3.0, 0.72], [3.2, 0.8], [3.2, 0.95], [2.7, 0.95], [2.6, 0.8], [2.6, 0.5]].map((p) => new THREE.Vector2(...p)), 24).translate(W[0], 0, W[1]), PALE); k.add(new THREE.TorusGeometry(3.05, 0.05, 6, 40).rotateX(Math.PI / 2).translate(W[0], 0.96, W[1]), GOLD, undefined, PLAIN); solids.push([...W, 3.7, 0.95]);
    this.extra = [this._ink(W)]; for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283; this.stand(Math.cos(a) * 3.0 + W[0], 0.95, Math.sin(a) * 3.0 + W[1], 2, 0.06); } this.cloud(...[W[0], 6.6, W[1]], 14, 3, 3.6);
    for (const [j, z] of [180, 192, 200.5, 222, 231, 242].entries()) this.cloud((j % 2 ? 1 : -1) * 4.4, 7.0, z, 9, 3, 3.4); this.litter(90, 10, 177, 246, 25); this.shell();
    this.finish(kit, { light: { low: '.16,.13,.11', high: '.10,.14,.17', moon: windowMoon({ half: P.half, south: P.south, north: P.north, bay: P.bay, a: WIN.a, y0: WIN.y, y1: 15 }) }, ground: SPILT, floor: [14, P.south - 1, VAULT.south - 1], tint: [2.5, 2.4, 2.2], pages: [70, 8] });
  }

  _ink([x, z]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(2.7, 40).rotateX(-Math.PI / 2).translate(x, 0.74, z), new THREE.ShaderMaterial({ uniforms: { time: this.shared.time }, vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 w; uniform float time; void main(){ vec2 p=w.xz; vec3 n=normalize(vec3(.10*sin(p.x*3.1+time*.9)+.06*sin(p.y*5.3-time*1.3),1.,.10*cos(p.y*2.7+time*.8)+.06*sin(p.x*6.1+time))); vec3 R=reflect(normalize(w-cameraPosition),n); float g=pow(max(0.,dot(R,normalize(vec3(.2,.9,.4)))),24.), f=pow(1.-max(0.,R.y),2.); gl_FragColor=vec4(vec3(.006,.006,.014)+vec3(1.1,.62,.24)*g+vec3(.03,.06,.10)*f,1.); }' })); return m;
  }
}

/** A short hall, then the dome. The manuscript stands open under its far side; its boss is in dragon.js. */
export class Vault extends Room {
  constructor(kit, solids, spawns) {
    super(kit, solids, VAULT, null, 'vault', ZENITH); const { k, b, P } = this, B = solids.boxes; this.spots = spawns.map((s) => s.at); this.end = D.z + D.r - 1; this.vaults(0.22); this.shafts(0.6);
    for (const s of [-1, 1]) this.bays.forEach((z, i) => { const F = frame(s * P.half, z, s * Math.PI / 2); k.add(slab(-4, 4, 0, P.spring + P.rise + 0.2, [], 0.6), SLATE, F); bookcase(k, b, F, z, { u0: -3.0, u1: 3.0, y1: 6.6, real: 3.4, seed: i * 2 + (s > 0) + 700 }); B.push(s > 0 ? [P.half - 0.78, FAR, 0, FAR, z - 3.1, z + 3.1] : [-FAR, -P.half + 0.78, 0, FAR, z - 3.1, z + 3.1]); });
    this.across(P.south, -1, { high: 14.7 }); this.across(P.north, 1, { deep: 0.8, high: 14.7, way: P.arch }); for (const z of [257, 268]) this.cloud(0, 5.6, z, 7, 2, 3.2);
    for (const t of spawns.filter((s) => s.kind === 'armor')) this.desk(t.at[0] + Math.sin(t.yaw) * 1.12, t.at[1] + Math.cos(t.yaw) * 1.12, t.yaw, Math.round(t.at[1]), { wide: 1.7 });
    this._dome(k, b); this._manuscript(k); for (const s of [-1, 1]) B.push(s > 0 ? [P.half, FAR, 0, FAR, P.south - 2, P.north] : [-FAR, -P.half, 0, FAR, P.south - 2, P.north]); this.gate(P.north, D.z - D.r + 0.2, P.arch);
    solids.rooms.push({ z0: D.z - D.r, z1: Infinity, x: D.x, z: D.z, planes: Array.from({ length: 12 }, (_, i) => i).filter((i) => i !== 6).map((i) => [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6), D.r - 0.75]) });
    this.litter(40, 12, 280, 303, 35);
    this.finish(kit, { light: { low: '.15,.13,.12', high: '.08,.12,.16', moon: /* glsl */`vec3 moon(vec3 p){ if(p.z<275.6) return vec3(0.); vec3 g=p+moonDir*(max(0.,28.-p.y)/moonDir.y); return vec3(.42,.72,.95)*smoothstep(3.6,2.5,length(g.xz-vec2(${D.x.toFixed(1)},${D.z.toFixed(1)})))*2.2; }` }, ground: STARS, floor: [21, P.south - 1, D.z + D.r + 2], tint: [2.3, 2.3, 2.4], pages: [90, 12] });
  }

  _dome(k, b) {
    const half = D.r * Math.tan(Math.PI / 12), at = (a, r, y = 0) => v3(D.x + Math.sin(a) * r, y, D.z + Math.cos(a) * r);
    for (let i = 0; i < 12; i++) {
      const th = i * Math.PI / 6, c = Math.cos(th), s = Math.sin(th), F = frame(D.x + s * D.r, D.z + c * D.r, th), way = i === 6 ? { u: 0, ...VAULT.arch } : null, slit = { a: 0.7, y: 14.4, spring: 16, rise: 1.4 };
      k.add(slab(-half - 0.25, half + 0.25, 0, 18.6, [opening(0, slit, 5)], 0.8, way), SLATE, F); k.add(sweep(trim(opening(0, slit, 5), 0), 0.12), GOLD, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(1.4, 3).translate(0, 15.9, 0), F, region: GLASS.tall, d: 0.4, glow: 1.2 });
      if (way) for (let j = 0; j < 4; j++) k.add(sweep([v3(-way.a - j * 0.34, 0, -j * 0.12), ...trim(archPoints(0, way.a + j * 0.34, way.spring, way.rise + j * 0.42), -j * 0.12), v3(way.a + j * 0.34, 0, -j * 0.12)], 0.2), j % 2 ? GOLD : PALE, F, { box: false });
      else { bookcase(k, b, F, D.z + c * D.r, { u0: -half + 0.75, u1: half - 0.75, y1: 6.2, real: 3.6, seed: i + 800 }); bookcase(k, b, F, D.z + c * D.r, { u0: -half + 0.75, u1: half - 0.75, y0: 6.7, y1: 12.8, real: 0, seed: i + 820 }); k.add(new THREE.BoxGeometry(half * 2, 0.2, 1.3).translate(0, 6.54, -0.65), WALNUT, F, PLAIN); k.add(new THREE.BoxGeometry(half * 2 - 0.4, 0.07, 0.08).translate(0, 7.35, -1.2), GOLD, F, PLAIN); for (let j = 0; j < 14; j++) k.add(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 5).translate(-half + 0.5 + j * (half * 2 - 1) / 13, 6.98, -1.2), IRON, F, PLAIN); }
      const a = th + Math.PI / 12; k.add(column(0.62, [[0, 1.4, 1], [0.4, 1.4, 1], [0.55, 1, 0], [D.spring - 0.7, 1, 0], [D.spring - 0.1, 1.5, 0.6], [D.spring + 0.1, 1.6, 1], [D.spring + 0.1, 0, 1]], 6, 24).translate(at(a, CORNER - 0.35).x, 0, at(a, CORNER - 0.35).z), MOSS, undefined, { box: false });
      k.add(sweep(Array.from({ length: 13 }, (_, j) => { const r = D.eye + (CORNER - D.eye) * Math.cos(j / 12 * Math.PI / 2); return at(a, r, dome(r) - 0.08); }), 0.26, v3(Math.cos(a), 0, -Math.sin(a))), GOLD, undefined, { box: false });
      const shell = web((u, v) => { const d = D.eye + 0.2 + (D.r - D.eye - 0.2) * Math.min(1, v), S = (u * 2 - 1) * half * d / D.r; return v3(D.x + s * d + c * S, dome(Math.hypot(d, S)), D.z + c * d - s * S); }, 8, 14), w = shell.attributes.uv; for (let q = 0; q < w.count; q++) { const v = Math.floor(q / 9) / 14, d = D.eye + (D.r - D.eye) * v; w.setXY(q, ((q % 9) / 4 - 1) * half * d / D.r, Math.acos(Math.min(1, d / CORNER)) * CORNER); } k.add(shell, [0.24, 0.34, 0.42], undefined, { box: false });
    }
    const ring = (r, y, n = 48) => Array.from({ length: n + 1 }, (_, i) => at(i / n * 6.2832, r, y)); k.add(sweep(ring(D.eye + 0.2, dome(D.eye) - 0.05), 0.42, v3(0, 1, 0.01), 8), GOLD, undefined, { box: false }); for (const r of [8.5, 13.5]) k.add(sweep(ring(r, dome(r) - 0.05), 0.2, v3(0, 1, 0.01)), GOLD, undefined, { box: false });
    const drum = new THREE.CylinderGeometry(D.eye + 0.25, D.eye + 0.25, 3.5, 32, 1, true); drum.scale(-1, 1, 1); k.add(drum.translate(D.x, dome(D.eye) + 1.7, D.z), PALE);
    const y = dome(D.eye); for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4; this.beams.push({ a: at(q, 2.7, y), b: at(q + Math.PI, 2.7, y), dir: ZENITH, len: y / ZENITH.y, c: [0.22, 0.42, 0.52] }); }
    for (let i = 0; i < 6; i++) { const p = at((i + 0.5) * Math.PI / 3, 12.5); this.cloud(p.x, 9.6 + (i % 2), p.z, 9, 2.6, 4.2); }
  }

  /** The book itself, twice as tall as a house door. */
  _manuscript(k) {
    const M = VAULT.book, tall = M.y + M.h + 0.35, sheet = (q) => new THREE.Matrix4().makeRotationY(Math.PI + q * M.turn).setPosition(0, 0, M.z); this.leaves = [];
    for (const [w, h, d, y, z] of [[17.5, 0.5, 5.6, 0.25, 0.9], [16.4, 0.5, 4.4, 0.75, 1.1], [15.4, 0.7, 2.6, 1.35, 1.3]]) k.add(new THREE.BoxGeometry(w, h, d).translate(0, y, M.z + z), MOSS); for (const y of [0.52, 1.02]) k.add(new THREE.BoxGeometry(y < 1 ? 17.6 : 16.5, 0.06, y < 1 ? 5.7 : 4.5).translate(0, y, M.z + (y < 1 ? 0.9 : 1.1)), GOLD, undefined, PLAIN);
    for (const q of [-1, 1]) {
      const F = sheet(q); k.add(new THREE.BoxGeometry(M.w + 0.45, M.h + 0.7, 0.3).translate(-q * (M.w / 2 + 0.05), M.y + M.h / 2, -0.62), [0.26, 0.05, 0.05], F, PLAIN); k.add(new THREE.BoxGeometry(M.w, M.h, 0.42).translate(-q * M.w / 2, M.y + M.h / 2, -0.25), PAPER, F, PLAIN);
      for (const u of [0.12, 0.98]) for (const v of [0.02, 0.98]) k.add(new THREE.BoxGeometry(1, 1, 0.38).translate(-q * u * M.w, M.y + v * M.h, -0.64), GOLD, F, PLAIN);
      const g = new THREE.PlaneGeometry(M.w, M.h, 1, 1).translate(-q * M.w / 2, M.y + M.h / 2, 0).applyMatrix4(F), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: folio(q) }, glow: { value: 0 }, flash: this.shared.flash, time: this.shared.time }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
        fragmentShader: 'uniform sampler2D map; uniform float glow, flash, time; varying vec2 u; varying vec3 w; void main(){ vec3 c=texture2D(map,u).rgb; float gold=smoothstep(.10,.34,c.r-c.b)*smoothstep(.42,.70,c.r)*(1.-smoothstep(.5,.62,c.b)); float s=pow(.5+.5*sin(w.x*.9+w.y*.7-cameraPosition.x*.8-cameraPosition.y*.6),6.); c=c*vec3(.92,.70,.46)*(.62+.10*sin(time*3.1+w.x)*.4)*(1.+flash*.8); c+=gold*s*vec3(.9,.55,.16); gl_FragColor=vec4(c+c*glow*vec3(1.6,1.1,.5),1.); }' })); m.frustumCulled = false; this.leaves.push(m);
    }
    k.add(new THREE.CylinderGeometry(0.42, 0.42, M.h + 0.9, 12).translate(0, M.y + M.h / 2, M.z + 0.55), [0.22, 0.04, 0.04], undefined, PLAIN); for (const s of [-1, 1]) { k.add(sweep([v3(s * 4, 1.6, M.z + 1.4), v3(s * 4.4, tall * 0.5, M.z + 3.4), v3(s * 3.6, tall + 0.8, M.z + 2.4)], 0.3, v3(1, 0, 0), 8), GOLD, undefined, { box: false }); this.stand(s * 8.1, 0.5, M.z - 1.3, 6, 0.09); this.stand(s * 5.2, 0.5, M.z - 1.6, 4, 0.08); this.lamp(s * 6.4, 1.6, M.z - 2.2, 3); }
    this.extra = this.leaves; this.solids.boxes.push([-8.9, 8.9, 0, 1.0, M.z - 1.9, M.z + 7], [-8, 8, 0, tall + 0.4, M.z - 0.9, M.z + 7]);
  }
}

/** One of the great pages. q: -1 for the one on the reader's right, where the dragon is drawn; the other is written. */
export function folio(q) {
  const W = 1024, H = 1440, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); vellum(g, 0, 0, W, H, q + 5); const art = q < 0;
  // a border of leaves and berries
  g.strokeStyle = '#b8862c'; g.lineWidth = 12; g.strokeRect(46, 46, W - 92, H - 92); g.lineWidth = 3; g.strokeStyle = '#6a2018'; g.strokeRect(62, 62, W - 124, H - 124); g.strokeRect(118, 118, W - 236, H - 236);
  const edge = (t) => { const a = W - 180, b = H - 180, s = (t % 1) * 2 * (a + b); return s < a ? [90 + s, 90] : s < a + b ? [90 + a, 90 + s - a] : s < 2 * a + b ? [90 + a - (s - a - b), 90 + b] : [90, 90 + b - (s - 2 * a - b)]; }; g.lineWidth = 4; g.strokeStyle = '#2d5a34'; g.beginPath(); for (let i = 0; i <= 900; i++) { const [x, y] = edge(i / 900); g.lineTo(x + 9 * Math.sin(i * 0.33), y + 9 * Math.cos(i * 0.33)); } g.stroke();
  for (let i = 0; i < 190; i++) { const [x, y] = edge(i / 190), a = i * 2.1; g.fillStyle = ['#2d6a3c', '#2d6a3c', '#a3271f', '#1d3f8a', '#c9952e'][i % 5]; g.beginPath(); if (i % 5 < 2) g.ellipse(x + 13 * Math.cos(a), y + 13 * Math.sin(a), 13, 5, a, 0, 7); else g.arc(x + 14 * Math.cos(a), y + 14 * Math.sin(a), 6, 0, 7); g.fill(); }
  if (!art) { initial(g, 150, 160, 330, 'D'); script(g, 505, 172, 370, 320, 46, 3, '#2a1a0c'); script(g, 150, 520, 725, 760, 46, 8, '#2a1a0c'); } else { g.fillStyle = 'rgba(29,63,138,.10)'; g.fillRect(122, 122, W - 244, H - 244); g.strokeStyle = 'rgba(184,134,44,.35)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) for (let j = 0; j < 36; j++) { const x = 140 + i * 30, y = 142 + j * 33; if ((i + j) % 2) { g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 7, y); g.lineTo(x, y + 8); g.lineTo(x - 7, y); g.closePath(); g.stroke(); } } script(g, 150, 1180, 725, 120, 40, 12, '#2a1a0c'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

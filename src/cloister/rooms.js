import * as THREE from 'three';
import { frame, archPoints, opening, slab, sweep, trim, v3, column, vault, groin, rnd, STONE, PALE, DARK, IRON } from '../masonry.js';
import { Court, ARCH, MARBLE, WET, FAR, PLAIN, SMOOTH } from './kit.js';

/**
 * The Drowned Cloister, in metres, along z like the levels before it and in coordinates of its own: a covered walk with the sea in it, the garth with its fountain, the cistern below, and the pool where the heron stands.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const WALK = { south: 0, north: 72, half: 9, bay: 12, spring: 7.6, rise: 5.6, gaps: [[1.2, 18.6, 3.1], [-1.4, 42.4, 3.4], [2.0, 65.2, 2.6]] };      // gaps: where the vault has come down: x, z, radius
export const GARTH = { south: 75.6, north: 139.6, half: 28, z: 107.6, walk: 6, roof: 6.5, high: 13.4 };      // walk: how wide the covered way round it is
export const CISTERN = { south: 143.2, north: 207.2, half: 17, bay: 8, aisle: 6.8, spring: 6.8, rise: 4.0, wells: [[0, 163.2, 2.3], [-6.8, 179.2, 2.1], [6.8, 195.2, 2.3]] };
export const MERE = { south: 210.8, north: 226.8, half: 8, bay: 8, spring: 6.6, rise: 5.2, arch: { a: 4.6, spring: 5.2, rise: 5 }, pool: { x: 0, z: 252.8, r: 25 }, throne: { x: 0, z: 271.0, r: 1.7, h: 7.2 },
  stumps: [[-9.5, 240.5, 1.5, 1.7], [10.5, 243.5, 1.6, 3.1], [-15.5, 252.5, 1.5, 4.4], [2.2, 254.4, 1.7, 2.3], [15.8, 257.5, 1.5, 5.2], [-8.0, 264.5, 1.6, 3.5], [10.2, 268.4, 1.4, 1.5]] };      // stumps of columns that stand out of the pool: x, z, radius, height
const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), f1 = (x) => x.toFixed(2);
const MOONS = { walk: dir(0.78, 0.46, 0.30), garth: dir(0.56, 0.60, -0.57), cistern: dir(0.10, 0.98, -0.12), mere: dir(-0.05, 0.33, 0.94) }, SILVER = 'vec3(.62,.86,1.12)';
const { max, min, abs, hypot, PI } = Math;

const bayed = (P) => (x, z) => { const v = (((z - P.south) % P.bay) + P.bay) % P.bay - P.bay / 2; return P.spring + groin(min(abs(x), P.half), P.half, v, P.bay / 2, P.rise); };
const open = (list, x, z, less = 0) => list.some(([a, b, r]) => hypot(x - a, z - b) < r - less);
const cells = (x, z) => { const C = CISTERN, u = ((x + C.half) % C.aisle + C.aisle) % C.aisle - C.aisle / 2, v = ((z - C.south) % C.bay + C.bay) % C.bay - C.bay / 2; return C.spring + groin(u, C.aisle / 2, v, C.bay / 2, C.rise); };
const CEILINGS = [[GARTH.south - 1.6, (x, z) => (open(WALK.gaps, x, z, 0.6) ? 18 : bayed(WALK)(x, z))], [CISTERN.south - 1.6, (x, z) => (z < GARTH.south || z > GARTH.north ? 12 : 24)], [MERE.south - 1.6, (x, z) => (open(CISTERN.wells, x, z, 0.5) ? 19 : cells(x, z))], [MERE.north + 0.7, bayed(MERE)], [Infinity, () => 24]];
/** Underside of the roof above a point, or how high one may fly where there is none. */
export const cloisterCeiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);

const ring = (u, y, r, n = 16) => Array.from({ length: n }, (_, i) => new THREE.Vector2(u + Math.cos(i / n * 2 * PI) * r, y + Math.sin(i / n * 2 * PI) * r));
const near = (list, h, far) => list.filter(([x, z]) => hypot(x - h.x, z - h.z) < far).sort((a, b) => hypot(a[0] - h.x, a[1] - h.z) - hypot(b[0] - h.x, b[1] - h.z))[0];

/** The covered walk: open to the drowned garden on one side, and with the vault down in three places. */
export class Walk extends Court {
  constructor(kit, solids) {
    super(kit, solids, WALK, GARTH.south, 'walk', MOONS.walk); const { k, P } = this, top = P.spring + P.rise, WIN = { a: 1.4, y: 1.1, spring: 5.0, rise: 2.4 }, gone = (x, z) => open(P.gaps, x + 0.5 * Math.sin(z * 3.1), z + 0.5 * Math.cos(x * 2.7));
    for (let i = 0; i < 6; i++) {
      const z = P.south + P.bay * (i + 0.5), E = frame(P.half, z, PI / 2), W = frame(-P.half, z, -PI / 2); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 18, rib: 0.2, gone });
      // the open side: three lights and a wheel over them, with iron across to keep the drowned out
      k.add(slab(-6, 6, 0, top + 0.2, [-3.3, 0, 3.3].map((u) => opening(u, WIN, 7)).concat([ring(0, 10.0, 1.25)]), 0.8), STONE, E); for (const u of [-3.3, 0, 3.3]) k.add(sweep(trim(opening(u, WIN, 7), 0), 0.13), PALE, E, SMOOTH); k.add(sweep([...trim(ring(0, 10.0, 1.25), 0), v3(1.25, 10, 0)], 0.16), PALE, E, SMOOTH); for (let j = 0; j < 6; j++) { const a = j / 6 * 2 * PI; k.add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5).translate(0, 0.62, 0).rotateZ(a).translate(0, 10, 0.3), PALE, E, PLAIN); }
      for (const u of [-3.3, 0, 3.3]) { for (const o of [-0.7, 0, 0.7]) k.add(new THREE.CylinderGeometry(0.03, 0.03, WIN.spring + 2.3 - (o ? 0.7 : 0) - WIN.y, 5).translate(u + o, (WIN.spring + 2.3 - (o ? 0.7 : 0) + WIN.y) / 2, 0.4), IRON, E, PLAIN); for (const y of [2.6, 4.4]) k.add(new THREE.CylinderGeometry(0.025, 0.025, WIN.a * 2, 5).rotateZ(PI / 2).translate(u, y, 0.4), IRON, E, PLAIN); }
      this.box(12, 0.22, 0.6, 0, WIN.y - 0.08, -0.1, PALE, E); for (const o of [-3.3, 0, 3.3]) this.beams.push({ a: v3(P.half - 0.3, 6.6, z + o - 0.6), b: v3(P.half - 0.3, 2.2, z + o + 0.6), dir: this.moonAt, len: 13, c: [0.12, 0.24, 0.34] });
      // the other side: a blind arch to each bay, with a lamp in it or a spout
      k.add(slab(-6, 6, 0, top + 0.2, [], 0.6), STONE, W); for (const u of [-3, 3]) { k.add(sweep([v3(u - 2.4, 0, -0.1), ...trim(archPoints(u, 2.4, 4.4, 2.8), -0.1), v3(u + 2.4, 0, -0.1)], 0.2), PALE, W, SMOOTH); k.add(new THREE.BoxGeometry(4.5, 0.9, 0.5).translate(u, 0.45, -0.25), STONE, W); }
      if (i % 2 === 0) { this.lantern(-7.4, 4.2, z + 3, cloisterCeiling(-7.4, z + 3), 3.0); this.lantern(-7.4, 4.2, z - 3, cloisterCeiling(-7.4, z - 3), 2.4); }
      else { this.lantern(-7.2, 4.4, z + 3.4, cloisterCeiling(-7.2, z + 3.4), 2.6); for (const o of [-3]) { const Z = z + o; k.add(new THREE.SphereGeometry(0.5, 12, 8).scale(0.9, 1, 1).translate(-P.half + 0.2, 3.5, Z), PALE, undefined, SMOOTH); k.add(new THREE.TorusGeometry(0.6, 0.12, 6, 18).rotateY(PI / 2).translate(-P.half + 0.12, 3.5, Z), MARBLE, undefined, SMOOTH); this.fall(v3(-P.half + 0.62, 3.3, Z - 0.28), v3(-P.half + 0.62, 3.3, Z + 0.28), 3.2, { out: v3(0.75, 0, 0) }); } }
    }
    for (const z of [0, 12, 24, 36, 48, 60, 72]) { for (const s of [-1, 1]) this.pillar(s * (P.half - 0.05), z, 0.72, P.spring, PALE, { lobes: 8 }); if (!open(P.gaps, 0, z)) k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z), 0.34), STONE, undefined, SMOOTH); }
    // a causeway of what is left of the floor
    this.slab(-3.2, 3.2, 0.9, 9.2); this.slab(-1.6, 1.6, 10.6, 14.6); this.slab(2.6, 5.4, 15.6, 21.4); this.slab(-4.8, -2.2, 21.0, 27.4); this.slab(-1.4, 1.8, 28.6, 34.2); this.slab(3.6, 6.2, 33.8, 39.4); this.slab(-6.2, -3.4, 38.6, 47.2); this.slab(1.2, 4.4, 45.2, 51.6); this.slab(-1.8, 1.4, 52.8, 57.6); this.slab(-5.8, -3.0, 57.4, 62.2); this.slab(-3.2, 3.2, 66.6, 71.6); this.rubble();
    this.across(P.south, -1, { door: false, high: top + 0.3, holes: [ring(0, 9.2, 1.9, 24)] }); this.across(P.north, 1, { deep: GARTH.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half, P.south - 2, P.north); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.6]); this.gate(P.north, GARTH.south);
    for (const [x, z, n, s] of [[5.8, 8, 14, 1], [-5.6, 32, 18, 2], [6.4, 27, 14, 3], [0.4, 41, 16, 4], [6.2, 57, 16, 5], [-1, 63.6, 12, 6]]) this.lilies(x, z, n, 2.2, s); for (const [x, z] of [[-7.3, 14.2], [7.6, 30.4], [-7.6, 50.2], [7.4, 64]]) this.reeds(x, z, 16, 0.9, x + z);
    for (const [x, z, l] of [[4.4, 11, 1.1], [-3, 16.5, 0], [-6.5, 24.5, 1.1], [2.8, 30, 0], [-2.6, 36, 1], [1.4, 48.6, 0], [-6.6, 54, 1.1], [5, 60.4, 0.9], [2.6, 63.6, 0]]) this.boat(x, z, l);
    for (const [x, z, h, s] of [[17, 6, 9, 1], [22, 20, 12, 2], [15.5, 31, 8, 3], [25, 40, 13, 4], [17, 52, 9.5, 5], [23, 66, 12, 6]]) this.tree(x, z, h, s);
    this.storm = (h) => { const g = near(P.gaps, h, 13); return g && [g[0], g[1], 6.5]; };
    this.finish({ light: { low: '.055,.10,.125', high: '.05,.095,.135', moon: /* glsl */`${ARCH} float gaps(vec3 p){ vec3 g=p+moonDir*(max(0.,12.-p.y)/moonDir.y); float e=0.; ${P.gaps.map(([x, z, r]) => `e=max(e,smoothstep(${f1(r + 0.3)},${f1(r - 0.5)},length(g.xz-vec2(${f1(x)},${f1(z)}))));`).join(' ')} return e; }
      vec3 moon(vec3 p){ if(p.x>8.9) return ${SILVER}*1.4; vec3 q=p+moonDir*((9.-p.x)/moonDir.x); float u=mod(q.z,12.)-6., e=0.; if(q.y>1.1){ e=max(max(archway(u-3.3,q.y,1.4,5.,2.4),archway(u,q.y,1.4,5.,2.4)),archway(u+3.3,q.y,1.4,5.,2.4)); e=max(e,smoothstep(1.3,1.1,length(vec2(u,q.y-10.)))); } return ${SILVER}*1.5*max(e,p.y>12.?0.:gaps(p)); }` },
      water: { half: P.half, z0: P.south - 1, z1: GARTH.south - 1, east: 62 }, floor: [P.half + 1, P.south - 1, GARTH.south - 1, 62], deep: 0.45, open: 15, moonSize: 9 });
  }
  /** What fell out of the vault. */
  rubble() { for (const [x, z, r] of this.P.gaps) for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * (0.5 + 0.8 * rnd(i, z)), s = 0.25 + 0.45 * rnd(i, x + 9), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (this.dryAt(X, Z, 0.5) || abs(X) > 7.4) continue; this.k.add(new THREE.BoxGeometry(s * 1.7, s, s * 1.2).rotateY(a).rotateZ(rnd(i, 7) - 0.5).translate(X, s * 0.3, Z), WET); if (s > 0.45) this.solids.push([X, Z, s * 0.8 + 0.5, s * 0.8]); } }
}

/** The garth: a garden under water, with a covered way round it whose roof can be walked on, and the fountain in the middle that has never stopped. */
export class Garth extends Court {
  constructor(kit, solids) {
    super(kit, solids, GARTH, CISTERN.south, 'garth', MOONS.garth); const { k, P } = this, X = P.half - P.walk, Z0 = P.south + P.walk, Z1 = P.north - P.walk, A = { spring: 3.3, rise: 1.8, high: P.roof - 0.3, deep: 0.6, twin: true, solid: 5.2, gap: 0.42, r: 0.24 };
    // the arcades, facing in, and the roof behind them
    for (const [F, u, n] of [[frame(X, P.z, PI / 2), 26, 11], [frame(-X, P.z, -PI / 2), 26, 11], [frame(0, Z0, PI), 22, 9], [frame(0, Z1, 0), 22, 9]]) { this.arcade(F, -u, u, n, A); this.box(u * 2 + 1, 0.34, 1.2, 0, P.roof - 0.16, 0, PALE, F); this.box(u * 2 + 0.6, 0.18, 0.9, 0, P.roof - 0.42, 0, STONE, F); for (let i = 0; i <= n; i++) { const w = -u + 2 * u * i / n; this.box(0.5, 1.0, 0.5, w, P.roof + 0.4, 0, PALE, F); k.add(new THREE.ConeGeometry(0.34, 0.6, 4).rotateY(PI / 4).translate(w, P.roof + 1.2, 0), PALE, F, PLAIN); } }
    for (const [x0, x1, z0, z1] of [[-P.half, -X + 0.35, P.south, P.north], [X - 0.35, P.half, P.south, P.north], [-X, X, P.south, Z0 + 0.35], [-X, X, Z1 - 0.35, P.north]]) { solids.deck(x0, x1, P.roof - 0.7, P.roof, z0, z1); k.add(new THREE.BoxGeometry(x1 - x0, 0.3, z1 - z0).translate((x0 + x1) / 2, P.roof - 0.15, (z0 + z1) / 2), STONE); }
    for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const z = P.south + 2 + i * 5; this.box(P.walk, 0.3, 0.24, s * (X + P.walk / 2), P.roof - 0.45, z, [0.16, 0.10, 0.07], undefined, true); if (abs(z - P.z) < 24) this.box(0.24, 0.3, P.walk, s * (i % 2 ? 4 : 16), P.roof - 0.45, i < 6 ? P.south + 3 : P.north - 3, [0.16, 0.10, 0.07], undefined, true); }
    // the outer walls, with blind arches up where the dormitory used to be
    for (const s of [-1, 1]) { const F = frame(s * P.half, P.z, s * PI / 2), h = []; for (let i = 0; i < 8; i++) h.push(opening(-28 + i * 8, { a: 1.1, y: 8.2, spring: 10.2, rise: 1.5 }, 5)); k.add(slab(-34, 34, 0, P.high, h, 0.9), STONE, F); for (const q of h) k.add(sweep([...trim(q, 0), v3(q[0].x, q[0].y, 0)], 0.13), PALE, F, SMOOTH); this._crest(F, 32); for (let i = 0; i < 9; i++) { const u = -32 + i * 8; this.box(0.9, P.high, 0.7, u, P.high / 2, -0.35, PALE, F); } }
    for (const d of [-1, 1]) { const z = d > 0 ? P.north : P.south, F = this.across(z, d, { deep: d > 0 ? CISTERN.south - 1 - P.north : 1, high: P.high, holes: [-20, -12, 12, 20].map((u) => opening(u, { a: 1.1, y: 8.2, spring: 10.2, rise: 1.5 }, 5)).concat([]) }); this._crest(F, 28); }
    this.sides(P.half, P.south - 2, P.north); this.gate(P.north, CISTERN.south);
    // paths, dry as far as they still go
    this.slab(-X - 1, X + 1, P.south, Z0 + 0.6, STONE); this.slab(-X - 1, X + 1, Z1 - 0.6, P.north, STONE); this.slab(-1.9, 1.9, Z0 + 0.6, Z0 + 7.5); this.slab(-1.9, 1.9, Z0 + 9.8, P.z - 8); this.slab(-1.9, 1.9, P.z + 8, Z1 - 7); this.slab(-1.9, 1.9, Z1 - 4.8, Z1 - 0.6); for (const s of [-1, 1]) { this.slab(min(s * 8, s * 13.5), max(s * 8, s * 13.5), P.z - 1.9, P.z + 1.9); this.slab(min(s * 16, s * X), max(s * 16, s * X), P.z - 1.9, P.z + 1.9); this.slab(min(s * (X + 1.6), s * (P.half - 1)), max(s * (X + 1.6), s * (P.half - 1)), P.z - 17, P.z - 9, STONE); this.slab(min(s * (X + 1.6), s * (P.half - 1)), max(s * (X + 1.6), s * (P.half - 1)), P.z + 8, P.z + 15, STONE); }
    this.round(0, P.z, 8.6, PALE); this._fountain();
    for (const [x, z, h, s] of [[-13.5, 92, 8.5, 11], [13.8, 124, 9.5, 12], [15, 91.5, 6.5, 13], [-14.6, 122.6, 7.5, 14]]) this.tree(x, z, h, s);
    for (const [x, z, n, s] of [[-7, 90, 26, 1], [8, 92, 22, 2], [-8.4, 121, 24, 3], [7.4, 126, 26, 4], [18.4, 100, 16, 5], [-18.6, 116, 18, 6], [-17.5, 97, 14, 7], [17.6, 115, 14, 8]]) this.lilies(x, z, n, 3.4, s); for (const [x, z] of [[-20.6, 84], [20.4, 131], [20.2, 85], [-20.4, 130], [-11, 100.5], [11.6, 115.8]]) this.reeds(x, z, 24, 1.3, x + z);
    for (const s of [-1, 1]) for (const z of [84, 96, 107.6, 119, 131]) this.lantern(s * (X + 3), 3.9, z, P.roof - 0.6, 2.6); for (const z of [P.south + 3, P.north - 3]) for (const x of [-15, -7, 7, 15]) this.lantern(x, 3.9, z, P.roof - 0.6, 2.4);
    for (const [x, z, l] of [[-4.6, 96, 1.2], [5.4, 98.4, 0], [-10.6, 110.6, 0], [10.8, 104, 1.2], [-5, 119.5, 0], [4.6, 121.6, 1.2], [-16, 101, 1], [16.4, 119, 1]]) this.boat(x, z, l);
    this.storm = (h) => { const a = Math.random() * 6.283, d = 2 + Math.random() * 4, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; return abs(x) < X - 1 && z > Z0 + 1 && z < Z1 - 1 && this.water.wet(x, z) && !this.dryAt(x, z) ? [x, z, 7.5] : [(h.x < 0 ? -1 : 1) * 10, P.z + (h.z < P.z ? -1 : 1) * 14, 8]; };
    const m = this.moonAt; this.finish({ light: { low: '.060,.105,.135', high: '.075,.125,.175', moon: /* glsl */`${ARCH} vec3 moon(vec3 p){ if(p.y>${f1(P.high - 0.6)}) return ${SILVER}*1.4; vec2 h=vec2(${P.half}.,32.), q=vec2(p.x,p.z-${P.z}); vec2 t=(vec2(h.x,-h.y)-q)/moonDir.xz; float up=p.y+moonDir.y*min(t.x,t.y); float e=smoothstep(${f1(P.high - 0.7)},${f1(P.high + 0.9)},up);
        if(p.y<5.7&&(abs(q.x)>${X}.||abs(q.y)>26.)){ e=0.; vec2 s; if(q.x<-${X}.){ float d=(-${X}.-q.x)/moonDir.x; s=vec2(q.y+moonDir.z*d,p.y+moonDir.y*d); if(abs(s.x)<26.) e=archway(mod(s.x+26.,52./11.)-26./11.,s.y,1.94,3.3,1.8); } if(q.y>26.){ float d=(26.-q.y)/moonDir.z; s=vec2(q.x+moonDir.x*d,p.y+moonDir.y*d); if(abs(s.x)<22.) e=max(e,archway(mod(s.x+22.,44./9.)-22./9.,s.y,2.02,3.3,1.8)); } } return ${SILVER}*1.45*e; }` },
      water: { half: P.half, z0: P.south - 1, z1: CISTERN.south - 1 }, floor: [P.half + 1, P.south - 1, CISTERN.south - 1], deep: 0.6, open: 34, moonSize: 8 });
  }
  _crest(F, u) { for (let w = -u + 1; w < u; w += 2.4) if (rnd(w * 10, u) > 0.16) { const h = 0.7 + 0.7 * rnd(w, 3); this.box(1.4, h, 0.8, w, this.P.high + h / 2, 0.45, STONE, F); } this.box(u * 2, 0.3, 1.3, 0, this.P.high - 0.1, 0.4, PALE, F); }
  /** Three basins one above the other, and a small heron over them all, looking north. */
  _fountain() {
    const { k, P, solids } = this, z = P.z, N = 8; for (let i = 0; i < N; i++) { const a = i / N * 2 * PI + PI / N, w = 5.2 * 2 * Math.tan(PI / N), F = frame(Math.sin(a) * 5.0, z + Math.cos(a) * 5.0, a); this.box(w, 0.95, 0.5, 0, 0.47, 0, PALE, F); this.box(w + 0.12, 0.16, 0.78, 0, 0.98, 0, MARBLE, F, true); this.box(w * 0.5, 0.5, 0.08, 0, 0.5, 0.27, MARBLE, F, true); }
    k.add(new THREE.CylinderGeometry(4.9, 4.9, 0.05, 32).translate(0, 0.62, z), [0.05, 0.12, 0.14], undefined, PLAIN); solids.push([0, z, 5.35 + 0.5, 1.05]);
    this.basin(0, z, 2.9, 2.7, MARBLE); k.add(column(0.55, [[2.4, 1.4, 1], [2.9, 1, 0], [4.0, 0.8, 0], [4.3, 1.2, 1], [4.4, 0, 1]], 8, 24).translate(0, 0, z), MARBLE, undefined, SMOOTH); k.add(new THREE.LatheGeometry([[0.2, 4.0], [0.5, 4.25], [1.4, 4.7], [1.55, 4.85], [1.42, 4.9], [1.3, 4.78], [0, 4.7]].map((p) => new THREE.Vector2(...p)), 24).translate(0, 0, z), MARBLE, undefined, SMOOTH); solids.push([0, z, 1.6 + 0.5, 4.9]);
    k.add(sweep([v3(0, 4.7, z), v3(0, 5.5, z)], 0.09, v3(1, 0, 0), 8), MARBLE, undefined, SMOOTH); k.add(new THREE.SphereGeometry(0.34, 14, 10).scale(0.72, 0.72, 1.35).rotateX(-0.35).translate(0, 5.75, z), MARBLE, undefined, SMOOTH); k.add(sweep([v3(0, 5.85, z + 0.3), v3(0, 6.15, z + 0.55), v3(0, 6.45, z + 0.42), v3(0, 6.75, z + 0.5), v3(0, 6.8, z + 0.68)], 0.075, v3(1, 0, 0), 8), MARBLE, undefined, SMOOTH); k.add(new THREE.ConeGeometry(0.055, 0.55, 8).rotateX(PI / 2).translate(0, 6.79, z + 0.98), MARBLE, undefined, PLAIN); for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.4, 10, 8).scale(0.16, 0.5, 1.5).rotateX(-0.45).translate(s * 0.24, 5.78, z - 0.2), MARBLE, undefined, SMOOTH);
    this.spill(0, 4.86, z, 1.5, 2.1, 9); this.spill(0, 2.68, z, 2.86, 2.0, 14);
  }
}

/** The cistern: a wood of columns that no light gets into but by three wells. The water is black, and has long been looking up. */
export class Cistern extends Court {
  constructor(kit, solids) {
    super(kit, solids, CISTERN, MERE.south, 'cistern', MOONS.cistern); const { k, P } = this, top = P.spring + P.rise, gone = (x, z) => open(P.wells, x, z), nz = 8;
    for (let j = 0; j < nz; j++) for (let i = 0; i < 5; i++) vault(k, (i - 2) * P.aisle, P.south + P.bay * (j + 0.5), P.aisle / 2, P.bay / 2, P.spring, P.rise, { n: gone((i - 2) * P.aisle, P.south + P.bay * (j + 0.5)) ? 20 : 10, rib: 0.15, ridge: false, gone });
    for (let j = 0; j <= nz; j++) for (const x of [-10.2, -3.4, 3.4, 10.2]) { const z = P.south + P.bay * j, id = j * 5 + x; if (j && j < nz) this.pillar(x, z, 0.62 + 0.14 * rnd(id, 1), P.spring, rnd(id, 2) > 0.5 ? PALE : [0.55, 0.60, 0.60], { lobes: [6, 8, 12][Math.floor(rnd(id, 3) * 3)], top: P.spring + 0.8 }); }
    for (const s of [-1, 1]) { const F = frame(s * P.half, (P.south + P.north) / 2, s * PI / 2); k.add(slab(-34, 34, 0, top + 0.2, [], 0.6), WET, F); for (let j = 0; j <= nz; j++) k.add(column(0.7, [[0, 1.4, 1], [0.4, 1.4, 1], [0.5, 1, 0], [P.spring - 0.6, 1, 0], [P.spring, 1.6, 1], [P.spring, 0, 1]], 6, 20).translate(s * P.half, 0, P.south + P.bay * j), PALE, undefined, SMOOTH); for (let j = 0; j < nz; j += 3) { const Z = P.south + P.bay * (j + 0.5) + (s > 0 ? P.bay : 0); this.fall(v3(s * (P.half - 0.08), 6.4, Z - 0.9), v3(s * (P.half - 0.08), 6.4, Z + 0.9), 6.3, { out: v3(-s * 0.7, 0, 0), thin: 0.3 }); this.box(2.2, 0.5, 0.7, (s > 0 ? -1 : 1) * (Z - (P.south + P.north) / 2), 6.6, -0.2, PALE, F); } }
    // the wells: a round shaft up to the garden, with the moon at the top of it
    for (const [x, z, r] of P.wells) {
      k.add(new THREE.CylinderGeometry(r + 0.05, r + 0.15, 11, 28, 1, true).scale(-1, 1, 1).translate(x, top + 4.6, z), PALE); k.add(new THREE.TorusGeometry(r + 0.12, 0.22, 8, 36).rotateX(PI / 2).translate(x, top - 0.35, z), PALE, undefined, SMOOTH); for (let i = 0; i < 4; i++) { const q = i * PI / 4; this.beams.push({ a: v3(x + Math.sin(q) * r * 0.9, top + 1, z + Math.cos(q) * r * 0.9), b: v3(x - Math.sin(q) * r * 0.9, top + 1, z - Math.cos(q) * r * 0.9), dir: this.moonAt, len: (top + 1) / this.moonAt.y, c: [0.16, 0.36, 0.48] }); }
      this.fall(v3(x - r + 0.2, top + 6, z + 0.5), v3(x - r + 0.2, top + 6, z - 0.4), top + 6, { out: v3(0.5, 0, 0), thin: 0.6 }); this.lilies(x + 0.6, z, 12, r * 0.95, x + z);
    }
    this.slab(-3.2, 3.2, P.south, 149); this.slab(-1.5, 1.5, 150.2, 157.6, STONE); this.slab(-8.6, -5.4, 160, 170.4, STONE); this.slab(5.6, 8.2, 156, 164.6, STONE); this.slab(-1.4, 1.4, 169.6, 177, STONE); this.slab(4.6, 9, 176, 182.6, STONE); this.slab(-9, -5.6, 184.6, 192, STONE); this.slab(-1.5, 1.5, 185, 191.4, STONE); this.slab(-3.2, 3.2, 200.4, P.north, PALE);
    const high = top + 0.3; this.across(P.south, -1, { high: 14 }); this.across(P.north, 1, { deep: MERE.south - 1 - P.north, high: 14 }); this.sides(P.half, P.south - 2, P.north); this.gate(P.north, MERE.south);
    for (const [x, z, w] of [[-3.4, 147.4, 2.4], [3.4, 155.2, 2.4], [-10.2, 163.2, 2.6], [10.2, 171.2, 2.6], [-3.4, 173.6, 2.0], [3.4, 187.2, 2.4], [-10.2, 195.2, 2.4], [12.6, 187.2, 2.2], [3.4, 203.2, 2.4], [-13.4, 180, 2]]) { const X = x + (abs(x) < 4 ? Math.sign(x) * 0 : 0); this.lantern(X + (x < 0 ? 1.7 : -1.7), 3.5, z, cells(X + (x < 0 ? 1.7 : -1.7), z), w); }
    for (const [x, z, l] of [[-2.2, 159, 0], [2.4, 166.8, 1], [-12.6, 154, 1.1], [13, 160, 1.1], [-3.2, 181, 0], [1.6, 179.4, 1], [12.6, 200, 1.1], [-13, 203, 1.1], [-1.6, 197, 1], [9.4, 168.4, 0], [-12, 172, 0], [6.6, 186, 0]]) this.boat(x, z, l);
    this.storm = (h) => { const g = near(P.wells, h, 13); return g && [g[0], g[1], 8]; };
    this.finish({ light: { low: '.045,.085,.10', high: '.035,.075,.095', play: 1.25, moon: /* glsl */`vec3 moon(vec3 p){ if(p.y>${f1(top + 0.2)}) return ${SILVER}*(.25+.12*(p.y-${f1(top)})); vec3 g=p+moonDir*((${f1(top)}-p.y)/moonDir.y); float e=0.; ${P.wells.map(([x, z, r]) => `e=max(e,smoothstep(${f1(r)},${f1(r - 0.5)},length(g.xz-vec2(${f1(x)},${f1(z)}))));`).join(' ')} return ${SILVER}*2.2*e; }` },
      water: { half: P.half, z0: P.south - 1, z1: MERE.south - 1 }, floor: [P.half + 1, P.south - 1, MERE.south - 1], deep: 0.95, open: 20, moonSize: 0, glint: 0.5 });
  }
}

/** A short porch, and then the pool: a round water with what is left of a chapter house standing in it, and the moon behind. */
export class Mere extends Court {
  constructor(kit, solids) {
    super(kit, solids, MERE, null, 'mere', MOONS.mere); const { k, P } = this, C = P.pool, top = P.spring + P.rise, N = 16, half = C.r * Math.tan(PI / N), at = (a, r, y = 0) => v3(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r);
    for (let i = 0; i < 2; i++) { const z = P.south + P.bay * (i + 0.5); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { rib: 0.2 }); for (const s of [-1, 1]) { const F = frame(s * P.half, z, s * PI / 2); k.add(slab(-4, 4, 0, top + 0.2, [], 0.6), STONE, F); k.add(sweep([v3(-2.4, 0, -0.1), ...trim(archPoints(0, 2.4, 4.4, 3), -0.1), v3(2.4, 0, -0.1)], 0.2), PALE, F, SMOOTH); this.lantern(s * 5.6, 3.8, z, bayed(P)(5.6, z), 2.6); } }
    for (const z of [P.south, P.south + P.bay, P.north]) { for (const s of [-1, 1]) this.pillar(s * P.half, z, 0.66, P.spring, PALE); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 12), z), 0.32), STONE, undefined, SMOOTH); }
    this.across(P.south, -1, { high: top + 0.3 }); this.across(P.north, 1, { deep: 0.9, high: 14, way: P.arch, wide: 9.2 }); this.sides(P.half, P.south - 2, P.north); this.gate(P.north, C.z - C.r + 0.2, P.arch); this.slab(-3.2, 3.2, P.south, P.south + 5.4); this.slab(-5, 5, P.north - 3.4, P.north + 4.2);
    solids.rooms.push({ z0: C.z - C.r, z1: Infinity, x: C.x, z: C.z, planes: Array.from({ length: N }, (_, i) => i).filter((i) => i !== 8).map((i) => [Math.sin(i * 2 * PI / N), Math.cos(i * 2 * PI / N), C.r - 0.7]) });
    // the ring of arches. To the north it has fallen, and there the moon stands
    for (let i = 0; i < N; i++) {
      const th = i * 2 * PI / N, F = frame(C.x + Math.sin(th) * C.r, C.z + Math.cos(th) * C.r, th), q = min(i, N - i), a = th + PI / N, tall = [1.2, 3.4, 8, 12.5, 14.5, 14, 13.5, 14, 14][q]; if (q === 8) continue;
      if (q >= 3) { const s = new THREE.Shape(), A = { a: 3.1, spring: 6.2, rise: 4.0 }; s.moveTo(-half, 0); s.lineTo(-A.a, 0); for (const p of archPoints(0, A.a, A.spring, A.rise)) s.lineTo(p.x, p.y); s.lineTo(A.a, 0); s.lineTo(half, 0); for (let j = 0; j <= 6; j++) s.lineTo(half - 2 * half * j / 6, tall - 1.8 * rnd(i, j) * (q < 5 ? 1.6 : 0.5)); s.closePath(); k.add(new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false }), STONE, F); for (const d of [0, 1]) k.add(sweep([v3(-A.a - d * 0.4, 0, -d * 0.05), ...trim(archPoints(0, A.a + d * 0.4, A.spring, A.rise + d * 0.45), -d * 0.05), v3(A.a + d * 0.4, 0, -d * 0.05)], 0.18), PALE, F, SMOOTH);
        if (q === 5 || q === 7) { const p = v3(-A.a + 0.3, 9.4, 0.5).applyMatrix4(F), w = v3(A.a - 0.3, 9.4, 0.5).applyMatrix4(F); this.fall(p, w, 9.3, { thin: 0.12 }); } else if (q % 2 === 0) this.lantern(at(th, C.r - 1.6).x, 4.4, at(th, C.r - 1.6).z, 10.4, 2.8); }
      else this.box(half * 1.2, tall, 0.9, (rnd(i, 1) - 0.5) * 2, tall / 2, 0.45, STONE, F);
      const h = q < 2 ? 1.5 + 2.4 * rnd(i, 8) : [0, 0, 5.4, 9.6][q] ?? 13, e = at(a, C.r / Math.cos(PI / N) - 0.3); if (q > 2 || h > 2) k.add(column(0.7, [[0, 1.5, 1], [0.5, 1.5, 1], [0.7, 1, 0], [h - 0.3, 1, 0], [h, 0.92, 0.3], [h - 0.05, 0, 1]], 6, 24).translate(e.x, 0, e.z), PALE, undefined, SMOOTH);
    }
    // what is left of the columns that held the roof: dry places to stand, for the owl as well as for her
    const drum = (x, z, r, h, id) => { solids.wheel(x, z, r, 0, h); const rings = [[0, 1.32, 1], [0.4, 1.32, 1], [0.55, 1.05, 1]]; for (let y = 0.7; y < h - 0.25; y += 1.25) rings.push([y, 1, 0], [min(h - 0.12, y + 1.17), 1, 0], [min(h - 0.1, y + 1.19), 0.965, 0.4]); rings.push([h - 0.08, 1.0, 0.5], [h, 0.95, 0.7], [h, 0, 1]); k.add(column(r, rings, 16, 64).translate(x, 0, z), rnd(id, 4) > 0.5 ? PALE : MARBLE, undefined, SMOOTH); for (let i = 0; i < 6; i++) { const a = i * 1.05 + id, w = 0.2 + 0.3 * rnd(i, id); this.box(w, 0.10, w, x + Math.cos(a) * r * 0.6, h + 0.02, z + Math.sin(a) * r * 0.6, STONE); } };
    P.stumps.forEach(([x, z, r, h], i) => drum(x, z, r, h, i)); drum(P.throne.x, P.throne.z, P.throne.r, P.throne.h, 9); this.box(4.2, 0.28, 4.2, P.throne.x, 0.14, P.throne.z, STONE);
    for (const [x, z, a, r] of [[-3.5, 239.5, 0.5, 0.95], [19, 248.5, 1.4, 0.9], [-17.6, 262.6, 2.2, 0.95]]) { for (let i = 0; i < 3; i++) k.add(new THREE.CylinderGeometry(r, r, 1.15, 20).rotateX(PI / 2).rotateY(a + 0.05 * i).translate(x + Math.sin(a) * i * 1.3, r * 0.72, z + Math.cos(a) * i * 1.3), PALE); for (let i = 0; i < 3; i++) solids.push([x + Math.sin(a) * i * 1.3, z + Math.cos(a) * i * 1.3, r + 0.5, r * 1.6]); }
    for (const [x, z, n, s] of [[-19, 243, 22, 1], [17.5, 264, 20, 2], [-14, 269, 18, 3], [6, 235, 14, 4]]) this.lilies(x, z, n, 2.8, s); for (const [x, z] of [[-21, 247], [21.5, 251], [-20.6, 261], [15, 233]]) this.reeds(x, z, 22, 1.2, x + z); for (const [x, z, l] of [[-5.6, 246, 1.2], [6.6, 249, 1.1], [-11, 257, 1.1], [7.6, 261.6, 1.1], [-3, 266, 0.9], [13, 238, 0.9], [-14, 236.6, 0.9]]) this.boat(x, z, l);
    this.extra.push(...this._far());
    this.finish({ light: { low: '.060,.10,.135', high: '.085,.135,.19', moon: /* glsl */`vec3 moon(vec3 p){ if(p.z<${f1(P.north - 0.5)}){ if(p.z<${f1(P.south)}) return vec3(0.); float t=(${f1(P.north)}-p.z)/moonDir.z; vec3 q=p+moonDir*t; return ${SILVER}*1.4*smoothstep(4.6,4.1,abs(q.x))*smoothstep(8.6,7.8,q.y); } return ${SILVER}*1.4; }` },
      water: { x: C.x, z: C.z, r: C.r, sea: 80, porch: P.half, z0: P.south }, floor: [80, P.south - 1, 330], deep: 0.7, open: 34, moonSize: 10.5, glint: 1.1 });
  }
  /** Other ruins, far out on the water. */
  _far() { const g = []; for (const [x, z, h, w] of [[-34, 306, 11, 3], [-27, 311, 7, 2], [30, 309, 13, 3.4], [38, 300, 6, 5], [22, 317, 5, 2]]) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); for (let j = 0; j <= 5; j++) s.lineTo(w / 2 - w * j / 5, h - 2 * rnd(j, x)); s.closePath(); this.k.add(new THREE.ExtrudeGeometry(s, { depth: w * 0.6, bevelEnabled: false }).translate(x, 0, z), DARK); } return g; }
}


import * as THREE from 'three';
import { vault, groin, opening, web } from '../masonry.js';
import { arc } from '../glass.js';
import { Hall, frame, slab, sweep, trim, v3, archPoints, column, rnd, BONE, OLD, EARTH, ROCK, TRIM, HOLE, GOLD, TARNISH, IRON, TALLOW, FAR, PLAIN, SMOOTH } from './kit.js';

/**
 * The ossuary, in metres, along z like the levels before it and in coordinates of its own: the way down lined with the dead, the alleys between the burial walls, a chapel built of bones, and the round hall where the Reliquary King keeps his shrine.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const CHARNEL = { south: 0, north: 66, half: 8, bay: 11, spring: 5.4, rise: 5 };
export const WARREN = { south: 69.6, north: 129.6, half: 18, bay: 12, aisle: 12, spring: 6.2, rise: 5 };
export const CHAPEL = { south: 133.2, north: 199.2, half: 15, bay: 16.5, spring: 9.5, rise: 8 };
export const SHRINE = { south: 202.8, north: 217, half: 8, bay: 7.1, spring: 6.6, rise: 5, z: 240, r: 23, wall: 11, eye: 4.4, top: 23, throne: 257.4 };      // z, r: the round hall; eye, top: the lantern in the roof, and how high it is; throne: where the shrine stands
const { max, min, abs, hypot, PI } = Math, TAU = PI * 2, f1 = (x) => x.toFixed(2);

const bayed = (P) => (x, z) => { const v = (((z - P.south) % P.bay) + P.bay) % P.bay - P.bay / 2; return P.spring + groin(min(abs(x), P.half), P.half, v, P.bay / 2, P.rise); };
const cells = (x, z) => { const M = WARREN, u = ((x + M.half) % M.aisle + M.aisle) % M.aisle - M.aisle / 2, v = ((z - M.south) % M.bay + M.bay) % M.bay - M.bay / 2; return M.spring + groin(u, M.aisle / 2, v, M.bay / 2, M.rise); };
/** Height of the round hall's roof at a distance from its middle. */
const cone = (d) => { const S = SHRINE, k = min(1, max(0, (S.r - d) / (S.r - S.eye))); return S.wall + (S.top - S.wall) * Math.sin(k * PI / 2) ** 0.9; };
const CEILINGS = [[WARREN.south - 1.6, bayed(CHARNEL)], [CHAPEL.south - 1.6, cells], [SHRINE.south - 1.6, bayed(CHAPEL)], [SHRINE.north + 0.4, bayed(SHRINE)], [Infinity, (x, z) => { const d = hypot(x, z - SHRINE.z); return d < SHRINE.eye - 0.5 ? SHRINE.top + 3 : cone(d); }]];
/** Underside of the roof above a point. */
export const ossuaryCeiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);

/** The way down: a long low vault with walls of stacked bone, and somebody on every shelf. */
export class Charnel extends Hall {
  constructor(kit, solids) {
    super(kit, solids, CHARNEL, 'charnel'); const { P, k } = this, top = P.spring + P.rise, NICHE = { a: 2.0, y: 0.9, spring: 2.7, rise: 1.7 };
    for (let i = 0; i < 6; i++) {
      const z = P.south + P.bay * (i + 0.5); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 16, rib: 0.24, ridge: false });
      for (const s of [-1, 1]) {
        const F = frame(s * P.half, z, s * PI / 2), deep = (i + (s > 0)) % 2 === 0; k.add(slab(-5.5, 5.5, 0, top + 0.2, deep ? [opening(0, NICHE, 7)] : [], 1.5), EARTH, F); this.box(11, 0.5, 0.5, 0, 0.25, -0.15, ROCK, F); this.box(11, 0.32, 0.6, 0, 5.2, -0.16, TRIM, F);
        if (deep) {      // a recess with somebody in it, and candles at his feet
          for (const q of [-1, 1]) { this.stack(2.1, 4.5, 0.36, q * 3.35, 2.75, -0.1, F); this.row(F, q * 3.35 - 1.05, q * 3.35 + 1.05, 4.98, -0.22); } k.add(sweep(trim(opening(0, NICHE, 8), -0.05), 0.20), TRIM, F, SMOOTH); this.row(F, -2.0, 2.0, 4.98, -0.12); k.add(new THREE.PlaneGeometry(4.2, 4).rotateY(PI).translate(0, 2.6, 1.45), HOLE, F); this.box(4, 0.16, 1.4, 0, 0.92, 0.7, TRIM, F); this.lying(F, 0.1, 1.05, 0.65, i % 4 < 2 ? 1 : -1, 1.45);
          const p = v3(s * -1.5, 1.0, 0.28).applyMatrix4(F); this.candles(p.x, p.y, p.z, 5, 2.4); const q = v3(s * 1.6, 1.0, 0.30).applyMatrix4(F); this.put('skull', q.x, q.y, q.z, { yaw: -s * PI / 2, s: 1.5 });
        } else { this.stack(8.8, 4.5, 0.4, 0, 2.75, -0.12, F); this.row(F, -4.4, 4.4, 4.98, -0.24); this.row(F, -4.4, 4.4, 2.42, -0.34); this._cross(F, 0, 3.6); }
      }
    }
    for (let i = 0; i <= 6; i++) { const z = P.south + P.bay * i; for (const s of [-1, 1]) this.pillar(s * (P.half - 0.1), z, 0.62, P.spring); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z), 0.4), TRIM, undefined, SMOOTH); if (i && i < 6) archPoints(0, P.half - 0.5, P.spring, P.rise - 0.4, 14).forEach((q, j) => { if (j > 1 && j < 27) this.put('skull', q.x, q.y - 0.2, z - 0.32, { yaw: PI, s: 1.3, seed: j + i * 40 }); }); }
    // what has come down off the walls
    this.heap(-5.6, 14.6, 1.5, 1.3, 60); this.heap(5.8, 30.4, 1.7, 1.5, 70); this.heap(-5.7, 50.6, 1.6, 1.4, 66); this.heap(5.9, 60.8, 1.2, 1.0, 40); for (const [x, z, r] of [[2, 12, 2.6], [-2, 26, 2.4], [2, 41, 3], [-1.5, 56, 2.6]]) this.strew(x, z, r, 14); this.bonePillar(0, 22, 0.8, 9.8); this.bonePillar(0, 44, 0.8, 9.8);
    this.bowl(-3.9, 2.2); this.bowl(3.9, 2.2); this.bowl(-3.9, 63.4); this.bowl(3.9, 63.4); this.candles(1.5, 0, 23.1, 6, 2.2, 0.34); this.candles(-1.4, 0, 45.2, 6, 2.2, 0.34);
    this.across(P.south, -1, { door: false, high: top + 0.3 }); { const F = frame(0, P.south, PI); for (const q of [-1, 1]) this.stack(5.2, 4.7, 0.4, q * 5.0, 2.75, -0.12, F); this.box(16, 0.4, 0.6, 0, 5.2, -0.16, TRIM, F); for (const y of [0.5, 5.4]) this.row(F, -7.4, 7.4, y, -0.4); for (let i = 0; i < 9; i++) this.box(4.8 - i * 0.02, 0.42, 1.2, 0, 0.2 + i * 0.44, 0.3 - i * 0.12, ROCK, F); }      // the stair down, walled up behind him
    this.across(P.north, 1, { deep: WARREN.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half - 0.3, P.south - 2, P.north); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 1]); this.gate(P.north, WARREN.south);
    this.finish({ floor: [-10, 10, P.south - 3, WARREN.south], plan: 'strew=smoothstep(4.6,7.6,abs(q.x)+n2(q*.6)*2.-1.); line=1.-smoothstep(.04,.04+px,abs(abs(q.x)-2.6));' });
  }
  /** Crossed bones and a skull over them, set into a wall. */
  _cross(F, u, y, s = 1) { const X = v3(1, 0, 0).transformDirection(F), p = v3(u, y, -0.36).applyMatrix4(F); for (const q of [-1, 1]) this.put('femur', p.x, p.y, p.z, { way: X.clone().multiplyScalar(q).add(v3(0, 1, 0)), s: 2.2 * s, long: 1.7 * s, tone: [0.95, 0.86, 0.68] }); const w = v3(u, y - 0.16 * s, -0.50).applyMatrix4(F); this.put('skull', w.x, w.y, w.z, { yaw: Math.atan2(-F.elements[8], -F.elements[10]), s: 2.6 * s, tone: [1, 0.92, 0.76], seed: 3 }); }
}

/** The galleries: burial walls with shelves in them, standing so that there is no straight way through. */
export class Warren extends Hall {
  constructor(kit, solids) {
    super(kit, solids, WARREN, 'warren'); const { P, k } = this, top = P.spring + P.rise, S = P.south;
    for (let i = 0; i < 5; i++) for (const x of [-P.aisle, 0, P.aisle]) vault(k, x, S + P.bay * (i + 0.5), P.aisle / 2, P.bay / 2, P.spring, P.rise, { n: 10, rib: 0.22, ridge: false });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const F = frame(s * P.half, S + P.bay * (i + 0.5), s * PI / 2); k.add(slab(-6, 6, 0, top + 0.2, [], 0.8), EARTH, F); this.stack(10.4, 5.0, 0.4, 0, 3.0, -0.12, F); this.box(12, 0.5, 0.5, 0, 0.25, -0.16, ROCK, F); this.box(12, 0.34, 0.6, 0, 5.66, -0.16, TRIM, F); this.row(F, -5.1, 5.1, 5.84, -0.24, { every: 1 }); if (i % 2) for (const u of [-2.4, 2.4]) { const p = v3(u, 0, -0.75).applyMatrix4(F); this.candles(p.x, 0, p.z, 5, 2.0, 0.3); } }
    for (let i = 0; i <= 5; i++) for (const x of [-6, 6]) if (i && i < 5) this.pillar(x, S + P.bay * i, 0.72, P.spring, ROCK); else this.k.add(column(0.6, [[0, 1.5, 1], [0.6, 1.5, 1], [0.8, 1, 0], [P.spring + 0.1, 1.2, 0]], 6, 24).translate(x, 0, S + P.bay * i), ROCK, undefined, SMOOTH);
    // [x, z, how long, along x or z]
    for (const [x, z, l, dir] of [[0, S + 13.4, 9.4, 0], [-12.2, S + 21, 8.6, 1], [12.2, S + 21, 8.6, 1], [-6, S + 30, 7.4, 1], [6, S + 30, 7.4, 1], [0, S + 32.6, 6.4, 0], [-12.6, S + 40, 8, 0], [12.6, S + 40, 8, 0], [-6, S + 43.2, 6, 1], [6, S + 43.2, 6, 1], [0, S + 49.8, 8.6, 0]]) this.tomb(x, z, l, dir);
    this.heap(-14.8, S + 5.2, 1.8, 1.6, 74); this.heap(15, S + 33, 1.7, 1.5, 66); this.heap(-15, S + 51, 1.9, 1.7, 76); this.heap(14.8, S + 54.6, 1.4, 1.2, 50); for (const [x, z, r] of [[-3, 8, 3], [9, 13, 3], [-9, 30, 2.6], [0, 40, 3], [11, 48, 3], [-8, 55, 3]]) this.strew(x, S + z, r, 14);
    for (const x of [-4.4, 4.4]) { this.bowl(x, S + 2.6); this.bowl(x, P.north - 2.8); } this.bowl(0, S + 24.4, 3.2); this.bowl(0, S + 41, 3.2);
    this.across(S, -1, { deep: 1, high: top + 0.3 }); this.across(P.north, 1, { deep: CHAPEL.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half - 0.3, S - 2, P.north); this.gate(P.north, CHAPEL.south);
    this.finish({ floor: [-20, 20, S - 3.6, CHAPEL.south], plan: 'strew=.7*smoothstep(.45,.7,n2(q*.31+3.));' });
  }
  /** A burial wall, three shelves high on both sides, with skulls along the top. */
  tomb(x, z, l, dir) {
    const W = 1.5, H = 4.1, M = new THREE.Matrix4().makeRotationY(dir ? PI / 2 : 0).setPosition(x, 0, z), n = Math.round(l / 2.9), w = l / n; this.box(l + 0.3, 0.4, W + 0.3, 0, 0.2, 0, ROCK, M); this.box(l + 0.3, 0.26, W + 0.3, 0, H, 0, TRIM, M); this.k.add(new THREE.BoxGeometry(l - 0.1, H - 0.3, 0.3).translate(0, H / 2, 0), EARTH, M);
    for (let i = 0; i <= n; i++) this.stack(0.36, H - 0.5, W, -l / 2 + i * w, H / 2 + 0.08, 0, M); for (const y of [1.55, 2.78]) this.box(l, 0.13, W, 0, y, 0, TRIM, M);
    for (const s of [-1, 1]) { const F = M.clone().multiply(new THREE.Matrix4().makeRotationY(s > 0 ? PI : 0)); F.multiply(new THREE.Matrix4().makeTranslation(0, 0, -W / 2)); for (let i = 0; i < n; i++) for (const y of [0.42, 1.64, 2.87]) { const q = rnd(i * 3 + y, x + z + s), u = -l / 2 + (i + 0.5) * w; if (q < 0.45) this.lying(F, u, y, 0.32, q < 0.22 ? 1 : -1, 1.2); else if (q < 0.8) { this.stack(w - 0.4, 1.0, 0.36, u, y + 0.52, 0.34, F, OLD); if (q < 0.62) this.row(F, u - w / 2 + 0.25, u + w / 2 - 0.25, y + 1.0 - 0.98, 0.10, { s: 1.15, gap: 0.24 }); } } this.row(F, -l / 2, l / 2, H + 0.12, 0.16, { s: 1.35, gap: 0.29 }); }
    const [a, b] = dir ? [W / 2 + 0.1, l / 2 + 0.15] : [l / 2 + 0.15, W / 2 + 0.1]; this.solids.boxes.push([x - a, x + a, 0, H + 0.45, z - b, z + b]);
  }
}

/** The chapel: everything in it, down to the lamps, was somebody once. */
export class Chapel extends Hall {
  constructor(kit, solids) {
    super(kit, solids, CHAPEL, 'chapel'); const { P, k } = this, top = P.spring + P.rise, S = P.south;
    for (let i = 0; i < 4; i++) {
      const z = S + P.bay * (i + 0.5); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 20, rib: 0.32 });
      for (const s of [-1, 1]) {
        const F = frame(s * P.half, z, s * PI / 2), way = { a: 3.0, y: 0, spring: 4.2, rise: 3.0 }; k.add(slab(-8.25, 8.25, 0, top + 0.2, [], 1.0), EARTH, F); this.box(16.5, 0.6, 0.5, 0, 0.3, -0.15, ROCK, F); this.box(16.5, 0.4, 0.7, 0, 9.0, -0.2, TRIM, F); for (const q of [-1, 1]) this.stack(3.6, 8.2, 0.44, q * 5.4, 4.7, -0.12, F); this.stack(7.2, 1.6, 0.44, 0, 8.0, -0.12, F); this.row(F, -7.2, 7.2, 9.2, -0.34, { s: 1.6, gap: 0.33 }); this.row(F, -7.2, 7.2, 7.0, -0.36, { s: 1.35 });
        // a blind arch with a coat of arms made of bones in it
        k.add(sweep([v3(-way.a, 0.6, -0.2), ...trim(archPoints(0, way.a, way.spring, way.rise), -0.2), v3(way.a, 0.6, -0.2)], 0.24), TRIM, F, SMOOTH); archPoints(0, way.a - 0.5, way.spring, way.rise - 0.5, 9).forEach((p, j) => { const w = v3(p.x, p.y - 0.15, -0.2).applyMatrix4(F); this.put('skull', w.x, w.y, w.z, { yaw: -s * PI / 2, s: 1.4, seed: j + i }); }); this._arms(F, i + (s > 0 ? 4 : 0));
      }
    }
    for (let i = 0; i <= 4; i++) { const z = S + P.bay * i; for (const s of [-1, 1]) this.pillar(s * (P.half - 0.1), z, 1.0, P.spring, ROCK, 10); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 18), z), 0.5), TRIM, undefined, SMOOTH); if (i && i < 4) this._garland(z); }
    // four great bells of bone in the corners, pillars between, and the lamps overhead
    for (const [x, z] of [[-10.2, S + 9.5], [10.2, S + 9.5], [-10.2, P.north - 10], [10.2, P.north - 10]]) this._mound(x, z); for (const z of [S + 24.5, S + 41.5]) for (const s of [-1, 1]) this.bonePillar(s * 6.4, z, 0.95, 13.6);
    this.chandelier(0, 8.8, S + 33, 3.4, 12); this.chandelier(0, 9.6, S + 13.5, 1.9, 7); this.chandelier(0, 9.6, P.north - 13.5, 1.9, 7); for (const [x, z] of [[-4.6, S + 3], [4.6, S + 3], [-4.6, P.north - 3], [4.6, P.north - 3], [-12.6, S + 33], [12.6, S + 33]]) this.bowl(x, z, 3.6);
    this.strew(3, S + 20, 3.4, 14); this.strew(-4, S + 46, 3.4, 14); this.across(S, -1, { deep: 1, high: top + 0.3 }); this.across(P.north, 1, { deep: SHRINE.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half - 0.35, S - 2, P.north); this.gate(P.north, SHRINE.south);
    this.finish({ floor: [-17, 17, S - 3.6, SHRINE.south], plan: `vec2 g=q-vec2(0.,${f1(S + 33)}); float r=length(g), a=atan(g.x,g.y); for(int i=0;i<3;i++){ float R=i==0?2.4:i==1?5.0:5.4; line=max(line,1.-smoothstep(.05,.05+px,abs(r-R))); } line=max(line,(1.-smoothstep(.05,.05+px,abs(r-3.7-.95*sin(a*8.))))*step(2.4,r)*step(r,5.)); line=max(line,(1.-smoothstep(.04,.04+px,abs(abs(q.x)-3.2)))*step(5.4,r)); strew=smoothstep(11.,14.,abs(q.x));` });
  }
  /** A shield of bones. */
  _arms(F, n) {
    const yaw = Math.atan2(-F.elements[8], -F.elements[10]), X = v3(1, 0, 0).transformDirection(F), P = (u, y, d = -0.24) => v3(u, y, d).applyMatrix4(F), long = (u, y, a, l, s = 1.6) => { const p = P(u, y); this.put('femur', p.x, p.y, p.z, { way: X.clone().multiplyScalar(Math.sin(a)).add(v3(0, Math.cos(a), 0)), s, long: l, seed: u * 7 + y + n }); };
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, r = 1.45; long(Math.sin(a) * r, 3.3 + Math.cos(a) * r, a, 0.9); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, p = P(Math.sin(a) * 0.86, 3.15 + Math.cos(a) * 0.86, -0.30); this.put('skull', p.x, p.y, p.z, { yaw, s: 1.35, seed: i + n }); } const m = P(0, 2.9, -0.34); this.put('skull', m.x, m.y, m.z, { yaw, s: 3.0, tone: [1, 0.92, 0.76], seed: n }); if (n % 2) for (const q of [-1, 1]) long(q * 0.3, 1.2, q * 0.8, 1.3, 2);
    const c = P(0, 0, -0.7); this.candles(c.x - (abs(F.elements[8]) > 0.5 ? 0 : 0.8), 0, c.z, 7, 2.6, 0.42);
  }
  /** Skulls on strings from wall to wall. */
  _garland(z) { const P = this.P; for (const s of [-1, 1]) for (let i = 0; i <= 22; i++) { const t = i / 22, x = s * (P.half - 0.8) * (1 - t) + s * 0.3 * t, y = P.spring + 0.4 + (P.rise - 1.0) * t - 2.6 * Math.sin(t * PI); if (i % 2) this.put('skull', x, y - 0.1, z, { yaw: PI, s: 1.3, seed: i + z }); else this.put('femur', x, y, z, { way: v3(1, (P.rise - 1 - 2.6 * PI * Math.cos(t * PI)) / P.half * -s, 0), s: 1.0, long: 0.6, seed: i + z }); } }
  /** A stack like a bell, twice as high as a man, with a hollow in it where one can see how deep it goes. */
  _mound(x, z) {
    const R = 2.3, H = 4.6, prof = (t) => R * (t < 0.15 ? 1 : 1 - 0.78 * Math.pow((t - 0.15) / 0.85, 1.5)), pts = Array.from({ length: 12 }, (_, i) => new THREE.Vector2(prof(i / 11), i / 11 * H)), g = new THREE.LatheGeometry(pts, 28), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 6, g.attributes.position.getY(i) / 2.4); this.bones.add(g.translate(x, 0, z), BONE, undefined, { box: false, scale: 1 }); this.k.add(new THREE.CylinderGeometry(R + 0.25, R + 0.35, 0.3, 28).translate(x, 0.15, z), ROCK);
    for (const y of [0.3, 1.6, 2.9, 4.0]) { const r = prof(y / H) + 0.04, n = Math.round(TAU * r / 0.29); for (let i = 0; i < n; i++) { const a = i / n * TAU; this.put('skull', x + Math.sin(a) * r, y, z + Math.cos(a) * r, { yaw: a, s: 1.4, seed: i + y + x }); } } this.put('skull', x, H - 0.1, z, { yaw: Math.atan2(-x, 166 - z), s: 3.4, tone: [1, 0.92, 0.76] }); this.solids.push([x, z, R + 0.6, H + 0.4]); this.candles(x - Math.sign(x) * 2.9, 0, z + 0.6, 6, 2.4, 0.36);
  }
  /** Hangs a wheel of bones with candles on it. The flame runs round from wherever it is lit. */
  chandelier(x, y, z, r, n) {
    const top = bayed(this.P)(x, z), ring = (R, h, s = 1.4) => { const m = Math.round(TAU * R / 0.55); for (let i = 0; i < m; i++) { const a = i / m * TAU; this.put('femur', x + Math.sin(a) * R, y + h, z + Math.cos(a) * R, { way: v3(Math.cos(a), 0, -Math.sin(a)), s, long: 0.62, seed: i + R }); } }; ring(r, 0); ring(r, -0.22); ring(r * 0.55, -0.7); ring(r * 0.55, 0.9, 1.2); ring(0.3, 2.0, 1.2); this.bar(v3(x, y + 1.6, z), v3(x, top + 0.2, z), 0.05); this.b.add(new THREE.SphereGeometry(0.22, 12, 8).translate(x, y + 2.1, z), TARNISH); this.put('skull', x, y - 1.5, z, { yaw: PI, s: 2.6 }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; this.put('femur', x + Math.sin(a) * 0.35, y - 0.95, z + Math.cos(a) * 0.35, { way: v3(Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5), s: 1.1, long: 0.9 }); }
    const first = this.lights.length; for (let i = 0; i < n; i++) { const a = i / n * TAU, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; for (const [q, h] of [[0.55, -0.25], [0.55, 1.0]]) { const p = v3(x + Math.sin(a) * r * q, y + (h < 0 ? -0.7 : 0.9), z + Math.cos(a) * r * q), e = v3(X, y - 0.05, Z), w = e.clone().sub(p); this.put('femur', (p.x + e.x) / 2, (p.y + e.y) / 2, (p.z + e.z) / 2, { way: w, s: 1.0, long: w.length() }); } this.put('skull', X, y + 0.06, Z, { yaw: a, s: 1.5, seed: i }); this.k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 7).translate(X, y + 0.53, Z), TALLOW, undefined, PLAIN); for (let j = 0; j < 3; j++) this.put('femur', X, y - 0.55 - j * 0.42, Z, { way: v3(rnd(i, j) * 0.16 - 0.08, 1, 0), s: 0.8, long: 0.4 }); }
    const s = Math.ceil(n / 4); for (let i = 0; i < s; i++) { const a = (i * 4 + 1.5) / n * TAU, wicks = []; for (let j = i * 4; j < min(n, i * 4 + 4); j++) { const b = j / n * TAU; wicks.push([x + Math.sin(b) * r, y + 0.80, z + Math.cos(b) * r, 1.25]); } this.lamp(x + Math.sin(a) * r * 0.7, y - 0.2, z + Math.cos(a) * r * 0.7, r > 3 ? 5.2 : 4.2, wicks, { reach: r > 3 ? 2.2 : 1.6, next: first + (i + 1) % s, wait: 0.35 }); }
  }
}

const ARMS = Array.from({ length: 8 }, (_, i) => [2, 3, 5, 6, 10, 11, 13, 14][i]);      // the sides of the round hall whose niches hold a limb for the king
/** The shrine: a porch, then a round hall with a niche in every side, and at the far end a house of gold with its doors shut. */
export class Shrine extends Hall {
  constructor(kit, solids) {
    super(kit, solids, SHRINE, 'shrine'); const { P, k, b } = this, C = P, n = 16, half = C.r * Math.tan(PI / n), porch = P.spring + P.rise, at = (a, r, y = 0) => v3(Math.sin(a) * r, y, C.z + Math.cos(a) * r), NICHE = { a: 2.0, y: 1.0, spring: 5.2, rise: 2.4 };
    for (let i = 0; i < 2; i++) { const z = P.south + P.bay * (i + 0.5); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 12, rib: 0.22, ridge: false }); for (const s of [-1, 1]) { const F = frame(s * P.half, z, s * PI / 2); k.add(slab(-P.bay / 2, P.bay / 2, 0, porch + 0.2, [], 0.6), EARTH, F); this.stack(5.7, 5.2, 0.4, 0, 3.1, -0.1, F); this.box(P.bay, 0.5, 0.5, 0, 0.25, -0.12, ROCK, F); this.box(P.bay, 0.34, 0.6, 0, 5.9, -0.14, TRIM, F); this.row(F, -2.8, 2.8, 6.08, -0.22); this.row(F, -2.8, 2.8, 2.9, -0.32); } } for (const z of [P.south, P.south + P.bay, P.north]) for (const s of [-1, 1]) this.pillar(s * (P.half - 0.05), z, 0.6, P.spring);
    this.across(P.south, -1, { high: porch + 0.3 }); this.sides(P.half - 0.3, P.south - 2, C.z - C.r + 0.6); solids.boxes.push([-FAR, FAR, 0, FAR, C.z + C.r + 0.3, C.z + C.r + 4]); this.bowl(-5.4, P.south + 3.2); this.bowl(5.4, P.south + 3.2);
    solids.rooms.push({ z0: C.z - C.r + 0.6, z1: C.z + C.r + 4, x: 0, z: C.z, planes: Array.from({ length: n }, (_, i) => i).filter((i) => i !== n / 2).map((i) => [Math.sin(i * TAU / n), Math.cos(i * TAU / n), C.r - 0.35]) });
    this.sockets = [];
    for (let i = 0; i < n; i++) {
      const th = i * TAU / n, F = frame(Math.sin(th) * C.r, C.z + Math.cos(th) * C.r, th), way = i === n / 2 ? { u: 0, a: 3.6, spring: 5.2, rise: 4.4 } : null, holds = ARMS.includes(i); k.add(slab(-half - 0.3, half + 0.3, 0, C.wall + 0.6, holds ? [opening(0, NICHE, 8)] : [], 1.4, way), EARTH, F);
      if (way) for (let j = 0; j < 3; j++) k.add(sweep([v3(-way.a - j * 0.34, 0, -j * 0.12), ...trim(archPoints(0, way.a + j * 0.34, way.spring, way.rise + j * 0.4), -j * 0.12), v3(way.a + j * 0.34, 0, -j * 0.12)], 0.24), j % 2 ? EARTH : TRIM, F, SMOOTH);
      else { this.box(half * 2, 0.6, 0.5, 0, 0.3, -0.15, ROCK, F); this.box(half * 2, 0.36, 0.6, 0, 8.4, -0.16, TRIM, F); this.row(F, -half + 0.6, half - 0.6, 8.58, -0.24, { s: 1.5, gap: 0.31 });
        if (holds) { for (const q of [-1, 1]) this.stack(1.5, 7.6, 0.4, q * 3.15, 4.4, -0.1, F); b.add(sweep(trim(opening(0, NICHE, 10), -0.06), 0.13), GOLD, F); k.add(sweep(trim(opening(0, { ...NICHE, a: 2.26, rise: 2.75, y: 0.8 }, 10), -0.10), 0.16), TRIM, F, SMOOTH); k.add(new THREE.PlaneGeometry(4.3, 7).rotateY(PI).translate(0, 4.4, 1.36), HOLE, F); this.box(4.2, 0.2, 1.5, 0, 0.94, 0.6, TRIM, F); b.add(new THREE.BoxGeometry(3.6, 0.08, 0.1).translate(0, 7.0, 0.9), TARNISH, F); const p = v3(0, 6.6, 0.55).applyMatrix4(F); this.sockets.push({ at: p, yaw: th + PI, side: Math.sin(th) > 0 ? 1 : -1 }); const c = v3(-1.4, 1.04, 0.3).applyMatrix4(F); this.candles(c.x, c.y, c.z, 4, 2.0, 0.2); }
        else if (i) { this.stack(half * 2 - 0.8, 7.6, 0.4, 0, 4.4, -0.1, F); this.row(F, -half + 0.6, half - 0.6, 3.2, -0.32, { s: 1.4 }); } }
      const a = th + PI / n, p = at(a, C.r / Math.cos(PI / n) - 0.35); k.add(column(0.7, [[0, 1.5, 1], [0.8, 1.5, 1], [1.0, 1, 0], [C.wall - 0.8, 1, 0], [C.wall - 0.1, 1.6, 0.7], [C.wall + 0.1, 1.7, 1], [C.wall + 0.1, 0, 1]], 6, 24).translate(p.x, 0, p.z), ROCK, undefined, SMOOTH); for (const y of [2.6, 6.6]) for (let j = 0; j < 7; j++) { const w = a + PI + (j - 3) * 0.42; this.put('skull', p.x + Math.sin(w) * 0.80, y, p.z + Math.cos(w) * 0.80, { yaw: w, s: 1.35, seed: j + i }); }
      k.add(sweep(Array.from({ length: 12 }, (_, j) => { const r = C.r + 0.3 - (C.r + 0.3 - C.eye) * j / 11; return at(a, r, cone(r) - 0.1); }), 0.32, v3(Math.cos(a), 0, -Math.sin(a))), TRIM, undefined, SMOOTH); const s = Math.sin(th), c = Math.cos(th); k.add(web((u, v) => { const d = C.r + 0.4 - (C.r + 0.4 - C.eye) * v, q = (1 - u * 2) * half * d / C.r; return v3(s * d + c * q, cone(d), C.z + c * d - s * q); }, 4, 14), ROCK, undefined, SMOOTH);
    }
    const ring = (r, y) => Array.from({ length: 49 }, (_, i) => at(i / 48 * TAU, r, y)); k.add(sweep(ring(C.eye + 0.1, C.top), 0.5, v3(0, 1, 0.01), 8), TRIM, undefined, SMOOTH); const drum = new THREE.SphereGeometry(C.eye + 0.2, 32, 12, 0, TAU, 0, PI / 2); drum.scale(-1, 1, 1); k.add(drum.translate(0, C.top, C.z), ROCK); for (const r of [10, 16.5]) for (let i = 0, m = Math.round(TAU * r / 0.42); i < m; i++) { const a = i / m * TAU; this.put('skull', Math.sin(a) * r, cone(r) - 0.42, C.z + Math.cos(a) * r, { yaw: a + PI, pitch: 0.7, s: 1.7, seed: i + r }); }
    for (const [x, z] of [[-13.4, C.z - 13], [13.4, C.z - 13], [-14.6, C.z + 12], [14.6, C.z + 12]]) this.bowl(x, z, 4.2); this._house(); for (const s of [-1, 1]) this.heap(s * 6.4, C.throne + 1.6, 2.2, 2.0, 84);
    this.finish({ floor: [-26, 26, P.south - 3.6, C.z + C.r + 1], plan: /* glsl */`vec2 g=q-vec2(0.,${f1(C.z)}); float r=length(g), a=atan(g.x,g.y); for(int i=0;i<4;i++){ float R=i==0?3.6:i==1?8.8:i==2?9.3:14.6; line=max(line,1.-smoothstep(.06,.06+px,abs(r-R))); } line=max(line,(1.-smoothstep(.05,.05+px,abs(fract(a*2.546479+.5)-.5)*r*.3927))*step(9.3,r)*step(r,14.6)); line=max(line,(1.-smoothstep(.06,.06+px,abs(r-6.2-1.9*cos(a*8.)*sign(sin(a*16.)+1.4))))*step(3.6,r)*step(r,8.8)); strew=smoothstep(16.,20.,r+n2(q*.7)*2.);` });
  }
  /** The shrine itself: a chapel of gold with a steep roof. Its doors are the king's to open: see king.js. */
  _house() {
    const C = this.P, b = this.b, z = C.throne, G = (g, c = GOLD) => b.add(g.translate(0, 0, z), c), W = 2.9, D = 2.3, H = 6.2, box = (w, h, d, x, y, q, c) => G(new THREE.BoxGeometry(w, h, d).translate(x, y, q), c); for (let i = 0; i < 3; i++) this.k.add(new THREE.BoxGeometry(8.4 - i * 0.8, 0.12, 6.6 - i * 0.7).translate(0, 0.06 + i * 0.12, z), TRIM);
    box(W * 2, H, 0.25, 0, H / 2, D, TARNISH); for (const s of [-1, 1]) { box(0.25, H, D * 2, s * W, H / 2, 0, GOLD); for (const q of [-D, D]) { G(new THREE.CylinderGeometry(0.30, 0.34, H + 0.6, 12).translate(s * W, (H + 0.6) / 2, q)); for (const y of [0.4, 2.2, 4.2, H]) G(new THREE.TorusGeometry(0.36, 0.07, 6, 18).rotateX(PI / 2).translate(s * W, y, q), TARNISH); G(new THREE.ConeGeometry(0.42, 2.2, 8).translate(s * W, H + 1.7, q)); G(new THREE.SphereGeometry(0.16, 10, 8).translate(s * W, H + 2.9, q)); }
      // the roof, with scales on it and a comb along the ridge
      const l = Math.hypot(W + 0.4, 3.4), t = Math.atan2(3.4, W + 0.4); G(new THREE.BoxGeometry(l, 0.16, D * 2 + 0.7).rotateZ(-s * t).translate(s * (W + 0.4) / 2, H + 1.9, 0), TARNISH); for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) { const k = (i + 0.5) / 5; G(new THREE.SphereGeometry(0.34, 8, 5).scale(1, 0.22, 1).rotateZ(-s * t).translate(s * (W + 0.4) * k, H + 0.25 + 3.4 * (1 - k) + 0.12, (j - 4) * 0.58 + (i % 2) * 0.29), i % 2 ? GOLD : TARNISH); } for (let i = 0; i < 4; i++) { const q = -D + 0.75 + i * 1.03, g = sweep([v3(s * (W + 0.15), 1.0, q - 0.36), ...archPoints(0, 0.36, 3.6, 0.7, 6).map((p) => v3(s * (W + 0.15), p.y, q + p.x)), v3(s * (W + 0.15), 1.0, q + 0.36)], 0.06, v3(1, 0, 0)); G(g); const w = v3(s * (W + 0.28), 1.9, z + q); this.put('skull', w.x, w.y, w.z, { yaw: s * PI / 2, s: 2.0, seed: i + s }); } }
    for (let i = 0; i < 11; i++) G(new THREE.ConeGeometry(0.10, 0.7 + 0.25 * (i % 2), 5).translate(0, H + 3.85, -D - 0.1 + i * 0.48)); const gable = new THREE.Shape([[-W, 0], [W, 0], [0, 3.4]].map((p) => new THREE.Vector2(...p))); for (const q of [-D - 0.12, D]) G(new THREE.ExtrudeGeometry(gable, { depth: 0.14, bevelEnabled: false }).translate(0, H, q)); G(new THREE.TorusGeometry(0.72, 0.10, 8, 32).translate(0, H + 1.15, -D - 0.2), TARNISH); for (let i = 0; i < 12; i++) G(new THREE.ConeGeometry(0.07, 0.42, 5).translate(0, 0.98, 0).rotateZ(i / 12 * TAU).translate(0, H + 1.15, -D - 0.2)); const p = v3(0, H + 0.78, z - D - 0.4); this.put('skull', p.x, p.y, p.z, { yaw: PI, s: 4.0, tone: [1, 0.90, 0.70] }); box(W * 2, 0.4, 0.4, 0, H, -D - 0.05, GOLD); for (let i = 0; i < 9; i++) G(new THREE.SphereGeometry(0.13, 8, 6).translate((i - 4) * 0.62, H, -D - 0.28), TARNISH);
    for (const s of [-1, 1]) this.candles(s * 3.6, 0.36, z - D - 0.7, 7, 3.0, 0.4); this.solids.boxes.push([-W - 0.4, W + 0.4, 0, H + 1.5, z - D - 0.4, z + D + 4]);
  }
}

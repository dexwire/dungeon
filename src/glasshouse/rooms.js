import * as THREE from 'three';
import { frame, archPoints, slab, sweep, trim, v3, rnd, PALE, IRON } from '../masonry.js';
import { DOOR } from '../doors.js';
import { House, barred, PAINT, RUST, BRICK, CLAY, SOIL, TRUNK, GREEN, FAR, PLAIN, PLAIN2, SMOOTH } from './kit.js';

/**
 * The Glasshouse, in metres, along z like the levels before it and in coordinates of its own: the long orangery, the palm house with its galleries, the dark house where the briars have shut the way, and the rosarium under its dome.
 * Between a room's north and the next one's south there is a brick wall with a pair of doors.
 */
const { min, max, abs, hypot, PI, sin, cos, round: whole } = Math, TAU = PI * 2, dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
export const ORANGERY = { south: 0, north: 72, half: 10, wall: 5.4, rise: 7.6 };
export const PALMS = { south: 75.6, north: 135.6, half: 22, nave: 11, wall: 4.6, eave: 7.6, spring: 11.4, rise: 8.4, isle: { x: 0, z: 105.6, r: 4.6 }, deck: 5.6, bridge: 118.6 };
export const BRIARS = { south: 139.2, north: 199.2, half: 15, wall: 4.8, rise: 7.4 };
export const ROSARIUM = { south: 202.8, north: 210.8, half: 6, wall: 6.4, rise: 6.4, arch: { a: 4.2, spring: 4.9, rise: 4.8 }, ring: { x: 0, z: 236.8, r: 25, wall: 11, rise: 13.4 }, rose: { x: 0, z: 240.8 } };
const MOONS = { orangery: dir(0.62, 0.72, 0.30), palms: dir(-0.50, 0.80, 0.34), briars: dir(0.46, 0.84, -0.28), rosarium: dir(-0.16, 0.52, 0.84) };

const bow = (P) => (x) => P.wall + P.rise * (1 - min(1, abs(x) / P.half) ** 2);      // a roof that comes down to its walls at a slant
const palms = (x) => { const P = PALMS, u = abs(x); return u < P.nave ? P.spring + P.rise * (1 - (u / P.nave) ** 2) : P.eave - (P.eave - P.wall) * min(1, (u - P.nave) / (P.half - P.nave)); };
const dome = (x, z) => { const C = ROSARIUM.ring; return C.wall + C.rise * (1 - min(1, hypot(x - C.x, z - C.z) / C.r) ** 2); };
const ROOFS = [[PALMS.south - 1.6, bow(ORANGERY)], [BRIARS.south - 1.6, palms], [ROSARIUM.south - 1.6, bow(BRIARS)], [ROSARIUM.north + 0.9, bow(ROSARIUM)], [Infinity, dome]];
/** Underside of the glass above a point. */
export const glassCeiling = (x, z) => ROOFS.find(([end]) => z < end)[1](x, z) - 0.15;
/** The line of a roof from one side to the other, as [x, y]. */
const line = (P, foot, n = 14) => [[P.half, foot], [P.half, (foot + P.wall) / 2], ...Array.from({ length: n + 1 }, (_, i) => { const x = P.half * cos(i / n * PI); return [x, bow(P)(x)]; }), [-P.half, (foot + P.wall) / 2], [-P.half, foot]];

/** The long house: orange trees in tubs along a tiled walk, and the garden outside trying to get in. */
export class Orangery extends House {
  constructor(kit, solids) {
    super(kit, solids, ORANGERY, PALMS.south, 'orangery', MOONS.orangery); const { P, k } = this, top = P.wall + P.rise;
    this.glaze(line(P, 1.1), P.south, P.north, { rib: 4, lost: 0.06, r: 0.12 }); k.add(new THREE.BoxGeometry(0.24, 0.3, P.north - P.south).translate(0, top - 0.1, 36), PAINT, undefined, PLAIN);
    for (const s of [-1, 1]) { this.box(0.6, 1.1, 72, s * (P.half + 0.1), 0.55, 36, BRICK); this.box(0.8, 0.14, 72, s * (P.half + 0.05), 1.12, 36, PALE, undefined, true); }
    this.gable(P.south, -1, bow(P), P.half, { way: null, windows: [[0, 7.4, 2.3]] }); this.gable(P.north, 1, bow(P), P.half, { deep: 2.6 }); this.sides(P.half - 0.2, P.south - 2, P.north); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.4]); this.gate(P.north, PALMS.south);
    // a pair of columns and a tie of iron every sixteen metres, with a lantern from it
    for (let z = 8; z < 72; z += 16) { for (const s of [-1, 1]) { this.post(s * 6.9, z, 8.6, { ways: [[-s, 0], [s, 0]], reach: 1.6 }); this.wind(s * 6.9, z, 0.2, 5 + 3 * rnd(z, s), z + s, { blooms: 0.02 }); } k.add(new THREE.BoxGeometry(13.8, 0.12, 0.12).translate(0, 8.62, z), PAINT, undefined, PLAIN); this.cresting(frame(0, z, 0), -5.2, 5.2, 8.7); this.lantern(0, 5.0, z, 8.6, 3.2); this.swag(v3(-6.9, 8.4, z + 0.2), v3(-0.6, 8.7, z + 0.2), 1.3, { blooms: 0.03 }); if (z % 32 === 8) this.swag(v3(6.9, 8.4, z - 0.2), v3(1.6, 8.6, z - 0.2), 0.8); }
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const z = 5 + i * 8.6 + (s > 0 ? 0 : 1.2); if ((s > 0 && i === 3) || (s < 0 && i === 6) || (z % 16 > 6.4 && z % 16 < 9.6 && 0)) continue; this.orange(s * 4.7, z, 3.0 + 0.4 * rnd(i, s), i); }
    for (const s of [-1, 1]) for (const [z0, z1] of [[1.2, 18.6], [21.4, 42.6], [45.4, 70.6]]) { const [a, b] = s > 0 ? [7.7, 9.7] : [-9.7, -7.7]; this.bed(a, b, z0, z1, 0.55); this.thicket(a + 0.4, b - 0.4, z0 + 0.5, z1 - 0.5, whole((z1 - z0) * 1.5), z0 + s, { tall: 0.95, y: 0.5 }); }
    for (const [x, z, y] of [[-9.6, 14, 6], [9.6, 30, 7], [-9.6, 52, 7], [9.6, 61, 6]]) for (let j = -2; j < 3; j++) this.climb(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return v3(x + 0.1 * sin(i * 2 + j), 0.6 + t * (y - 0.6 - abs(j)), z + j * 0.8 * t + 0.4 * sin(i + j)); }), { r: 0.1, each: 6, size: 0.27, blooms: 0.02 });
    for (const [x, z] of [[-3, 20], [2.5, 27], [-5.4, 33], [4, 44], [-2, 50], [5.8, 58], [0.5, 66]]) this.hang(x, bow(P)(x) - 0.1, z, 1.8 + 2.6 * rnd(x, z), z, { blooms: 0.04 }); this.bench(-6.4, 20, PI / 2); this.bench(6.4, 44, -PI / 2);
    // where the floor has lifted, ferns
    for (const [x, z] of [[1.6, 13], [-2.4, 27.6], [2.6, 37.6], [-1.8, 47], [2.2, 62.4], [6.3, 31], [-6.2, 61]]) { this.tuft('fern', v3(x, 0, z), 8, 0.62, 0.7, GREEN.leaf); this.tuft('blade', v3(x + 0.5, 0, z + 0.3), 9, 0.55, 1.0, GREEN.lime); }
    this.park(P.half, -4, 74, 1); this.shafts([[-3, 12], [2, 22], [-2, 34], [3, 43], [-3, 55], [1, 65]], 10);
    this.finish({ light: { low: '.060,.095,.100', high: '.085,.130,.150', open: barred(9, [4, 2.4], P.half), strong: 1.75 }, path: 2.3, moonSize: 6 });
  }
}

/** The palm house: a tall nave with a gallery of iron along both sides, and trees that have reached the roof. */
export class Palms extends House {
  constructor(kit, solids) {
    super(kit, solids, PALMS, BRIARS.south, 'palms', MOONS.palms); const { P, k } = this, L = P.north - P.south, mid = (P.north + P.south) / 2, I = P.isle, D = P.deck;
    const nave = Array.from({ length: 15 }, (_, i) => { const x = P.nave * cos(i / 14 * PI); return [x, palms(x * 0.9999)]; }); this.glaze([[P.nave, P.eave + 0.2], [P.nave, 9.6], ...nave, [-P.nave, 9.6], [-P.nave, P.eave + 0.2]], P.south, P.north, { rib: 5, lost: 0.05, r: 0.15 });
    for (const s of [-1, 1]) { const a = [[s * P.half, 1.1], [s * P.half, 2.9], [s * P.half, P.wall], [s * 18.2, palms(18.2)], [s * 14.6, palms(14.6)], [s * P.nave, P.eave]]; this.glaze(s > 0 ? a : a.reverse(), P.south, P.north, { rib: 5, lost: 0.07, r: 0.11 }); this.box(0.6, 1.1, L, s * (P.half + 0.1), 0.55, mid, BRICK); this.box(0.8, 0.14, L, s * (P.half + 0.05), 1.12, mid, PALE, undefined, true); k.add(new THREE.BoxGeometry(0.3, 0.36, L).translate(s * P.nave, P.eave + 0.1, mid), PAINT, undefined, PLAIN); k.add(new THREE.BoxGeometry(0.24, 0.24, L).translate(s * P.nave, P.spring, mid), PAINT, undefined, PLAIN); }
    this.gable(P.south, -1, palms, P.half, { windows: [[0, 14.2, 2.2]] }); this.gable(P.north, 1, palms, P.half, { deep: 2.6, windows: [[0, 14.2, 2.2]] }); this.sides(P.half - 0.2, P.south - 2, P.north); this.gate(P.north, BRIARS.south);
    for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const z = P.south + i * 10; if (i && i < 6) { this.post(s * P.nave, z, P.spring, { r: 0.2, ways: [[-s, 0]], reach: 2.2 }); if ((i + s) % 2) this.wind(s * P.nave, z, 0.27, 7 + 3 * rnd(i, s), i + s, { blooms: 0.03 }); } }
    // the galleries, the bridge between them, and a stair up to each
    const rail = (x0, z0, x1, z1) => { const n = whole(hypot(x1 - x0, z1 - z0) / 0.5), a = v3(x0, D, z0), b = v3(x1, D, z1); for (const [y, r] of [[1.0, 0.045], [0.12, 0.025]]) k.add(sweep([a.clone().setY(D + y), b.clone().setY(D + y)], r, v3(0, 1, 0.01), 6), PAINT, undefined, PLAIN2); for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); k.add(new THREE.CylinderGeometry(0.016, 0.016, 1, 4).translate(p.x, D + 0.5, p.z), PAINT, undefined, PLAIN); if (i % 2) k.add(new THREE.TorusGeometry(0.16, 0.014, 4, 12).rotateY(abs(x1 - x0) > abs(z1 - z0) ? 0 : PI / 2).translate(p.x, D + 0.72, p.z), PAINT, undefined, PLAIN2); } };
    const floor = (x0, x1, z0, z1) => { solids.deck(x0, x1, D - 0.2, D, z0, z1); this.box(x1 - x0, 0.1, z1 - z0, (x0 + x1) / 2, D - 0.05, (z0 + z1) / 2, [0.20, 0.27, 0.25], undefined, true); const along = z1 - z0 > x1 - x0, n = whole((along ? z1 - z0 : x1 - x0) / 0.5); for (const q of [0, 1]) this.box(along ? 0.12 : x1 - x0, 0.3, along ? z1 - z0 : 0.12, along ? [x0, x1][q] : (x0 + x1) / 2, D - 0.2, along ? (z0 + z1) / 2 : [z0, z1][q], PAINT, undefined, true); for (let i = 0; i < n; i++) this.box(along ? x1 - x0 : 0.05, 0.12, along ? 0.05 : z1 - z0, along ? (x0 + x1) / 2 : x0 + i * 0.5, D - 0.03, along ? z0 + i * 0.5 : (z0 + z1) / 2, PAINT, undefined, true); };
    const G0 = P.south + 10, G1 = P.north - 4, B = P.bridge; for (const s of [-1, 1]) {
      const [a, b] = s > 0 ? [8.2, 10.9] : [-10.9, -8.2], In = s * 8.2, z0 = s > 0 ? G0 : G0 + 14; floor(a, b, z0, G1); for (const [p, q] of [[z0, B - 1.4], [B + 1.4, G1]]) rail(In, p, In, q); rail(a, G1, b, G1); for (let z = P.south + 20; z < G1; z += 10) if (z > z0) for (const t of [0, 1]) k.add(sweep([v3(s * 11, D - 2.2 + t, z), v3(s * 9.8, D - 1.0 + t * 0.4, z), v3(s * (8.4 + t), D - 0.25, z)], 0.05, v3(0, 0, 1), 5), PAINT, undefined, PLAIN2);
      const n = 16, run = 0.44; for (let i = 0; i < n; i++) { const y = D * (i + 1) / (n + 1), z = z0 - run * (n - i); solids.deck(a, b, y - 0.3, y, z, z + run + 0.02); this.box(b - a, 0.06, run, (a + b) / 2, y - 0.03, z + run / 2, [0.20, 0.27, 0.25], undefined, true); this.box(b - a, 0.22, 0.03, (a + b) / 2, y - 0.14, z, PAINT, undefined, true); } solids.boxes.push([a, b, 0, 2.4, z0 - run * n * 0.42, z0]); for (const x of [a, b]) { k.add(sweep([v3(x, 0, z0 - run * n - 0.1), v3(x, D - 0.15, z0)], 0.09, v3(1, 0, 0), 6), PAINT, undefined, PLAIN2); k.add(sweep([v3(x, 1.0, z0 - run * n), v3(x, D + 1.0, z0)], 0.045, v3(1, 0, 0), 6), PAINT, undefined, PLAIN2); for (let i = 0; i <= n; i += 2) { const y = D * i / n, z = z0 - run * (n - i); k.add(new THREE.CylinderGeometry(0.018, 0.018, 1, 4).translate(x, y + 0.5, z), PAINT, undefined, PLAIN); } }
      for (let z = z0 + 5; z < G1; z += 7) this.hang(In, D - 0.1, z, 1.2 + 1.7 * rnd(z, s), z, { blooms: 0.05 });
    }
    floor(-8.2, 8.2, B - 1.4, B + 1.4); for (const q of [-1.4, 1.4]) rail(-8.2, B + q, 8.2, B + q); for (const x of [-6, -2, 2, 6]) this.hang(x, D - 0.1, B + 1.4, 1.0 + rnd(x, 3), x, { blooms: 0.05 });
    // the island in the middle, and the oldest of the palms on it
    solids.wheel(I.x, I.z, I.r, 0, 0.55); k.add(new THREE.CylinderGeometry(I.r, I.r + 0.05, 0.5, 40, 1, true).translate(I.x, 0.25, I.z), BRICK); k.add(new THREE.TorusGeometry(I.r - 0.1, 0.16, 6, 48).rotateX(PI / 2).translate(I.x, 0.5, I.z), PALE, undefined, PLAIN2); k.add(new THREE.CylinderGeometry(I.r - 0.2, I.r - 0.2, 0.1, 32).translate(I.x, 0.44, I.z), SOIL, undefined, PLAIN);
    this.palm(I.x - 0.6, I.z + 0.3, 13.4, { r: 0.36, n: 24, size: 5.4, lean: [-1.4, 0.8], y: 0.4 }); this.palm(I.x + 1.5, I.z - 0.8, 9.2, { r: 0.26, n: 20, size: 4.4, lean: [2.2, -1.0], y: 0.4 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 1.4 + 2.6 * Math.sqrt(i / 26), p = v3(I.x + sin(a) * d, 0.48, I.z + cos(a) * d); this.tuft(['fern', 'broad', 'blade'][i % 3], p, 9, [1.2, 1.7, 1.1][i % 3], 0.95, [GREEN.leaf, GREEN.deep, GREEN.lime, GREEN.blue][i % 4]); if (i % 3 === 0) this.nightbloom(p, 1.2 + 0.5 * rnd(i, 2), i); }
    for (const [x, z, h, s, lx, lz] of [[-5.4, 88, 11, 4.6, -1.2, 1], [5.8, 93.6, 8.5, 4.2, 1, -1.4], [5.2, 125.4, 12, 4.8, 1.2, 1.2], [-6, 126.6, 7.4, 4, -0.6, 1.6], [-15.4, 82, 4.0, 3.0, 0, 0], [15.6, 86, 3.6, 3.0, 0.4, 0], [16, 103, 4.2, 3.2, 0, 0.6], [-16.2, 109, 3.8, 3.0, 0, 0], [15.8, 128, 4.0, 3.0, 0, 0], [-15.6, 129, 4.1, 3.0, 0, -0.5]]) { this.palm(x, z, h, { size: s, lean: [lx, lz], r: 0.2 + h * 0.01, n: h > 6 ? 19 : 14 }); for (let i = 0; i < 4; i++) this.tuft(i % 2 ? 'fern' : 'blade', v3(x + 0.8 * sin(i * 1.6), 0, z + 0.8 * cos(i * 1.6)), 8, 0.85, 0.85, [GREEN.leaf, GREEN.palm][i % 2]); }
    for (const s of [-1, 1]) for (const [z0, z1] of [[77.4, 90], [93, 118], [121, 134]]) { const [a, b] = s > 0 ? [18.4, 21.6] : [-21.6, -18.4]; this.bed(a, b, z0, z1, 0.6); this.thicket(a + 0.5, b - 0.6, z0 + 0.6, z1 - 0.6, whole((z1 - z0) * 1.7), z0 * s, { tall: 1.35, y: 0.55 }); }
    for (const [x, z] of [[-3, 81], [3.4, 84.6], [-3.6, 98.6], [6.8, 105], [-7.2, 112], [2, 129], [-13.4, 97], [13.2, 113], [12.8, 95], [-13.6, 120]]) { this.tuft('fern', v3(x, 0, z), 8, 0.75, 0.75, GREEN.leaf); if (z % 2 < 1) this.tuft('broad', v3(x + 0.6, 0, z + 0.4), 6, 0.9, 0.95, GREEN.deep); }
    for (const [x, z, l] of [[-7, 84, 4], [4, 97, 5], [-3, 112, 6], [7, 121, 4], [0, 131, 5], [-14, 90, 1.7], [15, 97, 1.8], [-15, 116, 1.6], [14.4, 122, 1.6]]) this.hang(x, palms(x) - 0.1, z, l, z, { blooms: 0.04 });
    for (const [x, z] of [[-3.8, 80.4], [3.8, 80.4], [-14, 100.6], [14, 110.6], [0, 126.6], [-14, 126.6]]) this.lantern(x, 3.6, z, x && abs(x) < 10 ? palms(x) : abs(x) > 10 ? palms(x) : palms(0), 3.2); this.bench(-13.2, 105, PI / 2); this.bench(13.2, 100, -PI / 2);
    this.park(P.half, P.south - 2, P.north + 2, 3); this.shafts([[-4, 86, 2], [4, 96, 2.2], [0, 108, 2.4], [-5, 118, 2], [4, 128, 2.2], [15, 92], [15, 116]], 15);
    this.finish({ light: { low: '.055,.095,.095', high: '.080,.130,.150', open: barred(11.4, [5, 3.1]), strong: 1.7 }, path: 2.6, moonSize: 6 });
  }
}

/** The house nobody has pruned: brambles have grown shut across it, and it is so dark that the moths have moved in. */
export class Briars extends House {
  constructor(kit, solids) {
    super(kit, solids, BRIARS, ROSARIUM.south, 'briars', MOONS.briars); const { P, k } = this, L = P.north - P.south, mid = (P.north + P.south) / 2, top = P.wall + P.rise, S = P.south;
    this.glaze(line(P, 1.1, 16), P.south, P.north, { rib: 4, lost: 0.10, r: 0.13 }); k.add(new THREE.BoxGeometry(0.24, 0.3, L).translate(0, top - 0.1, mid), PAINT, undefined, PLAIN);
    for (const s of [-1, 1]) { this.box(0.6, 1.1, L, s * (P.half + 0.1), 0.55, mid, BRICK); this.box(0.8, 0.14, L, s * (P.half + 0.05), 1.12, mid, PALE, undefined, true); const [a, b] = s > 0 ? [13, 14.7] : [-14.7, -13]; for (const [z0, z1] of [[S + 1.4, S + 28], [S + 32, P.north - 1.4]]) { this.bed(a, b, z0, z1, 0.5); this.thicket(a + 0.4, b - 0.4, z0 + 0.5, z1 - 0.5, whole((z1 - z0) * 1.2), z0 + s, { tall: 1.1, y: 0.45, bloom: 0.55 }); } }
    this.gable(P.south, -1, bow(P), P.half); this.gable(P.north, 1, bow(P), P.half, { deep: 2.6 }); this.sides(P.half - 0.2, P.south - 2, P.north); this.gate(P.north, ROSARIUM.south);
    for (let i = 1; i < 5; i++) for (const s of [-1, 1]) { const z = S + i * 12; this.post(s * 9.6, z, bow(P)(9.6) - 0.1, { ways: [[-s, 0], [s, 0]], reach: 1.6 }); this.wind(s * 9.6, z, 0.2, 6, z + s, { c: GREEN.blue, blooms: 0.05 }); if (i % 2) this.swag(v3(-9.6, 8.6, z), v3(9.6, 8.6, z), 1.6, { c: GREEN.deep, blooms: 0.05 }); }
    // the way winds between them for an owl on foot. Fire goes straight on
    this.briar(-13, S + 11.5, 7.6, S + 11.5); this.briar(-7.6, S + 23.5, 13, S + 23.5, 3.5); this.briar(-13, S + 37.5, 7.6, S + 37.5, 3.4); this.briar(-7.6, S + 49, 13, S + 49, 3.6); this.briar(0, S + 24.6, 0, S + 32.4, 2.8, 1.3);
    this.cresset(-3.4, S + 7); this.cresset(4.5, S + 17.5); this.cresset(-8.6, S + 19); this.cresset(-6, S + 30.6); this.cresset(6, S + 31.4); this.cresset(-3, S + 43.4); this.cresset(8.4, S + 43); this.cresset(3.6, S + 54);
    for (let i = 0; i < 26; i++) { const x = -12 + 24 * rnd(i, 71), z = S + 3 + 55 * rnd(i, 72); if (abs(x) < 1.6) continue; this.tuft(['fern', 'blade', 'broad'][i % 3], v3(x, 0, z), 8, 0.8 + 0.4 * rnd(i, 73), 0.85, [GREEN.deep, GREEN.blue, GREEN.leaf][i % 3]); if (i % 3 === 0) this.nightbloom(v3(x + 0.4, 0, z), 0.8 + 0.6 * rnd(i, 74), i); }
    for (let i = 0; i < 22; i++) { const x = -11 + 22 * rnd(i, 81), z = S + 2 + 56 * rnd(i, 82); this.hang(x, bow(P)(x) - 0.1, z, 1.4 + 2.8 * rnd(i, 83), i, { c: GREEN.deep, blooms: 0.05 }); }
    this.lantern(0, 5.4, S + 4, top, 2.4); this.lantern(0, 5.4, S + 56.4, top, 2.4); this.park(P.half, P.south - 2, P.north + 2, 5); this.shafts([[-6, S + 8], [6, S + 18], [-3, S + 29], [6, S + 42], [-5, S + 53]], 10);
    this.finish({ light: { low: '.034,.056,.066', high: '.048,.080,.105', open: barred(9.4, [4, 2.6], P.half), strong: 1.25 }, path: 2.0, moonSize: 6 });
  }
}

/** The rosarium: a round house under a dome, and only one rose left in it. */
export class Rosarium extends House {
  constructor(kit, solids) {
    super(kit, solids, ROSARIUM, null, 'rosarium', MOONS.rosarium); const { P, k } = this, C = P.ring, N = 16, half = C.r * Math.tan(PI / N), R = C.r / cos(PI / N), at = (a, r, y = 0) => v3(C.x + sin(a) * r, y, C.z + cos(a) * r);
    this.glaze(line(P, 1.1, 10), P.south, P.north, { rib: 4, lost: 0.04 }); for (const s of [-1, 1]) this.box(0.6, 1.1, 8, s * (P.half + 0.1), 0.55, P.south + 4, BRICK); this.gable(P.south, -1, bow(P), P.half); this.sides(P.half - 0.2, P.south - 2, P.north); this.gate(P.north, C.z - C.r + 0.3, P.arch);
    { const F = this.across(P.north, 1, { deep: 0.9, high: 11.2, way: P.arch, wide: 6.6, c: BRICK }); this.cresting(F, -5, 5, 11.2); } for (const s of [-1, 1]) this.shrub(s * 4.8, 0, P.south + 1.6, 0.7, 0.8, GREEN.deep);
    solids.rooms.push({ z0: C.z - C.r + 0.4, z1: Infinity, x: C.x, z: C.z, planes: Array.from({ length: N }, (_, i) => i).filter((i) => i !== 8).map((i) => [sin(i * TAU / N), cos(i * TAU / N), C.r - 0.5]) }); for (const s of [-1, 1]) solids.boxes.push([...(s > 0 ? [P.arch.a, 9] : [-9, -P.arch.a]), 0, FAR, P.north, C.z - C.r + 0.6]);
    // sixteen sides of glass, and sixteen ribs that meet over the rose
    const up = Array.from({ length: 12 }, (_, i) => { const q = 1 - i / 12 * 0.93; return [q, C.wall + C.rise * (1 - q * q)]; }), rows = [[1, 1.2], [1, 4.4], [1, 7.7], ...up], n3 = 3;
    for (let i = 0; i < N; i++) {
      const a = (i - 0.5) * TAU / N, b = (i + 0.5) * TAU / N, F = frame(C.x + sin(i * TAU / N) * C.r, C.z + cos(i * TAU / N) * C.r, i * TAU / N), shut = i === 8, corner = (t, q, y) => { const p = at(a, R * q, y).lerp(at(b, R * q, y), t); return p; };
      k.add(sweep(rows.map(([q, y]) => corner(0, q, y)), 0.17, v3(cos(a), 0, -sin(a)), 7), PAINT, undefined, PLAIN2); this.post(at(a, R - 0.25).x, at(a, R - 0.25).z, C.wall, { r: 0.2, ways: [], solid: false });
      rows.forEach(([q, y], j) => { if (shut && j < 3) return; k.add(sweep([corner(0, q, y), corner(1, q, y)], j === 3 ? 0.13 : 0.045, v3(0, 1, 0.01), 5), PAINT, undefined, PLAIN2); if (j === rows.length - 1) return; const [q2, y2] = rows[j + 1]; const m = j > 9 ? 1 : n3; for (let t = 0; t < m; t++) { if (t) k.add(sweep([corner(t / m, q, y), corner(t / m, q2, y2)], 0.028, v3(cos(a), 0, -sin(a)), 4), PAINT, undefined, PLAIN2); if (rnd(i * 13 + j, t) < 0.05) continue; this.pane(corner(t / m, q, y), corner((t + 1) / m, q, y), corner((t + 1) / m, q2, y2), corner(t / m, q2, y2), rnd(i * 17 + j * 5, t)); } });
      if (shut) continue; k.add(new THREE.BoxGeometry(half * 2 + 0.2, 1.2, 0.5).translate(0, 0.6, 0.2), BRICK, F); k.add(new THREE.BoxGeometry(half * 2 + 0.3, 0.14, 0.7).translate(0, 1.22, 0.15), PALE, F, PLAIN); this.cresting(F, -half, half, C.wall + 0.1);
      if (i === 7 || i === 9) continue; // a bed along each side, with roses gone wild
      for (let j = 0; j < 9; j++) { const t = (j + 0.5) / 9 * 2 - 1, p = v3(t * half * 0.86, 0, -1.5 - 0.7 * rnd(j, i)).applyMatrix4(F); const w = rnd(j, i + 30); this.tuft(['fern', 'broad', 'blade'][j % 3], p, 8, 1.0 + 0.5 * w, 0.95, [GREEN.deep, GREEN.leaf, GREEN.blue][(i + j) % 3]); if (j % 3 === 1) this.nightbloom(p, 0.9 + 0.8 * w, i + j, [1.35, 0.35, 0.70]); }
      k.add(new THREE.TorusGeometry(0.13, 0.13, 6, 4), SOIL, new THREE.Matrix4().makeTranslation(0, -5, 0), PLAIN); if (i % 2 === 0) this.climb(Array.from({ length: 12 }, (_, j) => { const t = j / 11, p = at(a + 0.02, R - 0.45, 0.4 + t * 9); p.x += 0.2 * sin(j * 1.9); p.z += 0.2 * cos(j * 1.9); return p; }), { r: 0.16, each: 7, size: 0.28, blooms: 0.10 });
      if (i % 4 === 2 || i === 0) this.lantern(at(i * TAU / N, C.r - 2.6).x, 4.2, at(i * TAU / N, C.r - 2.6).z, dome(at(i * TAU / N, C.r - 2.6).x, at(i * TAU / N, C.r - 2.6).z), 2.8);
    }
    k.add(new THREE.TorusGeometry(R * 0.07, 0.2, 8, 24).rotateX(PI / 2).translate(C.x, C.wall + C.rise * 0.99, C.z), PAINT, undefined, PLAIN2); k.add(new THREE.ConeGeometry(0.3, 2.4, 8).translate(C.x, C.wall + C.rise + 1.2, C.z), PAINT, undefined, PLAIN2);
    // old rose arches in a ring, for cover from what she throws
    for (const [i, a] of [0.9, 2.05, 4.23, 5.38].entries()) { const M = new THREE.Matrix4().makeRotationY(a + PI / 2).setPosition(at(a, 14.6)), w = 1.5; for (const s of [-1, 1]) { const p = v3(0, 0, s * w).applyMatrix4(M); solids.push([p.x, p.z, 0.36 + 0.5, 3]); for (const d of [-0.35, 0.35]) k.add(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 5).translate(d, 1.2, s * w), PAINT, M, PLAIN); } for (const d of [-0.35, 0.35]) k.add(sweep(Array.from({ length: 13 }, (_, j) => v3(d, 2.4 + 1.3 * sin(j / 12 * PI), -w * cos(j / 12 * PI))), 0.035, v3(1, 0, 0), 5), PAINT, M, PLAIN2); for (let j = 0; j < 9; j++) k.add(new THREE.BoxGeometry(0.7, 0.03, 0.03).translate(0, 2.4 + 1.3 * sin((j + 0.5) / 9 * PI), -w * cos((j + 0.5) / 9 * PI)), PAINT, M, PLAIN);
      this.climb([...Array.from({ length: 5 }, (_, j) => v3(0, j * 0.6, -w)), ...Array.from({ length: 9 }, (_, j) => v3(0, 2.4 + 1.3 * sin(j / 8 * PI), -w * cos(j / 8 * PI))), ...Array.from({ length: 4 }, (_, j) => v3(0, 1.8 - j * 0.6, w))].map((p) => p.applyMatrix4(M)), { r: 0.3, each: 14, size: 0.27, c: GREEN.leaf, blooms: 0.12 }); }
    this.shafts([[-9, 224, 2.2], [8, 228, 2.4], [-5, 240, 2.6], [10, 246, 2.2], [-12, 250, 2], [3, 252, 2.4]], 15); for (let i = 0; i < 26; i++) { const a = PI + (i / 25 - 0.5) * 5.4 + PI, s = rnd(i, 91), p = at(a, C.r + 9 + 13 * s); this.tree(p.x, p.z, 8 + 6 * rnd(i, 92), i + 50); }
    this.finish({ light: { low: '.055,.075,.105', high: '.090,.120,.170', open: barred(11, [3.3, 3.3]), strong: 1.8 }, path: 2.4, round: [C.x, C.z, C.r - 3, 9.5], moonSize: 9, z1: C.z + 58 });
  }
}

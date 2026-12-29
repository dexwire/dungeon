import * as THREE from 'three';
import { frame, archPoints, opening, slab, sweep, trim, v3, column, web, vault, groin } from '../masonry.js';
import { Hall, ARCH, ASH, BLACK, BRICK, CAST, DULL, FAR, GILT, PLAIN, RUST, SMOOTH, SOOT, VERD, rnd } from './kit.js';
import { BANK, LEVEL } from './bronze.js';

/**
 * The foundry, in metres, along z like the levels before it and in coordinates of its own: the hall where the bells were cast, the floor where the statues were moulded, the cavern that the bronze runs through, and the furnace it all comes from.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const CASTING = { south: 0, north: 72, half: 10, bay: 12, spring: 8.4, rise: 6 };
export const MOULDS = { south: 75.6, north: 135.6, half: 20, bay: 12, aisle: 40 / 3, spring: 8.6, rise: 6.2 };
export const RIVERS = { south: 139.2, north: 211.2, half: 18, bay: 18, spring: 9, rise: 9.5 };
export const FURNACE = { south: 214.8, north: 229, half: 8, bay: 7.1, spring: 6.8, rise: 5, z: 252, r: 24, dais: 15.6, wall: 13, eye: 5, top: 27, hearth: { z: 273.4, y: 0.28 } };      // z, r: the round hall; dais: the floor in the middle of it; eye, top: the hole in the roof, and how high it is
const dir = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), f1 = (x) => x.toFixed(2), { max, min, abs, hypot, PI } = Math, TAU = PI * 2;
const MOONS = { casting: dir(0.74, 0.62, 0.26), moulds: dir(0.80, 0.56, -0.22), rivers: dir(-0.16, 0.95, 0.27), furnace: dir(0.10, 0.97, -0.22) }, SILVER = 'vec3(.42,.72,1.25)';

const bayed = (P) => (x, z) => { const v = (((z - P.south) % P.bay) + P.bay) % P.bay - P.bay / 2; return P.spring + groin(min(abs(x), P.half), P.half, v, P.bay / 2, P.rise); };
const cells = (x, z) => { const M = MOULDS, u = ((x + M.half) % M.aisle + M.aisle) % M.aisle - M.aisle / 2, v = ((z - M.south) % M.bay + M.bay) % M.bay - M.bay / 2; return M.spring + groin(u, M.aisle / 2, v, M.bay / 2, M.rise); };
const WELLS = [[0, 166.2, 3.4], [0, 193.2, 3.4]], hole = (x, z, less = 0) => WELLS.some(([a, b, r]) => hypot(x - a, z - b) < r - less);      // where the roof of the cavern is open
/** Height of the furnace hall's roof at a distance from its middle. */
const cone = (d) => { const F = FURNACE, k = Math.min(1, Math.max(0, (F.r - d) / (F.r - F.eye))); return F.wall + (F.top - F.wall) * Math.pow(k, 0.72); };
const CEILINGS = [[MOULDS.south - 1.6, bayed(CASTING)], [RIVERS.south - 1.6, cells], [FURNACE.south - 1.6, (x, z) => (hole(x, z, 0.5) ? 24 : bayed(RIVERS)(x, z))], [FURNACE.north + 0.4, bayed(FURNACE)], [Infinity, (x, z) => { const d = hypot(x, z - FURNACE.z); return d < FURNACE.eye - 0.5 ? 34 : cone(d); }]];
/** Underside of the roof above a point. */
export const foundryCeiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);

/** The first hall: one river, bridges over it, and the last bells that were made here still hanging from the cranes. */
export class Casting extends Hall {
  constructor(kit, solids) {
    super(kit, solids, CASTING, 'casting', MOONS.casting); const { P, k, b } = this, top = P.spring + P.rise, WIN = { a: 1.25, y: 6.6, spring: 9.4, rise: 2.2 };
    this.floor(-11, 11, -3, 9.4); this.floor(-11, -3.4, 9.3, 31); this.floor(3.4, 11, 9.3, 22); this.floor(-3.5, 11, 26, 29.4); this.floor(3.1, 11, 29.3, 51); this.floor(-11, -3.6, 36.4, 62); this.floor(-3.7, 3.2, 44.4, 47.6); this.floor(3.1, 11, 55, 62); this.floor(-11, 11, 61.9, 75.6); this.disc(0.2, 16.6, 1.9, 0.22); this.disc(-0.4, 36.4, 2.0, -0.25); this.disc(0.1, 54.2, 1.8, 0.25);
    for (let i = 0; i < 6; i++) {
      const z = P.south + P.bay * (i + 0.5), E = frame(P.half, z, PI / 2), W = frame(-P.half, z, -PI / 2); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 16, rib: 0.24, ridge: false });
      k.add(slab(-6, 6, 0, top + 0.2, [-2.2, 2.2].map((u) => opening(u, WIN, 7)), 0.8), BRICK, E); k.add(slab(-6, 6, 0, top + 0.2, [], 0.6), BRICK, W); for (const u of [-2.2, 2.2]) { k.add(sweep(trim(opening(u, WIN, 7), 0), 0.15), ASH, E, SMOOTH); this.pane(E, u, WIN); this.beams.push({ a: v3(P.half - 0.3, 11, z - u - 0.7), b: v3(P.half - 0.3, 7, z - u + 0.7), dir: this.shared.moonDir.value, len: 13, c: [0.09, 0.19, 0.40] }); }
      for (const F of [E, W]) { for (const u of [-2.9, 2.9]) { k.add(sweep([v3(u - 2.2, 0, -0.12), ...trim(archPoints(u, 2.2, 3.6, 2.0), -0.12), v3(u + 2.2, 0, -0.12)], 0.22), ASH, F, SMOOTH); this.box(4.2, 1.0, 0.4, u, 0.5, -0.2, SOOT, F); } this.box(12, 0.34, 0.5, 0, 6.1, -0.1, ASH, F); }
      if (i !== 1) this.torch(1, 3.4, z, 2.3); if (i !== 2) this.torch(-1, 3.4, z, 2.3);
    }
    for (const z of [0, 12, 24, 36, 48, 60, 72]) { for (const s of [-1, 1]) this.pillar(s * (P.half - 0.05), z, 0.75, P.spring); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z), 0.42), ASH, undefined, SMOOTH); this._truss(z); }
    this.spout(frame(P.half, 24, PI / 2), 0, 3.6, 1.3); this.spout(frame(-P.half, 33.6, -PI / 2), 0, 4.0, 1.3); this.spout(frame(P.half, 53, PI / 2), 0, 3.4, 1.1);
    // the rail down the middle with the ladles on it, and the bells
    for (const x of [-1.1, 1.1]) b.add(new THREE.BoxGeometry(0.16, 0.42, 72).translate(x, 8.6, 36), BLACK); this.ladle(0, 4.6, 12.4, 0.95, 8.6); this.ladle(-0.2, 5.4, 41, 1.15, 8.6, 0.18); this.ladle(0.4, 4.8, 58.4, 0.95, 8.6);
    for (const [x, y, z, r, h, c] of [[-6.4, 4.6, 6, 1.0, 1.4, CAST], [6.6, 5.0, 15, 0.85, 1.2, CAST], [-6.2, 4.4, 21, 1.35, 1.9, VERD], [5.6, 4.8, 33, 1.0, 1.4, CAST], [-5.4, 5.2, 42, 0.8, 1.1, CAST], [6.4, 4.5, 46, 1.4, 2.0, CAST], [-6.6, 4.7, 55, 1.1, 1.5, CAST], [5.2, 5.4, 64, 0.8, 1.1, VERD], [-4.6, 5.1, 67, 0.9, 1.25, CAST]]) this.bell(x, y, z, r, h, 8.5, c);
    this.bell(8.0, BANK, 6.0, 1.25, 1.75); this.bell(-8.2, BANK, 27.6, 1.0, 1.4, null, VERD); this.bell(8.2, BANK, 40.0, 1.1, 1.5); this.bell(-8.1, BANK, 65.6, 1.35, 1.9); this.mould(-8.3, 13, PI / 2, 2.2); this.mould(8.4, 19, -PI / 2, 2.2); this.mould(-8.3, 44, PI / 2, 2.4); this.mould(8.4, 58.6, -PI / 2, 2.4); this.anvil(7.6, 30.8, 0.5); this.anvil(-7.4, 58.4, -0.6); this.ingots(8.6, 65.8, 0.2); this.ingots(-8.7, 38.4, PI / 2); this.ingots(8.7, 11.2, PI / 2); this.stand(-4.4, 3.2); this.stand(4.4, 69.4);
    this.across(P.south, -1, { door: false, high: top + 0.3 }); this._cogs(frame(0, P.south, PI)); this.across(P.north, 1, { deep: MOULDS.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half, P.south - 2, P.north); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.4]); this.gate(P.north, MOULDS.south);
    this.finish({ light: { low: '.085,.062,.070', high: '.045,.060,.105', moon: /* glsl */`${ARCH} vec3 moon(vec3 p){ if(p.x>9.9) return vec3(0.); vec3 q=p+moonDir*((10.-p.x)/moonDir.x); float u=mod(q.z,12.)-6., y=q.y-6.6; return ${SILVER}*1.5*max(archway(u-2.2,y,1.25,2.8,2.2),archway(u+2.2,y,1.25,2.8,2.2)); }` },
      sheet: [-11, 11, -3, 75.6], rivers: [[-3.4, 3.4, 9.4, 26], [3.4, 10, 22, 26], [-10, -3.4, 31, 36.4], [-3.4, 3.1, 29.4, 44.4], [-3.6, 3.1, 47.6, 61.9], [3.1, 10, 51, 55]], flow: 'normalize(vec2(.55*sin(p.y*.23),-1.))', plan: 'line=max(line,1.-smoothstep(.05,.05+px,abs(abs(q.x)-6.9)));' });
  }
  /** A tie of black iron across the hall. */
  _truss(z) { const P = this.P, y = P.spring + 0.1; this.b.add(new THREE.BoxGeometry(P.half * 2, 0.34, 0.24).translate(0, y, z), BLACK); for (const s of [-1, 1]) { this.bar(v3(s * 0.2, y + 4.6, z), v3(s * 7.6, y, z), 0.10); for (const x of [2.4, 4.9]) this.bar(v3(s * x, y, z), v3(s * x, y + 4.6 * (1 - x / 7.6), z), 0.06); } this.bar(v3(0, y, z), v3(0, y + 4.8, z), 0.08); }
  _cogs(F) { for (const [x, y, r, c] of [[-4.0, 6.6, 2.5, RUST], [0.0, 8.7, 1.75, DULL], [3.7, 7.0, 2.3, RUST], [6.7, 9.6, 1.5, DULL], [-7.3, 9.4, 1.4, DULL]]) this.cog(F.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0)), r, c); }
  ingots(x, z, yaw) { const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, BANK, z); for (let y = 0; y < 3; y++) for (let i = 0; i < 4 - y; i++) this.b.add(new THREE.CylinderGeometry(0.13, 0.19, 1.1, 4).rotateY(PI / 4).rotateX(PI / 2).translate((i - (3 - y) / 2) * 0.33, 0.13 + y * 0.23, 0), [CAST, GILT, DULL][(i + y) % 3], M); this.solids.push([x, z, 0.75 + 0.5, 1]); }
}

/** A figure that nobody finished: a robe, shoulders and a hood with no face yet. */
export const figure = (h = 1) => {
  const robe = new THREE.LatheGeometry([[0.44, 0], [0.45, 0.08], [0.36, 0.45], [0.27, 0.85], [0.215, 1.05], [0.25, 1.22], [0.27, 1.36], [0.19, 1.47], [0.085, 1.54], [0.075, 1.62], [0, 1.63]].map(([x, y]) => new THREE.Vector2(x * h, y * h)), 60), p = robe.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / h, z = p.getZ(i), a = Math.atan2(z, x), low = max(0, 1 - y / 1.05), f = 1 + low * (0.13 * Math.sin(a * 11 + 2 * low) + 0.06 * Math.sin(a * 5 - 1)); p.setXYZ(i, x * f, y * h, z * f * (y > 1 ? 0.78 : 0.9)); } robe.computeVertexNormals();
  const cowl = new THREE.SphereGeometry(0.17 * h, 20, 14, 0, TAU, 0, 1.9).scale(0.92, 1.2, 1.1).rotateX(-0.5).translate(0, 1.76 * h, -0.02 * h), pt = (x, y, z) => v3(x * h, y * h, z * h), out = [robe, cowl, new THREE.SphereGeometry(0.115 * h, 16, 12).scale(0.84, 1.18, 0.95).translate(0, 1.75 * h, 0.035 * h), new THREE.CylinderGeometry(0.018 * h, 0.018 * h, 0.85 * h, 6).translate(0, 0.98 * h, 0.33 * h), new THREE.BoxGeometry(0.17 * h, 0.03 * h, 0.03 * h).translate(0, 1.22 * h, 0.33 * h)];
  for (const s of [-1, 1]) { out.push(sweep([pt(s * 0.23, 1.38, 0), pt(s * 0.33, 1.14, 0.06), pt(s * 0.20, 1.05, 0.25), pt(s * 0.02, 1.13, 0.31)], 0.066 * h, v3(0, 0, 1), 9)); out.push(new THREE.ConeGeometry(0.13 * h, 0.42 * h, 10, 1, true).rotateX(-0.15).translate(s * 0.25 * h, 0.94 * h, 0.17 * h)); } return out;
};

/** The floor where the statues were made: rows of moulds with something in them, and channels between that fed them. */
export class Moulds extends Hall {
  constructor(kit, solids) {
    super(kit, solids, MOULDS, 'moulds', MOONS.moulds); const { P, k } = this, top = P.spring + P.rise, A = P.aisle, WIN = { a: 1.5, y: 5.8, spring: 9.0, rise: 2.6 }, S = P.south;
    this.floor(-21, 21, S - 3.6, 85); this.floor(-9.2, 9.2, 84.9, 94); this.floor(-9.2, 9.2, 98, 113.2); this.floor(-9.2, 9.2, 117.2, 126); this.floor(-21, 21, 125.9, RIVERS.south); this.floor(-21, -13, 84.9, 126); this.floor(13, 21, 84.9, 126); this.floor(-2.6, 2.6, 93.9, 98.1); this.floor(-2.6, 2.6, 113.1, 117.3); for (const s of [-1, 1]) for (const z of [88.6, 105.6, 121]) this.floor(...(s > 0 ? [9.1, 13.1] : [-13.1, -9.1]), z - 1.5, z + 1.5);
    for (let i = 0; i < 5; i++) for (const x of [-A, 0, A]) vault(k, x, S + P.bay * (i + 0.5), A / 2, P.bay / 2, P.spring, P.rise, { n: 12, rib: 0.22 });
    for (let i = 0; i < 5; i++) {
      const z = S + P.bay * (i + 0.5), E = frame(P.half, z, PI / 2), W = frame(-P.half, z, -PI / 2); k.add(slab(-6, 6, 0, top + 0.2, [opening(0, WIN, 8)], 0.8), BRICK, E); k.add(slab(-6, 6, 0, top + 0.2, [], 0.6), BRICK, W); k.add(sweep(trim(opening(0, WIN, 8), 0), 0.17), ASH, E, SMOOTH); this.pane(E, 0, WIN); this.beams.push({ a: v3(P.half - 0.3, 11, z - 0.8), b: v3(P.half - 0.3, 6, z + 0.8), dir: this.shared.moonDir.value, len: 16, c: [0.10, 0.21, 0.44] });
      for (const F of [E, W]) { this.box(12, 0.34, 0.5, 0, 5.2, -0.1, ASH, F); this.box(12, 1.1, 0.4, 0, 0.55, -0.2, SOOT, F); } for (const u of [-3.4, 3.4]) { this.torch(1, 3.2, z + u, 1.9, P.half); if (i % 2) this.torch(-1, 3.2, z + u, 1.9, P.half); }
      // moulds against both walls, with somebody in most of them
      for (const [s, u] of [[1, 0], [-1, -2.6], [-1, 2.6]]) { const big = i === 2, x = s * 18.4, Z = z + u, tall = big ? 3.4 : 2.7; this.mould(x, Z, -s * PI / 2, tall, big ? 1.25 : 1.0, 0.45 + 0.4 * rnd(i, u + s + 5)); if (rnd(i, u + s) > 0.35) for (const g of figure(tall / 2.2)) this.b.add(g.rotateY(-s * PI / 2).translate(x + s * 0.12, BANK, Z), rnd(i, u + 9) > 0.5 ? CAST : DULL); }
    }
    for (let i = 0; i <= 5; i++) { const z = S + P.bay * i; for (const x of [-A / 2, A / 2]) if (i && i < 5) { this.pillar(x, z, 0.85, P.spring, ASH); } for (const s of [-1, 1]) this.k.add(column(0.6, [[0, 1.5, 1], [0.6, 1.5, 1], [0.8, 1, 0], [P.spring - 0.5, 1, 0], [P.spring - 0.1, 1.5, 1], [P.spring + 0.1, 1.5, 1], [P.spring + 0.1, 0, 1]], 6, 24).translate(s * P.half, 0, z), ASH, undefined, SMOOTH); for (const x of [-A / 2, A / 2]) if (!i || i === 5) this.k.add(column(0.6, [[0, 1.5, 1], [0.6, 1.5, 1], [0.8, 1, 0], [P.spring + 0.1, 1.2, 0]], 6, 24).translate(x, 0, z), ASH, undefined, SMOOTH); }
    // finished ones stand along the channels, on blocks
    for (const [x, z, yaw, c] of [[-7.8, 91.4, 2.4, VERD], [7.8, 92.0, -2.4, CAST], [-7.9, 119.4, 0.8, CAST], [7.9, 119.6, -0.8, VERD], [-14.4, 97.4, 1.57, CAST], [14.4, 97.4, -1.57, DULL], [-14.4, 113.8, 1.57, DULL], [14.4, 113.8, -1.57, CAST]]) this.figure(x, z, yaw, 1.18, c);
    // the great angel in the middle, its wings still in the frame they were cast in
    this.angel(0, 105.6); for (const [x, z, t] of [[-11.1, 96, 0.2], [11.1, 96, -0.2], [-11.1, 115.2, 0], [11.1, 115.2, 0]]) this.ladle(x, 5.2, z, 1.05, P.spring + 1.4, t); for (const [x, z] of [[-4.6, 79.6], [4.6, 79.6], [-5.2, 131], [5.2, 131]]) this.stand(x, z, 2.2); for (const [x, z, y] of [[-11.6, 80, 0.4], [11.8, 81, 2.6], [12.4, 130.6, 1.1], [-12, 129.8, -0.7]]) this.anvil(x, z, y);

    this.spout(frame(-P.half, 96, -PI / 2), 0, 3.6, 1.2); this.spout(frame(P.half, 115.2, PI / 2), 0, 3.6, 1.2);
    this.across(S, -1, { deep: 1, high: top + 0.3 }); this.across(P.north, 1, { deep: RIVERS.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half, S - 2, P.north); this.gate(P.north, RIVERS.south);
    this.finish({ light: { low: '.080,.060,.070', high: '.042,.058,.105', moon: /* glsl */`${ARCH} vec3 moon(vec3 p){ if(p.x>19.9) return vec3(0.); vec3 q=p+moonDir*((20.-p.x)/moonDir.x); float u=mod(q.z-${f1(S)},12.)-6.; return ${SILVER}*1.6*archway(u,q.y-5.8,1.5,3.2,2.6); }` },
      sheet: [-21, 21, S - 3.6, RIVERS.south], rivers: [[-13, -9.2, 85, 125.9], [9.2, 13, 85, 125.9], [-9.2, 9.2, 94, 98], [-9.2, 9.2, 113.2, 117.2]], flow: '(abs(p.x)>9.2?vec2(0.,-1.):vec2(p.y<105.?.9:-.9,-.12))',
      plan: `float gz=q.y-105.6, gr=length(vec2(q.x,gz)); line=max(line,1.-smoothstep(.06,.06+px,abs(gr-6.6))); line=max(line,(1.-smoothstep(.04,.04+px,abs(gr-6.2)))); if(abs(q.x)>13.) pit=smoothstep(.25,.5,n2(q*.5)*.6+.2+.35*smoothstep(15.6,17.6,abs(q.x)));` });
  }
  figure(x, z, yaw, s, c) { for (const g of figure(s)) this.b.add(g.rotateY(yaw).translate(x, BANK + 0.5, z), c); this.k.add(new THREE.BoxGeometry(1.15, 0.5, 1.15).rotateY(yaw).translate(x, BANK + 0.25, z), ASH); this.solids.push([x, z, 0.7 + 0.5, BANK + 2.6]); }
  angel(x, z) {
    const b = this.b, y = BANK + 0.9, S = 2.1; this.k.add(new THREE.CylinderGeometry(1.9, 2.15, 0.9, 12).translate(x, BANK + 0.45, z), SOOT); b.add(new THREE.TorusGeometry(1.92, 0.08, 6, 36).rotateX(PI / 2).translate(x, y, z), GILT); this.solids.push([x, z, 1.9 + 0.5, 6]); for (const g of figure(S)) b.add(g.rotateY(PI).translate(x, y, z), CAST);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = 0.35 + i * 0.17, l = 3.4 - 0.16 * Math.abs(i - 3), g = new THREE.SphereGeometry(0.5, 10, 6).scale(0.42, l, 0.13).translate(0, l * 0.5, 0).rotateZ(-s * a).translate(x + s * 0.35, y + 2.5 - i * 0.07, z + 0.42 + i * 0.03); b.add(g, i % 3 ? CAST : GILT); }
    for (const s of [-1, 1]) for (const q of [-1, 1]) this.bar(v3(x + s * 2.9, BANK, z + q * 1.3), v3(x + s * 2.7, y + 5.4, z + q * 1.1), 0.09, RUST); for (const h of [2.2, 4.2, 6.2]) { for (const q of [-1, 1]) this.bar(v3(x - 2.85, h, z + q * 1.22), v3(x + 2.85, h, z + q * 1.22), 0.06, RUST); for (const s of [-1, 1]) this.bar(v3(x + s * 2.8, h, z - 1.25), v3(x + s * 2.8, h, z + 1.25), 0.06, RUST); }
    for (const s of [-1, 1]) for (const q of [-1, 1]) this.solids.push([x + s * 2.85, z + q * 1.25, 0.15 + 0.5, 6]); this.hot.push([new THREE.SphereGeometry(0.17 * S, 12, 8).scale(0.8, 1.05, 0.5).translate(x, y + 1.79 * S, z - 0.13 * S), 0.9]); this.lamp(x, y + 3.4, z - 1.8, 2.4);
  }
}

/** The cavern: hardly any floor, only slabs and iron wheels that turn in the bronze, and ladles overhead that somebody still empties. */
export class Rivers extends Hall {
  constructor(kit, solids) {
    super(kit, solids, RIVERS, 'rivers', MOONS.rivers); const { P, k } = this, top = P.spring + P.rise, S = P.south;
    this.floor(-19, 19, S - 3.6, 148); this.floor(-19, 19, 201, FURNACE.south); this.floor(-19, -13.4, 154, 172); this.floor(13.4, 19, 162, 186); this.floor(-19, -13.6, 184, 194); this.floor(-4.2, 4.2, 162, 171.4); this.floor(-3.4, 3.4, 187.4, 194.6); this.floor(5.6, 9.4, 174.6, 179.6); this.floor(-10, -6.4, 177, 183);
    for (const [x, z, r, w] of [[0, 152.4, 3.0, 0.28], [-8.4, 157.4, 2.9, -0.3], [8.2, 157, 3.1, 0.26], [9.2, 166.8, 2.5, -0.34], [-8.6, 168.2, 2.7, 0.3], [0, 179.4, 4.0, -0.2], [9.4, 187.4, 2.8, 0.28], [-9.2, 190.4, 2.6, -0.3], [0.2, 198.4, 2.4, 0.3]]) this.disc(x, z, r, w);
    for (let i = 0; i < 4; i++) {
      const z = S + P.bay * (i + 0.5), E = frame(P.half, z, PI / 2), W = frame(-P.half, z, -PI / 2); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 20, rib: 0.32, gone: (x, z) => hole(x, z), ridge: false });
      for (const [F, s] of [[E, 1], [W, -1]]) { k.add(slab(-9, 9, 0, top + 0.2, [], 0.8), BRICK, F); for (const u of [-4.5, 4.5]) k.add(sweep([v3(u - 3.7, 0, -0.14), ...trim(archPoints(u, 3.7, 4.8, 3.4), -0.14), v3(u + 3.7, 0, -0.14)], 0.3), ASH, F, SMOOTH); this.box(18, 0.4, 0.6, 0, 8.7, -0.1, ASH, F); for (const u of [-4.5, 4.5]) this.cog(F.clone().multiply(new THREE.Matrix4().makeTranslation(u, 4.6, 0)), 2.0 + 0.4 * rnd(i, u + s), i % 2 ? RUST : DULL); }
      for (const s of [-1, 1]) for (const u of [-9 + 0.9, 8.1]) this.torch(s, 3.6, z + u, 2.0);
    }
    for (let i = 0; i <= 4; i++) { const z = S + P.bay * i; for (const s of [-1, 1]) this.pillar(s * (P.half - 0.1), z, 1.1, P.spring, BRICK, 10); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 18), z), 0.55), ASH, undefined, SMOOTH); this.b.add(new THREE.BoxGeometry(P.half * 2, 0.5, 0.34).translate(0, P.spring + 1.4, z), BLACK); }
    for (const x of [-7.2, 7.2]) { this.b.add(new THREE.BoxGeometry(0.4, 0.6, 72).translate(x, P.spring + 1.9, S + 36), BLACK); for (let z = S + 2; z < P.north; z += 2.4) this.bar(v3(x, P.spring + 1.6, z), v3(x, P.spring + 2.2, z + 1.2), 0.05, RUST); }
    for (const [s, z, y] of [[-1, 151, 4.6], [1, 152.4, 5.2], [-1, 178, 5.4], [1, 158, 4.0], [1, 193.6, 5.6], [-1, 198, 4.4]]) this.spout(frame(s * P.half, z, s * PI / 2), 0, y, 1.8, 1.2);
    const LADLES = [[-7.2, 5.4, 162.8, 1.3], [7.2, 5.8, 171.2, 1.4], [-7.2, 6.0, 173.4, 1.3], [7.2, 5.4, 182.6, 1.3], [-7.2, 5.6, 187, 1.3], [7.2, 5.8, 195.4, 1.3], [-7.2, 6.0, 153, 1.1], [7.2, 5.8, 152, 1.1]]; for (const [x, y, z, r] of LADLES) this.ladle(x, y, z, r, P.spring + 1.7, x > 0 ? -0.1 : 0.1);
    for (const [x, z, r] of WELLS) { const ring = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU; return v3(x + Math.cos(a) * (r + 0.7), 0, z + Math.sin(a) * (r + 0.7)); }).map((p) => p.setY(bayed(P)(p.x, p.z) - 0.05)); k.add(sweep(ring, 0.42, v3(0, 1, 0.01)), ASH, undefined, SMOOTH); const shaft = new THREE.CylinderGeometry(r + 0.7, r + 0.7, 7, 32, 1, true); shaft.scale(-1, 1, 1); k.add(shaft.translate(x, top + 1.6, z), SOOT, undefined, PLAIN); for (let i = 0; i < 4; i++) { const a = i * PI / 4; this.beams.push({ a: v3(x + Math.cos(a) * r, top, z + Math.sin(a) * r), b: v3(x - Math.cos(a) * r, top, z - Math.sin(a) * r), dir: this.shared.moonDir.value, len: 19, c: [0.12, 0.26, 0.50] }); } }
    this.lamps.push(...WELLS.map(() => new THREE.Vector4(0, -90, 0, 0))); for (const [x, z] of [[-5, 143], [5, 143], [-5, 207], [5, 207]]) this.stand(x, z, 2.4); this.anvil(-10, 144, 0.4, 1.3); this.anvil(10.4, 206, 2.4, 1.3); this.bell(15, BANK, 143.6, 1.6, 2.2, null, VERD); this.bell(-15, BANK, 207.4, 1.6, 2.2); this.bell(16, BANK, 183, 0.9, 1.25); this.bell(-16.2, BANK, 157.6, 0.9, 1.25);
    this.across(S, -1, { high: top + 0.3 }); this.across(P.north, 1, { deep: FURNACE.south - 1 - P.north, high: top + 0.3 }); this.sides(P.half, S - 2, P.north); this.gate(P.north, FURNACE.south);
    this.finish({ light: { low: '.075,.052,.060', high: '.050,.060,.105', glare: 0.92, moon: /* glsl */`vec3 moon(vec3 p){ vec3 q=p+moonDir*(max(0.,18.4-p.y)/moonDir.y); float e=0.; ${WELLS.map(([x, z, r]) => `e=max(e,smoothstep(${f1(r + 0.3)},${f1(r - 0.6)},length(q.xz-vec2(${f1(x)},${f1(z)}))));`).join(' ')} return ${SILVER}*1.9*e; }` },
      sheet: [-19, 19, S - 3.6, FURNACE.south], rivers: [[-18, 18, 148, 154], [-13.4, -4, 154, 172], [4, 13.4, 154, 174], [-18, 18, 172, 184], [-13.6, 13.6, 184, 201]], flow: 'normalize(vec2(.8*sin(p.y*.17)+.3*sin(p.x*.4),-1.))', plan: 'line=max(line,1.-smoothstep(.05,.05+px,abs(abs(q.x)-4.6)));', pours: 2, embers: 220, open: LADLES.map(([x, y, z, r]) => [x, z, y - r]) });
  }
}

/** The furnace: a round hall under a chimney, an island in a lake of bronze, and at the far end the mouth of the fire. */
export class Furnace extends Hall {
  constructor(kit, solids) {
    super(kit, solids, FURNACE, 'furnace', MOONS.furnace); const { P, k, b } = this, C = P, n = 16, half = C.r * Math.tan(PI / n), porch = P.spring + P.rise, at = (a, r, y = 0) => v3(Math.sin(a) * r, y, C.z + Math.cos(a) * r);
    this.floor(-9, 9, P.south - 3.6, C.z - C.r + 1.4); this.floor(-3.6, 3.6, C.z - C.r + 1.3, C.z - C.dais + 1); this.floor(-5.4, 5.4, C.z + C.dais - 1.4, C.z + C.r); this.disc(0, C.z, C.dais);
    for (let i = 0; i < 2; i++) { const z = P.south + P.bay * (i + 0.5); vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 12, rib: 0.22 }); for (const s of [-1, 1]) { const F = frame(s * P.half, z, s * PI / 2); k.add(slab(-P.bay / 2, P.bay / 2, 0, porch + 0.2, [], 0.6), BRICK, F); this.torch(s, 3.2, z, 2.2, P.half); k.add(sweep([v3(-2.6, 0, -0.12), ...trim(archPoints(0, 2.6, 3.6, 2.4), -0.12), v3(2.6, 0, -0.12)], 0.22), ASH, F, SMOOTH); } } for (const z of [P.south, P.south + P.bay, P.north]) for (const s of [-1, 1]) this.pillar(s * (P.half - 0.05), z, 0.6, P.spring);
    this.across(P.south, -1, { high: porch + 0.3 }); this.sides(P.half, P.south - 2, C.z - C.r + 0.6); solids.boxes.push([-FAR, FAR, 0, FAR, C.z + C.r + 0.3, C.z + C.r + 4]);
    solids.rooms.push({ z0: C.z - C.r + 0.6, z1: C.z + C.r + 4, x: 0, z: C.z, planes: Array.from({ length: n }, (_, i) => i).filter((i) => i !== n / 2).map((i) => [Math.sin(i * TAU / n), Math.cos(i * TAU / n), C.r - 0.2]) });
    for (let i = 0; i < n; i++) {
      const th = i * TAU / n, F = frame(Math.sin(th) * C.r, C.z + Math.cos(th) * C.r, th), way = i === n / 2 ? { u: 0, a: 3.6, spring: 5.2, rise: 4.8 } : null; k.add(slab(-half - 0.25, half + 0.25, 0, C.wall + 0.6, [], 0.9, way), BRICK, F); if (way) for (let j = 0; j < 3; j++) k.add(sweep([v3(-way.a - j * 0.34, 0, -j * 0.12), ...trim(archPoints(0, way.a + j * 0.34, way.spring, way.rise + j * 0.4), -j * 0.12), v3(way.a + j * 0.34, 0, -j * 0.12)], 0.24), ASH, F, SMOOTH);
      const a = th + PI / n, p = at(a, C.r / Math.cos(PI / n) - 0.3); k.add(column(0.75, [[0, 1.5, 1], [0.8, 1.5, 1], [1.0, 1, 0], [C.wall - 0.8, 1, 0], [C.wall - 0.1, 1.6, 0.7], [C.wall + 0.1, 1.7, 1], [C.wall + 0.1, 0, 1]], 6, 24).translate(p.x, 0, p.z), ASH, undefined, SMOOTH); for (const y of [2.2, 7.4]) b.add(new THREE.TorusGeometry(0.86, 0.10, 6, 24).rotateX(PI / 2).translate(p.x, y, p.z), BLACK);
      k.add(sweep(Array.from({ length: 12 }, (_, j) => { const r = C.r + 0.3 - (C.r + 0.3 - C.eye) * j / 11; return at(a, r, cone(r) - 0.1); }), 0.34, v3(Math.cos(a), 0, -Math.sin(a))), ASH, undefined, SMOOTH); const s = Math.sin(th), c = Math.cos(th);
      k.add(web((u, v) => { const d = C.r + 0.4 - (C.r + 0.4 - C.eye) * v, q = (1 - u * 2) * half * d / C.r; return v3(s * d + c * q, cone(d), C.z + c * d - s * q); }, 4, 14).scale(1, 1, 1), BRICK, undefined, SMOOTH);
      if (i % 2 && Math.abs(i - 8) > 1 && i > 1 && i < 15) this.spout(F, 0, 5.2 + (i % 4 === 1 ? 1.2 : 0), 1.7, 1.2); else if (i > 1 && i < 15 && Math.abs(i - 8) > 1) this.torch_(F, 4.2); for (const y of [10.4]) this.box(half * 2, 0.5, 0.6, 0, y, -0.12, ASH, F);
    }
    const ring = (r, y) => Array.from({ length: 49 }, (_, i) => at(i / 48 * TAU, r, y)); k.add(sweep(ring(C.eye + 0.1, C.top), 0.5, v3(0, 1, 0.01), 8), ASH, undefined, SMOOTH); for (const r of [11, 17.5]) b.add(sweep(ring(r, cone(r) - 0.25), 0.18, v3(0, 1, 0.01)), BLACK); const flue = new THREE.CylinderGeometry(C.eye - 0.6, C.eye + 0.1, 8, 32, 1, true); flue.scale(-1, 1, 1); k.add(flue.translate(0, C.top + 4, C.z), SOOT);
    for (let i = 0; i < 4; i++) { const a = i * PI / 4; this.beams.push({ a: at(a, 4.2, C.top + 1), b: at(a + PI, 4.2, C.top + 1), dir: this.shared.moonDir.value, len: 27, c: [0.14, 0.30, 0.58] }); }
    this._mouth(); this.LADLES = [];
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU, p = at(a, 13); if (Math.abs(p.x) > 3) this.ladle(p.x, 9.6, p.z, 1.3, cone(13) - 0.2, 0.1); } for (const [x, z] of [[-6.2, C.z - 13.2], [6.2, C.z - 13.2]]) this.stand(x, z, 2.6);
    this.anvil(-3.8, C.z + 17.4, 0.3, 1.8);
    const R = C.r - 0.3, quarter = (s) => [[s > 0 ? 9 : -R, s > 0 ? R : -9, C.z - 14, C.z + 14]].flat();
    this.finish({ light: { low: '.075,.052,.062', high: '.055,.058,.095', glare: 0.95, moon: `vec3 moon(vec3 p){ vec3 q=p+moonDir*(max(0.,${f1(C.top)}-p.y)/moonDir.y); return ${SILVER}*1.8*smoothstep(4.9,3.9,length(q.xz-vec2(0.,${f1(C.z)}))); }` },
      sheet: [-26, 26, P.south - 3.6, C.z + C.r + 1], inside: (x, z) => hypot(x, z - C.z) < C.r + 0.5, rivers: [[-R, -14.6, C.z - 13, C.z + 13], [14.6, R, C.z - 13, C.z + 13], [-15, -4, C.z - 22, C.z - 14.5], [4, 15, C.z - 22, C.z - 14.5], [-15, -5.6, C.z + 14.5, C.z + 22], [5.6, 15, C.z + 14.5, C.z + 22]], flow: `normalize(vec2((p.y-${f1(C.z)})*sign(p.x),-abs(p.x)-.01))`,
      plan: /* glsl */`vec2 g=q-vec2(0.,${f1(C.z)}); float gr=length(g), ga=atan(g.x,g.y); for(int i=0;i<3;i++){ float r=i==0?4.1:i==1?9.2:12.9; line=max(line,1.-smoothstep(.06,.06+px,abs(gr-r))); } line=max(line,(1.-smoothstep(.05,.05+px,abs(fract(ga*1.90986+.5)-.5)*gr*.5236))*step(9.2,gr)*step(gr,12.9)); line=max(line,(1.-smoothstep(.05,.05+px,abs(gr-(2.5+1.35*pow(abs(cos(ga*4.)),5.)))))*step(gr,4.1)); pit=max(pit,.55*smoothstep(4.1,4.4,gr)*smoothstep(9.2,8.9,gr));`, pours: 0, embers: 240 });
  }
  torch_(F, y) { const p = v3(0, y, -0.75).applyMatrix4(F), w = v3(0, y - 0.55, 0).applyMatrix4(F); this.brazier(p.x, p.y, p.z, 2.3, 1.2); this.bar(w, v3(p.x, y - 0.35, p.z), 0.06); }
  /** The furnace itself: an iron face twelve metres high with its mouth open. */
  _mouth() {
    const C = this.P, b = this.b, k = this.k, z = C.hearth.z + 0.6, F = frame(0, z, 0), way = { u: 0, a: 3.3, spring: 3.6, rise: 3.4 }; b.add(slab(-6.4, 6.4, 0, 11.4, [], 1.6, way), BLACK, F); for (let i = 0; i < 3; i++) b.add(sweep([v3(-way.a - i * 0.42, 0, -i * 0.12), ...trim(archPoints(0, way.a + i * 0.42, way.spring, way.rise + i * 0.42), -i * 0.12), v3(way.a + i * 0.42, 0, -i * 0.12)], 0.24), [GILT, RUST, DULL][i], F);
    // it has a face, more or less: eyes over the mouth, and horns that are the pipes of its bellows
    for (const s of [-1, 1]) { this.hot.push([new THREE.SphereGeometry(0.72, 16, 10).scale(1.3, 0.62, 0.4).rotateZ(-s * 0.3).translate(s * 2.9, 8.7, -0.05).applyMatrix4(F), 1]); b.add(new THREE.TorusGeometry(0.82, 0.17, 8, 24).scale(1.3, 0.7, 1).rotateZ(-s * 0.3).translate(s * 2.9, 8.7, -0.12), GILT, F); b.add(sweep([v3(s * 5.2, 9.6, 0.2), v3(s * 7.6, 11.6, -0.4), v3(s * 8.9, 14.6, 0.2), v3(s * 8.4, 18.6, 1)].map((p) => p), 0.62, v3(0, 0, 1), 12), RUST, F); for (const [x, y] of [[5.9, 10.2], [8.4, 13.2]]) b.add(new THREE.TorusGeometry(0.72, 0.14, 6, 20).rotateX(1.2).rotateZ(-s * 0.5).translate(s * x, y, -0.1), BLACK, F); for (const y of [1.2, 4.2, 7.2, 10.2]) b.add(new THREE.SphereGeometry(0.17, 8, 6).translate(s * 5.9, y, -0.02), GILT, F); for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.26, 0.9, 5).rotateX(PI).translate(s * (0.6 + i * 0.58), 6.5 - i * i * 0.10, -0.1), DULL, F); }
    b.add(new THREE.BoxGeometry(12.8, 0.5, 0.7).translate(0, 7.55, -0.1), DULL, F); b.add(new THREE.BoxGeometry(13.4, 0.7, 1.0).translate(0, 11.4, 0), DULL, F); this.hot.push([new THREE.PlaneGeometry(6.6, 7).rotateY(PI).translate(0, 3.5, 1.3).applyMatrix4(F), 1], [new THREE.PlaneGeometry(6.6, 1.6).rotateX(-PI / 2).translate(0, BANK + 0.02, 0.7).applyMatrix4(F), 0.95]); for (let i = 0; i < 9; i++) this.flames.push([(i - 4) * 0.7, 1.4 + rnd(i, 2) * 1.6, z + 0.5, 3.0 + 1.6 * rnd(i, 3)]); this.lamp(0, 3.0, z - 1.2, 5.5); this.lamp(0, 3.4, z - 4.5, 3.5); this.lamp(0, 8.5, z - 1.8, 2.4);
    this.solids.boxes.push([-6.4, 6.4, 0, FAR, z - 0.1, z + 3]);
  }
}

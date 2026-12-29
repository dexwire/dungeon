import * as THREE from 'three';
import { arc } from '../glass.js';
import { archPoints, opening, slab, sweep, trim, v3, web, rnd, frame } from '../masonry.js';
import { DOOR } from '../doors.js';
import { beamMesh } from '../glow.js';
import { Room as Base } from '../observatory/rooms.js';
import { ice, icicle, shine } from '../observatory/kit.js';
import { MARBLE, INLAY, PLASTER, IVORY, GILT, ROSE, VELVET, EBONY, PLAIN, SMOOTH, pedestal, chandelier, candelabrum, curtain, moulding, instrument } from './kit.js';
import { Glass, sheet } from './glass.js';

/**
 * The Hall of Mirrors, in metres, along z like the observatory and in coordinates of its own: a promenade with glass down one side, a cabinet of doorways most of which are reflections, the ballroom, and an eight-sided room that is all glass.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const PROMENADE = { south: 0, north: 72, half: 9, bay: 9, spring: 9.2, rise: 5 };
export const CABINET = { south: 75.6, north: 135.6, half: 13, high: 10.6, bay: 10, thick: 0.9, us: [-10, -5, 0, 5, 10], real: [[1], [4, 2], [0], [3], [1]] };      // real: which of the five doorways in each wall can be walked through
export const BALLROOM = { south: 139.2, north: 199.2, half: 19, bay: 10, spring: 12.4, rise: 5.6, z: 170, ring: 8.5 };
export const GLASS = { south: 202.8, north: 242.8, z: 222.8, r: 20, spring: 13.4, rise: 8.4, great: { a: 3.9, y: 0.45, spring: 8.4, rise: 3.9 } };
const FAR = 60, EIGHTH = Math.PI / 4, MOON = v3(0.70, 0.62, -0.35).normalize(), DAWN = v3(0.05, 0.30, 0.95).normalize();
const { lerp } = THREE.MathUtils;

const barrel = (P) => (x) => P.spring + P.rise * Math.sqrt(Math.max(0, 1 - (x / P.half) ** 2)), corner = GLASS.r / Math.cos(EIGHTH / 2), domed = (d) => GLASS.spring + GLASS.rise * Math.sqrt(Math.max(0, 1 - (d / corner) ** 2));
const CEILINGS = [[CABINET.south - 1.6, barrel(PROMENADE)], [BALLROOM.south - 1.6, () => CABINET.high], [GLASS.south - 1.6, barrel(BALLROOM)], [Infinity, (x, z) => (z < GLASS.south ? 14 : z > GLASS.north ? 60 : domed(Math.hypot(x, z - GLASS.z)))]];
/** Underside of the roof above a point. */
export const ceiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);
const DOORWAY = { a: 1.7, y: 0, spring: 3.5, rise: 1.7 };                 // of the narrow doorways, true and false

class Room extends Base {
  constructor(kit, solids, P, next, key, moon = MOON) { super(kit, solids, P, next, `mirrors-${key}`, moon); this.glass = new Glass(this.shared, 8); this.struck = new WeakSet(); this.sway = []; }

  /** The glass of one wall: list of [u, opening]. Every opening is also somewhere to come out of. */
  mirrors(F, list, how) { const n = v3(0, 0, -1).transformDirection(F), p = this.glass.add(list.map(([u, w]) => sheet(F, u, w)), v3(0, 0, 0.14).applyMatrix4(F), n, how); this.extra.push(p.mesh); for (const [u, w] of list) this.glass.spot(F, u, w, p); return p; }
  /** A gilded frame round an opening. fat: how heavy it is. */
  gilt(F, u, w, fat = 0.16, crown = true) {
    const { b } = this, o = (g) => ({ ...w, a: w.a + g, rise: w.rise + (w.rise ? g : 0), spring: w.spring + (w.rise ? 0 : g) }), line = (g, d) => { const q = trim(opening(u, o(g), 10), d); return [v3(q[0].x, w.y - (w.y > 0.2 ? g : 0), d), ...q.slice(1, -1), v3(q.at(-1).x, w.y - (w.y > 0.2 ? g : 0), d)]; };
    b.add(sweep(line(fat * 0.7, -0.03), fat, undefined, 8), GILT, F); b.add(sweep(line(fat * 1.9, -0.01), fat * 0.42), ROSE, F); b.add(sweep(line(-fat * 0.15, 0.06), fat * 0.3), GILT, F); if (w.y > 0.2) b.add(new THREE.BoxGeometry(w.a * 2 + fat * 3.6, fat * 1.8, fat * 2).translate(u, w.y - fat * 0.6, -0.03), GILT, F);
    if (!crown) return; const y = w.spring + w.rise + fat * 1.6, s = fat * 5; for (let i = -3; i <= 3; i++) { const a = i * 0.36; b.add(new THREE.SphereGeometry(s * 0.16, 7, 5).scale(1, 2.5, 0.8).translate(0, s * 0.46, 0).rotateZ(-a).translate(u, y, -0.08), i % 2 ? ROSE : GILT, F); } b.add(new THREE.SphereGeometry(s * 0.26, 10, 8).translate(u, y, -0.1), GILT, F);
    for (const q of [-1, 1]) b.add(sweep([v3(u + q * s * 0.3, y, -0.06), v3(u + q * s * 0.95, y + s * 0.18, -0.06), v3(u + q * s * 1.45, y - s * 0.05, -0.06), v3(u + q * s * 1.5, y - s * 0.4, -0.06), v3(u + q * s * 1.2, y - s * 0.42, -0.06)], fat * 0.33), GILT, F);
  }
  /** Panels of gilded moulding on the plaster. */
  panel(F, u0, u1, y0, y1, r = 0.045) { moulding(this.b, F, u0, u1, y0, y1, r); }
  /** Skirting, dado rail and cornice along a stretch of wall. */
  belt(F, u0, u1, high, gaps = []) {
    const { k, b } = this, m = (u0 + u1) / 2, l = u1 - u0; for (const [y, h, d] of [[high - 0.30, 0.6, 0.6], [high - 0.75, 0.3, 0.36]]) k.add(new THREE.BoxGeometry(l, h, d).translate(m, y, -d / 2 + 0.06), IVORY, F, PLAIN); for (const [y, r] of [[high - 0.60, 0.07], [high - 0.93, 0.05]]) b.add(new THREE.BoxGeometry(l, r * 2, r * 2).translate(m, y, -0.24), GILT, F);
    let from = u0; for (const [p, q] of [...gaps.map((u) => [u - DOORWAY.a - 0.1, u + DOORWAY.a + 0.1]).sort((x, y) => x[0] - y[0]), [u1, u1]]) { if (p > from) { k.add(new THREE.BoxGeometry(p - from, 0.5, 0.26).translate((p + from) / 2, 0.25, -0.07), IVORY, F, PLAIN); b.add(new THREE.BoxGeometry(p - from, 0.1, 0.1).translate((p + from) / 2, 0.53, -0.18), GILT, F); } from = q; }
  }
  /** A flat pilaster with a gilded capital. */
  pilaster(F, u, high, a = 0.55, d = 0.42) { const { k, b } = this; k.add(new THREE.BoxGeometry(a * 2, high - 1.5, d).translate(u, high / 2 - 0.05, -d / 2 + 0.05), IVORY, F, PLAIN); k.add(new THREE.BoxGeometry(a * 2.5, 0.8, d * 1.5).translate(u, 0.4, -d * 0.7), IVORY, F, PLAIN); for (const s of [-0.5, 0, 0.5]) b.add(new THREE.BoxGeometry(0.05, high - 3.2, 0.05).translate(u + s * a, high / 2, -d + 0.04), GILT, F); for (let i = -2; i <= 2; i++) b.add(new THREE.SphereGeometry(0.16, 8, 6).scale(1, 2.6, 0.9).rotateZ(-i * 0.16).translate(u + i * a * 0.46, high - 1.45, -d), i % 2 ? ROSE : GILT, F); b.add(new THREE.BoxGeometry(a * 2.5, 0.14, d * 1.5).translate(u, high - 1.0, -d * 0.7), GILT, F); for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.17, 0.06, 6, 14).translate(u + s * a * 1.05, high - 1.2, -d - 0.02), GILT, F); }
  /** Wall with openings, plastered. */
  plaster(F, u0, u1, high, holes = [], deep = 0.9, door = null, colour = PLASTER) { this.k.add(slab(u0, u1, 0, high, holes.map(([u, w]) => opening(u, w, 10)), deep, door), colour, F, PLAIN); }
  portal(F) { for (let i = 0; i < 4; i++) { const g = sweep([v3(-DOOR.a - i * 0.34, 0, -i * 0.12), ...trim(archPoints(0, DOOR.a + i * 0.34, DOOR.spring, DOOR.rise + i * 0.40), -i * 0.12), v3(DOOR.a + i * 0.34, 0, -i * 0.12)], i % 2 ? 0.12 : 0.20); i % 2 ? this.b.add(g, GILT, F) : this.k.add(g, IVORY, F, SMOOTH); } }
  chandelier(x, z, size, drop, w = 9, tilt = null) { const y = drop, top = ceiling(x, z); chandelier(this, x, y, z, size, top, tilt); if (w) this.lamp(x, y + 0.3 * size, z, w); }
  roof(P, z0, z1, n = 6) {
    const { k, b } = this, at = barrel(P); k.add(web((u, v) => { const a = (1 - u) * Math.PI; return v3(Math.cos(a) * P.half, P.spring + Math.sin(a) * P.rise, lerp(z0, z1, v)); }, 24, Math.round((z1 - z0) / 3)), PLASTER.map((c) => c * 0.8), undefined, { box: false, scale: 0.02 });
    const hoop = (z, r) => sweep(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI; return v3(-Math.cos(a) * (P.half - 0.05), P.spring + Math.sin(a) * (P.rise - 0.05), z); }), r, v3(0, 0, 1), 8); for (let z = z0; z <= z1 + 0.1; z += P.bay) { k.add(hoop(z, 0.30), IVORY, undefined, SMOOTH); for (const s of [-0.38, 0.38]) b.add(hoop(z + s, 0.06), GILT); }
    for (let i = 1; i < n; i++) { const a = i / n * Math.PI, x = Math.cos(a) * (P.half - 0.05); b.add(new THREE.BoxGeometry(0.12, 0.12, z1 - z0).translate(x, at(x) - 0.03, (z0 + z1) / 2), GILT); } for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.18, 0.18, z1 - z0).translate(s * (P.half - 0.25), P.spring, (z0 + z1) / 2), GILT);
    for (let z = z0 + P.bay / 2; z < z1; z += P.bay) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI, M = new THREE.Matrix4().makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * (P.half - 0.08), P.spring + Math.sin(a) * (P.rise - 0.08), z); for (let j = 0; j < 8; j++) b.add(new THREE.SphereGeometry(0.13, 6, 5).scale(0.8, 0.35, 2.6).translate(0, 0, 0.42).rotateY(j * Math.PI / 4), j % 2 ? ROSE : GILT, M); b.add(new THREE.SphereGeometry(0.17, 8, 6).scale(1, 0.6, 1), GILT, M); }
  }
  /** What else has to be told once the lamps are known. */
  close(how) { const hang = this.glass.points; hang.push(this.px); while (this.lamps.length < 8) this.lamp(0, -50, 0, 0); this.finish({ tint: [1.6, 1.55, 1.75], ...how }); }

  live(dt, hero, fx, play) {
    const G = this.glass; this.play = play; this.haunt?.(dt, hero, play); if (!G.points.includes(fx.sparks.px)) { G.hide.push(fx.reticle.mesh); G.points.push(fx.sparks.px); } G.update(dt);
    this.crackle(fx.blasts);
    for (const s of this.sway) s(this.time);
  }
  /** What goes off against the glass cracks it, and for a while it shows everything in pieces. */
  crackle(blasts) { const G = this.glass; for (const b of blasts) { if (this.struck.has(b)) continue; this.struck.add(b); const p = G.hit(b.p, Math.min(1.6, 0.5 + b.r * 0.3)); if (p) { const at = b.p.clone().addScaledVector(p.normal, -(b.p.dot(p.normal) - p.at.dot(p.normal))); G.crack(at, Math.min(1, 0.45 + b.r * 0.12)); this.play?.('glassHit', at, { gain: 0.7, rate: 1.1, gap: 0.1 }); } } }
}

// ---------------------------------------------------------------- floors
const SHEEN = 'float hoar=smoothstep(.52,.82,n2(q*.32+3.)*.6+n2(q*1.3)*.28+n2(q*6.)*.12), fine=n2(q*14.)*.5+n2(q*37.)*.5;';
/** Polished marble under a breath of frost. pattern: GLSL that sets `mid` to the colour of the stone at q, and `line` to 1 where gold is let in. */
const FLOOR = (pattern, gloss = '.9') => (n) => /* glsl */`
  vec2 q=wp.xz; float px=fwidth(q.x)+fwidth(q.y)+.004, line=0.; vec3 mid=vec3(.3); ${MARBLE} ${SHEEN} ${pattern}
  mid=mix(mid,vec3(.85,.52,.24),line*.9); mid=mix(mid,vec3(.60,.66,.86)*(.65+.5*fine),hoar*.62); reflectedLight.indirectDiffuse+=mid*lit*1.15; ${INLAY(n, `(1.-hoar*.85)*${gloss}`)}`;

// ---------------------------------------------------------------- the rooms
/** Tall windows on the one side, glass to match on the other, so that it looks twice as wide as it is. At the end stand three doorways, and two of them are not there. */
export class Promenade extends Room {
  constructor(kit, solids) {
    super(kit, solids, PROMENADE, CABINET.south, 'promenade'); const { k, b, P } = this, W = { a: 2.7, y: 0.75, spring: 5.2, rise: 2.7 }, H = P.spring, wall = [];
    this.roof(P, P.south, P.north); const west = frame(-P.half, 0, -Math.PI / 2), east = frame(P.half, 0, Math.PI / 2);
    // along the walls u runs towards the north on the right and towards the south on the left
    this.bays.forEach((z, i) => {
      for (const [F, s] of [[west, -1], [east, 1]]) {
        const u = -s * z; this.plaster(F, u - 4.5, u + 4.5, H + 0.4, [[u, W]], 0.9); this.belt(F, u - 4.5, u + 4.5, H); this.gilt(F, u, W, 0.17); this.pilaster(F, u - 4.5, H - 0.5); if (i === 7) this.pilaster(F, u + 4.5, H - 0.5); if (s < 0) wall.push([u, W]); else { this.pane(F, u, W); for (const o of [-1.4, 0, 1.4]) this.beams.push({ a: v3(P.half - 0.3, 7.4, z + o - 0.65), b: v3(P.half - 0.3, 1.6, z + o + 0.65), dir: MOON, len: 13, c: [0.17, 0.25, 0.46] }); }
        for (const q of [-1, 1]) this.k.add(curtain(F, u + q * 2.95, 8.1, 1.15, q, i + s * 3 + q), VELVET, undefined, SMOOTH); b.add(new THREE.CylinderGeometry(0.07, 0.07, 7.6, 8).rotateZ(Math.PI / 2).translate(u, 8.15, -0.42), GILT, F); for (const q of [-3.85, 3.85]) b.add(new THREE.SphereGeometry(0.17, 10, 8).translate(u + q, 8.15, -0.42), ROSE, F);
        this.fringe((t) => v3(u + lerp(-3.7, 3.7, t), 8.1, -0.45).applyMatrix4(F), 11, 0.045, 0.55, i * 7 + s); if (s > 0) this.drift(P.half - 0.7, z, 1.5, 0.45);
        // a marble console against every other pier, with candles on it
        if (i && (i + (s > 0)) % 2) { const M = F.clone().multiply(new THREE.Matrix4().makeTranslation(u - 4.5, 0, -0.95)); pedestal(this, M, 1.5, 1.0, 0.55); candelabrum(this, M, 1.05, 1); solids.push([s * (P.half - 0.95), z - s * 0 + (s > 0 ? -4.5 : 4.5) * (s > 0 ? 1 : -1), 1.0 + 0.4, 1.5]); this.lamp(...((p) => [p.x, p.y, p.z])(v3(0, 2.0, 0).applyMatrix4(M)), 3.0); }
      }
    }); this.mirrors(west, wall);
    this.ends(P.south, -1); this.ends(P.north, 1);
    for (const z of [13.5, 31.5, 58.5]) this.chandelier(0, z, 1.25, 8.2, 9); this.chandelier(1.5, 45.6, 1.35, 1.12, 5, 0.42); solids.push([1.5, 45.6, 1.7, 2.6]);      // the third has come down
    for (const [x, z] of [[3.6, 47], [-0.6, 43.4], [4, 43.8]]) this.drift(x, z, 1.2, 0.28);
    this.shell(); this.gate(P.north, this.next); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.4]);
    this.close({ light: { low: '.070,.070,.125', high: '.115,.105,.185', moon: moonlight(P, W) }, floor: [10, P.south - 1, CABINET.south - 1], snow: [420, 9], ground: FLOOR(`vec2 g=mod(q,3.)-1.5, c=abs(g); float oct=max(max(c.x,c.y),(c.x+c.y)*.7071), a=n2(floor(q/3.)*7.+2.); mid=marble(q,vec3(.62,.56,.66),vec3(.34,.27,.40),a); mid=mix(mid,marble(q+9.,vec3(.07,.06,.10),vec3(.40,.30,.38),.5),smoothstep(1.18,1.18+px,oct)); mid=mix(mid,marble(q*2.,vec3(.42,.17,.24),vec3(.72,.46,.48),a),1.-smoothstep(.52,.52+px,oct)); line=(1.-smoothstep(.03,.03+px,abs(oct-1.18)))+(1.-smoothstep(.02,.02+px,abs(oct-.52)));  float e=abs(q.x); mid=mix(mid,marble(q,vec3(.055,.05,.08),vec3(.30,.24,.32),.3),smoothstep(7.4,7.4+px,e)); line=max(line,1.-smoothstep(.06,.06+px,abs(e-7.4))); line=clamp(line,0.,1.);`) });
  }
  /** A frosted window. */
  pane(F, u, w) { this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, w.spring + w.rise - w.y).translate(u, (w.spring + w.rise + w.y) / 2, 0), F, d: 0.4 }); }
  ends(z, dir) {
    const { P } = this, F = frame(0, z, dir > 0 ? 0 : Math.PI), top = P.spring + P.rise + 0.3, false_ = [-6.1, 6.1].map((u) => [u, { ...DOORWAY, spring: 4.4 }]), big = [[0, { a: 3.2, y: 0, spring: 5.2, rise: 3.2 }]], list = dir > 0 ? false_ : big;
    this.plaster(F, -P.half - 1, P.half + 1, top, list, dir > 0 ? this.next - 1 - z : 0.9, dir > 0 ? { u: 0, ...DOOR } : null); if (dir > 0) this.portal(F); for (const [u, w] of list) this.gilt(F, u, w, 0.17); this.mirrors(F, list); for (const s of [-1, 1]) { this.pilaster(F, s * 8.4, P.spring - 0.5, 0.4); this.panel(F, s * 4.3 - 0.6, s * 4.3 + 0.6, 7.2, 9.4); }
  }
}
/** Round-headed windows down the right-hand wall that the moon shines through. */
const moonlight = (P, W) => /* glsl */`vec3 moon(vec3 p){ if(p.x>${(P.half - 0.1).toFixed(2)}) return vec3(0.); vec3 q=p+moonDir*((${P.half.toFixed(2)}-p.x)/moonDir.x); vec2 g=vec2(mod(q.z-(${P.south.toFixed(2)}),${P.bay.toFixed(2)})-${(P.bay / 2).toFixed(2)},q.y-${W.y.toFixed(2)}); float top=${(W.spring - W.y).toFixed(2)}+sqrt(max(0.,${(W.a * W.a).toFixed(2)}-g.x*g.x))*${(W.rise / W.a).toFixed(2)}, in_=smoothstep(${W.a.toFixed(2)},${(W.a - 0.3).toFixed(2)},abs(g.x))*smoothstep(0.,.3,g.y)*smoothstep(top,top-.4,g.y)*step(q.z,${P.north.toFixed(2)})*step(${P.south.toFixed(2)},q.z); vec2 l=abs(fract(vec2(g.x*1.05,g.y*.72))-.5); return vec3(.50,.66,1.12)*in_*(1.-.6*smoothstep(.40,.47,max(l.x,l.y)))*(1.3+.5*n2(q.zy*1.5)); }`;

/** Five walls across the room, each with five doorways. All but one or two of them are glass: a doorway with an owl in it is no way through. */
export class Cabinet extends Room {
  constructor(kit, solids) {
    super(kit, solids, CABINET, BALLROOM.south, 'cabinet'); const { k, b, P } = this, H = P.high, T = P.thick, B = solids.boxes; this.walls = P.real.map((real, i) => ({ z: P.south + P.bay * (i + 1), real: real.map((j) => P.us[j]) }));
    for (const s of [-1, 1]) {
      const F = frame(s * P.half, 0, s * Math.PI / 2), list = []; for (let i = 0; i < 6; i++) { const z = P.south + P.bay * i + 5.2, u = -s * z, W = { a: 2.4, y: 0.6, spring: 4.4, rise: 2.4 }; list.push([u, W]); this.gilt(F, u, W, 0.15); this.panel(F, u - 3.6, u + 3.6, 7.9, 9.2); if (i) this.pilaster(F, -s * (P.south + P.bay * i), H - 0.4, 0.5, 0.35); }
      this.plaster(F, Math.min(-s * P.south, -s * P.north) - 0.6, Math.max(-s * P.south, -s * P.north) + 0.6, H + 0.2, list, 0.9, null, ROOM); this.belt(F, Math.min(-s * P.south, -s * P.north), Math.max(-s * P.south, -s * P.north), H); this.mirrors(F, list);
    }
    for (const [i, w] of this.walls.entries()) {
      const holes = P.us.map((u) => [u, DOORWAY]), F = frame(0, w.z - T / 2, 0), R = frame(0, w.z + T / 2, Math.PI); this.plaster(F, -P.half, P.half, H + 0.1, holes, T, null, ROOM);
      for (const [M, s] of [[F, 1], [R, -1]]) { this.belt(M, -P.half, P.half, H, w.real.map((u) => u * s)); const fake = holes.filter(([u]) => !w.real.includes(u)).map(([u, o]) => [u * s, o]); this.mirrors(M, fake); for (const [u] of holes) { this.gilt(M, u, DOORWAY, 0.15); this.panel(M, u - 1.9, u + 1.9, 7.2, 9.1); } for (const u of [-7.5, -2.5, 2.5, 7.5]) { this.pilaster(M, u, H - 0.4, 0.36, 0.26); this.sconce(M, u, 3.5); } }
      for (const u of P.us) if (!w.real.includes(u)) k.add(new THREE.BoxGeometry(DOORWAY.a * 2, 5.2, T - 0.36).translate(u, 2.6, w.z), EBONY, undefined, PLAIN);      // the back of the glass
      let from = -FAR; for (const u of [...w.real].sort((p, q) => p - q)) { B.push([from, u - DOORWAY.a, 0, FAR, w.z - T / 2, w.z + T / 2]); from = u + DOORWAY.a; const n = 6; for (let j = 0; j < n; j++) { const x0 = u - DOORWAY.a + j * DOORWAY.a * 2 / n, x1 = x0 + DOORWAY.a * 2 / n, e = Math.max(Math.abs(x0 - u), Math.abs(x1 - u)); B.push([x0, x1, DOORWAY.spring + arc(e, DOORWAY.a, DOORWAY.rise), FAR, w.z - T / 2, w.z + T / 2]); } } B.push([from, FAR, 0, FAR, w.z - T / 2, w.z + T / 2]);
      for (const u of w.real) this.drift(u + 0.9, w.z + 1.1 * (i % 2 ? 1 : -1), 1.0, 0.16);      // a little snow has blown through the true ones
    }
    k.add(new THREE.PlaneGeometry(P.half * 2 + 1, P.north - P.south + 1, 1, 24).rotateX(Math.PI / 2).translate(0, H, (P.south + P.north) / 2), ROOM.map((c) => c * 0.7), undefined, PLAIN); for (let i = 0; i < 6; i++) { const z = P.south + P.bay * i + (i ? 5.0 : 4.8), M = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, H - 0.02, z); moulding(b, M, -11, 11, -3.6, 3.6, 0.07); b.add(new THREE.TorusGeometry(2.1, 0.07, 6, 40).translate(0, 0, 0.02), GILT, M); this.chandelier(i % 2 ? -3.4 : 3.4, z, 0.72, 6.4, 6.5); }
    this.cap(P.south, -1); this.cap(P.north, 1); this.shell(); this.gate(P.north, this.next);
    this.close({ light: { low: '.075,.062,.110', high: '.070,.055,.105' }, floor: [14, P.south - 1, BALLROOM.south - 1], snow: [200, 8], ground: FLOOR(`vec2 g=q-vec2(0.,${(P.south).toFixed(1)}), d=vec2(g.x+g.y,g.x-g.y)*.7071, t=floor(d/1.25), f=abs(fract(d/1.25)-.5); float odd=mod(t.x+t.y,2.); mid=mix(marble(q,vec3(.055,.05,.09),vec3(.28,.22,.34),h2(t)),marble(q+5.,vec3(.50,.45,.56),vec3(.28,.22,.32),h2(t+3.)),odd); line=smoothstep(.488,.494,max(f.x,f.y))*.7;`) });
  }
  cap(z, dir) { const { P } = this, F = frame(0, z, dir > 0 ? 0 : Math.PI); this.plaster(F, -P.half - 1, P.half + 1, P.high + 0.2, [], dir > 0 ? this.next - 1 - z : 0.6, { u: 0, ...DOOR }, ROOM); this.portal(F); for (const s of [-1, 1]) { this.panel(F, s * 8.6 - 3, s * 8.6 + 3, 1.2, 9); this.panel(F, s * 8.6 - 2.6, s * 8.6 + 2.6, 1.6, 8.6, 0.03); this.sconce(F, s * 8.6, 4.4); } }
  sconce(F, u, y) { const { b } = this; b.add(new THREE.SphereGeometry(0.16, 8, 6).scale(1, 1.7, 0.5).translate(u, y, -0.3), GILT, F); for (const s of [-1, 1]) { b.add(sweep([v3(u, y - 0.1, -0.3), v3(u + s * 0.22, y - 0.18, -0.48), v3(u + s * 0.34, y + 0.04, -0.52)], 0.035, v3(0, 0, 1), 5), GILT, F); b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 6).translate(u + s * 0.34, y + 0.17, -0.52), IVORY, F); const p = v3(u + s * 0.34, y + 0.37, -0.52).applyMatrix4(F); this.flames.push([p.x, p.y, p.z, 1.2]); } }
  /** Where to walk next to get from one point to another: straight there, or to the nearest true doorway in the first wall between. */
  way(from, to) { const up = to.z > from.z, w = (up ? this.walls : [...this.walls].reverse()).find((q) => (up ? q.z > from.z - 0.2 && q.z < to.z : q.z < from.z + 0.2 && q.z > to.z)); if (!w) return to; const u = [...w.real].sort((p, q) => Math.abs(p - from.x) + Math.abs(p - to.x) - Math.abs(q - from.x) - Math.abs(q - to.x))[0], near = Math.abs(from.x - u) < 0.9; return (this._way ??= v3(0, 0, 0)).set(u, 0, near ? w.z + (up ? 1.6 : -1.6) : w.z - (up ? 1.6 : -1.6)); }
}
const ROOM = [0.72, 0.52, 0.80];

/** A floor like a frozen lake under the great chandelier, an orchestra that stopped in the middle of a bar, and four standing mirrors round the dance. */
export class Ballroom extends Room {
  constructor(kit, solids) {
    super(kit, solids, BALLROOM, GLASS.south, 'ballroom'); const { k, b, P } = this, H = P.spring, W = { a: 2.6, y: 1.3, spring: 7.6, rise: 2.6 }, west = frame(-P.half, 0, -Math.PI / 2), east = frame(P.half, 0, Math.PI / 2); this.roof(P, P.south, P.north, 10);
    this.bays.forEach((z, i) => { for (const [F, s] of [[west, -1], [east, 1]]) {
      const u = -s * z, stage = s < 0 && Math.abs(z - P.z) < 12; this.plaster(F, u - 5, u + 5, H + 0.4, [[u, W]], 0.9); this.belt(F, u - 5, u + 5, H); this.gilt(F, u, W, 0.2); this.pilaster(F, u - 5, H - 0.5, 0.75, 0.55); if (i === 5) this.pilaster(F, u + 5, H - 0.5, 0.75, 0.55); this.panes.push({ geo: new THREE.PlaneGeometry(W.a * 2, W.spring + W.rise - W.y).translate(u, (W.spring + W.rise + W.y) / 2, 0), F, d: 0.4 });
      for (const q of [-1, 1]) k.add(curtain(F, u + q * 3.05, 11.0, 1.5, q, i + s * 5 + q), VELVET, undefined, SMOOTH); b.add(new THREE.CylinderGeometry(0.09, 0.09, 9.0, 8).rotateZ(Math.PI / 2).translate(u, 11.05, -0.5), GILT, F); this.fringe((t) => v3(u + lerp(-4.2, 4.2, t), 11, -0.55).applyMatrix4(F), 12, 0.06, 0.8, i * 7 + s + 30); if (!stage) this.drift(s * (P.half - 0.8), z, 2.0, 0.6); if (s > 0) for (const o of [-1.3, 0, 1.3]) this.beams.push({ a: v3(P.half - 0.3, 9.6, z + o - 0.65), b: v3(P.half - 0.3, 2, z + o + 0.65), dir: MOON, len: 18, c: [0.18, 0.25, 0.46] });
      if (i && !stage) { const M = F.clone().multiply(new THREE.Matrix4().makeTranslation(u - 5, 0, -1.4)); candelabrum(this, M, 0, 2.1); const p = v3(0, 0, 0).applyMatrix4(M); solids.push([p.x, p.z, 0.9, 3]); }
    } });
    this.end(P.south, -1); this.end(P.north, 1);
    // the orchestra
    const S = { x: -15.2, z: P.z }; k.add(new THREE.CylinderGeometry(8.2, 8.4, 0.34, 48, 1, false, 0, Math.PI).translate(-P.half + 0.2, 0.17, P.z), EBONY, undefined, PLAIN); b.add(new THREE.TorusGeometry(8.25, 0.07, 6, 48, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2).translate(-P.half + 0.2, 0.34, P.z), GILT); for (let i = 0; i < 6; i++) solids.deck(-P.half - 1, -P.half + 0.2 + 8.2 * Math.cos((i + 0.5) / 6.6 * 1.45), 0, 0.34, P.z - 8.2 * Math.sin((i + 1) / 6 * 1.45), P.z + 8.2 * Math.sin((i + 1) / 6 * 1.45));
    instrument(this, 'piano', S.x, 0.34, S.z, 0.5); solids.push([S.x, S.z, 1.7, 1.6]); instrument(this, 'harp', S.x + 0.8, 0.34, S.z + 4.4, 2.0); solids.push([S.x + 0.8, S.z + 4.4, 1.05, 2.6]); instrument(this, 'cello', S.x + 1.4, 0.34, S.z - 3.4, 1.4); instrument(this, 'cello', S.x - 0.4, 0.34, S.z - 5.0, 1.0); for (const [x, z] of [[2.2, -2.2], [0.6, -4], [2.2, 3.0]]) instrument(this, 'stand', S.x + x, 0.34, S.z + z, 1.57 + rnd(x, z));
    // four tall mirrors on feet
    this.stands = [[-11.5, 153], [11.5, 153], [-11.5, 188], [11.5, 188]].map(([x, z]) => { const yaw = Math.atan2(x, z - P.z), F = frame(x, z, yaw), w = { a: 1.25, y: 0.55, spring: 3.7, rise: 1.25 }; this.gilt(F, 0, w, 0.14); this.mirrors(F, [[0, w]], { weight: 1.3 }); k.add(new THREE.ShapeGeometry(new THREE.Shape(opening(0, { ...w, a: w.a + 0.1, rise: w.rise + 0.1 }, 10))).translate(0, 0, 0.2), EBONY, F, PLAIN); for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(0.09, 0.12, 4.4, 8).translate(s * 1.62, 2.2, 0.05), GILT, F); b.add(new THREE.SphereGeometry(0.2, 10, 8).translate(s * 1.62, 4.5, 0.05), ROSE, F); b.add(sweep([v3(s * 1.62, 0.5, -0.9), v3(s * 1.62, 0.2, -0.5), v3(s * 1.62, 0.5, 0.05), v3(s * 1.62, 0.2, 0.6), v3(s * 1.62, 0.5, 1.0)], 0.08, v3(1, 0, 0)), GILT, F); } const c = Math.cos(yaw), n = Math.sin(yaw); for (const o of [-1.2, -0.4, 0.4, 1.2]) solids.push([x + c * o, z - n * o, 0.5 + 0.42, 4.9]); return [x, z]; });
    this.chandelier(0, P.z, 3.0, 10.4, 17); for (const z of [150, 190]) for (const s of [-1, 1]) this.chandelier(s * 8.5, z, 1.5, 10.2, 8);
    // the floor
    const F = new THREE.PlaneGeometry(P.half * 2, P.north - P.south).rotateX(-Math.PI / 2).translate(0, 0.012, (P.south + P.north) / 2); F.deleteAttribute('normal'); F.deleteAttribute('uv'); const n = F.attributes.position.count; F.setAttribute('l', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); F.setAttribute('dim', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); this.floor = this.glass.add([F], v3(0, 0.012, 0), v3(0, 1, 0), { floor: true, weight: 2.4 }); this.extra.push(this.floor.mesh);
    this.shell(); this.gate(P.north, this.next);
    this.close({ light: { low: '.120,.108,.175', high: '.165,.145,.235', moon: moonlight(P, W) }, floor: [20, P.south - 1, GLASS.south - 1], snow: [600, 12], ground: FLOOR(`vec2 g=q-vec2(0.,${P.z.toFixed(1)}); float r=length(g), a=atan(g.x,g.y), s1=.5+.5*cos(a*8.), s2=.5+.5*cos(a*8.+3.1416); vec3 dark=marble(q,vec3(.040,.040,.075),vec3(.26,.22,.36),.4), pale=marble(q+4.,vec3(.56,.52,.64),vec3(.30,.24,.36),.6), rose=marble(q+8.,vec3(.40,.15,.22),vec3(.66,.42,.46),.5);
      vec2 t=vec2(q.x+q.y,q.x-q.y)*.35355, f=abs(fract(t)-.5); mid=mix(dark,pale,step(.5,fract((floor(t.x)+floor(t.y))*.5))*.75); line=smoothstep(.490,.496,max(f.x,f.y))*.6; if(r<13.){ mid=dark; line=0.; float R1=3.+8.2*pow(s1,2.2), R2=2.4+5.4*pow(s2,2.2); mid=mix(mid,rose,1.-smoothstep(R2,R2+px,r)); mid=mix(mid,pale,1.-smoothstep(R1,R1+px,r)); mid=mix(mid,dark,(1.-smoothstep(R1-.35,R1-.35+px,r))*step(.0,sin(a*8.))*.8); line=max(1.-smoothstep(.04,.04+px,abs(r-R1)),(1.-smoothstep(.03,.03+px,abs(r-R2)))*step(R1,r)); if(r<2.2){ mid=rose; } }
      for(int i=0;i<4;i++){ float R=i==0?2.2:i==1?11.8:i==2?13.:1.7; line=max(line,1.-smoothstep(.05,.05+px,abs(r-R))); }`, '.55') });
  }
  end(z, dir) {
    const { P } = this, F = frame(0, z, dir > 0 ? 0 : Math.PI), list = [-13.6, -8.2, 8.2, 13.6].map((u) => [u, { a: 1.9, y: 0, spring: 5.0, rise: 1.9 }]); this.plaster(F, -P.half - 1, P.half + 1, P.spring + P.rise + 0.3, dir > 0 ? list : [], dir > 0 ? this.next - 1 - z : 0.6, { u: 0, ...DOOR }); this.portal(F); for (const s of [-1, 1]) { this.pilaster(F, s * 5.4, P.spring - 0.5, 0.6); this.pilaster(F, s * 17.6, P.spring - 0.5, 0.6); for (const u of [8.2, 13.6]) { this.panel(F, s * u - 2, s * u + 2, dir > 0 ? 8.3 : 1.2, 11); } }
    if (dir > 0) { for (const [u, w] of list) this.gilt(F, u, w, 0.17); this.mirrors(F, list); } this.k.add(new THREE.BoxGeometry(P.half * 2, 0.5, 0.5).translate(0, P.spring, -0.2), IVORY, F, PLAIN); this.b.add(new THREE.BoxGeometry(P.half * 2, 0.1, 0.1).translate(0, P.spring - 0.3, -0.42), GILT, F);
  }
}

/** Glass from floor to vault. What stands in the great mirror at the end is not a reflection, and when that breaks there is only the sky behind it. */
export class LookingGlass extends Room {
  constructor(kit, solids) {
    super(kit, solids, GLASS, null, 'glass', DAWN); const { k, b, P } = this, Z = P.z, half = P.r * Math.tan(EIGHTH / 2), H = P.spring; this.broken = 0; this.dawnlight = { value: 0 };
    for (let i = 0; i < 8; i++) {
      const a = i * EIGHTH, F = frame(Math.sin(a) * P.r, Z + Math.cos(a) * P.r, a), door = i === 4, W = { a: 2.7, y: 0.45, spring: 6.4, rise: 2.7 }, N = { a: 1.25, y: 0.45, spring: 5.2, rise: 1.25 }, list = door ? [-6, 6].map((u) => [u, N]) : i ? [[-5.6, N], [0, W], [5.6, N]] : [[-6.4, { ...N, a: 1.1, rise: 1.1 }], [6.4, { ...N, a: 1.1, rise: 1.1 }]];
      this.plaster(F, -half - 0.3, half + 0.3, H + 0.3, i ? list : [...list, [0, P.great]], 0.7, door ? { u: 0, ...DOOR } : null, SILVERED); this.belt(F, -half, half, H); if (door) this.portal(F); for (const [u, w] of list) this.gilt(F, u, w, w.a > 2 ? 0.2 : 0.15); this.mirrors(F, list); if (!i) { this.gilt(F, 0, P.great, 0.34); this.great = this.mirrors(F, [[0, P.great]], { weight: 2.2 }); this.threshold = this.glass.spots.at(-1); }
      if (i && !door) for (const s of [-1, 1]) this.panel(F, s * 5.6 - 1.3, s * 5.6 + 1.3, 7.6, 11.6); const c = a + EIGHTH / 2, x = Math.sin(c) * (corner - 0.55), z = Z + Math.cos(c) * (corner - 0.55), M = frame(x, z, c); this.pilaster(M, 0, H - 0.4, 0.8, 0.6); candelabrum(this, frame(Math.sin(c) * (corner - 2.2), Z + Math.cos(c) * (corner - 2.2), c), 0, 2.0); if (i % 2) this.lamp(Math.sin(c) * (corner - 2.2), 3.2, Z + Math.cos(c) * (corner - 2.2), 6); solids.push([Math.sin(c) * (corner - 2.2), Z + Math.cos(c) * (corner - 2.2), 0.95, 3]);
      // the vault: eight petals between ribs of gold
      const co = Math.cos(a), si = Math.sin(a), w = Math.tan(EIGHTH / 2) * corner; k.add(web((u, v) => { const d = Math.sin((1 - v) * Math.PI / 2) * corner, S = (1 - u * 2) * w * d / corner; return v3(si * d + co * S, domed(Math.hypot(Math.min(d, corner), S)), Z + co * d - si * S); }, 8, 14), [0.10, 0.09, 0.20], undefined, { box: false, scale: 0.02 });
      b.add(sweep(Array.from({ length: 17 }, (_, j) => { const r = corner * Math.cos(j / 16 * Math.PI / 2); return v3(Math.sin(c) * r, domed(r) - 0.08, Z + Math.cos(c) * r); }), 0.20, v3(Math.cos(c), 0, -Math.sin(c)), 7), GILT); for (const q of [-0.35, 0.35]) b.add(sweep(Array.from({ length: 13 }, (_, j) => { const r = corner * Math.cos(j / 14 * Math.PI / 2), e = c + q * EIGHTH; return v3(Math.sin(e) * r, domed(r) - 0.05, Z + Math.cos(e) * r); }), 0.05, v3(Math.cos(c), 0, -Math.sin(c)), 5), ROSE);
    }
    b.add(new THREE.SphereGeometry(1.5, 20, 12).scale(1, 0.5, 1).translate(0, P.spring + P.rise, Z), GILT); this.chandelier(0, Z, 2.4, 14.6, 15); this.lamp(0, 5, P.north - 1, 0);
    // splinters of glass that hang in the air under the vault, and turn
    const g = new THREE.OctahedronGeometry(1, 0).scale(0.35, 1, 0.07), hang = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xaab4d0, metalness: 1, roughness: 0.08, envMapIntensity: 2.2 }), 70), m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), at = v3(0, 0, 0), size = v3(1, 1, 1); hang.frustumCulled = false; this.moving.push(hang);
    this.sway.push((t) => { for (let i = 0; i < 70; i++) { const a = rnd(i, 1) * 6.283 + t * 0.012 * (1 + rnd(i, 2)), r = 5 + 12.5 * Math.sqrt(rnd(i, 3)); at.set(Math.sin(a) * r, Math.min(domed(r) - 1, 10.5 + 7 * rnd(i, 4)) + 0.25 * Math.sin(t * 0.5 + i), Z + Math.cos(a) * r); e.set(rnd(i, 5) * 0.6, t * (0.2 + 0.4 * rnd(i, 6)) + i, rnd(i, 7) * 0.6); m.compose(at, q.setFromEuler(e), size.setScalar(0.35 + 0.65 * rnd(i, 8))); hang.setMatrixAt(i, m); } hang.instanceMatrix.needsUpdate = true; });
    // outside: a terrace in the snow
    k.add(new THREE.BoxGeometry(26, 0.5, 14).translate(0, -0.22, P.north + 7.9), IVORY, undefined, PLAIN); for (let i = -12; i <= 12; i++) k.add(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8).translate(i, 0.5, P.north + 13.8), IVORY, undefined, SMOOTH); k.add(new THREE.BoxGeometry(25, 0.22, 0.6).translate(0, 1.05, P.north + 13.8), IVORY, undefined, PLAIN); for (const [x, z, r] of [[-3, 3, 2.4], [2.6, 5.4, 2.8], [-1, 9, 3.4], [5.4, 11, 2.6], [-6, 11.4, 3]]) this.drift(x, P.north + z, r, 0.4); for (let i = 0; i < 9; i++) { const x = (i - 4) * 17 + 6 * rnd(i, 1), h = 9 + 13 * rnd(i, 2); this.snow.push(new THREE.ConeGeometry(h * 1.5, h, 7, 6).translate(x, h / 2 - 12, P.north + 58 + 12 * rnd(i, 3))); }
    this.rays = [-2.6, -1.3, 0, 1.3, 2.6].map((x) => ({ a: v3(x - 0.7, 0.8, P.north + 0.2), b: v3(x + 0.7, 11.5, P.north + 0.2), dir: DAWN, len: 34, c: [0.9, 0.5, 0.22] })); this.extra.push(beamMesh(this.rays, this.shared, this.dawnlight));
    this.ring8(); solids.boxes.push([-FAR, FAR, 0, FAR, P.north + 0.4, P.north + 4]);
    this.close({ light: { low: '.125,.112,.200', high: '.105,.095,.195', moon: `vec3 moon(vec3 p){ vec3 q=p+moonDir*((${P.north.toFixed(1)}-p.z)/moonDir.z); return dawn*vec3(2.6,1.45,.65)*smoothstep(${P.great.a.toFixed(1)},${(P.great.a - 0.5).toFixed(1)},abs(q.x))*smoothstep(.3,.8,q.y)*smoothstep(${(P.great.spring + 3).toFixed(1)},${(P.great.spring + 1).toFixed(1)},q.y)*step(p.z,${P.north.toFixed(1)})+dawn*vec3(1.3,.7,.4)*step(${P.north.toFixed(1)},p.z); }` }, floor: [21.5, P.south - 1, P.north + 0.6], snow: [380, 12], ground: FLOOR(`vec2 g=q-vec2(0.,${Z.toFixed(1)}); float r=length(g), a=atan(g.x,g.y), o=0.; for(int i=0;i<4;i++){ float c=float(i)*.7854; o=max(o,abs(dot(g,vec2(sin(c),cos(c))))); } vec3 dark=marble(q,vec3(.028,.028,.060),vec3(.22,.20,.36),.35), pale=marble(q+4.,vec3(.44,.44,.58),vec3(.22,.20,.32),.6), rose=marble(q+8.,vec3(.17,.10,.24),vec3(.40,.30,.46),.5); float seg=fract(a*1.27324+.5)-.5, star=o*(1.+1.15*abs(seg)*2.); mid=dark; mid=mix(mid,pale,(1.-smoothstep(7.6,7.6+px,star))*step(0.,seg*sign(sin(o*.0+1.)))); mid=mix(mid,rose,(1.-smoothstep(7.6,7.6+px,star))*step(seg,0.)); mid=mix(mid,dark,1.-smoothstep(2.4,2.4+px,o)); float band=step(12.,o)*step(o,13.2); mid=mix(mid,mix(rose,pale,step(.5,fract(a*3.8197))),band);
      line=1.-smoothstep(.045,.045+px,abs(star-7.6)); for(int i=0;i<5;i++){ float R=i==0?2.4:i==1?12.:i==2?13.2:i==3?18.6:2.9; line=max(line,1.-smoothstep(.04,.04+px,abs(o-R))); } line=max(line,(1.-smoothstep(.03,.03+px,abs(seg)*r*.7854))*step(2.9,o)*step(o,12.));`) });
  }
  ring8() { const { P } = this; this.solids.rooms.push({ z0: P.south, z1: P.north + 0.4, x: 0, z: P.z, planes: [0, 1, 2, 3, 5, 6, 7].map((i) => [Math.sin(i * EIGHTH), Math.cos(i * EIGHTH), P.r - 0.1]) }); const B = this.solids.boxes; for (const s of [-1, 1]) B.push(s > 0 ? [DOOR.a, FAR, 0, FAR, P.south - 1.2, P.south + 0.1] : [-FAR, -DOOR.a, 0, FAR, P.south - 1.2, P.south + 0.1]); }
  /** The great mirror goes to pieces, and lets the morning in. */
  shatter(fx, play) {
    if (this.broken) return; this.broken = 1; this.great.mesh.visible = false; this.glass.spots = this.glass.spots.filter((s) => s !== this.threshold); const z = this.P.north; play?.('glassBreak', v3(0, 5, z), { gain: 2, rate: 0.55, wet: 1 }); play?.('chandelier', v3(0, 5, z), { gain: 1.4, rate: 0.7, wet: 1 });
    if (fx) { fx.kick = Math.max(fx.kick, 1.6); for (let i = 0; i < 420; i++) { const x = (Math.random() * 2 - 1) * 3.7, y = 0.6 + Math.random() * 11; fx.sparks.add(x, y, z - 0.1, x * 0.6 + (Math.random() - 0.5) * 3, Math.random() * 2, -1.5 - Math.random() * 7, 1 + Math.random() * 1.6, 0.05 + Math.random() * 0.10, [1.5, 1.5, 1.9], [0.25, 0.22, 0.40], { rise: -9, drag: 0.5 }); } }
  }
  mend() { if (!this.broken) return; this.broken = 0; this.great.mesh.visible = true; if (!this.glass.spots.includes(this.threshold)) this.glass.spots.push(this.threshold); }
  /** The breaking of the glass can also be asked for, which the game does as the sun comes up. */
  live(dt, hero, fx, play) { super.live(dt, hero, fx, play); if (this.opening) this.shatter(fx, play); this.dawnlight.value = this.broken * this.shared.dawn.value * 1.1; }
}
const SILVERED = [0.60, 0.56, 0.84];

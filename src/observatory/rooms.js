import * as THREE from 'three';
import { arc } from '../glass.js';
import { Mason, frame, archPoints, opening, slab, sweep, trim, v3, column, web, vault, groin, rnd } from '../masonry.js';
import { DOOR } from '../doors.js';
import { flameMesh, beamMesh } from '../glow.js';
import { gear } from '../tower.js';
import { Foundry, brass, cast, ice, icicle, lens, telescope, frostMesh, snowMesh, chartTexture, drawn, shine, surface, lightOf, mirror, FIGURES, HEAVENS, NOISE, BRASS, COPPER, BRONZE, SILVER, STEEL, ENAMEL, ICE, RIME, NIGHT } from './kit.js';

/**
 * The Frozen Observatory, in metres, along z like the levels of the cathedral but in coordinates of its own: a hall of telescopes, a round room with a model of the planets, a hall of star charts, and a dome of glass.
 * Between a room's north and the next one's south there is a wall with a pair of doors.
 */
export const SCOPES = { south: 0, north: 72, half: 12, bay: 12, spring: 9, rise: 12.4 };
export const ORRERY = { south: 75.6, north: 119.6, z: 97.6, r: 22, spring: 11, rise: 12 };
export const CHARTS = { south: 123.2, north: 195.2, half: 14, bay: 12, spring: 11, rise: 14.4, globe: { z: 159.2, y: 5.6, r: 3.3 } };
export const DOME = { south: 198.8, north: 246.8, z: 222.8, r: 24, spring: 7, rise: 19, slit: 2.7, piers: 12.5 };
const FAR = 60, PLAIN = { scale: 0.02 }, TURN = Math.PI / 6, MOON = v3(0.66, 0.66, -0.34).normalize(), HIGH = v3(0.30, 0.90, 0.30).normalize();
const { clamp, lerp, smoothstep } = THREE.MathUtils;

const bayed = (P) => (x, z) => { const v = (((z - P.south) % P.bay) + P.bay) % P.bay - P.bay / 2; return P.spring + groin(Math.min(Math.abs(x), P.half), P.half, v, P.bay / 2, P.rise); };
const corner = (P) => P.r / Math.cos(TURN / 2), round = (P) => (d) => P.spring + P.rise * Math.sqrt(Math.max(0, 1 - (d / corner(P)) ** 2));
const inner = round(ORRERY), glazed = round(DOME);
const CEILINGS = [[ORRERY.south - 1.6, bayed(SCOPES)], [CHARTS.south - 1.6, (x, z) => (z < ORRERY.south ? 14 : z > ORRERY.north ? 14 : inner(Math.hypot(x, z - ORRERY.z)))], [DOME.south - 1.6, bayed(CHARTS)], [Infinity, (x, z) => (z < DOME.south ? 14 : glazed(Math.hypot(x, z - DOME.z)))]];
/** Underside of the roof above a point. */
export const ceiling = (x, z) => CEILINGS.find(([end]) => z < end)[1](x, z);

/** What every room has; those of the hall of mirrors are built on it too. */
export class Room {
  constructor(kit, solids, P, next, key, moonDir = MOON) {
    this.P = P; this.key = key; this.next = next; this.solids = solids; this.px = { value: 1 }; this.group = new THREE.Group(); kit.scene.add(this.group); this.cut = kit.cut; this.flags = kit.flags; this.lamps = []; this.dim = { value: 0 };
    this.shared = { ...kit.shared, moonDir: { value: moonDir }, lamp: { value: this.lamps }, dim: this.dim }; this.panes = []; this.beams = []; this.flames = []; this.lenses = []; this.ices = []; this.snow = []; this.moving = []; this.extra = [];
    const zone = (z) => Math.floor((z - P.south) / 26); this.k = new Mason(zone); this.b = new Foundry(zone);
    if (P.bay) { this.bays = Array.from({ length: Math.round((P.north - P.south) / P.bay) }, (_, i) => P.south + P.bay * (i + 0.5)); this.piers = this.bays.slice(1).map((z) => z - P.bay / 2); }
  }

  /** ground: GLSL for the floor. floor: [half width, z0, z1]. snow: how many flakes, and from how high. */
  finish({ light, ground, floor, snow = [500, 9], tint = [1.5, 1.7, 2.0] }) {
    const { shared, group } = this, n = this.lamps.length, L = lightOf(n, light), mat = (tex) => surface(shared, tex, this.key, L), add = (...m) => group.add(...m); this.wood = mat(this.cut); add(...this.k.build(this.wood), ...this.b.build());
    const [x, z0, z1] = floor, g = new THREE.PlaneGeometry(x * 2, z1 - z0).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
    const f = new THREE.Mesh(g, surface(shared, this.flags, this.key, L, ground(n))); f.material.color.setRGB(...tint); f.receiveShadow = true; add(f);
    if (this.panes.length) add(frostMesh(this.panes, shared)); if (this.beams.length) add(beamMesh(this.beams, shared)); if (this.flames.length) add(flameMesh(this.flames, shared, this.px)); if (this.extra.length) add(...this.extra);
    if (this.lenses.length) add(shiny(this.lenses, lens(shared))); if (this.ices.length) add(shiny(this.ices, ice())); if (this.snow.length) add(shiny(this.snow, powder(shared, L, n))); add(snowMesh(...snow, shared, this.px, [-x + 1, x - 1, z0 + 1, z1 - 1]));
    group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); for (const m of this.moving) { m.traverse((o) => { o.matrixAutoUpdate = true; }); add(m); }
  }
  get time() { return this.shared.time.value; }

  lamp(x, y, z, w) { const l = new THREE.Vector4(x, y, z, w); this.lamps.push(l); return l; }
  /** A lantern on a bracket, or on its own post if it stands on the floor. cold: starlight instead of a flame. */
  lantern(x, y, z, w = 4, cold = false) {
    const { b } = this; for (const [r, h, dy] of [[0.24, 0.06, -0.32], [0.28, 0.07, 0.32], [0.13, 0.12, 0.42]]) b.add(new THREE.CylinderGeometry(r * 0.8, r, h, 8).translate(x, y + dy, z), BRONZE); for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 5).translate(x + Math.cos(i * 1.047) * 0.22, y, z + Math.sin(i * 1.047) * 0.22), BRASS);
    if (cold) (this.cold ??= []).push(new THREE.IcosahedronGeometry(0.15, 1).translate(x, y, z)); else this.flames.push([x, y - 0.06, z, 2.4]); this.lamp(x, y, z, cold ? -w : w);
  }
  /** Icicles along a line, hanging from whatever at(k) gives. */
  fringe(at, n, r, h, seed) { for (let i = 0; i < n; i++) { const p = at((i + 0.2 + 0.6 * rnd(i, seed)) / n), q = rnd(i, seed + 1) ** 2; this.ices.push(icicle(r * (0.6 + 0.7 * q), h * (0.25 + q), i + seed).translate(p.x, p.y, p.z)); } }
  /** Snow that has blown into a corner. */
  drift(x, z, r, h) {
    const g = new THREE.CircleGeometry(1, 40, 0, 6.2832), n = 9, ring = 40, pos = [0, h * 0.9, 0], idx = [], q = rnd(x, z) * 9; for (let j = 1; j <= n; j++) for (let i = 0; i < ring; i++) { const a = i / ring * 6.28318, k = j / n, out = 1.55 * r * (1 + 0.20 * Math.sin(a * 2 + q) + 0.12 * Math.sin(a * 3 + q * 2) + 0.05 * Math.sin(a * 7 + q)); pos.push(Math.cos(a) * out * k, h * 0.9 * (0.5 + 0.5 * Math.cos(k * Math.PI)) * (1 + 0.16 * Math.sin(a * 3 + k * 5 + q)) - 0.03 * k, Math.sin(a) * out * k * 0.85); }
    for (let i = 0; i < ring; i++) { const b = (i + 1) % ring; idx.push(0, 1 + b, 1 + i); for (let j = 0; j < n - 1; j++) { const o = 1 + j * ring, u = o + ring; idx.push(o + i, o + b, u + i, o + b, u + b, u + i); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.translate(x, 0, z); this.snow.push(g);
  }

  vaults(tint = ICE, rib = 0.22) { const { k, P } = this; for (const z of this.bays) vault(k, 0, z, P.half, P.bay / 2, P.spring, P.rise, { n: 16, rib }); for (const z of [P.south, ...this.piers, P.north]) k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z), 0.38), tint, undefined, { box: false }); }
  shafts(r = 0.8) {
    const { k, b, P } = this, h = P.spring; for (const z of this.piers) for (const s of [-1, 1]) {
      k.add(column(r, [[0, 1.5, 1], [0.5, 1.5, 1], [0.65, 1.2, 1], [0.9, 1, 0], [h - 1, 1, 0], [h - 0.3, 1.45, 0.6], [h - 0.25, 1.6, 1], [h + 0.1, 1.6, 1], [h + 0.1, 0, 1]], 8, 32).translate(s * P.half, 0, z), ICE, undefined, { box: false }); for (const y of [0.95, h - 1.05]) b.add(new THREE.TorusGeometry(r * 1.10, 0.07, 6, 28).rotateX(Math.PI / 2).translate(s * P.half, y, z), BRASS); this.solids.push([s * P.half, z, r * 1.5 + 0.5, FAR]);
    }
  }
  /** A wall across the room. dir: 1 at its north end, -1 at the south. lights: openings with frosted glass in them. */
  across(z, dir, { door = true, lights = [], deep = 1, wide = (this.P.half ?? 6) + 1, high = this.P.spring + this.P.rise + 0.3 } = {}) {
    const { k } = this, F = frame(0, z, dir > 0 ? 0 : Math.PI); k.add(slab(-wide, wide, 0, high, lights.map(([u, w]) => opening(u, w, 7)), deep, door ? { u: 0, ...DOOR } : null), NIGHT.map((c) => c * 2.6), F); for (const [u, w] of lights) this.window(F, u, w); if (door) this.portal(F); return F;
  }
  window(F, u, w, d = 0.45) { const top = w.spring + w.rise; this.k.add(sweep(trim(opening(u, w, 8), 0), 0.17), RIME, F, { box: false }); this.b.add(sweep(trim(opening(u, { ...w, a: w.a - 0.12, y: w.y + 0.1 }, 8), 0.06), 0.05), BRASS, F); this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, top - w.y).translate(u, (top + w.y) / 2, 0), F, d }); }
  portal(F) { for (let i = 0; i < 4; i++) { const g = sweep([v3(-DOOR.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, DOOR.a + i * 0.36, DOOR.spring, DOOR.rise + i * 0.42), -i * 0.12), v3(DOOR.a + i * 0.36, 0, -i * 0.12)], i % 2 ? 0.13 : 0.21); i % 2 ? this.b.add(g, BRASS, F) : this.k.add(g, RIME, F, { box: false }); } }
  shell(half = this.P.half, z0 = this.P.south - 2, z1 = this.P.north) { const B = this.solids.boxes; for (const s of [-1, 1]) B.push([...(s > 0 ? [half, FAR] : [-FAR, -half]), 0, FAR, z0, z1]); }
  /** What is solid round the doorway from z0 to z1. */
  gate(z0, z1) { const B = this.solids.boxes, n = 4; for (const s of [-1, 1]) { const add = (a, b, y) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y, FAR, z0, z1]); add(DOOR.a, FAR, 0); for (let i = 0; i < n; i++) add(DOOR.a * i / n, DOOR.a * (i + 1) / n, DOOR.spring + arc(DOOR.a * (i + 1) / n, DOOR.a, DOOR.rise)); } }
  /** The twelve walls of a round room; the first and the seventh have doors in them. wall(i, F, half width) puts up one that has none. */
  ring(high, wall, doors = [0, 6], top = high) {
    const { k, P } = this, half = P.r * Math.tan(TURN / 2); for (let i = 0; i < 12; i++) { const a = i * TURN, F = frame(Math.sin(a) * P.r, P.z + Math.cos(a) * P.r, a); if (doors.includes(i)) { k.add(slab(-half - 0.25, half + 0.25, 0, top, [], 0.9, { u: 0, ...DOOR }), NIGHT.map((c) => c * 2.6), F); this.portal(F); } else wall(i, F, half); }
    this.solids.rooms.push({ z0: P.south, z1: P.north, x: 0, z: P.z, planes: Array.from({ length: 12 }, (_, i) => i).filter((i) => i % 6).map((i) => [Math.sin(i * TURN), Math.cos(i * TURN), P.r - 0.1]) });
  }
  live() {}
}
/** Drifts, softly lit through, with a glint here and there. */
const powder = (shared, light) => new THREE.ShaderMaterial({ uniforms: { lamp: shared.lamp, dim: shared.dim, time: shared.time, flash: shared.flash, dawn: shared.dawn, moonDir: shared.moonDir }, vertexShader: 'varying vec3 wp,n; void main(){ wp=position; n=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 wp,n; uniform float time,flash,dawn; uniform vec3 moonDir; ${NOISE} float flick(float s){ return .9+.1*sin(time*7.+s*9.)*sin(time*3.1+s*5.); } ${light} void main(){ vec3 N=normalize(normalize(n)+.35*vec3(n2(wp.xz*5.)-.5,0.,n2(wp.xz*5.+9.)-.5)+.25*vec3(n2(wp.xz*19.)-.5,0.,n2(wp.xz*19.+9.)-.5)); vec3 l=(gloom(wp,N)*1.5+lamps(wp,N)*.85)*(1.-.86*dim)+moon(wp)*max(0.,dot(N,moonDir))*(1.-dim); float g=step(.985,h2(floor(wp.xz*38.)))*step(.5,fract(h2(floor(wp.xz*38.)+3.)+dot(cameraPosition,vec3(.7,.3,.9)))); gl_FragColor=vec4(vec3(.70,.84,1.02)*l*1.15+g*l*2.,1.); }` });
export const shiny = (list, material) => { const f = new Foundry(() => 0); f.zones.set(0, []); const out = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; return q; }); const pos = [], nor = [], uv = []; for (const g of out) { pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array); uv.push(g.attributes.uv.array); } const join = (l) => { const a = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of l) { a.set(x, o); o += x.length; } return a; }, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(join(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(join(nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(join(uv), 2)); return new THREE.Mesh(g, material); };

// ---------------------------------------------------------------- floors
/** Black ice over old flags, cracked white, with hoarfrost in patches and lines of brass let in below. line: GLSL that may raise `line` to 1 where there is brass. */
const RINK = (line) => (n) => /* glsl */`
  vec2 q=wp.xz; float px=fwidth(q.x)+fwidth(q.y)+.006, line=0.; ${line}
  vec2 w=q*.27+vec2(n2(q*1.1),n2(q*1.1+5.))*.16, e1=shards(w), e2=shards(w*3.1+7.); float thin=px*.27, some=smoothstep(.35,.6,n2(q*.23+2.)), crack=(1.-smoothstep(.003,.007+thin*.8,e1.x))*(.25+.60*some)+.4*(1.-smoothstep(.010,.022+thin*3.,e2.x))*smoothstep(.5,.72,n2(q*.3)), halo=(1.-smoothstep(0.,.13,e1.x))*.20*some;
  float hoar=smoothstep(.50,.80,n2(q*.32+3.)*.6+n2(q*1.3)*.28+n2(q*6.)*.12), fine=n2(q*14.)*.5+n2(q*37.)*.5; vec3 V=normalize(wp-cameraPosition); vec2 below=q+V.xz/max(.25,-V.y)*.35; float bub=smoothstep(.80,.95,n2(below*4.))*.25;
  vec3 deep=mix(vec3(.020,.055,.105),vec3(.05,.15,.24),n2(below*.7))+diffuseColor.rgb*vec3(.16,.22,.30); deep=mix(deep,vec3(.62,.36,.10),line*.85*(1.-hoar)); vec3 base=deep+vec3(.30,.44,.58)*(halo+bub); base=mix(base,vec3(.70,.82,.96),clamp(crack*.8,0.,1.)); base=mix(base,vec3(.55,.68,.84)*(.7+.5*fine),hoar*.85);
  reflectedLight.indirectDiffuse+=base*lit*1.25; ${mirror(n, '(1.-hoar*.9)*(1.-.6*clamp(crack,0.,1.))')}`;
/** Under the floor of the hall of charts lies the sky itself. */
const ABYSS = (n) => /* glsl */`
  vec2 q=wp.xz; vec3 V=normalize(wp-cameraPosition); float px=fwidth(q.x)+fwidth(q.y)+.006, k=1./max(.16,-V.y); vec3 sky=vec3(0.); for(int i=1;i<4;i++){ float d=float(i)*1.7; vec2 u=q+V.xz*k*d; sky+=starsAt(u*(.9+.35*float(i)),.42,time)*(1.25-.25*float(i)); } sky+=cloudsAt((q+V.xz*k*5.)*.16)*1.6; sky*=(1.-dawn*.6);
  float line=0.; line=max(line,1.-smoothstep(.05,.05+px,abs(abs(q.x)-4.2))); vec2 g=vec2(q.x,mod(q.y-${(CHARTS.south).toFixed(1)},12.)-6.); float r=length(g), a=atan(g.x,g.y); if(abs(q.y-${CHARTS.globe.z.toFixed(1)})>8.){ line=max(line,1.-smoothstep(.03,.03+px,abs(r-2.6))); line=max(line,(1.-smoothstep(.02,.02+px,abs(fract(a*3.8197+.5)-.5)*r*.2618))*step(2.6,r)*step(r,3.)); line=max(line,1.-smoothstep(.03,.03+px,abs(r-(1.2+.8*pow(abs(cos(a*4.)),5.))))); }
  float gr=length(q-vec2(0.,${CHARTS.globe.z.toFixed(1)})); line=max(line,1.-smoothstep(.05,.05+px,abs(gr-6.4))); line=max(line,1.-smoothstep(.03,.03+px,abs(gr-6.9)));
  vec2 t=abs(fract(q/2.)-.5); float seam=smoothstep(.488,.496,max(t.x,t.y)), hoar=smoothstep(.62,.86,n2(q*.32+3.)*.6+n2(q*1.3)*.28+n2(q*6.)*.12); vec3 base=mix(vec3(.02,.03,.06),vec3(.62,.38,.12),max(line,seam*.5)); base=mix(base,vec3(.50,.62,.78)*(.6+.5*n2(q*15.)),hoar*.8);
  reflectedLight.indirectDiffuse+=base*lit*1.3; reflectedLight.directDiffuse+=sky*(1.-hoar*.9)*(1.-max(line,seam))*(1.-dim); ${mirror(n, '(1.-hoar*.9)*.8')}`;

// ---------------------------------------------------------------- the rooms
/** Tall frosted windows with a telescope at each, icicles overhead, and one great tube that has come down across the way. */
export class Scopes extends Room {
  constructor(kit, solids, spawns) {
    super(kit, solids, SCOPES, ORRERY.south, 'scopes'); const { k, b, P } = this, WIN = { a: 2.3, y: 2.0, spring: 9.6, rise: 4.2 }; this.vaults(); this.shafts();
    this.bays.forEach((z, i) => { for (const s of [-1, 1]) {
      const F = frame(s * P.half, z, s * Math.PI / 2), top = P.spring + P.rise + 0.2; k.add(slab(-6, 6, 0, top, [opening(0, WIN, 8)], 0.9), ICE, F); this.window(F, 0, WIN); k.add(new THREE.BoxGeometry(5.6, 0.3, 0.9).translate(0, WIN.y - 0.1, -0.1), RIME, F); this.fringe((q) => v3(lerp(-2.2, 2.2, q), 1.86, -0.3).applyMatrix4(F), 9, 0.05, 0.5, i * 7 + s); this.fringe((q) => { const a = lerp(-0.9, 0.9, q) * WIN.a; return v3(a, WIN.spring + arc(a, WIN.a, WIN.rise) - 0.15, -0.1).applyMatrix4(F); }, 9, 0.08, 1.2, i * 9 + s + 50);
      if (s > 0) for (const o of [-1.3, 0, 1.3]) this.beams.push({ a: v3(P.half - 0.4, 11.4, z + o - 0.6), b: v3(P.half - 0.4, 4, z + o + 0.6), dir: MOON, len: 15, c: [0.16, 0.27, 0.46] });
      const x = s * (i % 2 ? 7.6 : 7.9), size = [1, 0.8, 1.15][(i + (s > 0)) % 3]; this.scope(x, z + 0.6 * s, s * (Math.PI / 2 + 0.35 * (rnd(i, s + 4) - 0.5)), size, 0.34 + 0.3 * rnd(i, s + 8));
      k.add(new THREE.CylinderGeometry(1.9 * size, 2.05 * size, 0.26, 12).translate(x, 0.13, z + 0.6 * s), RIME); b.add(new THREE.TorusGeometry(1.92 * size, 0.05, 6, 36).rotateX(Math.PI / 2).translate(x, 0.26, z + 0.6 * s), BRASS); this.drift(s * 11.2, z + 4.4, 1.6, 0.8); this.drift(s * 11.4, z - 4.2, 1.2, 0.5);
    } });
    this.across(P.south, -1, { door: false, lights: [-6.4, 0, 6.4].map((u) => [u, { a: u ? 1.6 : 2.2, y: u ? 4 : 3, spring: u ? 9 : 12, rise: 3.4 }]) }); this.across(P.north, 1, { deep: ORRERY.south - 1 - P.north, lights: [[0, { a: 2, y: 11.8, spring: 14.4, rise: 3 }]] });
    // the one that fell, off a mount that has rusted through
    const F = new THREE.Matrix4().makeRotationY(-1.05).setPosition(1.2, 0, 44.6); this.lenses.push(...telescope(b, F, { long: 13, r: 0.98, high: 1.12, pitch: -0.03, stand: false })); const c = Math.sin(-1.05), d = Math.cos(-1.05); for (let i = -4; i <= 4; i++) { const x = 1.2 + c * i * 1.4, z = 44.6 + d * i * 1.4; solids.push([x, z, (i > 1 ? 1.1 : i > -2 ? 0.85 : 0.6) + 0.5, i > 1 ? 2.3 : 1.9]); }
    for (const [x, z] of [[2.6, 47.2], [-3.4, 42.2], [6.2, 45.6]]) this.drift(x, z, 1.3, 0.35);
    for (const z of [...this.piers, P.north - 1.4]) for (const s of [-1, 1]) { this.lantern(s * 10.2, 3.6, z, 4.4, false); b.add(sweep([v3(s * 11.2, 4.7, z), v3(s * 10.6, 4.9, z), v3(s * 10.2, 4.6, z), v3(s * 10.2, 4.1, z)], 0.045, v3(0, 0, 1), 6), BRONZE); } for (const z of [12, 36, 60]) this.lamp(0, 13, z, -4);
    // icicles that let go when someone walks beneath
    const hang = [[-2.5, 15], [3, 21], [0, 28], [-4.2, 33], [3.4, 37], [-1, 52], [4.2, 56], [-3.8, 61], [1.2, 65]]; this.spears = hang.map(([x, z], i) => { const h = 2.3 + 0.8 * rnd(i, 3), y = ceiling(x, z) - 0.1, m = new THREE.Group(); m.add(new THREE.Mesh(icicle(0.30, h, i), ice()), new THREE.Mesh(icicle(0.17, h * 0.6, i + 3).translate(0.32, 0, 0.1), ice()), new THREE.Mesh(icicle(0.14, h * 0.45, i + 5).translate(-0.22, 0, 0.24), ice())); m.position.set(x, y, z); this.moving.push(m); return { m, x, y, z, h, state: 'hang', t: 0, v: 0 }; });
    this.shell(); this.gate(P.north, this.next); solids.boxes.push([-FAR, FAR, 0, FAR, P.south - 4, P.south + 0.5]);
    this.finish({ light: { low: '.085,.110,.165', high: '.080,.125,.200', moon: glazing(P, WIN) }, ground: RINK('line=max(1.-smoothstep(.05,.05+px,abs(q.x)),1.-smoothstep(.03,.03+px,abs(abs(q.x)-.35))); line=max(line,(1.-smoothstep(.025,.025+px,abs(fract(q.y*2.)-.5)*.5))*step(abs(q.x),.35)); line=max(line,(1.-smoothstep(.04,.04+px,abs(fract(q.y/6.+.5)-.5)*6.))*step(abs(q.x),4.));'), floor: [14, P.south - 1, ORRERY.south - 1], snow: [700, 11] });
  }
  scope(x, z, yaw, size, pitch) { const F = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0.24, z); this.lenses.push(...telescope(this.b, F, { long: 5.2 * size, r: 0.44 * size, high: 2.3 * size, pitch })); this.solids.push([x, z, 0.95 * size + 0.5, 3.2 * size]); }
  live(dt, hero, fx, play) {
    const h = hero.position; for (const s of this.spears) {
      s.t += dt; const m = s.m, d = Math.hypot(h.x - s.x, h.z - s.z);
      if (s.state === 'hang') { m.position.set(s.x, s.y, s.z); if (d < 2.6 && h.y < s.y - s.h - 1 && !hero.down) { s.state = 'crack'; s.t = 0; play('glassStir', m.position, { gain: 0.9, rate: 2.2, wet: 0.7 }); } }
      else if (s.state === 'crack') { m.position.x = s.x + 0.035 * Math.sin(s.t * 80); if (Math.random() < 0.5) fx.sparks.add(s.x + (Math.random() - 0.5) * 0.5, s.y - 0.4, s.z + (Math.random() - 0.5) * 0.5, 0, -1, 0, 0.9, 0.05, [0.7, 1.0, 1.5], [0.1, 0.2, 0.4], { rise: -6 }); if (s.t > 0.75) { s.state = 'fall'; s.v = 0; } }
      else if (s.state === 'fall') {
        s.v += 22 * dt; m.position.y -= s.v * dt; const tip = m.position.y - s.h; if (!s.hit && d < 0.95 && tip < h.y + 1.7 && m.position.y > h.y) s.hit = hero.hurt(10, { x: s.x, z: s.z });
        if (tip <= 0.2) { s.state = 'gone'; s.t = 0; s.hit = false; m.visible = false; play('glassBreak', m.position, { gain: 0.55, rate: 1.6, wet: 0.6 }); fx.kick = Math.max(fx.kick, 0.3); for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, v = 1.5 + Math.random() * 4; fx.sparks.add(s.x, 0.4 + Math.random() * 1.5, s.z, Math.cos(a) * v, Math.random() * 3, Math.sin(a) * v, 0.5 + Math.random() * 0.6, 0.07, [0.75, 1.05, 1.6], [0.08, 0.18, 0.4], { rise: -9 }); } }
      } else if (s.t > 14) { s.state = 'hang'; m.visible = true; m.scale.setScalar(0.01); } else if (s.t > 13) m.visible = false;
      if (s.state === 'hang' && m.scale.x < 1) m.scale.setScalar(Math.min(1, m.scale.x + dt * 0.4));
    }
  }
}
/** Tall windows down the right-hand wall, one to a bay, that the moon shines through. */
const glazing = (P, W) => /* glsl */`vec3 moon(vec3 p){ if(p.x>${(P.half - 0.1).toFixed(2)}) return vec3(0.); vec3 q=p+moonDir*((${P.half.toFixed(2)}-p.x)/moonDir.x); vec2 g=vec2(mod(q.z-(${P.south.toFixed(2)}),${P.bay.toFixed(2)})-${(P.bay / 2).toFixed(2)},q.y-${W.y.toFixed(2)}); float top=${(W.spring - W.y).toFixed(2)}+${W.rise.toFixed(2)}*(1.-abs(g.x)/${W.a.toFixed(2)}), in_=smoothstep(${W.a.toFixed(2)},${(W.a - 0.35).toFixed(2)},abs(g.x))*smoothstep(0.,.35,g.y)*smoothstep(top,top-.6,g.y)*step(q.z,${P.north.toFixed(2)})*step(${P.south.toFixed(2)},q.z); vec2 l=abs(fract(vec2(g.x*1.05,g.y*.72))-.5); return vec3(.42,.68,1.15)*in_*(1.-.6*smoothstep(.40,.47,max(l.x,l.y)))*(1.35+.5*n2(q.zy*1.5)); }`;

/** The turning model of the planets. The sun in its middle burns still, and the low planets sweep the floor. */
export class Orrery extends Room {
  constructor(kit, solids) {
    super(kit, solids, ORRERY, CHARTS.south, 'orrery'); const { k, b, P } = this, Z = P.z, WIN = { a: 1.5, y: 3.4, spring: 7.4, rise: 2.4 };
    this.ring(P.spring + 0.4, (i, F, half) => {
      k.add(slab(-half - 0.25, half + 0.25, 0, P.spring + 0.4, [opening(0, WIN, 7)], 0.9), ICE, F); this.window(F, 0, WIN); this.fringe((q) => v3(lerp(-half + 1, half - 1, q), P.spring - 0.3, -0.35).applyMatrix4(F), 12, 0.09, 1.3, i * 5 + 100); this.drift(...((v) => [v.x, v.z])(v3(half - 1, 0, -0.8).applyMatrix4(F)), 1.7, 0.7);
      if (i % 3) this.astrolabe(F, 0, 1.9);
    }); this._roof();
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) * TURN, r = corner(P) - 0.3, x = Math.sin(a) * r, z = Z + Math.cos(a) * r; k.add(column(0.7, [[0, 1.4, 1], [0.4, 1.4, 1], [0.55, 1, 0], [P.spring - 0.7, 1, 0], [P.spring - 0.1, 1.5, 0.6], [P.spring + 0.1, 1.6, 1], [P.spring + 0.1, 0, 1]], 6, 24).translate(x, 0, z), ICE, undefined, { box: false }); for (const y of [0.7, P.spring - 0.9]) b.add(new THREE.TorusGeometry(0.76, 0.06, 6, 24).rotateX(Math.PI / 2).translate(x, y, z), BRASS); if (i % 2) this.lantern(Math.sin(a) * (r - 1.5), 3.4, Z + Math.cos(a) * (r - 1.5), 3.8, i % 4 === 1); }
    for (const [i, y] of [P.spring + 0.2, 10.2].entries()) b.add(new THREE.TorusGeometry(P.r - 0.25, i ? 0.07 : 0.13, 6, 12).rotateZ(TURN / 2).rotateX(Math.PI / 2).translate(0, y, Z), BRASS);
    // the works: a great toothed wheel to stand on, the column, and the sun
    const w = gear(5.2, 0.5, 44, 8), wheel = cast([[w.rim, BRONZE], ...w.hoops.map((g) => [g, BRASS]), ...w.spokes.map((g) => [g, COPPER]), ...[3.2, 4.6].map((r) => [new THREE.TorusGeometry(r, 0.04, 6, 64).rotateX(Math.PI / 2).translate(0, 0.28, 0), BRASS])]); wheel.position.set(0, 0.85, Z); this.moving.push(wheel); this.wheel = wheel; solids.wheel(0, Z, 5.0, 0.4, 1.12, 0.16);
    const low = gear(3.4, 0.4, 28, 6), under = cast([[low.rim, COPPER], ...low.hoops.map((g) => [g, BRASS])]); under.position.set(0, 0.3, Z); this.moving.push(under); this.under = under;
    b.add(new THREE.LatheGeometry([[1.9, 0], [1.9, 0.3], [1.4, 0.4], [1.0, 1.2], [1.25, 1.5], [1.25, 1.8], [0.62, 2.2], [0.46, 3.4], [0.52, 6.6], [0.85, 7.0], [0.85, 7.3], [0.40, 7.6], [0.34, 8.6], [0.9, 9.0], [0.9, 9.2], [0, 9.2]].map((p) => new THREE.Vector2(...p)), 32).translate(0, 0, Z), BRONZE); for (const [r, y] of [[1.28, 1.65], [0.6, 3.4], [0.6, 5.0], [0.88, 7.15]]) b.add(new THREE.TorusGeometry(r, 0.07, 8, 32).rotateX(Math.PI / 2).translate(0, y, Z), BRASS); solids.push([0, Z, 1.8, 10]);
    this.level = { value: 1 }; const sun = shine([new THREE.SphereGeometry(1.35, 32, 20)], [2.6, 1.35, 0.42], this.shared, this.level); sun.position.set(0, 10.4, Z); const cage = cast([...[0, 1, 2, 3].map((i) => [new THREE.TorusGeometry(1.62, 0.05, 6, 48).rotateY(i * Math.PI / 4), BRASS]), [new THREE.TorusGeometry(1.64, 0.07, 6, 48).rotateX(Math.PI / 2), BRASS], ...Array.from({ length: 16 }, (_, i) => [new THREE.ConeGeometry(0.14, i % 2 ? 0.7 : 1.2, 5).translate(0, 1.9 + (i % 2 ? 0 : 0.25), 0).rotateX(Math.PI / 2).rotateY(i * Math.PI / 8), i % 2 ? COPPER : BRASS])]); cage.position.copy(sun.position); this.cage = cage; this.moving.push(sun, cage); this.lamp(0, 10.4, Z, 15); this.lamp(0, 3.2, Z + 0.1, 3);
    // each planet hangs from its own arm: how far out, how high, how big, seconds for a round, and where it starts
    this.planets = [[4.1, 6.3, 0.55, 11, 0, 'grey'], [7.4, 3.5, 0.95, -17, 2.2, 'gold'], [10.6, 1.45, 1.15, 22, 4.0, 'earth'], [13.6, 5.2, 0.9, -27, 1.0, 'red'], [16.2, 1.9, 1.55, 36, 5.2, 'giant'], [19.0, 6.6, 1.2, -44, 3.1, 'ringed']].map(([r, y, size, beat, turn, kind], i) => {
      const g = new THREE.Group(), high = 7.15 + i * 0.22, arm = cast([[new THREE.CylinderGeometry(0.09, 0.13, r, 8).rotateZ(Math.PI / 2).translate(r / 2, high, 0), BRASS], [new THREE.TorusGeometry(0.7 + i * 0.02, 0.09, 8, 28).rotateX(Math.PI / 2).translate(0, high, 0), COPPER], [new THREE.CylinderGeometry(0.05, 0.05, Math.max(0.1, high - y - size), 8).translate(r, (high + y + size) / 2, 0), BRASS], [new THREE.SphereGeometry(0.2, 12, 9).translate(r, high, 0), COPPER], [new THREE.SphereGeometry(0.26, 12, 9).translate(-1.5, high, 0), BRONZE], [new THREE.CylinderGeometry(0.07, 0.07, 1.5, 7).rotateZ(Math.PI / 2).translate(-0.75, high, 0), BRASS], [new THREE.CylinderGeometry(0.16, 0.05, 0.3, 10).translate(r, y + size + 0.12, 0), COPPER], [new THREE.TorusGeometry(size * 1.03, 0.035, 6, 40).rotateX(Math.PI / 2 - 0.3).translate(r, y, 0), BRASS]]); if (kind === 'ringed') arm.add(cast([[new THREE.RingGeometry(size * 1.4, size * 2.1, 48).rotateX(-Math.PI / 2 + 0.35).translate(r, y, 0), BRASS], [new THREE.TorusGeometry(size * 2.1, 0.05, 6, 48).rotateX(-Math.PI / 2 + 0.35).translate(r, y, 0), COPPER]]));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(size, 40, 26), planet(kind, this.shared, v3(0, 10.4, Z))); ball.position.set(r, y, 0); g.add(arm, ball); g.position.set(0, 0, Z); this.moving.push(g); return { g, ball, r, y, size, beat, turn, at: v3(0, 0, 0) };
    });
    this.gate(P.north, this.next); this.finish({ light: { low: '.075,.085,.125', high: '.065,.095,.160', moon: 'vec3 moon(vec3 p){ return vec3(0.); }' }, ground: RINK(`vec2 g=q-vec2(0.,${Z.toFixed(1)}); float r=length(g), a=atan(g.x,g.y); for(int i=0;i<7;i++){ float R=i==0?7.4:i==1?10.6:i==2?13.6:i==3?16.2:i==4?19.:i==5?20.2:19.4; line=max(line,1.-smoothstep(.035,.035+px,abs(r-R))); } line=max(line,(1.-smoothstep(.03,.03+px,abs(fract(a*1.90986+.5)-.5)*r*.5236))*step(19.4,r)*step(r,20.2)); line=max(line,(1.-smoothstep(.02,.02+px,abs(fract(a*11.459+.5)-.5)*r*.08727))*step(19.8,r)*step(r,20.2)); line=max(line,(1.-smoothstep(.05,.05+px,abs(r-(6.4+.7*pow(abs(cos(a*6.)),8.)))))); line*=step(r,20.4);`), floor: [24, P.south - 1, CHARTS.south - 1], snow: [500, 10] });
  }
  astrolabe(F, u, y) { const { b } = this, M = F.clone().multiply(new THREE.Matrix4().makeTranslation(u, y - 0.5, -0.18)); b.add(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 36).rotateX(Math.PI / 2), BRONZE, M); for (const [r, t] of [[0.95, 0.07], [0.72, 0.03], [0.40, 0.03]]) b.add(new THREE.TorusGeometry(r, t, 6, 36).translate(0, 0, -0.06), BRASS, M); b.add(new THREE.TorusGeometry(0.42, 0.035, 6, 30).translate(0.14, 0.18, -0.09), COPPER, M); b.add(new THREE.BoxGeometry(1.7, 0.07, 0.03).rotateZ(0.6).translate(0, 0, -0.12), BRASS, M); for (let i = 0; i < 24; i++) b.add(new THREE.BoxGeometry(0.02, i % 6 ? 0.09 : 0.18, 0.03).translate(0, 0.83, -0.06).rotateZ(i * 0.2618), BRASS, M); }
  _roof() {
    const { k, b, P } = this, R = corner(P), half = Math.tan(TURN / 2) * R; for (let i = 0; i < 12; i++) {
      const th = i * TURN, c = Math.cos(th), s = Math.sin(th), g = web((u, v) => { const d = Math.sin((1 - v) * Math.PI / 2) * R, S = (1 - u * 2) * half * d / R; return v3(s * d + c * S, inner(Math.hypot(Math.min(d, R), S)), P.z + c * d - s * S); }, 6, 14); k.add(g, [0.16, 0.22, 0.38], undefined, { box: false });
      const a = th + TURN / 2; b.add(sweep(Array.from({ length: 15 }, (_, j) => { const r = R * Math.cos(j / 14 * Math.PI / 2); return v3(Math.sin(a) * r, inner(r) - 0.08, P.z + Math.cos(a) * r); }), 0.16, v3(Math.cos(a), 0, -Math.sin(a)), 7), BRASS);
    }
    for (const q of [8, 15]) b.add(new THREE.TorusGeometry(q, 0.11, 6, 48).rotateX(Math.PI / 2).translate(0, inner(q) - 0.08, P.z), COPPER); b.add(new THREE.SphereGeometry(0.9, 20, 12).scale(1, 0.5, 1).translate(0, P.spring + P.rise, P.z), BRASS);
    // the signs, drawn in light between the ribs
    const parts = []; for (let i = 0; i < 12; i++) { const a = i * TURN; drawn(FIGURES[i % FIGURES.length], (u, v) => { const r = 17.5 - (v + 1) * 1.0, q = a + (u - 1.2) / r; return v3(Math.sin(q) * r, inner(r) - 0.22, P.z + Math.cos(q) * r); }, 1.35, parts, 0.022); } this.extra.push(shine(parts, [0.75, 1.15, 2.0], this.shared));
  }
  live(dt, hero, fx, play) {
    const t = this.time, h = hero.position; this.wheel.rotation.y += 0.16 * dt; this.under.rotation.y -= 0.24 * dt; this.cage.rotation.y -= 0.3 * dt;
    for (const p of this.planets) {
      const a = p.turn + t / p.beat * 6.28319; p.g.rotation.y = a; p.ball.rotation.y = t * 0.4; p.at.set(Math.cos(a) * p.r, p.y, this.P.z - Math.sin(a) * p.r);
      if (Math.hypot(h.x - p.at.x, h.z - p.at.z) < p.size + 0.45 && Math.abs(h.y + 0.95 - p.y) < p.size + 0.85 && hero.hurt(12, p.at)) { hero.knock.multiplyScalar(1.6); hero.plummet(); fx.kick = Math.max(fx.kick, 0.9); play('clank', p.at, { gain: 1.6, rate: 0.7, wet: 0.8 }); }
    }
    if ((this.tock = (this.tock ?? 0) + dt) > 1) { this.tock -= 1; play('tick', v3(0, 1, this.P.z), { gain: 0.8, rate: 0.8, wet: 0.7 }); }
  }
}
/** Enamelled planets, lit by the lamp in the middle. */
const planet = (kind, shared, sun) => {
  const C = { grey: ['.30,.29,.30', '.13,.12,.13', 3], gold: ['.85,.62,.28', '.55,.30,.10', 2], earth: ['.04,.16,.42', '.10,.32,.14', 2], red: ['.62,.20,.08', '.28,.07,.04', 3], giant: ['.78,.56,.36', '.42,.20,.10', 0], ringed: ['.76,.64,.40', '.48,.36,.20', 0] }[kind];
  return new THREE.ShaderMaterial({ uniforms: { time: shared.time, sun: { value: sun }, dim: shared.dim }, vertexShader: 'varying vec3 o,n,w; void main(){ o=normalize(position); n=normalize(mat3(modelMatrix)*normal); w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
    fragmentShader: `varying vec3 o,n,w; uniform float time; uniform vec3 sun; ${NOISE} void main(){ vec3 N=normalize(n), V=normalize(cameraPosition-w), L=normalize(sun-w); vec2 u=vec2(atan(o.x,o.z)*2.,o.y*3.); float f=n2(u*1.6+n2(u*3.)*1.2)*.6+n2(u*5.)*.4; ${C[2] ? `float m=smoothstep(.42,.58,f);` : `float m=.5+.5*sin(o.y*17.+n2(vec2(u.x*1.4+time*.05,o.y*9.))*2.6);`} vec3 c=mix(vec3(${C[0]}),vec3(${C[1]}),m);
      ${kind === 'earth' ? 'float cl=smoothstep(.55,.75,n2(u*2.2+vec2(time*.05,0.))*.6+n2(u*6.)*.4); c=mix(c,vec3(.75,.85,.95),max(cl*.8,smoothstep(.80,.92,abs(o.y)+f*.08)));' : ''} vec2 g=abs(fract(vec2(atan(o.x,o.z)*3.8197,asin(clamp(o.y,-1.,1.))*3.8197))-.5); c=mix(c,vec3(.80,.52,.18),smoothstep(.482,.492,max(g.x*step(abs(o.y),.94),g.y))*.7);
      float d=max(0.,dot(N,L)), r=pow(1.-max(0.,dot(N,V)),3.), s=pow(max(0.,dot(reflect(-L,N),V)),40.); gl_FragColor=vec4(c*(vec3(.10,.14,.22)+vec3(1.9,1.25,.70)*d)+vec3(.12,.26,.50)*r+vec3(1.4,.95,.5)*s*.8,1.); }` });
};

/** A black glass floor with the sky beneath it, charts as tall as sails, and the great globe in its rings. Stars fall here. */
export class Charts extends Room {
  constructor(kit, solids) {
    super(kit, solids, CHARTS, DOME.south, 'charts'); const { k, b, P } = this, G = P.globe; this.vaults(NIGHT.map((c) => c * 2), 0.2); this.shafts(0.9); const maps = [0, 1, 2].map((i) => chartTexture(i * 3)), sheets = [[], [], []];
    this.bays.forEach((z, i) => { for (const s of [-1, 1]) {
      const F = frame(s * P.half, z, s * Math.PI / 2), id = (i + (s > 0 ? 1 : 0)) % 3; k.add(slab(-6, 6, 0, P.spring + P.rise + 0.2, [], 0.6), NIGHT.map((c) => c * 2.6), F); sheets[id].push(new THREE.PlaneGeometry(7.4, 7.4).rotateY(Math.PI).translate(0, 5.7, -0.22).applyMatrix4(F));
      for (const y of [1.9, 9.5]) b.add(new THREE.CylinderGeometry(0.11, 0.11, 8.2, 10).rotateZ(Math.PI / 2).translate(0, y, -0.25), BRASS, F); for (const u of [-4.1, 4.1]) for (const y of [1.9, 9.5]) b.add(new THREE.SphereGeometry(0.2, 10, 8).translate(u, y, -0.25), COPPER, F);
      // cabinets of drawers, and a globe on some of them
      if (Math.abs(z - G.z) > 7) { k.add(new THREE.BoxGeometry(6.6, 1.25, 1.1).translate(0, 0.62, -0.75), [0.22, 0.13, 0.09], F, PLAIN); b.add(new THREE.BoxGeometry(6.8, 0.07, 1.25).translate(0, 1.27, -0.75), BRONZE, F); for (let j = 0; j < 27; j++) b.add(new THREE.SphereGeometry(0.045, 6, 5).translate(-2.9 + (j % 9) * 0.725, 0.28 + Math.floor(j / 9) * 0.36, -1.33), BRASS, F); solids.boxes.push(s > 0 ? [P.half - 1.35, FAR, 0, 1.3, z - 3.4, z + 3.4] : [-FAR, -P.half + 1.35, 0, 1.3, z - 3.4, z + 3.4]); this.trinket(F, -2 + 4 * rnd(i, s + 3), i + s); }
      this.fringe((q) => v3(lerp(-3.8, 3.8, q), 9.35, -0.35).applyMatrix4(F), 8, 0.05, 0.6, i * 11 + s + 200);
    } });
    maps.forEach((map, i) => { if (!sheets[i].length) return; const m = shiny(sheets[i], new THREE.ShaderMaterial({ uniforms: { map: { value: map }, time: this.shared.time, dim: this.dim }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D map; uniform float time; ${NOISE} void main(){ vec3 c=texture2D(map,u).rgb; float l=max(c.b,c.r), hot=smoothstep(.35,.9,l); float fold=.88+.12*sin(u.x*25.+n2(u*4.)*3.), hoar=smoothstep(.30,.0,min(min(u.x,1.-u.x),min(u.y,1.-u.y))-.12*n2(w.zy*2.)*1.)*.25; c=c*fold*(.42+.9*hot*(.85+.15*sin(time*1.3+w.z+u.y*6.)))*1.25; c=mix(c,vec3(.20,.29,.42),hoar*(.6*n2(w.zy*3.)+.4*n2(w.zy*8.))); gl_FragColor=vec4(c,1.); }` })); this.extra.push(m); });
    this.across(P.south, -1, {}); this.across(P.north, 1, { deep: DOME.south - 1 - P.north, lights: [[0, { a: 2.2, y: 12.4, spring: 16, rise: 3.4 }]] });
    // the globe: a painted sky seen from outside, in rings that turn
    b.add(new THREE.LatheGeometry([[3.1, 0], [3.1, 0.25], [2.7, 0.35], [2.2, 0.9], [0.9, 1.25], [0.6, 1.7], [1.0, 2.05], [0, 2.1]].map((p) => new THREE.Vector2(...p)), 36).translate(0, 0, G.z), BRONZE); b.add(new THREE.TorusGeometry(2.72, 0.09, 8, 44).rotateX(Math.PI / 2).translate(0, 0.37, G.z), BRASS); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785, at = (r, y) => v3(Math.cos(a) * r, y, G.z + Math.sin(a) * r); b.add(sweep([at(2.0, 0.7), at(3.6, 1.7), at(4.3, 3.6), at(4.25, G.y)], 0.15, v3(-Math.sin(a), 0, Math.cos(a)), 8), BRASS); } b.add(new THREE.TorusGeometry(4.25, 0.17, 4, 64).rotateX(Math.PI / 2).translate(0, G.y, G.z), BRASS); b.add(new THREE.TorusGeometry(4.45, 0.06, 6, 64).rotateX(Math.PI / 2).translate(0, G.y + 0.14, G.z), COPPER);
    solids.push([0, G.z, 3.4 + 0.5, 10]); const ball = new THREE.Mesh(new THREE.SphereGeometry(G.r, 56, 36), new THREE.ShaderMaterial({ uniforms: { map: { value: chartTexture(2, 2048, 1024) }, time: this.shared.time, dim: this.dim }, vertexShader: 'varying vec2 u; varying vec3 n,v,o; void main(){ o=normalize(position); u=uv; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec2 u; varying vec3 n,v,o; uniform float time; ${NOISE} ${HEAVENS} void main(){ vec2 p=vec2(atan(o.x,o.z)*4.,asin(clamp(o.y,-.999,.999))*4.); vec3 c=cloudsAt(p*.5)*3.+starsAt(p*2.2,.5,time)*1.5+starsAt(p*.9+4.,.3,time)*2.; vec2 g=abs(fract(p*.4775)-.5); c+=vec3(.95,.60,.20)*smoothstep(.484,.494,max(g.x*step(abs(o.y),.95),g.y))*.6; float f=max(0.,dot(normalize(n),normalize(v))); c+=vec3(.16,.42,.95)*pow(1.-f,2.6)*1.3+vec3(1.)*pow(max(0.,dot(reflect(-normalize(v),normalize(n)),normalize(vec3(.3,.8,.5)))),60.)*.7; gl_FragColor=vec4(c,1.); }` })); ball.position.set(0, G.y, G.z); ball.rotation.z = 0.41; this.ball = ball; this.moving.push(ball);
    const figs = []; for (let i = 0; i < 7; i++) drawn(FIGURES[i], (u, v) => { const a = i * 0.9 + u * 0.20, q = (i % 2 ? -0.45 : 0.25) + v * 0.20; return v3(Math.sin(a) * Math.cos(q), Math.sin(q), Math.cos(a) * Math.cos(q)).multiplyScalar(G.r + 0.03); }, 1.1, figs, 0.018); ball.add(shine(figs, [0.9, 1.35, 2.2], this.shared));
    this.rings = [[3.75, 0.10, 0.5, 0.21, BRASS], [3.98, 0.08, -0.7, -0.16, COPPER]].map(([r, t, tilt, rate, c]) => { const m = cast([[new THREE.TorusGeometry(r, t, 6, 72), c], ...Array.from({ length: 24 }, (_, i) => [new THREE.BoxGeometry(0.05, i % 6 ? 0.16 : 0.32, t * 2.6).translate(0, r, 0).rotateZ(i * 0.2618), BRASS]), ...[-1, 1].map((s) => [new THREE.SphereGeometry(0.22, 10, 8).translate(0, s * r, 0), BRASS])]); m.position.copy(ball.position); m.rotation.order = 'YXZ'; m.rotation.x = tilt; this.moving.push(m); return { m, rate }; });
    this.lamp(0, G.y, G.z, -9); for (const z of [...this.piers, P.south + 2, P.north - 2]) for (const s of [-1, 1]) if (Math.abs(z - G.z) > 5) { this.lantern(s * 11.9, 3.8, z, 2.8, true); b.add(sweep([v3(s * 13, 4.9, z), v3(s * 12.4, 5.1, z), v3(s * 11.9, 4.8, z), v3(s * 11.9, 4.3, z)], 0.045, v3(0, 0, 1), 6), BRONZE); } for (const z of [135, 183]) this.lamp(0, 6, z, 4);
    for (const [x, z] of [[-6.5, 139], [6.8, 146], [-7, 174], [6.4, 181]]) this.table(x, z, rnd(z, 1) * 6);
    for (const [i, z] of this.bays.entries()) { const parts = []; for (const s of [-1, 1]) drawn(FIGURES[(i * 2 + (s > 0)) % 7], (u, v) => { const x = s * (4 + (v + 1) * 1.7), Z = z + (u - 1.4) * 1.5; return v3(x, ceiling(x, Z) - 0.25, Z); }, 1, parts, 0.03); this.extra.push(shine(parts, [0.7, 1.1, 2.0], this.shared)); }
    if (this.cold) this.extra.push(shine(this.cold, [1.1, 1.8, 3.0], this.shared));
    // stars that come down
    const ringed = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.meteors = Array.from({ length: 3 }, () => { const mark = new THREE.Mesh(ringed, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; void main(){ float l=length(q); if(l>1.) discard; float a=atan(q.x,q.y); float star=smoothstep(.05,.0,abs(l-(.25+.5*pow(abs(cos(a*2.5)),6.)))); float e=smoothstep(.90,.95,l)*smoothstep(1.,.97,l)+star*.7+.5*smoothstep(.05,.0,abs(l-(1.-k)))+.12; gl_FragColor=vec4(vec3(.45,.95,2.)*e*(.35+.65*k),1.); }' })); mark.visible = false; mark.renderOrder = 3; mark.frustumCulled = false; mark.position.y = 0.05; this.moving.push(mark); return { mark, t: -1, x: 0, z: 0 }; }); this.due = 3;
    this.shell(); this.gate(P.north, this.next); this.finish({ light: { low: '.055,.070,.125', high: '.050,.075,.150' }, ground: ABYSS, floor: [16, P.south - 1, DOME.south - 1], snow: [350, 10] });
  }
  /** A slanting table with a chart on it. */
  table(x, z, yaw) { const { b } = this, F = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z); b.add(new THREE.CylinderGeometry(0.12, 0.45, 1.0, 10).translate(0, 0.5, 0), BRONZE, F); b.add(new THREE.CylinderGeometry(1.35, 1.35, 0.1, 40).rotateX(0.22).translate(0, 1.1, 0), BRASS, F); this.extra.push(new THREE.Mesh(new THREE.CircleGeometry(1.24, 40).rotateX(-Math.PI / 2 + 0.22).translate(0, 1.165, 0).applyMatrix4(F), new THREE.MeshBasicMaterial({ map: this.spare ??= chartTexture(5), color: new THREE.Color(0.8, 0.8, 0.85) }))); b.add(new THREE.TorusGeometry(1.35, 0.06, 6, 44).rotateX(Math.PI / 2 + 0.22).translate(0, 1.15, 0), COPPER, F); this.solids.push([x, z, 1.35 + 0.5, 1.35]); }
  trinket(F, u, i) { const { b } = this, M = F.clone().multiply(new THREE.Matrix4().makeTranslation(u, 1.3, -0.8)); if (i % 3 === 0) { b.add(new THREE.LatheGeometry([[0.24, 0], [0.24, 0.05], [0.06, 0.12], [0.05, 0.3], [0, 0.3]].map((p) => new THREE.Vector2(...p)), 16), BRONZE, M); b.add(new THREE.SphereGeometry(0.3, 20, 14).translate(0, 0.62, 0), ENAMEL, M); for (const a of [0, 1]) b.add(new THREE.TorusGeometry(0.37, 0.025, 6, 30).rotateY(a * 1.57).translate(0, 0.62, 0), BRASS, M); } else this.lenses.push(...telescope(b, M.clone().multiply(new THREE.Matrix4().makeRotationY(1.2 + i)), { long: 1.3, r: 0.11, high: 0.6, pitch: 0.35 })); }
  live(dt, hero, fx, play) {
    this.ball.rotation.y += 0.08 * dt; for (const r of this.rings) r.m.rotation.y += r.rate * dt; const h = hero.position, still = this.exit?.want > 0 || hero.down;
    if ((this.due -= dt) < 0 && !still) { this.due = 2.2 + Math.random() * 1.8; const m = this.meteors.find((q) => q.t < 0); if (m) { const a = Math.random() * 6.283, r = Math.random() * 3.2; m.x = clamp(h.x + Math.sin(a) * r, -12, 12); m.z = clamp(h.z + Math.cos(a) * r, this.P.south + 2, this.P.north - 2); m.t = 0; m.mark.position.set(m.x, 0.05, m.z); m.mark.scale.setScalar(2.1); m.mark.visible = true; play('primed', m.mark.position, { gain: 0.5, rate: 2.2, wet: 0.8 }); } }
    for (const m of this.meteors) {
      if (m.t < 0) continue; const was = m.t; m.t += dt; m.mark.material.uniforms.k.value = Math.min(1, m.t / 1.25); const q = (m.t - 0.8) / 0.45;
      if (q > 0 && q < 1) { const y = lerp(ceiling(m.x, m.z) - 1, 0.2, q), x = m.x + (1 - q) * 5; fx.frameBalls.push(['star', v3(x, y, m.z), 0.34, 1]); for (let i = 0; i < 7; i++) fx.sparks.add(x + (Math.random() - 0.3) * 0.4, y + Math.random() * 1.4, m.z + (Math.random() - 0.5) * 0.3, 0.8, 1.5, 0, 0.5, 0.13, [0.9, 1.25, 2.0], [0.05, 0.12, 0.5], { grow: 0.4 }); }
      if (was < 1.25 && m.t >= 1.25) { const at = v3(m.x, 0.3, m.z); fx.explode('star', at, 1.9, false, 0); fx.kick = Math.max(fx.kick, 0.35); if (Math.hypot(h.x - m.x, h.z - m.z) < 2.1 && h.y < 2.2) hero.hurt(10, at); }
      if (m.t > 1.3) { m.t = -1; m.mark.visible = false; }
    }
  }
}

/** The dome: glass on ribs of brass, the northern lights beyond it, four stone gnomons to stand behind, and the great telescope at the back. */
export class Dome extends Room {
  constructor(kit, solids) {
    super(kit, solids, DOME, null, 'dome', HIGH); const { k, b, P } = this, Z = P.z; this.ajar = 0; this.opening = false; this.suns = [this.lamp(0, 9, Z, 0), this.lamp(0, 9, Z, 0)];
    this.ring(P.spring, (i, F, half) => {
      k.add(slab(-half - 0.25, half + 0.25, 0, P.spring, [], 0.9), ICE, F); for (const [y, h, d] of [[0.3, 0.6, 0.5], [P.spring - 0.3, 0.6, 0.7]]) k.add(new THREE.BoxGeometry(half * 2, h, d).translate(0, y, -0.1), RIME, F); this.fringe((q) => v3(lerp(-half + 0.6, half - 0.6, q), P.spring - 0.6, -0.3).applyMatrix4(F), 14, 0.09, 1.4, i * 3 + 300);
      const M = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.3, -0.12)); for (const [r, t] of [[1.9, 0.10], [1.5, 0.04], [0.5, 0.05]]) b.add(new THREE.TorusGeometry(r, t, 6, 48), r > 1.8 ? BRASS : COPPER, M); const lit = []; drawn(FIGURES[i % 7], (u, v) => v3(-(u - 1.4), v - 0.4, -0.06).applyMatrix4(M), 0.85, lit, 0.028); (this.signs ??= []).push(...lit); this.drift(...((v) => [v.x, v.z])(v3(half - 1.4, 0, -0.9).applyMatrix4(F)), 2.0, 0.8);
    }, [6], 11.4); k.add(slab(-6.7, 6.7, 0, P.spring, [], 0.9), ICE, frame(0, P.north, 0)); solids.boxes.push([-FAR, FAR, 0, FAR, P.north, P.north + 4]);
    const R = corner(P); for (let i = 0; i < 12; i++) { const a = (i + 0.5) * TURN, x = Math.sin(a), z = Math.cos(a); k.add(column(0.66, [[0, 1.4, 1], [0.4, 1.4, 1], [0.55, 1, 0], [P.spring - 0.7, 1, 0], [P.spring - 0.1, 1.5, 0.6], [P.spring + 0.1, 1.6, 1], [P.spring + 0.1, 0, 1]], 6, 24).translate(x * (R - 0.3), 0, Z + z * (R - 0.3)), RIME, undefined, { box: false }); this._rib(a, 0.17, BRASS); if (i % 2) this.lantern(x * (R - 1.8), 3.2, Z + z * (R - 1.8), 3.6, false); }
    for (let i = 0; i < 12; i++) if (i % 6) this._rib(i * TURN, 0.07, BRONZE, 0.12); for (const q of [6, 12.5, 18, 22.4]) b.add(new THREE.TorusGeometry(q, 0.08, 6, 72).rotateX(Math.PI / 2).translate(0, glazed(q), Z), BRONZE); for (let i = 0; i < 12; i++) if (i !== 6) b.add(new THREE.CylinderGeometry(0.16, 0.16, P.r * 0.536, 8).rotateZ(Math.PI / 2).translate(0, P.spring + 0.1, P.r - 0.1).rotateY(i * TURN).translate(0, 0, Z), BRASS);
    // four gnomons, whose shadows are the only shelter when the sun goes dark
    this.gnomons = [0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.sin(a) * P.piers, z = Z + Math.cos(a) * P.piers; k.add(new THREE.CylinderGeometry(1.0, 1.35, 5.4, 4, 1).rotateY(Math.PI / 4).translate(x, 3.0, z), RIME); k.add(new THREE.CylinderGeometry(0.02, 1.0, 1.1, 4, 1).rotateY(Math.PI / 4).translate(x, 6.25, z), RIME); k.add(new THREE.BoxGeometry(3.0, 0.35, 3.0).translate(x, 0.17, z), ICE); for (const [q, y] of [[1.36, 0.62], [1.05, 5.6]]) b.add(new THREE.TorusGeometry(q, 0.08, 4, 4).rotateZ(Math.PI / 4).rotateX(Math.PI / 2).translate(x, y, z), BRASS); b.add(new THREE.SphereGeometry(0.2, 12, 9).translate(x, 6.9, z), BRASS); solids.push([x, z, 1.35 + 0.5, 6.2]); return [x, z]; });
    // the great telescope, pointing at the shutter
    const F = new THREE.Matrix4().setPosition(0, 0.5, P.north - 5.0); this.lenses.push(...telescope(b, F, { long: 13, r: 1.05, high: 5.2, pitch: 0.98 })); k.add(new THREE.CylinderGeometry(3.4, 3.7, 0.5, 24).translate(0, 0.25, P.north - 5.0), RIME); b.add(new THREE.TorusGeometry(3.42, 0.08, 6, 48).rotateX(Math.PI / 2).translate(0, 0.5, P.north - 5.0), BRASS); solids.push([0, P.north - 5.0, 3.5, 7.5]);
    this.sky = heavens(this.shared, Z); this.moving.push(this.sky, this._glass(), ...this._shutters()); if (this.signs) this.extra.push(shine(this.signs, [0.8, 1.3, 2.2], this.shared));
    this.finish({ light: { low: '.100,.135,.200', high: '.105,.160,.240', moon: `vec3 moon(vec3 p){ if(p.z<${(P.south - 0.1).toFixed(1)}) return vec3(0.); vec3 g=p+moonDir*(max(0.,${(P.spring + P.rise * 0.8).toFixed(1)}-p.y)/moonDir.y)-vec3(0.,0.,${Z.toFixed(1)}); float a=atan(g.x,g.z), r=length(g.xz), ribs=smoothstep(.0,.35,abs(fract(a*1.90986+.5)-.5)*.5236*max(r,2.)); return vec3(.40,.66,1.05)*.62*mix(.35,1.,ribs)*(1.-dawn); }` },
      ground: RINK(`vec2 g=q-vec2(0.,${Z.toFixed(1)}); float r=length(g), a=atan(g.x,g.y); for(int i=0;i<7;i++){ float R=i==0?3.:i==1?3.3:i==2?8.:i==3?16.:i==4?16.4:i==5?20.6:21.; line=max(line,1.-smoothstep(.045,.045+px,abs(r-R))); } line=max(line,(1.-smoothstep(.05,.05+px,abs(fract(a*1.90986+.5)-.5)*r*.5236))*step(8.,r)*step(r,16.)); line=max(line,(1.-smoothstep(.03,.03+px,abs(fract(a*11.459+.5)-.5)*r*.08727))*step(16.4,r)*step(r,20.6)*step(.5,fract(r*.5))); float ray=pow(abs(cos(a*8.)),3.); line=max(line,1.-smoothstep(.05,.05+px,abs(r-(4.2+3.*ray)))); vec2 c=g-vec2(1.1,0.); line=max(line,step(length(g),2.4)*step(1.9,length(c)));line*=step(r,21.2);`), floor: [26, P.south - 1, P.north + 1], snow: [900, 14] });
  }
  _rib(a, r, colour, lift = 0) { const R = corner(this.P); this.b.add(sweep(Array.from({ length: 21 }, (_, j) => { const q = R * Math.cos(j / 20 * Math.PI / 2); return v3(Math.sin(a) * q, glazed(q) + lift, this.P.z + Math.cos(a) * q); }), r, v3(Math.cos(a), 0, -Math.sin(a)), 7), colour); }
  _shape(grow = 0) { const P = this.P, R = corner(P) + grow; return new THREE.SphereGeometry(1, 72, 28, 0, 6.2832, 0, Math.PI / 2).scale(R, P.rise + grow, R).translate(0, P.spring, P.z); }
  /** The panes: hardly there when looked straight through, frosted low down, and gone where the shutter opens and behind the wall with the doorway in it. */
  _glass() { const m = new THREE.Mesh(this._shape(0.1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { flash: this.shared.flash, dawn: this.shared.dawn, dim: this.dim }, vertexShader: 'varying vec3 w,n; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; n=normalize(position-vec3(0.,7.,222.8)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: `varying vec3 w,n; uniform float flash,dawn,dim; ${NOISE} void main(){ if(abs(w.x)<${DOME.slit.toFixed(2)}&&w.z>${(DOME.z - 3).toFixed(1)}&&w.y>14.) discard; if(abs(w.x)<6.7&&w.z<${DOME.south.toFixed(1)}&&w.y<11.4) discard; vec3 v=normalize(cameraPosition-w); float f=1.-abs(dot(normalize(n),v)), a=atan(w.x,w.z-${DOME.z.toFixed(1)}), h=w.y-7.; float r=n2(vec2(a*30.,w.y*2.))*.5+n2(vec2(a*90.,w.y*7.))*.3+n2(w.xz*4.)*.2, frost=smoothstep(7.5,.0,h-r*5.)*.62+.10*r+pow(1.-abs(2.*n2(vec2(a*44.+n2(w.xy)*2.,w.y*1.3))-1.),7.)*.12*smoothstep(14.,4.,h); vec3 c=mix(vec3(.20,.34,.54),vec3(.46,.27,.20),dawn)*(.55+.7*r)*(1.+flash); gl_FragColor=vec4(c*(1.-.75*dim),clamp(frost+pow(f,4.)*.22+.03,0.,.85)); }` })); m.renderOrder = 2; m.frustumCulled = false; return m; }
  /** Two leaves of beaten brass over the slit, which slide apart when the night is over. */
  _shutters() {
    const P = this.P, R = corner(P) + 0.35; return this.leaves = [-1, 1].map((s) => { const parts = []; const g = new THREE.BufferGeometry(), pos = [], idx = [], n = 26; for (let j = 0; j <= n; j++) { const z = lerp(-3, 23.6, j / n), at = (x) => P.spring + (P.rise + 0.35) * Math.sqrt(Math.max(0.02, 1 - (x * x + z * z) / (R * R))); for (const x of [0, s * (P.slit + 0.35)]) pos.push(x, at(x), z); if (j < n) { const q = j * 2; s > 0 ? idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) : idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); parts.push([g, BRONZE]); for (let j = 0; j < 10; j++) { const z = lerp(-2.6, 22.6, j / 9), y = P.spring + P.rise * Math.sqrt(Math.max(0.03, 1 - (z * z + 2) / (R * R))); parts.push([new THREE.BoxGeometry(P.slit, 0.12, 0.2).translate(s * P.slit / 2, y - 0.02, z), COPPER]); } const m = cast(parts); m.position.z = P.z; return m; });
  }
  live(dt, hero, fx, play) { if (this.opening && this.ajar < 1) { if (!this.ajar) { play('chain', v3(0, 14, this.P.z), { gain: 2, rate: 0.6, wet: 0.8 }); play('crumble', v3(0, 14, this.P.z), { gain: 1.4, rate: 0.6, wet: 0.8 }); } this.ajar = Math.min(1, this.ajar + dt / 3.2); const k = smoothstep(this.ajar, 0, 1); this.leaves.forEach((m, i) => { m.position.x = (i ? 1 : -1) * k * 2.9; m.position.y = -0.12 * k; }); } }
}
/** The sky round the dome: stars, the northern lights, peaks in the snow, and at the end the sun. */
function heavens(shared, z) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(85, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { time: shared.time, dawn: shared.dawn, flash: shared.flash, dim: shared.dim }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 d; uniform float time,dawn,flash,dim; ${NOISE} ${HEAVENS}
    float ridge(float a, float s, float k){ return n2(vec2(a*s,k))*.6+n2(vec2(a*s*2.7,k+3.))*.28+n2(vec2(a*s*7.,k+7.))*.12; }
    void main(){ vec3 v=normalize(d); float up=v.y, a=atan(v.x,v.z); vec2 p=v.xz/(1.+max(up,-.2))*9.; vec3 c=vec3(.010,.020,.052)+vec3(.02,.05,.10)*exp(-max(up,0.)*4.); c+=cloudsAt(p*.42+3.)*1.3; c+=starsAt(p*2.6,.45,time)*1.5+starsAt(p*1.1+7.,.25,time)*1.6; float river=smoothstep(.32,.0,abs(dot(v,normalize(vec3(.72,.30,-.6)))))*n2(p*1.3)*1.2; c+=river*vec3(.10,.12,.24);
      for(int i=0;i<3;i++){ float k=float(i), w=p.x*.55+k*2.1+sin(p.y*.45+time*.10+k)*1.1+n2(p*.4+time*.05+k*9.)*1.6, band=abs(fract(w*.22)-.5), curt=exp(-band*band*90.)*(.45+.75*n2(vec2(p.y*3.2+time*.35,w*4.)))*smoothstep(.02,.30,up)*smoothstep(1.02,.45,up); c+=mix(vec3(.06,.85,.46),vec3(.36,.18,.95),clamp(up*1.5+k*.12-.25,0.,1.))*curt*.62; }
      vec3 S=normalize(vec3(.35,.20,.92)); float sd=max(0.,dot(v,S)); vec3 day=mix(vec3(.98,.40,.17),vec3(.12,.21,.46),smoothstep(-.02,.50,up))+vec3(1.0,.50,.18)*pow(sd,10.)*.45; float cl=smoothstep(.45,.8,n2(p*.7+time*.02)*.6+n2(p*1.9)*.4); day=mix(day,vec3(1.02,.50,.34),cl*.6); day+=vec3(5.,3.4,1.9)*smoothstep(.9975,.9985,sd)+vec3(.9,.5,.2)*pow(sd,70.); c=mix(c,day,dawn);
      for(int i=0;i<3;i++){ float k=float(i), y=ridge(a,3.+k*1.6,k*11.)*(.30-.07*k)-.10-.035*k, f=smoothstep(.006,-.006,up-y); float lit=n2(vec2(a*(24.+k*9.),up*60.)); vec3 snow=mix(vec3(.07,.12,.21)*(1.15-.28*k)*(.7+.6*lit),mix(vec3(.62,.32,.25),vec3(.16,.15,.28),.35*k+.4*lit),dawn); c=mix(c,snow,f*.96); }
      c*=(1.-.9*dim)*(1.+flash*.5); gl_FragColor=vec4(c,1.); }` })); m.position.set(0, 9, z); m.renderOrder = 1; m.frustumCulled = false; return m;
}

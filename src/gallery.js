import * as THREE from 'three';
import { arc, GLASS } from './glass.js';
import { Mason, frame, archPoints, opening, slab, sweep, trim, v3, column, vault, groin, rnd, STONE, PALE, DARK, GOLD, IRON, WOOD, WAX } from './masonry.js';
import { DOOR } from './doors.js';
import { CRYPT } from './crypt.js';
import { litStone, glassMesh, flameMesh, beamMesh } from './glow.js';

/**
 * The first level, in metres: a long banqueting hall of eight vaulted bays, left to the spiders, with a pair of doors at the far end down to the crypt.
 * Most of its light comes from the chandeliers. They are the enemies (src/spider.js), so each one's light is a uniform that moves with it and goes out when it dies.
 */
export const GALLERY = { south: -306.6, north: -210.6, bay: 12, half: 11, spring: 9, rise: 11, door: DOOR, hang: 5.6 };      // hang: how high above the floor a chandelier's arms are
const G = GALLERY, FAR = 60, BAYS = Array.from({ length: 8 }, (_, i) => G.south + G.bay * (i + 0.5)), PIERS = BAYS.slice(1).map((z) => z - G.bay / 2), SEAM = CRYPT.south - 1;      // SEAM: where its floor meets the crypt's
const MOON = new THREE.Vector3(0.60, 0.74, -0.30).normalize(), WIN = { a: 1.9, y: 4.3, spring: 10.2, rise: 3.6 }, ROSE = { y: 14.4, r: 2.5 };
const WINE = [0.30, 0.05, 0.08], SILK = [0.62, 0.62, 0.66], TABLES = [BAYS[2], BAYS[4], BAYS[6]].flatMap((z) => [[-7.5, z], [7.5, z]]);

/** Underside of the vault above a point. */
export function galleryCeiling(x, z) { const v = (((z - G.south) % G.bay) + G.bay) % G.bay - G.bay / 2; return G.spring + groin(Math.min(Math.abs(x), G.half), G.half, v, G.bay / 2, G.rise); }

const LIGHT = (n) => /* glsl */`
  uniform vec4 lustre[${n}];      // each chandelier: where it is, and how brightly it burns
  vec3 moon(vec3 p){
    if(p.x>10.9) return vec3(0.); vec3 q=p+moonDir*((11.-p.x)/moonDir.x); vec2 g=vec2((mod(q.z+306.6,12.)-6.)/3.8+.5,(q.y-4.3)/9.5); if(any(greaterThan(abs(g-.5),vec2(.5)))||q.z>-210.6||q.z<-306.6) return vec3(0.);
    return (textureLod(panes,vec2((2.+1.-g.x)/6.,g.y),2.).rgb*2.6+vec3(.10,.14,.22))*vec3(.9,1.,1.25);
  }
  float glowAt(vec3 p, vec3 n, vec3 at, float k, float fall, float id){ vec3 d=at-p; float l=dot(d,d); return max(0.,dot(n,d)/sqrt(l+.01)*.62+.38)*k/(1.+fall*l)*flick(id); }
  vec3 lamps(vec3 p, vec3 n){
    float e=0.; for(int i=0;i<${n};i++){ vec3 d=lustre[i].xyz-p; float l=dot(d,d); if(l<484.){ float far=1.-l/484.; e+=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*lustre[i].w*4.2*far/(1.+.12*l); } }      // out of reach beyond 22 m
    float z=clamp(floor((p.z+294.6)/12.+.5),0.,6.)*12.-294.6; for(int i=0;i<2;i++) e+=glowAt(p,n,vec3(i==0?-9.7:9.7,3.9,z),2.5,.30,z+float(i));      // the brackets on the piers
    if(p.z>-226.) e+=glowAt(p,n,vec3(p.x<0.?-5.:5.,3.2,-212.4),3.2,.3,1.); if(p.z>-207.9) e+=glowAt(p,n,vec3(0.,3.,-203.),3.,.2,3.);      // by the doors, and their far side
    return vec3(1.,.50,.17)*e;
  }
  vec3 gloom(vec3 p, vec3 n){
    vec3 c=mix(vec3(.085,.070,.105),vec3(.105,.125,.215),n.y*.5+.5); c+=vec3(.05,.07,.15)*smoothstep(6.,18.,p.y)+vec3(.075,.035,.025)*exp(-max(0.,p.y)*.2);
    return c*(1.+flash*1.3)+flash*vec3(.05,.11,.22);
  }`;
const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*2.);';
const FLOOR = (n) => /* glsl */`
  // black and cream marble, polished once, with a worn carpet up the middle
  vec2 t=wp.xz/1.5, c=floor(t), f=abs(fract(t)-.5); float odd=mod(c.x+c.y,2.), id=h2(c+40.), px=fwidth(t.x)+fwidth(t.y);
  float vein=pow(1.-abs(2.*n2(wp.xz*1.1+n2(wp.xz*2.7)*2.6+id*30.)-1.),9.); vec3 dark=mix(vec3(.030,.028,.036),vec3(.16,.15,.17),vein*.5), light=mix(vec3(.46,.42,.37),vec3(.24,.21,.20),vein*.7); vec3 base=mix(dark,light,odd)*(.75+.4*id);
  float gap=smoothstep(.488-px,.496,max(f.x,f.y)); base=mix(base,vec3(.03),gap*.8); float worn=n2(wp.xz*2.6)*.4+n2(wp.xz*9.)*.2, dust=smoothstep(.45,.85,n2(wp.xz*.33+2.)+.35*smoothstep(6.,10.5,abs(wp.x))); base=mix(base,vec3(.15,.135,.13),dust*.45);
  float cx=abs(wp.x)+worn*.12, rug=smoothstep(2.32,2.27,cx)*step(-303.,wp.z)*step(wp.z,-213.)*step(.10,worn); vec3 dye=mix(vec3(.17,.014,.028),vec3(.34,.20,.06),smoothstep(1.86,1.90,cx)*smoothstep(2.12,2.08,cx)); vec2 dm=abs(fract(vec2(wp.x/1.2+.5,wp.z/1.8))-.5); dye=mix(dye,vec3(.26,.13,.045),step(cx,1.7)*(1.-smoothstep(.03,.05,abs(dm.x+dm.y-.32)))*.7);
  base=mix(base,dye*(.6+.6*n2(wp.xz*vec2(26.,9.))),rug); reflectedLight.indirectDiffuse+=base*lit*1.25;
  vec3 V=normalize(wp-cameraPosition), M=normalize(vec3((n2(wp.xz*1.7)-.5)*.035,1.,(n2(wp.xz*1.7+9.)-.5)*.035)), R=reflect(V,M); R.y=max(R.y,.02); float fres=.06+.8*pow(1.-max(0.,-V.y),4.); vec3 refl=vec3(.016,.020,.036);
  for(int i=0;i<${n};i++) if(lustre[i].w>0.){ vec3 d=lustre[i].xyz-wp; float l=length(d), k=dot(R,d)/l; if(k>.9) refl+=vec3(2.4,1.15,.36)*lustre[i].w*(pow(k,60.+l*l*1.1)*.8+(k-.9)*.35); }
  { vec3 q=wp+R*((sign(R.x)*11.-wp.x)/(abs(R.x)<.001?.001:R.x)); vec2 g=vec2((mod(q.z+306.6,12.)-6.)/3.8+.5,(q.y-4.3)/9.5); if(all(lessThan(abs(g-.5),vec2(.5)))&&abs(q.z+258.6)<48.) refl+=textureLod(panes,vec2((2.+g.x)/6.,g.y),3.).rgb*1.3*(1.+flash*2.); }
  reflectedLight.directDiffuse+=refl*fres*(1.-rug*.94)*(1.-dust*.55)*(1.-gap*.6);`;

/** A quarter of a spider's web, spun out from the corner of the picture. */
function webTexture() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), n = 8, spoke = Array.from({ length: n + 1 }, (_, i) => [i / n * Math.PI / 2, S * (0.82 + 0.17 * rnd(i, 70))]), at = (i, r) => [Math.cos(spoke[i][0]) * r, Math.sin(spoke[i][0]) * r]; g.strokeStyle = '#fff'; g.lineCap = 'round';
  g.lineWidth = 2.2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(...at(i, spoke[i][1])); g.stroke(); }
  g.lineWidth = 1.3; for (let j = 1; j < 15; j++) for (let i = 0; i < n; i++) { if (rnd(j * 9 + i, 71) < 0.14) continue; const r = j / 15 * S * 0.86, a = at(i, r * (0.96 + 0.08 * rnd(j, i))), b = at(i + 1, r * (0.96 + 0.08 * rnd(j, i + 1))), m = (spoke[i][0] + spoke[i + 1][0]) / 2; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(Math.cos(m) * r * 0.84, Math.sin(m) * r * 0.84, ...b); g.stroke(); }
  const s = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.5); s.addColorStop(0, 'rgba(255,255,255,.35)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.anisotropy = 4; return t;
}

export class Gallery {
  /** Same arguments as Cathedral. spots: where enemies stand or drop, kept clear. lustres: the chandeliers' lights, a Vector4 each. */
  constructor(scene, shared, cut, solids, spots, lustres) {
    this.shared = { ...shared, moonDir: { value: MOON }, lustre: { value: lustres } }; this.group = new THREE.Group(); scene.add(this.group); this.px = { value: 1 }; this.flames = []; this.panes = []; this.beams = []; this.spots = spots; this.solids = solids;
    const n = lustres.length, k = new Mason((z) => Math.floor((z - G.south) / 32)); this.wood = litStone(this.shared, cut, { key: 'gallery', light: LIGHT(n), shade: SHADE });
    this._vaults(k); this._sides(k); this._ends(k); this._furnish(k); this._cocoons(k); for (const m of k.build(this.wood)) this.group.add(m);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, SEAM - G.south + 1).rotateX(-Math.PI / 2).translate(0, 0, (SEAM + G.south - 1) / 2), litStone(this.shared, {}, { key: 'gallery', light: LIGHT(n), shade: SHADE, ground: FLOOR(n) })); floor.receiveShadow = true;
    this.group.add(floor, glassMesh(this.panes, this.shared), flameMesh(this.flames, this.shared, this.px), beamMesh(this.beams, this.shared), this._webs());
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); this._collide();
  }

  _vaults(k) {
    for (const z of BAYS) vault(k, 0, z, G.half, G.bay / 2, G.spring, G.rise, { n: 16, rib: 0.24 });
    for (const z of [G.south, ...PIERS, G.north]) k.add(sweep(trim(archPoints(0, G.half, G.spring, G.rise, 14), z), 0.42), PALE, undefined, { box: false });
    for (const z of PIERS) for (const s of [-1, 1]) {
      // half-sunk clusters of shafts with gilded rings, and a bracket of candles on each
      k.add(column(0.85, [[0, 1.5, 1], [0.5, 1.5, 1], [0.65, 1.2, 1], [0.9, 1, 0], [4.9, 1, 0], [4.92, 1.16, 1], [5.2, 1.16, 1], [5.22, 1, 0], [8.0, 1, 0], [8.7, 1.45, 0.6], [8.75, 1.6, 1], [9.1, 1.6, 1], [9.1, 0, 1]], 8, 40).translate(s * G.half, 0, z), PALE, undefined, { box: false });
      k.add(new THREE.TorusGeometry(0.98, 0.07, 6, 28).rotateX(Math.PI / 2).translate(s * G.half, 5.06, z), GOLD, undefined, { scale: 0.02 }); const x = s * 9.75; k.add(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6).rotateZ(Math.PI / 2).translate(s * 10, 3.25, z), GOLD); k.add(new THREE.CylinderGeometry(0.05, 0.1, 0.5, 6).translate(x, 3.2, z), GOLD); k.add(new THREE.BoxGeometry(0.08, 0.08, 1.0).translate(x, 3.42, z), GOLD);
      for (const o of [-0.45, 0, 0.45]) this._candle(k, x, 3.46, z + o, 0.26 + 0.12 * rnd(z + o, s), 0.05, 1.3);
      this.solids.push([s * G.half, z, 1.7, FAR]);
    }
  }

  _candle(k, x, y, z, h, r = 0.05, size = 1) { k.add(new THREE.CylinderGeometry(r * 0.9, r, h, 7).translate(x, y + h / 2, z), WAX); this.flames.push([x, y + h + 0.09, z, size]); }

  _sides(k) {
    for (const s of [-1, 1]) BAYS.forEach((z, i) => {
      const F = frame(s * G.half, z, s * Math.PI / 2), top = WIN.spring + WIN.rise; k.add(slab(-6, 6, 0, 20.2, [opening(0, WIN, 8)], 0.9), STONE, F);
      k.add(sweep(trim(opening(0, WIN, 8), 0), 0.2), PALE, F, { box: false }); k.add(sweep(trim(opening(0, { ...WIN, a: 2.3, y: 4.0, rise: 4.1 }, 8), -0.08), 0.1), GOLD, F, { box: false }); k.add(new THREE.BoxGeometry(5.2, 0.24, 0.6).translate(0, 4.1, 0), PALE, F);
      this.panes.push({ geo: new THREE.PlaneGeometry(WIN.a * 2, top - WIN.y).translate(0, (top + WIN.y) / 2, 0), F, region: GLASS.tall, d: 0.5, glow: s > 0 ? 1.5 : 0.8 });
      if (s > 0) for (const o of [-1.1, 0.7]) this.beams.push({ a: v3(10.6, 12.6, z + o - 0.8), b: v3(10.6, 6.2, z + o + 0.8), dir: MOON, len: 15.5, c: i % 2 ? [0.26, 0.22, 0.54] : [0.20, 0.28, 0.56] });
      // panelling below the windows
      k.add(new THREE.BoxGeometry(10, 3.0, 0.16).translate(0, 1.5, -0.08), WOOD, F, { scale: 0.02 }); k.add(new THREE.BoxGeometry(10, 0.16, 0.34).translate(0, 3.05, -0.1), GOLD, F); k.add(new THREE.BoxGeometry(10, 0.4, 0.3).translate(0, 0.2, -0.1), DARK, F);
      for (let j = -2; j <= 2; j++) k.add(sweep([[-0.75, 0.7], [0.75, 0.7], [0.75, 2.7], [-0.75, 2.7], [-0.75, 0.7]].map(([u, y]) => v3(j * 1.9 + u, y, -0.17)), 0.05, v3(0.1, 0.1, 1)), GOLD, F, { box: false });
    });
  }

  _ends(k) {
    // south: the way in, barred long ago, under three lights
    const S = frame(0, G.south, Math.PI), D = G.door, lights = [-6.4, 0, 6.4].map((u) => [u, { a: u ? 1.4 : 1.9, y: u ? 5.0 : 11.4, spring: u ? 10.5 : 14.4, rise: 3 }]); k.add(slab(-12, 12, 0, 20.2, lights.map(([u, w]) => opening(u, w, 7)), 0.9), STONE, S);
    for (const [u, w] of lights) { const top = w.spring + w.rise; k.add(sweep(trim(opening(u, w, 7), 0), 0.18), GOLD, S, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, top - w.y).translate(u, (top + w.y) / 2, 0), F: S, region: GLASS.tall, d: 0.5, glow: 1.3 }); }
    const leaf = new THREE.Shape(); leaf.moveTo(-D.a, 0); leaf.lineTo(D.a, 0); for (const p of archPoints(0, D.a, D.spring, D.rise).reverse()) leaf.lineTo(p.x, p.y); leaf.closePath(); k.add(new THREE.ExtrudeGeometry(leaf, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.14), WOOD, S, { scale: 0.02 });
    for (const [y, a] of [[2.0, 0.1], [4.2, -0.13]]) k.add(new THREE.BoxGeometry(7.6, 0.42, 0.24).rotateZ(a).translate(0, y, -0.3), [0.17, 0.10, 0.06], S);
    // north: the doors down, under a small rose
    const N = frame(0, G.north, 0), ring = (r, n = 32) => Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(Math.cos(i / n * 6.2832) * r, ROSE.y + Math.sin(i / n * 6.2832) * r)); k.add(slab(-12, 12, 0, 20.2, [ring(ROSE.r)], SEAM - G.north, { u: 0, ...D }), STONE, N);
    this.panes.push({ geo: new THREE.PlaneGeometry(ROSE.r * 2, ROSE.r * 2).translate(0, ROSE.y, 0), F: N, region: GLASS.rose, d: 0.5, glow: 1.3 }); for (const [r, w, c] of [[ROSE.r, 0.2, PALE], [ROSE.r + 0.4, 0.12, GOLD]]) k.add(sweep(trim(ring(r), 0), w), c, N, { box: false });
    for (const [F, n] of [[N, 4], [S, 3]]) for (let i = 0; i < n; i++) k.add(sweep([v3(-D.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, D.a + i * 0.36, D.spring, D.rise + i * 0.42), -i * 0.12), v3(D.a + i * 0.36, 0, -i * 0.12)], 0.21), i % 2 ? GOLD : PALE, F, { box: false });
    for (const s of [-1, 1]) { const x = s * 5, z = -212.4; k.add(new THREE.CylinderGeometry(0.07, 0.10, 2.6, 7).translate(x, 1.3, z), IRON); k.add(new THREE.ConeGeometry(0.5, 0.35, 8).translate(x, 0.17, z), IRON); k.add(new THREE.CylinderGeometry(0.6, 0.18, 0.2, 12).translate(x, 2.6, z), GOLD); for (let i = 0; i < 6; i++) { const a = i / 5 * 6.2832, r = i < 5 ? 0.44 : 0; this._candle(k, x + Math.cos(a) * r, 2.7, z + Math.sin(a) * r, 0.25 + 0.25 * rnd(i, s + 5), 0.06, 1.4); } this.solids.push([x, z, 1.0, 3.2]); }
  }

  /** Banqueting tables nobody ever cleared. */
  _furnish(k) {
    const clear = (x, z, r) => this.spots.every(([a, b]) => Math.hypot(a - x, b - z) > r + 1.4);
    const chair = (x, z, yaw, down) => {
      const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(down ? -Math.PI / 2 : 0, yaw, 0, 'YXZ')).setPosition(x, down ? 0.3 : 0, z); k.add(new THREE.BoxGeometry(0.56, 0.1, 0.56).translate(0, 0.52, 0), WINE, M); k.add(new THREE.BoxGeometry(0.5, 0.75, 0.06).translate(0, 1.05, -0.25), WINE, M); k.add(new THREE.ConeGeometry(0.33, 0.28, 4).rotateY(Math.PI / 4).scale(1, 1, 0.2).translate(0, 1.6, -0.25), GOLD, M);
      for (const a of [-0.25, 0.25]) { k.add(new THREE.BoxGeometry(0.07, 1.5, 0.08).translate(a, 0.75, -0.25), WOOD, M); k.add(new THREE.BoxGeometry(0.07, 0.5, 0.07).translate(a, 0.25, 0.24), WOOD, M); }
    };
    TABLES.forEach(([x, z], t) => {
      const s = Math.sign(x), L = 7.4; k.add(new THREE.BoxGeometry(1.5, 0.08, L).translate(x, 0.94, z), WOOD); k.add(new THREE.BoxGeometry(1.56, 0.03, L - 0.7).translate(x, 0.995, z), WINE); for (const o of [-1, 1]) { k.add(new THREE.BoxGeometry(0.03, 0.42, L - 0.7).translate(x + o * 0.775, 0.79, z), WINE); k.add(new THREE.BoxGeometry(0.035, 0.05, L - 0.7).translate(x + o * 0.78, 0.6, z), GOLD); for (const e of [-1, 1]) k.add(new THREE.CylinderGeometry(0.09, 0.06, 0.92, 8).translate(x + o * 0.6, 0.46, z + e * (L / 2 - 0.25)), WOOD); }
      for (const o of [-1.9, 1.9]) { k.add(new THREE.CylinderGeometry(0.03, 0.14, 0.5, 8).translate(x, 1.26, z + o), GOLD); k.add(sweep([v3(x, 1.4, z + o - 0.34), v3(x, 1.3, z + o - 0.2), v3(x, 1.42, z + o), v3(x, 1.3, z + o + 0.2), v3(x, 1.4, z + o + 0.34)], 0.025, v3(1, 0, 0)), GOLD, undefined, { box: false }); for (const q of [-0.34, 0, 0.34]) this._candle(k, x, 1.43 + (q ? 0 : 0.08), z + o + q, 0.16 + 0.14 * rnd(t + q, o), 0.028, 0.8); }
      for (let i = 0; i < 5; i++) for (const o of [-1, 1]) { const q = t * 20 + i * 2 + (o > 0), Z = z + (i - 2) * 1.35 + (rnd(q, 80) - 0.5) * 0.2; k.add(new THREE.CylinderGeometry(0.17, 0.11, 0.03, 14).translate(x + o * 0.48, 1.025, Z), rnd(q, 81) > 0.5 ? GOLD : SILK); if (rnd(q, 82) > 0.35) { const tip = rnd(q, 83) > 0.7, cup = new THREE.LatheGeometry([[0, 0], [0.06, 0], [0.012, 0.03], [0.012, 0.11], [0.05, 0.15], [0.055, 0.24]].map((p) => new THREE.Vector2(...p)), 9); if (tip) cup.rotateX(1.5).translate(0, 0.05, 0); k.add(cup.translate(x + o * 0.28, 1.01, Z + 0.2), GOLD); }
        const X = x + o * (1.18 + 0.25 * rnd(q, 84)), down = rnd(q, 85) > 0.72; if (rnd(q, 86) > 0.25 && clear(X, Z, 0.4)) chair(X, Z, -o * Math.PI / 2 + (rnd(q, 87) - 0.5) * (down ? 2.4 : 0.6), down); }
      this.solids.boxes.push([x - 0.85, x + 0.85, 0, 1.1, z - L / 2, z + L / 2], [Math.min(x + s * 0.8, x + s * 1.7), Math.max(x + s * 0.8, x + s * 1.7), 0, 1.0, z - 3.1, z + 3.1]);
    });
  }

  /** What the spiders have put by for later. */
  _cocoons(k) {
    for (const [i, [x, y, z]] of [[-8.6, 6.2, -289], [8.8, 5.4, -283], [-8.4, 7.0, -265], [9.0, 6.6, -259], [-9.0, 5.6, -241], [8.5, 7.2, -235], [3.6, 9.5, -272], [-3.9, 10.2, -249]].entries()) {
      const r = 0.42 + 0.14 * rnd(i, 90), h = 2.0 + rnd(i, 91), pts = Array.from({ length: 15 }, (_, j) => { const v = j / 14; return new THREE.Vector2(r * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.7) * (1 + 0.09 * (j % 2)) + 0.005, (v - 0.5) * h); }), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.12 * (rnd(i, 92) - 0.5), i, 0.2 * (rnd(i, 93) - 0.5))).setPosition(x, y, z), roof = galleryCeiling(x, z);
      k.add(new THREE.LatheGeometry(pts, 11), SILK, M); for (const o of [-0.5, 0, 0.4]) k.add(sweep([v3(x, y + h * 0.42, z), v3(x + o * 1.6, roof + 0.1, z + o)], 0.018, v3(1, 0, 0.1), 4), SILK, undefined, { box: false });
    }
  }

  _webs() {
    // each web hangs in a corner: from a point, along two directions
    const pos = [], uv = [], sag = [], idx = [], add = (p, a, b) => { const n = pos.length / 3, N = 6; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const u = i / N, v = j / N; pos.push(p[0] + a[0] * u + b[0] * v, p[1] + a[1] * u + b[1] * v - 0.5 * u * v, p[2] + a[2] * u + b[2] * v); uv.push(u, v); sag.push(u * v); if (i < N && j < N) { const q = n + i * (N + 1) + j; idx.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } } };
    PIERS.forEach((z, i) => { for (const s of [-1, 1]) { const q = i * 2 + (s > 0), o = rnd(q, 95) > 0.5 ? 1 : -1, l = 2.6 + 2 * rnd(q, 96); add([s * 10.5, 8.9, z + o * 0.5], [-s * l * 0.25, 1.2, o * l], [-s * 0.3, -l, o * 0.2]); if (rnd(q, 97) > 0.4) add([s * 10.2, 9.2, z], [-s * l * 1.4, l * 1.15, 0], [-s * 0.4, -l * 1.1, 0.3]); if (rnd(q, 98) > 0.45) add([s * 10.8, 3.1, z - o * 0.9], [-s * 0.3, 0.2, -o * l * 0.6], [-s * 1.3, -2.9, -o * 0.1]); } });
    for (const s of [-1, 1]) { add([s * 10.8, 10.4, G.north - 0.2], [-s * 5, 4.5, 0], [0, -4.5, -0.5]); add([s * 10.8, 10.4, G.south + 0.2], [-s * 5.5, 4.5, 0], [0, -5, 0.5]); } for (const [x, z] of TABLES) add([x, 1.02, z + 0.9], [0, 0, -2.4], [Math.sign(x) * 0.8, 0.7, -0.4]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sag', new THREE.Float32BufferAttribute(sag, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { map: { value: webTexture() }, time: this.shared.time, flash: this.shared.flash },
      vertexShader: 'attribute float sag; uniform float time; varying vec2 u; varying float far; void main(){ u=uv; vec3 p=position; p+=sag*.10*vec3(sin(time*.7+p.z),0.,sin(time*.9+p.x)); vec4 m=viewMatrix*vec4(p,1.); far=length(m.xyz); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform sampler2D map; uniform float flash; varying vec2 u; varying float far; void main(){ float a=texture2D(map,u).a; gl_FragColor=vec4(vec3(.44,.42,.46)*(1.+flash*2.),a*.50*smoothstep(.6,2.5,far)*exp(-far*.012)); }' })); m.renderOrder = 2; m.frustumCulled = false; return m;
  }

  _collide() {
    const B = this.solids.boxes, D = G.door, steps = 4, z0 = G.north, z1 = CRYPT.south;
    for (const s of [-1, 1]) { const add = (a, b, y0, z2, z3) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y0, FAR, z2, z3]); add(G.half, FAR, 0, G.south - 2, G.north); add(D.a, FAR, 0, z0, z1); for (let i = 0; i < steps; i++) { const u0 = D.a * i / steps, u1 = D.a * (i + 1) / steps; add(u0, u1, D.spring + arc(u1, D.a, D.rise), z0, z1); } }
    B.push([-FAR, FAR, 0, FAR, G.south - 4, G.south]);
  }
}

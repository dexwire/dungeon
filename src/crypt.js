import * as THREE from 'three';
import { arc, GLASS } from './glass.js';
import { Mason, frame, archPoints, opening, slab, sweep, trim, v3, column, web, vault, groin, rnd, STONE, PALE, DARK, GOLD, IRON, WAX } from './masonry.js';
import { DOOR } from './doors.js';
import { litStone, glassMesh, flameMesh, beamMesh } from './glow.js';

/**
 * The first level, in metres: a crypt of seven vaulted bays, three aisles wide, then an arch into a twelve-sided domed den where the stone lion sits.
 * Lit like the other levels: the shader knows where the candles stand and where the moon gets in.
 */
export const CRYPT = { south: -207, north: -151, bay: 8, half: 14, row: 6.5, spring: 6, rise: 6.5, arch: { a: 4.2, spring: 5, rise: 4.4 }, hole: [1.5, -188, 3.0], den: { x: 0, z: -132.5, r: 17, spring: 10, rise: 17.6, eye: 3 }, door: DOOR };
const C = CRYPT, D = C.den, FAR = 60, BAYS = Array.from({ length: 7 }, (_, i) => C.south + C.bay * (i + 0.5)), ROWS = BAYS.slice(1).map((z) => z - C.bay / 2), CORNER = D.r / Math.cos(Math.PI / 12);
const SIDE = (C.half + C.row) / 2, WIDE = (C.half - C.row) / 2;           // middle and half-width of a side aisle
const MOON = new THREE.Vector3(0.10, 0.98, -0.12).normalize(), ROOT = [0.15, 0.11, 0.10], BONE = [0.62, 0.57, 0.47], LAMPS = Array.from({ length: 12 }, (_, i) => (i + 0.5) * Math.PI / 6);

const inHole = (x, z) => Math.hypot(x - C.hole[0], z - C.hole[1]) < C.hole[2] + 0.5 * Math.sin(Math.atan2(z - C.hole[1], x - C.hole[0]) * 5) + 0.3 * Math.sin(x * 3 + z * 2);
const dome = (r) => D.spring + arc(Math.min(r, CORNER), CORNER, D.rise);

/** Underside of the roof above a point. */
export function cryptCeiling(x, z) {
  if (z > C.north + 0.7) return dome(Math.hypot(x - D.x, z - D.z));
  const v = (((z - C.south) % C.bay) + C.bay) % C.bay - C.bay / 2, X = Math.min(Math.abs(x), C.half); return C.spring + (X < C.row ? groin(X, C.row, v, C.bay / 2, C.rise) : groin(X - SIDE, WIDE, v, C.bay / 2, C.rise));
}

const LIGHT = /* glsl */`
  vec3 moon(vec3 p){
    if(p.z>-151.){ vec3 g=p+moonDir*(max(0.,26.-p.y)/moonDir.y); return vec3(.50,.70,1.)*smoothstep(3.4,2.5,length(g.xz-vec2(0.,-132.5)))*2.4; }
    vec3 g=p+moonDir*(max(0.,12.-p.y)/moonDir.y); return vec3(.50,.68,1.)*smoothstep(3.5,2.3,length(g.xz-vec2(1.5,-188.))+n2(g.xz)*1.2)*1.7;
  }
  vec3 denLamp(vec3 p){ vec2 q=p.xz-vec2(0.,-132.5); float a=(floor(atan(q.x,q.y)/.5235988)+.5)*.5235988; return vec3(sin(a)*15.9,2.2,cos(a)*15.9-132.5); }
  float glowAt(vec3 p, vec3 n, vec3 at, float k){ vec3 d=at-p; float l=dot(d,d); return max(0.,dot(n,d)/sqrt(l+.01)*.62+.38)*k/(1.+.30*l)*flick(at.x+at.z); }
  vec3 lamps(vec3 p, vec3 n){
    float den=smoothstep(-154.,-148.,p.z); vec3 c=vec3(0.);
    if(den<1.){ float z=clamp(floor((p.z+199.)/8.+.5),0.,5.)*8.-199., e=0.; for(int i=0;i<2;i++) e+=glowAt(p,n,vec3(i==0?-4.7:4.7,2.2,z),4.4);      // candles at the foot of every column
      e+=glowAt(p,n,vec3(p.x<0.?-13.:13.,1.9,clamp(floor((p.z+203.)/8.+.5),0.,6.)*8.-203.),2.6); c+=vec3(1.,.47,.15)*e; }                                // and in every tomb
    if(den>0.) c+=(vec3(.30,.80,.56)*glowAt(p,n,denLamp(p),4.6)+vec3(.10,.30,.26)*glowAt(p,n,vec3(0.,1.2,-132.5),4.)*.6)*den;
    if(p.z>-113.2) c=vec3(1.,.47,.15)*(glowAt(p,n,vec3(-5.2,3.1,-106.),6.)+glowAt(p,n,vec3(5.2,3.1,-106.),6.));      // the far side of the doors, which stands in the lane
    return c;
  }
  vec3 gloom(vec3 p, vec3 n){
    float den=smoothstep(-154.,-148.,p.z), aisle=smoothstep(6.,8.,abs(p.x))*(1.-den);
    vec3 c=mix(vec3(.120,.095,.120),vec3(.120,.145,.215),n.y*.5+.5); c=mix(c,mix(vec3(.070,.100,.110),vec3(.095,.140,.210),n.y*.5+.5),den); c*=1.-.35*aisle;
    c+=vec3(.15,.080,.040)*exp(-max(0.,p.y)*.20)*(1.-den)+vec3(.020,.075,.050)*exp(-max(0.,p.y)*.14)*den; c+=vec3(.05,.08,.13)*den*smoothstep(12.,26.,p.y);
    float hole=exp(-.05*dot(p.xz-vec2(1.5,-188.),p.xz-vec2(1.5,-188.)))*(1.-den); c+=hole*vec3(.10,.15,.24);
    return c*(1.+flash*.7)+flash*vec3(.05,.12,.24)*(den*.6+hole);
  }`;
const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.2+flash*1.5);';
const FLOOR = /* glsl */`
  vec2 q2=wp.xz-vec2(0.,-132.5); float dr=length(q2), da=atan(q2.x,q2.y), worn=n2(wp.xz*3.)*.35+n2(wp.xz*11.)*.2, px=fwidth(dr)+.015, line=0.;
  // rings and a cloud-scroll band inlaid in jade round the lion
  for(int i=0;i<4;i++){ float r=i==0?5.2:i==1?5.6:i==2?8.6:9.; line=max(line,1.-smoothstep(.05,.05+px,abs(dr-r))); }
  float scroll=abs(dr-7.1-.75*sin(da*16.)); line=max(line,(1.-smoothstep(.07,.07+px*2.,scroll))*step(5.6,dr)*step(dr,8.6)); float curl=abs(length(vec2(mod(da*16./6.28318*2.4+.6,2.4)-1.2,dr-7.1))-.35); line=max(line,(1.-smoothstep(.05,.05+px*2.,curl))*step(5.6,dr)*step(dr,8.6));
  vec3 base=diffuseColor.rgb*(.8+.35*n2(wp.xz*.5)); base=mix(base,vec3(.10,.42,.27),line*.85*step(.12,worn)*step(wp.z,-115.)*step(-151.,wp.z));
  float strip=step(wp.z,-151.)*(1.-smoothstep(.03,.06,abs(abs(wp.x)-2.4))); base=mix(base,vec3(.40,.27,.10),strip*.7*step(.13,worn));
  float wet=smoothstep(.56,.70,n2(wp.xz*.27+5.)); base*=1.-.5*wet; reflectedLight.indirectDiffuse+=base*lit*1.25*grime;
  // standing water: candles, jade lamps and the opening overhead upside down
  vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(mix(vec3(0.,1.,0.),N,.05*(1.-wet)+.02))); R.y=max(R.y,.02); float fres=.05+.8*pow(1.-max(0.,-V.y),4.); vec3 refl=vec3(.020,.030,.045);
  if(wp.z<-151.){ float lz=clamp(floor((wp.z+R.z*5.+199.)/8.+.5),0.,5.)*8.-199.; for(int i=0;i<2;i++){ vec3 d=normalize(vec3(i==0?-4.7:4.7,2.0,lz)-wp); refl+=vec3(2.6,1.15,.34)*pow(max(0.,dot(R,d)),200.); } }
  else { vec2 rd=normalize(R.xz+1e-4); float b=dot(q2,rd), t=sqrt(max(0.,252.8-dr*dr+b*b))-b; vec3 d=normalize(denLamp(wp+vec3(rd.x,0.,rd.y)*t)-wp);      // the lamp this ray comes nearest to
    refl+=vec3(.5,2.4,1.3)*pow(max(0.,dot(R,d)),160.); vec3 q=wp+R*(27./R.y); refl+=vec3(.6,.9,1.4)*smoothstep(3.6,2.6,length(q.xz-vec2(0.,-132.5))); }
  reflectedLight.directDiffuse+=refl*fres*(wet*.9+.12);`;

export class Crypt {
  /** Same arguments as Cathedral. spots: where enemies stand, kept clear. */
  constructor(scene, shared, flags, cut, solids, spots) {
    this.shared = { ...shared, moonDir: { value: MOON } }; this.group = new THREE.Group(); scene.add(this.group); this.px = { value: 1 }; this.flames = []; this.panes = []; this.beams = []; this.spots = spots; this.solids = solids;
    const k = new Mason((z) => (z < -180 ? 0 : z < C.north ? 1 : 2)), wall = (tex) => litStone(this.shared, tex, { key: 'crypt', light: LIGHT, shade: SHADE }); this.wood = wall(cut);
    this._vaults(k); this._walls(k); this._den(k); this._furnish(k); for (const m of k.build(this.wood)) this.group.add(m);
    const g = new THREE.PlaneGeometry(44, 98).rotateX(-Math.PI / 2).translate(0, 0, -161), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
    const floor = new THREE.Mesh(g, litStone(this.shared, flags, { key: 'crypt', light: LIGHT, shade: SHADE, ground: FLOOR })); floor.material.color.setRGB(2.3, 2.2, 2.2); floor.receiveShadow = true;
    this.group.add(floor, glassMesh(this.panes, this.shared), flameMesh(this.flames, this.shared, this.px), beamMesh(this.beams, this.shared));
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); this._collide();
  }

  _shaft(k, x, z, y1, r = 0.3) { k.add(column(r * 1.7, [[0, 1.4, 1], [0.4, 1.4, 1], [0.55, 1, 0], [y1 - 0.7, 1, 0], [y1 - 0.1, 1.5, 0.6], [y1 + 0.1, 1.6, 1], [y1 + 0.1, 0, 1]], 6, 24).translate(x, 0, z), PALE, undefined, { box: false }); }

  _vaults(k) {
    for (const z of BAYS) { vault(k, 0, z, C.row, C.bay / 2, C.spring, C.rise, { gone: inHole, n: 14, rib: 0.24 }); for (const s of [-1, 1]) vault(k, s * SIDE, z, WIDE, C.bay / 2, C.spring, C.rise, { n: 10, rib: 0.17, ridge: false }); }
    for (const z of ROWS) for (const s of [-1, 1]) {
      // thick round columns with a broad carved head
      k.add(column(1.0, [[0, 1.55, 1], [0.35, 1.55, 1], [0.45, 1.3, 1], [0.7, 1.3, 1], [0.85, 1, 1], [4.6, 0.96, 1], [4.65, 1.12, 1], [4.8, 1.12, 1], [4.85, 0.98, 1], [5.6, 1.45, 0.2], [5.62, 1.6, 1], [5.95, 1.6, 1], [5.95, 0, 1]], 8, 40).translate(s * C.row, 0, z), PALE, undefined, { box: false });
      this._shaft(k, s * C.half, z, C.spring); this.solids.push([s * C.row, z, 1.6, FAR]);
    }
    for (const z of [C.south, ...ROWS, C.north]) { k.add(sweep(trim(archPoints(0, C.row, C.spring, C.rise, 12), z), 0.36), STONE, undefined, { box: false }); for (const s of [-1, 1]) k.add(sweep(trim(archPoints(s * SIDE, WIDE, C.spring, C.rise, 8), z), 0.28), STONE, undefined, { box: false }); }
    for (const z of BAYS) for (const s of [-1, 1]) k.add(sweep(archPoints(0, C.bay / 2, C.spring, C.rise, 10).map((q) => v3(s * C.row, q.y, z + q.x)), 0.34, v3(1, 0, 0)), STONE, undefined, { box: false });
    // roots hanging through the hole, and the light that comes with them
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832 + rnd(i, 1), r = C.hole[2] * (0.85 + 0.25 * rnd(i, 2)), x = C.hole[0] + Math.cos(a) * r, z = C.hole[1] + Math.sin(a) * r, l = 1.5 + 4 * rnd(i, 3); k.add(sweep(Array.from({ length: 7 }, (_, j) => v3(x + Math.sin(j * 1.3 + i) * 0.22 * j / 3, 13.4 - (l + 1.4) * j / 6, z + Math.cos(j * 1.1 + i * 2) * 0.22 * j / 3)), 0.05 + 0.07 * rnd(i, 4), v3(1, 0, 0), 5), ROOT, undefined, { box: false }); }
    const [x, z] = C.hole; for (const [a, b, c, e] of [[-2.2, -1.2, 2.0, 1.4], [-1.6, 1.8, 1.8, -1.6], [0.2, -2.4, 0.4, 2.4]]) this.beams.push({ a: v3(x + a, 12.6, z + b), b: v3(x + c, 12.6, z + e), dir: MOON, len: 12.9, c: [0.34, 0.46, 0.74] });
  }

  _walls(k) {
    // outer walls: in each bay a tomb under an arch, and a small window high up
    const tomb = { a: 2.3, y: 0.7, spring: 1.9, rise: 2.5 }, win = { a: 0.62, y: 7.0, spring: 8.8, rise: 1.2 };
    for (const s of [-1, 1]) for (const z of BAYS) {
      const F = frame(s * C.half, z, s * Math.PI / 2); k.add(slab(-4, 4, 0, 12.7, [opening(0, tomb, 8), opening(0, win, 5)], 0.8), STONE, F); k.add(sweep(trim(opening(0, tomb, 8), 0), 0.17), PALE, F, { box: false }); k.add(sweep(trim(opening(0, { ...tomb, a: 2.6, rise: 2.85 }, 8), -0.06), 0.10), GOLD, F, { box: false }); k.add(sweep(trim(opening(0, win, 5), 0), 0.12), PALE, F, { box: false });
      k.add(new THREE.PlaneGeometry(4.8, 4.2).rotateY(Math.PI).translate(0, 2.7, 1.7), DARK, F); for (const q of [-1, 1]) k.add(new THREE.PlaneGeometry(1.8, 4.2).rotateY(-q * Math.PI / 2).translate(q * 2.35, 2.7, 0.8), DARK, F);
      k.add(new THREE.BoxGeometry(4.7, 0.3, 1.8).translate(0, 0.62, 0.8), PALE, F); k.add(new THREE.BoxGeometry(3.2, 0.7, 1.0).translate(0, 1.1, 0.95), STONE, F); k.add(new THREE.BoxGeometry(3.5, 0.16, 1.2).translate(0, 1.52, 0.95), PALE, F);
      k.add(new THREE.CapsuleGeometry(0.26, 1.7, 3, 8).rotateZ(Math.PI / 2).translate(0.1, 1.72, 0.95), PALE, F); k.add(new THREE.SphereGeometry(0.21, 8, 6).translate(-1.25, 1.8, 0.95), PALE, F); k.add(new THREE.BoxGeometry(0.12, 0.10, 1.0).translate(0.35, 1.98, 0.75), PALE, F);      // someone lying in stone
      for (let i = 0; i < 4; i++) { const u = [-2.0, -1.75, 1.8, 2.05][i], h = 0.2 + 0.25 * rnd(i + z, s + 3), q = v3(u, 0.78, 0.25 + 0.2 * (i % 2)).applyMatrix4(F); k.add(new THREE.CylinderGeometry(0.055, 0.065, h, 7).translate(q.x, q.y + h / 2, q.z), WAX); this.flames.push([q.x, q.y + h + 0.09, q.z, 1]); }
      this.panes.push({ geo: new THREE.PlaneGeometry(1.24, 3.0).translate(0, 8.5, 0), F, region: GLASS.tall, d: 0.4, glow: 1.0 }); if (s > 0) this.beams.push({ a: v3(13.8, 9.2, z - 0.6), b: v3(13.8, 8.6, z + 0.6), dir: v3(0.62, 0.76, -0.2).normalize(), len: 10.5, c: [0.20, 0.22, 0.50] });
      k.add(new THREE.BoxGeometry(8, 0.22, 0.4).translate(0, 4.95, 0), PALE, F);
    }
    // south end: three lancets over an altar
    const S = frame(0, C.south, Math.PI), lights = [[-2.9, 1.05, 8.2], [0, 1.25, 9.4], [2.9, 1.05, 8.2]], hole = ([u, a, top]) => [u, { a, y: 3.0, spring: top - 2.2, rise: 2.2 }]; k.add(slab(-15, 15, 0, 12.7, lights.map((l) => { const [u, w] = hole(l); return opening(u, w, 7); }), 1.0), STONE, S);
    for (const l of lights) { const [u, w] = hole(l), top = w.spring + w.rise; k.add(sweep(trim(opening(u, w, 7), 0), 0.17), GOLD, S, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, top - w.y).translate(u, (top + w.y) / 2, 0), F: S, region: GLASS.tall, d: 0.5, glow: 1.5 }); }
    for (const s of [-1, 1]) { k.add(slab(s * SIDE - 2.6, s * SIDE + 2.6, 0, 6.8, [], 0.3, { u: s * SIDE, a: 1.6, spring: 2.6, rise: 2.4 }).translate(0, 0, -0.3), STONE, S); k.add(new THREE.PlaneGeometry(3.4, 5.2).rotateY(Math.PI).translate(s * SIDE, 2.6, -0.02), DARK, S); }
    k.add(new THREE.BoxGeometry(5.0, 0.25, 2.0).translate(0, 0.12, C.south + 1.0), STONE); k.add(new THREE.BoxGeometry(3.2, 1.0, 0.9).translate(0, 0.7, C.south + 0.8), DARK); k.add(new THREE.BoxGeometry(3.6, 0.15, 1.2).translate(0, 1.26, C.south + 0.8), GOLD); for (const x of [-1.4, -1.05, 1.05, 1.4]) { k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 7).translate(x, 1.58, C.south + 0.8), WAX); this.flames.push([x, 1.92, C.south + 0.8, 1.1]); }
    // north end: the arch into the den
    const N = frame(0, C.north, 0), A = C.arch; k.add(slab(-15, 15, 0, 12.7, [], 0.8, { u: 0, ...A }), STONE, N); for (let i = 0; i < 3; i++) k.add(sweep([v3(-A.a - i * 0.4, 0, -i * 0.12), ...trim(archPoints(0, A.a + i * 0.4, A.spring, A.rise + i * 0.45), -i * 0.12), v3(A.a + i * 0.4, 0, -i * 0.12)], 0.22), i % 2 ? GOLD : PALE, N, { box: false });
    for (const s of [-1, 1]) { k.add(slab(s * SIDE - 2.6, s * SIDE + 2.6, 0, 6.8, [], 0.3, { u: s * SIDE, a: 1.6, spring: 2.6, rise: 2.4 }).translate(0, 0, -0.3), STONE, N); k.add(new THREE.PlaneGeometry(3.4, 5.2).rotateY(Math.PI).translate(s * SIDE, 2.6, -0.02), DARK, N); }
  }

  /** The lion's den. */
  _den(k) {
    const half = D.r * Math.tan(Math.PI / 12), niche = { a: 1.9, y: 0.5, spring: 4.2, rise: 3.4 }, light = { a: 0.75, y: 9.2, spring: 11.0, rise: 1.4 }, at = (a, r, y = 0) => v3(D.x + Math.sin(a) * r, y, D.z + Math.cos(a) * r);
    for (let i = 0; i < 12; i++) {
      const th = i * Math.PI / 6, c = Math.cos(th), s = Math.sin(th), F = frame(s * D.r, D.z + c * D.r, th), way = i === 0 ? { u: 0, ...C.door } : i === 6 ? { u: 0, ...C.arch } : null, deep = i === 0 ? 1.9 : 0.72;
      k.add(slab(-half - 0.25, half + 0.25, 0, 17.5, way ? [opening(0, { ...light, y: 11.2, spring: 12.4 }, 5)] : [opening(0, niche, 8), opening(0, light, 5)], deep, way), STONE, F);
      const lamp = way ? { ...light, y: 11.2, spring: 12.4 } : light, top = lamp.spring + lamp.rise; k.add(sweep(trim(opening(0, lamp, 5), 0), 0.13), PALE, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(1.5, top - lamp.y).translate(0, (top + lamp.y) / 2, 0), F, region: GLASS.tall, d: 0.4, glow: 1.1 });
      if (way) for (let j = 0; j < 4; j++) k.add(sweep([v3(-way.a - j * 0.34, 0, -j * 0.12), ...trim(archPoints(0, way.a + j * 0.34, way.spring, way.rise + j * 0.42), -j * 0.12), v3(way.a + j * 0.34, 0, -j * 0.12)], 0.2), j % 2 ? GOLD : PALE, F, { box: false });
      else {
        k.add(sweep(trim(opening(0, niche, 8), 0), 0.2), PALE, F, { box: false }); k.add(sweep(trim(opening(0, { ...niche, a: 2.25, rise: 3.85 }, 8), -0.08), 0.11), GOLD, F, { box: false }); k.add(new THREE.PlaneGeometry(4.2, 7.8).rotateY(Math.PI).translate(0, 4.3, 0.7), [0.10, 0.17, 0.15], F); k.add(new THREE.BoxGeometry(4.4, 0.24, 0.9).translate(0, 0.45, 0.2), PALE, F);
        // a tall jade urn in each niche
        const J = [0.30, 0.52, 0.42], urn = [[0, 0], [0.62, 0], [0.62, 0.14], [0.42, 0.24], [0.24, 0.42], [0.30, 0.56], [0.62, 1.0], [0.78, 1.55], [0.74, 2.0], [0.50, 2.4], [0.30, 2.6], [0.30, 2.85], [0.44, 3.0], [0.44, 3.08], [0.30, 3.2], [0.12, 3.42], [0.15, 3.56], [0, 3.66]].map((p) => new THREE.Vector2(...p));
        k.add(new THREE.CylinderGeometry(0.8, 0.9, 0.5, 8).translate(0, 0.8, 0.12), STONE, F); k.add(new THREE.LatheGeometry(urn, 20).translate(0, 1.05, 0.12), J, F, { scale: 0.02 }); for (const y of [2.05, 3.05]) k.add(new THREE.TorusGeometry(y > 3 ? 0.76 : 0.64, 0.05, 6, 24).rotateX(Math.PI / 2).translate(0, y, 0.12), GOLD, F, { scale: 0.02 });
        for (const q of [-1, 1]) { const p = v3(q * 1.35, 0.57, 0.1).applyMatrix4(F); k.add(new THREE.CylinderGeometry(0.06, 0.07, 0.34, 7).translate(p.x, p.y + 0.17, p.z), WAX); this.flames.push([p.x, p.y + 0.43, p.z, 1.2, 2]); }
      }
      k.add(new THREE.BoxGeometry(half * 2, 0.3, 0.5).translate(0, 8.75, 0), i === 0 || i === 6 ? DARK : GOLD, way ? F.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.75, 0)) : F);
      const shell = web((u, v) => { const d = D.eye + 0.2 + (D.r - D.eye - 0.2) * Math.min(1, v), S = (u * 2 - 1) * half * d / D.r; return v3(s * d + c * S, dome(Math.hypot(d, S)), D.z + c * d - s * S); }, 8, 14), w = shell.attributes.uv; for (let q = 0; q < w.count; q++) { const v = Math.floor(q / 9) / 14, d = D.eye + (D.r - D.eye) * v; w.setXY(q, ((q % 9) / 4 - 1) * half * d / D.r, Math.acos(Math.min(1, d / CORNER)) * CORNER); }
      k.add(shell, STONE, undefined, { box: false });      // courses of stone run round the dome
      const a = LAMPS[i]; this._pillar(k, a, at);
    }
    // the eye of the dome, and the moonlight through it
    const ring = (r, y, n = 48) => Array.from({ length: n + 1 }, (_, i) => at(i / n * 6.2832, r, y)); k.add(sweep(ring(D.eye + 0.2, dome(D.eye) - 0.05), 0.42, v3(0, 1, 0.01), 8), GOLD, undefined, { box: false }); for (const r of [7.5, 12]) k.add(sweep(ring(r, dome(r) - 0.05), 0.24, v3(0, 1, 0.01)), PALE, undefined, { box: false });
    const drum = new THREE.CylinderGeometry(D.eye + 0.25, D.eye + 0.25, 3.5, 32, 1, true); drum.scale(-1, 1, 1); k.add(drum.translate(D.x, dome(D.eye) + 1.7, D.z), PALE);
    const y = dome(D.eye); for (let i = 0; i < 4; i++) { const q = i * Math.PI / 4; this.beams.push({ a: at(q, 2.7, y), b: at(q + Math.PI, 2.7, y), dir: MOON, len: y / MOON.y, c: [0.30, 0.46, 0.62] }); }
  }

  _pillar(k, a, at) {
    this._shaft(k, at(a, CORNER - 0.35).x, at(a, CORNER - 0.35).z, D.spring, 0.42); k.add(sweep(Array.from({ length: 13 }, (_, j) => { const r = D.eye + (CORNER - D.eye) * Math.cos(j / 12 * Math.PI / 2); return at(a, r, dome(r) - 0.08); }), 0.28, v3(Math.cos(a), 0, -Math.sin(a))), PALE, undefined, { box: false });
    // a jade lamp at the foot of each
    const p = at(a, 15.9); k.add(new THREE.CylinderGeometry(0.09, 0.16, 1.7, 8).translate(p.x, 0.85, p.z), IRON); k.add(new THREE.CylinderGeometry(0.5, 0.18, 0.3, 10).translate(p.x, 1.8, p.z), IRON); k.add(new THREE.CylinderGeometry(0.34, 0.44, 0.18, 8).translate(p.x, 0.09, p.z), IRON); for (let i = 0; i < 3; i++) this.flames.push([p.x + Math.cos(i * 2.1) * 0.18, 2.12 + (i % 2) * 0.1, p.z + Math.sin(i * 2.1) * 0.18, 3.4, 2]); this.solids.push([p.x, p.z, 1.0, 2.6]);
  }

  _furnish(k) {
    const clear = (x, z, r) => this.spots.every(([a, b]) => Math.hypot(a - x, b - z) > r + 1.8), put = (x, y, z, h, r) => { k.add(new THREE.CylinderGeometry(r * 0.9, r, h, 7).translate(x, y + h / 2, z), WAX); this.flames.push([x, y + h + 0.09, z, 1]); }; let n = 1;
    for (const z of ROWS) for (const s of [-1, 1]) {
      const x = s * 4.7; n++; k.add(new THREE.CylinderGeometry(0.05, 0.07, 1.6, 6).translate(x, 0.8, z), IRON); k.add(new THREE.CylinderGeometry(0.46, 0.12, 0.14, 10).translate(x, 1.6, z), IRON); k.add(new THREE.ConeGeometry(0.36, 0.25, 6).translate(x, 0.1, z), IRON);
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + n, r = i ? 0.33 : 0; put(x + Math.cos(a) * r, 1.66, z + Math.sin(a) * r, 0.22 + rnd(n, i) * 0.35, 0.055); } for (let i = 0; i < 4; i++) { const a = i * 1.57 + n * 2, r = 0.45 + rnd(n, i + 9) * 0.35; put(x + Math.cos(a) * r, 0, z + Math.sin(a) * r, 0.16 + rnd(n, i + 20) * 0.35, 0.07); }
      this.solids.push([x, z, 0.95, 2.4]);
    }
    // stone coffins down the side aisles, some with the lid pushed off
    BAYS.forEach((z, i) => { for (const s of [-1, 1]) { const x = s * (SIDE - 0.2), q = i * 2 + (s > 0); if (rnd(q, 60) < 0.25 || !clear(x, z, 2)) continue; const F = new THREE.Matrix4().makeRotationY((rnd(q, 61) - 0.5) * 0.2).setPosition(x, 0, z), open = rnd(q, 62) > 0.5; k.add(new THREE.BoxGeometry(1.5, 0.22, 2.9).translate(0, 0.11, 0), DARK, F); for (const o of [-1, 1]) { k.add(new THREE.BoxGeometry(0.16, 0.8, 2.5).translate(o * 0.52, 0.6, 0), STONE, F); k.add(new THREE.BoxGeometry(1.2, 0.8, 0.16).translate(0, 0.6, o * 1.17), STONE, F); } k.add(new THREE.BoxGeometry(0.9, 0.1, 2.2).translate(0, 0.35, 0), [0.04, 0.04, 0.05], F);
      const lid = new THREE.BoxGeometry(1.35, 0.17, 2.7); if (open) lid.rotateY(0.35).rotateZ(-0.28 * s).translate(-s * 0.55, 0.98, 0.2); else lid.translate(0, 1.08, 0); k.add(lid, PALE, F); this.solids.boxes.push([x - 1.0, x + 1.0, 0, 1.25, z - 1.6, z + 1.6]); } });
    // skulls piled against the end walls
    for (const [X, z, y] of [[-SIDE, C.south + 0.7, 0], [SIDE, C.south + 0.7, 0], [-SIDE, C.north - 0.7, 0], [SIDE, C.north - 0.7, 0]]) for (let r = 0; r < 4; r++) for (let i = 0; i < 9 - r * 2; i++) { const x = X + (i - (8 - r * 2) / 2) * 0.36 + rnd(i, r + z) * 0.05; k.add(new THREE.SphereGeometry(0.17, 7, 6).scale(0.9, 1, 1.1).translate(x, y + 0.16 + r * 0.27, z), BONE); for (const e of [-1, 1]) k.add(new THREE.SphereGeometry(0.045, 5, 4).translate(x + e * 0.065, y + 0.17 + r * 0.27, z + (z < -180 ? 0.16 : -0.16)), DARK); }
    // what fell in with the roof
    const rock = (q) => { const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const w = Math.sin(p.getX(i) * 9 + q) * Math.cos(p.getY(i) * 7 + p.getZ(i) * 11 + q) * 0.13; p.setXYZ(i, p.getX(i) * (1 + w), p.getY(i) * (1 - w), p.getZ(i) * (1 + w * 0.6)); } g.computeVertexNormals(); return g; }, o = new THREE.Object3D();
    this.heap = [4.0, -189.6, 1.5]; for (let i = 0; i < 60; i++) { const near = i < 24, a = i * 2.4, d = near ? this.heap[2] * Math.sqrt(i / 24) : 0, x = near ? this.heap[0] + Math.cos(a) * d : C.hole[0] + (rnd(i, 1) - 0.5) * 9, z = near ? this.heap[1] + Math.sin(a) * d : C.hole[1] + (rnd(i, 2) - 0.5) * 10, s = near ? 0.3 + 0.8 * rnd(i, 5) * (1.15 - d / 1.7) : 0.06 + 0.2 * rnd(i, 3) ** 2; o.position.set(x, s * 0.28, z); o.rotation.set(rnd(i, 7) * 3, rnd(i, 8) * 6, rnd(i, 9) * 3); o.scale.set(s * 1.3, s * 0.8, s); o.updateMatrix(); k.add(rock(i), i % 3 ? STONE : PALE, o.matrix); }
    this.solids.push([this.heap[0], this.heap[1], this.heap[2] + 0.4, 0.9]);
  }

  _collide() {
    const B = this.solids.boxes, A = C.arch, steps = 4;
    const over = (w, z0, z1) => { for (const s of [-1, 1]) for (let i = 0; i < steps; i++) { const u0 = w.a * i / steps, u1 = w.a * (i + 1) / steps; B.push([Math.min(s * u0, s * u1), Math.max(s * u0, s * u1), w.spring + arc(u1, w.a, w.rise), FAR, z0, z1]); } };
    for (const s of [-1, 1]) { const add = (a, b, z0, z1) => B.push([...(s > 0 ? [a, b] : [-b, -a]), 0, FAR, z0, z1]); add(C.half, FAR, C.south - 2, C.north); add(A.a, FAR, C.north, D.z - D.r); add(C.door.a, FAR, D.z + D.r, -113.6); }
    over(A, C.north, D.z - D.r); over(C.door, D.z + D.r, -113.6); B.push([-FAR, FAR, 0, FAR, C.south - 4, C.south], [-2.6, 2.6, 0, 1.6, C.south, C.south + 2]);
    this.solids.rooms.push({ z0: D.z - D.r, z1: D.z + D.r, x: D.x, z: D.z, planes: Array.from({ length: 12 }, (_, i) => i).filter((i) => i % 6).map((i) => [Math.sin(i * Math.PI / 6), Math.cos(i * Math.PI / 6), D.r]) });
  }
}

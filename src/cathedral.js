import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc, GLASS, glassTexture, bannerTexture } from './glass.js';

/**
 * The cathedral, in metres. It runs along z: west door, five nave bays, crossing with two transepts, choir, five-sided apse.
 * Nothing here casts a real shadow. The stone shader works out candlelight, moonlight through the windows and the open roof from position alone.
 */
export const PLAN = {
  half: 13, aisle: 21.5, west: -16, bay: 12, cross0: 44, cross1: 68, arm: 37, apse: 80, inradius: 12.364,
  wall: 1.5, spring: 17, rise: 17,                                        // the main vault
  arcade: { a: 4.7, spring: 6, rise: 6.5 }, low: { spring: 6.5, rise: 6 }, // the arches to the aisles, and the aisle vault
  breach: [5.5, 27, 5.2],                                                 // a hole in the nave vault: x, z, radius
};
const P = PLAN, TOP = P.spring + P.rise, NAVE = [0, 1, 2, 3, 4].map((i) => P.west + P.bay * (i + 0.5)), PIERS = [-4, 8, 20, 32];
export const MOON = new THREE.Vector3(0.60, 0.80, -0.12).normalize();
const WIN = { nave: { a: 3.4, y: 17.5, spring: 23, rise: 7 }, tall: { a: 2.6, y: 6, spring: 20.5, rise: 5.5 }, aisle: { a: 1.7, y: 3, spring: 6.6, rise: 3.2 } }, ROSE = { y: 21, r: 6.4 };
const rnd = (i, k = 0) => { const s = Math.sin(i * 91.7 + k * 47.3 + 3.1) * 43758.5453; return s - Math.floor(s); };
const STONE = [0.50, 0.49, 0.55], PALE = [0.68, 0.65, 0.66], DARK = [0.20, 0.20, 0.25], GOLD = [0.95, 0.62, 0.22], IRON = [0.09, 0.09, 0.11], WOOD = [0.24, 0.13, 0.08], WAX = [1.1, 0.95, 0.70];

// ---------------------------------------------------------------- pieces
const groin = (u, a, v, b, rise) => Math.max(arc(u, a, rise), arc(v, b, rise));
const inBreach = (x, z) => Math.hypot(x - P.breach[0], z - P.breach[1]) < P.breach[2] + 0.9 * Math.sin(Math.atan2(z - P.breach[1], x - P.breach[0]) * 5) + 0.5 * Math.sin(x * 3 + z * 2);
const openCrossing = (x, z) => Math.hypot(x, z - 56) < 12.4 + 1.2 * Math.sin(Math.atan2(z - 56, x) * 7) + 0.6 * Math.sin(x * 2.3 + z * 1.7);
const inArmGap = (x, z) => Math.hypot((x - 27) * 0.9, z - 58) < 6.6 + 1.0 * Math.sin(Math.atan2(z - 58, x - 27) * 6);

/** Underside of the building above a point; the crossing is open to the sky. */
export function ceilingAt(x, z) {
  const X = Math.abs(x);
  if (z > P.cross0 && z < P.cross1) return X < P.half + P.wall ? 60 : P.spring + groin(X - 25.7, 11.3, z - 56, 12, P.rise);
  if (z >= P.apse) { const r = Math.hypot(x, z - P.apse); return P.spring + arc(Math.min(r, 13), 13, P.rise) + 1.5; }
  const v = ((z - P.west) % P.bay + P.bay) % P.bay - P.bay / 2;
  return X > P.half + P.wall ? P.low.spring + groin(X - 18, 3.5, v, 6, P.low.rise) : P.spring + groin(Math.min(X, 13), 13, v, 6, P.rise);
}

/** Gathers coloured pieces and merges them by zone, so whole parts of the building can be skipped when out of view. */
class Mason {
  constructor() { this.zones = new Map(); this.m = new THREE.Matrix4(); }

  add(geo, colour, m = this.m.identity(), { box = true, scale = 0.25 } = {}) {
    const g = geo.index ? geo : geo.clone(); g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, N = p.count;
    if (!g.index) g.setIndex([...Array(N).keys()]);
    const uv = new Float32Array(N * 2), col = new Float32Array(N * 3); let z = 0;
    for (let i = 0; i < N; i++) {
      const x = p.getX(i), y = p.getY(i), w = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); z += w;
      if (box) { if (ay > ax && ay > az) uv.set([x * scale, w * scale], i * 2); else uv.set([(ax > az ? w : x) * scale, y * scale], i * 2); } else uv.set([g.attributes.uv.getX(i) * scale, g.attributes.uv.getY(i) * scale], i * 2);
      col.set(colour, i * 3);
    }
    z /= N; const zone = z < 14 ? 0 : z < P.cross0 ? 1 : z < P.cross1 + 1 ? 2 : 3, out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(p.array, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(n.array, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex([...g.index.array]);
    if (!this.zones.has(zone)) this.zones.set(zone, []); this.zones.get(zone).push(out);
  }

  build(mat) { return [...this.zones.values()].map((list) => { const m = new THREE.Mesh(mergeGeometries(list), mat); m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); return m; }); }
}

/** A wall's own frame: u runs along it, y up, depth away from the room. */
const frame = (x, z, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
const archPoints = (u, a, y, rise, n = 10) => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = -a * Math.cos(i / (n * 2) * Math.PI); return new THREE.Vector2(u + t, y + arc(t, a, rise)); });
const opening = (u, w, n) => [new THREE.Vector2(u - w.a, w.y), ...archPoints(u, w.a, w.spring, w.rise, n), new THREE.Vector2(u + w.a, w.y)];

/** A slab of wall from u0 to u1 with openings cut through it. */
function slab(u0, u1, y0, y1, holes, depth, door = null) {
  const s = new THREE.Shape(); s.moveTo(u0, y0); if (door) for (const q of [new THREE.Vector2(door.u - door.a, y0), ...archPoints(door.u, door.a, door.spring, door.rise), new THREE.Vector2(door.u + door.a, y0)]) s.lineTo(q.x, q.y);
  s.lineTo(u1, y0); s.lineTo(u1, y1); s.lineTo(u0, y1); s.closePath(); for (const h of holes) s.holes.push(new THREE.Path(h));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Round moulding along a line of points; `side` is any direction roughly across the line. */
function sweep(pts, r, side = new THREE.Vector3(0, 0, 1), sides = 6, squash = 1) {
  const pos = [], nor = [], uv = [], idx = [], t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); let len = 0;
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); a.crossVectors(t, side).normalize(); b.crossVectors(t, a); if (i) len += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) { const q = j / sides * 6.2832, c = Math.cos(q), s = Math.sin(q); nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s); pos.push(p.x + (a.x * c + b.x * s * squash) * r, p.y + (a.y * c + b.y * s * squash) * r, p.z + (a.z * c + b.z * s * squash) * r); uv.push(j / sides * r * 6, len); }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const k = i * (sides + 1) + j, l = k + sides + 1; idx.push(k, k + 1, l, k + 1, l + 1, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const trim = (points, d) => points.map((q) => v3(q.x, q.y, d));

/** Clustered column: rings are [height, size]; lobes are the shafts round it. */
function column(r, rings, lobes = 8, seg = 48) {
  const pos = [], uv = [], idx = [];
  rings.forEach(([y, s, round = 0]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, k = 0.80 + 0.20 * Math.pow(Math.abs(Math.cos(a * lobes / 2)), 0.7), q = r * s * (k + (1 - k) * round); pos.push(Math.cos(a) * q, y, Math.sin(a) * q); uv.push(a * r, y); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const k = j * (seg + 1) + i, l = k + seg + 1; idx.push(k, l, k + 1, k + 1, l, l + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const pierRings = (h) => [[0, 1.55, 1], [0.45, 1.55, 1], [0.55, 1.32, 1], [0.8, 1.32, 1], [1.0, 1, 0], [h - 0.75, 1, 0], [h - 0.72, 1.14, 1], [h - 0.6, 1.14, 1], [h - 0.55, 1.02, 0.2], [h - 0.1, 1.22, 0.7], [h - 0.08, 1.32, 1], [h + 0.12, 1.32, 1], [h + 0.12, 0, 1]];

/** Underside of a vault: `at(u, v)` gives a point for u, v in 0..1; cells where `gone` says so are left out. */
function web(at, nu, nv, gone = null) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(p.x, p.z + p.y); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, l = k + nu + 1; if (gone) { const c = at((i + 0.5) / nu, (j + 0.5) / nv); if (gone(c.x, c.z)) continue; } idx.push(k, k + 1, l, k + 1, l + 1, l); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Ribbed groin vault over a rectangle centred at (x, z). */
function vault(k, x, z, a, b, spring, rise, { gone = null, n = 14, rib = 0.24, ridge = true } = {}) {
  k.add(web((u, v) => { const X = (u * 2 - 1) * a, Z = (v * 2 - 1) * b; return v3(x + X, spring + groin(X, a, Z, b, rise), z + Z); }, n, n, gone), PALE, undefined, { box: false });
  const keep = (pts, side, r) => { let run = []; const flush = () => { if (run.length > 1) k.add(sweep(run, r, side), STONE, undefined, { box: false }); run = []; }; for (const p of pts) if (gone?.(p.x, p.z)) flush(); else run.push(p); flush(); };
  const at = (w, h) => { const c = (rise * rise - w * w) / (2 * w); return Math.sqrt(Math.max(0, (w + c) ** 2 - h * h)) - c; };
  for (const s of [-1, 1]) keep(Array.from({ length: 33 }, (_, i) => { const t = i / 16 - 1, h = rise * Math.sin((1 - Math.abs(t)) * Math.PI / 2), q = Math.sign(t); return v3(x + q * at(a, h), spring + h - 0.05, z + s * q * at(b, h)); }), v3(b, 0, -s * a).normalize(), rib);
  if (ridge) { const line = (p, q) => Array.from({ length: 17 }, (_, i) => p.clone().lerp(q, i / 16)), y = spring + rise - 0.04; keep(line(v3(x - a, y, z), v3(x + a, y, z)), v3(0, 0, 1), rib * 0.7); keep(line(v3(x, y, z - b), v3(x, y, z + b)), v3(1, 0, 0), rib * 0.7); if (!gone?.(x, z)) k.add(new THREE.CylinderGeometry(rib * 3, rib * 2.2, 0.5, 12).translate(x, y - 0.1, z), GOLD); }
}

// ---------------------------------------------------------------- the shader every stone shares
const LIGHT = /* glsl */`
  uniform sampler2D panes; uniform float time, flash; uniform vec3 moonDir; varying vec3 wp; varying vec3 wn;
  float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); }
  float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float bayZ(float z){ return mod(z+16.,12.)-6.; }
  vec3 naveGlass(float z, float y, float lod){ vec2 q=vec2((bayZ(z)+3.4)/6.8,(y-17.5)/12.5); return any(greaterThan(abs(q-.5),vec2(.5)))?vec3(0.):textureLod(panes,vec2(q.x/3.,q.y),lod).rgb; }
  // moonlight reaching a point: coloured through the glass, white through the broken roof
  vec3 moon(vec3 p){
    vec3 c=vec3(0.);
    if(p.z>44.&&p.z<68.){
      if(p.x>14.5){ float t=(37.-p.x)/moonDir.x; vec3 q=p+moonDir*t; float r=length(vec2(q.y-21.,q.z-56.)); c+=vec3(.50,.68,1.)*smoothstep(6.6,6.1,r);
        vec3 g=p+moonDir*(max(0.,31.-p.y)/moonDir.y); c+=vec3(.50,.68,1.)*smoothstep(7.4,6.,length(vec2((g.x-27.)*.9,g.z-58.))+n2(g.xz)*.9); }
      else { vec3 q=p+moonDir*(max(0.,33.-p.y)/moonDir.y); c+=vec3(.50,.68,1.)*smoothstep(12.8,11.6,length(vec2(q.x,q.z-56.))+(n2(q.xz*.9)-.5)*2.); }
    } else if(abs(p.x)<14.5&&p.x>-14.){
      vec3 q=p+moonDir*max(0.,(13.-p.x)/moonDir.x); if(q.z<44.||(q.z>68.&&q.z<80.)) c+=naveGlass(q.z,q.y,2.5)*3.4;
      vec3 g=p+moonDir*(max(0.,30.-p.y)/moonDir.y); c+=vec3(.50,.68,1.)*smoothstep(6.,4.6,length(g.xz-vec2(5.5,27.))+n2(g.xz)*1.4);
    }
    return c;
  }
  float candleAt(float z){ float k=floor((z+16.)/12.+.5); k=clamp(k,0.,8.); if(k>5.5&&k<6.5) k=z<56.?5.:7.; return -16.+12.*k; }
  float flick(float id){ return .86+.09*sin(time*7.3+id*3.1)+.07*sin(time*13.1+id*1.7); }
  vec3 candles(vec3 p, vec3 n){
    float z=candleAt(p.z), e=0.; for(int i=0;i<2;i++){ float s=i==0?-1.:1.; vec3 d=vec3(s*11.5,2.3,z)-p; float l=dot(d,d); e+=max(0.,dot(n,d)/sqrt(l+.01)*.62+.38)/(1.+.30*l)*flick(z+s); }
    return vec3(1.,.47,.15)*e*4.6;
  }
  // light bounced round the hall: cold from the sky, warm off the candlelit floor, dim in the aisles
  vec3 hall(vec3 p, vec3 n){
    float aisle=(p.z<44.&&abs(p.x)>14.2)?1.:0., open=smoothstep(26.,8.,length(vec2(p.x*.8,p.z-56.)));
    vec3 c=mix(vec3(.155,.125,.190),vec3(.205,.260,.420),n.y*.5+.5); c*=mix(1.,.62,aisle); c+=open*vec3(.10,.16,.26)*(.7+.5*n.y);
    c+=vec3(.16,.09,.05)*exp(-max(0.,p.y)*.14)*(1.-aisle*.4); c+=vec3(.06,.08,.20)*smoothstep(12.,24.,p.y)*(1.-open);
    c+=smoothstep(70.,92.,p.z)*vec3(.16,.10,.26);
    return c*(1.+flash*1.5)+flash*vec3(.05,.12,.24);
  }`;
const SHADE = /* glsl */`
  vec3 geometryPosition=-vViewPosition, geometryNormal=normal, geometryViewDir=normalize(vViewPosition), geometryClearcoatNormal=vec3(0.);
  IncidentLight directLight;
  #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointLightInfo( pointLights[ i ], geometryPosition, directLight ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    #pragma unroll_loop_end
  #endif
  vec3 N=inverseTransformDirection(normal,viewMatrix); float grime=.72+.56*n2(wp.xz*.35+wp.y*.4)*n2(vec2(wp.x+wp.z,wp.y)*1.3+4.)*1.5;
  vec3 lit=hall(wp,N)+candles(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash*1.6);
`;

function stoneMaterial(shared, textures, floor = false) {
  const m = new THREE.MeshLambertMaterial({ ...textures, vertexColors: !floor, side: THREE.FrontSide });
  m.normalScale.setScalar(0.5);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 wn;', '').replace('#include <common>', `#include <common>\n${LIGHT.replace('varying vec3 wn;', '')}`)
      .replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <lights_fragment_begin>', SHADE + (floor ? `
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow ds=directionalLightShadows[0]; float shade=getShadow(directionalShadowMap[0],ds.shadowMapSize,ds.shadowIntensity,ds.shadowBias,ds.shadowRadius,vDirectionalShadowCoord[0]); lit*=mix(.42,1.,shade);
        #endif
        // a worn carpet up the nave, and an inlaid star where the boss is fought
        float worn=n2(wp.xz*3.)*.35+n2(wp.xz*11.)*.2, cx=abs(wp.x)+worn*.22, inNave=step(-13.,wp.z)*smoothstep(43.,42.,wp.z+worn*3.); float rug=smoothstep(2.62,2.56,cx)*inNave*step(.13,worn);
        vec3 dye=mix(vec3(.105,.020,.055),vec3(.34,.19,.05),smoothstep(2.06,2.10,cx)*smoothstep(2.34,2.30,cx)); vec3 base=mix(diffuseColor.rgb,dye*(.7+.9*n2(wp.xz*vec2(26.,9.))),rug);
        vec2 sp=wp.xz-vec2(0.,56.); float sr=length(sp), sa=atan(sp.x,sp.y), px=fwidth(sr)+.015; float line=0.; for(int i=0;i<4;i++){ float R=i==0?3.:i==1?3.35:i==2?9.6:10.1; line=max(line,1.-smoothstep(.04,.04+px,abs(sr-R))); }
        float ray=abs(fract(sa*8./6.28318+.5)-.5)*6.28318/8.*sr, w=.75*smoothstep(9.6,3.35,sr); line=max(line,(1.-smoothstep(.04,.04+px,abs(ray-w)))*step(3.35,sr)*step(sr,9.6));
        base=mix(base,vec3(.42,.27,.09),line*.8*step(.10,worn));
        reflectedLight.indirectDiffuse+=base*lit*1.25*grime;
        // polish: the windows, the sky and the nearest candles seen again in the floor
        vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(mix(vec3(0.,1.,0.),N,.10))); R.y=max(R.y,.02); float wet=smoothstep(.35,.75,n2(wp.xz*.22+3.))*.75+.25, fres=.05+.75*pow(1.-max(0.,-V.y),4.); vec3 refl=vec3(0.);
        if(wp.z<44.||wp.z>68.){ vec3 q=wp+R*((sign(R.x)*13.-wp.x)/(abs(R.x)<.001?.001:R.x)); if(abs(wp.x)<13.&&(q.z<44.&&q.z>-16.||q.z>68.&&q.z<80.)) refl+=naveGlass(q.z,q.y,3.)*1.5; }
        if(R.z>.05){ vec3 q=wp+R*((91.-wp.z)/R.z); float a=abs(q.x), k=a<3.6?0.:7.4; vec2 g=vec2((a-k)/(k<1.?5.2:4.2)+.5,(q.y-6.)/20.); if(all(lessThan(abs(g-.5),vec2(.5)))) refl+=textureLod(panes,vec2((2.+g.x)/6.,g.y),3.).rgb*2.2; }
        if(R.z<-.05){ vec3 q=wp+R*((-16.-wp.z)/R.z); vec2 g=vec2(-q.x,q.y-21.)/12.8+.5; if(all(lessThan(abs(g-.5),vec2(.5)))) refl+=textureLod(panes,vec2(.5+g.x*.5,.25+g.y*.75),3.).rgb*1.6; }
        { vec3 q=wp+R*(33./R.y); refl+=vec3(.10,.16,.24)*(1.+flash*5.)*smoothstep(13.,10.,length(vec2(q.x,q.z-56.))); }
        float cz=candleAt(wp.z+R.z*6.); for(int i=0;i<2;i++){ vec3 d=normalize(vec3(i==0?-11.5:11.5,2.1,cz)-wp); refl+=vec3(2.6,1.15,.34)*pow(max(0.,dot(R,d)),180.); }
        reflectedLight.directDiffuse+=refl*fres*wet*(1.-rug*.92)*(1.+flash);` : 'reflectedLight.indirectDiffuse+=diffuseColor.rgb*lit*grime;'));
  };
  m.customProgramCacheKey = () => `cathedral-${floor}`; return m;
}

/** Cut stone in courses, half a metre high, tiling every four metres. */
function ashlar(size = 512) {
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4), rows = 8;
  const vn = (x, y, f, k) => { x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const q = (a, b) => rnd(((a % f) + f) % f + (((b % f) + f) % f) * f, k); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = y / size * rows, r = Math.floor(v), n = 4 + (r % 3 === 1 ? 1 : 0), u = (x / size + rnd(r, 5)) * n, c = ((Math.floor(u) % n) + n) % n, fx = (u % 1) / n * rows, fy = v % 1, ex = Math.min(fx, rows / n - fx), ey = Math.min(fy, 1 - fy);
    const e = Math.min(1, Math.max(0, (Math.min(ex, ey) + (vn(x / size, y / size, 40, 2) - 0.5) * 0.025 - 0.006) / 0.04)), id = rnd(r * 7 + c, 9), g = vn(x / size, y / size, 16, 1) * 0.6 + vn(x / size, y / size, 64, 3) * 0.4, k = y * size + x;
    H[k] = e * (0.8 + id * 0.3) + g * 0.35; const m = 255 * Math.min(1, (0.52 + 0.48 * e) * (0.66 + 0.20 * id) * (0.74 + 0.45 * g)); col.set([m, m, m, 255], k * 4);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const at = (i, j) => H[((j + size) % size) * size + (i + size) % size], a = (at(x - 1, y) - at(x + 1, y)) * 1.8, b = (at(x, y - 1) - at(x, y + 1)) * 1.8, l = Math.hypot(a, b, 1); nrm.set([(a / l * 0.5 + 0.5) * 255, (b / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * size + x) * 4); }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(col, true), normalMap: tex(nrm) };
}

// ---------------------------------------------------------------- building it
export class Cathedral {
  /** uniforms: { time, flash } shared with the sky. flags: cracked flagstone textures for the floor. */
  constructor(scene, uniforms, flags, solids) {
    this.shared = { time: uniforms.time, flash: uniforms.flash, panes: { value: glassTexture() }, moonDir: { value: MOON } }; this.group = new THREE.Group(); scene.add(this.group);
    this.panes = []; this.flames = []; this.beams = [];
    const k = new Mason(); this._nave(k); this._crossing(k); this._choir(k); this._furnish(k); this._castle(k);
    const stone = stoneMaterial(this.shared, ashlar()); for (const m of k.build(stone)) this.group.add(m);
    this._floor(flags); this._glass(); this._banners(); this._fire(); this._beamMesh(); this._collide(solids);
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  }

  /** A window: glass set back in the wall, and a moulding round it. */
  _window(k, F, u, w, d = 0.8, { region = GLASS.nave, glow = 1, r = 0.2, glaze = true } = {}) {
    const top = w.spring + w.rise, o = opening(u, w, 8); k.add(sweep(trim(o, 0), r, v3(0, 0, 1)), PALE, F, { box: false }); k.add(new THREE.BoxGeometry(w.a * 2 + 0.7, 0.3, 0.7).translate(u, w.y - 0.1, 0), PALE, F);
    if (glaze) this.panes.push({ geo: new THREE.PlaneGeometry(w.a * 2, top - w.y).translate(u, (top + w.y) / 2, 0), F, region, d, glow });
  }

  _shaft(k, x, z, y0, y1, r = 0.34) { k.add(column(r * 1.7, [[y0, 1.3, 1], [y0 + 0.35, 1.3, 1], [y0 + 0.5, 1, 0], [y1 - 0.7, 1, 0], [y1 - 0.1, 1.5, 0.6], [y1 + 0.1, 1.6, 1], [y1 + 0.1, 0, 1]], 6, 24).translate(x, 0, z), PALE, undefined, { box: false }); }

  _bayWall(k, F, blind) {
    const tri = [-4, -2, 0, 2, 4].map((u) => opening(u, { a: 0.68, y: 13.7, spring: 15.2, rise: 1.0 }, 4)), A = P.arcade;
    k.add(slab(-6, 6, 0, TOP + 0.2, [...tri, opening(0, WIN.nave, 8)], P.wall, { u: 0, ...A }), STONE, F);
    k.add(new THREE.PlaneGeometry(12, 3.4).rotateY(Math.PI).translate(0, 15, P.wall - 0.3), DARK, F.clone()); this._panel(k, F, 0, 15, 11.6, 3.2, 0.9);
    for (const y of [13.1, 17.0]) k.add(new THREE.BoxGeometry(12, 0.32, 0.55).translate(0, y, 0), PALE, F);
    for (const [r, d, a] of [[0.24, 0, 0], [0.16, -0.12, 0.42]]) { const q = [v3(-A.a - a, 0.2, d), ...trim(archPoints(0, A.a + a, A.spring, A.rise + a * 1.2), d), v3(A.a + a, 0.2, d)]; k.add(sweep(q, r), a ? GOLD : PALE, F, { box: false }); }
    this._window(k, F, 0, WIN.nave);
    if (blind) this._panel(k, F, 0, 6, 10, 13, 1.0);
  }

  /** A dark back to a recess, facing the room. */
  _panel(k, F, u, y, w, h, d) { k.add(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(u, y, d), DARK, F); }

  _nave(k) {
    const R = [frame(P.half, 0, Math.PI / 2), frame(-P.half, 0, -Math.PI / 2)], at = (F, z) => F.clone().setPosition(F.elements[12], 0, z);
    for (const z of NAVE) {
      for (const F of R) this._bayWall(k, at(F, z));
      vault(k, 0, z, P.half, 6, P.spring, P.rise, { gone: inBreach });
      for (const s of [-1, 1]) {
        vault(k, s * 18, z, 3.5, 6, P.low.spring, P.low.rise, { n: 8, rib: 0.14, ridge: false });
        const F = frame(s * P.aisle, z, s * Math.PI / 2); k.add(slab(-6, 6, 0, 13, [opening(-2.6, WIN.aisle, 6), opening(2.6, WIN.aisle, 6)], 0.9), STONE, F); for (const u of [-2.6, 2.6]) this._window(k, F, u, WIN.aisle, 0.5, { region: GLASS.tall, glow: 0.75, r: 0.12 });
        k.add(new THREE.BoxGeometry(12, 0.8, 0.5).translate(0, 0.4, -0.15), PALE, F);
      }
    }
    for (const z of PIERS) for (const s of [-1, 1]) { this._pier(k, s * 13.6, z); this._shaft(k, s * P.half, z, 6.3, P.spring); this._shaft(k, s * P.aisle, z, 0, P.low.spring, 0.24); }
    for (const z of [...PIERS, P.west]) k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), z + (z === P.west ? 0.2 : 0)), 0.42), STONE, undefined, { box: false });
    // west end: rose window over a barred double door
    const F = frame(0, P.west, Math.PI), circle = (r, n = 40) => Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(Math.cos(i / n * 6.2832) * r, ROSE.y + Math.sin(i / n * 6.2832) * r));
    this.circle = circle; const door = { u: 0, a: 3.2, spring: 5.2, rise: 4.6 };
    k.add(slab(-22, 22, 0, TOP + 0.2, [circle(ROSE.r)], 1.6, door), STONE, F); k.add(sweep(trim(circle(ROSE.r), 0), 0.34), PALE, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(12.8, 12.8).translate(0, ROSE.y, 0), F, region: GLASS.rose, d: 0.8, glow: 1 });
    this._panel(k, F, 0, 5.2, 7, 10.4, 1.3); for (let i = 0; i < 8; i++) k.add(new THREE.BoxGeometry(0.76, 10, 0.2).translate(-2.8 + i * 0.8, 5, 0.9), WOOD, F); for (const y of [1.6, 4.4, 7]) k.add(new THREE.BoxGeometry(6.4, 0.3, 0.12).translate(0, y, 0.74), IRON, F);
    for (let i = 0; i < 4; i++) k.add(sweep([v3(-door.a - i * 0.34, 0, -i * 0.12), ...trim(archPoints(0, door.a + i * 0.34, door.spring, door.rise + i * 0.42), -i * 0.12), v3(door.a + i * 0.34, 0, -i * 0.12)], 0.2), i % 2 ? GOLD : PALE, F, { box: false });
    k.add(new THREE.BoxGeometry(26, 0.4, 0.6).translate(0, 13.1, 0), PALE, F); for (const s of [-1, 1]) this._shaft(k, s * P.half, P.west, 0, P.spring);
  }

  _pier(k, x, z, r = 1.25, h = P.arcade.spring) { k.add(column(r, pierRings(h)).translate(x, 0, z), PALE, undefined, { box: false }); }

  _crossing(k) {
    const wide = { a: 11.4, spring: P.spring, rise: 14.6 };
    for (const z of [P.cross0, P.cross1]) for (const s of [-1, 1]) { k.add(column(2.1, pierRings(P.spring), 12, 60).translate(s * 14, 0, z), PALE, undefined, { box: false }); }
    // the four great arches, and the stump of the fallen tower on top of them
    const jag = (u) => 37 + 2.5 * Math.sin(u * 0.9) + 1.6 * Math.sin(u * 2.3 + 1) + 1.1 * Math.sin(u * 5.1);
    for (const [F, w] of [[frame(0, P.cross0, 0), 14.5], [frame(0, P.cross1, 0), 14.5], [frame(P.half, 56, Math.PI / 2), 12.5], [frame(-P.half, 56, -Math.PI / 2), 12.5]]) {
      const s = new THREE.Shape(), a = Math.min(wide.a, w - 2.2); s.moveTo(-w, P.spring); for (const q of archPoints(0, a, P.spring, wide.rise, 14)) s.lineTo(q.x, q.y); s.lineTo(w, P.spring); for (let i = 0; i <= 30; i++) { const u = w - i / 15 * w; s.lineTo(u, jag(u + F.elements[14])); } s.closePath();
      k.add(new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false }).translate(0, 0, F.elements[14] === P.cross0 && F.elements[12] === 0 ? -0.75 : -0.1), STONE, F);
      for (const [r, d, o] of [[0.36, 0, 0], [0.36, 1.2, 0], [0.22, -0.2, 0.6]]) k.add(sweep(trim(archPoints(0, a + o, P.spring, wide.rise + o * 1.2, 14), d), r), o ? GOLD : PALE, F, { box: false });
    }
    vault(k, 0, 56, 13, 12, P.spring, P.rise, { gone: openCrossing, n: 26, rib: 0.3, ridge: false });
    for (const s of [-1, 1]) {
      const x = s * 25.7, broken = s > 0, gone = broken ? inArmGap : null; vault(k, x, 56, 11.3, 12, P.spring, P.rise, { gone, n: 20, rib: 0.3 });
      const E = frame(s * P.arm, 56, s * Math.PI / 2), lights = [-6.4, -3.2, 0, 3.2, 6.4], w = { a: 1.2, y: 4, spring: 9, rise: 2.4 };
      k.add(slab(-13, 13, 0, TOP + 0.2, [this.circle(ROSE.r), ...lights.map((u) => opening(u, w, 6))], 1.5), STONE, E); k.add(sweep(trim(this.circle(ROSE.r), 0), 0.34), PALE, E, { box: false }); k.add(new THREE.BoxGeometry(24, 0.35, 0.6).translate(0, 13, 0), PALE, E);
      lights.forEach((u, i) => this._window(k, E, u, w, 0.7, { region: GLASS.tall, r: 0.14, glaze: !broken || i === 0 || i === 3 }));
      if (!broken) this.panes.push({ geo: new THREE.PlaneGeometry(12.8, 12.8).translate(0, ROSE.y, 0), F: E, region: GLASS.rose, d: 0.8, glow: 1.1 });
      else for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 + 0.1, r = 1.0 + rnd(i, 4) ** 2 * 5; k.add(sweep([v3(Math.cos(a) * ROSE.r, ROSE.y + Math.sin(a) * ROSE.r, 0.7), v3(Math.cos(a + 0.05) * r, ROSE.y + Math.sin(a + 0.05) * r, 0.7)], 0.19), PALE, E, { box: false }); }   // what is left of the tracery
      // the side walls of the arm
      for (const [z, yaw, aisle] of [[P.cross0, Math.PI, true], [P.cross1, 0, false]]) {
        const G = frame(0, z, yaw), f = yaw ? -s : s, c = f * 29, tall = { ...WIN.tall, a: 2.4 }, lo = Math.min(f * 13, f * 38), hi = Math.max(f * 13, f * 38);
        k.add(slab(lo, hi, 0, TOP + 0.2, [opening(c, tall, 8)], 1.2, aisle ? { u: f * 18, a: 2.9, spring: 6, rise: 5 } : null), STONE, G); this._window(k, G, c, tall, 0.8, { region: GLASS.tall });
        k.add(new THREE.BoxGeometry(25, 0.35, 0.6).translate(f * 25.5, 13, 0), PALE, G); if (aisle) k.add(sweep([v3(f * 18 - 2.9, 0, 0), ...trim(archPoints(f * 18, 2.9, 6, 5), 0), v3(f * 18 + 2.9, 0, 0)], 0.24), GOLD, G, { box: false });
      }
      for (const z of [P.cross0, P.cross1]) this._shaft(k, s * P.arm, z, 0, P.spring, 0.5);
    }
  }

  _choir(k) {
    for (const s of [-1, 1]) { this._bayWall(k, frame(s * P.half, 74, s * Math.PI / 2), true); }
    vault(k, 0, 74, P.half, 6, P.spring, P.rise); k.add(sweep(trim(archPoints(0, P.half, P.spring, P.rise, 14), P.apse), 0.42), STONE, undefined, { box: false });
    const half = P.inradius * Math.tan(Math.PI / 10);
    for (let i = 0; i < 5; i++) {
      const th = (i - 2) * Math.PI / 5, c = Math.cos(th), s = Math.sin(th), F = frame(s * P.inradius, P.apse + c * P.inradius, th);
      k.add(slab(-half - 0.4, half + 0.4, 0, TOP + 0.2, [opening(0, WIN.tall, 10)], 1.4), STONE, F); this._window(k, F, 0, WIN.tall, 0.8, { region: GLASS.tall, glow: 1.5, r: 0.24 }); k.add(new THREE.BoxGeometry(half * 2, 0.3, 0.5).translate(0, 4.6, 0), GOLD, F);
      for (const u of [-2.4, 0, 2.4]) { const w = { a: 0.95, y: 0.6, spring: 2.8, rise: 1.3 }; k.add(sweep(trim(opening(u, w, 6), 0), 0.12), PALE, F, { box: false }); }
      k.add(web((u, v) => { const d = Math.max(0.01, v) * P.inradius, S = (u * 2 - 1) * half * d / P.inradius, r = Math.hypot(d, S), y = P.spring + Math.max(arc(Math.min(r, 13), 13, P.rise), arc((u * 2 - 1) * half, half, P.rise) * Math.min(1, d / 4)); return v3(s * d + c * S, y, P.apse + c * d - s * S); }, 12, 12), PALE, undefined, { box: false });
    }
    for (let i = 0; i < 6; i++) {
      const th = (i - 2.5) * Math.PI / 5, c = Math.cos(th), s = Math.sin(th); this._shaft(k, s * 12.9, P.apse + c * 12.9, 0, P.spring, 0.36);
      k.add(sweep(Array.from({ length: 15 }, (_, j) => { const r = 13 * Math.cos(j / 14 * Math.PI / 2); return v3(s * r, P.spring + arc(r, 13, P.rise) - 0.1, P.apse + c * r); }), 0.26, v3(c, 0, -s)), GOLD, undefined, { box: false });
    }
    // altar and its screen of spires
    for (const [w, h, y, d] of [[7.4, 0.3, 0.15, 3.6], [6.6, 0.3, 0.45, 2.9]]) k.add(new THREE.BoxGeometry(w, h, d).translate(0, y, 88), PALE); k.add(new THREE.BoxGeometry(3.8, 1.1, 1.1).translate(0, 1.15, 87.8), DARK); k.add(new THREE.BoxGeometry(4.2, 0.16, 1.4).translate(0, 1.75, 87.8), GOLD);
    for (let i = -3; i <= 3; i++) { const h = 6.4 - Math.abs(i) * 1.1, x = i * 0.98; k.add(new THREE.BoxGeometry(0.34, h, 0.34).translate(x, h / 2, 89.4), STONE); k.add(new THREE.ConeGeometry(0.3, 1.6, 4).rotateY(Math.PI / 4).translate(x, h + 0.8, 89.4), GOLD); if (i < 3) k.add(new THREE.BoxGeometry(0.66, h - 1.6, 0.14).translate(x + 0.49, (h - 1.6) / 2, 89.4), DARK); }
  }

  /** An iron stand of candles; light in the shader comes from the same spots. */
  _candles(k, x, z, seed, base = 0) {
    k.add(new THREE.CylinderGeometry(0.05, 0.07, 1.6, 6).translate(x, base + 0.8, z), IRON); k.add(new THREE.CylinderGeometry(0.5, 0.12, 0.14, 10).translate(x, base + 1.6, z), IRON); k.add(new THREE.ConeGeometry(0.38, 0.25, 6).translate(x, base + 0.1, z), IRON);
    const put = (px, y, pz, h, r) => { k.add(new THREE.CylinderGeometry(r * 0.9, r, h, 7).translate(px, y + h / 2, pz), WAX); this.flames.push([px, y + h + 0.09, pz, 1]); };
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + seed, r = i ? 0.36 : 0; put(x + Math.cos(a) * r, base + 1.66, z + Math.sin(a) * r, 0.25 + rnd(seed, i) * 0.4, 0.055); }
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + seed * 2, r = 0.45 + rnd(seed, i + 9) * 0.35; put(x + Math.cos(a) * r, base, z + Math.sin(a) * r, 0.18 + rnd(seed, i + 20) * 0.4, 0.075); }
  }

  _furnish(k) {
    let n = 1; for (const s of [-1, 1]) for (const z of [-14.6, ...PIERS, P.cross0, P.cross1, P.apse]) this._candles(k, s * 11.5, z, n++);
    for (const x of [-1.5, -0.9, 0.9, 1.5]) { k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 7).translate(x, 2.13, 87.8), WAX); this.flames.push([x, 2.52, 87.8, 1.1]); }
    // tombs down the aisles
    for (const z of NAVE) for (const s of [-1, 1]) { const x = s * 19.9, F = frame(x, z, 0); k.add(new THREE.BoxGeometry(1.7, 0.3, 3.2).translate(0, 0.15, 0), DARK, F); k.add(new THREE.BoxGeometry(1.3, 0.8, 2.7).translate(0, 0.7, 0), STONE, F); k.add(new THREE.BoxGeometry(1.6, 0.2, 3.0).translate(0, 1.2, 0), PALE, F); k.add(new THREE.CapsuleGeometry(0.28, 1.5, 3, 8).rotateX(Math.PI / 2).translate(0, 1.38, 0), PALE, F); }
    // heaps where the roof came down
    const rock = () => { const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = Math.sin(p.getX(i) * 9 + n) * Math.cos(p.getY(i) * 7 + p.getZ(i) * 11 + n) * 0.13; p.setXYZ(i, p.getX(i) * (1 + q), p.getY(i) * (1 - q), p.getZ(i) * (1 + q * 0.6)); } g.computeVertexNormals(); return g; };
    this.heaps = [[31, 49, 2.6], [-31, 63.5, 2.2], [32, 63, 2.8], [17.8, 27, 1.8]]; const o = new THREE.Object3D(); let q = 0;
    const drop = (x, z, r, s) => { o.position.set(x, s * 0.28, z); o.rotation.set(rnd(q, 1) * 3, rnd(q, 2) * 6, rnd(q, 3) * 3); o.scale.set(s * 1.3, s * 0.8, s); o.updateMatrix(); q++; n++; k.add(rock(), q % 3 ? STONE : PALE, o.matrix); };
    for (const [x, z, r] of this.heaps) for (let i = 0; i < 26; i++) { const a = i * 2.4, d = r * Math.sqrt(i / 26); drop(x + Math.cos(a) * d, z + Math.sin(a) * d, r, 0.35 + 1.25 * rnd(i, x) * (1.15 - d / r)); if (i < 5) { o.position.y += 0.7; o.updateMatrix(); k.add(rock(), STONE, o.matrix); } }
    for (let i = 0; i < 70; i++) { const c = i < 46; drop(c ? (rnd(i, 1) - 0.5) * 62 : 4 + (rnd(i, 1) - 0.5) * 16, c ? 46 + rnd(i, 2) * 20 : 22 + rnd(i, 2) * 12, 1, 0.07 + 0.22 * rnd(i, 3) ** 2); }
  }

  /** Towers of the castle outside, seen through the broken transept. */
  _castle(k) {
    for (const [x, z, r, h] of [[84, 49, 2.6, 34], [98, 60, 4, 46], [78, 68, 2.2, 28], [112, 44, 5, 54], [90, 28, 3, 36], [118, 78, 5, 50]]) {
      k.add(new THREE.CylinderGeometry(r, r * 1.12, h, 10).translate(x, h / 2 - 8, z), DARK); k.add(new THREE.CylinderGeometry(r * 1.2, r, 2.2, 10).translate(x, h - 7.6, z), DARK); k.add(new THREE.ConeGeometry(r * 1.15, r * 3.4, 10).translate(x, h - 6.5 + r * 1.7, z), DARK);
      for (let i = 0; i < 3; i++) this.flames.push([x - r * 1.03, h * (0.35 + 0.17 * i) - 4, z + (i % 2 ? 1 : -0.8), 3.4]);
    }
    k.add(new THREE.BoxGeometry(3, 16, 90).translate(82, -2, 56), DARK);
  }

  _floor(flags) {
    const g = new THREE.PlaneGeometry(76, 112).rotateX(-Math.PI / 2).translate(0, 0, 39), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, -p.getZ(i) / 7);
    const m = new THREE.Mesh(g, stoneMaterial(this.shared, { map: flags.map, normalMap: flags.normalMap }, true)); m.material.color.setRGB(2.5, 2.4, 2.45); m.receiveShadow = true; this.group.add(m);
  }

  _glass() {
    const list = this.panes.map(({ geo, F, region: [a, b, c, e], d, glow }) => {
      const g = geo.rotateY(0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, a + uv.getX(i) * (c - a), b + uv.getY(i) * (e - b)); g.translate(0, 0, d).applyMatrix4(F); g.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(uv.count).fill(glow), 1)); return g;
    });
    const m = new THREE.Mesh(mergeGeometries(list), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { panes: this.shared.panes, flash: this.shared.flash },
      vertexShader: 'attribute float glow; varying vec2 u; varying float g, far; void main(){ u=uv; g=glow; vec4 m=viewMatrix*vec4(position,1.); far=length(m.xyz); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform sampler2D panes; uniform float flash; varying vec2 u; varying float g, far; void main(){ vec3 c=texture2D(panes,u).rgb; c=c*g*(1.9+flash*4.)+c*c*flash*2.; gl_FragColor=vec4(mix(vec3(.030,.036,.070),c,exp(-far*.008)),1.); }' })); this.group.add(m);
  }

  _banners() {
    const list = []; for (const z of [...PIERS, 72.5]) for (const s of [-1, 1]) list.push(new THREE.PlaneGeometry(1.9, 7.6, 4, 12).translate(0, 12.2, 0).applyMatrix4(frame(s * (z > 70 ? 12.7 : 12.15), z, -s * Math.PI / 2)));
    const m = stoneMaterial(this.shared, { map: bannerTexture() }), g = mergeGeometries(list), base = m.onBeforeCompile; g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1.7), 3)); m.alphaTest = 0.5; m.side = THREE.DoubleSide;
    m.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('varying vec3 wp;', 'varying vec3 wp; uniform float time;').replace('#include <begin_vertex>\n', '#include <begin_vertex>\nfloat loose=(1.-uv.y); transformed.x+=-sign(position.x)*(.10+loose*(.16+.16*sin(time*1.1+position.z+loose*4.)));\n'); }; m.customProgramCacheKey = () => 'cathedral-banner';
    this.group.add(new THREE.Mesh(g, m));
    for (const z of [...PIERS, 72.5]) for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateX(Math.PI / 2), this.rod ??= new THREE.MeshBasicMaterial({ color: 0x3a2a12 })); r.position.set(s * (z > 70 ? 12.6 : 12.05), 16, z); this.group.add(r); }
  }

  _fire() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.flames.flatMap(([x, y, z]) => [x, y, z]), 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(this.flames.map((f) => f[3]), 1)); this.px = { value: 1 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.shared.time, px: this.px },
      vertexShader: 'attribute float size; uniform float time,px; varying float f; void main(){ vec4 m=viewMatrix*vec4(position,1.); f=.8+.2*sin(time*11.+position.x*31.+position.z*17.)*sin(time*7.+position.y*23.); gl_Position=projectionMatrix*m; gl_PointSize=min(160.,px*58.*size/max(.3,-m.z)); }',
      fragmentShader: 'varying float f; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float y=-p.y; float halo=pow(max(0.,1.-length(p)),2.2)*.30; vec2 q=vec2(p.x*(5.2+3.*max(0.,y)*2.),(y-.05)*(y>0.05?2.7/f:4.6)); float core=smoothstep(1.,.25,length(q)); gl_FragColor=vec4((vec3(1.6,.60,.16)*halo+vec3(2.6,1.55,.55)*core)*f,1.); }' }));
    m.renderOrder = 3; m.frustumCulled = false; this.group.add(m);
  }

  /** Shafts of moonlight hanging in the dust. */
  _beamMesh() {
    const pos = [], uv = [], col = [], idx = [], add = (pts, axis, len, c) => { const [a, b] = pts, n = pos.length / 3; for (const [p, u] of [[a, 0], [b, 1]]) for (const v of [0, 1]) { pos.push(p.x - MOON.x * len * v, p.y - MOON.y * len * v, p.z - MOON.z * len * v); uv.push(u, v); col.push(...c); } idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); };
    for (const z of [...NAVE, 74]) for (const [o, y] of [[-0.9, 21], [0.9, 25]]) { add([v3(12.9, y, z - 3 + o), v3(12.9, y, z + 3 + o)], 0, y / MOON.y, [0.20, 0.24, 0.62]); add([v3(12.9, y - 3, z + o), v3(12.9, y + 3, z + o)], 0, y / MOON.y, [0.24, 0.20, 0.55]); }
    for (let i = 0; i < 5; i++) { const x = -8 + i * 4, c = [0.26, 0.38, 0.62]; add([v3(x + 5, 33, 46 + i), v3(x - 2, 33, 65 - i)], 0, 33 / MOON.y, c); } for (let i = 0; i < 2; i++) add([v3(5.5 - 4 + i * 2, 30, 23 + i), v3(5.5 + 4 - i * 2, 30, 31 - i)], 0, 30 / MOON.y, [0.30, 0.42, 0.66]); add([v3(36, 21, 50), v3(36, 21, 62)], 0, 21 / MOON.y, [0.26, 0.38, 0.62]); add([v3(36, 15, 56), v3(36, 27, 56)], 0, 24 / MOON.y, [0.26, 0.38, 0.62]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: this.shared.time, flash: this.shared.flash },
      vertexShader: 'attribute vec3 color; varying vec3 c, w, nn; varying vec2 u; void main(){ c=color; u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 c, w; varying vec2 u; uniform float time, flash; void main(){ vec3 n=normalize(cross(dFdx(w),dFdy(w))), v=w-cameraPosition; float d=length(v), face=abs(dot(n,v/d)); float s=.72+.28*sin(u.x*23.+sin(u.x*51.)*1.3+time*.08); float a=pow(sin(u.x*3.14159),1.4)*s*mix(1.,.12,u.y)*smoothstep(0.,.03,u.y)*smoothstep(.05,.6,face)*smoothstep(1.5,9.,d); gl_FragColor=vec4(c*a*(.16+flash*.5),1.); }' }));
    m.renderOrder = 2; m.frustumCulled = false; this.group.add(m);
  }

  _collide(solids) {
    const B = solids.boxes, A = P.arcade, steps = 6, far = 60;
    for (const s of [-1, 1]) {
      const x = (a, b) => (s > 0 ? [a, b] : [-b, -a]), add = (a, b, y0, y1, z0, z1) => B.push([...x(a, b), y0, y1, z0, z1]);
      add(P.half, P.aisle + 4, A.spring + A.rise, far, P.west - 5, P.cross0 + 1);               // everything above the aisles
      add(P.aisle, far, 0, far, P.west - 5, P.cross0); add(P.arm, far, 0, far, 40, 72); add(P.half, far, 0, far, P.cross1, P.apse);
      for (const z of NAVE) for (const q of [-1, 1]) for (let i = 0; i < steps; i++) { const u0 = A.a * i / steps, u1 = A.a * (i + 1) / steps, y = A.spring + arc(u1, A.a, A.rise); add(P.half, P.half + P.wall, y, far, Math.min(z + q * u0, z + q * u1), Math.max(z + q * u0, z + q * u1)); }
      for (const z of [P.west, ...PIERS, P.cross0]) add(P.half, P.half + P.wall, A.spring, far, z - 1.3, z + 1.3);
      add(14, 15.2, 0, far, P.cross0 - 1, P.cross0 + 1); add(20.8, P.aisle, 0, far, P.cross0 - 1, P.cross0); add(P.half, P.aisle, 10, far, P.cross0 - 1, P.cross0);
      for (const z of PIERS) solids.push([s * 13.4, z, 2.5, 13]); for (const z of [P.cross0, P.cross1]) solids.push([s * 14, z, 3.4, far]); solids.push([s * 11.5, P.west + 1.4, 1.2, 2.5], [s * 11.5, P.apse, 1.2, 2.5]);
      for (const z of NAVE) add(19.05, P.aisle, 0, 1.4, z - 1.6, z + 1.6);
      // the great arches of the crossing, stepped
      for (const [z, half] of [[P.cross0, 11.4], [P.cross1, 11.4]]) for (let i = 0; i < steps; i++) { const u0 = half * i / steps, u1 = half * (i + 1) / steps; add(u0, i === steps - 1 ? 16 : u1, P.spring + arc(u1, half, 14.6), far, z - 0.8, z + 1.4); }
      for (const q of [-1, 1]) for (let i = 0; i < steps; i++) { const u0 = 10.3 * i / steps, u1 = 10.3 * (i + 1) / steps, z0 = 56 + q * u0, z1 = 56 + q * (i === steps - 1 ? 12 : u1); add(P.half, P.half + P.wall, P.spring + arc(u1, 10.3, 14.6), far, Math.min(z0, z1), Math.max(z0, z1)); }
    }
    B.push([-far, far, 0, far, P.west - 6, P.west], [-3.7, 3.7, 0, 1.9, 86.2, 89.8]); for (const [x, z, r] of this.heaps) solids.push([x, z, r + 0.4, 1.3]);
    solids.facetZ = P.apse; solids.facetC = P.apse; for (let i = 0; i < 5; i++) { const th = (i - 2) * Math.PI / 5; solids.facets.push([Math.sin(th), Math.cos(th), P.inradius]); }
    solids.ceiling = ceilingAt;
  }
}

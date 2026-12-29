import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { litStone } from '../glow.js';
import { sweep, v3, rnd } from '../masonry.js';

/** What the observatory is made of: cold light, brass, ice, frosted glass, and the night sky. */
export const BRASS = [0.74, 0.46, 0.15], COPPER = [0.60, 0.27, 0.12], BRONZE = [0.33, 0.19, 0.08], SILVER = [0.58, 0.66, 0.78], STEEL = [0.10, 0.12, 0.16], ENAMEL = [0.03, 0.08, 0.22];
export const ICE = [0.42, 0.53, 0.64], RIME = [0.72, 0.80, 0.90], NIGHT = [0.10, 0.14, 0.24];

/** Stars and a little nebula in the direction d, for GLSL that has h2 and n2. */
export const HEAVENS = /* glsl */`
  vec3 starsAt(vec2 p, float many, float t){ vec2 c=floor(p), f=fract(p)-.5; float k=h2(c+3.7); if(k>many) return vec3(0.); vec2 o=(vec2(h2(c+11.3),h2(c+23.9))-.5)*.7; float l=length(f-o), big=pow(h2(c+5.1),6.); float tw=.75+.25*sin(t*(1.+3.*k/many)+k*400.); return mix(vec3(.62,.80,1.25),vec3(1.3,1.0,.72),step(.8,h2(c+31.)))*(exp(-l*l*mix(900.,160.,big))*(1.+2.*big)+exp(-l*l*30.)*.10*big)*tw; }
  vec3 cloudsAt(vec2 p){ float a=n2(p)*.55+n2(p*2.3+7.)*.3+n2(p*5.1+3.)*.15, b=n2(p*.7+19.); return mix(vec3(.010,.022,.070),mix(vec3(.05,.15,.38),vec3(.22,.08,.36),smoothstep(.35,.7,b)),smoothstep(.42,.85,a)); }`;
export const NOISE = 'float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); } float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }';
/** How far p is from the nearest crack in a sheet of ice, as x. */
export const SHARDS = 'vec2 shards(vec2 x){ vec2 n=floor(x),f=x-n,mg=vec2(0.),mr=vec2(0.); float md=8.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j), o=vec2(h2(n+g+.5),h2(n+g+17.3)), r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } } md=8.; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j), o=vec2(h2(n+g+.5),h2(n+g+17.3)), r=g+o-f; if(dot(mr-r,mr-r)>.00001) md=min(md,dot(.5*(mr+r),normalize(r-mr))); } return vec2(md,0.); }';

/**
 * The light in a room. lamps: [x, y, z, strength], warm if the strength is above zero and cold if it is below.
 * low, high: colour of the gloom near the floor and under the roof. moon: GLSL for `vec3 moon(vec3 p)`.
 */
export const lightOf = (n, { low, high, moon = 'vec3 moon(vec3 p){ return vec3(0.); }' }) => /* glsl */`
  uniform vec4 lamp[${n}]; uniform float dim; ${moon} ${HEAVENS} ${SHARDS}
  vec3 lamps(vec3 p, vec3 n){ vec3 c=vec3(0.); for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-p; float l=dot(d,d), w=lamp[i].w; if(l<400.&&w!=0.){ float far=1.-l/400., e=max(0.,dot(n,d)*inversesqrt(l+.01)*.62+.38)*abs(w)*far*far/(1.+.13*l); c+=w>0.?vec3(1.15,.66,.28)*e*flick(float(i)*1.7):vec3(.30,.62,1.15)*e; } } return c; }
  vec3 gloom(vec3 p, vec3 n){ vec3 c=mix(vec3(${low}),vec3(${high}),clamp(p.y*.07,0.,1.))*(.72+.42*n.y); c=mix(c,vec3(.26,.21,.24)+vec3(.95,.50,.25)*max(0.,dot(n,normalize(vec3(.35,.22,.85)))),dawn); return (c*(1.+flash*.7)+flash*vec3(.03,.06,.10)); }`;
/** Rime lies on whatever faces up, and creeps up the walls from the floor. */
const SHADE = /* glsl */`vec3 lit=(gloom(wp,N)+lamps(wp,N))*(1.-.86*dim); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*(1.15+flash)*(1.-dim);
  #ifdef USE_COLOR
  { float r=n2(wp.xz*1.7+wp.y*1.3)*.6+n2(vec2(wp.x+wp.z,wp.y)*5.)*.4, cold=clamp(smoothstep(.35,.85,N.y)*(.45+.7*r)+exp(-wp.y*.55)*smoothstep(.25,.75,r)*.9+smoothstep(.62,.85,n2(vec2(wp.x-wp.z,wp.y)*.35+3.))*.35*r,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.74,.88),cold*.75); }
  #endif
`;
export const surface = (shared, textures, key, light, ground) => litStone(shared, textures, { key: `observatory-${key}`, light, shade: SHADE, ground });
/** A polished floor shows the lamps again, upside down. gloss: GLSL, 0..1. */
export const mirror = (n, gloss, ripple = '.05') => /* glsl */`{ vec3 V=normalize(wp-cameraPosition), M=normalize(vec3((n2(wp.xz*1.7)-.5)*${ripple},1.,(n2(wp.xz*1.7+9.)-.5)*${ripple})), R=reflect(V,M); R.y=max(R.y,.02); float fres=.06+.8*pow(1.-max(0.,-V.y),4.); vec3 refl=mix(vec3(.030,.050,.085),vec3(1.2,.72,.48),dawn); for(int i=0;i<${n};i++){ vec3 d=lamp[i].xyz-wp; float l=length(d), k=dot(R,d)/l; if(k>.9&&l<34.) refl+=(lamp[i].w>0.?vec3(1.9,1.0,.38):vec3(.45,.95,1.9))*min(1.6,abs(lamp[i].w)*.3)*(pow(k,50.+l*l)*.9+(k-.9)*.5); } reflectedLight.directDiffuse+=refl*fres*(${gloss})*(1.-.8*dim); }`;

/** Cut brass and steel: real metal, merged by zone. */
export class Foundry {
  constructor(zoneOf) { this.zoneOf = zoneOf; this.zones = new Map(); }
  add(geo, colour, m = null) {
    let g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); const p = g.attributes.position, o = new THREE.BufferGeometry(), c = new Float32Array(p.count * 3); let z = 0; for (let i = 0; i < p.count; i++) { c.set(colour, i * 3); z += p.getZ(i); }
    o.setAttribute('position', p); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(c, 3)); const zone = this.zoneOf(z / p.count); if (!this.zones.has(zone)) this.zones.set(zone, []); this.zones.get(zone).push(o); return this;
  }
  build(material = brass()) { return [...this.zones.values()].map((l) => { const m = new THREE.Mesh(mergeGeometries(l), material); m.receiveShadow = true; return m; }); }
}
/** One piece that moves by itself. */
export const cast = (parts, material = brass()) => { const f = new Foundry(() => 0); for (const [g, c, m] of parts) f.add(g, c, m); return f.build(material)[0]; };
let BRASSY = null, FROZEN = null, LENS = null;
/** Old brass with frost in its hollows. */
export const brass = () => {
  if (BRASSY) return BRASSY; const m = BRASSY = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.88, roughness: 0.38, envMapIntensity: 1.0, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 wp; ${NOISE}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      { vec3 up=inverseTransformDirection(normalize(vNormal),viewMatrix); float r=n2(wp.xz*3.+wp.y*2.)*.6+n2(wp.xy*9.+wp.z*7.)*.4, fine=n2(wp.xz*31.+wp.y*23.), f=clamp(smoothstep(.35,1.,up.y)*smoothstep(.25,.85,r*.75+fine*.25)+smoothstep(.70,.95,r)*.25,0.,1.)*.62; diffuseColor.rgb=mix(diffuseColor.rgb*(.75+.5*r),vec3(.34,.45,.60),f); metalnessFactor*=1.-f; roughnessFactor=mix(roughnessFactor*(.7+.6*r),.7,f); }`);
  }; m.customProgramCacheKey = () => 'frosted-brass'; return m;
};
export const ice = () => {
  if (FROZEN) return FROZEN; const m = FROZEN = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.30, 0.52, 0.72), metalness: 0, roughness: 0.12, envMapIntensity: 1.4, transparent: true, opacity: 0.82 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float edge=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.); outgoingLight+=vec3(.16,.34,.55)*edge+vec3(.02,.05,.09); diffuseColor.a=mix(.62,.96,edge);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'icicle'; return m;
};
/** An icicle that hangs from y = 0. */
export const icicle = (r, h, seed = 0) => { const n = 7, pts = Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return new THREE.Vector2(r * (1 - k) ** 1.15 * (1 + 0.22 * Math.sin(k * 21 + seed)) + 0.004, -h * k); }); return new THREE.LatheGeometry(pts, 7); };
/** Glass at the end of a tube, with something bright a long way behind it. */
export const lens = (shared) => (LENS ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: shared.time },
  vertexShader: 'varying vec2 q; varying vec3 n,v; void main(){ q=uv*2.-1.; vec4 m=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
  fragmentShader: `varying vec2 q; varying vec3 n,v; uniform float time; ${NOISE} ${HEAVENS} void main(){ vec2 p=q*2.+v.xy*1.6; float l=length(q), f=abs(dot(n,v)); vec3 c=cloudsAt(p*1.2)*2.4+starsAt(p*4.,.5,time)*1.8+vec3(.10,.30,.60)*pow(1.-f,2.)+vec3(.30,.75,1.3)*exp(-dot(q-v.xy*.6,q-v.xy*.6)*9.)*.8; c+=vec3(.35,.6,.9)*smoothstep(.82,1.,l)*.5; gl_FragColor=vec4(c,1.); }` }));

const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
/**
 * A brass telescope on its stand, looking along +z of the frame F and up by `pitch`. long: from end to end; r: radius of its wide end; high: of the axle.
 * Returns the discs of glass at either end, to be drawn with `lens`.
 */
export function telescope(b, F, { long = 5, r = 0.42, high = 2.1, pitch = 0.5, stand = true } = {}) {
  const T = F.clone().multiply(new THREE.Matrix4().makeTranslation(0, high, 0)).multiply(new THREE.Matrix4().makeRotationX(-pitch)), put = (g, c, m = T) => b.add(g, c, m), tube = (pts, c, seg) => put(lathe(pts, seg).rotateX(Math.PI / 2), c), L = long, glass = [];
  tube([[r * 0.50, -0.44 * L], [r * 0.52, -0.16 * L]], BRASS); tube([[r * 0.70, -0.20 * L], [r * 0.72, 0.16 * L]], ENAMEL); tube([[r * 0.86, 0.10 * L], [r * 0.90, 0.44 * L]], BRASS); tube([[r * 0.90, 0.42 * L], [r * 1.10, 0.44 * L], [r * 1.12, 0.56 * L], [r * 1.0, 0.56 * L]], COPPER); tube([[r * 0.16, -0.56 * L], [r * 0.30, -0.55 * L], [r * 0.24, -0.50 * L], [r * 0.30, -0.45 * L], [r * 0.54, -0.44 * L]], BRONZE);
  for (const [q, z, t] of [[0.55, -0.43, 0.10], [0.56, -0.30, 0.05], [0.76, -0.19, 0.12], [0.75, -0.04, 0.05], [0.77, 0.08, 0.05], [0.92, 0.11, 0.13], [0.92, 0.27, 0.05], [1.12, 0.44, 0.08], [1.13, 0.555, 0.10]]) put(new THREE.TorusGeometry(r * q, r * t, 8, 32).translate(0, 0, z * L), t > 0.09 ? BRASS : BRONZE);
  put(lathe([[r * 0.13, -0.30 * L], [r * 0.13, 0.02 * L], [r * 0.18, 0.02 * L], [r * 0.18, 0.08 * L]], 12).rotateX(Math.PI / 2).translate(0, r * 1.02, 0), COPPER); for (const z of [-0.24, -0.02]) put(new THREE.BoxGeometry(r * 0.12, r * 0.55, r * 0.14).translate(0, r * 0.80, z * L), BRASS);      // the finder
  for (const s of [-1, 1]) put(new THREE.TorusGeometry(r * 0.30, r * 0.05, 6, 20).rotateY(Math.PI / 2).translate(s * r * 0.72, 0, -0.34 * L), BRASS);
  glass.push(new THREE.CircleGeometry(r * 1.02, 28).translate(0, 0, 0.545 * L).applyMatrix4(T), new THREE.CircleGeometry(r * 0.17, 14).rotateY(Math.PI).translate(0, 0, -0.562 * L).applyMatrix4(T));
  if (stand) {
    const w = r * 1.15; for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(r * 0.22, r * 0.22, r * 0.35, 14).rotateZ(Math.PI / 2).translate(s * w, high, 0), BRASS, F); put(new THREE.BoxGeometry(r * 0.18, high * 0.42, r * 0.5).translate(s * w, high * 0.80, 0), BRONZE, F); }
    put(new THREE.BoxGeometry(w * 2.3, r * 0.30, r * 0.8).translate(0, high * 0.60, 0), BRASS, F); put(new THREE.TorusGeometry(r * 1.25, r * 0.09, 8, 36, Math.PI * 1.1).rotateZ(-0.2).rotateY(-Math.PI / 2).translate(w * 1.08, high, 0), COPPER, F); for (let i = 0; i < 12; i++) { const a = i * 0.29 - 0.2; put(new THREE.BoxGeometry(r * 0.12, r * 0.10, r * 0.12).translate(0, r * 1.36, 0).rotateX(a + 1.57).translate(w * 1.08, high, 0), BRASS, F); }
    put(lathe([[r * 1.7, 0], [r * 1.7, high * 0.05], [r * 1.3, high * 0.07], [r * 0.75, high * 0.12], [r * 0.45, high * 0.20], [r * 0.40, high * 0.44], [r * 0.60, high * 0.50], [r * 0.62, high * 0.55], [0, high * 0.56]], 20), BRONZE, F); for (const y of [0.055, 0.21, 0.50]) put(new THREE.TorusGeometry(r * (y < 0.1 ? 1.62 : y < 0.3 ? 0.46 : 0.62), r * 0.07, 7, 28).rotateX(Math.PI / 2).translate(0, high * y, 0), BRASS, F);
    for (let i = 0; i < 3; i++) put(sweep([v3(r * 1.0, high * 0.10, 0), v3(r * 1.7, high * 0.13, 0), v3(r * 2.1, high * 0.05, 0), v3(r * 2.25, 0.03, 0)], r * 0.13, v3(0, 0, 1), 7), BRASS, F.clone().multiply(new THREE.Matrix4().makeRotationY(i * 2.094 + 0.5)));
  }
  return glass;
}

/** Frosted windows with the night behind them. panes: [{ geo, F, d }]. */
export function frostMesh(panes, shared) {
  const g = mergeGeometries(panes.map(({ geo, F, d = 0.45 }) => { geo.translate(0, 0, d).applyMatrix4(F); return geo; }));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: shared.time, flash: shared.flash, dawn: shared.dawn, dim: shared.dim }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; varying vec3 w; uniform float time, flash, dawn, dim; ${NOISE} ${HEAVENS} void main(){ vec3 d=normalize(w-cameraPosition); vec2 s=vec2(w.x+w.z,w.y), sky=vec2(atan(d.x,d.z)*9.,d.y*9.);
      float e=min(min(u.x,1.-u.x)*1.6,min(u.y,(1.-u.y)*1.2)*2.2), f=n2(s*2.2)*.5+n2(s*6.+vec2(n2(s*3.)*3.,0.))*.3+n2(s*19.)*.2, fern=pow(1.-abs(2.*n2(vec2(s.x*7.+n2(s*4.)*2.,s.y*2.4))-1.),5.); float ice=clamp(smoothstep(.42,.05,e-f*.30)+fern*.22+.10,0.,1.);
      vec3 c=cloudsAt(sky*.35)*1.9+starsAt(sky*2.4,.35,time)*1.4+vec3(.05,.11,.22)+vec3(.05,.26,.20)*smoothstep(.2,.8,n2(vec2(sky.x*.5+time*.05,sky.y*.12)))*.7; c=mix(c,vec3(1.7,.95,.55)*(.6+.5*n2(sky*.4)),dawn); c=mix(c,mix(vec3(.34,.56,.86),vec3(1.5,.9,.62),dawn)*(.45+.75*f),ice); c*=(1.+flash*1.6)*(1.-.7*dim);
      vec2 lead=abs(fract(vec2(s.x*1.05,w.y*.72))-.5); c*=1.-.82*smoothstep(.445,.475,max(lead.x,lead.y)); gl_FragColor=vec4(c,1.); }` }));
}

/** Snow that sifts down round whoever is looking. bounds: x0, x1, z0, z1 of the room, and how thick it falls. */
export function snowMesh(count, high, shared, px, [x0, x1, z0, z1]) {
  const N = count, p = new Float32Array(N * 3), s = new Float32Array(N); for (let i = 0; i < N; i++) { p.set([rnd(i, 1) * 30, rnd(i, 2) * high, rnd(i, 3) * 30], i * 3); s[i] = rnd(i, 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, px, high: { value: high }, box: { value: new THREE.Vector4(x0, x1, z0, z1) }, dim: shared.dim },
    vertexShader: 'attribute float s; uniform float time,px,high; uniform vec4 box; varying float a; void main(){ vec3 p=position; p.y=mod(p.y-time*(.35+.5*s),high); p.x+=sin(time*.6+s*50.)*.6+time*.25; p.z+=cos(time*.5+s*80.)*.6; p.xz=mod(p.xz-cameraPosition.xz+15.,30.)-15.+cameraPosition.xz; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(px*(3.5+7.*s*s)/-m.z,1.,9.); a=smoothstep(.5,2.,-m.z)*smoothstep(0.,.5,p.y)*step(box.x,p.x)*step(p.x,box.y)*step(box.z,p.z)*step(p.z,box.w)*(.4+.6*s); }',
    fragmentShader: 'varying float a; uniform float dim; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.50,.68,.95)*a*(1.-dim*.7)*pow(max(0.,1.-r),1.3),1.); }' })); m.frustumCulled = false; m.renderOrder = 3; return m;
}

/** Constellations as lists of stars and the lines between them, for charts, ceilings and floors. */
export const FIGURES = [
  { name: 'URSA MAIOR', stars: [[0, 0], [0.9, 0.15], [1.5, 0.05], [2.1, -0.1], [2.2, -0.75], [3.2, -0.8], [3.3, 0.05]], lines: [0, 1, 2, 3, 4, 5, 6, 3] },
  { name: 'ORION', stars: [[0, 0], [1.2, 0.2], [0.45, 1.1], [0.65, 1.15], [0.85, 1.2], [0.1, 2.2], [1.3, 2.3], [0.6, -0.5]], lines: [0, 2, 3, 4, 1, 7, 0, null, 2, 5, null, 4, 6, 5] },
  { name: 'CYGNVS', stars: [[0, 0], [0.8, 0.5], [1.6, 1], [2.5, 1.6], [0.9, 1.6], [2.2, 0.2]], lines: [0, 1, 2, 3, null, 4, 2, 5] },
  { name: 'CASSIOPEIA', stars: [[0, 0], [0.6, 0.8], [1.2, 0.2], [1.9, 0.9], [2.5, 0.1]], lines: [0, 1, 2, 3, 4] },
  { name: 'LEO', stars: [[0, 0], [0.5, -0.5], [0.4, -1.1], [1, -1.3], [1.2, -0.7], [2.6, -0.5], [3.1, 0.1], [2.5, 0.2]], lines: [0, 1, 2, 3, null, 1, 4, 5, 6, 7, 0] },
  { name: 'SCORPIVS', stars: [[0, 0], [0.2, 0.5], [0.1, 1], [0.8, 0.6], [1.3, 0.9], [1.6, 1.6], [2.1, 2.1], [2.8, 2.0], [3, 1.5]], lines: [0, 1, 2, null, 1, 3, 4, 5, 6, 7, 8] },
  { name: 'AQVILA', stars: [[0, 0], [1, 0.2], [1.1, 0.7], [2.2, 0.1], [1.2, 1.7], [0.7, 0.9]], lines: [0, 1, 3, null, 1, 2, 4, null, 2, 5] },
];
/** A chart of the sky on blue vellum, inked in gold. */
export function chartTexture(seed = 0, W = 1024, H = 1024) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), R = Math.min(W, H) * 0.44, bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, R * 1.5); bg.addColorStop(0, '#1c3a78'); bg.addColorStop(0.7, '#0e1f4c'); bg.addColorStop(1, '#080f28'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) { g.fillStyle = i % 2 ? 'rgba(90,140,220,.05)' : 'rgba(0,0,10,.08)'; g.beginPath(); g.arc(rnd(i, seed) * W, rnd(i, seed + 1) * H, 10 + 70 * rnd(i, seed + 2), 0, 7); g.fill(); }
  const gold = '#d9a94e', faint = 'rgba(217,169,78,.38)'; g.translate(W / 2, H / 2); g.strokeStyle = gold; for (const [r, w] of [[1, 6], [0.96, 2], [0.88, 3], [0.60, 1.5], [0.30, 1.5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, R * r, 0, 7); g.stroke(); }
  for (let i = 0; i < 72; i++) { g.save(); g.rotate(i / 72 * 6.28319); g.strokeStyle = i % 6 ? faint : gold; g.lineWidth = i % 6 ? 1 : 2; g.beginPath(); g.moveTo(0, -R * (i % 6 ? 0.92 : 0.30)); g.lineTo(0, -R * 0.96); g.stroke(); g.restore(); } g.strokeStyle = faint; g.lineWidth = 2; g.beginPath(); g.ellipse(R * 0.12, 0, R * 0.66, R * 0.60, 0.3, 0, 7); g.stroke();
  for (let i = 0; i < 260; i++) { const a = rnd(i, seed + 4) * 6.283, r = Math.sqrt(rnd(i, seed + 5)) * R * 0.86, q = 1 + 2.4 * rnd(i, seed + 6) ** 4; g.fillStyle = '#eef4ff'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, q, 0, 7); g.fill(); }
  const n = FIGURES.length; for (let i = 0; i < 6; i++) { const f = FIGURES[(i + seed) % n], a = i / 6 * 6.283 + 0.4, s = R * 0.115, x = Math.cos(a) * R * 0.52 - s * 1.4, y = Math.sin(a) * R * 0.52; g.strokeStyle = '#9cc8ff'; g.lineWidth = 3; g.beginPath(); let up = true; for (const j of f.lines) { if (j === null) { up = true; continue; } const [u, v] = f.stars[j]; up ? g.moveTo(x + u * s, y - v * s) : g.lineTo(x + u * s, y - v * s); up = false; } g.stroke(); g.fillStyle = '#ffffff'; for (const [u, v] of f.stars) { g.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? 3.4 : 10, b = k * Math.PI / 4; g.lineTo(x + u * s + Math.cos(b) * q, y - v * s + Math.sin(b) * q); } g.fill(); } g.fillStyle = gold; g.font = `italic ${R * 0.055}px Georgia, serif`; g.fillText(f.name, x, y + s * 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** The lines and stars of a figure in glowing threads. at(u, v): where on whatever it is drawn on. */
export function drawn(figure, at, size, parts, w = 0.02) { const P = figure.stars.map(([u, v]) => at(u * size, v * size)); let last = null; for (const j of figure.lines) { if (j !== null && last !== null) { const a = P[last], b = P[j], d = b.clone().sub(a), l = d.length(); parts.push(new THREE.CylinderGeometry(w, w, l, 5).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize())).setPosition(a.clone().add(b).multiplyScalar(0.5)))); } last = j; } for (const p of P) parts.push(new THREE.OctahedronGeometry(w * 7).translate(p.x, p.y, p.z)); }
/** Something that shines by itself. */
export const shine = (geos, colour, shared, level = { value: 1 }) => new THREE.Mesh(mergeGeometries(geos.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; })), new THREE.ShaderMaterial({ uniforms: { time: shared.time, level, tint: { value: new THREE.Vector3(...colour) } }, vertexShader: 'varying vec3 n,v,w; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); w=(modelMatrix*vec4(position,1.)).xyz; n=normalize(normalMatrix*normal); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 n,v,w; uniform float time,level; uniform vec3 tint; void main(){ float f=abs(dot(normalize(n),normalize(v))); gl_FragColor=vec4(tint*level*(.45+.75*f)*(.88+.12*sin(time*1.7+w.x*2.+w.z*1.3+w.y)),1.); }' }));

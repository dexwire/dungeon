import * as THREE from 'three';
import { arc, GLASS } from './glass.js';
import { Mason, frame, archPoints, opening, slab, sweep, trim, v3, column, pierRings, web, vault, groin, rnd, STONE, PALE, DARK, GOLD, IRON, WAX } from './masonry.js';
import { DOOR } from './doors.js';
import { litStone, glassMesh, bannerMesh, flameMesh, beamMesh } from './glow.js';

/**
 * The second level, in metres: a vaulted lane from the doors of the crypt, an arch, then a graveyard court up to the front of the cathedral.
 * All of it is indoors. The court lies inside a great hall whose vault is stone at the sides and leaded glass along the middle, so the moon still falls on the graves.
 * Like the cathedral it casts no real shadows; the shader knows the shape of the skylight and works out where the moon comes through.
 */
export const YARD = { gate: -112, arch: -84, front: -18.6, lane: 13, court: 27, wall: 11, door: DOOR, flame: [0, -50], pass: { a: 4.2, spring: 6, rise: 4.6 } };
const ROOF = { half: 28.6, spring: 16, glass: 17, bays: 6 }, LANE = { spring: 9, rise: 13.5, bays: 3, hole: [-2.5, -98, 3.6] };      // the hall round the court, and the vault over the lane with the hole in it
const Y = YARD, FAR = 60, BAY = (Y.front - Y.arch) / ROOF.bays, STEP = (Y.arch - 1.2 - Y.gate) / LANE.bays, LAMPS = [-102, -90, -78, -66, -54, -42, -30], ROSE = { y: 21, r: 6.4 };
const MOON = new THREE.Vector3(-0.27, 0.92, -0.28).normalize();
const EARTH = [0.13, 0.12, 0.13], BARK = [0.17, 0.13, 0.13], GRASS = [0.13, 0.20, 0.15], SLATE = [0.13, 0.14, 0.20];

const LIGHT = /* glsl */`
  uniform float rose;
  // moonlight comes through the skylight, past its ribs and leads, and through the hole over the lane
  vec3 moon(vec3 p){
    if(p.z<-85.){ vec3 g=p+moonDir*(max(0.,20.-p.y)/moonDir.y); return vec3(.50,.68,1.)*smoothstep(4.,2.9,length(g.xz-vec2(-2.5,-98.))+n2(g.xz)*1.1)*1.3; }
    vec3 q=p+moonDir*(max(0.,34.-p.y)/moonDir.y); float u=abs(q.x), rib=abs(fract((q.z+84.)/10.9+.5)-.5)*10.9, bar=min(abs(u-8.5),u), lead=min(abs(fract(q.z/2.725+.5)-.5)*2.725,abs(fract(q.x/2.83+.5)-.5)*2.83);
    float lit=smoothstep(17.3,16.6,u)*smoothstep(-19.,-19.6,q.z)*smoothstep(-83.6,-83.,q.z)*smoothstep(.35,.85,rib)*smoothstep(.12,.45,bar)*(.55+.45*smoothstep(.05,.22,lead)); if(p.z>-18.4) lit*=.5;
    vec3 tint=mix(vec3(.50,.68,1.),mix(vec3(.62,.40,1.),vec3(.25,.75,1.),h2(floor(q.xz/vec2(2.83,2.725))+31.)),step(.80,h2(floor(q.xz/vec2(2.83,2.725))))*.8);
    return tint*lit*(.80+.4*n2(p.xz*.045+vec2(time*.03,0.)))*1.15;
  }
  vec3 lamp(vec3 p, vec3 n, vec3 at, float k){ vec3 d=at-p; float l=dot(d,d); return vec3(max(0.,dot(n,d)/sqrt(l+.01)*.62+.38)*k/(1.+.26*l)*flick(at.z+at.x)); }
  vec3 lamps(vec3 p, vec3 n){
    float z=clamp(floor((p.z+102.)/12.+.5),0.,6.)*12.-102.; vec3 warm=lamp(p,n,vec3(-5.2,3.1,z),3.6)+lamp(p,n,vec3(5.2,3.1,z),3.6)+lamp(p,n,vec3(-7.6,2.5,-22.4),5.5)+lamp(p,n,vec3(7.6,2.5,-22.4),5.5);
    return vec3(1.,.47,.15)*warm+vec3(.55,.22,1.)*lamp(p,n,vec3(0.,4.6,-50.),13.);
  }
  // the rose window throws its colours down into the court
  vec3 roseLight(vec3 p){ vec2 q=vec2(p.x,p.y-18.6-p.z-21.)/12.8+.5; return any(greaterThan(abs(q-.5),vec2(.5)))?vec3(0.):textureLod(panes,vec2(.5+q.x*.5,.25+q.y*.75),2.5).rgb*rose; }
  vec3 night(vec3 p, vec3 n){
    vec3 c=mix(vec3(.105,.095,.150),vec3(.185,.255,.400),n.y*.5+.5); c+=vec3(.10,.05,.10)*exp(-max(0.,p.y)*.2)+vec3(.05,.07,.13)*max(0.,-n.z);
    if(p.z<-85.) c*=.72; else c+=vec3(.05,.06,.10)*smoothstep(12.,30.,p.y);
    return c*(1.+flash*2.)+flash*vec3(.10,.20,.36)*(.5+.5*n.y);
  }`;
const SHADE = 'vec3 lit=night(wp,N)+lamps(wp,N); float facing=dot(N,moonDir); if(facing>0.) lit+=moon(wp)*facing*1.25; lit+=roseLight(wp)*max(0.,dot(N,vec3(0.,.707,.707)))*2.6;';
const PAVED = 'float dirt=n2(wp.xz*.6)*.9+n2(wp.xz*2.3)*.4, edge=min(abs(wp.x)-3.3,length(wp.xz-vec2(0.,-50.))-8.2); edge=min(edge,-26.5-wp.z<0.?abs(wp.x)-9.:9.); float paved=smoothstep(.5,-.2,edge+(dirt-.65)*1.9); N=normalize(mix(vec3(0.,1.,0.),N,.25+.75*paved));';
const FLOOR = /* glsl */`
  float blade=n2(wp.xz*vec2(17.,23.)), green=smoothstep(.45,.75,n2(wp.xz*.23+7.)); vec3 soil=mix(vec3(.060,.050,.055),vec3(.050,.085,.055),green)*(.55+.9*blade); vec3 base=mix(soil,diffuseColor.rgb*(.8+.35*n2(wp.xz*.5)),paved);
  float wet=smoothstep(.60,.72,n2(wp.xz*.31+11.)+.10*paved); base*=1.-.55*wet;
  reflectedLight.indirectDiffuse+=base*lit*1.2*grime;
  // standing water: the rose window, the sky and the lamps upside down
  vec3 V=normalize(wp-cameraPosition), R=reflect(V,normalize(mix(vec3(0.,1.,0.),N,.05*(1.-wet)+.015))); R.y=max(R.y,.02); float fres=.05+.8*pow(1.-max(0.,-V.y),4.); vec3 refl=vec3(.05,.085,.13)*(1.+flash*6.);
  if(R.z>.05){ vec3 q=wp+R*((-18.6-wp.z)/R.z); vec2 g=vec2(q.x,q.y-21.)/12.8+.5; if(all(lessThan(abs(g-.5),vec2(.5)))) refl+=textureLod(panes,vec2(.5+g.x*.5,.25+g.y*.75),2.).rgb*2.4*rose; else if(abs(q.x)<27.&&q.y<38.) refl*=.4; }
  if(wp.z<-85.) refl*=.25; else { vec3 q=wp+R*(34./R.y); refl*=mix(.35,1.,smoothstep(17.5,16.5,abs(q.x))*smoothstep(.3,.7,abs(fract((q.z+84.)/10.9+.5)-.5)*10.9)); }
  float lz=clamp(floor((wp.z+R.z*5.+102.)/12.+.5),0.,6.)*12.-102.; for(int i=0;i<2;i++){ vec3 d=normalize(vec3(i==0?-5.2:5.2,3.1,lz)-wp); refl+=vec3(2.6,1.15,.34)*pow(max(0.,dot(R,d)),220.); }
  refl+=vec3(1.1,.45,2.2)*pow(max(0.,dot(R,normalize(vec3(0.,4.8,-50.)-wp))),90.);
  reflectedLight.directDiffuse+=refl*fres*(wet*.9+.10*paved);`;

/** Height of the hall's vault at x metres from its middle. */
const crown = (x) => ROOF.spring + 0.64 * arc(Math.min(Math.abs(x), ROOF.half), ROOF.half, 33);
const inHole = (x, z) => Math.hypot(x - LANE.hole[0], z - LANE.hole[1]) < LANE.hole[2] + 0.5 * Math.sin(Math.atan2(z - LANE.hole[1], x - LANE.hole[0]) * 5) + 0.3 * Math.sin(x * 3 + z * 2);
/** Underside of the roof above a point. */
export function yardCeiling(x, z) {
  if (z > Y.arch + 0.8) return crown(x);
  const v = (((z - Y.gate) % STEP) + STEP) % STEP - STEP / 2; return LANE.spring + groin(Math.min(Math.abs(x), Y.lane), Y.lane, v, STEP / 2, LANE.rise);
}

export class Yard {
  /** Same arguments as Cathedral. spots: where enemies stand, kept clear of graves. */
  constructor(scene, shared, flags, cut, solids, spots) {
    this.shared = { ...shared, moonDir: { value: MOON } }; this.group = new THREE.Group(); scene.add(this.group); this.px = { value: 1 }; this.flames = []; this.panes = []; this.spots = spots; this.solids = solids;
    const k = new Mason((z) => (z < Y.arch ? 0 : z < -40 ? 1 : 2)), wall = (tex) => litStone(this.shared, tex, { key: 'yard', light: LIGHT, shade: SHADE });
    this._walls(k); this._roof(k); this._front(k); this._court(k); this._graves(k); for (const m of k.build(wall(cut))) this.group.add(m);
    const g = new THREE.PlaneGeometry(60, 97).rotateX(-Math.PI / 2).translate(0, 0, -65.5), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, -p.getZ(i) / 6);
    const floor = new THREE.Mesh(g, litStone(this.shared, flags, { key: 'yard', light: LIGHT, shade: PAVED + SHADE, ground: FLOOR })); floor.material.color.setRGB(2.2, 2.2, 2.4); floor.receiveShadow = true;
    const S = Y.lane - 0.12; this.group.add(floor, glassMesh(this.panes, this.shared, this.shared.rose), flameMesh(this.flames, this.shared, this.px), ...bannerMesh([-96, -90].flatMap((z) => [[-S, z, -1, 9.2], [S, z, 1, 9.2]]), wall), this._mist(), this._skylight(), beamMesh([...[-6, -1, 4, 9].flatMap((x, i) => [-70, -48].map((z) => ({ a: v3(x - 3, 33, z - 6 + i), b: v3(x + 2, 33, z + 6 - i), dir: MOON, len: 34, c: [0.15, 0.20, 0.34] }))), ...[-1.6, 1.2].map((o, i) => ({ a: v3(LANE.hole[0] + o, 19, LANE.hole[1] - 3), b: v3(LANE.hole[0] - o, 19, LANE.hole[1] + 3), dir: MOON, len: 20.5, c: [0.26, 0.36, 0.60] }))], this.shared), beamMesh([-4, -1.4, 1.4, 4].map((x, i) => ({ a: v3(x - 1.6, 21, -19), b: v3(x + 1.6, 22, -19), dir: v3(0, 0.707, 0.707), len: 27, c: i % 2 ? [0.34, 0.20, 0.62] : [0.20, 0.26, 0.66] })), this.shared, this.shared.rose));
    this.group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); this._collide();
  }

  _merlons(k, F, u0, u1, y) { for (let u = Math.ceil(u0 / 1.8) * 1.8 + 0.45; u < u1 - 0.4; u += 1.8) k.add(new THREE.BoxGeometry(0.9, 1.1, 0.7).translate(u, y + 0.55, 0.35), STONE, F); }

  /** Round tower with battlements, built into the wall. */
  _drum(k, x, z, r, h) {
    k.add(new THREE.CylinderGeometry(r, r * 1.08, h, 18, 1, true).translate(x, h / 2, z), STONE); k.add(new THREE.CylinderGeometry(r * 1.16, r, 1.2, 18, 1, true).translate(x, h + 0.6, z), PALE); k.add(new THREE.CylinderGeometry(r * 1.16, r * 1.16, 0.1, 18).translate(x, h + 1.2, z), DARK);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; k.add(new THREE.BoxGeometry(0.9, 1.1, 0.5).rotateY(a).translate(x + Math.sin(a) * r * 1.08, h + 1.7, z + Math.cos(a) * r * 1.08), STONE); }
    const a = Math.atan2(-x, -50 - z); for (const [y, o] of [[0.45, -0.3], [0.78, 0.35]]) this.flames.push([x + Math.sin(a + o) * r * 1.06, h * y, z + Math.cos(a + o) * r * 1.06, 2.4]);
    this.solids.push([x, z, r * 1.08 + 0.5, FAR]);
  }

  _walls(k) {
    const run = (F, u0, u1, tall = false) => {
      k.add(slab(u0, u1, 0, tall ? 22.6 : Y.wall, [], 1.6), STONE, F); k.add(new THREE.BoxGeometry(u1 - u0, 0.35, 0.5).translate((u0 + u1) / 2, Y.wall - 1.3, 0), PALE, F); k.add(new THREE.BoxGeometry(u1 - u0, 0.9, 0.4).translate((u0 + u1) / 2, 0.45, 0), DARK, F); if (!tall) this._merlons(k, F, u0, u1, Y.wall);
      for (let u = Math.ceil(u0 / 6) * 6; u < u1 - 1; u += 6) { if (u < u0 + 1) continue; k.add(new THREE.BoxGeometry(1.1, 7.4, 1.1).translate(u, 3.7, 0), STONE, F); k.add(new THREE.ConeGeometry(0.85, 1.5, 4).rotateY(Math.PI / 4).translate(u, 8.1, 0), PALE, F); if (u + 5 < u1) k.add(sweep([v3(u + 1.1, 0.9, 0), ...trim(archPoints(u + 3, 1.9, 4.6, 2.6, 6), 0), v3(u + 4.9, 0.9, 0)], 0.17), PALE, F, { box: false }); }
    };
    for (const s of [-1, 1]) { const u = (z) => -s * z, seg = (x, z0, z1, tall) => run(frame(s * x, 0, s * Math.PI / 2), Math.min(u(z0), u(z1)), Math.max(u(z0), u(z1)), tall); seg(Y.lane, Y.gate, Y.arch - 1, true); seg(Y.court, Y.arch, Y.front); }
    // the way up from the crypt
    const G = frame(0, Y.gate, Math.PI), D = Y.door; k.add(slab(-14, 14, 0, 22.8, [], 1.6, { u: 0, ...D }), STONE, G); for (let i = 0; i < 4; i++) k.add(sweep([v3(-D.a - i * 0.36, 0, -i * 0.12), ...trim(archPoints(0, D.a + i * 0.36, D.spring, D.rise + i * 0.44), -i * 0.12), v3(D.a + i * 0.36, 0, -i * 0.12)], 0.21), i % 2 ? GOLD : PALE, G, { box: false }); k.add(new THREE.BoxGeometry(26, 0.35, 0.5).translate(0, 12.2, 0), PALE, G);
    // the arch between lane and court
    const A = frame(0, Y.arch - 1.2, 0); k.add(slab(-28, 28, 0, 14, [], 2.4, { u: 0, ...Y.pass }), STONE, A); for (const d of [0, 2.4]) { k.add(new THREE.BoxGeometry(56, 0.35, 0.4).translate(0, 12.4, d), PALE, A); for (const [r, o, c] of [[0.32, 0, PALE], [0.18, 0.55, GOLD]]) k.add(sweep([v3(-Y.pass.a - o, 0, d), ...trim(archPoints(0, Y.pass.a + o, Y.pass.spring, Y.pass.rise + o), d), v3(Y.pass.a + o, 0, d)], r), c, A, { box: false }); }
    for (const s of [-1, 1]) { this._drum(k, s * 27.4, Y.arch, 4.2, 19); this._drum(k, s * 28.2, Y.flame[1], 3.2, 16); }
  }

  /** The great hall over the court, and the vault over the lane. */
  _roof(k) {
    const { half: H, spring: S, glass: E } = ROOF, back = Y.arch + 0.3, side = v3(0, 0, 1), profile = (z, a = -H, b = H, n = 32) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return v3(x, crown(x), z); });
    for (let i = 0; i < LANE.bays; i++) vault(k, 0, Y.gate + STEP * (i + 0.5), Y.lane, STEP / 2, LANE.spring, LANE.rise, { gone: inHole, n: 16, rib: 0.26 }); for (let i = 1; i < LANE.bays; i++) k.add(sweep(trim(archPoints(0, Y.lane, LANE.spring, LANE.rise, 14), Y.gate + STEP * i), 0.4), STONE, undefined, { box: false });
    for (const s of [-1, 1]) for (let i = 1; i < LANE.bays; i++) k.add(column(0.55, [[0, 1.4, 1], [0.5, 1.4, 1], [0.7, 1, 0], [8.3, 1, 0], [8.9, 1.5, 0.6], [9.1, 1.6, 1], [9.1, 0, 1]], 6, 24).translate(s * Y.lane, 0, Y.gate + STEP * i), PALE, undefined, { box: false });
    // walls behind the old battlements, with a row of windows
    for (const s of [-1, 1]) { const F = frame(s * H, 0, s * Math.PI / 2), us = Array.from({ length: ROOF.bays * 2 }, (_, i) => -s * (Y.arch + BAY * (i + 0.5) / 2)), w = { a: 0.95, y: 12.6, spring: 14.4, rise: 1.7 }; k.add(slab(Math.min(-s * Y.arch, -s * Y.front), Math.max(-s * Y.arch, -s * Y.front), 10.8, S + 0.5, us.map((u) => opening(u, w, 5)), 0.8), STONE, F); for (const u of us) { k.add(sweep(trim(opening(u, w, 5), 0), 0.13), PALE, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(1.9, 3.5).translate(u, 14.35, 0), F, region: GLASS.tall, d: 0.4, glow: 1.0 }); } }
    // stone on the haunches, ribs right across, and iron and gold along the glass
    for (const s of [-1, 1]) { const g = web((u, v) => { const t = s > 0 ? u : 1 - u, x = s * (E + (H - E) * Math.sin(t * Math.PI / 2)); return v3(x, crown(x), back + (Y.front - back) * v); }, 10, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getZ(i), p.getY(i) - Math.abs(p.getX(i)) * 0.45); k.add(g, STONE, undefined, { box: false }); k.add(sweep([v3(s * E, crown(E) - 0.1, back), v3(s * E, crown(E) - 0.1, Y.front)], 0.55, v3(1, 0, 0), 8), PALE, undefined, { box: false }); k.add(sweep([v3(s * 8.5, crown(8.5) - 0.05, back), v3(s * 8.5, crown(8.5) - 0.05, Y.front)], 0.26, v3(1, 0, 0)), IRON, undefined, { box: false }); }
    k.add(sweep([v3(0, crown(0) - 0.1, back), v3(0, crown(0) - 0.1, Y.front)], 0.4, v3(1, 0, 0), 8), GOLD, undefined, { box: false });
    for (let i = 0; i <= ROOF.bays; i++) { const z = Y.arch + BAY * i + (i ? 0 : 0.6); k.add(sweep(profile(z).map((p) => p.setY(p.y - 0.15)), 0.62, side, 8), PALE, undefined, { box: false }); k.add(sweep(profile(z).map((p) => p.setY(p.y - 0.75)), 0.2, side), GOLD, undefined, { box: false }); if (i && i < ROOF.bays) { k.add(new THREE.CylinderGeometry(1.1, 0.7, 0.7, 12).translate(0, crown(0) - 0.6, z), GOLD); for (const s of [-1, 1]) if (Math.abs(z - Y.flame[1]) > 4) k.add(column(0.6, [[11, 1.2, 1], [11.6, 1, 0], [S - 0.6, 1, 0], [S + 0.2, 1.7, 1], [S + 0.4, 0, 1]], 6, 24).translate(s * (H - 0.35), 0, z), PALE, undefined, { box: false }); } }
    // the end wall over the arch
    const end = new THREE.Shape(), F = frame(0, back, Math.PI), rows = [-12, -6, 0, 6, 12].map((u) => [u, { a: 2.1, y: 23.2, spring: 30.4 - Math.abs(u) * 0.32, rise: 3 }]); end.moveTo(-H, 13.8); end.lineTo(H, 13.8); for (const p of profile(0).reverse()) end.lineTo(p.x, p.y + 0.3); end.closePath(); for (const [u, w] of rows) end.holes.push(new THREE.Path(opening(u, w, 8)));
    k.add(new THREE.ExtrudeGeometry(end, { depth: 0.9, bevelEnabled: false }), STONE, F); for (const [u, w] of rows) { const top = w.spring + w.rise; k.add(sweep(trim(opening(u, w, 8), 0), 0.22), PALE, F, { box: false }); this.panes.push({ geo: new THREE.PlaneGeometry(4.2, top - w.y).translate(u, (top + w.y) / 2, 0), F, region: GLASS.nave, d: 0.5, glow: 1.0 }); } k.add(new THREE.BoxGeometry(56, 0.4, 0.6).translate(0, 21.6, 0), PALE, F);
    for (const s of [-1, 1]) k.add(slab(Math.min(s * 27, s * 29), Math.max(s * 27, s * 29), 0, 24, [], 0.6), STONE, frame(0, Y.front - 1.7, 0));      // closes the corner beside the towers
  }

  /** Leaded glass along the top of the hall: mostly clear, so the sky and the towers outside show through it. */
  _skylight() {
    const g = web((u, v) => { const x = (u * 2 - 1) * ROOF.glass; return v3(x, crown(x) + 0.1, Y.arch + (Y.front - Y.arch) * v); }, 24, 1);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { flash: this.shared.flash, time: this.shared.time },
      vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 w; uniform float flash, time; float h(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); }
        float bar(float x, float n, float wide){ float d=abs(fract(x/n+.5)-.5)*n, a=fwidth(x); return (1.-smoothstep(wide,wide+a,d))*min(1.,wide*2.5/max(a,.001)); }
        void main(){ vec2 c=floor(w.xz/vec2(2.83,2.725)), q=vec2(w.x+w.z,w.x-w.z)*.72; float id=h(c), k=h(floor(q)+7.);
          vec3 glass=vec3(.16,.23,.38)*(.55+.6*k); glass=mix(glass,id>.9?vec3(.36,.12,.62):vec3(.06,.36,.50),step(.80,id)*.85); glass*=1.+flash*4.;
          float lead=max(bar(q.x,1.,.035),bar(q.y,1.,.035))*.8, frame=max(bar(w.x,2.83,.13),bar(w.z,2.725,.13)); float a=max(lead,frame);
          gl_FragColor=vec4(mix(glass,vec3(.012,.014,.022),a),mix(.50+.25*step(.80,id),1.,a)); }` })); m.renderOrder = 1.5; return m;
  }

  /** The west front of the cathedral. */
  _front(k) {
    const F = frame(0, Y.front, 0), D = Y.door, circle = (r, n = 40) => Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(Math.cos(i / n * 6.2832) * r, ROSE.y + Math.sin(i / n * 6.2832) * r));
    k.add(slab(-15, 15, 0, 34, [circle(ROSE.r)], 1.0, { u: 0, ...D }), STONE, F); for (const [r, w, c, z] of [[6.4, 0.34, PALE, 0], [7.1, 0.24, GOLD, -0.1], [7.8, 0.34, PALE, -0.1]]) k.add(sweep(trim(circle(r), z), w), c, F, { box: false });
    this.panes.push({ geo: new THREE.PlaneGeometry(12.8, 12.8).translate(0, ROSE.y, 0), F, region: GLASS.rose, d: 0.7, glow: 1.5 });
    const gable = new THREE.Shape(); gable.moveTo(-15, 34); gable.lineTo(15, 34); gable.lineTo(0, 50); gable.closePath(); k.add(new THREE.ExtrudeGeometry(gable, { depth: 1.0, bevelEnabled: false }), STONE, F); k.add(sweep([v3(-15, 34, -0.1), v3(0, 50, -0.1), v3(15, 34, -0.1)], 0.45), PALE, F, { box: false });
    for (const y of [12.2, 30.2, 34]) k.add(new THREE.BoxGeometry(30, 0.4, 0.7).translate(0, y, 0), PALE, F);
    for (let i = -3; i <= 3; i++) { const w = { a: 1.05, y: 31.0, spring: 32.0, rise: 1.4 }; k.add(new THREE.PlaneGeometry(2.1, 2.2).rotateY(Math.PI).translate(i * 3.4, 31.9, -0.06), DARK, F); k.add(sweep(trim(opening(i * 3.4, w, 5), -0.05), 0.14), PALE, F, { box: false }); }
    // the great portal: rings of moulding stepping outwards, under a pointed hood
    for (let i = 0; i < 5; i++) { const o = i * 0.42, z = -i * 0.32; k.add(sweep([v3(-D.a - o, 0, z), ...trim(archPoints(0, D.a + o, D.spring, D.rise + o * 1.25), z), v3(D.a + o, 0, z)], 0.25), i % 2 ? GOLD : PALE, F, { box: false }); }
    k.add(sweep([v3(-6.2, 7.4, -1.3), v3(0, 13.7, -1.3), v3(6.2, 7.4, -1.3)], 0.3), PALE, F, { box: false }); for (const s of [-1, 1]) { k.add(column(0.55, pierRings(7.4), 8, 32).translate(s * 6.2, 0, -1.1), PALE, F, { box: false }); k.add(new THREE.ConeGeometry(0.6, 2.8, 6).translate(s * 6.2, 8.9, -1.1), GOLD, F); }
    // two towers
    for (const s of [-1, 1]) {
      const x = s * 21, w = 12.4, T = frame(x, Y.front - 1.6, 0), tall = { a: 1.7, y: 14.5, spring: 24, rise: 3.6 }, bell = { a: 1.3, y: 33.5, spring: 39.5, rise: 2.8 };
      k.add(slab(-w / 2, w / 2, 0, 46, [opening(0, tall, 8), opening(-2.6, bell, 6), opening(2.6, bell, 6)], 0.9), STONE, T); k.add(new THREE.PlaneGeometry(w - 1, 12).rotateY(Math.PI).translate(0, 38, 0.88), DARK, T); this.panes.push({ geo: new THREE.PlaneGeometry(3.4, 13.1).translate(0, 21.05, 0), F: T, region: GLASS.tall, d: 0.6, glow: 1.2 });
      for (const q of [-1, 1]) { k.add(new THREE.PlaneGeometry(2.4, 46).rotateY(q * Math.PI / 2).translate(q * w / 2, 23, 1.2), STONE, T); k.add(new THREE.PlaneGeometry(9, 32).rotateY(q * Math.PI / 2).translate(q * w / 2, 30, 5), STONE, T); for (const [y, b, d] of [[7, 1.9, 1.5], [19, 1.6, 1.1], [32, 1.3, 0.8]]) { k.add(new THREE.BoxGeometry(b, y === 7 ? 14 : 13, d).translate(q * (w / 2 - 0.5), y, 0), STONE, T); k.add(new THREE.ConeGeometry(b * 0.72, 1.8, 4).rotateY(Math.PI / 4).translate(q * (w / 2 - 0.5), y + (y === 7 ? 7.8 : 7.3), 0), PALE, T); } k.add(new THREE.ConeGeometry(0.9, 6, 4).rotateY(Math.PI / 4).translate(q * (w / 2 - 0.8), 49, 0.8), PALE, T); this.flames.push([x + q * 2.6, 35.4, Y.front - 1.2, 3.2]); }
      k.add(sweep(trim(opening(0, tall, 8), 0), 0.24), PALE, T, { box: false }); for (const u of [-2.6, 2.6]) k.add(sweep(trim(opening(u, bell, 6), 0), 0.2), GOLD, T, { box: false }); for (const y of [12.2, 30.2, 46]) k.add(new THREE.BoxGeometry(w + 0.5, 0.4, 0.8).translate(0, y, 0), PALE, T);
      k.add(new THREE.ConeGeometry(7.2, 22, 8, 1, true).rotateY(Math.PI / 8).translate(0, 57, 5), SLATE, T);
      const blind = { a: 2.3, y: 0, spring: 5, rise: 3.6 }; k.add(new THREE.PlaneGeometry(4.6, 8.6).rotateY(Math.PI).translate(0, 4.3, -0.04), DARK, T); k.add(slab(-3.2, 3.2, 0, 9.6, [], 0.35, { u: 0, a: blind.a, spring: blind.spring, rise: blind.rise }).translate(0, 0, -0.35), STONE, T); k.add(sweep([v3(-2.3, 0, -0.4), ...trim(archPoints(0, 2.3, 5, 3.6), -0.4), v3(2.3, 0, -0.4)], 0.22), GOLD, T, { box: false });
    }
  }

  _court(k) {
    // lanterns along the way
    for (const z of LAMPS) for (const s of [-1, 1]) { const x = s * 5.2; k.add(new THREE.CylinderGeometry(0.06, 0.10, 2.8, 7).translate(x, 1.4, z), IRON); k.add(new THREE.CylinderGeometry(0.26, 0.34, 0.3, 7).translate(x, 0.15, z), IRON); k.add(new THREE.CylinderGeometry(0.26, 0.16, 0.12, 6).translate(x, 2.82, z), IRON); k.add(new THREE.ConeGeometry(0.34, 0.34, 6).translate(x, 3.52, z), IRON); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; k.add(new THREE.BoxGeometry(0.03, 0.5, 0.03).translate(x + Math.cos(a) * 0.23, 3.1, z + Math.sin(a) * 0.23), IRON); } this.flames.push([x, 3.12, z, 2.0]); this.solids.push([x, z, 0.75, 3.6]); }
    for (const s of [-1, 1]) { k.add(column(0.5, pierRings(1.7), 6, 24).translate(s * 7.6, 0, -22.4), PALE, undefined, { box: false }); k.add(new THREE.CylinderGeometry(0.85, 0.4, 0.45, 10).translate(s * 7.6, 2.0, -22.4), IRON); for (let i = 0; i < 4; i++) this.flames.push([s * 7.6 + Math.cos(i * 1.57) * 0.3, 2.65 + (i % 2) * 0.15, -22.4 + Math.sin(i * 1.57) * 0.3, 5]); this.solids.push([s * 7.6, -22.4, 1.4, 3]); }
    // the violet fire
    const [x, z] = Y.flame, pts = [[0, 0], [4.3, 0], [4.3, 0.35], [3.9, 0.45], [3.9, 0.95], [4.2, 1.05], [4.2, 1.25], [3.5, 1.25], [3.5, 0.75], [0, 0.75]].map((p) => new THREE.Vector2(...p)); k.add(new THREE.LatheGeometry(pts, 8).toNonIndexed().translate(x, 0, z), PALE);
    k.add(column(0.9, pierRings(3.4)).translate(x, 0, z), PALE, undefined, { box: false }); k.add(new THREE.CylinderGeometry(1.5, 0.7, 0.8, 8).translate(x, 3.8, z), IRON); for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 0.65 : 0; this.flames.push([x + Math.cos(a) * r, 4.85 + (i ? 0 : 0.5), z + Math.sin(a) * r, i ? 7.5 : 11, 1]); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.2832, X = x + Math.cos(a) * 3.85, Z = z + Math.sin(a) * 3.85; k.add(new THREE.CylinderGeometry(0.07, 0.08, 0.3, 7).translate(X, 1.4, Z), WAX); this.flames.push([X, 1.65, Z, 1]); }
    this.solids.push([x, z, 4.8, 1.3], [x, z, 1.9, 4.6]);
    // bare trees
    const limb = (from, dir, len, r, depth, seed) => {
      const list = [from.clone()], d = dir.clone(); for (let i = 1; i <= 4; i++) { d.x += (rnd(seed, i) - 0.5) * 0.5; d.z += (rnd(seed, i + 9) - 0.5) * 0.5; d.y += 0.06; d.normalize(); list.push(list.at(-1).clone().addScaledVector(d, len / 4)); }
      const g = sweep(list, r, v3(0.3, 0.1, 1).normalize(), depth > 1 ? 6 : 4), p = g.attributes.position, n = depth > 1 ? 7 : 5; for (let i = 0; i < p.count; i++) { const j = Math.floor(i / n), c = list[j], t = 1 - 0.45 * j / 4; p.setXYZ(i, c.x + (p.getX(i) - c.x) * t, c.y + (p.getY(i) - c.y) * t, c.z + (p.getZ(i) - c.z) * t); } k.add(g, BARK, undefined, { box: false });
      if (depth) for (let i = 0; i < (depth > 2 ? 4 : 3); i++) { const a = rnd(seed, i + 20) * 6.28; limb(list[i ? Math.min(4, i + 1) : 4], v3(Math.cos(a) * 0.9, 0.55 + rnd(seed, i + 30) * 0.4, Math.sin(a) * 0.9).normalize(), len * (0.55 + 0.2 * rnd(seed, i + 40)), r * 0.52, depth - 1, seed * 3.1 + i + 1); }
    };
    this.trees = [[-22.5, -74], [22, -68], [-23, -40], [23.5, -37], [-10.8, -106], [10.6, -88]]; this.trees.forEach(([X, Z], i) => { limb(v3(X, -0.1, Z), v3(0, 1, 0), 3.8 + rnd(i, 3), 0.42, 3, i + 2); this.solids.push([X, Z, 0.95, 4]); });
    // two family vaults
    this.crypts = [[-21.5, -57], [21.5, -57]]; for (const [X, Z] of this.crypts) { const s = Math.sign(X), F = frame(X - s * 2.6, Z, s * Math.PI / 2), roof = new THREE.Shape(); roof.moveTo(-3.3, 4.6); roof.lineTo(3.3, 4.6); roof.lineTo(0, 7.6); roof.closePath(); k.add(slab(-3, 3, 0, 4.6, [], 5.2, { u: 0, a: 1.1, spring: 2.2, rise: 1.3 }), STONE, F); k.add(new THREE.ExtrudeGeometry(roof, { depth: 5.8, bevelEnabled: false }).translate(0, 0, -0.3), SLATE, F); k.add(new THREE.PlaneGeometry(2.4, 3.6).rotateY(Math.PI).translate(0, 1.8, 0.8), DARK, F); k.add(sweep([v3(-1.1, 0, 0), ...trim(archPoints(0, 1.1, 2.2, 1.3, 6), 0), v3(1.1, 0, 0)], 0.15), GOLD, F, { box: false }); this._cross(k, X - s * 2.6, 7.6, Z, 1.3, s * Math.PI / 2, 0); this.solids.boxes.push([X - 2.6, X + 2.6, 0, 6, Z - 3, Z + 3]); }
  }

  _cross(k, x, y, z, h, yaw, lean) { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, yaw, lean * 0.6)).setPosition(x, y, z); k.add(new THREE.BoxGeometry(h * 0.16, h, h * 0.13).translate(0, h / 2, 0), PALE, m); k.add(new THREE.BoxGeometry(h * 0.62, h * 0.16, h * 0.13).translate(0, h * 0.68, 0), PALE, m); }

  _graves(k) {
    const clear = (x, z, r) => this.spots.every(([a, b]) => Math.hypot(a - x, b - z) > r + 2) && this.trees.every(([a, b]) => Math.hypot(a - x, b - z) > r + 0.6) && this.crypts.every(([a, b]) => Math.abs(a - x) > 3.6 || Math.abs(b - z) > 4) && Math.hypot(x - Y.flame[0], z - Y.flame[1]) > 9.5; let n = 0;
    for (const s of [-1, 1]) for (let i = 0; i < 13; i++) for (let j = 0; j < 4; j++) {
      const q = i * 4 + j + (s > 0 ? 60 : 0), x = s * (12.2 + j * 3.7 + rnd(q, 1)), z = -79 + i * 4.3 + rnd(q, 2) * 1.2; if (rnd(q, 3) < 0.22 || Math.abs(x) > 25 || z > -25 || !clear(x, z, 0.7)) continue;
      const kind = n++ % 5, lean = (rnd(q, 4) - 0.5) * 0.24, h = 0.9 + rnd(q, 5) * 0.6, M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, (rnd(q, 6) - 0.5) * 0.4, lean * 0.7)).setPosition(x, -0.05, z);
      if (kind === 1) this._cross(k, x, -0.05, z, h * 1.3, 0, lean); else if (kind === 3) { k.add(new THREE.BoxGeometry(1.0, 0.7, 2.0).translate(0, 0.35, 0), STONE, M); k.add(new THREE.BoxGeometry(1.2, 0.14, 2.2).translate(0, 0.76, 0), PALE, M); } else if (kind === 4) { k.add(new THREE.CylinderGeometry(0.10, 0.26, h * 1.5, 4).rotateY(0.78).translate(0, h * 0.75 + 0.2, 0), PALE, M); k.add(new THREE.BoxGeometry(0.7, 0.3, 0.7).translate(0, 0.15, 0), STONE, M); }
      else { const top = new THREE.Shape(); top.moveTo(-0.4, 0); top.lineTo(0.4, 0); for (const p of archPoints(0, 0.4, h * 0.65, h * 0.4, 5).reverse()) top.lineTo(p.x, p.y); top.closePath(); k.add(new THREE.ExtrudeGeometry(top, { depth: 0.18, bevelEnabled: false }).translate(0, 0, -0.09), kind ? STONE : PALE, M); }
      k.add(new THREE.SphereGeometry(0.6, 7, 4, 0, 6.2832, 0, 1.4).scale(0.9, 0.22, 1.5).translate(x, -0.03, z - 1.1), EARTH); if (n % 6 === 0) { k.add(new THREE.CylinderGeometry(0.06, 0.07, 0.24, 7).translate(x + 0.5, 0.12, z - 0.4), WAX); this.flames.push([x + 0.5, 0.33, z - 0.4, 1]); }
      this.solids.push([x, z, kind === 3 ? 1.35 : 0.95, 1.1]);
    }
    // tufts of grass
    const pos = [], nor = []; for (let i = 0; i < 900; i++) { const lane = i < 200, w = lane ? 12 : 25.5, x = (rnd(i, 50) * 2 - 1) * w, z = lane ? -110 + rnd(i, 51) * 24 : -81 + rnd(i, 51) * 56, h = 0.16 + rnd(i, 52) * 0.34; if (Math.abs(x) < 4.2 || Math.hypot(x, z - Y.flame[1]) < 9) continue; for (let b = 0; b < 4; b++) { const a = rnd(i, 53 + b) * 6.28, c = Math.cos(a), d = Math.sin(a), ox = x + c * 0.10, oz = z + d * 0.10; for (const [px, py, pz] of [[ox - d * 0.03, 0, oz + c * 0.03], [ox + d * 0.03, 0, oz - c * 0.03], [ox + c * h * 0.5, h, oz + d * h * 0.5], [ox + d * 0.03, 0, oz - c * 0.03], [ox - d * 0.03, 0, oz + c * 0.03], [ox + c * h * 0.5, h, oz + d * h * 0.5]]) { pos.push(px, py, pz); nor.push(0, 1, 0); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); k.add(g, GRASS);
  }

  /** One thin sheet of ground mist. */
  _mist() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(54, 93).rotateX(-Math.PI / 2).translate(0, 0.5, -65.4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: this.shared.time, flash: this.shared.flash },
      vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 w; uniform float time, flash; float h(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); } float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 p=w.xz*.16+vec2(time*.05,time*.02); float a=n(p)*.6+n(p*2.3-time*.04)*.4; float d=length(w-cameraPosition), up=abs(cameraPosition.y-.5)/max(d,.1); a=smoothstep(.42,.85,a)*smoothstep(2.,9.,d)*smoothstep(.0,.10,up); gl_FragColor=vec4(vec3(.17,.23,.36)*(1.+flash*2.),a*.42); }` })); m.renderOrder = 2; return m;
  }

  _collide() {
    const B = this.solids.boxes, A = Y.pass, steps = 4;
    for (const s of [-1, 1]) {
      const add = (a, b, y0, y1, z0, z1) => B.push([...(s > 0 ? [a, b] : [-b, -a]), y0, y1, z0, z1]); add(Y.lane, FAR, 0, FAR, Y.gate, Y.arch - 1.2); add(Y.door.a, FAR, 0, FAR, Y.gate - 1.6, Y.gate); add(Y.court, FAR, 0, FAR, Y.arch - 1.2, Y.front); add(A.a, Y.court, 0, FAR, Y.arch - 1.2, Y.arch + 1.2);
      for (let i = 0; i < steps; i++) { const u0 = A.a * i / steps, u1 = A.a * (i + 1) / steps; add(u0, u1, A.spring + arc(u1, A.a, A.rise), FAR, Y.arch - 1.2, Y.arch + 1.2); }
      add(14.8, 27, 0, FAR, Y.front - 1.6, Y.front); this.solids.push([s * 6.2, Y.front - 1.1, 1.3, 9]);
    }
    B.push([-Y.door.a, Y.door.a, 8.6, FAR, Y.gate - 1.6, Y.gate]);
  }
}

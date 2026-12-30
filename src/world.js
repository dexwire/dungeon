import * as THREE from 'three';
import { Gallery, GALLERY, galleryCeiling } from './gallery.js';
import { Crypt, CRYPT, cryptCeiling } from './crypt.js';
import { Yard, YARD, yardCeiling } from './yard.js';
import { Cathedral, PLAN, ceilingAt } from './cathedral.js';
import { Doors } from './doors.js';
import { Solids } from './solids.js';
import { MOON } from './glow.js';
import { ashlar } from './masonry.js';
import { glassTexture } from './glass.js';

const SKY = /* glsl */`
  varying vec3 d; uniform float time; uniform float flash; uniform vec3 flashDir; uniform float env; uniform float dawn;
  float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.; a*=.5; } return s; }
  void main(){
    vec3 v=normalize(d); v.y=max(v.y,-.4);
    float c=fbm(v*vec3(3.,5.,3.)+vec3(time*.012,0.,time*.008)); c=smoothstep(.32,.78,c);
    float cold=smoothstep(.95,-.9,v.x), warm=smoothstep(-.25,1.,v.x);
    float low=exp(-max(v.y,0.)*3.4);
    vec3 col=mix(vec3(.012,.026,.036),vec3(.030,.075,.095),c);
    col+=cold*low*vec3(.020,.085,.130)*(.5+c);
    col+=warm*low*vec3(.330,.105,.095)*(.45+.9*c);
    col+=low*vec3(.055,.030,.090)*c;
    float f=pow(max(dot(v,flashDir),0.),5.); col+=flash*(f+.12)*vec3(.25,.55,1.)*(.35+c);
    // jagged ruins on the skyline, sunk in haze
    float an=atan(v.x,v.z)*9.; float a0=floor(an*2.3), sk=.02+.07*n(vec3(an*.5,0.,1.))+.07*pow(n(vec3(an*1.7,4.,1.)),3.)+.10*step(.80,h(vec3(a0,3.,7.)))*(.4+.6*h(vec3(a0,1.,2.)))*smoothstep(.5,.0,abs(fract(an*2.3)-.5)); if(env<.5) col=mix(col,col*.38,smoothstep(.004,-.004,v.y-sk)*smoothstep(-.02,.10,v.y+.02));
    if(v.y<0.) col*=mix(1.,.55,smoothstep(0.,-.35,v.y));
    if(dawn>0.){ float up=clamp(v.y,0.,1.); vec3 day=mix(vec3(1.35,.62,.26),vec3(.30,.42,.72),smoothstep(0.,.75,up)); day=mix(day,vec3(1.25,.80,.52),c*.65*(1.-up*.4)); col=mix(col,day*(.85+.3*c),dawn*(1.-env)); }
    // soft boxes that only the reflections see
    if(env>.5){ col*=1.6;
      col+=smoothstep(.80,.97,dot(v,normalize(vec3(-.25,.75,.75))))*vec3(1.,.93,.84)*7.;
      col+=smoothstep(.70,.95,dot(v,normalize(vec3(-1.,.35,-.35))))*vec3(.18,.55,1.)*6.;
      col+=smoothstep(.70,.95,dot(v,normalize(vec3(1.,.30,-.25))))*vec3(1.,.36,.20)*6.; }
    gl_FragColor=vec4(col,1.);
  }`;

/** Tileable cracked flagstones: colour, normal and roughness painted once at start-up. */
function stoneTextures(size = 1024) {
  const cells = 8, H = new Float32Array(size * size), id = new Float32Array(size * size);
  const r = (x, y, k) => { const s = Math.sin(((x + cells) % cells) * 127.1 + ((y + cells) % cells) * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, f, k) => {               // tileable value noise
    x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const q = (a, b) => { const s = Math.sin((((a % f) + f) % f) * 41.3 + (((b % f) + f) % f) * 289.1 + k * 19.7) * 24634.63; return s - Math.floor(s); };
    return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v;
  };
  const col = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4), rgh = new Uint8Array(size * size * 4);
  const grit = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, wx = (vn(u, v, 24, 1) - 0.5) * 0.10, wy = (vn(u, v, 24, 2) - 0.5) * 0.10;
    const px = u * cells + wx, py = v * cells + wy, cx = Math.floor(px), cy = Math.floor(py);
    let a = 9, b = 9, who = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const ox = cx + i + 0.32 + 0.36 * r(cx + i, cy + j, 1), oy = cy + j + 0.32 + 0.36 * r(cx + i, cy + j, 2);
      const d = Math.max(Math.abs(px - ox), Math.abs(py - oy)) * 0.88 + Math.hypot(px - ox, py - oy) * 0.12;
      if (d < a) { b = a; a = d; who = r(cx + i, cy + j, 3); } else if (d < b) b = d;
    }
    const g = vn(u, v, 20, 3) * 0.8 + vn(u, v, 64, 4) * 0.2;
    const e = Math.min(1, Math.max(0, (b - a - 0.015) / 0.07)), edge = e * e * (3 - 2 * e);
    const k = y * size + x; H[k] = edge * (0.8 + 0.25 * who) + g * 0.38; id[k] = who; grit[k] = g;
    const m = edge * (0.55 + 0.35 * who) * (0.55 + 0.75 * g) + 0.10, moss = Math.max(0, vn(u, v, 7, 6) - 0.52) * 1.6 * (1.2 - edge);
    col[k * 4] = 255 * Math.min(1, m * 0.36 + 0.02); col[k * 4 + 1] = 255 * Math.min(1, m * 0.36 + moss * 0.05 + 0.02); col[k * 4 + 2] = 255 * Math.min(1, m * 0.41 + 0.025); col[k * 4 + 3] = 255;
    const wet = Math.max(0, vn(u, v, 5, 7) - 0.45) * 1.7;
    rgh[k * 4 + 1] = 255 * Math.min(1, Math.max(0.36, 0.92 - wet * 0.7 - (1 - edge) * 0.25 + (g - 0.5) * 0.3)); rgh[k * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const at = (i, j) => H[((j + size) % size) * size + ((i + size) % size)];
    let nx = (at(x - 1, y) - at(x + 1, y)) * 2.6, ny = (at(x, y - 1) - at(x, y + 1)) * 2.6; const l = Math.hypot(nx, ny, 1), k = (y * size + x) * 4;
    nrm[k] = (nx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (ny / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
  }
  const tex = (d, srgb) => {
    const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: tex(col, true), normalMap: tex(nrm), roughnessMap: tex(rgh) };
}

export class World {
  constructor(scene, renderer) {
    this.uniforms = { time: { value: 0 }, flash: { value: 0 }, flashDir: { value: new THREE.Vector3(-0.3, 0.4, -0.8).normalize() }, env: { value: 0 }, dawn: { value: 0 } };
    this.day = 0;                                                         // 1 when the sun is to rise, at the end of the game
    const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999; }', fragmentShader: SKY });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 24), skyMat); this.sky.renderOrder = 1; this.sky.frustumCulled = false;      // drawn after the stone, so only the pixels that show it are paid for
    // image based light from the same sky, plus soft boxes
    const es = new THREE.Scene(); es.add(new THREE.Mesh(this.sky.geometry, skyMat)); this.uniforms.env.value = 1;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.02, 0.1, 200).texture; scene.environmentIntensity = 0.62; pm.dispose(); this.uniforms.env.value = 0;
    scene.add(this.sky);
    scene.fog = new THREE.FogExp2(0x161a2c, 0.0105);

    const stone = stoneTextures();
    const uvScale = (t, s) => { const c = t.clone(); c.repeat.set(s, s); c.needsUpdate = true; return c; };
    this.stone = new THREE.MeshStandardMaterial({ map: uvScale(stone.map, 1), normalMap: uvScale(stone.normalMap, 1), roughness: 0.9, color: 0x7d7a8a, envMapIntensity: 0.6 });
    const shared = { time: this.uniforms.time, flash: this.uniforms.flash, dawn: this.uniforms.dawn, panes: { value: glassTexture() }, rose: { value: 1 }, moonDir: { value: MOON } }, flags = { map: uvScale(stone.map, 1), normalMap: uvScale(stone.normalMap, 1) }, cut = ashlar(); this.kit = { scene, shared, flags, cut };
    this.panes = shared.panes; this.rose = shared.rose;                  // rose: how brightly the yard's great window shines
    // where the fight takes place, for whoever puts the enemies in
    this.ceiling = 22; this.hang = GALLERY.hang; this.starts = { gallery: [0, -302], crypt: [0, -203], yard: [0, -106], hall: [0, 0] };
    const pair = (kind, x, z, team, mid = false) => [-x, x].map((X) => ({ kind, mid, team, at: [X, z] }));
    const lustre = (x, z, team, mid = false) => ({ kind: 'spider', mid, team, at: [x, z], lamp: new THREE.Vector4(x, GALLERY.hang + 0.5, z, mid ? 1.45 : 1) }), lustres = (x, z, team) => [lustre(-x, z, team), lustre(x, z, team)];
    this.spawns = {
      boss: [0, 74], den: [CRYPT.den.x, CRYPT.den.z],                      // the gargoyle, and the stone lion
      gallery: [...lustres(3.6, -286, 0), ...lustres(4.2, -266, 1), lustre(0, -259, 1, true), ...lustres(4.2, -246, 2), lustre(0, -239, 2, true), ...lustres(3.6, -228, 3), ...pair('lion', 4.6, -217.5, 4, true)],      // the chandeliers, then two lions before the doors
      crypt: [...pair('imp', 3.2, -183, 0), ...pair('lion', 10, -179, 0), ...pair('lion', 3.4, -166, 1), ...pair('imp', 9.6, -161, 1)],
      yard: [...pair('lion', 4.4, -93, 0), ...pair('imp', 9, -89.5, 0), ...pair('lion', 9.5, -70, 1, true), ...pair('imp', 15.5, -64.5, 1), ...pair('imp', 10.5, -37, 2, true), ...pair('lion', 15.5, -31.5, 2)],
      hall: [...pair('lion', 5, 13.5, 0), ...pair('imp', 9, 17, 0, true), ...pair('imp', 6.5, 22, 0), ...pair('lion', 4.5, 28.5, 1), ...pair('lion', 9.5, 30, 1, true), ...pair('imp', 6.5, 35, 1), ...pair('glass', 20, 40.6, 9)],      // the glass pair come out of the aisle windows last
    };
    this.solids = new Solids(); this.cathedral = new Cathedral(scene, shared, flags, cut, this.solids); this.yard = new Yard(scene, shared, flags, cut, this.solids, this.spawns.yard.map((s) => s.at)); this.gallery = new Gallery(scene, shared, cut, this.solids, this.spawns.gallery.map((s) => s.at), this.spawns.gallery.filter((s) => s.lamp).map((s) => s.lamp)); this.crypt = new Crypt(scene, shared, flags, cut, this.solids, this.spawns.crypt.map((s) => s.at));
    this.solids.ceiling = (x, z) => (z < CRYPT.south - 1.6 ? galleryCeiling(x, z) : z < YARD.gate - 1.6 ? cryptCeiling(x, z) : z < PLAN.west - 0.1 ? yardCeiling(x, z) : ceilingAt(x, z));
    this.levels = { gallery: this.gallery, crypt: this.crypt, yard: this.yard, hall: this.cathedral };
    this.exits = {                                                       // each level's way out
      gallery: new Doors(scene, this.gallery.wood, this.solids, { hinge: CRYPT.south - 0.7, ahead: [GALLERY.north, CRYPT.south + 12], behind: [GALLERY.south - 4, CRYPT.south] }),
      crypt: new Doors(scene, this.crypt.wood, this.solids, { hinge: YARD.gate - 0.7, ahead: [CRYPT.den.z + CRYPT.den.r, YARD.gate + 12], behind: [CRYPT.south - 4, YARD.gate] }),
      yard: new Doors(scene, this.cathedral.wood, this.solids, { hinge: -16.7, ahead: [YARD.front, -5], behind: [YARD.gate - 1.6, -16] }),
    };
    this.run = this.first = { solids: this.solids, levels: this.levels, exits: this.exits, starts: this.starts, spawns: this.spawns, ceiling: this.ceiling, mids: { gallery: -258, crypt: -150, yard: -50, hall: 50 } };      // see runs.js for the others
    this.enter('gallery');
    const rnd = (i, k) => { const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return s - Math.floor(s); };

    // embers and drifting motes
    const N = 420, P = new Float32Array(N * 3), S = new Float32Array(N);
    for (let i = 0; i < N; i++) { P.set([(rnd(i, 10) - 0.5) * 26, rnd(i, 11) * 7, (rnd(i, 12) - 0.5) * 26], i * 3); S[i] = rnd(i, 13); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(P, 3)); eg.setAttribute('s', new THREE.BufferAttribute(S, 1));
    this.centre = { value: new THREE.Vector3() }; this.px = { value: 1 };
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.uniforms.time, centre: this.centre, px: this.px },
      vertexShader: `attribute float s; uniform float time,px; uniform vec3 centre; varying vec3 c; varying float a; void main(){ vec3 p=position; float low=max(0.,centre.y-3.); p.y=mod(p.y+time*(.12+.35*s)-low,7.); p.x+=sin(time*.5+s*40.)*.5+time*.12; p.z+=cos(time*.4+s*70.)*.5;
        p.xz=mod(p.xz-centre.xz+13.,26.)-13.+centre.xz; p.y+=low; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(9.,px*(5.+16.*s*s)/-m.z); a=(.35+.65*sin(time*3.*s+s*90.))*smoothstep(7.,5.,p.y-low)*smoothstep(.4,1.4,-m.z); c=s>.45?vec3(1.6,.62,.20):vec3(.35,.75,1.5); }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*max(0.,a)*pow(max(0.,1.-r),1.6),1.); }',
    })); this.embers.frustumCulled = false; scene.add(this.embers);

    // painted three-point light: neutral key, electric blue and ember rims
    const L = (c, i, p) => { const l = new THREE.DirectionalLight(c, i); l.userData.off = new THREE.Vector3(...p); scene.add(l, l.target); return l; };
    this.lights = [L(0xffeedd, 2.0, [-2.2, 6, 6]), L(0x4aa4ff, 1.9, [-6, 4, -4.5]), L(0xff9468, 1.7, [6, 3, -4])];
    this.fill = new THREE.DirectionalLight(0xffe9d6, 0.95); scene.add(this.fill, this.fill.target);      // rides with the camera so his back is never a silhouette
    const k = this.lights[0]; k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018; k.shadow.radius = 4;
    Object.assign(k.shadow.camera, { left: -3.8, right: 3.8, top: 4, bottom: -3.6, near: 0.5, far: 22 });
    scene.add(new THREE.HemisphereLight(0x5a7da0, 0x4a2f38, 0.55));
    this.next = 2.5; this.strike = null;
  }

  /** Takes the owl's surroundings away and puts another run of levels in their place. What was built stays, and can be gone back to. */
  swap(run) {
    for (const l of Object.values(this.run.levels)) { l.group.visible = false; l.group.traverse((o) => o.geometry?.dispose()); } for (const d of Object.values(this.run.exits)) d.show(false);      // the graphics card can forget it
    this.run = run; for (const k of ['solids', 'levels', 'exits', 'starts', 'spawns', 'ceiling']) this[k] = run[k]; this.strike = null;
  }

  /** 'gallery', then 'crypt', then 'yard', then 'hall', the cathedral. Every way out before this level is shut for good. */
  enter(level) { this.level = level; this.start = this.starts[level]; const names = Object.keys(this.levels); for (const l of names.slice(0, names.indexOf(level))) this.exits[l].shutBehind(); this._show(); }
  /** The way out of the level the owl is in; the last of a run has none. */
  get doors() { return this.exits[this.level]; }
  /** Only what can be seen from here is drawn: this level (or the one in `view`, when a scene looks into another), and whatever lies beyond a pair of doors that is not fully shut. */
  _show() {
    const names = Object.keys(this.levels), here = this.view ?? this.level, ajar = (l) => !!this.exits[l] && !this.exits[l].apart && (this.exits[l].ajar || this.exits[l].want > 0);
    names.forEach((l, i) => { const at = names.indexOf(here); this.levels[l].group.visible = i === at || (i === at + 1 && ajar(here)) || (i === at - 1 && ajar(l)); });
    for (const [l, d] of Object.entries(this.exits)) d.show(this.levels[l].group.visible || (!d.apart && this.levels[names[names.indexOf(l) + 1]].group.visible));
  }

  /** Moves a body's feet back inside the walkable space, out of walls and piers. */
  confine(p, r = 0.5, h = 1.9) { this.solids.resolve(p, { r, h }); return p; }

  /** Lights and embers follow the hero; far sky strikes roll on their own clock. */
  update(t, dt, hero, bolts, camera) {
    this.fill.position.copy(camera.position).add(new THREE.Vector3(0, 3, 0)); this.fill.target.position.copy(hero);
    this.sky.position.copy(camera.position); for (const l of Object.values(this.levels)) l.px.value = this.px.value; for (const d of Object.values(this.exits)) d.update(dt); this._show(); this.uniforms.time.value = t; this.centre.value.copy(hero);
    for (const l of this.lights) { l.position.copy(hero).addScaledVector(l.userData.off, 1.25); l.target.position.copy(hero); l.target.position.y += 1.1; }
    this.mid = this.run.mids[this.view ?? this.level];
    const sun = this.uniforms.dawn; sun.value = sun.value < this.day ? Math.min(this.day, sun.value + dt / 4.5) : Math.max(this.day, sun.value - dt / 2);
    if (this.day) this.next = t + 3;                                       // the storm is over
    if (t > this.next) {
      const a = Math.random() * 6.283, p = new THREE.Vector3(Math.cos(a) * 70, 20, this.mid + Math.sin(a) * 70);        // outside the walls: seen through the broken roof and transept, and lighting the windows
      this.strike = { t, p, seed: Math.random() * 1e3, life: 0.45 + Math.random() * 0.3 }; this.uniforms.flashDir.value.set(Math.cos(a) * 52, 40, Math.sin(a) * 52).normalize(); this.next = t + 2 + Math.random() * 5;
    }
    let f = 0;
    if (this.strike) {
      const k = (t - this.strike.t) / this.strike.life;
      if (k > 1) this.strike = null;
      else {
        f = Math.pow(1 - k, 2) * (0.55 + 0.45 * Math.sin(t * 70)); const p = this.strike.p;
        bolts.bolt(new THREE.Vector3(p.x * 0.3, 85, this.mid + (p.z - this.mid) * 0.3), p, { color: [0.18, 0.62, 1.5], width: 0.16, jag: 0.13, depth: 6, seed: this.strike.seed + Math.floor(k * 4), power: 1.6 * f + 0.2, forks: 5 });
      }
    }
    this.uniforms.flash.value = f;
  }
}

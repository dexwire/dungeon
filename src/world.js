import * as THREE from 'three';

const SKY = /* glsl */`
  varying vec3 d; uniform float time; uniform float flash; uniform vec3 flashDir; uniform float env;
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

function roughen(g, amt, f) {
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * f + v.y * 2.1 * f) * Math.cos(v.z * f * 1.3 + v.y * f) + 0.5 * Math.sin(v.y * f * 3.7 + v.x * f * 2.9 + v.z * f * 3.1);
    const k = 1 + n * amt; p.setXYZ(i, v.x * k, v.y + n * amt * 0.3, v.z * k);
  }
  g.computeVertexNormals(); return g;
}

export class World {
  constructor(scene, renderer, low = false) {
    this.uniforms = { time: { value: 0 }, flash: { value: 0 }, flashDir: { value: new THREE.Vector3(-0.3, 0.4, -0.8).normalize() }, env: { value: 0 } };
    const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 48, 24), skyMat); this.sky.renderOrder = -1;
    // image based light from the same sky, plus soft boxes
    const es = new THREE.Scene(); es.add(new THREE.Mesh(this.sky.geometry, skyMat)); this.uniforms.env.value = 1;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.02, 0.1, 200).texture; scene.environmentIntensity = 0.62; pm.dispose(); this.uniforms.env.value = 0;
    scene.add(this.sky);
    scene.fog = new THREE.FogExp2(0x1a1c26, 0.030);

    const stone = stoneTextures();
    const uvScale = (t, s) => { const c = t.clone(); c.repeat.set(s, s); c.needsUpdate = true; return c; };
    const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 96), new THREE.MeshStandardMaterial({ map: uvScale(stone.map, 22), normalMap: uvScale(stone.normalMap, 22), roughnessMap: uvScale(stone.roughnessMap, 22), normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.45, color: 0x6d6a78, transparent: true, fog: false }));
    // the floor dissolves into the sky's own haze instead of ending at a hard line
    ground.material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gp;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngp=position.xy;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 gp;').replace('#include <opaque_fragment>', 'diffuseColor.a*=1.-smoothstep(14.,46.,length(gp));\n#include <opaque_fragment>');
    };
    ground.renderOrder = -0.5; ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    // broken colonnade
    const rnd = (i, k) => { const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5; return s - Math.floor(s); };
    const mat = new THREE.MeshStandardMaterial({ map: uvScale(stone.map, 1), normalMap: uvScale(stone.normalMap, 1), roughness: 0.9, color: 0x7d7a8a, envMapIntensity: 0.6 });
    this.solids = []; this.stone = mat;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2 + 0.17, R = i % 2 ? 15 : 11, tall = 1.4 + rnd(i, 1) * 6;
      const prof = [[0, 0], [0.95, 0], [0.95, 0.35], [0.78, 0.45], [0.70, 0.6]];
      for (let q = 1; q <= 14; q++) prof.push([0.62 - 0.05 * q / 14, 0.6 + (tall - 0.6) * q / 14]);
      prof.push([0.35, tall + 0.25], [0, tall + 0.1]);
      const g = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(...p)), 28);
      const p = g.attributes.position;
      for (let q = 0; q < p.count; q++) {      // flutes and a snapped top
        const y = p.getY(q), an = Math.atan2(p.getZ(q), p.getX(q)), f = y > 0.6 && y < tall ? 1 - 0.045 * Math.abs(Math.sin(an * 7)) : 1;
        p.setXYZ(q, p.getX(q) * f, y > tall * 0.9 ? y + 0.5 * Math.sin(an * 2 + i) + 0.2 * Math.sin(an * 5) : y, p.getZ(q) * f);
      }
      const m = new THREE.Mesh(roughen(g, 0.018, 3.1), mat);
      m.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); m.rotation.set((rnd(i, 2) - 0.5) * 0.08, rnd(i, 3) * 6, (rnd(i, 4) - 0.5) * 0.08); m.castShadow = m.receiveShadow = true; scene.add(m);
      this.solids.push([m.position.x, m.position.z, 1.25]);
    }
    const rock = roughen(new THREE.IcosahedronGeometry(1, 3), 0.16, 2.3), rocks = new THREE.InstancedMesh(rock, mat, 150), o = new THREE.Object3D();
    for (let i = 0; i < 150; i++) {
      const a = rnd(i, 5) * 6.283, R = 8 + rnd(i, 6) * 26, s = 0.06 + rnd(i, 7) ** 4 * 0.9;
      o.position.set(Math.cos(a) * R, s * 0.25, Math.sin(a) * R); o.rotation.set(rnd(i, 8) * 6, rnd(i, 9) * 6, 0); o.scale.set(s * 1.3, s * 0.8, s); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix);
    }
    rocks.castShadow = rocks.receiveShadow = true; rocks.frustumCulled = false; scene.add(rocks);

    // embers and drifting motes
    const N = 420, P = new Float32Array(N * 3), S = new Float32Array(N);
    for (let i = 0; i < N; i++) { P.set([(rnd(i, 10) - 0.5) * 26, rnd(i, 11) * 7, (rnd(i, 12) - 0.5) * 26], i * 3); S[i] = rnd(i, 13); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(P, 3)); eg.setAttribute('s', new THREE.BufferAttribute(S, 1));
    this.centre = { value: new THREE.Vector3() }; this.px = { value: 1 };
    this.embers = new THREE.Points(eg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.uniforms.time, centre: this.centre, px: this.px },
      vertexShader: `attribute float s; uniform float time,px; uniform vec3 centre; varying vec3 c; varying float a; void main(){ vec3 p=position; p.y=mod(p.y+time*(.12+.35*s),7.); p.x+=sin(time*.5+s*40.)*.5+time*.12; p.z+=cos(time*.4+s*70.)*.5;
        p.xz=mod(p.xz-centre.xz+13.,26.)-13.+centre.xz; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(9.,px*(5.+16.*s*s)/-m.z); a=(.35+.65*sin(time*3.*s+s*90.))*smoothstep(7.,5.,p.y)*smoothstep(.4,1.4,-m.z); c=s>.45?vec3(1.6,.62,.20):vec3(.35,.75,1.5); }`,
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c*max(0.,a)*pow(max(0.,1.-r),1.6),1.); }',
    })); this.embers.frustumCulled = false; scene.add(this.embers);

    // painted three-point light: neutral key, electric blue and ember rims
    const L = (c, i, p) => { const l = new THREE.DirectionalLight(c, i); l.userData.off = new THREE.Vector3(...p); scene.add(l, l.target); return l; };
    this.lights = [L(0xffeedd, 2.0, [-2.2, 6, 6]), L(0x4aa4ff, 1.9, [-6, 4, -4.5]), L(0xff9468, 1.7, [6, 3, -4])];
    this.fill = new THREE.DirectionalLight(0xffe9d6, 0.95); scene.add(this.fill, this.fill.target);      // rides with the camera so his back is never a silhouette
    const k = this.lights[0]; k.castShadow = true; k.shadow.mapSize.setScalar(low ? 2048 : 4096); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.018; k.shadow.radius = 4;
    Object.assign(k.shadow.camera, { left: -5.2, right: 5.2, top: 5.4, bottom: -5, near: 0.5, far: 22 });
    scene.add(new THREE.HemisphereLight(0x5a7da0, 0x4a2f38, 0.55));
    this.next = 2.5; this.strike = null;
  }

  /** Lights and embers follow the hero; far sky strikes roll on their own clock. */
  update(t, dt, hero, bolts, camera) {
    this.fill.position.copy(camera.position).add(new THREE.Vector3(0, 3, 0)); this.fill.target.position.copy(hero);
    this.uniforms.time.value = t; this.centre.value.copy(hero);
    for (const l of this.lights) { l.position.copy(hero).addScaledVector(l.userData.off, 1.25); l.target.position.copy(hero); l.target.position.y += 1.1; }
    if (t > this.next) {
      const a = Math.random() * 6.283, p = new THREE.Vector3(Math.cos(a) * 52, 0, Math.sin(a) * 52);
      this.strike = { t, p, seed: Math.random() * 1e3, life: 0.45 + Math.random() * 0.3 }; this.uniforms.flashDir.value.copy(p).setY(20).normalize(); this.next = t + 2 + Math.random() * 5;
    }
    let f = 0;
    if (this.strike) {
      const k = (t - this.strike.t) / this.strike.life;
      if (k > 1) this.strike = null;
      else {
        f = Math.pow(1 - k, 2) * (0.55 + 0.45 * Math.sin(t * 70)); const p = this.strike.p;
        bolts.bolt(new THREE.Vector3(p.x * 0.9, 42, p.z * 0.9), p, { color: [0.18, 0.62, 1.5], width: 0.10, jag: 0.13, depth: 6, seed: this.strike.seed + Math.floor(k * 4), power: 1.6 * f + 0.2, forks: 5 });
      }
    }
    this.uniforms.flash.value = f;
  }
}

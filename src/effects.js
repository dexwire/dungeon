import * as THREE from 'three';

export const FIRE = [1.6, 0.50, 0.16], BLUE = [0.22, 0.62, 1.6], PURPLE = [0.62, 0.16, 1.5];
export const KINDS = {
  fire: { color: FIRE, light: 0xff7a2a, hot: [1.75, 0.66, 0.10], cool: [0.60, 0.05, 0.01], radius: 5, damage: 2 },
  bolt: { color: BLUE, light: 0x4a9dff, hot: [0.30, 0.90, 1.75], cool: [0.01, 0.07, 0.55], radius: 5, damage: 2 },
  both: { color: PURPLE, light: 0xa24bff, hot: [1.05, 0.32, 1.75], cool: [0.24, 0.01, 0.55], radius: 9, damage: 3 },
  bile: { color: [0.16, 1.5, 0.75], light: 0x46ffa8, hot: [0.16, 1.05, 0.50], cool: [0.01, 0.28, 0.18], radius: 4, damage: 0 },      // the gargoyle's; never hurts his own side
};
const NOISE = `float h(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
  float fbm(vec3 p){ return .55*n(p)+.28*n(p*2.1+3.)+.17*n(p*4.3+9.); }`;
const rand = (a = 1) => (Math.random() * 2 - 1) * a;
const N = 1800;

/** Glowing sparks and flame puffs in one draw call. */
class Sparks {
  constructor(scene) {
    this.i = 0; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.s = new Float32Array(N); this.m = Array.from({ length: N }, () => ({ life: 0 }));
    const g = this.geo = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['col', this.c, 4], ['size', this.s, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    this.px = { value: 1 };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: this.px },
      vertexShader: 'attribute vec4 col; attribute float size; uniform float px; varying vec4 c; void main(){ c=col; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(220.,size*px*145./max(.2,-m.z)); }',
      fragmentShader: 'varying vec4 c; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-r),1.7); gl_FragColor=vec4(c.rgb*c.a*a,1.); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }

  add(x, y, z, vx, vy, vz, life, size, hot, cool, { drag = 1.5, rise = 0, grow = 0 } = {}) {
    const i = this.i = (this.i + 1) % N; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3);
    this.m[i] = { life, max: life, size, hot, cool, drag, rise, grow };
  }

  update(dt) {
    const { p, v, c, s } = this;
    for (let i = 0; i < N; i++) {
      const m = this.m[i]; if (m.life <= 0) { s[i] = 0; c[i * 4 + 3] = 0; continue; }
      m.life -= dt; const k = Math.max(0, m.life / m.max), d = Math.exp(-m.drag * dt), j = i * 3;
      v[j] *= d; v[j + 1] = v[j + 1] * d + m.rise * dt; v[j + 2] *= d; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      if (p[j + 1] < 0.02) { p[j + 1] = 0.02; v[j + 1] *= -0.35; }
      for (let q = 0; q < 3; q++) c[i * 4 + q] = m.cool[q] + (m.hot[q] - m.cool[q]) * k * k;
      c[i * 4 + 3] = Math.min(1, k * 1.8) * (m.grow ? 0.20 : 0.9); s[i] = m.size * (1 + m.grow * (1 - k)) * (0.35 + 0.65 * Math.min(1, k * 2));
    }
    for (const a of Object.values(this.geo.attributes)) a.needsUpdate = true;
  }
}

/** Projectiles, explosions, charge-ups and practice targets. */
export class Effects {
  constructor(scene, bolts) {
    this.scene = scene; this.bolts = bolts; this.sparks = new Sparks(scene); this.shots = []; this.blasts = []; this.kick = 0;
    this.lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); scene.add(l); return l; });
    // ball cores: a small pool shared by missiles and charge-ups
    const ball = () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, hot: { value: new THREE.Vector3() }, cool: { value: new THREE.Vector3() }, k: { value: 0 }, shell: { value: 0 } },
      vertexShader: `varying vec3 q,nn,vv; uniform float t,shell; ${NOISE} void main(){ q=normalize(position); float d=fbm(q*2.4+vec3(0.,-t*2.2,t)); vec3 p=position*(1.+(d-.45)*mix(.55,.22,shell)); vec4 m=modelViewMatrix*vec4(p,1.); nn=normalize(normalMatrix*normal); vv=normalize(-m.xyz); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying vec3 q,nn,vv; uniform float t,k,shell; uniform vec3 hot,cool; ${NOISE} void main(){ float f=abs(dot(nn,vv)); float a=fbm(q*mix(3.2,4.5,shell)+vec3(t*.7,-t*2.8,t)); float body=smoothstep(.0,.9,f)*(.55+a);
        float s=smoothstep(.30+.55*(1.-k),.75+.3*(1.-k),a)*(.35+pow(1.-f,2.)*1.6); float e=mix(body*1.5,s*1.3,shell); vec3 c=mix(cool,hot,clamp(e*mix(1.,.8,shell),0.,1.)); gl_FragColor=vec4(c*e*k,1.); }`,
    });
    const geo = new THREE.IcosahedronGeometry(1, 14);
    this.balls = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(geo, ball()); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
    const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Vector3() } },
        vertexShader: 'varying vec2 u; void main(){ u=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 u; uniform float k; uniform vec3 c; ${NOISE} void main(){ float r=length(u); float a=n(vec3(u*9.,k*3.)); float e=smoothstep(.55,.93,r)*smoothstep(1.,.95,r)+.35*smoothstep(1.,.0,r)*smoothstep(.35,.8,a); gl_FragColor=vec4(c*e*(1.-k)*(1.-k)*(.6+a)*1.6,1.); }` }));
      m.position.y = 0.03; m.visible = false; scene.add(m); return m;
    });
    this.waves = []; this.strikes = []; this._makeWaves(); this.t = 0; this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
    this._makeTargets();
  }

  _makeWaves() {
    // a quarter circle of flame: three upright curtains and a scorched band on the ground
    const pos = [], uv = [], layer = [], idx = [], A = 72, H = 8;
    for (let l = 0; l < 4; l++) for (let i = 0; i <= A; i++) for (let j = 0; j <= H; j++) {
      uv.push(i / A, j / H); layer.push(l); pos.push(0, 0, 0);
      if (i < A && j < H) { const a = l * (A + 1) * (H + 1) + i * (H + 1) + j, b = a + H + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 1)); g.setIndex(idx);
    this.waveMeshes = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { r: { value: 1 }, k: { value: 0 }, t: { value: 0 } },
        vertexShader: `attribute float layer; uniform float r,t,k; varying vec2 u; varying float l; ${NOISE} void main(){ u=uv; l=layer; float a=(uv.x-.5)*1.5708; float R=max(.2,r-layer*.38); float h=uv.y; vec3 p;
          if(layer<2.5){ R+=(n(vec3(uv.x*9.,h*2.-t*4.,layer))-.5)*.5*h-.35*h*h; p=vec3(sin(a)*R,-.95+h*(1.55-.3*layer)*(.75+.5*n(vec3(uv.x*12.,t*5.,layer*3.))),cos(a)*R); } else { R=max(.1,r-h*2.2); p=vec3(sin(a)*R,-1.12,cos(a)*R); }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: `varying vec2 u; varying float l; uniform float k,t,r; ${NOISE} void main(){ float ends=smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x); float f=fbm(vec3(u.x*r*2.4,u.y*2.2-t*5.,l*7.+t)); float e;
          if(l<2.5) e=smoothstep(u.y*.85+.05,u.y*.85+.42,f+.18)*(1.25-u.y*.7); else e=pow(1.-u.y,2.)*(.3+f)*.8; e*=ends*(1.-k*k); vec3 c=mix(vec3(.75,.06,.01),vec3(1.9,.72,.12),smoothstep(.25,1.,e)); gl_FragColor=vec4(c*e*.55,1.); }` }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 4; this.scene.add(m); return m;
    });
  }

  /** Quarter ring of fire rolling out from the hero. */
  /** Rolls out along the heading it is given and never turns; aimed at a target, it climbs or falls toward its height and carries as far as it needs to. */
  wave(from, heading, floor, target = null) {
    const mesh = this.waveMeshes.find((m) => !m.visible); if (!mesh) return;
    mesh.visible = true; mesh.position.set(from.x, floor + 1.15, from.z); mesh.rotation.y = heading;
    const y = floor + 1.15, d = target ? Math.max(1, Math.hypot(target.x - from.x, target.z - from.z)) : 0, reach = Math.min(16, Math.max(10, d + 1.5));
    this.waves.push({ mesh, heading, y, slope: target ? Math.max(-1.5, Math.min(1.5, (target.y - y) / d)) : 0, reach, t: 0, life: 0.95 * Math.sqrt(reach / 10), hit: new Set(), p: mesh.position }); this.kick = Math.max(this.kick, 0.7);
  }

  /** Sky answering the raised hand, and the mark where it will land. */
  omen(hand, spot, k) {
    const tick = Math.floor(this.t * 20), sky = this._a.set(hand.x + rand(0.2), hand.y + 16, hand.z);
    this.bolts.bolt(sky, hand, { color: BLUE, width: 0.008 + 0.012 * k, jag: 0.06, depth: 6, seed: tick, power: 0.4 + k, forks: 3, taper: 0.8 });
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + tick * 0.7, b = a + 0.9, r = 2.2 - 1.2 * k; this.bolts.bolt(new THREE.Vector3(spot.x + Math.cos(a) * r, 0.05, spot.z + Math.sin(a) * r), new THREE.Vector3(spot.x + Math.cos(b) * r, 0.05, spot.z + Math.sin(b) * r), { color: BLUE, width: 0.007, jag: 0.12, depth: 4, seed: tick + i, power: k, forks: 0, taper: 1 }); }
  }

  smite(spot, kind = 'bolt', radius = 4.2) {
    this.strikes.push({ kind, p: spot.clone(), t: 0, life: 0.62, seed: Math.random() * 900 }); this.explode(kind, spot.clone().setY(0.25), radius, true, 1, kind === 'both');
    // the bolt passes through anything in the air above the spot on its way down
    for (const t of this.targets) if (t.dead <= 0 && Math.hypot(t.pos.x - spot.x, t.pos.z - spot.z) < 3 && t.pos.distanceTo(spot) > radius + 0.4 + (t.size ?? 0)) { this.explode(kind, t.pos, 1.3, false, 0); this._hurt(t, KINDS[kind].damage, kind); }
  }

  /** The ground launch: fire and lightning side by side under the hands, or one purple blast once charged. */
  geyser(l, r, charged) {
    const ring = (b) => { b.ring ??= this.rings.find((q) => !q.visible && !this.blasts.some((o) => o !== b && o.ring === q)) ?? null; };
    if (charged) { this.explode('both', l.clone().add(r).multiplyScalar(0.5), 4.6, true, 1, true); return; }
    for (const [kind, p] of [['fire', l], ['bolt', r]]) { this.explode(kind, p, 2.4, false, 1); ring(this.blasts.at(-1)); }
    // a skirt of flame rolls out on the fire side to match the lightning
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, v = 2.5 + Math.random() * 6; this.sparks.add(l.x + rand(0.25), 0.12 + Math.random() * 0.25, l.z + rand(0.25), Math.cos(a) * v, 0.4 + Math.random() * 2.2, Math.sin(a) * v, 0.35 + Math.random() * 0.5, 0.26, KINDS.fire.hot, KINDS.fire.cool, { drag: 3, rise: 3, grow: 1.4 }); }
    this.kick = Math.max(this.kick, 0.8);
  }

  _makeTargets() {
    const shard = new THREE.MeshStandardMaterial({ color: 0x4a3d5c, roughness: 0.3, metalness: 0.45, flatShading: true }), geo = new THREE.OctahedronGeometry(0.34, 0).scale(0.72, 1.7, 0.72), chip = new THREE.OctahedronGeometry(0.11, 0).scale(0.7, 2, 0.7);
    this.targets = [[-3.5, 7, 1.5], [3.8, 8, 1.9], [0.5, 11.5, 3.6], [-8, -2, 1.6], [8, -4, 2.6], [-2, -8.5, 1.7]].map(([x, z, y], i) => {
      const o = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.30, 0.42) });
      const body = new THREE.Mesh(geo, shard); body.castShadow = true; o.add(body, new THREE.Mesh(new THREE.OctahedronGeometry(0.27, 0).scale(1, 0.42, 1), core));
      const chips = [0, 1, 2, 3].map((k) => { const c = new THREE.Mesh(chip, shard); c.castShadow = true; o.add(c); c.userData.a = k * Math.PI / 2; return c; });
      this.scene.add(o); return { o, core, chips, home: new THREE.Vector3(x, y, z), pos: o.position, hp: 2, dead: 0, hit: 0, i };
    });
    const g = new THREE.RingGeometry(0.66, 0.69, 48, 1, 0, Math.PI * 1.7);
    this.reticle = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.3, 0.5), transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide }));
    this.reticle.renderOrder = 9; this.scene.add(this.reticle);
  }

  /** Best target near the middle of the view and in range. */
  /** The target the camera turns to by itself: the boss while he lives, else the nearest. */
  autoTarget(from) {
    const live = this.targets.filter((t) => t.dead <= 0);
    return live.find((t) => t.foe) ?? live.sort((a, b) => a.pos.distanceTo(from) - b.pos.distanceTo(from))[0] ?? null;
  }

  /** The next target from the current one in the direction flicked, as seen from the camera; dir is { x: right, y: up }. */
  nextTarget(camera, dir) {
    const at = (t) => { const d = this._b.subVectors(t.pos, camera.position); return [Math.atan2(d.x, d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
    const [a0, e0] = at(this.focus); let best = null, score = Infinity;
    for (const t of this.targets) {
      if (t.dead > 0 || t === this.focus) continue;
      const [a, e] = at(t), x = -Math.atan2(Math.sin(a - a0), Math.cos(a - a0)), y = e - e0, l = Math.hypot(x, y) || 1e-3, c = (x * dir.x + y * dir.y) / l;
      if (c > 0.35 && l / c < score) { score = l / c; best = t; }
    }
    return best;
  }

  pick(camera, from) {
    if (this.focus?.dead <= 0) return (this.locked = this.focus);
    const f = camera.getWorldDirection(this._a); let best = null, score = -Infinity;
    for (const t of this.targets) {
      if (t.dead > 0) continue;
      const d = this._b.subVectors(t.pos, camera.position), l = d.length(), c = d.dot(f) / l, r = t.pos.distanceTo(from);
      if (c < 0.35 || r > 30) continue;
      const s = c * 3 - r * 0.05 + (t === this.locked ? 0.12 : 0) + (t.awake ? 0.5 : 0); if (s > score) { score = s; best = t; }
    }
    return (this.locked = best);
  }

  _ball() { return this.balls.find((b) => !b.visible) ?? null; }
  _dress(b, kind, r, k, shell) {
    b.visible = true; b.scale.setScalar(r); const u = b.material.uniforms; u.t.value = this.t + b.id; u.hot.value.fromArray(KINDS[kind].hot); u.cool.value.fromArray(KINDS[kind].cool); u.k.value = k; u.shell.value = shell;
  }

  shoot(kind, from, dir, target, power = 0) {
    this.shots.push({ kind, power, p: from.clone(), v: dir.clone().multiplyScalar(13).add(new THREE.Vector3(rand(1.5), 1.2 + rand(1), rand(1.5))), target, age: 0, ball: this._ball() });
    for (let i = 0; i < 14; i++) this.sparks.add(from.x, from.y, from.z, dir.x * 4 + rand(2.4), dir.y * 4 + rand(2.4), dir.z * 4 + rand(2.4), 0.25 + Math.random() * 0.25, 0.05, KINDS[kind].hot, KINDS[kind].cool);
  }

  /** Energy streaming into a point while an attack winds up; k runs 0..1. */
  charge(kind, at, k, size) {
    const K = KINDS[kind], tick = Math.floor(this.t * 20);
    this.frameBalls.push([kind, at.clone(), size * (0.25 + 0.75 * k) * (1 + 0.07 * Math.sin(this.t * 50)), 0.5 + k * 0.25]);
    for (let i = 0; i < 3; i++) { const d = this._a.set(rand(), rand(), rand()).normalize().multiplyScalar(0.35 + size * 3); this.sparks.add(at.x + d.x, at.y + d.y, at.z + d.z, -d.x * 4.6, -d.y * 4.6, -d.z * 4.6, 0.2, 0.035, K.hot, K.cool, { drag: 0 }); }
    if (kind !== 'fire') for (let i = 0; i < 4; i++) { const d = this._a.set(rand(), rand(), rand()).normalize().multiplyScalar(size * (1.3 + k * 2)).add(at); this.bolts.bolt(at, d, { color: K.color, width: 0.004, jag: 0.3, depth: 4, seed: tick + i * 13, power: 0.6 + k, forks: 1 }); }
  }

  explode(kind, at, radius, big, damage = 1, pure = false) {
    const K = KINDS[kind]; this.blasts.push({ kind, pure, p: at.clone(), r: radius, t: 0, life: big ? 0.85 : 0.5, big, ball: this._ball(), core: this._ball(), ring: big ? this.rings.find((r) => !r.visible) : null });
    const n = big ? (kind === 'both' ? 380 : 240) : 60;
    for (let i = 0; i < n; i++) {
      const d = this._a.set(rand(), rand() * 0.8 + 0.25, rand()).normalize(), s = radius * (0.7 + Math.random() * 2.4), flame = kind !== 'bolt' && i % 2;
      this.sparks.add(at.x + d.x * radius * 0.25, at.y + d.y * radius * 0.2, at.z + d.z * radius * 0.25, d.x * s, d.y * s, d.z * s, (flame ? 0.35 : 0.5) + Math.random() * 0.6, flame ? 0.16 + radius * 0.035 : 0.045, K.hot, K.cool, { drag: flame ? 3.4 : 2.0, rise: flame ? 2.5 : -3, grow: flame ? 1.6 : 0 });
    }
    this.kick = Math.max(this.kick, big ? (kind === 'both' ? 1.5 : 1) : 0.3);
    for (const t of this.targets) if (t.dead <= 0 && t.pos.distanceTo(at) < radius + 0.4 + (t.size ?? 0)) this._hurt(t, big ? Math.max(K.damage, damage) : damage, kind);
  }

  _hurt(t, dmg, kind) {
    if (!dmg) return; if (t.onHurt) { t.onHurt(dmg, kind); return; }
    t.hp -= dmg; t.hit = 1; if (t.hp > 0) return;
    t.dead = 4; t.o.visible = false; const p = t.pos, K = KINDS[kind];
    for (let i = 0; i < 70; i++) this.sparks.add(p.x + rand(0.2), p.y + rand(0.5), p.z + rand(0.2), rand(5), rand(5) + 1.5, rand(5), 0.6 + Math.random() * 0.7, 0.05, i % 3 ? K.hot : [2, 0.5, 0.7], K.cool, { drag: 1.2, rise: -6 });
  }

  begin() { this.frameBalls = []; this.kick = 0; }

  update(dt, camera, solids) {
    this.t += dt; const tick = Math.floor(this.t * 20);
    for (const t of this.targets) {
      if (t.foe) continue;                                               // enemies move themselves
      if (t.dead > 0) { t.dead -= dt; if (t.dead <= 0) { t.hp = 2; t.o.visible = true; t.born = this.t; } continue; }
      t.hit = Math.max(0, t.hit - dt * 3); const a = this.t * 0.35 + t.i * 2;
      t.pos.set(t.home.x + Math.sin(a) * 1.1, t.home.y + Math.sin(this.t * 1.3 + t.i) * 0.16, t.home.z + Math.cos(a * 0.8) * 0.9);
      t.o.rotation.set(Math.sin(this.t * 40) * t.hit * 0.25, this.t * 0.7 + t.i, 0); t.o.scale.setScalar(Math.min(1, (this.t - (t.born ?? -9)) * 2));
      const g = (t.hp > 1 ? 1 : 2.2) + t.hit * 4; t.core.color.setRGB(1.6 * g, 0.3 * g, 0.42 * g);
      for (const c of t.chips) { const q = c.userData.a + this.t * 1.1, r = 0.46 + t.hit * 0.25; c.position.set(Math.cos(q) * r, Math.sin(this.t * 2 + q) * 0.15, Math.sin(q) * r); }
    }
    // missiles curve harder the longer they fly, so they always arrive
    for (const s of this.shots) {
      s.age += dt; const K = KINDS[s.kind], sp = Math.min(26, 13 + s.age * 16);
      if (s.target && s.target.dead > 0) s.target = this.targets.filter((t) => t.dead <= 0).sort((a, b) => a.pos.distanceTo(s.p) - b.pos.distanceTo(s.p))[0];
      const l = s.v.length(); this._a.copy(s.v).divideScalar(l);
      if (s.target) { this._b.subVectors(s.target.pos, s.p).normalize(); this._a.lerp(this._b, 1 - Math.exp(-(3 + s.age * 14) * dt)).normalize(); }
      s.v.copy(this._a).multiplyScalar(sp); const prev = this._b.copy(s.p); s.p.addScaledVector(s.v, dt);
      const steps = 3;
      for (let i = 0; i < steps; i++) { const k = i / steps, x = prev.x + (s.p.x - prev.x) * k, y = prev.y + (s.p.y - prev.y) * k, z = prev.z + (s.p.z - prev.z) * k; this.sparks.add(x + rand(0.05), y + rand(0.05), z + rand(0.05), rand(0.7), rand(0.7), rand(0.7), 0.22 + Math.random() * 0.3, (s.kind === 'fire' ? 0.17 : 0.10) * (1 + 0.7 * s.power), K.hot, K.cool, { rise: s.kind === 'fire' ? 2 : 0 }); }
      if (s.ball) { this._dress(s.ball, s.kind, 0.15 + 0.17 * s.power, 1.2 - 0.45 * s.power, 0); s.ball.position.copy(s.p); }
      if (s.kind !== 'fire') {
        for (let i = 0; i < 5; i++) this.bolts.bolt(s.p, this._a.set(rand(), rand(), rand()).normalize().multiplyScalar(0.38 + 0.6 * s.power).add(s.p), { color: K.color, width: 0.005, jag: 0.35, depth: 3, seed: tick + i * 7, power: 1.2, forks: 0 });
        this.bolts.bolt(s.p, this._a.copy(s.v).multiplyScalar(-0.075).add(s.p), { color: K.color, width: 0.010, jag: 0.22, depth: 4, seed: tick, power: 1.2, forks: 2 });
      }
      const near = s.target && s.p.distanceTo(s.target.pos) < (s.target.size ?? 0.55) + sp * dt * 0.5, wall = solids.some(([x, z, r]) => Math.hypot(s.p.x - x, s.p.z - z) < r - 0.45 && s.p.y < 4);
      if (near || wall || s.p.y < 0.05 || s.age > 2.6) { s.done = true; s.p.y = Math.max(0.1, s.p.y); if (s.ball) s.ball.visible = false; if (s.kind === 'both') this.explode('both', s.p, 4.6, true, 7); else this.explode(s.kind, s.p, 1.1 + 2.1 * s.power, false, 1 + Math.round(2 * s.power)); this.kick = Math.max(this.kick, 0.3 + 0.7 * s.power); }
    }
    this.shots = this.shots.filter((s) => !s.done);
    for (const b of this.blasts) {
      b.t += dt; const k = Math.min(1, b.t / b.life), out = 1 - Math.pow(1 - k, 3), K = KINDS[b.kind];
      if (b.ball) { this._dress(b.ball, b.kind, Math.max(0.05, b.r * out), Math.pow(1 - k, 1.2) * (b.big ? 1.0 : 0.9), 1); b.ball.position.copy(b.p); }
      if (b.core) { this._dress(b.core, b.kind, Math.max(0.02, b.r * 0.34 * Math.sin(Math.min(1, k * 1.6) * Math.PI)), Math.max(0, 1 - k * 1.6) * 0.75, 0); b.core.position.copy(b.p); }
      if (b.ring) { b.ring.visible = true; b.ring.position.set(b.p.x, 0.03, b.p.z); b.ring.scale.setScalar(Math.max(0.1, b.r * 1.15 * out)); b.ring.material.uniforms.k.value = k; b.ring.material.uniforms.c.value.fromArray(K.color); }
      if (b.kind !== 'fire' && k < 0.75) {
        const m = b.big ? (b.pure ? 9 : b.kind === 'both' ? 16 : 13) : 6;
        for (let i = 0; i < m; i++) {
          const a = i / m * 6.283 + Math.floor(tick / 2) * 1.7, e = this._a.set(Math.cos(a), b.big ? (i % 3 ? -b.p.y / (b.r * out + 0.01) : 0.7) : Math.sin(i * 5), Math.sin(a)).multiplyScalar(b.r * out).add(b.p); e.y = Math.max(0.03, e.y);
          this.bolts.bolt(b.p, e, { color: b.kind === 'both' && !b.pure && i % 4 === 0 ? FIRE : K.color, width: b.big ? 0.014 : 0.006, jag: 0.17, depth: 5, seed: tick + i * 19, power: (1 - k) * 1.7, forks: b.big ? 2 : 0 });
        }
      }
      if (k >= 1) { b.done = true; for (const m of [b.ball, b.core, b.ring]) if (m) m.visible = false; }
    }
    this.blasts = this.blasts.filter((b) => !b.done);
    for (const w of this.waves) {
      w.t += dt; const k = Math.min(1, w.t / w.life), r = 0.8 + (w.reach - 0.8) * (1 - Math.pow(1 - k, 1.7)), u = w.mesh.material.uniforms; w.p.y = Math.max(1.15, w.y + w.slope * r); u.r.value = r; u.k.value = k; u.t.value = this.t; w.r = r;
      for (let i = 0; i < 9; i++) { const a = w.heading + rand(0.76), q = r - Math.random() * 0.8; this.sparks.add(w.p.x + Math.sin(a) * q, w.p.y - 0.9 + Math.random(), w.p.z + Math.cos(a) * q, Math.sin(a) * 4, 0.6 + Math.random() * 1.8, Math.cos(a) * 4, 0.3 + Math.random() * 0.5, i % 3 ? 0.20 : 0.05, KINDS.fire.hot, KINDS.fire.cool, { rise: 2.5, drag: 2.5, grow: i % 3 ? 0.9 : 0 }); }
      for (const t of this.targets) {
        if (t.dead > 0 || w.hit.has(t)) continue; const dx = t.pos.x - w.p.x, dz = t.pos.z - w.p.z, d = Math.hypot(dx, dz), off = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.heading), Math.cos(Math.atan2(dx, dz) - w.heading));
        if (d < r + 0.4 && Math.abs(off) < 0.85 && Math.abs(t.pos.y - w.p.y) < 2.6) { w.hit.add(t); this._hurt(t, KINDS.fire.damage, 'fire'); }
      }
      if (k >= 1) { w.done = true; w.mesh.visible = false; }
    }
    this.waves = this.waves.filter((w) => !w.done);
    for (const s of this.strikes) {
      s.t += dt; const k = s.t / s.life, f = Math.pow(1 - Math.min(1, k), 1.3), re = Math.floor(s.t * 14);
      for (let i = 0; i < 5; i++) this.bolts.bolt(new THREE.Vector3(s.p.x + Math.sin(i * 2.1 + s.seed) * 3, 30, s.p.z + Math.cos(i * 1.7 + s.seed) * 3), new THREE.Vector3(s.p.x + (i ? rand(0.7) : 0), 0.03, s.p.z + (i ? rand(0.7) : 0)), { color: KINDS[s.kind].color, width: i ? 0.030 : 0.085, jag: i ? 0.05 : 0.025, depth: 6, seed: s.seed + i * 37 + re, power: 1.8 * f, forks: i ? 2 : 5, taper: 0.9 });
      if (k >= 1) s.done = true;
    }
    this.strikes = this.strikes.filter((s) => !s.done);
    // charge-ups are declared fresh every frame
    this._held?.forEach((b) => { b.visible = false; });
    this._held = this.frameBalls.map(([kind, p, r, k]) => { const b = this._ball(); if (b) { this._dress(b, kind, r, k, 0); b.position.copy(p); } return b; }).filter(Boolean);
    // three real lights go to whatever is brightest
    const src = [...this.waves.map((w) => [new THREE.Vector3(w.p.x + Math.sin(w.heading) * w.r * 0.8, w.p.y, w.p.z + Math.cos(w.heading) * w.r * 0.8), K2('fire'), 26 * (1 - w.t / w.life)]), ...this.blasts.map((b) => [b.p, K2(b.kind), (b.big ? 34 : 14) * Math.pow(1 - b.t / b.life, 2)]), ...this.frameBalls.map(([k, p, r]) => [p, K2(k), 1.2 + r * 9]), ...this.shots.map((s) => [s.p, K2(s.kind), 5 + 9 * s.power])].sort((a, b) => b[2] - a[2]);
    this.lights.forEach((l, i) => { const s = src[i]; l.intensity = s ? s[2] : 0; if (s) { l.position.copy(s[0]); l.position.y += 0.15; l.color.set(s[1]); } });
    this.sparks.update(dt);
    const r = this.reticle, t = this.locked; r.visible = !!t && t.dead <= 0 && !this.hideReticle;
    if (r.visible) { r.position.copy(t.pos); r.scale.setScalar((t.foe ? 1.5 : 1) * (t === this.focus ? 1.25 : 1)); r.quaternion.copy(camera.quaternion); r.rotateZ(this.t * 1.4); }
  }
}
const K2 = (k) => KINDS[k].light;

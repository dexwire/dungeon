import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KINDS } from './effects.js';

export const FOE = {
  hp: 44, scale: 1.12, home: [-2.7, 10.4], ledge: 0.9,                  // where he perches, and how high
  wakeRange: 7.5, walk: 2.1, turn: 3.6, fly: 7, diveSpeed: 17,
  swipe: { damage: 12, reach: 3.0, arc: 1.15 }, slam: { damage: 22, radius: 3.9 }, dive: { damage: 20, reach: 1.7 }, spit: { damage: 14, radius: 1.5, speed: 11 },
  poise: 6,                                                             // damage in quick succession that makes him flinch
  gone: 14,                                                             // seconds before a new statue takes the plinth
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rand = (a = 1) => (Math.random() * 2 - 1) * a;
const LOOPS = new Set(['Perch', 'Idle', 'Walk', 'Fly', 'Dive']);
const WALK_SPEED = 1.55;                                                // metres per second the walk clip was authored for
const DUST = [0.20, 0.19, 0.22], DUST2 = [0.05, 0.05, 0.06];

/** Edge light like the owl's, plus turning to stone, a hit flash, and light through the wing skin. */
function dress(m, u, wing) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = `uniform float stone, flash, fire; uniform vec3 mouth;\n${s.fragmentShader}`
      .replace('#include <map_fragment>', '#include <map_fragment>\n float grey = dot(diffuseColor.rgb, vec3(.333)); diffuseColor.rgb = mix(diffuseColor.rgb, grey * vec3(1.45, 1.50, 1.62) + .03, stone);')
      .replace('#include <opaque_fragment>', `{
        float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6), side = smoothstep(-.7, .7, normal.x);
        outgoingLight += rim * (diffuseColor.rgb + .03) * mix(vec3(.45, 1.05, 1.6), vec3(1.6, .80, .50), side) * mix(1.15, .5, stone);
        ${wing ? 'outgoingLight += diffuseColor.rgb * mix(vec3(.30, .62, .72), vec3(.75, .42, .34), side) * .55 * (1. - stone);' : ''}
        vec3 toMouth = mouth + vViewPosition; float lit = clamp(dot(normalize(toMouth), normal) * .6 + .4, 0., 1.) / (1. + 9. * dot(toMouth, toMouth));      // the glow of his throat, without a real light
        outgoingLight += fire * lit * (diffuseColor.rgb + .02) * vec3(.3, 3.6, 2.0);
        outgoingLight += flash * (diffuseColor.rgb * 2. + .05) * vec3(1.2, 1.05, .95);
      }
      #include <opaque_fragment>`);
  };
}

export class Gargoyle {
  static async load(url, stone) { return new Gargoyle(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), stone); }

  constructor(gltf, stone) {
    this.root = gltf.scene; this.root.scale.setScalar(FOE.scale); this.group = new THREE.Group(); this.group.add(this.root);
    this.u = { stone: { value: 1 }, flash: { value: 0 }, fire: { value: 0 }, mouth: { value: new THREE.Vector3() } }; this.bones = {};
    this.meshes = []; this.view = new THREE.Frustum(); this.ball = new THREE.Sphere(new THREE.Vector3(), 3.8);
    this.root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false; this.meshes.push(o); const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
      if (m.name === 'GargoyleGlow') {
        this.glow = m; m.userData.base = m.emissiveIntensity;
        m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = totalEmissiveRadiance * pow(clamp(dot(normalize(vViewPosition), normal), 0., 1.), 1.8) + diffuseColor.rgb * .04;\n#include <opaque_fragment>'); };
      } else { o.castShadow = o.receiveShadow = true; m.envMapIntensity = 0.7; if (m.name === 'GargoyleWings') m.color.setRGB(0.50, 0.70, 0.78); else m.color.setRGB(0.58, 0.62, 0.70);      // cold stone against the owl's warm feathers
        dress(m, this.u, m.name === 'GargoyleWings'); }
    });
    this.mixer = new THREE.AnimationMixer(this.root); this.act = {}; this.dur = {}; this.w = {}; this.clock = {};
    for (const c of gltf.animations) { const a = this.mixer.clipAction(c); a.play(); a.paused = true; a.setEffectiveWeight(0); this.act[c.name] = a; this.dur[c.name] = c.duration; this.w[c.name] = 0; this.clock[c.name] = 0; }
    // what the owl's attacks aim at and hit
    this.target = { foe: true, pos: new THREE.Vector3(), size: 0.85, hp: FOE.hp, dead: 0, awake: false, onHurt: (d, kind) => this.hurt(d, kind) };
    this._v = Array.from({ length: 5 }, () => new THREE.Vector3()); this._q = Array.from({ length: 3 }, () => new THREE.Quaternion());
    this._m = new THREE.Matrix4(); this.t = 0; this.shots = []; this._plinth(stone); this._rubble(); this.reset();
  }

  get position() { return this.root.position; }
  get awake() { return !['statue', 'gone', 'dead'].includes(this.state); }
  at(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }

  _plinth(mat) {
    const g = new THREE.Group(), [x, z] = FOE.home;
    for (const [w, h, y] of [[2.3, 0.22, 0.11], [1.85, 0.50, 0.47], [2.1, 0.18, 0.81]]) {
      const b = new THREE.BoxGeometry(w, h, w, 6, 2, 6), p = b.attributes.position;
      for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 7.1 + y * 9) * Math.cos(p.getZ(i) * 6.3) * 0.022; p.setXYZ(i, p.getX(i) * (1 + n), p.getY(i) + n * 0.5, p.getZ(i) * (1 - n)); }
      b.computeVertexNormals(); const m = new THREE.Mesh(b, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m);
    }
    g.position.set(x, 0, z); this.homeYaw = Math.atan2(-x, -z); g.rotation.y = this.homeYaw; this.group.add(g); this.solid = [x, z, 1.55];
  }

  _rubble() {
    const geo = new THREE.IcosahedronGeometry(1, 1), q = geo.attributes.position; for (let i = 0; i < q.count; i++) { const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)], k = 1 + 0.30 * Math.sin(x * 5.3 + y * 7.7) * Math.cos(z * 6.1 + x * 3); q.setXYZ(i, x * k, y * k, z * k); } geo.computeVertexNormals();
    this.rubble = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x33343d, roughness: 0.95, flatShading: true }), 90);
    this.rubble.visible = false; this.rubble.frustumCulled = false; this.rubble.castShadow = true; this.group.add(this.rubble); this.bits = []; this._o = new THREE.Object3D();
  }

  /** Back on the plinth as a statue. */
  reset() {
    this.root.visible = true; this.rubble.visible = false; this.position.set(FOE.home[0], FOE.ledge, FOE.home[1]); this.heading = this.homeYaw; this.vel = new THREE.Vector3(); this.pitch = 0; this.speed = 0; this.sorties = 0; this.shots.length = 0;
    this.u.stone.value = 1; this.target.hp = FOE.hp; this.target.dead = 0; this.target.awake = false; this.hurtSum = 0; this.look = 0; this.think = 1; this.combo = 0; this.aloft = 0;
    for (const n in this.w) this.w[n] = 0; this.w.Perch = 1; this.clip = 'Perch'; this.fade = 0; this._go('statue', 'Perch', 0);
  }

  _go(state, clip, fade = 0.18) {
    this.state = state; this.st = 0; this.done = false;
    if (clip && (clip !== this.clip || !LOOPS.has(clip))) { this.clip = clip; this.fade = fade; this.clock[clip] = 0; }
  }

  hurt(d, kind) {
    if (!d || this.target.dead > 0) return;
    this.u.flash.value = 1; if (this.state === 'statue') { this._go('wake', 'Wake', 0.1); this.target.hp -= d * 0.5; return; }
    if (this.state === 'wake') d *= 0.5;
    this.target.hp -= d; this.hurtSum += d;
    if (this.target.hp <= 0) { this.target.hp = 0; this.target.dead = 1e9; this._go('dead', 'Death', 0.12); this.cracked = false; return; }
    if (this.hurtSum >= FOE.poise && !['wake', 'hit', 'fall'].includes(this.state)) { this.hurtSum = 0; if (this.position.y > 0.3) { this._go('fall', 'Hit', 0.08); this.vel.y = 1; } else this._go('hit', 'Hit', 0.06); }
  }

  // ---------------------------------------------------------------- behaviour
  /** Call between fx.begin() and fx.update(). */
  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; this.hurtSum = Math.max(0, this.hurtSum - dt * 1.5); this.u.flash.value = Math.max(0, this.u.flash.value - dt * 6);
    const p = this.position, h = hero.position, dx = h.x - p.x, dz = h.z - p.z, flat = Math.hypot(dx, dz), face = Math.atan2(dx, dz), off = wrap(face - this.heading), alive = !hero.down;
    this.target.awake = this.awake; let turn = 0, want = 0; const s = this.state, D = this.dur;
    const swing = (at) => !this.done && this.st >= at && (this.done = true);
    if (s === 'statue') { if (alive && flat < FOE.wakeRange) this._go('wake', 'Wake', 0.1); }
    else if (s === 'wake') {
      this.u.stone.value = 1 - smoothstep(this.st, 0.15, 0.95); turn = this.st > 0.6 ? 1.5 : 0;
      if (this.st < 0.9) this._dust(fx, 2);
      if (swing(1.15)) { fx.kick = Math.max(fx.kick, 1); this.roared = true; }
      if (this.st > D.Wake) this._launch();
    } else if (s === 'stalk') {
      turn = FOE.turn; this.think -= dt; this.aloft = h.y > 2.2 ? this.aloft + dt : 0;
      const near = flat < 2.7; want = near ? 0 : FOE.walk * clamp(1.2 - Math.abs(off), 0.25, 1); if (this.w.Walk < 0.01 || near !== this.near) { this.near = near; this.clip = near ? 'Idle' : 'Walk'; this.fade = 0.25; }
      if (!alive) { want = 0; this.clip = 'Idle'; }
      else if (this.aloft > 0.9 || (flat > 9 && this.think < 0) || this.st > 14) this._launch();
      else if (this.think < 0 && Math.abs(off) < 0.6) {
        if (flat < 3.1 && h.y < 1.8) { if (Math.random() < 0.34) this._go('slam', 'Slam', 0.14); else { this.combo = Math.random() < 0.65 ? 1 : 0; this._go('swipe', Math.random() < 0.5 ? 'SwipeR' : 'SwipeL', 0.12); } }
        else if (flat > 4.5) { if (Math.random() < 0.6) this._go('spit', 'Spit', 0.15); else this.think = 0.8; }
      }
    } else if (s === 'swipe') {
      const k = this.st / D[this.clip]; turn = k < 0.32 ? 5 : 0.6; if (k > 0.28 && k < 0.5) want = Math.min(4.2, Math.max(0, (flat - 1.5) * 6));
      if (swing(0.41 * D[this.clip])) this._strike(hero, fx, FOE.swipe.damage, () => flat < FOE.swipe.reach && Math.abs(off) < FOE.swipe.arc && h.y - p.y < 1.9);
      if (k > 0.70 && this.combo > 0 && flat < 3.6) { this.combo--; this._go('swipe', this.clip === 'SwipeR' ? 'SwipeL' : 'SwipeR', 0.12); }
      else if (k >= 1) this._stalk(0.5 + Math.random() * 0.8);
    } else if (s === 'slam') {
      const k = this.st / D.Slam; turn = k < 0.42 ? 3.5 : 0;
      if (swing(0.55 * D.Slam)) {
        const c = this._v[0].set(p.x + Math.sin(this.heading) * 1.3, 0.2, p.z + Math.cos(this.heading) * 1.3).clone(); fx.explode('bile', c, FOE.slam.radius * 0.8, true); this._dust(fx, 40, c);
        this._strike(hero, fx, FOE.slam.damage, () => Math.hypot(h.x - c.x, h.z - c.z) < FOE.slam.radius && h.y < 0.9, c);      // jump or fly over it
      }
      if (k >= 1) this._stalk(0.9 + Math.random());
    } else if (s === 'spit') {
      const k = this.st / D.Spit; turn = k < 0.5 ? 4 : 0; if (k < 0.55) fx.charge('bile', this.at('mouth_socket', this._v[0]).clone(), k / 0.55, 0.13);
      if (swing(0.56 * D.Spit)) this._spit(hero);
      if (k >= 1) this._stalk(0.8 + Math.random());
    } else if (s === 'fly') {
      turn = 3.2; this.think -= dt; const high = Math.max(2.1, Math.min(22, h.y + 0.7)), gap = flat - 6.5, circ = this.side * 2.4, v = this.vel;
      const nx = dx / (flat || 1), nz = dz / (flat || 1), go = clamp(gap * 1.4, -4, FOE.fly); v.x = damp(v.x, nx * go - nz * circ, 2, dt); v.z = damp(v.z, nz * go + nx * circ, 2, dt); v.y = damp(v.y, clamp((high - p.y) * 1.8, -4, 5), 3, dt);
      if (this.st < 0.5) this._dust(fx, p.y < 2 ? 2 : 0);
      if (this.charge > 0) { this.charge += dt / 0.8; fx.charge('bile', this.at('mouth_socket', this._v[0]).clone(), Math.min(1, this.charge), 0.13); if (this.charge >= 1) { this.charge = 0; this._spit(hero); } }
      else if (alive && this.think < 0 && this.st > 1.1 && flat < 13) {
        this.think = 1.5 + Math.random(); if (Math.random() < 0.45 && this.sorties < 2) { this.sorties++; this.charge = 0.01; } else { this.sorties = 0; this._go('aim', 'Fly'); }
      }
      if (!alive && this.st > 3) this._go('fall', 'Fly');
    } else if (s === 'aim') {                                             // hangs back for a beat before he drops: the moment to dash
      turn = 8; const v = this.vel; v.x = damp(v.x, -Math.sin(this.heading) * 1.5, 5, dt); v.z = damp(v.z, -Math.cos(this.heading) * 1.5, 5, dt); v.y = damp(v.y, 1.2, 5, dt);
      if (this.st > 0.55) { const a = this._v[0].set(h.x + Math.sin(hero.heading) * hero.speed * 0.25, h.y - 0.1, h.z + Math.cos(hero.heading) * hero.speed * 0.25).sub(p).normalize(); this.vel.copy(a).multiplyScalar(FOE.diveSpeed); this._go('dive', 'Dive', 0.12); }
    } else if (s === 'dive') {
      if (!this.done && this._v[0].copy(h).setY(h.y + 1.1).distanceTo(this.target.pos) < FOE.dive.reach + 0.35) { this.done = true; this._strike(hero, fx, FOE.dive.damage, () => true); }
      if (p.y <= 0.02) { fx.kick = Math.max(fx.kick, 0.8); this._dust(fx, 34); this._go('land', 'Land', 0.10); } else if (this.st > 1.1) { this.think = 1.2; this._go('fly', 'Fly', 0.3); }
    } else if (s === 'land') { this.vel.multiplyScalar(Math.exp(-6 * dt)); this.vel.y = 0; if (this.st > D.Land) this._stalk(0.5); }
    else if (s === 'hit') { if (this.st > D.Hit) this._stalk(0.35); }
    else if (s === 'fall') { this.vel.x *= Math.exp(-2 * dt); this.vel.z *= Math.exp(-2 * dt); this.vel.y -= 14 * dt; if (p.y <= 0.02) { this._dust(fx, 24); this._go('land', 'Land', 0.12); } }
    else if (s === 'dead') {
      if (p.y > 0) { this.vel.y -= 14 * dt; p.y = Math.max(0, p.y + this.vel.y * dt); } this.u.stone.value = smoothstep(this.st, 0.7, 1.8);
      if (this.st > 0.7 && this.st < 1.8) this._dust(fx, 1);
      if (!this.cracked && this.st > 2.5) { this.cracked = true; this._shatter(fx); this._go('gone', null); }
    } else if (s === 'gone' && this.st > FOE.gone) {
      const v = this._v[0].set(FOE.home[0], 1.8, FOE.home[1]).project(camera), seen = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      if ((!seen && Math.hypot(h.x - FOE.home[0], h.z - FOE.home[1]) > FOE.wakeRange + 2) || this.st > FOE.gone + 16) { this.reset(); this._dust(fx, 60); }
    }
    // movement
    const air = ['fly', 'aim', 'dive', 'fall', 'land'].includes(this.state);
    if (turn) this.heading = wrap(this.heading + clamp(off, -1, 1) * (1 - Math.exp(-turn * dt)));
    this.speed = damp(this.speed, want, 8, dt);
    if (air) p.addScaledVector(this.vel, dt); else if (this.awake) { p.x += Math.sin(this.heading) * this.speed * dt; p.z += Math.cos(this.heading) * this.speed * dt; }
    if (air) p.y = Math.max(0, p.y);
    if (this.awake && this.state !== 'wake') {
      const R = Math.hypot(p.x, p.z); if (R > 40) { p.x *= 40 / R; p.z *= 40 / R; }
      if (p.y < 4) for (const [x, z, r] of solids) { if (p.y > 1.2 && x === this.solid[0]) continue; const a = p.x - x, b = p.z - z, l = Math.hypot(a, b), q = r + 0.45; if (l < q && l > 0) { p.x = x + a / l * q; p.z = z + b / l * q; } }
      // he is solid too
      const a = h.x - p.x, b = h.z - p.z, l = Math.hypot(a, b); if (Math.abs(h.y - p.y) < 1.9 && l < 1.05 && l > 0 && alive) { h.x = p.x + a / l * 1.05; h.z = p.z + b / l * 1.05; }
    }
    const v = this.vel; this.pitch = damp(this.pitch, this.state === 'dive' ? clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)) * 0.8, -0.3, 1) : this.state === 'fly' ? 0.05 * (v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading)) : 0, 7, dt);
    this.root.rotation.set(this.pitch, this.heading, 0, 'YXZ');
    this._pose(dt, hero, air); this._cull(camera, flat); this._shots(dt, hero, fx, solids); this._bits(dt);
  }

  /** Skip drawing him when he is off screen, and his shadow when he is too far off for it to land in view. */
  _cull(camera, dist) {
    this.ball.center.copy(this.target.pos); this.view.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.at('mouth_socket', this.u.mouth.value).applyMatrix4(camera.matrixWorldInverse);
    const near = dist < 7, seen = near || this.view.intersectsSphere(this.ball);
    for (const m of this.meshes) { m.visible = seen; if (m.material !== this.glow) m.castShadow = near; }
  }

  _stalk(wait) { this.think = wait; this.near = null; this._go('stalk', 'Idle', 0.22); }
  _launch() { this.side = Math.random() < 0.5 ? -1 : 1; this.think = 1.4; this.charge = 0; this.vel.set(0, 5, 0); this._go('fly', 'Fly', 0.22); }

  _strike(hero, fx, damage, test, from = this.position) {
    if (hero.down || !test() || !hero.hurt(damage, from)) return;
    const p = this.at.call(hero, 'chest', this._v[3]); for (let i = 0; i < 26; i++) fx.sparks.add(p.x + rand(0.2), p.y + rand(0.3), p.z + rand(0.2), rand(4), rand(3) + 1, rand(4), 0.4 + Math.random() * 0.4, 0.05, KINDS.bile.hot, KINDS.bile.cool, { rise: -5 });
    fx.kick = Math.max(fx.kick, 0.9);
  }

  _spit(hero) {
    const from = this.at('mouth_socket', this._v[0]).clone(), to = this._v[1].copy(hero.position); to.y += 1.1; const d = from.distanceTo(to) / FOE.spit.speed;
    to.x += Math.sin(hero.heading) * hero.speed * d * 0.6; to.z += Math.cos(hero.heading) * hero.speed * d * 0.6; this.shots.push({ p: from, v: to.sub(from).normalize().multiplyScalar(FOE.spit.speed).clone(), age: 0 });
  }

  _shots(dt, hero, fx, solids) {
    const K = KINDS.bile, a = this._v[0], b = this._v[1];
    for (const s of this.shots) {
      s.age += dt; b.copy(hero.position); b.y += 1.1; const near = b.distanceTo(s.p);
      if (s.age < 0.9 && !hero.down) { a.subVectors(b, s.p).normalize().multiplyScalar(FOE.spit.speed); s.v.lerp(a, 1 - Math.exp(-1.5 * dt)); }     // bends a little, so a dash beats it
      s.p.addScaledVector(s.v, dt); fx.frameBalls.push(['bile', s.p.clone(), 0.24, 1]);
      for (let i = 0; i < 3; i++) fx.sparks.add(s.p.x + rand(0.08), s.p.y + rand(0.08), s.p.z + rand(0.08), rand(0.8), rand(0.8), rand(0.8), 0.3 + Math.random() * 0.4, 0.17, K.hot, K.cool, { rise: 1.2, grow: 0.5 });
      if (near < 0.75 || s.p.y < 0.08 || s.age > 3.5 || solids.some(([x, z, r]) => Math.hypot(s.p.x - x, s.p.z - z) < r - 0.45 && s.p.y < (x === this.solid[0] ? 1 : 4))) {
        s.dead = true; s.p.y = Math.max(0.1, s.p.y); fx.explode('bile', s.p, FOE.spit.radius, false, 0); this._strike(hero, fx, FOE.spit.damage, () => near < FOE.spit.radius, s.p);
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  _dust(fx, n, at = this.position) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 0.5 + Math.random() * 0.9; fx.sparks.add(at.x + Math.cos(a) * r, at.y + Math.random() * (n < 5 ? 2.2 : 0.4), at.z + Math.sin(a) * r, Math.cos(a) * (n < 5 ? 0.4 : 3), Math.random() * 1.4, Math.sin(a) * (n < 5 ? 0.4 : 3), 0.6 + Math.random() * 0.8, 0.26, DUST, DUST2, { drag: 2.5, grow: 1.4 }); }
  }

  _shatter(fx) {
    const names = Object.keys(this.bones).filter((n) => /spine|chest|hips|head|arm|thigh|shin|hand|tail|whum|wfore|wf\da|neck/.test(n)), c = this.at('chest', this._v[0]).clone(); this.root.visible = false; this.rubble.visible = true;
    this.bits = Array.from({ length: 90 }, (_, i) => {
      const n = names[i % names.length], p = this.at(n, new THREE.Vector3()), s = (/wf|tail/.test(n) ? 0.07 : 0.15) * (0.5 + Math.random()); p.x += rand(0.16); p.y = Math.max(s, p.y + rand(0.16)); p.z += rand(0.16);
      const v = p.clone().sub(c).multiplyScalar(1.6); v.x += rand(0.9); v.y = Math.random() * 2.6; v.z += rand(0.9);
      return { p, v, r: new THREE.Euler(rand(3), rand(3), rand(3)), w: rand(7), s: new THREE.Vector3(s * 1.2, s * (0.6 + Math.random() * 0.5), s), k: s };
    });
    for (let i = 0; i < 70; i++) fx.sparks.add(c.x + rand(0.5), c.y + rand(0.7), c.z + rand(0.5), rand(4), rand(3) + 1.5, rand(4), 0.6 + Math.random() * 0.8, 0.06, KINDS.bile.hot, KINDS.bile.cool, { drag: 1.2, rise: -2 });
    this._dust(fx, 60, c.setY(0.3)); fx.kick = Math.max(fx.kick, 1);
  }

  _bits(dt) {
    if (!this.rubble.visible) return; const o = this._o, fade = smoothstep(this.st, FOE.gone - 5, FOE.gone - 1);
    this.bits.forEach((b, i) => {
      b.v.y -= 11 * dt; b.p.addScaledVector(b.v, dt); const floor = b.k * 0.55; if (b.p.y < floor) { b.p.y = floor; b.v.y *= -0.25; const f = Math.exp(-7 * dt); b.v.x *= f; b.v.z *= f; b.w *= f; }
      b.r.x += b.w * dt; b.r.z += b.w * 0.7 * dt; o.position.copy(b.p); o.rotation.copy(b.r); o.scale.copy(b.s).multiplyScalar(Math.max(0.001, 1 - fade)); o.updateMatrix(); this.rubble.setMatrixAt(i, o.matrix);
    });
    this.rubble.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- pose
  _pose(dt, hero, air) {
    if (this.state === 'gone' || (this.state === 'statue' && this.st > 0.5)) return;                  // a statue holds its pose for free
    const k = this.fade > 0 ? Math.min(1, dt / this.fade) : 1; this.fade = Math.max(0, this.fade - dt); let sum = 0;
    for (const n in this.w) {
      this.w[n] += ((n === this.clip ? 1 : 0) - this.w[n]) * k; if (this.w[n] < 1e-3) this.w[n] = 0; sum += this.w[n];
      const rate = n === 'Walk' ? this.speed / (WALK_SPEED * FOE.scale) : n === 'Fly' ? (this.vel.y > 1.5 ? 1.35 : 1) : 1; if (this.w[n] > 0) this.clock[n] += dt * rate;
    }
    for (const n in this.w) { const a = this.act[n], d = this.dur[n]; a.enabled = true; a.setEffectiveWeight(this.w[n] / sum); a.time = LOOPS.has(n) ? this.clock[n] % d : Math.min(this.clock[n], d - 1e-4); }
    // the mixer skips bones whose value did not change, so last frame's look has to be undone by hand
    for (const n in this.posed) this.bones[n].quaternion.copy(this.posed[n]);
    this.mixer.update(0); this.posed ??= { neck: new THREE.Quaternion(), head: new THREE.Quaternion() }; for (const n in this.posed) this.posed[n].copy(this.bones[n].quaternion);
    this.root.updateMatrixWorld(true);
    // his eyes stay on the owl
    const watch = this.awake && !['wake', 'dive', 'hit', 'fall'].includes(this.state) && !hero.down; this.look = damp(this.look, watch ? 1 : 0, 5, dt);
    if (this.look > 0.02) {
      const [a, b, c] = this._v, [q, pq, id] = this._q; this.at('head', a); b.set(Math.sin(this.heading), 0, Math.cos(this.heading)); c.copy(hero.position); c.y += 1.5; c.sub(a).normalize(); c.y = Math.max(c.y, -0.12); c.normalize(); q.setFromUnitVectors(b, c);
      const an = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)), f = this.look * 0.5 * Math.min(1, 0.95 / Math.max(an, 0.01));
      for (const n of ['neck', 'head']) { const o = this.bones[n]; o.parent.getWorldQuaternion(pq); id.identity().slerp(q, f); o.quaternion.premultiply(pq.clone().invert().multiply(id).multiply(pq)); o.updateMatrixWorld(true); }
    }
    this.at('chest', this.target.pos).lerp(this.at('spine', this._v[0]), 0.25);
    const life = 1 - this.u.stone.value, wind = this.state === 'aim' || (this.state === 'slam' && !this.done) || (this.state === 'swipe' && !this.done) ? 1 : 0; this.flare = damp(this.flare ?? 0, wind, 10, dt);
    const g = life * (1 + 0.12 * Math.sin(this.t * 9) + 1.0 * this.flare); this.glow.emissiveIntensity = this.glow.userData.base * 0.7 * g; this.u.fire.value = g;
  }
}

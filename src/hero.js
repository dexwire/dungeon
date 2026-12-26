import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FIRE, BLUE, PURPLE, KINDS } from './effects.js';

// ground speeds the walk and run loops were authored for (metres per second)
export const WALK = 1.35, RUN = 4.4;
export const TUNE = {
  gravity: 12, jump: 5.4, flap: 4.7, ceiling: 16, airSpeed: 5.5,
  glideHold: 0.22, glideSink: -1.15, glideSpeed: 9, glideMin: 5,      // hold jump this long to glide
  dashSpeed: 14, dashTime: 0.46, dashBack: 0.28, dashHop: 1.7, dashCooldown: 0.12,
  chord: 0.16,                                                          // both bumpers within this window = the big blast
  shotCooldown: 0.24,
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const GROUPS = {
  armL: /^(clavicle|upperarm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)_L$/, armR: /^(clavicle|upperarm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)_R$/,
  core: /^(spine|chest|neck|head|ear_.)$/, legs: /./,
};
const BODY = ['Idle', 'Walk', 'Run', 'Air', 'Glide', 'Land', 'DashLeft', 'DashRight', 'Burst', 'BurstBoth'];
// clip, playback rate, and the moment (0..1) the energy is let go
const BURST = { fire: ['Burst', 1.2, 0.50], bolt: ['Burst', 1.2, 0.50], both: ['BurstBoth', 1.25, 0.60] };

export class Hero {
  static async load(url, onProgress) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, onProgress);
    return new Hero(gltf);
  }

  constructor(gltf) {
    this.root = gltf.scene; this.bones = {};
    this.root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 8;
      if (m.name === 'Feathers') { m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.envMapIntensity = 0.7; m.color.setRGB(0.84, 1.0, 1.04); }
      if (m.name === 'Eyes') this.eyes = m;
      if (m.name === 'GemRing') { this.gem = m; m.userData.base = m.emissiveIntensity; }
    });
    // full-body clips are cut into legs, core and arms so attacks can layer over movement
    this.mixer = new THREE.AnimationMixer(this.root); this.act = {}; this.dur = {};
    for (const c of gltf.animations) {
      this.dur[c.name] = c.duration;
      if (!BODY.includes(c.name)) { this._action(c.name, c); continue; }
      const left = new Set(c.tracks);
      for (const [g, re] of Object.entries(GROUPS)) {
        const tr = [...left].filter((t) => re.test(t.name.split('.')[0])); tr.forEach((t) => left.delete(t));
        this._action(`${c.name}:${g}`, new THREE.AnimationClip(`${c.name}:${g}`, c.duration, tr));
      }
    }
    const p = this.root.position; p.set(0, 0, 0);
    Object.assign(this, { heading: 0, turn: 0, speed: 0, phase: 0, t: 0, vy: 0, grounded: true, airTime: 0, still: 9, wingsOpen: true, blinkIn: 2, jumpHeld: 0, dashCool: 0, landT: 9, flapT: 9, squash: 0 });
    this.w = { move: 0, run: 0, air: 0, glide: 0, fold: 0, flap: 0, dash: 0 };
    this.dash = null; this.burst = null; this.aim = { L: { t: 9, w: 0, cool: 0 }, R: { t: 9, w: 0, cool: 0 } }; this.gliding = false;
    this.lights = [['cast_socket_L', 0xff8a3a, 0.55], ['cast_socket_R', 0x5a7dff, 0.55], ['gem_socket', 0xff4a4a, 0.35]].map(([b, c, i]) => {
      const l = new THREE.PointLight(c, i, 3, 1.7); l.userData = { bone: this.bones[b], i }; return l;
    });
    this._v = Array.from({ length: 6 }, () => new THREE.Vector3()); this._q = Array.from({ length: 3 }, () => new THREE.Quaternion());
  }

  _action(name, clip) { const a = this.mixer.clipAction(clip); a.play(); a.paused = true; a.setEffectiveWeight(0); this.act[name] = a; }
  at(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }
  get position() { return this.root.position; }

  // ---------------------------------------------------------------- commands
  jump() {
    this.jumpHeld = 0;
    if (this.grounded) { this.vy = TUNE.jump; this.grounded = false; this.airTime = 0; this.flapT = 0.12; return 'jump'; }
    this.vy = Math.max(this.vy, 0) * 0.35 + TUNE.flap; this.flapT = 0; this.gliding = false; return 'flap';
  }

  /** side: -1 left, +1 right, relative to `face` (the camera heading). */
  startDash(side, face) {
    if (this.dashCool > 0) return false;
    const rx = -Math.cos(face), rz = Math.sin(face), bx = -Math.sin(face), bz = -Math.cos(face), d = this._v[0].set(rx * side + bx * TUNE.dashBack, 0, rz * side + bz * TUNE.dashBack).normalize();
    this.dash = { side, face, t: 0, x: d.x, z: d.z }; this.dashCool = TUNE.dashTime + TUNE.dashCooldown;
    this.vy = this.grounded ? TUNE.dashHop : Math.max(this.vy, 1.2); this.grounded = false; this.gliding = false; return true;
  }

  startBurst(kind) {
    const b = this.burst;
    if (b && !b.fired && b.kind !== 'both' && b.kind !== kind && b.real < TUNE.chord) { this.burst = { kind: 'both', t: 0.04, real: 0 }; return true; }
    if (b && b.t < 0.72) return false;
    this.burst = { kind, t: 0, real: 0 }; return true;
  }

  shoot(side) {
    const a = this.aim[side]; if (a.cool > 0) return false;
    a.cool = TUNE.shotCooldown; a.t = a.w > 0.7 ? 0.24 : 0.08; a.pending = true; a.idle = 0; return true;
  }

  // ---------------------------------------------------------------- simulation
  /** dir: world-space stick vector 0..1. ctl: { jumpHeld, target, camYaw } */
  update(dt, dir, solids, ctl) {
    const mag = Math.min(1, dir.length()), p = this.position, w = this.w;
    this.t += dt; this.dashCool -= dt; this.landT += dt; this.flapT += dt;
    // steering
    const charging = this.burst && !this.burst.fired, aiming = (this.aim.L.w > 0.1 && this.aim.L.idle < 0.5) || (this.aim.R.w > 0.1 && this.aim.R.idle < 0.5);
    let face = null, rate = this.gliding ? 3.2 : 10;
    if (this.dash) { face = this.dash.face; rate = 16; } else if (mag > 0.03) face = Math.atan2(dir.x, dir.z);
    if (aiming && !this.dash) { const q = ctl.target ? Math.atan2(ctl.target.x - p.x, ctl.target.z - p.z) : ctl.camYaw; if (face === null || Math.abs(wrap(q - face)) > 0.9) { face = q; rate = 12; } }
    const err = face === null ? 0 : wrap(face - this.heading);
    this.heading = wrap(this.heading + err * (1 - Math.exp(-rate * dt))); this.turn = damp(this.turn, clamp(err, -1, 1), 7, dt);

    // jump, flap, glide
    this.jumpHeld = ctl.jumpHeld ? this.jumpHeld + dt : 0;
    this.gliding = !this.grounded && !this.dash && ctl.jumpHeld && this.jumpHeld > TUNE.glideHold && this.vy < 1.6;
    if (!this.grounded) {
      this.airTime += dt;
      if (this.gliding) this.vy = damp(this.vy, TUNE.glideSink, 3.2, dt); else this.vy -= TUNE.gravity * (this.dash ? 0.35 : charging ? 0.45 : this.vy < 0 ? 0.92 : 1) * dt;
      if (p.y > TUNE.ceiling) this.vy = Math.min(this.vy, 0);
      this.vy = Math.max(this.vy, -13); p.y += this.vy * dt;
      if (p.y <= 0) { p.y = 0; if (this.vy < -3) { this.landT = 0; this.landed = Math.min(1, -this.vy / 9); } this.vy = 0; this.grounded = true; this.gliding = false; }
    }
    // half stick walks, the rest of the travel opens up into a run
    let want = mag < 0.55 ? (mag / 0.55) * WALK : WALK + (mag - 0.55) / 0.45 * (RUN - WALK);
    if (charging) want *= 0.35; if (!this.grounded) want = mag * TUNE.airSpeed;
    if (this.gliding) want = Math.max(TUNE.glideMin, mag * TUNE.glideSpeed);
    this.speed = damp(this.speed, want, this.grounded ? (want > this.speed ? 7 : 10) : 2.6, dt); if (this.speed < 0.02) this.speed = 0;
    const go = aiming && mag > 0.03 && !this.gliding ? Math.atan2(dir.x, dir.z) : this.heading;
    p.x += Math.sin(go) * this.speed * dt; p.z += Math.cos(go) * this.speed * dt;
    if (this.dash) {
      const d = this.dash, k = d.t / TUNE.dashTime, s = TUNE.dashSpeed * Math.pow(1 - k, 1.6); p.x += d.x * s * dt; p.z += d.z * s * dt; d.t += dt; if (d.t >= TUNE.dashTime) this.dash = null;
    }
    if (p.y < 5) for (const [x, z, r] of solids) { const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz); if (l < r && l > 0) { p.x = x + dx / l * r; p.z = z + dz / l * r; } }
    const R = Math.hypot(p.x, p.z); if (R > 42) { p.x *= 42 / R; p.z *= 42 / R; }
    const bank = this.turn * (this.gliding ? 0.75 : 0.10 * Math.min(1, this.speed / RUN)); this.bank = damp(this.bank ?? 0, bank, 5, dt);
    this.root.rotation.set(0, this.heading, -this.bank, 'YXZ');
    this.still = this.speed > 0.2 || !this.grounded ? 0 : this.still + dt;

    this._pose(dt, ctl);
  }

  _pose(dt, ctl) {
    const w = this.w, D = this.dur, A = this.act, hit = {};
    const put = (n, weight, time) => { const a = A[n]; hit[n] = 1; a.enabled = true; a.setEffectiveWeight(weight); a.time = Math.min(time, a.getClip().duration - 1e-4); };
    const loop = (n) => this.t % D[n];
    w.move = damp(w.move, Math.min(1, this.speed / (WALK * 0.8)), 14, dt); w.run = smoothstep(this.speed, WALK * 1.15, RUN * 0.8);
    w.air = damp(w.air, this.grounded ? 0 : 1, this.grounded ? 16 : 12, dt); w.glide = damp(w.glide, this.gliding ? 1 : 0, 6, dt);
    this.phase = (this.phase + this.speed / lerp(WALK * D.Walk, RUN * D.Run, w.run) * dt) % 1;
    if (this.dash) this._d = { side: this.dash.side, k: 0 };
    if (this._d) { this._d.t = (this._d.k === 0 && this.dash ? this.dash.t : (this._d.t ?? 0) + dt); if (!this.dash) this._d.k = 1; if (this._d.t > D.DashLeft) this._d = null; }
    const dashW = this._d ? Math.min(1, this._d.t / 0.05, (D.DashLeft - this._d.t) / 0.10) : 0, dn = this._d?.side < 0 ? 'DashLeft' : 'DashRight', dt2 = this._d?.t ?? 0;
    const landW = this.landT < D.Land ? (1 - this.landT / D.Land) * (this.landed ?? 0) * (1 - w.move * 0.7) : 0;
    let burstW = 0, bn = 'Burst', bt = 0; this.burstFired = null;
    if (this.burst) {
      const b = this.burst, [clip, rate, rel] = BURST[b.kind]; b.t += dt * rate / D[clip]; b.real += dt; bn = clip; bt = b.t * D[clip];
      if (!b.fired && b.t >= rel) { b.fired = true; this.burstFired = b.kind; }
      burstW = Math.max(0, Math.min(1, b.t / 0.09, (1 - b.t) / 0.16)); if (b.t >= 1) { this.burst = null; burstW = 0; }
    }
    const airT = clamp(0.5 - this.vy / 9, 0, 1) * D.Air;
    for (const g of Object.keys(GROUPS)) {
      const arm = g === 'armL' ? 'L' : g === 'armR' ? 'R' : null; let rem = 1;
      const layer = (n, k, time) => { k = clamp(k, 0, 1); put(`${n}:${g}`, rem * k, time); rem *= 1 - k; };
      if (arm) { const a = this._aim(arm, dt); put(`Aim${arm}`, a.w, a.t * D[`Aim${arm}`]); rem -= a.w; }
      // legs keep running or hanging while the upper body lets fly
      layer(bn, g === 'legs' ? burstW * (1 - w.move) * (1 - w.air) : burstW, bt);
      layer(dn, dashW, dt2); layer('Glide', w.glide, loop('Glide')); layer('Air', w.air, airT); layer('Land', landW, Math.min(this.landT, D.Land));
      layer('Run', w.move * w.run, this.phase * D.Run); layer('Walk', w.move * (w.run < 1 ? 1 : 0), this.phase * D.Walk); layer('Idle', 1, loop('Idle'));
    }
    // wings: dash beat, flap, glide, else spread or folded. They tuck in on the move to keep the view clear.
    const flapping = this.flapT < D.WingsFlap;
    w.flap = damp(w.flap, flapping ? 1 : 0, flapping ? 22 : 9, dt);
    const open = !this.grounded || burstW > 0.1 || (this.wingsOpen && this.still > 0.9); w.fold = damp(w.fold, open ? 0 : 1, open ? 9 : 5, dt);
    let rem = 1; const wing = (n, k, time) => { put(n, rem * k, time); rem *= 1 - k; };
    wing(dn === 'DashLeft' ? 'WingsDashLeft' : 'WingsDashRight', dashW, dt2); wing('WingsFlap', w.flap, Math.min(this.flapT, D.WingsFlap)); wing('WingsGlide', w.glide, loop('WingsGlide')); wing('WingsFolded', w.fold, loop('WingsFolded')); wing('WingsSpread', 1, loop('WingsSpread'));
    this.blinkIn -= dt; if (this.blinkIn < -D.Blink) this.blinkIn = 1.5 + Math.random() * 4;
    put('Blink', 1, Math.max(0, -this.blinkIn));
    for (const n in A) if (!hit[n]) A[n].setEffectiveWeight(0);
    this.mixer.update(0); this.root.updateMatrixWorld(true);
    this._steer(ctl);
  }

  _aim(side, dt) {
    const a = this.aim[side]; a.cool -= dt; a.t += dt * 1.9; a.idle = (a.idle ?? 9) + dt;
    a.w = damp(a.w, a.idle < 0.55 ? 1 : 0, a.idle < 0.55 ? 26 : 7, dt); if (a.w < 0.004) a.w = 0;
    a.fire = false; if (a.pending && a.t > 0.36) { a.pending = false; a.fire = true; }
    return { w: a.w, t: Math.min(a.t, 1) };
  }

  /** After the clips: swing the raised arm onto the real target, and let the head follow. */
  _steer(ctl) {
    const [a, b, c, d] = this._v, [q, pq, id] = this._q; id.identity();
    const turnBone = (bone, dq) => { bone.parent.getWorldQuaternion(pq); bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); bone.updateMatrixWorld(true); };
    d.copy(ctl.aimPoint);
    for (const s of ['L', 'R']) {
      const k = this.aim[s].w; if (k < 0.02) continue;
      this.at(`upperarm_${s}`, a); this.at(`middle1_${s}`, b).sub(a).normalize(); c.subVectors(d, a).normalize(); c.y += 0.18 * Math.max(0, 1 - Math.abs(this.aim[s].t - 0.45) * 6);
      q.setFromUnitVectors(b, c.normalize()); turnBone(this.bones[`upperarm_${s}`], id.clone().slerp(q, k));
    }
    const k = Math.max(this.aim.L.w, this.aim.R.w); if (k < 0.02) return;
    this.at('head', a); c.subVectors(d, a).normalize(); b.set(Math.sin(this.heading), 0, Math.cos(this.heading)); q.setFromUnitVectors(b, c);
    const an = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)); turnBone(this.bones.head, id.clone().slerp(q, k * 0.8 * Math.min(1, 0.9 / Math.max(an, 0.01))));
  }

  // ---------------------------------------------------------------- energy
  /** Ambient arcs, wind-up glow, and the launch of anything released this frame. */
  energy(bolts, fx, ctl) {
    const v = this._v, t = this.t, tick = Math.floor(t * 17), b = this.burst, charge = b && !b.fired ? Math.min(1, b.t / BURST[b.kind][2]) : 0;
    const flick = (k) => 0.55 + 0.45 * Math.sin(t * 31 + k * 9) * Math.sin(t * 13.7 + k * 4);
    const tips = ['thumb3', 'index3', 'middle3', 'ring3', 'pinky3'], P = 1 + charge;
    const tint = b ? KINDS[b.kind].color : null;
    for (const [sd, c0, c1] of [['L', FIRE, FIRE], ['R', BLUE, PURPLE]]) {
      const palm = this.at(`cast_socket_${sd}`, v[0]), c = tint ?? c0, c2 = tint ?? c1;
      for (let i = 0; i < 4; i++) {
        const s = tick + i * 31 + (sd === 'L' ? 0 : 500); if ((s * 7919) % 10 < 3 && !charge) continue;
        bolts.bolt(this.at(`${tips[(tick + i * 2) % 5]}_${sd}`, v[1]), i % 2 ? this.at(`${tips[(tick + i * 3 + 1) % 5]}_${sd}`, v[2]) : palm, { color: i % 2 ? c2 : c, width: 0.0032, jag: 0.30, depth: 4, seed: s, power: P * flick(i), forks: 1 });
      }
      const e = this.at(`forearm_${sd}`, v[3]), h = this.at(`hand_${sd}`, v[4]), out = v[5].set(Math.sin(tick * 2.1) * 0.13, Math.cos(tick * 1.3) * 0.12, Math.sin(tick * 3.7) * 0.13);
      if (tick % 7 < 5) bolts.bolt(h, e, { color: c2, width: 0.0042, jag: 0.24, depth: 5, seed: (tick >> 1) + (sd === 'L' ? 9 : 77), power: 0.85 * P * flick(6), forks: 2, sag: out });
      if (charge && b.kind !== 'both') fx.charge(b.kind, palm, charge, 0.13);
      const a = this.aim[sd], kind = sd === 'L' ? 'fire' : 'bolt';
      if (a.pending) fx.charge(kind, palm, 0.8, 0.09);
      if (a.fire) { this.fired = kind; fx.shoot(kind, palm, v[1].subVectors(ctl.aimPoint, palm).normalize(), ctl.targetRef); }
    }
    const fwd = v[4].set(Math.sin(this.heading), 0, Math.cos(this.heading)).clone();
    if (charge && b.kind === 'both') { this.at('cast_socket_L', v[0]).add(this.at('cast_socket_R', v[1])).multiplyScalar(0.5).addScaledVector(fwd, 0.05); fx.charge('both', v[0], charge, 0.17); for (const sd of 'LR') bolts.bolt(this.at(`hand_${sd}`, v[1]), v[0], { color: sd === 'L' ? FIRE : BLUE, width: 0.009, jag: 0.25, depth: 4, seed: tick * 1.3, power: 1 + charge, forks: 2 }); }
    if (this.burstFired) { const k = this.burstFired, r = KINDS[k].radius; fx.explode(k, this.at('chest', v[0]).addScaledVector(fwd, 0.45), r, true); }
    // purple charge spilling from the gem across the chest, blue-violet to one arm and ember to the other
    const gem = this.at('gem_socket', v[0]), chest = v[2].copy(gem); chest.y -= 0.17;
    for (let i = 0; i < 3; i++) if ((tick + i * 3) % 8 < 6) bolts.bolt(gem, chest, { color: PURPLE, width: 0.0045, jag: 0.38, depth: 4, seed: tick + i * 91, power: flick(i + 2) * 1.1, forks: 2 });
    const slow = Math.floor(t * 9);
    if (slow % 9 < 4 || charge) bolts.bolt(chest, this.at('forearm_R', v[3]), { color: tint ?? PURPLE, width: 0.0045, jag: 0.17, depth: 5, seed: slow, power: 0.9, forks: 2, sag: v[5].copy(fwd).multiplyScalar(0.16) });
    if ((slow + 4) % 9 < 4 || charge) bolts.bolt(chest, this.at('forearm_L', v[3]), { color: tint ?? FIRE, width: 0.0045, jag: 0.17, depth: 5, seed: slow + 40, power: 0.9, forks: 2, sag: v[5].copy(fwd).multiplyScalar(0.16) });
    // talons bite sparks out of the stone
    for (const sd of ['L', 'R']) {
      const f = this.at(`toes_${sd}`, v[1]); if (f.y > 0.12 || tick % 6 > 3) continue;
      for (let i = 0; i < 2; i++) { const a = tick * 2.4 + i * 2.6; bolts.bolt(f, v[2].set(f.x + Math.cos(a) * 0.26, 0.012, f.z + Math.sin(a) * 0.26), { color: PURPLE, width: 0.0032, jag: 0.26, depth: 4, seed: tick + i * 17 + (sd === 'L' ? 3 : 8), power: 0.8, forks: 1 }); }
    }
    // wing-beats and dashes shed sparks from the primaries
    if (this.dash || this.flapT < 0.25) for (const sd of 'LR') for (const f of ['p2', 'p7', 's4']) { const q = this.at(`${f}_${sd}`, v[1]); fx.sparks.add(q.x, q.y, q.z, (Math.random() - 0.5) * 2, -1 - Math.random() * 2, (Math.random() - 0.5) * 2, 0.5, 0.05, sd === 'L' ? KINDS.fire.hot : KINDS.bolt.hot, KINDS.both.cool); }
    for (const l of this.lights) { l.position.setFromMatrixPosition(l.userData.bone.matrixWorld); l.position.addScaledVector(fwd, 0.12); l.intensity = l.userData.i * (0.7 + 0.5 * flick(l.userData.i)); }
    if (this.eyes) this.eyes.emissiveIntensity = 1.0 + 0.15 * Math.sin(t * 2.2) + charge * 1.8;
    if (this.gem) this.gem.emissiveIntensity = this.gem.userData.base * (0.9 + 0.15 * Math.sin(t * 3) + charge * 1.2);
  }
}

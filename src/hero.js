import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FIRE, BLUE, PURPLE, KINDS } from './effects.js';
import { AILS, Afflicted } from './ailments.js';

// ground speeds the walk and run loops were authored for (metres per second)
export const WALK = 1.0, RUN = 4.6;
export const TUNE = {
  gravity: 12, jump: 5.4, ceiling: 24, airSpeed: 5.5,
  flyHold: 0.2, climb: 4.2, flySpeed: 6.5, doubleTap: 0.3,             // hold jump this long to take off; double-tap drops
  hoverBeat: 1.45, climbBeat: 0.95,                                     // seconds per wing-beat
  glideSink: -1.15, glideSpeed: 9.5, glideMin: 5,
  swoopFall: 30, swoopForward: 9, swoopTap: 0.22, swoopCharge: 0.75, swoopDrift: 0.35,      // B in the air: held past a tap he hovers and charges, to purple; share of his flying speed meanwhile
  tapTime: 0.22, chargeTime: 1.3,                                       // shorter is a tap; full charge takes this long after it
  backTime: 0.9, backSpeed: 1.5, backFly: 4,                            // stick pulled back: retreat this long, still facing forward, then turn round
  dashMemory: 0.9,                                                      // a dash this soon after changing direction is still a sidestep or backstep
  walkZone: 0.68,                                                       // share of the stick's travel that walks
  launchTap: 0.22, launchCharge: 0.75,                                  // B on the ground: hold this long past a tap for the purple blast
  launchUp: 11, launchHigh: 17,                                         // take-off speeds, about 5 m and 12 m up
  dashSpeed: 14, dashTime: 0.46, dashHop: 1.7, dashCooldown: 0.12,
  stamina: 100, dashCost: 25, staminaRegen: 22, staminaWait: 0.7,       // only dashes use it; it fills by this much a second, this long after the last one
  // seconds before each can be used again, from the moment it goes off. A charged shot waits longer, and the purple one holds up both triggers
  wait: { shot: 0.2, shotFull: 2, fused: 4.5, fire: 4.5, bolt: 5.5, both: 12, launch: 6, dive: 5 },
  shots: 6, shotWait: 1, shotRest: 3,                                   // each trigger has this many in a row. This long without using it brings them all back; its last one holds it up for the longer time
  early: 0.25,                                                          // a tap this long before it is ready still counts; a button kept down always does
  burstTap: 0.22, burstCharge: 1.0,                                     // a bumper held past a tap charges for this long
  launchSafe: 0.6,                                                      // from letting go of B until this share of the launch, nothing can hit him
  chord: 0.16,                                                          // both bumpers within this window = the big blast
  fuse: 0.85,                                                           // both triggers charged past this share become one purple shot
  boltReach: 11, boltAhead: 4.6,                                        // called lightning lands on a target this near, else this far ahead
  health: 100, regen: 5, regenWait: 6,                                  // heals this much a second once left alone
  mercy: 0.7, knock: 7,                                                 // safe time after a hit; how hard it shoves
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const GROUPS = {
  armL: /^(clavicle|upperarm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)_L$/, armR: /^(clavicle|upperarm|forearm|hand|thumb\d|index\d|middle\d|ring\d|pinky\d)_R$/,
  core: /^(spine|chest|neck|head|ear_.)$/, legs: /./,
};
// eighths of a turn from straight ahead, going round toward his left
const DASH = ['DashForward', 'DashForwardLeft', 'DashLeft', 'DashBackLeft', 'DashBack', 'DashBackRight', 'DashRight', 'DashForwardRight'];
const BODY = ['Idle', 'Walk', 'Run', 'Air', 'Glide', 'Land', ...DASH, 'Dive', 'Smash', 'Sweep', 'Smite', 'BurstBoth', 'Launch'];
const LAUNCH = [0.30, 0.38];      // where the Launch clip holds while charging, and where the blast goes off
// clip, playback rate, the moment (0..1) the energy is let go, and where the wind-up waits while the button is held
const BURST = { fire: ['Sweep', 1.15, 0.40, 0.22], bolt: ['Smite', 1.25, 0.55, 0.40], both: ['BurstBoth', 1.25, 0.60, 0.45] };

/** A soft two-tone edge light, cool on one side and warm on the other, for a painted look. */
function painterly(m) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `{
      float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6);
      outgoingLight += rim * (diffuseColor.rgb + .03) * mix(vec3(.45, .95, 1.7), vec3(1.7, .80, .50), smoothstep(-.7, .7, normal.x)) * 1.1;
    }
    #include <opaque_fragment>`);
  };
}

export class Hero {
  static async load(url, onProgress) {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, onProgress);
    return new Hero(gltf);
  }

  constructor(gltf) {
    this.root = gltf.scene; this.clips = gltf.animations; this.bones = {};
    this.root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
      if (m.normalMap) { m.normalScale.setScalar(0.7); painterly(m); }
      if (m.name === 'Feathers') { m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.envMapIntensity = 0.7; m.color.setRGB(0.84, 1.0, 1.04); }
      if (m.name === 'Gear') o.castShadow = false;      // half his triangles, and all of it lies within the shadow of the rest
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
    const p = this.root.position; p.set(0, 0, 0); this.floor = 0;      // height of whatever is under him
    Object.assign(this, { heading: 0, turn: 0, speed: 0, phase: 0, t: 0, vy: 0, grounded: true, airTime: 0, still: 9, blinkIn: 2, jumpHeld: 0, dashCool: 0, landT: 9, flapT: 9, squash: 0 });
    this.w = { move: 0, run: 0, air: 0, glide: 0, fold: 0, flap: 0, dash: 0 };
    this.ails = new Afflicted(); this.sting = 0; this.cleansed = null;
    this.hp = TUNE.health; this.hurtT = 9; this.struck = false; this.down = null; this.downW = 0; this.knock = new THREE.Vector3();
    this.dash = null; this.burst = null; this.launch = null; this.launched = null; this.swoop = null; this.smashed = false; this.aim = { L: { t: 9, w: 0, draw: 0, idle: 9 }, R: { t: 9, w: 0, draw: 0, idle: 9 } }; this._fresh(); this.gliding = false; this.flying = false; this.backing = false; this.backT = 0; this.backOff = 0; this.base = 0; this.baseT = 0; this.camYaw = null; this.focusYaw = null; this.lastTap = -9; this.beat = 0; this.pitch = 0;
    this.lights = [['cast_socket_L', 0xff8a3a, 0.55], ['cast_socket_R', 0x5a7dff, 0.55], ['gem_socket', 0xff4a4a, 0.35]].map(([b, c, i]) => {
      const l = new THREE.PointLight(c, i, 3, 1.7); l.userData = { bone: this.bones[b], i }; return l;
    });
    this._v = Array.from({ length: 6 }, () => new THREE.Vector3()); this._q = Array.from({ length: 3 }, () => new THREE.Quaternion());
  }

  _action(name, clip) { const a = this.mixer.clipAction(clip); a.play(); a.paused = true; a.setEffectiveWeight(0); this.act[name] = a; }
  at(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }
  get position() { return this.root.position; }

  /** Takes a hit unless he is dashing, smashing, launching or was just hit. A hit never breaks a launch or both bumpers, only a single bumper or a swoop that is still charging. Returns whether it landed. */
  hurt(damage, from) {
    if (this.down || this.dash || this.swoop?.let || this.hurtT < TUNE.mercy || (this.launch?.let && this.launch.t < TUNE.launchSafe)) return false;
    const p = this.position, d = this.knock.set(p.x - from.x, 0, p.z - from.z); if (d.lengthSq() < 1e-4) d.set(-Math.sin(this.heading), 0, -Math.cos(this.heading));
    d.normalize().multiplyScalar(TUNE.knock * Math.min(1.3, damage / 15)); this.hp = Math.max(0, this.hp - damage); this.hurtT = 0; this.struck = true;
    if (this.burst && !this.burst.fired && this.burst.kind !== 'both') this.burst = null; this._unswoop();
    if (this.hp <= 0) this._collapse();
    return true;
  }

  /** Knocked off the wing: he drops to the floor and cannot spread his wings again before he is down. A dash still works, and a launch carries him through it. Returns whether he was in the air. */
  plummet() {
    if (this.grounded || this.down || this.launch?.let) return false;
    this._unswoop(); this.launch = this.dash = null; this.flying = this.gliding = false; this.noFly = this.felled = true; this.vy = Math.min(this.vy, -5); return true;
  }

  /** Calls off a swoop that is still charging, and hovers on. */
  _unswoop() { if (this.swoop && !this.swoop.let) { this.swoop = null; return true; } return false; }

  _collapse() { this.down = { t: 0 }; this.launch = null; this.ails.clear(); this._unswoop(); this.flying = this.gliding = false; this.noFly = true; this.burst = null; for (const a of Object.values(this.aim)) a.held = a.pending = false; }

  /** Burning, poison or bleeding from an enemy. A boss's stays until both bumpers clear it. */
  afflict(kind, stays) { if (!this.down) this.ails.add(kind, stays); }

  /** Damage over time: it does not shove him or break a charge, and he does not heal meanwhile. */
  _suffer(dt) {
    this.sting = Math.max(0, this.sting - dt * 1.2); if (this.down || !this.ails.any) return;
    const d = this.ails.update(dt); if (d) { this.hp = Math.max(0, this.hp - d); this.sting = 0.35; if (this.hp <= 0) this._collapse(); }
  }

  /** Everything ready, full stamina. */
  _fresh() {
    this.wait = { L: 0, R: 0, fire: 0, bolt: 0, both: 0, launch: 0, dive: 0 }; this.waitOf = { ...this.wait };      // seconds left, and out of how many
    this.early = {}; this.pressed = {}; this.denied = null; this.stamina = TUNE.stamina; this.rested = 9; this.shots = { L: TUNE.shots, R: TUNE.shots }; this.eased = { L: 9, R: 9 };      // shots left for each trigger, and seconds since its last one
  }

  _spend(k, secs) { this.wait[k] = this.waitOf[k] = secs; }

  /** One shot fewer for this trigger. The last of them holds it up. */
  _shot(k) { this.shots[k] = Math.max(0, this.shots[k] - 1); this.eased[k] = 0; if (!this.shots[k] && this.wait[k] < TUNE.shotRest) this._spend(k, TUNE.shotRest); }

  /** Whether this one is ready. If not, the press is remembered for a moment, or for as long as the button is down. */
  _ready(k) { if (this.wait[k] <= 0 && (this.shots[k] ?? 1) > 0) return true; this.denied = k; if (k !== 'launch' && k !== 'dive') this.early[k] = this.t; return false; }

  /** Counts the waits down, and starts what was pressed too early. */
  _recover(dt, ctl) {
    for (const k in this.wait) this.wait[k] = Math.max(0, this.wait[k] - dt);
    this.rested += dt; if (this.rested > TUNE.staminaWait) this.stamina = Math.min(TUNE.stamina, this.stamina + TUNE.staminaRegen * dt);
    for (const k of 'LR') { this.eased[k] += dt; if (this.eased[k] >= (this.shots[k] > 0 ? TUNE.shotWait : TUNE.shotRest)) this.shots[k] = TUNE.shots; }
    for (const k in this.early) {
      const shot = k === 'L' || k === 'R';
      if (!(shot ? ctl.shotHeld : ctl.burstHeld)[k] && this.t - this.early[k] > TUNE.early) delete this.early[k];
      else if (this.wait[k] <= 0 && (!shot || this.shots[k] > 0) && (shot ? this.shoot(k) : this.startBurst(k))) delete this.early[k];
    }
  }

  /** Drops whatever he is in the middle of: attacks, dashes, dives and charges. */
  halt() { this.felled = false; this.launch = this.launched = this.dash = this.swoop = this.burst = null; this.fused = false; this.dashCool = 0; this.flying = this.gliding = this.backing = false; for (const a of Object.values(this.aim)) { a.held = a.pending = a.fire = false; a.draw = a.w = 0; a.idle = 9; } }

  /** Stands up, healed, at [x, z]. */
  revive([x, z]) {
    this.position.set(x, 0, z); this.floor = 0; this._fresh(); this.down = null; this.ails.clear(); this.hp = TUNE.health; this.hurtT = 9; this.knock.set(0, 0, 0); this.vy = this.speed = this.heading = this.base = this.baseT = this.backT = 0; this.camYaw = null; this.grounded = true;
  }

  // ---------------------------------------------------------------- commands
  jump() {
    if (this.felled && !this.grounded) return 'drop';
    if (this._unswoop()) return 'fly'; if (this.swoop || (this.launch?.let && !this.launch.fired)) return 'jump'; if (!this.launch?.fired) this.launch = null;
    const dbl = this.t - this.lastTap < TUNE.doubleTap; this.lastTap = this.t; this.jumpHeld = 0; this.noFly = false;
    if (this.grounded) { this.vy = TUNE.jump; this.grounded = false; this.airTime = 0; this.flapT = 0.12; return 'jump'; }
    if (dbl && (this.flying || this.gliding)) { this.flying = this.gliding = false; this.noFly = true; this.vy = Math.min(this.vy, -2.5); return 'drop'; }
    this.flying = true; this.gliding = false; return 'fly';
  }

  /** Crouch for the ground launch, which goes off when the button is let go. */
  startLaunch() {
    if (!this.grounded || this.swoop || this.launch || this.dash || this.down || (this.burst && !this.burst.fired && !this.burst.held)) return false;
    if (!this._ready('launch')) return false; this.early = {};
    if (!this.burst?.fired) this.burst = null;      // a charging bumper gives way to the escape
    this.launch = { t: 0, real: 0, hold: 0, power: 0, let: false, fired: false }; for (const a of Object.values(this.aim)) a.held = a.pending = false; return true;
  }

  /** Glide on or off in the air; off returns to hovering. */
  toggleGlide() {
    if (this.swoop || this.grounded || this.felled) return;
    this.launch = null; this.gliding = !this.gliding; this.flying = !this.gliding;
  }

  /** dir: world-space stick vector; with the stick at rest he dashes the way he faces. Eight directions, measured from the way he faced before the stick moved. */
  startDash(dir) {
    if (this.dashCool > 0 || this.swoop?.let || (this.launch?.let && !this.launch.fired)) return false;
    if (this.stamina < TUNE.dashCost) { this.denied = 'dash'; return false; }
    this._unswoop();     this.stamina -= TUNE.dashCost; this.rested = 0; this.launch = null;
    const from = this.gliding ? this.heading : this.focusYaw ?? this.base, ang = dir.length() > 0.1 ? Math.atan2(dir.x, dir.z) : this.heading, n = dir.length() > 0.1 ? Math.round(wrap(ang - from) / (Math.PI / 4)) : 0, face = wrap(ang - n * Math.PI / 4);
    this.dash = { clip: DASH[(n + 8) % 8], face, t: 0, x: Math.sin(ang), z: Math.cos(ang) }; this.dashCool = TUNE.dashTime + TUNE.dashCooldown; this.backT = this.baseT = 0; this.base = face;
    if (!this.flying && !this.gliding) this.vy = this.grounded ? TUNE.dashHop : Math.max(this.vy, 1.2);
    this.grounded = false; return true;
  }

  /** Dive from the air into a ground smash. A tap goes at once; held, he hovers and charges until the button is let go. */
  startSwoop() {
    if (this.grounded || this.swoop || this.felled || !this._ready('dive')) return false;
    this.early = {}; this.swoop = { t: 0, real: 0, power: 0, let: false, hit: false }; for (const a of Object.values(this.aim)) a.held = a.pending = false;
    this.flying = true; this.gliding = false; this.dash = null; this.burst = null; this.launch = null; this.vy = Math.max(this.vy, 1.5); return true;
  }

  /** Winds up a bumper attack. It goes off at once after a tap; held, it waits and charges. A second bumper turns a charging one into the big blast. */
  startBurst(kind) {
    if (this.swoop || (this.launch && !this.launch.fired)) return false;
    const b = this.burst, join = b && !b.fired && b.kind !== 'both' && b.kind !== kind && (b.held || b.real < TUNE.chord);
    if (this.down || !this._ready(join ? 'both' : kind)) return false;
    if (join) { this.burst = { kind: 'both', t: 0.04, real: b.real, power: b.power, held: true }; return true; }
    if (b && b.t < 0.72) return false;
    this.burst = { kind, t: 0, real: 0, power: 0, held: true }; return true;
  }

  /** One bumper pressed. With the other one down it means both; if that is still to come, a bumper pressed well after the other goes off by itself. */
  bumper(kind, other) {
    const late = this.t - (this.pressed[kind === 'fire' ? 'bolt' : 'fire'] ?? -9) > TUNE.early; this.pressed[kind] = this.t;
    if (!other || (late && this.wait.both > 0 && !(this.burst && !this.burst.fired))) return this.startBurst(kind);
    delete this.early.fire; delete this.early.bolt; return this.startBurst('both');
  }

  shoot(side) {
    if (this.swoop || (this.launch && !this.launch.fired)) return false;
    const a = this.aim[side]; if (a.held || a.pending || !this._ready(side)) return false;
    a.t = a.w > 0.7 ? 0.24 : 0.08; a.held = true; a.hold = 0; a.pending = false; a.idle = 0; return true;
  }

  // ---------------------------------------------------------------- simulation
  /** dir: world-space stick vector 0..1. ctl: { jumpHeld, target, camYaw } */
  update(dt, dir, solids, ctl) {
    const sw = this.swoop; this.smashed = false;
    if (sw && !sw.let) {
      const was = sw.power; sw.real += dt; sw.power = clamp((sw.real - TUNE.swoopTap) / TUNE.swoopCharge, 0, 1); sw.primed = sw.power === 1 && was < 1;
      if (!ctl.launchHeld) { sw.let = true; sw.primed = false; sw.t = Math.min(sw.real, 0.16); this.flying = false; this.noFly = true; this._spend('dive', TUNE.wait.dive); }
    } else if (sw) { sw.t += dt; if (sw.hit && sw.t > this.dur.Smash) this.swoop = null; }
    const la = this.launch; this.launched = null;
    if (la) {
      la.real += dt;
      if (!la.let) {
        la.hold += dt; la.t = Math.min(LAUNCH[0], la.t + dt * 1.7); const was = la.power; la.power = clamp((la.hold - TUNE.launchTap) / TUNE.launchCharge, 0, 1); la.primed = la.power === 1 && was < 1;
        if (!ctl.launchHeld && la.t >= LAUNCH[0]) la.let = true;
      } else {
        la.t += dt / this.dur.Launch;
        if (!la.fired && la.t >= LAUNCH[1]) { la.fired = true; this._spend('launch', TUNE.wait.launch); this.launched = la.power === 1 ? 'both' : 'small'; this.vy = la.power === 1 ? TUNE.launchHigh : TUNE.launchUp; this.grounded = false; this.airTime = 0; this.jumpHeld = 0; this.noFly = false; }
        if (la.t >= 1) this.launch = null;
      }
    }
    const mag = sw?.let || (la && !la.fired) ? 0 : Math.min(1, dir.length()), p = this.position, w = this.w;
    this.hurtT += dt; if (!ctl.paused) this._suffer(dt); if (this.down) this.down.t += dt; else if (this.hurtT > TUNE.regenWait && !this.ails.any) this.hp = Math.min(TUNE.health, this.hp + TUNE.regen * dt);
    p.x += this.knock.x * dt; p.z += this.knock.z * dt; this.knock.multiplyScalar(Math.exp(-6 * dt));
    this.t += dt; this._recover(dt, ctl); this.dashCool -= dt; this.landT += dt; this.flapT += dt;
    // steering
    const charging = this.burst && !this.burst.fired, aiming = (charging && this.burst.power > 0) || (this.aim.L.w > 0.1 && this.aim.L.idle < 0.5) || (this.aim.R.w > 0.1 && this.aim.R.idle < 0.5);
    // stick behind him: he backs up first and only turns if it stays there (while aiming he never turns away)
    const ang = Math.atan2(dir.x, dir.z), rear = mag > 0.03 && !this.gliding && Math.abs(wrap(ang - this.heading)) > (this.backing ? 1.7 : 1.95);
    if (!rear && !this.dash) this.backT = 0;
    this.backing = rear && (aiming || (this.backT < TUNE.backTime && !this.turning)); if (this.backing && !this.dash) this.backT += dt;
    this.turning = rear && !this.backing;
    this.backOff = damp(this.backOff, this.backing ? clamp(wrap(ang + Math.PI - this.heading), -1.4, 1.4) : 0, 10, dt);
    // the facing a dash is measured from: it outlasts a flick of the stick, turns with the camera, and follows once he has settled into a new direction
    const dCam = this.camYaw === null ? 0 : wrap(ctl.camYaw - this.camYaw); this.camYaw = ctl.camYaw;
    if (mag <= 0.03 || aiming) { this.base = this.heading; this.baseT = 0; }
    else {
      this.base = wrap(this.base + dCam); const off = wrap(ang - this.base); this.baseT = Math.abs(off) > 0.35 && !this.dash ? this.baseT + dt : 0;
      if (this.baseT > TUNE.dashMemory) { this.base = ang; this.baseT = 0; } else if (!this.dash) this.base = wrap(this.base + clamp(off, -0.8 * dt, 0.8 * dt));
    }
    this.focusYaw = ctl.focus ? Math.atan2(ctl.focus.x - p.x, ctl.focus.z - p.z) : null;      // with the camera on a target he squares up to it at rest, and dashes around it
    let face = null, rate = this.gliding ? 3.2 : 10;
    if (this.dash) { face = this.dash.face; rate = 16; } else if (mag > 0.03) face = this.backing ? this.heading : ang; else if (charging) face = ctl.camYaw; else if (this.focusYaw !== null && !this.gliding && !sw?.let && !this.down) face = this.focusYaw;
    if (charging && this.burst.kind !== 'both' && ctl.target && !this.dash) { face = Math.atan2(ctl.target.x - p.x, ctl.target.z - p.z); rate = 14; }      // squares up to what he is about to hit
    if (aiming && !this.dash) { const q = ctl.target ? Math.atan2(ctl.target.x - p.x, ctl.target.z - p.z) : ctl.camYaw; if (face === null || Math.abs(wrap(q - face)) > 0.9) { face = q; rate = 12; } }
    const err = face === null ? 0 : wrap(face - this.heading);
    this.heading = wrap(this.heading + err * (1 - Math.exp(-rate * dt))); this.turn = damp(this.turn, clamp(err, -1, 1), 7, dt);

    // jump, flap, glide
    this.jumpHeld = ctl.jumpHeld ? this.jumpHeld + dt : 0;
    if (!this.grounded && !this.flying && !this.noFly && this.jumpHeld > TUNE.flyHold && this.vy < TUNE.climb) { this.flying = true; this.gliding = false; }
    const climbing = this.flying && this.jumpHeld > 0.06;
    if (!this.grounded) {
      this.airTime += dt;
      if (sw && !sw.let) this.vy = damp(this.vy, p.y - this.floor < 1.6 ? 2.5 : 0, 5, dt);
      else if (this.swoop) this.vy = damp(this.vy, sw.t < 0.16 ? 1.2 : -TUNE.swoopFall, sw.t < 0.16 ? 6 : 7, dt);
      else if (this.gliding) this.vy = damp(this.vy, TUNE.glideSink, 3.2, dt);
      else if (this.flying && this.vy > TUNE.climb + 0.5) this.vy -= TUNE.gravity * dt;                          // still riding the launch
      else if (this.flying) this.vy = damp(this.vy, climbing ? TUNE.climb : 0, climbing ? 3.5 : 5, dt);
      else this.vy -= TUNE.gravity * (this.dash ? 0.35 : charging ? 0.45 : this.vy < 0 ? 0.92 : 1) * dt;
      if (p.y > TUNE.ceiling) this.vy = Math.min(this.vy, 0);
      this.vy = Math.max(this.vy, this.swoop ? -TUNE.swoopFall : -13); const from = p.y; p.y += this.vy * dt; const floor = solids.ground(p.x, p.z, from);
      if (p.y <= floor && this.vy <= 0) { p.y = floor; if (this.swoop) { this.swoop.hit = true; this.smashed = sw.power === 1 ? 'both' : 'small'; this.swoop.t = 0; this.speed = 0; } else if (this.vy < -3) { this.landT = 0; this.landed = Math.min(1, -this.vy / 9); } this.vy = 0; this.grounded = true; this.gliding = this.flying = this.felled = false; }
    }
    else {                                                              // up and down steps, along with a turning wheel, and off the edge
      this.heading = wrap(this.heading + solids.carry(p, dt)); const floor = solids.ground(p.x, p.z, p.y); if (floor < p.y - 0.45) { this.grounded = false; this.vy = 0; this.airTime = 0; this.jumpHeld = 0; } else p.y = damp(p.y, floor, 18, dt); if (Math.abs(p.y - floor) < 0.004) p.y = floor;
    }
    // half stick walks, the rest of the travel opens up into a run
    const z = TUNE.walkZone; let want = mag < z ? (mag / z) * WALK : WALK + (mag - z) / (1 - z) * (RUN - WALK);
    if (charging) want *= 0.35; if (!this.grounded) want = mag * (this.flying ? TUNE.flySpeed : TUNE.airSpeed);
    if (this.gliding) want = Math.max(TUNE.glideMin, mag * TUNE.glideSpeed);
    if (this.backing) want = -mag * (this.grounded ? TUNE.backSpeed * (charging ? 0.5 : 1) : TUNE.backFly);
    if (sw && !sw.let) want *= TUNE.swoopDrift; else if (this.swoop) want = this.swoop.hit ? 0 : TUNE.swoopForward;
    this.speed = damp(this.speed, want, this.grounded ? (want > this.speed ? 7 : 10) : 2.6, dt); if (Math.abs(this.speed) < 0.02) this.speed = 0;
    const go = aiming && mag > 0.03 && !this.gliding && !this.backing ? ang : this.heading + this.backOff;
    if (this.dash) { p.x += this.dash.x * Math.abs(this.speed) * dt; p.z += this.dash.z * Math.abs(this.speed) * dt; }      // running speed carries into the dash, not across it
    else { p.x += Math.sin(go) * this.speed * dt; p.z += Math.cos(go) * this.speed * dt; }
    if (this.dash) {
      const d = this.dash, k = d.t / TUNE.dashTime, s = TUNE.dashSpeed * Math.pow(1 - k, 1.6); p.x += d.x * s * dt; p.z += d.z * s * dt; d.t += dt; if (d.t >= TUNE.dashTime) this.dash = null;
    }
    if (solids.resolve(p) && !this.grounded) this.vy = Math.min(this.vy, 0);      // walls, piers, and the vault overhead
    this.floor = solids.ground(p.x, p.z, p.y);
    const bank = this.turn * (this.gliding ? 0.75 : 0.10 * Math.min(1, Math.abs(this.speed) / RUN)); this.bank = damp(this.bank ?? 0, bank, 5, dt);
    this.pitch = damp(this.pitch, this.flying ? 0.42 * this.speed / TUNE.flySpeed : 0, 4, dt); this.beat = (this.beat + dt / (climbing ? TUNE.climbBeat : TUNE.hoverBeat)) % 1;
    this.root.rotation.set(this.pitch, this.heading, -this.bank, 'YXZ');
    this.still = Math.abs(this.speed) > 0.2 || !this.grounded ? 0 : this.still + dt;

    this._pose(dt, ctl);
  }

  _pose(dt, ctl) {
    const w = this.w, D = this.dur, A = this.act, hit = {};
    const put = (n, weight, time) => { const a = A[n]; hit[n] = 1; a.enabled = true; a.setEffectiveWeight(weight); a.time = Math.min(time, a.getClip().duration - 1e-4); };
    const loop = (n) => this.t % D[n];
    w.move = damp(w.move, Math.min(1, Math.abs(this.speed) / (WALK * 0.8)), 14, dt); w.run = smoothstep(this.speed, WALK * 1.15, RUN * 0.8);
    w.air = damp(w.air, this.grounded ? 0 : 1, this.grounded ? 16 : 12, dt); w.glide = damp(w.glide, this.gliding ? 1 : 0, 6, dt);
    this.phase = (this.phase + this.speed / lerp(WALK * D.Walk, RUN * D.Run, w.run) * dt + 1) % 1;
    if (this.dash) this._d = { clip: this.dash.clip, k: 0 };
    if (this._d) { this._d.t = (this._d.k === 0 && this.dash ? this.dash.t : (this._d.t ?? 0) + dt); if (!this.dash) this._d.k = 1; if (this._d.t > D.DashLeft) this._d = null; }
    const dashW = this._d ? Math.min(1, this._d.t / 0.05, (D.DashLeft - this._d.t) / 0.10) : 0, dn = this._d?.clip ?? 'DashLeft', dt2 = this._d?.t ?? 0;
    const landW = this.landT < D.Land ? (1 - this.landT / D.Land) * (this.landed ?? 0) * (1 - w.move * 0.7) : 0;
    let burstW = 0, bn = 'Sweep', bt = 0; this.burstFired = null;
    if (this.burst) {
      const b = this.burst, [clip, rate, rel, wait] = BURST[b.kind], was = b.power; b.t += dt * rate / D[clip]; b.real += dt; b.held &&= !b.fired && ctl.burstHeld[b.kind];
      if (b.held) { b.t = Math.min(b.t, wait); b.power = clamp((b.real - TUNE.burstTap) / TUNE.burstCharge, 0, 1); }
      b.primed = b.power === 1 && was < 1; bn = clip; bt = (b.t + (b.held && b.t === wait ? 0.006 * b.power * Math.sin(this.t * 60) : 0)) * D[clip];
      if (!b.fired && b.t >= rel) { b.fired = true; this.burstFired = b.kind; this._spend(b.kind, TUNE.wait[b.kind]); }
      burstW = Math.max(0, Math.min(1, b.t / 0.09, (1 - b.t) / 0.16)); if (b.t >= 1) { this.burst = null; burstW = 0; }
    }
    // swoop: dive blends into the landing just before the fist arrives
    const sw = this.swoop, near = sw?.let && !sw.hit ? clamp(1 - (this.position.y - this.floor - 0.25) / 1.3, 0, 1) : 0;
    w.dive = sw?.let && !sw.hit ? damp(w.dive ?? 0, 1, 14, dt) : 0; const smashW = sw?.hit ? Math.min(1, (D.Smash - sw.t) / 0.15) : near, smashT = sw?.hit ? sw.t : 0;
    w.raise = damp(w.raise ?? 0, sw && !sw.let ? 1 : 0, 12, dt);      // charging a swoop: the fist goes up
    const airT = (this.flying ? 0.55 + 0.18 * Math.sin(this.beat * 6.283 + 0.6) : clamp(0.5 - this.vy / 9, 0, 1)) * D.Air;
    this._fuse();
    // hits rock him back; at zero health he drops to one knee
    this.downW = damp(this.downW, this.down && this.grounded ? 1 : 0, 7, dt); const hurtW = this._d || this.down ? 0 : clamp(1 - this.hurtT / 0.4, 0, 1) * 0.85;
    const la = this.launch, launchW = la ? Math.min(1, la.real / 0.09, (1 - la.t) / 0.22) : 0, launchT = la ? (la.t + (la.let || la.t < LAUNCH[0] ? 0 : 0.008 * la.power * (Math.sin(this.t * 60) - 1))) * D.Launch : 0;
    for (const g of Object.keys(GROUPS)) {
      const arm = g === 'armL' ? 'L' : g === 'armR' ? 'R' : null; let rem = 1;
      const layer = (n, k, time) => { k = clamp(k, 0, 1); put(`${n}:${g}`, rem * k, time); rem *= 1 - k; };
      if (arm) { const a = this._aim(arm, dt, ctl), n = a.draw > 0 ? `Draw${arm}` : `Aim${arm}`; put(n, a.w, (a.draw > 0 ? a.draw : Math.min(a.t, 1)) * D[n]); rem -= a.w; }
      // legs keep running or hanging while the upper body lets fly
      layer(bn, g === 'legs' ? burstW * (1 - w.move) * (1 - w.air) : burstW, bt); layer('Launch', launchW, launchT); if (w.raise > 0.01 && !burstW) layer('Smite', g === 'legs' ? 0 : w.raise, (BURST.bolt[3] + 0.006 * (sw?.power ?? 0) * Math.sin(this.t * 60)) * D.Smite);
      layer('Smash', Math.max(smashW, this.downW), smashW > 0 ? smashT : D.Smash * 0.38); layer('Dive', w.dive, loop('Dive')); if (hurtW > 0) layer('DashBack', g === 'legs' ? hurtW * 0.3 : hurtW, 0.2); else layer(dn, dashW, dt2); layer('Glide', w.glide, loop('Glide')); layer('Air', w.air, airT); layer('Land', landW, Math.min(this.landT, D.Land));
      const run = arm ? smoothstep(this.speed, RUN * 0.6, RUN * 0.95) : w.run;      // arms stay hanging until he is really running
      layer('Run', w.move * run, this.phase * D.Run); layer('Walk', w.move * (run < 1 ? 1 : 0), this.phase * D.Walk); layer('Idle', 1, loop('Idle'));
    }
    // wings: dash beat, flap, glide, else spread or folded. They tuck in on the move to keep the view clear.
    const flapping = this.flapT < D.WingsFlap;
    w.flap = damp(w.flap, flapping ? 1 : 0, flapping ? 22 : 9, dt);
    const open = !this.grounded || burstW > 0.1 || la || (this.focusYaw === null && this.still > 0.9); w.fold = damp(w.fold, open ? 0 : 1, open ? 9 : 5, dt);
    let rem = 1; const wing = (n, k, time) => { put(n, rem * k, time); rem *= 1 - k; };
    wing('WingsLaunch', launchW, launchT); wing('WingsFlare', smashW, smashT); wing('WingsDive', w.dive, loop('WingsDive')); wing(`Wings${dn}`, dashW, dt2); w.fly = damp(w.fly ?? 0, this.flying ? 1 : 0, 7, dt); wing('WingsFlap', Math.max(w.flap, w.fly), w.fly > 0.05 ? this.beat * D.WingsFlap : Math.min(this.flapT, D.WingsFlap)); wing('WingsGlide', w.glide, loop('WingsGlide')); wing('WingsFolded', w.fold, loop('WingsFolded')); wing('WingsSpread', 1, loop('WingsSpread'));
    this.blinkIn -= dt; if (this.blinkIn < -D.Blink) this.blinkIn = 1.5 + Math.random() * 4;
    put('Blink', 1, Math.max(0, -this.blinkIn));
    for (const n in A) if (!hit[n]) A[n].setEffectiveWeight(0);
    this.mixer.update(0); this.root.updateMatrixWorld(true);
    this._steer(ctl);
  }

  /** Both arms drawn back and charged: the next release throws one purple shot from between the hands. */
  _fuse() {
    const { L, R } = this.aim, was = this.fused; this.primed = false;
    if (L.held && R.held) { this.fused = Math.min(L.draw, R.draw) >= TUNE.fuse; this.primed = this.fused && !was; }
    else if (this.fused && (L.held || R.held)) { for (const a of [L, R]) { a.power = 1; if (a.held) { a.held = false; a.pending = true; } } }
    else if (!L.pending && !R.pending) this.fused = false;
  }

  /** Tap: the arm snaps straight and fires. Hold: it draws back and charges, then shoots forward on release. */
  _aim(side, dt, ctl) {
    const a = this.aim[side]; a.fire = false;
    if (a.held) {
      a.idle = 0; a.hold += dt; a.t = Math.min(a.t + dt * 1.9, 0.28); a.draw = clamp((a.hold - TUNE.tapTime) / TUNE.chargeTime, 0, 1);
      if (!ctl.shotHeld[side]) { a.held = false; a.pending = true; a.power = a.draw; }
    } else if (a.pending) {
      a.idle = 0; a.draw = Math.max(0, a.draw - dt * 10); a.t = Math.min(a.t + dt * 1.9, 0.30);
      if (a.draw === 0 && a.t > 0.21) { a.pending = false; a.fire = true; a.t = 0.34; this._spend(side, this.fused ? TUNE.wait.fused : lerp(TUNE.wait.shot, TUNE.wait.shotFull, a.power)); this._shot(side); }
    } else { a.t += dt * 1.6; a.idle += dt; a.draw = 0; }
    a.w = damp(a.w, a.idle < 0.5 ? 1 : 0, a.idle < 0.5 ? 26 : 7, dt); if (a.w < 0.004) a.w = 0;
    return a;
  }

  /** After the clips: swing the raised arm onto the real target, and let the head follow. */
  _steer(ctl) {
    const [a, b, c, d] = this._v, [q, pq, id] = this._q; id.identity();
    const turnBone = (bone, dq) => { bone.parent.getWorldQuaternion(pq); bone.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); bone.updateMatrixWorld(true); };
    d.copy(ctl.aimPoint);
    for (const s of ['L', 'R']) {
      const k = this.aim[s].w * (1 - this.aim[s].draw); if (k < 0.02) continue;
      this.at(`upperarm_${s}`, a); this.at(`middle1_${s}`, b).sub(a).normalize(); c.subVectors(d, a).normalize(); c.y += 0.18 * Math.max(0, 1 - Math.abs(this.aim[s].t - 0.45) * 9) * 0.6;
      q.setFromUnitVectors(b, c.normalize()); turnBone(this.bones[`upperarm_${s}`], id.clone().slerp(q, k));
    }
    const k = Math.max(this.aim.L.w, this.aim.R.w); if (k < 0.02) return;
    this.at('head', a); c.subVectors(d, a).normalize(); b.set(Math.sin(this.heading), 0, Math.cos(this.heading)); q.setFromUnitVectors(b, c);
    const an = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)); turnBone(this.bones.head, id.clone().slerp(q, k * 0.8 * Math.min(1, 0.9 / Math.max(an, 0.01))));
  }

  /** What the circle on the target should look like: the attack being wound up or let go this moment, and how charged it is. Combined ones are half and half until they turn purple. */
  _mark() {
    const { L, R } = this.aim, b = this.burst, la = this.launch, sw = this.swoop, l = L.held || L.pending || L.fire, r = R.held || R.pending || R.fire, mix = (p) => [p === 1 ? 'both' : 'twin', p];
    if (sw && !sw.hit) return mix(sw.power); if (la && !la.fired) return mix(la.power);
    if (b && (!b.fired || this.burstFired)) return b.kind === 'both' ? mix(b.power) : [b.kind, b.power];
    if (this.fused) return ['both', 1]; if (l && r) return ['twin', Math.min(L.draw, R.draw)];
    return l ? ['fire', L.draw] : r ? ['bolt', R.draw] : null;
  }

  /** Whether an attack is being wound up. */
  get winding() { const { L, R } = this.aim; return !!(L.held || L.pending || R.held || R.pending || (this.burst && !this.burst.fired) || (this.launch && !this.launch.fired) || (this.swoop && !this.swoop.let)); }

  launchKind(side) { return (this.launch ?? this.swoop)?.power === 1 ? 'both' : side === 'L' ? 'fire' : 'bolt'; }

  // ---------------------------------------------------------------- energy
  /** Ambient arcs, wind-up glow, and the launch of anything released this frame. */
  energy(bolts, fx, ctl, dt) {
    const v = this._v, t = this.t, tick = Math.floor(t * 17), b = this.burst, sw = this.swoop, charge = b && !b.fired ? Math.min(1, b.t / BURST[b.kind][2]) : 0, power = b?.power ?? 0;
    const flick = (k) => 0.55 + 0.45 * Math.sin(t * 31 + k * 9) * Math.sin(t * 13.7 + k * 4);
    // both bumpers: fire on his left and lightning on his right, until the charge is full and it all turns purple
    const pure = b?.kind === 'both' && power === 1, twin = b?.kind === 'both' && !pure, left = twin ? new THREE.Vector3(Math.cos(this.heading), 0, -Math.sin(this.heading)) : undefined;
    if (charge && power > 0) fx.gather(b.kind, this.position, power, left);
    const tips = ['thumb3', 'index3', 'middle3', 'ring3', 'pinky3'], P = 1 + charge;
    const tint = pure ? PURPLE : null;
    for (const [sd, c0, c1] of [['L', FIRE, FIRE], ['R', BLUE, PURPLE]]) {
      const palm = this.at(`cast_socket_${sd}`, v[0]), c = tint ?? c0, c2 = tint ?? c1;
      if (sd === 'L' && !tint) this._burn(fx, palm, dt, charge && (twin || b.kind === 'fire') ? 1 : 0);
      else {
        for (let i = 0; i < 4; i++) {
          const s = tick + i * 31 + (sd === 'L' ? 0 : 500); if ((s * 7919) % 10 < 3 && !charge) continue;
          bolts.bolt(this.at(`${tips[(tick + i * 2) % 5]}_${sd}`, v[1]), i % 2 ? this.at(`${tips[(tick + i * 3 + 1) % 5]}_${sd}`, v[2]) : palm, { color: i % 2 ? c2 : c, width: 0.0032, jag: 0.30, depth: 4, seed: s, power: P * flick(i), forks: 1 });
        }
        const e = this.at(`forearm_${sd}`, v[3]), h = this.at(`hand_${sd}`, v[4]), out = v[5].set(Math.sin(tick * 2.1) * 0.13, Math.cos(tick * 1.3) * 0.12, Math.sin(tick * 3.7) * 0.13);
        if (tick % 7 < 5) bolts.bolt(h, e, { color: c2, width: 0.0042, jag: 0.24, depth: 5, seed: (tick >> 1) + (sd === 'L' ? 9 : 77), power: 0.85 * P * flick(6), forks: 2, sag: out });
      }
      if (charge && (twin || (b.kind === 'fire' && sd === 'L') || (b.kind === 'bolt' && sd === 'R'))) fx.charge(sd === 'L' ? 'fire' : 'bolt', palm, charge, (twin ? 0.07 : 0.12) + 0.13 * power);
      const a = this.aim[sd], kind = sd === 'L' ? 'fire' : 'bolt', la = this.launch;
      if (la && !la.fired) fx.charge(la.power === 1 ? 'both' : kind, palm, 0.35 + 0.65 * la.power, 0.10 + 0.07 * la.power);
      if (a.held || a.pending) fx.charge(this.fused ? 'both' : kind, palm, 0.3 + 0.7 * a.draw, 0.06 + 0.12 * a.draw);
      if (a.fire && !this.fused) { this.fired = kind; fx.shoot(kind, palm, v[1].subVectors(ctl.aimPoint, palm).normalize(), ctl.targetRef, a.power); }
      else if (a.fire && sd === 'R') { this.fired = 'both'; this.at('cast_socket_L', v[1]).add(palm).multiplyScalar(0.5); fx.shoot('both', v[1], v[2].subVectors(ctl.aimPoint, v[1]).normalize(), ctl.targetRef, 1); }
    }
    const mark = this._mark(); if (mark) fx.reticle.show(...mark);
    this.cleansed = this.burstFired === 'both' && this.ails.any ? this.ails.clear() : null;
    for (const k of this.cleansed ?? Object.keys(this.ails.on)) {      // it clings to him, and flies off when he is cleansed
      const A = AILS[k], from = ['chest', 'forearm_L', 'forearm_R', 'spine', 'toes_L', 'toes_R'], r = () => Math.random() - 0.5, out = this.cleansed ? 9 : 0.6;
      for (let i = this.cleansed ? 60 : 2 + Math.random(); i > 1; i--) { const q = this.at(from[Math.floor(Math.random() * from.length)], v[0]); fx.sparks.add(q.x + r() * 0.8, q.y + r() * 0.4, q.z + r() * 0.8, r() * out, 0.3 + r() * out, r() * out, 0.35 + Math.random() * 0.4, A.size, A.hot, A.cool, { rise: A.rise, drag: 1.4 }); }
    }
    const fwd = v[4].set(Math.sin(this.heading), 0, Math.cos(this.heading)).clone();
    if (charge && b.kind === 'both') { this.at('cast_socket_L', v[0]).add(this.at('cast_socket_R', v[1])).multiplyScalar(0.5).addScaledVector(fwd, 0.05); fx.charge('both', v[0], charge, 0.17 + 0.15 * power, left); for (const sd of 'LR') bolts.bolt(this.at(`hand_${sd}`, v[1]), v[0], { color: sd === 'L' ? FIRE : BLUE, width: 0.009, jag: 0.25, depth: 4, seed: tick * 1.3, power: 1 + charge, forks: 2 }); }
    if (this.smashed) { const p = this.at('middle1_R', v[0]).setY(this.floor + 0.12); fx.quake(p.clone(), v[1].set(-Math.cos(this.heading), 0, Math.sin(this.heading)), sw.power); }
    if (sw && !sw.hit) {
      const f = this.at('hand_R', v[0]).clone(), k = sw.let ? Math.min(1, 0.4 + sw.t * 2.5) : 0.35 + 0.65 * sw.power, size = 0.10 + 0.07 * sw.power, full = sw.power === 1;
      fx.charge(this.launchKind('R'), f, k, size); if (!full) fx.charge('fire', this.at('hand_L', v[1]), k, size);
      for (const n of ['p1_L', 'p1_R', 's3_L', 's3_R']) bolts.bolt(this.at(n, v[1]), n.endsWith('L') && !full ? this.at('hand_L', v[2]) : f, { color: full ? PURPLE : n.endsWith('L') ? FIRE : BLUE, width: 0.006, jag: 0.2, depth: 5, seed: tick + n.charCodeAt(1) + (n[3] === 'L' ? 9 : 0), power: 0.9 * k, forks: 1 });
    }
    if (sw?.hit && sw.t < 0.8) for (let i = 0; i < 4; i++) { const a = tick * 1.9 + i * 1.571, f = this.at('middle1_R', v[0]); f.y = this.floor + 0.05; bolts.bolt(f, v[1].set(f.x + Math.cos(a) * 1.6, this.floor + 0.03, f.z + Math.sin(a) * 1.6), { color: sw.power === 1 ? PURPLE : i % 2 ? FIRE : BLUE, width: 0.008, jag: 0.2, depth: 5, seed: tick + i * 9, power: 1 - sw.t, forks: 2 }); }
    const front = v[5].copy(this.position).addScaledVector(fwd, TUNE.boltAhead).setY(this.floor).clone(), T = ctl.target;
    if (T && Math.hypot(T.x - this.position.x, T.z - this.position.z) < TUNE.boltReach) front.set(T.x, fx.ground(T.x, T.z, T.y), T.z);
    if (charge && b.kind === 'bolt') fx.omen(this.at('cast_socket_R', v[0]), front, charge, power);
    const la = this.launch;
    if (this.launched) fx.geyser(...['L', 'R'].map((s) => { const q = this.at(`cast_socket_${s}`, new THREE.Vector3()); return q.setY(this.floor + 0.15); }), la.power);
    if (la?.fired && la.t < 0.66) for (const s of 'LR') {      // jets under the hands push him up
      const q = this.at(`cast_socket_${s}`, v[0]), kind = this.launchKind(s), K = KINDS[kind], k = 1 - (la.t - LAUNCH[1]) / 0.28;
      for (let i = 0; i < 5; i++) fx.sparks.add(q.x, q.y - i * 0.06, q.z, (Math.random() - 0.5) * 1.4, -7 - Math.random() * 6, (Math.random() - 0.5) * 1.4, 0.18 + Math.random() * 0.25, kind === 'bolt' ? 0.08 : 0.16, K.hot, K.cool, { drag: 1 });
      if (kind !== 'fire') for (let i = 0; i < 2; i++) bolts.bolt(q, v[1].set(q.x + Math.sin(tick * 2.3 + i * 3) * 0.5, Math.max(this.floor + 0.03, q.y - 3.2), q.z + Math.cos(tick * 1.7 + i * 2) * 0.5), { color: K.color, width: 0.010, jag: 0.16, depth: 5, seed: tick + i * 21, power: k, forks: 2 });
    }
    if (this.burstFired === 'both') fx.explode('both', this.at('chest', v[0]).addScaledVector(fwd, 0.45), KINDS.both.radius + 4 * power, true, KINDS.both.damage + Math.round(5 * power), false, { grand: true, side: left });
    else if (this.burstFired === 'fire') { const t = ctl.target, p = this.at('chest', v[0]).clone(); fx.wave(p, t ? Math.atan2(t.x - p.x, t.z - p.z) : this.heading, this.position.y, t, power); }
    else if (this.burstFired) fx.smite(front, 'bolt', 4.2 + 2 * power, power);
    // purple charge spilling from the gem across the chest, blue-violet to one arm and ember to the other
    const gem = this.at('gem_socket', v[0]), chest = v[2].copy(gem); chest.y -= 0.17;
    for (let i = 0; i < 3; i++) if ((tick + i * 3) % 8 < 6) bolts.bolt(gem, chest, { color: PURPLE, width: 0.0045, jag: 0.38, depth: 4, seed: tick + i * 91, power: flick(i + 2) * 1.1, forks: 2 });
    const slow = Math.floor(t * 9);
    if (slow % 9 < 4 || charge) bolts.bolt(chest, this.at('forearm_R', v[3]), { color: tint ?? PURPLE, width: 0.0045, jag: 0.17, depth: 5, seed: slow, power: 0.9, forks: 2, sag: v[5].copy(fwd).multiplyScalar(0.16) });
    if (tint) bolts.bolt(chest, this.at('forearm_L', v[3]), { color: tint, width: 0.0045, jag: 0.17, depth: 5, seed: slow + 40, power: 0.9, forks: 2, sag: v[5].copy(fwd).multiplyScalar(0.16) });
    // talons bite sparks out of the stone
    for (const sd of ['L', 'R']) {
      const f = this.at(`toes_${sd}`, v[1]); if (f.y > this.floor + 0.12 || tick % 6 > 3) continue;
      for (let i = 0; i < 2; i++) { const a = tick * 2.4 + i * 2.6; bolts.bolt(f, v[2].set(f.x + Math.cos(a) * 0.26, this.floor + 0.012, f.z + Math.sin(a) * 0.26), { color: PURPLE, width: 0.0032, jag: 0.26, depth: 4, seed: tick + i * 17 + (sd === 'L' ? 3 : 8), power: 0.8, forks: 1 }); }
    }
    // wing-beats and dashes shed sparks from the primaries
    if (this.dash || this.flapT < 0.25) for (const sd of 'LR') for (const f of ['p2', 'p7', 's4']) { const q = this.at(`${f}_${sd}`, v[1]); fx.sparks.add(q.x, q.y, q.z, (Math.random() - 0.5) * 2, -1 - Math.random() * 2, (Math.random() - 0.5) * 2, 0.5, 0.05, sd === 'L' ? KINDS.fire.hot : KINDS.bolt.hot, KINDS.both.cool); }
    for (const l of this.lights) { l.position.setFromMatrixPosition(l.userData.bone.matrixWorld); l.position.addScaledVector(fwd, 0.12); l.intensity = l.userData.i * (0.7 + 0.5 * flick(l.userData.i)); }
    if (this.eyes) this.eyes.emissiveIntensity = 1.0 + 0.15 * Math.sin(t * 2.2) + charge * 1.8;
    if (this.gem) this.gem.emissiveIntensity = this.gem.userData.base * (0.9 + 0.15 * Math.sin(t * 3) + charge * 1.2);
  }

  /** Flames licking up from the bare left hand, with embers along the sleeve. */
  _burn(fx, palm, dt, boost) {
    const p = this._b1 ??= new THREE.Vector3(), q = this._b2 ??= new THREE.Vector3(), H = KINDS.fire, r = (a) => (Math.random() * 2 - 1) * a;
    this._fuel = Math.min(12, (this._fuel ?? 0) + dt * (105 + 160 * boost));
    while (this._fuel > 1) {
      this._fuel--; const u = Math.random();
      if (u < 0.55) this.at(['thumb3', 'index3', 'middle3', 'ring3', 'pinky3'][Math.floor(Math.random() * 5)] + '_L', p).lerp(palm, Math.random() * 0.8);
      else if (u < 0.86) p.copy(palm);
      else this.at('hand_L', p).lerp(this.at('forearm_L', q), Math.random());
      const ember = Math.random() < 0.22;
      fx.sparks.add(p.x + r(0.035), p.y + r(0.03), p.z + r(0.035), r(0.25), 0.25 + Math.random() * 0.5, r(0.25), ember ? 0.9 : 0.28 + Math.random() * 0.30, ember ? 0.016 : 0.115, ember ? [2.2, 0.9, 0.2] : H.hot, H.cool, { rise: ember ? 0.8 : 2.4, drag: 1.4, grow: ember ? 0 : 0.5 });
    }
    fx.frameBalls.push(['fire', q.copy(palm).setY(palm.y + 0.03).clone(), 0.055 + 0.008 * Math.sin(this.t * 23), 0.42]);
  }
}

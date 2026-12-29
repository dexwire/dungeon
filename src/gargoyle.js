import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KINDS } from './effects.js';

export const FOE = {
  boss: true, hp: 75, pace: 0.8, scale: 1.12, ledge: 0.9, plinth: 2.3,      // pace: how long he waits between attacks, 1 is unhurried; then how high his plinth is, and how wide
  wakeRange: 22,                                                        // he only wakes once the small ones are beaten, see guards.js
  near: 2.7, body: 1.05, tall: 1.9, hover: 6.5, height: [2.1, 0.7],     // how close he stands, how much room he takes, and how he keeps his distance in the air
  strafe: 2.3, dodge: 0.3, hop: 3.0,                                    // sidestep speed, how often he springs away from a shot, and how far
  gait: { Walk: 1.55 }, side: 1.9, dust: 1, smoke: [[0.27, 0.25, 0.31], [0.19, 0.18, 0.24], [0.23, 0.27, 0.29]], end: 0.9,      // metres per second his walk was animated for; how much dust he raises, the colours of the smoke he goes up in, and when after his fall
  walk: 2.8, turn: 4, fly: 8, diveSpeed: 18.5,
  swipe: { damage: 14, reach: 3.0, arc: 1.15, from: 3.1, combo: 0.75 }, slam: { damage: 24, radius: 4 }, dive: { damage: 22, reach: 1.7 }, spit: { damage: 15, radius: 1.5, speed: 12 },
  poise: 8,                                                             // damage in quick succession that makes him flinch
  gone: 14,                                                             // seconds before a new statue takes the plinth
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rand = (a = 1) => (Math.random() * 2 - 1) * a;
const LOOPS = new Set(['Perch', 'Idle', 'Walk', 'SideL', 'SideR', 'Run', 'Fly', 'Dive']);
const AIR = new Set(['fly', 'aim', 'dive', 'fall', 'land']);
const SWAY = ['spine', 'chest', 'neck', 'head', ...Array.from({ length: 7 }, (_, i) => `tail${i}`)];      // bones that follow through, parents first
const DUST = [0.20, 0.19, 0.22], DUST2 = [0.05, 0.05, 0.06];

/** Edge light like the owl's, plus turning to stone (dead is that colour, plain how much of it always shows, edge the strength of the edge light), a hit flash, and light through the wing skin. */
function dress(m, u, wing, dead, plain, edge) {
  m.customProgramCacheKey = () => ['stone', wing, dead, plain, edge].join();      // these are written into the shader, so each look needs its own
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = `uniform float stone, flash, fire; uniform vec3 mouth, heat;\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n float grey = dot(diffuseColor.rgb, vec3(.333)); diffuseColor.rgb = mix(diffuseColor.rgb, grey * vec3(${dead}) + .03, max(stone, ${plain.toFixed(2)}));`)
      .replace('#include <opaque_fragment>', `{
        float rim = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 2.6), side = smoothstep(-.7, .7, normal.x);
        outgoingLight += rim * (diffuseColor.rgb + .03) * mix(vec3(.45, 1.05, 1.6), vec3(1.6, .80, .50), side) * mix(${edge.toFixed(2)}, .5, stone);
        ${wing ? 'outgoingLight += diffuseColor.rgb * mix(vec3(.30, .62, .72), vec3(.75, .42, .34), side) * .55 * (1. - stone);' : ''}
        vec3 toMouth = mouth + vViewPosition; float lit = clamp(dot(normalize(toMouth), normal) * .6 + .4, 0., 1.) / (1. + 9. * dot(toMouth, toMouth));      // the glow of his throat, without a real light
        outgoingLight += fire * lit * (diffuseColor.rgb + .02) * heat;
        outgoingLight += flash * (diffuseColor.rgb * 2. + .05) * vec3(1.2, 1.05, .95);
      }
      #include <opaque_fragment>`);
  };
}

export class Gargoyle {
  static fetch(url) { return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); }
  static async load(url, stone, world) { return new Gargoyle(await Gargoyle.fetch(url), stone, { ...FOE, home: world.spawns.boss }, world); }

  /** c holds his numbers, as in FOE. The small enemies in guards.js are the same creature with other numbers. */
  constructor(gltf, stone, c, world) {
    this.c = c; this.world = world; this.root = gltf.scene; this.root.scale.setScalar(c.scale); this.group = new THREE.Group(); this.group.add(this.root);
    this.u = { stone: { value: 1 }, flash: { value: 0 }, fire: { value: 0 }, heat: { value: new THREE.Vector3(...(c.heat ?? [0.3, 3.6, 2.0])) }, mouth: { value: new THREE.Vector3() } }; this.bones = {};
    this.meshes = []; this.view = new THREE.Frustum(); this.ball = new THREE.Sphere(new THREE.Vector3(), 3.4 * c.scale);
    this.root.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false; this.meshes.push(o); const m = o.material;
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = 4;
      if (m.name.endsWith('Glow')) {
        this.glow = m; m.userData.base = m.emissiveIntensity;
        m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = totalEmissiveRadiance * pow(clamp(dot(normalize(vViewPosition), normal), 0., 1.), 1.8) + diffuseColor.rgb * .04;\n#include <opaque_fragment>'); };
      } else { o.castShadow = o.receiveShadow = true; m.envMapIntensity = 0.7; m.color.setRGB(...(m.name === 'GargoyleWings' ? [0.50, 0.70, 0.78] : c.tint ?? [0.58, 0.62, 0.70]));      // cold stone against the owl's warm feathers
        dress(m, this.u, m.name === 'GargoyleWings', c.dead ?? '1.45, 1.50, 1.62', c.plain ?? 0, c.edge ?? 1.15); }
    });
    this.mixer = new THREE.AnimationMixer(this.root); this.act = {}; this.dur = {}; this.w = {}; this.clock = {};
    for (const k of gltf.animations) { const a = this.mixer.clipAction(k); a.play(); a.paused = true; a.setEffectiveWeight(0); this.act[k.name] = a; this.dur[k.name] = k.duration; this.w[k.name] = 0; this.clock[k.name] = 0; }
    // what the owl's attacks aim at and hit
    this.sealed = false; this.shaken = false;
    this.target = { foe: true, boss: !!c.boss, pos: new THREE.Vector3(), size: c.size ?? 0.85, hp: c.hp, dead: 0, awake: false, onHurt: (d, kind) => this.hurt(d, kind), onStun: (s) => this.stun(s) };
    this._v = Array.from({ length: 5 }, () => new THREE.Vector3()); this._q = Array.from({ length: 3 }, () => new THREE.Quaternion());
    this.mo = new THREE.Vector3(); this.was = new THREE.Vector3(); this._m = new THREE.Matrix4(); this.t = Math.random() * 20; this.tempo = 0.92 + Math.random() * 0.2; this.shots = []; this._plinth(stone); this.reset();
  }

  get K() { return KINDS[this.c.fx ?? 'bile']; }
  get position() { return this.root.position; }
  get awake() { return !['statue', 'gone', 'dead'].includes(this.state); }
  /** A boss below half his health: quicker, longer combinations, and three balls of fire at a time. */
  get fierce() { return !!this.c.boss && this.target.hp < this.c.hp / 2; }
  get haste() { return (this.c.pace ?? 1) * (this.fierce ? 0.65 : 1); }
  /** Asleep and out of reach until the small ones are beaten. */
  seal(on) { if (this.sealed === on || (on && this.state !== 'statue')) return; this.sealed = on; this.target.dead = on ? 1e9 : 0; }
  at(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld); }

  _plinth(mat) {
    const g = new THREE.Group(), [x, z] = this.c.home, W = this.c.plinth / 2.3, H = this.c.ledge / 0.9, [sx, sz] = this.c.face ?? this.world.starts.hall;
    for (const [w, h, y] of [[2.3 * W, 0.22 * H, 0.11 * H], [1.85 * W, 0.50 * H, 0.47 * H], [2.1 * W, 0.18 * H, 0.81 * H]]) {
      const b = new THREE.BoxGeometry(w, h, w, 6, 2, 6), p = b.attributes.position;
      for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 7.1 + y * 9) * Math.cos(p.getZ(i) * 6.3) * 0.022; p.setXYZ(i, p.getX(i) * (1 + n), p.getY(i) + n * 0.5, p.getZ(i) * (1 - n)); }
      b.computeVertexNormals(); const m = new THREE.Mesh(b, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m);
    }
    g.position.set(x, 0, z); this.homeYaw = this.c.boss ? Math.atan2(sx - x, sz - z) : Math.atan2(sx - x * 0.5, sz - z); g.rotation.y = this.homeYaw; this.group.add(g); this.solid = [x, z, 1.55 * W, this.c.ledge + 0.4];
  }

  /** Back on the plinth as a statue. */
  reset() {
    this.root.visible = true; this.position.set(this.c.home[0], this.c.ledge, this.c.home[1]); this.heading = this.homeYaw; this.vel = new THREE.Vector3(); this.mo.set(0, 0, 0); this.pitch = 0; this.speed = 0; this.sorties = 0; this.shots.length = 0;
    this.u.stone.value = 1; this.target.hp = this.c.hp; this.target.dead = this.sealed ? 1e9 : 0; this.target.awake = false; this.hurtSum = 0; this.look = this.stunned = 0; this.think = 1; this.combo = 0; this.aloft = 0;
    this.slide = this.way = this.wayT = this.roll = this.rattle = this.lag = this.lagV = this.nod = this.nodV = this.tilt = this.tiltV = 0; this.stir = 1; this.wary = 1; this.bored = 3 + Math.random() * 4; this.lastYaw = this.heading; this.lastSpeed = 0;
    this.target.pos.copy(this.position).y += 1.6 * this.c.scale; for (const n in this.w) this.w[n] = 0; this.w.Perch = 1; this.clip = 'Perch'; this.fade = 0; this._go('statue', 'Perch', 0);
  }

  _go(state, clip, fade = 0.18) {
    this.state = state; this.st = 0; this.done = false;
    if (clip && (clip !== this.clip || !LOOPS.has(clip))) { this.clip = clip; this.fade = fade; this.clock[clip] = 0; }
  }

  hurt(d, kind) {
    if (!d || this.target.dead > 0) return;
    if (kind === 'burn') { this.u.flash.value = Math.max(this.u.flash.value, 0.25); this.target.hp -= d * (this.state === 'wake' && this.c.boss ? 0.5 : 1); if (this.target.hp <= 0) this._fall(); return; }      // smouldering never makes him flinch
    this.u.flash.value = 1; if (this.state === 'statue') this._go('wake', 'Wake', 0.1);
    if (this.state === 'wake' && this.c.boss) d *= 0.5;
    this.target.hp -= d; this.hurtSum += d; const jolt = Math.min(1.6, 0.5 + 0.35 * d) * (this.c.boss ? 0.6 : 1); this.nodV -= 5 * jolt; this.tiltV += rand(7) * jolt; this.lagV += rand(8) * jolt;      // every blow rocks him, even when he does not flinch
    if (this.target.hp <= 0) { this._fall(); return; }
    if (this.hurtSum >= this.c.poise && !['wake', 'hit', 'fall'].includes(this.state)) { this.hurtSum = 0; if (this.position.y > 0.3) { this._go('fall', 'Hit', 0.08); this.vel.y = 1; } else { this._go('hit', 'Hit', 0.06); this.speed = this.c.boss ? -1.5 : -3; } }
  }

  /** He keeps going the way he was moving, whatever he was doing: see _coast. */
  _fall() { this.target.hp = 0; this.target.dead = 1e9; this.vel.copy(this.mo); this._go('dead', 'Death', 0.12); }

  /** Whatever he was doing ends, he drops if he was in the air, and he stands reeling for that long. Returns whether it took. */
  stun(seconds) {
    if (!this.awake || this.entering || this.staged || this.state === 'wake' || this.target.dead > 0) return false;
    this.stunned = seconds; this.hurtSum = this.charge = 0; this.rattle = 1;
    if (this.position.y > 0.3) { if (this.state !== 'fall') { this._go('fall', 'Hit', 0.08); this.vel.set(this.vel.x * 0.3, 1, this.vel.z * 0.3); } } else { this.vel.set(0, 0, 0); this.speed = 0; this._go('hit', 'Hit', 0.06); }
    return true;
  }

  /** While stunned the blow never quite ends: its clip stops halfway and trembles. */
  _reel(dt) {
    if (!(this.stunned > 0)) return; this.stunned -= dt; this.rattle = Math.max(this.rattle, 0.6);
    const n = { hit: 'Hit', land: 'Land' }[this.state]; if (n) { const most = 0.45 * this.dur[n]; this.st = Math.min(this.st, most); if (this.clock[n] > most) this.clock[n] = most; }
  }

  // ---------------------------------------------------------------- behaviour
  /** Call between fx.begin() and fx.update(). */
  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; this._reel(dt); this.hurtSum = Math.max(0, this.hurtSum - dt * 1.5); this.u.flash.value = Math.max(0, this.u.flash.value - dt * 6);
    const p = this.position, h = hero.position, dx = h.x - p.x, dz = h.z - p.z, flat = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, dz) - this.heading), alive = !hero.down; this.was.copy(p);
    this.target.awake = this.awake; const [turn, want, aim, slide = 0] = this._act(dt, { hero, fx, h, p, dx, dz, flat, off, alive, camera });
    this._move(dt, { turn, want, slide, off: aim ?? off, h, alive, solids }); if (dt > 1e-4) this.mo.lerp(this.was.subVectors(p, this.was).divideScalar(dt), 0.6).clampLength(0, 20);
    this._pose(dt, hero); this._cull(camera, flat); this._shots(dt, hero, fx, solids);
  }

  _clip(n, fade = 0.2) { if (n !== this.clip) { this.clip = n; this.fade = fade; } }

  /** Springs off in a direction, then goes back to stalking after `wait`. */
  _hop(yaw, wait = 0.3) { this.hopYaw = yaw; this.after = wait; this.wary = 2 + Math.random() * 1.5; this._go('hop', 'Hop', 0.1); }

  /** Things he does between attacks: jumps clear of a shot meant for him, or stops to show off. Returns true if he did. */
  _fidget(dt, fx, flat, off, waiting) {
    this.wary -= dt; this.bored -= dt;
    if (this.wary < 0) for (const s of fx.shots) if (s.target === this.target && s.dodged !== this && s.p.distanceTo(this.target.pos) < 5) {
      s.dodged = this; if (Math.random() < this.c.dodge) { this._hop(this.heading + (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 0.6), Math.max(0.2, this.think)); return true; }
    }
    if (this.bored < 0 && waiting && Math.abs(off) < 0.7 && flat > this.c.near * 1.3) { this.bored = 7 + Math.random() * 7; this.think = Math.min(this.think, 0.3); this._go('taunt', 'Taunt', 0.18); return true; }
    if ((this.wayT -= dt) < 0) { this.wayT = 0.9 + Math.random() * 1.7; this.way = Math.random() < 0.15 ? 0 : Math.random() < 0.65 ? -(this.way || 1) : this.way || 1; }
    return false;
  }

  /** What he does this frame. Returns how fast to turn and walk, and optionally where to turn instead of straight at the owl, and how fast to step to his left. */
  _act(dt, { hero, fx, h, p, dx, dz, flat, off, alive, camera }) {
    let turn = 0, want = 0, aim, slide = 0; const s = this.state, D = this.dur, c = this.c, may = this.may ?? (() => true);
    const swing = (at) => !this.done && this.st >= at && (this.done = true);
    if (s === 'statue') {
      if (alive && !this.sealed && flat < c.wakeRange) this._go('wake', 'Wake', 0.1);
      else if (alive && !this.sealed && flat < c.wakeRange * 1.7 && (this.stir -= dt) < 0) { this.stir = 1.2 + Math.random() * 2.5; this.rattle = 1; this._dust(fx, 4); }      // something is alive in there
    } else if (s === 'hop') {
      turn = 5; const T = 0.5 * D.Hop, v = this.vel;
      if (swing(0.2 * D.Hop)) v.set(Math.sin(this.hopYaw) * c.hop / T, 7 * T, Math.cos(this.hopYaw) * c.hop / T);
      else if (this.done) { v.y -= 14 * dt; if (p.y <= 0.01 && v.y < 0) { if (v.x || v.z) this._dust(fx, 12); v.set(0, 0, 0); } }
      if (this.st >= D.Hop) { this.speed = 0; this._stalk(this.after); }
    } else if (s === 'taunt') {
      turn = 2; if (swing(0.58 * D.Taunt)) { this._dust(fx, 14); if (c.boss) fx.kick = Math.max(fx.kick, 0.35); }
      if (this.st >= D.Taunt) this._stalk(0.15);
    }
    else if (s === 'wake') {
      if (this.hold > 0) { this.hold -= dt; this.st = this.clock.Wake = 0; this.rattle = 1; this._dust(fx, 2); return [0, 0]; }      // a cutscene keeps him shaking for a while first
      this.u.stone.value = 1 - smoothstep(this.st, 0.15, 0.95); turn = this.st > 0.6 ? 1.5 : 0;
      if (this.st < 0.9) this._dust(fx, 2);
      if (swing(1.15) && c.boss) { fx.kick = Math.max(fx.kick, 1); this.roared = true; }
      if (this.st > D.Wake) this._launch();
    } else if (s === 'stalk') {
      turn = c.turn; this.think -= dt; this.aloft = h.y > 2.2 ? this.aloft + dt : 0;
      const ready = may() && this.think < 0, ring = c.near * (may() ? 1.2 : 2); this.near = flat < ring + (this.near ? 1.5 : 0.4);
      if (alive && this._fidget(dt, fx, flat, off, !ready)) return [turn, 0];
      if (!this.near || (ready && flat > c.near)) { want = c.walk * clamp(1.2 - Math.abs(off), 0.25, 1); if (flat > 4) aim = wrap(off + 0.4 * Math.sin(this.t * 1.3)); }      // comes on in a weaving line
      else if (!ready) { slide = this.way * c.strafe; want = clamp((flat - ring) * 1.5, -1.1, 1.1); }                                       // circles just out of reach
      if (!alive) want = slide = 0;
      this._clip(Math.abs(slide) > 0.1 ? (slide > 0 ? 'SideL' : 'SideR') : want > 0.3 ? 'Walk' : 'Idle', 0.22);
      if (alive && (this.aloft > 0.9 || (flat > 9 && this.think < 0) || this.st > (c.boss ? 14 : 7))) this._launch();
      else if (alive && this.think < 0 && Math.abs(off) < 0.6 && may()) {
        if (flat < c.swipe.from && h.y < 1.8) { if (c.slam && Math.random() < 0.34) this._go('slam', 'Slam', 0.14); else { this.combo = Math.random() < c.swipe.combo ? (this.fierce ? 2 : 1) : 0; this._go('swipe', Math.random() < 0.5 ? 'SwipeR' : 'SwipeL', 0.12); } }
        else if (flat > 4.5 && c.spit && D.Spit) { if (Math.random() < 0.6) this._go('spit', 'Spit', 0.15); else this.think = 0.8; }
      }
    } else if (s === 'swipe') {
      const k = this.st / D[this.clip]; turn = k < 0.32 ? 5 : 0.6; if (k > 0.28 && k < 0.5) want = Math.min(4.2, Math.max(0, (flat - c.near * 0.55) * 6));
      if (swing(0.41 * D[this.clip])) this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 1.9);
      if (k > 0.70 && this.combo > 0 && flat < c.swipe.from + 0.5) { this.combo--; this._go('swipe', this.clip === 'SwipeR' ? 'SwipeL' : 'SwipeR', 0.12); }
      else if (k >= 1) { const wait = 0.5 + Math.random() * 0.8; if (alive && flat < c.swipe.from + 0.8 && Math.random() < 0.45) this._hop(this.heading + Math.PI + rand(0.7), wait * 0.6); else this._stalk(wait); }
    } else if (s === 'slam') {
      const k = this.st / D.Slam; turn = k < 0.42 ? 3.5 : 0;
      if (swing(0.55 * D.Slam)) {
        const at = this._v[0].set(p.x + Math.sin(this.heading) * 1.3, 0.2, p.z + Math.cos(this.heading) * 1.3).clone(); fx.explode('bile', at, c.slam.radius * 0.8, true); this._dust(fx, 40, at);
        this._strike(hero, fx, c.slam.damage, () => Math.hypot(h.x - at.x, h.z - at.z) < c.slam.radius && h.y < 0.9, at, 'poison');      // jump or fly over it
      }
      if (k >= 1) this._stalk(0.9 + Math.random());
    } else if (s === 'spit') {
      const k = this.st / D.Spit; turn = k < 0.5 ? 4 : 0; if (k < 0.55) fx.charge('bile', this.at('mouth_socket', this._v[0]).clone(), k / 0.55, 0.13);
      if (swing(0.56 * D.Spit)) this._spit(hero);
      if (k >= 1) this._stalk(0.8 + Math.random());
    } else if (s === 'fly') {
      turn = 3.2; this.think -= dt; const high = Math.max(c.height[0], Math.min(this.world.ceiling, h.y + c.height[1])) + 0.4 * Math.sin(this.t * 1.7), gap = flat - c.hover - 1.1 * Math.sin(this.t * 0.9), v = this.vel;
      if ((this.wayT -= dt) < 0) { this.wayT = 1.4 + Math.random() * 1.8; this.side *= -1; } const circ = this.side * (3.2 + 0.8 * Math.sin(this.t * 2.3));      // swings from side to side
      const nx = dx / (flat || 1), nz = dz / (flat || 1), go = clamp(gap * 1.4, -4, c.fly); v.x = damp(v.x, nx * go - nz * circ, 2, dt); v.z = damp(v.z, nz * go + nx * circ, 2, dt); v.y = damp(v.y, clamp((high - p.y) * 1.8, -4, 5), 3, dt);
      if (this.st < 0.5) this._dust(fx, p.y < 2 ? 2 : 0);
      if (this.charge > 0) { this.charge += dt / 0.8; fx.charge(c.fx ?? 'bile', this.at('mouth_socket', this._v[0]).clone(), Math.min(1, this.charge), 0.13); if (this.charge >= 1) { this.charge = 0; this._spit(hero); } }
      else if (alive && this.think < 0 && this.st > 1.1 && flat < 13 && may()) {
        this.think = (1.5 + Math.random()) * this.haste; if (c.spit && Math.random() < 0.45 && this.sorties < 2) { this.sorties++; this.charge = 0.01; } else { this.sorties = 0; this._go('aim', 'Fly'); }
      }
      if (!alive && this.st > 3) this._go('fall', 'Fly');
    } else if (s === 'aim') {                                             // hangs back for a beat before he drops: the moment to dash
      turn = 8; const v = this.vel; v.x = damp(v.x, -Math.sin(this.heading) * 1.5, 5, dt); v.z = damp(v.z, -Math.cos(this.heading) * 1.5, 5, dt); v.y = damp(v.y, 1.2, 5, dt);
      if (this.st > 0.55) { const a = this._v[0].set(h.x + Math.sin(hero.heading) * hero.speed * 0.25, h.y - 0.1, h.z + Math.cos(hero.heading) * hero.speed * 0.25).sub(p).normalize(); this.vel.copy(a).multiplyScalar(c.dive.speed ?? c.diveSpeed); this._go('dive', 'Dive', 0.12); }
    } else if (s === 'dive') {
      if (!this.done && this._v[0].copy(h).setY(h.y + 1.1).distanceTo(this.target.pos) < c.dive.reach + 0.35 * c.dust) { this.done = true; this._strike(hero, fx, c.dive.damage, () => true); }
      if (p.y <= 0.02) { fx.kick = Math.max(fx.kick, 0.8); this._dust(fx, 34); this._go('land', 'Land', 0.10); } else if (this.st > 1.1) { this.think = c.boss ? 1.2 : 2; this._go('fly', 'Fly', 0.3); }
    } else if (s === 'land') { this.vel.multiplyScalar(Math.exp(-6 * dt)); this.vel.y = 0; if (this.st > D.Land) this._stalk(0.5); }
    else if (s === 'hit') { if (this.st > D.Hit) this._stalk(0.35); }
    else if (s === 'fall') { this.vel.x *= Math.exp(-2 * dt); this.vel.z *= Math.exp(-2 * dt); this.vel.y -= 14 * dt; if (p.y <= 0.02) { this._dust(fx, 24); this._go('land', 'Land', 0.12); } }
    else if (s === 'dead') {
      if (c.boss) { this.u.flash.value = Math.max(this.u.flash.value, 0.7 * smoothstep(this.st, c.end - 0.5, c.end)); this.rattle = Math.max(this.rattle, smoothstep(this.st, c.end - 0.9, c.end)); }
      if (this.st > c.end) { this._poof(fx); this._go('gone', null); }
    } else if (s === 'gone' && c.boss && this.st > c.gone) {      // the small ones stay down until he returns
      const v = this._v[0].set(c.home[0], 1.8, c.home[1]).project(camera), seen = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      if ((!seen && Math.hypot(h.x - c.home[0], h.z - c.home[1]) > c.wakeRange + 2) || this.st > c.gone + 16) { this.reset(); this._dust(fx, 60); this.returned = true; }
    }
    return [turn, want, aim, slide];
  }

  get aloftNow() { return AIR.has(this.state) || (this.state === 'hop' && this.done); }

  _move(dt, { turn, want, slide, off, h, alive, solids }) {
    const p = this.position, air = this.aloftNow, B = this.c.body;
    if (turn) this.heading = wrap(this.heading + clamp(off, -1, 1) * (1 - Math.exp(-turn * dt)));
    this.speed = damp(this.speed, want, 8, dt); this.slide = damp(this.slide, slide, 7, dt); const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    if (air) p.addScaledVector(this.vel, dt); else if (this.awake) { p.x += (sin * this.speed + cos * this.slide) * dt; p.z += (cos * this.speed - sin * this.slide) * dt; }
    if (air) p.y = Math.max(0, p.y); if (this.state === 'dead') this._coast(dt, solids);
    if (this.awake && this.state !== 'wake') {
      const own = p.y > this.c.ledge * 0.6 ? this.solid : null;             // he may stand on or hang over his own plinth
      solids.resolve(p, { r: B * 0.9, h: this.c.tall * 1.35, skip: own });
      // he is solid too
      const a = h.x - p.x, b = h.z - p.z, l = Math.hypot(a, b); if (Math.abs(h.y - p.y) < this.c.tall && l < B && l > 0 && alive) { h.x = p.x + a / l * B; h.z = p.z + b / l * B; solids.resolve(h); }
    }
    const v = this.vel; this.pitch = damp(this.pitch, this.state === 'dive' ? clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)) * 0.8, -0.3, 1) : this.state === 'fly' ? 0.05 * (v.x * Math.sin(this.heading) + v.z * Math.cos(this.heading)) : 0, 7, dt);
    // he leans into his turns, and banks in the air
    const spin = clamp(wrap(this.heading - this.lastYaw) / Math.max(dt, 1e-3), -5, 5), push = clamp((this.speed - this.lastSpeed) / Math.max(dt, 1e-3), -12, 12); this.lastYaw = this.heading; this.lastSpeed = this.speed;
    const bank = this.state === 'fly' || this.state === 'aim' ? -0.085 * (v.x * cos - v.z * sin) : this.awake && !air ? -0.035 * spin * Math.min(3, Math.abs(this.speed)) : 0; this.roll = damp(this.roll, clamp(bank, -0.45, 0.45), 6, dt); this.rattle = Math.max(0, this.rattle - 2.2 * dt);
    this._springs(dt, spin, push);
    this.root.rotation.set(this.pitch, this.heading, this.roll + 0.014 * this.rattle * Math.sin(this.t * 75), 'YXZ');
  }

  /** Fallen, he flies on or slides until a wall or the ground stops him. */
  _coast(dt, solids) {
    const p = this.position, v = this.vel, x = p.x, z = p.z; if (dt < 1e-4) return; const g = solids.ground(p.x, p.z, p.y); if (p.y > g) v.y -= 14 * dt; else { const k = Math.exp(-2.2 * dt); v.x *= k; v.z *= k; }
    p.addScaledVector(v, dt); if (p.y <= g) { p.y = g; v.y = 0; } solids.resolve(p, { r: this.c.body * 0.9, h: this.c.tall * 1.35, skip: this.solid });
    const a = (p.x - x) / dt, b = (p.z - z) / dt; if (a * a + b * b < v.x * v.x + v.z * v.z) { v.x = a; v.z = b; }      // whatever a wall took away
  }

  /** Loose springs that the tail, back and head hang on: a turn drags the tail behind, a start or a blow rocks the body. */
  _springs(dt, spin, push) {
    const n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n, live = this.awake ? 1 : 0;
    for (let i = 0; i < n; i++) {
      this.lagV += ((live * spin * 0.11 - this.lag) * 70 - this.lagV * 7) * h; this.lag = clamp(this.lag + this.lagV * h, -0.7, 0.7);
      this.nodV += ((live * push * 0.022 - this.nod) * 110 - this.nodV * 9) * h; this.nod = clamp(this.nod + this.nodV * h, -0.5, 0.5);
      this.tiltV += (-this.tilt * 110 - this.tiltV * 9) * h; this.tilt = clamp(this.tilt + this.tiltV * h, -0.45, 0.45);
    }
  }

  /** Turns a bone about an axis given in world space. */
  _twist(name, axis, angle) {
    const o = this.bones[name]; if (!o || Math.abs(angle) < 0.002) return; const q = this._q[0], pq = this._q[1];
    o.parent.getWorldQuaternion(pq); q.setFromAxisAngle(axis, angle).multiply(pq); o.quaternion.premultiply(q.premultiply(pq.invert()));
  }

  _follow() {
    const [a, b, c] = this._v; a.set(0, 1, 0); b.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); c.set(Math.sin(this.heading), 0, Math.cos(this.heading));      // up, his left, ahead
    this._twist('spine', b, this.nod * 0.5); this._twist('spine', c, this.tilt * 0.5); this._twist('chest', b, this.nod * 0.5); this._twist('chest', a, this.lag * 0.35); this._twist('head', b, -this.nod * 0.6); this._twist('head', c, this.tilt * 0.6);
    for (let i = 0; i < 7; i++) { this._twist(`tail${i}`, a, -this.lag * 0.32); this._twist(`tail${i}`, b, -this.nod * 0.14); }
  }

  /** Skip drawing him when he is off screen, and his shadow when he is too far off for it to land in view. */
  _cull(camera, dist) {
    this.ball.center.copy(this.target.pos); this.view.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.at('mouth_socket', this.u.mouth.value).applyMatrix4(camera.matrixWorldInverse);
    const near = dist < 7, seen = near || this.view.intersectsSphere(this.ball);
    for (const m of this.meshes) { m.visible = seen; if (m.material !== this.glow) m.castShadow = near; }
  }

  _stalk(wait) { this.think = wait * this.haste; this.near = null; this._go('stalk', 'Idle', 0.22); }
  _launch() { this.side = Math.random() < 0.5 ? -1 : 1; this.think = 1.4 * this.haste; this.charge = 0; this.vel.set(0, 5, 0); this._go('fly', 'Fly', 0.22); }

  /** ail: what the blow leaves on the owl, as in ailments.js. Returns whether it landed. */
  _strike(hero, fx, damage, test, from = this.position, ail = null) {
    if (hero.down || !test() || !hero.hurt(damage, from)) return false; if (ail) hero.afflict(ail, this.target.boss);
    const p = this.at.call(hero, 'chest', this._v[3]); for (let i = 0; i < 26; i++) fx.sparks.add(p.x + rand(0.2), p.y + rand(0.3), p.z + rand(0.2), rand(4), rand(3) + 1, rand(4), 0.4 + Math.random() * 0.4, 0.05, this.K.hot, this.K.cool, { rise: -5 });
    fx.kick = Math.max(fx.kick, this.c.boss ? 0.9 : 0.5); return true;
  }

  _spit(hero) {
    const from = this.at('mouth_socket', this._v[0]).clone(), to = this._v[1].copy(hero.position), c = this.c.spit; to.y += 1.1; const d = from.distanceTo(to) / c.speed;
    to.x += Math.sin(hero.heading) * hero.speed * d * 0.6; to.z += Math.cos(hero.heading) * hero.speed * d * 0.6; to.sub(from).normalize().multiplyScalar(c.speed);
    for (const a of this.fierce && !c.count ? [0, -0.34, 0.34] : [0]) this.shots.push({ p: from.clone(), v: new THREE.Vector3(to.x * Math.cos(a) + to.z * Math.sin(a), to.y, to.z * Math.cos(a) - to.x * Math.sin(a)), age: 0 });
  }

  _shots(dt, hero, fx, solids) {
    const kind = this.c.fx ?? 'bile', K = this.K, a = this._v[0], b = this._v[1];
    for (const s of this.shots) {
      s.age += dt; b.copy(hero.position); b.y += 1.1; const near = b.distanceTo(s.p);
      if (s.age < 0.9 && !hero.down) { a.subVectors(b, s.p).normalize().multiplyScalar(this.c.spit.speed); s.v.lerp(a, 1 - Math.exp(-1.5 * dt)); }     // bends a little, so a dash beats it
      s.p.addScaledVector(s.v, dt); fx.frameBalls.push([kind, s.p.clone(), 0.24, 1]);
      for (let i = 0; i < 3; i++) fx.sparks.add(s.p.x + rand(0.08), s.p.y + rand(0.08), s.p.z + rand(0.08), rand(0.8), rand(0.8), rand(0.8), 0.3 + Math.random() * 0.4, 0.17, K.hot, K.cool, { rise: 1.2, grow: 0.5 });
      if (near < 0.75 || s.p.y < 0.08 || s.age > 3.5 || solids.hits(s.p)) {
        s.dead = true; s.p.y = Math.max(0.1, s.p.y); fx.explode(kind, s.p, this.c.spit.radius, false, 0); this._strike(hero, fx, this.c.spit.damage, () => near < this.c.spit.radius, s.p, this.c.ail ?? (kind === 'fire' ? 'burn' : 'poison'));
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  /** A roar on its way through the hall. It takes an owl in its path off the wing: dash through it, get out of the cone, or put a pillar in between. */
  _carry(dt, hero, fx, solids) {
    const c = this.c.roar, v = this._v[4];
    for (const s of this.cries) {
      const was = s.r; s.r += c.speed * dt; v.copy(hero.position); v.y += 1.1; v.sub(s.p); const d = v.length(); if (s.hit || d > s.r + 0.4 || d < was - 0.5 || v.dot(s.dir) < d * Math.cos(c.half)) continue;
      if (solids.sight(s.p, v.add(s.p)) < 0.97) { s.hit = true; continue; }
      if (this._strike(hero, fx, c.damage, () => true, s.p)) { s.hit = true; hero.plummet(); }
    }
    this.cries = this.cries.filter((s) => s.r < c.far);
  }

  _dust(fx, n, at = this.position) {
    const w = this.c.dust; if (n > 4) n = Math.ceil(n * w * fx.rich);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = (0.5 + Math.random() * 0.9) * w; fx.sparks.add(at.x + Math.cos(a) * r, at.y + Math.random() * (n < 5 ? 2.2 * w : 0.4), at.z + Math.sin(a) * r, Math.cos(a) * (n < 5 ? 0.4 : 3), Math.random() * 1.4, Math.sin(a) * (n < 5 ? 0.4 : 3), 0.6 + Math.random() * 0.8, 0.26 * Math.sqrt(w), DUST, DUST2, { drag: 2.5, grow: 1.4 }); }
  }

  /** Gone in a puff of smoke, in the shape he had, that drifts on the way he was going. */
  _poof(fx) {
    this.shape ??= Object.keys(this.bones).filter((n) => /spine|chest|hips|head|arm|thigh|shin|hand|tail|whum|wfore|wf\da|neck/.test(n)); const c = this.c, at = this.shape.map((n) => this.at(n, new THREE.Vector3())), m = this.at('chest', this._v[0]), big = c.dust; this.root.visible = false;
    fx.puffs.burst(at, c.smoke, big * 1.25, fx.rich, this.vel); fx.kick = Math.max(fx.kick, c.boss ? 1 : 0.3);
    for (let i = 0; i < (c.boss ? 90 : 34) * fx.rich; i++) { const a = Math.random() * 6.283, v = (2 + Math.random() * 4) * (0.6 + 0.6 * big); fx.sparks.add(m.x + rand(0.3), m.y + rand(0.4), m.z + rand(0.3), Math.cos(a) * v + this.vel.x, rand(3) + 1.5 + this.vel.y * 0.5, Math.sin(a) * v + this.vel.z, 0.4 + Math.random() * 0.6, 0.06, this.K.hot, this.K.cool, { drag: 2.4, rise: 0.6 }); }
  }

  // ---------------------------------------------------------------- pose
  _pose(dt, hero) {
    if (this.state === 'gone' || (this.state === 'statue' && this.st > 0.5)) return;                  // a statue holds its pose for free
    const k = this.fade > 0 ? Math.min(1, dt / this.fade) : 1; this.fade = Math.max(0, this.fade - dt); let sum = 0;
    for (const n in this.w) {
      this.w[n] += ((n === this.clip ? 1 : 0) - this.w[n]) * k; if (this.w[n] < 1e-3) this.w[n] = 0; sum += this.w[n];
      const rate = this.c.gait[n] ? this.speed / (this.c.gait[n] * this.c.scale) : n.startsWith('Side') ? Math.abs(this.slide) / (this.c.side * this.c.scale) : n === 'Fly' ? (this.vel.y > 1.5 ? 1.35 : 1) + 0.05 * Math.hypot(this.vel.x, this.vel.z) : n === 'Idle' ? this.tempo : 1; if (this.w[n] > 0) this.clock[n] += dt * rate;
    }
    if (this.clip.startsWith('Side')) this.clock.Walk = this.clock[this.clip] / this.dur[this.clip] * this.dur.Walk;      // so whoever listens for footfalls hears these too
    for (const n in this.w) { const a = this.act[n], d = this.dur[n]; a.enabled = true; a.setEffectiveWeight(this.w[n] / sum); a.time = LOOPS.has(n) ? this.clock[n] % d : Math.min(this.clock[n], d - 1e-4); }
    // the mixer skips bones whose value did not change, so last frame's look has to be undone by hand
    for (const n in this.posed) this.bones[n].quaternion.copy(this.posed[n]);
    this.mixer.update(0); this.posed ??= Object.fromEntries(SWAY.filter((n) => this.bones[n]).map((n) => [n, new THREE.Quaternion()])); for (const n in this.posed) this.posed[n].copy(this.bones[n].quaternion);
    if (this.awake) this._follow();
    this.root.updateMatrixWorld(true);
    // his eyes stay on the owl
    const watch = this.awake && !['wake', 'dive', 'pounce', 'charge', 'daze', 'hit', 'fall', 'dead'].includes(this.state) && !hero.down; this.look = damp(this.look, watch ? 1 : 0, 5, dt);
    if (this.look > 0.02) {
      const [a, b, c] = this._v, [q, pq, id] = this._q; this.at('head', a); b.set(Math.sin(this.heading), 0, Math.cos(this.heading)); c.copy(hero.position); c.y += 1.5; c.sub(a).normalize(); c.y = Math.max(c.y, -0.12); c.normalize(); q.setFromUnitVectors(b, c);
      const an = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)), f = this.look * 0.5 * Math.min(1, 0.95 / Math.max(an, 0.01));
      for (const n of ['neck', 'head']) { const o = this.bones[n]; o.parent.getWorldQuaternion(pq); id.identity().slerp(q, f); o.quaternion.premultiply(pq.clone().invert().multiply(id).multiply(pq)); o.updateMatrixWorld(true); }
    }
    this.at('chest', this.target.pos).lerp(this.at('spine', this._v[0]), 0.25);
    const life = 1 - this.u.stone.value, wind = ['aim', 'paw'].includes(this.state) || (['slam', 'swipe', 'roar'].includes(this.state) && !this.done) ? 1 : 0; this.flare = damp(this.flare ?? 0, wind, 10, dt);
    const g = life * (1 + 0.12 * Math.sin(this.t * 9) + 1.0 * this.flare); this.glow.emissiveIntensity = this.glow.userData.base * 0.7 * g; this.u.fire.value = g;
  }
}

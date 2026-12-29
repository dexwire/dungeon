import * as THREE from 'three';
import { Brass, forge, rig, lathe, wedge, level, along } from './brass.js';
import { sweep, v3 } from './masonry.js';
import { TOWER, middle } from './tower.js';
import { bell, hoops, BRONZE, OLD, GREEN, GILT, IRON, EMBER } from './bell.js';

/**
 * The Great Bell: a giant who hides under its own bell. With the bell down on the floor hardly anything gets through to it, so hit it while it stands, and most of all while it is dizzy.
 * Shut, it tolls, and every stroke sends a wall of sound across the belfry that has to be flown over. It also swats, spins like a top until it is dizzy, leaps and comes down over the owl,
 * and rings an owl out of the air. As it weakens it calls bats.
 */
export const GREATBELL = {
  boss: true, hp: 95, pace: 0.85, scale: 1, size: 2.0, wakeRange: 99, near: 4.4, body: 2.35, tall: 4.4, poise: 12, dust: 2, end: 1.5, gone: 1e9, fx: 'fire', tint: [0.52, 0.50, 0.52], dead: '0.80, 0.62, 0.40', edge: 0.35, heat: [1.1, 0.5, 0.12], gait: {}, ledge: 0, dodge: 0, hop: 0,
  turn: 2.6, walk: 2.5, roam: 11.6, shell: 0.15,                          // shell: the share of a blow that gets through the bell while it is down
  toll: { damage: 14, speed: 9.5, far: 25, high: 2.2, count: [3, 5], every: [1.3, 1.05] }, swat: { damage: 16, reach: 5.2, arc: 1.5, from: 5 }, spin: { damage: 18, speed: 8.5, time: 3.4, reach: 3.3, high: 4.2 },
  drop: { damage: 24, radius: 3.4, warn: 0.55, wave: 11 }, roar: { damage: 9, half: 0.5, speed: 17, far: 27 }, daze: 2.6, calls: [0.68, 0.36],
};
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const R = 2.45, H = 4.1, LIFT = 2.25, HANG = 8.4, G = 24, THIGH = 1.35, SHIN = 1.45;      // the bell, how high it stands off the floor, how high it hung, how fast it falls, and its legs
const DURATION = { Walk: 1, Wake: 1, Hit: 0.6, Land: 0.6, Taunt: 1.5, Idle: 1, Fly: 1, Perch: 1, Hop: 1, Swat: 1.1 };
const TREE = { chest: [null, 0, 0, 0], shell: ['chest', 0, 0, 0], head: ['chest', 0, 0, 1.15], mouth_socket: ['head', 0, -0.35, 0.75], ...Object.fromEntries([['L', 1], ['R', -1]].flatMap(([s, k]) => [[`arm${s}`, ['chest', k * 1.75, 0, 0.45]], [`fore${s}`, [`arm${s}`, 0, -1.55, 0]], [`leg${s}`, ['chest', k * 0.85, 0, 0]], [`shin${s}`, [`leg${s}`, 0, -THIGH, 0]], [`foot${s}`, [`shin${s}`, 0, -SHIN, 0]]])) };

function build() {
  const { put, metal, glass, merged } = forge(Object.keys(TREE)), M = (g, c, b, cut) => put(metal, g, c, b, cut);
  M(bell(R, H, 40), BRONZE, 'shell', wedge(9, 1.1)); for (const [y, t] of [[0.09, 0.02], [0.17, 0.012], [0.33, 0.012], [0.47, 0.012], [0.74, 0.014], [0.80, 0.014]]) for (const g of hoops(R, H, [[y, t]], 40)) M(g, y > 0.7 ? GREEN : GILT, 'shell', wedge(6));
  // twelve strokes round its waist that light up, saints' faces above them, and old green streaks
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28319, big = i % 3 === 0, at = (g, r, y, lean = 0) => g.rotateX(lean).translate(0, y, r).rotateY(a); put(glass, at(new THREE.BoxGeometry(big ? 0.20 : 0.10, 0.42, 0.06), R * 0.715, H * 0.40, -0.18), EMBER, 'shell'); M(at(new THREE.SphereGeometry(0.17, 10, 8).scale(0.85, 1.15, 0.5), R * 0.665, H * 0.60, -0.05), big ? GILT : OLD, 'shell'); M(at(new THREE.TorusGeometry(0.23, 0.035, 5, 16), R * 0.655, H * 0.61, -0.05), GILT, 'shell'); M(at(new THREE.ConeGeometry(0.17, 0.42, 4).scale(1, 1, 0.4), R * 0.80, H * 0.235, -0.35), GREEN, 'shell'); }
  // the crown, and what is left of the beam it hung from
  for (let i = 0; i < 4; i++) M(new THREE.TorusGeometry(0.46, 0.12, 7, 16).rotateY(i * Math.PI / 4).translate(0, H + 0.24, 0), OLD, 'shell'); M(new THREE.BoxGeometry(3.7, 0.62, 0.66).translate(0, H + 0.82, 0), [0.11, 0.055, 0.028], 'shell', along(0.8)); for (const x of [-1.5, -0.6, 0.6, 1.5]) M(new THREE.BoxGeometry(0.16, 0.7, 0.74).translate(x, H + 0.82, 0), IRON, 'shell'); for (const s of [-1, 1]) M(new THREE.CylinderGeometry(0.13, 0.13, 0.6, 8).rotateZ(Math.PI / 2).translate(s * 2.1, H + 0.82, 0), IRON, 'shell'); M(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateZ(0.3).translate(0.1, H + 1.5, 0), IRON, 'shell');
  put(glass, new THREE.CircleGeometry(R * 0.5, 24).rotateX(Math.PI / 2).translate(0, H * 0.6, 0), [0.75, 0.20, 0.03], 'shell', wedge(6));
  // the face that looks out from under the rim: an iron mask with a grille for a mouth
  M(new THREE.SphereGeometry(0.82, 20, 14).scale(1, 0.92, 0.85), IRON, 'head', wedge(5, 0.6)); M(lathe([[0.80, -0.05], [0.90, 0.05], [0.86, 0.22], [0.60, 0.56], [0, 0.74]], 20).scale(1, 1, 0.9), OLD, 'head', wedge(4)); M(new THREE.CylinderGeometry(0.05, 0.13, 0.46, 4).rotateY(Math.PI / 4).rotateX(-0.12).translate(0, 0.06, 0.72), OLD, 'head'); for (const s of [-1, 1]) { put(glass, new THREE.SphereGeometry(0.17, 12, 9).scale(1.25, 0.62, 0.6).rotateZ(s * 0.28).translate(s * 0.34, 0.12, 0.61), [2.4, 0.95, 0.18], 'head'); M(new THREE.BoxGeometry(0.56, 0.12, 0.24).rotateZ(s * 0.32).rotateY(s * 0.3).translate(s * 0.36, 0.30, 0.66), GILT, 'head'); M(new THREE.TorusGeometry(0.2, 0.05, 6, 16).rotateY(s * 1.2).translate(s * 0.78, 0.02, 0.1), GILT, 'head'); }
  put(glass, new THREE.BoxGeometry(0.78, 0.30, 0.1).translate(0, -0.40, 0.56), EMBER, 'head'); for (let i = 0; i < 7; i++) M(new THREE.BoxGeometry(0.06, 0.44, 0.08).rotateX(0.2).translate((i - 3) * 0.125, -0.40, 0.66 - Math.abs(i - 3) * 0.02), OLD, 'head'); for (const y of [-0.2, -0.6]) M(sweep([-0.48, -0.2, 0.2, 0.48].map((x) => v3(x, y, 0.70 - x * x * 0.4)), 0.055, v3(0, 1, 0), 6), GILT, 'head');
  for (const s of ['L', 'R']) {      // arms that end in clappers, and legs like the feet of a great lamp
    M(new THREE.SphereGeometry(0.42, 14, 10), GILT, `arm${s}`, wedge(3)); M(lathe([[0, 0.1], [0.27, 0], [0.33, -0.4], [0.24, -1.0], [0.2, -1.5], [0, -1.55]], 14), BRONZE, `arm${s}`, level(0.6)); for (const y of [-0.45, -1.05]) M(new THREE.TorusGeometry(y > -0.6 ? 0.34 : 0.25, 0.05, 6, 20).rotateX(Math.PI / 2).translate(0, y, 0), GILT, `arm${s}`); M(new THREE.SphereGeometry(0.29, 12, 9), IRON, `fore${s}`);
    M(lathe([[0, 0], [0.2, -0.1], [0.3, -0.5], [0.25, -1.1], [0.32, -1.35], [0, -1.4]], 14), OLD, `fore${s}`, level(0.6)); M(new THREE.SphereGeometry(0.62, 18, 13).scale(1, 0.95, 1).translate(0, -1.85, 0), BRONZE, `fore${s}`, wedge(5, 0.6)); M(new THREE.TorusGeometry(0.61, 0.07, 7, 28).rotateX(Math.PI / 2).translate(0, -1.85, 0), GILT, `fore${s}`, wedge(4)); M(new THREE.ConeGeometry(0.16, 0.34, 8).rotateX(Math.PI).translate(0, -2.55, 0), GILT, `fore${s}`);
    M(new THREE.SphereGeometry(0.42, 14, 10), IRON, `leg${s}`, wedge(3)); M(lathe([[0, 0.05], [0.36, -0.1], [0.40, -0.45], [0.27, -THIGH + 0.1], [0, -THIGH]], 14), BRONZE, `leg${s}`, level(0.5)); M(new THREE.SphereGeometry(0.32, 12, 9), GILT, `shin${s}`); M(lathe([[0, 0], [0.26, -0.1], [0.36, -0.55], [0.24, -1.1], [0.30, -SHIN + 0.05], [0, -SHIN]], 14), OLD, `shin${s}`, level(0.5)); M(lathe([[0, 0.16], [0.30, 0.14], [0.36, 0.0], [0.56, -0.08], [0.60, -0.2], [0, -0.2]], 16).scale(1, 1, 1.2).translate(0, 0.1, 0.1), GREEN, `foot${s}`, wedge(4)); M(new THREE.TorusGeometry(0.58, 0.06, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 1.2).translate(0, -0.04, 0.1), GILT, `foot${s}`);
  }
  return Object.assign(merged(), { roughness: 0.5 });
}

export class GreatBell extends Brass {
  kind = 'greatbell'; name = 'Great Bell';
  /** bats: those it calls for help. */
  constructor(world, bats = []) {
    const Z = middle(3); super(rig(build(), TREE), { ...GREATBELL, home: [0, Z] }, world); this.bats = bats; this.group.name = 'greatbell'; Object.assign(this.dur, DURATION); this.homeYaw = Math.PI; this.solid = [0, Z, 0, -1]; this.ball.radius = 9;
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2826, metalness: 0.8, roughness: 0.5 }), l = TOWER.frame.y - HANG - H - 1.1; this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, l, 8).translate(0, -l / 2, 0), iron); this.cable.position.set(0, TOWER.frame.y, Z); this.group.add(this.cable);
    const wall = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat = (f, side) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, blending: THREE.AdditiveBlending, uniforms: { r: { value: 1 }, k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 q; varying float far; void main(){ q=position; vec4 m=modelViewMatrix*vec4(position,1.); far=-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec3 q; varying float far; uniform float r,k,t; void main(){ ${f} }` });
    this.rings = Array.from({ length: 9 }, () => {      // a wall of sound as high as it has to be flown over, and the light it throws on the floor
      const g = new THREE.Group(), a = new THREE.Mesh(wall, mat('float y=q.y, a=atan(q.x,q.z), w=.5+.5*sin(y*30.-t*22.+sin(a*14.)*.7), top=smoothstep(.93,.97,y)*smoothstep(1.,.985,y); float e=(.16+.50*pow(w,3.))*(1.-y*.55)+top*1.5+exp(-y*9.)*.9; gl_FragColor=vec4(mix(vec3(2.,.70,.15),vec3(1.7,1.2,.6),y)*e*k*.5*smoothstep(1.,9.,far),1.);', THREE.DoubleSide)), b = new THREE.Mesh(disc, mat('float l=length(q.xz), d=(1.-l)*r; if(d<0.) discard; float a=atan(q.x,q.z); float e=smoothstep(0.,.1,d)*exp(-d*1.5)+.35*pow(.5+.5*cos(d*5.),6.)*exp(-d*.5); gl_FragColor=vec4(vec3(1.7,.62,.15)*e*k*.8,1.);', THREE.FrontSide));
      b.position.y = 0.06; g.add(a, b); for (const m of [a, b]) { m.frustumCulled = false; m.renderOrder = 3; } g.visible = false; this.group.add(g); return { g, a, b };
    });
    this.mark = new THREE.Mesh(disc, mat('float l=length(q.xz); if(l>1.) discard; float a=atan(q.x,q.z); float e=smoothstep(.90,.95,l)*smoothstep(1.,.97,l)+.4*smoothstep(.05,.0,abs(l-(1.-k)))+.15*l*l+.5*smoothstep(.70,.72,l)*smoothstep(.84,.82,l)*step(.62,fract(a*1.9099)); gl_FragColor=vec4(vec3(2.,.62,.12)*e*(.4+.6*k),1.);', THREE.FrontSide)); this.mark.position.y = 0.07; this.mark.visible = false; this.mark.frustumCulled = false; this.mark.renderOrder = 3; this.group.add(this.mark);
    this.waves = []; this.cries = []; this.risen = this.intro = false; this.made = true; this.may = () => true; this.seal(true); this.reset(); this.position.y = HANG; this.seal(true);
  }
  _plinth() {}

  reset() {
    if (!this.made) return; super.reset(); this.u.stone.value = 0; this.lift = this.goal = 0; this.lit = 0; this.flare = this.turnt = this.whirl = this.lean = this.tilted = this.shake = 0; this.swatT = null; this.stride = 0; this.called = 0; this.plan = ''; this.guard = 0; this.cries.length = 0; this.count = 0; this._pose(1 / 60, { position: this.position });
  }

  // ---------------------------------------------------------------- the same handles as the other bosses'
  get awake() { return !['statue', 'sway', 'crash', 'gone', 'dead'].includes(this.state); }
  get entering() { return this.intro; }
  get beaten() { return this.state === 'gone'; }
  rise() { if (this.risen) return; this.risen = this.intro = true; this.shown = 0; this.seal(false); this._go('sway'); }
  skip() { if (!this.intro) return; if (this.cable.visible) this._snap(); this.position.set(this.c.home[0], 0, this.c.home[1]); this.vel.set(0, 0, 0); this.lift = this.lit = 1; this.intro = false; this._stalk(0.8); }
  /** After the owl falls it waits in the middle, whole again. */
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this._still(); this.reset(); this.cable.visible = false; this._go('crouch'); }
  clear() { this._still(); this.risen = true; this.target.dead = 1e9; this.target.awake = false; this.root.visible = this.cable.visible = false; this._go('gone', null); }
  _still() { this.intro = false; this.waves.length = 0; for (const m of this.rings) m.g.visible = false; this.mark.visible = false; this.cries.length = 0; }
  _snap() { this.cable.visible = false; }

  /** Where the camera should be during its entrance: how much it counts (0..1), where it stands and what it looks at. */
  shot(hero, out) {
    const t = this.shown, [x, z] = this.c.home, side = hero.x > x ? 1 : -1, s = this.state, up = ['sway', 'crash'].includes(s), k = up ? 0 : smoothstep(t, 2.6, 4.2), b = s === 'clang' ? smoothstep(this.st, 0, 0.7) : 0;
    out.w = smoothstep(t, 0, 0.7) * (s === 'clang' ? 1 - smoothstep(this.st, 1.5, 2.1) : 1); const near = lerp(lerp(10.5, 6.6, k), 12.5, b), off = side * lerp(lerp(4.6, 1.5, k), 4.4, b);
    out.eye.set(x + off, lerp(lerp(1.3, 0.8, k), 2.6, b), z - near); out.look.set(x, this.position.y + lerp(up ? 2 : lerp(2, 1.7, k), 3, b), z); return out;
  }

  hurt(d, kind) {
    if (this.intro || !this.risen || ['sway', 'crash'].includes(this.state)) return; const shut = 1 - smoothstep(this.lift, 0.15, 0.6); if (shut > 0.5 && kind !== 'burn') this.rung = true;
    if (['toll', 'spin', 'leap', 'drop', 'daze', 'call', 'shut'].includes(this.state) || this.guard > 0) this.hurtSum = 0;
    const y = this.position.y; this.position.y = 0; super.hurt(d * lerp(this.state === 'daze' ? 1.5 : 1, this.c.shell, shut), kind); this.position.y = y; if (this.state === 'hit') this.guard = 5; this.shake = Math.max(this.shake, 0.4);
  }
  stun(s) { if (this.lift < 0.5 || ['leap', 'drop', 'crouch'].includes(this.state)) return false; const y = this.position.y; this.position.y = 0; const r = super.stun(s); this.position.y = y; if (r) this.swatT = null; return r; }
  _fall() { super._fall(); this._still(); for (const b of this.bats) if (b.target.dead <= 0) b._fall(); }

  // ---------------------------------------------------------------- behaviour
  update(dt, hero, fx, solids, camera) {
    this.guard -= dt; if (this.intro) this.shown += dt; super.update(dt, hero, fx, solids, camera); this._waves(dt, hero, fx); if (this.cries.length) this._carry(dt, hero, fx, solids);
    const warn = this.state === 'drop' && !this.done; this.mark.visible = warn; if (warn) { this.mark.position.x = this.position.x; this.mark.position.z = this.position.z; this.mark.scale.setScalar(this.c.drop.radius); this.mark.material.uniforms.k.value = clamp(this.st / this.c.drop.warn, 0, 1); }
  }

  _pick(flat, high) {
    const c = this.c, r = Math.random(), was = this.plan; if (this.called < c.calls.length && this.target.hp < c.hp * c.calls[this.called] && this.bats.some((b) => b.state === 'gone')) { this.called++; return (this.plan = 'call'); }
    const all = high > 3 ? [['clang', 0.42], ['leap', 0.33], ['toll', 0.25]] : flat < c.swat.from ? [['swat', 0.42], ['toll', 0.26], ['spin', 0.18], ['leap', 0.14]] : [['toll', 0.38], ['spin', 0.32], ['leap', 0.30]], can = all.filter(([n]) => n !== was); let sum = can.reduce((a, [, w]) => a + w, 0) * r; for (const [n, w] of can) if ((sum -= w) <= 0) return (this.plan = n); return (this.plan = can[0][0]);
  }

  _act(dt, o) {
    const { hero, fx, h, p, dx, dz, flat, off, alive } = o, c = this.c, s = this.state, st = this.st, v = this.vel, F = this.fierce ? 1 : 0;
    this.goal = ['statue', 'sway', 'crash', 'crouch', 'toll', 'shut', 'leap', 'drop', 'call'].includes(s) ? 0 : s === 'spin' ? 0.42 : 1; if (s === 'drop' && this.done && st - this.down > 0.7) this.goal = 1; if (s === 'leap' && st < 0.7) this.goal = 0.25;
    if (s === 'statue') return [0, 0];
    if (s === 'sway') {
      this.lean = 0.05 * Math.sin(st * 3.4) * (1 + st); fx.kick = Math.max(fx.kick, 0.1); if (Math.random() < 0.5) fx.sparks.add(p.x + rand(0.4), TOWER.frame.y - 0.6, p.z + rand(0.4), rand(1), -1, rand(1), 0.6, 0.05, this.K.hot, this.K.cool, { rise: -9 });
      if (st > 1.7) { this._snap(); v.set(0, 0, 0); this._go('crash'); } return [0, 0];
    }
    if (s === 'crash') { this.lean = damp(this.lean, 0, 4, dt); if (!this.done) { v.y -= G * dt; p.y += v.y * dt; if (p.y <= 0) { p.y = 0; v.set(0, 0, 0); this.done = true; this.down = st; this._thud(fx); this._wave(p, 16, 0); } } else if (st > this.down + 1.2) this._go('rouse'); return [0, 0]; }
    if (s === 'crouch') { if (st > 0.9 && alive && flat < 16) this._go('rouse'); return [0, 0]; }
    if (s === 'rouse') { this.lit = smoothstep(st, 0, 0.6); this.goal = st > 0.75 ? 1 : 0; if (st > 0.75 && !this.done) { this.done = true; this.shake = 1; this._dust(fx, 40); } if (st > 2) { if (this.intro) this._go('clang'); else this._stalk(0.5); } return [0, 0]; }
    if (s === 'stalk') {
      this.lit = 1; this.think -= dt; if (!alive) return [c.turn, 0]; const high = h.y;
      if (this.think < 0 && (Math.abs(off) < 0.7 || flat < 3.4)) { const n = this._pick(flat, high); if (n === 'swat') { this.swatT = Math.random() < 0.5 ? 1 : -1; this.combo = F + (Math.random() < 0.5 ? 1 : 0); this._go('swat', 'Swat'); } else if (n === 'toll') { this.count = c.toll.count[F]; this._go('shut'); } else { this.bit = false; this._go(n, 'Idle'); } return [c.turn, 0]; }
      const gap = flat - c.near; return [c.turn, Math.abs(off) < 1.2 ? clamp(gap * 1.4, -1.2, c.walk * (1 + 0.35 * F)) : 0];
    }
    if (s === 'swat') {
      const k = st / DURATION.Swat; if (!this.done && k > 0.46) { this.done = true; this._dust(fx, 12); if (this._strike(hero, fx, c.swat.damage, () => flat < c.swat.reach && Math.abs(off) < c.swat.arc && h.y < 3.4)) hero.knock.multiplyScalar(1.6); }
      if (k >= 1) { if (this.combo-- > 0 && flat < c.swat.reach + 1) { this.swatT *= -1; this._go('swat', 'Swat'); } else { this.swatT = null; this._stalk(0.9 + 0.5 * Math.random()); } } return [k < 0.4 ? 3.4 : 0.3, k > 0.3 && k < 0.5 ? clamp((flat - 3) * 2, 0, 5) : 0];
    }
    if (s === 'shut') { this.flare = Math.max(this.flare, st / 0.9); if (st > 0.95) this._toll(fx); return [0, 0]; }
    if (s === 'toll') { this.flare = Math.max(this.flare, st / c.toll.every[F]); if (st > c.toll.every[F]) { if (--this.count > 0 && alive) this._toll(fx); else this._stalk(1.5); } return [0, 0]; }      // it needs a while to get up: the moment to strike
    if (s === 'spin') {
      const wind = 0.8, t = st - wind; this.whirl = t < 0 ? st * 5 : Math.min(17, 5 + t * 16) * (1 - smoothstep(t, c.spin.time - 0.4, c.spin.time) * 0.6); if (t < 0) { v.set(0, 0, 0); return [4, 0]; }
      const go = c.spin.speed * (1 + 0.2 * F) * Math.min(1, t * 1.6), l = flat || 1, k = 1 - Math.exp(-(1.5 + 0.5 * F) * dt); v.x += (dx / l * go - v.x) * k; v.z += (dz / l * go - v.z) * k; p.x += v.x * dt; p.z += v.z * dt; this._dust(fx, 3); if (Math.random() < 0.6) { const a = Math.random() * 6.283; fx.sparks.add(p.x + Math.cos(a) * R, 0.4, p.z + Math.sin(a) * R, -Math.sin(a) * 6, 1.5, Math.cos(a) * 6, 0.4, 0.06, this.K.hot, this.K.cool, { rise: -7 }); }
      for (const [q, n] of [[p.x - c.home[0], 'x'], [p.z - c.home[1], 'z']]) if (Math.abs(q) > c.roam - 0.1 && Math.sign(v[n]) === Math.sign(q)) { v[n] *= -0.8; fx.kick = Math.max(fx.kick, 0.7); this.landed = true; }
      if (flat < c.spin.reach && h.y < c.spin.high && this._strike(hero, fx, c.spin.damage, () => true)) hero.knock.multiplyScalar(1.8); if (t > c.spin.time || !alive) { this.whirl = 0; v.set(0, 0, 0); this.hurtSum = 0; this._go('daze'); } return [0, 0];
    }
    if (s === 'daze') { this.lit = 0.55; this.lean = 0.10 * Math.sin(st * 4) * (1 - st / c.daze); this.turnt = 0.14 * Math.sin(st * 3.1); if (st > c.daze) { this.lean = this.turnt = 0; this._stalk(0.3); } return [0, 0]; }
    if (s === 'leap') {                                                   // up over the owl, wherever it is
      if (st < 0.7) { this.shake = 0.5; return [4, 0]; } if (!this.done) { this.done = true; this._dust(fx, 50); fx.kick = Math.max(fx.kick, 0.8); this.landed = true; }
      const top = clamp(h.y + 4.5, 8.5, 17), k = 1 - Math.exp(-3.4 * dt), lead = 0.25; p.y += (top - p.y) * (1 - Math.exp(-5 * dt)); p.x += (h.x + Math.sin(hero.heading) * hero.speed * lead - p.x) * k; p.z += (h.z + Math.cos(hero.heading) * hero.speed * lead - p.z) * k; if (st > 2.0 - 0.25 * F) { v.set(0, 0, 0); this.bit = false; this._go('drop'); } return [0, 0];
    }
    if (s === 'drop') {
      if (!this.done) {
        if (st < c.drop.warn) { this.shake = 0.6; return [0, 0]; } v.y -= G * 1.8 * dt; p.y += v.y * dt; if (!this.bit && Math.hypot(h.x - p.x, h.z - p.z) < R + 0.3 && h.y + 1.8 > p.y && h.y > 1) { this.bit = true; if (this._strike(hero, fx, c.drop.damage, () => true)) hero.plummet(); }
        if (p.y <= 0) { p.y = 0; v.set(0, 0, 0); this.done = true; this.down = st; this._thud(fx); this._strike(hero, fx, c.drop.damage, () => Math.hypot(h.x - p.x, h.z - p.z) < c.drop.radius && h.y < 2.5); this._wave(p, F ? 22 : c.drop.wave, c.toll.damage); } return [0, 0];
      }
      if (st > this.down + 1.5) this._stalk(1.1); return [0, 0];
    }
    if (s === 'clang') {                                                  // leans back, and rings at whoever is in the air
      const t0 = 1.0; this.lean = -0.30 * smoothstep(st, 0, t0) + 0.42 * smoothstep(st, t0, t0 + 0.12) - 0.12 * smoothstep(st, t0 + 0.5, t0 + 1); this.flare = Math.max(this.flare, st < t0 ? st / t0 : 0);
      if (!this.done && st > t0) { this.done = true; this.shake = 1; this.roared = true; fx.kick = Math.max(fx.kick, 1.1); const at = this.at('mouth_socket', this._v[0]).clone(), d = this._v[1].copy(h); d.y += 1.1; d.sub(at).normalize(); fx.cries.add(at, d, c.roar.half, c.roar.speed, c.roar.far, [1.0, 0.66, 0.28]); if (!this.intro) this.cries.push({ p: at, dir: d.clone(), r: 0.4, hit: false }); }
      if (st > t0 + 1.1) { this.lean = 0; if (this.intro) { this.intro = false; this._stalk(1); } else this._stalk(0.8); } return [st < t0 - 0.15 ? 4 : 0, 0];
    }
    if (s === 'call') {
      this.flare = Math.max(this.flare, 0.8); if (!this.done && st > 0.9) { this.done = true; this._toll(fx, true); const n = this.called === 1 ? 2 : 3, free = this.bats.filter((b) => b.state === 'gone' && !b.broken).slice(0, n); free.forEach((b, i) => { const a = i * 2.4 + this.t; b.call(c.home[0] + Math.sin(a) * 15, 9 + i * 1.5, c.home[1] + Math.cos(a) * 15); }); }
      if (st > 1.8) this._stalk(1.2); return [0, 0];
    }
    if (s === 'hit') { this.swatT = null; if (st > DURATION.Hit) this._stalk(0.5); return [0, 0]; }
    if (s === 'dead') { this.flare = 1; this.shake = 1; this.lean = 0.08 * Math.sin(st * 30) * smoothstep(st, 0.2, c.end); if (Math.random() < 0.6) this._dust(fx, 3); fx.kick = Math.max(fx.kick, 0.3); if (st > c.end) { this._shatter(fx); for (let i = 0; i < 2; i++) this._shatter(fx); this._thud(fx, 0.6); this._wave(this.position, 26, 0); this._go('gone', null); } return [0, 0]; }
    return [0, 0];
  }

  _stalk(wait) { this.think = wait * this.haste; this.whirl = 0; this._go('stalk', 'Idle'); }
  /** One stroke. Each is a new start of the same state, so that whoever listens hears every one. */
  _toll(fx, mild) { if (!mild) this._go('toll'); this.shake = 1; this.flare = 1; fx.kick = Math.max(fx.kick, 0.7); this.landed = true; this._wave(this.position, this.c.toll.far, this.c.toll.damage); }
  _thud(fx, k = 1) {
    const p = this.position; fx.kick = Math.max(fx.kick, 1.5 * k); this.landed = true; this.shake = 1; this.struck = true; this._dust(fx, 70); for (let i = 0; i < 90 * fx.rich; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 7; fx.sparks.add(p.x + Math.cos(a) * R, 0.2, p.z + Math.sin(a) * R, Math.cos(a) * v, 1 + Math.random() * 5, Math.sin(a) * v, 0.4 + Math.random() * 0.7, 0.07, this.K.hot, this.K.cool, { rise: -9, drag: 0.8 }); }
  }

  _wave(at, far, damage) { const m = this.rings.find((q) => !this.waves.some((w) => w.m === q)); if (m) this.waves.push({ m, x: at.x, z: at.z, r: 2.2, far, damage, hit: !damage }); }
  _waves(dt, hero, fx) {
    const c = this.c.toll, h = hero.position;
    for (const w of this.waves) {
      const was = w.r; w.r += c.speed * (this.fierce ? 1.15 : 1) * dt; const k = 1 - smoothstep(w.r, w.far * 0.7, w.far), d = Math.hypot(h.x - w.x, h.z - w.z); w.m.g.visible = w.r < w.far; w.m.g.position.set(w.x, 0, w.z); w.m.a.scale.set(w.r, w.damage ? c.high : 0.7, w.r); w.m.b.scale.set(w.r, 1, w.r); for (const q of [w.m.a, w.m.b]) { const u = q.material.uniforms; u.r.value = w.r; u.t.value = this.t; u.k.value = k; }
      if (!w.hit && d > was - 0.35 && d < w.r + 0.3 && w.r < w.far && h.y < c.high - 0.15) w.hit = this._strike(hero, fx, w.damage, () => true, this._v[4].set(w.x, 0, w.z)) || !!hero.dash;
    }
    if (this.waves.some((w) => w.r >= w.far)) this.waves = this.waves.filter((w) => w.r < w.far || ((w.m.g.visible = false)));
  }

  _move(dt, { turn, want, off, h, alive, solids }) {
    const p = this.position, c = this.c, [x, z] = c.home; if (turn) this.heading = wrap(this.heading + clamp(off, -1, 1) * (1 - Math.exp(-turn * dt))); this.speed = damp(this.speed, want, 5, dt);
    if (this.awake && this.state !== 'dead') {
      if (!['leap', 'drop', 'spin'].includes(this.state)) { p.x += Math.sin(this.heading) * this.speed * dt; p.z += Math.cos(this.heading) * this.speed * dt; }
      p.x = clamp(p.x, x - c.roam, x + c.roam); p.z = clamp(p.z, z - c.roam, z + c.roam); if (p.y < 1) solids.resolve(p, { r: 1.9, h: 5, skip: this.solid });
      const a = h.x - p.x, b = h.z - p.z, l = Math.hypot(a, b); if (alive && h.y < p.y + H + 0.6 + LIFT * this.lift && h.y + 1.8 > p.y && l < c.body && l > 0) { h.x = p.x + a / l * c.body; h.z = p.z + b / l * c.body; solids.resolve(h); }
    }
    this.root.rotation.set(0, this.heading, 0); this.lastYaw = this.heading;
  }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, s = this.state, st = this.st, up = this.lift = damp(this.lift, this.goal, this.goal > this.lift ? 6 : 11, dt), y = LIFT * up; this.flare = Math.max(0, this.flare - 1.8 * dt); this.shake = Math.max(0, this.shake - 1.4 * dt); this.turnt = damp(this.turnt, 0, 2, dt); if (!['sway', 'daze', 'clang', 'dead', 'crash'].includes(s)) this.lean = damp(this.lean, 0, 6, dt);
    const step = this.speed * dt; this.stride += step * 1.05; const far = Math.min(1, Math.abs(this.speed) / 1.5), bob = 0.10 * Math.abs(Math.sin(this.stride)) * far + 0.05 * Math.sin(this.t * 2) * up, air = s === 'leap' && this.done, tremble = this.shake * 0.035 * Math.sin(this.t * 70), tuck = smoothstep(up, 0.02, 0.5);
    if (Math.floor(this.stride / Math.PI) !== this.trod) { this.trod = Math.floor(this.stride / Math.PI); this.clock.Walk += 0.5; }
    if (this.whirl) this.spun = (this.spun ?? 0) + this.whirl * dt; else this.spun = damp(wrap(this.spun ?? 0), 0, 6, dt); B.chest.rotation.set(0, this.spun + this.turnt, 0); B.chest.position.y = 0;
    B.shell.position.set(0, y + bob + (s === 'hit' ? 0.15 : 0), 0); B.shell.rotation.set(this.lean + tremble + (s === 'hit' ? -0.16 * Math.sin(Math.min(1, st / 0.5) * Math.PI) : 0) - 0.04 * up, 0, tremble * 0.8 + 0.05 * Math.sin(this.stride) * far);
    B.head.position.set(0, y - 0.32 + bob * 0.6, 1.25 * tuck); B.head.scale.setScalar(tuck * 1.3 + 1e-3); B.head.rotation.set(this.lean * 0.9 + 0.06, 0, 0);
    for (const [k, S] of [[1, 'L'], [-1, 'R']]) {
      const leg = B[`leg${S}`], shin = B[`shin${S}`], foot = B[`foot${S}`], phase = Math.sin(this.stride + (k > 0 ? 0 : Math.PI)), raise = Math.max(0, Math.cos(this.stride + (k > 0 ? 0 : Math.PI))) * far, hip = y + 0.5 * up, fz = phase * 0.7 * far, fy = 0.12 + raise * 0.45 + (air ? 0 : 0), d = clamp(Math.hypot(hip - fy, fz), 0.5, THIGH + SHIN - 0.03), a = Math.atan2(fz, hip - fy), A = Math.acos(clamp((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d), -1, 1)), K = Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN), -1, 1));
      leg.position.set(k * lerp(0.6, 0.95, up), hip, 0); leg.rotation.set(-a - A, 0, 0); shin.rotation.set(Math.PI - K, 0, 0); foot.rotation.set(a + A - (Math.PI - K), 0, 0); leg.scale.setScalar(tuck + 1e-3);
      // arms hang ready, sweep, or are flung out by the spin
      const arm = B[`arm${S}`], fore = B[`fore${S}`]; arm.scale.setScalar(tuck + 1e-3); arm.position.set(k * lerp(0.9, 1.72, tuck), y + 0.25 + bob, 0.45 * tuck); let ax = -0.75 + 0.25 * phase * far, az = k * 0.55, el = -0.85, ay = 0;
      if (s === 'spin') { ax = 0; az = k * lerp(0.7, 1.45, Math.min(1, st)); el = -0.1; } else if (s === 'clang') { const q = smoothstep(st, 0, 0.9) - smoothstep(st, 1.0, 1.15); ax = -0.9 - 0.7 * q; az = k * (0.6 + 0.7 * q); } else if (s === 'daze') { ax = -0.2; az = k * 0.35; el = -0.2; } else if (s === 'rouse') { ax = -0.9; az = k * lerp(0.4, 0.8, smoothstep(st, 0.8, 1.6)); }
      if (s === 'swat' && this.swatT === k) { const q = st / DURATION.Swat, back = smoothstep(q, 0, 0.32), hit = smoothstep(q, 0.36, 0.52), rest = smoothstep(q, 0.7, 1); ax = lerp(lerp(-0.75, -1.35, back), -0.75, rest); ay = k * lerp(lerp(0, 1.25, back) - 2.5 * hit, 0, rest); az = k * lerp(0.35, 0.55, rest); el = lerp(lerp(-0.85, -0.25, back), -0.85, rest); this.turnt = damp(this.turnt, k * (0.5 * back - 1.1 * hit) * (1 - rest), 14, dt); }
      const q = 1 - Math.exp(-14 * dt); arm.rotation.order = 'YXZ'; arm.rotation.x += (ax - arm.rotation.x) * q; arm.rotation.y += (ay - arm.rotation.y) * q; arm.rotation.z += (az - arm.rotation.z) * q; fore.rotation.x += (el - fore.rotation.x) * q;
    }
    this.root.updateMatrixWorld(true); this.target.pos.set(this.position.x, this.position.y + lerp(1.9, 3.1, up), this.position.z); const life = this.lit * (0.8 + 0.1 * Math.sin(this.t * 7) + 1.1 * this.flare); this.glow.emissiveIntensity = Math.max(0.03, life); this.u.fire.value = life * up;
    if (s === 'sway') this.cable.rotation.z = this.lean * 0.3;
  }
}

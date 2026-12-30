import * as THREE from 'three';
import { KINDS } from './effects.js';

/**
 * The tutorial: a dozen short lessons played with the real controls, at the start of whichever level the owl is in, on three straw dummies.
 * The level's own enemies are left out of it while it runs, and the owl is put back exactly where he was afterwards.
 */

// what each control is called on the device in hand
export const NAMES = {
  xbox: { move: 'Left stick', look: 'Right stick', flick: 'Right stick', jump: 'A', glide: 'Click left stick', dash: 'X', focus: 'Y', L: 'LT', R: 'RT', LR: 'LT + RT', fire: 'LB', bolt: 'RB', both: 'LB + RB', swoop: 'B', pause: 'Menu' },
  ps: { move: 'Left stick', look: 'Right stick', flick: 'Right stick', jump: '✕', glide: 'Click left stick', dash: '□', focus: '△', L: 'L2', R: 'R2', LR: 'L2 + R2', fire: 'L1', bolt: 'R1', both: 'L1 + R1', swoop: '○', pause: 'Options' },
  nintendo: { move: 'Left stick', look: 'Right stick', flick: 'Right stick', jump: 'B', glide: 'Click left stick', dash: 'Y', focus: 'X', L: 'ZL', R: 'ZR', LR: 'ZL + ZR', fire: 'L', bolt: 'R', both: 'L + R', swoop: 'A', pause: '+' },
  keyboard: { move: 'WASD', look: 'Mouse drag', flick: 'Tab', jump: 'Space', glide: 'T', dash: 'Q', focus: 'V', L: 'F', R: 'G', LR: 'F + G', fire: '1', bolt: '2', both: '3', swoop: 'E', pause: 'Esc' },
  touch: { move: 'Drag on the left', look: 'Drag on the right', flick: 'Swipe on the right', jump: 'Jump / fly', glide: 'Glide', dash: 'Dash', focus: 'Camera on target', L: 'Fire', R: 'Bolt', LR: 'Fire + Bolt', fire: 'Fire sweep', bolt: 'Call bolt', both: 'Double blast', swoop: 'Blast off / swoop', pause: 'Pause' },
};

// ---------------------------------------------------------------- the lessons
// task: [control, what to do, how much of it was done this frame (g: { hero, input, fx, dt, was }), how much is needed (1), whether to show a count]
const LESSONS = [
  { title: 'Getting around', note: 'Push gently to walk, all the way to run.', tasks: [
    ['move', 'Move', ({ input, dt }) => (Math.hypot(input.move.x, input.move.y) > 0.3 ? dt : 0), 1.5],
    ['look', 'Look around', ({ input }) => Math.hypot(input.look.x, input.look.y), 2.2],
  ] },
  { title: 'Jumping and flying', note: 'Let go of the button to hover where you are. Flying costs nothing.', tasks: [
    ['jump', 'Jump', ({ hero, was }) => +(was.grounded && !hero.grounded)],
    ['jump', 'Hold to fly up', ({ hero, dt }) => (hero.flying && hero.jumpHeld > 0.2 ? dt : 0), 0.8],
    ['glide', 'Glide while in the air', ({ hero, dt }) => (hero.gliding ? dt : 0), 0.6],
    ['jump', 'Double-tap in the air to drop', ({ hero, was }) => +(was.aloft && !hero.flying && !hero.gliding && hero.noFly && !hero.swoop && !hero.grounded)],
  ] },
  { title: 'Dashing', note: 'Each dash uses a quarter of the purple bar, which soon fills up again. Nothing can hit you while you dash.', tasks: [
    ['dash', 'Dash, with a direction held', ({ hero, was }) => +(!!hero.dash && hero.dash !== was.dash), 3, true],
  ] },
  { title: 'Keeping an eye on a target', note: 'Attacks go for the target with the ring round it. The same button gives the camera back.', tasks: [
    ['focus', 'Turn the camera to a target', ({ fx }) => +!!fx.focus],
    ['flick', 'Flick sideways to change target', ({ fx, was }) => +(!!fx.focus && !!was.focus && fx.focus !== was.focus)],
  ] },
  { title: 'Fire and lightning', note: 'Fire sets enemies burning. Lightning leaps on to others close by. Each has six quick shots, then needs three seconds. Rest it for one second before the sixth and all six are back.', tasks: [
    ['L', 'Tap to throw fire', ({ hero }) => +(hero.fired === 'fire')],
    ['R', 'Tap to throw lightning', ({ hero }) => +(hero.fired === 'bolt')],
  ] },
  { title: 'Charging', note: 'Hold until the ring round the button on the display is full, then let go. Almost every attack can be charged.', touch: 'Hold for about a second and a half, then let go. Almost every attack can be charged.', tasks: [
    ['L', 'Hold, then let go: charged fire', ({ hero }) => +(hero.fired === 'fire' && hero.aim.L.power > 0.95)],
    ['R', 'Hold, then let go: charged lightning', ({ hero }) => +(hero.fired === 'bolt' && hero.aim.R.power > 0.95)],
  ] },
  { title: 'The purple shot', note: 'Fire and lightning together turn purple, and purple stuns.', tasks: [
    ['LR', 'Hold both until they turn purple, then let go', ({ hero }) => +(hero.fired === 'both')],
  ] },
  { title: 'Sweep and strike', note: 'Walk up to the dummies first: these do not reach as far, and need a few seconds before you can use them again.', touch: 'Walk up to the dummies first: these do not reach as far. The buttons fill up as they get ready again.', tasks: [
    ['fire', 'Sweep fire at everything in front', ({ hero }) => +(hero.burstFired === 'fire')],
    ['bolt', 'Call lightning down on the target', ({ hero }) => +(hero.burstFired === 'bolt')],
  ] },
  { title: 'The double blast', note: 'Hold it for longer and it turns purple. You are burning! Burning, poison and bleeding stop you healing, and a boss’s never wear off by themselves.', start: ({ hero }) => hero.ails.add('burn', true), tasks: [
    ['both', 'Clear it, and hit everything around you', ({ hero }) => +(hero.burstFired === 'both')],
  ] },
  { title: 'Blasting off', note: 'The quickest way out of trouble. The ground you leave keeps burning.', tasks: [
    ['swoop', 'Standing on the ground, tap to blast off', ({ hero }) => +!!hero.launched],
    ['swoop', 'Hold until it turns purple, then let go', ({ hero }) => +(hero.launched === 'both')],
  ] },
  { title: 'Slamming down', note: 'Get into the air first. You hover for as long as you hold the button.', tasks: [
    ['swoop', 'In the air, tap to slam down', ({ hero }) => +!!hero.smashed],
    ['swoop', 'Hold until it turns purple, then let go', ({ hero }) => +(hero.smashed === 'both')],
  ] },
];

// ---------------------------------------------------------------- something to hit
/** A sack of straw on a post. It rocks, flashes and never breaks. */
class Dummy {
  constructor(x, z) {
    const g = this.group = new THREE.Group(), mat = (color, roughness = 0.95) => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.5 }), sack = mat(0xa8854f), wood = mat(0x4b3220, 0.8), iron = mat(0x33363d, 0.5), red = mat(0x9c2a1c), pale = mat(0xd9c9a0);
    const add = (geo, m, px, py, pz, to = this.body) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    this.body = new THREE.Group(); g.add(this.body); g.position.set(x, 0, z);
    add(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 12), iron, 0, 0.07, 0, g);
    add(new THREE.CylinderGeometry(0.07, 0.08, 1.0, 8), wood, 0, 0.55, 0);
    add(new THREE.CapsuleGeometry(0.31, 0.52, 6, 16), sack, 0, 1.22, 0);
    for (const y of [0.98, 1.44]) add(new THREE.TorusGeometry(0.315, 0.028, 6, 20).rotateX(Math.PI / 2), wood, 0, y, 0);
    add(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 8).rotateZ(Math.PI / 2), wood, 0, 1.56, 0); for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.12, 12, 8), sack, 0.66 * s, 1.56, 0);
    add(new THREE.SphereGeometry(0.22, 16, 12), sack, 0, 1.98, 0); add(new THREE.TorusGeometry(0.13, 0.025, 6, 16).rotateX(Math.PI / 2), wood, 0, 1.79, 0);
    [[0.23, red], [0.16, pale], [0.09, red]].forEach(([r, m], i) => add(new THREE.CylinderGeometry(r, r, 0.03, 24).rotateX(Math.PI / 2), m, 0, 1.22, -0.315 - 0.012 * i));      // faces the owl
    this.sack = sack; this.lean = new THREE.Vector2(); this.push = new THREE.Vector2(); this.solid = [x, z, 0.95, 2]; this.from = null;
    this.target = { pos: new THREE.Vector3(x, 1.3, z), size: 0.55, dead: 0, awake: true, boss: false, hp: 1, onHurt: (d, kind) => this._hit(d, kind), onStun: () => true };
  }

  _hit(d, kind) {
    const p = this.group.position, f = this.from ?? p, x = p.x - f.x, z = p.z - f.z, l = Math.hypot(x, z) || 1, k = kind === 'burn' ? 0.3 : 2 + Math.min(4, d * 0.5); this.push.x += x / l * k; this.push.y += z / l * k;
    this.sack.emissive.fromArray((KINDS[kind] ?? KINDS.fire).hot).multiplyScalar(0.35); this.glow = 1;
  }

  update(dt, hero) {
    this.from = hero.position; const { lean: a, push: v } = this;
    for (const k of ['x', 'y']) { v[k] += (-90 * a[k] - 5 * v[k]) * dt; a[k] = THREE.MathUtils.clamp(a[k] + v[k] * dt, -0.6, 0.6); }
    this.body.rotation.set(a.y, 0, -a.x); this.glow = Math.max(0, (this.glow ?? 0) - dt * 4); this.sack.emissiveIntensity = this.glow;
  }
}

// ---------------------------------------------------------------- running it
const SPOT = 3.5, FAR = 14.5, NEAR = 7.5;                                 // metres from the level's entrance to the owl, which leaves room behind him for the camera, and from him to the dummies: as far as the level allows, between these two
const SPREAD = [[0, 0], [-3, -1], [3, -1]];                               // the dummies, round the middle one
const PAUSE = 1.2;                                                        // seconds to enjoy the ticks before the next lesson
const HERO = ['hp', 'stamina', 'shots', 'eased', 'wait', 'waitOf', 'heading', 'base', 'vy', 'grounded', 'flying', 'gliding', 'noFly', 'down', 'hurtT', 'rested'];

export class Tutorial {
  /** el: the card the lessons are shown on. game: { hero, fx, world, scene, scenes, cam }. */
  constructor(el, game) { this.el = el; this.game = game; this.on = false; this.names = NAMES.keyboard; }

  /** Call when the player picks up another device. */
  label(names) { this.names = names; if (this.on) this._write(); }

  /** enemies: everyone in the level. Those awake, or standing where the lessons are, are put away until the end. */
  begin(enemies) {
    const { hero, fx, world, scene, scenes, cam } = this.game, [x, z] = [world.start[0], world.start[1] + SPOT]; this.on = true;
    // the game as it stands, to go back to
    this.kept = { hero: Object.fromEntries(HERO.map((k) => [k, hero[k]])), at: hero.position.clone(), ails: hero.ails.on, cam: { ...cam }, focus: fx.focus, targets: fx.targets, burning: fx.ails.on, scene: scenes.now, film: document.body.classList.contains('film'), hidden: [], solids: [] };
    this.ahead = this._room(x, z); const edge = z + this.ahead + 4;
    for (const e of enemies) if (e?.group.visible && (e.target.awake || e.shots?.length || (e.position && e.position.y < 3 && e.position.z < edge))) { e.group.visible = false; this.kept.hidden.push(e); const i = world.solids.indexOf(e.solid); if (i >= 0) this.kept.solids.push(...world.solids.splice(i, 1)); }
    scenes.now = null; document.body.classList.remove('film'); hero.ails.on = {}; fx.ails.on = new Map(); fx.focus = fx.locked = null;
    this.dummies = SPREAD.map(([a, b]) => new Dummy(x + a, z + this.ahead + b)); fx.targets = this.dummies.map((d) => d.target);
    for (const d of this.dummies) { scene.add(d.group); d.solid.alive = true; world.solids.push(d.solid); }
    this._place([x, z]); Object.assign(cam, { yaw: 0, pitch: 0.16, portrait: 0, blend: 0, focus: false, manual: false, re: 0 });
    document.body.classList.add('lesson'); this.el.hidden = false; this.i = -1; this._next();
  }

  /** How far off the dummies can be, with an open floor for each and nothing but enemies between them and the owl. */
  _room(x, z) {
    const { solids } = this.game.world, eye = new THREE.Vector3(x, 1.5, z), p = new THREE.Vector3(), q = new THREE.Vector3(), rest = solids.filter((s) => s.alive);
    for (const s of rest) solids.splice(solids.indexOf(s), 1);
    const open = (a, b) => { p.set(x + a, 0.05, z + b); q.copy(p); solids.resolve(q, { r: 0.6, h: 2.1 }); return p.distanceTo(q) < 0.02 && solids.ground(p.x, p.z, 1) < 0.05 && solids.sight(eye, q.set(p.x, 1.3, p.z), 0.1) > 0.99; };
    let d = FAR; while (d > NEAR && !SPREAD.every(([a, b]) => open(a, d + b))) d -= 0.5;
    solids.push(...rest); return Math.max(d, NEAR);
  }

  /** Puts everything back. */
  end() {
    if (!this.on) return; const { hero, fx, world, scene, scenes, cam } = this.game, k = this.kept; this.on = false; this.kept = null;
    for (const d of this.dummies) { scene.remove(d.group); d.group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); world.solids.splice(world.solids.indexOf(d.solid), 1); }
    fx.targets = k.targets; for (const e of k.hidden) e.group.visible = true; world.solids.push(...k.solids);
    this._place([k.at.x, k.at.z]); hero.position.copy(k.at); Object.assign(hero, k.hero); hero.ails.on = k.ails; fx.ails.on = k.burning; fx.focus = k.focus; Object.assign(cam, k.cam, { init: false, y: undefined, shake: 0 });
    scenes.now = k.scene; document.body.classList.toggle('film', k.film); document.body.classList.remove('lesson'); this.el.hidden = true;
  }

  /** The owl at rest in one spot, with nothing of his still in the air. */
  _place(at) { const { hero, fx, cam } = this.game; hero.halt(); hero.revive(at); fx.clear(); cam.init = false; }

  skip() { if (this.i < LESSONS.length) this._next(); }

  _next() {
    this.i++; this.t = 0; this.done = 0; const { hero } = this.game, l = this.lesson = LESSONS[this.i]; hero.ails.clear(); hero._fresh(); this.was = this._now();
    this.got = l ? l.tasks.map(() => 0) : []; l?.start?.(this.game); this._write();
  }

  _now() { const { hero, fx } = this.game; return { grounded: hero.grounded, aloft: hero.flying || hero.gliding, dash: hero.dash, focus: fx.focus }; }

  _write() {
    const l = this.lesson, n = LESSONS.length, q = (s) => this.el.querySelector(s), touch = this.names === NAMES.touch;
    q('small').textContent = l ? `Lesson ${this.i + 1} of ${n}` : 'Tutorial'; q('h2').textContent = l ? l.title : 'You are ready'; q('p').textContent = l ? (touch && l.touch) || l.note : 'That is everything the owl can do.';
    q('ul').replaceChildren(...(l?.tasks ?? []).map(([key, text, , need = 1, count], i) => {
      const li = document.createElement('li'), k = document.createElement('kbd'), s = document.createElement('span'), full = this.got[i] >= need; k.textContent = this.names[key]; s.textContent = count ? `${text} (${Math.min(this.got[i], need)} of ${need})` : text; li.classList.toggle('done', full); if (full) li.setAttribute('aria-label', `${text}: done`); li.append(k, s); return li;
    }));
    q('footer').hidden = !l; q('footer kbd').textContent = this.names.pause;
  }

  /** Call once a frame after the owl has moved and let fly. Returns 'task' or 'lesson' when one is completed, and 'over' at the very end. */
  update(dt, input) {
    const { hero, fx, world, cam } = this.game; for (const d of this.dummies) d.update(dt, hero);
    hero.hp = Math.max(hero.hp, 45); hero.position.z = THREE.MathUtils.clamp(hero.position.z, world.start[1] + 1.5, world.start[1] + SPOT + this.ahead + 4);      // he cannot fall, or wander off
    if (!this.lesson) { this.t += dt; return this.t > 2.4 ? 'over' : null; }
    if (this.done) { this.t += dt; if (this.t > PAUSE && (hero.grounded || this.t > PAUSE + 1)) this._next(); return null; }
    const g = { hero, input, fx, cam, dt, was: this.was }; let news = null, stale = false;
    this.lesson.tasks.forEach(([, , check, need = 1, count], i) => { if (this.got[i] >= need) return; const add = check(g); if (!add) return; this.got[i] += add; stale ||= count; if (this.got[i] >= need) news = 'task'; });
    this.was = this._now(); if (news || stale) this._write();
    if (this.lesson.tasks.every(([, , , need = 1], i) => this.got[i] >= need)) { this.done = 1; this.t = 0; news = 'lesson'; }
    return news;
  }
}

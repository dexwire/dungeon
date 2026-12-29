import * as THREE from 'three';
import { RUNS } from './runs.js';
import { mix, move, round, home, stay, statue } from './shots.js';

/**
 * The cutscenes: one as each level begins and one as each boss appears. They are short camera moves in the running game.
 * Each plays once a visit, and any jump or attack button ends it.
 *
 * To add a level: put its key in ORDER and an entry in LEVELS. A half-boss that has `entering` and `shot()` brings its own camera, so it only needs a name in HALVES.
 * The levels after the cathedral bring their own, see runs.js.
 */
export const ORDER = ['gallery', 'crypt', 'yard', 'hall', ...RUNS.flatMap((r) => r.levels)];      // levels in the order they are played, by their key in world.js

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const boss = (g) => g.foe;

const LEVELS = {
  gallery: { name: 'The Hall of Chandeliers', shots: [
    move(4.6, [0.4, 1.5, -299], [0.4, 3.6, -276], [0, 5.6, -280], [0, 6.4, -240]),
    [3.0, (o, k, g) => { const e = statue('spider')(g), p = e.position, s = e.c.scale; if (k > 0.25 && k < 0.8) e.twitch = 1; o.look.set(p.x, p.y + 1.1 * s, p.z); o.eye.set(p.x + lerp(1.5, 0.7, k), lerp(1.7, 2.3, k), p.z - lerp(4.6, 3.6, k)); }, (g) => !!statue('spider')(g)],      // up at one of them, and a leg stirs
    home(2.2, 2.2),
  ] },
  crypt: { name: 'The Crypt', shots: [
    move(4.4, [0.6, 2.2, -200], [0.6, 3.6, -178], [0, 4.5, -170], [0, 5, -140]),
    [...move(3.0, [6.5, 1.5, -146.5], [4.2, 2.0, -147.5], [-1.5, 4.4, -131]), (g) => !!g.half],      // the stone lion in his den
    home(2.2, 2.2),
  ] },
  yard: { name: 'The Graveyard Court', shots: [
    move(4.4, [-2.5, 2.2, -80], [-7, 5.2, -57], [0, 15, -20], [0, 17, -18.6]),
    round(2.6, statue('lion'), [0.75, 0.35], [3.6, 3.0], [0.7, 1.0], 0.9),
    home(2.2, 2.2),
  ] },
  hall: { name: 'The Cathedral', title: [2.1, 3.2], shots: [
    [2.0, (o, k, { hero: { position: p } }) => { o.look.set(p.x * 0.6, 2.2 + 1.2 * k, p.z - 4); o.eye.set(p.x * 0.4 + 1.6, 0.8 + 0.4 * k, p.z + 5.5 + 1.2 * k); }],
    move(4.4, [0, 2.4, 2], [0, 10.5, 36], [0, 11, 40], [0, 13, 92]),
    round(2.6, boss, [-0.75, -0.35], [5.0, 4.2], [0.3, 0.9], 1.5),
    home(1.8, 1.6),
  ] },
};
const STIR = 1.5;                                                         // how long the gargoyle shakes on his plinth before he bursts out
const BOSS = { name: 'The Gargoyle', title: [STIR + 1.1, 2.0], face: true, shots: [
  round(STIR + 0.3, boss, [0.55, 0.35], [2.9, 2.5], [1.2, 1.5], 1.6),
  round(2.3, boss, [-0.5, -0.35], [4.2, 5.6], [0.25, 0.5], 1.7),
  home(1.1, 1.3),
] };
const HANG = 1.0;                                                         // how much longer the first chandelier shakes before its chain gives way, so the camera can get there
/** Looks at the star of the scene from `d` metres off, `turn` radians round from the owl's side of it, towards the middle of the hall. */
const near = (time, [d0, d1], [t0, t1], [y0, y1], at) => [time, (o, k) => {
  const e = o.now.star, [x, z] = e.c.home, s = e.c.scale, d = lerp(d0, d1, k), a = o.now.side + lerp(t0, t1, k) * o.now.lean; o.look.copy(e.target.pos); o.look.y += at * s; o.eye.set(clamp(x + Math.sin(a) * d, -9.4, 9.4), lerp(y0, y1, k), z + Math.cos(a) * d);
}];
const SPIDERS = { name: 'The Chandelier Spiders', title: [3.3, 2.2], face: true, shots: [
  near(HANG + 0.55, [3.4, 2.7], [0.5, 0.35], [1.6, 1.9], 0),              // up at it as it shakes
  near(1.8, [4.6, 4.3], [0.55, 0.45], [0.9, 1.1], 0.1),                   // down it comes, and unfolds
  near(1.7, [3.6, 2.9], [0.3, 0.15], [0.9, 0.8], 0.15),                   // face to face, fire in its jaws
  home(1.0, 1.4),
] };
/** The end of the game. The owl stands under the open roof while the sun comes up, and flies out. */
const STAND = [0, 56], owl = (draw, y0, y1 = y0) => (o, k, g) => { const p = g.hero.position; draw(o, k); o.look.set(p.x, p.y + lerp(y0, y1, k), p.z); };
const FINISH = { name: 'The Night Is Over', title: [12.4, 4.4], finish: true, shots: [
  [3.6, (o, k, g) => {                                                    // his last moments, from the owl's side
    const p = g.foe.position; if (o.t < 0.05 || !o.side) { const a = Math.atan2(g.hero.position.x - p.x, g.hero.position.z - p.z) + 0.6; o.side = [Math.sin(a), Math.cos(a)]; }
    const d = lerp(6.4, 4.8, k); o.look.set(p.x, p.y + 1.3, p.z); o.eye.set(p.x + o.side[0] * d, p.y + lerp(1.0, 1.7, k), p.z + o.side[1] * d); const clear = g.solids.sight(o.look, o.eye); if (clear < 1) o.eye.sub(o.look).multiplyScalar(clear).add(o.look);
  }],
  [5.0, (o, k, g) => { mix(o.eye, [0.5, 1.0, 49.5], [0.5, 2.0, 45], k); mix(o.look, [0, 4.6, 74], [0, 6.6, 80], k); }, (g) => { g.hero.halt(); g.hero.revive(STAND); g.scenes.day = 1; return true; }],      // the windows of the apse fill with light
  [3.4, owl((o, k) => mix(o.eye, [2.6, 1.3, 60.2], [0.8, 1.8, 59.2], k), 1.5, 1.75)],
  [5.4, owl((o, k) => mix(o.eye, [3.6, 0.7, 50.5], [2.2, 0.9, 52], k), 1.3, 0.6), (g) => { g.hero.jump(); g.scenes.lift = true; return true; }],
] };
const SUNRISE = { ...FINISH, title: [8.8, 4.4], shots: FINISH.shots.slice(1) };      // the same without the gargoyle, after another boss
/** The way out of a run that has no doors: his last moments, or a last look round, and the dark closes in. */
const LEAVE = { finish: true, more: true, title: [99, 0], shots: [FINISH.shots[0]] }, PART = { ...LEAVE, shots: [stay(2.2)] };
const FADE = 1.3;                                                         // seconds of darkness closing in at the very end
/** The half-bosses, by the level they end. title: when their name appears, counted from the start of their entrance, and for how long. */
const HALVES = { yard: { name: 'The Stained Glass Ghost', title: [3.9, 2.8] }, crypt: { name: 'The Stone Lion', title: [2.5, 2.5] } };
for (const r of RUNS) { Object.assign(LEVELS, r.scenes); for (const [k, b] of Object.entries(r.bosses)) HALVES[k] = { name: b.scene ?? b.name, title: b.title }; }

/** What the menu says about a level: its number, its name, and who waits at the end of it, if anyone does. */
export const about = (key) => ({ number: ORDER.indexOf(key) + 1, name: LEVELS[key].name, boss: key === 'hall' ? BOSS.name : HALVES[key]?.name });

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const words = (n) => COUNT[n] ?? (n % 10 ? `${TENS[Math.floor(n / 10)]}-${COUNT[n % 10].toLowerCase()}` : TENS[n / 10]);

export class Scenes {
  /** el: the element that holds the bars, the title and the skip button. calm: the player asked for less motion. */
  constructor(el, { calm = false, off = false } = {}) {
    this.el = el; this.calm = calm; this.off = off; this.now = null; this.seen = new Set(); this.level = null; this.moved = false; this.asked = false;
    this.day = 0; this.lift = this.won = this.finished = false;               // the ending: whether the sun is up, whether the owl is to climb, whether the gargoyle's fall has been shown, and whether the game is to take over, see _end
    this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.from = new THREE.Vector3(); this.at = new THREE.Vector3(); this.own = { eye: new THREE.Vector3(), look: new THREE.Vector3(), w: 0 };
    el.querySelector('button').addEventListener('click', (e) => { this.asked = true; e.currentTarget.blur(); });      // keep Space for jumping
  }

  get on() { return !!this.now; }
  /** How dark the screen is: a level fades in. */
  get veil() { if (this.now?.finish) return this.queue.length ? 0 : smoothstep(this.st, this.shot[0] - FADE, this.shot[0] - 0.1); return this.now?.fade ? 1 - smoothstep(this.t, 0.1, 1.1) : 0; }

  /** How fast time runs: the last blow is seen slowly. */
  get pace() { return this.now?.finish && !this.calm ? lerp(0.35, 1, smoothstep(this.t, 0.25, 0.8)) : 1; }

  /** Starts whatever is due and moves it on. Call at the start of a frame; g: { level, hero, guards, foe, half, solids }. skip: the player pressed something. Returns true while the owl must hold still. */
  update(dt, g, skip) {
    this.g = g; g.scenes = this; skip ||= this.asked; this.asked = false; const fallen = !!g.foe && ['dead', 'gone'].includes(g.foe.state); if (g.foe && !fallen) { this.won = false; this.day = 0; }
    if (g.half?.entering) { if (this.now?.half !== g.half) this._play({ ...HALVES[g.level], half: g.half }); }
    else if (g.level !== this.level) { this.level = g.level; const l = LEVELS[g.level]; if (l && this._first(g.level)) this._play({ kicker: `Level ${words(ORDER.indexOf(g.level) + 1)}`, title: [1.0, 3.4], fade: true, ...l }); }
    else if (fallen && !this.won) { this.won = true; if (this.off) this.finished = RUNS.length ? 'more' : false; else { if (g.hero.down) g.hero.revive([g.hero.position.x, g.hero.position.z]); this.side = null; this._play(RUNS.length ? LEAVE : FINISH); } }
    else if (g.foe?.state === 'wake' && this._first('boss')) { this._play(BOSS); g.foe.hold = STIR; }
    else if (g.level === 'gallery' && !this.now) { const star = g.guards?.list.filter((e) => e.kind === 'spider' && e.state === 'wake' && !e.fallen).sort((a, b) => a.wait - b.wait)[0]; if (star && this._first('spiders')) this._reveal(star, g); }
    const s = this.now; if (!s) return false;
    if (s.half) {
      if (!s.half.entering) { this._stop(); return false; }
      this.t = s.half.shown ?? s.half.st; if (skip && this.t > 0.8) s.half.skip();
    } else {
      this.t += dt; this.st += dt; if (s.finish && g.foe) g.foe.st = Math.min(g.foe.st, 6); if (skip && this.t > (s.finish ? 1.5 : 0.4)) { this._end(); return false; }      // the button that struck the last blow is not a wish to skip
      while (this.shot && this.st >= this.shot[0]) { const over = this.st - this.shot[0]; this._next(); this.st = over; } if (!this.shot) { this._end(); return false; }
    }
    this.el.classList.toggle('named', !!s.name && this.t > s.title[0] && this.t < s.title[0] + s.title[1]); return true;
  }

  /** The first chandelier to come alive. The others fall too, but wait until the scene is over. */
  _reveal(star, g) { const [x, z] = star.c.home, p = g.hero.position, side = Math.atan2(p.x - x, p.z - z), out = (a) => Math.abs(x + Math.sin(a) * 4); this._play({ ...SPIDERS, star, side, lean: out(side + 0.4) < out(side - 0.4) ? 1 : -1 }); this.cast = g.guards.list.filter((e) => e.kind === 'spider'); for (const e of this.cast) { e.staged = true; if (e.state === 'wake') e.wait += HANG; } }
  _first(k) { if (this.off || this.seen.has(k)) return false; this.seen.add(k); return true; }
  _play(s) {
    if (this.now) this._stop(); this.now = s; this.t = this.st = 0; this.queue = [...(s.shots ?? [])]; this._next();
    this.el.querySelector('small').textContent = s.kicker ?? ''; this.el.querySelector('b').textContent = s.name ?? ''; document.body.classList.add('film');
  }
  _next() { do this.shot = this.queue.shift(); while (this.shot && !(this.shot[2]?.(this.g) ?? true)); this.st = 0; }
  _stop() { this.ended = this.now; this.lift = this.fixed = false;      // or it would go on turning the camera for good
    if (this.now?.shots && this.g.foe) this.g.foe.hold = 0; if (this.now?.star) for (const e of this.cast) { e.staged = false; if (e.state === 'wake' && !e.fallen) e.wait = Math.min(e.wait, e.st + 0.3); } this.now = null; this.el.classList.remove('named'); document.body.classList.remove('film'); }

  /** Out of a run whose boss is beaten, and the ending after the last one: shots of its own, or the sun over the cathedral. */
  leave() { if (this.won) return; if (this.off) this.finished = 'more'; else if (!this.now) this._play(PART); }
  finale(shots) { this.won = true; if (this.off) { this.day = 1; this.finished = 'end'; } else this._play(shots ? { ...SUNRISE, title: [Math.max(0, shots.reduce((t, q) => t + q[0], 0) - 5), 4.4], shots } : SUNRISE); }

  /** finished: 'more' when the game goes on, 'end' when it is over. */
  _end() { const s = this.now; this.finished = s.finish ? (s.more ? 'more' : 'end') : false; if (this.finished === 'end') this.day = 1; this._stop(); }
  /** Ends a scene that is playing, for a new start. A half-boss ends his own. */
  cut() { if (this.now && !this.now.half) this._stop(); }

  /** Puts the camera back where the game left it. Call before the game moves it. */
  release(camera) { if (this.moved) { camera.position.copy(this.from); this.moved = false; } }

  /** Takes the camera over, once the game has placed it looking at `at`. Returns the point to look at, and in `fixed` whether nothing of the game's own view is left. */
  frame(camera, at) {
    const s = this.now; this.fixed = false; if (!s) return at;
    this.from.copy(camera.position); this.at.copy(at); this.moved = true;
    if (s.half) { const o = s.half.shot(this.g.hero.position, this.own); camera.position.lerp(o.eye, o.w); camera.position.y += 2.5 * Math.sin(o.w * Math.PI); this.fixed = o.w === 1; return this.look.lerpVectors(at, o.look, o.w); }
    const t = clamp(this.st / this.shot[0], 0, 1), k = this.calm ? 1 : lerp(t, smoothstep(t, 0, 1), 0.5); this.shot[1](this, k, this.g); camera.position.copy(this.eye); this.fixed = !!s.face; return this.look;
  }
}

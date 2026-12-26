import * as THREE from 'three';
import { Squire, SQUIRE } from './ghost.js';
import { PLAN } from './cathedral.js';

/** The glass knights who join the gargoyle's last stand, one at a time for as long as it goes on. Leave them and they add up; beat one and the next is held back a while. */
export const RESERVE = {
  first: 8, every: 14, sooner: 1, least: 9,                            // seconds until the first, between the next ones, how much shorter each wait is than the last, and the shortest
  respite: 8,                                                           // beating one keeps the next away at least this long
  crowd: 3,                                                             // with this many up, two may attack at once instead of one
  knight: { ...SQUIRE, hp: 8 },
};
const BUSY = new Set(['slash', 'aim', 'lance', 'volley']), UP = new THREE.Vector3(0, 1, 0);
const COATS = [{ blue: 'ruby', teal: 'violet' }, { blue: 'teal', violet: 'blue', ruby: 'violet' }, { blue: 'violet', teal: 'ruby' }];

export class Reserve {
  /** most: how many can be up at once. They are built once and used again, each with an apse window of his own. */
  constructor(world, most = 3) {
    this.world = world; this.busy = 0;
    this.list = [1, 3, 0].slice(0, most).map((i, n) => {
      const th = (i - 2) * Math.PI / 5, inward = new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th)), source = new THREE.Vector3(0, 12, PLAN.apse).addScaledVector(inward, 0.4 - PLAN.inradius), s = Math.sign(i - 2);
      const g = new Squire(world, [source.x, source.z], COATS[n], {
        c: RESERVE.knight, bounds: [-35, 35, -14, 90], window: source, along: inward.clone().cross(UP), span: new THREE.Vector2(1.8, 4.5),
        home: source.clone().addScaledVector(inward, 2.4).setY(10.3), floor: new THREE.Vector3(s * (n < 2 ? 5.5 : 8.5), SQUIRE.hover, n < 2 ? 79 : 76), yaw: Math.atan2(inward.x, inward.z),
      });
      g.group.name = 'glass'; g.called = () => false; g.may = () => BUSY.has(g.state) || this.busy < (this.up >= RESERVE.crowd ? 2 : 1); return g;
    });
    this._calm();
  }

  /** How many are out of their windows and not beaten. */
  get up() { return this.list.reduce((n, g) => n + (g.state === 'wake' || g.target.dead <= 0), 0); }
  _calm() { this.wait = RESERVE.first; this.sent = 0; this.gone = 0; this.fresh = true; }

  /** Call after the boss has moved. still: a scene is on, and nobody acts. */
  update(dt, hero, boss, fx, solids, still = false) {
    if (boss.state === 'statue') { if (!this.fresh) { for (const g of this.list) g.reset(); this._calm(); } return; }      // the owl fell, or he has returned: from the beginning
    this.fresh = false; const fight = boss.awake && boss.state !== 'wake' && !still && !hero.down;
    // when he falls they go with him, one after another, whether or not a scene is on
    if (!boss.awake && boss.st > 0.5 + 0.35 * this.gone) { const g = this.list.find((g) => g.state !== 'dead' && g.target.dead <= 0) ?? this.list.find((g) => g.state === 'wake'); if (g) { g.shatter(); this.gone++; } }
    if (fight && (this.wait -= dt) <= 0) {
      const g = this.list.find((g) => g.state === 'statue') ?? this.list.find((g) => g.state === 'gone');
      if (g) { g.reset(); g._go('wake'); this.sent++; this.wait = Math.max(RESERVE.least, RESERVE.every - RESERVE.sooner * (this.sent - 1)); }
    }
    this.busy = this.list.reduce((n, g) => n + BUSY.has(g.state), 0);
    for (const g of this.list) {
      if (still && g.state !== 'dead') continue; const stood = g.target.dead <= 0, idle = !BUSY.has(g.state); g.update(dt, hero, fx, solids); if (idle && BUSY.has(g.state)) this.busy++;
      if (g.state === 'dead' && !g.counted) { g.counted = true; this.wait = Math.max(this.wait, RESERVE.respite); } else if (stood) g.counted = false;
    }
    if (!still && boss.awake) this._part(dt, boss);
  }

  /** They keep out of each other's way, and out of his. */
  _part(dt, boss) {
    const all = this.list.filter((g) => g.target.dead <= 0), him = boss.awake ? boss : null;
    all.forEach((g, i) => { for (const o of [...all.slice(i + 1), him]) {
      if (!o) continue; const a = g.position, b = o.position, x = a.x - b.x, z = a.z - b.z, l = Math.hypot(x, z), q = g.c.body + o.c.body + 0.5; if (l >= q || l < 1e-4 || Math.abs(a.y - b.y) > 2) continue;
      const k = (q - l) / l * Math.min(1, 6 * dt) * (o === him ? 1 : 0.5); a.x += x * k; a.z += z * k; if (o !== him) { b.x -= x * k; b.z -= z * k; }
    } });
  }
}

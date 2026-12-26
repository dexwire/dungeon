import * as THREE from 'three';
import { arc } from './glass.js';
import { Mason, WOOD, IRON, GOLD } from './masonry.js';

export const DOOR = { a: 3.2, spring: 5.2, rise: 4.6 };                   // the opening every pair of doors is made for
const D = DOOR, WIDE = 1.75;                                              // radians they swing, away from the owl

/**
 * The way out of a level: shut until opened. While shut, everything beyond is solid, so nobody can dash through.
 * hinge: where along z they hang. ahead, behind: the stretch [z0, z1] that is solid before they open, and once they have shut behind the owl.
 */
export class Doors {
  constructor(scene, material, solids, { hinge, ahead, behind }) {
    this.at = new THREE.Vector3(0, 3, hinge); this.behind = behind; this.angle = 0; this.want = 0; this.moved = this.shut = false; this.solids = solids;
    this.closed = [-60, 60, 0, 60, ...ahead]; this.open = [-1, 1].map((s) => [Math.min(s * 3.1, s * 3.7), Math.max(s * 3.1, s * 3.7), 0, 9, hinge + 0.3, hinge + 3.3]); solids.boxes.push(this.closed);
    this.leaves = [-1, 1].map((s) => {
      const k = new Mason(() => 0), n = 5, w = D.a / n, flat = { scale: 0.02 }; for (let i = 0; i < n; i++) {
        const u1 = D.a - i * w, u0 = u1 - w + 0.03, top = (u) => D.spring + arc(Math.min(u, D.a), D.a, D.rise) - 0.04, plank = new THREE.Shape(), X = (u) => s * (u - D.a); plank.moveTo(X(u0), 0); plank.lineTo(X(u1), 0); for (let j = 0; j <= 4; j++) { const u = u1 + (u0 - u1) * j / 4; plank.lineTo(X(u), top(u)); } plank.closePath();
        k.add(new THREE.ExtrudeGeometry(plank, { depth: 0.22, bevelEnabled: false }).translate(0, 0, -0.11), i % 2 ? WOOD : [0.20, 0.11, 0.07], undefined, flat);
      }
      for (const y of [1.3, 3.6, 6.0]) { k.add(new THREE.BoxGeometry(D.a - 0.5, 0.26, 0.32).translate(-s * (D.a - 0.5) / 2, y, 0), IRON); for (let i = 0; i < 5; i++) for (const z of [-0.18, 0.18]) k.add(new THREE.SphereGeometry(0.07, 6, 4).translate(-s * (0.3 + i * 0.52), y, z), GOLD); }
      for (const z of [-0.2, 0.2]) k.add(new THREE.TorusGeometry(0.24, 0.045, 6, 16).translate(-s * (D.a - 0.45), 2.4, z), GOLD);
      const [m] = k.build(material); m.matrixAutoUpdate = true; m.position.set(s * D.a, 0, hinge); m.frustumCulled = false; scene.add(m); return m;
    });
  }

  get ajar() { return this.angle > 0.01; }
  _block(open) { const B = this.solids.boxes; for (const b of [this.closed, ...this.open]) { const i = B.indexOf(b); if (i >= 0) B.splice(i, 1); } B.push(...(open ? this.open : [this.closed])); }
  swing() { if (this.want) return; this.want = WIDE; this.moved = true; }
  show(on) { for (const m of this.leaves) m.visible = on; }
  /** Once the owl is through: from now on what lies beyond is the level it came from. */
  shutBehind() { this.slam = this.want > 0; this.want = 0; this._block(false); this.closed.splice(4, 2, ...this.behind); }

  update(dt) {
    this.shut = false; if (this.told) this.moved = false; this.told = this.moved; const was = this.angle; if (this.want > was) this.angle = Math.min(this.want, was + dt * (0.12 + 0.75 * Math.sin(Math.min(1, was / WIDE + 0.05) * Math.PI))); else this.angle = Math.max(this.want, was - dt * 4.5);
    if (this.want && was < 1.1 && this.angle >= 1.1) this._block(true);
    if (this.slam && this.angle === 0) { this.slam = false; this.shut = true; }
    this.leaves.forEach((m, i) => { m.rotation.y = (i ? 1 : -1) * this.angle; });
  }
}

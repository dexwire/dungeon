/**
 * Everything bodies, missiles and the camera can bump into.
 * Iterating gives the round ones as [x, z, r, top]; r already includes half a metre for the body walking round it.
 * Walls are boxes [x0, x1, y0, y1, z0, z1]. `rooms` are many-sided: between z0 and z1 nobody gets past the upright `planes` [nx, nz, d], d metres from (x, z).
 */
const BODY = 0.5, TOP = 5;

export class Solids extends Array {
  static get [Symbol.species]() { return Array; }
  boxes = []; rooms = []; ceiling = () => Infinity;

  /** Pushes a standing body (feet at p, radius r, height h) back out of anything it has entered. Returns true if it bumped its head. */
  resolve(p, o = {}) { const bump = this._push(p, o); return this._push(p, o) || bump; }      // twice, so a corner settles

  _push(p, { r = BODY, h = 1.9, skip = null }) {
    let bump = false;
    for (const s of this) {
      if (s === skip || p.y > (s[3] ?? TOP)) continue;
      const dx = p.x - s[0], dz = p.z - s[1], l = Math.hypot(dx, dz), q = s[2] - BODY + r; if (l < q && l > 0) { const k = (s[3] ?? TOP) < 5 ? Math.min(q, l + 0.3) : q; p.x = s[0] + dx / l * k; p.z = s[1] + dz / l * k; }      // someone landing on a low thing slides off it
    }
    for (const [x0, x1, y0, y1, z0, z1] of this.boxes) {
      const l = p.x - x0 + r, m = x1 + r - p.x, n = p.z - z0 + r, o = z1 + r - p.z, under = p.y + h - y0; if (l <= 0 || m <= 0 || n <= 0 || o <= 0 || under <= 0 || p.y >= y1) continue;
      const least = Math.min(l, m, n, o);
      if (y0 > 0.5 && under < least && y0 - h >= 0) { p.y = y0 - h; bump = true; }         // the underside of an arch
      else if (least === l) p.x = x0 - r; else if (least === m) p.x = x1 + r; else if (least === n) p.z = z0 - r; else p.z = z1 + r;
    }
    for (const o of this.rooms) if (p.z > o.z0 && p.z < o.z1) for (const [nx, nz, d] of o.planes) { const k = (p.x - o.x) * nx + (p.z - o.z) * nz - (d - r); if (k > 0) { p.x -= nx * k; p.z -= nz * k; } }
    for (let i = 0; i < 4; i++) {                                              // where the vault is steep it is more wall than ceiling, so slide out sideways
      const over = p.y + h + 0.2 - this.ceiling(p.x, p.z); if (over <= 0) break; const e = 0.05;
      const gx = (this.ceiling(p.x + e, p.z) - this.ceiling(p.x - e, p.z)) / (2 * e), gz = (this.ceiling(p.x, p.z + e) - this.ceiling(p.x, p.z - e)) / (2 * e), g = Math.hypot(gx, gz);
      if (g < 1 || g > 40 || i === 3) { p.y = Math.max(0, p.y - over); bump = true; break; }
      const k = Math.min(0.5, over / g) / g; p.x += gx * k; p.z += gz * k;
    }
    return bump;
  }

  /** Whether a point is inside stone. */
  hits(p) {
    for (const [x, z, r, top = 4] of this) if (p.y < top && Math.hypot(p.x - x, p.z - z) < r - BODY + 0.05) return true;
    for (const b of this.boxes) if (p.x > b[0] && p.x < b[1] && p.y > b[2] && p.y < b[3] && p.z > b[4] && p.z < b[5]) return true;
    for (const o of this.rooms) if (p.z > o.z0 && p.z < o.z1) for (const [nx, nz, d] of o.planes) if ((p.x - o.x) * nx + (p.z - o.z) * nz > d) return true;
    return p.y > this.ceiling(p.x, p.z);
  }

  /** How far a line of sight gets from a to b, 0..1, keeping `pad` away from surfaces. through: enemies do not block it. */
  sight(a, b, pad = 0.25, through = false) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; let best = 1;
    const L = dx * dx + dz * dz;
    if (L > 1e-6) for (const solid of this) {
      if (through && solid.alive) continue; const [x, z, r, top = TOP] = solid;
      const R = r - BODY + pad, ox = a.x - x, oz = a.z - z, k = ox * dx + oz * dz, c = ox * ox + oz * oz - R * R; if (c <= 0 || k >= 0) continue;
      const q = k * k - L * c; if (q <= 0) continue; const t = (-k - Math.sqrt(q)) / L; if (t < best && a.y + dy * t < top) best = t;
    }
    for (const w of this.boxes) {
      let t0 = 0, t1 = best;
      for (let i = 0; i < 3 && t0 < t1; i++) {
        const o = i === 0 ? a.x : i === 1 ? a.y : a.z, d = i === 0 ? dx : i === 1 ? dy : dz, lo = w[i * 2] - pad - o, hi = w[i * 2 + 1] + pad - o;
        if (Math.abs(d) < 1e-6) { if (lo > 0 || hi < 0) t0 = 2; } else { t0 = Math.max(t0, Math.min(lo / d, hi / d)); t1 = Math.min(t1, Math.max(lo / d, hi / d)); }
      }
      if (t0 < t1 && t0 > 0) best = t0;
    }
    for (const o of this.rooms) if (Math.max(a.z, b.z) > o.z0 && Math.min(a.z, b.z) < o.z1) for (const [nx, nz, d] of o.planes) { const s = (a.x - o.x) * nx + (a.z - o.z) * nz - (d - pad), v = dx * nx + dz * nz, t = -s / v, z = a.z + dz * t; if (v > 1e-6 && s < 0 && t < best && z > o.z0 && z < o.z1) best = t; }
    for (let i = 1; i <= 6; i++) { const t = best * i / 6; if (a.y + dy * t > this.ceiling(a.x + dx * t, a.z + dz * t) - pad) { best = best * (i - 1) / 6; break; } }
    return Math.max(0, best);
  }
}

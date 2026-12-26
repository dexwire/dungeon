import * as THREE from 'three';

/** Pointed arch from (-a, y0) up to (a, y0): height above the springing at offset u, for half-width a and rise r. */
export const arc = (u, a, r) => { const c = (r * r - a * a) / (2 * a); return Math.sqrt(Math.max(0, (a + c) ** 2 - (Math.abs(u) + c) ** 2)); };

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const JEWELS = { blue: ['#1b49c8', '#0f2f9a', '#2f74e6', '#123a86', '#3a8fd8'], violet: ['#5a22b8', '#7b36d8', '#3d168c', '#8f4be0'], warm: ['#e08a1e', '#f0b040', '#c9481c', '#a81f2c'], teal: ['#12808c', '#1fa6a0', '#0d5f78'] };
const pick = (k) => { const a = JEWELS[k]; return a[Math.floor(rnd() * a.length)]; };

/** One picture holds every window: clerestory light, tall apse light, rose. Regions are [u0, v0, u1, v1]. */
export const GLASS = { nave: [0, 0, 1 / 3, 1], tall: [1 / 3, 0, 1 / 2, 1], rose: [1 / 2, 0.25, 1, 1] };

export function glassTexture() {
  const W = 1536, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'); g.fillStyle = '#030308'; g.fillRect(0, 0, W, H);
  const lead = (w = 2.5) => { g.strokeStyle = '#04040a'; g.lineWidth = w; g.stroke(); };
  const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.2832); };
  const lancet = (x, w, top, spring, bottom) => {                         // outline of a pointed light
    g.beginPath(); g.moveTo(x - w, bottom); g.lineTo(x - w, spring); const n = 14, rise = spring - top;
    for (let i = 0; i <= n * 2; i++) { const u = -w + w * i / n; g.lineTo(x + u, spring - arc(u, w, rise)); } g.lineTo(x + w, bottom); g.closePath();
  };
  const flower = (x, y, r, petals, a, b) => {
    circle(x, y, r); g.fillStyle = pick(a); g.fill(); lead(4);
    for (let i = 0; i < petals; i++) { const t = i / petals * 6.2832 - Math.PI / 2; circle(x + Math.cos(t) * r * 0.56, y + Math.sin(t) * r * 0.56, r * 0.34); g.fillStyle = pick(b); g.fill(); lead(2.5); }
    circle(x, y, r * 0.26); g.fillStyle = pick('warm'); g.fill(); lead(2.5);
  };
  const light = (x, w, top, spring, bottom, base) => {
    g.save(); lancet(x, w, top, spring, bottom); g.clip();
    const q = w / 2.2; for (let y = top - q; y < bottom + q; y += q) for (let i = -3; i <= 3; i++) for (const o of [0, 0.5]) {
      const cx = x + (i + o) * q, cy = y + o * q; g.beginPath(); g.moveTo(cx, cy - q / 2); g.lineTo(cx + q / 2, cy); g.lineTo(cx, cy + q / 2); g.lineTo(cx - q / 2, cy); g.closePath(); g.fillStyle = pick(rnd() < 0.12 ? 'teal' : rnd() < 0.1 ? 'violet' : base); g.fill(); lead(1.6);
    }
    for (let y = spring + w * 1.3; y < bottom - w; y += w * 3.1) flower(x, y, w * 0.72, 6, base === 'blue' ? 'violet' : 'blue', rnd() < 0.5 ? 'warm' : 'teal');
    g.restore();
    g.save(); lancet(x, w, top, spring, bottom); g.clip(); lancet(x, w, top, spring, bottom); g.strokeStyle = '#c8641e'; g.lineWidth = w * 0.34; g.stroke(); g.setLineDash([w * 0.3, w * 0.22]); g.strokeStyle = '#8c1626'; g.lineWidth = w * 0.30; g.stroke(); g.restore();
    lancet(x, w, top, spring, bottom); lead(9);
    for (let y = bottom; y > spring; y -= w * 1.55) { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); lead(3.5); }
  };
  // clerestory: three lights under a tracery of circles
  for (const [i, x] of [[0, 92], [1, 256], [2, 420]]) light(x, 72, i === 1 ? 470 : 520, i === 1 ? 590 : 640, 1015, i === 1 ? 'violet' : 'blue');
  flower(256, 236, 118, 8, 'blue', 'violet'); flower(118, 405, 66, 5, 'violet', 'blue'); flower(394, 405, 66, 5, 'violet', 'blue'); flower(256, 66, 40, 4, 'blue', 'teal');
  // apse: two tall lights and an eye
  for (const x of [576, 704]) light(x, 56, 236, 330, 1015, x < 600 ? 'blue' : 'violet'); flower(640, 142, 72, 6, 'violet', 'warm');
  // rose
  const cx = 1152, cy = 384, R = 372; circle(cx, cy, R); g.fillStyle = '#04040a'; g.fill();
  const ring = (n, r0, r1, a, off = 0) => { for (let i = 0; i < n; i++) {
    const t = (i + off) / n * 6.2832, d = 3.1416 / n * 0.86, m = (r0 + r1) / 2; g.beginPath(); g.moveTo(cx + Math.cos(t) * r0, cy + Math.sin(t) * r0);
    g.quadraticCurveTo(cx + Math.cos(t - d * 1.25) * m, cy + Math.sin(t - d * 1.25) * m, cx + Math.cos(t - d * 0.5) * r1, cy + Math.sin(t - d * 0.5) * r1); g.arc(cx + Math.cos(t) * r1 * 0.985, cy + Math.sin(t) * r1 * 0.985, r1 * d * 0.5, t - 1.57, t + 1.57);
    g.quadraticCurveTo(cx + Math.cos(t + d * 1.25) * m, cy + Math.sin(t + d * 1.25) * m, cx + Math.cos(t) * r0, cy + Math.sin(t) * r0); g.fillStyle = pick(a[i % a.length]); g.fill(); lead(4);
  } };
  ring(12, 92, 205, ['violet', 'blue']); ring(24, 214, 312, ['blue', 'warm', 'blue', 'violet']);
  for (let i = 0; i < 24; i++) { const t = (i + 0.5) / 24 * 6.2832; circle(cx + Math.cos(t) * 338, cy + Math.sin(t) * 338, 26); g.fillStyle = pick(i % 2 ? 'teal' : 'violet'); g.fill(); lead(4); }
  flower(cx, cy, 84, 8, 'violet', 'warm');
  // uneven old glass
  for (let i = 0; i < 260; i++) { const x = rnd() * W, y = rnd() * H, r = 20 + rnd() * 70, s = g.createRadialGradient(x, y, 0, x, y, r), k = rnd() < 0.55 ? '0,0,10' : '190,215,255'; s.addColorStop(0, `rgba(${k},.20)`); s.addColorStop(1, `rgba(${k},0)`); g.globalCompositeOperation = k === '0,0,10' ? 'source-over' : 'overlay'; g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Torn purple war banner with an owl's face in gold. */
export function bannerTexture() {
  const W = 256, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 850); for (let i = 0; i <= 16; i++) { const x = W - i * W / 16; g.lineTo(x, 1000 - Math.abs(x - W / 2) * 1.15 - (i % 2) * (20 + rnd() * 70)); } g.closePath(); g.clip();
  const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#43206e'); s.addColorStop(0.7, '#2c1350'); s.addColorStop(1, '#180a2c'); g.fillStyle = s; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#b98a3a'; g.lineWidth = 7; g.strokeRect(16, -20, W - 32, H + 40); g.lineWidth = 2; g.strokeRect(27, -20, W - 54, H + 40);
  g.fillStyle = '#c99a48'; g.strokeStyle = '#c99a48'; const y = 330;
  g.beginPath(); g.moveTo(58, y - 100); g.quadraticCurveTo(100, y - 62, 128, y - 58); g.quadraticCurveTo(156, y - 62, 198, y - 100); g.quadraticCurveTo(206, y + 40, 128, y + 120); g.quadraticCurveTo(50, y + 40, 58, y - 100); g.fill();
  g.fillStyle = '#2a1149'; for (const x of [97, 159]) { g.beginPath(); g.arc(x, y - 14, 25, 0, 7); g.fill(); } g.beginPath(); g.moveTo(116, y + 14); g.lineTo(140, y + 14); g.lineTo(128, y + 52); g.fill();
  g.fillStyle = '#e8b85a'; for (const x of [97, 159]) { g.beginPath(); g.arc(x, y - 14, 11, 0, 7); g.fill(); }
  g.lineWidth = 6; for (const d of [0, 34, 68]) { g.beginPath(); g.moveTo(60, y + 175 + d); g.lineTo(128, y + 215 + d); g.lineTo(196, y + 175 + d); g.stroke(); }
  for (let i = 0; i < 5; i++) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(rnd() * W, 500 + rnd() * 380, 4 + rnd() * 9, 14 + rnd() * 34, rnd(), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

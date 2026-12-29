import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { v3, rnd, sweep } from '../masonry.js';
import { vellum, script, initial } from './kit.js';

/**
 * Armour of paper: cut out of the same manuscript as the Illuminated Dragon, folded, and put on by nobody. Every plate is one sheet with no thickness, drawn on the outside in gold leaf and ink, with writing on the inside.
 * All of it is one picture (`drawing`) and the sheets that are bent out of it (`paperArmor`).
 */
const { lerp, smoothstep, clamp } = THREE.MathUtils, TAU = 6.28318, S = 2048;
const GOLD = '#d8961f', LIGHT = '#f6cf62', SHADE = '#8a4f10', LINE = '#1d0d04', LAPIS = '#1d3f9a', SKY = '#3f7fd0', RED = '#a8231a', GREEN = '#2d6a3c', CREAM = '#ecd9a4';
// where each sheet lies in the picture: x, y, width, height
const AT = {
  breast: [0, 0, 1024, 768], back: [1024, 0, 640, 512], plume: [1664, 0, 384, 1024], page: [1024, 512, 640, 512], visor: [0, 768, 640, 512], dome: [640, 768, 384, 512], lame: [1024, 1024, 640, 192], scales: [1024, 1216, 640, 416], cape: [1664, 1024, 384, 1024],
  shield: [0, 1280, 512, 704], blade: [512, 1280, 160, 768], greave: [672, 1280, 352, 512], cuff: [672, 1792, 352, 256], rose: [1024, 1632, 400, 400], gold: [1440, 1648, 96, 96], lapis: [1552, 1648, 96, 96], red: [1440, 1760, 96, 96], cream: [1552, 1760, 96, 96], dark: [1440, 1872, 96, 96], leaves: [1552, 1872, 96, 96],
};

// ---------------------------------------------------------------- the picture
function drawing(small) {
  const c = document.createElement('canvas'); c.width = c.height = small ? S / 2 : S; const g = c.getContext('2d'); if (small) g.scale(0.5, 0.5); g.lineJoin = g.lineCap = 'round';
  const leaf = (y0, y1) => { const q = g.createLinearGradient(0, y0, 0, y1); for (const [k, col] of [[0, LIGHT], [0.25, GOLD], [0.6, '#c07d18'], [1, SHADE]]) q.addColorStop(k, col); return q; };
  const path = (pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
  const curve = (pts, close = true) => { g.beginPath(); const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = pts.length; if (close) { g.moveTo(...m(pts[n - 1], pts[0])); pts.forEach((p, i) => g.quadraticCurveTo(...p, ...m(p, pts[(i + 1) % n]))); g.closePath(); } else { g.moveTo(...pts[0]); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(...pts[i], ...(i === n - 2 ? pts[i + 1] : m(pts[i], pts[i + 1]))); } };
  const ink = (w = 8, s = LINE) => { g.lineWidth = w; g.strokeStyle = s; g.stroke(); }, fill = (s) => { g.fillStyle = s; g.fill(); }, dot = (x, y, r, s) => { g.beginPath(); g.arc(x, y, r, 0, 7); fill(s); };
  /** Draws in one sheet's own corner of the picture, x and y counted from it. */
  const tile = (name, fn) => { const [x, y, w, h] = AT[name]; g.save(); g.beginPath(); g.rect(x + 1, y + 1, w - 2, h - 2); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const inside = (fn) => { g.save(); g.clip(); fn(); g.restore(); };
  /** Rows of scales, as on the dragon's back. */
  const scales = (x0, y0, x1, y1, r) => { let j = 0; for (let y = y0; y < y1 + r; y += r * 0.92, j++) for (let x = x0 - r + (j % 2) * r; x < x1 + r; x += 2 * r) { g.beginPath(); g.arc(x, y, r, 0.15, Math.PI - 0.15); ink(r * 0.17, 'rgba(50,20,4,.9)'); g.beginPath(); g.arc(x, y - r * 0.12, r * 0.62, 0.5, Math.PI - 0.5); ink(r * 0.12, 'rgba(255,236,160,.6)'); } };
  /** A border of blue between two lines of gold, with beads and lozenges in it. */
  const border = (pts, w, col = LAPIS, bead = 46) => { path(pts, false); ink(w + 14); ink(w + 4, LIGHT); ink(w - 6); ink(w - 12, col); let left = bead / 2, k = 0; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay); let t = left; for (; t < l; t += bead, k++) { const x = lerp(ax, bx, t / l), y = lerp(ay, by, t / l), r = w * 0.24; if (k % 2) dot(x, y, r * 0.62, CREAM); else { path([[x, y - r * 1.25], [x + r * 1.25, y], [x, y + r * 1.25], [x - r * 1.25, y]]); fill(LIGHT); ink(2.5); } } left = t - l; } };
  /** A stem that curls up on itself, with leaves in three colours: what the margins of a page are filled with. */
  const vine = (x, y, a, r, n, seed, dark = LINE) => { let X = x, Y = y; for (let i = 0; i < n; i++) { const q = i % 2 ? 1 : -1, cx = X + Math.cos(a) * r, cy = Y + Math.sin(a) * r, pts = []; for (let k = 0; k <= 22; k++) { const b = a + Math.PI + q * k * 0.31, R = r * (1 - k / 27); pts.push([cx + Math.cos(b) * R, cy + Math.sin(b) * R]); } curve(pts, false); ink(r * 0.20, dark); ink(r * 0.10, i % 3 ? '#4d9156' : LIGHT); for (let k = 2; k < 22; k += 4) { const [px, py] = pts[k], b = a + q * k * 0.31 + rnd(k, seed + i) * 2, l = r * 0.42; curve([[px, py], [px + Math.cos(b - 0.5) * l * 0.7, py + Math.sin(b - 0.5) * l * 0.7], [px + Math.cos(b) * l, py + Math.sin(b) * l], [px + Math.cos(b + 0.5) * l * 0.7, py + Math.sin(b + 0.5) * l * 0.7]]); fill([RED, GREEN, SKY][(k + i) % 3]); ink(r * 0.05, dark); } dot(cx, cy, r * 0.15, i % 2 ? RED : LIGHT); X += Math.cos(a) * r * 1.9; Y += Math.sin(a) * r * 1.9; } };
  const jag = (x0, x1, y, n, d, seed) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), y + (i % 2 ? -1 : 1) * d * (0.3 + 0.7 * rnd(i, seed))]);
  // the breastplate: scales of gold leaf, a border that runs down to a point, and the dragon himself in a round of lapis
  tile('breast', (w, h) => {
    const shape = [[26, 70], [250, 26], [360, 120], [w / 2, 158], [w - 360, 120], [w - 250, 26], [w - 26, 70], [w - 14, h - 210], [w * 0.72, h - 92], [w / 2, h - 14], [w * 0.28, h - 92], [14, h - 210]];
    path(shape); fill(leaf(0, h)); inside(() => { scales(0, 40, w, h, 27); for (const s of [0, 1]) { const X = s ? w : 0, q = g.createLinearGradient(X, 0, s ? w - 330 : 330, 0); q.addColorStop(0, 'rgba(70,28,4,.75)'); q.addColorStop(1, 'rgba(70,28,4,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); } });
    for (const s of [-1, 1]) { const x = (v) => w / 2 + s * v; curve([[x(30), 610], [x(190), 560], [x(330), 430], [x(400), 250], [x(420), 130]], false); ink(40); ink(26, RED); ink(6, LIGHT); }
    dot(w / 2, 385, 206, LINE); dot(w / 2, 385, 196, LIGHT); dot(w / 2, 385, 176, LINE); dot(w / 2, 385, 168, LAPIS); for (let i = 0; i < 44; i++) { const a = i / 44 * TAU; dot(w / 2 + Math.cos(a) * 186, 385 + Math.sin(a) * 186, 5, i % 2 ? RED : LINE); }
    for (let i = 0; i < 70; i++) { const a = rnd(i, 1) * TAU, r = 160 * Math.sqrt(rnd(i, 2)); dot(w / 2 + Math.cos(a) * r, 385 + Math.sin(a) * r, 2.6, 'rgba(236,217,164,.8)'); }
    g.save(); g.translate(w / 2, 385); const body = []; for (let i = 0; i <= 40; i++) { const a = -2.3 + i * 0.205, r = 128 - i * 2.6; body.push([Math.cos(a) * r, Math.sin(a) * r]); } for (let i = 2; i < 38; i += 2) { const [x, y] = body[i], l = Math.hypot(x, y); path([[x * 0.98 - y * 0.10, y * 0.98 + x * 0.10], [x * (1 + 30 / l), y * (1 + 30 / l)], [x * 0.98 + y * 0.08, y * 0.98 - x * 0.08]]); fill(RED); ink(4); } for (let k = 0; k < 40; k++) { path([body[k], body[k + 1]], false); ink(lerp(46, 12, k / 40)); } for (let k = 0; k < 40; k++) { path([body[k], body[k + 1]], false); ink(lerp(34, 5, k / 40), GOLD); } for (let k = 0; k < 38; k += 1) { const [x, y] = body[k]; g.beginPath(); g.arc(x, y, lerp(12, 3, k / 40), 0, 3); ink(2.5, 'rgba(60,26,4,.85)'); }
    g.translate(...body[0]); g.rotate(-0.35); curve([[-26, -20], [20, -32], [62, -16], [70, 2], [30, 6], [66, 18], [22, 30], [-24, 22]]); fill(LIGHT); ink(6); dot(14, -12, 5, RED); for (const [a, b] of [[-20, -52], [-44, -40]]) { path([[-14, -20], [a, b], [-26, -10]]); fill(CREAM); ink(4); } g.restore();
    border([[34, 84], [246, 44], [352, 136], [w / 2, 176], [w - 352, 136], [w - 246, 44], [w - 34, 84]], 34); border([[30, h - 224], [w * 0.28, h - 112], [w / 2, h - 40], [w * 0.72, h - 112], [w - 30, h - 224]], 38, RED); path(shape); ink(16);
  });
  tile('back', (w, h) => { const shape = [[20, 60], [220, 20], [w / 2, 70], [w - 220, 20], [w - 20, 60], [w - 12, h - 90], [w / 2, h - 14], [12, h - 90]]; path(shape); fill(leaf(0, h)); inside(() => scales(0, 30, w, h, 24)); for (let i = 0; i < 7; i++) { const y = 90 + i * 54; path([[w / 2 - 44, y + 40], [w / 2, y - 26], [w / 2 + 44, y + 40], [w / 2, y + 18]]); fill(i % 2 ? RED : LAPIS); ink(7); path([[w / 2, y + 10], [w / 2, y - 16]], false); ink(4, LIGHT); } border([[24, h - 104], [w / 2, h - 36], [w - 24, h - 104]], 30); path(shape); ink(14); });
  // a mane of flames, as down the dragon's back; the foot of it is the left edge
  tile('plume', (w, h) => { for (let i = 0; i < 13; i++) { const y = h - 40 - i * 68, l = 210 + 140 * Math.sin((i + 1) / 13 * 2.7), col = [RED, LAPIS, GOLD][i % 3]; curve([[4, y + 36], [l * 0.45, y + 34], [l * 0.78, y - 4], [Math.min(w - 12, l), y - 78], [l * 0.70, y - 40], [l * 0.35, y - 22], [4, y - 40]]); fill(col); ink(10); curve([[8, y + 4], [l * 0.42, y + 6], [l * 0.74, y - 30], [l * 0.90, y - 62]], false); ink(5, i % 3 === 2 ? RED : LIGHT); for (let k = 1; k < 5; k++) dot(l * (0.12 + 0.13 * k), y + 12 - k * k * 1.6, 4.5, CREAM); } g.fillStyle = LINE; g.fillRect(0, 20, 14, h - 30); g.fillStyle = GOLD; g.fillRect(0, 24, 8, h - 38); });
  tile('page', (w, h) => { vellum(g, 0, 0, w, h, 5); initial(g, 34, 34, 150, 'A', '#7a1d16'); script(g, 208, 40, w - 250, 140, 27, 3, '#2a1a0c'); script(g, 34, 206, w - 70, h - 240, 27, 8, '#2a1a0c'); });
  // half of the visor: the fold is the left edge, and it is the dragon's face
  tile('visor', (w, h) => {
    const shape = [[0, 10], [250, 26], [470, 50], [w - 14, 130], [w - 40, 330], [w - 190, 430], [330, 470], [150, 486], [0, 500]]; path(shape); fill(leaf(0, h)); inside(() => { scales(330, 180, w, h, 22); const q = g.createLinearGradient(w * 0.5, 0, w, 0); q.addColorStop(0, 'rgba(70,28,4,0)'); q.addColorStop(1, 'rgba(70,28,4,.7)'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
    curve([[60, 206], [170, 120], [330, 132], [440, 196], [300, 226], [150, 232]]); ink(18); g.globalCompositeOperation = 'destination-out'; fill('#000'); g.globalCompositeOperation = 'source-over';      // holes to look through
    curve([[36, 170], [170, 78], [350, 92], [500, 176]], false); ink(34); ink(20, RED); ink(5, LIGHT);
    curve([[20, 262], [74, 250], [96, 286], [58, 300]]); fill(LINE); for (let i = 0; i < 4; i++) { curve([[120 + i * 58, 262 - i * 6], [150 + i * 58, 300 - i * 6], [150 + i * 58, 336 - i * 8]], false); ink(9); }
    path([[0, 372], [120, 362], [300, 352], [440, 322]], false); ink(20); for (let i = 0; i < 9; i++) { const x = 26 + i * 48, y = 368 - i * 4.4, d = i % 2 ? 34 : 58; path([[x - 20, y], [x, y + d], [x + 20, y]]); fill('#fbf3da'); ink(6); path([[x + 6, y + 96], [x + 24, y + 96 - d * 0.8], [x + 42, y + 96]]); fill('#fbf3da'); ink(6); } path(shape, false); ink(16);
  });
  tile('dome', (w, h) => { path([[0, 0], [w, 0], [w, h], [0, h]]); fill(leaf(h, 0)); scales(0, 0, w, h, 26); border([[0, h - 34], [w, h - 34]], 38, RED, 40); g.fillStyle = LINE; g.fillRect(0, 0, 12, h); });
  // one band of a skirt or an arm, cut into tongues along the bottom
  tile('lame', (w, h) => { const n = 8, pts = [[4, 6], [w - 4, 6], [w - 4, 96]]; for (let i = n; i > 0; i--) { const x1 = i / n * (w - 8) + 4, x0 = (i - 1) / n * (w - 8) + 4; pts.push([x1 - 6, 140], [(x0 + x1) / 2, h - 12], [x0 + 6, 140], [x0, 104]); } path(pts); fill(leaf(0, h)); for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * (w - 8) + 4; path([[x - 22, 98], [x + 22, 98], [x + 18, 132], [x, h - 34], [x - 18, 132]]); fill([RED, LAPIS][i % 2]); ink(5, LIGHT); dot(x, 120, 7, CREAM); } path(pts); ink(11); border([[4, 46], [w - 4, 46]], 40, LAPIS, 40); });
  tile('scales', (w, h) => { const n = 7, pts = [[4, 6], [w - 4, 6], [w - 4, h - 90]]; for (let i = n; i > 0; i--) pts.push([(i - 0.5) / n * w, h - 10], [(i - 1) / n * w + 4, h - 82]); path(pts); fill(leaf(0, h)); inside(() => scales(0, 20, w, h - 60, 34)); border(Array.from({ length: n * 2 + 1 }, (_, i) => [i / (n * 2) * w, i % 2 ? h - 54 : h - 122]), 30, LAPIS, 44); path(pts); ink(13); });
  // a long page with a torn foot, a great initial and a margin of vines
  tile('cape', (w, h) => { const shape = [[8, 6], [w - 8, 6], ...jag(w - 10, w - 22, h * 0.8, 2, 8, 2), ...jag(w - 10, 10, h - 60, 15, 52, 7)]; path(shape); g.save(); g.clip(); vellum(g, 0, 0, w, h, 12); initial(g, 84, 44, 214, 'D'); script(g, 84, 280, 214, h - 420, 25, 21, '#2a1a0c'); vine(44, 60, 1.571, 26, 18, 3); vine(w - 44, 90, 1.571, 26, 18, 8); const q = g.createLinearGradient(0, h - 260, 0, h); q.addColorStop(0, 'rgba(60,24,6,0)'); q.addColorStop(1, 'rgba(40,14,4,.85)'); g.fillStyle = q; g.fillRect(0, h - 260, w, 260); g.restore(); path(shape); ink(9, '#3a1c08'); });
  tile('shield', (w, h) => { path([[0, 0], [w, 0], [w, h], [0, h]]); fill('#5c1210'); for (let i = 0; i < 500; i++) dot(rnd(i, 1) * w, rnd(i, 2) * h, 1 + 3 * rnd(i, 3), i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,150,110,.07)'); vine(66, 70, 1.571, 30, 10, 4); vine(w - 66, 70, 1.571, 30, 10, 14); border([[30, 30], [w - 30, 30], [w - 30, h - 30], [30, h - 30], [30, 30]], 30); dot(w / 2, h / 2, 150, LINE); dot(w / 2, h / 2, 140, LIGHT); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = a + TAU / 12, m = a + TAU / 24, X = w / 2, Y = h / 2; curve([[X + Math.cos(a) * 50, Y + Math.sin(a) * 50], [X + Math.cos(a) * 120, Y + Math.sin(a) * 120], [X + Math.cos(m) * 150, Y + Math.sin(m) * 150], [X + Math.cos(b) * 120, Y + Math.sin(b) * 120], [X + Math.cos(b) * 50, Y + Math.sin(b) * 50]]); fill([LAPIS, RED][i % 2]); ink(6); } dot(w / 2, h / 2, 52, LINE); dot(w / 2, h / 2, 44, GOLD); for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) { path([[x, y], [x + (x ? -120 : 120), y], [x, y + (y ? -120 : 120)]]); fill(GOLD); ink(9); } });
  // point upwards; both edges are cut
  tile('blade', (w, h) => { const m = w / 2, shape = [[m, 8], [m + 40, 90], [m + 52, h * 0.5], [m + 66, h - 40], [m + 40, h - 6], [m - 40, h - 6], [m - 66, h - 40], [m - 52, h * 0.5], [m - 40, 90]]; path(shape); fill(leaf(0, h * 1.5)); path([[m, 60], [m + 17, 160], [m + 24, h - 30], [m - 24, h - 30], [m - 17, 160]]); fill(CREAM); ink(5); g.save(); g.translate(m + 14, 150); g.rotate(Math.PI / 2); script(g, 0, 0, h - 210, 30, 30, 5, '#7a1510'); g.restore(); for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const y = 120 + i * 24; path([[m + s * 27, y], [m + s * 44, y - 12]], false); ink(3.5, 'rgba(60,26,4,.7)'); } path(shape); ink(12); });
  tile('greave', (w, h) => { const shape = [[14, 60], [w / 2, 10], [w - 14, 60], [w - 34, h - 60], [w / 2, h - 12], [34, h - 60]]; path(shape); fill(leaf(0, h)); inside(() => scales(0, 90, w, h, 20)); vine(w / 2, 110, 1.571, 34, 5, 6); border([[20, 78], [w / 2, 32], [w - 20, 78]], 26, RED, 36); border([[36, h - 78], [w / 2, h - 34], [w - 36, h - 78]], 24, LAPIS, 36); path(shape); ink(12); });
  tile('cuff', (w, h) => { const n = 9, pts = [[4, h - 8], [w - 4, h - 8]]; for (let i = n; i >= 0; i--) { pts.push([i / n * (w - 8) + 4, 70]); if (i) pts.push([(i - 0.5) / n * (w - 8) + 4, 10]); } path(pts); fill(leaf(0, h)); for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * (w - 8) + 4; path([[x - 11, 84], [x, 36], [x + 11, 84]]); fill([RED, LAPIS][i % 2]); ink(4); } path(pts); ink(10); border([[4, 128], [w - 4, 128]], 34, LAPIS, 38); border([[4, h - 30], [w - 4, h - 30]], 24, RED, 34); });
  tile('rose', (w) => { const m = w / 2; for (let k = 0; k < 2; k++) for (let i = 0; i < 12; i++) { const a = (i + k / 2) / 12 * TAU, b = 0.26, R = [190, 132][k], r = [90, 40][k]; curve([[m + Math.cos(a - b) * r, m + Math.sin(a - b) * r], [m + Math.cos(a - b) * R * 0.85, m + Math.sin(a - b) * R * 0.85], [m + Math.cos(a) * R * 1.08, m + Math.sin(a) * R * 1.08], [m + Math.cos(a + b) * R * 0.85, m + Math.sin(a + b) * R * 0.85], [m + Math.cos(a + b) * r, m + Math.sin(a + b) * r]]); fill(k ? (i % 2 ? RED : CREAM) : i % 2 ? LAPIS : GOLD); ink(8); } dot(m, m, 60, LINE); dot(m, m, 51, LIGHT); dot(m, m, 24, RED); });
  for (const [n, col] of [['gold', GOLD], ['lapis', LAPIS], ['red', RED], ['cream', CREAM], ['dark', '#120805']]) tile(n, (w, h) => { g.fillStyle = n === 'gold' ? leaf(0, h) : col; g.fillRect(0, 0, w, h); if (n !== 'dark') { path([[0, 0], [w, 0], [w, h], [0, h]]); ink(9); } });
  tile('leaves', (w, h) => { g.fillStyle = '#d8c08c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { path([[0, i * 4], [w, i * 4 + rnd(i) * 2]], false); ink(1.4, `rgba(70,40,14,${0.3 + 0.5 * rnd(i, 4)})`); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------------------------------------------------------------- the folding
const BOTH = new Set(['plume', 'blade', 'red', 'cream', 'rose', 'gold', 'leaves']);      // drawn on either side
/** Gathers sheets. Each one is laid out by a function of u and v, both from 0 to 1, with u to the right in the picture and v down it. */
class Folder {
  constructor(names) { this.names = names; this.parts = []; }
  /** nu, nv: how many folds each way; between them paper is flat. cut: into how many pieces it comes apart. loose: how much the end at v = 1 stirs. mirror: draws it the other way round. */
  sheet(bone, tile, at, { nu = 1, nv = 1, cut = [1, 1], loose = 0, mirror = false, part = [0, 0, 1, 1], both = BOTH.has(tile), from = [0, 0, 0] } = {}) {
    const [X, Y, W, H] = AT[tile], bi = this.names.indexOf(bone), P = [], out = { position: [], uv: [], mid: [], seed: [], loose: [] }, bits = new Map(), out3 = v3(0, 0, 0), e1 = v3(0, 0, 0), e2 = v3(0, 0, 0); if (bi < 0) throw new Error(bone);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i / nu, j / nv));
    let way = 0; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, a = P[k]; e1.subVectors(P[k + nu + 2], a); e2.subVectors(P[k + 1], P[k + nu + 1]); out3.crossVectors(e1, e2); way += out3.x * (a.x - from[0]) + out3.z * (a.z - from[2]) + 0.3 * out3.y * (a.y - from[1]); }      // the drawn side is the one that looks away from the bone
    const uv = (i, j) => { let u = i / nu; const v = lerp(part[1], part[3], j / nv); if (mirror) u = 1 - u; u = lerp(part[0], part[2], u); return [(X + 2 + u * (W - 4)) / S, 1 - (Y + 2 + v * (H - 4)) / S]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], key = `${Math.floor(i / nu * cut[0])} ${Math.floor(j / nv * cut[1])}`; if (!bits.has(key)) bits.set(key, { sum: v3(0, 0, 0), n: 0, seed: [Math.random(), Math.random(), Math.random()], from: [] }); const b = bits.get(key);
      for (const [a, c, d] of way >= 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) { b.from.push(out.position.length / 3); for (const k of [a, c, d]) { const [ii, jj] = q[k], p = P[jj * (nu + 1) + ii]; out.position.push(p.x, p.y, p.z); out.uv.push(...uv(ii, jj)); out.loose.push(loose * (jj / nv) ** 1.5, (jj / nv) * 3 + (ii / nu) + (both ? 100 : 0)); b.sum.add(p); b.n++; } }
    }
    const n = out.position.length / 3; out.mid = new Array(n * 3); out.seed = new Array(n * 3); for (const b of bits.values()) { const m = b.sum.divideScalar(b.n); for (const f of b.from) for (let k = f; k < f + 3; k++) { out.mid.splice(k * 3, 3, m.x, m.y, m.z); out.seed.splice(k * 3, 3, ...b.seed); } }
    const g = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['uv', 2], ['mid', 3], ['seed', 3], ['loose', 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], w)); g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); this.parts.push(g);
  }
  /** Bent round an upright axis from angle a0 to a1 (0 is ahead, towards +z), its outline given by prof: [y, radius, how far forward], from the top down. Each crease stands out a little. */
  wrap(bone, tile, [a0, a1], prof, { sx = 1, sz = 1, at = [0, 0, 0], tip = null, crease = 0.03, ...o } = {}) {
    const nu = o.nu ?? 8, nv = o.nv ?? prof.length - 1, get = (v) => { const f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), k = f - i; return [0, 1, 2].map((c) => lerp(prof[i][c] ?? 0, prof[i + 1][c] ?? 0, k)); };
    this.sheet(bone, tile, (u, v) => { const [y, r, z] = get(v), a = lerp(a0, a1, u), k = 1 + crease * (Math.round(u * nu) % 2 ? 1 : -0.4), p = v3(Math.sin(a) * r * sx * k, y, Math.cos(a) * r * sz * k + z); if (tip) p.applyEuler(tip); return p.add(v3(...at)); }, { ...o, nu, nv });
  }
  /** A box folded out of one colour. */
  box(bone, tile, w, h, d, x, y, z, turn = null) {
    const c = (i, j, k) => { const p = v3((i - 0.5) * w, (j - 0.5) * h, (k - 0.5) * d); if (turn) p.applyEuler(turn); return p.add(v3(x, y, z)); }, face = (a, b, e, f) => this.sheet(bone, tile, (u, v) => a.clone().lerp(b, u).lerp(e.clone().lerp(f, u), v));
    face(c(0, 1, 1), c(1, 1, 1), c(0, 0, 1), c(1, 0, 1)); face(c(1, 1, 0), c(0, 1, 0), c(1, 0, 0), c(0, 0, 0)); face(c(1, 1, 1), c(1, 1, 0), c(1, 0, 1), c(1, 0, 0)); face(c(0, 1, 0), c(0, 1, 1), c(0, 0, 0), c(0, 0, 1)); face(c(0, 1, 0), c(1, 1, 0), c(0, 1, 1), c(1, 1, 1)); face(c(0, 0, 1), c(1, 0, 1), c(0, 0, 0), c(1, 0, 0));
  }
}
const E = (x, y, z, o = 'XYZ') => new THREE.Euler(x, y, z, o);

/** put, glass: from `forge`, for what shines through the holes. */
export function paperArmor(names, small) {
  const F = new Folder(names), turn = (p, e, o) => p.applyEuler(e).add(v3(...o));
  // ---- the body: a breastplate over a shirt of pages, with a collar cut like a ruff
  F.wrap('chest', 'page', [-Math.PI, Math.PI], [[0.30, 0.13], [0.20, 0.185], [0.02, 0.185], [-0.20, 0.150]], { nu: 12, sz: 0.76, cut: [4, 1], crease: 0.05 });
  F.wrap('chest', 'breast', [-1.62, 1.62], [[0.335, 0.185, 0.012], [0.24, 0.250, 0.02], [0.12, 0.272, 0.03], [-0.02, 0.252, 0.035], [-0.14, 0.205, 0.03], [-0.27, 0.185, 0.045]], { nu: 10, sz: 0.84, cut: [3, 2], crease: 0.035 });
  F.wrap('chest', 'back', [1.5, TAU - 1.5], [[0.335, 0.185, -0.012], [0.22, 0.255, -0.02], [0.05, 0.250, -0.02], [-0.12, 0.200, -0.01], [-0.25, 0.185, -0.01]], { nu: 8, sz: 0.80, cut: [2, 2] });
  F.wrap('chest', 'cuff', [-Math.PI, Math.PI], [[0.49, 0.200, 0], [0.42, 0.150, 0], [0.32, 0.120, 0]], { nu: 16, sz: 0.95, cut: [4, 1], crease: 0.09 }); F.wrap('chest', 'page', [-Math.PI, Math.PI], [[0.46, 0.085], [0.26, 0.10]], { nu: 8 });
  // the skirt: a belt with a rose on it, then three bands, each under the last
  F.wrap('hips', 'page', [-Math.PI, Math.PI], [[0.24, 0.150], [0.10, 0.175], [-0.08, 0.190], [-0.16, 0.15]], { nu: 10, sz: 0.80 });
  for (const [i, [y, r, k]] of [[0, [0.14, 0.196, 0.030]], [1, [0.045, 0.222, 0.036]], [2, [-0.05, 0.252, 0.044]]].reverse()) F.wrap('hips', 'lame', [-Math.PI + i * 0.2, Math.PI + i * 0.2], [[y, r - 0.02], [y - 0.075, r + k * 0.6], [y - 0.165, r + k * 1.7]], { nu: 16, sz: 0.86, cut: [6, 1], crease: 0.045, loose: 0.10 });
  F.sheet('hips', 'rose', (u, v) => v3((u - 0.5) * 0.19, 0.10 - (v - 0.5) * 0.19, 0.205 - 0.9 * ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 0.12), { nu: 2, nv: 2 });
  for (const s of [-1, 1]) F.sheet('hips', 'greave', (u, v) => { const a = s * 0.62 + (u - 0.5) * 0.85, r = 0.235 + 0.10 * v; return v3(Math.sin(a) * r, 0.02 - v * 0.34, Math.cos(a) * r * 0.88 + (u === 0.5 ? 0.02 : 0)); }, { nu: 2, nv: 2, loose: 0.08 });
  F.wrap('head', 'dark', [-Math.PI, Math.PI], [[0.30, 0.03], [0.24, 0.10], [0.16, 0.112], [0.02, 0.105], [-0.05, 0.09]], { nu: 8, sz: 0.9, both: true });      // nobody in it
  // ---- the helm: the dragon's face, folded down the middle, under a dome of scales, with horns and his mane
  for (const s of [-1, 1]) {
    F.sheet('head', 'visor', (u, v) => { const a = s * u * 1.62, y = lerp(0.262, -0.045, v), nose = Math.exp(-((v - 0.52) ** 2) / 0.075) * (1 - u) ** 1.6 * 0.135, r = 0.142 + 0.012 * Math.sin(v * 3.1); return v3(Math.sin(a) * r, y - 0.02 * nose, Math.cos(a) * r * 1.08 + nose + 0.004); }, { nu: 5, nv: 6, cut: [2, 2] });
    F.sheet('head', 'dome', (u, v) => { const a = s * (u * 3.1416), h = Math.sin((1 - v) * 1.5), r = 0.150 * Math.cos((1 - v) * 1.5) + 0.004; return v3(Math.sin(a) * r, lerp(0.195, 0.195, v) + h * 0.155, Math.cos(a) * r * 1.10 - 0.004); }, { nu: 6, nv: 4, cut: [2, 1], part: [0, 0, 1, 1] });
    F.sheet('head', 'scales', (u, v) => { const a = s * lerp(1.45, 3.14, u), r = 0.146 + 0.05 * v ** 2; return v3(Math.sin(a) * r, lerp(0.215, -0.075, v), Math.cos(a) * r * 1.1 - 0.01 * v); }, { nu: 4, nv: 3, loose: 0.05 });
    // a horn is a strip rolled into a cone, and an ear a leaf folded once
    F.sheet('head', 'cream', (u, v) => { const t = 1 - v, r = 0.030 * v + 0.0015, c = [s * (0.095 + 0.13 * t - 0.03 * t * t), 0.275 + 0.24 * t ** 1.3, 0.02 - 0.20 * t + 0.02 * t * t], a = u * TAU; return v3(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.5, c[2] + Math.sin(a) * r); }, { nu: 6, nv: 6 });
    F.sheet('head', 'red', (u, v) => { const w = (u - 0.5) * 0.085 * (1 - v) + 0.0005 * u; return v3(s * (0.145 + 0.17 * v), 0.185 + 0.05 * v + w, -0.02 - 0.13 * v + (u === 0.5 ? 0.022 * (1 - v) : 0)); }, { nu: 2, nv: 2, loose: 0.06 });
  }
  F.sheet('head', 'plume', (u, v) => { const a = lerp(-0.60, 1.95, v), r = 0.152 + u * (0.14 + 0.13 * v); return v3(0.012 * Math.sin(u * 5 + v * 9), 0.185 + Math.cos(a) * r, -Math.sin(a) * r * 1.14); }, { nu: 4, nv: 10, cut: [1, 5], mirror: false });
  for (const s of [-1, 1]) {
    const S = s > 0 ? 'L' : 'R', arm = `arm${S}`, fore = `fore${S}`, hand = `hand${S}`, thigh = `thigh${S}`, shin = `shin${S}`, foot = `foot${S}`, tilt = (z, y) => ({ tip: E(0, 0, z), at: [s * 0.012, y, 0] });
    // ---- arms: a rolled page, and three shoulder plates one over the other
    F.wrap(arm, 'page', [-Math.PI, Math.PI], [[0.04, 0.062], [-0.16, 0.068], [-0.33, 0.052]], { nu: 7, part: [0, 0.4, 1, 1] });
    F.wrap(arm, 'lame', [-2.7, 2.7], [[-0.02, 0.120], [-0.09, 0.132], [-0.17, 0.122]], { nu: 10, crease: 0.05, ...tilt(-s * 0.12, -0.03), loose: 0.08, part: [0, 0, 0.75, 1] }); F.wrap(arm, 'lame', [-2.9, 2.9], [[0.05, 0.115], [-0.02, 0.150], [-0.10, 0.150]], { nu: 10, crease: 0.05, ...tilt(-s * 0.25, -0.01), part: [0, 0, 0.75, 1], loose: 0.06 });
    F.wrap(arm, 'scales', [-3.1416, 3.1416], [[0.148, 0.006], [0.128, 0.085], [0.062, 0.148], [-0.028, 0.176]], { nu: 12, crease: 0.05, cut: [3, 1], ...tilt(-s * 0.34, 0.012) });
    F.sheet(arm, 'plume', (u, v) => turn(v3(s * (0.03 + 0.05 * v), 0.13 + u * (0.16 - 0.05 * Math.abs(v - 0.5)), lerp(-0.12, 0.12, v)), E(0, 0, -s * 0.42), [0, 0, 0]), { nu: 2, nv: 3, part: [0, 0.18, 1, 0.52] });
    F.wrap(fore, 'greave', [-2.6, 2.6], [[0.03, 0.070], [-0.10, 0.074], [-0.27, 0.050]], { nu: 8, tip: E(0, s * 1.57, 0) }); F.wrap(fore, 'cuff', [-Math.PI, Math.PI], [[-0.045, 0.118], [-0.13, 0.080], [-0.235, 0.056]], { nu: 9, crease: 0.07, cut: [3, 1] });
    F.sheet(fore, 'rose', (u, v) => v3(s * (0.082 - 0.10 * ((u - 0.5) ** 2 + (v - 0.5) ** 2)), 0.01 - (v - 0.5) * 0.14, -s * (u - 0.5) * 0.14), { nu: 2, nv: 2 });
    F.box(hand, 'gold', 0.085, 0.095, 0.060, 0, -0.045, 0); for (let i = 0; i < 4; i++) { F.box(hand, 'cream', 0.019, 0.052, 0.034, (i - 1.5) * 0.0215, -0.108, 0.014, E(-0.5, 0, 0)); F.box(hand, 'gold', 0.018, 0.026, 0.050, (i - 1.5) * 0.0215, -0.130, 0.046, E(0.2, 0, 0)); } F.box(hand, 'cream', 0.022, 0.060, 0.026, -s * 0.052, -0.070, 0.026, E(-0.6, 0, s * 0.3));
    // ---- legs
    F.wrap(thigh, 'page', [-Math.PI, Math.PI], [[0.02, 0.085], [-0.20, 0.088], [-0.45, 0.062]], { nu: 7 }); F.wrap(thigh, 'scales', [-1.9, 1.9], [[-0.02, 0.100], [-0.16, 0.112], [-0.34, 0.090]], { nu: 6, crease: 0.05, cut: [2, 1] });
    F.wrap(shin, 'page', [-Math.PI, Math.PI], [[0.01, 0.062], [-0.17, 0.072], [-0.42, 0.048]], { nu: 7, part: [0, 0.4, 1, 1] }); F.wrap(shin, 'greave', [-1.8, 1.8], [[0.02, 0.078, 0.01], [-0.16, 0.092, 0.006], [-0.42, 0.064, 0.012]], { nu: 6, crease: 0.05, cut: [2, 1] });
    F.sheet(shin, 'rose', (u, v) => v3((u - 0.5) * 0.17, 0.02 - (v - 0.5) * 0.17, 0.112 - 0.16 * ((u - 0.5) ** 2 + (v - 0.5) ** 2)), { nu: 2, nv: 2 });
    // a shoe is a boat: two sides that meet along a fold in front
    for (const q of [-1, 1]) F.sheet(foot, 'lame', (u, v) => { const z = lerp(-0.075, 0.27, u), w = 0.056 * (1 - smoothstep(u, 0.45, 1)) + 0.0008; return v3(q * w * (0.35 + 0.75 * v), lerp(0.055 - 0.055 * u ** 1.5, -0.052 + 0.06 * smoothstep(u, 0.8, 1), v), z); }, { nu: 5, nv: 2, part: [0, 0, 0.75, 0.9] }); F.wrap(foot, 'cuff', [-Math.PI, Math.PI], [[0.085, 0.078], [0.0, 0.056]], { nu: 7, crease: 0.08, part: [0, 0, 1, 0.7] });
  }
  // ---- the sword: two sheets of gold leaf that meet along both edges, along +z in his right hand
  const H = 'handR', y = -0.10; for (const s of [-1, 1]) F.sheet(H, 'blade', (u, v) => v3(s * 0.016 * (1 - Math.abs(u - 0.5) * 2) * (v > 0.02 ? 1 : 0), y + (u - 0.5) * 0.165, lerp(1.30, 0.12, v)), { nu: 2, nv: 3, cut: [1, 3] });
  F.wrap(H, 'red', [-Math.PI, Math.PI], [[0.13, 0.019], [-0.15, 0.019]], { nu: 6, tip: E(Math.PI / 2, 0, 0), at: [0, y, 0] }); F.sheet(H, 'rose', (u, v) => v3((u - 0.5) * 0.001, y + (u - 0.5) * 0.10, -0.165 + (v - 0.5) * 0.10));
  for (const s of [-1, 1]) for (const q of [-1, 1]) F.sheet(H, 'plume', (u, v) => v3(q * 0.012 * (1 - v), y + s * (0.01 + 0.17 * v), 0.135 + (u - 0.5) * 0.075 * (1 - 0.5 * v) + 0.07 * v * v), { nu: 1, nv: 3, part: [0, 0.1, 1, 0.45] });
  // ---- the book on his left arm, which is his shield
  const L = 'handL', bx = 0.04, by = -0.14; for (const k of [-1, 1]) F.sheet(L, 'shield', (u, v) => v3(bx + k * (u - 0.5) * 0.36, by - (v - 0.5) * 0.49, 0.085 + k * (0.066 + 0.010 * Math.sin(u * 3.1))), { from: [0, 0, 0.085], nu: 3, nv: 1, mirror: k < 0 }); F.box(L, 'leaves', 0.315, 0.445, 0.105, bx + 0.012, by, 0.085); F.wrap(L, 'shield', [-3.1, 0], [[0.245, 0.066], [-0.245, 0.066]], { nu: 4, sx: 0.5, at: [bx - 0.18, by, 0.085], part: [0, 0, 0.12, 1] });
  // ---- loose pages down his back, where a cloak would hang
  for (const [x, a, l, k] of [[-0.10, 0.22, 0.74, 0], [0.11, -0.20, 0.80, 0.02], [0, 0, 0.92, -0.025]]) F.sheet('chest', 'cape', (u, v) => { const w = (u - 0.5) * (0.27 + 0.09 * v), q = v * l; return v3(x + w * Math.cos(a) + a * -0.35 * q, 0.27 - q + 0.05 * Math.sin(v * 7 + x * 9) * v, -0.235 + k - 0.16 * v - 0.02 * Math.cos(u * 6.28) * (0.4 + v) - 0.05 * Math.sin(v * 5 + x * 7) * v); }, { nu: 4, nv: 8, cut: [2, 4], loose: 1 });
  return { metal: mergeGeometries(F.parts), map: drawing(small) };
}

/** Paper takes the light like the dragon does: gold leaf gleams, ink and vellum do not, the inside of a sheet is written on, and loose ends stir. Goes over what `dress` and `brittle` have already added. */
export function papery(m, u) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(), [X, Y, W, H] = AT.page; m.customProgramCacheKey = () => `${key} paper`; m.envMapIntensity = 0.75;
  m.onBeforeCompile = (s) => {
    base(s); s.uniforms.stir = u.stir; s.uniforms.gale = u.gale; s.uniforms.royal = u.royal; s.uniforms.broke = u.broke;
    s.vertexShader = `attribute vec2 loose; uniform float stir; uniform vec3 gale; varying vec3 flat3; varying float twice;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n flat3 = position; twice = step(50., loose.y); transformed += normal * loose.x * (.030 * sin(stir * 3.1 + loose.y * 3.) + .016 * sin(stir * 7.3 + loose.y * 5.)); transformed.z -= loose.x * gale.x * .55; transformed.y += loose.x * gale.x * .20; transformed.x += loose.x * gale.y * .3;');
    s.fragmentShader = `uniform float royal, broke; varying vec3 flat3; varying float twice; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `vec2 q = flat3.xy * 11. + flat3.zz * vec2(7., 3.); float crumple = n2(q) * .6 + n2(q * 2.7 + 3.) * .4;
        vec4 sheet = texture2D(map, vMapUv); if (sheet.a < .5) discard; float gone = broke > 0. ? smoothstep(.7, 3.4, broke) * 1.15 : 0., char = crumple - gone; if (gone > 0. && char < 0.) discard; float gild = smoothstep(.10, .26, sheet.r - sheet.b) * smoothstep(.22, .42, sheet.r) * smoothstep(.16, .10, abs(sheet.g / max(sheet.r, .01) - .42));
        if (royal > .5) { float dye = smoothstep(.05, .14, max(sheet.r, sheet.b) - sheet.g) * (1. - gild); sheet.rgb = mix(sheet.rgb, sheet.bgr * vec3(1.1, 1., 1.), dye); }
        if (!gl_FrontFacing && twice < .5) { gild = 0.; sheet.rgb = texture2D(map, vec2(${(X + 30) / S}, ${1 - (Y + H - 20) / S}) + fract(flat3.xy * vec2(1.3, 1.6) + flat3.z) * vec2(${(W - 60) / S}, ${(H * 0.55) / S})).rgb * .62; }
        sheet.rgb *= mix(vec3(1.), vec3(.94, .84, .66), 1. - gild); if (gone > 0.) sheet.rgb *= smoothstep(.02, .22, char);
        diffuseColor.rgb *= sheet.rgb * (.80 + .40 * crumple);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92, .30 + .22 * crumple, gild);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gild * .92;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); float a = dFdx(crumple) * .012, b = dFdy(crumple) * .012, d = dot(dx, cross(dy, normal)); vec3 g = (cross(dy, normal) * a + cross(normal, dx) * b) * sign(d); normal = normalize(abs(d) * normal - g); }')
      .replace('#include <opaque_fragment>', 'outgoingLight += sheet.rgb * diffuseColor.rgb * vec3(.55, .42, .28) * (1. - gild) * .35 + gild * sheet.rgb * vec3(.20, .11, .03); if (gone > 0.) outgoingLight += (1. - smoothstep(0., .07, char)) * vec3(3.2, 1.05, .15);\n#include <opaque_fragment>');
  };
}

import * as THREE from 'three';
import { forge, rig, lathe, wedge, level } from '../brass.js';
import { sweep, v3 } from '../masonry.js';
import { Reader } from '../library/foes.js';

/**
 * Who still dances in the Hall of Mirrors. Suits of armour that waltz, always two by two, and hands that reach out of the glass.
 * Both are built by code and have no animation clips, and both fly to pieces when they fall.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28318;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
const SILVER = [0.62, 0.64, 0.76], JET = [0.07, 0.07, 0.11], MIDNIGHT = [0.20, 0.21, 0.34], GILT = [0.90, 0.50, 0.24], WINE = [0.42, 0.02, 0.09], PEARL = [0.84, 0.80, 0.90], LIT = [1.5, 0.55, 2.1];

// ================================================================ the dancers
const WALTZER = { kind: 'waltzer', tint: [0.40, 0.40, 0.45], hp: 11, pace: 0.9, scale: 1.0, size: 0.62, wakeRange: 9, near: 2.0, body: 0.5, tall: 1.9, walk: 3.0, run: 10.5, turn: 7, poise: 7, dust: 0.35, fx: 'frost', ail: 'bleed', edge: 0.55, dodge: 0, end: 0.32, smoke: [[0.3, 0.3, 0.36]],
  ring: 3.7, whirl: { damage: 9, reach: 1.35, speed: 5.2, time: 3.4 }, swipe: { damage: 10, reach: 2.4, arc: 1.2, from: 2.2 }, lunge: { damage: 12, reach: 1.5, from: [2.6, 7.5] }, pounce: { damage: 11, reach: 1.3, high: 5.2 } };
/** The host and hostess are a head taller, and turn twice before they part. */
const HOST = { ...WALTZER, hp: 25, scale: 1.3, size: 0.85, wakeRange: 11, near: 2.6, body: 0.7, tall: 2.4, ring: 4.4, run: 11.5, poise: 11, dust: 0.6, whirl: { damage: 13, reach: 1.75, speed: 5.4, time: 4.4 }, swipe: { damage: 14, reach: 3.0, arc: 1.2, from: 2.8 }, lunge: { damage: 16, reach: 1.9, from: [3.0, 8.5] }, pounce: { damage: 15, reach: 1.6, high: 5.6 } };
const J = ['hips', 'chest', 'head', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL'];
/** How they hold themselves, in turns of the joints about x, y and z. */
const POSES = {
  lead: { chest: [-0.06, 0.05, 0], head: [-0.05, 0.35, 0], armL: [-0.45, 0, 1.30], foreL: [-0.45, 0, 0.30], armR: [-0.95, 0, -0.55], foreR: [-1.05, 0, 0.75], handR: [1.9, 0, 0] },
  follow: { chest: [-0.16, 0.05, 0], head: [-0.22, -0.45, 0.12], armR: [-0.45, 0, -1.30], foreR: [-0.45, 0, -0.30], handR: [0.6, 0, 0], armL: [-1.35, 0, 0.30], foreL: [-0.55, 0, -0.2] },
  whirlL: { chest: [-0.04, 0, 0.05], head: [-0.05, 0.3, 0], armL: [-0.45, 0, 1.30], foreL: [-0.45, 0, 0.30], armR: [-0.25, 0, -1.50], foreR: [-0.10, 0, 0], handR: [0.2, -1.4, 0] },
  whirlF: { chest: [-0.28, 0, -0.05], head: [-0.35, -0.3, 0], armR: [-0.30, 0, -1.55], foreR: [-0.10, 0, 0], handR: [0.2, -1.4, 0], armL: [-1.35, 0, 0.30], foreL: [-0.55, 0, -0.2] },
  bow: { chest: [0.75, 0, 0], head: [0.25, 0, 0], armL: [0.4, 0, 0.9], foreL: [-0.5, 0, 0], armR: [-0.7, 0, 0.35], foreR: [-1.6, 0, 0.5], handR: [1.0, 0, 0] },
  guard: { hips: [0, -0.7, 0], chest: [0.02, -0.15, 0], head: [0, 0.75, 0], armR: [-1.05, 0, -0.15], foreR: [-0.65, 0, 0], handR: [0.55, 0, 0], armL: [0.35, 0, 0.75], foreL: [-1.2, 0, 0.3] },
  cock: { hips: [0, -0.9, 0], chest: [0.05, -0.55, 0], head: [0, 1.35, 0], armR: [0.35, 0, -0.75], foreR: [-1.75, 0, 0], handR: [1.4, 0, 0], armL: [-1.25, 0, 0.45], foreL: [-0.25, 0, 0] },
  thrust: { hips: [0.12, 0.25, 0], chest: [0.35, 0.35, 0], head: [-0.25, -0.55, 0], armR: [-1.62, 0, 0.08], foreR: [-0.05, 0, 0], handR: [1.42, 0, 0], armL: [0.85, 0, 0.7], foreL: [-0.2, 0, 0] },
  back: { hips: [0, -0.5, 0], chest: [-0.05, -0.9, 0], head: [0, 1.2, 0], armR: [-1.1, 0, -1.4], foreR: [-0.8, 0, 0], handR: [0.8, 0, 0], armL: [-0.7, 0, 0.5], foreL: [-0.8, 0, 0] },
  sweep: { hips: [0, 0.45, 0], chest: [0.12, 1.0, 0], head: [0, -0.95, 0], armR: [-1.4, 0, 0.6], foreR: [-0.1, 0, 0], handR: [1.35, 0, 0], armL: [0.4, 0, 0.9], foreL: [-0.6, 0, 0] },
  throw: { chest: [-0.30, 0, 0], head: [-0.5, 0, 0], armL: [-2.8, 0, 0.25], foreL: [-0.1, 0, 0], armR: [-2.6, 0, -0.25], foreR: [-0.15, 0, 0], handR: [0.4, 0, 0] },
  soar: { chest: [0.25, 0, 0], head: [-0.4, 0, 0], armR: [-2.7, 0, -0.1], foreR: [-0.05, 0, 0], handR: [1.2, 0, 0], armL: [0.6, 0, 0.9], foreL: [-0.2, 0, 0] },
  grieve: { chest: [0.72, 0, 0], head: [0.65, 0, 0], armL: [-0.8, 0, -0.25], foreL: [-1.3, 0, -0.4], armR: [-0.55, 0, -0.2], foreR: [-0.5, 0, 0], handR: [1.9, 0, 0] },
  reel: { chest: [-0.40, 0.3, 0.12], head: [-0.35, 0, 0.2], armR: [0.3, 0, -1.0], foreR: [-0.5, 0, 0], handR: [0.9, 0, 0], armL: [-0.2, 0, 1.0], foreL: [-0.5, 0, 0] },
};
const MOVES = { lunge: [[0, 'guard'], [0.26, 'cock'], [0.50, 'cock'], [0.58, 'thrust'], [0.84, 'thrust'], [1, 'guard']], swipe: [[0, 'guard'], [0.36, 'back'], [0.44, 'back'], [0.57, 'sweep'], [0.72, 'sweep'], [1, 'guard']] };
const bodies = {};
function dancer(lady) {
  if (!bodies[lady]) {
    const { put, metal, glass, merged } = forge(['hips', 'chest', 'head', 'mouth_socket', 'skirt', ...['L', 'R'].flatMap((S) => ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + S))]), MAIN = lady ? PEARL : MIDNIGHT, DARK = lady ? SILVER : JET, flat = (g, x = 1, z = 1) => g.scale(x, 1, z), ring = (r, t, y, x = 1, z = 1) => flat(new THREE.TorusGeometry(r, t, 6, 28).rotateX(Math.PI / 2), x, z).translate(0, y, 0);
    // plates that overlap like the scales of a fish, each with a thread of gold at its edge
    const lames = (bone, r0, r1, y0, y1, n, { x = 1, z = 1, turn = 0, out = 0.016, colours = [MAIN, DARK] } = {}) => { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = lerp(r0, r1, a), q = lerp(r0, r1, b), u = lerp(y0, y1, a), v = lerp(y0, y1, b); put(metal, flat(lathe([[p * 0.9, u + 0.012], [p + out * 0.4, u], [q + out, v]], 20), x, z).rotateZ(turn), colours[i % colours.length], bone, wedge(4)); put(metal, ring(q + out, 0.0055, v, x, z).rotateZ(turn), GILT, bone); } };
    // a waist like an hourglass, and a breastplate chased with gold
    put(metal, flat(lathe([[0, -0.10], [0.15, -0.09], [0.155, 0.08], [0.115, 0.20], [0, 0.22]], 18), 1.05, 0.82), DARK, 'hips'); put(metal, flat(lathe([[0, -0.20], [0.108, -0.20], [0.120, -0.12], [0.185, 0.03], [lady ? 0.205 : 0.225, 0.13], [0.19, 0.24], [0.10, 0.31], [0, 0.32]], 26), 1.06, 0.80), MAIN, 'chest', wedge(4, 0.26)); for (const [r, y] of [[0.118, -0.17], [0.105, 0.31]]) put(metal, ring(r, 0.015, y, 1.06, 0.82), GILT, 'chest'); put(metal, lathe([[0.06, 0.28], [0.082, 0.31], [0.066, 0.42], [0.07, 0.44]], 16), DARK, 'chest'); lames('chest', 0.075, 0.100, 0.40, 0.31, 3, { out: 0.008 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(metal, sweep([v3(s * 0.015, -0.12 + i * 0.12, 0.125 + i * 0.022), v3(s * 0.08, -0.06 + i * 0.12, 0.135 + i * 0.015), v3(s * 0.13, 0.01 + i * 0.11, 0.110 + i * 0.012), v3(s * 0.10, 0.05 + i * 0.10, 0.128 + i * 0.012)], 0.007, v3(0, 0, 1), 4), GILT, 'chest'); put(glass, new THREE.OctahedronGeometry(0.034).scale(0.8, 1.3, 0.5).translate(0, 0.10, 0.178), LIT, 'chest');
    if (lady) { const fan = 9; for (let i = 0; i < fan; i++) { const a = (i / (fan - 1) - 0.5) * 2.7; put(metal, new THREE.ConeGeometry(0.045, 0.34, 4).scale(1, 1, 0.16).translate(0, 0.17, 0).rotateZ(-a).translate(Math.sin(a) * 0.08, 0.31, -0.13 - 0.02 * Math.cos(a)), i % 2 ? GILT : PEARL, 'chest'); } }      // a ruff of blades
    else { lames('hips', 0.135, 0.165, 0.10, -0.12, 4, { x: 1.06, z: 0.84 }); for (const q of [-1, 1]) put(metal, new THREE.ConeGeometry(0.075, 0.30, 3).scale(1, 1, 0.18).rotateX(Math.PI).rotateZ(q * 0.32).translate(q * 0.075, 0.18, 0.165), JET, 'chest'); put(metal, sweep([v3(-0.17, 0.22, 0.09), v3(-0.02, 0.05, 0.19), v3(0.12, -0.14, 0.12)], 0.030, v3(0, 0, 1), 6, 0.4), WINE, 'chest'); for (const s of [-1, 1]) for (const [i, w] of [0.10, 0.085, 0.07].entries()) put(metal, box(w * 1.5, 0.30, 0.018).rotateX(0.10 + i * 0.05).translate(s * (0.085 + i * 0.008), -0.16 - i * 0.25, -0.13 - i * 0.045), i === 2 ? WINE : i ? MAIN : DARK, 'skirt'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(metal, ball(0.013, s * 0.055, -0.05 + i * 0.075, 0.150 + i * 0.012), GILT, 'chest'); }
    // the head: a masquerade mask that never comes off
    put(metal, lathe([[0, 0.01], [0.082, 0.01], [0.112, 0.08], [0.116, 0.16], [0.092, 0.24], [0.04, 0.285], [0, 0.29]], 20).scale(1, 1, 1.08), DARK, 'head', wedge(2, 0.2)); put(metal, ball(0.108, 0, 0.125, 0.026, 0.96, 1.12, 1.0), [0.86, 0.82, 0.90], 'head'); put(metal, new THREE.ConeGeometry(0.030, 0.09, 6).rotateX(Math.PI / 2 + 0.35).translate(0, 0.115, 0.140), [0.86, 0.82, 0.90], 'head'); put(metal, sweep([v3(-0.045, 0.068, 0.112), v3(-0.02, 0.060, 0.124), v3(0, 0.064, 0.127), v3(0.02, 0.060, 0.124), v3(0.045, 0.068, 0.112)], 0.007, v3(0, 0, 1), 5), WINE, 'head');
    for (const s of [-1, 1]) { put(metal, ball(0.040, s * 0.043, 0.158, 0.100, 1.25, 0.62, 0.8), lady ? WINE : JET, 'head'); put(glass, ball(0.021, s * 0.043, 0.158, 0.128, 1.4, 0.5, 0.6), LIT, 'head'); put(metal, sweep([v3(s * 0.012, 0.185, 0.130), v3(s * 0.05, 0.200, 0.115), v3(s * 0.10, 0.215, 0.065), v3(s * 0.15, 0.27, 0.03)], 0.011, v3(0, 0, 1), 5), GILT, 'head'); }
    if (lady) { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; put(metal, new THREE.ConeGeometry(0.016, i % 2 ? 0.11 : 0.20, 5).translate(0, i % 2 ? 0.055 : 0.10, 0).rotateX(-0.12).translate(Math.sin(a) * 0.10, 0.235, Math.cos(a) * 0.085), GILT, 'head'); if (!(i % 2)) put(glass, ball(0.013, Math.sin(a) * 0.10, 0.44, Math.cos(a) * 0.085 - 0.022), LIT, 'head'); } put(metal, ring(0.104, 0.014, 0.235), GILT, 'head'); }
    else { put(metal, lathe([[0.105, 0.225], [0.21, 0.235], [0.215, 0.248], [0.108, 0.25], [0.10, 0.36], [0.105, 0.37], [0, 0.37]], 22).scale(1, 1, 1.05), JET, 'head', wedge(3, 0.2)); put(metal, ring(0.108, 0.013, 0.265, 1, 1.05), WINE, 'head'); for (let i = 0; i < 3; i++) { const c = [v3(0.10, 0.27, -0.02), v3(0.16, 0.42 + i * 0.03, -0.10), v3(0.14, 0.50 + i * 0.03, -0.26 - i * 0.04), v3(0.10, 0.42, -0.42 - i * 0.05)]; put(metal, sweep(new THREE.CatmullRomCurve3(c).getPoints(12), 0.034 - i * 0.004, v3(1, 0, 0), 6, 0.3), i === 1 ? WINE : PEARL, 'head'); } }
    for (const [s, S] of [[1, 'L'], [-1, 'R']]) {
      const tube = (a, b, l) => lathe([[0, 0.02], [a, 0], [a * 1.05, -l * 0.35], [b, -l * 0.92], [0, -l]], 14); put(metal, flat(lathe([[0, 0.10], [0.065, 0.09], [0.115, 0.04], [0.125, -0.02], [0.11, -0.045]], 18), 1, 1.05).rotateZ(-s * 0.4), MAIN, `arm${S}`, wedge(3)); put(metal, ring(0.120, 0.010, -0.035).rotateZ(-s * 0.4), GILT, `arm${S}`); lames(`arm${S}`, 0.100, 0.066, -0.03, -0.17, 3, { turn: -s * 0.18 }); put(metal, new THREE.TorusGeometry(0.062, 0.008, 5, 16).rotateY(1.57).translate(s * 0.108, 0.030, 0), GILT, `arm${S}`); put(metal, new THREE.ConeGeometry(0.03, 0.10, 5).rotateZ(-s * 1.2).translate(s * 0.135, 0.055, 0), GILT, `arm${S}`); if (!lady) for (let i = 0; i < 15; i++) put(metal, new THREE.CylinderGeometry(0.0055, 0.004, 0.065, 4).translate(Math.sin((i / 14 - 0.5) * 3.0) * 0.128, -0.065, Math.cos((i / 14 - 0.5) * 3.0) * 0.128).rotateY(s * 1.57), GILT, `arm${S}`);
      put(metal, tube(0.050, 0.040, 0.32), DARK, `arm${S}`); put(metal, ball(0.055, 0, 0, 0), MAIN, `fore${S}`); for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 1.9; put(metal, new THREE.ConeGeometry(0.020, 0.085, 4).scale(1, 1, 0.3).translate(0, 0.05, 0).rotateZ(a).rotateY(1.57).translate(s * 0.052, 0, -0.012), i % 2 ? GILT : MAIN, `fore${S}`); } lames(`fore${S}`, 0.050, 0.044, -0.05, -0.15, 2, { out: 0.008 }); put(metal, tube(0.050, 0.036, 0.27), MAIN, `fore${S}`); put(metal, lathe([[0.040, -0.21], [0.078, -0.15], [0.082, -0.143]], 14), GILT, `fore${S}`); put(metal, box(0.070, 0.09, 0.052, 0, -0.05, 0), DARK, `hand${S}`); for (let i = 0; i < 4; i++) put(metal, box(0.016, 0.055, 0.060, (i - 1.5) * 0.018, -0.105, 0.016), MAIN, `hand${S}`);
      if (lady) continue; put(metal, tube(0.076, 0.056, 0.45), DARK, `thigh${S}`); put(metal, lathe([[0.084, -0.05], [0.088, -0.20], [0.064, -0.38]], 16), MAIN, `thigh${S}`, wedge(2)); lames(`thigh${S}`, 0.092, 0.080, -0.02, -0.24, 4); put(metal, ball(0.066, 0, 0, 0.010), GILT, `shin${S}`); put(metal, new THREE.ConeGeometry(0.040, 0.13, 5).scale(1, 1, 0.5).translate(0, 0.075, 0.050), MAIN, `shin${S}`); lames(`shin${S}`, 0.062, 0.050, -0.18, -0.36, 3, { out: 0.010 }); put(metal, lathe([[0.056, -0.05], [0.070, -0.16], [0.045, -0.40], [0.052, -0.42]], 16), MAIN, `shin${S}`, wedge(2)); put(metal, box(0.08, 0.055, 0.15, 0, -0.01, 0.02), JET, `foot${S}`); put(metal, new THREE.ConeGeometry(0.045, 0.20, 8).scale(1, 1, 0.6).rotateX(Math.PI / 2).translate(0, -0.015, 0.18), JET, `foot${S}`);
    }
    const H = 'handR', y = -0.09;
    if (lady) {      // a ball gown of overlapping plates, and a fan with an edge
      const n = 14, rows = [[0.150, 0.02, 0.27, -0.16], [0.255, -0.13, 0.40, -0.36], [0.385, -0.33, 0.52, -0.60], [0.505, -0.57, 0.63, -0.93]]; for (const [j, [r0, y0, r1, y1]] of rows.entries()) for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2) / n * TAU, w = TAU / n * 0.56, pos = [], idx = [], m = 4; for (let q = 0; q <= m; q++) for (let k = 0; k <= m; k++) { const u = (q / m - 0.5) * 2, v = k / m, tip = v === 1 ? 0.035 * (1 - u * u) : 0, r = lerp(r0, r1, v ** 0.9) + 0.016 * (1 - u * u) + 0.010 * v, b = a + u * w; pos.push(Math.sin(b) * r, lerp(y0, y1, v) - tip, Math.cos(b) * r); } for (let q = 0; q < m; q++) for (let k = 0; k < m; k++) { const o = q * (m + 1) + k; idx.push(o, o + 1, o + m + 1, o + 1, o + m + 2, o + m + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); put(metal, g, (i + j) % 7 === 3 ? WINE : j % 2 ? SILVER : PEARL, 'skirt', () => `${i} ${j}`); }
      for (const [r, h] of [[0.285, -0.16], [0.415, -0.36], [0.535, -0.60], [0.650, -0.95]]) put(metal, ring(r, 0.013, h), GILT, 'skirt', wedge(7)); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; put(glass, ball(0.014, Math.sin(a) * 0.655, -0.955, Math.cos(a) * 0.655), LIT, 'skirt'); }
      for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.3, g = new THREE.CylinderGeometry(0.044, 0.010, 0.58, 4).scale(1, 1, 0.12).translate(0, 0.33, 0); put(metal, g.rotateZ(a).rotateX(Math.PI / 2).translate(0, y, 0.02 + i * 0.003), i % 2 ? PEARL : WINE, H, () => i); put(metal, new THREE.ConeGeometry(0.040, 0.13, 4).scale(1, 1, 0.12).translate(0, 0.685, 0).rotateZ(a).rotateX(Math.PI / 2).translate(0, y, 0.02 + i * 0.003), GILT, H, () => i); } put(metal, ball(0.030, 0, y, 0.0), GILT, H);
    } else {      // a rapier with a basket of gold wire
      put(metal, new THREE.CylinderGeometry(0.014, 0.014, 0.17, 8).rotateX(Math.PI / 2).translate(0, y, -0.01), WINE, H); put(metal, ball(0.026, 0, y, -0.11), GILT, H); put(metal, new THREE.TorusGeometry(0.066, 0.008, 6, 18).translate(0, y, 0.085), GILT, H); put(metal, new THREE.SphereGeometry(0.066, 12, 6, 0, TAU, 0, 1.3).rotateX(Math.PI / 2).translate(0, y, 0.045), GILT, H); put(metal, box(0.24, 0.012, 0.012, 0, y, 0.09), GILT, H); put(metal, new THREE.ConeGeometry(0.019, 1.28, 4).scale(1, 1, 0.5).rotateX(Math.PI / 2).translate(0, y, 0.72), [0.80, 0.84, 0.98], H, level(9)); put(glass, new THREE.ConeGeometry(0.006, 1.1, 4).rotateX(Math.PI / 2).translate(0, y + 0.010, 0.70), [0.75, 0.40, 1.15], H);
    }
    bodies[lady] = { ...merged(), metalness: 0.86, roughness: 0.26 };
  }
  const leg = (s, S) => ({ [`thigh${S}`]: ['hips', s * 0.088, -0.03, 0], [`shin${S}`]: [`thigh${S}`, 0, -0.45, 0], [`foot${S}`]: [`shin${S}`, 0, -0.44, 0] }), arm = (s, S) => ({ [`arm${S}`]: ['chest', s * 0.205, 0.20, 0], [`fore${S}`]: [`arm${S}`, 0, -0.32, 0], [`hand${S}`]: [`fore${S}`, 0, -0.28, 0] });
  return rig(bodies[lady], { hips: [null, 0, 0.97, 0], chest: ['hips', 0, 0.36, 0], head: ['chest', 0, 0.42, 0], mouth_socket: ['head', 0, 0.1, 0.13], skirt: ['hips', 0, 0, 0], ...arm(1, 'L'), ...leg(1, 'L'), ...arm(-1, 'R'), ...leg(-1, 'R') });
}

/** What two dancers share: where the dance is, which way it is turning, and what comes next. ring: how far from (x, z) the couple goes round while nobody disturbs it. */
export class Bond {
  constructor(x, z, ring = 0, turn = 0) { Object.assign(this, { x, z, ring, from: turn, list: [], at: v3(x, 0, z) }); this.reset(); }
  reset() { this.a = this.from * 3; this.round = this.from; this.step = 'join'; this.t = 0; this.passes = 0; this.high = 0; this.side = null; this.at.set(this.x, 0, this.z); }
  go(step) { this.step = step; this.t = 0; this.side = null; }
}

export class Waltzer extends Reader {
  constructor(world, spot) { super(dancer(spot.lady ? 1 : 0), spot.mid ? HOST : WALTZER, world, { ...spot, at: [spot.bond.x, spot.bond.z] }, { Wake: 1.25, Swipe: 0.95, Lunge: spot.mid ? 1.25 : 1.15, Whirl: 9, Pounce: 1.4, Throw: 0.9, Grieve: 1.9, Hit: 0.5, Land: 0.3, Hop: 0.5, Taunt: 1, Walk: 1, Idle: 1, Death: 1 }); this.lady = !!spot.lady; this.bond = spot.bond; this.room = world.levels[spot.room]; this.bond.list.push(this); this.reset(); }
  make() { this.now = Object.fromEntries(J.map((n) => [n, [0, 0, 0]])); }
  reset() { if (!this.ready || !this.bond) return; super.reset(); this.bond.reset(); this.mourned = false; this.swirl = 0; this.bit = 0; this.lean = 0; this._set(POSES[this.lady ? 'follow' : 'lead'], 1); this._dance(0); this.u.heat?.value.set(1.4, 0.6, 2.2); }
  /** Its partner, as long as that one stands. */
  get mate() { const m = this.bond.list.find((o) => o !== this); return m && m.target.dead <= 0 ? m : null; }
  get leads() { return !this.mate || !this.lady; }
  get haste() { return (this.c.pace ?? 1) * (this.mourned ? 0.55 : 1); }
  get free() { return this.state === 'stalk'; }
  get aloftNow() { return this.state === 'fall' || (this.state === 'pounce' && this.done); }
  _set(p, k) { for (const n of J) { const a = this.now[n], b = p[n] ?? [0, 0, 0]; for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * k; } }
  _launch() { this._stalk(0.2); }
  _sees(h, at = this.target.pos) { return !this.room.way || this.world.solids.sight(this._v[2].set(at.x, 1.4, at.z), this._v[3].set(h.x, h.y + 1.2, h.z), 0.1) > 0.98; }

  /** Puts it in its place on its side of the couple. */
  _dance(dt) {
    const B = this.bond, r = 0.46 * this.c.scale * (1 + 0.55 * this.swirl), q = B.a + (this.lady ? Math.PI : 0); this.position.x = B.at.x + Math.sin(q) * r; this.position.z = B.at.z + Math.cos(q) * r; this.position.y = 0; this.heading = this.lastYaw = wrap(q + Math.PI + (this.lady ? 1 : -1) * 0.25); this.speed = this.slide = 0;
  }

  _fall() { super._fall(); const m = this.bond.list.find((o) => o !== this); if (m && m.target.dead <= 0 && m.awake) m.lost = true; }
  stun(t) { const did = super.stun(t); if (did && this.bond.step === 'whirl') this.bond.go('flank'); return did; }

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur, B = this.bond, m = this.mate; if (this.leads) B.t += dt; this.swirl = damp(this.swirl, s === 'slash' ? 1 : 0, 5, dt); this.bit -= dt;
    if (s === 'statue') {      // one, two, three, one, two, three
      if (this.leads) { const beat = 0.75 + 0.5 * Math.max(0, Math.sin(this.t * 2.1)) ** 2; B.a += dt * 1.9 * beat; B.round += dt * 0.16 * beat; B.at.set(B.x + Math.sin(B.round) * B.ring, 0, B.z + Math.cos(B.round) * B.ring); } this._dance(dt); this.clock.Walk += dt * 0.9; if (alive && !this.sealed && flat < c.wakeRange && this._sees(h)) this._go('wake', 'Wake'); return [0, 0];
    }
    if (this.lost && !['wake', 'dead', 'gone', 'pounce', 'fall'].includes(s)) { this.lost = false; this.mourned = true; this._go('grieve', 'Grieve'); return [0, 0]; }
    if (s === 'wake') { if (this.st >= D.Wake) { B.go('join'); this._launch(); } return [this.st > 0.35 ? 6 : 0, this.st < 0.5 ? -0.8 : 0]; }
    if (s === 'grieve') { if (this.st >= D.Grieve) { this.flare = 1.5; this.rattle = 1; fx.kick = Math.max(fx.kick, 0.25); this._stalk(0.1); } return [0.5, 0]; }
    if (s === 'stalk') {
      this.think -= dt; B.high = h.y > 2.3 ? B.high + (this.leads ? dt : 0) : 0; if (!alive) return [2, 0]; const see = this._sees(h), may = this.may(), low = h.y < 2.2;
      if (!see) { const w = this.room.way(p, h), a = Math.atan2(w.x - p.x, w.z - p.z); B.t = 0; return [c.turn, c.walk * 1.25 * clamp(1.2 - Math.abs(wrap(a - this.heading)), 0.15, 1), wrap(a - this.heading)]; }
      const spring = B.high > 0.9 && this.think < 0 && may && flat < 9; if (spring && (this.lady || !m)) { if (m && m.free) m._go('throw', 'Throw'); this._go('pounce', 'Pounce'); this.gap = false; B.high = -1.2; return [0, 0]; }
      if (m) {
        const both = this.free && m.free;
        if (B.step === 'join') {      // back into each other's arms, and off they go
          const x = m.position.x - p.x, z = m.position.z - p.z, l = Math.hypot(x, z), a = Math.atan2(x, z);
          if (this.leads && both && l < 1.7 * c.scale && may && low) { B.at.set(p.x + x / 2, 0, p.z + z / 2); B.a = Math.atan2(p.x - B.at.x, p.z - B.at.z); B.v = 0; B.go('whirl'); for (const q of [this, m]) q._go('slash', 'Whirl'); return [0, 0]; }
          if (this.leads && B.t > 3.5) B.go('flank'); return l > 1.1 * c.scale ? [c.turn, c.walk * 1.2, wrap(a - this.heading)] : [c.turn, 0, wrap(a - this.heading)];
        }
        // to either side of the owl, and then both at once
        B.side ??= Math.atan2(p.x - h.x, p.z - h.z) - (this.leads ? 0 : Math.PI); const a = B.side + (this.leads ? 0 : Math.PI) + 0.25 * Math.sin(this.t * 0.7), gx = h.x + Math.sin(a) * c.ring - p.x, gz = h.z + Math.cos(a) * c.ring - p.z, l = Math.hypot(gx, gz); this.set = l < 1.1;
        if (this.leads && both && B.t > 0.5 && may && low && ((this.set && m.set) || B.t > 2.6) && m._sees(h)) { B.passes++; for (const q of [this, m]) { q._go('lunge', 'Lunge'); q.bit = 0; q.gap = false; } return [0, 0]; }
        const go = Math.min(c.walk * 1.45, l * 3), sin = Math.sin(this.heading), cos = Math.cos(this.heading), q = l > 0.05 ? go / l : 0; if (flat < 1.9) return [c.turn, -1.5, off, 2.5]; return [c.turn, (gx * sin + gz * cos) * q, off, (gx * cos - gz * sin) * q];
      }
      // alone: no more manners
      if (this.think < 0 && may && low && Math.abs(off) < 0.6) { if (flat < c.swipe.from) { this._go('swipe', 'Swipe'); return [0, 0]; } if (flat > c.lunge.from[0] && flat < c.lunge.from[1]) { this._go('lunge', 'Lunge'); this.bit = 0; this.gap = false; return [0, 0]; } }
      if ((this.wayT -= dt) < 0) { this.wayT = 0.8 + Math.random(); this.way = Math.random() < 0.5 ? -1 : 1; } return this.think > 0.3 && flat < 5 ? [c.turn, clamp((flat - c.ring) * 1.4, -2, 2), off, this.way * 2.4] : [c.turn, flat < c.near ? 0 : c.walk * 1.3, off];
    }
    if (s === 'slash') {      // the waltz, with an edge to it
      if (!m || m.state !== 'slash') { B.go('flank'); this._stalk(0.4); return [0, 0]; }
      if (this.leads) {
        const to = this.room.way ? this.room.way(B.at, h) : h, x = to.x - B.at.x, z = to.z - B.at.z, l = Math.hypot(x, z) || 1; B.v = damp(B.v, B.t < 0.45 ? 0 : c.whirl.speed, 2, dt); this.vx = damp(this.vx ?? 0, x / l * B.v, 1.7, dt); this.vz = damp(this.vz ?? 0, z / l * B.v, 1.7, dt); if (B.t < 0.1) this.vx = this.vz = 0;
        B.at.x += this.vx * dt; B.at.z += this.vz * dt; this.world.solids.resolve(B.at, { r: 0.85 * c.scale, h: 2 }); B.at.y = 0; B.a += dt * lerp(2.5, 7.2, smoothstep(B.t, 0, 0.7)); if (B.t > c.whirl.time || !alive || (h.y > 2.8 && B.t > 1.2)) { B.passes = 0; B.go('flank'); for (const q of [this, m]) q._stalk(0.3); return [0, 0]; }
      }
      this._dance(dt); this.clock.Walk += dt * 2.2; if (Math.random() < dt * 30 * fx.rich) { const e = this.at('handR', this._v[0]); fx.sparks.add(e.x, e.y, e.z, rand(0.5), rand(0.5), rand(0.5), 0.4, 0.05, this.K.hot, this.K.cool, {}); }
      if (this.bit < 0 && B.t > 0.45 && Math.hypot(h.x - p.x, h.z - p.z) < c.whirl.reach && h.y < 2.0 * c.scale && this._strike(hero, fx, c.whirl.damage, () => true, p, 'bleed')) { this.bit = 0.8; m.bit = 0.8; } return [0, 0];
    }
    if (s === 'lunge') {
      const k = this.st / D.Lunge, go = k > 0.50 && k < 0.82; if (k > 0.24 && k < 0.5) { this.flare = 0.9; if (Math.random() < dt * 40) { const e = this.at('handR', this._v[0]), f = 0.7 * c.scale; fx.sparks.add(e.x + Math.sin(this.heading) * f, e.y, e.z + Math.cos(this.heading) * f, 0, 0.3, 0, 0.25, 0.16, [1.6, 1.5, 2.0], [0.4, 0.3, 0.8], {}); } }
      if (go && !this.gap && flat < c.lunge.reach && h.y - p.y < 2 && this._strike(hero, fx, c.lunge.damage, () => true, p, 'bleed')) this.gap = true;
      if (k >= 1) { if (this.leads && B.passes >= (c === HOST ? 3 : 2)) { B.passes = 0; B.go('join'); } else if (this.leads) B.go('flank'); this._stalk(m ? 0.2 : 0.7 + Math.random() * 0.5); } return [k < 0.44 ? 9 : 0, go ? c.run * (k > 0.74 ? 0.45 : 1) : 0];      // once it has started it goes right past, and through where the other one stood
    }
    if (s === 'swipe') { const k = this.st / D.Swipe; if (!this.done && k >= 0.5) { this.done = true; this._strike(hero, fx, c.swipe.damage, () => flat < c.swipe.reach && Math.abs(off) < c.swipe.arc && h.y - p.y < 2, p, 'bleed'); } if (k >= 1) this._stalk(0.4 + Math.random() * 0.5); return [k < 0.4 ? 7 : 0.4, k > 0.38 && k < 0.58 ? Math.min(5, Math.max(0, (flat - 1.0) * 6)) : 0]; }
    if (s === 'throw') { if (this.st > D.Throw) this._stalk(0.3); return [3, 0]; }
    if (s === 'pounce') {      // up she goes, spinning
      if (!this.done && this.st > 0.42) { this.done = true; this.bit = 0; const l = flat || 1, v = Math.sqrt(30 * clamp(h.y + 0.2, 1.6, c.pounce.high)), fast = Math.min(11, Math.max(0, l - 0.2) * 15 / v); this.vel.set(o.dx / l * fast, v, o.dz / l * fast); this.speed = 0; }
      else if (this.done) { this.vel.y -= 15 * dt; if (!this.gap && this._v[0].copy(h).setY(h.y + 1).distanceTo(this.target.pos) < c.pounce.reach + 0.2) this.gap = this._strike(hero, fx, c.pounce.damage, () => true, p, 'bleed'); if (p.y <= 0.02 && this.vel.y < 0) { this.vel.set(0, 0, 0); this._dust(fx, 14); this._go('land', 'Land'); } } return [this.done ? 0 : 8, 0];
    }
    if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > D.Land) this._stalk(0.6); return [0, 0]; }
    if (s === 'dead' && this.st > c.end) { this._shatter(fx); this._go('gone', null); return [0, 0]; }
    return super._act(dt, o);
  }

  _pose(dt) {
    if (!this.ready || !this.bond || this.state === 'gone') return; const B = this.bones, s = this.state, t = this.t, D = this.dur, L = this.lady;
    if (MOVES[s]) { const mv = MOVES[s], k = clamp(this.st / D[s === 'lunge' ? 'Lunge' : 'Swipe'], 0, 1); let i = 0; while (i < mv.length - 2 && k > mv[i + 1][0]) i++; const [a, A] = mv[i], [b, N] = mv[i + 1], w = smoothstep(k, a, b), mixd = {}; for (const n of J) { const x = POSES[A][n] ?? [0, 0, 0], y = POSES[N][n] ?? [0, 0, 0]; mixd[n] = x.map((v, j) => lerp(v, y[j], w)); } this._set(mixd, 1 - Math.exp(-(this.st < 0.12 ? 18 : 60) * dt)); }
    else this._set(POSES[s === 'statue' ? (L ? 'follow' : 'lead') : s === 'slash' ? (L ? 'whirlF' : 'whirlL') : s === 'wake' ? (this.st < 0.95 ? 'bow' : 'guard') : s === 'grieve' ? 'grieve' : s === 'throw' ? 'throw' : s === 'pounce' ? (this.done ? 'soar' : 'cock') : ['hit', 'dead', 'fall'].includes(s) ? 'reel' : 'guard'], 1 - Math.exp(-(s === 'statue' ? 30 : 9) * dt));
    for (const n of J) B[n].rotation.set(...this.now[n]); const go = this.speed / this.c.scale, side = this.slide / this.c.scale, dance = s === 'statue' || s === 'slash', fast = dance ? 0.55 : Math.min(1, Math.hypot(go, side) / 1.8), run = clamp((Math.abs(go) - 4) / 5, 0, 1); if (!dance) this.clock.Walk += dt * Math.max(Math.abs(go), Math.abs(side)) / lerp(1.5, 3.4, run); const f = this.clock.Walk * TAU * (go < -0.2 ? -1 : 1), amp = lerp(0.42, 0.85, run) * fast, kneel = s === 'grieve' ? smoothstep(this.st, 0, 0.4) * (1 - smoothstep(this.st, 1.5, 1.9)) : 0, dip = s === 'wake' ? smoothstep(this.st, 0, 0.35) * (1 - smoothstep(this.st, 0.8, 1.15)) * 0.35 : 0; let low = 0;
    for (const [q, S, ph] of [[1, 'L', 0], [-1, 'R', Math.PI]]) {
      const sw = Math.sin(f + ph), up = Math.max(0, Math.cos(f + ph)), k = Math.abs(side) > Math.abs(go) ? 0.3 : 1; let th = -sw * amp * k - 0.08 - 0.25 * up * fast - dip - (s === 'lunge' && this.st > 0.5 * D.Lunge ? q * 0.7 : 0), sh = 0.16 + 0.7 * up * fast + dip * 2, z = q * 0.05 + (k < 1 ? sw * 0.22 * Math.sign(side) : 0); th = lerp(th, q > 0 ? -1.3 : 0.25, kneel); sh = lerp(sh, q > 0 ? 1.35 : 1.75, kneel); B[`thigh${S}`].rotation.set(th, 0, z); B[`shin${S}`].rotation.set(sh, 0, 0); B[`foot${S}`].rotation.set(-th - sh + (kneel && q < 0 ? 1.2 : 0), 0, -z); low = Math.max(low, 0.45 * Math.cos(th) + 0.44 * Math.cos(th + sh)); }
    const swell = dance ? 0.035 * Math.max(0, Math.sin(this.clock.Walk * TAU)) : 0; B.hips.position.set(0, low + 0.07 + swell, 0); B.chest.rotation.x += 0.010 * Math.sin(t * 1.6) + 0.10 * run; if (s === 'pounce' && this.done) B.hips.rotation.y += this.st * 14; if (s === 'dead') { const k = smoothstep(this.st, 0, 0.3); B.hips.position.y -= 0.2 * k; }
    // the gown swings out as she turns, and drags behind as she goes
    const flare = dance ? (s === 'slash' ? 1 : 0.35) : s === 'pounce' && this.done ? 1.2 : 0; this.lean = damp(this.lean, flare, 5, dt); if (L) { B.skirt.scale.set(1 + 0.30 * this.lean, 1 - 0.10 * this.lean, 1 + 0.30 * this.lean); B.skirt.rotation.set(clamp(go * 0.045, -0.3, 0.45) + 0.03 * Math.sin(t * 2.3), dance ? -0.25 * this.lean : 0, clamp(-side * 0.05, -0.3, 0.3) + 0.03 * Math.sin(t * 1.9)); } else B.skirt.rotation.set(-0.25 * this.lean - clamp(go * 0.10, -0.1, 0.8) - 0.05 * Math.sin(t * 2.7), 0, 0);
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake' && !dance) { const [a, b, c] = this._v; a.set(0, 1, 0); b.set(Math.cos(this.heading), 0, -Math.sin(this.heading)); c.set(Math.sin(this.heading), 0, Math.cos(this.heading)); this._twist('chest', b, this.nod * 0.8); this._twist('chest', c, this.tilt * 0.8); this.root.updateMatrixWorld(true); }
    this.at('chest', this.target.pos); this.target.pos.y += 0.05 * this.c.scale; this._shine(s === 'dead' ? 1 - smoothstep(this.st, 0, 0.3) : s === 'statue' ? 0.55 + 0.5 * this.twitch : s === 'grieve' ? 0.25 : 1, this.mourned ? 1.7 : 1);
  }
}

// ================================================================ the hands
const HAND = { kind: 'hand', tint: [0.26, 0.30, 0.42], hp: 9, pace: 0.9, scale: 1.0, size: 0.6, wakeRange: 8, near: 1, body: 0.02, tall: 1, turn: 0, walk: 0, poise: 5, dust: 0.4, fx: 'frost', ail: 'bleed', edge: 0.9, dodge: 0, end: 0.22, smoke: [[0.4, 0.42, 0.5]], reach: 3.3, see: 12,
  swipe: { damage: 11, radius: 1.15 }, slam: { damage: 14, radius: 1.5 }, spit: { damage: 9, radius: 0.9, speed: 15, count: 3, from: [3.4, 13] }, out: [3.2, 5.2], away: [1.2, 2.6] };
/** The great ones take a whole mirror to get through, and an owl in the air is not out of their reach. */
const GRASP = { ...HAND, hp: 24, scale: 1.75, size: 1.0, wakeRange: 10, poise: 10, dust: 0.8, reach: 5.6, see: 16, swipe: { damage: 15, radius: 1.8 }, slam: { damage: 19, radius: 2.4 }, spit: { damage: 11, radius: 1.1, speed: 16, count: 5, from: [5, 16] }, out: [4.2, 6.2] };
const ARM = 1.45, FORE = 1.45, FINGERS = [[-0.165, 0.42, 0.27, 0.10], [-0.055, 0.46, 0.31, 0.0], [0.055, 0.45, 0.29, -0.05], [0.160, 0.39, 0.23, -0.14]];
let palm = null;
function handBody() {
  if (!palm) {
    const names = ['arm', 'fore', 'chest', 'mouth_socket', 'thumb0', 'thumb1', ...[0, 1, 2, 3].flatMap((i) => [`f${i}a`, `f${i}b`, `f${i}c`])], { put, metal, glass, merged } = forge(names), G = [0.66, 0.72, 0.90], D = [0.26, 0.30, 0.44], N = [0.9, 1.25, 2.2], along = (pts, seg = 14) => lathe(pts, seg).rotateX(Math.PI / 2);      // everything points along +z
    // forearm like poured glass, with a torn lace cuff of splinters
    put(metal, along([[0.30, -0.6], [0.25, 0], [0.20, 0.5], [0.175, 1.0], [0.18, ARM], [0, ARM + 0.05]]), G, 'arm', (x, y, z) => Math.floor(z / 0.35)); put(metal, along([[0, -0.08], [0.185, 0], [0.195, 0.35], [0.165, 0.85], [0.115, 1.25], [0.108, FORE], [0, FORE + 0.02]]), G, 'fore', (x, y, z) => Math.floor(z / 0.3)); for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const a = (i + j / 2) / 9 * TAU; put(metal, new THREE.ConeGeometry(0.055, 0.34 - j * 0.05, 4).scale(1, 1, 0.22).rotateX(-Math.PI / 2 + 0.55).translate(0, 0.205 - j * 0.02, 0.62 + j * 0.13).rotateZ(a), j % 2 ? D : G, 'fore', () => `${i}${j}`); } for (let i = 0; i < 6; i++) put(glass, sweep([v3(0.16 - i * 0.008, 0.05, 0.2 + i * 0.16), v3(0.13, 0.10 + 0.03 * (i % 2), 0.32 + i * 0.16), v3(0.15 - i * 0.008, 0.02, 0.42 + i * 0.16)], 0.007, v3(0, 0, 1), 4).rotateZ(i * 1.9), N, 'fore');
    // the palm, and the eye in it
    put(metal, ball(0.25, 0, 0, 0.24, 0.98, 0.44, 1.12), G, 'chest', wedge(3)); put(metal, ball(0.135, -0.13, -0.035, 0.14, 1, 0.7, 1.3), G, 'chest'); put(metal, new THREE.TorusGeometry(0.105, 0.022, 7, 22).rotateX(Math.PI / 2).translate(0, -0.108, 0.25), D, 'chest'); put(glass, ball(0.082, 0, -0.100, 0.25, 1.15, 0.45, 0.8), N, 'chest'); put(metal, ball(0.032, 0, -0.140, 0.25, 0.55, 0.4, 1.7), [0.01, 0.01, 0.03], 'chest'); for (let i = 0; i < 4; i++) put(metal, ball(0.060, FINGERS[i][0], 0.045, 0.43, 1, 0.8, 1.1), G, 'chest');
    const seg = (r, l, b, tip) => { put(metal, along(tip ? [[0, -0.03], [r, 0], [r * 0.85, l * 0.45], [r * 0.4, l * 0.8], [0, l]] : [[0, -0.03], [r, 0], [r * 0.86, l * 0.5], [r * 0.95, l], [0, l + 0.02]], 10), G, b); if (tip) put(glass, new THREE.ConeGeometry(r * 0.55, l * 0.75, 5).rotateX(Math.PI / 2).translate(0, r * 0.45, l * 0.72), N, b); else put(metal, ball(r * 1.12, 0, r * 0.1, l), G, b); };
    FINGERS.forEach(([, l], i) => { seg(0.052, l * 0.62, `f${i}a`); seg(0.044, l * 0.46, `f${i}b`); seg(0.036, l * 0.62, `f${i}c`, true); }); seg(0.062, 0.24, 'thumb0'); seg(0.050, 0.32, 'thumb1', true); palm = { ...merged(), metalness: 0.92, roughness: 0.13 };
  }
  const tree = { arm: [null, 0, 0, 0], fore: ['arm', 0, 0, ARM], chest: ['fore', 0, 0, FORE], mouth_socket: ['chest', 0, -0.12, 0.3], thumb0: ['chest', -0.20, -0.02, 0.12], thumb1: ['thumb0', 0, 0, 0.24] }; FINGERS.forEach(([x, l], i) => { tree[`f${i}a`] = ['chest', x, 0.03, 0.46]; tree[`f${i}b`] = [`f${i}a`, 0, 0, l * 0.62]; tree[`f${i}c`] = [`f${i}b`, 0, 0, l * 0.46]; }); return rig(palm, tree);
}
const Z = v3(0, 0, 1);
/** How far each finger is bent, 0 for straight, and how far they are spread. */
const GRIPS = { limp: [0.55, 0.9], open: [0.05, 1.3], claw: [0.62, 1.2], fist: [1.55, 0.3], wave: [0.35, 1.0], flat: [0.0, 0.9] };

export class Hand extends Reader {
  constructor(world, spot) { super(handBody(), spot.mid ? GRASP : HAND, world, spot, { Wake: 0.2, Idle: 1, Walk: 1, Swipe: 1.15, Slam: 1.35, Spit: 1.05, Hit: 0.5, Sink: 0.6, Death: 1, Land: 0.3, Hop: 0.5, Taunt: 1 }); this.glass = world.levels[spot.room].glass; this.home = v3(spot.at[0], 0, spot.at[1]); this.reset(); }
  make() { this.base = v3(0, 1.5, 0); this.n = v3(0, 0, 1); this.tip = v3(0, 0, 0); this.want = v3(0, 0, 0); this.mark = v3(0, 0, 0); this.grip = [0.5, 1]; this.root.rotation.order = 'XYZ'; }
  get aloftNow() { return false; }
  reset() { if (!this.ready || !this.glass) return; super.reset(); if (this.spot) this.spot.taken = null; this.spot = null; this.out = 0; this.rest = 0; this.base.copy(this.home).setY(1.5); this._hide(true); }
  seal(on) { super.seal(on); if (this.hidden) this.target.dead = 1e9; }
  _hide(on) { this.hidden = on; if (this.target.dead < 1e9 || !on) this.target.dead = on ? 1e9 : 0; else if (on) this.target.dead = 1e9; }
  stun(s) { return this.hidden ? false : super.stun(s); }
  _launch() { this._stalk(0.5); }
  _hop() {}
  _leave() { if (this.spot) this.spot.taken = null; this.spot = null; }
  /** The nearest glass that has a view of the owl, and that no other hand is in. */
  _pick(h) {
    let best = null, least = this.c.see; for (const s of this.glass.spots) { if ((s.taken && s.taken !== this) || s.a < this.c.scale * 0.9 || !s.pane?.mesh.visible) continue; const x = h.x - s.at.x, z = h.z - s.at.z, out = x * s.n.x + z * s.n.z; if (out < 0.5) continue; const d = Math.hypot(x, z) + Math.random() * 1.6 + (s === this.last ? 2.5 : 0); if (d > least || this.world.solids.sight(this._v[2].copy(s.at).addScaledVector(s.n, 0.5), this._v[3].set(h.x, h.y + 1, h.z), 0.1) < 0.97) continue; least = d; best = s; }
    if (!best) return false; this._leave(); this.spot = this.last = best; best.taken = this; this.n.copy(best.n); const x = h.x - best.at.x, z = h.z - best.at.z, u = clamp(x * best.side.x + z * best.side.z, -best.a * 0.45, best.a * 0.45); this.base.copy(best.at).addScaledVector(best.side, u); this.base.y = clamp(h.y + 1.2, best.y0 + 0.7 * this.c.scale, Math.max(best.y0 + 0.8 * this.c.scale, best.y1 - 0.5)); this.position.set(this.base.x, 0, this.base.z); this.tip.copy(this.base); return true;
  }
  _surface(k = 0) { return this.mark.copy(this.base).addScaledVector(this.n, k); }
  _splash(fx, n) { const p = this._surface(0.1), s = this.c.scale; for (let i = 0; i < n * fx.rich; i++) { const v = 1 + Math.random() * 3; fx.sparks.add(p.x + rand(0.3) * s, p.y + rand(0.4) * s, p.z + rand(0.3) * s, this.n.x * v + rand(1.4), rand(1.6) + 1, this.n.z * v + rand(1.4), 0.4 + Math.random() * 0.5, 0.05, [1.1, 1.3, 1.9], [0.2, 0.25, 0.6], { rise: -6 }); } }

  _act(dt, o) {
    const { hero, fx, h, alive } = o, c = this.c, s = this.state, D = this.dur, P = this._v[4].set(h.x, h.y + 1.05, h.z), far = P.distanceTo(this.base), front = (P.x - this.base.x) * this.n.x + (P.z - this.base.z) * this.n.z, rest = this.want.copy(this.base).addScaledVector(this.n, 1.5 * c.scale); rest.y += 0.35 * c.scale + 0.12 * Math.sin(this.t * 1.7); rest.x += 0.25 * c.scale * Math.sin(this.t * 0.9); let g = GRIPS.wave, quick = 5;
    if (s === 'statue') { if (alive && !this.sealed && Math.hypot(h.x - this.home.x, h.z - this.home.z) < c.wakeRange) this._go('wake', 'Wake'); return this._idle(); }
    if (s === 'wake') { if (this.st > D.Wake) { this.wait ??= 0; this.rest = this.wait + Math.random() * 0.8; this.wait = 0; this._go('lurk', 'Idle'); } return this._idle(); }
    if (s === 'lurk') { this.rest -= dt; if (alive && this.rest < 0) { if (this._pick(h)) this._go('well', 'Idle'); else this.rest = 0.4; } return this._idle(); }
    if (s === 'well') {      // the glass stirs where it is about to come out
      if (this.st % 0.3 < dt) this.glass.ripple(this._surface()); if (Math.random() < dt * 16) this._splash(fx, 2); if (this.st > 0.95) { this._hide(false); this.glass.ripple(this._surface()); this._splash(fx, 26); this.stay = lerp(c.out[0], c.out[1], Math.random()); this.think = 0; this._go('erupt', 'Idle'); this.gap = false; } return this._idle();
    }
    if (s === 'erupt') { this.out = smoothstep(this.st, 0, 0.35); g = GRIPS.open; if (this.st > 0.55) this._stalk(0.15); }
    else if (s === 'stalk') {
      this.think -= dt; this.stay -= dt; g = GRIPS.wave; if (this.stay < 0 || !alive || front < 0.2) this._go('sink', 'Sink');
      else if (this.think < 0) { if (far < c.reach + 0.5 && this.may()) { this.gap = false; this._go(h.y < 0.8 && Math.random() < 0.4 ? 'slam' : 'swipe', 'Swipe'); this.side = Math.random() < 0.5 ? -1 : 1; } else if (far > c.spit.from[0] && far < c.spit.from[1] && this.maySpit()) { this.spat = 0; this._go('spit', 'Spit'); } else this.think = 0.3; }
    } else if (s === 'swipe') {      // draws back to one side, then rakes across to the other
      const k = this.st / D.Swipe, q = k < 0.45 ? 0 : smoothstep(k, 0.45, 0.68), e = this.aim ??= v3(0, 0, 0); if (k < 0.42) e.copy(P); const l = this._v[0].subVectors(e, this.base), d = clamp(l.length(), 1.1, c.reach); l.normalize(); const a = this.side * lerp(-1.0, 0.75, q), cos = Math.cos(a), sin = Math.sin(a), r = k < 0.45 ? lerp(1.4 * c.scale, d * 0.62, smoothstep(k, 0, 0.3)) : k < 0.72 ? d : lerp(d, 1.4 * c.scale, smoothstep(k, 0.72, 1)); rest.set(this.base.x + (l.x * cos + l.z * sin) * r, this.base.y + l.y * r + (k < 0.45 ? 0.35 : 0) * c.scale, this.base.z + (l.z * cos - l.x * sin) * r); this._keep(rest); g = GRIPS.claw; quick = k < 0.45 ? 8 : 26; if (k < 0.45) this.flare = 0.6;
      if (k > 0.46 && k < 0.74 && !this.gap && this.target.pos.distanceTo(P) < c.swipe.radius) this.gap = this._strike(hero, fx, c.swipe.damage, () => true, this.base); if (k >= 1) this._stalk(0.5 + Math.random() * 0.6);
    } else if (s === 'slam') {      // up over his head, and down
      const k = this.st / D.Slam, e = this.aim ??= v3(0, 0, 0); if (k < 0.45) e.copy(h); const l = this._v[0].subVectors(e, this.base).setY(0), d = Math.min(l.length(), c.reach * 0.92); l.normalize(); rest.set(this.base.x + l.x * d, k < 0.5 ? this.base.y + 1.2 * c.scale : 0.25 * c.scale, this.base.z + l.z * d); g = k < 0.5 ? GRIPS.fist : GRIPS.fist; quick = k < 0.5 ? 8 : 24; if (k < 0.5) this.flare = 0.8;
      if (!this.done && k > 0.60) { this.done = true; const at = this.target.pos.clone().setY(0.2); fx.kick = Math.max(fx.kick, 0.4 * c.scale); this._dust(fx, 22, at); fx.explode('frost', at, c.slam.radius * 0.8, true, 0); this._strike(hero, fx, c.slam.damage, () => Math.hypot(h.x - at.x, h.z - at.z) < c.slam.radius && h.y < 0.9, at); } if (k >= 1) this._stalk(0.8 + Math.random() * 0.6);
    } else if (s === 'spit') {      // a fistful of splinters
      const k = this.st / D.Spit; rest.copy(this.base).addScaledVector(this.n, (k < 0.5 ? 0.9 : 1.9) * c.scale); rest.y += (k < 0.5 ? 0.9 : 0.4) * c.scale; quick = k < 0.5 ? 7 : 20; g = k < 0.52 ? GRIPS.fist : GRIPS.flat; if (k < 0.5) fx.charge('frost', this.at('mouth_socket', this._v[0]).clone(), k / 0.5, 0.10 + 0.06 * c.scale);
      if (!this.done && k >= 0.54) { this.done = true; for (let i = 0; i < c.spit.count; i++) { this._spit(hero); const v = this.shots.at(-1).v, a = (i - (c.spit.count - 1) / 2) * 0.17, x = v.x, z = v.z; v.x = x * Math.cos(a) + z * Math.sin(a); v.z = z * Math.cos(a) - x * Math.sin(a); } } if (k >= 1) this._stalk(1.1 + Math.random());
    } else if (s === 'sink') { this.out = 1 - smoothstep(this.st, 0, D.Sink * 0.9); rest.copy(this.base).addScaledVector(this.n, 0.5); g = GRIPS.open; if (!this.done) { this.done = true; this.glass.ripple(this._surface()); } if (this.st > D.Sink) { this._hide(true); this._splash(fx, 10); this._leave(); this.rest = lerp(c.away[0], c.away[1], Math.random()) * this.haste; this._go('lurk', 'Idle'); } }
    else if (s === 'hit') { g = GRIPS.open; quick = 10; rest.copy(this.base).addScaledVector(this.n, 1.1 * c.scale); rest.y += 0.9 * c.scale; if (this.st > D.Hit) { this.stay = Math.min(this.stay, 0.5); this._stalk(0.2); } }
    else if (s === 'fall' || s === 'land') this._go('hit', 'Hit');
    else if (s === 'dead') { g = GRIPS.claw; this.vel.set(0, 0, 0); if (this.st > c.end) { this._shatter(fx); this._leave(); this.glass.crack(this._surface(), 0.9); this._go('gone', null); return [0, 0]; } }
    this._reach(dt, rest, g, quick, P); return [0, 0];
  }
  _idle() { this.root.visible = false; this.out = 0; this.target.pos.copy(this.base); return [0, 0]; }
  /** Never back through the glass. */
  _keep(p) { const d = (p.x - this.base.x) * this.n.x + (p.z - this.base.z) * this.n.z; if (d < 0.45) p.addScaledVector(this.n, 0.45 - d); return p; }
  _reach(dt, to, [bend, spread], quick, P) { this.tip.lerp(to, 1 - Math.exp(-quick * dt)); this.grip[0] = damp(this.grip[0], bend, 12, dt); this.grip[1] = damp(this.grip[1], spread, 10, dt); (this.eye ??= v3(0, 0, 0)).copy(P); }

  _move(dt) { this.position.set(this.base.x, 0, this.base.z); this.root.rotation.set(0, 0, 0.0); this.rattle = Math.max(0, this.rattle - 2.2 * dt); this.vel.set(0, 0, 0); this._springs(dt, 0, 0); }
  _pose(dt) {
    if (!this.ready || !this.eye || this.state === 'gone' || this.hidden) return; const B = this.bones, S = this.c.scale, [a, b, c, d] = this._v, [q, w, e] = this._q; this.root.visible = this.out > 0.02;
    // two bones from a point behind the glass to where the hand should be, the elbow above and to the side
    a.copy(this.base).addScaledVector(this.n, -0.7 * S); b.copy(this.tip).lerp(this.base, 1 - this.out).addScaledVector(this.n, -(1 - this.out) * 0.9 * S); b.x += 0.12 * this.tilt * S; b.y += 0.3 * this.nod * S; const L1 = ARM * S, L2 = FORE * S, D = b.sub(a), l = clamp(D.length(), 0.4, L1 + L2 - 0.02); D.normalize(); const cos = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1), sin = Math.sqrt(1 - cos * cos); c.set(this.n.z * 0.5, 1, -this.n.x * 0.5); c.addScaledVector(D, -c.dot(D)).normalize();
    d.copy(a).addScaledVector(D, L1 * cos).addScaledVector(c, L1 * sin); const elbow = d.clone(), hand = a.clone().addScaledVector(D, l); B.arm.position.set(a.x - this.position.x, a.y, a.z - this.position.z).divideScalar(S); q.setFromUnitVectors(Z, c.subVectors(elbow, a).normalize()); B.arm.quaternion.copy(q); w.setFromUnitVectors(Z, c.subVectors(hand, elbow).normalize()); B.fore.quaternion.copy(q).invert().multiply(w);
    // the palm turns to what it is after, and the wrist is loose
    const s = this.state, strike = ['swipe', 'slam'].includes(s), dir = c.clone(); b.subVectors(this.eye, hand).normalize(); dir.lerp(b, strike && this.st < 0.5 ? 0.15 : 0.45).normalize(); if (s === 'spit' || s === 'stalk' || s === 'erupt') dir.y += 0.9 - 0.3 * this.out; if (s === 'spit' && this.done) dir.y -= 0.9; if (s === 'slam') dir.y -= this.st > 0.5 * this.dur.Slam ? 1.4 : -0.7; dir.normalize();
    const down = d.copy(b).addScaledVector(dir, -b.dot(dir)); if (down.lengthSq() < 0.01) down.set(0, -1, 0).addScaledVector(dir, dir.y); down.normalize(); if (s === 'swipe') { down.set(this.n.z, 0, -this.n.x).multiplyScalar(this.side).addScaledVector(dir, 0); down.addScaledVector(dir, -down.dot(dir)).normalize(); } const up = down.negate(), side = a.crossVectors(up, dir).normalize(); this._m.makeBasis(side, up, dir); e.setFromRotationMatrix(this._m); (this.wrist ??= e.clone()).slerp(e, 1 - Math.exp(-14 * dt)); B.chest.quaternion.copy(w).invert().multiply(this.wrist);
    const [bend, spread] = this.grip; for (let i = 0; i < 4; i++) { const f = bend * (0.9 + 0.08 * i) + 0.10 * Math.sin(this.t * 3.1 - i * 0.7) * (strike ? 0.3 : 1); B[`f${i}a`].rotation.set(f * 0.85, -FINGERS[i][3] * spread * -1.6, 0); B[`f${i}b`].rotation.set(f * 0.95 + 0.06, 0, 0); B[`f${i}c`].rotation.set(f * 0.75 + 0.05, 0, 0); } B.thumb0.rotation.set(0.25 + bend * 0.3, -0.85 * spread + bend * 0.35, 0); B.thumb1.rotation.set(0.1 + bend * 0.4, 0.25 + bend * 0.35, 0);
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos).addScaledVector(dir, 0.2 * S); this._shine(s === 'dead' ? 1 - smoothstep(this.st, 0, 0.2) : 1);
  }
}

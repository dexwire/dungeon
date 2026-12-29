import * as THREE from 'three';
import { Brass, forge, rig, along } from '../brass.js';
import { Lion, LION } from '../guards.js';
import { Gargoyle } from '../gargoyle.js';
import { v3 } from '../masonry.js';
import { HEAVENS, NOISE } from './kit.js';

/**
 * Constellations that walk. Asleep there is only a handful of dim stars hanging in the dark, in the figure of a beast; when the owl comes near the lines between them light up, and the night sky fills in the body.
 * The hound bites, pounces, and streaks along a line it has drawn on the floor; the lion is a larger one with a mane. The bear sweeps with its paws, brings them down, and throws stars at an owl on the wing. The eagle stoops, and looses feathers.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a, TAU = 6.28318;
const G = 15;

const HOUND = {
  ...LION, hp: 9, scale: 1.12, ledge: 0, size: 0.55, fx: 'star', heat: [0.3, 0.7, 1.6], wakeRange: 10, walk: 2.0, run: 5.8, near: 1.7, body: 0.7, tall: 1.2, poise: 2, dust: 0.45, end: 0.35, gait: {},
  swipe: { damage: 9, reach: 2.1, arc: 0.9, from: 2.2 }, pounce: { damage: 12, reach: 1.2, from: [2.6, 6.8], air: 0.55, high: 3.6 }, streak: { damage: 12, from: [4, 10], far: 10, wide: 0.95, warn: 0.75, rest: 4.5 },
};
const LEO = { ...HOUND, hp: 20, scale: 1.62, size: 0.85, wakeRange: 12, near: 2.3, body: 1.05, tall: 1.7, poise: 4.5, dust: 0.75, walk: 1.9, run: 5.6,
  swipe: { damage: 14, reach: 2.9, arc: 0.9, from: 3.0 }, pounce: { damage: 17, reach: 1.6, from: [3.4, 8], air: 0.62, high: 4.6 }, streak: { damage: 17, from: [4.5, 12], far: 12, wide: 1.25, warn: 0.8, rest: 4 } };
const BEAR = { ...HOUND, hp: 24, scale: 1.5, size: 1.0, wakeRange: 11, walk: 2.3, strafe: 1.3, turn: 3.4, near: 2.6, body: 1.15, tall: 2.0, poise: 6, dust: 0.9, dodge: 0, pace: 1.1, side: 2,
  swipe: { damage: 13, reach: 3.0, arc: 1.1, from: 3.0, combo: 0.6 }, slam: { damage: 18, radius: 4.2, from: 4.4, warn: 1.05 }, spit: { damage: 8, radius: 1.1, speed: 13 }, pounce: null, streak: null };
const EAGLE = { ...HOUND, hp: 7, scale: 1.0, size: 0.55, wakeRange: 11, near: 1.4, body: 0.6, tall: 0.9, walk: 0, turn: 5, fly: 7, hover: 5.2, height: [1.8, 1.0], dodge: 0.3, hop: 2, swipe: { damage: 0, reach: 0, arc: 0, from: 0 }, pounce: null, streak: null, spit: { damage: 6, radius: 0.9, speed: 13 }, dive: { damage: 10, reach: 1.1, speed: 14 } };
const AQUILA = { ...EAGLE, hp: 18, scale: 1.7, size: 0.9, body: 1.0, tall: 1.4, poise: 5, dust: 0.7, fly: 6, hover: 6.4, height: [2.4, 1.2], dive: { damage: 14, reach: 1.6, speed: 14 }, spit: { damage: 8, radius: 1.0, speed: 13 } };
const DURATION = { Wake: 1.3, Idle: 1, Walk: 1, Run: 1, SideL: 1, SideR: 1, Bite: 0.72, Pounce: 1.0, Taunt: 1.5, Land: 0.45, Hit: 0.42, Hop: 0.55, Death: 1, Perch: 1, Fly: 1, Dive: 1, SwipeL: 0.95, SwipeR: 0.95, Slam: 1.7, Spit: 1.3 };

// ---------------------------------------------------------------- putting them together
const STAR = [1.0, 1.25, 1.9], WARM = [1.9, 1.35, 0.75], RED = [2.0, 0.55, 0.35], LINE = [0.34, 0.62, 1.25], HULL = [0.2, 0.3, 0.5];
/** A star with six points. */
function spark(r) { const o = []; for (const [x, y, z] of [[1, 0.17, 0.17], [0.17, 1, 0.17], [0.17, 0.17, 1]]) { const g = new THREE.OctahedronGeometry(r * 1.7).scale(x, y, z); o.push(g); } o.push(new THREE.IcosahedronGeometry(r * 0.5, 0)); return o; }
const up = v3(0, 1, 0);
const rod = (a, b, r) => { const d = v3(0, 0, 0).subVectors(b, a), l = d.length(); return new THREE.CylinderGeometry(r, r, l, 5, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z); };
/** A limb from a to b, r0 thick at one end and r1 at the other, round at both. */
const limb = (a, b, r0, r1) => { const d = v3(0, 0, 0).subVectors(b, a), l = d.length(), n = 5, pts = [new THREE.Vector2(0, -r0)]; for (let i = 1; i <= n; i++) pts.push(new THREE.Vector2(r0 * Math.sin(i / n * Math.PI / 2), -r0 * Math.cos(i / n * Math.PI / 2))); for (let i = 0; i <= n; i++) pts.push(new THREE.Vector2(Math.max(0, r1 * Math.cos(i / n * Math.PI / 2)), l + r1 * Math.sin(i / n * Math.PI / 2))); return new THREE.LatheGeometry(pts, 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(a.x, a.y, a.z); };
const egg = (x, y, z, a, b, c) => new THREE.SphereGeometry(1, 20, 14).scale(a, b, c).translate(x, y, z);

/** How each four-footed beast is made: heights, lengths and widths in metres before scaling. */
const SHAPE = {
  hound: { hip: 0.92, legs: [0.44, 0.50], wide: [0.17, 0.19], long: [0.40, 0.42], neck: [0.16, 0.26], head: [0.24, 0.20], chest: [0.25, 0.33, 0.42], waist: [0.17, 0.21, 0.36], rump: [0.20, 0.25, 0.27], limb: [0.115, 0.05, 0.036], paw: [0.065, 0.05, 0.11], skull: [0.135, 0.14, 0.17], snout: [0.36, 0.075, 0.045], ear: [0.075, 0.24, 0.10], tail: [0.30, 0.075], drop: 0.5, neckw: [0.17, 0.115] },
  lion: { hip: 0.90, legs: [0.44, 0.48], wide: [0.19, 0.22], long: [0.42, 0.44], neck: [0.15, 0.24], head: [0.17, 0.20], chest: [0.30, 0.36, 0.44], waist: [0.21, 0.25, 0.38], rump: [0.23, 0.27, 0.28], limb: [0.14, 0.07, 0.055], paw: [0.09, 0.06, 0.13], skull: [0.17, 0.17, 0.19], snout: [0.25, 0.11, 0.085], ear: [0.06, 0.10, 0.13], tail: [0.32, 0.045], drop: 0.9, neckw: [0.22, 0.17], mane: true },
  bear: { hip: 0.88, legs: [0.42, 0.46], wide: [0.25, 0.29], long: [0.42, 0.44], neck: [0.04, 0.32], head: [0.05, 0.24], chest: [0.40, 0.44, 0.50], waist: [0.38, 0.42, 0.46], rump: [0.36, 0.40, 0.38], limb: [0.19, 0.125, 0.10], paw: [0.135, 0.08, 0.17], skull: [0.21, 0.20, 0.22], snout: [0.30, 0.12, 0.085], ear: [0.075, 0.09, 0.15], tail: [0.08, 0.09], drop: 0.6, neckw: [0.32, 0.22] },
};
const LEGS = [['armL', 'handL', 1, 1], ['armR', 'handR', -1, 1], ['legL', 'footL', 1, 0], ['legR', 'footR', -1, 0]];
const treeOf = (S) => ({ hips: [null, 0, S.hip, -S.long[0] - 0.1], spine: ['hips', 0, 0.03, S.long[0]], chest: ['spine', 0, 0.02, S.long[1]], neck: ['chest', 0, S.neck[0], S.neck[1]], head: ['neck', 0, S.head[0], S.head[1]], jaw: ['head', 0, -0.05, 0.05], mouth_socket: ['head', 0, -0.05, 0.16 + S.snout[0]],
  armL: ['chest', S.wide[1], -0.05, 0.08], handL: ['armL', 0, -S.legs[0], 0], armR: ['chest', -S.wide[1], -0.05, 0.08], handR: ['armR', 0, -S.legs[0], 0], legL: ['hips', S.wide[0], -0.04, 0], footL: ['legL', 0, -S.legs[0], 0], legR: ['hips', -S.wide[0], -0.04, 0], footR: ['legR', 0, -S.legs[0], 0],
  tail0: ['hips', 0, 0.12, -0.2], tail1: ['tail0', 0, 0, -S.tail[0]], tail2: ['tail1', 0, 0, -S.tail[0]] });
const MODELS = {};
function quad(name) {
  if (MODELS[name]) return MODELS[name]; const S = SHAPE[name], tree = treeOf(S), { put, metal, glass, merged } = forge(Object.keys(tree)), O = v3(0, 0, 0), P = (n) => v3(...tree[n].slice(1)), hull = (g, bone) => put(metal, g, HULL, bone), star = (bone, at, r = 0.06, c = STAR) => { for (const g of spark(r)) put(glass, g.translate(at.x, at.y, at.z), c, bone); }, line = (bone, a, b, r = 0.011) => put(glass, rod(a, b, r), LINE, bone, along(0.25));
  const [c, w, u] = [S.chest, S.waist, S.rump]; hull(egg(0, -0.02, -0.02, ...c), 'chest'); hull(egg(0, 0.0, 0.05, ...w), 'spine'); hull(egg(0, -0.02, 0.02, ...u), 'hips'); hull(limb(v3(0, 0.02, -0.1), v3(0, 0.02, -S.long[1]), c[0] * 0.86, w[0] * 1.02), 'chest'); hull(limb(v3(0, 0.01, 0.05), v3(0, 0.03, S.long[0]), u[0] * 0.92, w[0] * 1.02), 'hips'); hull(limb(v3(0, 0, -0.1), P('neck'), S.neckw[0] * 1.15, S.neckw[0]), 'chest'); hull(limb(O, P('head'), S.neckw[0], S.neckw[1]), 'neck');
  const k = S.skull, sn = S.snout; hull(egg(0, 0.03, 0.05, ...k), 'head'); hull(limb(v3(0, 0.01, 0.10), v3(0, -0.015, 0.10 + sn[0]), sn[1] * 1.15, sn[2]), 'head'); hull(limb(v3(0, 0, 0.04), v3(0, -0.02, sn[0]), sn[1] * 0.72, sn[2] * 0.7), 'jaw');
  for (const s of [-1, 1]) { const [r, h, x] = S.ear; hull(new THREE.ConeGeometry(r, h, 9).scale(1, 1, 0.55).rotateX(-0.18).rotateZ(-s * (name === 'hound' ? 0.22 : 0.7)).translate(s * x, k[1] + 0.03 + h * 0.3, 0), 'head'); star('head', v3(s * x * 1.25, k[1] + 0.05 + h * 0.7, -0.03), 0.034); line('head', v3(s * x * 1.25, k[1] + 0.05 + h * 0.7, -0.03), v3(s * k[0] * 0.62, 0.07, 0.17)); star('head', v3(s * k[0] * 0.62, 0.07, 0.17), 0.045, name === 'hound' ? WARM : name === 'bear' ? STAR : WARM); line('head', v3(s * k[0] * 0.62, 0.07, 0.17), v3(0, 0, 0.12 + sn[0]), 0.008); line('head', v3(s * x * 1.25, k[1] + 0.05 + h * 0.7, -0.03), O); }
  star('head', v3(0, 0.0, 0.14 + sn[0]), 0.042); star('jaw', v3(0, -0.03, sn[0] + 0.02), 0.026); line('jaw', O, v3(0, -0.03, sn[0] + 0.02), 0.008); for (const s of [-1, 1]) for (const [z, h] of [[0.04, 0.09], [0.12, 0.05]]) put(glass, new THREE.ConeGeometry(0.014, h, 4).rotateX(Math.PI).translate(s * sn[2] * 0.75, -0.05, 0.10 + sn[0] - z), STAR, 'head');
  for (const [n, r, col] of [['hips', 0.055, STAR], ['spine', 0.05, STAR], ['chest', 0.075, name === 'hound' ? STAR : WARM], ['neck', 0.05, STAR], ['head', 0.05, STAR]]) star(n, v3(0, n === 'head' ? 0.05 : 0.08, 0), r, col); const top = (n) => P(n).add(v3(0, n === 'head' ? 0.05 : 0.08, 0)), from = v3(0, 0.08, 0); line('hips', from, top('spine')); line('spine', from, top('chest')); line('chest', from, top('neck')); line('neck', from, top('head')); star('spine', v3(0, -w[1] * 0.7, 0.1), 0.035); line('spine', v3(0, -w[1] * 0.7, 0.1), top('chest').add(v3(0, -0.3, 0.05)), 0.007);
  for (const [a, h, s, fore] of LEGS) { const [r0, r1, r2] = S.limb, f = fore ? 1 : 1.12, foot = v3(0, -S.legs[1], 0), q = S.paw; hull(limb(O, P(h), r0 * f, r1), a); hull(limb(O, foot, r1, r2), h); hull(egg(0, -S.legs[1] + q[1] * 0.4, q[2] * 0.4, ...q), h); star(a, O, 0.045); star(h, O, 0.045); star(h, v3(0, -S.legs[1] + 0.03, q[2] * 0.7), 0.045); line(a, O, P(h)); line(h, O, v3(0, -S.legs[1] + 0.03, q[2] * 0.7)); const body = fore ? 'chest' : 'hips'; line(body, from, P(a)); for (const x of [-0.5, 0, 0.5]) put(glass, new THREE.ConeGeometry(0.011 + q[0] * 0.05, q[0] * 1.1, 4).rotateX(Math.PI / 2 + 0.35).translate(x * q[0], -S.legs[1] + 0.03, q[2] * 1.35), LINE, h); }
  const T = S.tail; if (name === 'bear') { hull(egg(0, 0, -0.03, 0.09, 0.09, 0.09), 'tail0'); star('tail0', v3(0, 0, -0.08), 0.03); } else { hull(limb(O, v3(0, 0, -T[0]), T[1], T[1] * (name === 'lion' ? 0.8 : 1.35)), 'tail0'); hull(limb(O, v3(0, 0, -T[0]), T[1] * (name === 'lion' ? 0.8 : 1.35), T[1]), 'tail1'); hull(limb(O, v3(0, 0, -T[0] * 0.9), T[1], name === 'lion' ? 0.09 : 0.02), 'tail2'); for (const n of ['tail0', 'tail1', 'tail2']) { star(n, O, 0.032); line(n, O, v3(0, 0, -T[0] * (n === 'tail2' ? 0.95 : 1))); } star('tail2', v3(0, 0, -T[0]), 0.05); }
  line('hips', from, P('tail0'));
  if (S.mane) for (let j = 0; j < 2; j++) for (let i = 0; i < 13; i++) { const a = (i + j * 0.5) / 13 * TAU, l = (j ? 0.44 : 0.36) + 0.06 * Math.sin(i * 5.3), d = v3(Math.sin(a), Math.cos(a) * 0.95, j ? -0.55 : -0.15), o = v3(d.x * 0.10, d.y * 0.10 + 0.02, j ? -0.06 : 0.02), e = o.clone().addScaledVector(d, l), bone = j ? 'neck' : 'head'; if (j) { o.y += 0.12; e.y += 0.12; o.z += 0.12; e.z += 0.12; } hull(limb(o, e, 0.10, 0.012), bone); if (i % 2 === j) { line(bone, o, e, 0.008); star(bone, e, 0.032, WARM); } }
  if (name === 'bear') hull(egg(0, 0.22, 0.12, 0.27, 0.24, 0.34), 'chest'); return (MODELS[name] = { model: merged(), tree, S });
}

const BIRD = { hips: [null, 0, 0, 0], spine: ['hips', 0, 0, 0.1], chest: ['spine', 0, 0, 0.12], neck: ['chest', 0, 0.08, 0.20], head: ['neck', 0, 0.09, 0.13], mouth_socket: ['head', 0, -0.03, 0.26], armL: ['chest', 0.13, 0.06, 0.02], handL: ['armL', 0.62, 0, 0], tipL: ['handL', 0.62, 0, 0], armR: ['chest', -0.13, 0.06, 0.02], handR: ['armR', -0.62, 0, 0], tipR: ['handR', -0.62, 0, 0], legL: ['hips', 0.09, -0.10, -0.02], legR: ['hips', -0.09, -0.10, -0.02], tail0: ['hips', 0, 0, -0.24] };
function bird() {
  if (MODELS.eagle) return MODELS.eagle; const { put, metal, glass, merged } = forge(Object.keys(BIRD)), O = v3(0, 0, 0), hull = (g, bone) => put(metal, g, HULL, bone), star = (bone, at, r = 0.05, c = STAR) => { for (const g of spark(r)) put(glass, g.translate(at.x, at.y, at.z), c, bone); }, line = (bone, a, b, r = 0.010) => put(glass, rod(a, b, r), LINE, bone, along(0.25));
  hull(egg(0, -0.01, 0.0, 0.17, 0.17, 0.26), 'chest'); hull(egg(0, -0.01, -0.02, 0.135, 0.13, 0.27), 'hips'); hull(limb(O, v3(0, 0.09, 0.13), 0.12, 0.085), 'neck'); hull(limb(v3(0, 0, -0.18), v3(0, 0.08, 0.2), 0.12, 0.11), 'chest'); hull(egg(0, 0.02, 0.05, 0.092, 0.09, 0.125), 'head'); hull(limb(v3(0, 0.02, 0.12), v3(0, -0.035, 0.27), 0.05, 0.012), 'head');
  star('head', v3(0, 0.0, 0.25), 0.03); for (const s of [-1, 1]) star('head', v3(s * 0.07, 0.045, 0.12), 0.036, WARM); star('chest', v3(0, 0.05, 0.02), 0.075, WARM); star('hips', v3(0, 0.03, -0.05), 0.045); star('head', v3(0, 0.08, 0), 0.03); line('chest', v3(0, 0.05, 0.02), v3(0, 0.08, 0.20)); line('neck', O, v3(0, 0.15, 0.13)); line('head', v3(0, 0.08, 0), v3(0, 0, 0.25)); line('chest', v3(0, 0.05, 0.02), v3(0, 0.03, -0.27)); line('hips', v3(0, 0.03, -0.05), v3(0, 0, -0.24));
  // feathers: long lozenges of night with a quill of light in each
  const plume = (bone, x, z, a, l, w, y = 0) => { const g = new THREE.SphereGeometry(1, 10, 6).scale(w, 0.014, l / 2).translate(0, 0, -l / 2).rotateY(a).translate(x, y, z); hull(g, bone); const d = v3(-Math.sin(a), 0, -Math.cos(a)); line(bone, v3(x, y + 0.012, z).addScaledVector(d, l * 0.12), v3(x, y + 0.012, z).addScaledVector(d, l * 0.93), 0.0055); return v3(x, y, z).addScaledVector(d, l); };
  for (const s of [-1, 1]) {
    const [arm, hand, tip] = s > 0 ? ['armL', 'handL', 'tipL'] : ['armR', 'handR', 'tipR']; hull(limb(O, v3(s * 0.62, 0, 0), 0.075, 0.055), arm); hull(limb(O, v3(s * 0.62, 0, 0), 0.055, 0.035), hand); hull(limb(O, v3(s * 0.2, 0, -0.05), 0.035, 0.015), tip); for (const b of [arm, hand]) line(b, O, v3(s * 0.62, 0, 0), 0.012); star(arm, O, 0.045); star(hand, O, 0.055); star(tip, O, 0.05);
    for (let i = 0; i < 6; i++) plume(arm, s * (0.04 + i * 0.115), -0.02, -s * 0.05 * i, 0.46 + 0.02 * i, 0.075, 0.004 * i); for (let i = 0; i < 6; i++) plume(hand, s * (0.05 + i * 0.11), -0.01, -s * (0.25 + 0.07 * i), 0.58 + 0.035 * i, 0.075, 0.004 * i); for (let i = 0; i < 6; i++) { const e = plume(tip, s * (0.02 + i * 0.035), -0.01 + i * 0.004, -s * (0.65 + 0.19 * i), 0.76 - 0.02 * i, 0.062, 0.006 * i); if (i % 2) star(tip, e, 0.03); }
    const leg = s > 0 ? 'legL' : 'legR'; hull(limb(O, v3(0, -0.16, 0), 0.06, 0.025), leg); star(leg, v3(0, -0.2, 0.02), 0.032); line(leg, O, v3(0, -0.2, 0.02)); for (const x of [-0.05, 0, 0.05]) put(glass, new THREE.ConeGeometry(0.012, 0.13, 4).rotateX(Math.PI / 2 + 0.7).translate(x, -0.22, 0.06), LINE, leg);
  }
  for (let i = -2; i <= 2; i++) { const e = plume('tail0', i * 0.035, 0, -i * 0.2, 0.50 - 0.03 * Math.abs(i), 0.07, -0.006 * Math.abs(i)); if (!(i % 2)) star('tail0', e, 0.032); } star('tail0', O, 0.04); return (MODELS.eagle = { model: merged(), tree: BIRD });
}

// ---------------------------------------------------------------- the night sky in the shape of a beast
/** Turns a body into a window on the stars. form: how much of it is there. */
function nightly(m, form) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} night`; m.onBeforeCompile = (s) => {
    base(s); s.uniforms.form = form.form; s.uniforms.clock = form.clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 own;').replace('#include <begin_vertex>', '#include <begin_vertex>\nown=position;').replace('#include <project_vertex>', '#include <project_vertex>\n{ float l=length(mvPosition.xyz); vec4 q=projectionMatrix*vec4(mvPosition.xyz*(1.+.30/l),1.); gl_Position.z=q.z/q.w*gl_Position.w; }');      // set back a little, so that the lines inside show through
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 own; uniform float form, clock; ${NOISE} ${HEAVENS}`).replace('#include <map_fragment>', '#include <map_fragment>\nfloat gone=n2(own.xy*7.+own.z*9.)*.65+n2(own.zy*17.+own.x*13.)*.35; if(gone>form*1.12-.04) discard;')
      .replace('#include <opaque_fragment>', `{ vec3 V=normalize(vViewPosition), D=inverseTransformDirection(-V,viewMatrix); vec2 p=vec2(atan(D.x,D.z)*7.,D.y*7.5); float f=1.-abs(dot(V,normal)); vec3 c=vec3(.004,.008,.030)+cloudsAt(p*.8+clock*.02)*1.35+starsAt(p*4.2,.5,clock)*1.1+starsAt(p*1.9+5.,.3,clock)*1.3; c+=vec3(.08,.26,.80)*pow(f,3.2)*1.05+vec3(.75,.95,1.5)*pow(f,9.)*1.0; c+=flash*(vec3(.30,.42,.60)+c); c+=vec3(.5,1.1,2.2)*(1.-smoothstep(0.,.12,form*1.12-.04-gone))*step(form,.98); outgoingLight=c; }
      #include <opaque_fragment>`);
  };
}
const lane = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, span: { value: 1 } }, vertexShader: 'varying vec2 q; void main(){ q=vec2(position.x,-position.z); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 q; uniform float k,span; void main(){ float y=(.5-q.y*.5)*span, x=abs(q.x), d=smoothstep(.10,.03,x)*.9, e=smoothstep(.86,.95,x)*smoothstep(1.,.97,x); float n=fract(y*.5)-.5; vec2 s=vec2(q.x*1.1,n*2.); float star=exp(-dot(s,s)*70.)*2.2+exp(-abs(s.x)*26.-abs(s.y)*5.)*.9; float go=smoothstep(0.,.08,k*1.15-y/span); gl_FragColor=vec4(vec3(.40,.85,1.9)*(d+e*.7+star+.10*step(x,.95))*go*(.4+.6*k)*smoothstep(0.,.05,.5-abs(q.y)*.5),1.); }' }));

/** What they all share. */
class Beast extends Brass {
  constructor(world, built, c, kind) {
    super(rig(built.model, built.tree), c, world); this.kind = this.group.name = kind; Object.assign(this.dur, DURATION); this.S = built.S; this.night = { form: { value: 0 }, clock: { value: 0 } }; for (const m of this.meshes) if (m.material !== this.glow) { nightly(m.material, this.night); this.hull = m; }
    this.p = { up: 0, lean: 0, nod: 0, jaw: 0, reach: 0, lift: 0, tuck: 0, curl: 0 }; this.step = Math.random(); this.marker = lane(); this.marker.visible = false; this.marker.renderOrder = 3; this.group.add(this.marker);
  }
  _plinth() { const [x, z] = this.c.home, [sx, sz] = this.c.face ?? [0, z - 9]; this.solid = [x, z, 0, -1]; this.homeYaw = Math.atan2(sx - x, sz - z); }
  _dust(fx, n, at = this.position) { const w = this.c.dust; if (n > 4) n = Math.ceil(n * w * fx.rich); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = (0.3 + Math.random() * 0.8) * w; fx.sparks.add(at.x + Math.cos(a) * r, at.y + Math.random() * (n < 5 ? 1.8 * w : 0.3), at.z + Math.sin(a) * r, Math.cos(a) * (n < 5 ? 0.3 : 3), Math.random() * 1.8, Math.sin(a) * (n < 5 ? 0.3 : 3), 0.5 + Math.random() * 0.7, 0.05 + 0.03 * w, this.K.hot, this.K.cool, { drag: 2, rise: n < 5 ? 1 : -2 }); } }
  _cull(camera, dist) { super._cull(camera, dist); if (this.hull) { this.hull.castShadow = this.hull.castShadow && this.night.form.value > 0.6; if (this.night.form.value < 0.02) this.hull.visible = false; } }
  update(dt, hero, fx, solids, camera) {
    super.update(dt, hero, fx, solids, camera); const N = this.night; N.clock.value = this.t; const s = this.state; N.form.value = this.broken ? Math.max(0, 1 - this.u.broke.value * 3.2) : s === 'statue' || s === 'gone' ? 0 : s === 'wake' ? smoothstep(this.st, 0.35, 1.15) : 1;
    if (this.broken) { this.glow.emissiveIntensity = 1.5 * Math.exp(-0.5 * this.st) * (0.8 + 0.2 * Math.sin(this.t * 13)); return; } const wake = s === 'statue' ? 0.30 + 0.07 * Math.sin(this.t * 1.7) + 0.08 * Math.sin(this.t * 5.3) : s === 'wake' ? lerp(0.3, 1.5, smoothstep(this.st, 0, 0.5)) : 1.15; this.glow.emissiveIntensity = wake * (1 + 0.9 * (this.flare ?? 0)) + this.u.flash.value * 1.5;
  }
  _flare(dt, on) { this.flare = damp(this.flare ?? 0, on ? 1 : 0, 9, dt); }
}

// ---------------------------------------------------------------- on four feet
class Beast4 extends Beast {
  constructor(world, name, c, kind) { super(world, quad(name), c, kind); this.made = true; this.reset(); }
  reset() { if (!this.made) return; super.reset(); this.position.y = 0; this.hoarse = 99; this.cries = []; this.rest = 1.5 + Math.random() * 2.5; this.marker.visible = false; for (const k in this.p) this.p[k] = 0; this.flare = 0; this.posedOnce = false; }
  get aloftNow() { return this.state === 'fall' || (['pounce', 'hop'].includes(this.state) && this.done); }
  _launch() { this._stalk(0.2 + Math.random() * 0.6); }
  _fall() { this.marker.visible = false; super._fall(); }
  stun(t) { const did = super.stun(t); if (did) this.marker.visible = false; return did; }

  _targets(s) {
    const t = { up: 0, lean: 0, nod: 0, jaw: 0, reach: 0, lift: 0, tuck: 0, curl: 0.35 }, D = this.dur;
    if (s === 'statue') Object.assign(t, { nod: 0.05 }); else if (s === 'wake') { const h = smoothstep(this.st, 0.5, 0.85) * (1 - smoothstep(this.st, 1.0, 1.3)); Object.assign(t, { nod: -0.6 * h, jaw: 0.7 * h, up: -0.05 * h }); }
    else if (s === 'swipe') { const q = this.st / D[this.clip]; Object.assign(t, q < 0.34 ? { up: -0.12, lean: 0.10, nod: 0.15, jaw: 0.3, reach: -0.15 } : q < 0.55 ? { up: 0.02, lean: -0.16, nod: -0.2, jaw: q < 0.45 ? 0.9 : 0, reach: 0.35 } : { nod: 0.05 }); }
    else if (s === 'pounce') Object.assign(t, this.done ? { tuck: this.vel.y > 0 ? 1 : 0.6, reach: 0.5, lean: this.vel.y > 0 ? -0.3 : 0.15, jaw: 0.9, lift: 0.4 } : { up: -0.32, lean: 0.12, nod: -0.05, jaw: 0.3, curl: 0.7 });
    else if (s === 'lunge') Object.assign(t, this.done ? { tuck: 0.7, reach: 0.7, up: -0.14, nod: -0.05, jaw: 0.6 } : { up: -0.30, lean: 0.16, nod: 0.02, jaw: 0.45, curl: 0.8, reach: 0.2 }); else if (s === 'hop') Object.assign(t, this.done ? { tuck: 0.5 } : { up: -0.18 }); else if (s === 'land') t.up = -0.22 * (1 - this.st / D.Land); else if (s === 'taunt') { const h = Math.sin(clamp(this.st / D.Taunt, 0, 1) * Math.PI); Object.assign(t, { nod: -0.75 * h, jaw: 0.7 * h, lean: -0.08 * h }); }
    else if (s === 'hit' || s === 'fall') Object.assign(t, { up: -0.14, lean: 0.12, nod: 0.5, jaw: 0.3 }); else if (s === 'dead') Object.assign(t, { up: -0.25, nod: 0.5, jaw: 0.6, tuck: this.vel.y ? 0.4 : 0 }); else if (s === 'stalk') { t.up = -0.05; t.nod = this.speed > 3 ? 0.1 : 0.05; t.jaw = this.think < 0.5 ? 0.18 : 0; } return t;
  }

  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const s = this.state; if (s === 'statue' && this.posedOnce) return; this.posedOnce = s === 'statue'; const B = this.bones, S = this.S, p = this.p, T = this._targets(s), bear = this.kind === 'bear', q = s === 'pounce' || s === 'lunge' || s === 'swipe' ? 17 : 10; for (const k in T) p[k] = s === 'statue' ? T[k] : damp(p[k], T[k], q, dt);
    const v = this.speed / this.c.scale, side = this.slide / this.c.scale, go = Math.hypot(v, side), run = smoothstep(go, 2.2, 4), stride = lerp(0.62, 1.7, run) * (bear ? 0.9 : 1); this.step += go * dt / stride * Math.sign(v || 1); this.clock.Walk = (this.step % 1 + 1) % 1;
    const t = this.t, wave = Math.sin(this.step * TAU), breath = 0.012 * Math.sin(t * 2.1), stands = p.stand = damp(p.stand ?? 0, s === 'slam' && !this.done ? 1 : 0, s === 'slam' ? 7 : 14, dt);
    const bob = run * 0.07 * wave + (1 - run) * 0.02 * Math.sin(this.step * TAU * 2) * Math.min(1, go), sink = p.up + breath + bob; B.hips.position.set(0, S.hip + sink * lerp(1, 0.75, stands) + 0.02 * stands, -S.long[0] - 0.1 + 0.25 * stands); B.hips.rotation.set(p.lean + run * 0.12 * Math.cos(this.step * TAU) - 1.05 * stands, 0, 0.03 * Math.sin(this.step * TAU) * Math.min(1, go), 'YXZ');
    B.spine.rotation.set(-p.lean * 0.7 - run * 0.18 * Math.cos(this.step * TAU) - 0.1 * stands, 0, 0); B.chest.rotation.set(-p.lean * 0.6 + run * 0.08 * Math.cos(this.step * TAU) + 0.15 * stands, 0, 0); B.neck.rotation.set(p.nod * 0.5 - p.lean * 0.3 + 0.4 * stands, 0, 0); B.head.rotation.set((name(this) === 'hound' ? 0.28 : 0.2) + p.nod * 0.5 + 0.45 * stands, 0, 0); B.jaw.rotation.set(0.08 + p.jaw * 0.62 + 0.4 * stands, 0, 0);
    for (let i = 0; i < 3; i++) B[`tail${i}`].rotation.set(-[S.drop, -0.35, -0.35][i] + (i ? 0 : 0.5 * run) + (i ? 0.2 * p.curl : -0.5 * p.curl) + 0.07 * Math.sin(t * 2.3 + i), 0.20 * Math.sin(t * 3.1 - i * 0.9) + (i ? 0 : 0.1 * wave), 0, 'YXZ');
    this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); this._watch(dt, hero, s); }
    // the feet: planted, or stepping in pairs; then the legs are bent to reach them
    const paw = s === 'swipe' && bear ? this._paw() : null; for (const [arm, hand, sx, fore] of LEGS) {
      const trot = (sx > 0) === !!fore ? 0 : 0.5, gallop = fore ? 0.5 + (sx > 0 ? 0.08 : 0) : (sx > 0 ? 0.08 : 0), ph = (((this.step + lerp(trot, gallop, run)) % 1) + 1) % 1, air = ph < 0.45 ? Math.sin(ph / 0.45 * Math.PI) : 0, fwd = ph < 0.45 ? lerp(-0.5, 0.5, smoothstep(ph / 0.45, 0, 1)) : lerp(0.5, -0.5, (ph - 0.45) / 0.55), amt = Math.min(1, go * 1.6), z0 = fore ? S.long[1] - 0.02 + (bear ? 0.06 : 0) : -S.long[0] - 0.14;
      const f = this._v[0].set(sx * (S.wide[fore ? 1 : 0] + 0.02) + fwd * stride * 0.5 * amt * side / (go || 1), 0.03 + air * amt * lerp(0.13, 0.26, run), z0 + fwd * stride * lerp(0.55, 0.62, run) * amt * (go ? Math.abs(v) / go : 0));
      if (p.tuck > 0.02) { f.y += p.tuck * (fore ? 0.42 : 0.18); f.z += p.tuck * (fore ? 0.42 : -0.38); } if (fore) { f.z += p.reach * 0.35; f.y += p.lift * 0.3; if (stands > 0.02) f.lerp(this._v[1].set(sx * (S.wide[1] + 0.22), 1.55 + 0.05 * Math.sin(t * 9 + sx), -0.05), stands); if (paw && paw.side === sx) f.lerp(paw.at, paw.k); } else if (stands > 0.02) f.x *= 1 + 0.4 * stands;
      this._reach(arm, hand, f.applyMatrix4(this.root.matrixWorld), fore ? -1 : 1);
    }
    this.root.updateMatrixWorld(true); this.at('chest', this.target.pos).lerp(this.at('spine', this._v[0]), 0.4); this._flare(dt, (['pounce', 'lunge', 'swipe', 'slam', 'spit'].includes(s) && !this.done)); this.u.fire.value = 0;
  }
  /** A bear's blow comes round from the side. */
  _paw() { const q = this.st / this.dur[this.clip], sx = this.clip === 'SwipeL' ? 1 : -1, a = q < 0.36 ? smoothstep(q, 0, 0.3) : 1, sw = smoothstep(q, 0.34, 0.50); this.sweep ??= v3(0, 0, 0); return { side: sx, at: this.sweep.set(sx * lerp(0.85, -0.45, sw), lerp(1.15, 0.45, sw), lerp(0.55, 1.05, Math.sin(sw * Math.PI * 0.6))), k: a * (1 - smoothstep(q, 0.62, 0.85)) }; }
  _reach(arm, hand, to, bend) {
    const A = this.bones[arm], H = this.bones[hand], S = this.S, m = this._m2 ??= new THREE.Matrix4(), d = to.applyMatrix4(m.copy(A.parent.matrixWorld).invert()).sub(A.position), a = S.legs[0], b = S.legs[1], L = clamp(d.length(), Math.abs(a - b) + 0.12, a + b - 0.004), th = Math.atan2(-d.z, Math.hypot(d.x, d.y)), al = Math.acos(clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1)), ga = Math.acos(clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1));
    A.rotation.set((d.y > 0 ? -Math.PI - th : th) - bend * al, 0, d.y > 0 ? Math.atan2(-d.x, d.y) : Math.atan2(d.x, -d.y), 'ZXY'); H.rotation.set(bend * (Math.PI - ga), 0, 0);
  }
  /** The eyes stay on the owl. */
  _watch(dt, hero, s) {
    const watch = !['pounce', 'lunge', 'hit', 'fall', 'dead', 'taunt', 'slam'].includes(s) && !hero.down; this.look = damp(this.look, watch ? 1 : 0, 5, dt); if (this.look < 0.02) return;
    const [a, b, c] = this._v, [q, pq, id] = this._q; this.at('head', a); b.set(Math.sin(this.heading), 0, Math.cos(this.heading)); c.copy(hero.position); c.y += 1.3; c.sub(a).normalize(); c.y = clamp(c.y, -0.3, 0.7); c.normalize(); q.setFromUnitVectors(b, c); const an = 2 * Math.acos(clamp(Math.abs(q.w), 0, 1)), f = this.look * 0.5 * Math.min(1, 0.95 / Math.max(an, 0.01)); for (const n of ['neck', 'head']) { const o = this.bones[n]; o.parent.getWorldQuaternion(pq); id.identity().slerp(q, f); o.quaternion.premultiply(pq.clone().invert().multiply(id).multiply(pq)); o.updateMatrixWorld(true); }
  }
}
const name = (b) => (b.kind === 'hound' && b.big ? 'lion' : b.kind);

export class Hound extends Beast4 {
  constructor(world, { at, mid = false, face }) { super(world, mid ? 'lion' : 'hound', { ...(mid ? LEO : HOUND), home: at, face }, 'hound'); this.big = mid; }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, K = c.streak;
    if (s === 'stalk') { this.rest -= dt; if (alive && this.rest < 0 && this.think < 0.4 && flat > K.from[0] && flat < K.from[1] && h.y < 2 && Math.abs(off) < 0.5 && this.may()) { this.rest = K.rest * (0.8 + 0.6 * Math.random()); this._go('lunge', 'Pounce'); this.cut = false; return [0, 0]; } }
    if (s === 'lunge') {                                                  // draws a line, then goes along it
      const M = this.marker, u = M.material.uniforms; if (this.st < K.warn) {
        if (this.st < K.warn * 0.72 || !this.path) { const a = this.st < K.warn * 0.72 ? this.heading : this.path.yaw, x = Math.sin(a), z = Math.cos(a), at = this._v[0].set(p.x, 0.8, p.z), far = K.far * this.world.solids.sight(at, this._v[1].set(p.x + x * K.far, 0.8, p.z + z * K.far)); this.path = { yaw: a, x, z, far: Math.max(1, far - c.body), ox: p.x, oz: p.z }; }
        const P = this.path; M.visible = true; u.k.value = smoothstep(this.st, 0, K.warn * 0.8); u.span.value = P.far; M.position.set(P.ox + P.x * P.far / 2, p.y + 0.07, P.oz + P.z * P.far / 2); M.rotation.y = P.yaw; M.scale.set(K.wide, 1, P.far / 2); return [this.st < K.warn * 0.72 ? 7 : 0, 0];
      }
      const P = this.path, T = P.far / 30, k = Math.min(1, (this.st - K.warn) / T); if (!this.done) { this.done = true; this.left = 0; this.speed = 0; fx.kick = Math.max(fx.kick, 0.3); } const d = k * P.far - this.left; this.left += d;
      if (k <= 1 && d > 0) { p.x += P.x * d; p.z += P.z * d; for (let i = 0; i < 9; i++) { const q = Math.random() * d; fx.sparks.add(p.x - P.x * q + rand(0.3), p.y + 0.2 + Math.random() * 1.0 * c.scale, p.z - P.z * q + rand(0.3), P.x * 3, rand(0.5), P.z * 3, 0.3 + Math.random() * 0.4, 0.07, this.K.hot, this.K.cool, { drag: 3 }); } }
      if (!this.cut && k < 1) { const x = h.x - P.ox, z = h.z - P.oz, a = x * P.x + z * P.z, b = Math.abs(x * P.z - z * P.x); if (a > -0.3 && a < this.left + 1.0 && a > this.left - 2.5 - d && b < K.wide && h.y < p.y + 1.5 && this._strike(hero, fx, K.damage, () => true)) this.cut = true; }
      u.k.value = Math.max(0, 1 - (this.st - K.warn - T) * 4); if (this.st > K.warn + T + 0.25) { M.visible = false; this.path = null; this.speed = 3; this._go('land', 'Land'); } return [0, 0];
    }
    if (s === 'dead') { if (this.st > c.end) { this.marker.visible = false; this._shatter(fx); this._go('gone', null); } return [0, 0]; } if (s === 'gone') return [0, 0];
    return Lion.prototype._act.call(this, dt, o);
  }
}
// Lion's own _act falls back on super, which for a borrowed method is still the gargoyle's

export class Bear extends Beast4 {
  constructor(world, { at, face }) { super(world, 'bear', { ...BEAR, home: at, face }, 'bear'); const m = this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), ringMaterial([0.45, 0.9, 1.9])); m.visible = false; m.renderOrder = 3; this.group.add(m); }
  reset() { super.reset(); if (this.ring) this.ring.visible = false; this.salvo = 3; }
  _fall() { this.ring.visible = false; super._fall(); }
  stun(t) { const did = super.stun(t); if (did) this.ring.visible = false; return did; }
  _targets(s) { const t = super._targets(s); if (s === 'swipe') { const q = this.st / this.dur[this.clip]; Object.assign(t, { up: -0.05, lean: q < 0.34 ? -0.05 : 0.05, nod: 0, jaw: q < 0.6 ? 0.6 : 0, reach: 0 }); } if (s === 'spit') { const q = this.st / this.dur.Spit; Object.assign(t, { nod: q < 0.5 ? -0.5 : 0.1, jaw: q < 0.75 ? 0.8 : 0, up: -0.05 }); } if (s === 'slam' && this.done) Object.assign(t, { up: -0.2, nod: 0.3 }); return t; }
  _launch() { const h = this.owl; if (h && h.y > 2 && this.may()) this._go('spit', 'Spit'); else this._stalk(0.3 + Math.random() * 0.4); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, D = this.dur; this.owl = h;
    if (s === 'stalk') { this.salvo -= dt; if (alive && this.may() && Math.abs(off) < 0.6) { if (this.think < 0 && h.y < 1.8 && flat < c.slam.from && Math.random() < 0.4) { this._go('slam', 'Slam'); return [0, 0]; } if (this.salvo < 0 && flat > 6 && flat < 16) { this.salvo = 5 + Math.random() * 3; this._go('spit', 'Spit'); return [0, 0]; } } }
    if (s === 'slam') {
      const t0 = c.slam.warn, M = this.ring, x = p.x + Math.sin(this.heading) * 1.3, z = p.z + Math.cos(this.heading) * 1.3; if (!this.done) { M.visible = true; M.position.set(x, p.y + 0.07, z); M.scale.setScalar(c.slam.radius); M.material.uniforms.k.value = this.st / t0; }
      if (!this.done && this.st >= t0) { this.done = true; M.visible = false; const at = v3(x, p.y + 0.2, z); fx.explode('star', at, c.slam.radius * 0.75, true); this._dust(fx, 40, at); this._strike(hero, fx, c.slam.damage, () => Math.hypot(h.x - x, h.z - z) < c.slam.radius && h.y < p.y + 0.9, at); }
      if (this.st > D.Slam) this._stalk(1 + Math.random()); return [this.st < t0 * 0.7 ? 3 : 0, 0];
    }
    if (s === 'spit') { const k = this.st / D.Spit, at = this.at('mouth_socket', this._v[0]).clone(); if (k < 0.45) fx.charge('star', at, k / 0.45, 0.14); for (let i = 0; i < 3; i++) if (this.n0 !== i && k > 0.46 + i * 0.12 && k < 0.5 + i * 0.12) { this.n0 = i; this._spit(hero); } if (k >= 1) { this.n0 = -1; this._stalk(0.8 + Math.random()); } return [4, 0]; }
    if (s === 'dead') { if (this.st > c.end) { this._shatter(fx); this._go('gone', null); } return [0, 0]; } if (s === 'gone') return [0, 0]; if (s === 'taunt' && this.st < dt * 2) this.roars = true;
    return Gargoyle.prototype._act.call(this, dt, o);
  }
}
/** A star in a ring on the floor; it closes as the blow lands. */
export const ringMaterial = (colour) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Vector3(...colour) } }, vertexShader: 'varying vec2 q; void main(){ q=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 q; uniform float k; uniform vec3 c; void main(){ float l=length(q); if(l>1.) discard; float a=atan(q.x,q.y), star=smoothstep(.025,.0,abs(l-(.22+.55*pow(abs(cos(a*3.)),5.)))), e=smoothstep(.93,.965,l)*smoothstep(1.,.98,l)+star*.6+.7*smoothstep(.03,.0,abs(l-(1.-k)))+.09+.10*k*step(1.-k,l); gl_FragColor=vec4(c*e*(.35+.65*k),1.); }' });

// ---------------------------------------------------------------- on the wing
export class Eagle extends Beast {
  constructor(world, { at, y = 3.4, mid = false, face }) { super(world, bird(), { ...(mid ? AQUILA : EAGLE), home: at, face }, 'eagle'); this.high = y; this.big = mid; this.made = true; this.reset(); }
  reset() { if (!this.made) return; super.reset(); this.position.y = this.high; this.beat = Math.random(); this.fold = 0; this.tumble = 0; this.quills = 2 + Math.random() * 3; this.n0 = 0; this.target.pos.copy(this.position); }
  _stalk() { if (this.target.dead > 0) return; this._launch(); this.vel.y = 3.5; }
  _launch() { this.side = Math.random() < 0.5 ? -1 : 1; this.think = (1 + Math.random()) * this.haste; this.charge = 0; this._go('fly', 'Fly'); }
  _hop() {}
  get aloftNow() { return ['fly', 'aim', 'dive', 'fall', 'volley', 'wake'].includes(this.state); }
  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, g = this.world.solids.ground(p.x, p.z, p.y);
    if (s === 'fly' && alive && (this.quills -= dt) < 0 && flat < 13 && flat > 3 && this.st > 0.8 && this.may()) { this.quills = 4.5 + Math.random() * 3; this.n0 = 0; this._go('volley', 'Fly'); return [6, 0]; }
    if (s === 'volley') {                                                 // rears back with its wings spread, and looses three
      this.vel.multiplyScalar(Math.exp(-4 * dt)); const T = 0.8, n = this.big ? 5 : 3; if (this.st < T) fx.charge('star', this.at('chest', this._v[0]).clone(), this.st / T, 0.16 * c.scale); while (this.n0 < n && this.st > T + this.n0 * 0.10) { this._quill(hero, (this.n0 - (n - 1) / 2) * 0.17); this.n0++; } if (this.st > T + 0.75) this._launch(); return [7, 0];
    }
    if (s === 'wake') { this.vel.set(0, 0.3, 0); if (this.st > this.dur.Wake) this._launch(); this.u.stone.value = 0; return [this.st > 0.6 ? 5 : 0, 0]; }
    if ((s === 'dive' || s === 'fall') && p.y <= g + 0.15 && this.vel.y < 0) { p.y = g + 0.1; this._dust(fx, 14); this.vel.set(0, 0, 0); this._go('land', 'Land'); return [0, 0]; }
    if (s === 'dive' && this.done && this.st > 0.2) { this.vel.y = Math.max(this.vel.y, 2); if (this.st > 0.45) this._launch(); return [0, 0]; }
    if (s === 'land') { this.vel.set(0, 0, 0); if (this.st > this.dur.Land && !(this.stunned > 0)) this._stalk(); return [0, 0]; }
    if (s === 'hit') { if (this.st > this.dur.Hit) this._stalk(); return [0, 0]; }
    if (s === 'dead') { if (this.st > c.end) { this._shatter(fx); this._go('gone', null); } return [0, 0]; } if (s === 'gone') return [0, 0];
    return Gargoyle.prototype._act.call(this, dt, o);
  }
  _quill(hero, a) { const from = this.at('chest', this._v[0]).clone(), d = this._v[1].copy(hero.position).setY(hero.position.y + 1.1).sub(from).normalize().multiplyScalar(this.c.spit.speed); this.shots.push({ p: from, v: v3(d.x * Math.cos(a) + d.z * Math.sin(a), d.y, d.z * Math.cos(a) - d.x * Math.sin(a)), age: 0 }); this.shot = true; }
  _pose(dt, hero) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, s = this.state, down = ['land', 'hit', 'fall', 'dead'].includes(s), dive = s === 'dive', rear = s === 'volley' && this.st < 0.8, asleep = s === 'statue'; if (asleep && this.st > 0.1) { this.position.y = this.high + 0.12 * Math.sin(this.t * 0.9); this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); return; }
    const w = (dive ? 0.15 : s === 'aim' ? 0.7 : 1), glide = s === 'fly' && Math.sin(this.t * 0.7) > 0.35 && this.vel.y < 0.8 ? 0.25 : 1; this.soar = damp(this.soar ?? 1, glide * w, 5, dt); this.beat += dt * (this.big ? 1.35 : 1.9) * (0.4 + 0.6 * this.soar) * (rear ? 0.6 : 1); this.clock.Fly += dt * 1.3 * this.soar; this.fold = damp(this.fold, dive ? 1 : down ? 0.6 : 0, 9, dt); this.tumble = s === 'fall' ? this.tumble + 8 * dt : damp(this.tumble % TAU, 0, 8, dt);
    const b = this.beat * TAU, f = Math.sin(b) * this.soar, l1 = Math.sin(b - 0.8) * this.soar, l2 = Math.sin(b - 1.6) * this.soar, r = this.rear = damp(this.rear ?? 0, rear ? 1 : 0, 8, dt); B.hips.position.set(0, -0.10 * f + (down && s !== 'fall' ? 0.2 : 0), 0); B.hips.rotation.set((dive ? 0.1 : -0.22) - 0.75 * r + this.tumble + (s === 'dead' ? 0.7 : 0), 0, s === 'dead' ? this.st * 4 : 0); B.spine.rotation.set(0.05, 0, 0); B.chest.rotation.set(0.05, 0, 0); B.neck.rotation.set(0.12 + 0.3 * r, 0, 0); B.head.rotation.set(0.12 + 0.4 * r, 0, 0);
    for (const [k, a, h, t] of [[1, 'armL', 'handL', 'tipL'], [-1, 'armR', 'handR', 'tipR']]) { const F = this.fold; B[a].rotation.set(0.1 * l1, -k * lerp(0.15, -0.55, F) * -1 * (1 - r), k * (lerp(0.12 + 0.55 * f, 0.35, F) + 0.35 * r)); B[h].rotation.set(0, k * lerp(-0.05, 1.5, F) , k * lerp(-0.10 + 0.45 * l1, -0.1, F)); B[t].rotation.set(0, k * lerp(0.12, 0.9, F), k * lerp(0.05 + 0.5 * l2, 0, F)); }
    B.tail0.rotation.set(0.12 * l1 + 0.3 * r, 0, 0); B.legL.rotation.x = B.legR.rotation.x = dive ? -0.9 : 0.9 - 1.2 * r; this.root.updateMatrixWorld(true); if (this.awake && s !== 'wake') { this._follow(); this.root.updateMatrixWorld(true); } this.at('chest', this.target.pos); this._flare(dt, s === 'aim' || rear); this.u.fire.value = 0;
  }
}

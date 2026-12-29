import * as THREE from 'three';
import { Brass, forge, rig, lathe, wedge, level } from '../brass.js';
import { sweep, v3 } from '../masonry.js';
import { bell, hoops } from '../bell.js';
import { BANK, HOT, COOL, Pours } from './bronze.js';
import { drops, molten } from './foes.js';
import { FURNACE } from './rooms.js';

/**
 * The Bellfounder: the giant who cast every bell and statue in the game, with a bell for a helm, a hammer in one hand and a ladle in the other.
 * Six plates of bronze hang on him, shown as marks under his bar, and while he has any only a third of a blow gets through. Every few blows break one off, lightning much sooner than fire.
 * Once the last is gone he reels, and fights on bare for a while. Then he walks to the furnace and casts himself new ones, one after another: hit him hard enough there and the bronze bursts before it has set. If he finishes, they are red hot for a while, and burn whoever comes near.
 * He swings the hammer, brings it down so that a wave runs over the floor, throws what is in his ladle, charges, and beats on the floor to have the ladles overhead emptied on the owl.
 */
export const FOUNDER = {
  boss: true, hp: 100, pace: 0.9, scale: 1, size: 1.5, wakeRange: 99, ledge: BANK, near: 4.2, body: 1.9, tall: 4.6, poise: 11, dust: 2, end: 2.2, gone: 1e9, fx: 'gilt', ail: 'burn', tint: [1, 1, 1], dead: '0.80, 0.62, 0.40', edge: 0.5, heat: [2.2, 0.7, 0.1], gait: {}, dodge: 0, hop: 0,
  turn: 3, walk: 3.0, roam: 13.2, plates: 6, plate: 3.0, shell: 0.35,      // plate: how much breaks one off; shell: the share of a blow that gets through while he has any
  swat: { damage: 17, reach: 5.6, arc: 1.35, from: 5.2 }, chop: { damage: 24, radius: 2.6, ahead: 3.9, wave: 12 }, fling: { damage: 12, count: [3, 5], radius: 1.7 }, lunge: { damage: 20, speed: 11, time: 1.5, reach: 2.6 }, rain: { damage: 13, count: [5, 8], radius: 1.9 },
  recast: { each: 0.8, stop: 9 }, bare: 13, fresh: 9, daze: 2.6,          // recast: seconds for each plate, and the damage that spoils it; bare: how long he goes without; fresh: how long new ones stay hot
};
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 6.28319, PLATES = ['pChest', 'pBack', 'pArmR', 'pArmL', 'pLegR', 'pLegL'];
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a = 1) => (Math.random() * 2 - 1) * a;
const HIP = 2.28, THIGH = 1.18, SHIN = 1.12, HEARTH = [0, FURNACE.hearth.z - 3.6], MID = FURNACE.z;
const IRON = [0.044, 0.038, 0.042], SOOT = [0.068, 0.054, 0.054], HIDE = [0.115, 0.050, 0.022], STEEL = [0.17, 0.16, 0.175], BRONZE = [0.30, 0.135, 0.040], GILT = [0.50, 0.265, 0.070], EMBER = [2.2, 0.60, 0.07], EYES = [2.6, 1.1, 0.22];
const SIDES = [['L', 1], ['R', -1]], DURATION = { Walk: 1, Wake: 1, Hit: 0.65, Land: 0.6, Taunt: 1.5, Idle: 1, Fly: 1, Perch: 1, Hop: 1, Swat: 1.25, Chop: 1.75, Fling: 1.5, Rain: 1.9, Clang: 2.3 };
const TREE = { hips: [null, 0, HIP, 0], chest: ['hips', 0, 0.45, 0], head: ['chest', 0, 1.42, 0.22], mouth_socket: ['head', 0, 0.05, 0.55], ...Object.fromEntries(SIDES.flatMap(([S, k]) => [[`arm${S}`, ['chest', k * 1.12, 1.02, 0]], [`fore${S}`, [`arm${S}`, 0, -1.08, 0]], [`hand${S}`, [`fore${S}`, 0, -1.02, 0]], [`leg${S}`, ['hips', k * 0.52, 0, 0]], [`shin${S}`, [`leg${S}`, 0, -THIGH, 0]], [`foot${S}`, [`shin${S}`, 0, -SHIN, 0]]])), pChest: ['chest', 0, 0, 0], pBack: ['chest', 0, 0, 0], pArmR: ['armR', 0, 0, 0], pArmL: ['armL', 0, 0, 0], pLegR: ['legR', 0, 0, 0], pLegL: ['legL', 0, 0, 0] };

function build() {
  const { put, metal, glass, merged } = forge(Object.keys(TREE)), M = (g, c, b, cut) => put(metal, g, c, b, cut), Gl = (g, c, b) => put(glass, g, c, b), ball = (r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 20, 14).scale(sx, sy, sz).translate(x, y, z), ring = (r, t, y, sz = 1) => new THREE.TorusGeometry(r, t, 7, 30).rotateX(Math.PI / 2).scale(1, 1, sz).translate(0, y, 0);
  // the body is black iron, with the fire showing where its castings meet
  M(lathe([[0, -0.38], [0.62, -0.34], [0.80, -0.12], [0.80, 0.12], [0.70, 0.34], [0, 0.40]], 28).scale(1.08, 1, 0.82), IRON, 'hips', wedge(4)); M(lathe([[0, -0.15], [0.70, -0.12], [0.82, 0.15], [0.98, 0.55], [1.12, 0.92], [1.02, 1.22], [0.62, 1.40], [0.36, 1.46], [0, 1.48]], 34).scale(1.06, 1, 0.78), IRON, 'chest', wedge(6, 0.5));
  for (const s of [-1, 1]) { M(ball(0.44, s * 0.40, 0.88, 0.50, 1.05, 0.80, 0.62), SOOT, 'chest'); for (let i = 0; i < 3; i++) M(ball(0.20, s * 0.22, 0.42 - i * 0.27, 0.62 - i * 0.03, 1.1, 0.72, 0.6), SOOT, 'chest'); Gl(sweep([v3(s * 0.04, 0.62, 0.80), v3(s * 0.42, 0.58, 0.76), v3(s * 0.78, 0.72, 0.52)], 0.022, v3(0, 1, 0), 5), EMBER, 'chest'); Gl(sweep([v3(s * 0.52, 0.42, 0.68), v3(s * 0.66, 0.10, 0.52), v3(s * 0.58, -0.10, 0.50)], 0.018, v3(1, 0, 0), 5), EMBER, 'chest'); } Gl(sweep([v3(0, 1.10, 0.74), v3(0.02, 0.6, 0.84), v3(-0.01, 0.1, 0.76), v3(0, -0.12, 0.62)], 0.020, v3(1, 0, 0), 5), EMBER, 'chest');
  // a leather apron, burnt through at the hem, on a belt with his tools
  { const g = new THREE.CylinderGeometry(0.86, 1.06, 1.75, 30, 7, true, -0.95, 1.9).translate(0, -0.92, 0.0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), low = clamp(-y / 1.8, 0, 1); p.setXYZ(i, x * (1 + 0.05 * low * Math.sin(a * 13)), y - (low > 0.95 ? 0.10 * Math.sin(a * 17) + 0.05 * Math.sin(a * 41) : 0), z * 0.86 + 0.06 + 0.05 * low * Math.sin(a * 13)); } g.computeVertexNormals(); M(g, HIDE, 'hips', (x, y) => `${Math.floor(x / 0.4)} ${Math.floor(y / 0.5)}`); } M(ring(0.86, 0.10, 0.02, 0.82), HIDE, 'hips', wedge(5)); M(new THREE.TorusGeometry(0.21, 0.055, 8, 26).translate(0, 0.02, 0.76), STEEL, 'hips'); M(ball(0.11, 0, 0.02, 0.77, 1, 1, 0.6), STEEL, 'hips');
  for (const [x, l, k] of [[0.66, 0.7, 0], [0.80, 0.55, 1], [-0.70, 0.62, 2]]) { M(new THREE.CylinderGeometry(0.035, 0.035, l, 7).translate(x, -0.12 - l / 2, 0.50 - 0.2 * Math.abs(k - 1)), STEEL, 'hips'); M(k === 1 ? new THREE.BoxGeometry(0.22, 0.14, 0.14).translate(x, -0.12 - l, 0.50) : ball(0.07, x, -0.12 - l, 0.30, 1, 1.5, 1), STEEL, 'hips'); }
  // his head: a bell, cracked down one side, and a beard of running bronze under it
  M(ball(0.40, 0, 0.12, 0.02, 0.95, 1.05, 0.95), IRON, 'head'); M(bell(0.66, 1.02, 36).translate(0, 0.08, 0), STEEL, 'head', wedge(6, 0.6)); for (const g of hoops(0.66, 1.02, [[0.09, 0.022], [0.19, 0.014], [0.47, 0.014], [0.80, 0.016]], 36)) M(g.translate(0, 0.08, 0), [0.24, 0.23, 0.24], 'head', wedge(4)); for (let i = 0; i < 3; i++) M(new THREE.TorusGeometry(0.13, 0.045, 7, 16).rotateY(i * 1.047).translate(0, 1.16, 0), STEEL, 'head'); M(new THREE.BoxGeometry(0.10, 0.52, 0.12).rotateX(-0.20).translate(0, 0.28, 0.56), [0.24, 0.23, 0.24], 'head');
  for (const s of [-1, 1]) { Gl(ball(0.10, s * 0.19, 0.30, 0.485, 1.35, 0.62, 0.55), EYES, 'head'); M(new THREE.BoxGeometry(0.36, 0.09, 0.16).rotateZ(-s * 0.35).rotateY(s * 0.32).translate(s * 0.21, 0.42, 0.52), [0.24, 0.23, 0.24], 'head'); M(sweep([v3(s * 0.46, 0.62, 0), v3(s * 0.86, 0.78, -0.02), v3(s * 1.04, 1.12, 0.12), v3(s * 0.96, 1.44, 0.34)], 0.105, v3(0, 0, 1), 10), IRON, 'head'); M(new THREE.ConeGeometry(0.10, 0.34, 10).rotateX(0.6).translate(s * 0.93, 1.56, 0.44), STEEL, 'head'); } Gl(sweep([v3(0.30, 0.94, 0.28), v3(0.38, 0.72, 0.30), v3(0.30, 0.52, 0.38), v3(0.42, 0.30, 0.44)], 0.018, v3(1, 0, 0), 4), EMBER, 'head');
  for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.082, l = 0.78 - 0.085 * Math.abs(i - 5) + 0.05 * (i % 2); Gl(sweep([v3(x * 0.9, 0.06, 0.40 - x * x * 0.5), v3(x * 1.25, -0.10 - l * 0.3, 0.52 - x * x * 0.4), v3(x * 1.0, -0.10 - l * 0.7, 0.56), v3(x * 0.55, -0.12 - l, 0.60)], 0.055 - 0.003 * Math.abs(i - 5), v3(1, 0, 0), 6), i % 3 ? [1.5, 0.34, 0.03] : [2.2, 0.75, 0.10], 'head'); }
  for (const [S, s] of SIDES) {
    M(ball(0.46, 0, 0.02, 0), IRON, `arm${S}`, wedge(3)); M(lathe([[0, 0.05], [0.36, 0], [0.40, -0.28], [0.32, -0.70], [0.26, -1.05], [0, -1.1]], 20), SOOT, `arm${S}`, level(0.4)); Gl(ring(0.275, 0.022, -1.0), EMBER, `arm${S}`); M(ball(0.29), IRON, `fore${S}`); M(lathe([[0, 0], [0.27, -0.05], [0.36, -0.30], [0.30, -0.70], [0.22, -0.98], [0, -1.0]], 20), SOOT, `fore${S}`, level(0.4)); for (const y of [-0.55, -0.78]) M(ring(y > -0.6 ? 0.345 : 0.29, 0.05, y), HIDE, `fore${S}`);
    M(ball(0.27, 0, -0.08, 0, 1, 1.05, 1.15), IRON, `hand${S}`); for (let i = 0; i < 4; i++) M(sweep([v3((i - 1.5) * 0.12, -0.12, 0.24), v3((i - 1.5) * 0.12, -0.33, 0.16), v3((i - 1.5) * 0.12, -0.34, -0.06), v3((i - 1.5) * 0.12, -0.20, -0.16)], 0.070, v3(1, 0, 0), 7), SOOT, `hand${S}`);
    M(ball(0.44), IRON, `leg${S}`, wedge(3)); M(lathe([[0, 0.05], [0.42, -0.05], [0.45, -0.40], [0.33, -THIGH + 0.1], [0, -THIGH]], 20), SOOT, `leg${S}`, level(0.5)); M(ball(0.33), IRON, `shin${S}`); M(lathe([[0, 0], [0.30, -0.08], [0.38, -0.42], [0.27, -0.90], [0.30, -SHIN], [0, -SHIN]], 20), HIDE, `shin${S}`, level(0.5)); for (const y of [-0.3, -0.62]) M(ring(0.375 + 0.4 * (y + 0.3) * 0.3, 0.035, y), STEEL, `shin${S}`); M(lathe([[0, 0.20], [0.30, 0.18], [0.38, 0.02], [0.44, -0.10], [0, -0.10]], 18).scale(1, 1, 1.55).translate(0, 0, 0.16), IRON, `foot${S}`, wedge(3)); M(new THREE.TorusGeometry(0.40, 0.045, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 1.55).translate(0, -0.04, 0.16), STEEL, `foot${S}`);
    // the armour: shoulders in four layers and a sleeve, thighs and knees
    for (let i = 0; i < 4; i++) { M(new THREE.SphereGeometry(0.66 - i * 0.045, 24, 10, 0, TAU, 0, 1.30).scale(1.05, 0.78, 1.02).rotateZ(-s * (0.42 + i * 0.27)).translate(s * (0.02 + i * 0.09), 0.10 - i * 0.17, 0), i % 2 ? GILT : BRONZE, `pArm${S}`, wedge(4)); } M(lathe([[0.42, -0.42], [0.455, -0.45], [0.39, -0.92], [0.36, -0.93]], 22), BRONZE, `pArm${S}`, wedge(3)); M(ring(0.40, 0.04, -0.90), GILT, `pArm${S}`); for (let i = 0; i < 3; i++) M(new THREE.ConeGeometry(0.085, 0.34, 7).rotateZ(-s * (0.3 + 0.4 * i)).translate(s * (0.14 + i * 0.20), 0.68 - i * 0.12, 0), GILT, `pArm${S}`);
    M(new THREE.CylinderGeometry(0.50, 0.43, 0.86, 22, 1, true, -1.9, 3.8).translate(0, -0.52, 0.02), BRONZE, `pLeg${S}`, wedge(4)); M(new THREE.SphereGeometry(0.40, 18, 10, 0, TAU, 0, 1.4).rotateX(Math.PI / 2).translate(0, -THIGH + 0.02, 0.10), GILT, `pLeg${S}`); M(new THREE.ConeGeometry(0.10, 0.30, 8).rotateX(Math.PI / 2).translate(0, -THIGH + 0.02, 0.60), BRONZE, `pLeg${S}`); for (const y of [-0.14, -0.88]) M(new THREE.TorusGeometry(y > -0.5 ? 0.49 : 0.44, 0.035, 6, 24, 3.8).rotateX(Math.PI / 2).rotateY(-0.33 + Math.PI).translate(0, y, 0.02), GILT, `pLeg${S}`); }
  const shell = (from, name) => { const pts = [[0.80, -0.16], [0.95, 0.12], [1.12, 0.55], [1.24, 0.92], [1.12, 1.22], [0.72, 1.40]].map((p) => new THREE.Vector2(...p)); M(new THREE.LatheGeometry(pts, 26, from, 2.5).scale(1.06, 1, 0.84), BRONZE, name, (x, y) => `${Math.floor(x / 0.5)} ${Math.floor(y / 0.5)}`); for (const [r, y] of [[0.83, -0.14], [0.985, 0.18], [1.13, 0.55]]) M(new THREE.TorusGeometry(r, 0.045, 6, 30, 2.5).rotateX(Math.PI / 2).rotateY(from - Math.PI / 2 + 2.5).scale(1.06, 1, 0.84).translate(0, y, 0), GILT, name); }; shell(-1.25, 'pChest'); shell(Math.PI - 1.25, 'pBack');
  M(bell(0.27, 0.40, 24).scale(1, 1, 0.55).translate(0, 0.62, 0.99), GILT, 'pChest'); M(new THREE.TorusGeometry(0.36, 0.035, 7, 32).translate(0, 0.80, 0.99), GILT, 'pChest'); for (let i = 0; i < 12; i++) M(new THREE.ConeGeometry(0.035, 0.16, 4).translate(0, 0.47, 0).rotateZ(i / 12 * TAU).translate(0, 0.80, 0.98), GILT, 'pChest'); for (let i = 0; i < 4; i++) M(new THREE.ConeGeometry(0.10, 0.36, 7).rotateX(-1.9).translate(0, 1.18 - i * 0.30, -1.0 + i * 0.06), GILT, 'pBack');
  // the hammer lies across his right fist, its head out in front; the ladle hangs from the left
  M(new THREE.CylinderGeometry(0.075, 0.085, 2.7, 10).rotateX(Math.PI / 2).translate(0, -0.18, 0.75), HIDE, 'handR', (x, y, z) => Math.floor(z / 0.6)); for (const z of [-0.55, 0.45, 0.62, 1.45]) M(new THREE.TorusGeometry(0.095, 0.035, 6, 16).translate(0, -0.18, z), STEEL, 'handR'); { const h = new THREE.CylinderGeometry(0.46, 0.46, 0.62, 8).rotateY(Math.PI / 8), c = (y, r0, r1, l) => new THREE.CylinderGeometry(r0, r1, l, 8).rotateY(Math.PI / 8).translate(0, y, 0), put2 = (g, col) => M(g.translate(0, -0.18, 2.05), col, 'handR', wedge(3, 0.4)); put2(h, IRON); for (const q of [-1, 1]) { put2(c(q * 0.44, q > 0 ? 0.56 : 0.44, q > 0 ? 0.44 : 0.56, 0.28), STEEL); put2(c(q * 0.66, 0.57, 0.57, 0.20), IRON); put2(new THREE.TorusGeometry(0.47, 0.045, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(0, q * 0.24, 0), STEEL); } for (let i = 0; i < 4; i++) Gl(new THREE.BoxGeometry(0.05, 0.34, 0.20).translate(0.43, 0, 0).rotateY(i * Math.PI / 2 + 0.785).translate(0, -0.18, 2.05), EMBER, 'handR'); }
  M(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 9).rotateX(Math.PI / 2).translate(0, -0.18, 0.45), STEEL, 'handL'); { const L = (g) => g.translate(0, -0.30, 1.50); M(L(lathe([[0, -0.46], [0.30, -0.44], [0.40, -0.10], [0.46, 0.24], [0.51, 0.26], [0.51, 0.33], [0.42, 0.33], [0.36, -0.10], [0, -0.38]], 24)), IRON, 'handL', wedge(4)); for (const y of [-0.22, 0.16]) M(L(ring(y > 0 ? 0.46 : 0.385, 0.03, y)), STEEL, 'handL'); Gl(L(new THREE.CircleGeometry(0.41, 22).rotateX(-Math.PI / 2).translate(0, 0.24, 0)), [2.2, 0.70, 0.09], 'handL'); }
  return Object.assign(merged(), { metalness: 0.72, roughness: 0.42 });
}
/** right arm x, y, z, elbow, wrist, left arm x, y, z, elbow, wrist, lean, twist, crouch */
const HOLD = {
  idle: [0.05, 0, -0.30, -0.75, 0.45, -0.15, 0, 0.30, -0.85, 0.75, 0.10, 0, 0.12], furnace: [-1.25, 0.25, 0.10, -0.25, 0.2, -1.25, -0.25, -0.10, -0.25, 0.2, 0.30, 0, 0.35], back: [-0.55, -1.15, -0.95, -0.55, 0.35, -0.5, 0.2, 0.45, -1.0, 0.9, 0.02, -0.75, 0.20], swat: [-1.10, 0.75, -0.25, -0.18, 1.0, 0.25, 0, 0.75, -0.7, 0.9, 0.26, 0.85, 0.30], raise: [-2.85, 0.1, -0.12, -0.55, 0.5, -0.9, 0, 0.6, -0.6, 0.8, -0.24, -0.15, 0.0], strike: [-0.98, 0.05, 0.16, -0.10, 0.95, 0.45, 0, 0.55, -0.4, 0.4, 0.72, 0.12, 0.75],
  dip: [0.2, 0, -0.35, -0.6, 0.4, 0.75, 0.5, 0.35, -0.35, 0.1, -0.02, 0.65, 0.20], throw: [0.3, 0, -0.45, -0.6, 0.4, -1.55, -0.3, 0.05, -0.10, 0.9, 0.24, -0.60, 0.22], charge: [-0.4, 0, -0.55, -1.2, 0.2, -1.15, 0, 0.15, -1.45, 1.2, 0.62, 0.30, 0.55], daze: [0.15, 0, -0.22, -0.25, 0.5, 0.05, 0, 0.25, -0.25, 0.4, 0.48, 0, 0.62], reel: [-0.2, 0, -0.75, -0.7, 0.4, -0.3, 0, 0.8, -0.6, 0.6, -0.30, 0.2, 0.28],
};

export class Founder extends Brass {
  kind = 'founder'; name = 'The Bellfounder';
  constructor(world, hall) {
    super(rig(build(), TREE), { ...FOUNDER, home: [0, MID + 7] }, world); this.hall = hall; this.group.name = 'founder'; Object.assign(this.dur, DURATION); this.homeYaw = Math.PI; this.solid = [0, MID, 0, -1]; this.ball.radius = 7;
    Object.assign(this.u, { soft: { value: 0 }, chill: { value: 0 }, foot: { value: BANK }, high: { value: 5 }, now: { value: 0 }, only: { value: 1 } }); for (const m of this.meshes) if (m.material !== this.glow) molten(m.material, this.u);
    const wall = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat = (f, side) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side, blending: THREE.AdditiveBlending, uniforms: { r: { value: 1 }, k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec3 q; varying float far; void main(){ q=position; vec4 m=modelViewMatrix*vec4(position,1.); far=-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: `varying vec3 q; varying float far; uniform float r,k,t; void main(){ ${f} }` });
    this.rings = Array.from({ length: 5 }, () => {      // a wave that runs over the floor, to be jumped
      const g = new THREE.Group(), a = new THREE.Mesh(wall, mat('float y=q.y, a=atan(q.x,q.z), j=.5+.5*sin(a*46.+t*9.)*sin(a*17.-t*6.), top=.45+.55*j; if(y>top) discard; float e=exp(-y*3.2)*1.5+smoothstep(top-.14,top,y)*.9; gl_FragColor=vec4(mix(vec3(2.,.62,.08),vec3(1.2,.12,.01),y)*e*k*smoothstep(.6,4.,far),1.);', THREE.DoubleSide)), b = new THREE.Mesh(disc, mat('float l=length(q.xz), d=(1.-l)*r; if(d<0.) discard; float a=atan(q.x,q.z); float e=smoothstep(0.,.1,d)*exp(-d*1.6)+.3*exp(-d*.7)*pow(.5+.5*sin(a*23.+sin(d*3.)*2.),4.); gl_FragColor=vec4(vec3(1.9,.45,.05)*e*k,1.);', THREE.FrontSide));
      b.position.y = 0.05; g.add(a, b); for (const m of [a, b]) { m.frustumCulled = false; m.renderOrder = 3; } g.visible = false; this.group.add(g); return { g, a, b };
    });
    this.mark = new THREE.Mesh(disc, mat('float l=length(q.xz); if(l>1.) discard; float a=atan(q.x,q.z); float e=smoothstep(.88,.94,l)*smoothstep(1.,.97,l)+.5*smoothstep(.05,.0,abs(l-(1.-k)))+.18*l*l; gl_FragColor=vec4(vec3(2.,.55,.07)*e*(.4+.6*k),1.);', THREE.FrontSide)); this.mark.visible = false; this.mark.frustumCulled = false; this.mark.renderOrder = 3; this.group.add(this.mark);
    // what is left of a plate that comes off
    const scrap = new THREE.CylinderGeometry(0.62, 0.52, 0.8, 12, 2, true, -0.7, 1.4).translate(0, 0, -0.5), brass = new THREE.MeshStandardMaterial({ color: new THREE.Color(...BRONZE), metalness: 0.85, roughness: 0.4, side: THREE.DoubleSide }); this.scraps = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(scrap, brass); m.castShadow = true; m.visible = false; this.group.add(m); return { m, v: v3(0, 0, 0), w: v3(0, 0, 0), t: 0 }; });
    this.pours = new Pours(this.group, 8); this.blobs = []; this.waves = []; this.risen = this.intro = false; this.made = true; this.may = () => true; this.seal(true); this.reset(); this._hide();
  }
  _plinth() {}
  _hide() { this.position.set(HEARTH[0], BANK, HEARTH[1]); this.heading = this.lastYaw = 0; this.plates = 0; this.on.fill(0); this.arm = [...HOLD.furnace]; this._pose(1 / 60); }

  reset() {
    if (!this.made) return; super.reset(); this.u.stone.value = 0; this.plates = this.c.plates; this.on = PLATES.map(() => 1); this.crack = this.fresh = this.bare = this.quench = this.guard = this.shake = this.flare = 0; this.lit = 0.7; this.stride = 0; this.plan = ''; this.arm = [...HOLD.idle]; this.burnt = 0; this.shed = 0; this.blobs.length = 0; this.crouch = 0; this.trips = 0; this._pose(1 / 60);
  }

  // ---------------------------------------------------------------- the same handles as the other bosses'
  get awake() { return !['statue', 'dress', 'turn', 'gone', 'dead'].includes(this.state); }
  get entering() { return this.intro; }
  get beaten() { return this.state === 'gone'; }
  rise() { if (this.risen) return; this.risen = this.intro = true; this.shown = 0; this.seal(false); this._hide(); this._go('dress'); }
  skip() { if (!this.intro) return; this.intro = false; this.plates = this.c.plates; this.on.fill(1); this.fresh = 0; this.position.set(this.c.home[0], BANK, this.c.home[1]); this.heading = this.lastYaw = Math.PI; this.vel.set(0, 0, 0); this._still(); this._stalk(0.9); }
  /** After the owl falls he waits in the middle, whole again. */
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this._still(); this.reset(); this.position.set(this.c.home[0], BANK, this.c.home[1]); this.heading = this.lastYaw = Math.PI; this._go('ready', 'Idle'); }
  clear() { this._still(); this.risen = true; this.target.dead = 1e9; this.target.awake = false; this.root.visible = false; this._go('gone', null); }
  _still() { this.intro = false; this.waves.length = this.blobs.length = 0; for (const m of this.rings) m.g.visible = false; this.mark.visible = false; this.pours.clear(); for (const s of this.scraps) s.m.visible = false; }

  /** Where the camera should be during his entrance: how much it counts (0..1), where it stands and what it looks at. */
  shot(hero, out) {
    const t = this.shown, s = this.state, p = this.position, a = s === 'dress' ? 0 : smoothstep(t, 3.0, 4.6), b = s === 'clang' ? smoothstep(this.st, 0, 0.8) : 0; out.w = smoothstep(t, 0, 0.7) * (s === 'clang' ? 1 - smoothstep(this.st, 1.7, 2.3) : 1);
    out.eye.set(lerp(lerp(-4.6 + 0.5 * t, 2.6, a), 4.4, b), lerp(lerp(1.4 + 0.25 * t, 1.0, a), 2.2, b), p.z - lerp(lerp(7.2, 6.2, a), 9.6, b)); out.look.set(p.x, BANK + lerp(lerp(2.7, 3.3, a), 2.9, b), p.z); return out;
  }

  // ---------------------------------------------------------------- blows, and the armour
  hurt(d, kind) {
    if (this.intro || !this.risen || !d || this.target.dead > 0) return; const bolt = kind === 'bolt' || kind === 'both', s = this.state; let pass = 1;
    if (s === 'recast') { this.quench += d * (bolt ? 1.5 : kind === 'burn' ? 0.4 : 1); if (this.quench >= this.c.recast.stop) this._burst(); }
    else if (this.plates > 0) { pass = this.c.shell; if (kind !== 'burn') { this.crack += d * (bolt ? 1.6 : 0.9) * (this.fresh > 0 && bolt ? 1.5 : 1); if (bolt) this.u.chill.value = 0.45; while (this.crack >= this.c.plate && this.plates > 0) { this.crack -= this.c.plate; this._lose(); } } }
    if (['chop', 'lunge', 'rain', 'retreat', 'recast', 'daze'].includes(this.state) || this.guard > 0 || this.plates > 0) this.hurtSum = 0; super.hurt(d * pass * (this.state === 'daze' ? 1.3 : 1), kind); if (this.state === 'hit') this.guard = 6; this.shake = Math.max(this.shake, 0.3);
  }
  stun(s) { if (this.intro || this.target.dead > 0) return false; if (this.state === 'recast') { this._burst(); return true; } const r = super.stun(s); if (r) this.mark.visible = false; return r; }
  /** One plate comes off. */
  _lose(quiet) {
    this.plates--; const b = this.bones[PLATES[this.plates]], at = b.getWorldPosition(v3(0, 0, 0)); if (this.plates < 2) at.y += 0.7; this.broke = true; const q = this.scraps[this.shed++ % 6]; q.m.visible = true; q.t = 0; q.m.position.copy(at); q.m.rotation.set(rand(3), rand(3), rand(3)); const a = this.heading + (this.plates % 2 ? 1 : -1) * (0.9 + Math.random()); q.v.set(Math.sin(a) * (3 + Math.random() * 3), 4 + Math.random() * 3, Math.cos(a) * (3 + Math.random() * 3)); q.w.set(rand(9), rand(9), rand(9));
    if (this.fx_) { drops(this.fx_, at, 26, 0.5, 4); this.fx_.kick = Math.max(this.fx_.kick, 0.4); } if (!this.plates && !quiet) { this.bare = this.c.bare * (this.fierce ? 0.85 : 1); this.crack = 0; this.fresh = 0; this.mark.visible = false; if (this.awake && this.state !== 'recast') this._go('daze'); }
  }
  /** Hit too hard before it had set, the new armour bursts. */
  _burst() { while (this.plates > 0) this._lose(true); this.quench = 0; this.bare = this.c.bare * 0.8; this.fresh = 0; this.shake = 1; this.spoiled = true; if (this.fx_) { const p = this.target.pos; this.fx_.explode('gilt', p.clone(), 3.4, true, 0); drops(this.fx_, p, 70, 1.2, 6, 0.1); this.fx_.kick = 1; } this._go('daze'); }
  _fall() { super._fall(); this._still(); }

  // ---------------------------------------------------------------- behaviour
  update(dt, hero, fx, solids, camera) {
    this.fx_ = fx; this.guard -= dt; if (this.intro) this.shown += dt; if (!this.intro && this.fresh > 0) this.fresh -= dt; if (this.plates === 0 && !['retreat', 'recast'].includes(this.state)) this.bare -= dt;
    super.update(dt, hero, fx, solids, camera); this._waves(dt, hero, fx); this._throwing(dt, fx); this.pours.update(dt, hero, fx, (n, at, how) => this.hall.play?.(n, at, how), (d, at) => this._strike(hero, fx, d, () => true, at));
    for (const s of this.scraps) if (s.m.visible) { s.t += dt; const p = s.m.position; if (p.y > BANK + 0.12 || s.v.y > 0) { s.v.y -= 14 * dt; p.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; if (p.y < BANK + 0.12 && s.v.y < 0) { p.y = BANK + 0.12; if (s.v.y < -3) { s.v.multiplyScalar(0.35); s.v.y = Math.abs(s.v.y); s.w.multiplyScalar(0.4); } } } s.m.scale.setScalar(1 - smoothstep(s.t, 5, 6)); if (s.t > 6) s.m.visible = false; }
    const h = hero.position, p = this.position; if (this.fresh > 0 && this.plates > 0 && this.awake && !this.intro && (this.burnt -= dt) < 0 && Math.hypot(h.x - p.x, h.z - p.z) < 2.5 && h.y < 5) { if (this._strike(hero, fx, 5, () => true)) this.burnt = 1.2; }      // too hot to stand next to
    if (this.fresh > 0 && this.awake && Math.random() < dt * 24) { const q = this._v[0].copy(this.target.pos); q.x += rand(1); q.z += rand(0.8); q.y += rand(1); drops(fx, q, 2, 0.1, 0.4, 0.08); }
  }

  _pick(flat, high) {
    const r = Math.random(), was = this.plan, all = high > 3 ? [['fling', 0.5], ['rain', 0.35], ['chop', 0.15]] : flat < this.c.swat.from ? [['swat', 0.44], ['chop', 0.34], ['rain', 0.10], ['fling', 0.12]] : [['fling', 0.30], ['lunge', 0.30], ['rain', 0.20], ['chop', 0.20]], can = all.filter(([n]) => n !== was); let sum = can.reduce((a, [, w]) => a + w, 0) * r; for (const [n, w] of can) if ((sum -= w) <= 0) return (this.plan = n); return (this.plan = can[0][0]);
  }
  _begin(n) { const D = { swat: 'Swat', chop: 'Chop', fling: 'Fling', rain: 'Rain' }; if (n === 'swat') this.combo = (this.fierce ? 1 : 0) + (Math.random() < 0.4 ? 1 : 0); this.bit = false; this._go(n, D[n] ?? 'Idle'); }

  _act(dt, o) {
    const { hero, fx, h, p, flat, off, alive } = o, c = this.c, s = this.state, st = this.st, F = this.fierce ? 1 : 0, D = DURATION;
    if (s === 'statue') return [0, 0];
    if (s === 'dress') { this.fresh = 1; if (st > 0.9 && this.plates < 6 && st > 0.9 + this.plates * 0.28) this._cast(fx); if (st > 3) this._go('turn'); return [0, 0]; }
    if (s === 'turn') { this.fresh = 1; if (st > 0.9) { this._go('march', 'Walk'); } return [3.4, 0, wrap(Math.PI - this.heading)]; }
    if (s === 'march') { if (p.z <= c.home[1] || st > 4) this._go('clang', 'Clang'); return [2, 2.6, wrap(Math.PI - this.heading)]; }
    if (s === 'clang') { if (!this.done && st > 0.95) { this.done = true; this.roared = true; this._thud(fx, v3(p.x + Math.sin(this.heading) * 3.6, BANK, p.z + Math.cos(this.heading) * 3.6)); this._wave(p, 14, 0); } if (st > D.Clang) { this.intro = false; this.fresh = 3; this._stalk(0.9); } return [0, 0]; }
    if (s === 'ready') { if (st > 0.6 && alive && flat < 17) this._stalk(0.8); return [2, 0]; }
    if (s === 'stalk') {
      this.think -= dt; if (!alive) return [c.turn, 0]; if (this.plates === 0 && this.bare < 0) { this.trips++; this._go('retreat', 'Walk'); return [0, 0]; }
      if (this.think < 0 && (Math.abs(off) < 0.6 || flat < 3)) { this._begin(this._pick(flat, h.y - BANK)); return [c.turn, 0]; } return [c.turn, Math.abs(off) < 1.2 ? clamp((flat - c.near) * 1.4, -1.4, c.walk * (1 + 0.3 * F) * (this.plates ? 1 : 1.15)) : 0];
    }
    if (s === 'swat') {
      const k = st / D.Swat; if (!this.done && k > 0.46) { this.done = true; this._dust(fx, 10); this.swung = true; if (this._strike(hero, fx, c.swat.damage, () => flat < c.swat.reach && Math.abs(off) < c.swat.arc && h.y < 4.2, p, this.fresh > 0 ? 'burn' : null)) hero.knock.multiplyScalar(1.7); }
      if (k >= 1) { if (this.combo-- > 0 && flat < c.swat.reach + 1) this._begin('chop'); else this._stalk(0.9 + 0.6 * Math.random()); } return [k < 0.4 ? 3.6 : 0.3, k > 0.28 && k < 0.5 ? clamp((flat - 3) * 2, 0, 5) : 0];
    }
    if (s === 'chop') {
      const k = st / D.Chop, at = this._v[0].set(p.x + Math.sin(this.heading) * c.chop.ahead, BANK, p.z + Math.cos(this.heading) * c.chop.ahead); if (!this.done) { this.mark.visible = true; this.mark.position.copy(at).y += 0.04; this.mark.scale.setScalar(c.chop.radius); this.mark.material.uniforms.k.value = clamp(k / 0.5, 0, 1); }
      if (!this.done && k > 0.5) { this.done = true; this.mark.visible = false; const q = at.clone(); this._thud(fx, q); if (this._strike(hero, fx, c.chop.damage, () => Math.hypot(h.x - q.x, h.z - q.z) < c.chop.radius && h.y < 2.4, q)) hero.knock.multiplyScalar(1.4); this._wave(q, F ? 20 : c.chop.wave, 13); if (F) this.again = 0.32; }
      if (this.again > 0 && (this.again -= dt) <= 0) this._wave(at, 20, 13); if (k >= 1) this._stalk(1 + 0.4 * Math.random()); return [k < 0.4 ? 2.6 : 0, k < 0.4 ? clamp(flat - c.chop.ahead, -1, 2.5) : 0];      // the hammer stays stuck for a moment: the time to strike
    }
    if (s === 'fling') {
      const k = st / D.Fling; if (k < 0.5) fx.charge('gilt', this.bones.handL.localToWorld(this._v[0].set(0, 0.1, 1.5)).clone(), k / 0.5, 0.4); if (!this.done && k > 0.55) { this.done = true; this.swung = true; const from = this.bones.handL.localToWorld(v3(0, 0, 1.5)), n = c.fling.count[F]; for (let i = 0; i < n; i++) { const a = i / n * TAU + Math.random(), r = i ? 2.4 + Math.random() * 1.8 : 0, lead = 0.55, x = h.x + Math.sin(hero.heading) * hero.speed * lead + Math.sin(a) * r, z = h.z + Math.cos(hero.heading) * hero.speed * lead + Math.cos(a) * r, wait = 0.85 + i * 0.09, q = this.pours.call(x, z, { r: c.fling.radius, warn: wait, time: 0.25, stay: 3.2, damage: c.fling.damage, top: BANK + 2.2, y: Math.hypot(x, z - MID) < FURNACE.dais || this.hall.dryAt(x, z) ? BANK : 0.1, column: false }); if (q) this.blobs.push({ a: from.clone(), b: v3(x, BANK, z), t: 0, time: wait }); } }
      if (k >= 1) this._stalk(0.9 + 0.5 * Math.random()); return [k < 0.5 ? 4 : 0, 0];
    }
    if (s === 'rain') {                                                 // two blows on the floor, and up above the ladles tip
      const k = st / D.Rain, n = c.rain.count[F]; for (const [i, t] of [[0, 0.30], [1, 0.62]]) if ((this.beat ?? 0) === i && k > t) { this.beat = i + 1; this._thud(fx, v3(p.x + Math.sin(this.heading) * 3.6, BANK, p.z + Math.cos(this.heading) * 3.6), 0.7); if (i) for (let j = 0; j < n; j++) { const a = j * 2.4 + Math.random(), r = j ? 1.6 + 1.5 * j : 0, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, d = Math.hypot(x, z - MID); if (d < FURNACE.dais + 5) this.pours.call(x, z, { r: c.rain.radius, warn: 1.35 + j * 0.16, time: 0.8, stay: 1.8, damage: c.rain.damage, top: 20, y: d < FURNACE.dais || this.hall.dryAt(x, z) ? BANK : 0.1 }); } }
      if (k >= 1) { this.beat = 0; this._stalk(0.8); } return [k < 0.3 ? 2 : 0, 0];
    }
    if (s === 'lunge') {
      const wind = 0.85, t = st - wind; if (t < 0) { if (Math.random() < 0.3) this._dust(fx, 4); return [5, -0.6]; } this._dust(fx, 2); const rim = Math.hypot(p.x + Math.sin(this.heading) * 0.8, p.z + Math.cos(this.heading) * 0.8 - MID) > c.roam; if (!this.bit && flat < c.lunge.reach && h.y < 4) { this.bit = this._strike(hero, fx, c.lunge.damage, () => true, p, this.fresh > 0 ? 'burn' : null) || !!hero.dash; if (this.bit) hero.knock.multiplyScalar(1.9); }
      if ((rim && t > 0.15) || t > c.lunge.time) { this.speed = 0; fx.kick = Math.max(fx.kick, 0.6); this.landed = true; if (rim) { this.short = 1.5; this._go('daze'); } else this._stalk(0.7); return [0, 0]; } this.speed = Math.max(this.speed, c.lunge.speed * Math.min(1, t * 5)); return [1.1, c.lunge.speed * (1 + 0.15 * F)];
    }
    if (s === 'retreat') {                                              // to the furnace, whatever stands in the way
      const x = HEARTH[0] - p.x, z = HEARTH[1] - p.z, l = Math.hypot(x, z); if (l < 0.5 || st > 9) { p.x = HEARTH[0]; p.z = HEARTH[1]; this.quench = 0; this.speed = 0; this._go('recast'); return [0, 0]; } const turn = Math.abs(p.x) > 2.6 && p.z > MID + 8 ? Math.atan2(-p.x, MID + 9 - p.z) : Math.atan2(x, z), a = wrap(turn - this.heading); return [5, Math.abs(a) < 0.9 ? Math.min(6.2, 1.5 + l * 2) : 0.4, a];
    }
    if (s === 'recast') {
      this.fresh = c.fresh; this.flare = Math.max(this.flare, 0.4); const t = 1.0 + this.plates * c.recast.each * (F ? 0.85 : 1); if (Math.random() < 0.6) drops(fx, v3(rand(1.2), BANK + 1.4 + rand(0.8), HEARTH[1] + 1.4), 2, 0.3, 2.5, 0.08); if (this.plates < c.plates) { if (st > t) this._cast(fx); } else if (st > t + 0.3) { this.fresh = c.fresh; this.crack = 0; this.roared = true; this._wave(p, 18, 13); this._go('emerge', 'Idle'); fx.explode('gilt', this.target.pos.clone(), 3.2, true, 0); } return [5, 0, wrap(-this.heading)];
    }
    if (s === 'emerge') { if (st > 1.1) this._stalk(0.2); return [4, 0]; }
    if (s === 'daze') { if (st > (this.short ?? c.daze)) { this.short = undefined; this._stalk(0.5); } return [0, 0]; }
    if (s === 'hit') { if (st > D.Hit) this._stalk(0.5); return [0, 0]; }
    if (s === 'dead') {
      this.flare = 1; this.shake = 0.6; if (this.plates > 0 && Math.random() < dt * 6) this._lose(true); if (Math.random() < 0.6) drops(fx, this.target.pos, 5, 1, 3.5, 0.09); fx.kick = Math.max(fx.kick, 0.25);
      if (st > c.end) { for (let i = 0; i < 3; i++) this._shatter(fx); this._thud(fx, p.clone(), 0.8); this._wave(p, 24, 0); fx.explode('gilt', this.target.pos.clone(), 5, true, 0); this._go('gone', null); } return [0, 0];
    }
    return [0, 0];
  }
  _stalk(wait) { this.think = wait * this.haste; this.beat = 0; this.again = 0; this.mark.visible = false; this._go('stalk', 'Idle'); }
  /** One more plate runs into place. */
  _cast(fx) { this.on[this.plates] = 0.01; this.bones[PLATES[this.plates]].getWorldPosition(this._v[2]); this.plates++; this.set_ = true; this.flare = 1; drops(fx, this._v[2], 24, 0.5, 3.4); fx.explode('gilt', this._v[2].clone(), 1.3, false, 0); }
  _thud(fx, at, k = 1) { fx.kick = Math.max(fx.kick, 1.2 * k); this.landed = true; this.shake = Math.max(this.shake, 0.5 * k); fx.explode('gilt', at.clone().setY(BANK + 0.2), 1.1 * k, true, 0); this._dust(fx, 34, at); for (let i = 0; i < 60 * k * fx.rich; i++) { const a = Math.random() * TAU, v = 3 + Math.random() * 7; fx.sparks.add(at.x, BANK + 0.2, at.z, Math.cos(a) * v, 1 + Math.random() * 5, Math.sin(a) * v, 0.4 + Math.random() * 0.6, 0.075, HOT, COOL, { rise: -9, drag: 0.8 }); } }
  _throwing(dt, fx) { for (const b of this.blobs) { b.t += dt; const k = b.t / b.time, p = v3(0, 0, 0).lerpVectors(b.a, b.b, k); p.y += 4 * 2.6 * k * (1 - k); if (k < 1) { fx.frameBalls.push(['gilt', p, 0.34, 1]); fx.sparks.add(p.x, p.y, p.z, rand(0.5), 0, rand(0.5), 0.5, 0.16, HOT, COOL, { rise: -4 }); } else b.done = true; } this.blobs = this.blobs.filter((b) => !b.done); }

  _wave(at, far, damage) { const m = this.rings.find((q) => !this.waves.some((w) => w.m === q)); if (m) this.waves.push({ m, x: at.x, z: at.z, r: 1.4, far, damage, hit: !damage }); }
  _waves(dt, hero, fx) {
    const h = hero.position; for (const w of this.waves) {
      const was = w.r; w.r += (this.fierce ? 10 : 8.6) * dt; const k = 1 - smoothstep(w.r, w.far * 0.7, w.far), d = Math.hypot(h.x - w.x, h.z - w.z); w.m.g.visible = w.r < w.far; w.m.g.position.set(w.x, BANK, w.z); w.m.a.scale.set(w.r, w.damage ? 0.95 : 0.6, w.r); w.m.b.scale.set(w.r, 1, w.r); for (const q of [w.m.a, w.m.b]) { const u = q.material.uniforms; u.r.value = w.r; u.t.value = this.t; u.k.value = k; }
      if (!w.hit && d > was - 0.35 && d < w.r + 0.3 && w.r < w.far && h.y < BANK + 0.6) w.hit = this._strike(hero, fx, w.damage, () => true, this._v[4].set(w.x, 0, w.z)) || !!hero.dash;
    } if (this.waves.some((w) => w.r >= w.far)) this.waves = this.waves.filter((w) => w.r < w.far || ((w.m.g.visible = false)));
  }

  _move(dt, { turn, want, off, h, alive, solids }) {
    const p = this.position, c = this.c; if (turn) this.heading = wrap(this.heading + clamp(off, -1, 1) * (1 - Math.exp(-turn * dt))); this.speed = damp(this.speed, want, this.state === 'lunge' ? 8 : 5, dt); const s = this.state;
    if (!['statue', 'dress', 'gone', 'dead'].includes(s)) {
      p.x += Math.sin(this.heading) * this.speed * dt; p.z += Math.cos(this.heading) * this.speed * dt; const free = ['turn', 'march', 'retreat', 'recast', 'emerge'].includes(s) || (p.z > MID + 9 && Math.abs(p.x) < 3.4), d = Math.hypot(p.x, p.z - MID); if (d > c.roam) { if (free && Math.abs(p.x) < 3.4 && p.z > MID) { p.x = clamp(p.x, -3, 3); p.z = Math.min(p.z, HEARTH[1]); } else { p.x *= c.roam / d; p.z = MID + (p.z - MID) * c.roam / d; } }
      p.y = BANK; const a = h.x - p.x, b = h.z - p.z, l = Math.hypot(a, b); if (alive && !this.intro && h.y < p.y + 4.9 && l < c.body && l > 0) { h.x = p.x + a / l * c.body; h.z = p.z + b / l * c.body; solids.resolve(h); }
    }
    this.root.rotation.set(0, this.heading, 0); this.lastYaw = this.heading;
  }

  _pose(dt) {
    if (!this.made || this.state === 'gone') return; const B = this.bones, s = this.state, st = this.st, t = this.t, A = this.arm, D = DURATION; let to = HOLD.idle, fast = 6;
    if (['statue', 'dress', 'recast'].includes(s)) { to = HOLD.furnace; fast = 4; } else if (s === 'swat') { const k = st / D.Swat; to = k < 0.38 ? HOLD.back : k < 0.72 ? HOLD.swat : HOLD.idle; fast = k < 0.38 ? 7 : k < 0.72 ? 17 : 5; } else if (s === 'chop') { const k = st / D.Chop; to = k < 0.43 ? HOLD.raise : k < 0.86 ? HOLD.strike : HOLD.idle; fast = k < 0.43 ? 6 : k < 0.86 ? 24 : 5; } else if (s === 'clang') { to = st < 0.82 ? HOLD.raise : st < 1.7 ? HOLD.strike : HOLD.idle; fast = st < 0.82 ? 6 : st < 1.7 ? 26 : 5; } else if (s === 'rain') { const k = st / D.Rain; to = k < 0.24 || (k > 0.38 && k < 0.56) ? HOLD.raise : k < 0.80 ? HOLD.strike : HOLD.idle; fast = to === HOLD.strike ? 24 : 9; } else if (s === 'fling') { const k = st / D.Fling; to = k < 0.48 ? HOLD.dip : k < 0.78 ? HOLD.throw : HOLD.idle; fast = k < 0.48 ? 6 : 16; } else if (s === 'lunge') { to = HOLD.charge; } else if (s === 'daze' || s === 'dead') { to = HOLD.daze; fast = 4; } else if (s === 'hit') { to = HOLD.reel; fast = 12; } else if (s === 'emerge') { to = HOLD.raise; fast = 5; }
    for (let i = 0; i < A.length; i++) A[i] = damp(A[i], to[i], fast, dt); this.flare = Math.max(0, this.flare - 1.6 * dt); this.shake = Math.max(0, this.shake - 1.6 * dt); const far = Math.min(1, Math.abs(this.speed) / 1.6), run = clamp((Math.abs(this.speed) - 4) / 5, 0, 1); this.stride += this.speed * dt * lerp(1.05, 0.72, run); if (Math.floor(this.stride / Math.PI) !== this.trod) { this.trod = Math.floor(this.stride / Math.PI); this.clock.Walk += 0.5; if (far > 0.3 && this.fx_ && !this.intro) this.fx_.kick = Math.max(this.fx_.kick, 0.12); }
    const tremble = this.shake * 0.04 * Math.sin(t * 70), breath = Math.sin(t * 1.7), bob = 0.09 * Math.abs(Math.sin(this.stride)) * far, woozy = s === 'daze' ? Math.sin(st * 3.6) : 0, hip = HIP - A[12] - bob + 0.03 * breath * (1 - far) - (s === 'dead' ? 0.9 * smoothstep(st, 0.2, 1.4) : 0), sway = Math.sin(this.stride) * far;
    B.hips.position.set(0.10 * sway + 0.12 * woozy, hip, 0); B.hips.rotation.set(0, 0.10 * sway + A[11] * 0.25, 0.03 * sway); B.chest.rotation.set(A[10] + 0.10 * far - this.nod * 0.5 + tremble, A[11] * 0.75 - 0.16 * sway, 0.10 * woozy + this.tilt * 0.25 - 0.03 * sway, 'YXZ'); B.head.rotation.set(-A[10] * 0.65 + 0.02 * breath + 0.1 * woozy, -A[11] * 0.7, 0.12 * woozy - this.tilt * 0.3);
    B.armR.rotation.set(A[0] + 0.22 * sway, A[1], A[2] - 0.03 * breath, 'YXZ'); B.foreR.rotation.set(A[3], 0, 0); B.handR.rotation.set(A[4], 0, 0); B.armL.rotation.set(A[5] - 0.22 * sway, A[6], A[7] + 0.03 * breath, 'YXZ'); B.foreL.rotation.set(A[8], 0, 0); B.handL.rotation.set(A[9], 0, 0);
    for (const [S, k] of SIDES) {      // the legs reach for the floor from wherever the hips are
      const leg = B[`leg${S}`], shin = B[`shin${S}`], foot = B[`foot${S}`], ph = this.stride + (k > 0 ? 0 : Math.PI), fz = Math.sin(ph) * lerp(0.62, 0.95, run) * far + (to === HOLD.strike || to === HOLD.swat || to === HOLD.charge ? k * 0.45 : 0) * (1 - far), fy = 0.12 + Math.max(0, Math.cos(ph)) * far * lerp(0.36, 0.6, run), d = clamp(Math.hypot(hip - fy, fz), 0.5, THIGH + SHIN - 0.02), a = Math.atan2(fz, hip - fy), P = Math.acos(clamp((THIGH ** 2 + d * d - SHIN ** 2) / (2 * THIGH * d), -1, 1)), K = Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - d * d) / (2 * THIGH * SHIN), -1, 1)); leg.rotation.set(-a - P, 0, k * 0.08); shin.rotation.set(Math.PI - K, 0, 0); foot.rotation.set(a + P - (Math.PI - K), 0, -k * 0.08);
    }
    PLATES.forEach((n, i) => { this.on[i] = i < this.plates ? damp(this.on[i], 1, 5, dt) : 0; B[n].scale.setScalar(Math.max(1e-3, this.on[i] * (1 + 0.25 * Math.sin(this.on[i] * Math.PI)))); });
    const U = this.u; U.now.value = t % 600; U.soft.value = damp(U.soft.value, clamp(this.fresh / 2.5, 0, 1), 4, dt); U.chill.value = Math.max(0, U.chill.value - 2 * dt); this.root.updateMatrixWorld(true); this.at('chest', this.target.pos); this.target.pos.y += 0.55; this.lit = damp(this.lit, s === 'daze' ? 0.45 : s === 'dead' ? 1.4 : 0.95, 5, dt); this.glow.emissiveIntensity = this.lit * (0.9 + 0.1 * Math.sin(t * 6)) + 0.9 * this.flare; U.fire.value = 0.8 * this.lit;
  }
}

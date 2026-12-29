import * as THREE from 'three';
import { mix, move } from './shots.js';

/**
 * The story the cutscenes tell, in the order it is played, and the things in it that are not part of any room: the pieces of the morning and the thief's feathers.
 *
 * Morning is kept in the cathedral. Somebody breaks it into eight pieces and hides one in each part of the house, so the night does not end and what is still by day begins to move.
 * The owl, who watches at night and has never seen a sunrise, goes after the pieces. Black feathers show him the way, and they turn out to be like his own: the thief is his reflection,
 * which lives in the dark windows at night and is put out by every morning.
 *
 * All the words are here. LEVEL: one line as each level begins. BOSS: one as each boss or half-boss appears. PIECE: one for each part of the house, as its boss is beaten and the owl has the piece he kept.
 */
export const LEVEL = {
  gallery: 'All the candles in the hall were lit, and there was nobody there who could have lit them.',
  crypt: 'The quickest way to the cathedral led down, among the tombs.',
  yard: 'He came up in the graveyard. The great window was shining, with no sun behind it.',
  hall: 'This was where the morning used to rise. One piece of it had not gone far.',

  reading: 'Everything that ever happened in the house is written down here. The owl had come to read about the thief.',
  stacks: 'Someone had been along the shelves before him, and had known which book to take.',
  scriptorium: 'The ink was still wet. The story of this night was being written as he walked through it.',
  vault: 'The last book stood open. Its gold shone brighter than gold should.',

  walk: 'The feathers led down to the cloister. It had flooded on the first night without a morning.',
  garth: 'Water remembers everyone who looks into it.',
  cistern: 'He asked the water who had come this way. It showed him an owl.',
  mere: 'At the end lay a pool, and there was too much light in it for one moon.',

  orangery: 'Nobody had tended the glasshouse for years, yet everything was in leaf.',
  palms: 'Plants lean towards the light. All of these leaned the same way, further in.',
  briars: 'The thorns had closed over the path. They did not like fire.',
  rosarium: 'The thief had buried the fourth piece here, and something had come up.',

  casting: 'The bells that wake the sun were cast here. The fires had been out for a hundred years, until now.',
  moulds: 'The moulds had been filled again, and not with bells.',
  rivers: 'So much bronze was running here. It was enough for one very large bell.',
  furnace: 'It was not coal that kept the furnace burning.',

  ropes: 'The sun waits for a bell before it rises. The owl climbed the tower to find out why none had rung.',
  clock: 'Each time the clock came near the dawn, it struck, and began the same hour again.',
  bells: 'The small bells were willing. They were waiting for the great one.',
  belfry: 'From up here he could see where the sun should have been.',

  scopes: 'At the top of the house they used to watch the sky. Now there was only ice, and one more feather.',
  orrery: 'Somebody had turned the model of the heavens by hand, and the heavens had followed.',
  charts: 'The house was marked on the charts. So was a room that no plan of it had ever shown.',
  dome: 'He had come as high as the house went. The sun had to be close.',

  promenade: 'Behind the glass lay the house he knew, with everything on the wrong side.',
  cabinet: 'He held the feather against his own wing. It was the same feather.',
  ballroom: 'The guests had been promised that this dance would never end.',
  glass: 'There was one mirror left. He knew by now who would be in it.',
};

export const BOSS = {
  crypt: 'He had guarded the dead for so long that he took everyone for a thief.',
  yard: 'When the light went out, the knight in the window came down to look for it.',
  hall: 'The first piece had fallen into his jaws, and he meant to keep it.',
  vault: 'The thief had ground the second piece into gold paint, and had drawn a dragon with it.',
  mere: 'She had found the third piece in the water. She took it for an egg, and would not leave it.',
  rosarium: 'One seed of daylight, and a whole night to grow in.',
  furnace: 'He had been asked for a bell that could never ring in the morning. He was proud of it.',
  belfry: 'With the sixth piece in its throat, it could only ring midnight.',
  dome: 'The seventh piece bound them together, so that it was neither night nor day.',
  glass: 'His own reflection. It lived in the dark windows at night, and every morning put it out.',
};

export const PIECE = [
  'The first piece of the morning, still warm. On the steps to the library lay another black feather.',
  'The second piece. On the last page was a drawing of the thief: two wings, and no face.',
  'The third piece. When the water had settled, his reflection looked up a moment after he did.',
  'The fourth piece. The thief had left footprints in the flower bed. They were the size of his own.',
  'The fifth piece. The order for the bell still hung on the wall, signed with a black feather.',
  'The sixth piece. The bell rang as it should, and high above the sun tried to rise, and could not.',
  'The seventh piece, and the sky was free. Where the feathers ended stood a door, and the door was a mirror.',
  'The eighth piece. The owl picked up the last feather too, and kept it.',
];

/** Shot by shot. */
const BEFORE = [
  'Morning was kept in this house. It rose here every day, and went out through the windows to the rest of the world.',
  'An owl watched over the doors at night. He was always asleep by sunrise, and had never once seen it.',
  'Then somebody broke the morning into eight pieces, and hid them all over the house.',
  'So the night did not end. And things that keep still by day began to move.',
  'The thief had dropped a feather. The owl picked up the trail.',
];
export const AFTER = [
  'Eight pieces make a morning.',
  'Any other day he would have been asleep by now.',
  'This time he stayed up to see it.',
  'In the house, everything that had walked in the night was still again.',
  'And when the windows go dark, an owl looks out of them. The two of them keep watch together now.',
];

// ---------------------------------------------------------------- the pieces and the feathers
const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = Math.PI * 2, v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const HEART = [0, 7.4, 56];                                               // where the morning hangs, under the open roof of the cathedral

function plumage() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d'); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wide = (t) => 54 * Math.sin(Math.PI * clamp(t * 0.93 + 0.07, 0, 1) ** 0.72) ** 0.7;      // t from the tip down to where the quill is bare
  for (const s of [-1, 1]) for (let i = 0; i < 520; i++) {
    const t = i / 520, y = 6 + t * 400, w = wide(t) * (s > 0 ? 1 : 0.72) * (0.93 + 0.07 * rnd()), split = (Math.abs(t - 0.34) < 0.012 && s > 0) || (Math.abs(t - 0.61) < 0.014 && s < 0) ? 0.45 : 1, l = 26 + 26 * rnd();
    x.strokeStyle = `rgb(${l * 0.8},${l * 0.78},${l * 1.25})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(64, y + 26); x.quadraticCurveTo(64 + s * w * 0.6 * split, y + 14, 64 + s * w * split, y - 4); x.stroke();
  }
  const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#4a4358'); g.addColorStop(1, '#b9b2c4'); x.strokeStyle = g; x.lineCap = 'round'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 14); x.lineTo(64, 380); x.stroke(); x.lineWidth = 5; x.beginPath(); x.moveTo(64, 330); x.lineTo(64, 506); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** What a scene shows besides the room. A shot asks for it anew each frame, through the `props` of the scene. */
export class Props {
  constructor(scene) {
    const L = 0.95, g = new THREE.PlaneGeometry(L / 4, L, 6, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / L; p.setXYZ(i, x + 0.10 * y * y, y * L, 0.16 * y * y - 1.6 * x * x); } g.computeVertexNormals(); g.rotateX(-Math.PI / 2);      // bent along its length and hollow across; it lies flat, tip to -z
    const map = plumage(), m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.42, metalness: 0.15, emissive: 0x7a3cff, emissiveMap: map, emissiveIntensity: 0.9, envMapIntensity: 1.4 });
    this.feather = new THREE.Mesh(g, m); this.feather.visible = false; this.feather.frustumCulled = false; scene.add(this.feather); this.clear();
  }

  clear() { this.balls = []; this.plume = null; this.burst = null; this.ring = 0; this.feather.visible = false; }

  /** A piece of the morning at p; size 1 is one of the eight. trail: how many sparks it leaves. */
  piece(p, size = 1, trail = 1) { this.balls.push([p, size, trail]); }

  /** Where the i-th of n pieces is on its way round the owl. */
  round(hero, i, n, t, out = v3(0, 0, 0)) { const a = t * 0.9 + i / n * TAU, r = 1.02; return out.set(hero.position.x + Math.sin(a) * r, hero.position.y + 1.25 + 0.16 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(t * 2.3 + i), hero.position.z + Math.cos(a) * r); }

  /** Call once the effects have begun their frame. */
  draw(dt, fx) {
    const f = this.feather; f.visible = !!this.plume; if (this.plume) { const { p, roll, turn, tip, size } = this.plume; f.scale.setScalar(size); f.position.copy(p); f.rotation.set(tip, turn, roll, 'YXZ'); if (Math.random() < dt * 14) fx.sparks.add(p.x + (Math.random() - 0.5) * 0.3, p.y, p.z + (Math.random() - 0.5) * 0.7, 0, 0.25, 0, 0.9, 0.035, [0.62, 0.16, 1.5], [0.2, 0.02, 0.5], { rise: 0.3 }); }
    for (const [p, size, trail] of this.balls) {
      fx.frameBalls.push(['sun', p.clone(), 0.075 * size, 1.15]);
      for (let i = Math.floor(dt * 40 * trail + Math.random()); i > 0; i--) fx.sparks.add(p.x + (Math.random() - 0.5) * 0.1 * size, p.y + (Math.random() - 0.5) * 0.1 * size, p.z + (Math.random() - 0.5) * 0.1 * size, (Math.random() - 0.5) * 0.4, 0.2 * Math.random(), (Math.random() - 0.5) * 0.4, 0.4 + 0.5 * Math.random(), 0.05 + 0.02 * size, [2.2, 1.35, 0.45], [0.7, 0.2, 0.02], { rise: 0.4 });
    }
    if (this.burst) { fx.explode('sun', this.burst, 3.6, true); this.burst = null; }
  }
}

/** A feather `t` seconds into its fall from `high` metres over the floor: it swings from side to side, and then lies there. */
function drift(props, x, z, floor, high, t, time, size = 1) {
  const k = clamp(t / time, 0, 1), up = high * (1 - 0.5 * k * (3 - k)), sway = Math.min(1, up / 0.7), a = t * 2.7;
  props.plume = { p: v3(x + Math.sin(a) * 0.42 * sway, floor + 0.10 + 0.16 * (1 - sway) + up, z + Math.cos(a * 0.6) * 0.12 * sway), size, roll: -Math.cos(a) * 0.55 * sway, turn: lerp(0.9, 0.5 + 0.6 * Math.sin(a * 0.5), sway), tip: lerp(0.42, 1.0 + 0.25 * Math.sin(a * 0.8), sway) };      // it falls with its face to the camera
}

/** The trail goes on: a black feather comes down in front of the owl, who stands behind it. It looks back at him, so nothing that waits in the room is seen. rest: how far above the floor it comes to rest. back: how far off the camera is. */
export const trail = (time, rest = 0, side = 1, back = 7.2) => [time, (o, k, g) => {
  const p = g.hero.position, x = p.x + 0.75 * side, z = p.z + 2.3, floor = g.solids.ground(x, z, p.y + 0.5) + rest; drift(o.props, x, z, floor, 1.9, o.calm ? 9 : o.st + 0.35, Math.min(3, time * 0.8));
  o.look.set(p.x + 0.15 * side, floor + lerp(1.05, 0.62, k), p.z + 2.0); o.eye.set(p.x + lerp(1.6, 1.0, k) * side, floor + lerp(1.0, 1.75, k), p.z + back - 0.8 * k);
}];

/** The owl has what the boss was keeping: it comes to him from where the boss fell and joins the others. */
export const found = (time) => [time, (o, k, g) => {
  const { hero, solids } = g, p = hero.position;
  if (!o.stage) {                                                         // from whichever side there is room, his face if there is any choice
    const eye = v3(0, 0, 0), chest = v3(p.x, p.y + 1.4, p.z), boss = o.fell(g), d = boss.clone().sub(chest); if (d.length() > 9) d.setLength(9); if (d.length() < 3) d.set(Math.sin(hero.heading) * 3, 1.5, Math.cos(hero.heading) * 3);
    const q = v3(0, 0, 0), free = (a) => { eye.set(p.x + Math.sin(a) * 5.8, p.y + 1.7, p.z + Math.cos(a) * 5.8); const wide = (s) => solids.sight(q.set(chest.x + Math.cos(a) * s, chest.y, chest.z - Math.sin(a) * s), eye, 0.3); return Math.min(wide(0), wide(1.1), wide(-1.1)); }, a = [0.55, -0.55, 1.1, -1.1, 1.8, -1.8, 2.6, -2.6].map((q) => [Math.min(0.95, free(hero.heading + q)) - 0.04 * Math.abs(q), hero.heading + q]).sort((m, n) => n[0] - m[0])[0][1];
    o.stage = { a, from: chest.clone().add(d).setY(clamp(chest.y + d.y, p.y + 0.8, p.y + 5)) };
  }
  const { a, from } = o.stage, n = o.pieces + 1, at = o.props.round(hero, n - 1, n, o.t), j = o.calm ? 1 : smoothstep(o.st, 0.2, 2.6), turn = a + lerp(0.12, -0.12, k), far = lerp(5.8, 5.0, k); o.ring = 1; o.of = n; o.got = j < 1 ? n - 1 : n;
  const q = from.clone().lerp(at, j); q.y += Math.sin(j * Math.PI) * 1.1; o.props.piece(q, lerp(2.6, 1, smoothstep(j, 0.6, 1)), 3); if (j >= 1 && !o.stage.rung) { o.stage.rung = true; g.ring?.('bell', null, { gain: 0.8, wet: 1, vary: 0 }); }
  o.look.set(p.x, p.y + 1.35, p.z); o.eye.set(p.x + Math.sin(turn) * far, p.y + lerp(1.3, 1.6, k), p.z + Math.cos(turn) * far); const clear = solids.sight(o.look, o.eye); if (clear < 1) o.eye.sub(o.look).multiplyScalar(clear).add(o.look);
}];

/** All eight leave the owl for `to`, and there they are the sun. */
export const gather = (o, hero, to, k) => {
  for (let i = 0; i < 8; i++) { const j = smoothstep(k, 0.04 * i, 0.5 + 0.05 * i), p = o.props.round(hero, i, 8, o.t); p.lerp(v3(...to), j * j); p.y += Math.sin(j * Math.PI) * 0.8; if (j < 1) o.props.piece(p, 1 + j, 2); }
  if (k > 0.5) o.props.piece(v3(...to), 9 * smoothstep(k, 0.5, 1), 0);
};

// ---------------------------------------------------------------- the first scene of the game, and the end of the last
const night = (g, day = 0) => { g.scenes.day = day; g.world.uniforms.dawn.value = day; }, see = (level, then) => (g) => { g.scenes.view = level; then?.(g); return true; };
const BREAK = 3.3;                                                        // seconds into the third shot
export const OPENING = { name: 'The Longest Night', title: [1.2, 3.6], fade: true, asleep: true, story: BEFORE, shots: [
  [7.2, (o, k) => { mix(o.eye, [0, 1.8, 12], [0, 6.2, 31], k); mix(o.look, [0, 8, 56], [0, 8.6, 74], k); o.props.piece(v3(...HEART), 11, 2); }, see('hall', (g) => night(g, 1))],
  [5.8, (o, k, g) => { const p = g.hero.position; o.look.set(p.x, p.y + lerp(1.2, 1.55, k), p.z); o.eye.set(p.x + lerp(2.5, 1.5, k), p.y + lerp(0.7, 1.35, k), p.z + lerp(4.2, 3.0, k)); }, see(null, (g) => night(g))],
  [7.0, (o, k, g) => {
    mix(o.eye, [4.8, 2.2, 45], [3.6, 2.8, 46.4], k); mix(o.look, [0, 7.2, 56], [0, 6.6, 56], k); const t = o.st, h = v3(...HEART);
    drift(o.props, 3.1, 50.6, 0, 6.2, o.calm ? 3 : t, 9, 1.5);
    if (t < BREAK) return o.props.piece(h, 11 * (1 + 0.05 * Math.sin(t * 40) * smoothstep(t, 1.8, BREAK)), 2);
    if (!o.stage) { o.stage = true; o.props.burst = h; g.ring?.('glassBreak', null, { gain: 1.6, rate: 0.6, wet: 1 }); }
    const s = t - BREAK; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3, r = 1.6 * s + 5.5 * s * s; if (r < 60) o.props.piece(v3(h.x + Math.sin(a) * r, h.y + 1.4 * s + (1.2 + 0.8 * Math.sin(i * 2.4)) * s * s, h.z + Math.cos(a) * r), 2.6, 4); }
  }, see('hall')],
  [5.4, (o, k) => { mix(o.eye, [10.5, 1.3, -62], [7.5, 2.4, -55], k); mix(o.look, [-3, 3.0, -40], [-5, 5.5, -28], k); }, see('yard', (g) => { g.world.next = 0; g.ring?.('groan', null, { gain: 0.6, rate: 0.7, wet: 1 }); })],
  trail(5.8),
] };

/** After the owl has flown out: the house by daylight. It goes back to the levels the game began with. */
const EPILOGUE = [
  [5.4, (o, k) => { mix(o.eye, [10.5, 1.3, -62], [6.5, 3.4, -53], k); mix(o.look, [-3, 3.0, -40], [-3, 9, -24], k); }, (g) => { g.homeward(); g.hero.halt(); g.hero.revive([HEART[0], HEART[2]]); g.scenes.lift = false; g.scenes.view = 'yard'; g.scenes.day = 1; g.world.uniforms.dawn.value = 1; return true; }],
  [9.5, (o, k, g) => { const p = g.hero.position; mix(o.eye, [p.x + 1.3, 1.5, p.z - 4.2], [0, 3.2, p.z - 17], k); mix(o.look, [p.x, 1.7, p.z], [0, 6.0, p.z + 14], k); }, see('hall')],
];
export const ending = (shots) => ({ story: AFTER, shots: [...shots, ...EPILOGUE] });

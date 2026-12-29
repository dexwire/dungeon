import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { Guards } from '../guards.js';
import { mix, move, home, round, statue } from '../shots.js';
import { Scopes, Orrery, Charts, Dome, ceiling, SCOPES, ORRERY, CHARTS, DOME } from './rooms.js';
import { Hound, Bear, Eagle } from './beasts.js';
import { Eclipse, ECLIPSE } from './eclipse.js';

/** The Frozen Observatory, on top of the tower: the rooms are in rooms.js, who lives there in beasts.js and eclipse.js. See runs.js for what the game expects here. */
const hound = (x, z, team, mid = false) => ({ kind: 'hound', team, mid, at: [x, z], make: (world, s) => new Hound(world, s) });
const bear = (x, z, team) => ({ kind: 'bear', team, mid: true, at: [x, z], make: (world, s) => new Bear(world, s) });
const eagle = (x, y, z, team, mid = false) => ({ kind: 'eagle', team, mid, y, at: [x, z], make: (world, s) => new Eagle(world, s) });
const O = ORRERY.z, D = DOME.z;
const spawns = {
  scopes: [hound(-2.4, 18, 1), hound(2.6, 20.5, 1), eagle(0, 4.2, 25, 1), hound(-4.2, 33, 2), hound(4, 34.5, 2), eagle(4.4, 5, 41, 2), hound(0.5, 57, 3, true), eagle(-4, 4.6, 58, 3), eagle(4, 4.6, 60, 3)],
  orrery: [hound(-7.5, O - 5, 1), hound(7.5, O - 4.5, 1), eagle(-9, 5, O - 3, 1), eagle(9, 5, O - 2, 1), bear(-9, O + 8, 2), hound(8.5, O + 8, 2, true), eagle(0, 6, O + 13, 2, true)],
  charts: [hound(-3, 140, 1), hound(3, 141, 1), hound(0, 144.5, 1), eagle(-5, 4.6, 144, 1), hound(-8.4, 159, 2, true), eagle(8, 5, 156, 2), eagle(8.4, 5, 163, 2), bear(0, 172, 3), hound(-4, 178, 3), hound(4, 178, 3), eagle(0, 6, 186, 4, true), hound(-3, 187, 4, true)],
  dome: [bear(0, D - 3, 1), hound(-6, D + 1, 1, true), eagle(6, 5.5, D + 1, 1, true)],
};
let dome = null;
const STAND = [0, D + 8.6], owl = (draw, y0, y1) => (o, k, g) => { const p = g.hero.position; draw(o, k); o.look.set(p.x, p.y + y0 + (y1 - y0) * k, p.z); };

export const OBSERVATORY = {
  levels: ['scopes', 'orrery', 'charts', 'dome'],
  scenes: {
    scopes: { name: 'The Hall of Telescopes', shots: [move(4.2, [-5.4, 1.4, 12], [-3.6, 5.4, 26], [3, 4.4, 34], [1, 3, 46]), round(2.8, statue('hound'), [0.85, 0.35], [3.8, 3.0], [0.6, 1.0], 0.8), home(1.8, 2.0)] },
    orrery: { name: 'The Orrery', shots: [move(4.8, [-15, 1.2, O - 8], [-8, 7.5, O - 15], [2, 5, O], [0, 6, O + 2]), round(2.6, statue('bear'), [-0.9, -0.35], [4.0, 3.2], [0.5, 1.0], 0.9), home(1.8, 2.0)] },
    charts: { name: 'The Hall of Star Charts', shots: [move(3.0, [-8, 0.7, 130], [-3, 1.4, 137], [6, 6, 148], [2, 8, 160]), move(3.4, [6.4, 3.4, 146.5], [-6.0, 7.0, 147.5], [0, 5.6, 159], [0, 5.2, 159]), home(1.8, 2.0)] },
    dome: { name: 'The Glass Dome', shots: [move(4.4, [5, 1.3, D - 17], [-3.5, 6.5, D - 19], [3, 13, D + 8], [0, 8, D + 8]), round(2.6, statue('bear'), [0.8, 0.3], [4.4, 3.4], [0.5, 1.1], 0.9), home(1.8, 2.0)] },
  },
  bosses: { dome: { name: 'The Eclipse', hp: ECLIPSE.each * 2, title: [4.9, 2.7], from: -1e9, duo: [['The Sun', 'bolt', 'Weak to lightning'], ['The Moon', 'fire', 'Weak to fire']] } },
  notes: {},
  // the sun comes up behind the great telescope, the shutter of the dome stands open, and the owl flies out through it
  ending: { stand: STAND, stay: 'Stay in the dome', shots: [
    [5.6, (o, k) => { mix(o.eye, [-3.2, 1.6, D - 11], [-1.2, 3.4, D - 13], k); mix(o.look, [0, 7.5, D + 12], [0, 10.5, D + 14], k); }, (g) => { g.hero.halt(); g.hero.revive(STAND); g.hero.heading = g.hero.base = 0; dome.opening = true; g.scenes.day = 1; return true; }],
    [3.6, owl((o, k) => mix(o.eye, [2.3, 1.2, STAND[1] + 2.6], [0.9, 1.8, STAND[1] + 2.9], k), 1.5, 1.7)],
    [5.6, owl((o, k) => mix(o.eye, [2.6, 0.7, STAND[1] - 6.4], [1.4, 1.1, STAND[1] - 5.4], k), 1.4, 0.8), (g) => { g.hero.jump(); g.scenes.lift = true; return true; }],
  ] },
  // stars chime, lines of light hum, and the beasts have the voices of the beasts of stone, thin and far off
  sounds: {
    hound: { size: 1.1, rate: 1.5, gain: 0.6, wake: 'glassStir', crumble: 'ding', roar: 'lionRoar', lionRoar: 'lionSnap', growl: 'lionGrowl', grunt: 'glassHit', groan: 'ghostWail', swipe: 'bite', stomp: 'tick', chip: 'glassHit', poof: 'glassBreak', on: { lunge: ['primed', { gain: 1.4, rate: 1.4 }] }, let: { lunge: ['swoop', { gain: 1.3, rate: 1.4 }] } },
    bear: { size: 1.5, rate: 0.95, gain: 0.8, wake: 'glassStir', crumble: 'ding', growl: 'lionGrowl', grunt: 'glassHit', groan: 'ghostWail', stomp: 'stomp', chip: 'glassHit', poof: 'glassBreak', spit: 'boltShot', let: { slam: ['glassBreak', { gain: 0.8, rate: 0.8 }] } },
    eagle: { size: 1.0, rate: 1.35, gain: 0.65, wake: 'glassStir', crumble: 'ding', roar: 'ghostWail', growl: 'ding', grunt: 'glassHit', groan: 'ghostWail', stomp: 'tick', wing: 'flap', chip: 'glassHit', poof: 'glassBreak', spit: 'boltShot', on: { volley: ['primed', { gain: 1.2, rate: 1.7 }] } },
    sun: { size: 1.25, rate: 0.85, gain: 1.0, grunt: 'brass', groan: 'brass', chip: 'clank', poof: 'brass', crash: 'smash', spit: 'fireShot', on: { come: ['toll', { gain: 0.7, rate: 1.5, wet: 1 }], fan: ['growl', {}], beam: ['primed', { gain: 2, rate: 0.6 }], wheel: ['chain', { gain: 1.3 }], daze: ['clank', { gain: 1.4 }], meet: ['toll', { gain: 1.3, rate: 0.7, wet: 1 }], gone: ['smash', { gain: 1.4 }] }, let: { beam: ['launch', { gain: 1.3, rate: 0.8 }], wheel: ['sweep', { gain: 1.6, rate: 0.8 }], daze: ['brass', { gain: 1 }], dead: ['brass', { gain: 1.4 }] } },
    moon: { size: 1.25, rate: 1.1, gain: 1.0, grunt: 'glassHit', groan: 'ghostWail', chip: 'jade', poof: 'glassBreak', crash: 'chandelier', on: { come: ['toll', { gain: 0.6, rate: 2.0, wet: 1 }], blades: ['ghostWail', { gain: 0.8, rate: 1.3 }], spikes: ['glassStir', { gain: 1.2, rate: 1.3 }], scythe: ['ghostWail', { gain: 0.9 }], daze: ['ding', { gain: 1.4 }], gone: ['glassBreak', { gain: 1.4, rate: 0.7 }] }, let: { scythe: ['swoop', { gain: 1.5, rate: 0.8 }], daze: ['brass', { gain: 0.8 }], dead: ['chandelier', { gain: 1.2 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = (x, z) => (dome?.ajar > 0.9 && z > D - 2 && Math.abs(x) < DOME.slit ? 90 : ceiling(x, z));
    const levels = { scopes: new Scopes(kit, solids), orrery: new Orrery(kit, solids), charts: new Charts(kit, solids), dome: (dome = new Dome(kit, solids)) }, doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    const exits = { scopes: doors('scopes', SCOPES, ORRERY), orrery: doors('orrery', ORRERY, CHARTS), charts: doors('charts', CHARTS, DOME) }; levels.charts.exit = exits.charts;
    return { solids, levels, ceiling: 20, spawns, exits, starts: { scopes: [0, 6.5], orrery: [0, ORRERY.south + 4], charts: [0, CHARTS.south + 4], dome: [0, DOME.south + 4] }, mids: { scopes: 40, orrery: O, charts: CHARTS.globe.z, dome: D } };
  },
  async people(world) { return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { scopes: null, orrery: null, charts: null, dome: new Eclipse(world) } }; },
};

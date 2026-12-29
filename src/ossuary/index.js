import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home, round, statue } from '../shots.js';
import { Guards } from '../guards.js';
import { Charnel, Warren, Chapel, Shrine, ossuaryCeiling, CHARNEL, WARREN, CHAPEL, SHRINE } from './rooms.js';
import { King, KING } from './king.js';
import { houndAt as hound, waxAt as wax } from './foes.js';

const S = Math.PI, E = Math.PI / 2, W = -E;                               // which way they lie or stand
const spawns = {
  charnel: [hound(-3.2, 17, S, 1), hound(3.4, 19.4, S, 1), wax(0, 27, S, 2), hound(-4.4, 30, E, 2), wax(4.6, 37, W, 3), hound(-3.6, 40, S, 3), hound(3, 43, S, 3), wax(-3.6, 51, S, 4), hound(4, 53, S, 4), hound(0, 58.6, S, 4, true)],
  warren: [hound(-4, 79.6, S, 1), hound(4, 79.6, S, 1), wax(0, 86.4, S, 1), wax(-14, 90, E, 2), hound(-10, 94, S, 2), hound(10, 91, W, 3), wax(14, 97, W, 3), hound(0, 99.4, S, 4, true), wax(-3.2, 106.4, S, 4), wax(13, 112, W, 5), hound(10, 116, S, 5), hound(-12, 112, E, 6), wax(-14, 118, E, 6), wax(0, 121, S, 7, true), hound(-5, 124, S, 7), hound(5, 124, S, 7)],
  chapel: [wax(-6, 146, S, 1), wax(6, 146, S, 1), hound(0, 149, S, 1), hound(-9, 156, E, 2), hound(-8, 160, S, 2), wax(9, 157, W, 3), hound(9, 162, S, 3), wax(0, 171.4, S, 4, true), hound(-5, 173, S, 4), hound(5, 173, S, 4), wax(-10, 180, E, 5), wax(10, 180, W, 5), hound(0, 187, S, 6, true), hound(6, 189, S, 6), wax(-6, 190, S, 6)],
  shrine: [wax(-3.6, 212, S, 1), wax(3.6, 212, S, 1), hound(-1.8, 214.6, S, 1), hound(1.8, 214.6, S, 1)],
};
export const OSSUARY = {
  name: 'The Ossuary',
  levels: ['charnel', 'warren', 'chapel', 'shrine'],
  // the first of each room is the owl's light going out into it, the second whoever is waiting there
  scenes: {
    charnel: { name: 'The Charnel Walk', shots: [move(3.4, [1.6, 0.8, 8.5], [-0.6, 1.9, 11], [0, 1.5, 24], [0, 3.4, 40]), round(2.6, statue('bonehound'), [0.9, 0.2], [3.4, 2.3], [1.3, 0.8], 0.4), home(1.6, 1.9)] },
    warren: { name: 'The Galleries of the Dead', shots: [move(3.6, [0, 1.4, 73], [0, 5.4, 75.5], [0, 2.4, 90], [0, 3.6, 100]), round(2.6, statue('bonehound'), [-0.8, 0.25], [3.4, 2.4], [1.4, 0.9], 0.4), home(1.6, 1.9)] },
    chapel: { name: 'The Bone Chapel', shots: [move(3.8, [-7, 1.0, 146], [-3, 3.4, 150], [0, 7.0, 166], [0, 8.6, 167]), round(2.6, statue('wraith'), [0.8, 0.1], [3.6, 2.6], [1.2, 1.4], 1.1), home(1.6, 1.9)] },
    shrine: { name: 'The Golden Shrine', shots: [move(3.4, [0, 1.2, 219], [0, 2.6, 232], [0, 4.0, 250], [0, 4.6, 257]), move(2.2, [7, 1.4, 238], [9, 2.4, 240], [20, 5.0, 244], [22, 5.0, 246]), home(1.4, 1.8)] },
  },
  bosses: { shrine: { name: 'The Reliquary King', hp: KING.hp, title: [2.6, 2.8], from: SHRINE.z - SHRINE.r + 4.5, pips: (b) => b.left } }, notes: {},
  // the hounds rattle, the wraiths hiss, and he does both
  sounds: {
    bonehound: { size: 0.8, rate: 1.25, gain: 0.8, wake: 'skitter', crumble: 'skitter', roar: 'growl', growl: 'growl', grunt: 'crumble', groan: 'skitter', stomp: 'none', chip: 'crumble', poof: 'fireHit', on: { pile: ['crumble', { gain: 0.9, rate: 1.5 }], knit: ['skitter', { gain: 1.3 }], taunt: ['growl', { gain: 1.1, rate: 1.2 }], pounce: ['growl', { gain: 0.6, rate: 1.5 }] }, let: { swipe: ['bite', { gain: 1 }] } },
    wraith: { size: 0.9, rate: 1, gain: 0.7, wake: 'fireHit', crumble: 'hiss', roar: 'hiss', growl: 'hiss', grunt: 'hiss', groan: 'hiss', stomp: 'none', chip: 'poof', poof: 'poof', spit: 'fireShot', on: { erupt: ['hiss', { gain: 1.4, rate: 0.7 }] }, let: { swipe: ['swipe', { gain: 0.8 }], erupt: ['fireHit', { gain: 1.4, rate: 0.7 }] } },
    reliquary: { rate: 0.75, gain: 1.2, wake: 'chain', crumble: 'crumble', roar: 'roar', growl: 'growl', grunt: 'grunt', groan: 'groan', stomp: 'stomp', chip: 'crumble', poof: 'brass', on: { stir: ['chain', { gain: 1.4 }], open: ['slam', { gain: 1.4, rate: 0.7 }], call: ['groan', { rate: 0.8, gain: 1.2 }], roar: ['roar', { rate: 0.75 }], scythe: ['growl', { gain: 0.6, rate: 1.1 }], maul: ['grunt', { rate: 0.7 }], candle: ['hiss', { gain: 1.2 }], whip: ['chain', { gain: 1.1, rate: 1.3 }], butt: ['roar', { gain: 0.8, rate: 1.1 }], rain: ['growl', { rate: 0.7 }], daze: ['groan', { rate: 0.8 }], dead: ['groan', { rate: 0.6 }] }, let: { scythe: ['swipe', { gain: 2, rate: 0.6 }], maul: ['slam', { gain: 1.4, rate: 0.7 }], candle: ['fireShot', { gain: 1.2, rate: 0.8 }], whip: ['slam', { gain: 0.9, rate: 1.5 }], rain: ['slam', { rate: 0.8 }], stamp: ['slam', { rate: 0.8 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = ossuaryCeiling; const levels = { charnel: new Charnel(kit, solids), warren: new Warren(kit, solids), chapel: new Chapel(kit, solids), shrine: new Shrine(kit, solids) };
    const doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    return { solids, levels, ceiling: 22, spawns, exits: { charnel: doors('charnel', CHARNEL, WARREN), warren: doors('warren', WARREN, CHAPEL), chapel: doors('chapel', CHAPEL, SHRINE) }, starts: { charnel: [0, 5], warren: [0, WARREN.south + 3.4], chapel: [0, CHAPEL.south + 3.4], shrine: [0, SHRINE.south + 3.4] }, mids: { charnel: 34, warren: 98, chapel: 164, shrine: SHRINE.z } };
  },
  async people(world) { return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { charnel: null, warren: null, chapel: null, shrine: new King(world, world.levels.shrine) } }; },
};
